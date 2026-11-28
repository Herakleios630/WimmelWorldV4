/* ISO L-house preview with normal-map day/night, windows, fire and smoke. */
(function () {
  'use strict';
  const HK = window.HK;
  const CW = 300, CH = 210;
  const FACE_COLOURS = {
    0: [0, 0, 0], 1: [222, 208, 176], 2: [190, 178, 152],
    3: [208, 194, 164], 4: [172, 160, 136], 5: [200, 85, 46],
    6: [142, 58, 32], 7: [228, 214, 182], 8: [188, 172, 140],
    20: [74, 96, 62], 21: [128, 106, 72], 30: [120, 170, 200],
    31: [190, 60, 50], 32: [220, 176, 70], 33: [90, 84, 78],
    34: [130, 126, 118], 35: [80, 84, 92], 36: [120, 88, 52],
    37: [92, 62, 38]
  };
  const state = {
    rot: 0, style: 'fachwerk', palette: 'p01', zoom: 4,
    grid: false, masks: false, onlyMask: false,
    time: 12, smoke: true, normalView: false, seed: 1,
    doy: 172, snow: false
  };
  let current = null;
  let OX = 0, OY = 0;
  const puffs = [];
  let lastSmoke = 0;

  function qs() { return new URLSearchParams(location.search); }

  function readState() {
    const q = qs();
    if (q.get('rot')) state.rot = parseInt(q.get('rot'), 10) || 0;
    if (q.get('style')) state.style = q.get('style');
    if (q.get('palette')) state.palette = q.get('palette');
    if (q.get('zoom')) state.zoom = parseInt(q.get('zoom'), 10) || 4;
    if (q.get('time') != null) state.time = parseFloat(q.get('time')) || 12;
    if (q.get('seed') != null) state.seed = parseInt(q.get('seed'), 10) || 1;
    if (q.get('doy') != null) state.doy = parseInt(q.get('doy'), 10) || 172;
    for (const key of ['grid', 'masks', 'onlyMask', 'smoke', 'normalView', 'snow']) {
      if (q.get(key) != null) state[key] = q.get(key) === '1';
    }
  }

  function writeState() {
    const q = new URLSearchParams();
    q.set('rot', String(state.rot));
    q.set('style', state.style);
    q.set('palette', state.palette);
    q.set('zoom', String(state.zoom));
    q.set('time', state.time.toFixed(2));
    q.set('seed', String(state.seed));
    q.set('doy', String(state.doy));
    for (const key of ['grid', 'masks', 'onlyMask', 'smoke', 'normalView', 'snow']) {
      if (state[key]) q.set(key, '1');
    }
    if (qs().get('selftest') === '1') q.set('selftest', '1');
    history.replaceState(null, '', location.pathname + '?' + q.toString());
  }

  function maskRGBA(comp) {
    const out = new Uint8ClampedArray(comp.width * comp.height * 4);
    for (let i = 0; i < comp.ids.length; i++) {
      const c = FACE_COLOURS[comp.ids[i]] || FACE_COLOURS[0];
      const q = i * 4;
      out[q] = c[0]; out[q + 1] = c[1]; out[q + 2] = c[2];
      out[q + 3] = comp.ids[i] ? 255 : 0;
    }
    return out;
  }

  function offscreen(w, h, rgba) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
    return c;
  }

  function drawGrid(ctx, comp, ox, oy) {
    const m = comp.metrics.scene;
    const ids = comp.ids;
    const w = comp.width, h = comp.height;
    const u0 = m.u0, v0 = m.v0;
    const project = (x, y) => [(x - y) * 16.0, -(x + y) * 8.0];
    const put = (u, v, colour) => {
      const ix = Math.round(u - u0) + ox;
      const iy = Math.round((v0 + h) - v) + oy;
      const px = ix - ox, py = iy - oy;
      if (px < 0 || py < 0 || px >= w || py >= h) return;
      const fid = ids[py * w + px];
      if (fid !== 20 && fid !== 21) return;
      ctx.fillStyle = colour;
      ctx.fillRect(ix, iy, 1, 1);
    };
    const line = (x0, y0, x1, y1, colour) => {
      const len = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
      const steps = Math.ceil(len * 4);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const [u, v] = project(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        put(u, v, colour);
      }
    };
    for (let k = -1; k <= 7; k++) {
      line(k, -1, k, 7, 'rgba(38,54,34,.85)');
      line(-1, k, 7, k, 'rgba(38,54,34,.85)');
    }
    for (const k of [0, 6]) {
      line(k, -1, k, 7, 'rgba(150,220,140,.95)');
      line(-1, k, 7, k, 'rgba(150,220,140,.95)');
    }
  }

  function sunFor(t, doy) {
    const lat = 51.96 * Math.PI / 180;
    const decl = 23.44 * Math.PI / 180 *
      Math.sin(2 * Math.PI * (doy - 81) / 365);
    const H = (t - 12) * 15 * Math.PI / 180;
    const sinE = Math.sin(lat) * Math.sin(decl) +
      Math.cos(lat) * Math.cos(decl) * Math.cos(H);
    const elev = Math.asin(Math.max(-1, Math.min(1, sinE)));
    const cosAz = (Math.sin(decl) - Math.sin(lat) * Math.sin(elev)) /
      (Math.cos(lat) * Math.cos(elev) || 1e-6);
    let az = Math.acos(Math.max(-1, Math.min(1, cosAz)));
    if (H > 0) az = 2 * Math.PI - az;
    const dir = [Math.sin(az) * Math.cos(elev),
      -Math.cos(az) * Math.cos(elev), Math.sin(elev)];
    const n = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const day = elev > 0.02;
    const sunDir = [dir[0] / n, dir[1] / n, dir[2] / n];
    const moonRaw = [-sunDir[0], -sunDir[1], Math.max(0.24, -sunDir[2])];
    const mn = Math.hypot(moonRaw[0], moonRaw[1], moonRaw[2]) || 1;
    const moonDir = [moonRaw[0] / mn, moonRaw[1] / mn, moonRaw[2] / mn];
    const twi = smoothstep(-0.12, 0.18, elev);
    const tint = [
      lerp(0.62, 1.00, twi), lerp(0.72, 0.96, twi),
      lerp(1.00, 0.88, twi)
    ];
    return {
      dir: sunDir,
      intensity: (0.25 + 0.70 * Math.sin(Math.max(0, elev))) * twi,
      ambient: 0.13 + twi * (0.27 + 0.20 * Math.max(0, elev)),
      tint: tint,
      moon: {
        dir: moonDir,
        intensity: (1 - twi) * 0.17,
        tint: [0.74, 0.82, 1.0]
      },
      twi: twi, day: day, elev: elev
    };
  }

  function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lightFor(sun) {
    const daySide = sun.intensity >= sun.moon.intensity;
    return {
      dir: daySide ? sun.dir : sun.moon.dir,
      intensity: daySide ? sun.intensity : sun.moon.intensity,
      tint: sun.tint, ambient: sun.ambient,
      sunDir: sun.dir, sunI: sun.intensity,
      moonDir: sun.moon.dir, moonI: sun.moon.intensity
    };
  }

  const VIEW = [0.5533, 0.5533, 0.6227];
  const SCR_R = [0.7071, -0.7071, 0];
  const SCR_U = [-0.4423, -0.4423, 0.7863];

  function n2hash(ix, iy) {
    let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function noise2(x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = n2hash(x0, y0), b = n2hash(x0 + 1, y0);
    const c = n2hash(x0, y0 + 1), d = n2hash(x0 + 1, y0 + 1);
    const top = a + (b - a) * sx;
    const bot = c + (d - c) * sx;
    return top + (bot - top) * sy;
  }

  function snowHeight(px, py) {
    return noise2(px * 0.12, py * 0.12) * 0.70 +
      noise2(px * 0.31 + 7.3, py * 0.31 + 3.1) * 0.30;
  }

  function glintK(px, py, face, lx, ly) {
    if (face < 0.62) return 0;
    const cr = noise2(px * 1.55 + lx * 29.0 + 5.1,
      py * 1.55 + ly * 29.0 + 9.7);
    if (cr <= 0.82) return 0;
    return Math.min(1, (cr - 0.82) * 4.2 + face * 0.12);
  }

  const FIRE_STOPS = [
    [64, 8, 4], [96, 14, 5], [136, 26, 7], [180, 46, 10],
    [220, 78, 17], [246, 120, 30], [255, 168, 58], [255, 210, 110],
    [255, 240, 180], [255, 252, 228]
  ];

  function fireCol(k) {
    const n = FIRE_STOPS.length - 1;
    return FIRE_STOPS[Math.max(0, Math.min(n, Math.round(k * n)))];
  }

  function bboxIndices(list, w) {
    if (!list.length) return null;
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const i of list) {
      const x = i % w, y = (i / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return { x0: x0, y0: y0, x1: x1, y1: y1,
      w: x1 - x0 + 1, h: y1 - y0 + 1, n: list.length,
      cx: (x0 + x1) * 0.5, cy: (y0 + y1) * 0.5 };
  }

  function clusterPixels(list, w, radius) {
    if (!list.length) return [];
    const has = new Set(list);
    const seen = new Set();
    const groups = [];
    for (const start of list) {
      if (seen.has(start)) continue;
      const stack = [start];
      const cells = [];
      seen.add(start);
      while (stack.length) {
        const i = stack.pop();
        cells.push(i);
        const x = i % w, y = (i / w) | 0;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0) continue;
            const ni = ny * w + nx;
            if (has.has(ni) && !seen.has(ni)) {
              seen.add(ni);
              stack.push(ni);
            }
          }
        }
      }
      groups.push(bboxIndices(cells, w));
    }
    return groups.sort((a, b) => a.cx - b.cx);
  }

  function fireCoalLevel(px, py, box, ph) {
    const nx = (px - box.cx) / Math.max(3, box.w * 0.5);
    const ny = (py - box.cy) / Math.max(3, box.h * 0.5);
    const radial = Math.max(0, 1 - Math.hypot(nx, ny));
    const n1 = noise2(px * 0.62 + ph * 2.9, py * 0.62 - ph * 4.1);
    const n2 = noise2(px * 1.31 - ph * 4.3 + 7.0, py * 1.31 + ph * 2.1);
    const flick = 0.5 + 0.5 * Math.sin(ph * 8.0 + px * 0.9 + py * 0.55);
    return Math.max(0, Math.min(1,
      0.12 + 0.32 * radial + 0.34 * n1 + 0.14 * n2 + 0.12 * flick));
  }

  function drawFlames(out, comp, box, ph) {
    const w = comp.width, h = comp.height;
    const put = (x, y, kf) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const idx = y * w + x;
      if (!comp.index.data[idx]) return;
      const col = fireCol(Math.max(0, Math.min(1, kf)));
      const q = idx * 4;
      out[q] = col[0]; out[q + 1] = col[1]; out[q + 2] = col[2];
      out[q + 3] = 255;
    };
    for (let k = 0; k < 4; k++) {
      const off = (k - 1.5) * 2.6;
      const hgt = 4 + Math.floor(4.4 *
        (0.5 + 0.5 * noise2(ph * 1.9 + k * 3.7, k * 2.1 + 1.3)));
      for (let yy = 0; yy < hgt; yy++) {
        const sway = Math.sin(ph * 4.6 + k * 1.9 + yy * 0.7) *
          (0.7 + yy * 0.12);
        const x = Math.round(box.cx + off + sway);
        const y = box.y0 - 1 - yy;
        const n = noise2(x * 1.9 + ph * 5.1, y * 1.9 - ph * 2.7);
        put(x, y, 0.94 - 0.46 * (yy / hgt) + (n - 0.5) * 0.18);
      }
    }
    for (let s = 0; s < 4; s++) {
      const life = (ph * 0.55 + s * 0.29) % 1;
      if (life > 0.86) continue;
      const x = Math.round(box.cx + Math.sin(ph * 1.7 + s * 2.4) *
        (2 + 7 * life) + (s - 1.5) * 1.5);
      const y = Math.round(box.y0 - 6 - life * 18);
      put(x, y, 0.86 * (1 - life) + 0.08);
    }
  }

  function wakeHour() {
    return 5.8 + (state.seed % 5) * 0.1;
  }

  function sleepHour() {
    return 21.8 + (state.seed % 6) * 0.3;
  }

  function darknessAt(t, doy) {
    const elev = sunFor(t, doy).elev;
    return 1 - smoothstep(-0.03, 0.14, elev);
  }

  function windowFactor(t, doy) {
    const d = doy == null ? state.doy : doy;
    const awake = t >= wakeHour() && t < sleepHour();
    if (!awake) return 0.0;
    return smoothstep(0.35, 0.75, darknessAt(t, d));
  }

  function lightRGBA(comp, lut, t, phase) {
    const ph = phase || 0;
    const w = comp.width, h = comp.height;
    const out = new Uint8ClampedArray(w * h * 4);
    const sun = sunFor(t, state.doy);
    const light = lightFor(sun);
    const tw = sun.twi;
    const Ls = light.sunDir, Lm = light.moonDir;
    const useSun = light.sunI >= light.moonI;
    const glintDir = useSun ? Ls : Lm;
    const glintI = useSun ? light.sunI : light.moonI;
    const snowTint = [
      lerp(0.72, 0.99, tw), lerp(0.82, 1.00, tw), lerp(1.08, 1.03, tw)
    ];
    const win = windowFactor(t);
    const winF = win > 0
      ? win * (0.94 + 0.06 * Math.sin(ph * 1.7))
      : 0.0;
    const glintPower = Math.min(1, glintI / 0.85);

    const firePx = [], winPx = [];
    for (let i = 0; i < comp.emissive.length; i++) {
      const e = comp.emissive[i];
      if (e === 2) firePx.push(i);
      else if (e === 1) winPx.push(i);
    }
    const fireBox = bboxIndices(firePx, w);
    const windowBoxes = clusterPixels(winPx, w, 3).filter(b => b.n >= 4);
    const fireFlick = 0.78 + 0.22 * noise2(ph * 2.6 + 1.3, 3.7);
    const glows = [];
    if (fireBox) {
      glows.push({ cx: fireBox.cx, cy: fireBox.cy, r: 26,
        p: (0.30 + 0.28 * (1 - tw)) * fireFlick, c: [255, 120, 40] });
    }
    if (winF > 0) {
      for (const b of windowBoxes) {
        const wf = 0.88 + 0.12 * Math.sin(ph * 1.6 + b.cx * 0.21);
        glows.push({ cx: b.cx, cy: b.cy, r: 15,
          p: 0.17 * winF * wf, c: [255, 152, 72] });
      }
    }

    for (let i = 0; i < w * h; i++) {
      const v = comp.index.data[i];
      if (!v) continue;
      const px = i % w, py = (i / w) | 0;
      const em = comp.emissive[i];
      const q = i * 4;
      if (em === 2) {
        const col = fireCol(fireCoalLevel(px, py, fireBox, ph));
        out[q] = col[0]; out[q + 1] = col[1]; out[q + 2] = col[2];
        out[q + 3] = 255;
        continue;
      }
      const p = v * 4;
      const nx = comp.normals[i * 3];
      const ny = comp.normals[i * 3 + 1];
      const nz = comp.normals[i * 3 + 2];
      const ndlS = Math.max(0, nx * Ls[0] + ny * Ls[1] + nz * Ls[2]);
      const ndlM = Math.max(0, nx * Lm[0] + ny * Lm[1] + nz * Lm[2]);
      const sh = light.ambient + ndlS * light.sunI + ndlM * light.moonI;
      let r = lut[p] * sh * light.tint[0];
      let g = lut[p + 1] * sh * light.tint[1];
      let b = lut[p + 2] * sh * light.tint[2];
      if (em === 1 && winF > 0) {
        const cf = winF * (0.92 + 0.08 *
          Math.sin(ph * 1.8 + px * 0.13 + py * 0.09));
        r += 236 * cf; g += 156 * cf; b += 66 * cf;
      }
      const fid = comp.ids[i];
      const noSnow = fid === 33 || fid === 34 || fid === 35 || fid === 36;
      if (state.snow && !noSnow) {
        const hgt = snowHeight(px, py);
        const dhx = (snowHeight(px + 2, py) - snowHeight(px - 2, py)) * 0.5;
        const dhy = (snowHeight(px, py + 2) - snowHeight(px, py - 2)) * 0.5;
        let snx = nx - dhx * 7.0;
        let sny = ny - dhy * 7.0;
        const snl = Math.hypot(snx, sny, nz) || 1;
        snx /= snl; sny /= snl;
        const snz = nz / snl;
        const snow = Math.max(0, Math.min(1,
          (nz - 0.04) / 0.42 + (hgt - 0.5) * 0.12));
        if (snow > 0) {
          const shade = (0.30 + 0.08 * Math.min(1, sh / 0.45)) * (1 - tw) +
            (0.90 + 0.10 * Math.min(1, sh / 1.45)) * tw;
          const step = hgt < 0.34 ? -5 : (hgt > 0.70 ? 5 : 0);
          const albedo = 232 + step;
          const sr = albedo * shade * snowTint[0];
          const sg = albedo * shade * snowTint[1];
          const sb = albedo * shade * snowTint[2];
          r = r * (1 - snow) + sr * snow;
          g = g * (1 - snow) + sg * snow;
          b = b * (1 - snow) + sb * snow;
          const face = Math.max(0, snx * glintDir[0] + sny * glintDir[1] +
            snz * glintDir[2]);
          const gk = glintK(px, py, face, glintDir[0], glintDir[1]);
          if (gk > 0 && glintPower > 0.02) {
            const k = Math.min(1, gk * (0.55 + glintPower * 0.90) *
              (0.30 + 0.70 * tw));
            const gc = [
              lerp(176, 253, tw), lerp(207, 254, tw), lerp(255, 255, tw)
            ];
            r += (gc[0] - r) * k;
            g += (gc[1] - g) * k;
            b += (gc[2] - b) * k;
          }
        }
      }
      if (glows.length && em === 0) {
        let gr = 0, gg = 0, gb = 0, gmod = 0;
        for (let gi = 0; gi < glows.length; gi++) {
          const gd = glows[gi];
          const dx = px - gd.cx, dy = py - gd.cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= gd.r * gd.r) continue;
          if (!gmod) {
            gmod = 0.62 + 0.72 * noise2(px * 0.21 + 2.2, py * 0.21 - 1.7);
          }
          let f = 1 - Math.sqrt(d2) / gd.r;
          f = Math.round(f * f * gmod * 8) / 8;
          gr += gd.c[0] * gd.p * f;
          gg += gd.c[1] * gd.p * f;
          gb += gd.c[2] * gd.p * f;
        }
        r += gr; g += gg; b += gb;
      }
      out[q] = r; out[q + 1] = g; out[q + 2] = b; out[q + 3] = 255;
    }
    if (fireBox) drawFlames(out, comp, fireBox, ph);
    return out;
  }

  function normalRGBA(comp) {
    const w = comp.width, h = comp.height;
    const out = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const v = comp.index.data[i];
      if (!v) continue;
      const q = i * 4;
      out[q] = (comp.normals[i * 3] * 0.5 + 0.5) * 255;
      out[q + 1] = (comp.normals[i * 3 + 1] * 0.5 + 0.5) * 255;
      out[q + 2] = (comp.normals[i * 3 + 2] * 0.5 + 0.5) * 255;
      out[q + 3] = 255;
    }
    return out;
  }

  function spawnSmoke(comp, now) {
    const anchors = (comp.metrics.scene || {}).smoke_px || [];
    if (!anchors.length) return;
    for (const a of anchors) {
      const pu = {
        x: a[0] + (Math.random() - 0.5) * 2,
        y: a[1] - 2,
        vx: 1.5 + Math.random() * 2.5,
        vy: -7 - Math.random() * 4,
        life: 0, max: 2.2 + Math.random() * 1.6,
        size: 5 + Math.random() * 4
      };
      puffs.push(pu);
    }
  }

  function puffColour(lx, ly, light) {
    const r2 = Math.min(1, lx * lx + ly * ly);
    const pnz = Math.sqrt(Math.max(0.12, 1 - r2));
    let nx = SCR_R[0] * lx + SCR_U[0] * ly + VIEW[0] * pnz;
    let ny = SCR_R[1] * lx + SCR_U[1] * ly + VIEW[1] * pnz;
    let nz = SCR_R[2] * lx + SCR_U[2] * ly + VIEW[2] * pnz;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const ndl = Math.max(0, nx * light.dir[0] + ny * light.dir[1] +
      nz * light.dir[2]);
    const sh = 0.16 + Math.min(1.25, ndl * light.intensity * 1.10);
    const q = c => Math.round(Math.max(0, Math.min(255, c)) / 6) * 6;
    return [
      q(216 * sh * light.tint[0]),
      q(222 * sh * light.tint[1]),
      q(232 * sh * light.tint[2])
    ];
  }

  function drawSmoke(ctx, comp, ox, oy, now) {
    if (!state.smoke) {
      puffs.length = 0;
      return;
    }
    if (now - lastSmoke > 190) {
      lastSmoke = now;
      spawnSmoke(comp, now);
    }
    const light = lightFor(sunFor(state.time, state.doy));
    const dt = 1 / 60;
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.life += dt;
      if (p.life > p.max) { puffs.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 1.2 * dt;
      const t = p.life / p.max;
      const alpha = 0.58 * (1 - t);
      const PUFF = [
        [0, 0, 1, 1, 1, 0, 0],
        [0, 1, 2, 2, 1, 1, 0],
        [1, 2, 2, 3, 2, 1, 1],
        [1, 2, 3, 3, 2, 2, 1],
        [0, 1, 2, 2, 2, 1, 0],
        [0, 0, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 0, 0, 0]
      ];
      const sc = p.size > 6 ? 2 : 1;
      const baseX = Math.round(ox + p.x) - 3 * sc;
      const baseY = Math.round(oy + p.y) - 3 * sc;
      for (let yy = 0; yy < 7; yy++) {
        for (let xx = 0; xx < 7; xx++) {
          const v = PUFF[yy][xx];
          if (!v) continue;
          const lx = (xx - 3) / 3.1;
          const ly = (yy - 3) / 3.1;
          const c = puffColour(lx, ly, light);
          const a = (alpha * (0.55 + v * 0.15)).toFixed(3);
          ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
          ctx.fillRect(baseX + xx * sc, baseY + yy * sc, sc, sc);
        }
      }
    }
  }

  function paint(now) {
    current = HK.liso.paint({ rot: state.rot, style: state.style, seed: state.seed });
    const pal = HK.palettes.get(state.palette);
    const lut = HK.buildLUT(pal);
    const w = current.width, h = current.height;
    OX = Math.floor((CW - w) / 2);
    OY = Math.floor((CH - h) / 2);
    const rgba = state.normalView
      ? normalRGBA(current)
      : lightRGBA(current, lut, state.time, (now || 0) * 0.001);
    const ctx = document.getElementById('view').getContext('2d');
    const base = offscreen(w, h, rgba);
    if (state.normalView && HK.Pipe && HK.Pipe.drawFaceIds) {
      HK.Pipe.drawFaceIds(base, current);
    }
    ctx.clearRect(0, 0, CW, CH);
    if (state.masks || state.onlyMask) {
      const mask = offscreen(w, h, maskRGBA(current));
      if (state.onlyMask) {
        ctx.drawImage(mask, OX, OY);
      } else {
        ctx.drawImage(base, OX, OY);
        ctx.globalAlpha = 0.45;
        ctx.drawImage(mask, OX, OY);
        ctx.globalAlpha = 1;
      }
    } else {
      ctx.drawImage(base, OX, OY);
    }
    if (state.grid) drawGrid(ctx, current, OX, OY);
    drawSmoke(ctx, current, OX, OY, now || 0);
    const c = document.getElementById('view');
    c.style.width = (CW * state.zoom) + 'px';
    c.style.height = (CH * state.zoom) + 'px';
    showMetrics(pal, rgba);
  }

  function showMetrics(pal, rgba) {
    const m = current.metrics;
    const sun = sunFor(state.time, state.doy);
    const phase = sun.twi > 0.9 ? 'Tag' : (sun.twi < 0.1 ? 'Nacht' : 'Daemmerung');
    const lines = [
      'rot         ' + current.rot + '°  /  ' + current.style,
      'palette     ' + pal.id + ' ' + pal.name,
      'time        ' + state.time.toFixed(2) + ' h  ·  ' +
        phase + '  ·  Fenster ' +
        '  ·  Wach ' + wakeHour().toFixed(1) + '–' +
        sleepHour().toFixed(1) + ' h  ·  Licht ' +
        (windowFactor(state.time) * 100).toFixed(0) + ' %',
      'sprite      ' + m.sprite.w + '×' + m.sprite.h +
        ' at ' + m.sprite.x + ',' + m.sprite.y,
      'coverage    ' + (m.coverage * 100).toFixed(2) + ' % (' +
        m.painted + '/' + m.masked + ')',
      'faces       ' + JSON.stringify(m.faces),
      'bands       ' + m.bands + '   outline ' + current.outline + ' px',
      'index hash  ' + m.hash.toString(16).padStart(8, '0'),
      'rgba hash   ' + HK.hashBytes(rgba)
    ];
    document.getElementById('metrics').textContent = lines.join('\n');
  }

  function download(name, url) {
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function exportPng(indexMode) {
    const w = current.width, h = current.height;
    const lut = HK.buildLUT(HK.palettes.get(state.palette));
    const rgba = indexMode
      ? new Uint8ClampedArray(current.index.toIndexRGBA())
      : lightRGBA(current, lut, state.time);
    const c = offscreen(w, h, rgba);
    download('l_iso_' + current.rot + '_' + current.style + '_' +
      state.palette + (indexMode ? '_index' : '') + '.png',
      c.toDataURL('image/png'));
  }

  function exportJson() {
    const m = current.metrics;
    const payload = {
      version: 'v4-l-iso-light/1', rot: current.rot, style: current.style,
      palette: state.palette, time: state.time, sleep: sleepHour(),
      window_on: !!windowFactor(state.time), sprite: m.sprite,
      coverage: m.coverage, faces: m.faces, bands: m.bands,
      outline: current.outline, index_hash: m.hash
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)],
      { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    download('l_iso_' + current.rot + '.json', url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function selftest() {
    const out = [];
    let failed = 0;
    const check = (name, ok, detail) => {
      if (!ok) failed++;
      out.push((ok ? 'PASS ' : 'FAIL ') + name +
        (detail == null ? '' : ' :: ' + JSON.stringify(detail)));
    };
    const rots = [0, 90, 180, 270];
    check('1. vier Ansichten', rots.every(r => {
      try { return HK.liso.viewIds(r).length > 0; } catch (e) { return false; }
    }), rots.map(r => HK.liso.meta(r).size));
    const a = HK.liso.paint({ rot: 0, style: 'fachwerk' });
    check('2. Sued-Sprite 194x134',
      a.metrics.sprite.w === 194 && a.metrics.sprite.h === 134,
      a.metrics.sprite);
    check('3. Deckung 100 %', a.metrics.coverage === 1,
      [a.metrics.painted, a.metrics.masked]);
    check('4. Determinismus', a.metrics.hash ===
      HK.liso.paint({ rot: 0, style: 'fachwerk' }).metrics.hash,
      a.metrics.hash);
    const lut = HK.buildLUT(HK.palettes.get('p01'));
    check('5. Normals vorhanden',
      a.normals instanceof Float32Array &&
      a.normals.length === a.width * a.height * 3, a.normals.length);
    check('6. Emissive Fenster/Esse',
      a.emissive.some(v => v === 1) && a.emissive.some(v => v === 2),
      [a.emissive.filter(v => v === 1).length,
       a.emissive.filter(v => v === 2).length]);
    check('7. Tag != Nacht',
      HK.hashBytes(lightRGBA(a, lut, 12)) !==
      HK.hashBytes(lightRGBA(a, lut, 23)), null);
    check('8. Fensterlicht dunkelheitsabhaengig',
      windowFactor(20, 172) > 0.5 && windowFactor(12, 172) === 0,
      [windowFactor(20, 172), windowFactor(12, 172)]);
    check('9. >= 6 Baender', a.metrics.bands >= 6, a.metrics.bands);
    const variants = rots.map(r => HK.liso.paint({ rot: r, style: 'fachwerk' }));
    check('10. vier Rotationen',
      new Set(variants.map(v => v.metrics.hash)).size === 4,
      variants.map(v => [v.metrics.sprite.w, v.metrics.sprite.h]));
    check('11. Sonne mittags im Sueden',
      sunFor(12, 172).dir[1] > 0, sunFor(12, 172).dir);
    check('12. Winter flacher als Sommer',
      sunFor(12, 355).elev < sunFor(12, 172).elev,
      [sunFor(12, 355).elev, sunFor(12, 172).elev]);
    state.snow = true;
    const snowed = HK.hashBytes(lightRGBA(a, lut, 12));
    state.snow = false;
    check('13. Schnee veraendert Flaechen',
      snowed !== HK.hashBytes(lightRGBA(a, lut, 12)), null);
    const Lnoon = lightFor(sunFor(12, 172));
    const Lmorn = lightFor(sunFor(9, 172));
    let gNoon = 0, gMorn = 0;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        gNoon += glintK(x, y, 0.9, Lnoon.dir[0], Lnoon.dir[1]);
        gMorn += glintK(x, y, 0.9, Lmorn.dir[0], Lmorn.dir[1]);
      }
    }
    check('14. Glitzer folgt Sonnenrichtung',
      gNoon > 0 && gMorn > 0 && gNoon !== gMorn, [gNoon, gMorn]);
    const puffDay = puffColour(0.35, -0.25, Lnoon);
    const puffNight = puffColour(0.35, -0.25, lightFor(sunFor(23, 172)));
    check('15. Rauch Tag/Nacht verschieden',
      puffDay.join() !== puffNight.join() && puffNight[0] < puffDay[0],
      [puffDay, puffNight]);
    check('16. Mondlicht nachts oben',
      sunFor(23, 172).moon.dir[2] > 0.2 &&
      lightFor(sunFor(23, 172)).dir[2] > 0.2,
      sunFor(23, 172).moon.dir);
    const firePx = [];
    for (let i = 0; i < a.emissive.length; i++) {
      if (a.emissive[i] === 2) firePx.push(i);
    }
    const fbox = bboxIndices(firePx, a.width);
    let fc0 = 0, fc1 = 0;
    for (const i of firePx) {
      const x = i % a.width, y = (i / a.width) | 0;
      fc0 += fireCoalLevel(x, y, fbox, 0);
      fc1 += fireCoalLevel(x, y, fbox, 2.4);
    }
    check('17. Feuer dunkelrot bis weiss',
      fireCol(0)[0] < 110 && fireCol(0)[1] < 30 &&
      fireCol(1)[0] > 245 && fireCol(1)[1] > 240 &&
      fireCol(1)[2] > 200, [fireCol(0), fireCol(1)]);
    check('18. Feuer flackert', Math.abs(fc1 - fc0) > 0.5, [fc0, fc1]);
    let south = 0, southBad = 0, forgeTop = 0;
    for (let i = 0; i < a.emissive.length; i++) {
      const id = a.ids[i];
      if (!id) continue;
      const ny = a.normals[i * 3 + 1];
      const nz = a.normals[i * 3 + 2];
      if (id === 1) {
        if (ny > 0.9) south++;
        if (ny < -0.9) southBad++;
      }
      if (id === 33 && nz > 0.9) forgeTop++;
    }
    check('19. Suedwand +y, Esse +z',
      south > 1000 && southBad === 0 && forgeTop > 50,
      [south, southBad, forgeTop]);
    state.snow = true;
    const meanLum = (tt) => {
      const d = lightRGBA(a, lut, tt);
      let sum = 0, n = 0;
      for (let i = 0; i < a.width * a.height; i++) {
        if (!a.index.data[i]) continue;
        sum += d[i * 4] * 0.2126 + d[i * 4 + 1] * 0.7152 +
          d[i * 4 + 2] * 0.0722;
        n++;
      }
      return sum / n;
    };
    let dusk = null;
    for (let hh = 12; hh < 24; hh += 0.02) {
      if (sunFor(hh, 148).elev < 0) { dusk = hh; break; }
    }
    const lA = meanLum(dusk - 0.10), lB = meanLum(dusk + 0.10);
    state.snow = false;
    check('20. Schnee-Uebergang stetig',
      Math.abs(lA - lB) < 18, [dusk, lA, lB, Math.abs(lA - lB)]);
    let offNormal = 0;
    for (let ri = 0; ri < rots.length; ri++) {
      const c = variants[ri];
      for (let i = 0; i < c.width * c.height; i++) {
        if (!c.index.data[i]) continue;
        const fid = c.ids[i];
        if (fid === 5 || fid === 6 || fid === 20 || fid === 21) continue;
        const dot = c.normals[i * 3] * VIEW[0] +
          c.normals[i * 3 + 1] * VIEW[1] +
          c.normals[i * 3 + 2] * VIEW[2];
        if (dot < -0.02) offNormal++;
      }
    }
    check('21. Waende/Props zur Kamera', offNormal < 5, offNormal);
    let roofPx = 0, roofBad = 0;
    for (let ri = 0; ri < rots.length; ri++) {
      const c = variants[ri];
      for (let i = 0; i < c.width * c.height; i++) {
        if (!c.index.data[i]) continue;
        const fid = c.ids[i];
        if (fid !== 5 && fid !== 6) continue;
        roofPx++;
        if (c.normals[i * 3 + 2] <= 0.1) roofBad++;
      }
    }
    check('22. Daecher nach oben', roofBad === 0, [roofPx, roofBad]);
    const wins = a.windows || [];
    const lowerWins = wins.filter(w => w.row === 'lower');
    check('23. Untere Fenster vorhanden', lowerWins.length >= 2,
      lowerWins.map(w => [w.fid, w.x]));
    let winTotal = 0, winBad = 0;
    for (const v of variants) {
      for (const w of (v.windows || [])) {
        winTotal++;
        if (w.visible < w.expected - 1) winBad++;
      }
    }
    check('24. Keine verdeckten Fenster',
      winTotal > 0 && winBad === 0, [winTotal, winBad]);
    const winSig = (c) => JSON.stringify((c.windows || []).map(w =>
      [w.fid, w.poly, w.row, w.x]));
    const bSeed = HK.liso.paint({ rot: 0, style: 'fachwerk', seed: 2 });
    check('25. Fenster variieren mit Seed',
      winSig(a) !== winSig(bSeed), [winSig(a), winSig(bSeed)]);
    const rows = {};
    for (const w of (a.windows || [])) {
      const k = w.fid + ':' + w.poly;
      if (!rows[k]) rows[k] = { upper: [], lower: [] };
      rows[k][w.row].push(w.x);
    }
    const rowDiff = Object.keys(rows).some(k =>
      rows[k].upper.join(',') !== rows[k].lower.join(','));
    check('26. Ober/Unter eigene Verteilung', rowDiff, rows);
    check('27. Winterfrueh Licht, Sommer nicht',
      windowFactor(6.5, 355) > 0.5 && windowFactor(6.5, 172) === 0,
      [windowFactor(6.5, 355), windowFactor(6.5, 172)]);
    check('28. Winterdaemmerung frueher',
      windowFactor(16.5, 355) > 0.5 && windowFactor(16.5, 172) === 0,
      [windowFactor(16.5, 355), windowFactor(16.5, 172)]);
    let audit = {
      normals_bad: 0, sliver: 0, zero_area: 0, duplicate_px: 0, holes: 0,
      faces_gap: 0, uv_missing: 0, depth_bad: 0, floor_px: 0, floor_bad: 0,
      roof_px: 0, roof_down: 0, roof_slope: 0, door_px: 0, door_vertical: 0,
      wall_px: 0, inner_faces: 0
    };
    for (const r of rots) {
      const a = HK.Pipe.auditView(HK.liso.meta(r), HK.liso.viewIds(r), {
        floor: [20, 21], roof: [5, 6], door: [37], wall: [1, 2, 3, 4]
      });
      for (const k of Object.keys(audit)) audit[k] += a[k];
    }
    check('29. Normalen normiert', audit.normals_bad === 0,
      audit.normals_bad);
    check('30. Keine Sliver/Nullflaechen', audit.sliver === 0 &&
      audit.zero_area === 0 && audit.duplicate_px === 0,
      [audit.sliver, audit.zero_area, audit.duplicate_px]);
    check('31. Boden up, Dach up', audit.floor_px > 0 &&
      audit.floor_bad === 0 && audit.roof_px > 0 && audit.roof_down === 0 &&
      audit.roof_slope > 0,
      [audit.floor_px, audit.floor_bad, audit.roof_px, audit.roof_down,
       audit.roof_slope]);
    check('32. Tuer separat/vertikal', audit.door_px > 0 &&
      audit.door_vertical > 0, [audit.door_px, audit.door_vertical]);
    check('33. Kein innerer Face / keine Durchsicht', audit.wall_px > 0 &&
      audit.inner_faces === 0 && audit.faces_gap === 0 && audit.holes === 0 &&
      audit.uv_missing === 0 && audit.depth_bad === 0,
      [audit.wall_px, audit.inner_faces, audit.faces_gap, audit.holes,
       audit.uv_missing, audit.depth_bad]);
    out.push(failed ? 'L_ISO_PREVIEW_FAILED ' + failed : 'L_ISO_PREVIEW_OK');
    const pre = document.getElementById('selftest');
    pre.textContent = out.join('\n');
    pre.className = failed ? 'bad' : 'ok';
    return { failed, text: out.join('\n') };
  }

  function bind() {
    const pal = document.getElementById('palette');
    for (const p of HK.palettes.list()) {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = p.id + ' · ' + p.name;
      pal.appendChild(o);
    }
    const set = (id, v) => { document.getElementById(id).value = v; };
    set('rot', String(state.rot));
    set('style', state.style);
    set('palette', state.palette);
    set('zoom', String(state.zoom));
    set('time', String(state.time));
    set('doy', String(state.doy));
    const timeOut = document.getElementById('timeOut');
    if (timeOut) timeOut.textContent = state.time.toFixed(1) + ' h';
    const doyOut = document.getElementById('doyOut');
    if (doyOut) doyOut.textContent = 'Tag ' + state.doy;
    for (const key of ['grid', 'masks', 'onlyMask', 'smoke', 'normalView',
      'snow']) {
      const el = document.getElementById(key);
      if (el) el.checked = state[key];
    }
    const rerender = () => { writeState(); paint(performance.now()); };
    document.getElementById('rot').onchange = e => {
      state.rot = parseInt(e.target.value, 10) || 0; rerender();
    };
    document.getElementById('style').onchange = e => {
      state.style = e.target.value; rerender();
    };
    document.getElementById('palette').onchange = e => {
      state.palette = e.target.value; rerender();
    };
    document.getElementById('zoom').onchange = e => {
      state.zoom = parseInt(e.target.value, 10) || 4; rerender();
    };
    document.getElementById('time').oninput = e => {
      state.time = parseFloat(e.target.value) || 0;
      if (timeOut) timeOut.textContent = state.time.toFixed(1) + ' h';
      rerender();
    };
    document.getElementById('doy').oninput = e => {
      state.doy = parseInt(e.target.value, 10) || 172;
      if (doyOut) doyOut.textContent = 'Tag ' + state.doy;
      rerender();
    };
    for (const key of ['grid', 'masks', 'onlyMask', 'smoke', 'normalView',
      'snow']) {
      const el = document.getElementById(key);
      if (el) el.onchange = e => { state[key] = e.target.checked; rerender(); };
    }
    document.getElementById('copy').onclick = () => {
      navigator.clipboard.writeText(location.href);
    };
    document.getElementById('png').onclick = () => exportPng(false);
    document.getElementById('idx').onclick = () => exportPng(true);
    document.getElementById('json').onclick = exportJson;
  }

  function tick(now) {
    paint(now);
    requestAnimationFrame(tick);
  }

  function main() {
    readState();
    bind();
    if (qs().get('selftest') === '1') {
      selftest();
      paint(0);
    } else {
      document.getElementById('selftest').textContent =
        'Selbsttest: ?selftest=1 anhängen.';
      requestAnimationFrame(tick);
    }
  }

  main();
})();
