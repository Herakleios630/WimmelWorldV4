(function () {
  'use strict';
  const T = (window.HK_TOWN = window.HK_TOWN || {});
  const BAND_DEFS = [
    ['outline', 1, 7], ['wood', 8, 8], ['stone', 16, 8], ['metal', 24, 8],
    ['facade', 32, 8], ['roof', 40, 8], ['straw', 48, 8],
    ['glass', 56, 8], ['cloth', 64, 8], ['water', 72, 8],
    ['earth', 80, 8], ['beam', 88, 8], ['sign', 96, 8],
    ['clock', 104, 8], ['timber', 112, 8], ['shadow', 120, 8]
  ];
  const BANDS = {};
  for (const d of BAND_DEFS) {
    BANDS[d[0]] = { id: d[0], start: d[1], count: d[2], end: d[1] + d[2] - 1 };
  }
  const C = {};
  for (const k of Object.keys(BANDS)) C[k] = BANDS[k].start;
  const FACTORS = [0.45, 0.60, 0.75, 0.88, 1.00, 1.10, 1.20, 1.32];
  const KEYS = ['wood', 'stone', 'facade', 'roof', 'metal', 'glass', 'cloth',
    'straw', 'earth', 'beam', 'outline', 'sign', 'clock', 'water', 'timber',
    'shadow'];
  const PALETTES = [
    ['p01', 'Markt Ocker', '#8a5a34', '#8f8b80', '#e8dcc0', '#a8532e', '#5a5f66', '#8fb6cc', '#b8452f', '#d7a23a', '#8a6b45', '#5f3d22', '#2a2118', '#c9a227', '#e8e0c8', '#3f6f7d', '#6b4428', '#2b241c'],
    ['p02', 'Stadt Schiefer', '#6f4a2e', '#84837d', '#e6dcc6', '#4d5f78', '#4a4f58', '#9fc3d4', '#8c3b2f', '#d7a23a', '#7f6344', '#4a2f1c', '#241d16', '#c9a227', '#e8e0c8', '#3b6674', '#5c3c24', '#211d18'],
    ['p03', 'Burg Rot', '#74472b', '#9c9487', '#d8c9a8', '#a24a2f', '#565a60', '#93b9c9', '#a33b2e', '#d7a23a', '#86683f', '#56351f', '#261f18', '#d8b442', '#f0e6c8', '#466d78', '#654228', '#241c16'],
    ['p04', 'Hafen Blau', '#845a35', '#8d8b84', '#e8e3d4', '#3f6f7d', '#4b5560', '#a8cbd6', '#b04a36', '#d7a23a', '#856646', '#5a3a22', '#252019', '#c9a227', '#e8e0c8', '#336b7a', '#6a472c', '#24201a'],
    ['p05', 'Wald Gruen', '#7a4f2c', '#7d786b', '#ddcfae', '#5c7a46', '#4f5450', '#88b0b0', '#a6472f', '#d7a23a', '#77603e', '#4d301b', '#211c15', '#c9a227', '#e8e0c8', '#3f6f67', '#5f4226', '#221c16'],
    ['p06', 'Rats Gold', '#7e5230', '#90897d', '#e3d4b5', '#74405f', '#54505a', '#9db9cc', '#c9a227', '#d7a23a', '#83643f', '#583720', '#251d17', '#d8b442', '#f2e8c8', '#426c7b', '#603f26', '#241d17'],
    ['p07', 'Stein Grau', '#6b4a2f', '#788079', '#d9d2bd', '#56636f', '#4b5358', '#8fc0c8', '#a74f38', '#d7a23a', '#7a6547', '#4a3320', '#201d18', '#c9a227', '#e8e0c8', '#3a6670', '#5b4028', '#211d18'],
    ['p08', 'Abend Indigo', '#5a4630', '#7a7880', '#cfc8b8', '#3c4568', '#474c58', '#87aebe', '#8c3d3a', '#d7a23a', '#6e5b43', '#41311f', '#1c1a18', '#c9a227', '#e8e0c8', '#3a5f74', '#4e3824', '#1d1a18']
  ].map(d => {
    const p = { id: d[0], name: d[1] };
    for (let i = 0; i < KEYS.length; i++) p[KEYS[i]] = d[i + 2];
    return p;
  });
  const BY_ID = {};
  for (const p of PALETTES) BY_ID[p.id] = p;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hexToRgb(hex) {
    const s = String(hex).replace('#', '').trim();
    const n = parseInt(s.length === 3 ? s.replace(/./g, '$&$&') : s, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(c) {
    return '#' + c.map(v => clamp(Math.round(v), 0, 255)
      .toString(16).padStart(2, '0')).join('');
  }
  function ramp(base, count) {
    const rgb = hexToRgb(base);
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(rgbToHex(rgb.map(v => clamp(v * FACTORS[i], 0, 255))));
    }
    return out;
  }
  function buildLUT(pal) {
    const lut = new Uint8Array(256 * 4);
    for (const k of Object.keys(BANDS)) {
      const band = BANDS[k];
      const colors = ramp(pal[k] || pal.facade || '#808080', band.count);
      for (let i = 0; i < band.count; i++) {
        const c = hexToRgb(colors[i] || pal.facade);
        const p = (band.start + i) * 4;
        lut[p] = c[0]; lut[p + 1] = c[1]; lut[p + 2] = c[2];
        lut[p + 3] = 255;
      }
    }
    return lut;
  }
  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i) & 255;
      h = Math.imul(h, 16777619);
      h ^= (str.charCodeAt(i) >> 8) & 255;
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function hashBytes(bytes) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  class IB {
    constructor(w, h) {
      this.w = w | 0; this.h = h | 0;
      this.data = new Uint8Array(this.w * this.h);
    }
    histogram() {
      const hist = new Uint32Array(256);
      for (let i = 0; i < this.data.length; i++) hist[this.data[i]]++;
      return hist;
    }
    toIndexRGBA() {
      const out = new Uint8ClampedArray(this.w * this.h * 4);
      for (let i = 0; i < this.data.length; i++) {
        const v = this.data[i];
        if (!v) continue;
        const q = i * 4;
        out[q] = v; out[q + 3] = 255;
      }
      return out;
    }
  }
  function bandsUsed(hist) {
    const out = [];
    for (const k of Object.keys(BANDS)) {
      const b = BANDS[k];
      let n = 0;
      for (let i = b.start; i <= b.end; i++) n += hist[i] || 0;
      if (n) out.push({ id: k, count: n });
    }
    return out;
  }

  function data() { return window.HK_TOWN_ISO || {}; }
  function assets() {
    return Object.keys((data().meta || {}).assets || {});
  }
  function info(asset) {
    return ((data().meta || {}).assets || {})[String(asset)] || null;
  }
  function viewMeta(asset, rot) {
    const i = info(asset);
    return i ? (i.views || {})[String(rot)] || null : null;
  }
  const cache = {};
  function viewIds(asset, rot) {
    const key = String(asset) + ':' + String(rot);
    if (cache[key]) return cache[key];
    const group = (data().views || {})[String(asset)] || {};
    const b64 = group[String(rot)];
    if (!b64) throw new Error('town view missing: ' + key);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const m = viewMeta(asset, rot);
    if (!m || out.length !== m.size[0] * m.size[1]) {
      throw new Error('town view size: ' + key);
    }
    cache[key] = out;
    return out;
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
  function quadDepth(poly, vd, x, y) {
    const A = poly[0], B = poly[1], D = poly[3] || poly[2];
    const ax = B[0] - A[0], ay = B[1] - A[1];
    const bx = D[0] - A[0], by = D[1] - A[1];
    const det = ax * by - ay * bx;
    if (!det) return null;
    const dx = x - A[0], dy = y - A[1];
    const u = clamp((dx * by - dy * bx) / det, 0, 1);
    const v = clamp((dy * ax - dx * ay) / det, 0, 1);
    const top = vd[0] + (vd[1] - vd[0]) * u;
    const bot = vd[3] + (vd[2] - vd[3]) * u;
    return top + (bot - top) * v;
  }
  function triDepth(poly, vd, x, y) {
    const A = poly[0], B = poly[1], Cv = poly[2];
    const det = (B[1] - Cv[1]) * (A[0] - Cv[0]) +
      (Cv[0] - B[0]) * (A[1] - Cv[1]);
    if (!det) return null;
    const l1 = ((B[1] - Cv[1]) * (x - Cv[0]) +
      (Cv[0] - B[0]) * (y - Cv[1])) / det;
    const l2 = ((Cv[1] - A[1]) * (x - Cv[0]) +
      (A[0] - Cv[0]) * (y - Cv[1])) / det;
    const l3 = 1 - l1 - l2;
    return l1 * vd[0] + l2 * vd[1] + l3 * vd[2];
  }
  function interpNormal(poly, vn, x, y) {
    if (!vn) return null;
    let w;
    if (poly.length >= 4) {
      const uv = quadUV(poly, x, y);
      if (!uv) return null;
      const u = uv.u, v = uv.v;
      const a = vn[0], b = vn[1], c = vn[2], d = vn[3] || vn[2];
      const tx = a[0] + (b[0] - a[0]) * u;
      const ty = a[1] + (b[1] - a[1]) * u;
      const tz = a[2] + (b[2] - a[2]) * u;
      const bx = d[0] + (c[0] - d[0]) * u;
      const by = d[1] + (c[1] - d[1]) * u;
      const bz = d[2] + (c[2] - d[2]) * u;
      w = [tx + (bx - tx) * v, ty + (by - ty) * v, tz + (bz - tz) * v];
    } else {
      const A = poly[0], B = poly[1], Cv = poly[2];
      const det = (B[1] - Cv[1]) * (A[0] - Cv[0]) +
        (Cv[0] - B[0]) * (A[1] - Cv[1]);
      if (!det) return null;
      const l1 = ((B[1] - Cv[1]) * (x - Cv[0]) +
        (Cv[0] - B[0]) * (y - Cv[1])) / det;
      const l2 = ((Cv[1] - A[1]) * (x - Cv[0]) +
        (A[0] - Cv[0]) * (y - Cv[1])) / det;
      const l3 = 1 - l1 - l2;
      w = [vn[0][0] * l1 + vn[1][0] * l2 + vn[2][0] * l3,
        vn[0][1] * l1 + vn[1][1] * l2 + vn[2][1] * l3,
        vn[0][2] * l1 + vn[1][2] * l2 + vn[2][2] * l3];
    }
    const ln = Math.hypot(w[0], w[1], w[2]) || 1;
    return [w[0] / ln, w[1] / ln, w[2] / ln];
  }
  function pickPoly(polys, depths, fid, x, y, vdepths) {
    const list = (polys || {})[String(fid)];
    if (!list) return null;
    const dl = (depths || {})[String(fid)] || [];
    const vl = (vdepths || {})[String(fid)] || [];
    let best = null, bestD = -Infinity;
    for (let i = 0; i < list.length; i++) {
      if (!pointInPoly(list[i], x, y)) continue;
      let d = dl[i] == null ? 0 : dl[i];
      if (vl[i]) {
        const pd = list[i].length >= 4
          ? quadDepth(list[i], vl[i], x, y)
          : triDepth(list[i], vl[i], x, y);
        if (pd != null) d = pd;
      }
      if (d > bestD) { bestD = d; best = { poly: list[i], index: i }; }
    }
    return best;
  }
  function quadUV(poly, x, y) {
    const A = poly[0], B = poly[1], D = poly[3] || poly[2];
    const ax = B[0] - A[0], ay = B[1] - A[1];
    const bx = D[0] - A[0], by = D[1] - A[1];
    const det = ax * by - ay * bx;
    if (!det) return null;
    const dx = x - A[0], dy = y - A[1];
    const u = (dx * by - dy * bx) / det;
    const v = (dy * ax - dx * ay) / det;
    if (u < -0.03 || u > 1.03 || v < -0.03 || v > 1.03) return null;
    return { u: clamp(u, 0, 1), v: clamp(v, 0, 1),
      w: Math.hypot(ax, ay), h: Math.hypot(bx, by) };
  }
  function triUV(poly, x, y) {
    const A = poly[0], B = poly[1], Cv = poly[2];
    const det = (B[1] - Cv[1]) * (A[0] - Cv[0]) +
      (Cv[0] - B[0]) * (A[1] - Cv[1]);
    if (!det) return null;
    const l1 = ((B[1] - Cv[1]) * (x - Cv[0]) +
      (Cv[0] - B[0]) * (y - Cv[1])) / det;
    const l2 = ((Cv[1] - A[1]) * (x - Cv[0]) +
      (A[0] - Cv[0]) * (y - Cv[1])) / det;
    const l3 = 1 - l1 - l2;
    if (l1 < -0.03 || l2 < -0.03 || l3 < -0.03) return null;
    const base = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const area2 = Math.abs((B[0] - A[0]) * (Cv[1] - A[1]) -
      (B[1] - A[1]) * (Cv[0] - A[0]));
    const h = area2 / Math.max(1, base);
    const along = (l1 + l2) > 1e-6 ? l2 / (l1 + l2) : 0.5;
    return { u: along, v: l3, w: base, h: h };
  }
  function polyUV(poly, x, y) {
    return poly.length >= 4 ? quadUV(poly, x, y) : triUV(poly, x, y);
  }

  function stoneIndex(px, py, w, h) {
    let v = C.stone + 3;
    if (py % 4 === 0) v = C.stone + 1;
    else if (py % 4 === 3) v = C.stone + 5;
    const row = Math.floor(py / 4);
    if ((px + (row % 2) * 5) % 9 === 0) v = C.stone + 2;
    if (px < 2 || px > w - 3) v = C.stone + 1;
    if (py > h - 3) v = C.stone + 2;
    if ((px * 13 + py * 29) % 47 === 0) v = C.stone + 6;
    return v;
  }
  function woodIndex(px, py, w, h) {
    let v = C.wood + 3;
    if (px % 5 === 0) v = C.wood + 1;
    else if (px % 5 === 4) v = C.wood + 5;
    if (py % 9 === 0) v = C.wood + 2;
    if (px < 1 || px > w - 2) v = C.beam + 2;
    if (py > h - 2) v = C.beam + 3;
    return v;
  }
  function timberIndex(px, py, w, h) {
    let v = C.timber + 3;
    if (py % 4 === 0) v = C.timber + 5;
    else if (py % 4 === 3) v = C.timber + 1;
    if (px % 12 === 0) v = C.beam + 2;
    if (px < 1 || px > w - 2) v = C.beam + 3;
    return v;
  }
  function fachwerkIndex(px, py, w, h) {
    let v = C.facade + 3;
    if (py % 6 === 0) v = C.facade + 2;
    if (py < 2 || py > h - 3) v = C.beam + 3;
    if (Math.abs(py - h * 0.5) < 1.5) v = C.beam + 3;
    if (px < 2 || px > w - 3) v = C.beam + 3;
    if (Math.abs(px - w * 0.5) < 1) v = C.beam + 2;
    if (py > h * 0.45 &&
        Math.abs((px - w * 0.18) - (py - h * 0.86)) < 1.3) {
      v = C.beam + 2;
    }
    if (py > h * 0.45 &&
        Math.abs(((w - px) - w * 0.18) - (py - h * 0.86)) < 1.3) {
      v = C.beam + 2;
    }
    return v;
  }
  function roofIndex(s, t, w, h, role, seed) {
    const round = role.indexOf('cone') >= 0 || role.indexOf('round') >= 0 ||
      role.indexOf('torus') >= 0;
    const lvl = 2 + ((Math.imul(seed + 3, 2654435761) >>> 8) & 3);
    if (role.indexOf('ridge') === 0) {
      return C.roof + (t < 1.5 ? 5 : 4);
    }
    if (role.indexOf('eave') === 0) {
      if (t > h - 3) return C.roof + 1;
      if (t < 2) return C.roof + 5;
      return C.roof + 2 + (Math.floor(s / 3) % 2);
    }
    const row = Math.floor(t / 3);
    const off = (row % 2) * 3;
    let v = C.roof + lvl;
    if (t % 3 === 0) v = C.roof + Math.max(1, lvl - 1);
    if ((Math.floor((s + off) / 4)) % 3 === 0) v = C.roof + Math.min(7, lvl + 1);
    if (row % 5 === 0) v = C.roof + Math.max(1, lvl - 2);
    if (t < 1) v = C.roof + 5;
    if (!round) {
      if (s < 1.5 || s > w - 2.5) v = C.roof + (t < 2 ? 5 : 0);
      else if (s < 3 || s > w - 4) v = C.roof + 1;
    }
    if ((Math.floor(s) * 7 + Math.floor(t) * 11 + seed) % 29 === 0) {
      v = C.roof + 6;
    }
    return v;
  }
  function beamIndex(pick, x, y) {
    const uv = pick ? polyUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.beam + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    let v = C.beam + 3;
    if (t % 4 === 0) v = C.beam + 1;
    if (s < 1 || s > uv.w - 2) v = C.wood + 2;
    return v;
  }
  function metalIndex(s, t, w, h) {
    let v = C.metal + 3;
    if (t < 1 || t > h - 2) v = C.metal + 5;
    if (Math.floor(s / 3) % 2 === 0) v = C.metal + 2;
    if (s < 1 || s > w - 2) v = C.metal + 1;
    return v;
  }
  function groundIndex(x, y) {
    const px = Math.floor(x), py = Math.floor(y);
    let v = C.earth + 3;
    if ((px + py * 3) % 13 === 0) v = C.earth + 1;
    if ((px * 7 + py * 11) % 19 === 0) v = C.earth + 5;
    if ((Math.floor(px / 8) + Math.floor(py / 5)) % 2 === 0) {
      v = C.earth + 4;
    }
    if (px % 8 === 0 || py % 5 === 0) v = C.stone + 1;
    return v;
  }
  function windowIndex(px, py, wx, wy, ww, wh) {
    if (px < wx - 2 || px > wx + ww + 1 ||
        py < wy - 2 || py > wy + wh + 3) return -1;
    if (py > wy + wh + 1) {
      return px >= wx - 1 && px <= wx + ww ? C.shadow + 1 : -1;
    }
    if (py === wy + wh + 1) {
      return px >= wx - 2 && px <= wx + ww + 1 ? C.stone + 2 : -1;
    }
    if (py === wy + wh) {
      return px >= wx - 1 && px <= wx + ww ? C.stone + 5 : -1;
    }
    if (px >= wx && px <= wx + ww - 1 && py >= wy && py <= wy + wh - 1) {
      if (px === wx || px === wx + ww - 1 ||
          py === wy || py === wy + wh - 1) return C.wood + 1;
      let v = C.glass + 3;
      const h = (px * 17 + py * 29 + wx * 13 + wy * 7) & 255;
      if (px === wx + Math.floor(ww / 2) ||
          py === wy + Math.floor(wh / 2)) v = C.beam + 2;
      else if (py === wy + 1 || px === wx + 1) v = C.glass + 5;
      else if (py === wy + wh - 2 || px === wx + ww - 2) v = C.glass + 1;
      else if (h % 7 === 0) v = C.glass + 5;
      else if (h % 13 === 0) v = C.glass + 1;
      return v;
    }
    if (py === wy - 1) {
      return px >= wx - 1 && px <= wx + ww ? C.stone + 5 : -1;
    }
    if (py === wy - 2) {
      return px >= wx - 1 && px <= wx + ww ? C.stone + 1 : -1;
    }
    if (px === wx - 1 || px === wx + ww) return C.stone + 1;
    return -1;
  }
  function hayIndex(pick, x, y) {
    const uv = pick ? polyUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.straw + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    let v = C.straw + 3;
    if ((Math.floor(s / 2) + Math.floor(t / 2)) % 3 === 0) v = C.straw + 5;
    if ((Math.floor(s) * 7 + Math.floor(t) * 13) % 11 === 0) {
      v = C.straw + 6;
    }
    if (t > uv.h * 0.65) v = C.straw + 4;
    return v;
  }
  function doorIndex(pick, x, y) {
    const uv = pick ? polyUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.wood + 1;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    if (s < 1 || s > w - 2 || t < 1 || t > h - 2) return C.stone + 1;
    let v = C.wood + 3;
    if (Math.floor(s / 3) % 2 === 0) v = C.wood + 1;
    if (Math.abs(s - w / 2) < 1) v = C.beam + 2;
    if (t > h - 2) v = C.beam + 3;
    if (s > w * 0.74 && t > h * 0.44 && t < h * 0.54) {
      v = C.metal + 5;
    }
    return v;
  }
  function gateIndex(pick, x, y) {
    const uv = pick ? polyUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.wood + 1;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    let v = Math.floor(s / 4) % 2 === 0 ? C.wood + 3 : C.wood + 1;
    const d1 = Math.abs((s - w * 0.12) - (t - h * 0.88));
    const d2 = Math.abs(((w - s) - w * 0.12) - (t - h * 0.88));
    if (d1 < 1.5 || d2 < 1.5) v = C.beam + 1;
    if (s < 2 || s > w - 3) v = C.beam + 2;
    if (t > h - 3) v = C.beam + 2;
    if (t < 1) v = C.stone + 2;
    if (t > h * 0.20 && t < h * 0.27 && s < w * 0.18) v = C.metal + 3;
    if (t > h * 0.70 && t < h * 0.77 && s < w * 0.18) v = C.metal + 3;
    return v;
  }
  function signIndex(pick, x, y) {
    const uv = pick ? polyUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.sign + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    let v = C.sign + 4;
    if (s < 1 || s > w - 2 || t < 1 || t > h - 2) v = C.beam + 3;
    const dx = Math.abs(s - w * 0.5), dy = Math.abs(t - h * 0.5);
    if (dx + dy < Math.min(w, h) * 0.28) v = C.cloth + 5;
    if (Math.abs(dx - dy) < 0.8 && dx < Math.min(w, h) * 0.36) {
      v = C.clock + 5;
    }
    if (t > h * 0.72 && t < h * 0.80) v = C.clock + 4;
    return v;
  }
  function clockIndex(pick, x, y) {
    const uv = pick ? polyUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.clock + 4;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    const u = s / w - 0.5, v = t / h - 0.5;
    const r = Math.hypot(u, v);
    if (r > 0.47) return C.metal + 2;
    if (r > 0.39) return C.metal + 5;
    let out = C.clock + 5;
    if (r < 0.32 && (Math.floor(s) + Math.floor(t)) % 5 === 0) {
      out = C.clock + 4;
    }
    const ang = Math.atan2(v, u);
    const tick = ((ang + Math.PI) / (Math.PI * 2)) * 12;
    if (r > 0.27 && Math.abs(tick - Math.round(tick)) < 0.08) {
      out = C.beam + 2;
    }
    const minute = ang - (-Math.PI * 0.32);
    const hour = ang - (-Math.PI * 0.18);
    if (r < 0.30 && Math.abs(Math.sin(minute)) < 0.07) out = C.beam + 1;
    if (r < 0.20 && Math.abs(Math.sin(hour)) < 0.09) out = C.beam + 1;
    return out;
  }
  function arcadeIndex(s, t, w, h, arc, style) {
    const bays = arc && arc.bays ? arc.bays : 3;
    const bayW = w / bays;
    const local = ((s % bayW) + bayW) % bayW / bayW;
    const edge = local < 0.07 || local > 0.93;
    const arch = h * 0.54 +
      Math.sqrt(Math.max(0, 1 - Math.pow(local * 2 - 1, 2))) * h * 0.30;
    let v;
    if (t < 1.5) {
      v = style === 'timber' ? C.beam + 2 : C.stone + 1;
    } else if (edge || t > arch) {
      v = style === 'timber' ? C.beam + 3 : C.stone + 3;
      if (style !== 'timber' && (Math.floor(t) % 3 === 0)) v = C.stone + 2;
    } else {
      v = C.shadow + ((Math.floor(s) + Math.floor(t)) % 3 === 0 ? 2 : 1);
    }
    if (t > h - 2) v = style === 'timber' ? C.beam + 1 : C.stone + 5;
    return v;
  }
  function clothIndex(s, t, w, h) {
    const stripe = Math.floor(s / 4) % 2 === 0;
    let v = stripe ? C.cloth + 4 : C.facade + 4;
    if (t < 1 || t > h - 2) v = C.cloth + 1;
    if (s < 1 || s > w - 2) v = C.cloth + 2;
    return v;
  }
  function stairIndex(s, t, w, h) {
    let v = C.stone + 3;
    if (Math.floor(t / 2) % 2 === 0) v = C.stone + 4;
    if (t < 1 || t > h - 2) v = C.stone + 1;
    return v;
  }
  function wheelIndex(pick, x, y) {
    const uv = pick ? polyUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.wood + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    let v = C.wood + 3;
    if (Math.floor(s / 3) % 2 === 0) v = C.wood + 1;
    if (t < 1 || t > uv.h - 2) v = C.metal + 3;
    return v;
  }

  const WIN_W = 12;
  const WIN_H = 8;
  const WALL_SCALE = Math.hypot(16.0, 8.0);
  const VERT_SCALE = 9.0;
  const BUILD_IDS = new Set([1, 2, 3, 4, 21, 22, 37, 40, 41, 43, 45, 46,
    47, 48, 49, 50, 51, 52]);
  function windowPlan(asset, kind, role, sw, seed, row, excl) {
    const rng = mulberry32(hashString(String(seed) + '|' + asset + '|win|' +
      role + '|' + row));
    const edge = Math.min(0.38 * WALL_SCALE, sw * 0.16);
    let lo = edge;
    let hi = sw - edge - WIN_W;
    if (hi < lo) {
      lo = (sw - WIN_W) * 0.5;
      hi = lo;
    }
    if (hi < lo || sw < WIN_W + 2) return [];
    const span = hi - lo;
    const pitch = (1.10 + rng() * 0.30) * WALL_SCALE;
    const count = Math.max(1, Math.min(12, Math.round(span / pitch) + 1));
    const step = count > 1 ? span / (count - 1) : 0;
    const out = [];
    for (let i = 0; i < count; i++) {
      let x = count > 1 ? lo + step * i : (sw - WIN_W) * 0.5;
      x = Math.round(x + (rng() - 0.5) * 1.4);
      x = clamp(x, 1, Math.max(1, sw - WIN_W - 1));
      let blocked = false;
      for (const e of excl) {
        if (x < e[1] && x + WIN_W > e[0]) { blocked = true; break; }
      }
      if (!blocked) out.push(x);
    }
    return out;
  }
  function wallWindowVisible(poly, pi, fid, polys, depths, vdepths, ids, W, H,
    wx, wy, ww, wh, sw, sh) {
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const corner = (sx, sy) => {
      const u = sx / sw, v = sy / sh;
      return [A[0] + u * (Bv[0] - A[0]) + v * (D[0] - A[0]),
        A[1] + u * (Bv[1] - A[1]) + v * (D[1] - A[1])];
    };
    const pts = [corner(wx, wy), corner(wx + ww, wy),
      corner(wx, wy + wh), corner(wx + ww, wy + wh)];
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const pt of pts) {
      x0 = Math.min(x0, pt[0]); x1 = Math.max(x1, pt[0]);
      y0 = Math.min(y0, pt[1]); y1 = Math.max(y1, pt[1]);
    }
    x0 = Math.max(0, Math.floor(x0) - 1);
    x1 = Math.min(W - 1, Math.ceil(x1) + 1);
    y0 = Math.max(0, Math.floor(y0) - 1);
    y1 = Math.min(H - 1, Math.ceil(y1) + 1);
    let expected = 0, visible = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const uv = quadUV(poly, x + 0.5, y + 0.5);
        if (!uv) continue;
        const s = uv.u * sw, t = uv.v * sh;
        if (s < wx - 0.01 || s > wx + ww + 0.01 ||
            t < wy - 0.01 || t > wy + wh + 0.01) continue;
        expected++;
        if (ids[y * W + x] !== fid) continue;
        const pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5, vdepths);
        if (pick && pick.index === pi) visible++;
      }
    }
    return { expected: expected, visible: visible,
      ok: expected >= 10 && visible >= Math.max(10, expected * 0.5) };
  }
  function wallWindowsFor(asset, kind, fid, poly, pi, roles, polys, depths,
    vdepths, ids, W, H, seed, scene) {
    const role = (roles[String(fid)] || [])[pi];
    if (!role || role.indexOf('wall_') !== 0) return [];
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const sw = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
    const sh = Math.hypot(D[0] - A[0], D[1] - A[1]);
    if (sw < WIN_W + 2 || sh < WIN_H + 3) return [];
    const storeys = Math.max(1, Math.min(4, (scene && scene.storeys) || 1));
    const hM = sh / VERT_SCALE;
    const rows = Math.max(1, Math.min(storeys, Math.round(hM / 1.9)));
    const parts = role.split('_');
    const blockName = parts[1] || '';
    const side = ['south', 'north', 'east', 'west'].indexOf(parts[2]) >= 0
      ? parts[2] : null;
    const excl = [];
    if (side && scene) {
      const b = (scene.blocks || []).find(bb => bb.name === blockName);
      if (b) {
        const specs = (scene.doors || []).concat(scene.gates || []);
        for (const d of specs) {
          if (d.block !== blockName || d.side !== side) continue;
          let c;
          if (side === 'south' || side === 'north') {
            c = (d.x - b.bbox[0]) * WALL_SCALE;
          } else if (side === 'east') {
            c = (d.x - b.bbox[1]) * WALL_SCALE;
          } else {
            c = (b.bbox[3] - d.x) * WALL_SCALE;
          }
          const half = d.w * WALL_SCALE * 0.5 + WIN_W * 0.45;
          excl.push([c - half, c + half]);
        }
      }
    }
    const out = [];
    for (let row = 0; row < rows; row++) {
      let wy = Math.round(((row + 0.5) * sh / rows) - WIN_H * 0.5);
      wy = clamp(wy, 2, Math.max(2, sh - WIN_H - 2));
      if (wy + WIN_H > sh - 1) continue;
      const plan = windowPlan(asset, kind, role, sw, seed, row, excl);
      for (const wx of plan) {
        const vis = wallWindowVisible(poly, pi, fid, polys, depths, vdepths,
          ids, W, H, wx, wy, WIN_W, WIN_H, sw, sh);
        if (!vis.ok) continue;
        out.push({ fid: fid, role: role, poly: pi, x: wx, y: wy,
          w: WIN_W, h: WIN_H, row: row, rows: rows, style: 'glass',
          expected: vis.expected, visible: vis.visible });
      }
    }
    return out;
  }
  function pixelHash(px, py, seed) {
    let n = (Math.imul(px, 374761393) + Math.imul(py, 668265263) +
      Math.imul(seed | 0, 2246822519)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    return (n ^ (n >>> 16)) >>> 0;
  }
  function detailWall(v, role, fid, px, py, w, h, storeys, seed) {
    const north = role.indexOf('_north_') >= 0;
    const corner = px < 2 || px > w - 3;
    if (py < 2) {
      v = C.stone + 2;
    } else if (py < 4) {
      v = (Math.floor(px / 4) % 2) ? C.stone + 1 : C.stone + 6;
      if ((px + py * 5) % 9 === 0) v = C.stone + 5;
    }
    if (py < 7) {
      if ((px * 7 + py * 13 + seed) % 11 === 0) v = C.earth + 2;
      const moss = (px * 5 + py * 3 + seed) % 11;
      if (north && moss < 3) v = C.water + 2;
      else if (north && moss < 5) v = C.water + 1;
      else if (moss === 0) v = C.water + 1;
    }
    if (corner && py >= 3 && fid !== 1) {
      if (py % 6 < 4) {
        v = (Math.floor(py / 6) % 2) ? C.stone + 6 : C.stone + 2;
      } else {
        v = C.stone + 1;
      }
    }
    if (storeys > 1 && h / storeys > 12) {
      for (let i = 1; i < storeys; i++) {
        const by = Math.round((h * i) / storeys);
        if (Math.abs(py - by) < 1) {
          v = px % 16 === 8 ? C.metal + 3 : C.stone + 6;
        } else if (py === by - 1 || py === by + 1) {
          v = C.stone + 2;
        }
      }
    }
    if (py > h - 2) {
      v = C.shadow + 1;
    } else if (py > h - 4) {
      v = C.stone + 6;
    } else if (py > h - 5) {
      v = C.stone + 2;
    } else if (py > h - 7 && px % 12 === 6) {
      v = C.stone + 1;
    }
    if (corner && py > 3 && py < h - 3) v = C.shadow + 1;
    const cr = (hashString(role + '|crack|' + seed) >>> 0) % 1000;
    if (cr < 240) {
      const len = 4 + (cr % 9);
      const cx = 3 + (cr % Math.max(1, w - 6));
      const yy = py - 2;
      if (yy >= 0 && yy < len) {
        const jx = (Math.floor((yy * yy + cr) / 3) % 3) - 1;
        if (px === cx + jx || px === cx + jx + 1) v = C.shadow + 1;
      }
    }
    if ((px * 11 + py * 7 + seed) % 131 === 0) v = C.stone + 5;
    return v;
  }
  function wallIndex(kind, fid, role, s, t, w, h, wins, seed, storeys) {
    const px = Math.floor(s), py = Math.floor(t);
    let v;
    if (fid === 3) {
      v = stoneIndex(px, py, w, h);
    } else if (fid === 2) {
      v = fachwerkIndex(px, py, w, h);
    } else {
      v = woodIndex(px, py, w, h);
    }
    if (role.indexOf('gable') >= 0 && py < 3) v = C.beam + 3;
    v = detailWall(v, role, fid, px, py, w, h, storeys || 1, seed);
    if (wins) {
      for (const win of wins) {
        const wv = windowIndex(px, py, win.x, win.y, win.w, win.h);
        if (wv >= 0) { v = wv; break; }
      }
    }
    return v;
  }
  function glassIndex(s, t, w, h) {
    let v = C.glass + 3;
    if (Math.floor(s / 3) % 2 === 0) v = C.glass + 4;
    if (t < 1 || t > h - 2) v = C.beam + 2;
    return v;
  }
  function waterIndex(s, t) {
    let v = C.water + 3;
    if (Math.floor((s + t) / 4) % 2 === 0) v = C.water + 5;
    if ((Math.floor(s) * 3 + Math.floor(t) * 5) % 17 === 0) {
      v = C.water + 6;
    }
    return v;
  }

  function paint(opts) {
    const o = opts || {};
    const list = assets();
    let asset = o.asset ? String(o.asset) : list[0];
    if (!info(asset)) asset = list[0];
    const inf = info(asset);
    const kind = inf.kind;
    const rot = [0, 90, 180, 270].indexOf(o.rot) >= 0 ? o.rot : 0;
    const seed = o.seed == null ? 1 : (o.seed | 0);
    const time = o.time == null ? 0.5 : (Number(o.time) || 0);
    const palette = BY_ID[o.palette] || PALETTES[0];
    const m = viewMeta(asset, rot);
    if (!m) throw new Error('no town meta for ' + asset + '/' + rot);
    const ids = viewIds(asset, rot);
    const w = m.size[0], h = m.size[1];
    const ib = new IB(w, h);
    const polys = m.faces_px || {};
    const depths = m.faces_depth || {};
    const vdepths = m.faces_vdepth || {};
    const faceVNormals = m.faces_vnormal || {};
    const roles = m.faces_role || {};
    const faceNormals = m.faces_normal || {};
    const arc = m.arcade;
    const arcBlock = arc ? (m.blocks || []).find(b => b.name === arc.block) : null;
    const arcStyle = arcBlock ? arcBlock.style : 'stone';
    const wallWindows = {};
    const allWindows = [];
    for (const fid of [1, 2, 3]) {
      const listF = polys[String(fid)] || [];
      for (let pi = 0; pi < listF.length; pi++) {
        const wins = wallWindowsFor(asset, kind, fid, listF[pi], pi,
          roles, polys, depths, vdepths, ids, w, h, seed, m);
        if (wins.length) {
          wallWindows[fid + ':' + pi] = wins;
          allWindows.push.apply(allWindows, wins);
        }
      }
    }
    const faces = {};
    const normals = new Float32Array(w * h * 3);
    const emissive = new Uint8Array(w * h);
    let doorPixels = 0, gatePixels = 0, signPixels = 0, clockPixels = 0;
    let arcadePixels = 0, stablePixels = 0, hayPixels = 0;
    let roofPixels = 0, groundPixels = 0, wheelPixels = 0;
    let sailPixels = 0, awningPixels = 0, crossPixels = 0;
    let hoistPixels = 0, ventPixels = 0, waterPixels = 0;
    const windowPixels = new Set();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const fid = ids[i];
        if (!fid) continue;
        faces[fid] = (faces[fid] || 0) + 1;
        const pick = fid === 20 ? null
          : pickPoly(polys, depths, fid, x + 0.5, y + 0.5, vdepths);
        const role = pick ? ((roles[String(fid)] || [])[pick.index] || '')
          : '';
        const uv = pick ? polyUV(pick.poly, x + 0.5, y + 0.5) : null;
        const s = uv ? uv.u * uv.w : 0;
        const t = uv ? uv.v * uv.h : 0;
        const uw = uv ? uv.w : 1;
        const uh = uv ? uv.h : 1;
        let v = C.facade + 3;
        if (fid === 20) {
          v = groundIndex(x, y);
          groundPixels++;
        } else if (fid === 21) {
          v = arcadeIndex(s, t, uw, uh, arc, arcStyle);
          arcadePixels++;
        } else if (fid === 43) {
          v = roofIndex(s, t, uw, uh, role, seed);
          roofPixels++;
        } else if (fid === 37) {
          v = doorIndex(pick, x, y);
          doorPixels++;
        } else if (fid === 40) {
          v = gateIndex(pick, x, y);
          gatePixels++;
        } else if (fid === 41) {
          v = hayIndex(pick, x, y);
          hayPixels++;
        } else if (fid === 45) {
          v = clockIndex(pick, x, y);
          clockPixels++;
        } else if (fid === 46) {
          v = signIndex(pick, x, y);
          signPixels++;
        } else if (fid === 47) {
          v = glassIndex(s, t, uw, uh);
        } else if (fid === 48) {
          v = clothIndex(s, t, uw, uh);
          if (role.indexOf('sail') === 0) sailPixels++;
          if (role.indexOf('awning') === 0) awningPixels++;
        } else if (fid === 49) {
          v = waterIndex(s, t);
          waterPixels++;
        } else if (fid === 50) {
          v = wheelIndex(pick, x, y);
          wheelPixels++;
        } else if (fid === 51) {
          v = C.stone + 5;
        } else if (fid === 52) {
          v = stairIndex(s, t, uw, uh);
        } else if (fid === 4) {
          v = metalIndex(s, t, uw, uh);
          if (role.indexOf('cross') === 0) crossPixels++;
          if (role.indexOf('vent') === 0) ventPixels++;
          if (role.indexOf('wheel') === 0) wheelPixels++;
          if (role.indexOf('sail') === 0) sailPixels++;
        } else if (fid === 3) {
          v = stoneIndex(Math.floor(s), Math.floor(t), uw, uh);
        } else if (fid === 2) {
          v = fachwerkIndex(Math.floor(s), Math.floor(t), uw, uh);
          if (role.indexOf('sail') === 0) sailPixels++;
        } else if (fid === 1) {
          if (role.indexOf('beam') >= 0 || role.indexOf('spoke') >= 0 ||
              role.indexOf('arm') >= 0) {
            v = beamIndex(pick, x, y);
          } else {
            v = woodIndex(Math.floor(s), Math.floor(t), uw, uh);
          }
          if (role.indexOf('wheel') === 0) wheelPixels++;
          if (role.indexOf('sail') === 0) sailPixels++;
          if (role.indexOf('stable') === 0) stablePixels++;
          if (role.indexOf('hoist') === 0) hoistPixels++;
          if (role.indexOf('vent') === 0) ventPixels++;
        }
        if ((fid === 1 || fid === 2 || fid === 3) && pick &&
            role.indexOf('wall_') === 0) {
          const key = wallWindows[fid + ':' + pick.index];
          v = wallIndex(kind, fid, role, s, t, uw, uh, key, seed,
            m.storeys);
          if (v >= C.glass && v < C.glass + 8) {
            emissive[i] = 1;
            windowPixels.add(i);
          }
        }
        ib.data[i] = v;
        let nx = 0.0, ny = 0.0, nz = 1.0;
        const fn = faceNormals[String(fid)];
        const vnl = faceVNormals[String(fid)];
        if (fid !== 20 && vnl && pick && vnl[pick.index]) {
          const nn = interpNormal(pick.poly, vnl[pick.index],
            x + 0.5, y + 0.5);
          if (nn) { nx = nn[0]; ny = nn[1]; nz = nn[2]; }
        } else if (fid !== 20 && fn && pick && fn[pick.index]) {
          nx = fn[pick.index][0];
          ny = fn[pick.index][1];
          nz = fn[pick.index][2];
        }
        normals[i * 3] = nx;
        normals[i * 3 + 1] = ny;
        normals[i * 3 + 2] = nz;
      }
    }
    const base = ib.data.slice();
    let outline = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (ids[i] !== 0 && ids[i] !== 20) continue;
        const near = (x > 0 && BUILD_IDS.has(ids[i - 1])) ||
          (x < w - 1 && BUILD_IDS.has(ids[i + 1])) ||
          (y > 0 && BUILD_IDS.has(ids[i - w])) ||
          (y < h - 1 && BUILD_IDS.has(ids[i + w]));
        if (near) {
          ib.data[i] = C.outline + 2;
          outline++;
          normals[i * 3] = 0.0;
          normals[i * 3 + 1] = 0.0;
          normals[i * 3 + 2] = 1.0;
        }
      }
    }
    let masked = 0, painted = 0;
    for (let i = 0; i < ids.length; i++) {
      if (ids[i]) { masked++; if (base[i]) painted++; }
    }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!BUILD_IDS.has(ids[y * w + x])) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    const hist = ib.histogram();
    const bands = bandsUsed(hist).length;
    return {
      asset: asset, kind: kind, footprint: m.footprint,
      storeys: m.storeys, rot: rot, palette: palette.id,
      time: time, winter: !!o.snow, width: w, height: h,
      ids: ids, base: base, index: ib, outline: outline,
      normals: normals, emissive: emissive, windows: allWindows,
      windowPixels: windowPixels.size,
      door: { pixels: doorPixels, visible: doorPixels > 0 },
      gate: { pixels: gatePixels, visible: gatePixels > 0 },
      sign: { pixels: signPixels, visible: signPixels > 0 },
      clock: { pixels: clockPixels, visible: clockPixels > 0 },
      arcade: { pixels: arcadePixels, visible: arcadePixels > 0 },
      stable: { pixels: stablePixels, visible: stablePixels > 0 },
      hay: { pixels: hayPixels, visible: hayPixels > 0 },
      wheel: { pixels: wheelPixels, visible: wheelPixels > 0 },
      sails: { pixels: sailPixels, visible: sailPixels > 0 },
      awning: { pixels: awningPixels, visible: awningPixels > 0 },
      cross: { pixels: crossPixels, visible: crossPixels > 0 },
      hoist: { pixels: hoistPixels, visible: hoistPixels > 0 },
      vent: { pixels: ventPixels, visible: ventPixels > 0 },
      water: { pixels: waterPixels, visible: waterPixels > 0 },
      metrics: {
        sprite: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        faces: faces, bands: bands, scene: m, palette: palette.id,
        time: time, winter: !!o.snow, hash: hashBytes(ib.data),
        door: doorPixels, gate: gatePixels, sign: signPixels,
        clock: clockPixels, arcade: arcadePixels, stable: stablePixels,
        hay: hayPixels, wheel: wheelPixels, sails: sailPixels,
        awning: awningPixels, cross: crossPixels, hoist: hoistPixels,
        vent: ventPixels, water: waterPixels, roof: roofPixels,
        ground: groundPixels,
        windows: allWindows.length, windowPixels: windowPixels.size,
        outline: outline, bandsUsed: bandsUsed(hist)
      }
    };
  }

  const palettes = {
    list: () => PALETTES,
    get: id => BY_ID[id] || PALETTES[0],
    has: id => !!BY_ID[id],
    keys: KEYS
  };
  T.paint = paint;
  T.viewIds = viewIds;
  T.meta = viewMeta;
  T.info = info;
  T.assets = assets;
  T.palettes = palettes;
  T.buildLUT = buildLUT;
  T.hashString = hashString;
  T.hashBytes = hashBytes;
  T.mulberry32 = mulberry32;
  T.ramp = ramp;
  T.BANDS = BANDS;
  T.C = C;
  T.win = [WIN_W, WIN_H];
  T.snow = { nz: 0.34, threshold: 0.20 };
})();


