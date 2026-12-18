(() => {
  function oklabToSrgb(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    ];
    const inGamut = rgb.every(v => v >= -1e-6 && v <= 1 + 1e-6);
    const hex = '#' + rgb.map(v => {
      v = Math.max(0, Math.min(1, v));
      const encoded = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
      return Math.round(255 * encoded).toString(16).padStart(2, '0');
    }).join('').toUpperCase();
    return { hex, inGamut };
  }

  window.oklabToSrgb = oklabToSrgb;

  const DEFAULT_M1 = [
    [0.4122214708, 0.5363325363, 0.0514459929],
    [0.2119034982, 0.6806995451, 0.1073969566],
    [0.0883024619, 0.2817188376, 0.6299787005],
  ];
  const DEFAULT_M2 = [
    [0.2104542553, 0.7936177850, -0.0040720468],
    [1.9779984951, -2.4285922050, 0.4505937099],
    [0.0259040371, 0.7827717662, -0.8086757660],
  ];
  const SRGB_TO_XYZ_D65 = [
    [0.4123907992659595, 0.3575843393838780, 0.1804807884018343],
    [0.2126390058715104, 0.7151686787677560, 0.0721923153607337],
    [0.0193308187155919, 0.1191947797946260, 0.9505321522496606],
  ];
  const RGB_MIN = -1e-7, RGB_MAX = 1 + 1e-7;
  const WHEEL_HUES = 360, WHEEL_RADII = 64;
  const degrees = h => ((h % 360) + 360) % 360;
  const dot = ([a, b, c], [x, y, z]) => a * x + b * y + c * z;
  const transform = (matrix, vector) => matrix.map(row => dot(row, vector));
  const inSrgb = rgb => rgb.every(v => v >= RGB_MIN && v <= RGB_MAX);
  const clamp = v => Math.max(0, Math.min(1, v));
  const encode = v => clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const signedPower = (value, power) => Math.sign(value) * Math.abs(value) ** power;
  const spanLength = spans => spans.reduce((sum, [lo, hi]) => sum + hi - lo, 0);

  function emptyRayRgb(at) {
    const neutral = at(0);
    return inSrgb(neutral) ? neutral.map(encode) : [33 / 255, 33 / 255, 33 / 255];
  }

  function inverse(matrix, name) {
    if (!Array.isArray(matrix) || matrix.length !== 3 || ![...matrix].every(row =>
      Array.isArray(row) && row.length === 3 && [...row].every(Number.isFinite))) {
      throw new Error(`${name} 必须是由有限数值组成的 3×3 矩阵。`);
    }
    const scale = Math.max(...matrix.flat().map(Math.abs));
    if (!scale) throw new Error(`${name} 不可逆。`);
    const rows = matrix.map((row, i) => [...row.map(v => v / scale), ...[0, 1, 2].map(j => Number(i === j))]);
    for (let i = 0; i < 3; i++) {
      let pivot = i;
      for (let j = i + 1; j < 3; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot = j;
      [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
      const factor = rows[i][i];
      if (Math.abs(factor) < 1e-12) throw new Error(`${name} 不可逆或接近奇异。`);
      rows[i] = rows[i].map(v => v / factor);
      for (let j = 0; j < 3; j++) {
        if (j === i) continue;
        const weight = rows[j][i];
        rows[j] = rows[j].map((v, k) => v - weight * rows[i][k]);
      }
    }
    const result = rows.map(row => row.slice(3).map(v => v / scale));
    if (!result.flat().every(Number.isFinite)) throw new Error(`${name} 的逆矩阵超出数值范围。`);
    return result;
  }

  function weightedRange(row, lower, upper) {
    let min = 0, max = 0;
    for (let i = 0; i < 3; i++) {
      const x = row[i] * lower[i], y = row[i] * upper[i];
      min += Math.min(x, y);
      max += Math.max(x, y);
    }
    return [min, max];
  }

  function derivativeRoots(a, b, c) {
    const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
    if (!scale) return [];
    a /= scale; b /= scale; c /= scale;
    if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return [];
    const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(discriminant));
    return q === 0 ? [0] : [q / a, c / q];
  }

  function linearSpans(start, end, toRgb) {
    let lo = 0, hi = 1;
    for (const row of toRgb) {
      const a = dot(row, start), slope = dot(row, end) - a;
      if (slope === 0) {
        if (a < RGB_MIN || a > RGB_MAX) return [];
      } else {
        const first = (RGB_MIN - a) / slope, last = (RGB_MAX - a) / slope;
        lo = Math.max(lo, Math.min(first, last));
        hi = Math.min(hi, Math.max(first, last));
      }
    }
    return hi > lo ? [[lo, hi]] : [];
  }

  function cubicSpans(start, end, toRgb) {
    const delta = end.map((v, i) => v - start[i]);
    const cuts = [0, 1];
    const channels = toRgb.map(row => {
      const a = dot(row, delta.map(v => v ** 3));
      const b = 3 * dot(row, delta.map((v, i) => v * v * start[i]));
      const c = 3 * dot(row, delta.map((v, i) => v * start[i] ** 2));
      const d = dot(row, start.map(v => v ** 3));
      const evaluate = t => ((a * t + b) * t + c) * t + d;
      // Split at turning points so leaving and re-entering sRGB doesn't lose either interval.
      const stops = [0, ...derivativeRoots(3 * a, 2 * b, c).filter(t => t > 0 && t < 1).sort((x, y) => x - y), 1];
      for (let i = 1; i < stops.length; i++) {
        const left = stops[i - 1], right = stops[i];
        const first = evaluate(left), last = evaluate(right);
        for (const boundary of [RGB_MIN, RGB_MAX]) {
          if ((first < boundary) === (last < boundary)) continue;
          let lo = left, hi = right;
          for (let j = 0; j < 30; j++) {
            const mid = (lo + hi) / 2;
            if ((evaluate(mid) < boundary) === (first < boundary)) lo = mid;
            else hi = mid;
          }
          cuts.push((lo + hi) / 2);
        }
      }
      return evaluate;
    });
    cuts.sort((x, y) => x - y);
    const spans = [];
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1], hi = cuts[i];
      if (hi > lo && inSrgb(channels.map(channel => channel((lo + hi) / 2)))) spans.push([lo, hi]);
    }
    return spans;
  }

  function boundedSpans(start, end, power, toRgb) {
    const spans = [];
    let budget = 2048;
    const poweredAt = t => start.map((v, i) => signedPower(v + t * (end[i] - v), power));
    function visit(lo, hi, first, last, depth) {
      // Each powered cone response is monotone along the ray. Interval bounds can
      // rule out or certify a whole span without assuming the RGB channels are monotone.
      let inside = true;
      for (const row of toRgb) {
        const [min, max] = weightedRange(row, first, last);
        if (max < RGB_MIN || min > RGB_MAX) return;
        if (!(min >= RGB_MIN && max <= RGB_MAX)) inside = false;
      }
      if (inside) {
        const previous = spans.at(-1);
        if (previous?.[1] === lo) previous[1] = hi;
        else spans.push([lo, hi]);
        return;
      }
      // Omit unresolved boundary pieces rather than offer clipped colors as valid.
      if (!depth || --budget <= 0) return;
      const mid = (lo + hi) / 2, center = poweredAt(mid);
      visit(lo, mid, first, center, depth - 1);
      visit(mid, hi, center, last, depth - 1);
    }
    visit(0, 1, poweredAt(0), poweredAt(1), 18);
    return spans;
  }

  // M1 and M2 are forward 3×3 matrices in row order. XYZ uses D65 with Y = 1.
  function createModel({ M1 = DEFAULT_M1, M2 = DEFAULT_M2, gamma = 1 / 3, inputSpace = 'linear-srgb' } = {}) {
    if (inputSpace !== 'linear-srgb' && inputSpace !== 'xyz-d65') throw new Error('inputSpace 必须是 linear-srgb 或 xyz-d65。');
    if (inputSpace === 'xyz-d65' && M1 === DEFAULT_M1) throw new Error('xyz-d65 需要提供以 XYZ 为输入的 M1。');
    const power = 1 / gamma;
    if (!Number.isFinite(gamma) || gamma <= 0 || !Number.isFinite(power)) throw new Error('γ 必须是有限的正数。');
    const inverseM1 = inverse(M1, 'M1');
    const labToCone = inverse(M2, 'M2');
    const coneToLab = M2.map(row => [...row]);
    // Fold the optional XYZ conversion into the forward matrix so gamut checks stay in linear sRGB.
    const srgbToCone = M1.map(row => inputSpace === 'linear-srgb' ? [...row] :
      [0, 1, 2].map(i => dot(row, SRGB_TO_XYZ_D65.map(xyz => xyz[i]))));
    const coneToSrgb = inputSpace === 'linear-srgb' ? inverseM1 : inverse(srgbToCone, 'M1');
    const activate = v => gamma === 1 / 3 ? Math.cbrt(v) : signedPower(v, gamma);
    const deactivate = v => power === 3 ? v ** 3 : signedPower(v, power);
    const fromLinearSrgb = rgb => transform(coneToLab, transform(srgbToCone, rgb).map(activate));
    const toLinearSrgb = lab => transform(coneToSrgb, transform(labToCone, lab).map(deactivate));

    function coneBox(min, max) {
      return srgbToCone.map(row => weightedRange(row, [min, min, min], [max, max, max]).map(activate));
    }
    const standard = M1 === DEFAULT_M1 && M2 === DEFAULT_M2 && gamma === 1 / 3;
    const bounds = coneBox(RGB_MIN, RGB_MAX);
    const cube = coneBox(0, 1);
    const [minL, maxL] = weightedRange(coneToLab[0], cube.map(range => range[0]), cube.map(range => range[1]));
    if (![minL, maxL, ...bounds.flat()].every(Number.isFinite)) throw new Error('模型的色域超出数值范围。');
    const lightness = standard ? [0, 1] : [Math.min(0, Math.floor(minL * 1000) / 1000), Math.max(1, Math.ceil(maxL * 1000) / 1000)];
    if (!Number.isFinite(lightness[1] - lightness[0])) throw new Error('模型的明度范围过大。');

    const lightnessAxis = labToCone.map(row => row[0]);
    function hueDirection(h) {
      const angle = h * Math.PI / 180;
      return transform(labToCone, [0, Math.cos(angle), Math.sin(angle)]);
    }

    function chromaRay(l, h) {
      const offset = lightnessAxis.map(v => v * l);
      const direction = hueDirection(h);
      const at = c => transform(coneToSrgb, offset.map((v, i) => deactivate(v + c * direction[i])));
      if (standard && (l <= 0 || l >= 1)) return { at, spans: [] };
      // Intersect the ray with the powered cone bounds of the RGB cube. This gives
      // a finite search interval even when a model uses a different chroma scale.
      let lo = 0, hi = Infinity;
      for (let i = 0; i < 3; i++) {
        const [min, max] = bounds[i], d = direction[i], v = offset[i];
        if (d === 0) {
          if (v < min || v > max) return { at, spans: [] };
        } else {
          const first = (min - v) / d, last = (max - v) / d;
          lo = Math.max(lo, Math.min(first, last));
          hi = Math.min(hi, Math.max(first, last));
        }
      }
      if (!Number.isFinite(hi) || hi <= lo) return { at, spans: [] };
      const start = offset.map((v, i) => v + lo * direction[i]);
      const end = offset.map((v, i) => v + hi * direction[i]);
      const spans = power === 3 ? cubicSpans(start, end, coneToSrgb)
        : power === 1 ? linearSpans(start, end, coneToSrgb) : boundedSpans(start, end, power, coneToSrgb);
      return { at, spans: spans.map(span => span.map(t => lo + t * (hi - lo))) };
    }
    const renderParams = (h, wheel) => ({
      lightnessAxis, coneToSrgb, power,
      direction: wheel ? labToCone.map(row => row[1]) : hueDirection(h),
      sinAxis: wheel ? labToCone.map(row => row[2]) : [0, 0, 0],
    });
    return { fromLinearSrgb, toLinearSrgb, chromaRay, lightness, renderParams };
  }

  /* OKHSL interpolation and cusp fits adapted from Björn Ottosson's ok_color.h.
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
  const TOE_SCALE = 1.206 / 1.03;
  const toe = l => {
    const x = TOE_SCALE * l - .206;
    return .5 * (x + Math.sqrt(x * x + .12 * TOE_SCALE * l));
  };
  const untoe = l => l * (l + .206) / (TOE_SCALE * (l + .03));
  const hueUnit = h => [Math.cos(h * Math.PI / 180), Math.sin(h * Math.PI / 180)];
  const labAt = (l, c, [a, b]) => [l, c * a, c * b];

  function cuspSlopes(model, h, unit) {
    const [a, b] = unit;
    const channel = -1.88170328 * a - .80936493 * b > 1 ? 0 : 1.81444104 * a - 1.19445276 * b > 1 ? 1 : 2;
    const fits = [
      [1.19086277, 1.76576728, .59662641, .75515197, .56771245],
      [.73956515, -.45954404, .08285427, .12541070, .14503204],
      [1.35733652, -.00915799, -1.15130210, -.50559606, .00692167],
    ];
    const [k0, k1, k2, k3, k4] = fits[channel];
    let s = k0 + k1 * a + k2 * b + k3 * a * a + k4 * a * b;
    const { lightnessAxis, direction, coneToSrgb } = model.renderParams(h, false);
    const x = lightnessAxis.map((v, i) => v + s * direction[i]);
    const row = coneToSrgb[channel];
    const f = dot(row, x.map(v => v ** 3));
    const df = dot(row, x.map((v, i) => 3 * v * v * direction[i]));
    const ddf = dot(row, x.map((v, i) => 6 * v * direction[i] ** 2));
    s -= f * df / (df * df - .5 * f * ddf);
    const l = Math.cbrt(1 / Math.max(...model.toLinearSrgb(labAt(1, s, unit))));
    return [s, l * s / (1 - l)];
  }

  function hslChromaParams(model, h, L) {
    if (L <= 0 || L >= 1) return [0, 0, 0, 0, 0];
    const unit = hueUnit(h), [a, b] = unit;
    const [s, t] = cuspSlopes(model, h, unit);
    const sMid = .11516993 + 1 / (7.44778970 + 4.15901240*b + a*(-2.19557347 + 1.75198401*b + a*(-2.13704948 - 10.02301043*b + a*(-4.24894561 + 5.38770819*b + 4.69891013*a))));
    const tMid = .11239642 + 1 / (1.61320320 - .68124379*b + a*(.40370612 + .90148123*b + a*(-.27087943 + .61223990*b + a*(.00299215 - .45399568*b - .14661872*a))));
    // Use the existing cubic gamut solver for the upper face instead of the reference approximation.
    const max = L * s <= (1 - L) * t ? L * s : model.chromaRay(L, h).spans[0]?.[1] ?? 0;
    if (!max) return [0, 0, 0, 0, 0];
    const softMin = (x, y, p) => (x ** -p + y ** -p) ** (-1 / p);
    const c0 = softMin(L * .4, (1 - L) * .8, 2);
    const mid = .9 * max / Math.min(L * s, (1 - L) * t) * softMin(L * sMid, (1 - L) * tMid, 4);
    const low = .8 * c0, high = .2 * mid * mid / (.64 * c0);
    return [mid, low, 1 - low / mid, high, 1 - high / (max - mid)];
  }

  function hslChroma(s, [mid, low, kLow, high, kHigh]) {
    const t = s < .8 ? s / .8 : (s - .8) / .2;
    return s < .8 ? t * low / (1 - kLow * t) : mid + t * high / (1 - kHigh * t);
  }

  function hslSaturation(c, [mid, low, kLow, high, kHigh]) {
    if (!mid) return 0;
    const delta = c - mid;
    return clamp(delta < 0 ? .8 * c / (low + kLow * c) : .8 + .2 * delta / (high + kHigh * delta));
  }

  function createGlRenderer(source, wheel) {
    // Context type cannot change on an existing canvas. Keep the original for 2D fallback.
    const canvas = source.cloneNode(false);
    const gl = canvas.getContext('webgl2', { alpha: false, depth: false, stencil: false, antialias: false });
    if (!gl) return null;

    function compile(type, code) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
      gl.deleteShader(shader);
      return null;
    }

    const vertex = compile(gl.VERTEX_SHADER, `#version 300 es
      void main() {
        vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
        gl_Position = vec4(p, 0.0, 1.0);
      }
    `);
    const fragment = compile(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      precision highp int;
      uniform highp sampler2D uRows;
      uniform ivec2 uSize;
      uniform bool uModel;
      uniform bool uWheel;
      uniform bool uOkhsl;
      uniform float uHue;
      uniform float uLightness;
      uniform vec3 uLightnessAxis;
      uniform vec3 uDirection;
      uniform vec3 uSinAxis;
      uniform mat3 uConeToSrgb;
      uniform float uPower;
      out vec4 color;

      const int wheelHues = ${WHEEL_HUES};
      const float wheelRadii = ${WHEEL_RADII}.0;
      const float tau = 6.283185307179586;

      vec3 encodeSrgb(vec3 linearRgb) {
        vec3 v = clamp(linearRgb, 0.0, 1.0);
        return mix(1.055 * pow(v, vec3(1.0 / 2.4)) - 0.055, 12.92 * v, lessThanEqual(v, vec3(0.0031308)));
      }

      vec3 toLinearRgb(float l, float c, vec3 direction) {
        vec3 v = l * uLightnessAxis + c * direction;
        vec3 cone = uPower == 3.0 ? v * v * v : sign(v) * pow(abs(v), vec3(uPower));
        // Rows were uploaded as GLSL columns, so multiply the vector on the left.
        return cone * uConeToSrgb;
      }

      float untoe(float l) {
        return l * (l + 0.206) / (${TOE_SCALE} * (l + 0.03));
      }

      vec3 sampleColor(int row, float t, float hue, float l, vec3 direction) {
        if (!uModel) {
          float a = t * min(l, 1.0 - l);
          vec3 k = mod(vec3(0.0, 8.0, 4.0) + hue / 30.0, 12.0);
          return vec3(l) - a * max(vec3(-1.0), min(min(k - 3.0, 9.0 - k), 1.0));
        }
        vec4 info = texelFetch(uRows, ivec2(0, row), 0);
        if (uOkhsl) {
          float r = t < 0.8 ? t / 0.8 : (t - 0.8) / 0.2;
          float c = t < 0.8 ? r * info.y / (1.0 - info.z * r) : info.x + r * info.w / (1.0 - texelFetch(uRows, ivec2(1, row), 0).r * r);
          return encodeSrgb(toLinearRgb(untoe(l), c, direction));
        }
        int count = int(info.w);
        if (count == 0) return info.rgb;
        // Match the CPU picker: concatenate sRGB intervals without filling gaps.
        float remaining = t * info.x;
        float c = 0.0;
        for (int i = 1; i <= count; i++) {
          vec2 span = texelFetch(uRows, ivec2(i, row), 0).rg;
          float width = span.y - span.x;
          c = span.x + clamp(remaining, 0.0, width);
          if (remaining <= width) break;
          remaining -= width;
        }
        return encodeSrgb(toLinearRgb(info.y, c, direction));
      }

      vec3 wheelSample(int row, float radius) {
        float hue = mod(uHue + float(row) * 360.0 / float(wheelHues), 360.0);
        float angle = hue * tau / 360.0;
        vec3 direction = uDirection * cos(angle) + uSinAxis * sin(angle);
        float nearRadius = min(wheelRadii - 1.0, floor(radius));
        vec3 a = sampleColor(row, nearRadius / wheelRadii, hue, uLightness, direction);
        vec3 b = sampleColor(row, (nearRadius + 1.0) / wheelRadii, hue, uLightness, direction);
        // Match the 2D path's rounded palette before interpolating between samples.
        return mix(floor(a * 255.0 + 0.5), floor(b * 255.0 + 0.5), radius - nearRadius) / 255.0;
      }

      void main() {
        if (!uWheel) {
          int row = uSize.y - 1 - int(gl_FragCoord.y);
          vec2 f = (gl_FragCoord.xy - 0.5) / vec2(uSize - 1);
          color = vec4(sampleColor(row, f.x, uHue, f.y, uDirection), 1.0);
          return;
        }
        vec2 p = 2.0 * gl_FragCoord.xy / vec2(uSize) - 1.0;
        // In screen coordinates hue increases clockwise from the right edge.
        float angle = mod(atan(-p.y, p.x) / tau, 1.0) * float(wheelHues);
        float radius = min(length(p), 1.0) * wheelRadii;
        int row = int(floor(angle)) % wheelHues;
        color = vec4(mix(wheelSample(row, radius), wheelSample((row + 1) % wheelHues, radius), fract(angle)), 1.0);
      }
    `);
    const program = vertex && fragment && gl.createProgram();
    if (program) {
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
    }
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (program) gl.deleteProgram(program);
      return null;
    }
    const rows = gl.createTexture();
    if (!rows) {
      gl.deleteProgram(program);
      return null;
    }
    const uniforms = Object.fromEntries([
      'uRows', 'uSize', 'uModel', 'uWheel', 'uOkhsl', 'uHue', 'uLightness', 'uLightnessAxis', 'uDirection', 'uSinAxis', 'uConeToSrgb', 'uPower',
    ].map(name => [name, gl.getUniformLocation(program, name)]));
    const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    gl.useProgram(program);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DITHER);
    gl.uniform2i(uniforms.uSize, canvas.width, canvas.height);
    gl.uniform1i(uniforms.uRows, 0);
    gl.uniform1i(uniforms.uWheel, Number(wheel));
    gl.bindTexture(gl.TEXTURE_2D, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, null);
    let textureWidth = 1, textureHeight = 1;
    function dispose() {
      gl.deleteTexture(rows);
      gl.deleteProgram(program);
    }
    if (gl.getError() !== gl.NO_ERROR) {
      dispose();
      return null;
    }

    function draw({ model, minL, maxL, angleOffset, okhsl }, value) {
      if (gl.isContextLost()) return false;
      gl.uniform1i(uniforms.uModel, Number(Boolean(model)));
      gl.uniform1f(uniforms.uHue, wheel ? angleOffset : value);
      if (wheel) gl.uniform1f(uniforms.uLightness, value);
      gl.uniform1i(uniforms.uOkhsl, Number(okhsl));
      if (model) {
        const height = wheel ? WHEEL_HUES : canvas.height;
        const slices = Array.from({ length: height }, (_, y) => {
          const l = wheel ? value : minL + (1 - y / (height - 1)) * (maxL - minL);
          const h = wheel ? degrees(angleOffset + y * 360 / WHEEL_HUES) : value;
          return okhsl ? hslChromaParams(model, h, untoe(l)) : { l, ...model.chromaRay(l, h) };
        });
        const width = okhsl ? 2 : 1 + Math.max(...slices.map(({ spans }) => spans.length));
        if (width > maxTextureSize || height > maxTextureSize) return false;
        // Each row stores either OKHSL curve coefficients or the LCH gamut intervals.
        const texels = new Float32Array(width * height * 4);
        for (const [y, slice] of slices.entries()) {
          const start = y * width * 4;
          if (okhsl) texels.set(slice, start);
          else {
            const { l, at, spans } = slice;
            if (!spans.length) texels.set(emptyRayRgb(at), start);
            else {
              texels.set([spanLength(spans), l, 0, spans.length], start);
              for (const [i, span] of spans.entries()) texels.set(span, start + (i + 1) * 4);
            }
          }
        }
        if (!texels.every(Number.isFinite)) return false;
        if (width !== textureWidth || height !== textureHeight) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, texels);
          if (gl.getError() !== gl.NO_ERROR) return false;
          textureWidth = width;
          textureHeight = height;
        } else {
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.FLOAT, texels);
        }
        const { lightnessAxis, direction, sinAxis, coneToSrgb, power } = model.renderParams(value, wheel);
        const matrix = new Float32Array(coneToSrgb.flat());
        if (!(Math.fround(power) > 0) || !matrix.every(Number.isFinite) ||
            ![...lightnessAxis, ...direction, ...sinAxis, power].every(v => Number.isFinite(Math.fround(v)))) return false;
        gl.uniform3fv(uniforms.uLightnessAxis, lightnessAxis);
        gl.uniform3fv(uniforms.uDirection, direction);
        gl.uniform3fv(uniforms.uSinAxis, sinAxis);
        gl.uniformMatrix3fv(uniforms.uConeToSrgb, false, matrix);
        gl.uniform1f(uniforms.uPower, power);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }
    return { canvas, draw, dispose };
  }

  let nextPickerId = 0;
  function mountColorPicker(root, { layout, model, reference = 'hsl', initialColor = '#F18154', space = 'oklch' } = {}) {
    if (root.dataset.pickerLayout) return;
    let sides;
    try {
      if (layout !== 'wheel' && layout !== 'square') throw new Error('layout 必须是 wheel 或 square。');
      if (reference !== 'hsl' && reference !== 'oklab') throw new Error('reference 必须是 hsl 或 oklab。');
      if (typeof initialColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(initialColor)) throw new Error('initialColor 必须是 #RRGGBB 格式。');
      if (space !== 'oklch' && !(space === 'okhsl' && model === undefined && reference === 'hsl')) {
        throw new Error('OKHSL 仅支持与 sRGB 对照的标准 OKLab 模型。');
      }
      sides = reference === 'oklab' ? [
        { name: '原版 OKLab', model: createModel() },
        { name: '训练模型', model: createModel(model) },
      ] : [
        { name: 'RGB' },
        { name: space.toUpperCase(), model: createModel(model), okhsl: space === 'okhsl' },
      ];
    } catch (error) {
      const message = root.ownerDocument.createElement('p');
      message.className = 'kc-error';
      message.setAttribute('role', 'alert');
      message.textContent = error.message;
      root.replaceChildren(message);
      return;
    }
    root.dataset.pickerLayout = layout;
    root.classList.add('color-picker');
    const wheel = layout === 'wheel';
    const tau = 2 * Math.PI;
    const lightnessAt = ({ minL, maxL }, fraction) => minL + fraction * (maxL - minL);
    const lightnessFraction = ({ minL, maxL }, l) => clamp((l - minL) / (maxL - minL));
    const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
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

    function rgbToOklch(model, rgb, lastHue) {
      const [l, a, b] = model.fromLinearSrgb(rgb.map(lin));
      const c = Math.hypot(a, b);
      return c < 1e-7 ? { l, c: 0, h: lastHue } : { l, c, h: degrees(Math.atan2(b, a) * 360 / tau) };
    }

    // The displayed scale concatenates only the in-gamut portions of a chroma ray.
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

    function colorRamp(pane, h, l) {
      if (!pane.model) return t => bytes(hslToRgb({ h, l, s: t }));
      if (pane.okhsl) {
        const L = untoe(l), unit = hueUnit(h), params = hslChromaParams(pane.model, h, L);
        return s => bytes(pane.model.toLinearSrgb(labAt(L, hslChroma(s, params), unit)).map(encode));
      }
      const { at, spans } = pane.model.chromaRay(l, h);
      if (!spans.length) {
        const color = bytes(emptyRayRgb(at));
        return () => color;
      }
      return t => bytes(at(chromaAt(spans, t)).map(encode));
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
      const hues = WHEEL_HUES, radii = WHEEL_RADII;
      const palette = Array.from({ length: hues }, (_, i) => {
        const at = colorRamp(pane, degrees(pane.angleOffset + i * 360 / hues), l);
        return Array.from({ length: radii + 1 }, (_, j) => at(j / radii));
      });
      const pixel = [0, 0, 0];
      bitmap(pane.canvas, (x, y) => {
        const dx = 2 * (x + 0.5) / size - 1, dy = 2 * (y + 0.5) / size - 1;
        const angle = degrees(Math.atan2(dy, dx) * 360 / tau) * hues / 360;
        const radius = clamp(Math.hypot(dx, dy)) * radii;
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

    function useCanvas2d(pane) {
      pane.gpu.dispose();
      pane.canvas.replaceWith(pane.cpuCanvas);
      pane.canvas = pane.cpuCanvas;
      pane.gpu = null;
    }

    function drawPlane(pane, value) {
      if (pane.gpu) {
        if (pane.gpu.draw(pane, value)) return;
        useCanvas2d(pane);
      }
      if (wheel) drawWheel(pane, value);
      else drawSquare(pane, value);
    }

    function drawSquare(pane, h) {
      const { width, height } = pane.canvas;
      const rows = Array.from({ length: height }, (_, y) => colorRamp(pane, h, lightnessAt(pane, 1 - y / (height - 1))));
      bitmap(pane.canvas, (x, y) => rows[y](x / (width - 1)));
    }

    function drawStrip(pane, h, t) {
      const n = pane.strip.width - 1;
      // Hue references stay colorful even if the selected color is achromatic.
      bitmap(pane.strip, x => wheel ? colorRamp(pane, h, lightnessAt(pane, x / n))(t)
        : colorRamp(pane, degrees(360 * x / n), pane.model ? 0.71 : 0.5)(1));
    }

    const doc = root.ownerDocument;
    if (!doc.head.querySelector('style[data-oklch-picker]')) {
      const style = doc.createElement('style');
      style.setAttribute('data-oklch-picker', '');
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
      doc.head.append(style);
    }

    const prefix = `oklch-picker-${++nextPickerId}`;
    const size = wheel ? 384 : 256;
    const control = wheel ? '明度' : '色相';
    const keys = wheel ? '左右方向键调整色相，上下方向键调整半径。' : '左右方向键调整横轴，上下方向键调整明度。';
    root.insertAdjacentHTML('afterbegin', sides.map((side, i) => {
      const id = `${prefix}-${i}`;
      const { name } = side;
      return `<section aria-labelledby="${id}-name">
        <h2 class="cp-name" id="${id}-name">${name}${side.model ? '' : ' <small>(HSL)</small>'}</h2>
        <div class="cp-surface" role="group" tabindex="0" aria-label="${name}${wheel ? '色轮' : '方形色板'}" aria-describedby="${prefix}-keys ${id}-value">
          <canvas width="${size}" height="${size}" aria-hidden="true"></canvas><span class="cp-dot" aria-hidden="true"></span>
        </div>
        <div class="cp-strip">
          <canvas width="361" height="1" aria-hidden="true"></canvas>
          <input type="range" min="0" max="${wheel ? 100 : 360}" step="0.1" aria-label="${name} ${control}">
        </div>
        <div class="cp-value"><span class="cp-chip" aria-hidden="true"></span><code id="${id}-value"></code></div>
      </section>`;
    }).join('') + `<span class="cp-help" id="${prefix}-keys">${keys}按住 Shift 可加大调整步幅。</span>
      <span class="cp-help" role="status"></span>
      <p class="cp-caption">${space === 'okhsl' ? (wheel ? '角度选色相，半径调饱和度，下方滑条调明度。' : '横向调饱和度，纵向调明度，下方滑条选色相。')
        : reference === 'oklab'
        ? `${wheel ? '角度选色相，半径调色度，下方滑条调明度。' : '横向调色度，纵向调明度，下方滑条选色相。'}两侧选中的是同一个 sRGB 颜色，各自显示模型的 LCH 坐标。`
        : `${wheel ? '角度选色相，半径调饱和度或色度，下方滑条调明度。' : '横向调饱和度或色度，纵向调明度，下方滑条选色相。'}右侧只显示 sRGB 内可选的色度。`}${model ? '深灰区域无可选颜色。' : ''}</p>`);

    const panes = [...root.querySelectorAll('section')].map((section, i) => {
      const { model, okhsl = false } = sides[i];
      const [minL, maxL] = model?.lightness ?? [0, 1];
      return {
        model, okhsl, minL, maxL, angleOffset: model ? 0 : 342,
        surface: section.querySelector('.cp-surface'), canvas: section.querySelector('.cp-surface canvas'),
        dot: section.querySelector('.cp-dot'), strip: section.querySelector('.cp-strip canvas'),
        input: section.querySelector('input'), value: section.querySelector('code'),
      };
    });

    for (const pane of panes) {
      const gpu = createGlRenderer(pane.canvas, wheel);
      if (!gpu) continue;
      pane.gpu = gpu;
      pane.cpuCanvas = pane.canvas;
      pane.canvas.replaceWith(gpu.canvas);
      pane.canvas = gpu.canvas;
      gpu.canvas.addEventListener('webglcontextlost', () => {
        if (pane.gpu !== gpu) return;
        useCanvas2d(pane);
        drawPlane(pane, wheel ? pane.color.l : pane.color.h);
      }, { once: true });
    }

    let rgb = initialColor.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255);
    function syncSelection(pane) {
      const lastHue = pane.color?.h ?? 0;
      if (pane.model) {
        const { h, l, c } = rgbToOklch(pane.model, rgb, lastHue);
        if (pane.okhsl) {
          pane.color = { h, l: clamp(toe(clamp(l))), t: c ? hslSaturation(c, hslChromaParams(pane.model, h, l)) : 0 };
        } else pane.color = { h, l, c, t: fractionAt(pane.model.chromaRay(l, h).spans, c) };
      } else {
        const { h, l, s } = rgbToHsl(rgb, lastHue);
        pane.color = { h, l, t: s };
      }
    }
    for (const pane of panes) syncSelection(pane);

    function select(pane, h, l, t) {
      if (pane.okhsl) {
        const L = untoe(l), c = hslChroma(t, hslChromaParams(pane.model, h, L));
        rgb = pane.model.toLinearSrgb(labAt(L, c, hueUnit(h))).map(encode);
        pane.color = { h, l, t };
      } else if (pane.model) {
        const { at, spans } = pane.model.chromaRay(l, h);
        const c = chromaAt(spans, t);
        const linear = at(c);
        if (!inSrgb(linear) && !spans.length) {
          announce = undefined;
          scheduleRender();
          return;
        }
        pane.color = { h, l, c, t: spans.length ? t : 0 };
        rgb = linear.map(encode);
      } else {
        pane.color = { h, l, t };
        rgb = hslToRgb({ h, s: t, l });
      }
      for (const other of panes) if (other !== pane) syncSelection(other);
      scheduleRender();
    }

    function render() {
      const hex = '#' + bytes(rgb).map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
      root.style.setProperty('--picked', hex);
      for (const pane of panes) {
        const { h, l, t, c } = pane.color;
        const angle = (h - pane.angleOffset) * tau / 360;
        const x = wheel ? (1 + Math.cos(angle) * t) / 2 : t;
        const lightness = lightnessFraction(pane, l);
        const y = wheel ? (1 + Math.sin(angle) * t) / 2 : 1 - lightness;
        pane.dot.style.left = `${100 * x}%`;
        pane.dot.style.top = `${100 * y}%`;
        pane.input.value = (wheel ? lightness * 100 : h).toFixed(1);
        pane.input.setAttribute('aria-valuetext', wheel ? `${(100 * l).toFixed(1)}%` : `${h.toFixed(1)}°`);
        const notation = reference === 'oklab' ? 'LCH' : 'oklch';
        if (pane.okhsl) {
          pane.value.textContent = `okhsl(${h.toFixed(2)}° ${(100 * t).toFixed(1)}% ${(100 * l).toFixed(1)}%)`;
        } else pane.value.textContent = pane.model ? `${notation}(${l.toFixed(4)} ${c.toFixed(4)} ${h.toFixed(2)})` : hex;
        const planeKey = (wheel ? l : h).toFixed(5);
        if (pane.planeKey !== planeKey) {
          drawPlane(pane, wheel ? l : h);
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
        const { h, l } = pane.color;
        if (!wheel) return select(pane, h, lightnessAt(pane, clamp(1 - y)), clamp(x));
        const dx = 2 * x - 1, dy = 2 * y - 1;
        const t = clamp(Math.hypot(dx, dy));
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
        const { h, l, t } = pane.color, step = event.shiftKey ? 10 : 1;
        announce = pane;
        if (wheel) select(pane, degrees(h + horizontal * step), l, clamp(t + vertical * step / 100));
        else select(pane, h, lightnessAt(pane, clamp(lightnessFraction(pane, l) + vertical * step / 100)), clamp(t + horizontal * step / 100));
      });
      input.addEventListener('input', () => {
        const { h, l, t } = pane.color;
        if (wheel) select(pane, h, lightnessAt(pane, input.valueAsNumber / 100), t);
        else select(pane, input.valueAsNumber, l, t);
      });
    }
    render();
  }

  // Oklab.mountPicker(root, { layout: 'wheel' | 'square', model: { inputSpace, M1, M2, gamma } })
  // Omit model to use standard OKLab. Set reference: 'oklab' to compare two LCH models.
  let standardModel;
  function okhslToOklch(h, s, l) {
    standardModel ??= createModel();
    const L = untoe(clamp(l));
    const C = hslChroma(clamp(s), hslChromaParams(standardModel, degrees(h), L));
    return [L, C, h];
  }

  window.Oklab = Object.freeze({ createModel, mountPicker: mountColorPicker, okhslToOklch });
})();
