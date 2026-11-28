(function () {
  'use strict';
  const HK = window.HK;
  const CW = 360, CH = 300;
  const FACE_COLOURS = {
    0: [0, 0, 0], 1: [222, 208, 176], 2: [190, 178, 152],
    3: [208, 194, 164], 4: [172, 160, 136], 5: [200, 85, 46],
    6: [142, 58, 32], 7: [228, 214, 182], 8: [188, 172, 140],
    20: [108, 104, 92], 34: [130, 126, 118]
  };
  const PUFF = [
    [0, 0, 1, 1, 1, 0, 0],
    [0, 1, 2, 2, 1, 1, 0],
    [1, 2, 2, 3, 2, 1, 1],
    [1, 2, 3, 3, 2, 2, 1],
    [0, 1, 2, 2, 2, 1, 0],
    [0, 0, 1, 1, 1, 0, 0],
    [0, 0, 0, 1, 0, 0, 0]
  ];
  const state = {
    size: 'M', depth: 8, storeys: 4, rot: 0, style: 'fachwerk',
    palette: 'p01', zoom: 2.5, seed: 1, time: 12, doy: 172,
    grid: false, masks: false, onlyMask: false, normalView: false,
    snow: false, smoke: true, smokeTime: 0, smokeFreeze: false, sheet: ''
  };
  let current = null;
  let smokeClock = 0;
  let animId = null;
  let selftestMode = false;

  function qs() { return new URLSearchParams(location.search); }

  function num(value, fallback) {
    const n = parseFloat(value);
    return isFinite(n) ? n : fallback;
  }

  function readState() {
    const q = qs();
    if (q.get('size')) state.size = q.get('size').toUpperCase();
    if (q.get('variant')) {
      const match = /^([A-Z]+)(\d+)-(\d+)$/i.exec(q.get('variant'));
      if (match) {
        state.size = match[1].toUpperCase();
        state.depth = parseInt(match[2], 10);
        state.storeys = parseInt(match[3], 10);
      }
    }
    if (q.get('depth') != null) {
      state.depth = parseInt(q.get('depth'), 10) || state.depth;
    }
    if (q.get('storeys') != null) {
      state.storeys = parseInt(q.get('storeys'), 10) ||
        state.storeys;
    }
    const sizes = HK.rowiso.sizes();
    if (sizes.indexOf(state.size) < 0) {
      state.size = sizes.indexOf('M') >= 0 ? 'M' : sizes[0];
    }
    const depths = HK.rowiso.depthsFor(state.size);
    if (depths.indexOf(state.depth) < 0) {
      state.depth = depths.length ? depths[0] : state.depth;
    }
    const allowed = HK.rowiso.storeysFor(state.size);
    if (allowed.indexOf(state.storeys) < 0) {
      state.storeys = allowed.length ? allowed[allowed.length - 1] : 1;
    }
    if (q.get('rot')) state.rot = parseInt(q.get('rot'), 10) || 0;
    if (q.get('style')) state.style = q.get('style');
    if (q.get('palette')) state.palette = q.get('palette');
    if (q.get('zoom') != null) state.zoom = num(q.get('zoom'), 2.5);
    if (q.get('seed') != null) state.seed = parseInt(q.get('seed'), 10) || 1;
    if (q.get('time') != null) state.time = num(q.get('time'), 12);
    if (q.get('doy') != null) state.doy = parseInt(q.get('doy'), 10) || 172;
    if (q.get('smoke') != null) state.smoke = q.get('smoke') === '1';
    if (q.get('smokeTime') != null) state.smokeTime = num(q.get('smokeTime'), 0);
    if (q.get('smokeFreeze') != null) {
      state.smokeFreeze = q.get('smokeFreeze') === '1';
    }
    if (q.get('sheet')) state.sheet = q.get('sheet');
    for (const key of ['grid', 'masks', 'onlyMask', 'normalView', 'snow']) {
      if (q.get(key) != null) state[key] = q.get(key) === '1';
    }
  }

  function writeState() {
    const q = new URLSearchParams();
    q.set('size', state.size);
    q.set('depth', String(state.depth));
    q.set('storeys', String(state.storeys));
    q.set('rot', String(state.rot));
    q.set('style', state.style);
    q.set('palette', state.palette);
    q.set('zoom', String(state.zoom));
    q.set('seed', String(state.seed));
    q.set('time', state.time.toFixed(2));
    q.set('doy', String(state.doy));
    q.set('smoke', state.smoke ? '1' : '0');
    if (state.smokeTime > 0) q.set('smokeTime', state.smokeTime.toFixed(2));
    if (state.smokeFreeze) q.set('smokeFreeze', '1');
    for (const key of ['grid', 'masks', 'onlyMask', 'normalView', 'snow']) {
      if (state[key]) q.set(key, '1');
    }
    if (qs().get('selftest') === '1') q.set('selftest', '1');
    if (state.sheet) q.set('sheet', state.sheet);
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

  function rotLocal(x, y, deg, w, d) {
    const cx = w * 0.5, cy = d * 0.5;
    if (deg === 90) return [cx - (y - cy), cy + (x - cx)];
    if (deg === 180) return [2 * cx - x, 2 * cy - y];
    if (deg === 270) return [cx + (y - cy), cy - (x - cx)];
    return [x, y];
  }

  function projLocal(x, y, z) {
    return [(x - y) * 16.0, -(x + y) * 8.0 + 9.0 * z];
  }

  function drawGrid(ctx, comp, ox, oy) {
    const m = comp.metrics.scene;
    const ids = comp.ids;
    const w = comp.width, h = comp.height;
    const [fw, fd] = m.footprint;
    const put = (x, y, colour) => {
      const [xr, yr] = rotLocal(x, y, m.rotation, fw, fd);
      const [u, v] = projLocal(xr, yr, 0.0);
      const ix = Math.round(u - m.u0);
      const iy = Math.round((m.v0 + h) - v);
      if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
      const fid = ids[iy * w + ix];
      if (fid !== 20 && fid !== 0) return;
      ctx.fillStyle = colour;
      ctx.fillRect(ix + ox, iy + oy, 1, 1);
    };
    const line = (x0, y0, x1, y1, colour) => {
      const len = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
      const steps = Math.ceil(len * 8);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        put(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, colour);
      }
    };
    for (let k = 0; k <= fw; k++) {
      line(k, 0, k, fd, k === 0 || k === fw
        ? 'rgba(150,220,140,.95)' : 'rgba(38,54,34,.85)');
    }
    for (let k = 0; k <= fd; k++) {
      line(0, k, fw, k, k === 0 || k === fd
        ? 'rgba(150,220,140,.95)' : 'rgba(38,54,34,.85)');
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

  function lightRGBA(comp, lut, t, phase, opts) {
    const o = opts || {};
    const ph = phase || 0;
    const doy = o.doy == null ? state.doy : o.doy;
    const snowOn = !!o.snow;
    const w = comp.width, h = comp.height;
    const out = new Uint8ClampedArray(w * h * 4);
    const sun = sunFor(t, doy);
    const light = lightFor(sun);
    const tw = sun.twi;
    const Ls = light.sunDir, Lm = light.moonDir;
    const useSun = light.sunI >= light.moonI;
    const glintDir = useSun ? Ls : Lm;
    const glintI = useSun ? light.sunI : light.moonI;
    const snowTint = [
      lerp(0.72, 0.99, tw), lerp(0.82, 1.00, tw), lerp(1.08, 1.03, tw)
    ];
    const win = windowFactor(t, doy);
    const winF = win > 0
      ? win * (0.94 + 0.06 * Math.sin(ph * 1.7))
      : 0.0;
    const glintPower = Math.min(1, glintI / 0.85);
    const winPx = [];
    for (let i = 0; i < comp.emissive.length; i++) {
      if (comp.emissive[i] === 1) winPx.push(i);
    }
    const windowBoxes = clusterPixels(winPx, w, 3).filter(b => b.n >= 4);
    const glows = [];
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
      if (snowOn && fid !== 34) {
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
          const face = Math.max(0, snx * glintDir[0] +
            sny * glintDir[1] + snz * glintDir[2]);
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
      if (glows.length) {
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

  function chimneyAnchors(comp) {
    const m = comp.metrics.scene;
    const polys = (m.faces_px || {})['34'] || [];
    const norms = (m.faces_normal || {})['34'] || [];
    let poly = null;
    for (let i = 0; i < polys.length; i++) {
      const n = norms[i];
      if (n && n[2] > 0.5) { poly = polys[i]; break; }
    }
    if (!poly) poly = polys[0];
    if (!poly || !poly.length) return [];
    let cx = 0, cy = 0;
    for (const p of poly) { cx += p[0]; cy += p[1]; }
    return [[cx / poly.length, cy / poly.length - 2]];
  }

  function smokePuffsAt(comp, seed, simTime) {
    const anchors = chimneyAnchors(comp);
    if (!anchors.length) return [];
    const rng = HK.mulberry32(HK.hashString('row|smoke|' + String(seed)));
    const puffs = [];
    let lastSpawn = -1;
    const dt = 1 / 60;
    const steps = Math.max(0, Math.ceil(simTime / dt));
    for (let step = 1; step <= steps; step++) {
      const t = step * dt;
      if (t - lastSpawn >= 0.19) {
        lastSpawn = t;
        for (const a of anchors) {
          puffs.push({
            x: a[0] + (rng() - 0.5) * 2,
            y: a[1] - 2,
            vx: 1.5 + rng() * 2.5,
            vy: -7 - rng() * 4,
            life: 0,
            max: 2.2 + rng() * 1.6,
            size: 5 + rng() * 4
          });
        }
      }
      for (const p of puffs) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy -= 1.2 * dt;
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        if (puffs[i].life > puffs[i].max) puffs.splice(i, 1);
      }
    }
    return puffs;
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

  function drawSmoke(ctx, comp, ox, oy, puffs, light) {
    for (const p of puffs) {
      const t = p.life / p.max;
      if (t > 1) continue;
      const alpha = 0.58 * (1 - t);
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
          ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] +
            ',' + a + ')';
          ctx.fillRect(baseX + xx * sc, baseY + yy * sc, sc, sc);
        }
      }
    }
  }

  function renderSmokeHash(comp, on) {
    const c = document.createElement('canvas');
    c.width = CW;
    c.height = CH;
    drawComponent(c, comp, {
      palette: 'p01', time: 12, doy: 172, snow: false,
      normalView: false, grid: false, masks: false, onlyMask: false,
      smoke: on, smokeTime: 3.0, seed: 1
    });
    return HK.hashBytes(c.getContext('2d').getImageData(0, 0, CW, CH).data);
  }

  function renderRGBA(comp, opts) {
    const o = opts || {};
    if (o.normalView) return normalRGBA(comp);
    const pal = HK.palettes.get(o.palette == null ? state.palette : o.palette);
    const lut = HK.buildLUT(pal);
    return lightRGBA(comp, lut, o.time == null ? state.time : o.time,
      o.phase || 0, {
        snow: o.snow == null ? state.snow : o.snow,
        doy: o.doy == null ? state.doy : o.doy
      });
  }

  function drawComponent(canvas, comp, opts) {
    const o = opts || {};
    const ctx = canvas.getContext('2d');
    const w = comp.width, h = comp.height;
    const ox = Math.floor((CW - w) / 2), oy = Math.floor((CH - h) / 2);
    const rgba = renderRGBA(comp, o);
    const base = offscreen(w, h, rgba);
    if (o.normalView && HK.Pipe && HK.Pipe.drawFaceIds) {
      HK.Pipe.drawFaceIds(base, comp);
    }
    ctx.clearRect(0, 0, CW, CH);
    if (o.masks || o.onlyMask) {
      const mask = offscreen(w, h, maskRGBA(comp));
      if (o.onlyMask) {
        ctx.drawImage(mask, ox, oy);
      } else {
        ctx.drawImage(base, ox, oy);
        ctx.globalAlpha = 0.45;
        ctx.drawImage(mask, ox, oy);
        ctx.globalAlpha = 1;
      }
    } else {
      ctx.drawImage(base, ox, oy);
    }
    if (o.grid) drawGrid(ctx, comp, ox, oy);
    if (o.smoke && !o.normalView && !o.onlyMask && !o.masks) {
      const seed = o.seed == null ? state.seed : o.seed;
      const simTime = o.smokeTime && o.smokeTime > 0
        ? o.smokeTime : smokeClock;
      const puffs = smokePuffsAt(comp, seed, simTime);
      const light = lightFor(sunFor(o.time == null ? state.time : o.time,
        o.doy == null ? state.doy : o.doy));
      drawSmoke(ctx, comp, ox, oy, puffs, light);
    }
    return { ox: ox, oy: oy, rgba: rgba };
  }

  function paintSingle() {
    current = HK.rowiso.paint({
      size: state.size, depth: state.depth, storeys: state.storeys,
      rot: state.rot, style: state.style, seed: state.seed
    });
    state.size = current.size;
    state.depth = current.depth;
    state.storeys = current.storeys;
    state.style = current.style;
    const canvas = document.getElementById('view');
    const out = drawComponent(canvas, current, state);
    canvas.style.width = (CW * state.zoom) + 'px';
    canvas.style.height = (CH * state.zoom) + 'px';
    showMetrics(out.rgba);
  }

  function animationLoop() {
    animId = null;
    if (!state.smoke || state.sheet || selftestMode || state.smokeFreeze) {
      return;
    }
    smokeClock += 1 / 60;
    paintSingle();
    animId = requestAnimationFrame(animationLoop);
  }

  function ensureLoop() {
    if (animId == null && state.smoke && !state.sheet && !selftestMode &&
        !state.smokeFreeze && !(state.smokeTime > 0)) {
      animId = requestAnimationFrame(animationLoop);
    }
  }

  function stopLoop() {
    if (animId != null) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  }

  function showMetrics(rgba) {
    const m = current.metrics;
    const pal = HK.palettes.get(state.palette);
    const sun = sunFor(state.time, state.doy);
    const phase = sun.twi > 0.9 ? 'Tag'
      : (sun.twi < 0.1 ? 'Nacht' : 'Daemmerung');
    const lines = [
      'variant     ' + current.variant + '  ·  ' + current.size +
        ' ' + m.scene.footprint[0] + '×' + m.scene.footprint[1] +
        ' m  ·  ' + m.scene.storeys + ' Geschosse',      'rot         ' + current.rot + '°  /  ' + current.style,
      'palette     ' + pal.id + ' ' + pal.name,
      'time        ' + state.time.toFixed(2) + ' h  ·  ' + phase +
        '  ·  Fenster ' + (windowFactor(state.time) * 100).toFixed(0) + ' %',
      'sprite      ' + m.sprite.w + '×' + m.sprite.h +
        ' at ' + m.sprite.x + ',' + m.sprite.y,
      'coverage    ' + (m.coverage * 100).toFixed(2) + ' % (' +
        m.painted + '/' + m.masked + ')',
      'windows     ' + current.windows.length +
        '  ·  Tuer ' + current.door.pixels + ' px',
      'faces       ' + JSON.stringify(m.faces),
      'bands       ' + m.bands + '   outline ' + current.outline + ' px',
      'index hash  ' + m.hash,
      'rgba hash   ' + HK.hashBytes(rgba)
    ];
    document.getElementById('metrics').textContent = lines.join('\n');
  }

  function fillPalette() {
    const pal = document.getElementById('palette');
    if (pal.options.length) return;
    for (const p of HK.palettes.list()) {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = p.id + ' · ' + p.name;
      pal.appendChild(o);
    }
  }

  function fillStoreys() {
    const sel = document.getElementById('storeys');
    const list = HK.rowiso.storeysFor(state.size);
    if (!sel) return;
    sel.textContent = '';
    for (const n of list) {
      const o = document.createElement('option');
      o.value = String(n);
      o.textContent = n + ' Geschoss' + (n === 1 ? '' : 'e');
      sel.appendChild(o);
    }
    if (list.indexOf(state.storeys) < 0) {
      state.storeys = list.length ? list[list.length - 1] : 1;
    }
    sel.value = String(state.storeys);
  }

  function fillDepths() {
    const sel = document.getElementById('depth');
    const list = HK.rowiso.depthsFor(state.size);
    if (!sel) return;
    sel.textContent = '';
    for (const d of list) {
      const o = document.createElement('option');
      o.value = String(d);
      o.textContent = d + ' m tief';
      sel.appendChild(o);
    }
    if (list.indexOf(state.depth) < 0) {
      state.depth = list.length ? list[0] : state.depth;
    }
    sel.value = String(state.depth);
  }

  function buildSheet() {
    const sheet = document.getElementById('sheet');
    sheet.textContent = '';
    document.getElementById('single').style.display = 'none';
    sheet.style.display = 'grid';
    fillPalette();
    const set = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.value = value;
    };
    set('size', state.size);
    fillDepths();
    set('depth', String(state.depth));
    fillStoreys();
    set('storeys', String(state.storeys));
    set('style', state.style);
    set('palette', state.palette);
    set('seed', String(state.seed));
    set('time', String(state.time));
    set('doy', String(state.doy));
    const smokeBox = document.getElementById('smoke');
    if (smokeBox) smokeBox.checked = false;
    const rots = [0, 90, 180, 270];
    for (const rot of rots) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      const label = document.createElement('div');
      label.className = 'cellLabel';
      const canvas = document.createElement('canvas');
      canvas.width = CW;
      canvas.height = CH;
      canvas.style.width = '450px';
      canvas.style.height = '375px';
      const comp = HK.rowiso.paint({
        size: state.size, depth: state.depth, storeys: state.storeys,
        rot: rot, style: state.style, seed: state.seed
      });
      drawComponent(canvas, comp, {
        palette: state.palette, time: state.time, doy: state.doy,
        snow: state.snow, normalView: state.normalView, grid: state.grid,
        smoke: false
      });
      label.textContent = rot + '°  ·  ' + comp.variant + '  ·  ' +
        comp.metrics.hash;
      cell.appendChild(canvas);
      cell.appendChild(label);
      sheet.appendChild(cell);
    }
    document.getElementById('metrics').textContent =
      'Rotationen ' + state.size + ' ' + state.depth + 'm/' + state.storeys + '  ·  ' +
      state.style + '  ·  Pal ' + state.palette;
    const test = document.getElementById('selftest');
    test.textContent = 'Rotationen 0/90/180/270  ·  Sheet-Modus';
    test.className = 'ok';
  }

  function buildSizeSheet() {
    const sizes = ['S', 'M', 'L', 'XL'];
    const reps = [];
    for (let di = 0; di < 2; di++) {
      for (const size of sizes) {
        const info = HK.rowiso.sizeInfo(size);
        const depth = info.depths[Math.min(di, info.depths.length - 1)];
        const storeys = info.storeys[info.storeys.length - 1];
        reps.push([size, depth, storeys, di === 0 ? 'kurz' : 'lang']);
      }
    }
    const sheet = document.getElementById('sheet');
    sheet.textContent = '';
    document.getElementById('controls').style.display = 'none';
    document.getElementById('single').style.display = 'none';
    document.getElementById('side').style.display = 'none';
    sheet.style.display = 'grid';
    sheet.style.gridTemplateColumns = 'repeat(4, 330px)';
    sheet.style.gap = '12px';
    for (const rep of reps) {
      const size = rep[0];
      const depth = rep[1];
      const storeys = rep[2];
      const tag = rep[3];
      const comp = HK.rowiso.paint({
        size: size, depth: depth, storeys: storeys, rot: 0,
        style: state.style, seed: state.seed
      });
      const cell = document.createElement('div');
      cell.className = 'cell';
      const canvas = document.createElement('canvas');
      canvas.width = CW;
      canvas.height = CH;
      canvas.style.width = '330px';
      canvas.style.height = '275px';
      drawComponent(canvas, comp, {
        palette: state.palette, time: state.time, doy: state.doy,
        snow: state.snow, normalView: state.normalView, grid: state.grid,
        smoke: false
      });
      const label = document.createElement('div');
      label.className = 'cellLabel';
      label.textContent = size + ' ' + comp.metrics.scene.footprint[0] +
        'x' + comp.metrics.scene.footprint[1] + ' / ' + storeys +
        ' OG (' + tag + ')';
      cell.appendChild(canvas);
      cell.appendChild(label);
      sheet.appendChild(cell);
    }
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
      : renderRGBA(current, state);
    const c = offscreen(w, h, rgba);
    download('row_iso_' + current.variant + '_' + current.rot + '_' +
      current.style + '_' + state.palette +
      (indexMode ? '_index' : '') + '.png',
      c.toDataURL('image/png'));
  }

  function exportJson() {
    const m = current.metrics;
    const payload = {
      version: 'v1-row-iso-light/3', variant: current.variant,
      size: current.size, depth: current.depth,
      storeys: current.storeys,
      rot: current.rot, style: current.style, palette: state.palette,
      time: state.time, doy: state.doy, seed: state.seed,
      sprite: m.sprite, coverage: m.coverage, faces: m.faces,
      bands: m.bands, outline: current.outline, index_hash: m.hash,
      windows: current.windows.length, door: current.door
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)],
      { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    download('row_iso_' + current.variant + '_' + current.rot +
      '.json', url);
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
    const sizeList = HK.rowiso.sizes();
    const variantList = HK.rowiso.variants();
    const wantSizes = ['S', 'M', 'L', 'XL'];
    const wantVariants = [];
    for (const size of wantSizes) {
      const depths = HK.rowiso.depthsFor(size);
      const storeys = HK.rowiso.storeysFor(size);
      for (const d of depths) {
        for (const s of storeys) wantVariants.push(size + d + '-' + s);
      }
    }
    const rots = [0, 90, 180, 270];
    const all = [];
    for (const variant of variantList) {
      for (const rot of rots) {
        all.push(HK.rowiso.paint({
          variant: variant, rot: rot, style: 'fachwerk', seed: 1
        }));
      }
    }
    check('0. Daten 4 Groessen / 26 Varianten / 104 Ansichten',
      wantSizes.every(s => sizeList.indexOf(s) >= 0) &&
      wantVariants.every(v => variantList.indexOf(v) >= 0) &&
      wantVariants.length === 26 && variantList.length === 26 &&
      all.length === 104,
      [sizeList, variantList, all.length]);
    if (!sizeList.length || !variantList.length) {
      out.push('ROW_ISO_FAILED 1');
      document.getElementById('selftest').textContent = out.join('\n');
      document.getElementById('selftest').className = 'bad';
      return { failed: 1, text: out.join('\n') };
    }
    const d1 = HK.rowiso.paint({
      variant: 'M8-4', rot: 0, style: 'fachwerk', seed: 1
    });
    const d2 = HK.rowiso.paint({
      variant: 'M8-4', rot: 0, style: 'fachwerk', seed: 1
    });
    check('1. Determinismus', d1.metrics.hash === d2.metrics.hash,
      [d1.metrics.hash, d2.metrics.hash]);
    const perVariant = {};
    for (const variant of variantList) {
      perVariant[variant] = rots.map(rot => HK.rowiso.paint({
        variant: variant, rot: rot, style: 'fachwerk', seed: 1
      }).metrics.hash);
    }
    check('2. je Variante 4 Rotationen',
      variantList.every(v => new Set(perVariant[v]).size === 4),
      perVariant);
    check('3. 100 % Maskendeckung',
      all.every(c => c.metrics.coverage === 1),
      all.map(c => [c.variant, c.rot, c.metrics.painted, c.metrics.masked]));
    check('4. Sprite innerhalb Footprint+1', all.every(c => {
      const m = c.metrics.scene, s = c.metrics.sprite;
      const p = m.house_px, e = m.envelope_px;
      return s.x >= p.x0 - 1 && s.x + s.w <= p.x1 + 1 &&
        s.y + s.h <= p.y1 + 1 &&
        s.x >= e.x0 - 1 && s.y >= e.y0 - 1 &&
        s.x + s.w <= e.x1 + 1 && s.y + s.h <= e.y1 + 1;
    }), all.map(c => [c.variant, c.rot, c.metrics.sprite]));
    check('5. 4 Rotationen sichtbar verschieden',
      variantList.every(v => new Set(perVariant[v]).size === 4),
      perVariant);
    let southPx = 0, southBad = 0;
    for (const c of all) {
      if (c.rot !== 0) continue;
      for (let i = 0; i < c.ids.length; i++) {
        if (c.ids[i] !== 1) continue;
        southPx++;
        if (c.normals[i * 3 + 1] < 0.9) southBad++;
      }
    }
    check('6. Suedwand +y (rot 0)', southPx > 500 && southBad === 0,
      [southPx, southBad]);
    let roofPx = 0, roofBad = 0;
    for (const c of all) {
      for (let i = 0; i < c.ids.length; i++) {
        const fid = c.ids[i];
        if (fid !== 5 && fid !== 6) continue;
        roofPx++;
        if (c.normals[i * 3 + 2] <= 0.1) roofBad++;
      }
    }
    check('7. Daecher nz>0 in allen Rotationen',
      roofPx > 0 && roofBad === 0, [roofPx, roofBad]);
    let winTotal = 0, winBad = 0;
    for (const c of all) {
      for (const w of c.windows) {
        winTotal++;
        if (w.visible < w.expected - 1) winBad++;
      }
    }
    check('8. Nur vollstaendig sichtbare Fenster',
      winTotal > 0 && winBad === 0, [winTotal, winBad]);
    const winSig = c => JSON.stringify(c.windows.map(w =>
      [w.fid, w.poly, w.storey, w.x, w.y, w.w, w.h]));
    const seedOk = variantList.every(variant => {
      const a = HK.rowiso.paint({
        variant: variant, rot: 0, style: 'fachwerk', seed: 1
      });
      const b = HK.rowiso.paint({
        variant: variant, rot: 0, style: 'fachwerk', seed: 2
      });
      return winSig(a) !== winSig(b);
    });
    check('9. Fenster variieren mit Seed', seedOk,
      variantList.map(v => [v, winSig(HK.rowiso.paint({
        variant: v, rot: 0, style: 'fachwerk', seed: 1
      })).length, winSig(HK.rowiso.paint({
        variant: v, rot: 0, style: 'fachwerk', seed: 2
      })).length]));
    const doorInfo = [];
    let doorOk = true;
    for (const variant of variantList) {
      const c0 = HK.rowiso.paint({
        variant: variant, rot: 0, style: 'fachwerk', seed: 1
      });
      const c180 = HK.rowiso.paint({
        variant: variant, rot: 180, style: 'fachwerk', seed: 1
      });
      const c270 = HK.rowiso.paint({
        variant: variant, rot: 270, style: 'fachwerk', seed: 1
      });
      const m = c0.metrics.scene;
      const scale = m.wall_scale || Math.hypot(16, 8);
      const rect = c0.door.rect;
      const tx = c0.door.tile[0];
      const within = !!rect && rect[0] >= tx * scale &&
        rect[0] + rect[2] <= (tx + 1) * scale;
      const centered = !!rect &&
        Math.abs((rect[0] + rect[2] / 2) - (tx + 0.5) * scale) <= 1.5;
      const ok = c0.door.id === 37 && c0.door.fid === 1 &&
        c0.door.pixels > 0 && within && centered &&
        c0.door.tile[1] === m.footprint[1] - 1 &&
        c0.door.dir[0] === 0 && c0.door.dir[1] === 1 &&
        c180.door.pixels === 0 && c270.door.pixels > 0;
      doorOk = doorOk && ok;
      doorInfo.push([variant, c0.door.pixels, c180.door.pixels,
        c270.door.pixels, c0.door.tile, c0.door.dir, rect]);
    }
    check('10. Tuer auf Strassenfront', doorOk, doorInfo);
    const lut = HK.buildLUT(HK.palettes.get('p01'));
    check('11. Schnee veraendert alle Sprites', all.every(c => {
      const clear = lightRGBA(c, lut, 12, 0, { snow: false, doy: 172 });
      const snow = lightRGBA(c, lut, 12, 0, { snow: true, doy: 172 });
      return HK.hashBytes(clear) !== HK.hashBytes(snow);
    }), all.map(c => [c.variant, c.rot]));
    const policy = HK.rowiso.mixedAllowed(1) === false &&
      HK.rowiso.mixedAllowed(2) === true &&
      HK.rowiso.mixedAllowed(3) === true;
    const mixedInfo = [];
    let mixedOk = policy;
    for (const variant of variantList) {
      const c = HK.rowiso.paint({
        variant: variant, rot: 0, style: 'mixed', seed: 1
      });
      const st = c.metrics.storeys;
      const lowerTotal = st.pixels[0] || 0;
      const lowerStone = st.stone[0] || 0;
      let upperTotal = 0, upper = 0;
      for (let k = 1; k < st.pixels.length; k++) {
        upperTotal += st.pixels[k] || 0;
        upper += st.upper[k] || 0;
      }
      const one = c.storeys === 1;
      const ok = one
        ? c.style === 'stone'
        : lowerTotal > 0 && lowerStone / lowerTotal >= 0.55 &&
          upperTotal > 0 && upper / upperTotal >= 0.55;
      mixedOk = mixedOk && ok;
      mixedInfo.push([variant, c.storeys, c.style, lowerStone,
        lowerTotal, upper, upperTotal]);
    }
    check('12. Mixed nur 2+ Geschosse, unten Stein/oben Fachwerk',
      mixedOk, mixedInfo);
    const chimInfo = [];
    let chimOk = true;
    for (const variant of variantList) {
      const c = HK.rowiso.paint({
        variant: variant, rot: 0, style: 'fachwerk', seed: 1
      });
      const m = c.metrics.scene;
      const ch = m.chimney;
      const ok = !!ch && ch.tile[1] >= Math.floor(m.footprint[1] * 2 / 3) &&
        (c.metrics.faces[34] || 0) > 0;
      chimOk = chimOk && ok;
      chimInfo.push([variant, ch && ch.tile, c.metrics.faces[34] || 0]);
    }
    check('13. Kamin im hinteren Drittel', chimOk, chimInfo);
    check('14. Footprint exakt in den Tiefen-Ranges',
      variantList.every(variant => {
        const c = HK.rowiso.paint({
          variant: variant, rot: 0, style: 'fachwerk', seed: 1
        });
        const m = c.metrics.scene, p = m.house_px;
        const info = HK.rowiso.sizeInfo(m.size_key);
        const W = m.footprint[0], D = m.footprint[1];
        const expectedKey = m.size_key + m.depth + '-' + m.storeys;
        return !!info && info.width === W && info.depths.indexOf(D) >= 0 &&
          info.storeys.indexOf(m.storeys) >= 0 &&
          m.depth === D && m.variant === variant &&
          expectedKey === variant &&
          m.size_meta && m.size_meta.w === W && m.size_meta.d === D &&
          m.size_meta.storeys === m.storeys &&
          Math.abs((p.x1 - p.x0) - (W + D) * 16) <= 1.5 &&
          Math.abs((p.y1 - p.y0) - (W + D) * 8) <= 1.5;
      }), variantList.map(variant => {
        const c = HK.rowiso.paint({
          variant: variant, rot: 0, style: 'fachwerk', seed: 1
        });
        return [variant, c.metrics.scene.footprint,
          c.metrics.scene.depth, c.metrics.scene.storeys,
          c.metrics.scene.house_px.x1 - c.metrics.scene.house_px.x0,
          c.metrics.scene.house_px.y1 - c.metrics.scene.house_px.y0];
      }));
    check('15. Fenster auf Front je Geschoss, Seiten <= 1',
      variantList.every(variant => {
        const c = HK.rowiso.paint({
          variant: variant, rot: 0, style: 'fachwerk', seed: 1
        });
        const front = new Set(c.windows.filter(w => w.fid === 1)
          .map(w => w.storey));
        const sides = {};
        for (const w of c.windows) {
          if (w.fid !== 3 && w.fid !== 4) continue;
          sides[w.storey] = (sides[w.storey] || 0) + 1;
        }
        return front.size === c.storeys &&
          Object.keys(sides).every(k => sides[k] <= 1);
      }), variantList.map(variant => {
        const c = HK.rowiso.paint({
          variant: variant, rot: 0, style: 'fachwerk', seed: 1
        });
        return [variant, c.storeys, c.windows.length,
          Array.from(new Set(c.windows.filter(w => w.fid === 1)
            .map(w => w.storey))),
          Array.from(new Set(c.windows.map(w => w.fid)))];
      }));
    check('16. >= 6 Baender',
      all.every(c => c.metrics.bands >= 6),
      all.map(c => [c.variant, c.rot, c.metrics.bands]));
    const day = lightRGBA(d1, lut, 12, 0, { snow: false, doy: 172 });
    const night = lightRGBA(d1, lut, 23, 0, { snow: false, doy: 172 });
    check('17. Tag != Nacht',
      HK.hashBytes(day) !== HK.hashBytes(night), null);
    const groupWindows = (comp, fid) => {
      const groups = {};
      for (const w of comp.windows) {
        if (w.fid !== fid) continue;
        if (!groups[w.storey]) groups[w.storey] = [];
        groups[w.storey].push(w.x);
      }
      for (const key in groups) groups[key].sort((a, b) => a - b);
      return groups;
    };
    const sameXs = (a, b) => {
      const x = (a || []).slice().sort((p, q) => p - q);
      const y = (b || []).slice().sort((p, q) => p - q);
      return x.length === y.length && x.every((v, i) => v === y[i]);
    };
    const patternInfo = [];
    let patternOk = true;
    for (const variant of variantList) {
      const c0 = HK.rowiso.paint({
        variant: variant, rot: 0, style: 'fachwerk', seed: 1
      });
      const c90 = HK.rowiso.paint({
        variant: variant, rot: 90, style: 'fachwerk', seed: 1
      });
      const c270 = HK.rowiso.paint({
        variant: variant, rot: 270, style: 'fachwerk', seed: 1
      });
      const m = c0.metrics.scene;
      const p = c0.pattern;
      const winW = (c0.windows[0] && c0.windows[0].w) || 8;
      const wM = m.footprint[0];
      const nMin = Math.ceil(wM / 1.5);
      const nMax = Math.floor(wM / 1.0);
      const storeys = m.storeys;
      const front = groupWindows(c0, 1);
      const rear = groupWindows(c90, 2);
      const east = groupWindows(c0, 3);
      const east90 = groupWindows(c90, 3);
      const west = groupWindows(c270, 4);
      let ok = p.n >= nMin && p.n <= nMax;
      for (let i = 1; i < p.xs.length; i++) {
        if (p.xs[i] < p.xs[i - 1] + winW) ok = false;
      }
      for (const x of p.xs) {
        if (x < 2 || x + winW > p.width - 2) ok = false;
      }
      for (let s = 1; s < storeys; s++) {
        if (!sameXs(front[s], p.xs)) ok = false;
      }
      for (let s = 0; s < storeys; s++) {
        if (!sameXs(rear[s], p.xs)) ok = false;
      }
      const doorRect = c0.door.rect
        ? [c0.door.rect[0] - 1,
          c0.door.rect[0] + c0.door.rect[2] + 1] : null;
      let groundExpected = p.xs.slice();
      if (doorRect) {
        groundExpected = groundExpected.filter(x =>
          !(x < doorRect[1] && x + winW > doorRect[0]));
      }
      if (!sameXs(front[0], groundExpected)) ok = false;
      const groundCount = (front[0] || []).length;
      if (groundCount !== p.n && groundCount !== p.n - 1) ok = false;
      for (let s = 0; s < storeys; s++) {
        if ((east[s] || []).length > 1) ok = false;
        if ((east90[s] || []).length > 1) ok = false;
        if ((west[s] || []).length > 1) ok = false;
      }
      patternOk = patternOk && ok;
      patternInfo.push([variant, p.n, p.xs, front, rear, east, west]);
    }
    check('18. Fensterraster Front/Rueck, EG-Tuer, Seiten <= 1',
      patternOk, patternInfo);
    const depthGroups = {};
    for (const variant of variantList) {
      const c = HK.rowiso.paint({
        variant: variant, rot: 0, style: 'fachwerk', seed: 1
      });
      const m = c.metrics.scene;
      const key = m.size_key + '-' + m.storeys;
      const side = c.windows.filter(w => w.fid === 3)
        .map(w => [w.storey, w.x, w.y])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const sig = c.pattern.n + ':' + c.pattern.xs.join(',') + ':' +
        (c.door.rect || []).join(',') + ':' + JSON.stringify(side);
      if (!depthGroups[key]) depthGroups[key] = new Set();
      depthGroups[key].add(sig);
    }
    const depthKeys = Object.keys(depthGroups);
    const depthOk = depthKeys.every(k => depthGroups[k].size === 1);
    check('19. Tiefenunabhaengigkeit Fenster/Tuer (nur Breite/Geschosse)',
      depthOk, depthKeys.map(k => [k, depthGroups[k].size,
        Array.from(depthGroups[k])]));
    const seedInfo = [];
    let seedPatternOk = true;
    for (const size of sizeList) {
      const keys = new Set();
      for (let seed = 1; seed <= 5; seed++) {
        const c = HK.rowiso.paint({
          size: size, rot: 0, style: 'fachwerk', seed: seed
        });
        keys.add(c.pattern.n + ':' + c.pattern.xs.join(','));
      }
      if (keys.size < 2) seedPatternOk = false;
      seedInfo.push([size, keys.size, Array.from(keys)]);
    }
    check('20. Seed-Varianz 1-5: >=2 Muster/Spaltenzahlen',
      seedPatternOk, seedInfo);
    const smokeInfo = [];
    let smokeAll = true;
    for (const variant of variantList) {
      const comp = HK.rowiso.paint({
        variant: variant, rot: 0, style: 'fachwerk', seed: 1
      });
      const puffs = smokePuffsAt(comp, 1, 3.0);
      const anchors = chimneyAnchors(comp).length;
      if (!anchors || !puffs.length) smokeAll = false;
      smokeInfo.push([variant, anchors, puffs.length]);
    }
    const smokeComp = HK.rowiso.paint({
      variant: 'M8-4', rot: 0, style: 'fachwerk', seed: 1
    });
    const puffsA = smokePuffsAt(smokeComp, 1, 3.0);
    const puffsB = smokePuffsAt(smokeComp, 1, 3.0);
    const smokeHashOn = renderSmokeHash(smokeComp, true);
    const smokeHashOff = renderSmokeHash(smokeComp, false);
    check('21. Rauch: Puffs alle Varianten, an/aus veraendert Bild',
      smokeAll && puffsA.length > 0 && smokeHashOn !== smokeHashOff,
      [smokeInfo, smokeHashOn, smokeHashOff]);
    const puffDay = puffColour(0.35, -0.25,
      lightFor(sunFor(12, 172)));
    const puffNight = puffColour(0.35, -0.25,
      lightFor(sunFor(23, 172)));
    check('22. Rauch: Tag/Nacht verschieden, deterministisch',
      puffDay.join(',') !== puffNight.join(',') &&
      JSON.stringify(puffsA) === JSON.stringify(puffsB),
      [puffDay, puffNight]);
    const audit = {
      normals_bad: 0, sliver: 0, zero_area: 0, duplicate_px: 0, holes: 0,
      faces_gap: 0, uv_missing: 0, depth_bad: 0, floor_px: 0, floor_bad: 0,
      roof_px: 0, roof_down: 0, roof_slope: 0, wall_px: 0, inner_faces: 0
    };
    for (const variant of variantList) {
      for (const rot of rots) {
        const a = HK.Pipe.auditView(HK.rowiso.meta(variant, rot),
          HK.rowiso.viewIds(variant, rot),
          { floor: [20], roof: [5, 6], wall: [1, 2, 3, 4] });
        for (const k of Object.keys(audit)) audit[k] += a[k];
      }
    }
    check('23. Normalen normiert', audit.normals_bad === 0,
      audit.normals_bad);
    check('24. Keine Sliver/Nullflaechen', audit.sliver === 0 &&
      audit.zero_area === 0 && audit.duplicate_px === 0,
      [audit.sliver, audit.zero_area, audit.duplicate_px]);
    check('25. Boden up, Dach up', audit.floor_px > 0 &&
      audit.floor_bad === 0 && audit.roof_px > 0 && audit.roof_down === 0 &&
      audit.roof_slope > 0,
      [audit.floor_px, audit.floor_bad, audit.roof_px, audit.roof_down,
       audit.roof_slope]);
    check('26. Kein innerer Face / keine Durchsicht', audit.wall_px > 0 &&
      audit.inner_faces === 0 && audit.faces_gap === 0 && audit.holes === 0 &&
      audit.uv_missing === 0 && audit.depth_bad === 0,
      [audit.wall_px, audit.inner_faces, audit.faces_gap, audit.holes,
       audit.uv_missing, audit.depth_bad]);
    out.push(failed ? 'ROW_ISO_FAILED ' + failed : 'ROW_ISO_OK');
    const pre = document.getElementById('selftest');
    pre.textContent = out.join('\n');
    pre.className = failed ? 'bad' : 'ok';
    return { failed: failed, text: out.join('\n') };
  }

  function bind() {
    fillPalette();
    const set = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.value = value;
    };
    set('size', state.size);
    fillDepths();
    set('depth', String(state.depth));
    fillStoreys();
    set('storeys', String(state.storeys));
    set('rot', String(state.rot));
    set('style', state.style);
    set('palette', state.palette);
    set('zoom', String(state.zoom));
    set('seed', String(state.seed));
    set('time', String(state.time));
    set('doy', String(state.doy));
    const timeOut = document.getElementById('timeOut');
    if (timeOut) timeOut.textContent = state.time.toFixed(1) + ' h';
    const doyOut = document.getElementById('doyOut');
    if (doyOut) doyOut.textContent = 'Tag ' + state.doy;
    for (const key of ['grid', 'masks', 'onlyMask', 'normalView', 'snow',
      'smoke']) {
      const el = document.getElementById(key);
      if (el) el.checked = state[key];
    }
    const rerender = () => {
      writeState();
      paintSingle();
      if (state.smoke && !state.smokeFreeze && !(state.smokeTime > 0)) {
        ensureLoop();
      } else {
        stopLoop();
      }
    };
    document.getElementById('size').onchange = e => {
      state.size = e.target.value;
      const depths = HK.rowiso.depthsFor(state.size);
      if (depths.indexOf(state.depth) < 0) {
        state.depth = depths.length ? depths[0] : state.depth;
      }
      const list = HK.rowiso.storeysFor(state.size);
      if (list.indexOf(state.storeys) < 0) {
        state.storeys = list.length ? list[list.length - 1] : 1;
      }
      fillDepths();
      fillStoreys();
      rerender();
    };
    document.getElementById('depth').onchange = e => {
      state.depth = parseInt(e.target.value, 10) || 1;
      rerender();
    };
    document.getElementById('storeys').onchange = e => {
      state.storeys = parseInt(e.target.value, 10) || 1;
      rerender();
    };
    document.getElementById('rot').onchange = e => {
      state.rot = parseInt(e.target.value, 10) || 0;
      rerender();
    };
    document.getElementById('style').onchange = e => {
      state.style = e.target.value;
      rerender();
    };
    document.getElementById('palette').onchange = e => {
      state.palette = e.target.value;
      rerender();
    };
    document.getElementById('zoom').onchange = e => {
      state.zoom = num(e.target.value, 2.5);
      rerender();
    };
    document.getElementById('seed').oninput = e => {
      state.seed = parseInt(e.target.value, 10) || 1;
      rerender();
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
    for (const key of ['grid', 'masks', 'onlyMask', 'normalView', 'snow',
      'smoke']) {
      const el = document.getElementById(key);
      if (el) el.onchange = e => {
        state[key] = e.target.checked;
        if (key === 'smoke') smokeClock = 0;
        rerender();
      };
    }
    document.getElementById('copy').onclick = () => {
      navigator.clipboard.writeText(location.href);
    };
    document.getElementById('png').onclick = () => exportPng(false);
    document.getElementById('idx').onclick = () => exportPng(true);
    document.getElementById('json').onclick = exportJson;
    document.getElementById('runTest').onclick = () => selftest();
  }

  function main() {
    readState();
    selftestMode = qs().get('selftest') === '1';
    if (state.sheet === 'rotations') {
      buildSheet();
      return;
    }
    if (state.sheet === 'sizes') {
      buildSizeSheet();
      return;
    }
    smokeClock = state.smokeTime || 0;
    bind();
    paintSingle();
    if (selftestMode) {
      selftest();
    } else {
      document.getElementById('selftest').textContent =
        'Selbsttest: ?selftest=1 anhaengen oder Button druecken.';
      ensureLoop();
    }
  }

  main();
})();
