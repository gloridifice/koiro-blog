```toml
title = "简单快速的 ReSTIR DI 实现"
summary = "简单介绍一下 ReSTIR DI 的原理以及做一个 2 Pass ReSTIR DI 的 Godot 实现。"
ai-translation = false
```

ReSTIR DI + Split Radiance Cascade GI 方案

DI

先介绍一个概念：“评估”

假设我们有 N 个光源，知道它们的世界位置，也知道片源的世界位置。先计算第 $i$ 个光源的亮度 $t_i$，不同类型的光源的计算方式不同，以点光源为例，其亮度计算方式为：
$$
C_i =
\underbrace{\rho\odot E}_{\text{表面与灯的颜色逐通道相乘}}
\;\times\;
\underbrace{\frac{\max(0,n\cdot\ell)}{\pi}}_{\text{入射角与 Lambert 漫反射}}
\;\times\;
\underbrace{\frac{1}{\max(0.1,d)^2}}_{\text{距离平方衰减}}
\;\times\;
\underbrace{\left[1-(d/R)^4\right]^2}_{\text{在灯的范围边缘平滑降到零}} .
$$
这里我们使用 Lambert BRDF 计算漫反射亮度（为了性能考虑，选灯阶段不使用镜面反射）。得到光源的线性 RGB 贡献 $C_i$，通过 Rec.709 的 RGB 转相对亮度公式，得到亮度：
$$
t_i = 0.2126\,C_{i,R} + 0.7152\,C_{i,G} + 0.0722\,C_{i,B} + 10^{-7}
$$
初始样本权重为 $w=Nt$，每个候选光源（下文中 $y$ 是光源的编号）留下的概率是：
$$
P(y=y_i)=\frac{w_i}{\sum_j w_j}
$$
算出概率后，我们根据其权重比例，随机抽选最后要进入水库的光源。权重越高的光源越容易抽中，不过低权重的光源也有可能遇到。这个过程叫加权水库抽样。

此外，评估还要计算样本数 $M$，以及放大倍率 $W$：
$$
M=\sum_j m_j,\qquad W=\frac{\sum_j w_j}{M\cdot t_y}
$$
之所以需要放大倍率 $W$，是因为我们最终只选择一盏灯着色，为了保证这个灯的亮度达到所有灯的亮度之和，保持能量守恒，需要一个放大倍率。

最终着色得到 $\hat L$ 的时候，我们就会使用 $W$：
$$
\hat L = W \cdot C_y \cdot V_y
$$
- $V_y$：可见性，0 或 1

在有了对评估过程的基本了解后，我们来看一下完整的渲染流程。ReSTIR DI 使用两个 Pass，需要在渲染完 GBuffer 之后进行。

在实际使用中，我们需要两张全屏幕分辨率纹理 `candidate` 和 `reservoir` 来存储当前水库和历史水库，一张灯光可见性纹理`visibility`来缓存灯光可见性。

## Pass 1

从深度重建接受点的世界空间坐标，然后随机选八个点光源，作为候选光源。这里选光源采用了分段均匀概率选择，这样一个简单实现。真实项目的复杂实现上需要对一些光源进行剔除。

有了八个候选光源后，进行一次评估，得到储层数据 `r`。

接着，用时间重投影找到上一帧的数据，检查位置和法线。如果两者足够接近，则用其与当前储层数据进行合并，得到新的 `r`。最后归一化 `r`，将其写入候选缓冲区 `candidates`。

如果不加限制，历史数据 M 会无限累计，我们会让参与计算的历史权重 M 不超过 16。获取历史权重的伪代码类似：

```rust
fn t(y: LightId) -> f32{
	return rec709(diffuse_radiance(y_history));
}

let w_history = t(y_history) * W_history * min(M_history, 16)
```

假如我们目前已经评估了 8 个光源，有选中灯 `y`、累计权重 `S`、`M=8`

```rust
let S_new = S + w_history;
let M_new = 8 + min(16, M_history);
```

然后选灯，选中历史储层光源的概率为：
$$
P(y_{\text{new}}=y_h)=\frac{w_h}{S_r+w_h}
$$
选中的灯标记为 `y_new`，最终权重为：

```rust
let W_new = S_new / (M_new * t(y_new));
```

至此，我们已经评估了本帧光源样本和历史样本，写入了储层 `candidate` 纹理。

## Pass 2

Pass 2 主要做空间样本复用和着色。首先，我们从候选缓冲区读取当前像素和周围四个固定偏移的像素邻居。

```glsl
// glsl
const ivec2 offsets[] = ivec2[]( 
	ivec2( 2, 1), 
	ivec2(-1, 2), 
	ivec2(-2, -1), 
	ivec2( 1, -2) 
);
```

先检查法线和位置是否接近。如果足够接近，那么将其纳入候选灯列表，重新估权，得到最新评估结果（不用写也不能写 `candidates`）。匹配“空间邻居样本是否可复用”的算法见[附录](#附录)。

然后使用该光源对像素进行着色和求可见性。求可见性是从片源世界坐标向灯发射线，被挡住输出 0。该光源的可见性会保存在可见性缓冲区 `visibility` 中。

最后，将最终的评估结果写回缓冲区 `reservoir`。

| Set 0 binding | 纹理           | 格式                   | 每像素内容                                                                |
| ------------- | ------------ | -------------------- | -------------------------------------------------------------------- |
| 5             | `reservoir`  | `RG32_UINT` · 8 B    | 跨帧保存的最终选灯。R 的低 24 位存局部灯索引 `+1`，高 8 位存代表的候选数 `M`。G 存归一化权重 `W` 的浮点位模式。 |
| 6             | `candidates` | `RG32_UINT` · 8 B    | 与 `reservoir` 同布局。Pass 1 写，Pass 2 读中心及邻居，避免一边更新历史一边读到邻居的新值。          |
| 7             | `surface`    | `RGBA32_UINT` · 16 B | XYZ 存接收点相对场景原点的位置浮点位模式，W 存打包法线及有效标记。用于判断历史是否对应同一表面。                  |
| 8             | `visibility` | `RG32_UINT` · 8 B    | 两个 32 位掩码。R 表示哪些灯已查过阴影，G 表示其中哪些灯可见。前 32 盏灯可缓存，后续灯仍参与光照计算。            |
# 附录

检查空间邻居样本是否可复用的代码：

```glsl
//glsl
bool similar(Receiver s, vec3 pos, vec3 n) {
    // 根据当前表面到相机的距离和渲染高度，估算世界空间容差尺度。
    float footprint = max(
        0.02,
        4.0 * distance(s.pos, p.camera[3].xyz) / float(p.grid.y)
    );

    return
        // 法线方向接近。
        dot(s.n, n) > 0.95 &&

        // 两个表面的世界位置足够接近。
        distance(s.pos, pos) < 3.0 * footprint &&

        // 邻居位置到当前表面切平面的距离足够小。
        abs(dot(s.pos - pos, s.n)) < 0.2 * footprint;
}
```