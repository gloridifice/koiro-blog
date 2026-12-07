
```toml meta
```

先来看一下两个色彩空间的取色器的差异吧：

```html component
<title>RGB 与 OKLCH 取色器 · 色轮版</title>
<main class="kc-root color-picker" data-picker-layout="wheel" aria-label="RGB 与 OKLCH 色轮">
  <noscript>启用 JavaScript 后可使用取色器。</noscript>
</main>
<script>
(() => {
  const root = document.querySelector('[data-picker-layout]');
  if (!root) return;
  const wheel = root.dataset.pickerLayout === 'wheel';
  const tau = 2 * Math.PI;
  const hub = 0.15;
  const clamp = v => Math.max(0, Math.min(1, v));
  const degrees = h => ((h % 360) + 360) % 360;
  const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const gamma = v => clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const bytes = rgb => rgb.map(v => Math.round(clamp(v) * 255));

  function hslToRgb({ h, s, l }) {
    const a = s * Math.min(l, 1 - l);
    return [0, 8, 4].map(n => {
      const k = (n + h / 30) % 12;
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    });
  }

  function rgbToHsl([r, g, b], lastHue) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min, l = (max + min) / 2;
    if (d < 1e-7) return { h: lastHue, s: 0, l };
    const sector = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: degrees(60 * sector), s: clamp(d / (2 * Math.min(l, 1 - l))), l };
  }

  function rgbToOklch(rgb, lastHue) {
    const [r, g, b] = rgb.map(lin);
    const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const l = clamp(0.2104542553 * x + 0.7936177850 * y - 0.0040720468 * z);
    const a = 1.9779984951 * x - 2.4285922050 * y + 0.4505937099 * z;
    const bLab = 0.0259040371 * x + 0.7827717662 * y - 0.8086757660 * z;
    const c = Math.hypot(a, bLab);
    return c < 1e-7 ? { l, c: 0, h: lastHue } : { l, c, h: degrees(Math.atan2(bLab, a) * 360 / tau) };
  }

  // Along a fixed L and H, each linear sRGB channel is a cubic in chroma.
  const matrix = [
    [4.0767416621, -3.3077115913, 0.2309699292],
    [-1.2684380046, 2.6097574011, -0.3413193965],
    [-0.0041960863, -0.7034186147, 1.7076147010],
  ];
  function direction(h) {
    const a = Math.cos(h * tau / 360), b = Math.sin(h * tau / 360);
    return [0.3963377774 * a + 0.2158037573 * b,
      -0.1055613458 * a - 0.0638541728 * b, -0.0894841775 * a - 1.2914855480 * b];
  }

  function oklchToRgb(l, c, d) {
    const x = (l + c * d[0]) ** 3, y = (l + c * d[1]) ** 3, z = (l + c * d[2]) ** 3;
    return matrix.map(([r, g, b]) => gamma(r * x + g * y + b * z));
  }

  function extrema(a, b, c) {
    if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return [];
    const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(discriminant));
    return q === 0 ? [0] : [q / a, c / q];
  }

  function gamut(l, d) {
    if (l <= 0 || l >= 1) return [];
    const max = 0.5; // All sRGB colors are below C = 0.5.
    const minChannel = -1e-7, maxChannel = 1 + 1e-7; // Matrix rounding at the cube faces.
    const cuts = [0, max];
    const channels = matrix.map(row => {
      const sum = n => row.reduce((acc, w, i) => acc + w * d[i] ** n, 0);
      const a = sum(3), b = 3 * l * sum(2), c = 3 * l * l * sum(1), base = l ** 3;
      const evaluate = x => ((a * x + b) * x + c) * x + base;
      // Near blue, a ray can leave sRGB and re-enter it. Split at each turning point.
      const stops = [0, ...extrema(3 * a, 2 * b, c).filter(x => x > 0 && x < max).sort((x, y) => x - y), max];
      for (let i = 1; i < stops.length; i++) {
        const x = stops[i - 1], y = stops[i], start = evaluate(x), end = evaluate(y);
        for (const limit of [minChannel, maxChannel]) {
          if ((start < limit) === (end < limit)) continue;
          let lo = x, hi = y;
          for (let j = 0; j < 30; j++) {
            const mid = (lo + hi) / 2;
            if ((evaluate(mid) < limit) === (start < limit)) lo = mid;
            else hi = mid;
          }
          cuts.push((lo + hi) / 2);
        }
      }
      return evaluate;
    });
    cuts.sort((a, b) => a - b);
    const spans = [];
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1], hi = cuts[i];
      if (hi > lo && channels.every(channel => {
        const v = channel((lo + hi) / 2);
        return v >= minChannel && v <= maxChannel;
      })) spans.push([lo, hi]);
    }
    return spans;
  }

  // The displayed scale concatenates only the in-gamut portions of a chroma ray.
  const spanLength = spans => spans.reduce((sum, [lo, hi]) => sum + hi - lo, 0);
  function chromaAt(spans, fraction) {
    let remaining = clamp(fraction) * spanLength(spans);
    for (const [lo, hi] of spans) {
      if (remaining <= hi - lo) return lo + remaining;
      remaining -= hi - lo;
    }
    return spans.at(-1)?.[1] ?? 0;
  }

  function fractionAt(spans, c) {
    const total = spanLength(spans);
    if (!total) return 0;
    const used = spans.reduce((sum, [lo, hi]) => sum + Math.max(0, Math.min(c, hi) - lo), 0);
    return clamp(used / total);
  }

  function colorRamp(isOk, h, l) {
    if (!isOk) return t => bytes(hslToRgb({ h, l, s: t }));
    const d = direction(h), valid = gamut(l, d);
    return t => bytes(oklchToRgb(l, chromaAt(valid, t), d));
  }

  function bitmap(canvas, pixel) {
    const { width, height } = canvas;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i += 4) {
        const [r, g, b] = pixel(x, y);
        image.data[i] = r;
        image.data[i + 1] = g;
        image.data[i + 2] = b;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function drawWheel(pane, l) {
    const size = pane.canvas.width;
    const hues = 360, radii = 64;
    const palette = Array.from({ length: hues }, (_, i) => {
      const at = colorRamp(pane.ok, degrees(pane.angleOffset + i * 360 / hues), l);
      return Array.from({ length: radii + 1 }, (_, j) => at(j / radii));
    });
    const pixel = [0, 0, 0];
    bitmap(pane.canvas, (x, y) => {
      const dx = 2 * (x + 0.5) / size - 1, dy = 1 - 2 * (y + 0.5) / size;
      const angle = degrees(Math.atan2(dy, dx) * 360 / tau) * hues / 360;
      const radius = clamp((Math.hypot(dx, dy) - hub) / (1 - hub)) * radii;
      const a = Math.floor(angle), r = Math.min(radii - 1, Math.floor(radius));
      const fa = angle - a, fr = radius - r;
      // Blend neighboring samples in both directions, including across 360° → 0°.
      const first = palette[a % hues], second = palette[(a + 1) % hues];
      for (let c = 0; c < 3; c++) {
        const near = first[r][c] * (1 - fa) + second[r][c] * fa;
        const far = first[r + 1][c] * (1 - fa) + second[r + 1][c] * fa;
        pixel[c] = near * (1 - fr) + far * fr;
      }
      return pixel;
    });
  }

  function drawSquare(pane, h) {
    const { width, height } = pane.canvas;
    const rows = Array.from({ length: height }, (_, y) => colorRamp(pane.ok, h, 1 - y / (height - 1)));
    bitmap(pane.canvas, (x, y) => rows[y](x / (width - 1)));
  }

  function drawStrip(pane, h, t) {
    const n = pane.strip.width - 1;
    // Hue references stay colorful even if the selected color is achromatic.
    bitmap(pane.strip, x => wheel ? colorRamp(pane.ok, h, x / n)(t)
      : colorRamp(pane.ok, degrees(360 * x / n), pane.ok ? 0.71 : 0.5)(1));
  }

  const style = document.createElement('style');
  style.textContent = `
    .color-picker { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px clamp(12px, 4vw, 40px); padding: 4px 5px; }
    .color-picker .cp-name { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--kc-ink); }
    .color-picker .cp-name small { font: inherit; font-weight: 400; color: var(--kc-muted); }
    .color-picker .cp-surface { position: relative; cursor: crosshair; touch-action: none; user-select: none; border-radius: 2px; }
    .color-picker[data-picker-layout="wheel"] .cp-surface,
    .color-picker[data-picker-layout="wheel"] .cp-surface canvas { border-radius: 50%; corner-shape: round; }
    .color-picker .cp-surface canvas { display: block; width: 100%; aspect-ratio: 1; }
    .color-picker .cp-dot {
      position: absolute; width: 15px; height: 15px; border: 2px solid #fff; border-radius: 50%; corner-shape: round;
      background: var(--picked); box-shadow: 0 0 0 1px #000; transform: translate(-50%, -50%); pointer-events: none;
    }
    .color-picker .cp-strip { position: relative; display: grid; align-items: center; height: 40px; margin: 10px 0 4px; }
    .color-picker .cp-strip canvas { display: block; width: 100%; height: clamp(18px, 4.5vw, 33px); }
    .color-picker .cp-strip input {
      appearance: none; position: absolute; inset: 0; width: 100%; height: 100%; margin: 0;
      padding: 0; border: 0; border-radius: 2px; background: transparent;
    }
    .color-picker .cp-strip input::-webkit-slider-thumb {
      appearance: none; width: 10px; height: 30px; border-radius: 3px; background: var(--picked);
      border: 2px solid #fff; box-shadow: 0 0 0 1px #000;
    }
    .color-picker .cp-strip input::-moz-range-thumb {
      box-sizing: border-box; width: 10px; height: 30px; border-radius: 3px; background: var(--picked);
      border: 2px solid #fff; box-shadow: 0 0 0 1px #000;
    }
    .color-picker .cp-value {
      display: flex; align-items: flex-start; gap: 6px; color: var(--kc-ink); font: 12px/1.5 var(--kc-mono);
    }
    .color-picker .cp-chip { flex: 0 0 14px; height: 14px; margin-top: 2px; background: var(--picked); border-radius: 2px; border: 1px solid var(--kc-control-line); }
    .color-picker .cp-caption { grid-column: 1 / -1; margin: 0; font-size: 12px; }
    .color-picker .cp-help { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    @media (max-width: 380px) { .color-picker .cp-value { font-size: 11px; } }
  `;
  document.head.append(style);

  const size = wheel ? 384 : 256;
  const control = wheel ? '明度' : '色相';
  const keys = wheel ? '左右方向键调整色相，上下方向键调整半径。' : '左右方向键调整横轴，上下方向键调整明度。';
  root.insertAdjacentHTML('afterbegin', [false, true].map(ok => {
    const id = ok ? 'oklch' : 'rgb';
    const name = ok ? 'OKLCH' : 'RGB';
    return `<section aria-labelledby="${id}-name">
      <h2 class="cp-name" id="${id}-name">${name}${ok ? '' : ' <small>(HSL)</small>'}</h2>
      <div class="cp-surface" role="group" tabindex="0" aria-label="${name}${wheel ? '色轮' : '方形色板'}" aria-describedby="cp-keys ${id}-value">
        <canvas width="${size}" height="${size}" aria-hidden="true"></canvas><span class="cp-dot" aria-hidden="true"></span>
      </div>
      <div class="cp-strip">
        <canvas width="361" height="1" aria-hidden="true"></canvas>
        <input type="range" min="0" max="${wheel ? 100 : 360}" step="0.1" aria-label="${name} ${control}">
      </div>
      <div class="cp-value"><span class="cp-chip" aria-hidden="true"></span><code id="${id}-value"></code></div>
    </section>`;
  }).join('') + `<span class="cp-help" id="cp-keys">${keys}按住 Shift 可加大调整步幅。</span>
    <span class="cp-help" role="status"></span>
    <p class="cp-caption">${wheel ? '角度选色相，半径调饱和度或色度，下方滑条调明度。' : '横向调饱和度或色度，纵向调明度，下方滑条选色相。'}右侧只显示 sRGB 内可选的色度。</p>`);

  const panes = [...root.querySelectorAll('section')].map((section, i) => ({
    ok: i === 1, angleOffset: i === 1 ? 0 : 342,
    surface: section.querySelector('.cp-surface'), canvas: section.querySelector('.cp-surface canvas'),
    dot: section.querySelector('.cp-dot'), strip: section.querySelector('.cp-strip canvas'),
    input: section.querySelector('input'), value: section.querySelector('code'),
  }));

  let rgb = [241 / 255, 129 / 255, 84 / 255];
  let hsl = rgbToHsl(rgb, 0);
  let ok = rgbToOklch(rgb, 0);
  let okFraction = fractionAt(gamut(ok.l, direction(ok.h)), ok.c);

  function coordinates(pane) {
    return pane.ok ? { h: ok.h, l: ok.l, t: okFraction } : { h: hsl.h, l: hsl.l, t: hsl.s };
  }

  function select(pane, h, l, t) {
    if (pane.ok) {
      const d = direction(h);
      ok = { h, l, c: chromaAt(gamut(l, d), t) };
      okFraction = t;
      rgb = oklchToRgb(l, ok.c, d);
      hsl = rgbToHsl(rgb, hsl.h);
    } else {
      hsl = { h, s: t, l };
      rgb = hslToRgb(hsl);
      ok = rgbToOklch(rgb, ok.h);
      okFraction = fractionAt(gamut(ok.l, direction(ok.h)), ok.c);
    }
    scheduleRender();
  }

  function render() {
    const hex = '#' + bytes(rgb).map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    root.style.setProperty('--picked', hex);
    for (const pane of panes) {
      const { h, l, t } = coordinates(pane);
      const angle = (h - pane.angleOffset) * tau / 360;
      const radius = t ? hub + t * (1 - hub) : 0;
      const x = wheel ? (1 + Math.cos(angle) * radius) / 2 : t;
      const y = wheel ? (1 - Math.sin(angle) * radius) / 2 : 1 - l;
      pane.dot.style.left = `${100 * x}%`;
      pane.dot.style.top = `${100 * y}%`;
      const number = wheel ? (100 * l).toFixed(1) : h.toFixed(1);
      pane.input.value = number;
      pane.input.setAttribute('aria-valuetext', number + (wheel ? '%' : '°'));
      pane.value.textContent = pane.ok ? `oklch(${l.toFixed(4)} ${ok.c.toFixed(4)} ${h.toFixed(2)})` : hex;
      const planeKey = (wheel ? l : h).toFixed(5);
      if (pane.planeKey !== planeKey) {
        if (wheel) drawWheel(pane, l);
        else drawSquare(pane, h);
        pane.planeKey = planeKey;
      }
      const stripKey = wheel ? `${h.toFixed(4)},${t.toFixed(5)}` : 'reference';
      if (pane.stripKey !== stripKey) {
        drawStrip(pane, h, t);
        pane.stripKey = stripKey;
      }
    }
  }

  let pending = false;
  let announce;
  function scheduleRender() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      render();
      if (announce) root.querySelector('[role="status"]').textContent = announce.value.textContent;
      announce = undefined;
    });
  }

  for (const pane of panes) {
    const { surface, input } = pane;
    function pick(event) {
      const rect = surface.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
      const { h, l } = coordinates(pane);
      if (!wheel) return select(pane, h, clamp(1 - y), clamp(x));
      const dx = 2 * x - 1, dy = 1 - 2 * y;
      const t = clamp((Math.hypot(dx, dy) - hub) / (1 - hub));
      select(pane, t ? degrees(pane.angleOffset + Math.atan2(dy, dx) * 360 / tau) : h, l, t);
    }
    surface.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      surface.focus({ preventScroll: true });
      surface.setPointerCapture(event.pointerId);
      pick(event);
    });
    surface.addEventListener('pointermove', event => {
      if (surface.hasPointerCapture(event.pointerId)) pick(event);
    });
    surface.addEventListener('keydown', event => {
      const horizontal = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      const vertical = event.key === 'ArrowDown' ? -1 : event.key === 'ArrowUp' ? 1 : 0;
      if (!horizontal && !vertical) return;
      event.preventDefault();
      const { h, l, t } = coordinates(pane), step = event.shiftKey ? 10 : 1;
      announce = pane;
      if (wheel) select(pane, degrees(h + horizontal * step), l, clamp(t + vertical * step / 100));
      else select(pane, h, clamp(l + vertical * step / 100), clamp(t + horizontal * step / 100));
    });
    input.addEventListener('input', () => {
      const { h, l, t } = coordinates(pane);
      if (wheel) select(pane, h, input.valueAsNumber / 100, t);
      else select(pane, input.valueAsNumber, l, t);
    });
  }
  render();
})();
</script>
```

我认为 OKLCH（OKLab） 色彩空间在色相的变化上均匀，并且在同一半径上的颜色的感知亮度更相似。

```html component
<title>RGB 与 OKLCH 取色器 · 方形色板版</title>
<main class="kc-root color-picker" data-picker-layout="square" aria-label="RGB 与 OKLCH 方形色板">
  <noscript>启用 JavaScript 后可使用取色器。</noscript>
</main>
<script>
(() => {
  const root = document.querySelector('[data-picker-layout]');
  if (!root) return;
  const wheel = root.dataset.pickerLayout === 'wheel';
  const tau = 2 * Math.PI;
  const hub = 0.15;
  const clamp = v => Math.max(0, Math.min(1, v));
  const degrees = h => ((h % 360) + 360) % 360;
  const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const gamma = v => clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const bytes = rgb => rgb.map(v => Math.round(clamp(v) * 255));

  function hslToRgb({ h, s, l }) {
    const a = s * Math.min(l, 1 - l);
    return [0, 8, 4].map(n => {
      const k = (n + h / 30) % 12;
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    });
  }

  function rgbToHsl([r, g, b], lastHue) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min, l = (max + min) / 2;
    if (d < 1e-7) return { h: lastHue, s: 0, l };
    const sector = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: degrees(60 * sector), s: clamp(d / (2 * Math.min(l, 1 - l))), l };
  }

  function rgbToOklch(rgb, lastHue) {
    const [r, g, b] = rgb.map(lin);
    const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const l = clamp(0.2104542553 * x + 0.7936177850 * y - 0.0040720468 * z);
    const a = 1.9779984951 * x - 2.4285922050 * y + 0.4505937099 * z;
    const bLab = 0.0259040371 * x + 0.7827717662 * y - 0.8086757660 * z;
    const c = Math.hypot(a, bLab);
    return c < 1e-7 ? { l, c: 0, h: lastHue } : { l, c, h: degrees(Math.atan2(bLab, a) * 360 / tau) };
  }

  // Along a fixed L and H, each linear sRGB channel is a cubic in chroma.
  const matrix = [
    [4.0767416621, -3.3077115913, 0.2309699292],
    [-1.2684380046, 2.6097574011, -0.3413193965],
    [-0.0041960863, -0.7034186147, 1.7076147010],
  ];
  function direction(h) {
    const a = Math.cos(h * tau / 360), b = Math.sin(h * tau / 360);
    return [0.3963377774 * a + 0.2158037573 * b,
      -0.1055613458 * a - 0.0638541728 * b, -0.0894841775 * a - 1.2914855480 * b];
  }

  function oklchToRgb(l, c, d) {
    const x = (l + c * d[0]) ** 3, y = (l + c * d[1]) ** 3, z = (l + c * d[2]) ** 3;
    return matrix.map(([r, g, b]) => gamma(r * x + g * y + b * z));
  }

  function extrema(a, b, c) {
    if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return [];
    const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(discriminant));
    return q === 0 ? [0] : [q / a, c / q];
  }

  function gamut(l, d) {
    if (l <= 0 || l >= 1) return [];
    const max = 0.5; // All sRGB colors are below C = 0.5.
    const minChannel = -1e-7, maxChannel = 1 + 1e-7; // Matrix rounding at the cube faces.
    const cuts = [0, max];
    const channels = matrix.map(row => {
      const sum = n => row.reduce((acc, w, i) => acc + w * d[i] ** n, 0);
      const a = sum(3), b = 3 * l * sum(2), c = 3 * l * l * sum(1), base = l ** 3;
      const evaluate = x => ((a * x + b) * x + c) * x + base;
      // Near blue, a ray can leave sRGB and re-enter it. Split at each turning point.
      const stops = [0, ...extrema(3 * a, 2 * b, c).filter(x => x > 0 && x < max).sort((x, y) => x - y), max];
      for (let i = 1; i < stops.length; i++) {
        const x = stops[i - 1], y = stops[i], start = evaluate(x), end = evaluate(y);
        for (const limit of [minChannel, maxChannel]) {
          if ((start < limit) === (end < limit)) continue;
          let lo = x, hi = y;
          for (let j = 0; j < 30; j++) {
            const mid = (lo + hi) / 2;
            if ((evaluate(mid) < limit) === (start < limit)) lo = mid;
            else hi = mid;
          }
          cuts.push((lo + hi) / 2);
        }
      }
      return evaluate;
    });
    cuts.sort((a, b) => a - b);
    const spans = [];
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1], hi = cuts[i];
      if (hi > lo && channels.every(channel => {
        const v = channel((lo + hi) / 2);
        return v >= minChannel && v <= maxChannel;
      })) spans.push([lo, hi]);
    }
    return spans;
  }

  // The displayed scale concatenates only the in-gamut portions of a chroma ray.
  const spanLength = spans => spans.reduce((sum, [lo, hi]) => sum + hi - lo, 0);
  function chromaAt(spans, fraction) {
    let remaining = clamp(fraction) * spanLength(spans);
    for (const [lo, hi] of spans) {
      if (remaining <= hi - lo) return lo + remaining;
      remaining -= hi - lo;
    }
    return spans.at(-1)?.[1] ?? 0;
  }

  function fractionAt(spans, c) {
    const total = spanLength(spans);
    if (!total) return 0;
    const used = spans.reduce((sum, [lo, hi]) => sum + Math.max(0, Math.min(c, hi) - lo), 0);
    return clamp(used / total);
  }

  function colorRamp(isOk, h, l) {
    if (!isOk) return t => bytes(hslToRgb({ h, l, s: t }));
    const d = direction(h), valid = gamut(l, d);
    return t => bytes(oklchToRgb(l, chromaAt(valid, t), d));
  }

  function bitmap(canvas, pixel) {
    const { width, height } = canvas;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i += 4) {
        const [r, g, b] = pixel(x, y);
        image.data[i] = r;
        image.data[i + 1] = g;
        image.data[i + 2] = b;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function drawWheel(pane, l) {
    const size = pane.canvas.width;
    const hues = 360, radii = 64;
    const palette = Array.from({ length: hues }, (_, i) => {
      const at = colorRamp(pane.ok, degrees(pane.angleOffset + i * 360 / hues), l);
      return Array.from({ length: radii + 1 }, (_, j) => at(j / radii));
    });
    const pixel = [0, 0, 0];
    bitmap(pane.canvas, (x, y) => {
      const dx = 2 * (x + 0.5) / size - 1, dy = 1 - 2 * (y + 0.5) / size;
      const angle = degrees(Math.atan2(dy, dx) * 360 / tau) * hues / 360;
      const radius = clamp((Math.hypot(dx, dy) - hub) / (1 - hub)) * radii;
      const a = Math.floor(angle), r = Math.min(radii - 1, Math.floor(radius));
      const fa = angle - a, fr = radius - r;
      // Blend neighboring samples in both directions, including across 360° → 0°.
      const first = palette[a % hues], second = palette[(a + 1) % hues];
      for (let c = 0; c < 3; c++) {
        const near = first[r][c] * (1 - fa) + second[r][c] * fa;
        const far = first[r + 1][c] * (1 - fa) + second[r + 1][c] * fa;
        pixel[c] = near * (1 - fr) + far * fr;
      }
      return pixel;
    });
  }

  function drawSquare(pane, h) {
    const { width, height } = pane.canvas;
    const rows = Array.from({ length: height }, (_, y) => colorRamp(pane.ok, h, 1 - y / (height - 1)));
    bitmap(pane.canvas, (x, y) => rows[y](x / (width - 1)));
  }

  function drawStrip(pane, h, t) {
    const n = pane.strip.width - 1;
    // Hue references stay colorful even if the selected color is achromatic.
    bitmap(pane.strip, x => wheel ? colorRamp(pane.ok, h, x / n)(t)
      : colorRamp(pane.ok, degrees(360 * x / n), pane.ok ? 0.71 : 0.5)(1));
  }

  const style = document.createElement('style');
  style.textContent = `
    .color-picker { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px clamp(12px, 4vw, 40px); padding: 4px 5px; }
    .color-picker .cp-name { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--kc-ink); }
    .color-picker .cp-name small { font: inherit; font-weight: 400; color: var(--kc-muted); }
    .color-picker .cp-surface { position: relative; cursor: crosshair; touch-action: none; user-select: none; border-radius: 2px; }
    .color-picker[data-picker-layout="wheel"] .cp-surface,
    .color-picker[data-picker-layout="wheel"] .cp-surface canvas { border-radius: 50%; corner-shape: round; }
    .color-picker .cp-surface canvas { display: block; width: 100%; aspect-ratio: 1; }
    .color-picker .cp-dot {
      position: absolute; width: 15px; height: 15px; border: 2px solid #fff; border-radius: 50%; corner-shape: round;
      background: var(--picked); box-shadow: 0 0 0 1px #000; transform: translate(-50%, -50%); pointer-events: none;
    }
    .color-picker .cp-strip { position: relative; display: grid; align-items: center; height: 40px; margin: 10px 0 4px; }
    .color-picker .cp-strip canvas { display: block; width: 100%; height: clamp(18px, 4.5vw, 33px); }
    .color-picker .cp-strip input {
      appearance: none; position: absolute; inset: 0; width: 100%; height: 100%; margin: 0;
      padding: 0; border: 0; border-radius: 2px; background: transparent;
    }
    .color-picker .cp-strip input::-webkit-slider-thumb {
      appearance: none; width: 10px; height: 30px; border-radius: 3px; background: var(--picked);
      border: 2px solid #fff; box-shadow: 0 0 0 1px #000;
    }
    .color-picker .cp-strip input::-moz-range-thumb {
      box-sizing: border-box; width: 10px; height: 30px; border-radius: 3px; background: var(--picked);
      border: 2px solid #fff; box-shadow: 0 0 0 1px #000;
    }
    .color-picker .cp-value {
      display: flex; align-items: flex-start; gap: 6px; color: var(--kc-ink); font: 12px/1.5 var(--kc-mono);
    }
    .color-picker .cp-chip { flex: 0 0 14px; height: 14px; margin-top: 2px; background: var(--picked); border-radius: 2px; border: 1px solid var(--kc-control-line); }
    .color-picker .cp-caption { grid-column: 1 / -1; margin: 0; font-size: 12px; }
    .color-picker .cp-help { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    @media (max-width: 380px) { .color-picker .cp-value { font-size: 11px; } }
  `;
  document.head.append(style);

  const size = wheel ? 384 : 256;
  const control = wheel ? '明度' : '色相';
  const keys = wheel ? '左右方向键调整色相，上下方向键调整半径。' : '左右方向键调整横轴，上下方向键调整明度。';
  root.insertAdjacentHTML('afterbegin', [false, true].map(ok => {
    const id = ok ? 'oklch' : 'rgb';
    const name = ok ? 'OKLCH' : 'RGB';
    return `<section aria-labelledby="${id}-name">
      <h2 class="cp-name" id="${id}-name">${name}${ok ? '' : ' <small>(HSL)</small>'}</h2>
      <div class="cp-surface" role="group" tabindex="0" aria-label="${name}${wheel ? '色轮' : '方形色板'}" aria-describedby="cp-keys ${id}-value">
        <canvas width="${size}" height="${size}" aria-hidden="true"></canvas><span class="cp-dot" aria-hidden="true"></span>
      </div>
      <div class="cp-strip">
        <canvas width="361" height="1" aria-hidden="true"></canvas>
        <input type="range" min="0" max="${wheel ? 100 : 360}" step="0.1" aria-label="${name} ${control}">
      </div>
      <div class="cp-value"><span class="cp-chip" aria-hidden="true"></span><code id="${id}-value"></code></div>
    </section>`;
  }).join('') + `<span class="cp-help" id="cp-keys">${keys}按住 Shift 可加大调整步幅。</span>
    <span class="cp-help" role="status"></span>
    <p class="cp-caption">${wheel ? '角度选色相，半径调饱和度或色度，下方滑条调明度。' : '横向调饱和度或色度，纵向调明度，下方滑条选色相。'}右侧只显示 sRGB 内可选的色度。</p>`);

  const panes = [...root.querySelectorAll('section')].map((section, i) => ({
    ok: i === 1, angleOffset: i === 1 ? 0 : 342,
    surface: section.querySelector('.cp-surface'), canvas: section.querySelector('.cp-surface canvas'),
    dot: section.querySelector('.cp-dot'), strip: section.querySelector('.cp-strip canvas'),
    input: section.querySelector('input'), value: section.querySelector('code'),
  }));

  let rgb = [241 / 255, 129 / 255, 84 / 255];
  let hsl = rgbToHsl(rgb, 0);
  let ok = rgbToOklch(rgb, 0);
  let okFraction = fractionAt(gamut(ok.l, direction(ok.h)), ok.c);

  function coordinates(pane) {
    return pane.ok ? { h: ok.h, l: ok.l, t: okFraction } : { h: hsl.h, l: hsl.l, t: hsl.s };
  }

  function select(pane, h, l, t) {
    if (pane.ok) {
      const d = direction(h);
      ok = { h, l, c: chromaAt(gamut(l, d), t) };
      okFraction = t;
      rgb = oklchToRgb(l, ok.c, d);
      hsl = rgbToHsl(rgb, hsl.h);
    } else {
      hsl = { h, s: t, l };
      rgb = hslToRgb(hsl);
      ok = rgbToOklch(rgb, ok.h);
      okFraction = fractionAt(gamut(ok.l, direction(ok.h)), ok.c);
    }
    scheduleRender();
  }

  function render() {
    const hex = '#' + bytes(rgb).map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    root.style.setProperty('--picked', hex);
    for (const pane of panes) {
      const { h, l, t } = coordinates(pane);
      const angle = (h - pane.angleOffset) * tau / 360;
      const radius = t ? hub + t * (1 - hub) : 0;
      const x = wheel ? (1 + Math.cos(angle) * radius) / 2 : t;
      const y = wheel ? (1 - Math.sin(angle) * radius) / 2 : 1 - l;
      pane.dot.style.left = `${100 * x}%`;
      pane.dot.style.top = `${100 * y}%`;
      const number = wheel ? (100 * l).toFixed(1) : h.toFixed(1);
      pane.input.value = number;
      pane.input.setAttribute('aria-valuetext', number + (wheel ? '%' : '°'));
      pane.value.textContent = pane.ok ? `oklch(${l.toFixed(4)} ${ok.c.toFixed(4)} ${h.toFixed(2)})` : hex;
      const planeKey = (wheel ? l : h).toFixed(5);
      if (pane.planeKey !== planeKey) {
        if (wheel) drawWheel(pane, l);
        else drawSquare(pane, h);
        pane.planeKey = planeKey;
      }
      const stripKey = wheel ? `${h.toFixed(4)},${t.toFixed(5)}` : 'reference';
      if (pane.stripKey !== stripKey) {
        drawStrip(pane, h, t);
        pane.stripKey = stripKey;
      }
    }
  }

  let pending = false;
  let announce;
  function scheduleRender() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      render();
      if (announce) root.querySelector('[role="status"]').textContent = announce.value.textContent;
      announce = undefined;
    });
  }

  for (const pane of panes) {
    const { surface, input } = pane;
    function pick(event) {
      const rect = surface.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
      const { h, l } = coordinates(pane);
      if (!wheel) return select(pane, h, clamp(1 - y), clamp(x));
      const dx = 2 * x - 1, dy = 1 - 2 * y;
      const t = clamp((Math.hypot(dx, dy) - hub) / (1 - hub));
      select(pane, t ? degrees(pane.angleOffset + Math.atan2(dy, dx) * 360 / tau) : h, l, t);
    }
    surface.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      surface.focus({ preventScroll: true });
      surface.setPointerCapture(event.pointerId);
      pick(event);
    });
    surface.addEventListener('pointermove', event => {
      if (surface.hasPointerCapture(event.pointerId)) pick(event);
    });
    surface.addEventListener('keydown', event => {
      const horizontal = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      const vertical = event.key === 'ArrowDown' ? -1 : event.key === 'ArrowUp' ? 1 : 0;
      if (!horizontal && !vertical) return;
      event.preventDefault();
      const { h, l, t } = coordinates(pane), step = event.shiftKey ? 10 : 1;
      announce = pane;
      if (wheel) select(pane, degrees(h + horizontal * step), l, clamp(t + vertical * step / 100));
      else select(pane, h, clamp(l + vertical * step / 100), clamp(t + horizontal * step / 100));
    });
    input.addEventListener('input', () => {
      const { h, l, t } = coordinates(pane);
      if (wheel) select(pane, h, input.valueAsNumber / 100, t);
      else select(pane, input.valueAsNumber, l, t);
    });
  }
  render();
})();
</script>
```

在方形取色器中，你能明显感觉到高饱和度集中在了垂直中央、水平右端的区域。同时底部色相条 sRGB 空间的变化更加尖锐，黄色和品红色还有青色面积很小，绿色和蓝色面积很大，同时，他们的感知上的亮度变化也很大。OKLCH 则更均匀，感知亮度也更一致。

不过说实话，我暂时还是守旧派，色相条中没有明晃晃的黄色和绿色我反而有些不习惯。当我在 Godot 中发现 OKLCH 取色器的时候，果断换回了 sRGB 去色器。