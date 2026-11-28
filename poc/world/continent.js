(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ContinentStep1 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BASE_FREQ = 3.4;
  const OCTAVES = 9;
  const LACUNARITY = 2.1;
  const PERSISTENCE = 0.55;
  const WARP_FREQ = 2.1;
  const WARP_AMP = 0.34;
  const WARP_OCT = 2;
  const MACRO_FREQ = 0.5;
  const MACRO_AMP = 1.6;
  const FALL_INNER = 0.45;
  const FALL_OUTER = 1.15;
  const EDGE_FALLOFF = 0.7;
  const BAND_WIDTH = 0.045;
  const BAND_STRENGTH = 0.55;
  const LAND_TARGET = 0.425;
  const JITTER_FREQ = 72;
  const JITTER_AMP = 0.012;
  const COAST_FREQ = 120;
  const COAST_OCT = 2;
  const COAST_WARP = 0.08;
  const COAST_PX = 3;
  const COAST_EDGE = 0.12;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function grad(h, x, y) {
    switch (h & 7) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      case 3: return -x - y;
      case 4: return x;
      case 5: return -x;
      case 6: return y;
      default: return -y;
    }
  }

  function makeNoise(seed) {
    const rnd = mulberry32(seed >>> 0);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    return function (x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const u = fade(xf);
      const v = fade(yf);
      const x0 = xi & 255;
      const y0 = yi & 255;
      const aa = perm[perm[x0] + y0];
      const ab = perm[perm[x0] + y0 + 1];
      const ba = perm[perm[x0 + 1] + y0];
      const bb = perm[perm[x0 + 1] + y0 + 1];
      const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
      const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
      return lerp(x1, x2, v);
    };
  }

  function fbm(noise, x, y, octaves, lacunarity, persistence) {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise(x * freq, y * freq);
      norm += amp;
      amp *= persistence;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  function thresholdAt(field, target) {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < field.length; i++) {
      if (field[i] < min) min = field[i];
      if (field[i] > max) max = field[i];
    }
    const bins = 2048;
    const hist = new Uint32Array(bins);
    const scale = (bins - 1) / (max - min || 1);
    for (let i = 0; i < field.length; i++) {
      hist[Math.min(bins - 1, Math.floor((field[i] - min) * scale))]++;
    }
    const want = field.length * (1 - target);
    let acc = 0;
    let bin = 0;
    while (bin < bins - 1 && acc + hist[bin] < want) acc += hist[bin++];
    return min + (bin + 0.5) / scale;
  }

  function analyze(mask, size) {
    const total = mask.length;
    let land = 0;
    let border = 0;
    for (let i = 0; i < total; i++) if (mask[i]) land++;
    for (let i = 0; i < size; i++) {
      if (mask[i]) border++;
      if (mask[(size - 1) * size + i]) border++;
      if (mask[i * size]) border++;
      if (mask[i * size + size - 1]) border++;
    }
    const seen = new Uint8Array(total);
    const queue = new Int32Array(total);
    let largest = 0;
    for (let start = 0; start < total; start++) {
      if (!mask[start] || seen[start]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      seen[start] = 1;
      let count = 0;
      while (head < tail) {
        const idx = queue[head++];
        count++;
        const x = idx % size;
        if (x > 0 && mask[idx - 1] && !seen[idx - 1]) {
          seen[idx - 1] = 1;
          queue[tail++] = idx - 1;
        }
        if (x + 1 < size && mask[idx + 1] && !seen[idx + 1]) {
          seen[idx + 1] = 1;
          queue[tail++] = idx + 1;
        }
        if (idx >= size && mask[idx - size] && !seen[idx - size]) {
          seen[idx - size] = 1;
          queue[tail++] = idx - size;
        }
        if (idx + size < total && mask[idx + size] && !seen[idx + size]) {
          seen[idx + size] = 1;
          queue[tail++] = idx + size;
        }
      }
      if (count > largest) largest = count;
    }
    return {
      landFraction: land / total,
      largestShare: land ? largest / land : 0,
      borderLand: border,
    };
  }

  function cleanMask(mask, size) {
    const src = new Uint8Array(mask);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const i = y * size + x;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if ((dx || dy) && src[i + dy * size + dx]) n++;
          }
        }
        if (src[i]) {
          if (n === 0) mask[i] = 0;
        } else if (src[i - 1] && src[i + 1] && src[i - size] && src[i + size]) {
          mask[i] = 255;
        }
      }
    }
  }

  function coastDistance(mask, size, radius) {
    const total = mask.length;
    const dist = new Uint8Array(total).fill(radius + 1);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const v = mask[i];
        if ((x > 0 && mask[i - 1] !== v) || (x + 1 < size && mask[i + 1] !== v)
          || (y > 0 && mask[i - size] !== v) || (y + 1 < size && mask[i + size] !== v)) {
          dist[i] = 0;
          queue[tail++] = i;
        }
      }
    }
    while (head < tail) {
      const i = queue[head++];
      if (dist[i] >= radius) continue;
      const x = i % size;
      const nd = dist[i] + 1;
      if (x > 0 && dist[i - 1] > nd) { dist[i - 1] = nd; queue[tail++] = i - 1; }
      if (x + 1 < size && dist[i + 1] > nd) { dist[i + 1] = nd; queue[tail++] = i + 1; }
      if (i >= size && dist[i - size] > nd) { dist[i - size] = nd; queue[tail++] = i - size; }
      if (i + size < total && dist[i + size] > nd) { dist[i + size] = nd; queue[tail++] = i + size; }
    }
    return dist;
  }

  function coastDetail(mask, size, noise) {
    const dist = coastDistance(mask, size, COAST_PX);
    const out = new Uint8Array(mask);
    const inv = 1 / size;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const d = dist[i];
        if (d > COAST_PX) continue;
        const u = (x + 0.5) * inv;
        const v = (y + 0.5) * inv;
        const wx = fbm(noise, u * 14 + 5.7, v * 14 + 19.3, 1, LACUNARITY, PERSISTENCE);
        const wy = fbm(noise, u * 14 - 9.1, v * 14 + 44.7, 1, LACUNARITY, PERSISTENCE);
        const c = fbm(noise,
          (u + COAST_WARP * wx) * COAST_FREQ + 101.3,
          (v + COAST_WARP * wy) * COAST_FREQ + 57.9,
          COAST_OCT, LACUNARITY, PERSISTENCE);
        const limit = COAST_EDGE + 0.075 * d;
        if (mask[i]) {
          if (c < -limit) out[i] = 0;
        } else if (c > limit) {
          out[i] = 255;
        }
      }
    }
    return out;
  }

  function keepLargest(mask, size) {
    const total = mask.length;
    const seen = new Uint8Array(total);
    const queue = new Int32Array(total);
    let largest = 0;
    let largestStart = -1;
    for (let start = 0; start < total; start++) {
      if (!mask[start] || seen[start]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      seen[start] = 1;
      let count = 0;
      while (head < tail) {
        const idx = queue[head++];
        count++;
        const x = idx % size;
        if (x > 0 && mask[idx - 1] && !seen[idx - 1]) {
          seen[idx - 1] = 1;
          queue[tail++] = idx - 1;
        }
        if (x + 1 < size && mask[idx + 1] && !seen[idx + 1]) {
          seen[idx + 1] = 1;
          queue[tail++] = idx + 1;
        }
        if (idx >= size && mask[idx - size] && !seen[idx - size]) {
          seen[idx - size] = 1;
          queue[tail++] = idx - size;
        }
        if (idx + size < total && mask[idx + size] && !seen[idx + size]) {
          seen[idx + size] = 1;
          queue[tail++] = idx + size;
        }
      }
      if (count > largest) {
        largest = count;
        largestStart = start;
      }
    }
    if (largestStart < 0) return;
    const out = new Uint8Array(total);
    seen.fill(0);
    let head = 0;
    let tail = 0;
    queue[tail++] = largestStart;
    seen[largestStart] = 1;
    out[largestStart] = 255;
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % size;
      if (x > 0 && mask[idx - 1] && !seen[idx - 1]) {
        seen[idx - 1] = 1;
        out[idx - 1] = 255;
        queue[tail++] = idx - 1;
      }
      if (x + 1 < size && mask[idx + 1] && !seen[idx + 1]) {
        seen[idx + 1] = 1;
        out[idx + 1] = 255;
        queue[tail++] = idx + 1;
      }
      if (idx >= size && mask[idx - size] && !seen[idx - size]) {
        seen[idx - size] = 1;
        out[idx - size] = 255;
        queue[tail++] = idx - size;
      }
      if (idx + size < total && mask[idx + size] && !seen[idx + size]) {
        seen[idx + size] = 1;
        out[idx + size] = 255;
        queue[tail++] = idx + size;
      }
    }
    mask.set(out);
  }

  function clearBorder(mask, size) {
    for (let i = 0; i < size; i++) {
      mask[i] = 0;
      mask[(size - 1) * size + i] = 0;
      mask[i * size] = 0;
      mask[i * size + size - 1] = 0;
    }
  }

  function generate(seed, size) {
    const noise = makeNoise(seed >>> 0);
    const res = size === 1024 ? 1024 : 512;
    const field = new Float32Array(res * res);
    const inv = 1 / res;
    let i = 0;
    for (let y = 0; y < res; y++) {
      const v = (y + 0.5) * inv;
      for (let x = 0; x < res; x++) {
        const u = (x + 0.5) * inv;
        const wx = fbm(noise, u * WARP_FREQ + 13.7, v * WARP_FREQ + 7.3,
          WARP_OCT, LACUNARITY, PERSISTENCE);
        const wy = fbm(noise, u * WARP_FREQ - 4.1, v * WARP_FREQ + 21.9,
          WARP_OCT, LACUNARITY, PERSISTENCE);
        const detail = fbm(noise, (u + WARP_AMP * wx) * BASE_FREQ + 50,
          (v + WARP_AMP * wy) * BASE_FREQ + 50, OCTAVES, LACUNARITY, PERSISTENCE);
        const macro = fbm(noise, u * MACRO_FREQ + 91.1, v * MACRO_FREQ + 33.7,
          2, LACUNARITY, PERSISTENCE);
        const dx = 2 * u - 1;
        const dy = 2 * v - 1;
        const d = Math.sqrt(dx * dx + dy * dy);
        const t = Math.min(1, Math.max(0, (d - FALL_INNER) / (FALL_OUTER - FALL_INNER)));
        const fall = t * t * (3 - 2 * t);
        const edge = Math.min(u, 1 - u, v, 1 - v);
        const b = Math.min(1, edge / BAND_WIDTH);
        const band = b * b * (3 - 2 * b);
        const jitter = noise(u * JITTER_FREQ + 301.7, v * JITTER_FREQ + 173.1);
        field[i++] = detail + MACRO_AMP * macro - EDGE_FALLOFF * fall
          - BAND_STRENGTH * (1 - band) + JITTER_AMP * jitter;
      }
    }
    const threshold = thresholdAt(field, LAND_TARGET);
    const mask = new Uint8Array(field.length);
    for (let k = 0; k < field.length; k++) mask[k] = field[k] > threshold ? 255 : 0;
    const closed = coastDetail(mask, res, noise);
    keepLargest(closed, res);
    cleanMask(closed, res);
    clearBorder(closed, res);
    return { mask: closed, size: res, seed: seed >>> 0 };
  }

  return { generate, analyze };
});
