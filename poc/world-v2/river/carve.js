(function (root, factory) {
  const hydro = (typeof module === 'object' && module.exports)
    ? require('../hydrology.js')
    : root.WORLD_V2_HYDRO;
  const api = factory(hydro);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_RIVER_CARVE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro) {
  'use strict';

  if (!hydro || typeof hydro.hashString !== 'function' || typeof hydro.hex8 !== 'function') {
    throw new Error('river/carve: hydrology module required (WORLD_V2_HYDRO)');
  }

  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;
  const ZONE = { NONE: 0, CORE: 1, BANK: 2, FLOODPLAIN: 3, WALL: 4 };
  const CROSS_VERTICES = 15;
  const CROSS_TRIANGLES = 28;

  const DEFAULTS = {
    worldMeters: 71000,
    verticalScaleMeters: 1000,
    minCorePx: 1.5,
    minBankPx: 0.05,
    minFloodplainPx: 0.5,
    falloffAlphaTau: 0.05,
    splineMaxStepM: 2,
    sStepMinM: 0.5,
    sStepMaxM: 2,
    taperM: 5,
    cMaxAue: 3.5,
    fMaxAue: 0.7,
    softK: 1.5,
  };

  function hashNumber(hash, value, scale) {
    hash ^= Math.round(value * scale) & 0xffffffff;
    hash = Math.imul(hash, FNV_PRIME);
    return hash >>> 0;
  }

  function clamp01(value) {
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
  }

  function sampleBilinear(field, res, x, y) {
    if (x < 0 || y < 0 || x > res - 1 || y > res - 1) return NaN;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = x0 + 1 < res ? x0 + 1 : x0;
    const y1 = y0 + 1 < res ? y0 + 1 : y0;
    const fx = x - x0;
    const fy = y - y0;
    const v00 = field[y0 * res + x0];
    const v10 = field[y0 * res + x1];
    const v01 = field[y1 * res + x0];
    const v11 = field[y1 * res + x1];
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
  }

  function smoothstep(t) {
    if (!(t > 0)) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
  }

  function smoother5(t) {
    t = clamp01(t);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function softPlus0(z, k) {
    const t = z / k;
    if (t > 20) return z;
    if (t < -20) return 0;
    return k * Math.log1p(Math.exp(t)) - k * Math.LN2;
  }

  function softClamp(x, lo, hi, k) {
    if (hi <= lo) return lo;
    if (x < lo) return lo - softPlus0(lo - x, k);
    if (x > hi) return hi + softPlus0(x - hi, k);
    return x;
  }

  function peakShape(t) {
    const s = Math.sin(Math.PI * clamp01(t));
    return s * s * (1.5 - 0.5 * s);
  }

  function valueAt(pa, pb, edge, key, t) {
    const va = pa[key] !== undefined ? pa[key] : edge[key];
    const vb = pb[key] !== undefined ? pb[key] : edge[key];
    return va + (vb - va) * t;
  }

  function catmull(p0, p1, p2, p3, t0, t1, t2, t3, tt) {
    const a1 = ((t1 - tt) / (t1 - t0)) * p0 + ((tt - t0) / (t1 - t0)) * p1;
    const a2 = ((t2 - tt) / (t2 - t1)) * p1 + ((tt - t1) / (t2 - t1)) * p2;
    const a3 = ((t3 - tt) / (t3 - t2)) * p2 + ((tt - t2) / (t3 - t2)) * p3;
    const b1 = ((t2 - tt) / (t2 - t0)) * a1 + ((tt - t0) / (t2 - t0)) * a2;
    const b2 = ((t3 - tt) / (t3 - t1)) * a2 + ((tt - t1) / (t3 - t1)) * a3;
    return ((t2 - tt) / (t2 - t1)) * b1 + ((tt - t1) / (t2 - t1)) * b2;
  }

  function buildSpline(points, mpp, dsM, minCore, minBank, minFlood) {
    const n = points.length;
    const xs = [points[0].x];
    const ys = [points[0].y];
    const knotSample = new Array(n);
    knotSample[0] = 0;
    const ds = Math.max(1, dsM);
    for (let k = 0; k < n - 1; k++) {
      const a = points[k];
      const b = points[k + 1];
      const before = k > 0 ? points[k - 1] : { x: 2 * a.x - b.x, y: 2 * a.y - b.y };
      const after = k + 2 < n ? points[k + 2] : { x: 2 * b.x - a.x, y: 2 * b.y - a.y };
      const chordM = Math.hypot(b.x - a.x, b.y - a.y) * mpp;
      let sub = Math.ceil(chordM / ds);
      if (sub < 1) sub = 1;
      else if (sub > 32) sub = 32;
      const d01 = Math.sqrt(Math.max(1e-9, Math.hypot(a.x - before.x, a.y - before.y)));
      const d12 = Math.sqrt(Math.max(1e-9, Math.hypot(b.x - a.x, b.y - a.y)));
      const d23 = Math.sqrt(Math.max(1e-9, Math.hypot(after.x - b.x, after.y - b.y)));
      const t0 = 0;
      const t1 = d01;
      const t2 = t1 + d12;
      const t3 = t2 + d23;
      for (let j = 1; j <= sub; j++) {
        const tt = t1 + (t2 - t1) * (j / sub);
        xs.push(catmull(before.x, a.x, b.x, after.x, t0, t1, t2, t3, tt));
        ys.push(catmull(before.y, a.y, b.y, after.y, t0, t1, t2, t3, tt));
      }
      knotSample[k + 1] = xs.length - 1;
    }
    const count = xs.length;
    const cum = new Float64Array(count);
    let total = 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      if (i > 0) total += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      cum[i] = total;
      if (xs[i] < minX) minX = xs[i];
      if (xs[i] > maxX) maxX = xs[i];
      if (ys[i] < minY) minY = ys[i];
      if (ys[i] > maxY) maxY = ys[i];
    }
    const knotArc = new Float64Array(n);
    for (let k = 0; k < n; k++) knotArc[k] = cum[knotSample[k]];
    const tx = new Float64Array(count);
    const ty = new Float64Array(count);
    const nx = new Float64Array(count);
    const ny = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const a = i > 0 ? i - 1 : 0;
      const b = i < count - 1 ? i + 1 : count - 1;
      let dx = xs[b] - xs[a];
      let dy = ys[b] - ys[a];
      let len = Math.hypot(dx, dy);
      if (!(len > 0)) {
        dx = 1;
        dy = 0;
        len = 1;
      }
      tx[i] = dx / len;
      ty[i] = dy / len;
      nx[i] = -ty[i];
      ny[i] = tx[i];
    }
    const W = new Float64Array(count);
    const depth = new Float64Array(count);
    const width = new Float64Array(count);
    const bankWidth = new Float64Array(count);
    const bankHeight = new Float64Array(count);
    const floodplainWidth = new Float64Array(count);
    const grade = new Float64Array(count);
    const wallWidth = new Float64Array(count);
    const coreHalf = new Float64Array(count);
    const bankOuter = new Float64Array(count);
    const aueOuter = new Float64Array(count);
    const influence = new Float64Array(count);
    let k = 0;
    for (let i = 0; i < count; i++) {
      const s = cum[i];
      while (k < n - 2 && knotArc[k + 1] < s) k++;
      const span = knotArc[k + 1] - knotArc[k];
      let t = span > 0 ? (s - knotArc[k]) / span : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const pa = points[k];
      const pb = points[k + 1];
      W[i] = valueAt(pa, pb, points, 'waterElevation', t);
      depth[i] = valueAt(pa, pb, points, 'depth', t);
      width[i] = valueAt(pa, pb, points, 'width', t);
      bankWidth[i] = valueAt(pa, pb, points, 'bankWidth', t);
      bankHeight[i] = valueAt(pa, pb, points, 'bankHeight', t);
      floodplainWidth[i] = valueAt(pa, pb, points, 'floodplainWidth', t);
      grade[i] = valueAt(pa, pb, points, 'floodplainGrade', t);
      wallWidth[i] = valueAt(pa, pb, points, 'wallWidth', t);
      coreHalf[i] = Math.max(width[i] / 2, minCore * mpp);
      bankOuter[i] = coreHalf[i] + Math.max(bankWidth[i] / 2, minBank * mpp);
      aueOuter[i] = bankOuter[i] + Math.max(floodplainWidth[i] / 2, minFlood * mpp);
      const wall = wallWidth[i] > 1e-9 ? wallWidth[i] : 1e-9;
      influence[i] = aueOuter[i] + wall;
    }
    let radiusMax = 0;
    for (let i = 0; i < count; i++) if (influence[i] > radiusMax) radiusMax = influence[i];
    radiusMax = radiusMax / mpp;
    return {
      xs: xs, ys: ys, cum: cum, tx: tx, ty: ty, nx: nx, ny: ny,
      W: W, depth: depth, width: width, bankWidth: bankWidth,
      bankHeight: bankHeight, floodplainWidth: floodplainWidth,
      grade: grade, wallWidth: wallWidth, coreHalf: coreHalf,
      bankOuter: bankOuter, aueOuter: aueOuter, influence: influence,
      count: count, total: total, radiusMax: radiusMax,
      minX: minX, minY: minY, maxX: maxX, maxY: maxY,
    };
  }

  function buildRows(line, mpp, sStepM, taperM, startFree, endFree, scale) {
    const totalPx = line.total;
    const totalM = totalPx * mpp;
    if (!(totalM > 0)) return null;
    const stepPx = sStepM / mpp;
    let nRows = Math.ceil(totalPx / stepPx) + 1;
    if (!(nRows >= 2)) nRows = 2;
    const rowX = new Float32Array(nRows);
    const rowY = new Float32Array(nRows);
    const rowNX = new Float32Array(nRows);
    const rowNY = new Float32Array(nRows);
    const rowW = new Float32Array(nRows);
    const rowDepth = new Float32Array(nRows);
    const rowBankH = new Float32Array(nRows);
    const rowGrade = new Float32Array(nRows);
    const rowCoreHalf = new Float32Array(nRows);
    const rowBankOuter = new Float32Array(nRows);
    const rowAueOuter = new Float32Array(nRows);
    const rowWallW = new Float32Array(nRows);
    const rowInfl = new Float32Array(nRows);
    const rowTaper = new Float32Array(nRows);
    const rowArcM = new Float32Array(nRows);
    let k = 0;
    for (let r = 0; r < nRows; r++) {
      const sp = totalPx * (r / (nRows - 1));
      while (k < line.count - 2 && line.cum[k + 1] < sp) k++;
      const span = line.cum[k + 1] - line.cum[k];
      let t = span > 1e-12 ? (sp - line.cum[k]) / span : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const x = line.xs[k] + (line.xs[k + 1] - line.xs[k]) * t;
      const y = line.ys[k] + (line.ys[k + 1] - line.ys[k]) * t;
      let nx = line.nx[k] + (line.nx[k + 1] - line.nx[k]) * t;
      let ny = line.ny[k] + (line.ny[k + 1] - line.ny[k]) * t;
      const nlen = Math.hypot(nx, ny);
      if (nlen > 1e-9) {
        nx /= nlen;
        ny /= nlen;
      } else {
        nx = 0;
        ny = 1;
      }
      const sM = sp * mpp;
      let taper = 1;
      if (startFree) taper *= smoothstep(sM / taperM);
      if (endFree) taper *= smoothstep((totalM - sM) / taperM);
      if (taper > 1) taper = 1;
      rowX[r] = x;
      rowY[r] = y;
      rowNX[r] = nx;
      rowNY[r] = ny;
      rowW[r] = line.W[k] + (line.W[k + 1] - line.W[k]) * t;
      rowDepth[r] = line.depth[k] + (line.depth[k + 1] - line.depth[k]) * t;
      rowBankH[r] = line.bankHeight[k] + (line.bankHeight[k + 1] - line.bankHeight[k]) * t;
      rowGrade[r] = line.grade[k] + (line.grade[k + 1] - line.grade[k]) * t;
      rowCoreHalf[r] = line.coreHalf[k] + (line.coreHalf[k + 1] - line.coreHalf[k]) * t;
      rowBankOuter[r] = line.bankOuter[k] + (line.bankOuter[k + 1] - line.bankOuter[k]) * t;
      rowAueOuter[r] = line.aueOuter[k] + (line.aueOuter[k + 1] - line.aueOuter[k]) * t;
      rowWallW[r] = line.wallWidth[k] + (line.wallWidth[k + 1] - line.wallWidth[k]) * t;
      rowInfl[r] = line.influence[k] + (line.influence[k + 1] - line.influence[k]) * t;
      rowTaper[r] = taper;
      rowArcM[r] = sM;
    }
    return {
      nRows: nRows, rowX: rowX, rowY: rowY, rowNX: rowNX, rowNY: rowNY,
      rowW: rowW, rowDepth: rowDepth, rowBankH: rowBankH, rowGrade: rowGrade,
      rowCoreHalf: rowCoreHalf, rowBankOuter: rowBankOuter,
      rowAueOuter: rowAueOuter, rowWallW: rowWallW, rowInfl: rowInfl,
      rowTaper: rowTaper, rowArcM: rowArcM, totalM: totalM,
    };
  }

  function crossSectionHeight(u, W, depth, bankH, grade, coreHalf, bankOuter, aueOuter,
    wallW, baseM, cMax, fMax, k) {
    const bedM = W - depth;
    if (u <= bankOuter) {
      let target;
      if (u <= coreHalf) target = bedM;
      else {
        const kk = (u - coreHalf) / Math.max(1e-9, bankOuter - coreHalf);
        target = bedM + bankH * kk;
      }
      return target < baseM ? target : baseM;
    }
    const aueHalf = Math.max(1e-9, aueOuter - bankOuter);
    const trend = bedM + bankH + grade * (u - bankOuter);
    if (u <= aueOuter) {
      const leveeW = Math.min(aueHalf, Math.max(4, Math.min(16, 0.15 * aueHalf)));
      const swampW = Math.min(aueHalf, Math.max(5, Math.min(30, 0.25 * aueHalf)));
      const leveeEnd = bankOuter + leveeW;
      const swampEnd = Math.min(aueOuter, leveeEnd + swampW);
      const leveeH = Math.max(0.05, Math.min(1.2, bankH * 0.4));
      const swampDrop = Math.max(0.02, Math.min(0.45, bankH * 0.2));
      let target = trend;
      if (u <= leveeEnd) {
        const t = (u - bankOuter) / Math.max(1e-6, leveeEnd - bankOuter);
        target += leveeH * peakShape(t);
      } else if (u <= swampEnd) {
        const t = (u - leveeEnd) / Math.max(1e-6, swampEnd - leveeEnd);
        const dip = smoother5(clamp01(t / 0.25))
          * (1 - smoother5(clamp01((t - 0.75) / 0.25)));
        target -= swampDrop * dip;
      }
      return softClamp(target, baseM - cMax, trend + fMax, k);
    }
    const aueTrend = bedM + bankH + grade * aueHalf;
    const t = wallW > 1e-9 ? smoother5((u - aueOuter) / wallW) : 1;
    return aueTrend + (baseM - aueTrend) * t;
  }

  function carveRivers(profile, terrain, options) {
    if (!profile || !Array.isArray(profile.edges)) {
      throw new Error('river/carve: profile result required');
    }
    if (!terrain) {
      throw new Error('river/carve: height field required');
    }
    const srcField = terrain.heightGrid || terrain.height;
    if (!srcField || !terrain.res || srcField.length !== terrain.res * terrain.res) {
      throw new Error('river/carve: height field required');
    }
    const opts = Object.assign({}, DEFAULTS, options || {});
    const started = Date.now();
    const res = terrain.res;
    if (profile.res && profile.res !== res) {
      throw new Error('river/carve: profile/terrain resolution mismatch');
    }
    const mpp = opts.worldMeters / res;
    const scale = opts.verticalScaleMeters;
    const invScale = 1 / scale;
    const invMpp = 1 / mpp;
    const minCore = opts.minCorePx / 2;
    const minBank = opts.minBankPx / 2;
    const minFlood = opts.minFloodplainPx;
    const dsM = mpp > 4 ? Math.min(32, mpp) : Math.max(1, Math.min(2, mpp));
    const sStepM = mpp > 4 ? mpp : Math.max(2, Math.min(2, mpp));
    const taperM = opts.taperM;
    const cMax = opts.cMaxAue;
    const fMax = opts.fMaxAue;
    const softK = opts.softK;
    const src = srcField;
    const height = Float32Array.from(src);
    const zone = new Uint8Array(res * res);

    let x0 = 0;
    let y0 = 0;
    let x1 = res;
    let y1 = res;
    if (opts.window) {
      x0 = Math.max(0, Math.floor(opts.window.x0));
      y0 = Math.max(0, Math.floor(opts.window.y0));
      x1 = Math.min(res, Math.ceil(opts.window.x1));
      y1 = Math.min(res, Math.ceil(opts.window.y1));
    }
    if (!(x1 > x0 && y1 > y0)) throw new Error('river/carve: empty window');

    const winW = x1 - x0;
    const winArea = winW * (y1 - y0);
    const zoneCode = new Uint8Array(winArea);
    const bestDist = new Float32Array(winArea);
    const bestH = new Float32Array(winArea);
    const bestZone = new Uint8Array(winArea);
    const bestWidth = new Float32Array(winArea);
    bestDist.fill(Infinity);
    const coverCount = new Uint8Array(winArea);
    const celToken = new Int32Array(winArea);
    celToken.fill(-1);
    const nearEnd = new Uint8Array(winArea);

    const nodeDegree = new Map();
    for (let e = 0; e < profile.edges.length; e++) {
      const edge = profile.edges[e];
      if (edge.from !== undefined && edge.from !== null) {
        nodeDegree.set(edge.from, (nodeDegree.get(edge.from) || 0) + 1);
      }
      if (edge.to !== undefined && edge.to !== null) {
        nodeDegree.set(edge.to, (nodeDegree.get(edge.to) || 0) + 1);
      }
    }
    function isFree(nodeId) {
      if (nodeId === undefined || nodeId === null) return true;
      return (nodeDegree.get(nodeId) || 0) <= 1;
    }

    let splineSamples = 0;
    let ribbonSamples = 0;
    let ribbonVertices = 0;
    let ribbonTriangles = 0;
    let ribbonEdges = 0;
    let overlapCells = 0;
    let outsideTouched = 0;
    let touched = 0;
    let maxDelta = 0;
    let falloffMin = Infinity;
    let falloffMax = 0;

    for (let e = 0; e < profile.edges.length; e++) {
      const edge = profile.edges[e];
      const points = edge.points;
      if (!Array.isArray(points) || points.length < 2) continue;
      let ex0 = Infinity;
      let ey0 = Infinity;
      let ex1 = -Infinity;
      let ey1 = -Infinity;
      for (let s = 0; s < points.length; s++) {
        if (points[s].x < ex0) ex0 = points[s].x;
        if (points[s].x > ex1) ex1 = points[s].x;
        if (points[s].y < ey0) ey0 = points[s].y;
        if (points[s].y > ey1) ey1 = points[s].y;
      }
      const reachM = ((edge.width || 0) / 2 + (edge.bankWidth || 0) / 2
        + (edge.floodplainWidth || 0) / 2 + (edge.wallWidth || 0)) / mpp + 2;
      if (ex1 + reachM < x0 || ex0 - reachM > x1) continue;
      if (ey1 + reachM < y0 || ey0 - reachM > y1) continue;
      const line = buildSpline(points, mpp, dsM, minCore, minBank, minFlood);
      if (!(line.total > 0)) continue;
      splineSamples += line.count;
      const reachPx = line.radiusMax + 2;
      if (line.maxX + reachPx < x0 || line.minX - reachPx > x1) continue;
      if (line.maxY + reachPx < y0 || line.minY - reachPx > y1) continue;
      if (edge.wallWidth < falloffMin) falloffMin = edge.wallWidth;
      if (edge.wallWidth > falloffMax) falloffMax = edge.wallWidth;
      const rows = buildRows(line, mpp, sStepM, taperM,
        isFree(edge.from), isFree(edge.to), scale);
      if (!rows) continue;
      const nRows = rows.nRows;
      const rowX = rows.rowX;
      const rowY = rows.rowY;
      const rowNX = rows.rowNX;
      const rowNY = rows.rowNY;
      const rowW = rows.rowW;
      const rowDepth = rows.rowDepth;
      const rowBankH = rows.rowBankH;
      const rowGrade = rows.rowGrade;
      const rowCoreHalf = rows.rowCoreHalf;
      const rowBankOuter = rows.rowBankOuter;
      const rowAueOuter = rows.rowAueOuter;
      const rowWallW = rows.rowWallW;
      const rowInfl = rows.rowInfl;
      const rowTaper = rows.rowTaper;
      const rowArcM = rows.rowArcM;
      const totalM = rows.totalM;
      ribbonEdges++;
      ribbonSamples += nRows;
      ribbonVertices += nRows * CROSS_VERTICES;
      ribbonTriangles += (nRows - 1) * CROSS_TRIANGLES;
      const token = e;
      for (let r = 0; r < nRows - 1; r++) {
        const ax = rowX[r];
        const ay = rowY[r];
        const bx = rowX[r + 1];
        const by = rowY[r + 1];
        const segX = bx - ax;
        const segY = by - ay;
        const segLen2 = segX * segX + segY * segY;
        if (!(segLen2 > 1e-12)) continue;
        const segLenM = Math.sqrt(segLen2) * mpp;
        const infl = rowInfl[r] > rowInfl[r + 1] ? rowInfl[r] : rowInfl[r + 1];
        const inflPx = infl * invMpp;
        let minVX = Infinity;
        let minVY = Infinity;
        let maxVX = -Infinity;
        let maxVY = -Infinity;
        for (let c = 0; c < 4; c++) {
          const rr = c < 2 ? r : r + 1;
          const off = (c & 1) === 0 ? -inflPx : inflPx;
          const vx = rowX[rr] + rowNX[rr] * off;
          const vy = rowY[rr] + rowNY[rr] * off;
          if (vx < minVX) minVX = vx;
          if (vx > maxVX) maxVX = vx;
          if (vy < minVY) minVY = vy;
          if (vy > maxVY) maxVY = vy;
        }
        const gx0 = Math.max(x0, Math.floor(minVX - 1e-6));
        const gx1 = Math.min(x1 - 1, Math.ceil(maxVX + 1e-6));
        const gy0 = Math.max(y0, Math.floor(minVY - 1e-6));
        const gy1 = Math.min(y1 - 1, Math.ceil(maxVY + 1e-6));
        if (gx0 > gx1 || gy0 > gy1) continue;
        for (let gy = gy0; gy <= gy1; gy++) {
          const relY = gy - ay;
          const rowBase = (gy - y0) * winW - x0;
          for (let gx = gx0; gx <= gx1; gx++) {
            const relX = gx - ax;
            let t = (relX * segX + relY * segY) / segLen2;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
            const cx = ax + segX * t;
            const cy = ay + segY * t;
            const dx = gx - cx;
            const dy = gy - cy;
            const dPx = Math.sqrt(dx * dx + dy * dy);
            const u = dPx * mpp;
            if (u > infl) continue;
            const W = rowW[r] + (rowW[r + 1] - rowW[r]) * t;
            const dep = rowDepth[r] + (rowDepth[r + 1] - rowDepth[r]) * t;
            const bankH = rowBankH[r] + (rowBankH[r + 1] - rowBankH[r]) * t;
            const grade = rowGrade[r] + (rowGrade[r + 1] - rowGrade[r]) * t;
            const coreHalf = rowCoreHalf[r] + (rowCoreHalf[r + 1] - rowCoreHalf[r]) * t;
            const bankOuter = rowBankOuter[r] + (rowBankOuter[r + 1] - rowBankOuter[r]) * t;
            const aueOuter = rowAueOuter[r] + (rowAueOuter[r + 1] - rowAueOuter[r]) * t;
            const wallW = rowWallW[r] + (rowWallW[r + 1] - rowWallW[r]) * t;
            const taper = 0.5 * (rowTaper[r] + rowTaper[r + 1]);
            const wi = rowBase + gx;
            const gi = gy * res + gx;
            const baseM = src[gi] * scale;
            let hM = crossSectionHeight(u, W, dep, bankH, grade,
              coreHalf, bankOuter, aueOuter, wallW, baseM, cMax, fMax, softK);
            if (taper < 1) hM = baseM + (hM - baseM) * taper;
            const hOut = hM * invScale;
            let z;
            if (u <= coreHalf) z = ZONE.CORE;
            else if (u <= bankOuter) z = ZONE.BANK;
            else if (u <= aueOuter) z = ZONE.FLOODPLAIN;
            else z = ZONE.WALL;
            const sM = rowArcM[r] + segLenM * t;
            if (sM < taperM || totalM - sM < taperM) nearEnd[wi] = 1;
            if (celToken[wi] !== token) {
              celToken[wi] = token;
              if (coverCount[wi] < 255) coverCount[wi]++;
              if (coverCount[wi] === 2) overlapCells++;
            }
            const prevD = bestDist[wi];
            if (prevD === Infinity) {
              bestDist[wi] = dPx;
              bestH[wi] = hOut;
              bestZone[wi] = z;
              bestWidth[wi] = rowW[r];
            } else if (dPx < prevD - 0.75) {
              bestDist[wi] = dPx;
              bestH[wi] = hOut;
              bestZone[wi] = z;
              bestWidth[wi] = rowW[r];
            } else if (dPx <= prevD + 0.75) {
              if (dPx < prevD) bestDist[wi] = dPx;
              if (hOut < bestH[wi] - 1e-9) {
                bestH[wi] = hOut;
                bestZone[wi] = z;
                bestWidth[wi] = rowW[r];
              }
            }
          }
        }
      }
    }

    for (let gy = y0; gy < y1; gy++) {
      let wi = (gy - y0) * winW;
      const row = gy * res;
      for (let gx = x0; gx < x1; gx++, wi++) {
        if (bestDist[wi] === Infinity) continue;
        const gi = row + gx;
        height[gi] = bestH[wi];
        zoneCode[wi] = bestZone[wi];
      }
    }

    for (let gy = y0; gy < y1; gy++) {
      let wi = (gy - y0) * winW;
      const row = gy * res;
      for (let gx = x0; gx < x1; gx++, wi++) {
        const gi = row + gx;
        zone[gi] = zoneCode[wi];
        const v = height[gi];
        if (v !== src[gi]) {
          touched++;
          if (zoneCode[wi] === ZONE.NONE) outsideTouched++;
        }
        const delta = Math.abs(v - src[gi]);
        if (delta > maxDelta) maxDelta = delta;
      }
    }

    let maxFalloffStep = 0;
    for (let gy = y0; gy < y1 - 1; gy++) {
      let wi = (gy - y0) * winW;
      const row = gy * res;
      for (let gx = x0; gx < x1 - 1; gx++, wi++) {
        if (zoneCode[wi] !== ZONE.WALL || nearEnd[wi]) continue;
        if (zoneCode[wi + 1] === ZONE.WALL && !nearEnd[wi + 1]) {
          const diff = Math.abs(height[row + gx] - height[row + gx + 1]) * scale;
          if (diff > maxFalloffStep) maxFalloffStep = diff;
        }
        if (zoneCode[wi + winW] === ZONE.WALL && !nearEnd[wi + winW]) {
          const diff = Math.abs(height[row + gx] - height[row + res + gx]) * scale;
          if (diff > maxFalloffStep) maxFalloffStep = diff;
        }
      }
    }

    let nan = 0;
    let heightSum = 0;
    let heightMin = Infinity;
    let heightMax = -Infinity;
    let maxCutAue = 0;
    let maxFillAue = 0;
    const zoneCounts = { core: 0, bank: 0, floodplain: 0, wall: 0 };
    let hash = hydro.hashString(FNV_OFFSET, 'n4c:' + String(profile.profileHash || ''));
    hash = hashNumber(hash, res, 1);
    hash = hashNumber(hash, x0, 1);
    hash = hashNumber(hash, y0, 1);
    hash = hashNumber(hash, x1, 1);
    hash = hashNumber(hash, y1, 1);
    for (let i = 0; i < height.length; i++) {
      const v = height[i];
      if (!isFinite(v)) nan++;
      if (i % 97 === 0) hash = hashNumber(hash, v, 1e9);
      heightSum += v;
      if (v < heightMin) heightMin = v;
      if (v > heightMax) heightMax = v;
      const z = zone[i];
      if (z === ZONE.CORE) zoneCounts.core++;
      else if (z === ZONE.BANK) zoneCounts.bank++;
      else if (z === ZONE.FLOODPLAIN) {
        zoneCounts.floodplain++;
        const cut = (src[i] - v) * scale;
        if (cut > maxCutAue) maxCutAue = cut;
        const fill = (v - src[i]) * scale;
        if (fill > maxFillAue) maxFillAue = fill;
      } else if (z === ZONE.WALL) zoneCounts.wall++;
    }
    hash = hashNumber(hash, heightSum, 1e6);
    hash = hashNumber(hash, nan, 1);
    hash = hashNumber(hash, touched, 1);
    hash = hashNumber(hash, splineSamples, 1);
    hash = hashNumber(hash, dsM, 1e3);
    hash = hashNumber(hash, sStepM, 1e3);
    hash = hashNumber(hash, ribbonVertices, 1);
    hash = hashNumber(hash, ribbonTriangles, 1);
    hash = hashNumber(hash, maxFalloffStep, 1e6);
    hash = hashNumber(hash, overlapCells, 1);
    hash = hashNumber(hash, outsideTouched, 1);
    hash = hashNumber(hash, maxCutAue, 1e6);

    return {
      res: res,
      profileHash: profile.profileHash,
      carveHash: hydro.hex8(hash),
      window: { x0: x0, y0: y0, x1: x1, y1: y1 },
      height: height,
      zone: zone,
      metrics: {
        metersPerPixel: mpp,
        verticalScaleMeters: scale,
        minCorePx: opts.minCorePx,
        alphaTau: opts.falloffAlphaTau,
        falloffAlphaTau: opts.falloffAlphaTau,
        sStepM: sStepM,
        splineSamples: splineSamples,
        splineStepM: dsM,
        ribbonEdges: ribbonEdges,
        ribbonSamples: ribbonSamples,
        ribbonVertices: ribbonVertices,
        ribbonTriangles: ribbonTriangles,
        crossSectionModel: 'nearest-segment',
        cMaxAueM: cMax,
        fMaxAueM: fMax,
        maxCutAueM: maxCutAue,
        maxFillAueM: maxFillAue,
        falloffWidthMinM: isFinite(falloffMin) ? falloffMin : 0,
        falloffWidthMaxM: falloffMax,
        overlapCells: overlapCells,
        outsideTouched: outsideTouched,
        touchedCells: touched,
        zoneCounts: zoneCounts,
        nan: nan,
        maxDeltaMeters: maxDelta * scale,
        maxFalloffStepM: maxFalloffStep,
        heightMin: heightMin,
        heightMax: heightMax,
        carveMs: Date.now() - started,
      },
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    ZONE: ZONE,
    carveRivers: carveRivers,
    crossSectionHeight: crossSectionHeight,
    sampleBilinear: sampleBilinear,
  };
});
