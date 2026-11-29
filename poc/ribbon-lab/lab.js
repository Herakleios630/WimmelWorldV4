"use strict";
const WORLD = 1024;
const GRID = 384;
const CELL = WORLD / GRID;
const PX = 768;
const STEP = 2;
const K = PX / WORLD;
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
  adaptive: [[110, 300], [280, 360], [440, 440], [610, 520], [790, 560], [980, 610]],
  parallel: [[[360, -40], [360, 560], [360, 1070]], [[505, -40], [505, 560], [505, 1070]]]
};
const TERRAIN = { active: false, grid: null, scale: 80, raw: false, meta: null, sizeM: 1024, waterMask: null, waterLevel: 0 };
const S = {
  polylines: [], view: "delta", kernel: "cos",
  xa: 20, xc: 8, cw: 8, aueOffset: 0.2, aueSlope: 1.5,
  roughness: 0.05, wavelength: 25, sourceTaper: 60, scale: 0.5,
  a0: 120, lam: 10, T0: 90, wmin: 0.35, wmax: 1.6,
  freeboard: 0.4, minDrop: 0.0015, vfRise: 3, vfBreak: 0.35,
  perZone: false, centerline: false, debug: false, sizeB: 1,
  curvX: true, baseShade: true, render: "grid", shot: false, tiefe: 1.2
};
function asEdge(poly, index) {
  return {
    edgeId: "manual-" + (index || 0),
    width: S.cw,
    depth: S.tiefe,
    order: 2,
    floodplainWidth: null,
    points: poly.map((p) => [p[0], p[1], p.length > 2 ? p[2] : null]),
  };
}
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
function riverPriority(rivers) {
  const order = [];
  for (let i = 0; i < rivers.length; i++) {
    const poly = S.polylines[i];
    const pts = poly && Array.isArray(poly.points) ? poly.points : poly;
    const base = poly && poly.width > 0 ? poly.width : S.cw;
    const size = base * (i === 0 ? 1 : i === 1 ? S.sizeB : 1);
    const ends = [pts[0], pts[pts.length - 1]];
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
        const rawPoly = S.polylines[ri];
        const rawOther = S.polylines[1 - ri];
        const poly = rawPoly && Array.isArray(rawPoly.points) ? rawPoly.points : rawPoly;
        const other = rawOther && Array.isArray(rawOther.points) ? rawOther.points : rawOther;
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
  for (let idx = 0; idx < trib.near.length; idx++) {
    if (trib.near[idx] > ci) trib.near[idx] = ci;
  }
  const level = Math.min(md.W, tEnd.W);
  const L = Math.max(12, 3 * tEnd.bank);
  const fd = 24;
  for (let i = ci; i >= 0; i--) {
    const q = trib.samples[i];
    const d = tEnd.s - q.s;
    if (d > fd) break;
    q.W = mixN(q.W, level, smoother5(1 - d / fd));
  }
  for (let i = 0; i < main.samples.length; i++) {
    const q = main.samples[i];
    const ds = q.s - md.s;
    if (ds <= -L / 2 || ds >= L / 2) continue;
    const e = 0.5 * (1 + Math.cos(2 * Math.PI * ds / L));
    q.W = mixN(q.W, level, e);
    q.openAmt = e;
    q.openSide = 0;
  }
  const up = trib.samples[Math.max(0, ci - 1)];
  let side = Math.sign((up.x - tEnd.x) * -md.ty + (up.y - tEnd.y) * md.tx);
  if (!side) side = 1;
  for (let i = 0; i < main.samples.length; i++) {
    const q = main.samples[i];
    if (q.openAmt > 0) q.openSide = side;
  }
  trib.endJ = { x: tEnd.x, y: tEnd.y, tx: tEnd.tx, ty: tEnd.ty };
  main.arms = { mainUp: md.s, mainDown: main.samples[main.samples.length - 1].s - md.s, tribUp: tEnd.s, tribDown: 0, side, L, reason };
}
function computeGrid() {
  const rivers = S.polylines.map((control, i) => buildRiver(control, i === 0 ? 1 : i === 1 ? S.sizeB : 1));
  confluenceSetup(rivers);
  const prio = riverPriority(rivers);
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
  let cutAue = 0;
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
      let pureAue = true;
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
        const nSign = (px - q0.x) * q0.nx + (py - q0.y) * q0.ny;
        const side = nSign >= 0 ? 1 : -1;
        const uLat = isFinite(bd) ? Math.sqrt(bd) : Math.hypot(px - q0.x, py - q0.y);
        let wr = 0;
        let tr = 0;
        let kwr = 0;
        let kr = 0;
        let zr = 255;
        let zw = 0;
        for (let i = Math.max(0, near - half); i <= Math.min(smp.length - 1, near + half); i++) {
          const q = smp[i];
          const ds = q.s - s0;
          const u = uLat;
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
          const oa = q.openAmt > 0 && nSign * q.openSide > 0 ? q.openAmt : 0;
          const T = targetAt(u, q, b, px, py, side);
          const TT = oa > 0 ? T * (1 - oa) + openTargetAt(u, q, b) * oa : T;
          if (!(u > q.bankEnd && u <= q.aueEnd)) pureAue = false;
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
      if (nc > 0 && pureAue && zBest === 2 && -d > cutAue) cutAue = -d;
      if (w > 0 && w < 0.002) {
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
  let bedErr = 0;
  const fpRatios = [];
  let maxLevee = 0;
  let maxSwamp = 0;
  for (const R of rivers) {
    for (const q of R.samples) {
      const err = q.W - q.depth - q.base;
      if (err > bedErr) bedErr = err;
      if (q.edgeWidth > 0) fpRatios.push(2 * q.aueEnd / q.edgeWidth);
      if (q.leveeH > maxLevee) maxLevee = q.leveeH;
      if (q.swampDrop > maxSwamp) maxSwamp = q.swampDrop;
    }
  }
  fpRatios.sort((a, b) => a - b);
  const qv = (p) => fpRatios.length ? fpRatios[Math.max(0, Math.min(fpRatios.length - 1,
    Math.round(p * (fpRatios.length - 1))))] : 0;
  const fpMed = qv(0.5);
  const fpP10 = qv(0.1);
  const fpP90 = qv(0.9);
  const r0 = rivers[0];
  let mid = null;
  let mtn = null;
  let plain = null;
  if (r0 && r0.samples.length) {
    const lo = Math.floor(r0.samples.length * 0.2);
    const hi = Math.max(lo + 1, Math.floor(r0.samples.length * 0.85));
    mid = r0.samples[Math.floor(r0.samples.length / 2)];
    mtn = r0.samples[lo];
    plain = r0.samples[lo];
    for (let i = lo; i <= hi; i++) {
      const q = r0.samples[i];
      if (q.vf > mtn.vf) mtn = q;
      if (q.vf < plain.vf) plain = q;
    }
  }
  let hsh = 2166136261;
  for (let i = 0; i < delta.length; i++) {
    const v = Math.round(delta[i] * 1e4);
    hsh = Math.imul(hsh ^ (v & 0xff), 16777619);
    hsh = Math.imul(hsh ^ ((v >> 8) & 0xff), 16777619);
  }
  const hash = (hsh >>> 0).toString(16);
  const stats = mid ? {
    W: mid.W, a: mid.a, vf: mid.vf, f: mid.f, cmax: mid.CmaxAue, depth: mid.depth,
    aM: mtn.a, vfM: mtn.vf, aP: plain.a, vfP: plain.vf, bedErr, hash,
    fpMed, fpP10, fpP90, maxLevee, maxSwamp
  } : {
    W: 0, a: 0, vf: 0, f: 0, cmax: 0, depth: 0, aM: 0, vfM: 0, aP: 0, vfP: 0, bedErr, hash,
    fpMed, fpP10, fpP90, maxLevee, maxSwamp
  };
  return {
    rivers, delta, hgt, zone, weight, gmag, lap,
    minD, maxD, maxCut: -minD, maxFill: maxD, aueCut: cutAue, edgeD,
    grad, knick, prio, stats,
    bothShare: bothCells / (GRID * GRID), filledShare: filled / (GRID * GRID)
  };
}
