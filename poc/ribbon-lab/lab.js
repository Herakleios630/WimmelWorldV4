"use strict";
const WORLD = 1024;
const GRID = 384;
const CELL = WORLD / GRID;
const PX = 768;
const STEP = 2;
const K = PX / WORLD;
const DEPTH = 1.2;
const BANK_H = 0.5;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const PRESETS = {
  straight: [[-40, 1070], [400, 630], [650, 380], [1060, -30]],
  bend: [[190, 1070], [190, 640], [205, 480], [260, 350], [370, 270], [520, 235], [700, 225], [1080, 220]],
  s: [[170, 1070], [300, 700], [470, 620], [560, 470], [660, 350], [900, 230], [1080, 140]],
  hairpin: [[290, 1070], [290, 560], [292, 350], [310, 255], [355, 205], [420, 198], [470, 240], [486, 330], [490, 520], [490, 1070]],
  source: [[250, 780], [340, 700], [450, 620], [600, 540], [760, 470], [920, 390]],
  confluence: [[[-80, 700], [200, 665], [430, 640], [650, 615], [1080, 585]], [[700, -60], [660, 160], [630, 360], [605, 520], [590, 600], [575, 626]]],
  confluence_equal: [[[-80, 140], [180, 300], [420, 470], [650, 620], [1080, 760]], [[820, 140], [770, 280], [720, 420], [680, 520], [650, 590], [640, 612]]],
  slope: [[430, -40], [450, 240], [470, 520], [500, 780], [520, 1070]],
  terrain: [[120, 780], [260, 660], [420, 570], [600, 520], [760, 430], [920, 320]],
  parallel: [[[360, -40], [360, 560], [360, 1070]], [[505, -40], [505, 560], [505, 1070]]]
};
const TERRAIN = { active: false, grid: null, scale: 80, raw: false };
const S = {
  polylines: [], view: "delta", kernel: "cos",
  xa: 20, xc: 8, cw: 8, bank: 10, aue: 45, wall: 18,
  margin: 5, water: 0.8, tiefe: DEPTH, bankH: BANK_H, aueSlope: 1.5,
  slope: 0, shrink: true, perZone: false, centerline: false,
  debug: false, sizeB: 1, roughness: 0.2, wavelength: 25,
  curvX: true, falloff: 1, baseShade: true,
  sourceTaper: 60, asym: false, uphill: 0.7, downhill: 1.4, scale: 0.5,
  aueFactor: 1.75, sMax: 0.25, influence: 1,
  cMax: 3, fMax: 0.5, aueOffset: 0.2, render: "grid", shot: false
};
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + 1442695041;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function noiseAt(x, y) {
  let f = 1 / Math.max(1, S.wavelength);
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < 3; o++) {
    sum += (vnoise(x * f + 17.3, y * f + 41.7) - 0.5) * amp;
    norm += amp;
    amp *= 0.55;
    f *= 2.1;
  }
  return sum / norm * 2;
}
function baseAt(x, y) {
  if (TERRAIN.active && TERRAIN.grid) {
    const gx = x / CELL - 0.5;
    const gy = y / CELL - 0.5;
    let x0 = Math.floor(gx);
    let y0 = Math.floor(gy);
    x0 = Math.max(0, Math.min(GRID - 2, x0));
    y0 = Math.max(0, Math.min(GRID - 2, y0));
    const tx = Math.max(0, Math.min(1, gx - x0));
    const ty = Math.max(0, Math.min(1, gy - y0));
    const g = TERRAIN.grid;
    const i = y0 * GRID + x0;
    const v = (g[i] * (1 - tx) + g[i + 1] * tx) * (1 - ty) + (g[i + GRID] * (1 - tx) + g[i + GRID + 1] * tx) * ty;
    if (TERRAIN.raw) return v;
    return (v - 0.5) * TERRAIN.scale;
  }
  return S.slope * (x - WORLD / 2) / 100;
}
function kernelAt(t) {
  if (t <= -1 || t >= 1) return 0;
  if (S.kernel === "gauss") return Math.exp(-3.5 * t * t);
  return 0.5 * (1 + Math.cos(Math.PI * t));
}
function mixS(a, b, t) {
  if (t < 0) t = 0;
  if (t > 1) t = 1;
  t = t * t * (3 - 2 * t);
  return a + (b - a) * t;
}
function smoother5(t) {
  if (t < 0) t = 0;
  if (t > 1) t = 1;
  return t * t * t * (t * (t * 6 - 15) + 10);
}
function oldProfileAt(u, q) {
  const water = -S.water * S.scale;
  const bed = water - S.tiefe * S.scale;
  const bankOuter = Math.min(0, bed + S.bankH);
  const aue = Math.min(0, bankOuter + S.aueSlope / 100 * S.aue * S.scale);
  let v;
  if (u <= q.hw) v = bed;
  else if (u <= q.bankEnd) v = mixS(bed, bankOuter, (u - q.hw) / Math.max(1e-6, q.bankEnd - q.hw));
  else if (u <= q.oldAueEnd) v = mixS(bankOuter, aue, (u - q.bankEnd) / Math.max(1e-6, q.oldAueEnd - q.bankEnd));
  else v = mixS(aue, 0, (u - q.oldAueEnd) / Math.max(1e-6, q.oldWallEnd - q.oldAueEnd));
  return v > 0 ? 0 : v;
}
function targetAt(u, q, b) {
  const W = q.base - S.water * S.scale;
  if (u <= q.bankEnd) {
    let dep = S.tiefe * S.scale * q.srcFade;
    if (u > q.hw) dep *= 1 - smoother5((u - q.hw) / Math.max(1e-6, q.bankEnd - q.hw));
    return Math.max(b - S.cMax, Math.min(b, W - dep));
  }
  if (u <= q.aueEnd) {
    const Ta = W + S.aueOffset - S.aueSlope / 100 * (u - q.bankEnd);
    return Math.max(b - S.cMax, Math.min(b + S.fMax, Ta));
  }
  const Te = W + S.aueOffset - S.aueSlope / 100 * (q.aueEnd - q.bankEnd);
  return Math.max(b - S.cMax, Math.min(b + S.fMax, Te));
}
function lateralW(u, q) {
  if (u <= q.aueEnd) return 1;
  const f = (q.aueEnd - q.bankEnd) * S.influence;
  if (u >= q.aueEnd + f) return 0;
  return 1 - smoother5((u - q.aueEnd) / Math.max(1e-6, f));
}
function openTargetAt(u, q, b) {
  if (u <= q.hw) return targetAt(u, q, b);
  const W = q.base - S.water * S.scale;
  const Ta = Math.max(b - S.cMax, Math.min(b + S.fMax, W + S.aueOffset));
  if (u <= q.aueEnd) return Ta;
  return targetAt(u, q, b);
}
function catmull(pts, sub) {
  if (pts.length < 3) return pts.map((p) => p.slice());
  const p = [pts[0], ...pts, pts[pts.length - 1]];
  const out = [];
  for (let i = 0; i + 3 < p.length; i++) {
    const a = p[i];
    const b = p[i + 1];
    const c = p[i + 2];
    const d = p[i + 3];
    for (let j = 0; j < sub; j++) {
      const t = j / sub;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * b[0] + (-a[0] + c[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (-a[0] + 3 * b[0] - 3 * c[0] + d[0]) * t3),
        0.5 * (2 * b[1] + (-a[1] + c[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (-a[1] + 3 * b[1] - 3 * c[1] + d[1]) * t3)
      ]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
function resample(poly, step) {
  const cs = [0];
  for (let i = 1; i < poly.length; i++) {
    cs.push(cs[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
  }
  const L = cs[cs.length - 1];
  const count = Math.max(1, Math.floor(L / step));
  const out = [];
  let seg = 0;
  for (let k = 0; k <= count; k++) {
    const target = Math.min(L, k * step);
    while (seg < poly.length - 2 && cs[seg + 1] < target) seg++;
    const d = cs[seg + 1] - cs[seg];
    const t = d > 1e-9 ? (target - cs[seg]) / d : 0;
    out.push({
      x: poly[seg][0] + (poly[seg + 1][0] - poly[seg][0]) * t,
      y: poly[seg][1] + (poly[seg + 1][1] - poly[seg][1]) * t,
      s: target
    });
  }
  return out;
}
function finalize(samples) {
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - 1)];
    const b = samples[Math.min(n - 1, i + 1)];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    const q = samples[i];
    q.tx = tx / l;
    q.ty = ty / l;
    q.nx = -q.ty;
    q.ny = q.tx;
    q.ang = Math.atan2(ty, tx);
  }
  const w = 8;
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - w)];
    const b = samples[Math.min(n - 1, i + w)];
    let da = b.ang - a.ang;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    const ds = Math.max(1e-6, b.s - a.s);
    const curv = Math.abs(da) / ds;
    samples[i].R = curv > 1e-6 ? 1 / curv : 1e9;
  }
  return samples;
}
function smoothArr(a) {
  const n = a.length;
  const b = new Float32Array(n);
  const w = [1, 3, 6, 8, 6, 3, 1];
  for (let i = 0; i < n; i++) {
    let s = 0;
    let t = 0;
    for (let d = -3; d <= 3; d++) {
      const j = Math.max(0, Math.min(n - 1, i + d));
      s += a[j] * w[d + 3];
      t += w[d + 3];
    }
    b[i] = s / t;
  }
  return b;
}
function buildRiver(control, scale) {
  const samples = finalize(resample(catmull(control, 10), STEP));
  const hw0 = S.cw * scale * S.scale / 2;
  const wide = (S.bank + S.aue + S.wall) * S.scale;
  const ks = new Float32Array(samples.length);
  const js = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const q = samples[i];
    let k = 1;
    if (S.shrink && q.R < 1e8) {
      const weff = Math.min(hw0 + wide, Math.max(hw0 + 0.5, q.R - S.margin));
      k = (weff - hw0) / Math.max(1e-6, wide);
    }
    ks[i] = k;
    js[i] = 1 + (vnoise(q.s / 90 + 3.1, 31.7) - 0.5) * 0.14;
  }
  const sk = smoothArr(ks);
  const sj = smoothArr(js);
  let maxW = 0;
  for (let i = 0; i < samples.length; i++) {
    const q = samples[i];
    const k = sk[i];
    const jf = sj[i];
    const st = Math.min(1, q.s / Math.max(1, S.sourceTaper));
    const sf = st * st * st * (st * (st * 6 - 15) + 10);
    q.srcFade = sf;
    q.hw = hw0 * sf;
    q.bankEnd = q.hw + S.bank * S.scale * k * sf;
    q.oldAueEnd = q.bankEnd + S.aue * S.scale * k * sf;
    q.oldWallEnd = q.oldAueEnd + S.wall * S.scale * k * jf * sf;
    q.aueEnd = q.bankEnd + S.aue * S.aueFactor * S.scale * k * sf;
    const aw = q.aueEnd - q.bankEnd;
    q.wallEnd = q.aueEnd + aw * S.influence;
    q.base = baseAt(q.x, q.y);
    let asP = 1;
    let asN = 1;
    if (S.asym) {
      const gx = (baseAt(q.x + 4, q.y) - baseAt(q.x - 4, q.y)) / 8;
      const gy = (baseAt(q.x, q.y + 4) - baseAt(q.x, q.y - 4)) / 8;
      const dn = gx * q.nx + gy * q.ny;
      if (Math.abs(dn) > 1e-9) {
        asP = dn > 0 ? S.uphill : S.downhill;
        asN = dn > 0 ? S.downhill : S.uphill;
      }
    }
    q.asP = asP;
    q.asN = asN;
    q.fillEnd = q.wallEnd + 30;
    q.oldFillEnd = q.oldWallEnd + (q.oldAueEnd - q.bankEnd) * S.falloff;
    q.openAmt = 0;
    q.openSide = 0;
    q.endFade = 1;
    const fmax = q.bankEnd + (q.fillEnd - q.bankEnd) * Math.max(asP, asN);
    if (fmax > maxW) maxW = fmax;
  }
  const stride = 1;
  const near = new Int32Array(GRID * GRID).fill(-1);
  const d2 = new Float32Array(GRID * GRID).fill(Infinity);
  const radius = maxW + stride * STEP + CELL;
  const r2 = radius * radius;
  for (let i = 0; i < samples.length; i += stride) {
    const q = samples[i];
    const x0 = Math.max(0, Math.floor((q.x - radius) / CELL - 0.5));
    const x1 = Math.min(GRID - 1, Math.ceil((q.x + radius) / CELL - 0.5));
    const y0 = Math.max(0, Math.floor((q.y - radius) / CELL - 0.5));
    const y1 = Math.min(GRID - 1, Math.ceil((q.y + radius) / CELL - 0.5));
    for (let gy = y0; gy <= y1; gy++) {
      const py = (gy + 0.5) * CELL;
      const dy = py - q.y;
      const row = gy * GRID;
      for (let gx = x0; gx <= x1; gx++) {
        const px = (gx + 0.5) * CELL;
        const dx = px - q.x;
        const dd = dx * dx + dy * dy;
        if (dd <= r2 && dd < d2[row + gx]) {
          d2[row + gx] = dd;
          near[row + gx] = i;
        }
      }
    }
  }
  return { samples, near, d2, stride, maxW };
}
function riverPriority(rivers) {
  const order = [];
  for (let i = 0; i < rivers.length; i++) {
    const size = S.cw * (i === 0 ? 1 : i === 1 ? S.sizeB : 1);
    const poly = S.polylines[i];
    const ends = [poly[0], poly[poly.length - 1]];
    let far = ends[0];
    let farD = -1;
    for (let e = 0; e < ends.length; e++) {
      let best = Infinity;
      for (let j = 0; j < rivers.length; j++) {
        if (j === i) continue;
        const smp = rivers[j].samples;
        for (let k = 0; k < smp.length; k++) {
          const dx = ends[e][0] - smp[k].x;
          const dy = ends[e][1] - smp[k].y;
          const dd = dx * dx + dy * dy;
          if (dd < best) best = dd;
        }
      }
      if (best > farD) {
        farD = best;
        far = ends[e];
      }
    }
    order.push({ i, size, fx: far[0], fy: far[1] });
  }
  order.sort((a, b) => {
    if (Math.abs(a.size - b.size) > 1e-9) return b.size - a.size;
    if (Math.abs(a.fy - b.fy) > 1e-9) return a.fy - b.fy;
    if (Math.abs(a.fx - b.fx) > 1e-9) return b.fx - a.fx;
    return a.i - b.i;
  });
  const equal = order.length > 1 && Math.abs(order[0].size - order[1].size) <= 1e-9;
  let reason = "";
  if (equal) reason = Math.abs(order[0].fy - order[1].fy) > 1e-9 ? "Nord" : "Ost";
  return { order, equal, reason };
}
function confluenceSetup(rivers) {
  if (rivers.length !== 2) return;
  const sizes = [S.cw, S.cw * S.sizeB];
  let mainIdx = sizes[1] > sizes[0] ? 1 : 0;
  let reason = "Groesse";
  if (Math.abs(sizes[0] - sizes[1]) <= 1e-9) {
    const reach = (ri) => {
      const r = rivers[ri];
      const other = rivers[1 - ri];
      let best = Infinity;
      let bi = 0;
      for (let i = 0; i < r.samples.length; i++) {
        const q = r.samples[i];
        for (let j = 0; j < other.samples.length; j++) {
          const o = other.samples[j];
          const dd = (q.x - o.x) * (q.x - o.x) + (q.y - o.y) * (q.y - o.y);
          if (dd < best) {
            best = dd;
            bi = i;
          }
        }
      }
      return Math.min(r.samples[bi].s - r.samples[0].s, r.samples[r.samples.length - 1].s - r.samples[bi].s);
    };
    const r0 = reach(0);
    const r1 = reach(1);
    if (Math.abs(r0 - r1) > 1e-6) {
      mainIdx = r0 > r1 ? 0 : 1;
      reason = "Geometrie";
    } else {
      const far = (ri) => {
        const poly = S.polylines[ri];
        const other = S.polylines[1 - ri];
        const ends = [poly[0], poly[poly.length - 1]];
        let best = -1;
        let pt = ends[0];
        for (let e = 0; e < 2; e++) {
          let bd = Infinity;
          for (let k = 0; k < other.length; k++) {
            const dx = ends[e][0] - other[k][0];
            const dy = ends[e][1] - other[k][1];
            const dd = dx * dx + dy * dy;
            if (dd < bd) bd = dd;
          }
          if (bd > best) {
            best = bd;
            pt = ends[e];
          }
        }
        return pt;
      };
      const f0 = far(0);
      const f1 = far(1);
      if (Math.abs(f0[1] - f1[1]) > 1e-9) mainIdx = f0[1] < f1[1] ? 0 : 1;
      else mainIdx = f0[0] > f1[0] ? 0 : 1;
      reason = "NordOst";
    }
  }
  const main = rivers[mainIdx];
  const trib = rivers[1 - mainIdx];
  let ci = -1;
  let md = null;
  for (let i = 0; i < trib.samples.length; i++) {
    const q = trib.samples[i];
    let best = Infinity;
    let bi = 0;
    for (let j = 0; j < main.samples.length; j++) {
      const o = main.samples[j];
      const dd = (q.x - o.x) * (q.x - o.x) + (q.y - o.y) * (q.y - o.y);
      if (dd < best) {
        best = dd;
        bi = j;
      }
    }
    if (Math.sqrt(best) <= main.samples[bi].bankEnd) {
      ci = i;
      md = main.samples[bi];
      break;
    }
  }
  if (ci < 0) return;
  trib.samples = trib.samples.slice(0, ci + 1);
  trib.cut = ci;
  const tEnd = trib.samples[ci];
  const fadeLen = 8;
  for (let i = ci; i >= 0; i--) {
    const d = tEnd.s - trib.samples[i].s;
    if (d > fadeLen) break;
    const t = Math.min(1, d / fadeLen);
    trib.samples[i].endFade = t * t * t * (t * (t * 6 - 15) + 10);
  }
  const off = baseAt(md.x, md.y) - baseAt(tEnd.x, tEnd.y);
  for (let i = Math.max(0, ci - 5); i <= ci; i++) {
    const q = trib.samples[i];
    q.base += off * (1 - q.endFade);
  }
  trib.endJ = { x: tEnd.x, y: tEnd.y, tx: tEnd.tx, ty: tEnd.ty };
  for (let idx = 0; idx < trib.near.length; idx++) {
    if (trib.near[idx] > ci) trib.near[idx] = ci;
  }
  const up = trib.samples[Math.max(0, ci - 1)];
  let side = Math.sign((up.x - tEnd.x) * -md.ty + (up.y - tEnd.y) * md.tx);
  if (!side) side = 1;
  const L = 2.5 * S.bank * S.scale;
  for (let i = 0; i < main.samples.length; i++) {
    const q = main.samples[i];
    const ds = q.s - md.s;
    if (ds > -L / 2 && ds < L / 2) {
      q.openAmt = 0.5 * (1 + Math.cos(2 * Math.PI * ds / L));
      q.openSide = side;
    }
  }
  main.arms = { mainUp: md.s, mainDown: main.samples[main.samples.length - 1].s - md.s, tribUp: tEnd.s, tribDown: 0, side, L, reason };
}
function computeGrid() {
  const rivers = S.polylines.map((control, i) => buildRiver(control, i === 0 ? 1 : i === 1 ? S.sizeB : 1));
  confluenceSetup(rivers);
  const prio = riverPriority(rivers);
  const rank = new Int32Array(rivers.length);
  for (let k = 0; k < prio.order.length; k++) rank[prio.order[k].i] = k;
  const delta = new Float32Array(GRID * GRID);
  const hgt = new Float32Array(GRID * GRID);
  const zone = new Uint8Array(GRID * GRID);
  const weight = new Float32Array(GRID * GRID);
  const gmag = new Float32Array(GRID * GRID);
  const lap = new Float32Array(GRID * GRID);
  const cT = new Float64Array(Math.max(1, rivers.length));
  const cW = new Float64Array(Math.max(1, rivers.length));
  const cLat = new Float64Array(Math.max(1, rivers.length));
  const cZone = new Int32Array(Math.max(1, rivers.length));
  let bothCells = 0;
  let filled = 0;
  const maxX = (S.perZone ? Math.max(S.xa, S.xc) : S.xa) * (S.curvX ? 1.5 : 1);
  const half = Math.ceil(maxX / STEP) + 1;
  let minD = 0;
  let maxD = 0;
  let edgeD = 0;
  for (let gy = 0; gy < GRID; gy++) {
    const py = (gy + 0.5) * CELL;
    for (let gx = 0; gx < GRID; gx++) {
      const px = (gx + 0.5) * CELL;
      const idx = gy * GRID + gx;
      const b = baseAt(px, py);
      const nz = noiseAt(px, py);
      let nc = 0;
      let totalW = 0;
      let totalT = 0;
      let totalKW = 0;
      let totalK = 0;
      let zBest = 255;
      let zW = 0;
      for (let r = 0; r < rivers.length; r++) {
        const R = rivers[r];
        if (R.cut >= 0) {
          if ((px - R.endJ.x) * R.endJ.tx + (py - R.endJ.y) * R.endJ.ty > 0) continue;
        }
        const near = R.near[idx];
        if (near < 0) continue;
        const smp = R.samples;
        const q0 = smp[near];
        const pa = smp[Math.max(0, near - 1)];
        const pb = smp[Math.min(smp.length - 1, near + 1)];
        let s0 = q0.s;
        let bd = Infinity;
        for (const seg of [[pa, q0], [q0, pb]]) {
          const vx = seg[1].x - seg[0].x;
          const vy = seg[1].y - seg[0].y;
          const L2 = vx * vx + vy * vy;
          if (L2 < 1e-9) continue;
          let t = ((px - seg[0].x) * vx + (py - seg[0].y) * vy) / L2;
          t = Math.max(0, Math.min(1, t));
          const qx = seg[0].x + vx * t;
          const qy = seg[0].y + vy * t;
          const dd = (px - qx) * (px - qx) + (py - qy) * (py - qy);
          if (dd < bd) {
            bd = dd;
            s0 = seg[0].s + (seg[1].s - seg[0].s) * t;
          }
        }
        let wr = 0;
        let tr = 0;
        let kwr = 0;
        let kr = 0;
        let zr = 255;
        let zw = 0;
        for (let i = Math.max(0, near - half); i <= Math.min(smp.length - 1, near + half); i++) {
          const q = smp[i];
          const ds = q.s - s0;
          const n = (px - q.x) * q.nx + (py - q.y) * q.ny;
          const u0 = Math.abs(n);
          const af = S.asym ? (n >= 0 ? q.asP : q.asN) : 1;
          const u = u0 <= q.bankEnd ? u0 : q.bankEnd + (u0 - q.bankEnd) / af;
          const lw = lateralW(u, q);
          if (lw <= 0) continue;
          const z = u <= q.hw ? 0 : u <= q.bankEnd ? 1 : u <= q.aueEnd ? 2 : 3;
          let xb = S.xa;
          if (S.perZone) {
            let zt = Math.max(0, Math.min(1, (u - q.bankEnd + 8) / 16));
            zt = zt * zt * (3 - 2 * zt);
            xb = S.xc + (S.xa - S.xc) * zt;
          }
          const X = S.curvX ? xb * (1 + 0.5 * Math.max(0, Math.min(1, (200 - q.R) / 200))) : xb;
          if (ds < -X || ds > X) continue;
          const k = kernelAt(ds / X);
          if (k <= 0) continue;
          const oa = q.openAmt > 0 && n * q.openSide > 0 ? q.openAmt : 0;
          const T = targetAt(u, q, b);
          const TT = oa > 0 ? T * (1 - oa) + openTargetAt(u, q, b) * oa : T;
          const kwl = k * lw;
          wr += k;
          tr += k * TT;
          kwr += kwl;
          kr += k;
          if (kwl > zw) {
            zw = kwl;
            zr = z;
          }
        }
        if (wr > 0) {
          cT[nc] = tr / wr;
          cW[nc] = wr;
          cLat[nc] = kwr / Math.max(1e-9, kr);
          cZone[nc] = zr;
          nc++;
          totalW += wr;
          totalT += tr;
          totalKW += kwr;
          totalK += kr;
          if (wr > zW) {
            zW = wr;
            zBest = zr;
          }
        }
      }
      let d = 0;
      let w = 0;
      if (totalW > 0) {
        let acc = 0;
        for (let j = 0; j < nc; j++) acc += cW[j] * (cT[j] - b) * cLat[j];
        d = acc / totalW;
        w = totalK > 0 ? totalKW / totalK : 0;
      }
      if (w > 0 && w < 1) d += nz * S.roughness * 0.5 * 4 * w * (1 - w);
      delta[idx] = d;
      hgt[idx] = b + d;
      zone[idx] = zBest;
      weight[idx] = Math.max(0, Math.min(1, w));
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
      if (w > 0 && w < 0.02) {
        const a = Math.abs(d);
        if (a > edgeD) edgeD = a;
      }
      if (d > 1e-6) filled++;
      if (nc > 1) bothCells++;
    }
  }
  let grad = 0;
  let knick = 0;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const i = y * GRID + x;
      const d = delta[i];
      const l = x > 0 ? delta[i - 1] : d;
      const r = x < GRID - 1 ? delta[i + 1] : d;
      const u = y > 0 ? delta[i - GRID] : d;
      const dn = y < GRID - 1 ? delta[i + GRID] : d;
      const gx = (r - l) / (2 * CELL);
      const gy = (dn - u) / (2 * CELL);
      const g = Math.hypot(gx, gy);
      gmag[i] = g;
      if (g > grad) grad = g;
      const lapv = Math.abs(l + r + u + dn - 4 * d) / (CELL * CELL);
      lap[i] = lapv;
      if (x > 0 && x < GRID - 1) {
        const kk = Math.abs(l - 2 * d + r);
        if (kk > knick) knick = kk;
      }
      if (y > 0 && y < GRID - 1) {
        const kk = Math.abs(u - 2 * d + dn);
        if (kk > knick) knick = kk;
      }
    }
  }
  return {
    rivers, delta, hgt, zone, weight, gmag, lap,
    minD, maxD, maxCut: -minD, maxFill: maxD, edgeD,
    grad, knick, prio,
    bothShare: bothCells / (GRID * GRID), filledShare: filled / (GRID * GRID)
  };
}


