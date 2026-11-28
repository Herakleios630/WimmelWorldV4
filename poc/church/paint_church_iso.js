(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const SHOT = q.get('shot') || '';
  const SHOTS = {
    chapel: { building: 'church_chapel', rot: 180, zoom: 3 },
    parish: { building: 'church_parish', rot: 180, zoom: 2 },
    town: { building: 'church_town', rot: 180, zoom: 2 },
    cathedral: { building: 'church_cathedral', rot: 90, zoom: 2 },
    monastery: { building: 'church_monastery', rot: 180, zoom: 2 },
    snow: { building: 'church_cathedral', rot: 90, snow: true, doy: 350, zoom: 2 },
    normal: { building: 'church_cathedral', rot: 90, normal: true, zoom: 2 },
    apse: { building: 'church_parish', rot: 180, zoom: 3 },
    entrance: { building: 'church_cathedral', rot: 180, zoom: 3 },
    cathedral_front: { building: 'church_cathedral', rot: 180, zoom: 2 },
    cathedral_tower: { building: 'church_cathedral', rot: 270, zoom: 2 },
    temple: { building: 'temple', rot: 180, zoom: 2 },
    tower: { building: 'tower', rot: 180, zoom: 3 },
    dusk: { building: 'church_cathedral', rot: 90, time: 20.0, zoom: 2 }
  };
  const shot = SHOTS[SHOT] || null;
  const time0 = parseFloat(q.get('time') ||
    (shot && shot.time != null ? shot.time : 12));
  const state = {
    building: q.get('building') || (shot ? shot.building : 'church_cathedral'),
    rot: parseInt(q.get('rot') || (shot ? shot.rot : 0), 10),
    palette: q.get('palette') || 'p01',
    seed: parseInt(q.get('seed') || '1', 10),
    snow: q.get('snow') === '1' || !!(shot && shot.snow),
    time: isNaN(time0) ? 12 : Math.max(0, Math.min(24, time0)),
    doy: parseInt(q.get('doy') || (shot && shot.doy != null ? shot.doy : 172), 10),
    normal: q.get('normal') === '1' || !!(shot && shot.normal),
    zoom: Math.max(1, Math.min(3, parseInt(q.get('zoom') || (shot ? shot.zoom : 1), 10))),
    masks: q.get('masks') === '1',
    selftest: q.get('selftest') === '1'
  };
  const D = window.HK_CHURCH_ISO;
  const META = D.meta;
  const ASSETS = META.assets;
  const BUILDINGS = META.buildings;
  const PARTS = META.parts;
  const NAMES = {
    church_chapel: 'Kapelle', church_parish: 'Pfarrkirche',
    church_town: 'Stadtkirche', church_cathedral: 'Kathedrale',
    church_monastery: 'Kloster', temple: 'Tempel', shrine: 'Schrein',
    nave_bay: 'Schiff-Joch', tower: 'Turm', spire: 'Spitze',
    portal: 'Portal', apse: 'Apsis', buttress: 'Strebepfeiler'
  };
  const KINDS = {
    church_chapel: '3×6', church_parish: '5×10 + Turm 3×3',
    church_town: '7×14 + Turm', church_cathedral: '12×24 + 2 Türme',
    church_monastery: '12×16 · Kreuzgang · Garten', temple: '6×10 · Tempel',
    shrine: '2×3 · Schrein', nave_bay: '5×5', tower: '3×3',
    spire: '3×3', portal: '2×1', apse: '3×2', buttress: '0.9×1.2'
  };
  const BAND_DEFS = [
    ['outline', 1, 7], ['wood', 8, 8], ['stone', 16, 8], ['metal', 24, 8],
    ['facade', 32, 8], ['roof', 40, 8], ['straw', 48, 8], ['glass', 56, 8],
    ['foliage', 64, 8], ['earth', 72, 8], ['cloth', 80, 8], ['shadow', 88, 8],
    ['beam', 96, 8]
  ];
  const B = {};
  for (const [id, start, count] of BAND_DEFS) {
    B[id] = { start: start, count: count, end: start + count - 1 };
  }
  const C = {
    outline: B.outline.start, wood: B.wood.start, stone: B.stone.start,
    metal: B.metal.start, facade: B.facade.start, roof: B.roof.start,
    glass: B.glass.start, foliage: B.foliage.start, cloth: B.cloth.start,
    earth: B.earth.start, shadow: B.shadow.start, straw: B.straw.start
  };
  const FACTORS8 = [0.45, 0.60, 0.75, 0.88, 1.00, 1.10, 1.20, 1.32];
  const FACTORS7 = [0.55, 0.70, 0.85, 1.00, 1.12, 1.24, 1.36];
  const PALETTES = [
    ['p01', 'Dorf Ocker', '#8f8b80', '#e8dcc0', '#5a5f66', '#8a5a34', '#b08a3e', '#8fb6cc', '#4f7a3a', '#2a2118', '#11151a'],
    ['p02', 'Stadt Schiefer Blau', '#8c8a82', '#e6dcc6', '#4d6b8a', '#6f4a2e', '#b08a3e', '#9fc3d4', '#4c7038', '#241d16', '#10141a'],
    ['p03', 'Burg Stein Rot', '#9c9487', '#d8c9a8', '#a24a2f', '#74472b', '#c39a48', '#93b9c9', '#566f3c', '#261f18', '#12161a'],
    ['p04', 'Wald Holz Gruen', '#7d786b', '#ddcfae', '#5c7a46', '#7a4f2c', '#b08a3e', '#88b0b0', '#3f6b32', '#211c15', '#0f1414'],
    ['p05', 'Hafen Putz Blau', '#8d8b84', '#e8e3d4', '#3f6f7d', '#845a35', '#c9a84e', '#a8cbd6', '#4a713e', '#252019', '#10161a'],
    ['p06', 'Markt Tuch Purpur', '#90897d', '#e3d4b5', '#74405f', '#7e5230', '#c09a4a', '#9db9cc', '#557a3d', '#251d17', '#12121a'],
    ['p07', 'Tal Bruchstein Teal', '#6f7a74', '#d9d2bd', '#3f7f78', '#6b4a2f', '#b08a3e', '#8fc0c8', '#4c753f', '#201d18', '#0f1515'],
    ['p08', 'Kueste Kalk Ziegel', '#a8a294', '#f0e8d2', '#b55a39', '#8a5a34', '#c9a84e', '#9cc4d6', '#577c3e', '#29221a', '#14161a']
  ].map((p) => ({
    id: p[0], name: p[1], stone: p[2], facade: p[3], roof: p[4],
    wood: p[5], metal: p[6], glass: p[7], foliage: p[8],
    outline: p[9], shadow: p[10]
  }));
  const MASK_COLORS = {
    1: [216, 148, 82], 2: [92, 196, 226], 3: [156, 156, 156],
    4: [244, 202, 74], 6: [86, 158, 74], 8: [224, 224, 210],
    11: [74, 136, 226], 12: [96, 116, 172], 13: [42, 44, 54],
    14: [122, 214, 255]
  };
  const bufferCache = {};
  const viewCache = {};

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pmod(a, b) { return ((a % b) + b) % b; }
  function hexToRgb(hex) {
    const s = String(hex).replace('#', '').trim();
    const n = parseInt(s.length === 3 ? s.replace(/./g, '$&$&') : s, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(c) {
    return '#' + c.map((v) => clamp(Math.round(v), 0, 255)
      .toString(16).padStart(2, '0')).join('');
  }
  function ramp(base, count) {
    const rgb = hexToRgb(base);
    const fs = count === 7 ? FACTORS7 : FACTORS8;
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(rgbToHex(rgb.map((v) => clamp(v * fs[i], 0, 255))));
    }
    return out;
  }
  function buildLUT(p) {
    const lut = new Uint8Array(256 * 4);
    for (const band of BAND_DEFS) {
      const id = band[0];
      const base = p[id] || p.facade || '#808080';
      const colors = ramp(base, band[2]);
      for (let i = 0; i < band[2]; i++) {
        const c = hexToRgb(colors[i]);
        const o = (band[1] + i) * 4;
        lut[o] = c[0]; lut[o + 1] = c[1]; lut[o + 2] = c[2];
        lut[o + 3] = 255;
      }
    }
    return lut;
  }
  function hash2(x, y) {
    let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function hashBytes(bytes) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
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
    const sunDir = [dir[0] / n, dir[1] / n, dir[2] / n];
    const moonRaw = [-sunDir[0], -sunDir[1], Math.max(0.24, -sunDir[2])];
    const mn = Math.hypot(moonRaw[0], moonRaw[1], moonRaw[2]) || 1;
    const moonDir = [moonRaw[0] / mn, moonRaw[1] / mn, moonRaw[2] / mn];
    const twi = smoothstep(-0.12, 0.18, elev);
    return {
      dir: sunDir,
      intensity: (0.25 + 0.70 * Math.sin(Math.max(0, elev))) * twi,
      ambient: 0.13 + twi * (0.27 + 0.20 * Math.max(0, elev)),
      tint: [lerp(0.62, 1.00, twi), lerp(0.72, 0.96, twi),
        lerp(1.00, 0.88, twi)],
      moon: {
        dir: moonDir,
        intensity: (1 - twi) * 0.17,
        tint: [0.74, 0.82, 1.0]
      },
      twi: twi, elev: elev
    };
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
  function darknessAt(t, doy) {
    const elev = sunFor(t, doy).elev;
    return 1 - smoothstep(-0.03, 0.14, elev);
  }
  function windowFactor(t, doy) {
    return smoothstep(0.35, 0.75, darknessAt(t, doy));
  }
  class IB {
    constructor(w, h) {
      this.w = w | 0;
      this.h = h | 0;
      this.data = new Uint8Array(this.w * this.h);
    }
    toRGBA(lut) {
      const out = new Uint8ClampedArray(this.w * this.h * 4);
      for (let i = 0; i < this.data.length; i++) {
        const v = this.data[i];
        if (!v) continue;
        const p = v * 4, o = i * 4;
        out[o] = lut[p]; out[o + 1] = lut[p + 1];
        out[o + 2] = lut[p + 2]; out[o + 3] = lut[p + 3];
      }
      return out;
    }
    histogram() {
      const hist = new Uint32Array(256);
      for (let i = 0; i < this.data.length; i++) hist[this.data[i]]++;
      return hist;
    }
  }
  function view(name, rot) {
    const key = name + ':' + rot;
    if (viewCache[key]) return viewCache[key];
    const bin = atob(D.views[name][String(rot)]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    viewCache[key] = arr;
    return arr;
  }
  function pointInPoly(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function quadUV(poly, x, y) {
    const A = poly[0], Bp = poly[1], Dp = poly[3];
    const ax = Bp[0] - A[0], ay = Bp[1] - A[1];
    const bx = Dp[0] - A[0], by = Dp[1] - A[1];
    const det = ax * by - ay * bx;
    if (!det) return null;
    const dx = x - A[0], dy = y - A[1];
    const u = (dx * by - dy * bx) / det;
    const v = (dy * ax - dx * ay) / det;
    return { u: clamp(u, 0, 1), v: clamp(v, 0, 1),
      w: Math.hypot(ax, ay), h: Math.hypot(bx, by) };
  }
  function localUV(poly, x, y) {
    if (poly.length === 4) {
      const uv = quadUV(poly, x, y);
      if (uv) return [uv.u * uv.w, uv.v * uv.h, uv.w, uv.h];
    }
    let x0 = poly[0][0], x1 = x0, y0 = poly[0][1], y1 = y0;
    for (const p of poly) {
      if (p[0] < x0) x0 = p[0];
      if (p[0] > x1) x1 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[1] > y1) y1 = p[1];
    }
    return [x - x0, y - y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
  }
  function buildBuffers(meta, ids) {
    const w = meta.size[0], h = meta.size[1];
    const n = w * h;
    const nx = new Float32Array(n), ny = new Float32Array(n);
    const nz = new Float32Array(n), lu = new Float32Array(n);
    const lv = new Float32Array(n), lw = new Float32Array(n);
    const lh = new Float32Array(n), dep = new Float32Array(n);
    const tu = new Float32Array(n), tv = new Float32Array(n);
    const fidb = new Uint8Array(n);
    nz.fill(1);
    for (let i = 0; i < n; i++) dep[i] = -1e9;
    const allUv = meta.faces_uv || {};
    const allVd = meta.faces_vdepth || {};
    function depthAt(poly, vd, x, y) {
      const A = poly[0], Bp = poly[1], C = poly[2];
      const det = (Bp[0] - A[0]) * (C[1] - A[1]) -
        (C[0] - A[0]) * (Bp[1] - A[1]);
      if (!det || !vd || vd.length < 3) {
        return vd && vd.length ? vd[0] : 0;
      }
      const px = x - A[0], py = y - A[1];
      const s = (px * (C[1] - A[1]) - (C[0] - A[0]) * py) / det;
      const t = ((Bp[0] - A[0]) * py - (Bp[1] - A[1]) * px) / det;
      return vd[0] + s * (vd[1] - vd[0]) + t * (vd[2] - vd[0]);
    }
    function raster(fid, poly, normal, k, requireEmpty) {
      const fidNum = fid | 0;
      const depths = meta.faces_depth[fid] || [];
      const vds = allVd[fid] || [];
      const normals = meta.faces_normal[fid] || [];
      const faceUv = (allUv[fid] || [])[k];
      const vd = vds[k];
      const A = poly[0];
      const ci = poly.length === 4 ? 3 : 2;
      let map = null;
      if (faceUv && faceUv.length === poly.length) {
        const ax = poly[1][0] - A[0], ay = poly[1][1] - A[1];
        const bx = poly[ci][0] - A[0], by = poly[ci][1] - A[1];
        const det = ax * by - ay * bx;
        if (det) {
          map = {
            ox: A[0], oy: A[1], ax: ax, ay: ay, bx: bx, by: by,
            det: det, u0: faceUv[0][0], v0: faceUv[0][1],
            du1: faceUv[1][0] - faceUv[0][0],
            dv1: faceUv[1][1] - faceUv[0][1],
            du2: faceUv[ci][0] - faceUv[0][0],
            dv2: faceUv[ci][1] - faceUv[0][1]
          };
        }
      }
      let x0 = A[0], x1 = x0, y0 = A[1], y1 = y0;
      for (const p of poly) {
        if (p[0] < x0) x0 = p[0];
        if (p[0] > x1) x1 = p[0];
        if (p[1] < y0) y0 = p[1];
        if (p[1] > y1) y1 = p[1];
      }
      const xa = Math.max(0, Math.floor(x0));
      const xb = Math.min(w - 1, Math.ceil(x1));
      const ya = Math.max(0, Math.floor(y0));
      const yb = Math.min(h - 1, Math.ceil(y1));
      const avg = depths[k] == null ? 0 : depths[k];
      for (let y = ya; y <= yb; y++) {
        for (let x = xa; x <= xb; x++) {
          const i = y * w + x;
          if (ids[i] !== fidNum) continue;
          if (requireEmpty && fidb[i]) continue;
          if (!pointInPoly(poly, x + 0.5, y + 0.5)) continue;
          const d = vd ? depthAt(poly, vd, x + 0.5, y + 0.5) : avg;
          if (d <= dep[i]) continue;
          dep[i] = d;
          fidb[i] = fidNum;
          nx[i] = normal[0]; ny[i] = normal[1]; nz[i] = normal[2];
          const uv = localUV(poly, x + 0.5, y + 0.5);
          lu[i] = uv[0]; lv[i] = uv[1]; lw[i] = uv[2]; lh[i] = uv[3];
          if (map) {
            const dx = x + 0.5 - map.ox, dy = y + 0.5 - map.oy;
            const s = (dx * map.by - dy * map.bx) / map.det;
            const t = (dy * map.ax - dx * map.ay) / map.det;
            tu[i] = map.u0 + s * map.du1 + t * map.du2;
            tv[i] = map.v0 + s * map.dv1 + t * map.dv2;
          } else {
            tu[i] = uv[0]; tv[i] = uv[1];
          }
        }
      }
    }
    for (const id in meta.faces_px) {
      const polys = meta.faces_px[id];
      const normals = meta.faces_normal[id] || [];
      for (let k = 0; k < polys.length; k++) {
        raster(id, polys[k], normals[k] || [0, 0, 1], k, false);
      }
    }
    let uncovered = 0;
    const missing = {};
    for (let i = 0; i < n; i++) {
      if (!ids[i] || fidb[i] === ids[i]) continue;
      uncovered++;
      missing[ids[i]] = 1;
    }
    if (uncovered) {
      for (const id in missing) {
        const polys = meta.faces_px[id];
        if (!polys) continue;
        const normals = meta.faces_normal[id] || [];
        for (let k = 0; k < polys.length; k++) {
          raster(id, polys[k], normals[k] || [0, 0, 1], k, true);
        }
      }
    }
    let pending = [];
    for (let i = 0; i < n; i++) {
      if (ids[i] && fidb[i] !== ids[i]) pending.push(i);
    }
    let guard = 0;
    while (pending.length && guard++ < 24) {
      const next = [];
      for (const i of pending) {
        const x = i % w, y = (i - x) / w;
        let src = -1;
        if (x > 0 && fidb[i - 1]) src = i - 1;
        else if (x < w - 1 && fidb[i + 1]) src = i + 1;
        else if (y > 0 && fidb[i - w]) src = i - w;
        else if (y < h - 1 && fidb[i + w]) src = i + w;
        if (src < 0) { next.push(i); continue; }
        nx[i] = nx[src]; ny[i] = ny[src]; nz[i] = nz[src];
        lu[i] = lu[src]; lv[i] = lv[src]; lw[i] = lw[src]; lh[i] = lh[src];
        tu[i] = tu[src]; tv[i] = tv[src];
        fidb[i] = fidb[src];
      }
      pending = next;
    }
    uncovered = pending.length;
    return {
      nx: nx, ny: ny, nz: nz, lu: lu, lv: lv, lw: lw, lh: lh,
      tu: tu, tv: tv, fid: fidb, uncovered: uncovered, dep: dep
    };
  }
  function buffers(name, rot) {
    const key = name + ':' + rot;
    if (!bufferCache[key]) {
      bufferCache[key] = buildBuffers(META[name][String(rot)],
        view(name, rot));
    }
    return bufferCache[key];
  }

  function stoneIndex(u, v, ndl, lh, seed) {
    const ch = 4;
    const widths = [8, 10, 12, 14];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(seed + 13, row + 3) * 4)];
    const off = Math.floor(hash2(seed + 17, row + 7) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 0 : 3 + Math.floor(hash2(col + seed * 31, row + 19) * 4);
    if (!mortar && ndl > 0.85) lvl++;
    else if (!mortar && ndl < 0.25) lvl--;
    if (lh > 5) {
      if (v > lh - 1.5) lvl++;
      if (v < 1) lvl--;
    }
    return clamp(C.stone + lvl, C.stone, C.stone + 7);
  }
  function slabIndex(u, v, ndl, lighter, seed) {
    const ch = 5;
    const widths = [10, 12, 14, 16];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(seed + 67, row + 3) * 4)];
    const off = Math.floor(hash2(seed + 71, row + 9) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? (lighter ? 4 : 2) :
      (lighter ? 5 : 4) + Math.floor(hash2(col + seed + 13, row + 29) * 2);
    if (ndl > 0.9) lvl++;
    return clamp(C.stone + lvl, C.stone + (lighter ? 3 : 1), C.stone + 7);
  }
  function slateIndex(u, v, ndl, seed) {
    const row = Math.floor(v / 3);
    const seg = Math.floor((u + Math.floor(hash2(seed + 3, row + 5) * 6)) / 6);
    let lvl = 2 + Math.floor(hash2(seg + seed * 17, row + 9) * 4);
    if (v - row * 3 < 1) lvl = 0;
    if (pmod(u + seg * 5, 6) < 1) lvl = 1;
    if (ndl > 0.55) lvl++;
    return clamp(C.roof + lvl, C.roof, C.roof + 7);
  }
  function glassIndex(u, v, ndl, seed) {
    const lead = (pmod(u + v, 7) < 1) || (pmod(u - v, 9) < 1);
    const n = hash2(Math.floor(u / 3) + seed, Math.floor(v / 3) + 7);
    let lvl = 2 + Math.floor(n * 3);
    if (lead) lvl = 1;
    if (hash2(Math.floor(u) + seed * 5, Math.floor(v) + 11) > 0.92) lvl = 6;
    if (ndl > 0.7) lvl++;
    return clamp(C.glass + lvl, C.glass, C.glass + 7);
  }
  function roseIndex(u, v, ndl, seed) {
    const r = Math.hypot(u, v);
    const a = Math.atan2(v, u);
    const spoke = Math.PI / 6;
    const seg = Math.floor((a + Math.PI) / spoke);
    let lvl = 2 + Math.floor(hash2(seg + seed * 13,
      Math.floor(r / 4) + 5) * 3);
    if (r % 4 < 1) lvl = 1;
    if (((a + Math.PI) % spoke) < 0.05) lvl = 1;
    if (r > 13) lvl = 4;
    if (ndl > 0.7) lvl++;
    return clamp(C.glass + lvl, C.glass, C.glass + 7);
  }
  function woodIndex(u, v, ndl, seed) {
    const plank = Math.floor(u / 4);
    const n = hash2(plank + seed, Math.floor(v / 5) + 3);
    let lvl = 2 + Math.floor(n * 3);
    if (u - plank * 4 < 1) lvl = 0;
    if ((Math.floor(v / 4) + plank) % 6 === 0) lvl = 5;
    if (ndl > 0.8) lvl++;
    return clamp(C.wood + lvl, C.wood, C.wood + 7);
  }
  function metalIndex(u, v, ndl, seed) {
    const n = hash2(Math.floor(u / 2) + seed, Math.floor(v / 2) + 5);
    let lvl = 3 + Math.floor(n * 3);
    if (Math.floor(v / 3) % 2 === 0) lvl++;
    if (n > 0.9) lvl = 7;
    if (ndl > 0.7) lvl++;
    return clamp(C.metal + lvl, C.metal, C.metal + 7);
  }
  function foliageIndex(u, v, ndl, seed) {
    const cl = hash2(Math.floor(u / 4) + seed, Math.floor(v / 4) + 7);
    const leaf = hash2(Math.floor(u / 2) * 7 + seed, Math.floor(v / 2) * 11);
    let lvl = 1 + Math.floor(cl * 4);
    if (leaf < 0.16) lvl = 0;
    else if (leaf > 0.88) lvl = 6;
    if (ndl > 0.8) lvl++;
    return clamp(C.foliage + lvl, C.foliage, C.foliage + 7);
  }
  function waterIndex(u, v, ndl, seed) {
    const band = Math.floor(v / 3);
    const ripple = Math.sin(u * 0.42 + band * 1.7 + seed) * 0.5 + 0.5;
    let lvl = 2 + Math.floor(ripple * 3);
    if (v % 4 < 1) lvl = 5;
    if (ndl > 0.9) lvl++;
    return clamp(C.glass + lvl, C.glass, C.glass + 7);
  }
  function recessIndex(u, v, ndl, seed) {
    const row = Math.floor(v / 2);
    let lvl = row % 2 === 0 ? 1 : 3;
    if (v - row * 2 < 0.7) lvl = 0;
    if (hash2(Math.floor(u / 3) + seed, row + 5) > 0.9) lvl = 4;
    if (ndl > 0.55) lvl = Math.min(4, lvl + 1);
    return clamp(C.shadow + lvl, C.shadow, C.shadow + 5);
  }
  function paintId(id, lu, lv, lw, lh, ndl, seed) {
    if (id === 1) return woodIndex(lu, lv, ndl, seed);
    if (id === 2) return glassIndex(lu, lv, ndl, seed);
    if (id === 3) return stoneIndex(lu, lv, ndl, lh, seed);
    if (id === 4) return metalIndex(lu, lv, ndl, seed);
    if (id === 6) return foliageIndex(lu, lv, ndl, seed);
    if (id === 8) return slabIndex(lu, lv, ndl, true, seed);
    if (id === 11) return waterIndex(lu, lv, ndl, seed);
    if (id === 12) return slateIndex(lu, lv, ndl, seed);
    if (id === 13) return recessIndex(lu, lv, ndl, seed);
    if (id === 14) return roseIndex(lu, lv, ndl, seed);
    return C.stone + 4;
  }
  function paintAsset(name, rot, opts) {
    const o = opts || {};
    const meta = META[name][String(rot)];
    const w = meta.size[0], h = meta.size[1];
    const ids = view(name, rot);
    const b = buffers(name, rot);
    const ib = new IB(w, h);
    const seed = (o.seed == null ? 1 : o.seed) | 0;
    const snow = !!o.snow;
    const amt = o.snowAmt == null ? 0.9 : o.snowAmt;
    const faces = {};
    let masked = 0, painted = 0, snowSet = 0, snowPx = 0, snowLow = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const id = ids[i];
        if (!id) continue;
        masked++;
        faces[id] = (faces[id] || 0) + 1;
        const nx = b.nx[i], ny = b.ny[i], nz = b.nz[i];
        const ndl = 0.55;
        const lu = b.tu[i];
        const lv = b.tv[i];
        const lw = b.lw[i] || 1;
        const lh = b.lh[i] || 1;
        let col = paintId(id, lu, lv, lw, lh, ndl, seed);
        const snowNz = nz;
        if (snowNz > 0.36) snowPx++;
        if (snow && snowNz > 0.36) {
          const hh = hash2(x * 7 + seed * 13, y * 11 + seed * 7);
          let cov = clamp((snowNz - 0.30) * 2.4, 0, 1) * amt;
          if (id === 12) cov = Math.min(0.96, cov * 1.12);
          if (id === 6) cov = Math.min(1, cov * 1.2);
          if (hh < cov) {
            col = C.facade + 7;
            snowSet++;
            if (nz <= 0.30) snowLow++;
          } else if (hh < cov + 0.10) {
            col = C.facade + 6;
            snowSet++;
            if (nz <= 0.30) snowLow++;
          }
        }
        ib.data[i] = clamp(col, 1, 255);
        painted++;
      }
    }
    const snap = ib.data.slice();
    let outline = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (snap[i]) continue;
        const near = (x > 0 && snap[i - 1]) || (x < w - 1 && snap[i + 1]) ||
          (y > 0 && snap[i - w]) || (y < h - 1 && snap[i + w]);
        if (near) { ib.data[i] = C.outline + 2; outline++; }
      }
    }
    return {
      name: name, rot: rot, width: w, height: h, index: ib, meta: meta,
      metrics: {
        masked: masked, painted: painted, coverage: masked ? painted / masked : 0,
        outline: outline, faces: faces, snowSet: snowSet, snowPx: snowPx,
        snowLow: snowLow, snowOn: snow, uncovered: b.uncovered,
        hash: hashBytes(ib.data)
      }
    };
  }
  function holeCount(ids, w, h) {
    const seen = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    const push = (i) => {
      if (i < 0 || i >= w * h || seen[i] || ids[i]) return;
      seen[i] = 1;
      queue[tail++] = i;
    };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (head < tail) {
      const i = queue[head++];
      const x = i % w, y = (i - x) / w;
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (y > 0) push(i - w);
      if (y < h - 1) push(i + w);
    }
    let holes = 0;
    for (let i = 0; i < ids.length; i++) {
      if (!ids[i] && !seen[i]) holes++;
    }
    return holes;
  }
  function maskRGBA(comp) {
    const ids = view(comp.name, comp.rot);
    const out = new Uint8ClampedArray(comp.width * comp.height * 4);
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (!id) continue;
      const c = MASK_COLORS[id] || [255, 255, 255];
      const o = i * 4;
      out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
    }
    return out;
  }
  function lut() {
    const p = PALETTES.find((v) => v.id === state.palette) || PALETTES[0];
    return buildLUT(p);
  }
  function normalRGBA(comp) {
    const b = buffers(comp.name, comp.rot);
    const out = new Uint8ClampedArray(comp.width * comp.height * 4);
    for (let i = 0; i < comp.index.data.length; i++) {
      if (!comp.index.data[i]) continue;
      const q = i * 4;
      out[q] = (b.nx[i] * 0.5 + 0.5) * 255;
      out[q + 1] = (b.ny[i] * 0.5 + 0.5) * 255;
      out[q + 2] = (b.nz[i] * 0.5 + 0.5) * 255;
      out[q + 3] = 255;
    }
    return out;
  }
  function lightRGBA(comp, lutBytes, t, opts) {
    const o = opts || {};
    const doy = o.doy == null ? state.doy : o.doy;
    const ids = view(comp.name, comp.rot);
    const b = buffers(comp.name, comp.rot);
    const w = comp.width, h = comp.height;
    const out = new Uint8ClampedArray(w * h * 4);
    const sun = sunFor(t, doy);
    const light = lightFor(sun);
    const Ls = light.sunDir, Lm = light.moonDir;
    const win = windowFactor(t, doy);
    for (let i = 0; i < w * h; i++) {
      const v = comp.index.data[i];
      if (!v) continue;
      const p = v * 4, qq = i * 4;
      const nx = b.nx[i], ny = b.ny[i], nz = b.nz[i];
      const ndlS = Math.max(0, nx * Ls[0] + ny * Ls[1] + nz * Ls[2]);
      const ndlM = Math.max(0, nx * Lm[0] + ny * Lm[1] + nz * Lm[2]);
      const sh = light.ambient + ndlS * light.sunI + ndlM * light.moonI;
      let r = lutBytes[p] * sh * light.tint[0];
      let g = lutBytes[p + 1] * sh * light.tint[1];
      let bl = lutBytes[p + 2] * sh * light.tint[2];
      if ((ids[i] === 2 || ids[i] === 14) && win > 0) {
        const cf = win * (0.9 + 0.1 * Math.sin(i * 0.13));
        r += 236 * cf; g += 156 * cf; bl += 66 * cf;
      }
      out[qq] = r; out[qq + 1] = g; out[qq + 2] = bl; out[qq + 3] = 255;
    }
    return out;
  }
  function drawNormalIds(ctx, comp) {
    const meta = comp.meta;
    const b = buffers(comp.name, comp.rot);
    ctx.save();
    ctx.lineWidth = 1;
    const idNum = (id) => id | 0;
    for (const id in meta.faces_px) {
      const c = MASK_COLORS[id] || [255, 255, 255];
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.30)';
      for (const poly of meta.faces_px[id]) {
        let sx = 0, sy = 0;
        for (const p of poly) { sx += p[0]; sy += p[1]; }
        const cx = Math.floor(sx / poly.length);
        const cy = Math.floor(sy / poly.length);
        if (cx < 0 || cy < 0 || cx >= comp.width || cy >= comp.height) continue;
        if (b.fid[cy * comp.width + cx] !== idNum(id)) continue;
        ctx.beginPath();
        ctx.moveTo(poly[0][0], poly[0][1]);
        for (let i = 1; i < poly.length; i++) {
          ctx.lineTo(poly[i][0], poly[i][1]);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    const acc = {};
    for (let y = 0; y < comp.height; y++) {
      for (let x = 0; x < comp.width; x++) {
        const i = y * comp.width + x;
        const v = b.fid[i];
        if (!v) continue;
        const a = acc[v] || (acc[v] = { x: 0, y: 0, n: 0 });
        a.x += x; a.y += y; a.n++;
      }
    }
    ctx.font = '7px Consolas, "Cascadia Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (const id in acc) {
      const a = acc[id];
      if (a.n < 12) continue;
      const label = id + ':' + (meta.faces[id] || '');
      const tw = ctx.measureText(label).width;
      const cx = a.x / a.n, cy = a.y / a.n;
      ctx.fillStyle = 'rgba(6,9,13,0.78)';
      ctx.fillRect(cx - tw / 2 - 2, cy - 7, tw + 4, 9);
      ctx.fillStyle = '#e8f0fa';
      ctx.fillText(label, cx - tw / 2, cy + 1);
    }
    ctx.restore();
  }
  function spriteCanvas(comp, scale, masks, normal) {
    const c = document.createElement('canvas');
    c.width = comp.width;
    c.height = comp.height;
    const ctx = c.getContext('2d');
    const data = masks ? maskRGBA(comp)
      : normal ? normalRGBA(comp)
        : lightRGBA(comp, lut(), state.time, { doy: state.doy });
    ctx.putImageData(new ImageData(data, comp.width, comp.height), 0, 0);
    if (normal) drawNormalIds(ctx, comp);
    const s = Math.max(1, scale | 0);
    if (s === 1) return c;
    const out = document.createElement('canvas');
    out.width = comp.width * s;
    out.height = comp.height * s;
    const ox = out.getContext('2d');
    ox.imageSmoothingEnabled = false;
    ox.drawImage(c, 0, 0, out.width, out.height);
    return out;
  }
  function check(list, name, ok, detail) {
    list.push({ name: name, ok: !!ok, detail: detail == null ? '' : String(detail) });
  }
  function selftest() {
    const checks = [];
    const comps = {};
    const keys = [];
    for (const name of ASSETS) {
      for (const rot of [0, 90, 180, 270]) {
        const key = name + ':' + rot;
        keys.push(key);
        comps[key] = {
          clear: paintAsset(name, rot, { snow: false, seed: state.seed }),
          snow: paintAsset(name, rot, { snow: true, seed: state.seed })
        };
      }
    }
    let complete = ASSETS.length === 13 && BUILDINGS.length === 7 && PARTS.length === 6;
    for (const name of ASSETS) {
      for (const rot of [0, 90, 180, 270]) {
        if (!META[name] || !META[name][String(rot)]) complete = false;
      }
    }
    check(checks, 'Ansichten 13 Assets × 4', complete, ASSETS.length);
    let maskBad = 0, badMeta = 0, masked = 0, painted = 0;
    for (const key of keys) {
      const comp = comps[key].clear;
      const meta = comp.meta;
      if (comp.metrics.painted !== comp.metrics.masked) maskBad++;
      if (meta.bad_alpha_px !== 0 || meta.bad_id_px !== 0) badMeta++;
      masked += comp.metrics.masked;
      painted += comp.metrics.painted;
    }
    check(checks, 'Masken 100 %', maskBad === 0 && masked > 0 && badMeta === 0,
      masked + '/' + painted + ' badMeta ' + badMeta);
    let holes = 0;
    for (const key of keys) {
      const comp = comps[key].clear;
      holes += holeCount(view(comp.name, comp.rot), comp.width, comp.height);
    }
    check(checks, 'Keine Silhouetten-Loecher', holes === 0, holes);
    let normalBad = 0, up = 0, side = 0;
    for (const key of keys) {
      const comp = comps[key].clear;
      for (const id of Object.keys(comp.metrics.faces)) {
        const arr = comp.meta.faces_normal[id];
        if (!arr || !arr.length) { normalBad++; continue; }
        for (const n of arr) {
          const len = Math.hypot(n[0], n[1], n[2]);
          if (!(len > 0.85 && len < 1.15)) normalBad++;
          if (n[2] > 0.35) up++;
          if (Math.abs(n[2]) < 0.2) side++;
        }
      }
    }
    check(checks, 'Normalen + faces_px', normalBad === 0 && up > 0 && side > 0,
      'bad ' + normalBad + ' up ' + up + ' side ' + side);
    let fpBad = 0, fpCount = 0;
    for (const name of ASSETS) {
      const spec = SPEC(name);
      const fw = spec.footprint[0], fd = spec.footprint[1];
      for (const rot of [0, 90, 180, 270]) {
        const meta = META[name][String(rot)];
        const swap = rot === 90 || rot === 270;
        const ex = swap ? fd : fw, ey = swap ? fw : fd;
        const a = meta.audit;
        if (Math.abs(a.size[0] - ex) > 0.02 || Math.abs(a.size[1] - ey) > 0.02) fpBad++;
        if (Math.abs(a.min[0] + ex / 2) > 0.02 ||
            Math.abs(a.max[0] - ex / 2) > 0.02 ||
            Math.abs(a.min[1] + ey / 2) > 0.02 ||
            Math.abs(a.max[1] - ey / 2) > 0.02) fpBad++;
        fpCount++;
      }
    }
    check(checks, 'Footprints exakt', fpBad === 0, fpBad + '/' + fpCount);
    const towerCount = {
      church_chapel: 0, church_parish: 1, church_town: 1,
      church_cathedral: 2, church_monastery: 1, temple: 0, shrine: 0,
      tower: 1, spire: 1
    };
    let towerBad = 0, spireAssets = 0;
    for (const name of ASSETS) {
      const spec = SPEC(name);
      const want = towerCount[name] || 0;
      if ((spec.towers || []).length !== want) towerBad++;
      for (const t of spec.towers || []) {
        if (Math.abs(t.x) + t.size / 2 > spec.footprint[0] / 2 + 0.001) towerBad++;
        if (Math.abs(t.y) + t.size / 2 > spec.footprint[1] / 2 + 0.001) towerBad++;
      }
      const meta = META[name]['0'];
      const tol = NAMES[name] && BUILDINGS.indexOf(name) >= 0 ? 0.12 : 0.6;
      if (Math.abs(meta.audit.top - spec.max_z) > tol) towerBad++;
      if ((spec.towers || []).some((t) => t.spire > 0)) {
        spireAssets++;
        if (!meta.faces_px['12'] || !meta.faces_px['4']) towerBad++;
      }
    }
    check(checks, 'Tuerme + Spitzen', towerBad === 0 && spireAssets >= 5,
      'bad ' + towerBad + ' spires ' + spireAssets);
    const cat = comps['church_cathedral:90'].clear;
    check(checks, 'Kathedrale 2 Tuerme + Rosette',
      SPEC('church_cathedral').rose && SPEC('church_cathedral').towers.length === 2 &&
      !!cat.meta.faces_px['14'] && (cat.metrics.faces[14] || 0) > 0 &&
      !!cat.meta.faces_px['2'] && (cat.metrics.faces[2] || 0) > 200,
      'rose ' + (cat.metrics.faces[14] || 0) + ' glass ' +
      (cat.metrics.faces[2] || 0));
    let rotBad = 0, distinctBad = 0;
    const expect = { spire: 1, buttress: 2, portal: 2, apse: 2, nave_bay: 2,
      tower: 4, shrine: 4, temple: 4 };
    for (const name of ASSETS) {
      const widths = new Set();
      const hashes = new Set();
      for (const rot of [0, 90, 180, 270]) {
        const comp = comps[name + ':' + rot].clear;
        widths.add(comp.width);
        hashes.add(comp.metrics.hash);
      }
      if (widths.size !== 1) rotBad++;
      if (hashes.size < (expect[name] || 2)) distinctBad++;
    }
    check(checks, '4 Rotationen', rotBad === 0 && distinctBad === 0,
      'width ' + rotBad + ' distinct ' + distinctBad);
    let snowBad = 0, snowLow = 0;
    for (const key of keys) {
      const c = comps[key].clear, s = comps[key].snow;
      if (c.metrics.hash === s.metrics.hash) snowBad++;
      if (s.metrics.snowSet === 0) snowBad++;
      snowLow += s.metrics.snowLow;
    }
    check(checks, 'Schnee auf Oberseiten', snowBad === 0 && snowLow === 0,
      'bad ' + snowBad + ' low ' + snowLow);
    let detBad = 0;
    for (const key of keys) {
      const comp = comps[key].snow;
      const again = paintAsset(comp.name, comp.rot,
        { snow: true, seed: state.seed });
      if (again.metrics.hash !== comp.metrics.hash) detBad++;
    }
    check(checks, 'Determinismus', detBad === 0, detBad);
    const seedA = paintAsset('church_cathedral', 0, { snow: false, seed: state.seed });
    const seedB = paintAsset('church_cathedral', 0, { snow: false, seed: state.seed + 1 });
    check(checks, 'Seed variiert Muster', seedA.metrics.hash !== seedB.metrics.hash,
      seedA.metrics.hash + ' / ' + seedB.metrics.hash);
    const mon = comps['church_monastery:0'].clear;
    check(checks, 'Kloster Kreuzgang + Garten',
      SPEC('church_monastery').cloister && (mon.metrics.faces[6] || 0) > 0 &&
      (mon.metrics.faces[11] || 0) > 0 && (mon.metrics.faces[8] || 0) > 0,
      'foliage ' + (mon.metrics.faces[6] || 0));
    check(checks, 'Tempel + Schrein', SPEC('temple').faith === 'temple' &&
      SPEC('shrine').faith === 'shrine' &&
      SPEC('temple').footprint[0] === 6 && SPEC('shrine').footprint[0] === 2,
      'same kit');
    let partBad = 0;
    for (const name of PARTS) {
      if (!META[name] || !SPEC(name) || !SPEC(name).footprint) partBad++;
    }
    check(checks, 'Bauteile vollstaendig', partBad === 0 && PARTS.length === 6,
      PARTS.join(' '));
    let rawBad = 0;
    for (const key of keys) {
      const comp = comps[key].clear;
      const ids = view(comp.name, comp.rot);
      if (ids.length !== comp.width * comp.height) rawBad++;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (id && !META.faces[String(id)]) rawBad++;
        if (id && !comp.meta.faces_px[String(id)]) rawBad++;
      }
    }
    check(checks, 'Rohmasken + IDs', rawBad === 0, rawBad);
    let winBad = 0, winRows = 0, tallCount = 0, gapBad = 0;
    let chapelOpen = 0, parishOpen = 0;
    for (const name of ['church_chapel', 'church_parish', 'church_town',
      'church_cathedral']) {
      const bounds = SPEC(name).storeys;
      const n = bounds.length - 1;
      for (const rot of [0, 90, 180, 270]) {
        const a = META[name][String(rot)].audit;
        if (!((a.window_faces || 0) > 0)) winBad++;
        if ((a.window_gap || 0) <= 0.02) gapBad++;
        if ((a.window_max_z || 0) > bounds[bounds.length - 1] - 0.1) gapBad++;
        if (n === 1) {
          if ((a.window_min_z || 0) < bounds[0] - 0.02 ||
              (a.window_max_z || 0) > bounds[1] + 0.02) winBad++;
        } else if (n === 2) {
          if ((a.window_min_z || 0) < bounds[1] - 0.02) winBad++;
          if ((a.window_max_z || 0) > bounds[2] + 0.02) winBad++;
        } else {
          const lo = bounds[n - 2], mid = bounds[n - 1], hi = bounds[n];
          if ((a.window_min_z || 0) < lo - 0.02) winBad++;
          if ((a.window_max_z || 0) > hi + 0.02) winBad++;
          if (!((a.window_min_z || 0) < mid &&
                (a.window_max_z || 0) > mid)) winBad++;
          tallCount++;
        }
        if (name === 'church_chapel' && rot === 0) {
          chapelOpen = a.window_openings || 0;
        }
        if (name === 'church_parish' && rot === 0) {
          parishOpen = a.window_openings || 0;
        }
        winRows++;
      }
    }
    check(checks, 'Fenster je Geschoss', winBad === 0 && winRows > 0 &&
      tallCount > 0, 'bad ' + winBad + ' rows ' + winRows +
      ' tall ' + tallCount);
    check(checks, 'Fenster ohne Streben', gapBad === 0 && winBad === 0,
      'bad ' + gapBad);
    check(checks, 'Pfarrkirche mehr Fenster',
      parishOpen > chapelOpen && parishOpen >= 10,
      'parish ' + parishOpen + ' chapel ' + chapelOpen);
    const catSpec = SPEC('church_cathedral');
    const catAudit = META['church_cathedral']['0'].audit;
    const catDoorY = catAudit.door_center_y || 0;
    let towerFrontBad = 0;
    for (const t of catSpec.towers) {
      if (!(t.body >= 19 && t.spire >= 7.5)) towerFrontBad++;
      if (!(t.y - t.size / 2 < catDoorY - 0.2)) towerFrontBad++;
      if (!(t.y - t.size / 2 < (catAudit.rose_y || 0) - 0.2)) towerFrontBad++;
    }
    check(checks, 'Kathedrale 5 Geschosse/Turmfront',
      catSpec.storeys.length - 1 === 5 && catSpec.max_z >= 27.3 &&
      Math.abs((catAudit.rose_y || 0) - catDoorY) < 0.1 &&
      towerFrontBad === 0,
      'storeys ' + (catSpec.storeys.length - 1) +
      ' door ' + catDoorY.toFixed(3) + ' towerBad ' + towerFrontBad);
    let coneBad = 0, coneCount = 0, sliver = 0;
    for (const key of keys) {
      const a = comps[key].clear.meta.audit;
      coneBad += a.cone_bad || 0;
      coneCount += a.cone_count || 0;
      sliver += a.sliver_faces || 0;
    }
    check(checks, 'Kegel-Normale + Sliver', coneBad === 0 && sliver === 0 &&
      coneCount > 0,
      'bad ' + coneBad + ' sliver ' + sliver + ' cones ' + coneCount);
    let wrapBad = 0, wrapCount = 0, uvBad = 0, uvFaces = 0;
    for (const key of keys) {
      const meta = comps[key].clear.meta;
      const a = meta.audit;
      wrapBad += a.cone_wrap_bad || 0;
      wrapCount += a.cone_count || 0;
      const uvs = meta.faces_uv || {};
      for (const id in meta.faces_px) {
        const n = meta.faces_px[id].length;
        if (!uvs[id] || uvs[id].length !== n) uvBad++;
        if (uvs[id]) {
          for (const face of uvs[id]) {
            uvFaces++;
            for (const uv of face) {
              if (!isFinite(uv[0]) || !isFinite(uv[1])) uvBad++;
            }
          }
        }
      }
    }
    check(checks, 'Textur-Umlauf Kegel/Dach', wrapBad === 0 && uvBad === 0 &&
      wrapCount > 0 && uvFaces > 0,
      'wrap ' + wrapBad + ' uv ' + uvBad + ' faces ' + uvFaces);
    let geomBad = 0, roofDown = 0, doorTilt = 0, windowTilt = 0;
    let visRoof = 0, visDoor = 0, visWindow = 0, thrUp = 0;
    let floorVis = 0, doorVis = 0, thrVis = 0, backSolid = 0, uncovered = 0;
    for (const key of keys) {
      const a = comps[key].clear.meta.audit;
      geomBad += a.normal_mismatch || 0;
      roofDown += a.roof_down || 0;
      doorTilt += a.door_tilt || 0;
      windowTilt += a.window_tilt || 0;
      visRoof += a.visible_roof_bad || 0;
      visDoor += a.visible_door_bad || 0;
      visWindow += a.visible_window_bad || 0;
      thrUp += a.threshold_up || 0;
      floorVis += a.floor_visible || 0;
      doorVis += a.door_visible || 0;
      thrVis += a.threshold_visible || 0;
      backSolid += a.visible_backface_solid || 0;
      uncovered += comps[key].clear.metrics.uncovered || 0;
    }
    check(checks, 'Normalen aus Geometrie', geomBad === 0, geomBad);
    check(checks, 'Boden/Dach/Tuer/Fenster', roofDown === 0 && doorTilt === 0 &&
      windowTilt === 0 && visRoof === 0 && visDoor === 0 && visWindow === 0 &&
      thrUp > 0 && floorVis > 0 && doorVis > 0 && thrVis > 0,
      'roof ' + roofDown + ' door ' + doorTilt + ' win ' + windowTilt +
      ' thr ' + thrUp + ' floor ' + floorVis + ' dvis ' + doorVis +
      ' tvis ' + thrVis);
    let apseBad = 0, apseFaces = 0, apseEdge = 0;
    for (const name of ['church_chapel', 'church_parish', 'church_town',
      'church_cathedral']) {
      const spec = SPEC(name);
      for (const rot of [0, 90, 180, 270]) {
        const a = comps[name + ':' + rot].clear.meta.audit;
        apseFaces += a.apse_faces || 0;
        apseBad += a.apse_bad || 0;
        if ((a.apse_faces || 0) === 0) apseBad++;
        if ((a.apse_max_y || 0) < spec.footprint[1] / 2 - 0.1) apseEdge++;
      }
    }
    for (const rot of [0, 90, 180, 270]) {
      const a = comps['apse:' + rot].clear.meta.audit;
      apseFaces += a.apse_faces || 0;
      apseBad += a.apse_bad || 0;
    }
    check(checks, 'Apsis aussen + eigenes Dach', apseBad === 0 &&
      apseEdge === 0 && apseFaces > 0,
      'faces ' + apseFaces + ' bad ' + apseBad + ' edge ' + apseEdge);
    check(checks, 'Keine Durchsicht', backSolid === 0 && uncovered === 0,
      'back ' + backSolid + ' uncovered ' + uncovered);
    const templeDoor = comps['temple:180'].clear.meta.audit.door_center_y;
    let towerRoofBad = 0, towerCrownBad = 0;
    for (const name of ['church_parish', 'church_town', 'church_cathedral',
      'church_monastery']) {
      const spec = SPEC(name);
      for (const rot of [0, 90, 180, 270]) {
        const a = comps[name + ':' + rot].clear.meta.audit;
        if ((a.crown_faces || 0) === 0) towerCrownBad++;
        for (const t of spec.towers) {
          if (!(t.spire > 0)) continue;
          if ((a.spire_min_x || 0) > t.x - t.size / 2 + 0.03) towerRoofBad++;
          if ((a.spire_max_x || 0) < t.x + t.size / 2 - 0.03) towerRoofBad++;
          if ((a.spire_min_y || 0) > t.y - t.size / 2 + 0.03) towerRoofBad++;
          if ((a.spire_max_y || 0) < t.y + t.size / 2 - 0.03) towerRoofBad++;
        }
      }
    }
    for (const rot of [0, 90, 180, 270]) {
      const a = comps['tower:' + rot].clear.meta.audit;
      if ((a.crown_faces || 0) === 0) towerCrownBad++;
      const s = comps['spire:' + rot].clear.meta.audit;
      if ((s.crown_faces || 0) === 0) towerCrownBad++;
      if ((s.spire_min_x || 0) > -1.45) towerRoofBad++;
      if ((s.spire_max_x || 0) < 1.45) towerRoofBad++;
      if ((s.spire_min_y || 0) > -1.45) towerRoofBad++;
      if ((s.spire_max_y || 0) < 1.45) towerRoofBad++;
    }
    check(checks, 'Tempel-Tuer an Cella', Math.abs(templeDoor + 3.0) < 0.08,
      'door center y ' + templeDoor.toFixed(3));
    check(checks, 'Turm-Dach/Parapet', towerRoofBad === 0 &&
      towerCrownBad === 0,
      'roof ' + towerRoofBad + ' crown ' + towerCrownBad);
    const passed = checks.filter((c) => c.ok).length;
    const ok = passed === checks.length;
    const box = $('selftest');
    if (box) {
      box.className = ok ? 'ok' : 'bad';
      const lines = checks.map((c) =>
        (c.ok ? '[ok] ' : '[!!] ') + c.name + (c.detail ? ' · ' + c.detail : ''));
      box.textContent = (ok ? 'CHURCH_ISO_OK ' : 'CHURCH_ISO_BAD ') +
        passed + '/' + checks.length + '\n' + lines.join('\n');
      box.setAttribute('data-ok', ok ? '1' : '0');
    }
    window.HK_CHURCH_SELFTEST = { ok: ok, passed: passed, total: checks.length, checks: checks };
    return ok;
  }
  function SPEC(name) {
    return META[name]['0'].spec;
  }
  function statsText(comp) {
    const m = comp.metrics, spec = comp.meta.spec;
    const sun = sunFor(state.time, state.doy);
    const phase = sun.twi > 0.9 ? 'Tag' :
      (sun.twi < 0.1 ? 'Nacht' : 'Daemmerung');
    const parts = [NAMES[comp.name] + ' · ' + KINDS[comp.name],
      'Rotation ' + comp.rot + '°',
      'Zeit ' + state.time.toFixed(2) + ' h · ' + phase +
        ' · Fenster ' + (windowFactor(state.time, state.doy) * 100).toFixed(0) + ' %',
      'Footprint ' + spec.footprint[0] + ' × ' + spec.footprint[1] + ' m',
      'Hoehe ' + spec.max_z.toFixed(2) + ' m',
      'Maske ' + m.masked + ' px · Deckung ' + (m.coverage * 100).toFixed(1) + ' %',
      'IDs ' + Object.keys(m.faces).sort((a, b) => a - b)
        .map((id) => id + '·' + (comp.meta.faces[id] || '')).join(' '),
      'Norm-Audit mismatch ' + (comp.meta.audit.normal_mismatch || 0) +
        ' · Durchsicht ' + (comp.meta.audit.visible_backface_solid || 0) +
        ' · Apsis ' + (comp.meta.audit.apse_faces || 0),
      'Schnee ' + (m.snowOn ? m.snowSet + ' px' : 'aus'),
      'Normal-View ' + (state.normal ? 'an' : 'aus'),
      'Hash ' + m.hash];
    if (spec.towers && spec.towers.length) {
      parts.push('Tuerme ' + spec.towers.length + ' · Spitzen ' +
        spec.towers.filter((t) => t.spire > 0).length);
    }
    return parts.join('\n');
  }
  function card(title, subtitle, canvas, cls) {
    const box = document.createElement('div');
    box.className = 'card' + (cls ? ' ' + cls : '');
    const h = document.createElement('h2');
    h.textContent = title;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = subtitle;
    box.appendChild(h);
    box.appendChild(meta);
    box.appendChild(canvas);
    return box;
  }
  function renderShot() {
    const grid = $('grid');
    grid.className = 'shotgrid';
    grid.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'shothead';
    wrap.innerHTML = '<h1>CHURCH <span>ISO</span></h1><div class="sub">' +
      NAMES[state.building] + ' · ' + KINDS[state.building] +
      (state.snow ? ' · Schnee' : '') + ' · 4 Rotationen</div>';
    grid.appendChild(wrap);
    const heroComp = paintAsset(state.building, state.rot,
      { snow: state.snow, seed: state.seed });
    const hero = spriteCanvas(heroComp, state.zoom, state.masks, state.normal);
    hero.className = 'herocanvas';
    grid.appendChild(card(NAMES[state.building] + ' · ' + state.rot + '°',
      KINDS[state.building] + (state.snow ? ' · Schnee' : '') +
      ' · ' + heroComp.meta.spec.max_z.toFixed(2) + ' m',
      hero, 'herocard'));
    const strip = document.createElement('div');
    strip.className = 'strip';
    for (const rot of [0, 90, 180, 270]) {
      const comp = paintAsset(state.building, rot,
        { snow: state.snow, seed: state.seed });
      const c = spriteCanvas(comp, 1, state.masks, state.normal);
      c.className = 'stripcanvas';
      strip.appendChild(card(NAMES[state.building], rot + '°', c, 'stripcard'));
    }
    grid.appendChild(strip);
  }
  function renderLab() {
    const grid = $('grid');
    grid.className = '';
    grid.innerHTML = '';
    const focusComp = paintAsset(state.building, state.rot,
      { snow: state.snow, seed: state.seed });
    const focus = spriteCanvas(focusComp, state.zoom, state.masks, state.normal);
    focus.className = 'focuscanvas';
    const focusWrap = document.createElement('div');
    focusWrap.className = 'focuswrap';
    focusWrap.appendChild(focus);
    grid.appendChild(card(NAMES[state.building] + ' · ' + state.rot + '°',
      KINDS[state.building] + ' · ' + focusComp.width + '×' + focusComp.height +
      ' px · ' + (state.masks ? 'Masken' : 'Index-Painter'),
      focusWrap, 'focuscard'));
    const row = document.createElement('div');
    row.className = 'rotrow';
    for (const rot of [0, 90, 180, 270]) {
      const comp = paintAsset(state.building, rot,
        { snow: state.snow, seed: state.seed });
      const c = spriteCanvas(comp, 1, state.masks, state.normal);
      c.className = 'rotcanvas';
      row.appendChild(card(NAMES[state.building], rot + '°', c, 'rotcard'));
    }
    grid.appendChild(row);
    const stats = $('stats');
    if (stats) stats.textContent = statsText(focusComp);
  }
  function render() {
    if (shot) renderShot();
    else renderLab();
  }
  function bind() {
    const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
    on('building', 'change', (e) => { state.building = e.target.value; render(); });
    on('rotation', 'change', (e) => { state.rot = parseInt(e.target.value, 10); render(); });
    on('palette', 'change', (e) => { state.palette = e.target.value; render(); });
    on('seed', 'input', (e) => {
      const v = parseInt(e.target.value, 10);
      state.seed = isNaN(v) ? 1 : v;
      render();
    });
    on('snow', 'change', (e) => { state.snow = e.target.checked; render(); });
    on('time', 'input', (e) => {
      state.time = parseFloat(e.target.value);
      const out = $('timeOut');
      if (out) out.textContent = state.time.toFixed(2) + ' h';
      render();
    });
    on('doy', 'input', (e) => {
      state.doy = parseInt(e.target.value, 10);
      const out = $('doyOut');
      if (out) out.textContent = String(state.doy);
      render();
    });
    on('normal', 'change', (e) => { state.normal = e.target.checked; render(); });
    on('zoom', 'change', (e) => { state.zoom = parseInt(e.target.value, 10); render(); });
    on('masks', 'change', (e) => { state.masks = e.target.checked; render(); });
    on('rebuild', 'click', render);
  }
  function init() {
    if (!window.HK_CHURCH_ISO) {
      document.body.innerHTML = '<pre>church_iso_data.js fehlt</pre>';
      return;
    }
    if (shot) document.body.classList.add('shot');
    const sel = $('building');
    if (sel) {
      const g1 = document.createElement('optgroup');
      g1.label = 'Bauwerke';
      for (const name of BUILDINGS) {
        const o = document.createElement('option');
        o.value = name;
        o.textContent = NAMES[name] + ' · ' + KINDS[name];
        g1.appendChild(o);
      }
      const g2 = document.createElement('optgroup');
      g2.label = 'Gemeinsame Bauteile';
      for (const name of PARTS) {
        const o = document.createElement('option');
        o.value = name;
        o.textContent = NAMES[name] + ' · ' + KINDS[name];
        g2.appendChild(o);
      }
      sel.appendChild(g1);
      sel.appendChild(g2);
      sel.value = state.building;
    }
    const pal = $('palette');
    if (pal) {
      for (const p of PALETTES) {
        const o = document.createElement('option');
        o.value = p.id;
        o.textContent = p.id + ' · ' + p.name;
        pal.appendChild(o);
      }
      pal.value = state.palette;
    }
    const rot = $('rotation');
    if (rot) rot.value = String(state.rot);
    const seed = $('seed');
    if (seed) seed.value = String(state.seed);
    const snow = $('snow');
    if (snow) snow.checked = state.snow;
    const time = $('time');
    if (time) time.value = String(state.time);
    const doy = $('doy');
    if (doy) doy.value = String(state.doy);
    const normal = $('normal');
    if (normal) normal.checked = state.normal;
    const timeOut = $('timeOut');
    if (timeOut) timeOut.textContent = state.time.toFixed(2) + ' h';
    const doyOut = $('doyOut');
    if (doyOut) doyOut.textContent = String(state.doy);
    const zoom = $('zoom');
    if (zoom) zoom.value = String(state.zoom);
    const masks = $('masks');
    if (masks) masks.checked = state.masks;
    bind();
    render();
    if (state.selftest) selftest();
  }
  window.HK_CHURCH = { paintAsset: paintAsset, state: state, selftest: selftest, viewIds: view, buffers: buffers };
  if (!window.HK_VIEWER) init();
})();
