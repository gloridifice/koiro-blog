
```toml
title = "符合感知的色彩模型：从 RGB 到 OKLab & OKLCH"
summary = "本文从人眼的视锥响应讲起，简单介绍了线性 RGB 到 OKLab 和 OKLCH 的转换过程。另外做了色轮和方形色板两种取色器，用来比较 sRGB 和 OKLCH 的取色效果。"
ai-translation = false
```

如果你用过 Godot，那你一定见过下面这样的取色器。

![Godot 中的取色器](<./images/Pasted image 20261210143545.jpg>)

图里是 Godot 的 [OKHSL 圆形取色器](https://docs.godotengine.org/en/stable/classes/class_colorpicker.html#enum-colorpicker-pickershape)。OKHSL 和 OKLCH 都基于 OKLab，但明度和饱和度的刻度不同。下面的色轮用 OKHSL 和 sRGB 对比。

```html component
<title>RGB 与 OKHSL 取色器 · 色轮版</title>
<meta name="koiro-width" content="960">
<main class="kc-root" id="picker" aria-label="RGB 与 OKHSL 色轮">
  <p class="kc-error" role="alert" hidden>未能加载取色器脚本 oklab-shared.js。</p>
  <noscript>启用 JavaScript 后可使用取色器。</noscript>
</main>
<script src="./oklab-shared.js"></script>
<script>
  const picker = document.getElementById('picker');
  if (window.Oklab) Oklab.mountPicker(picker, { layout: 'wheel', space: 'okhsl', initialColor: '#FFE8C2' });
  else picker.querySelector('[role="alert"]').hidden = false;
</script>
```

可以看到 OKHSL 的色相变化更均匀。同时，在同一明度值下，颜色的感知明度更一致。不过其也有一些特性，例如在高明度的时候，你会发现黄色和绿色的饱和度更高。这是因为人眼本身就对中长波段的光更敏感，因此在同等饱和度下，覆盖中长波段的颜色明度会更高。

```html component
<title>RGB 与 OKHSL 取色器 · 方形色板版</title>
<meta name="koiro-width" content="960">
<main class="kc-root" id="picker" aria-label="RGB 与 OKHSL 方形色板">
  <p class="kc-error" role="alert" hidden>未能加载取色器脚本 oklab-shared.js。</p>
  <noscript>启用 JavaScript 后可使用取色器。</noscript>
</main>
<script src="./oklab-shared.js"></script>
<script>
  const picker = document.getElementById('picker');
  if (window.Oklab) Oklab.mountPicker(picker, { layout: 'square', space: 'okhsl' });
  else picker.querySelector('[role="alert"]').hidden = false;
</script>
```

在方形取色器中，你能明显感觉到 sRGB 取色器高饱和度集中在了垂直中央、水平右端的区域，同时底部色相条不同角度的颜色对比更加强烈，面积也不均匀，例如黄色和品红色还有青色面积很小，绿色和蓝色面积更大。OKHSL 则更均匀，感知亮度也更一致。

我对 OK 这个色彩空间产生了好奇。它是怎么得来的？

先来澄清一下基本概念，常见的 OK 色彩空间有 OKLab、OKLCH 和 OKHSL，前者在笛卡尔坐标系，后两者在柱坐标系。

- Lab 指明度、红绿分量 a、蓝黄分量 b，这种分类方式很早就存在，例如 CIELAB 模型
- LCH 分别指明度、色度、色相，该空间可由 Lab 变换到柱坐标系得来
- HSL 分别对应色相、饱和度、明度，该空间可由 LCH 重定标 L 和 C 项得来

> OK 就是 Okay，其作者 Björn Ottosson 在采访中解释过 OKLab 这个命名：「一种类似 Lab，但足够好用的色彩空间」。

人眼中有三种视锥细胞，分别对长、中、短波敏感。下文中，L、M、S 分别是 long、medium、short 的缩写，指三类视锥细胞对长波、中波和短波的相对敏感程度。

```html component
<title>人眼视锥响应</title>
<figure class="kc-root" style="max-width: 460px; margin: 0 auto">
  <svg viewBox="0 0 420 180" role="img" aria-labelledby="cone-title cone-desc" style="display: block; width: 100%; height: auto">
    <title id="cone-title">S、M、L 视锥细胞的归一化响应</title>
    <desc id="cone-desc">按 5 nm 采样，S、M、L 三条曲线的最高点分别位于 445、545、570 nm。M 和 L 的敏感波段大幅重叠。</desc>
    <path d="M48 42H388 M48 72H388 M48 102H388" fill="none" stroke="var(--kc-control-line)" stroke-dasharray="4 4"/>
    <path d="M48 24V132H388" fill="none" stroke="var(--kc-muted)"/>
    <!-- Each point is (5 nm steps from 400 nm, sensitivity × 1000). S is undefined beyond 615 nm. -->
    <g transform="translate(48 132) scale(5.6666667 -0.1)" fill="none" stroke-width="2.5" stroke-linejoin="round">
      <polyline stroke="#6395ff" vector-effect="non-scaling-stroke" points="0,57 1,122 2,233 3,381 4,544 5,674 6,803 7,904 8,991 9,992 10,955 11,860 12,787 13,738 14,646 15,516 16,390 17,290 18,212 19,161 20,123 21,89 22,61 23,43 24,29 25,19 26,13 27,8 28,5 29,3 30,2 31,1 32,1 33,0 34,0 35,0 36,0 37,0 38,0 39,0 40,0 41,0 42,0 43,0"/>
      <polyline stroke="#45cb83" vector-effect="non-scaling-stroke" points="0,2 1,5 2,9 3,15 4,22 5,30 6,39 7,52 8,65 9,76 10,87 11,98 12,116 13,145 14,176 15,205 16,236 17,268 18,304 19,357 20,428 21,516 22,616 23,719 24,817 25,886 26,936 27,969 28,995 29,997 30,977 31,957 32,918 33,873 34,814 35,740 36,653 37,573 38,493 39,411 40,334 41,265 42,205 43,156 44,117 45,86 46,62 47,44 48,31 49,22 50,15 51,11 52,7 53,5 54,3 55,2 56,2 57,1 58,1 59,1 60,0"/>
      <polyline stroke="#f27676" vector-effect="non-scaling-stroke" points="0,2 1,5 2,9 3,13 4,18 5,23 6,28 7,34 8,40 9,45 10,50 11,55 12,65 13,81 14,99 15,119 16,140 17,164 18,192 19,233 20,289 21,360 22,444 23,536 24,629 25,705 26,771 27,826 28,881 29,919 30,940 31,966 32,981 33,994 34,1000 35,992 36,969 37,956 38,928 39,886 40,834 41,775 42,706 43,631 44,554 45,480 46,401 47,328 48,266 49,213 50,165 51,125 52,93 53,69 54,50 55,36 56,25 57,18 58,12 59,8 60,6"/>
    </g>
    <g text-anchor="middle" font-size="16" font-weight="600">
      <text x="99" y="23" fill="#6395ff">S</text><text x="212" y="23" fill="#45cb83">M</text><text x="241" y="23" fill="#f27676">L</text>
    </g>
    <g fill="var(--kc-muted)" text-anchor="middle" font-size="15">
      <text x="48" y="151">400</text><text x="161" y="151">500</text><text x="275" y="151">600</text><text x="388" y="151">700</text>
      <text x="218" y="174">波长（nm）</text>
      <text transform="translate(20 80) rotate(-90)">归一化响应</text>
    </g>
  </svg>
  <figcaption class="kc-caption" style="justify-content: center">CIE 2006 · 2° 视场 · 每 5 nm 一个采样点</figcaption>
</figure>
```
 图：[CIE 2006 的 2° 视场视锥响应数据（按能量计）](https://cie.co.at/datatable/cie-2006-lms-cone-fundamentals-2-field-size-terms-energy)

如果入射光光谱的功率为 \(P(\lambda)\)，我们对其积分在可见光波段，在波长 $\lambda$ 上进行积分就可以的到三个响应值。
\[  \begin{aligned} l&=\int P(\lambda)\bar l(\lambda)\,d\lambda\\ m&=\int P(\lambda)\bar m(\lambda)\,d\lambda\\ s&=\int P(\lambda)\bar s(\lambda)\,d\lambda \end{aligned} \]
我们的显示器也可以控制三种波长 R G B 的光的强弱，它们就是根据人眼色视锥细胞选择的。理想情况下，可以把其想象成冲击函数。

```html component
<title>理想显示器的 RGB 光谱</title>
<figure class="kc-root" style="max-width: 460px; margin: 0 auto">
  <svg viewBox="0 0 420 180" role="img" aria-labelledby="impulse-title impulse-desc" style="display: block; width: 100%; height: auto">
    <title id="impulse-title">理想化的 RGB 光谱：三根冲击</title>
    <desc id="impulse-desc">每个原色只发出单一波长的光，蓝、绿、红依次位于短波到长波。位置和强度为示意。</desc>
    <path d="M48 24V132H388" fill="none" stroke="var(--kc-muted)"/>
    <g fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path stroke="#6395ff" d="M116 132V61 M109 71L116 61L123 71"/>
      <path stroke="#45cb83" d="M195 132V35 M188 45L195 35L202 45"/>
      <path stroke="#f27676" d="M309 132V49 M302 59L309 49L316 59"/>
    </g>
    <g text-anchor="middle" font-size="16" font-weight="600">
      <text x="116" y="52" fill="#6395ff">B</text><text x="195" y="26" fill="#45cb83">G</text><text x="309" y="40" fill="#f27676">R</text>
    </g>
    <g fill="var(--kc-muted)" text-anchor="middle" font-size="15">
      <text x="48" y="151">400</text><text x="161" y="151">500</text><text x="275" y="151">600</text><text x="388" y="151">700</text>
      <text x="218" y="174">波长（nm）</text>
      <text transform="translate(20 80) rotate(-90)">光谱功率</text>
    </g>
  </svg>
</figure>
```

实际显示器并不理想，它们是三个光谱带。

```html component
<title>显示器的 RGB 光谱带</title>
<figure class="kc-root" style="max-width: 460px; margin: 0 auto">
  <svg viewBox="0 0 420 180" role="img" aria-labelledby="bands-title bands-desc" style="display: block; width: 100%; height: auto">
    <title id="bands-title">RGB 三个原色各占一段波长</title>
    <desc id="bands-desc">蓝、绿、红各有一条带宽不为零的曲线。峰值和带宽为示意，非特定显示器的实测数据。</desc>
    <path d="M48 24V132H388" fill="none" stroke="var(--kc-muted)"/>
    <g stroke-width="3" stroke-linejoin="round" fill-opacity=".13">
      <path fill="#6395ff" stroke="#6395ff" d="M68 132C94 132 97 66 116 66C135 66 138 132 164 132Z"/>
      <path fill="#45cb83" stroke="#45cb83" d="M127 132C160 132 171 36 195 36C219 36 230 132 263 132Z"/>
      <path fill="#f27676" stroke="#f27676" d="M254 132C284 132 288 58 309 58C330 58 334 132 364 132Z"/>
    </g>
    <g text-anchor="middle" font-size="16" font-weight="600">
      <text x="116" y="57" fill="#6395ff">B</text><text x="195" y="27" fill="#45cb83">G</text><text x="309" y="49" fill="#f27676">R</text>
    </g>
    <g fill="var(--kc-muted)" text-anchor="middle" font-size="15">
      <text x="48" y="151">400</text><text x="161" y="151">500</text><text x="275" y="151">600</text><text x="388" y="151">700</text>
      <text x="218" y="174">波长（nm）</text>
      <text transform="translate(20 80) rotate(-90)">光谱功率</text>
    </g>
  </svg>
  <figcaption class="kc-caption" style="justify-content: center">波峰和带宽均为示意</figcaption>
</figure>
```

我们还不知道三个光谱带函数是什么，暂且将其写作：$P_R(\lambda), P_G(\lambda), P_B(\lambda)$ 。我们知道的是，它们是与设备有关的，同时，是亮度无关的（几乎是！）。我们将亮度写作乘以一个系数 r / g / b，最终公式为：
\[ P(\lambda)=rP_R(\lambda)+gP_G(\lambda)+bP_B(\lambda) \]
由于 $P_R(\lambda), P_G(\lambda), P_B(\lambda)$ 几乎是亮度独立的，因此对于同一个设备（的同一个配置），三个函数的积分结果是常数，我们用 $k$ 来表示。将常数代入前面的积分结果（例如对 $l$ 细胞）：
\[ l=k_{lR}r+k_{lG}g+k_{lB}b \]
这是个线性变换，我想你们知道接下来要发生什么了。对三种视锥细胞分别执行，就可以写成矩阵的形式：
\[ \begin{bmatrix}l\\m\\s\end{bmatrix} = \begin{bmatrix} k_{lR}&k_{lG}&k_{lB}\\ k_{mR}&k_{mG}&k_{mB}\\ k_{sR}&k_{sG}&k_{sB} \end{bmatrix} \begin{bmatrix}r\\g\\b\end{bmatrix} \]
我们称中间的变换矩阵为 $M_{rgb \to lms}$ ：
\[ \begin{bmatrix}l\\m\\s\end{bmatrix} = M_{rgb \to lms}\begin{bmatrix}r\\g\\b\end{bmatrix} \]
至此我们得到了线性的视锥感知响应控制值 $LMS$。不过人眼对亮度的感知不是线性的，而是近似指数或对数。不过，OKLab 并没有直接使用上述视锥响应，而是借用了这个数学结构，通过数值优化得到一个近似视锥响应的空间。下文中的 $LMS$ 均指这个近似空间。

由于人眼对亮度的感知并不是线性的，OKLab 的作者对这三个分量分别做了幂函数变换：
$$  \begin{bmatrix} l'\\m'\\s' \end{bmatrix} =\begin{bmatrix} \sqrt[3] l\\\sqrt[3] m\\\sqrt[3]s \end{bmatrix} $$
这里的指数为 $\frac{1}{3}$ 是一个拟合出来的结果，下文会具体介绍。

> 准确来说，作者将指数作为参数，参与优化。得到了 0.323 的数字，后将其固定为 1/3，作为约束，继续优化矩阵参数

至此，我们已经得到了一个符合人眼感知的色彩空间了。不过，目前为止，我们还没有一个符合人类操作直觉的控制项。现在的 $lms$ 的操作体验和 RGB 类似，中性灰在色彩空间的正对角线上。见下图，也就是三个轴值相等时为中性灰。

> 之所以中性灰在仍然对角线上，是因为 $M_{rgb \to lms}$ 矩阵的每一行元素非负且和约等于 1。这个性质也使得 l/m/s 的范围保持在 0~1 之间。

```html component
<title>l′m′s′ 空间的中性灰</title>
<style>
  .lms-cube { max-width: 420px; margin: 0 auto; padding: 4px; }
  .lms-cube svg { display: block; width: 100%; height: auto; cursor: grab; touch-action: none; user-select: none; }
  .lms-cube svg[data-dragging] { cursor: grabbing; }
  .lms-cube .edge { stroke: var(--kc-muted); stroke-opacity: .65; }
  .lms-cube .edge[data-back] { stroke-opacity: .38; stroke-dasharray: 4 4; }
  .lms-cube .axis { stroke: var(--kc-ink); stroke-width: 1.6; }
  .lms-cube .diagonal { stroke: var(--kc-accent); stroke-width: 2; }
  .lms-cube .dots { stroke: var(--kc-muted); stroke-width: 1.1; }
  .lms-cube .axis-labels {
    fill: var(--kc-ink); stroke: var(--kc-canvas); stroke-width: 3; paint-order: stroke;
    text-anchor: middle; dominant-baseline: central; font: 16px var(--kc-mono);
  }
  .lms-cube figcaption { margin-top: 4px; text-align: center; font-size: 13px; }
</style>
<figure class="kc-root lms-cube">
  <svg viewBox="0 0 340 252" role="img" tabindex="0" aria-labelledby="neutral-title" aria-describedby="neutral-desc cube-help" hidden>
    <title id="neutral-title">l′m′s′ 空间里从黑到白的对角线</title>
    <desc id="neutral-desc">三个轴的范围均为 0 到 1。黑位于原点，白位于三个分量都等于 1 的位置。中性灰沿立方体的体对角线分布。</desc>
    <g class="edges"></g>
    <g class="axes"></g>
    <line class="diagonal"/>
    <g class="dots"></g>
    <g class="axis-labels"><text>l′</text><text>m′</text><text>s′</text></g>
  </svg>
  <figcaption id="cube-help" hidden>拖动图形或用方向键旋转</figcaption>
  <noscript><p>启用 JavaScript 后可查看并旋转立方体。</p></noscript>
</figure>
<script>
(() => {
  const cube = document.querySelector('.lms-cube');
  const svg = cube.querySelector('svg');
  const edges = svg.querySelector('.edges'), axes = svg.querySelector('.axes');
  const dots = svg.querySelector('.dots');
  const labels = [...svg.querySelectorAll('.axis-labels text')];
  const diagonal = svg.querySelector('.diagonal');
  let yaw = .63, pitch = .36;
  let drag;

  function set(node, attributes) {
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  }
  function element(parent, tag, attributes) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    set(node, attributes);
    parent.append(node);
    return node;
  }
  function line(node, [x1, y1], [x2, y2]) {
    set(node, { x1, y1, x2, y2 });
  }

  const vertices = Array.from({ length: 8 }, (_, i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1]);
  const segments = vertices.flatMap((from, i) => from.flatMap((v, axis) => {
    if (v) return [];
    const node = i ? element(edges, 'line', { class: 'edge' }) : element(axes, 'line', { class: 'axis' });
    return { node, i, axis, end: i | (1 << axis) };
  }));
  const grays = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10, linear = t ** 3;
    const intensity = Math.round(255 * (linear <= .0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - .055));
    const node = element(dots, 'circle', { r: i === 0 || i === 10 ? 5 : 3.6, fill: `rgb(${intensity} ${intensity} ${intensity})` });
    return { t, node };
  });

  function render() {
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    // Orthographic projection of the unit cube, rotated around its center.
    const towardsCamera = [-sinY * cosP, -cosY * cosP, sinP];
    function project([l, m, s]) {
      const x = l - .5, y = m - .5, z = s - .5;
      return [170 + 126 * (x * cosY - y * sinY), 126 - 126 * (z * cosP + (x * sinY + y * cosY) * sinP)];
    }
    const points = vertices.map(project);
    for (const { node, i, axis, end } of segments) {
      line(node, points[i], points[end]);
      // An edge is behind the cube if neither adjacent face faces the camera.
      node.toggleAttribute('data-back', vertices[i].every((v, j) => j === axis || (2 * v - 1) * towardsCamera[j] <= 0));
    }
    labels.forEach((label, axis) => {
      const [x, y] = points[1 << axis];
      const distance = Math.hypot(x - 170, y - 126) || 1;
      set(label, { x: x + 14 * (x - 170) / distance, y: y + 14 * (y - 126) / distance });
    });
    line(diagonal, points[0], points[7]);
    for (const { t, node } of grays) {
      const [cx, cy] = project([t, t, t]);
      set(node, { cx, cy });
    }
    const darkEndIsCloser = towardsCamera.reduce((sum, v) => sum + v, 0) < 0;
    dots.append(...(darkEndIsCloser ? grays.slice().reverse() : grays).map(({ node }) => node));
  }

  function rotate(dx, dy) {
    yaw = (yaw + dx) % (2 * Math.PI);
    pitch = Math.max(-1.4, Math.min(1.4, pitch + dy));
    render();
  }
  svg.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    svg.setPointerCapture(event.pointerId);
    svg.toggleAttribute('data-dragging', true);
  });
  svg.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    rotate((event.clientX - drag.x) * .012, (event.clientY - drag.y) * .012);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  svg.addEventListener('lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    svg.removeAttribute('data-dragging');
  });
  svg.addEventListener('keydown', event => {
    const direction = { ArrowLeft: [-.13, 0], ArrowRight: [.13, 0], ArrowUp: [0, -.13], ArrowDown: [0, .13] }[event.key];
    if (!Array.isArray(direction)) return;
    event.preventDefault();
    rotate(...direction);
  });
  render();
  svg.removeAttribute('hidden');
  cube.querySelector('figcaption').hidden = false;
})();
</script>
```

```html component
<title>l′m′s′ 取色器</title>
<style>
  .axis-picker { --picker-padding: 12px; max-width: 460px; margin: 0 auto; }
  .axis-picker .swatch { display: flex; align-items: flex-end; gap: 8px; min-height: 92px; padding: var(--picker-padding); background: #ed6354; border-radius: 5px 5px 0 0; }
  .axis-picker .gamut-note { margin-left: auto; padding: 0 4px; border-radius: 3px; background: #171717; color: #fff; font-size: 11px; text-align: right; }
  .axis-picker .hex { flex: none; padding: 2px 8px; border-radius: 4px; background: #171717; color: #fff; font: 13px/1.65 var(--kc-mono); }
  .axis-picker .kc-controls { grid-template-columns: max-content minmax(0, 1fr) max-content; gap: 2px 8px; padding: var(--picker-padding); }
  .axis-picker .kc-field { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center; }
  .axis-picker .kc-field > label { margin: 0; line-height: 1.35; }
  .axis-picker .kc-field > output { min-width: 6ch; line-height: 1.4; text-align: right; }
  .axis-picker .kc-field > :is(.kc-slider, .kc-range) { height: 18px; }
  @media (pointer: coarse) { .axis-picker .kc-field > :is(.kc-slider, .kc-range) { min-height: 20px; } }
  .axis-picker .kc-switch { grid-column: 1 / -1; }
</style>
<main class="kc-root kc-panel axis-picker">
  <div class="swatch"><output class="hex" for="l m s" aria-live="off">#ED6354</output><small class="gamut-note" hidden>超出 sRGB，预览已裁剪</small></div>
  <div class="kc-controls">
    <div class="kc-field">
      <label for="l">l′ 长波响应</label>
      <input class="kc-range" id="l" type="range" min="0" max="1" step="0.001" value="0.75">
      <output for="l" aria-live="off">0.750</output>
    </div>
    <div class="kc-field">
      <label for="m">m′ 中波响应</label>
      <input class="kc-range" id="m" type="range" min="0" max="1" step="0.001" value="0.65">
      <output for="m" aria-live="off">0.650</output>
    </div>
    <div class="kc-field">
      <label for="s">s′ 短波响应</label>
      <input class="kc-range" id="s" type="range" min="0" max="1" step="0.001" value="0.55">
      <output for="s" aria-live="off">0.550</output>
    </div>
    <label class="kc-switch"><input type="checkbox" id="neutral">联动三个分量，只选中性灰</label>
  </div>
  <noscript><p class="kc-error">启用 JavaScript 后可使用取色器。</p></noscript>
</main>
<script>
(() => {
  const sliders = [...document.querySelectorAll('.kc-range')];
  const neutral = document.querySelector('#neutral');
  function render() {
    const [l, m, s] = sliders.map(input => {
      document.querySelector(`output[for="${input.id}"]`).value = input.valueAsNumber.toFixed(3);
      return input.valueAsNumber ** 3;
    });
    const rgb = [4.0767416621*l - 3.3077115913*m + 0.2309699292*s,
      -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
      -0.0041960863*l - 0.7034186147*m + 1.7076147010*s];
    document.querySelector('.gamut-note').hidden = rgb.every(v => v >= -1e-6 && v <= 1 + 1e-6);
    const hex = '#' + rgb.map(v => {
      v = Math.max(0, Math.min(1, v));
      const encoded = v <= 0.0031308 ? 12.92*v : 1.055*v**(1/2.4) - 0.055;
      return Math.round(255 * encoded).toString(16).padStart(2, '0');
    }).join('').toUpperCase();
    document.querySelector('.swatch').style.backgroundColor = hex;
    document.querySelector('.hex').value = hex;
  }
  function update(source) {
    if (neutral.checked) {
      const changed = sliders.filter(input => input.value !== source.value);
      for (const input of changed) input.value = source.value;
      for (const input of changed) input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    render();
  }
  for (const input of sliders) input.addEventListener('input', () => update(input));
  neutral.addEventListener('change', () => update(sliders[0]));
  render();
})();
</script>
```

在美术工作中，我们更常用 HSV 这样的柱坐标系模型，或者 Lab 这样的固定中性灰为一个轴的坐标系模型。所以在 LMS' 色彩空间（我们姑且简称为 OK 色彩空间）我们也可以变换到 Lab 模型和柱坐标系模型。

将 $LMS'$ 再做一次线性变换，就可以变换到 $OKLab$ 空间。
$$\mathbf{OKLab}= M_2 \mathbf{LMS'}$$
这个矩阵后面会介绍。如文章开始所说 Lab 模型中，L 为感知明度、a 为红绿对立分量、b 为黄蓝对立分量。

```html component
<title>OKLab 取色器</title>
<style>
  .axis-picker { --picker-padding: 12px; max-width: 460px; margin: 0 auto; }
  .axis-picker .swatch { display: flex; align-items: flex-end; gap: 8px; min-height: 92px; padding: var(--picker-padding); background: #808080; border-radius: 5px 5px 0 0; }
  .axis-picker .gamut-note { margin-left: auto; padding: 0 4px; border-radius: 3px; background: #171717; color: #fff; font-size: 11px; text-align: right; }
  .axis-picker .hex { flex: none; padding: 2px 8px; border-radius: 4px; background: #171717; color: #fff; font: 13px/1.65 var(--kc-mono); }
  .axis-picker .kc-controls { grid-template-columns: max-content minmax(0, 1fr) max-content; gap: 2px 8px; padding: var(--picker-padding); }
  .axis-picker .kc-field { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center; }
  .axis-picker .kc-field > label { margin: 0; line-height: 1.35; }
  .axis-picker .kc-field > output { min-width: 6ch; line-height: 1.4; text-align: right; }
  .axis-picker .kc-field > :is(.kc-slider, .kc-range) { height: 18px; }
  @media (pointer: coarse) { .axis-picker .kc-field > :is(.kc-slider, .kc-range) { min-height: 20px; } }
</style>
<main class="kc-root kc-panel axis-picker">
  <div class="swatch"><output class="hex" for="lightness a b" aria-live="off">#808080</output><small class="gamut-note" hidden>超出 sRGB，预览已裁剪</small></div>
  <div class="kc-controls">
    <div class="kc-field">
      <label for="lightness">L 感知明度</label>
      <input class="kc-range" id="lightness" type="range" min="0" max="1" step="0.001" value="0.6">
      <output id="lightness-value" for="lightness" aria-live="off">0.600</output>
    </div>
    <div class="kc-field">
      <label for="a">a 绿（−）↔ 红（+）</label>
      <input class="kc-range" id="a" type="range" min="-0.4" max="0.4" step="0.001" value="0">
      <output id="a-value" for="a" aria-live="off">0.000</output>
    </div>
    <div class="kc-field">
      <label for="b">b 蓝（−）↔ 黄（+）</label>
      <input class="kc-range" id="b" type="range" min="-0.4" max="0.4" step="0.001" value="0">
      <output id="b-value" for="b" aria-live="off">0.000</output>
    </div>
  </div>
  <p class="kc-error shared-script-error" role="alert" hidden>未能加载取色器脚本 oklab-shared.js。</p>
  <noscript><p class="kc-error">启用 JavaScript 后可使用取色器。</p></noscript>
</main>
<script src="./oklab-shared.js"></script>
<script>
(() => {
  const sliders = [...document.querySelectorAll('.kc-range')];
  if (typeof window.oklabToSrgb !== 'function') {
    document.querySelector('.shared-script-error').hidden = false;
    for (const input of sliders) input.disabled = true;
    return;
  }
  function render() {
    const [L, a, b] = sliders.map(input => {
      document.getElementById(input.id + '-value').value = input.valueAsNumber.toFixed(3);
      return input.valueAsNumber;
    });
    const { hex, inGamut } = window.oklabToSrgb(L, a, b);
    document.querySelector('.gamut-note').hidden = inGamut;
    document.querySelector('.swatch').style.backgroundColor = hex;
    document.querySelector('.hex').value = hex;
  }
  for (const input of sliders) input.addEventListener('input', render);
  render();
})();
</script>
```

在这个空间，中性灰被变换到了 L 轴上。当 a 和 b 都为 0 时，颜色为中性灰。

如果我们将 OKLab 变换到柱坐标系，就可以得到 $LMS'$ 版的 LCH 模型：OKLCH 模型。其中 LCH 分别对应 L 明度，C 色度，H 色相。将 OKLCH 做重定标得到 OKHSL。定标会重新映射感知明度和色度，色相保持不变：
$$
l = toe(L) \\
s = curve(C; L, H) \\
$$
```html component
<title>OKLCH 与 OKHSL 取色器</title>
<meta name="koiro-width" content="960">
<style>
  .axis-comparison { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(8px, 3vw, 24px); }
  .axis-comparison .axis-picker { --picker-padding: clamp(8px, 2vw, 12px); min-width: 0; }
  .axis-comparison h2 { margin: 0 0 6px; color: var(--kc-ink); font-size: 13px; }
  .axis-comparison > section { min-width: 0; }
  .axis-picker .swatch { display: flex; align-items: flex-end; gap: 8px; min-height: 92px; padding: var(--picker-padding); background: #df6446; border-radius: 5px 5px 0 0; }
  .axis-picker .gamut-note { margin-left: auto; padding: 0 4px; border-radius: 3px; background: #171717; color: #fff; font-size: 11px; text-align: right; }
  .axis-picker .hex { flex: none; padding: 2px 8px; border-radius: 4px; background: #171717; color: #fff; font: 13px/1.65 var(--kc-mono); }
  .axis-picker .kc-controls { grid-template-columns: max-content minmax(0, 1fr) max-content; gap: 2px 8px; padding: var(--picker-padding); }
  .axis-picker .kc-field { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center; }
  .axis-picker .kc-field > label { margin: 0; line-height: 1.35; }
  .axis-picker .kc-field > output { min-width: 6ch; line-height: 1.4; text-align: right; }
  .axis-picker .kc-field > :is(.kc-slider, .kc-range) { height: 18px; }
  @media (pointer: coarse) { .axis-picker .kc-field > :is(.kc-slider, .kc-range) { min-height: 20px; } }
  @media (max-width: 480px) {
    .axis-comparison .axis-picker .kc-controls { grid-template-columns: minmax(0, 1fr) auto; }
    .axis-comparison .axis-picker .kc-field > output { grid-column: 2; grid-row: 1; min-width: 0; }
    .axis-comparison .axis-picker .kc-field > :is(.kc-slider, .kc-range) { grid-column: 1 / -1; }
  }
</style>
<main class="kc-root axis-comparison">
<section aria-labelledby="axis-lch-title">
<h2 id="axis-lch-title">OKLCH</h2>
<div class="kc-panel axis-picker" id="axis-lch">
  <div class="swatch"><output class="hex" for="lightness chroma hue" aria-live="off">#DF6446</output><small class="gamut-note" hidden>超出 sRGB，预览已裁剪</small></div>
  <div class="kc-controls">
    <div class="kc-field">
      <label for="lightness">L 感知明度</label>
      <input class="kc-range" id="lightness" type="range" min="0" max="1" step="0.001" value="0.65">
      <output id="lightness-value" for="lightness" aria-live="off">0.650</output>
    </div>
    <div class="kc-field">
      <label for="chroma">C 色度</label>
      <input class="kc-range" id="chroma" type="range" min="0" max="0.4" step="0.001" value="0.16">
      <output id="chroma-value" for="chroma" aria-live="off">0.160</output>
    </div>
    <div class="kc-field">
      <label for="hue">H 色相（°）</label>
      <input class="kc-range" id="hue" type="range" min="0" max="360" step="1" value="35">
      <output id="hue-value" for="hue" aria-live="off">35°</output>
    </div>
  </div>
</div>
</section>
<section aria-labelledby="axis-hsl-title">
<h2 id="axis-hsl-title">OKHSL</h2>
<div class="kc-panel axis-picker" id="axis-hsl">
  <div class="swatch" style="background-color: #c78e7f"><output class="hex" for="hsl-lightness hsl-saturation hsl-hue" aria-live="off">#C78E7F</output></div>
  <div class="kc-controls">
    <div class="kc-field">
      <label for="hsl-lightness">L 明度</label>
      <input class="kc-range" id="hsl-lightness" type="range" min="0" max="1" step="0.001" value="0.65">
      <output id="hsl-lightness-value" for="hsl-lightness" aria-live="off">0.6500</output>
    </div>
    <div class="kc-field">
      <label for="hsl-saturation">S 饱和度</label>
      <input class="kc-range" id="hsl-saturation" type="range" min="0" max="1" step="0.0025" value="0.4">
      <output id="hsl-saturation-value" for="hsl-saturation" aria-live="off">0.4000</output>
    </div>
    <div class="kc-field">
      <label for="hsl-hue">H 色相（°）</label>
      <input class="kc-range" id="hsl-hue" type="range" min="0" max="360" step="1" value="35">
      <output id="hsl-hue-value" for="hsl-hue" aria-live="off">35°</output>
    </div>
  </div>
</div>
</section>
</main>
<p class="kc-root kc-error shared-script-error" role="alert" hidden>未能加载取色器脚本 oklab-shared.js。</p>
<noscript><p class="kc-root kc-error">启用 JavaScript 后可使用取色器。</p></noscript>
<script src="./oklab-shared.js"></script>
<script>
(() => {
  const lch = document.querySelector('#axis-lch');
  const hsl = document.querySelector('#axis-hsl');
  const lchInputs = [...lch.querySelectorAll('.kc-range')];
  const hslInputs = [...hsl.querySelectorAll('.kc-range')];
  if (typeof window.Oklab?.okhslToOklch !== 'function') {
    document.querySelector('.shared-script-error').hidden = false;
    for (const input of [...lchInputs, ...hslInputs]) input.disabled = true;
    return;
  }
  const read = inputs => inputs.map(input => input.valueAsNumber);
  let syncing = false;
  function syncPositions(source, target) {
    target.forEach((input, i) => {
      const { min, max, valueAsNumber } = source[i];
      const fraction = (valueAsNumber - Number(min)) / (Number(max) - Number(min));
      const old = input.value;
      input.valueAsNumber = Number(input.min) + fraction * (Number(input.max) - Number(input.min));
      if (input.value !== old) input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  function render(pane, inputs, precision, hex) {
    inputs.forEach((input, i) => {
      const v = input.valueAsNumber;
      document.getElementById(input.id + '-value').value = i === 2 ? `${v}°` : v.toFixed(precision);
    });
    pane.querySelector('.swatch').style.backgroundColor = hex;
    pane.querySelector('.hex').value = hex;
  }
  function preview(L, C, H) {
    const hue = (H % 360) * Math.PI / 180;
    return window.oklabToSrgb(L, C * Math.cos(hue), C * Math.sin(hue));
  }
  function sync(fromLch) {
    if (syncing) return;
    syncing = true;
    try {
      syncPositions(...(fromLch ? [lchInputs, hslInputs] : [hslInputs, lchInputs]));
      const { hex, inGamut } = preview(...read(lchInputs));
      const [l, s, h] = read(hslInputs);
      const okhsl = preview(...Oklab.okhslToOklch(h, s, l));
      lch.querySelector('.gamut-note').hidden = inGamut;
      render(lch, lchInputs, 3, hex);
      render(hsl, hslInputs, 4, okhsl.hex);
    } finally {
      syncing = false;
    }
  }
  for (const input of lchInputs) input.addEventListener('input', () => sync(true));
  for (const input of hslInputs) input.addEventListener('input', () => sync(false));
  sync(true);
})();
</script>
```

最终，如果只是想在软件中加入 OKLab，那使用最终转换公式即可：
$$
\mathbf{OKLab} =M_2\sqrt[3]{M_1\mathbf{RGB}}
$$
其中：
\[ M_1= \begin{bmatrix} 0.412221 & 0.536333 & 0.051446\\ 0.211903 & 0.680700 & 0.107397\\ 0.088302 & 0.281719 & 0.629979 \end{bmatrix} \]
$$ M_2= \begin{bmatrix} 0.210454 & 0.793618 & -0.004072\\ 1.977998 & -2.428592 & 0.450594\\ 0.025904 & 0.782772 & -0.808676 \end{bmatrix} $$
OKLab 转 OKLCH：
$$ \begin{aligned} L&=L\\ C&=\sqrt{a^2+b^2}\\ H&=\operatorname{atan2}(b,a) \end{aligned}  $$
完整的相互转换公式以 HLSL 代码的形式写在了 [附录](#附录) 中。

# 拟合

我想你和我一样好奇这些矩阵中的魔法数字是如何得到的。OKLab 的作者使用了数值优化的方法。如果你和我一样没有什么面对数值优化问题的经验，那一定会对下面的内容新鲜。

> 不过现今神经网络技术盛行，我想软件工作者朋友们应该有在接触机器学习的过程中了解过一些数值优化的知识吧

由于 RGB 是一个与设备有关的色彩空间，每个设备的 RGB 显色效果会有差异。我们需要一个与设备无关的色彩空间：XYZ。XYZ 与 RGB 也是一个线性映射关系，这个矩阵是与设备有关的。不过因为它们之间还是线性映射，因此引入 XYZ 并不会破坏我们之前的结论～
$$ \begin{bmatrix}x\\y\\z\end{bmatrix} = M_{rgb \to xyz}\begin{bmatrix}r\\g\\b\end{bmatrix} $$
也就是说，XYZ 与 LMS 仍然是线性映射关系：
\[ \begin{bmatrix}l\\m\\s\end{bmatrix} = M_1\begin{bmatrix}x\\y\\z\end{bmatrix} \]
OKLab 的作者首先定义了色彩模型：
$$ f(\mathbf{XYZ}) =M_2(M_1\mathbf{XYZ})^\gamma $$


这和我们上文用到的公式类似，不过现在我们并不知道 $M_2, M_1, \gamma$ 的值。

> 注意这里的 $M_1$ 和我们上文用到的 $M_1$ 值并不相同，我们借用相同的写法。
> 顺带一体，这个变换过程也是一个极小的全连接神经网络（MPL）。其有一个隐藏层，两个线性变换层，和一个非线性激活层。

OKLab 用了人眼感知上 L（明度）相同的数据集、C（色度）相同的数据集、H（色相）相同的数据集来拟合：

```html component
<title>OKLab 拟合数据集示意</title>
<svg class="kc-root" viewBox="0 0 440 304" role="img" aria-labelledby="fit-title" aria-describedby="fit-caption" style="display: block; width: 100%; max-width: 460px; height: auto; margin: 0 auto">
  <title id="fit-title">分别固定感知明度、色度和色相的三组示意色样</title>
  <g fill="var(--kc-ink)" font-size="15" font-weight="600">
    <text x="12" y="25">数据集 A：相同感知明度 L</text>
    <text x="12" y="115">数据集 B：相同感知色度 C</text>
    <text x="12" y="205">数据集 C：相同感知色相 H</text>
  </g>
  <g transform="translate(12 36)">
    <rect width="96.5" height="40" rx="5" fill="oklch(0.68 0.15 25)"/>
    <rect x="106.5" width="96.5" height="40" rx="5" fill="oklch(0.68 0.12 145)"/>
    <rect x="213" width="96.5" height="40" rx="5" fill="oklch(0.68 0.169 260)"/>
    <rect x="319.5" width="96.5" height="40" rx="5" fill="oklch(0.68 0.10 85)"/>
  </g>
  <g transform="translate(12 126)">
    <rect width="96.5" height="40" rx="5" fill="oklch(0.48 0.12 25)"/>
    <rect x="106.5" width="96.5" height="40" rx="5" fill="oklch(0.78 0.12 145)"/>
    <rect x="213" width="96.5" height="40" rx="5" fill="oklch(0.60 0.12 260)"/>
    <rect x="319.5" width="96.5" height="40" rx="5" fill="oklch(0.85 0.12 85)"/>
  </g>
  <g transform="translate(12 216)">
    <rect width="96.5" height="40" rx="5" fill="oklch(0.42 0.12 255)"/>
    <rect x="106.5" width="96.5" height="40" rx="5" fill="oklch(0.60 0.18 255)"/>
    <rect x="213" width="96.5" height="40" rx="5" fill="oklch(0.76 0.10 255)"/>
    <rect x="319.5" width="96.5" height="40" rx="5" fill="oklch(0.88 0.04 255)"/>
  </g>
  <text id="fit-caption" x="12" y="276" fill="var(--kc-muted)" font-size="12">以上为训练数据的概念示意，使用 OKLCH 生成，<tspan x="12" dy="16">并非原始实验样本。</tspan></text>
</svg>
```

> OKLab 的拟合使用了三组数据集，其中两组由已有的色貌模型 CAM16 计算生成（蒸馏），一组来自真实的人类视觉心理物理实验。CAM16 是 2016 发布的色貌模型，改进自 CIECAM02，色貌模型用于预测人在特定观察环境下对颜色的主观感知。

拟合的过程如下。作者没有明确说明使用了什么数值优化方法。我们推测其是一个基于梯度的优化过程（一种十分常见的数值优化方式）。

具体来说，我们先给两个矩阵与一个 $\gamma$ 的总计 9 + 9 + 1 = 19 个未知数随机赋值，然后计算与结果的误差（损失）。我们的目标是让误差最小，方法是根据误差调整 19 个未知数的值。

根据误差调整未知数的过程使用的方法叫做 **梯度下降法**。这个方法具体来说是这样的。

我们先定义一个损失函数 $E$，这个函数用于评估当前输出结果与预期输出结果的差异。不过，由于我们并不知道 OKLab 的理想输出结果，我们手上只有数据集。所有不能直接计算误差。

OKLab 作者用了一个有趣的方法：我们取数据集中任何两个感知明度 L 相同的颜色：A 和 B（XYZ 空间），将其用当前模型转换到 OKLCH（未训练）空间，得到两个输出颜色：C 和 D，然后交换 C 和 D 颜色的明度 L，得到 C' 和 D'。

因为 A 和 B 感知明度相同，如果模型正确，C 和 D 的 L 的值应该相等。

接着我们将 C' 和 D' 变换回 XYZ 空间，得到 A' 和 B' 颜色。之后就可以定义一个颜色对的损失为：
$$
e_i=\min(\Delta E_{00}(A,A'), \Delta E_{00}(B, B'))
$$
> $\Delta E_{00}$ 是 CIEDE2000 色差函数

整个数据集使用均方根误差 RMSE 合并。
\[ E_L=\sqrt{\frac{1}{N_L} \sum_{i=1}^{N_L}e_{L,i}^2} \]
类似的，对于色度和色相做相同的工作即可。

得到了三个属性的误差后，进行加权平均：
$$ E=w_LE_L+w_CE_C+w_HE_H $$
（原文没有公布这些权重值，不过我们也可以使用等权平均进行训练，见下文）

之后使用梯度下降法：
$$ x_{t+1}=x_t-\eta\frac{dE(x_t)}{dx} $$
经过足够轮次的训练，模型会逐渐收敛到我们理想的数值。为了确定输出的坐标系，作者加入了额外的约束条件。

## 约束条件

XYZ 空间的 D65 参考白的坐标是 $W = (0.950456,1,1.089058)$ 。

### 1. D65 映射到 (1,0,0)

- LMS 在 $(1,1,1)$ 是白色（D65 参考白）
- OKLab 在 $(1,0,0)$ 是白色（D65 参考白）

用公式表达就是：
$$
M_1 W=(1,1,1)^T, \ M_2(1,1,1)^T=(1,0,0)^T
$$
这个约束在优化器中体现为，我们让优化器算出矩阵每行前两个参数，第三个参数由约束条件计算。例如 $M_1$ 一行的三个参数为 $(u,v,w)$，那么：
$$
w=\frac{1-uW_x-vW_y}{W_z}
$$
> 由于我们只做了矩阵乘法，没有加偏置，黑色还是 (0, 0, 0)，不需要额外约束
### 2. 矩阵必须可逆

矩阵奇异的意思是矩阵没有逆矩阵。矩阵必须可逆，我们才能逆变换 OKLab 回 XYZ 空间。我们在训练过程中要求矩阵不接近奇异。

具体做法是：如果在某一步出现了不合格的矩阵，我们会退回到上一步，改用走半步和换方向的方式重试。如果重试多次失败，就会停止这次训练，认为训练失败。

### 3. 色相约束

| 正 b 轴对齐 CAM16 的黄色方向 |  ❌  |
| ------------------- | :-: |
| 50% 灰附近的明度与色度尺度校准   |  ❌  |
| 防止 sRGB 蓝色区域向内折叠    |  ❌  |
假设我们将整个 ab 平面旋转 30°，那么所有颜色的色相都会增加 30°，但是颜色之间的色相差并不会发生变化。之前定义的损失函数也不会发生变化。也就是说，我们的优化器并不知道哪个方向应该是黄色。因此，OKLab 的作者要求正 b 轴指向与 CAM16 相同的黄色方向。

在代码上，我们可以选取一个 CAM16 中的黄色，使用当前模型计算其色相角 h，然后将 ab 平面旋转 $\frac{\pi}{2}-h$：
$$
M_2'=
\begin{bmatrix}
1&0&0\\
0&\cos\theta&-\sin\theta\\
0&\sin\theta&\cos\theta
\end{bmatrix}
M_2
$$
这个约束并不需要重新训练模型。

### 4. 色度尺度

类似地，假设我们将所有颜色的 a 和 b 分量同时放大两倍，那么所有颜色的色度都会变成原来的两倍，但是之前定义的损失函数仍然不会发生变化。因此，我们还需要确定色度轴与明度轴之间的相对尺度。

OKLab 的作者要求在 50% 灰附近，沿明度轴和 ab 平面移动所产生的色差比例与 CIEDE2000 的预测一致。

在代码上，我们可以在中性灰附近，分别沿 L、a、b 轴移动一个很小的距离，使用 CIEDE2000 计算对应的感知色差。根据这些色差的比例，计算一个缩放系数 k，然后对 ab 平面进行统一缩放：
TODO



# 自己拟合一份模型

我让 LLM 和 Coding Agent 帮我搭建了一套拟合环境，试着自己跑了一下拟合过程。训练过程比想象中的快和顺利。训练器使用 Rust 实现，使用 Wgpu 作为图形 API 负责 GPU 加速。

之前提到 L/C/h 在做误差加权平均的时候使用了三个权重数字。

> $$ E=w_LE_L+w_CE_C+w_hE_h $$

我们来使用等权平均训练一下试试吧！也就是 $E=\frac{E_L+E_C+E_h}{3}$：

```html component
<title>原版 OKLab 与训练模型 · 方形色板</title>
<meta name="koiro-width" content="960">
<main class="kc-root" id="picker" aria-label="原版 OKLab 与训练模型的方形色板对比">
  <p class="kc-error" role="alert" hidden>未能加载取色器脚本 oklab-shared.js。</p>
  <noscript>启用 JavaScript 后可使用取色器。</noscript>
</main>
<script src="./oklab-shared.js"></script>
<script>
  const picker = document.getElementById('picker');
  const gamma = 1 / 3;
  const M1 = [
    [0.8912194788250016,  0.3419036340800822, -0.17351556416668984],
    [0.06920686803031892, 0.9276510044076457,  0.006033580566016884],
    [0.06622960435718926, 0.28550876875659215, 0.5982629578470223],
  ];
  const M2 = [
    [0.1396427413944124,  0.8342735273589416,  0.02608373124664598],
    [3.981893882198824,  -5.353797354239014,   1.3719034720401901],
    [0.8401265900276483,  0.511086444608171,  -1.3512130346358193],
  ];
  if (window.Oklab) Oklab.mountPicker(picker, {
    layout: 'square',
    reference: 'oklab',
    model: { inputSpace: 'xyz-d65', M1, M2, gamma },
  });
  else picker.querySelector('[role="alert"]').hidden = false;
</script>
```

> 本次实验并没有完全复现原作者的所有约束。我固定了指数 $\gamma=1/3$，施加了 D65 白点约束，并要求矩阵可逆。不过，我们没有校准色相方向和色度尺度，也没有加入蓝色色域的防折叠约束。因此我们的色度数值和色相角度并不能直接与 OKLab 对照。

看起来很接近呀，我让 Agent 收集了外部三个数据集（未用于训练）进行了测试：

| 外部测试（RMSE，误差越低越好）                  |  官方 OKLab |     三项等权模型 |
| ---------------------------------- | --------: | ---------: |
| Hung & Berns：固定明度时的色相误差            |     3.62° |  **3.23°** |
| Hung & Berns：变化明度时的色相误差            |    10.69° | **10.24°** |
| Fairchild & Pirrotta 1991：表面色等明度匹配 |  **7.19** |       7.23 |
| Liao & Xu 2024：屏幕色等明度匹配            | **14.54** |      14.79 |

效果非常不错！色相的误差更低，明度和色度的误差稍稍高了一点。几份数据集的来源请见[附录](#附录)。下面是本次实验获取训练、验证、测试数据集的方式：

| 数据集 | 来源与配对规则                                                                                                              |           训练 |         验证 |         测试 |
| --- | -------------------------------------------------------------------------------------------------------------------- | -----------: | ---------: | ---------: |
| 明度  | [CAM16](https://doi.org/10.1002/col.22131) 合成                                                                        |     10,000 对 |    2,000 对 |   10,000 对 |
| 色度  | CAM16 合成                                                                                                             |     10,000 对 |    2,000 对 |   10,000 对 |
| 色相  | [Ebner & Fairchild（1998）人眼恒定色相实验](https://doi.org/10.1117/12.298269)，从[原始数据存档](https://zenodo.org/records/3362536)导入 | 1,710 对（9 组） | 570 对（3 组） | 570 对（3 组） |
CMA16 是一个色貌模型，与色彩模型不同的是。它考察的是人眼在当前环境下这个表面看起来是什么颜色。CMA16 的输出结果包含三个坐标：J、C、h（明度、色度、色相）。需要理解的是，有两个色貌 A B，如果 A 和 B 的这三个值一样，那么人对它们的观感就是一样的。

在生成数据的时候，使用的是如下观看条件：

| 参数     | 实现值                                 | 含义                  |
| ------ | ----------------------------------- | ------------------- |
| 参考白点   | D65                                 | 白色                  |
| 适应亮度   | 64 cd/m²                            | 眼睛所适应的视野亮度          |
| 相对背景亮度 | 20                                  | 参考白的 20%            |
| 环绕条件   | Average（平均环绕）$F=1,\ c=0.69,\ N_c=1$ | CAM16 的标准预设         |
| 色适应程度  | ~0.912                              | 由 CAM16 根据环绕和适应亮度计算 |

想要获得一对明度数据：固定 J，随机 C 和 h，使用上述观看条件，反算出 XYZ
对于色度，做同样的操作，获取数据。

> 随机数使用来 ChaCha8 伪随机数，不过并不是关键，采用其他随机数算法也可以

# 附录

## 完整的转换器代码 HLSL

```hlsl
static const float TAU = 6.28318530718;

static const float3x3 M1 = {
    0.4122214708, 0.5363325363, 0.0514459929,
    0.2119034982, 0.6806995451, 0.1073969566,
    0.0883024619, 0.2817188376, 0.6299787005
};

static const float3x3 M2 = {
    0.2104542553,  0.7936177850, -0.0040720468,
    1.9779984951, -2.4285922050,  0.4505937099,
    0.0259040371,  0.7827717662, -0.8086757660
};

static const float3x3 M1_INV = {
     4.0767416621, -3.3077115913,  0.2309699292,
    -1.2684380046,  2.6097574011, -0.3413193965,
    -0.0041960863, -0.7034186147,  1.7076147010
};

static const float3x3 M2_INV = {
    1.0,  0.3963377774,  0.2158037573,
    1.0, -0.1055613458, -0.0638541728,
    1.0, -0.0894841775, -1.2914855480
};

// sRGB -> Linear RGB
float3 SRGBToLinear(float3 rgb)
{
    return lerp(
        rgb / 12.92,
        pow(max((rgb + 0.055) / 1.055, 0.0), 2.4),
        step(0.04045, rgb)
    );
}

// Linear RGB -> sRGB
float3 LinearToSRGB(float3 rgb)
{
    return lerp(
        12.92 * rgb,
        1.055 * pow(max(rgb, 0.0), 1.0 / 2.4) - 0.055,
        step(0.0031308, rgb)
    );
}

// Linear RGB -> OKLab
float3 LinearRGBToOKLab(float3 rgb)
{
    float3 lms = mul(M1, rgb);
    lms = sign(lms) * pow(abs(lms), 1.0 / 3.0);

    return mul(M2, lms);
}

// OKLab -> Linear RGB
float3 OKLabToLinearRGB(float3 lab)
{
    float3 lms = mul(M2_INV, lab);
    lms = lms * lms * lms;

    return mul(M1_INV, lms);
}

// sRGB -> OKLab
float3 SRGBToOKLab(float3 rgb)
{
    return LinearRGBToOKLab(SRGBToLinear(rgb));
}

// OKLab -> sRGB
float3 OKLabToSRGB(float3 lab)
{
    return LinearToSRGB(OKLabToLinearRGB(lab));
}

// OKLab -> OKLCH
float3 OKLabToOKLCH(float3 lab)
{
    float L = lab.x;
    float C = length(lab.yz);
    float H = C > 0.0 ? atan2(lab.z, lab.y) : 0.0;

    H = H < 0.0 ? H + TAU : H;

    return float3(L, C, H);
}

// OKLCH -> OKLab
float3 OKLCHToOKLab(float3 lch)
{
    return float3(
        lch.x,
        lch.y * cos(lch.z),
        lch.y * sin(lch.z)
    );
}

/* OKHSL adapted from Björn Ottosson's ok_color.h:
 * https://bottosson.github.io/posts/colorpicker/
 * Copyright (c) 2021 Björn Ottosson
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

static const float OKHSL_TOE_SCALE = 1.206 / 1.03;

float OKHSLToe(float L)
{
    float x = OKHSL_TOE_SCALE * L - 0.206;
    return 0.5 * (x + sqrt(x * x + 0.12 * OKHSL_TOE_SCALE * L));
}

float OKHSLToeInv(float l)
{
    return l * (l + 0.206) / (OKHSL_TOE_SCALE * (l + 0.03));
}

// 用 RGB 通道对色度的导数做一步 Halley 迭代，逼近 sRGB 色域边界。
float OKHSLHalley(float f, float df, float ddf)
{
    return -f * df / (df * df - 0.5 * f * ddf);
}

float2 OKHSLFindCusp(float2 hueDir, float3 coneDir)
{
    float a = hueDir.x;
    float b = hueDir.y;
    float s;
    float3 weights;
    if (-1.88170328 * a - 0.80936493 * b > 1.0)
    {
        s = 1.19086277 + 1.76576728 * a + 0.59662641 * b + 0.75515197 * a * a + 0.56771245 * a * b;
        weights = M1_INV[0];
    }
    else if (1.81444104 * a - 1.19445276 * b > 1.0)
    {
        s = 0.73956515 - 0.45954404 * a + 0.08285427 * b + 0.12541070 * a * a + 0.14503204 * a * b;
        weights = M1_INV[1];
    }
    else
    {
        s = 1.35733652 - 0.00915799 * a - 1.15130210 * b - 0.50559606 * a * a + 0.00692167 * a * b;
        weights = M1_INV[2];
    }

    float3 x = 1.0 + s * coneDir;
    s += OKHSLHalley(dot(weights, x * x * x),
        dot(weights, 3.0 * coneDir * x * x), dot(weights, 6.0 * coneDir * coneDir * x));
    float3 rgb = OKLabToLinearRGB(float3(1.0, s * hueDir));
    float L = pow(rcp(max(rgb.r, max(rgb.g, rgb.b))), 1.0 / 3.0);
    return float2(L, L * s);
}

float OKHSLUpperFaceStep(float f, float df, float ddf)
{
    float u = df / (df * df - 0.5 * f * ddf);
    return u >= 0.0 ? -f * u : 1e10;
}

// 返回 sRGB 色域内的三个标尺：C0（起始斜率）、Cmid（S=0.8）、Cmax（S=1）。
// 输入要求 0 < L < 1，hueDir 为 OKLab a/b 平面中的单位向量。
float3 OKHSLChromaScales(float L, float2 hueDir)
{
    float a = hueDir.x;
    float b = hueDir.y;
    float3 coneDir = mul(M2_INV, float3(0.0, hueDir));
    float2 cusp = OKHSLFindCusp(hueDir, coneDir);
    float2 stMax = cusp.y / float2(cusp.x, 1.0 - cusp.x);
    float triangleChroma = min(L * stMax.x, (1.0 - L) * stMax.y);
    float Cmax = triangleChroma;
    if (L > cusp.x)
    {
        // 先与三角形相交，再向最先达到 1 的 RGB 通道修正。
        float3 x = L + Cmax * coneDir;
        float3 f = mul(M1_INV, x * x * x) - 1.0;
        float3 df = mul(M1_INV, 3.0 * coneDir * x * x);
        float3 ddf = mul(M1_INV, 6.0 * coneDir * coneDir * x);
        Cmax += min(OKHSLUpperFaceStep(f.r, df.r, ddf.r),
            min(OKHSLUpperFaceStep(f.g, df.g, ddf.g), OKHSLUpperFaceStep(f.b, df.b, ddf.b)));
    }

    float sMid = 0.11516993 + rcp(7.44778970 + 4.15901240 * b + a * (
        -2.19557347 + 1.75198401 * b + a * (-2.13704948 - 10.02301043 * b + a * (
        -4.24894561 + 5.38770819 * b + 4.69891013 * a))));
    float tMid = 0.11239642 + rcp(1.61320320 - 0.68124379 * b + a * (
        0.40370612 + 0.90148123 * b + a * (-0.27087943 + 0.61223990 * b + a * (
        0.00299215 - 0.45399568 * b - 0.14661872 * a))));
    float2 midInv = rcp(float2(L * sMid, (1.0 - L) * tMid));
    midInv *= midInv;
    float Cmid = 0.9 * (Cmax / triangleChroma) * sqrt(sqrt(rcp(dot(midInv, midInv))));
    float2 baseInv = rcp(float2(L * 0.4, (1.0 - L) * 0.8));
    float C0 = rsqrt(dot(baseInv, baseInv));
    return float3(C0, Cmid, Cmax);
}

// OKLCH (L, C, H) -> OKHSL (H, S, l)。H 用弧度；S 和 l 的范围为 [0, 1]。
// 输入应在 sRGB 色域内；超出表示范围的色度会钳到 S=1。
float3 OKLCHToOKHSL(float3 lch)
{
    float L = saturate(lch.x);
    float h = frac(lch.z / TAU) * TAU;
    float l = saturate(OKHSLToe(L));
    if (L <= 0.0 || L >= 1.0 || lch.y <= 1e-7)
        return float3(h, 0.0, l);

    float3 chroma = OKHSLChromaScales(L, float2(cos(h), sin(h)));
    float C = min(lch.y, chroma.z);
    bool high = C >= chroma.y;
    float k0 = high ? chroma.y : 0.0;
    float k1 = high ? 0.3125 * chroma.y * chroma.y / chroma.x : 0.8 * chroma.x;
    float k2 = 1.0 - k1 / (high ? chroma.z - chroma.y : chroma.y);
    float t = (C - k0) / (k1 + k2 * (C - k0));
    float s = high ? 0.8 + 0.2 * t : 0.8 * t;
    return float3(h, saturate(s), l);
}

// OKHSL (H, S, l) -> OKLCH (L, C, H)。
float3 OKHSLToOKLCH(float3 hsl)
{
    float h = frac(hsl.x / TAU) * TAU;
    float l = saturate(hsl.z);
    if (l == 0.0 || l == 1.0)
        return float3(l, 0.0, h);
    float L = OKHSLToeInv(l);
    float s = saturate(hsl.y);
    if (s == 0.0)
        return float3(L, 0.0, h);

    float3 chroma = OKHSLChromaScales(L, float2(cos(h), sin(h)));
    bool high = s >= 0.8;
    float t = high ? (s - 0.8) / 0.2 : s / 0.8;
    float k0 = high ? chroma.y : 0.0;
    float k1 = high ? 0.3125 * chroma.y * chroma.y / chroma.x : 0.8 * chroma.x;
    float k2 = 1.0 - k1 / (high ? chroma.z - chroma.y : chroma.y);
    float C = k0 + t * k1 / (1.0 - k2 * t);
    return float3(L, C, h);
}

float3 OKLabToOKHSL(float3 lab)
{
    return OKLCHToOKHSL(OKLabToOKLCH(lab));
}

float3 OKHSLToOKLab(float3 hsl)
{
    return OKLCHToOKLab(OKHSLToOKLCH(hsl));
}

float3 SRGBToOKHSL(float3 rgb)
{
    return OKLabToOKHSL(SRGBToOKLab(rgb));
}

float3 OKHSLToSRGB(float3 hsl)
{
    return saturate(OKLabToSRGB(OKHSLToOKLab(hsl)));
}
```

## 训练数据集来源

| 数据集 | 来源页 | 使用的文件 |
|---|---|---|
| **Hung & Berns（1995）**：恒定色相匹配 | [Zenodo 数据页](https://zenodo.org/records/3367463) · [原论文](https://doi.org/10.1002/col.5080200506) | `Table III.csv`（固定明度）、`Table IV.csv`（变化明度） |
| **Fairchild & Pirrotta（1991）**：表面色等明度匹配 | [数据整理页](https://grkmyldz148.github.io/color-perception-datasets/datasets/fairchild_pirrotta_1991.html) · [原论文](https://doi.org/10.1002/col.5080160608) | 整理包中的 `canonical.csv`，转录自论文 Table I |
| **Liao & Xu（2024）**：屏幕色等明度匹配 | [作者发布的 Figshare 数据页](https://doi.org/10.6084/m9.figshare.26861512.v1) · [原论文](https://doi.org/10.1364/OE.534073) | `HK Experimental result.xlsx` |
