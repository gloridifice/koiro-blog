
Split Radiance Cascades（稀疏世界空间辐射级联）

参考文章：

[Split Radiance Cascades](https://www.jacktollenaar.top/articles/split-rc.html)

原论文：

[[2607.20384] Split Radiance Cascades: Real-Time Global Illumination via Sparse Radiance Probes](https://arxiv.org/abs/2607.20384)

本文是其具体落地的解释。

## Radiance Cascades

> 下文简称 RC

RC 是一种 Radiance 缓存优化方案。相对于接受光照的位置，近处的光照缓存需要更高的空间分辨率，远处的需要更高的角分辨率。

在本项目中，最细的一层 Cascade 0（C0） 的方向缓存数为 8，C1 的为 32，四层分别为：`8 -> 32 -> 128 -> 512`

## SRC

## 注入辐亮度局部数据

我们上面说了，每个 C0 探针会保存八个方向桶，每个方向桶存储透射率和局部辐亮度。注入时写入的数据写到方向桶中。

例如，我们先还原一个片源的世界坐标 P，然后从像素的世界位置发射射线，来光线追踪进入 P 表面的光线，以此来累计射入 P 的辐照度。我们从点 P 发射射线 Ray0，假如其命中了红色表面。我们会计算红色表面从灯光漫反射产生的辐亮度。然后将这个辐亮度存储到 P 所处的每一级级探针的方向桶中。

C0 负责只会记录最近的一段距离（0~0.6m）范围的结果，如果超出距离，不计入辐亮度。

| 级联  | 负责的命中距离        | 每个探针的方向桶数 |
| --- | -------------- | --------: |
| C0  | `[0, 0.6 m)`   |         8 |
| C1  | `[0.6, 2.4 m)` |        32 |
| C2  | `[2.4, 9.6 m)` |       128 |
| C3  | `[9.6 m, ∞)` 内 |       512 |

例如命中点距离点 P 有 5 m，落在 C2 范围内，那么写入每一级对应方向桶的数据会是：

```
C0: T = 1, I = 0;
C1: T = 1, I = 0;
C2: T = 0, I = diffuse(surfce);
C2: T = 0, I = 0;
```

这段数据我们称其为局部数据。

## 合并数据

我们对一个 C0 探针的每个方向桶都进行一次更新。以一个 C0 探针 Foo 为例，对它的某个方向桶（注意，这里是对于一个方向桶）：

- 找到该探针中心周围最多 **8 个 C1 探针**
- 从每个 C1 探针读取对应角度范围的 **4 个方向桶**，平均有效方向的合并辐亮度。
- 按空间插值权重和样本可信度，混合这些邻居的结果。

这里我们“选择 C1 探针”的过程使用简化的方式，直接选择 Foo 探针为的中心的周围 8 个 C1 探针。我们会不断复用这 8 个 C1 探针。

对于一个方向桶，我们从这 8 个 C1 探针中取 4 个对应细方向桶，平均得到 `L_far`：

```
L_far：从更远区间传来的辐亮度估计
L_merged = L + T * L_far;
```

最后我们会记录 `L_merged`。

C0 要读取 C1 的数据，需要先读 C2，以此类推，因此合并的过程是由远及近完成的，C2 -> C1 -> C0.

这里我们不需要除以距离平方，因为我们使用的是射线，其本身会因为自身传播而在球上占据更小的立体角。在合并过程中，我们会根据立体角来评估 Radiance 的权重。

## 着色

接下来进入着色阶段。由于此时我们已经将远处的光照注入到了 C0，因此在着色时，只要查询 C0 就能得到远处的光照估计。

对于一个片源 P，我们根据其法线方向，计算一个探针中八个方向桶的权重。

```
w = max(dot(N, D_bin), 0.0)
```

然后我们遍历每一个方向桶，将其辐亮度和权重加权求和，得到该像素接受的辐照度。之后计算 Lambert 漫反射 BRDF $L_o=\frac{\rho}{\pi}E$ 即可（$\rho$：漫反射率）。其中：
\[
\frac{E}{\pi}
=
\frac{\int L_i(\omega)\cos\theta\,d\omega}
     {\int \cos\theta\,d\omega}
\]
在我们的案例中，估计形式表达为：
\[
\widehat{E/\pi}
\approx
\frac{\sum_{b\in V}L_b\,w_b}
     {\sum_{b\in V}w_b}
,\qquad
L_{o,\mathrm{indirect}}=\rho\,\widehat{E/\pi}
\]
从该公式可以发现，由于上半球余弦积分为 $\pi$，因此我们加权求和之后不用再除以 $\pi$。至此，一次不考虑跨帧复用的漫反射一次反射 GI 已经解释完毕。

在正式进入历史累计和多次反射之前，我们先来看一下如何工程实现上述内容。

# 一阶段工程实现

## 用激活记录管理更新名单

引入激活的目的是让一个已存在或刚创建的探针，进入本帧的更新名单。在两个情况下一个探针会被视为本帧被激活：

- 发现一条有效射线，根据射线的起点（片源的世界坐标），激活所处的探针 C0
- 然后从已激活的子探针 C0，逐级激活 C1 C2 C3

激活时，会将“最近激活帧号”这一参数更新为当前帧。并将活跃的探针 ID 放入本帧活跃列表。在后续阶段，我们会使用激活状态来：

- Parents：根据活跃子探针建立父级。
- Deposit：向本帧激活的对应探针写入样本。
- Merge：遍历活跃列表，更新这些探针的方向桶。

此外，槽位还会存储未激活的累计帧数，超过 32 帧未激活，该槽位就会被回收，留给其它探针使用。探针的分配过程是动态的。下面时本次实现使用的探针数量。

| 级联     |       槽位数量 |        每探针方向桶数 |
| ------ | ---------: | -------------: |
| C0     |      8,192 |              8 |
| C1     |      2,048 |             32 |
| C2     |        512 |            128 |
| C3     |        256 |            512 |
| **合计** | **11,008** | **327,680 个桶** |
## 哈希表实现

这里采用的数据结构是路组相联稀疏哈希表（Sparse Probe Hash Table），四级容量如上图槽位数量。使用 32 位探针键编码 key，用 27 位编码探针位置，用 5 位编码 tag。

```glsl
uvec3 v = uvec3(cell + 256);
uint key = 1u + (v.x | (v.y << 9) | (v.z << 18) | (uint(tag) << 27));
```

存储**探针槽**的哈希表是这样实现的。以 C0 为例，我们定使用 8 元素个为一个桶（注意这里是哈希表的桶，与方向桶无关），那么桶的数量就是 `8192/8=1024` 个。我们对 key 算出哈希值后，对 1024 取余，然后放到对应桶中。当两个哈希一致的时候，放到同一个桶。同时，你可能还记得，每个探针槽会存储 key 本身。所以，在查询的时候，同一个桶会中有多个元素，我们使用槽位中存储的 key 来匹配我们要查询的那个探针。在我们的实现中，如果一个桶满了，那么想要加入该桶的新元素会直接被丢弃，不覆盖目前的桶的元素。

接着，如何查询探针的方向桶呢？方向桶缓冲区 `bins[]` 的容量为探针槽容量乘以每个探针的方向桶数量，对于 C0 就是 `8192 * 8 = 65536`。假设有了一个 C0 探针槽下标 `i`，那么其所拥有的方向桶内存为 `i * 8`，这里 8 为方向桶数量。

## 查询使用哪个方向桶

根据向量查询需要用哪个方向桶：

```html component
<style>
  .src-bins .kc-tabs { flex-wrap: wrap; }
  .src-bins .kc-badge { color: var(--kc-ink); font-family: var(--kc-mono); }
  .src-bins .kc-controls { padding-top: 12px; border-top: 1px solid var(--kc-line); }
  .src-bins .kc-field > label { margin-bottom: 4px; }
  .src-bins-grid {
    display: grid;
    grid-template-columns: 240px 1fr;
    gap: 12px;
    align-items: center;
  }
  .src-bins-grid canvas {
    width: 100%;
    height: auto;
    aspect-ratio: 24 / 23;
    display: block;
    background: var(--kc-surface);
    border: 1px solid var(--kc-line);
    border-radius: 4px;
  }
  .src-bins-grid #grid-cv { aspect-ratio: 42 / 23; }
  @media (max-width: 560px) {
    .src-bins-grid { grid-template-columns: 1fr; }
  }
</style>

<main class="kc-root src-bins">
  <section class="kc-panel" aria-label="方向桶球面映射">
    <div class="kc-panel-head">
      <div class="kc-tabs" role="tablist" aria-label="级联层级">
        <button type="button" role="tab" aria-selected="true" data-c="0" tabindex="0">C0 · 4×2</button>
        <button type="button" role="tab" aria-selected="false" data-c="1" tabindex="-1">C1 · 8×4</button>
        <button type="button" role="tab" aria-selected="false" data-c="2" tabindex="-1">C2 · 16×8</button>
        <button type="button" role="tab" aria-selected="false" data-c="3" tabindex="-1">C3 · 32×16</button>
      </div>
      <span class="kc-badge" id="bin-formula">col 0, row 1 → d = 0 + 4×1 = 4</span>
    </div>

    <div class="kc-figure">
      <div class="src-bins-grid">
        <canvas id="sphere-cv" width="480" height="460" aria-label="三维球面分区"></canvas>
        <canvas id="grid-cv" width="840" height="460" aria-label="二维方向桶网格"></canvas>
      </div>
      <div class="kc-caption">
        <span id="dir-readout">dir = (0.61, 0.50, 0.61)</span>
        <span id="uv-readout">u = 0.125 · v = 0.750 · C3 #388</span>
      </div>
    </div>

    <div class="kc-controls">
      <div class="kc-field">
        <label for="phi">方位角 φ <output for="phi" id="phi-out" aria-live="off">45°</output></label>
        <input class="kc-range" id="phi" type="range" min="0" max="359" step="1" value="45">
      </div>
      <div class="kc-field">
        <label for="dir-y">高度 dir.y <output for="dir-y" id="y-out" aria-live="off">+0.50</output></label>
        <input class="kc-range" id="dir-y" type="range" min="-0.99" max="0.99" step="0.01" value="0.50">
      </div>
    </div>
  </section>
</main>

<script>
(() => {
  const $ = id => document.getElementById(id);
  const tabs = Array.from(document.querySelectorAll('.kc-tabs [role="tab"]'));
  const sphereCv = $('sphere-cv'), gridCv = $('grid-cv');
  const sCtx = sphereCv.getContext('2d'), gCtx = gridCv.getContext('2d');
  let cascade = 0;

  const INK = '#eae7e7', MUTED = '#b7b3b0', LINE = '#3d3d3d', DIM = '#262626';
  const ACCENT = '#ce4623', ACCENT_FILL = 'rgba(206, 70, 35, 0.28)';

  function project3D(x, y, z, cx, cy, R) {
    const yaw = -0.55, pitch = 0.38;
    const x1 = x * Math.cos(yaw) - z * Math.sin(yaw);
    const z1 = x * Math.sin(yaw) + z * Math.cos(yaw);
    const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
    return { px: cx + x1 * R, py: cy - y2 * R };
  }

  function render() {
    const phiDeg = Number($('phi').value);
    const phi = phiDeg * Math.PI / 180;
    const dirY = Number($('dir-y').value);
    const r = Math.sqrt(Math.max(0, 1 - dirY * dirY));
    const dirX = r * Math.cos(phi), dirZ = r * Math.sin(phi);

    const rawU = Math.atan2(dirZ, dirX) / (2 * Math.PI) + 1;
    const u = rawU - Math.floor(rawU);
    const v = dirY * 0.5 + 0.5;

    const col3 = Math.min(31, Math.floor(u * 32));
    const row3 = Math.max(0, Math.min(15, Math.floor(v * 16)));
    const finest = col3 + 32 * row3;

    const shift = 3 - cascade;
    const width = 4 << cascade, height = 2 << cascade;
    const col = (finest % 32) >> shift;
    const row = Math.floor(finest / 32) >> shift;
    const bin = col + width * row;

    $('phi-out').textContent = `${phiDeg}°`;
    $('y-out').textContent = `${dirY >= 0 ? '+' : ''}${dirY.toFixed(2)}`;
    $('bin-formula').textContent = `col ${col}, row ${row} → d = ${col} + ${width}×${row} = ${bin}`;
    $('dir-readout').textContent = `dir = (${dirX.toFixed(2)}, ${dirY.toFixed(2)}, ${dirZ.toFixed(2)})`;
    $('uv-readout').textContent = `u = ${u.toFixed(3)} · v = ${v.toFixed(3)} · C3 #${finest}`;

    drawSphere(dirX, dirY, dirZ, width, height, col, row, bin);
    drawGrid(u, v, width, height, col, row, bin);
  }

  function drawSphere(dirX, dirY, dirZ, width, height, activeCol, activeRow, activeBin) {
    const W = sphereCv.width, H = sphereCv.height;
    sCtx.clearRect(0, 0, W, H);
    const cx = W * 0.47, cy = H * 0.52, R = Math.min(W, H) * 0.37;

    const phi0 = (activeCol / width) * 2 * Math.PI;
    const phi1 = ((activeCol + 1) / width) * 2 * Math.PI;
    const y0 = (activeRow / height) * 2 - 1;
    const y1 = ((activeRow + 1) / height) * 2 - 1;

    const pts = [], steps = 14;
    for (let i = 0; i <= steps; i++) {
      const a = phi0 + (phi1 - phi0) * (i / steps), rr = Math.sqrt(Math.max(0, 1 - y0 * y0));
      pts.push(project3D(rr * Math.cos(a), y0, rr * Math.sin(a), cx, cy, R));
    }
    for (let i = 0; i <= steps; i++) {
      const y = y0 + (y1 - y0) * (i / steps), rr = Math.sqrt(Math.max(0, 1 - y * y));
      pts.push(project3D(rr * Math.cos(phi1), y, rr * Math.sin(phi1), cx, cy, R));
    }
    for (let i = steps; i >= 0; i--) {
      const a = phi0 + (phi1 - phi0) * (i / steps), rr = Math.sqrt(Math.max(0, 1 - y1 * y1));
      pts.push(project3D(rr * Math.cos(a), y1, rr * Math.sin(a), cx, cy, R));
    }
    for (let i = steps; i >= 0; i--) {
      const y = y0 + (y1 - y0) * (i / steps), rr = Math.sqrt(Math.max(0, 1 - y * y));
      pts.push(project3D(rr * Math.cos(phi0), y, rr * Math.sin(phi0), cx, cy, R));
    }

    sCtx.beginPath();
    pts.forEach((p, i) => i === 0 ? sCtx.moveTo(p.px, p.py) : sCtx.lineTo(p.px, p.py));
    sCtx.closePath();
    sCtx.fillStyle = ACCENT_FILL;
    sCtx.fill();
    sCtx.lineWidth = 2;
    sCtx.strokeStyle = ACCENT;
    sCtx.stroke();

    for (let rIdx = 1; rIdx < height; rIdx++) {
      const y = (rIdx / height) * 2 - 1, rad = Math.sqrt(Math.max(0, 1 - y * y));
      sCtx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * 2 * Math.PI;
        const p = project3D(rad * Math.cos(a), y, rad * Math.sin(a), cx, cy, R);
        i === 0 ? sCtx.moveTo(p.px, p.py) : sCtx.lineTo(p.px, p.py);
      }
      sCtx.strokeStyle = rIdx === height / 2 ? MUTED : LINE;
      sCtx.lineWidth = rIdx === height / 2 ? 1.4 : 0.9;
      sCtx.globalAlpha = rIdx === height / 2 ? 0.65 : 0.45;
      sCtx.stroke();
      sCtx.globalAlpha = 1;
    }

    for (let cIdx = 0; cIdx < width; cIdx++) {
      const a = (cIdx / width) * 2 * Math.PI;
      sCtx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const y = -1 + 2 * (i / 32), rad = Math.sqrt(Math.max(0, 1 - y * y));
        const p = project3D(rad * Math.cos(a), y, rad * Math.sin(a), cx, cy, R);
        i === 0 ? sCtx.moveTo(p.px, p.py) : sCtx.lineTo(p.px, p.py);
      }
      sCtx.strokeStyle = LINE;
      sCtx.lineWidth = 0.9;
      sCtx.globalAlpha = 0.5;
      sCtx.stroke();
      sCtx.globalAlpha = 1;
    }

    sCtx.beginPath();
    sCtx.arc(cx, cy, R, 0, Math.PI * 2);
    sCtx.strokeStyle = MUTED;
    sCtx.lineWidth = 1.4;
    sCtx.stroke();

    const origin = project3D(0, 0, 0, cx, cy, R);
    const axes = [
      { v: [1.16, 0, 0], t: '+X' },
      { v: [0, 1.16, 0], t: '+Y' },
      { v: [0, 0, 1.16], t: '+Z' }
    ];
    sCtx.font = '18px "JetBrains Mono", monospace';
    axes.forEach(ax => {
      const tip = project3D(ax.v[0], ax.v[1], ax.v[2], cx, cy, R);
      sCtx.beginPath();
      sCtx.setLineDash([4, 4]);
      sCtx.moveTo(origin.px, origin.py);
      sCtx.lineTo(tip.px, tip.py);
      sCtx.strokeStyle = LINE;
      sCtx.lineWidth = 1.2;
      sCtx.stroke();
      sCtx.setLineDash([]);
      sCtx.fillStyle = MUTED;
      sCtx.fillText(ax.t, tip.px + 6, tip.py + 5);
    });

    const rayTip = project3D(dirX, dirY, dirZ, cx, cy, R);
    sCtx.beginPath();
    sCtx.moveTo(origin.px, origin.py);
    sCtx.lineTo(rayTip.px, rayTip.py);
    sCtx.strokeStyle = ACCENT;
    sCtx.lineWidth = 3.5;
    sCtx.stroke();

    sCtx.beginPath();
    sCtx.arc(rayTip.px, rayTip.py, 6.5, 0, Math.PI * 2);
    sCtx.fillStyle = INK;
    sCtx.fill();
    sCtx.lineWidth = 2.5;
    sCtx.strokeStyle = ACCENT;
    sCtx.stroke();

    sCtx.fillStyle = INK;
    sCtx.font = 'bold 20px "JetBrains Mono", monospace';
    sCtx.fillText(`#${activeBin}`, rayTip.px + 10, rayTip.py - 8);
  }

  function drawGrid(u, v, width, height, activeCol, activeRow, activeBin) {
    const W = gridCv.width, H = gridCv.height;
    gCtx.clearRect(0, 0, W, H);

    const padL = 58, padR = 32, padT = 22, padB = 38;
    const gw = W - padL - padR, gh = H - padT - padB;
    const cellW = gw / width, cellH = gh / height;

    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const x = padL + c * cellW;
        const y = padT + (height - 1 - r) * cellH;
        const idx = c + width * r;
        const hit = (c === activeCol && r === activeRow);

        if (hit) {
          gCtx.fillStyle = ACCENT_FILL;
          gCtx.fillRect(x, y, cellW, cellH);
        }
        gCtx.strokeStyle = DIM;
        gCtx.lineWidth = 1;
        gCtx.strokeRect(x, y, cellW, cellH);

        if (cascade <= 1) {
          gCtx.fillStyle = hit ? INK : MUTED;
          gCtx.font = hit
            ? `bold ${cascade === 0 ? 20 : 15}px "JetBrains Mono", monospace`
            : `${cascade === 0 ? 18 : 14}px "JetBrains Mono", monospace`;
          gCtx.textAlign = 'right';
          gCtx.textBaseline = 'top';
          gCtx.fillText(`${idx}`, x + cellW - 10, y + 8);
        }
      }
    }

    gCtx.save();
    gCtx.strokeStyle = LINE;
    gCtx.lineWidth = 1.8;
    gCtx.setLineDash([6, 4]);
    for (let c = 1; c < 4; c++) {
      const x = padL + (c / 4) * gw;
      gCtx.beginPath(); gCtx.moveTo(x, padT); gCtx.lineTo(x, padT + gh); gCtx.stroke();
    }
    const midY = padT + 0.5 * gh;
    gCtx.beginPath(); gCtx.moveTo(padL, midY); gCtx.lineTo(padL + gw, midY); gCtx.stroke();
    gCtx.restore();

    const hx = padL + activeCol * cellW;
    const hy = padT + (height - 1 - activeRow) * cellH;
    gCtx.strokeStyle = ACCENT;
    gCtx.lineWidth = 2.8;
    gCtx.strokeRect(hx, hy, cellW, cellH);

    const px = padL + u * gw, py = padT + (1 - v) * gh;
    gCtx.save();
    gCtx.setLineDash([4, 4]);
    gCtx.strokeStyle = ACCENT;
    gCtx.lineWidth = 1.4;
    gCtx.beginPath();
    gCtx.moveTo(px, py); gCtx.lineTo(px, padT + gh);
    gCtx.moveTo(px, py); gCtx.lineTo(padL, py);
    gCtx.stroke();
    gCtx.restore();

    gCtx.beginPath();
    gCtx.arc(px, py, 6, 0, Math.PI * 2);
    gCtx.fillStyle = INK;
    gCtx.fill();
    gCtx.lineWidth = 2.5;
    gCtx.strokeStyle = ACCENT;
    gCtx.stroke();

    if (cascade >= 2) {
      gCtx.fillStyle = INK;
      gCtx.font = 'bold 16px "JetBrains Mono", monospace';
      gCtx.textAlign = u > 0.85 ? 'right' : 'left';
      gCtx.textBaseline = v > 0.85 ? 'top' : 'bottom';
      gCtx.fillText(`#${activeBin}`, px + (u > 0.85 ? -10 : 10), py + (v > 0.85 ? 10 : -10));
    }

    gCtx.fillStyle = MUTED;
    gCtx.font = '16px "JetBrains Mono", monospace';
    gCtx.textAlign = 'center';
    gCtx.textBaseline = 'top';
    [[0, '0°'], [0.25, '90°'], [0.5, '180°'], [0.75, '270°'], [1, '360°']].forEach(([tu, label]) => {
      gCtx.fillText(label, padL + tu * gw, padT + gh + 10);
    });

    gCtx.textAlign = 'right';
    gCtx.textBaseline = 'middle';
    gCtx.fillText('+1', padL - 10, padT);
    gCtx.fillText('0', padL - 10, padT + gh * 0.5);
    gCtx.fillText('-1', padL - 10, padT + gh);
  }

  function selectTab(nextTab, focus = false) {
    cascade = Number(nextTab.dataset.c);
    tabs.forEach(t => {
      const sel = t === nextTab;
      t.setAttribute('aria-selected', String(sel));
      t.tabIndex = sel ? 0 : -1;
    });
    if (focus) nextTab.focus();
    render();
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      selectTab(tabs[next], true);
    });
  });

  $('phi').addEventListener('input', render);
  $('dir-y').addEventListener('input', render);
  render();
})();
</script>
```


## 总阶段


```
Stage 0: PREPARE  → 清空当帧活跃探针计数，回收过期哈希槽位
Stage 1: TRACE    → 屏幕分块发射主射线，世界空间求交并计算命中点直接光
Stage 2: GATHER   → 根据射线起点坐标，在哈希表中激活 C0 探针
Stage 3: PARENTS  → 由活跃子探针自底向上（C0→C1→C2→C3）派生并激活父级探针
Stage 4: DEPOSIT  → 将每条射线的局部辐亮度 L 与透射率 T 定点原子累加到各级方向桶
Stage 5: MERGE    → 间接调度活跃探针，由远及近（C3→C2→C1→C0）合并区间与邻居方向桶
Stage 6: RECEIVER → 光栅化深度匹配提取可见表面的漫反射率 ρ = albedo × (1 - metallic)
Stage 7: APPLY    → 逐像素三线性采样 C0 探针，计算余弦加权辐照度并叠加回 HDR 颜色缓冲
```


//todo




# 历史累计

我们需要复用历史帧的数据，来获得更多样本。原来我们只在方向桶中存储了辐亮度 L 和投射率 T，现在我们额外存储一个有效样本权重 W。

首先，这个权重需要沿时间衰减：

```c
W_old = W_history * pow(retention, 间隔帧数);
```

本帧的权重 `W_current` 为本帧落入该方向桶的光线数量。然后我们对新旧数据 L 和 T 进行加权平均，得到 `L_new, T_new`。新的历史权重则是 `W_new = W_old + W_current`。

# 多次反射



## 为什么高层的 Radiance 可以传递到低层？

回顾一下之前合并的部分，我们更新 C0 的时候，会取 8 个邻近的 C1 的探针，并用其 4 个有效方向更新 C0 中的数据。

这个过程本质上是重新模拟了一边光的传播。因为在之前的注入过程中，我们的 C0 只负责记录 0.6m 以内的追踪结果。合并过程的物理直觉大概是：

- C3 -> C2：将 9.6 米外的 Radiance 注入 C2
- C2 -> C1：将 2.4 米外的 Radiance 注入 C1
- C1 -> C0：将 0.6 米外的 Radiance 注入 C0

注意，我们的透射率总是在尽可能低的层级保存的，因为我们在要在离表面最近的探针记录才记录透射率，以相对正确的近似可见性。此外，更低的层级探针密度更高，可以更好地表达可见性，这使得 SRC 在可见性上不会带来特别严重的走样。

# SRC 做间接光体积渲染

SRC 可以低成本做间接光的均匀雾或解析高度雾。只要在每次合并时将 T 设为一个常数值即可。

如果想要做复杂的形状，就需要更多查询。


