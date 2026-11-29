const { buildTerrain, applyRiverDrainage } = require('./terrain.js');
const climateApi = require('./climate.js');
const aoiApi = require('./aoi.js');

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

function sameArray(a, b, eps) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > eps) return false;
  }
  return true;
}

function analyze(aoi) {
  const size = aoi.size;
  let nan = 0;
  let waterFlatFail = 0;
  let waterSlopeFail = 0;
  let maxDetail = 0;
  let maxAdjacent = 0;
  let maxAdjacentDetail = 0;
  let water = 0;
  let land = 0;
  let detailSum2 = 0;
  let gradTotal = 0;
  let gradX2 = 0;
  let gradY2 = 0;
  const bins = new Float64Array(16);
  const distinct = new Set();
  for (let i = 0; i < aoi.height.length; i++) {
    if (!isFinite(aoi.height[i]) || !isFinite(aoi.baseHeight[i])
      || !isFinite(aoi.slope[i])) nan++;
    if (aoi.water[i]) {
      water++;
      if (aoi.height[i] !== aoi.baseHeight[i]) waterFlatFail++;
      if (aoi.slope[i] !== 0) waterSlopeFail++;
      continue;
    }
    land++;
    const signedDetail = aoi.height[i] - aoi.baseHeight[i];
    const detail = Math.abs(signedDetail);
    detailSum2 += signedDetail * signedDetail;
    distinct.add(Math.round(aoi.height[i] * 10));
    if (detail > maxDetail) maxDetail = detail;
    const x = i % size;
    const y = (i - x) / size;
    if (x + 1 < size && !aoi.water[i + 1]) {
      const d = Math.abs(aoi.height[i + 1] - aoi.height[i]);
      const dd = Math.abs((aoi.height[i + 1] - aoi.baseHeight[i + 1])
        - (aoi.height[i] - aoi.baseHeight[i]));
      if (d > maxAdjacent) maxAdjacent = d;
      if (dd > maxAdjacentDetail) maxAdjacentDetail = dd;
    }
    if (y + 1 < size && !aoi.water[i + size]) {
      const d = Math.abs(aoi.height[i + size] - aoi.height[i]);
      const dd = Math.abs((aoi.height[i + size] - aoi.baseHeight[i + size])
        - (aoi.height[i] - aoi.baseHeight[i]));
      if (d > maxAdjacent) maxAdjacent = d;
      if (dd > maxAdjacentDetail) maxAdjacentDetail = dd;
    }
    if (x > 0 && y > 0 && x + 1 < size && y + 1 < size) {
      const idxL = i - 1;
      const idxR = i + 1;
      const idxU = i - size;
      const idxD = i + size;
      const dL = aoi.water[idxL] ? 0 : aoi.height[idxL] - aoi.baseHeight[idxL];
      const dR = aoi.water[idxR] ? 0 : aoi.height[idxR] - aoi.baseHeight[idxR];
      const dU = aoi.water[idxU] ? 0 : aoi.height[idxU] - aoi.baseHeight[idxU];
      const dD = aoi.water[idxD] ? 0 : aoi.height[idxD] - aoi.baseHeight[idxD];
      const gx = (dR - dL) * 0.5;
      const gy = (dD - dU) * 0.5;
      const mag = Math.sqrt(gx * gx + gy * gy);
      if (mag > 0) {
        let angle = Math.atan2(gy, gx);
        if (angle < 0) angle += Math.PI * 2;
        bins[Math.floor(angle / (Math.PI * 2) * 16) % 16] += mag;
        gradTotal += mag;
      }
      gradX2 += gx * gx;
      gradY2 += gy * gy;
    }
  }
  let dirMaxShare = 0;
  let dirEntropy = 0;
  for (let i = 0; i < 16; i++) {
    const p = gradTotal > 0 ? bins[i] / gradTotal : 0;
    if (p > dirMaxShare) dirMaxShare = p;
    if (p > 0) dirEntropy -= p * Math.log(p);
  }
  return {
    nan: nan,
    water: water,
    waterShare: water / aoi.height.length,
    waterFlatFail: waterFlatFail,
    waterSlopeFail: waterSlopeFail,
    land: land,
    maxDetail: maxDetail,
    detailRms: land > 0 ? Math.sqrt(detailSum2 / land) : 0,
    maxAdjacent: maxAdjacent,
    maxAdjacentDetail: maxAdjacentDetail,
    distinct: distinct.size,
    dirMaxShare: dirMaxShare,
    dirEntropy: dirEntropy,
    gradRatioXY: Math.sqrt(gradX2 / Math.max(1e-12, gradY2)),
  };
}

function crossSection(aoi, river, bankFactor) {
  const dx = river.bx - river.ax;
  const dy = river.by - river.ay;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (!(len > 0)) return null;
  const px = -dy / len;
  const py = dx / len;
  const bank = Math.max(river.width * (bankFactor || 0.9), river.width * 0.5 + 4);
  let best = null;
  const ts = [0.3, 0.5, 0.7];
  for (let k = 0; k < ts.length; k++) {
    const cx = river.ax + dx * ts[k];
    const cy = river.ay + dy * ts[k];
    const lx = cx + px * bank;
    const ly = cy + py * bank;
    const rx = cx - px * bank;
    const ry = cy - py * bank;
    if (cx < 2 || cy < 2 || lx < 0 || ly < 0 || rx < 0 || ry < 0
      || cx > aoi.size - 3 || cy > aoi.size - 3
      || lx > aoi.size - 1 || ly > aoi.size - 1
      || rx > aoi.size - 1 || ry > aoi.size - 1) continue;
    const center = aoiApi.sampling.bilinear(aoi.height, aoi.size, cx, cy);
    const left = aoiApi.sampling.bilinear(aoi.height, aoi.size, lx, ly);
    const right = aoiApi.sampling.bilinear(aoi.height, aoi.size, rx, ry);
    const depth = Math.min(left, right) - center;
    if (!best || depth > best.depth) {
      best = {
        center: center,
        left: left,
        right: right,
        depth: depth,
        bank: bank,
        t: ts[k],
      };
    }
  }
  return best;
}

function pickRiver(aoi, minVolume, maxVolume) {
  let best = null;
  let bestVolume = -Infinity;
  for (let i = 0; i < aoi.rivers.length; i++) {
    const river = aoi.rivers[i];
    const mx = (river.ax + river.bx) * 0.5;
    const my = (river.ay + river.by) * 0.5;
    if (mx < 8 || my < 8 || mx > aoi.size - 9 || my > aoi.size - 9) continue;
    if (minVolume !== null && river.volume < minVolume) continue;
    if (maxVolume !== null && river.volume >= maxVolume) continue;
    if (river.volume > bestVolume) {
      bestVolume = river.volume;
      best = river;
    }
  }
  return best;
}

function clipSegmentRect(x0, y0, x1, y1, size) {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const p = [-dx, dx, -dy, dy];
  const q = [x0, size - x0, y0, size - y0];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return null;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  if (t0 > t1) return null;
  return [x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1];
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const qx = ax + dx * t - px;
  const qy = ay + dy * t - py;
  return Math.sqrt(qx * qx + qy * qy);
}

function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  function orient(px, py, qx, qy, rx, ry) {
    const value = (qx - px) * (ry - py) - (qy - py) * (rx - px);
    return value > 0 ? 1 : (value < 0 ? -1 : 0);
  }
  function onSeg(px, py, qx, qy, rx, ry) {
    return rx >= Math.min(px, qx) - 1e-9 && rx <= Math.max(px, qx) + 1e-9
      && ry >= Math.min(py, qy) - 1e-9 && ry <= Math.max(py, qy) + 1e-9;
  }
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSeg(ax, ay, bx, by, cx, cy)) return true;
  if (o2 === 0 && onSeg(ax, ay, bx, by, dx, dy)) return true;
  if (o3 === 0 && onSeg(cx, cy, dx, dy, ax, ay)) return true;
  if (o4 === 0 && onSeg(cx, cy, dx, dy, bx, by)) return true;
  return false;
}

function segmentDistanceClipped(ax, ay, bx, by, cx, cy, dx, dy, size) {
  const a = clipSegmentRect(ax, ay, bx, by, size);
  if (!a) return null;
  const b = clipSegmentRect(cx, cy, dx, dy, size);
  if (!b) return null;
  let best = pointSegmentDistance(a[0], a[1], b[0], b[1], b[2], b[3]);
  let d = pointSegmentDistance(a[2], a[3], b[0], b[1], b[2], b[3]);
  if (d < best) best = d;
  d = pointSegmentDistance(b[0], b[1], a[0], a[1], a[2], a[3]);
  if (d < best) best = d;
  d = pointSegmentDistance(b[2], b[3], a[0], a[1], a[2], a[3]);
  if (d < best) best = d;
  if (segmentsIntersect(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3])) best = 0;
  return best;
}

function aoiCrossingCheck(aoi, options) {
  const rivers = aoi.rivers;
  const size = aoi.size;
  const opts = options || {};
  const corridor = !!opts.corridor;
  const visibleOnly = !!opts.visibleOnly;
  const clearance = opts.clearance === undefined ? 0 : opts.clearance;
  let crossings = 0;
  let minDist = Infinity;
  let minCorridor = Infinity;
  let corridorConflicts = 0;
  function isVisible(river) {
    return !visibleOnly || river.display === undefined || river.display !== 0;
  }
  function sharesNode(a, b) {
    const eps = 1e-6;
    return (Math.abs(a.ax - b.ax) < eps && Math.abs(a.ay - b.ay) < eps)
      || (Math.abs(a.ax - b.bx) < eps && Math.abs(a.ay - b.by) < eps)
      || (Math.abs(a.bx - b.ax) < eps && Math.abs(a.by - b.ay) < eps)
      || (Math.abs(a.bx - b.bx) < eps && Math.abs(a.by - b.by) < eps);
  }
  function segCount(r) {
    return r.points && r.points.length >= 4 ? r.points.length / 2 - 1 : 1;
  }
  function segment(r, k) {
    if (!r.points || r.points.length < 4) return [r.ax, r.ay, r.bx, r.by];
    const n = r.points.length / 2;
    const ax = k === 0 ? r.ax : r.points[k * 2];
    const ay = k === 0 ? r.ay : r.points[k * 2 + 1];
    const bx = k === n - 1 ? r.bx : r.points[(k + 1) * 2];
    const by = k === n - 1 ? r.by : r.points[(k + 1) * 2 + 1];
    return [ax, ay, bx, by];
  }
  for (let i = 0; i < rivers.length; i++) {
    if (!isVisible(rivers[i])) continue;
    for (let j = i + 1; j < rivers.length; j++) {
      if (!isVisible(rivers[j])) continue;
      if (sharesNode(rivers[i], rivers[j])) continue;
      const an = segCount(rivers[i]);
      const bn = segCount(rivers[j]);
      for (let a = 0; a < an; a++) {
        const sa = segment(rivers[i], a);
        for (let b = 0; b < bn; b++) {
          const sb = segment(rivers[j], b);
          const dist = segmentDistanceClipped(sa[0], sa[1], sa[2], sa[3],
            sb[0], sb[1], sb[2], sb[3], size);
          if (dist === null) continue;
          if (dist < minDist) minDist = dist;
          if (dist <= 1e-9) crossings++;
          if (corridor) {
            const corridorDist = dist
              - ((rivers[i].width || 0) + (rivers[j].width || 0)) * 0.5;
            if (corridorDist < minCorridor) minCorridor = corridorDist;
            if (dist > 1e-9 && corridorDist < clearance - 1e-9) corridorConflicts++;
          }
        }
      }
    }
  }
  return {
    crossings: crossings,
    minDist: minDist,
    minCorridor: corridor ? minCorridor : minDist,
    corridorConflicts: corridorConflicts,
  };
}

function segmentIntersectionPoint(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-12) return null;
  const qx = cx - ax;
  const qy = cy - ay;
  const t = (qx * sy - qy * sx) / denom;
  const u = (qx * ry - qy * rx) / denom;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return [ax + rx * t, ay + ry * t];
}

function sharedPoint(a, b) {
  const eps = 1e-6;
  if (Math.abs(a.ax - b.ax) < eps && Math.abs(a.ay - b.ay) < eps) return [a.ax, a.ay];
  if (Math.abs(a.ax - b.bx) < eps && Math.abs(a.ay - b.by) < eps) return [a.ax, a.ay];
  if (Math.abs(a.bx - b.ax) < eps && Math.abs(a.by - b.ay) < eps) return [a.bx, a.by];
  if (Math.abs(a.bx - b.bx) < eps && Math.abs(a.by - b.by) < eps) return [a.bx, a.by];
  return null;
}

function countDrawnCrossings(aoi, nodeExclusion) {
  const rivers = aoi.rivers;
  const exclusion = nodeExclusion === undefined ? 6 : nodeExclusion;
  let count = 0;
  function segCount(river) {
    return river.points && river.points.length >= 4 ? river.points.length / 2 - 1 : 1;
  }
  function segment(river, k) {
    if (!river.points || river.points.length < 4) return [river.ax, river.ay, river.bx, river.by];
    const n = river.points.length / 2;
    const ax = k === 0 ? river.ax : river.points[k * 2];
    const ay = k === 0 ? river.ay : river.points[k * 2 + 1];
    const bx = k === n - 1 ? river.bx : river.points[(k + 1) * 2];
    const by = k === n - 1 ? river.by : river.points[(k + 1) * 2 + 1];
    return [ax, ay, bx, by];
  }
  for (let i = 0; i < rivers.length; i++) {
    if (!((rivers[i].width || 0) > 0)) continue;
    for (let j = i + 1; j < rivers.length; j++) {
      if (!((rivers[j].width || 0) > 0)) continue;
      const shared = sharedPoint(rivers[i], rivers[j]);
      for (let a = 0; a < segCount(rivers[i]); a++) {
        const sa = segment(rivers[i], a);
        for (let b = 0; b < segCount(rivers[j]); b++) {
          const sb = segment(rivers[j], b);
          if (!segmentsIntersect(sa[0], sa[1], sa[2], sa[3],
            sb[0], sb[1], sb[2], sb[3])) continue;
          if (shared) {
            const point = segmentIntersectionPoint(sa[0], sa[1], sa[2], sa[3],
              sb[0], sb[1], sb[2], sb[3]);
            if (point) {
              const dx = point[0] - shared[0];
              const dy = point[1] - shared[1];
              if (dx * dx + dy * dy <= exclusion * exclusion) continue;
            }
          }
          count++;
        }
      }
    }
  }
  return count;
}

function pairDrawnCrossings(aoi, edgeA, edgeB, nodeExclusion) {
  const rivers = aoi.rivers;
  const exclusion = nodeExclusion === undefined ? 6 : nodeExclusion;
  const first = rivers[findIndexEdge(rivers, edgeA)];
  const second = rivers[findIndexEdge(rivers, edgeB)];
  if (!first || !second) return -1;
  const shared = sharedPoint(first, second);
  let count = 0;
  function segCount(river) {
    return river.points && river.points.length >= 4 ? river.points.length / 2 - 1 : 1;
  }
  function seg(river, k) {
    if (!river.points || river.points.length < 4) return [river.ax, river.ay, river.bx, river.by];
    const n = river.points.length / 2;
    const ax = k === 0 ? river.ax : river.points[k * 2];
    const ay = k === 0 ? river.ay : river.points[k * 2 + 1];
    const bx = k === n - 1 ? river.bx : river.points[(k + 1) * 2];
    const by = k === n - 1 ? river.by : river.points[(k + 1) * 2 + 1];
    return [ax, ay, bx, by];
  }
  for (let a = 0; a < segCount(first); a++) {
    const sa = seg(first, a);
    for (let b = 0; b < segCount(second); b++) {
      const sb = seg(second, b);
      if (!segmentsIntersect(sa[0], sa[1], sa[2], sa[3],
        sb[0], sb[1], sb[2], sb[3])) continue;
      if (shared) {
        const point = segmentIntersectionPoint(sa[0], sa[1], sa[2], sa[3],
          sb[0], sb[1], sb[2], sb[3]);
        if (point) {
          const dx = point[0] - shared[0];
          const dy = point[1] - shared[1];
          if (dx * dx + dy * dy <= exclusion * exclusion) continue;
        }
      }
      count++;
    }
  }
  return count;
}

function findIndexEdge(rivers, edge) {
  for (let i = 0; i < rivers.length; i++) {
    const r = rivers[i];
    if ((r.a === edge[0] && r.b === edge[1]) || (r.a === edge[1] && r.b === edge[0])) {
      return i;
    }
  }
  return -1;
}

const saoi9Preset = {
  microreliefMeters: 0.6,
  structureStrength: 1,
  structureFbmStrength: 0.38,
  structureRidgeStrength: 1,
  structureValleyStrength: 0.34,
  structureBillowStrength: 0,
  structureWarpStrength: 0.18,
  erosionStrength: 0.15,
  erosionIterations: 10,
  riverDepthScale: 0.5,
  riverDepthMaxM: 5,
  erosionHardness: 0,
  sedimentCapacityM: 0,
  talusStrength: 0,
  depositionStrength: 0,
  smoothStrength: 0,
  smoothRadius: 2,
  valleyBlendStrength: 0,
  terrainCutoffM: 0,
  riverWidthScale: 1,
  riverDensityMinOrder: 3,
  riverDensityScoreMin: 3.2,
  riverProfileCarve: true,
  riverCrossingGate: 'liang-barsky',
  riverCarveZoneFactor: 8,
  riverCarveCoreMinM: 1,
  riverCarveCoreMaxM: 3,
  riverProfileMinDropM: 0.05,
  riverCrossingNodeExclusionM: 6,
};

const quickFlag = process.argv.slice(2).filter(function (arg) {
  return arg === '--quick' || arg.indexOf('--quick=') === 0;
})[0];
if (quickFlag !== undefined) {
  const quickGroup = quickFlag.indexOf('=') >= 0
    ? quickFlag.slice(quickFlag.indexOf('=') + 1) : 'water';
  if (quickGroup !== 'water' && quickGroup !== 'shade'
    && quickGroup !== 'structure') {
    console.log(`QUICK_FAIL unbekannte gruppe ${quickGroup}`);
    process.exit(1);
  }
  const tQuick = performance.now();
  if (quickGroup === 'shade') {
    function contourMotion(field, water, size, interval, spacing) {
      const result = { turn: 0, reversals: 0, samples: 0 };
      if (!(interval > 0) || size < 3 || !(spacing > 0)) return result;
      const invSpacing = 1 / spacing;
      let samples = 0;
      let turnSum = 0;
      let reversals = 0;
      let pairs = 0;
      for (let y = 1; y < size - 1; y++) {
        const row = y * size;
        for (let x = 1; x < size - 1; x++) {
          const idx = row + x;
          if (water[idx] || water[idx - 1] || water[idx + 1]
            || water[idx - size] || water[idx + size]) continue;
          const center = field[idx];
          const level = Math.floor(center / interval);
          if (Math.floor(field[idx - 1] / interval) === level
            && Math.floor(field[idx + 1] / interval) === level
            && Math.floor(field[idx - size] / interval) === level
            && Math.floor(field[idx + size] / interval) === level) continue;
          const hx = (field[idx + 1] - field[idx - 1]) * 0.5 * invSpacing;
          const hy = (field[idx + size] - field[idx - size]) * 0.5 * invSpacing;
          const grad2 = hx * hx + hy * hy;
          if (!(grad2 > 1e-10)) continue;
          const hxx = (field[idx + 1] + field[idx - 1] - 2 * center)
            * invSpacing * invSpacing;
          const hyy = (field[idx + size] + field[idx - size] - 2 * center)
            * invSpacing * invSpacing;
          const hxy = (field[idx + size + 1] - field[idx + size - 1]
            - field[idx - size + 1] + field[idx - size - 1])
            * 0.25 * invSpacing * invSpacing;
          const numerator = Math.abs(hx * hx * hyy - 2 * hx * hy * hxy
            + hy * hy * hxx);
          const curvature = numerator / Math.pow(grad2, 1.5);
          samples++;
          turnSum += curvature * 50 * 180 / Math.PI;
          const tangent = Math.atan2(hx, -hy);
          const nx = idx + 1;
          if (!water[nx] && !water[nx + 1] && !water[nx - 1]
            && !water[nx + size] && !water[nx - size]) {
            const nlevel = Math.floor(field[nx] / interval);
            if (Math.floor(field[nx - 1] / interval) !== nlevel
              || Math.floor(field[nx + 1] / interval) !== nlevel
              || Math.floor(field[nx - size] / interval) !== nlevel
              || Math.floor(field[nx + size] / interval) !== nlevel) {
              const nhx = (field[nx + 1] - field[nx - 1]) * 0.5 * invSpacing;
              const nhy = (field[nx + size] - field[nx - size]) * 0.5 * invSpacing;
              if (nhx * nhx + nhy * nhy > 1e-10) {
                let delta = Math.atan2(nhx, -nhy) - tangent;
                if (delta > Math.PI) delta -= Math.PI * 2;
                else if (delta < -Math.PI) delta += Math.PI * 2;
                if (Math.abs(delta) > Math.PI * 0.5) reversals++;
                pairs++;
              }
            }
          }
          const ny = idx + size;
          if (!water[ny] && !water[ny + 1] && !water[ny - 1]
            && !water[ny + size] && !water[ny - size]) {
            const nlevel = Math.floor(field[ny] / interval);
            if (Math.floor(field[ny - 1] / interval) !== nlevel
              || Math.floor(field[ny + 1] / interval) !== nlevel
              || Math.floor(field[ny - size] / interval) !== nlevel
              || Math.floor(field[ny + size] / interval) !== nlevel) {
              const nhx = (field[ny + 1] - field[ny - 1]) * 0.5 * invSpacing;
              const nhy = (field[ny + size] - field[ny - size]) * 0.5 * invSpacing;
              if (nhx * nhx + nhy * nhy > 1e-10) {
                let delta = Math.atan2(nhx, -nhy) - tangent;
                if (delta > Math.PI) delta -= Math.PI * 2;
                else if (delta < -Math.PI) delta += Math.PI * 2;
                if (Math.abs(delta) > Math.PI * 0.5) reversals++;
                pairs++;
              }
            }
          }
        }
      }
      result.samples = samples;
      result.turn = samples > 0 ? turnSum / samples : 0;
      result.reversals = pairs > 0 ? reversals / (pairs * spacing / 100) : 0;
      return result;
    }
    const shadeTerrain = buildTerrain({ seed: 7, res: 1024, radius: 2 });
    const shadeClimate = climateApi.buildClimate({
      terrain: shadeTerrain, seed: 7, res: 1024,
    });
    const shadeOptions = Object.assign({
      terrain: shadeTerrain, nodes: shadeTerrain.nodes, climate: shadeClimate,
      seed: 7, cx: 704, cy: 320, size: 512, microreliefMeters: 0.6,
      contours: true, riverPipeline: 'legacy',
    }, saoi9Preset);
    const shadeAoi = aoiApi.buildAOI(shadeOptions);
    const neutralAoi = aoiApi.buildAOI(Object.assign({}, shadeOptions, {
      contours: false,
    }));
    const rawMotion = contourMotion(shadeAoi.height, shadeAoi.water, 512, 10, 1);
    const smoothMotion = contourMotion(shadeAoi.shadeHeight,
      shadeAoi.water, 512, 10, 1);
    check(smoothMotion.turn < rawMotion.turn
      && smoothMotion.reversals <= rawMotion.reversals,
      'shade/contour ruhiger',
      `turn ${rawMotion.turn.toFixed(1)} -> ${smoothMotion.turn.toFixed(1)} · rev ${rawMotion.reversals.toFixed(2)} -> ${smoothMotion.reversals.toFixed(2)}`);
    const expectedContours = aoiApi.buildContours(shadeAoi.height,
      shadeAoi.water, 512, 10, 512);
    check(shadeAoi.contours && shadeAoi.contours.segmentCount > 0
      && shadeAoi.contours.segmentCount === expectedContours.segmentCount,
      'shade konturen deterministisch',
      `${shadeAoi.contours ? shadeAoi.contours.segmentCount : 0} segmente`);
    check(shadeAoi.metrics.cliffShare >= neutralAoi.metrics.cliffShare * 0.95,
      'shade klippen >= 95 %',
      `${(shadeAoi.metrics.cliffShare * 100).toFixed(2)} % >= ${(neutralAoi.metrics.cliffShare * 100).toFixed(2)} % × 0.95`);
    check(sameArray(shadeAoi.water, neutralAoi.water, 0)
      && sameArray(shadeAoi.height, neutralAoi.height, 0),
      'shade wasser unveraendert',
      `water ${shadeAoi.water.length} · height ${shadeAoi.height.length}`);
    const shadeChunk = aoiApi.buildChunkAOI(Object.assign({
      terrain: shadeTerrain, nodes: shadeTerrain.nodes, climate: shadeClimate,
      seed: 7, noiseStrength: 1, chunkX: 621, chunkY: 47, contourInterval: 10,
    }, saoi9Preset));
    console.log(`INFO  shade neutral hash=${neutralAoi.hash} aoi hash=${shadeAoi.hash} chunk hash=${shadeChunk.hash}`);
    console.log(`INFO  shade chunk shade-height=${shadeChunk.shadeHeight ? shadeChunk.shadeHeight.length : 0} shade-base=${shadeChunk.shadeBase ? shadeChunk.shadeBase.length : 0}`);
    const quickMs = performance.now() - tQuick;
    console.log(`INFO  quick dauer ${quickMs.toFixed(0)} ms`);
    if (fail === 0) {
      console.log('QUICK_OK');
    } else {
      console.log(`QUICK_FAIL ${fail}`);
    }
    process.exit(fail === 0 ? 0 : 1);
  }
  if (quickGroup === 'structure') {
    const structTerrain = buildTerrain({ seed: 7, res: 1024, radius: 2 });
    const structClimate = climateApi.buildClimate({
      terrain: structTerrain, seed: 7, res: 1024,
    });
    const structBase = Object.assign({
      terrain: structTerrain, nodes: structTerrain.nodes, climate: structClimate,
      seed: 7, cx: 704, cy: 320, size: 512, microreliefMeters: 0.6,
      riverPipeline: 'legacy',
    }, saoi9Preset);
    const newAoi = aoiApi.buildAOI(structBase);
    const newAoiAgain = aoiApi.buildAOI(structBase);
    const oldAoi = aoiApi.buildAOI(Object.assign({}, structBase, {
      structureRidgeWavelengthM: 150,
      structureValleyWavelengthM: 190,
      structureWarpWavelengthM: 320,
      structureWarpAmplitudeM: 52.5,
      structureLacunarity: 2,
    }));
    const sp = newAoi.params;
    check(sp.structureRidgeWavelengthM < sp.structureValleyWavelengthM
      && sp.structureValleyWavelengthM < sp.structureWarpWavelengthM
      && sp.structureWarpWavelengthM < sp.structureWavelengthM
      && sp.structureRidgeWavelengthM === 380
      && sp.structureValleyWavelengthM === 460
      && sp.structureWarpWavelengthM === 700
      && sp.structureWavelengthM === 720
      && Math.abs(sp.structureLacunarity - 1.7) < 1e-9,
      'struktur baender getrennt',
      `ridge ${sp.structureRidgeWavelengthM} < valley ${sp.structureValleyWavelengthM} < warp ${sp.structureWarpWavelengthM} < fbm ${sp.structureWavelengthM} · lac ${sp.structureLacunarity}`);
    check(sp.structureWarpAmplitudeM === 15,
      'struktur warp amplitude entkoppelt',
      `warpAmp ${sp.structureWarpAmplitudeM} m · ridge ${sp.structureRidgeWavelengthM} m`);
    check(newAoi.metrics.ridgeShare > 0.15
      && newAoi.metrics.valleyShare > 0.15
      && newAoi.metrics.ridgeValleyRatio > 0.3,
      'struktur ruecken und taeler messbar',
      `ridge ${(newAoi.metrics.ridgeShare * 100).toFixed(1)} % · valley ${(newAoi.metrics.valleyShare * 100).toFixed(1)} % · ratio ${newAoi.metrics.ridgeValleyRatio.toFixed(2)}`);
    check(newAoi.metrics.directionEntropy > 1.9
      && newAoi.metrics.directionPeakShare < 0.4,
      'struktur richtungsvielfalt ohne zeilenachse',
      `entropy ${newAoi.metrics.directionEntropy.toFixed(2)} · peak ${newAoi.metrics.directionPeakShare.toFixed(3)}`);
    check(newAoi.metrics.contourTurnDegPer50m <= oldAoi.metrics.contourTurnDegPer50m + 0.5
      && newAoi.metrics.contourReversalsPer100m
        <= oldAoi.metrics.contourReversalsPer100m + 0.05,
      'struktur kontur ruhiger/bleibt',
      `turn ${oldAoi.metrics.contourTurnDegPer50m.toFixed(1)} -> ${newAoi.metrics.contourTurnDegPer50m.toFixed(1)} · rev ${oldAoi.metrics.contourReversalsPer100m.toFixed(2)} -> ${newAoi.metrics.contourReversalsPer100m.toFixed(2)}`);
    check(newAoi.metrics.cliffShare >= oldAoi.metrics.cliffShare * 0.95,
      'struktur klippen >= 95 %',
      `${(newAoi.metrics.cliffShare * 100).toFixed(2)} % >= ${(oldAoi.metrics.cliffShare * 100).toFixed(2)} % × 0.95`);
    check(newAoi.hash === newAoiAgain.hash,
      'struktur determinismus', `${newAoi.hash}/${newAoiAgain.hash}`);
    console.log(`INFO  struktur hashes new=${newAoi.hash} old=${oldAoi.hash}`);
    console.log(`INFO  struktur shares fbm/ridge/valley=${(newAoi.metrics.structureFbmShare * 100).toFixed(1)}/${(newAoi.metrics.structureRidgeShare * 100).toFixed(1)}/${(newAoi.metrics.structureValleyShare * 100).toFixed(1)} % turn=${newAoi.metrics.contourTurnDegPer50m.toFixed(1)} rev=${newAoi.metrics.contourReversalsPer100m.toFixed(2)} cliff=${(newAoi.metrics.cliffShare * 100).toFixed(2)} %`);
    const quickMs = performance.now() - tQuick;
    console.log(`INFO  quick dauer ${quickMs.toFixed(0)} ms`);
    if (fail === 0) {
      console.log('QUICK_OK');
    } else {
      console.log(`QUICK_FAIL ${fail}`);
    }
    process.exit(fail === 0 ? 0 : 1);
  }
  const quickTerrain = buildTerrain({ seed: 7, res: 1024, radius: 2 });
  const quickClimate = climateApi.buildClimate({
    terrain: quickTerrain, seed: 7, res: 1024,
  });
  function quickBuild(extra) {
    return aoiApi.buildChunkAOI(Object.assign({
      terrain: quickTerrain,
      nodes: quickTerrain.nodes,
      climate: quickClimate,
      seed: 7,
      noiseStrength: 1,
      contourInterval: 5,
      riverPipeline: 'legacy',
    }, extra || {}));
  }
  const quickLegacy = quickBuild({ chunkX: 621, chunkY: 47 });
  const quickLegacyAgain = quickBuild({ chunkX: 621, chunkY: 47 });
  const quickPreset = quickBuild(Object.assign({ chunkX: 504, chunkY: 499 }, saoi9Preset));
  const quickPresetAgain = quickBuild(Object.assign({ chunkX: 504, chunkY: 499 }, saoi9Preset));
  const quickLegacyMetrics = quickLegacy.metrics;
  const quickPresetMetrics = quickPreset.metrics;
  const quickAoi = aoiApi.buildAOI(Object.assign({
    terrain: quickTerrain, nodes: quickTerrain.nodes, climate: quickClimate,
    seed: 7, cx: 704, cy: 320, size: 512, microreliefMeters: 0.6,
  }, saoi9Preset, { riverPipeline: 'legacy' }));
  const quickAoiV2 = aoiApi.buildAOI(Object.assign({
    terrain: quickTerrain, nodes: quickTerrain.nodes, climate: quickClimate,
    seed: 7, cx: 704, cy: 320, size: 512, microreliefMeters: 0.6,
  }, saoi9Preset, { riverPipeline: 'v2' }));
  const quickW5 = aoiApi.buildAOI(Object.assign({
    terrain: quickTerrain, nodes: quickTerrain.nodes, climate: quickClimate,
    seed: 7, cx: 704, cy: 320, size: 512, microreliefMeters: 0.6,
  }, saoi9Preset, { riverDensityMinOrder: 2, riverDensityScoreMin: 2.4,
    riverPipeline: 'legacy' }));
  function riverStraightShare(list, maxTurnDeg) {
    let turns = 0;
    let straight = 0;
    for (let i = 0; i < list.length; i++) {
      const points = list[i].points;
      if (!points || points.length < 8) continue;
      for (let k = 2; k + 3 < points.length; k += 2) {
        const ax = points[k] - points[k - 2];
        const ay = points[k + 1] - points[k - 1];
        const bx = points[k + 2] - points[k];
        const by = points[k + 3] - points[k + 1];
        const la = Math.sqrt(ax * ax + ay * ay);
        const lb = Math.sqrt(bx * bx + by * by);
        if (!(la > 1e-9) || !(lb > 1e-9)) continue;
        let dot = (ax * bx + ay * by) / (la * lb);
        dot = dot > 1 ? 1 : (dot < -1 ? -1 : dot);
        turns++;
        if (Math.acos(dot) * 180 / Math.PI < maxTurnDeg) straight++;
      }
    }
    return turns > 0 ? straight / turns : 0;
  }

  check(aoiApi.riverWater.aaPx === 2 && aoiApi.riverWater.rasterHalfMinPx === 1,
    'quick wasserband parameter',
    `aaPx=${aoiApi.riverWater.aaPx} rasterHalfMinPx=${aoiApi.riverWater.rasterHalfMinPx}`);

  check(quickAoi.metrics.waterBandMinWidthPx >= 2 && quickAoi.metrics.waterBandMinWidthPx < 3,
    'quick wasserband mindestbreite 2 px',
    `minW=${quickAoi.metrics.waterBandMinWidthPx.toFixed(2)} px`);
  console.log(`INFO  quick aoi minW=${quickAoi.metrics.waterBandMinWidthPx.toFixed(2)} cells=${quickAoi.metrics.waterBandCells} covMean=${quickAoi.metrics.waterCoverageMean.toFixed(3)}`);

  const quickSystem = quickTerrain.riverSystem;
  check(aoiApi.riverPipelineDefault === 'v2',
    'quick riverPipeline default v2', aoiApi.riverPipelineDefault);
  check(!!quickSystem && quickSystem.pipeline === 'v2'
    && /^[0-9a-f]{8}$/.test(quickSystem.hash),
    'quick globales v2 riverSystem', quickSystem ? quickSystem.hash : 'missing');
  check(quickSystem.profile.uphillSegments === 0,
    'quick v2 uphill 0', String(quickSystem.profile.uphillSegments));
  check(quickSystem.geometry.crossings === undefined
    || quickSystem.geometry.crossings === 0,
    'quick v2 crossings 0', String(quickSystem.geometry.crossings));
  check(quickSystem.water.bandIsolatedCells === 0,
    'quick v2 keine isolierten wasserzellen',
    String(quickSystem.water.bandIsolatedCells));
  check(quickSystem.geometry.sinuosityMean >= 1.05
    && quickSystem.geometry.sinuosityMean <= 1.6,
    'quick v2 sinuositaet', quickSystem.geometry.sinuosityMean.toFixed(3));
  check(quickAoiV2.metrics.waterBandCells > 0
    && quickAoiV2.metrics.waterBandMinWidthPx >= 2
    && quickAoiV2.metrics.waterBandIsolatedCells === 0
    && quickAoiV2.metrics.waterBandComponents >= 1
    && quickAoiV2.metrics.waterCoverageMean >= 0.5,
    'quick v2 wasserband global',
    `cells=${quickAoiV2.metrics.waterBandCells} minW=${quickAoiV2.metrics.waterBandMinWidthPx.toFixed(2)} iso=${quickAoiV2.metrics.waterBandIsolatedCells} comp=${quickAoiV2.metrics.waterBandComponents} mean=${quickAoiV2.metrics.waterCoverageMean.toFixed(3)}`);

  check(quickLegacyMetrics.waterBandCells > 0
    && quickLegacyMetrics.waterBandMinWidthPx >= 3
    && quickLegacyMetrics.waterBedMarginPx >= 0
    && quickLegacyMetrics.waterHiddenStreamCells === 0,
    'quick wasserband legacy breite und bett',
    `cells=${quickLegacyMetrics.waterBandCells} minW=${quickLegacyMetrics.waterBandMinWidthPx.toFixed(2)} bed=${quickLegacyMetrics.waterBedMarginPx.toFixed(2)} hidden=${quickLegacyMetrics.waterHiddenStreamCells}`);

  check(quickLegacyMetrics.waterBandIsolatedCells === 0
    && quickLegacyMetrics.waterBandComponents >= 1
    && quickLegacyMetrics.waterBandLargestShare >= 0.9
    && quickLegacyMetrics.waterBandNarrowCells <= quickLegacyMetrics.waterBandComponents * 4
    && quickLegacyMetrics.waterBandThinCells <= quickLegacyMetrics.waterBandComponents * 2,
    'quick wasserband legacy konnektivitaet',
    `iso=${quickLegacyMetrics.waterBandIsolatedCells} comp=${quickLegacyMetrics.waterBandComponents} largest=${quickLegacyMetrics.waterBandLargestShare.toFixed(4)} narrow=${quickLegacyMetrics.waterBandNarrowCells} thin=${quickLegacyMetrics.waterBandThinCells}`);

  check(quickLegacyMetrics.waterCoverageSum >= quickLegacyMetrics.waterBandCells * 0.85
    && quickLegacyMetrics.waterCoverageSum <= quickLegacyMetrics.waterBandCells * 1.2
    && quickLegacyMetrics.waterCoverageMean >= 0.5
    && quickLegacyMetrics.waterCoverageMean <= 1,
    'quick wasserband legacy coverage',
    `sum=${quickLegacyMetrics.waterCoverageSum.toFixed(2)}/${quickLegacyMetrics.waterBandCells} mean=${quickLegacyMetrics.waterCoverageMean.toFixed(3)}`);

  check(quickPresetMetrics.waterBandCells > 0
    && quickPresetMetrics.waterBandMinWidthPx >= 3
    && quickPresetMetrics.waterBedMarginPx >= 0
    && quickPresetMetrics.waterHiddenStreamCells > 0,
    'quick wasserband preset breite und bett',
    `cells=${quickPresetMetrics.waterBandCells} minW=${quickPresetMetrics.waterBandMinWidthPx.toFixed(2)} bed=${quickPresetMetrics.waterBedMarginPx.toFixed(2)} hidden=${quickPresetMetrics.waterHiddenStreamCells}`);

  check(quickPresetMetrics.waterBandIsolatedCells === 0
    && quickPresetMetrics.waterBandComponents >= 1
    && quickPresetMetrics.waterBandLargestShare >= 0.9
    && quickPresetMetrics.waterBandNarrowCells <= quickPresetMetrics.waterBandComponents * 4
    && quickPresetMetrics.waterBandThinCells <= quickPresetMetrics.waterBandComponents * 2,
    'quick wasserband preset konnektivitaet',
    `iso=${quickPresetMetrics.waterBandIsolatedCells} comp=${quickPresetMetrics.waterBandComponents} largest=${quickPresetMetrics.waterBandLargestShare.toFixed(4)} narrow=${quickPresetMetrics.waterBandNarrowCells} thin=${quickPresetMetrics.waterBandThinCells}`);

  check(quickPresetMetrics.waterCoverageSum >= quickPresetMetrics.waterBandCells * 0.85
    && quickPresetMetrics.waterCoverageSum <= quickPresetMetrics.waterBandCells * 1.2
    && quickPresetMetrics.waterCoverageMean >= 0.5
    && quickPresetMetrics.waterCoverageMean <= 1,
    'quick wasserband preset coverage',
    `sum=${quickPresetMetrics.waterCoverageSum.toFixed(2)}/${quickPresetMetrics.waterBandCells} mean=${quickPresetMetrics.waterCoverageMean.toFixed(3)}`);

  check(quickLegacy.hash === quickLegacyAgain.hash
    && sameArray(quickLegacy.waterBand, quickLegacyAgain.waterBand, 0)
    && sameArray(quickLegacy.waterCoverage, quickLegacyAgain.waterCoverage, 0),
    'quick wasserband legacy determinismus',
    `${quickLegacy.hash}/${quickLegacyAgain.hash}`);

  check(quickPreset.hash === quickPresetAgain.hash
    && sameArray(quickPreset.waterBand, quickPresetAgain.waterBand, 0)
    && sameArray(quickPreset.waterCoverage, quickPresetAgain.waterCoverage, 0),
    'quick wasserband preset determinismus',
    `${quickPreset.hash}/${quickPresetAgain.hash}`);

  console.log(`INFO  quick legacy minW=${quickLegacyMetrics.waterBandMinWidthPx.toFixed(2)} cells=${quickLegacyMetrics.waterBandCells} iso=${quickLegacyMetrics.waterBandIsolatedCells} comp=${quickLegacyMetrics.waterBandComponents} hidden=${quickLegacyMetrics.waterHiddenStreamCells}`);
  console.log(`INFO  quick preset minW=${quickPresetMetrics.waterBandMinWidthPx.toFixed(2)} cells=${quickPresetMetrics.waterBandCells} iso=${quickPresetMetrics.waterBandIsolatedCells} comp=${quickPresetMetrics.waterBandComponents} hidden=${quickPresetMetrics.waterHiddenStreamCells}`);

  const w5Drain = applyRiverDrainage(quickTerrain, quickClimate,
    quickTerrain.nodes, { minOrder: 2, scoreMin: 2.4 });
  const w5DrainShare = w5Drain.riverDisplayShare;
  const w5DrainDensity = w5Drain.riverDisplayDensity;
  const w5Base = applyRiverDrainage(quickTerrain, quickClimate,
    quickTerrain.nodes, { minOrder: 2, scoreMin: 2.0 });
  const w5BaseShare = w5Base.riverDisplayShare;
  const w5BaseDensity = w5Base.riverDisplayDensity;
  const w5Visible = quickW5.rivers.filter(function (river) { return river.display; });
  const w5VisibleStraight = riverStraightShare(w5Visible, 15);
  const w5OldVisible = quickAoi.rivers.filter(function (river) { return river.display; });
  const w5OldVisibleStraight = riverStraightShare(w5OldVisible, 15);
  const w5BandTiles = Math.round(quickW5.metrics.waterBandMinWidthPx);

  check(w5DrainShare > 0 && w5DrainShare < w5BaseShare * 0.75
    && w5DrainDensity > 0 && w5DrainDensity < w5BaseDensity * 0.75,
    'w5 sichtbare dichte gedrosselt',
    `${(w5DrainShare * 100).toFixed(2)} % / ${w5DrainDensity.toFixed(1)} < ${(w5BaseShare * 100).toFixed(2)} % / ${w5BaseDensity.toFixed(1)} x 0.75`);

  check(quickW5.metrics.invisibleRiverMaxCutM < 0.3
    && quickW5.metrics.invisibleRiverBroadCount === 0,
    'w5 trockene rinnen flach',
    `${quickW5.metrics.invisibleRiverMaxCutM.toFixed(3)} m < 0.30 m · breit ${quickW5.metrics.invisibleRiverBroadCount}`);

  check(quickW5.metrics.waterBandCells > 0
    && w5BandTiles >= 1 && w5BandTiles <= 2,
    'w5 sichtbare rinnen 1-2 tiles',
    `minW=${quickW5.metrics.waterBandMinWidthPx.toFixed(2)} px -> ${w5BandTiles} tiles · cells=${quickW5.metrics.waterBandCells}`);

  check(w5VisibleStraight < w5OldVisibleStraight - 0.01,
    'w5 gerade strecken anteil sinkt',
    `${(w5VisibleStraight * 100).toFixed(1)} % < ${(w5OldVisibleStraight * 100).toFixed(1)} % (512, sichtbar)`);

  check(quickW5.metrics.aoiRiverCrossings === 0
    && quickW5.metrics.aoiRiverFinalCrossings === 0
    && quickW5.metrics.aoiRiverFinalCorridorConflicts === 0
    && quickW5.metrics.aoiRiverUnresolved === 0,
    'w5 kreuzungen 0',
    `${quickW5.metrics.aoiRiverCrossings}/${quickW5.metrics.aoiRiverFinalCrossings}/${quickW5.metrics.aoiRiverFinalCorridorConflicts}`);

  console.log(`INFO  w5 density=${(w5DrainShare * 100).toFixed(2)} % (${w5DrainDensity.toFixed(1)}) base=${(w5BaseShare * 100).toFixed(2)} % (${w5BaseDensity.toFixed(1)}) straight=${(w5VisibleStraight * 100).toFixed(1)} % vs ${(w5OldVisibleStraight * 100).toFixed(1)} % · dry=${quickW5.metrics.invisibleRiverMaxCutM.toFixed(3)} m · tiles=${w5BandTiles} · hash=${quickW5.hash}`);

  const quickMs = performance.now() - tQuick;
  console.log(`INFO  quick dauer ${quickMs.toFixed(0)} ms`);
  if (fail === 0) {
    console.log('QUICK_OK');
  } else {
    console.log(`QUICK_FAIL ${fail}`);
  }
  process.exit(fail === 0 ? 0 : 1);
}

const tTerrain = performance.now();
const terrain = buildTerrain({ seed: 7, res: 1024, radius: 2 });
const terrainMs = performance.now() - tTerrain;
const tClimate = performance.now();
const climate = climateApi.buildClimate({ terrain: terrain, seed: 7, res: 1024 });
const climateMs = performance.now() - tClimate;
console.log(`INFO  terrain=${terrainMs.toFixed(0)} ms hash=${terrain.hash}`);
console.log(`INFO  climate=${climateMs.toFixed(0)} ms hash=${climate.hash}`);

let gridMin = Infinity;
let gridMax = -Infinity;
for (let i = 0; i < terrain.surfaceGrid.length; i++) {
  if (terrain.surfaceGrid[i] < gridMin) gridMin = terrain.surfaceGrid[i];
  if (terrain.surfaceGrid[i] > gridMax) gridMax = terrain.surfaceGrid[i];
}
console.log(`INFO  surface norm=${gridMin.toFixed(4)}..${gridMax.toFixed(4)}`);

const baseOptions = {
  terrain: terrain,
  nodes: terrain.nodes,
  climate: climate,
  seed: 7,
  cx: 512,
  cy: 512,
  size: 256,
  microreliefMeters: 0.6,
  riverPipeline: 'legacy',
};

check(aoiApi.defaults.size === 1024, 'aoi default groesse 1024',
  String(aoiApi.defaults.size));
check(aoiApi.sizeOptions.join(',') === '256,512,1024,1725',
  'aoi groessen optionen', aoiApi.sizeOptions.join(','));

const first = aoiApi.buildAOI(baseOptions);
const again = aoiApi.buildAOI(baseOptions);
const firstDetail = analyze(first);
console.log(`INFO  256/512,512 hash=${first.hash} build=${first.buildMs.toFixed(2)} ms base=${first.metrics.baseMin.toFixed(1)}..${first.metrics.baseMax.toFixed(1)} m water=${(firstDetail.waterShare * 100).toFixed(2)} % rivers=${first.rivers.length} lakes=${first.lakes.length}`);
console.log(`INFO  256 detail=${firstDetail.maxDetail.toFixed(3)} m adjacent=${firstDetail.maxAdjacent.toFixed(3)} m detail-adjacent=${firstDetail.maxAdjacentDetail.toFixed(3)} m`);

check(first.hash === again.hash, 'determinismus hash 256', `${first.hash} == ${again.hash}`);
check(sameArray(first.height, again.height, 0), 'determinismus hoehen 256',
  `${first.height.length} samples`);
check(sameArray(first.baseHeight, again.baseHeight, 0), 'determinismus basis 256',
  `${first.baseHeight.length} samples`);
check(firstDetail.nan === 0, 'keine NaN 256', `${firstDetail.nan}`);
check(/^[0-9a-f]{8}$/.test(first.hash), 'hash-format', first.hash);
check(first.hash !== aoiApi.buildAOI(Object.assign({}, baseOptions, { seed: 8 })).hash,
  'seed-varianten hash', 'seed 7 != seed 8');
check(first.hash !== aoiApi.buildAOI(Object.assign({}, baseOptions,
  { microreliefMeters: 1.2 })).hash, 'mikrorelief-parameter hash',
  'micro 0.6 != 1.2');
check(first.hash !== aoiApi.buildAOI(Object.assign({}, baseOptions,
  { structureStrength: 0.5 })).hash, 'struktur-parameter hash',
  'struktur 1.0 != 0.5');
check(first.hash !== aoiApi.buildAOI(Object.assign({}, baseOptions,
  { erosionStrength: 0 })).hash, 'erosion-parameter hash',
  'erosion 0.55 != 0');
check(first.hash !== aoiApi.buildAOI(Object.assign({}, baseOptions,
  { erosionIterations: 4 })).hash, 'erosions-iterationen hash',
  'iterationen 8 != 4');
check(first.hash !== aoiApi.buildAOI(Object.assign({}, baseOptions,
  { riverDepthScale: 0.5 })).hash, 'fluss-tiefe parameter hash',
  'flusstiefe 1.0 != 0.5');
check(first.hash !== aoiApi.buildAOI(Object.assign({}, baseOptions,
  { cx: 700, cy: 400 })).hash, 'aoi-position hash', '512,512 != 700,400');

const relief = first.params.reliefMeters;
const sourceMin = gridMin * relief;
const sourceMax = gridMax * relief;
check(first.metrics.baseMin >= sourceMin - 0.01 && first.metrics.baseMax <= sourceMax + 0.01,
  'basis min/max innerhalb welt', `${first.metrics.baseMin.toFixed(2)}..${first.metrics.baseMax.toFixed(2)} m vs ${sourceMin.toFixed(2)}..${sourceMax.toFixed(2)} m`);
check(first.metrics.baseRange >= 0 && first.metrics.baseRange <= sourceMax - sourceMin + 0.01,
  'basis range plausibel', `${first.metrics.baseRange.toFixed(2)} m`);

const centerX = 127;
const centerY = 127;
const directX = first.cx + (centerX + 0.5 - first.size / 2) / first.params.metersPerWorldPixel;
const directY = first.cy + (centerY + 0.5 - first.size / 2) / first.params.metersPerWorldPixel;
const directBase = aoiApi.sampling.bicubic(terrain.surfaceGrid, terrain.res, directX, directY) * relief;
check(Math.abs(first.baseHeight[centerY * first.size + centerX] - directBase) < 0.01,
  'basis interpolation stichprobe', `${first.baseHeight[centerY * first.size + centerX].toFixed(3)} vs ${directBase.toFixed(3)} m`);
check(first.params.interpolation === 'bicubic', 'basis interpolation bicubic',
  first.params.interpolation);

const coords = aoiApi.coords;
const coordMpp = first.params.metersPerWorldPixel;
const coordPoints = [[700, 400], [512, 512], [621, 47], [212.5, 692.5]];
for (let i = 0; i < coordPoints.length; i++) {
  const px = coordPoints[i][0];
  const py = coordPoints[i][1];
  const size = 256;
  const spacing = 1;
  const mid = coords.aoiToWorldPx(size / 2, size / 2, px, py, size, spacing, coordMpp);
  const back = coords.worldPxToAoi(px, py, px, py, size, spacing, coordMpp);
  const topLeft = coords.aoiToWorldPx(0, 0, px, py, size, spacing, coordMpp);
  const bottomRight = coords.aoiToWorldPx(size, size, px, py, size, spacing, coordMpp);
  const topLeftBack = coords.worldPxToAoi(topLeft.x, topLeft.y, px, py, size, spacing, coordMpp);
  const bottomRightBack = coords.worldPxToAoi(bottomRight.x, bottomRight.y, px, py, size, spacing, coordMpp);
  const north = coords.aoiToWorldPx(size / 2, 0, px, py, size, spacing, coordMpp);
  const south = coords.aoiToWorldPx(size / 2, size, px, py, size, spacing, coordMpp);
  const canvasPoint = coords.worldPxToCanvas(topLeft.x, topLeft.y, terrain.res, 720, 720);
  const canvasBack = coords.canvasToWorldPx(canvasPoint.x, canvasPoint.y, terrain.res, 720, 720);
  const aoi = aoiApi.buildAOI(Object.assign({}, baseOptions, { cx: px, cy: py }));
  const previewCenter = coords.aoiToWorldPx(size / 2, size / 2, aoi.cx,
    aoi.cy, size, spacing, coordMpp);
  const cornerErr = Math.max(
    Math.abs(topLeftBack.x - 0),
    Math.abs(topLeftBack.y - 0),
    Math.abs(bottomRightBack.x - size),
    Math.abs(bottomRightBack.y - size)
  );
  const canvasErr = Math.max(
    Math.abs(canvasBack.x - topLeft.x),
    Math.abs(canvasBack.y - topLeft.y)
  );
  const rectCenterErr = Math.max(
    Math.abs((topLeft.x + bottomRight.x) * 0.5 - px),
    Math.abs((topLeft.y + bottomRight.y) * 0.5 - py)
  );
  check(Math.abs(mid.x - px) <= 1e-9 && Math.abs(mid.y - py) <= 1e-9
    && Math.abs(back.x - size / 2) <= 1 && Math.abs(back.y - size / 2) <= 1,
    `koordinaten mitte ${px},${py}`,
    `aoi=${back.x.toFixed(3)},${back.y.toFixed(3)} world=${mid.x.toFixed(3)},${mid.y.toFixed(3)}`);
  check(rectCenterErr <= 1e-9, `rechteck mittelpunkt ${px},${py}`,
    `err=${rectCenterErr.toExponential(2)}`);
  check(cornerErr <= 1e-9, `rechteck/vorschau ecken ${px},${py}`,
    `aoi=${topLeftBack.x.toFixed(3)},${topLeftBack.y.toFixed(3)}..${bottomRightBack.x.toFixed(3)},${bottomRightBack.y.toFixed(3)}`);
  check(Math.abs(previewCenter.x - px) <= 1e-9
    && Math.abs(previewCenter.y - py) <= 1e-9
    && aoi.cx === px && aoi.cy === py,
    `vorschau mittelpunkt ${px},${py}`,
    `preview=${previewCenter.x.toFixed(3)},${previewCenter.y.toFixed(3)} aoi=${aoi.cx},${aoi.cy}`);
  check(north.y < py && south.y > py && coords.worldPxToAoi(px, py + 1, px, py,
    size, spacing, coordMpp).y > size / 2, `kein y-flip ${px},${py}`,
    `${north.y.toFixed(3)} < ${py} < ${south.y.toFixed(3)}`);
  check(canvasErr <= 1e-9, `canvas roundtrip ${px},${py}`,
    `err=${canvasErr.toExponential(2)}`);
}

check(firstDetail.maxDetail <= first.params.detailCapMeters + 1e-5,
  'aoi detail amplitude begrenzt',
  `${firstDetail.maxDetail.toFixed(3)} <= ${first.params.detailCapMeters.toFixed(3)} m`);
check(firstDetail.maxAdjacent <= 6, 'hoehen ohne spruenge',
  `adjacent ${firstDetail.maxAdjacent.toFixed(3)} <= 6.000 m`);
check(firstDetail.dirMaxShare < 0.30 && firstDetail.dirEntropy > 2.0,
  'aoi gradienten vielfaeltig',
  `max ${firstDetail.dirMaxShare.toFixed(3)} · entropy ${firstDetail.dirEntropy.toFixed(2)}`);
check(firstDetail.gradRatioXY > 0.5 && firstDetail.gradRatioXY < 2.0,
  'aoi gradienten ohne zeilenachse',
  `x/y ${firstDetail.gradRatioXY.toFixed(3)}`);
check(firstDetail.detailRms > 0.25 && firstDetail.distinct > 256,
  'aoi struktur variabel',
  `rms ${firstDetail.detailRms.toFixed(3)} m · ${firstDetail.distinct} stufen`);

const microOnly = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  size: 256,
  structureStrength: 0,
}));
const microOnlyDetail = analyze(microOnly);
const microCap = microOnly.params.microreliefMeters
  * microOnly.params.amplitudeCapFactor;
check(microOnlyDetail.maxDetail <= microCap + 1e-5,
  'mikrorelief amplitude begrenzt (struktur 0)',
  `${microOnlyDetail.maxDetail.toFixed(3)} <= ${microCap.toFixed(3)} m`);
check(microOnlyDetail.maxAdjacentDetail <= microOnly.params.microreliefMeters + 1e-5,
  'mikrorelief ohne spruenge (struktur 0)',
  `${microOnlyDetail.maxAdjacentDetail.toFixed(3)} <= ${microOnly.params.microreliefMeters} m`);

const size512 = aoiApi.buildAOI(Object.assign({}, baseOptions, { size: 512 }));
const detail512 = analyze(size512);
console.log(`INFO  512/512,512 hash=${size512.hash} build=${size512.buildMs.toFixed(2)} ms base=${size512.metrics.baseMin.toFixed(1)}..${size512.metrics.baseMax.toFixed(1)} m water=${(detail512.waterShare * 100).toFixed(2)} % rivers=${size512.rivers.length} lakes=${size512.lakes.length}`);
check(size512.height.length === 512 * 512, 'groesse 512', `${size512.height.length} samples`);
check(detail512.nan === 0, 'keine NaN 512', `${detail512.nan}`);
check(detail512.maxDetail <= size512.params.detailCapMeters + 1e-5,
  'aoi detail amplitude begrenzt 512',
  `${detail512.maxDetail.toFixed(3)} <= ${size512.params.detailCapMeters.toFixed(3)} m`);
check(size512.hash !== first.hash, 'hash 256 != 512', `${first.hash} != ${size512.hash}`);
check(detail512.maxAdjacent <= 6, 'hoehen ohne spruenge 512',
  `${detail512.maxAdjacent.toFixed(3)} <= 6.000 m`);

const size1024 = aoiApi.buildAOI(Object.assign({}, baseOptions, { size: 1024 }));
const size1024Again = aoiApi.buildAOI(Object.assign({}, baseOptions, { size: 1024 }));
const detail1024 = analyze(size1024);
console.log(`INFO  1024/512,512 hash=${size1024.hash} build=${size1024.buildMs.toFixed(2)} ms base=${size1024.metrics.baseMin.toFixed(1)}..${size1024.metrics.baseMax.toFixed(1)} m water=${(detail1024.waterShare * 100).toFixed(2)} % rivers=${size1024.rivers.length} lakes=${size1024.lakes.length}`);
check(size1024.height.length === 1024 * 1024, 'groesse 1024',
  `${size1024.height.length} samples`);
check(detail1024.nan === 0, 'keine NaN 1024', `${detail1024.nan}`);
check(detail1024.maxDetail <= size1024.params.detailCapMeters + 1e-5,
  'aoi detail amplitude begrenzt 1024',
  `${detail1024.maxDetail.toFixed(3)} <= ${size1024.params.detailCapMeters.toFixed(3)} m`);
check(size1024.hash !== first.hash && size1024.hash !== size512.hash,
  'hash 1024 neu', `${size1024.hash}`);
check(size1024.hash === size1024Again.hash && sameArray(size1024.height,
  size1024Again.height, 0), 'determinismus 1024', size1024.hash);
check(size1024.chunkRaster && size1024.chunkRaster.countX === 15
  && size1024.chunkRaster.countY === 15, 'aoi 1024 chunks 15x15',
  size1024.chunkRaster ? `${size1024.chunkRaster.countX}x${size1024.chunkRaster.countY}` : 'none');
check(size1024.chunkRaster.boundariesX.length === 15
  && size1024.chunkRaster.boundariesY.length === 15, 'aoi 1024 chunk-grenzen',
  `${size1024.chunkRaster.boundariesX.length}/${size1024.chunkRaster.boundariesY.length}`);
check(size512.chunkRaster && size512.chunkRaster.countX === 8,
  'aoi 512 chunks 8x8', size512.chunkRaster ? String(size512.chunkRaster.countX) : 'none');
check(Math.abs(size1024.chunkRaster.pitchSamples
  - size1024.params.metersPerWorldPixel) < 1e-9,
  'aoi chunk-raster pitch', size1024.chunkRaster.pitchSamples.toFixed(4));

const riverAoi = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  cx: 704,
  cy: 320,
  size: 512,
}));
const riverDetail = analyze(riverAoi);
const riverMetrics = riverAoi.metrics;
const mainRiver = pickRiver(riverAoi, riverAoi.params.riverMainVolume, null);
const brookRiver = pickRiver(riverAoi, null, riverAoi.params.riverMainVolume * 0.4);
const mainProfile = mainRiver ? crossSection(riverAoi, mainRiver, 0.9) : null;
const brookProfile = brookRiver ? crossSection(riverAoi, brookRiver, 0.9) : null;
const riverBanding = detailBanding(riverAoi);
console.log(`INFO  fluss-AOI 704,320 hash=${riverAoi.hash} build=${riverAoi.buildMs.toFixed(0)} ms rivers=${riverMetrics.riverCount} main=${riverMetrics.incisionMainCount} brook=${riverMetrics.incisionBrookCount} incision main=${riverMetrics.incisionMainMaxM.toFixed(2)} brook=${riverMetrics.incisionBrookMaxM.toFixed(2)} max=${riverMetrics.incisionMaxM.toFixed(2)} m`);
if (mainProfile) {
  console.log(`INFO  querprofil hauptfluss vol=${mainRiver.volume.toFixed(2)} center=${mainProfile.center.toFixed(2)} banks=${mainProfile.left.toFixed(2)}/${mainProfile.right.toFixed(2)} depth=${mainProfile.depth.toFixed(2)} m bank=${mainProfile.bank.toFixed(1)} m`);
}
if (brookProfile) {
  console.log(`INFO  querprofil bach vol=${brookRiver.volume.toFixed(2)} center=${brookProfile.center.toFixed(2)} banks=${brookProfile.left.toFixed(2)}/${brookProfile.right.toFixed(2)} depth=${brookProfile.depth.toFixed(2)} m`);
}
check(riverAoi.params.erosionActive && riverAoi.params.riverIncisionActive,
  'fluss-AOI erosion und einschnitt aktiv', `${riverAoi.params.erosionActive}/${riverAoi.params.riverIncisionActive}`);
check(riverMetrics.incisionMainCount > 0 && riverMetrics.incisionBrookCount > 0,
  'fluss-AOI haupt- und bachquerschnitte',
  `${riverMetrics.incisionMainCount} / ${riverMetrics.incisionBrookCount}`);
check(riverMetrics.incisionMainMaxM > 2.5,
  'hauptfluss einschnitt tiefe', `${riverMetrics.incisionMainMaxM.toFixed(2)} > 2.50 m`);
check(riverMetrics.incisionBrookMaxM > 0.2,
  'bach einschnitt vorhanden', `${riverMetrics.incisionBrookMaxM.toFixed(2)} > 0.20 m`);
check(riverMetrics.incisionMainMaxM > riverMetrics.incisionBrookMaxM * 1.6,
  'hauptfluss tiefer als bach',
  `${riverMetrics.incisionMainMaxM.toFixed(2)} > ${riverMetrics.incisionBrookMaxM.toFixed(2)} × 1.6`);
check(mainProfile && mainProfile.depth > 2.0
  && mainProfile.center < mainProfile.left && mainProfile.center < mainProfile.right,
  'querprofil hauptfluss eingeschnitten',
  mainProfile ? `depth ${mainProfile.depth.toFixed(2)} m · ufer ${mainProfile.left.toFixed(2)}/${mainProfile.right.toFixed(2)} m` : 'kein profil');
check(brookProfile && brookProfile.depth > 0.2
  && mainProfile && mainProfile.depth > brookProfile.depth * 1.4,
  'querprofil bach flacher als hauptfluss',
  mainProfile && brookProfile
    ? `${mainProfile.depth.toFixed(2)} > ${brookProfile.depth.toFixed(2)} × 1.4`
    : 'kein profil');
check(riverDetail.dirMaxShare < 0.30 && riverDetail.dirEntropy > 2.0
  && riverDetail.gradRatioXY > 0.5 && riverDetail.gradRatioXY < 2.0,
  'fluss-AOI gradienten vielfaeltig',
  `max ${riverDetail.dirMaxShare.toFixed(3)} · entropy ${riverDetail.dirEntropy.toFixed(2)} · x/y ${riverDetail.gradRatioXY.toFixed(2)}`);
check(Math.abs(riverBanding.row.corr) < 0.4 && Math.abs(riverBanding.col.corr) < 0.4
  && riverBanding.row.stepNorm < 0.35 && riverBanding.col.stepNorm < 0.35,
  'fluss-AOI kein zeilen-/spaltenbanding',
  `row ${riverBanding.row.corr.toFixed(3)}/${riverBanding.row.stepNorm.toFixed(3)} · col ${riverBanding.col.corr.toFixed(3)}/${riverBanding.col.stepNorm.toFixed(3)}`);
check(riverDetail.maxAdjacent <= 6, 'fluss-AOI ohne spruenge',
  `${riverDetail.maxAdjacent.toFixed(3)} <= 6.000 m`);

const saoiBase = {
  terrain: terrain,
  nodes: terrain.nodes,
  climate: climate,
  seed: 7,
  cx: 704,
  cy: 320,
  size: 512,
  microreliefMeters: 0.6,
  riverPipeline: 'legacy',
};
const saoiNeutral = riverAoi;
const saoiExplicitNeutral = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  erosionHardness: 0,
  sedimentCapacityM: 0,
  talusStrength: 0,
  depositionStrength: 0,
  smoothStrength: 0,
  smoothRadius: 2,
  valleyBlendStrength: 0,
  riverDensityMinOrder: 2,
  riverDensityScoreMin: 2,
}));
const saoiHardness = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  erosionHardness: 1,
}));
const saoiTalus = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  talusStrength: 1,
  sedimentCapacityM: 1,
}));
const saoiDeposition = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  depositionStrength: 1,
  sedimentCapacityM: 2,
}));
const saoiDepositionAgain = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  depositionStrength: 1,
  sedimentCapacityM: 2,
}));
const saoiDensity = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  riverDensityMinOrder: 4,
}));
const saoiSmooth = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  smoothStrength: 1,
  smoothRadius: 2,
}));
const saoiSmoothAgain = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  smoothStrength: 1,
  smoothRadius: 2,
}));
const saoiValley = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  valleyBlendStrength: 1,
}));
const saoiFull = aoiApi.buildAOI(Object.assign({}, saoiBase, {
  smoothStrength: 1,
  smoothRadius: 2,
  valleyBlendStrength: 1,
  talusStrength: 0.45,
  depositionStrength: 0.05,
  sedimentCapacityM: 2.5,
}));
const saoiCrossNeutral = aoiCrossingCheck(saoiNeutral);
const saoiCrossHardness = aoiCrossingCheck(saoiHardness);
const saoiCrossTalus = aoiCrossingCheck(saoiTalus);
const saoiCrossDeposition = aoiCrossingCheck(saoiDeposition);
const saoiCrossSmooth = aoiCrossingCheck(saoiSmooth);
const saoiCrossValley = aoiCrossingCheck(saoiValley);
const saoiCrossFull = aoiCrossingCheck(saoiFull);
console.log(`INFO  saoi neutral hash=${saoiNeutral.hash} visible=${saoiNeutral.metrics.visibleRiverCount}/${saoiNeutral.metrics.riverCount} density=${saoiNeutral.metrics.visibleRiverDensity.toFixed(2)} cliff=${(saoiNeutral.metrics.cliffShare * 100).toFixed(2)} % O1=${saoiNeutral.metrics.incisionOrder1M.toFixed(2)} m active=${saoiNeutral.metrics.incisionActiveM.toFixed(2)} m`);
console.log(`INFO  saoi hardness hash=${saoiHardness.hash} hard=${saoiHardness.metrics.hardnessMin.toFixed(2)}..${saoiHardness.metrics.hardnessMax.toFixed(2)} O1=${saoiHardness.metrics.incisionOrder1M.toFixed(2)} m`);
console.log(`INFO  saoi talus hash=${saoiTalus.hash} cliff=${(saoiTalus.metrics.cliffShare * 100).toFixed(2)} % sediment=${saoiTalus.metrics.sedimentMaxM.toFixed(2)} m`);
console.log(`INFO  saoi deposition hash=${saoiDeposition.hash} O1=${saoiDeposition.metrics.incisionOrder1M.toFixed(2)} m active=${saoiDeposition.metrics.incisionActiveM.toFixed(2)} m sediment=${saoiDeposition.metrics.sedimentMaxM.toFixed(2)} m`);
console.log(`INFO  saoi density hash=${saoiDensity.hash} visible=${saoiDensity.metrics.visibleRiverCount}/${saoiDensity.metrics.riverCount} density=${saoiDensity.metrics.visibleRiverDensity.toFixed(2)}`);
console.log(`INFO  saoi smooth hash=${saoiSmooth.hash} hf=${saoiSmooth.metrics.highFreqRms.toFixed(4)} holes=${saoiSmooth.metrics.holeCount} cliff=${(saoiSmooth.metrics.cliffShare * 100).toFixed(2)} %`);
console.log(`INFO  saoi valley hash=${saoiValley.hash} edge=${saoiValley.metrics.valleyEdgeSlopeMean.toFixed(4)} active=${saoiValley.metrics.incisionActiveM.toFixed(2)} m`);
console.log(`INFO  saoi full hash=${saoiFull.hash} hf=${saoiFull.metrics.highFreqRms.toFixed(4)} holes=${saoiFull.metrics.holeCount} cliff=${(saoiFull.metrics.cliffShare * 100).toFixed(2)} % sediment=${saoiFull.metrics.sedimentMaxM.toFixed(2)} m`);
console.log(`INFO  saoi neutral hf=${saoiNeutral.metrics.highFreqRms.toFixed(4)} holes=${saoiNeutral.metrics.holeCount} edge=${saoiNeutral.metrics.valleyEdgeSlopeMean.toFixed(4)}`);

check(saoiNeutral.hash === '14bc4ffb', 'saoi8 neutral hash 512',
  `${saoiNeutral.hash} == 14bc4ffb`);
check(size1024.hash === '0c64bbf1', 'saoi8 neutral hash 1024',
  `${size1024.hash} == 0c64bbf1`);
check(saoiExplicitNeutral.hash === saoiNeutral.hash
  && sameArray(saoiExplicitNeutral.height, saoiNeutral.height, 0),
  'neutrale defaults ohne wirkung',
  `${saoiExplicitNeutral.hash} == ${saoiNeutral.hash}`);
check(saoiCrossNeutral.crossings === 0
  && saoiNeutral.metrics.aoiRiverCrossings === 0,
  'aoi kreuzungen neutral',
  `${saoiCrossNeutral.crossings} / ${saoiNeutral.metrics.aoiRiverCrossings}`);
check(saoiCrossHardness.crossings === 0 && saoiCrossTalus.crossings === 0
  && saoiCrossDeposition.crossings === 0,
  'aoi kreuzungen aktive regler',
  `${saoiCrossHardness.crossings}/${saoiCrossTalus.crossings}/${saoiCrossDeposition.crossings}`);
check(saoiNeutral.metrics.aoiRiverMinClearanceM >= saoiNeutral.params.riverCrossingClearanceM - 1e-9,
  'aoi mindestabstand',
  `${saoiNeutral.metrics.aoiRiverMinClearanceM.toFixed(3)} >= ${saoiNeutral.params.riverCrossingClearanceM.toFixed(3)} m`);
const syntheticRivers = [
  { ax: 0, ay: 40, bx: 100, by: 40, points: new Float32Array([0, 40, 50, 55, 100, 40]) },
  { ax: 0, ay: 60, bx: 100, by: 60, points: new Float32Array([0, 60, 50, 45, 100, 60]) },
];
const syntheticBefore = aoiCrossingCheck({ rivers: syntheticRivers, size: 200 });
const syntheticResult = aoiApi.resolveAoiRivers(syntheticRivers, 200, 2);
const syntheticAfter = aoiCrossingCheck({ rivers: syntheticRivers, size: 200 });
check(syntheticBefore.crossings > 0 && syntheticResult.adjusted > 0
  && syntheticResult.crossings === 0 && syntheticAfter.crossings === 0,
  'aoi kreuzungsdaempfung wirksam',
  `${syntheticBefore.crossings} -> ${syntheticAfter.crossings} · angepasst ${syntheticResult.adjusted}`);
check(saoiHardness.metrics.hardnessActive
  && saoiHardness.metrics.hardnessMax > saoiHardness.metrics.hardnessMin
  && saoiHardness.hash !== saoiNeutral.hash,
  'hardness feld aktiv',
  `${saoiHardness.metrics.hardnessMin.toFixed(2)}..${saoiHardness.metrics.hardnessMax.toFixed(2)}`);
check(saoiTalus.metrics.talusActive && saoiTalus.metrics.sedimentActive
  && saoiTalus.metrics.sedimentMaxM > 0
  && saoiTalus.metrics.sedimentMaxM <= saoiTalus.params.sedimentCapacityM + 1e-6,
  'talus sediment kapazitaet',
  `${saoiTalus.metrics.sedimentMaxM.toFixed(3)} <= ${saoiTalus.params.sedimentCapacityM.toFixed(3)} m`);
const saoiCliffRatio = saoiNeutral.metrics.cliffShare > 0
  ? saoiTalus.metrics.cliffShare / saoiNeutral.metrics.cliffShare : 1;
const saoiHighNeutral = saoiNeutral.metrics.slopeHistogram.slice(4)
  .reduce(function (a, b) { return a + b; }, 0);
const saoiHighTalus = saoiTalus.metrics.slopeHistogram.slice(4)
  .reduce(function (a, b) { return a + b; }, 0);
check(saoiCliffRatio >= 0.85 && saoiHighTalus >= saoiHighNeutral * 0.85,
  'klippen bleiben erhalten',
  `${(saoiCliffRatio * 100).toFixed(1)} % · ${saoiHighTalus} / ${saoiHighNeutral}`);
check(aoiApi.defaults.smoothStrength === 0 && aoiApi.defaults.smoothRadius === 2
  && aoiApi.defaults.valleyBlendStrength === 0
  && Math.abs(aoiApi.defaults.talusSlopeThreshold - 0.45) < 1e-9,
  'saoi5 defaults neutral',
  `${aoiApi.defaults.smoothStrength}/${aoiApi.defaults.smoothRadius}/${aoiApi.defaults.valleyBlendStrength}/${aoiApi.defaults.talusSlopeThreshold}`);
check(saoiSmooth.hash === saoiSmoothAgain.hash
  && sameArray(saoiSmooth.height, saoiSmoothAgain.height, 0),
  'determinismus glaettung', saoiSmooth.hash);
check(saoiSmooth.metrics.highFreqRms < saoiNeutral.metrics.highFreqRms * 0.95,
  'glaettung senkt hochfrequenz',
  `${saoiSmooth.metrics.highFreqRms.toFixed(4)} < ${saoiNeutral.metrics.highFreqRms.toFixed(4)}`);
check(saoiSmooth.metrics.holeCount <= saoiNeutral.metrics.holeCount * 0.8,
  'glaettung entfernt loecher',
  `${saoiSmooth.metrics.holeCount} <= ${saoiNeutral.metrics.holeCount} × 0.8`);
check(saoiSmooth.metrics.cliffShare >= saoiNeutral.metrics.cliffShare * 0.95,
  'glaettung erhaelt klippen',
  `${(saoiSmooth.metrics.cliffShare * 100).toFixed(2)} % >= ${(saoiNeutral.metrics.cliffShare * 100).toFixed(2)} % × 0.95`);
const saoiSmoothHigh = saoiSmooth.metrics.slopeHistogram.slice(4)
  .reduce(function (a, b) { return a + b; }, 0);
check(saoiSmoothHigh >= saoiHighNeutral * 0.95,
  'glaettung erhaelt steilbins', `${saoiSmoothHigh} / ${saoiHighNeutral}`);
check(Math.abs(saoiSmooth.metrics.incisionActiveM
  - saoiNeutral.metrics.incisionActiveM) < 0.05,
  'glaettung laesst aktive fluesse',
  `${saoiSmooth.metrics.incisionActiveM.toFixed(2)} ~ ${saoiNeutral.metrics.incisionActiveM.toFixed(2)} m`);
check(saoiValley.metrics.valleyEdgeSlopeMean
  < saoiNeutral.metrics.valleyEdgeSlopeMean * 0.97,
  'talrand wird sanfter',
  `${saoiValley.metrics.valleyEdgeSlopeMean.toFixed(4)} < ${saoiNeutral.metrics.valleyEdgeSlopeMean.toFixed(4)}`);
check(Math.abs(saoiValley.metrics.incisionActiveM
  - saoiNeutral.metrics.incisionActiveM) < 0.05,
  'talrand laesst aktive fluesse',
  `${saoiValley.metrics.incisionActiveM.toFixed(2)} ~ ${saoiNeutral.metrics.incisionActiveM.toFixed(2)} m`);
check(saoiFull.metrics.holeCount < saoiNeutral.metrics.holeCount
  && saoiFull.metrics.cliffShare >= saoiNeutral.metrics.cliffShare * 0.8
  && saoiFull.metrics.sedimentMaxM <= saoiFull.params.sedimentCapacityM + 1e-6,
  'saoi5 gesamtstack',
  `loecher ${saoiFull.metrics.holeCount} < ${saoiNeutral.metrics.holeCount} · klippen ${(saoiFull.metrics.cliffShare * 100).toFixed(2)} % · sediment ${saoiFull.metrics.sedimentMaxM.toFixed(2)} m`);
check(saoiCrossSmooth.crossings === 0 && saoiCrossValley.crossings === 0
  && saoiCrossFull.crossings === 0,
  'saoi5 kreuzungen 0',
  `${saoiCrossSmooth.crossings}/${saoiCrossValley.crossings}/${saoiCrossFull.crossings}`);
check(saoiDeposition.metrics.incisionOrder1M < saoiNeutral.metrics.incisionOrder1M
  && saoiDeposition.metrics.incisionOrder1M < saoiDeposition.metrics.incisionActiveM,
  'trockene rinnen flacher als aktive',
  `${saoiDeposition.metrics.incisionOrder1M.toFixed(2)} < ${saoiNeutral.metrics.incisionOrder1M.toFixed(2)} / ${saoiDeposition.metrics.incisionActiveM.toFixed(2)} m`);
check(Math.abs(saoiDeposition.metrics.incisionActiveM
  - saoiNeutral.metrics.incisionActiveM) < 0.05,
  'aktive fluesse behalten einschnitt',
  `${saoiDeposition.metrics.incisionActiveM.toFixed(2)} ~ ${saoiNeutral.metrics.incisionActiveM.toFixed(2)} m`);
check(saoiDeposition.metrics.sedimentMaxM > 0
  && saoiDeposition.metrics.sedimentMaxM <= saoiDeposition.params.sedimentCapacityM + 1e-6,
  'deposition sediment kapazitaet',
  `${saoiDeposition.metrics.sedimentMaxM.toFixed(3)} <= ${saoiDeposition.params.sedimentCapacityM.toFixed(3)} m`);
check(saoiDensity.metrics.visibleRiverCount < saoiNeutral.metrics.visibleRiverCount
  && saoiDensity.metrics.visibleRiverDensity < saoiNeutral.metrics.visibleRiverDensity
  && saoiDensity.metrics.visibleRiverShare >= 0.05
  && saoiDensity.metrics.visibleRiverShare <= 0.60,
  'dichte im zielband',
  `${saoiDensity.metrics.visibleRiverCount}/${saoiDensity.metrics.riverCount} · ${(saoiDensity.metrics.visibleRiverShare * 100).toFixed(1)} % · ${saoiDensity.metrics.visibleRiverDensity.toFixed(2)}`);
check(saoiDeposition.hash === saoiDepositionAgain.hash
  && sameArray(saoiDeposition.height, saoiDepositionAgain.height, 0),
  'determinismus neue regler', saoiDeposition.hash);
const densityBase = applyRiverDrainage(terrain, climate, terrain.nodes, { minOrder: 2 });
const densityBaseValue = densityBase.riverDisplayDensity;
const densityStrict = applyRiverDrainage(terrain, climate, terrain.nodes, { minOrder: 3 });
check(densityStrict.riverDisplayDensity < densityBaseValue * 0.75,
  'dichte schwelle global',
  `${densityStrict.riverDisplayDensity.toFixed(1)} < ${densityBaseValue.toFixed(1)} × 0.75`);
applyRiverDrainage(terrain, climate, terrain.nodes, { minOrder: 2 });

const saoi6A = {
  microreliefMeters: 0.45, structureStrength: 1, erosionStrength: 0.55,
  erosionIterations: 8, riverDepthScale: 1, erosionHardness: 0,
  sedimentCapacityM: 1.5, talusStrength: 0, depositionStrength: 0.35,
  smoothStrength: 1, smoothRadius: 3, valleyBlendStrength: 0.6,
  riverDensityMinOrder: 2, riverDensityScoreMin: 2,
  terrainCutoffM: 12, riverWidthScale: 1,
};
const saoi6B = {
  microreliefMeters: 0.7, structureStrength: 1.25, erosionStrength: 0.7,
  erosionIterations: 10, riverDepthScale: 1.1, erosionHardness: 0.35,
  sedimentCapacityM: 2, talusStrength: 1, depositionStrength: 0.2,
  smoothStrength: 0.8, smoothRadius: 2, valleyBlendStrength: 0.35,
  riverDensityMinOrder: 2, riverDensityScoreMin: 2,
  terrainCutoffM: 10, riverWidthScale: 0.9,
};
const saoi6C = {
  microreliefMeters: 0.15, structureStrength: 0.75, erosionStrength: 0.4,
  erosionIterations: 6, riverDepthScale: 0.8, erosionHardness: 0,
  sedimentCapacityM: 0.5, talusStrength: 0, depositionStrength: 0.1,
  smoothStrength: 1, smoothRadius: 3, valleyBlendStrength: 0.8,
  riverDensityMinOrder: 2, riverDensityScoreMin: 2,
  terrainCutoffM: 16, riverWidthScale: 0.8,
};
const saoi6A1024 = aoiApi.buildAOI(Object.assign({}, baseOptions, { size: 1024 }, saoi6A));
const saoi6A1024Again = aoiApi.buildAOI(Object.assign({}, baseOptions, { size: 1024 }, saoi6A));
const saoi6A512 = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi6A));
const saoi6B512 = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi6B));
const saoi6C512 = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi6C));
const saoi6CutoffOff = aoiApi.buildAOI(Object.assign({}, baseOptions, { size: 1024 }));
const saoi6CutoffOn = aoiApi.buildAOI(Object.assign({}, baseOptions,
  { size: 1024, terrainCutoffM: 12 }));
const saoi6Neutral1024 = size1024;
const saoi6Neutral512 = saoiNeutral;
const saoi6HighNeutral = saoi6Neutral1024.metrics.slopeHistogram.slice(4)
  .reduce(function (a, b) { return a + b; }, 0);
const saoi6HighA = saoi6A1024.metrics.slopeHistogram.slice(4)
  .reduce(function (a, b) { return a + b; }, 0);
const saoi6CrossA = aoiCrossingCheck(saoi6A512);
const saoi6CrossB = aoiCrossingCheck(saoi6B512);
const saoi6CrossC = aoiCrossingCheck(saoi6C512);
console.log(`INFO  saoi6 neutral 1024 hash=${saoi6Neutral1024.hash} hf=${saoi6Neutral1024.metrics.highFreqRms.toFixed(4)} holes=${saoi6Neutral1024.metrics.holeCount} cliff=${(saoi6Neutral1024.metrics.cliffShare * 100).toFixed(2)} straight50=${(saoi6Neutral1024.metrics.contourStraightShare50 * 100).toFixed(2)} turn=${saoi6Neutral1024.metrics.contourTurnDegPer50m.toFixed(1)} rev=${saoi6Neutral1024.metrics.contourReversalsPer100m.toFixed(2)}`);
console.log(`INFO  saoi6 A 1024 hash=${saoi6A1024.hash} hf=${saoi6A1024.metrics.highFreqRms.toFixed(4)} holes=${saoi6A1024.metrics.holeCount} cliff=${(saoi6A1024.metrics.cliffShare * 100).toFixed(2)} straight50=${(saoi6A1024.metrics.contourStraightShare50 * 100).toFixed(2)} straight150=${(saoi6A1024.metrics.contourStraightShare150 * 100).toFixed(2)} turn=${saoi6A1024.metrics.contourTurnDegPer50m.toFixed(1)} rev=${saoi6A1024.metrics.contourReversalsPer100m.toFixed(2)}`);
console.log(`INFO  saoi6 A 512 hash=${saoi6A512.hash} widths=${saoi6A512.metrics.riverWidthMinM.toFixed(2)}..${saoi6A512.metrics.riverWidthMaxM.toFixed(2)} mean=${saoi6A512.metrics.riverWidthMeanM.toFixed(2)} O1=${saoi6A512.metrics.riverWidthOrder1MeanM.toFixed(2)} O3=${saoi6A512.metrics.riverWidthOrder3MeanM.toFixed(2)} main=${saoi6A512.metrics.riverWidthMainMeanM.toFixed(2)}`);
console.log(`INFO  saoi6 B 512 hash=${saoi6B512.hash} hf=${saoi6B512.metrics.highFreqRms.toFixed(4)} cliff=${(saoi6B512.metrics.cliffShare * 100).toFixed(2)} widths=${saoi6B512.metrics.riverWidthMinM.toFixed(2)}..${saoi6B512.metrics.riverWidthMaxM.toFixed(2)}`);
console.log(`INFO  saoi6 C 512 hash=${saoi6C512.hash} hf=${saoi6C512.metrics.highFreqRms.toFixed(4)} holes=${saoi6C512.metrics.holeCount} cliff=${(saoi6C512.metrics.cliffShare * 100).toFixed(2)} widths=${saoi6C512.metrics.riverWidthMinM.toFixed(2)}..${saoi6C512.metrics.riverWidthMaxM.toFixed(2)}`);

check(aoiApi.defaults.terrainCutoffM === 0 && aoiApi.defaults.riverWidthScale === 0
  && aoiApi.defaults.riverWidthExponent >= 0.35
  && aoiApi.defaults.riverWidthExponent <= 0.45,
  'saoi6 defaults neutral',
  `${aoiApi.defaults.terrainCutoffM}/${aoiApi.defaults.riverWidthScale}/${aoiApi.defaults.riverWidthExponent}`);
check(saoi6Neutral1024.hash === saoi6CutoffOff.hash
  && saoi6Neutral512.hash === saoiNeutral.hash,
  'saoi6 neutral hashes konsistent',
  `${saoi6Neutral1024.hash}/${saoi6Neutral512.hash}`);
check(saoi6A1024.hash === saoi6A1024Again.hash
  && sameArray(saoi6A1024.height, saoi6A1024Again.height, 0),
  'saoi6 determinismus preset A', saoi6A1024.hash);
check(saoi6CutoffOn.metrics.highFreqRms < saoi6CutoffOff.metrics.highFreqRms * 0.9,
  'saoi6 cutoff senkt hf-rms',
  `${saoi6CutoffOn.metrics.highFreqRms.toFixed(4)} < ${saoi6CutoffOff.metrics.highFreqRms.toFixed(4)} × 0.9`);
check(saoi6CutoffOn.metrics.holeCount <= saoi6CutoffOff.metrics.holeCount * 0.6,
  'saoi6 cutoff entfernt mikroloecher',
  `${saoi6CutoffOn.metrics.holeCount} <= ${saoi6CutoffOff.metrics.holeCount} × 0.6`);
check(saoi6CutoffOn.metrics.contourStraightShare50
  >= saoi6CutoffOff.metrics.contourStraightShare50 * 1.2,
  'saoi6 5m-konturen gerade 50m',
  `${(saoi6CutoffOn.metrics.contourStraightShare50 * 100).toFixed(2)} % >= ${(saoi6CutoffOff.metrics.contourStraightShare50 * 100).toFixed(2)} % × 1.2`);
check(saoi6CutoffOn.metrics.contourStraightShare150
  >= saoi6CutoffOff.metrics.contourStraightShare150 * 1.4,
  'saoi6 5m-konturen gerade 150m',
  `${(saoi6CutoffOn.metrics.contourStraightShare150 * 100).toFixed(2)} % >= ${(saoi6CutoffOff.metrics.contourStraightShare150 * 100).toFixed(2)} % × 1.4`);
check(saoi6CutoffOn.metrics.contourTurnDegPer50m
  <= saoi6CutoffOff.metrics.contourTurnDegPer50m * 0.8,
  'saoi6 kontur-richtungswechsel sinkt',
  `${saoi6CutoffOn.metrics.contourTurnDegPer50m.toFixed(1)} <= ${saoi6CutoffOff.metrics.contourTurnDegPer50m.toFixed(1)} × 0.8`);
check(saoi6CutoffOn.metrics.contourReversalsPer100m
  <= saoi6CutoffOff.metrics.contourReversalsPer100m * 0.85,
  'saoi6 kontur-reversals sinken',
  `${saoi6CutoffOn.metrics.contourReversalsPer100m.toFixed(2)} <= ${saoi6CutoffOff.metrics.contourReversalsPer100m.toFixed(2)} × 0.85`);
check(saoi6A1024.metrics.cliffShare >= saoi6Neutral1024.metrics.cliffShare * 0.95
  && saoi6HighA >= saoi6HighNeutral * 0.95,
  'saoi6 klippen und steilbins bleiben',
  `${(saoi6A1024.metrics.cliffShare * 100).toFixed(2)} % · ${saoi6HighA} / ${saoi6HighNeutral}`);
check(saoi6A1024.hash !== saoi6Neutral1024.hash
  && saoi6B512.hash !== saoi6Neutral512.hash
  && saoi6C512.hash !== saoi6Neutral512.hash,
  'saoi6 presets wirksam',
  `${saoi6A1024.hash}/${saoi6B512.hash}/${saoi6C512.hash}`);
check(saoi6A512.metrics.riverWidthMinM >= 1
  && saoi6A512.metrics.riverWidthMaxM <= 60,
  'saoi6 flussbreiten global',
  `${saoi6A512.metrics.riverWidthMinM.toFixed(2)}..${saoi6A512.metrics.riverWidthMaxM.toFixed(2)} m`);
check(saoi6A512.metrics.riverWidthOrder1Count > 0
  && saoi6A512.metrics.riverWidthOrder1MeanM >= 1
  && saoi6A512.metrics.riverWidthOrder1MeanM <= 2.5,
  'saoi6 rinnsal 1-2 m',
  `${saoi6A512.metrics.riverWidthOrder1MeanM.toFixed(2)} m · ${saoi6A512.metrics.riverWidthOrder1Count}`);
check(saoi6A512.metrics.riverWidthOrder3Count > 0
  && saoi6A512.metrics.riverWidthOrder3MeanM >= 3
  && saoi6A512.metrics.riverWidthOrder3MeanM <= 10,
  'saoi7 fluss 3-10 m',
  `${saoi6A512.metrics.riverWidthOrder3MeanM.toFixed(2)} m · ${saoi6A512.metrics.riverWidthOrder3Count}`);
check(saoi6A512.metrics.riverWidthMainCount > 0
  && saoi6A512.metrics.riverWidthMainMeanM >= 10
  && saoi6A512.metrics.riverWidthMainMeanM <= 20,
  'saoi7 hauptfluss 10-20 m',
  `${saoi6A512.metrics.riverWidthMainMeanM.toFixed(2)} m · ${saoi6A512.metrics.riverWidthMainCount}`);
let saoi6WidthBandOk = true;
for (let i = 0; i < saoi6A512.rivers.length; i++) {
  const river = saoi6A512.rivers[i];
  const width = river.width;
  if (river.order <= 1) {
    if (!(width >= 1 && width <= 1.5)) saoi6WidthBandOk = false;
  } else if (river.order === 2) {
    if (!(width >= 1 && width <= 3.5)) saoi6WidthBandOk = false;
  } else if (river.order <= 4) {
    if (!(width >= 3 && width <= 10.5)) saoi6WidthBandOk = false;
  } else if (!(width >= 10 && width <= 20.5)) {
    saoi6WidthBandOk = false;
  }
}
check(saoi6WidthBandOk, 'saoi7 flussbreiten im zielband',
  `${saoi6A512.rivers.length} gerinne`);
check(saoi6A512.metrics.riverWidthOrder1MeanM
  < saoi6Neutral512.metrics.riverWidthOrder1MeanM * 0.5,
  'saoi6 trockene rinnen schmaler',
  `${saoi6A512.metrics.riverWidthOrder1MeanM.toFixed(2)} < ${saoi6Neutral512.metrics.riverWidthOrder1MeanM.toFixed(2)} × 0.5`);
check(saoi6CrossA.crossings === 0 && saoi6CrossB.crossings === 0
  && saoi6CrossC.crossings === 0
  && saoi6A512.metrics.aoiRiverCrossings === 0,
  'saoi6 kreuzungen 0',
  `${saoi6CrossA.crossings}/${saoi6CrossB.crossings}/${saoi6CrossC.crossings}`);

const saoi7Preset = {
  microreliefMeters: 0.45, structureStrength: 0.15, erosionStrength: 0.15,
  erosionIterations: 10, riverDepthScale: 0.15, riverDepthMaxM: 20,
  erosionHardness: 0, sedimentCapacityM: 2.5, talusStrength: 0.45,
  depositionStrength: 0.05, smoothStrength: 0.55, smoothRadius: 3,
  valleyBlendStrength: 0.55, terrainCutoffM: 12, riverWidthScale: 1,
  riverDensityMinOrder: 2, riverDensityScoreMin: 2.4,
};
function runSaoi7Checks() {
const saoi7Default = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi7Preset));
const saoi7DefaultAgain = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi7Preset));
const saoi7Large = aoiApi.buildAOI(Object.assign({}, saoiBase, { size: 1024 }, saoi7Preset));
const saoi7Cross = aoiCrossingCheck(saoi7Default, {
  corridor: true, visibleOnly: true, clearance: 2,
});
const saoi7CrossLarge = aoiCrossingCheck(saoi7Large, {
  corridor: true, visibleOnly: true, clearance: 2,
});
console.log(`INFO  saoi7 default 512 hash=${saoi7Default.hash} visible=${saoi7Default.metrics.visibleRiverCount}/${saoi7Default.metrics.riverCount} share=${(saoi7Default.metrics.visibleRiverShare * 100).toFixed(2)} % global=${(saoi7Default.metrics.riverDisplayShare * 100).toFixed(2)} % widths=${saoi7Default.metrics.riverWidthMinM.toFixed(2)}..${saoi7Default.metrics.riverWidthMaxM.toFixed(2)} O1=${saoi7Default.metrics.riverWidthOrder1MeanM.toFixed(2)} O3=${saoi7Default.metrics.riverWidthOrder3MeanM.toFixed(2)} main=${saoi7Default.metrics.riverWidthMainMeanM.toFixed(2)}`);
console.log(`INFO  saoi7 default 1024 hash=${saoi7Large.hash} visible=${saoi7Large.metrics.visibleRiverCount}/${saoi7Large.metrics.riverCount} share=${(saoi7Large.metrics.visibleRiverShare * 100).toFixed(2)} % widths=${saoi7Large.metrics.riverWidthMinM.toFixed(2)}..${saoi7Large.metrics.riverWidthMaxM.toFixed(2)} O1=${saoi7Large.metrics.riverWidthOrder1MeanM.toFixed(2)} O2=${saoi7Large.metrics.riverWidthOrder2MeanM.toFixed(2)} O3=${saoi7Large.metrics.riverWidthOrder3MeanM.toFixed(2)} main=${saoi7Large.metrics.riverWidthMainMeanM.toFixed(2)}`);
console.log(`INFO  saoi7 depth O1=${saoi7Default.metrics.incisionOrder1M.toFixed(2)}/${saoi7Default.metrics.incisionOrder1MaxM.toFixed(2)} active=${saoi7Default.metrics.incisionActiveM.toFixed(2)}/${saoi7Default.metrics.incisionActiveMaxM.toFixed(2)} crossings=${saoi7Cross.crossings}/${saoi7Cross.corridorConflicts} corridor=${saoi7Cross.minCorridor.toFixed(2)}`);

check(saoi7Default.hash === saoi7DefaultAgain.hash
  && sameArray(saoi7Default.height, saoi7DefaultAgain.height, 0),
  'saoi7 determinismus default', saoi7Default.hash);
check(saoi7Default.params.riverDepthScale === 0.15
  && saoi7Default.params.riverDepthMaxM === 20
  && saoi7Default.params.riverDensityMinOrder === 2
  && saoi7Default.params.riverDensityScoreMin === 2.4
  && saoi7Default.params.riverWidthScale === 1
  && saoi7Default.params.terrainCutoffM === 12,
  'saoi7 default-parameter',
  `${saoi7Default.params.riverDepthScale}/${saoi7Default.params.riverDepthMaxM}/${saoi7Default.params.riverDensityMinOrder}/${saoi7Default.params.riverWidthScale}/${saoi7Default.params.terrainCutoffM}`);
check(saoi7Default.metrics.riverDisplayShare < 0.30,
  'saoi7 sichtbare dichte global',
  `${(saoi7Default.metrics.riverDisplayShare * 100).toFixed(2)} % < 30.00 %`);
check(saoi7Large.metrics.visibleRiverShare < 0.45,
  'saoi7 sichtbare dichte AOI',
  `${(saoi7Large.metrics.visibleRiverShare * 100).toFixed(2)} % < 45.00 %`);
check(saoi7Default.metrics.riverWidthMinM >= 1
  && saoi7Default.metrics.riverWidthMaxM <= 20
  && saoi7Default.metrics.riverWidthOrder1MeanM <= 1.01,
  'saoi7 breiten klein',
  `${saoi7Default.metrics.riverWidthMinM.toFixed(2)}..${saoi7Default.metrics.riverWidthMaxM.toFixed(2)} · O1 ${saoi7Default.metrics.riverWidthOrder1MeanM.toFixed(2)}`);
check(saoi7Default.metrics.riverWidthOrder3Count > 0
  && saoi7Default.metrics.riverWidthOrder3MeanM >= 3
  && saoi7Default.metrics.riverWidthOrder3MeanM <= 10
  && saoi7Default.metrics.riverWidthMainCount > 0
  && saoi7Default.metrics.riverWidthMainMeanM >= 10
  && saoi7Default.metrics.riverWidthMainMeanM <= 20,
  'saoi7 breitenbaender',
  `O3 ${saoi7Default.metrics.riverWidthOrder3MeanM.toFixed(2)} · main ${saoi7Default.metrics.riverWidthMainMeanM.toFixed(2)}`);
check(saoi7Large.metrics.riverWidthOrder2Count > 0
  && saoi7Large.metrics.riverWidthOrder2MeanM >= 1
  && saoi7Large.metrics.riverWidthOrder2MeanM <= 3,
  'saoi7 bach 1-3 m',
  `${saoi7Large.metrics.riverWidthOrder2MeanM.toFixed(2)} m · ${saoi7Large.metrics.riverWidthOrder2Count}`);
check(saoi7Default.metrics.incisionOrder1M < 0.5
  && saoi7Default.metrics.incisionOrder1MaxM < 0.5
  && saoi7Default.metrics.incisionOrder1Count === 0,
  'saoi7 trockene rinnen flach',
  `${saoi7Default.metrics.incisionOrder1M.toFixed(2)}/${saoi7Default.metrics.incisionOrder1MaxM.toFixed(2)} m < 0.50 m · ${saoi7Default.metrics.incisionOrder1Count} messbar`);
check(saoi7Default.metrics.incisionActiveM >= 1
  && saoi7Default.metrics.incisionActiveM <= 3
  && saoi7Default.metrics.incisionActiveMaxM <= 3,
  'saoi7 aktive fluesse 1-3 m',
  `${saoi7Default.metrics.incisionActiveM.toFixed(2)}/${saoi7Default.metrics.incisionActiveMaxM.toFixed(2)} m`);
check(saoi7Cross.crossings === 0 && saoi7Cross.corridorConflicts === 0
  && saoi7CrossLarge.crossings === 0 && saoi7CrossLarge.corridorConflicts === 0
  && saoi7Default.metrics.aoiRiverCrossings === 0
  && saoi7Default.metrics.aoiRiverCorridorConflicts === 0
  && saoi7Large.metrics.aoiRiverCorridorConflicts === 0,
  'saoi7 kreuzungen 0 final',
  `${saoi7Cross.crossings}/${saoi7Cross.corridorConflicts} · ${saoi7CrossLarge.crossings}/${saoi7CrossLarge.corridorConflicts}`);
check(saoi7Default.metrics.aoiRiverUnresolved === 0
  && saoi7Large.metrics.aoiRiverUnresolved === 0,
  'saoi7 kreuzungsdaempfung konvergiert',
  `${saoi7Default.metrics.aoiRiverConflictIterations}/${saoi7Large.metrics.aoiRiverConflictIterations} iter · breite ${saoi7Default.metrics.aoiRiverWidthAdjustedCount}/${saoi7Large.metrics.aoiRiverWidthAdjustedCount}`);
applyRiverDrainage(terrain, climate, terrain.nodes, { minOrder: 2 });
}

const size1725 = aoiApi.buildAOI(Object.assign({}, baseOptions, { size: 1725 }));
const detail1725 = analyze(size1725);
console.log(`INFO  1725/512,512 hash=${size1725.hash} build=${size1725.buildMs.toFixed(2)} ms water=${(detail1725.waterShare * 100).toFixed(2)} %`);
check(size1725.height.length === 1725 * 1725, 'groesse 1725',
  `${size1725.height.length} samples`);
check(detail1725.nan === 0, 'keine NaN 1725', `${detail1725.nan}`);
check(size1725.chunkRaster && size1725.chunkRaster.countX === 25
  && size1725.chunkRaster.countY === 25, 'aoi 1725 chunks 25x25',
  size1725.chunkRaster ? `${size1725.chunkRaster.countX}x${size1725.chunkRaster.countY}` : 'none');
check(size1725.hash !== size1024.hash, 'hash 1725 neu', size1725.hash);

let lakeX = -1;
let lakeY = -1;
for (let y = 0; y < terrain.res && lakeX < 0; y++) {
  for (let x = 0; x < terrain.res; x++) {
    if (terrain.lakeGrid[y * terrain.res + x] >= 0) {
      lakeX = x;
      lakeY = y;
      break;
    }
  }
}
check(lakeX >= 0, 'see fuer wasserpruefung gefunden', `${lakeX},${lakeY}`);
if (lakeX >= 0) {
  const lakeAoi = aoiApi.buildAOI(Object.assign({}, baseOptions, {
    cx: lakeX,
    cy: lakeY,
    size: 512,
  }));
  const lakeDetail = analyze(lakeAoi);
  console.log(`INFO  seen-AOI ${lakeX},${lakeY} hash=${lakeAoi.hash} build=${lakeAoi.buildMs.toFixed(2)} ms water=${(lakeDetail.waterShare * 100).toFixed(2)} % lakes=${lakeAoi.lakes.length} rivers=${lakeAoi.rivers.length}`);
  check(lakeDetail.water > 0, 'wasser im see-AOI', `${lakeDetail.water} samples`);
  check(lakeDetail.waterFlatFail === 0, 'wasser flach', `${lakeDetail.waterFlatFail} abweichungen`);
  check(lakeDetail.waterSlopeFail === 0, 'wasser gefaelle null', `${lakeDetail.waterSlopeFail} abweichungen`);
  check(lakeAoi.lakes.length > 0, 'seen-metadaten skaliert', `${lakeAoi.lakes.length} seen`);
  check(lakeAoi.rivers.length > 0, 'fluesse skaliert', `${lakeAoi.rivers.length} segmente`);
}

const perfRuns = [];
for (let i = 0; i < 3; i++) {
  perfRuns.push(aoiApi.buildAOI(baseOptions));
}
const perfMs = perfRuns.map(function (item) { return item.buildMs; });
const perfMin = Math.min.apply(null, perfMs);
const perfAvg = perfMs.reduce(function (a, b) { return a + b; }, 0) / perfMs.length;
console.log(`INFO  performance 256 runs=${perfMs.map(function (v) { return v.toFixed(2); }).join(', ')} ms min=${perfMin.toFixed(2)} avg=${perfAvg.toFixed(2)} ms`);
check(perfMin <= 200, 'performance 256 ziel', `${perfMin.toFixed(2)} <= 200 ms`);
check(perfAvg <= 200, 'performance 256 mittel', `${perfAvg.toFixed(2)} <= 200 ms`);

const mpp = first.params.metersPerWorldPixel;
const seamA = aoiApi.buildAOI(Object.assign({}, baseOptions, { cx: 512, cy: 512, size: 256 }));
const seamB = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  cx: 512 + (256 - 1) / mpp,
  cy: 512,
  size: 256,
}));
let seamMax = 0;
for (let y = 0; y < 256; y++) {
  const a = seamA.height[y * 256 + 255];
  const b = seamB.height[y * 256];
  const d = Math.abs(a - b);
  if (d > seamMax) seamMax = d;
}
check(seamMax < 1e-4, 'naht zu nachbar-AOI', `max=${seamMax.toExponential(2)} m`);

runSaoi7Checks();

const saoi8Ripple = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  size: 1024,
  structureWavelengthM: 200,
  structureRidgeWavelengthM: 60,
  structureValleyWavelengthM: 60,
  structureWarpWavelengthM: 120,
  structureWarpStrength: 0.55,
  structureFbmStrength: 0.34,
  structureRidgeStrength: 0.92,
  structureValleyStrength: 0.26,
  structureBillowStrength: 0.2,
}));
const saoi8FbmVariant = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  size: 1024, structureFbmStrength: 0.8,
}));
const saoi8RidgeVariant = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  size: 1024, structureRidgeStrength: 1.5,
}));
const saoi8ValleyVariant = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  size: 1024, structureValleyStrength: 0.8,
}));
const saoi8BillowVariant = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  size: 1024, structureBillowStrength: 0.3,
}));
const saoi8WarpHigh = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  size: 1024, structureWarpStrength: 0.55,
}));
const saoi8Default512 = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi7Preset));
const saoi8Default512Again = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi7Preset));
console.log(`INFO  saoi8 default 1024 hash=${size1024.hash} hf=${size1024.metrics.highFreqRms.toFixed(4)} ridge=${(size1024.metrics.ridgeShare * 100).toFixed(1)} % valley=${(size1024.metrics.valleyShare * 100).toFixed(1)} % dir=${size1024.metrics.directionEntropy.toFixed(2)} peak=${size1024.metrics.directionPeakShare.toFixed(3)} shares fbm/ridge/valley/billow=${(size1024.metrics.structureFbmShare * 100).toFixed(1)}/${(size1024.metrics.structureRidgeShare * 100).toFixed(1)}/${(size1024.metrics.structureValleyShare * 100).toFixed(1)}/${(size1024.metrics.structureBillowShare * 100).toFixed(1)} %`);
console.log(`INFO  saoi8 ripple 1024 hash=${saoi8Ripple.hash} hf=${saoi8Ripple.metrics.highFreqRms.toFixed(4)} holes=${saoi8Ripple.metrics.holeCount} turn=${saoi8Ripple.metrics.contourTurnDegPer50m.toFixed(1)} rev=${saoi8Ripple.metrics.contourReversalsPer100m.toFixed(2)}`);
console.log(`INFO  saoi8 default 512 hash=${saoi8Default512.hash} hf=${saoi8Default512.metrics.highFreqRms.toFixed(4)} ridge=${(saoi8Default512.metrics.ridgeShare * 100).toFixed(1)} % valley=${(saoi8Default512.metrics.valleyShare * 100).toFixed(1)} %`);

check(aoiApi.defaults.structureWavelengthM >= 200
  && aoiApi.defaults.structureWavelengthM <= 1000
  && aoiApi.defaults.structureRidgeWavelengthM >= 60
  && aoiApi.defaults.structureRidgeWavelengthM >= 300
  && aoiApi.defaults.structureRidgeWavelengthM <= 450
  && aoiApi.defaults.structureValleyWavelengthM >= 380
  && aoiApi.defaults.structureValleyWavelengthM <= 520,
  'saoi8 frequenzbaender',
  `${aoiApi.defaults.structureWavelengthM}/${aoiApi.defaults.structureRidgeWavelengthM}/${aoiApi.defaults.structureValleyWavelengthM} m`);
check(aoiApi.defaults.structureWarpStrength >= 0.1
  && aoiApi.defaults.structureWarpStrength <= 0.3
  && aoiApi.defaults.structureFbmStrength > 0
  && aoiApi.defaults.structureRidgeStrength > 0
  && aoiApi.defaults.structureValleyStrength > 0,
  'saoi8 komponenten-defaults',
  `warp ${aoiApi.defaults.structureWarpStrength} · fbm ${aoiApi.defaults.structureFbmStrength} · ridge ${aoiApi.defaults.structureRidgeStrength} · valley ${aoiApi.defaults.structureValleyStrength}`);
check(saoi8FbmVariant.hash !== size1024.hash
  && saoi8RidgeVariant.hash !== size1024.hash
  && saoi8ValleyVariant.hash !== size1024.hash
  && saoi8BillowVariant.hash !== size1024.hash
  && saoi8WarpHigh.hash !== size1024.hash,
  'saoi8 komponenten wirksam',
  `${saoi8FbmVariant.hash}/${saoi8RidgeVariant.hash}/${saoi8ValleyVariant.hash}/${saoi8BillowVariant.hash}/${saoi8WarpHigh.hash}`);
check(saoi8BillowVariant.metrics.structureBillowShare > 0,
  'saoi8 billow anteil messbar',
  `${(saoi8BillowVariant.metrics.structureBillowShare * 100).toFixed(1)} %`);
check(saoi8RidgeVariant.metrics.structureRidgeRms
  > size1024.metrics.structureRidgeRms * 1.3
  && saoi8RidgeVariant.metrics.structureRidgeShare
  > size1024.metrics.structureRidgeShare,
  'saoi8 ridge-slider erhoeht ridge-anteil',
  `rms ${saoi8RidgeVariant.metrics.structureRidgeRms.toFixed(3)} > ${size1024.metrics.structureRidgeRms.toFixed(3)} m · share ${(saoi8RidgeVariant.metrics.structureRidgeShare * 100).toFixed(1)} % > ${(size1024.metrics.structureRidgeShare * 100).toFixed(1)} %`);
check(size1024.metrics.highFreqRms < saoi8Ripple.metrics.highFreqRms * 0.6,
  'saoi8 ripple-metrik sinkt',
  `${size1024.metrics.highFreqRms.toFixed(4)} < ${saoi8Ripple.metrics.highFreqRms.toFixed(4)} × 0.6`);
check(size1024.metrics.holeCount < saoi8Ripple.metrics.holeCount * 0.5
  && size1024.metrics.contourTurnDegPer50m
  < saoi8Ripple.metrics.contourTurnDegPer50m * 0.9,
  'saoi8 weniger mikroloecher und konturwirbel',
  `loecher ${size1024.metrics.holeCount} < ${saoi8Ripple.metrics.holeCount} · turn ${size1024.metrics.contourTurnDegPer50m.toFixed(1)} < ${saoi8Ripple.metrics.contourTurnDegPer50m.toFixed(1)}`);
check(size1024.metrics.ridgeShare > 0.15
  && size1024.metrics.valleyShare > 0.15
  && size1024.metrics.ridgeValleyRatio > 0.3,
  'saoi8 ruecken und taeler messbar',
  `ridge ${(size1024.metrics.ridgeShare * 100).toFixed(1)} % · valley ${(size1024.metrics.valleyShare * 100).toFixed(1)} % · ratio ${size1024.metrics.ridgeValleyRatio.toFixed(2)}`);
check(size1024.metrics.directionEntropy > 1.7
  && size1024.metrics.directionPeakShare < 0.45,
  'saoi8 richtungsvielfalt',
  `entropy ${size1024.metrics.directionEntropy.toFixed(2)} · peak ${size1024.metrics.directionPeakShare.toFixed(3)}`);
check(size1024.metrics.structureRidgeShare > 0.4
  && size1024.metrics.structureFbmShare > 0.05
  && size1024.metrics.structureValleyShare > 0.02,
  'saoi8 komponentenanteile',
  `fbm ${(size1024.metrics.structureFbmShare * 100).toFixed(1)} % · ridge ${(size1024.metrics.structureRidgeShare * 100).toFixed(1)} % · valley ${(size1024.metrics.structureValleyShare * 100).toFixed(1)} %`);
check(saoi8Default512.hash === saoi8Default512Again.hash
  && sameArray(saoi8Default512.height, saoi8Default512Again.height, 0),
  'saoi8 determinismus default 512', saoi8Default512.hash);
check(saoi8Default512.metrics.structureRms < size1024.metrics.structureRms * 0.3,
  'saoi8 default-preset bleibt ruhig',
  `${saoi8Default512.metrics.structureRms.toFixed(3)} < ${size1024.metrics.structureRms.toFixed(3)} × 0.3`);


const chunkApi = aoiApi.chunkDefaults;
const biomeNames = climate.biomeNames;
const res = terrain.res;
const chunkRelief = 1200;
const chunkMpp = 71000 / res;
const mask = terrain.mask;
const lakeGrid = terrain.lakeGrid || new Int32Array(res * res).fill(-1);
const surfaceGrid = terrain.surfaceGrid;
function baseSlopeAt(x, y) {
  const idx = y * res + x;
  const xL = x > 0 ? idx - 1 : idx;
  const xR = x + 1 < res ? idx + 1 : idx;
  const yU = y > 0 ? idx - res : idx;
  const yD = y + 1 < res ? idx + res : idx;
  const dx = (surfaceGrid[xR] - surfaceGrid[xL]) * 0.5 * chunkRelief / chunkMpp;
  const dy = (surfaceGrid[yD] - surfaceGrid[yU]) * 0.5 * chunkRelief / chunkMpp;
  return Math.sqrt(dx * dx + dy * dy);
}
const picks = {
  mountain: { score: -Infinity, x: 510, y: 536, slope: 0 },
  hill: { score: Infinity, x: 780, y: 710, slope: 0 },
  flat: { score: Infinity, x: 350, y: 532, slope: 0 },
  water: { score: -Infinity, x: 1, y: 1, slope: 0 },
};
for (let y = 4; y < res - 4; y += 2) {
  for (let x = 4; x < res - 4; x += 2) {
    const idx = y * res + x;
    if (!mask[idx] || lakeGrid[idx] >= 0) continue;
    const bio = climate.biome[idx];
    const slope = baseSlopeAt(x, y);
    if (bio === 7 && slope > picks.mountain.score) {
      picks.mountain = { score: slope, x: x, y: y, slope: slope };
    }
    if (bio === 4) {
      const delta = Math.abs(slope - 0.12);
      if (delta < picks.hill.score) picks.hill = { score: delta, x: x, y: y, slope: slope };
    }
    if (bio === 4 || bio === 5) {
      if (slope < picks.flat.score) picks.flat = { score: slope, x: x, y: y, slope: slope };
    }
  }
}
for (let y = 1; y < res - 1; y += 2) {
  for (let x = 1; x < res - 1; x += 2) {
    const idx = y * res + x;
    if (mask[idx] && lakeGrid[idx] < 0) continue;
    if (picks.water.score < 1) picks.water = { score: 1, x: x, y: y, slope: 0 };
  }
}

function chunkOptions(extra) {
  return Object.assign({
    terrain: terrain,
    nodes: terrain.nodes,
    climate: climate,
    seed: 7,
    chunkX: picks.mountain.x,
    chunkY: picks.mountain.y,
    noiseStrength: 1,
    contourInterval: 5,
    riverPipeline: 'legacy',
  }, extra || {});
}

function buildChunkAt(pick, extra) {
  return aoiApi.buildChunkAOI(chunkOptions(Object.assign({
    chunkX: pick.x,
    chunkY: pick.y,
  }, extra || {})));
}

const riverPick = { x: 621, y: 47 };
const mountainAoi = buildChunkAt(picks.mountain);
const mountainAgain = buildChunkAt(picks.mountain);
const hillAoi = buildChunkAt(picks.hill);
const flatAoi = buildChunkAt(picks.flat);
const waterAoi = buildChunkAt(picks.water);
const riverChunk = buildChunkAt(riverPick);
const riverChunkAgain = buildChunkAt(riverPick);
const riverChunkSaoi7 = buildChunkAt(riverPick, saoi7Preset);
const riverChunkSaoi7Again = buildChunkAt(riverPick, saoi7Preset);
const riverChunkSaoi7Cross = aoiCrossingCheck(riverChunkSaoi7, {
  corridor: true, visibleOnly: true, clearance: 2,
});
let chunkSaoi7WidthMin = Infinity;
let chunkSaoi7WidthMax = 0;
for (let i = 0; i < riverChunkSaoi7.rivers.length; i++) {
  const width = riverChunkSaoi7.rivers[i].width;
  if (width < chunkSaoi7WidthMin) chunkSaoi7WidthMin = width;
  if (width > chunkSaoi7WidthMax) chunkSaoi7WidthMax = width;
}
console.log(`INFO  chunk saoi7 510,536 hash=${riverChunkSaoi7.hash} rivers=${riverChunkSaoi7.rivers.length} widths=${chunkSaoi7WidthMin.toFixed(2)}..${chunkSaoi7WidthMax.toFixed(2)} crossings=${riverChunkSaoi7Cross.crossings}/${riverChunkSaoi7Cross.corridorConflicts}`);
check(riverChunkSaoi7.hash === riverChunkSaoi7Again.hash
  && sameArray(riverChunkSaoi7.height, riverChunkSaoi7Again.height, 0),
  'saoi7 chunk determinismus', riverChunkSaoi7.hash);
check(riverChunkSaoi7Cross.crossings === 0
  && riverChunkSaoi7Cross.corridorConflicts === 0,
  'saoi7 chunk kreuzungen 0',
  `${riverChunkSaoi7Cross.crossings}/${riverChunkSaoi7Cross.corridorConflicts}`);
check(chunkSaoi7WidthMin >= 1 && chunkSaoi7WidthMax <= 20,
  'saoi7 chunk breiten',
  `${chunkSaoi7WidthMin.toFixed(2)}..${chunkSaoi7WidthMax.toFixed(2)} m`);
const chunkDetail = analyze(mountainAoi);
console.log(`INFO  chunk ${picks.mountain.x},${picks.mountain.y} (${biomeNames[climate.biome[picks.mountain.y * res + picks.mountain.x]]}) hash=${mountainAoi.hash} derive=${mountainAoi.deriveHash} build=${mountainAoi.buildMs.toFixed(1)} ms rough=${mountainAoi.metrics.roughnessM.toFixed(3)} m contours=${mountainAoi.metrics.contourSegments}/${mountainAoi.metrics.contourLevels} levels`);
console.log(`INFO  chunk roughness mountain=${mountainAoi.metrics.roughnessM.toFixed(3)} hill=${hillAoi.metrics.roughnessM.toFixed(3)} flat=${flatAoi.metrics.roughnessM.toFixed(3)} water=${waterAoi.metrics.roughnessM.toFixed(3)} m`);
console.log(`INFO  chunk biomes mountain=${mountainAoi.chunks.centerBiomeName} hill=${hillAoi.chunks.centerBiomeName} flat=${flatAoi.chunks.centerBiomeName} water=${waterAoi.chunks.centerBiomeName} river=${riverChunk.chunks.centerBiomeName}`);
console.log(`INFO  chunk material mountain=${mountainAoi.metrics.materialFractions.map(function (v) { return (v * 100).toFixed(1); }).join('/')} hill=${hillAoi.metrics.materialFractions.map(function (v) { return (v * 100).toFixed(1); }).join('/')} flat=${flatAoi.metrics.materialFractions.map(function (v) { return (v * 100).toFixed(1); }).join('/')} river=${riverChunk.metrics.materialFractions.map(function (v) { return (v * 100).toFixed(1); }).join('/')}`);
console.log(`INFO  chunk water mountain=${(mountainAoi.metrics.waterShare * 100).toFixed(2)} hill=${(hillAoi.metrics.waterShare * 100).toFixed(2)} flat=${(flatAoi.metrics.waterShare * 100).toFixed(2)} river=${(riverChunk.metrics.waterShare * 100).toFixed(2)} % riverWater=${(riverChunk.metrics.riverWaterShare * 100).toFixed(2)} % dry=${riverChunk.metrics.dryRiverCells}/${riverChunk.metrics.dryRiverWaterCells}`);

check(mountainAoi.size === chunkApi.windowSamples,
  'chunk fenster 207Â²', `${mountainAoi.size}Â²`);
check(mountainAoi.chunks && mountainAoi.chunks.size === chunkApi.samples,
  'chunk groesse 69', `${mountainAoi.chunks && mountainAoi.chunks.size}`);
check(mountainAoi.chunks.windowSamples === 207 && mountainAoi.chunks.span === 3,
  'chunk 3x3 metadaten', `${mountainAoi.chunks.span}×${mountainAoi.chunks.size}`);
check(mountainAoi.chunks.cells.length === 9 && mountainAoi.chunks.neighbors.length === 8,
  'chunk 8 nachbarn', `${mountainAoi.chunks.neighbors.length}`);
check(mountainAoi.chunks.cells[mountainAoi.chunks.centerIndex].cx === picks.mountain.x
  && mountainAoi.chunks.cells[mountainAoi.chunks.centerIndex].cy === picks.mountain.y,
  'chunk zentrum', `${mountainAoi.chunks.cx},${mountainAoi.chunks.cy}`);
check(mountainAoi.chunks.boundaries.length === 2
  && mountainAoi.chunks.boundaries[0] === 69 && mountainAoi.chunks.boundaries[1] === 138,
  'chunk grenzen', mountainAoi.chunks.boundaries.join(','));
check(Math.abs(mountainAoi.params.sampleSpacingM - 1) < 1e-12
  && Math.abs(mountainAoi.params.chunk.metersActual - 1) < 1e-12
  && Math.abs(mountainAoi.chunks.sampleSpacingM - 1) < 1e-12
  && mountainAoi.chunks.windowMeters === 207,
  'chunk 1m-raster',
  `spacing=${mountainAoi.params.sampleSpacingM.toFixed(6)} m · window=${mountainAoi.chunks.windowMeters} m`);
check(mountainAoi.hash === mountainAgain.hash
  && mountainAoi.deriveHash === mountainAgain.deriveHash
  && sameArray(mountainAoi.height, mountainAgain.height, 0)
  && sameArray(mountainAoi.material, mountainAgain.material, 0),
  'chunk determinismus', `${mountainAoi.hash}/${mountainAoi.deriveHash}`);
const waterChunk77 = aoiApi.buildChunkAOI(chunkOptions({ chunkX: 7, chunkY: 7 }));
check(waterChunk77.hash === '07ae437c', 'chunk wasser hash 07ae437c', waterChunk77.hash);
check(waterChunk77.params.chunkMode === true
  && waterChunk77.params.chunkGrid === null, 'chunk modus ohne aoi-raster',
  'chunkMode/kein chunkGrid');
check(mountainAoi.params.multiscale === false
  && mountainAoi.params.derivation.method === 'aoi-copy-1m'
  && mountainAoi.params.interpolation === 'aoi-inherited'
  && mountainAoi.params.seamMode === 'aoi-shared-samples',
  'chunk erbt aoi ohne eigenes noise',
  `${mountainAoi.params.derivation.method}/${mountainAoi.params.interpolation}`);
check(mountainAoi.biome.length === 207 * 207 && mountainAoi.Biome === mountainAoi.biome
  && biomeNames.length > mountainAoi.metrics.chunkCenterBiome,
  'chunk biom array', `${mountainAoi.biome.length} samples`);

const cellSingles = [];
let cellSeam = 0;
let cellMaterialSeam = 0;
let cellWaterSeam = 0;
for (let ky = 0; ky < 3; ky++) {
  for (let kx = 0; kx < 3; kx++) {
    const cell = mountainAoi.chunks.cells[ky * 3 + kx];
    const single = aoiApi.buildChunkAOI(chunkOptions({
      chunkX: cell.cx,
      chunkY: cell.cy,
      chunkSpan: 1,
      contours: false,
      contourInterval: 0,
    }));
    for (let y = 0; y < 69; y++) {
      for (let x = 0; x < 69; x++) {
        const aIdx = (cell.y0 + y) * mountainAoi.size + cell.x0 + x;
        const bIdx = y * single.size + x;
        const d = Math.abs(mountainAoi.height[aIdx] - single.height[bIdx]);
        if (d > cellSeam) cellSeam = d;
        if (mountainAoi.material[aIdx] !== single.material[bIdx]) cellMaterialSeam++;
        if (mountainAoi.surfaceWater[aIdx] !== single.surfaceWater[bIdx]) cellWaterSeam++;
      }
    }
    cellSingles.push({ cell: cell, aoi: single });
  }
}
check(cellSeam === 0 && cellMaterialSeam === 0 && cellWaterSeam === 0,
  'chunk naht 3x3 vs 9 einzeln',
  `hoehe=${cellSeam.toExponential(2)} m · material=${cellMaterialSeam} · wasser=${cellWaterSeam}`);

function seamStep(left, right, vertical) {
  let seamMax = 0;
  let seamSum = 0;
  let naturalMax = 0;
  let naturalSum = 0;
  let count = 0;
  const size = 69;
  for (let i = 0; i < size; i++) {
    const li = vertical ? i * size + size - 1 : (size - 1) * size + i;
    const ri = vertical ? i * size : i;
    const lm = vertical ? li - 1 : li - size;
    const rm = vertical ? ri + 1 : ri + size;
    if (left.water[li] || right.water[ri]) continue;
    const seam = Math.abs(left.height[li] - right.height[ri]);
    const natural = Math.max(Math.abs(left.height[li] - left.height[lm]),
      Math.abs(right.height[rm] - right.height[ri]));
    if (seam > seamMax) seamMax = seam;
    if (natural > naturalMax) naturalMax = natural;
    seamSum += seam;
    naturalSum += natural;
    count++;
  }
  return {
    seamMax: seamMax,
    seamMean: count > 0 ? seamSum / count : 0,
    naturalMax: naturalMax,
    naturalMean: count > 0 ? naturalSum / count : 0,
    count: count,
  };
}

let chunkSeamMax = 0;
let naturalMax = 0;
let seamMean = 0;
let naturalMean = 0;
let seamCount = 0;
for (let kab = 0; kab < 2; kab++) {
  for (let ky = 0; ky < 3; ky++) {
    const left = cellSingles[ky * 3 + kab].aoi;
    const right = cellSingles[ky * 3 + kab + 1].aoi;
    const metric = seamStep(left, right, true);
    if (metric.seamMax > chunkSeamMax) chunkSeamMax = metric.seamMax;
    if (metric.naturalMax > naturalMax) naturalMax = metric.naturalMax;
    seamMean += metric.seamMean * metric.count;
    naturalMean += metric.naturalMean * metric.count;
    seamCount += metric.count;
  }
}
for (let kab = 0; kab < 2; kab++) {
  for (let kx = 0; kx < 3; kx++) {
    const up = cellSingles[kab * 3 + kx].aoi;
    const down = cellSingles[(kab + 1) * 3 + kx].aoi;
    const metric = seamStep(up, down, false);
    if (metric.seamMax > chunkSeamMax) chunkSeamMax = metric.seamMax;
    if (metric.naturalMax > naturalMax) naturalMax = metric.naturalMax;
    seamMean += metric.seamMean * metric.count;
    naturalMean += metric.naturalMean * metric.count;
    seamCount += metric.count;
  }
}
seamMean = seamCount > 0 ? seamMean / seamCount : 0;
naturalMean = seamCount > 0 ? naturalMean / seamCount : 0;
const seamRatio = naturalMean > 1e-9 ? seamMean / naturalMean : 1;
console.log(`INFO  chunk naht 4 kanten seamMax=${chunkSeamMax.toFixed(3)} m naturalMax=${naturalMax.toFixed(3)} m mean-ratio=${seamRatio.toFixed(2)}`);
check(chunkSeamMax <= naturalMax * 1.05 + 0.01 && seamRatio <= 1.35,
  'chunk naht 4 kanten im gradienten',
  `seam ${chunkSeamMax.toFixed(3)} <= natürlich ${naturalMax.toFixed(3)} m · ratio ${seamRatio.toFixed(2)}`);

function bandingMetric(aoi) {
  const size = aoi.size;
  const rowMean = new Float64Array(size);
  const colMean = new Float64Array(size);
  for (let y = 0; y < size; y++) {
    let sum = 0;
    for (let x = 0; x < size; x++) sum += aoi.height[y * size + x];
    rowMean[y] = sum / size;
  }
  for (let x = 0; x < size; x++) {
    let sum = 0;
    for (let y = 0; y < size; y++) sum += aoi.height[y * size + x];
    colMean[x] = sum / size;
  }
  let rowCurv = 0;
  let colCurv = 0;
  let rowStep = 0;
  for (let i = 1; i < size - 1; i++) {
    rowCurv += Math.abs(rowMean[i + 1] - 2 * rowMean[i] + rowMean[i - 1]);
    colCurv += Math.abs(colMean[i + 1] - 2 * colMean[i] + colMean[i - 1]);
  }
  for (let i = 1; i < size; i++) rowStep += Math.abs(rowMean[i] - rowMean[i - 1]);
  return {
    rowCurv: rowCurv / (size - 2),
    colCurv: colCurv / (size - 2),
    rowStep: rowStep / (size - 1),
  };
}

function maxAdjacentHeight(field, size) {
  let max = 0;
  for (let y = 0; y < size; y++) {
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const idx = row + x;
      if (x + 1 < size) {
        const d = Math.abs(field[idx + 1] - field[idx]);
        if (d > max) max = d;
      }
      if (y + 1 < size) {
        const d = Math.abs(field[idx + size] - field[idx]);
        if (d > max) max = d;
      }
    }
  }
  return max;
}

function highFrequencyRms(field, size, water) {
  let sum = 0;
  let count = 0;
  for (let y = 1; y < size - 1; y++) {
    const row = y * size;
    for (let x = 1; x < size - 1; x++) {
      const idx = row + x;
      if (water && water[idx]) continue;
      let mean = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          mean += field[idx + dy * size + dx];
        }
      }
      mean /= 9;
      const d = field[idx] - mean;
      sum += d * d;
      count++;
    }
  }
  return count > 0 ? Math.sqrt(sum / count) : 0;
}

function chunkRegionFromAoi(aoi, chunk) {
  const size = chunk.size;
  const start = (aoi.size - chunk.params.derivation.sourceSize) / 2
    + chunk.metrics.windowStart;
  const height = new Float32Array(size * size);
  const baseHeight = new Float32Array(size * size);
  const water = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    const srcRow = (start + y) * aoi.size + start;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      height[row + x] = aoi.height[srcRow + x];
      baseHeight[row + x] = aoi.baseHeight[srcRow + x];
      water[row + x] = aoi.water[srcRow + x];
    }
  }
  return {
    size: size,
    start: start,
    height: height,
    baseHeight: baseHeight,
    water: water,
  };
}

function bigAoiAt(chunk) {
  return aoiApi.buildAOI({
    terrain: terrain,
    nodes: terrain.nodes,
    climate: climate,
    seed: 7,
    cx: chunk.chunks.cx + 0.5,
    cy: chunk.chunks.cy + 0.5,
    size: 1024,
    contours: false,
    riverPipeline: 'legacy',
  });
}

const bigCases = [
  { name: 'mountain', chunk: mountainAoi, big: bigAoiAt(mountainAoi) },
  { name: 'flat', chunk: flatAoi, big: bigAoiAt(flatAoi) },
  { name: 'river', chunk: riverChunk, big: bigAoiAt(riverChunk) },
];
let aoiSampleHeight = 0;
let aoiSampleBase = 0;
let aoiSampleWater = 0;
let aoiAdjacentDiff = 0;
let aoiHighFreqDiff = 0;
let flatRegionBand = null;
for (let i = 0; i < bigCases.length; i++) {
  const item = bigCases[i];
  const region = chunkRegionFromAoi(item.big, item.chunk);
  let localHeight = 0;
  let localBase = 0;
  let localWater = 0;
  for (let j = 0; j < region.height.length; j++) {
    localHeight = Math.max(localHeight,
      Math.abs(region.height[j] - item.chunk.height[j]));
    localBase = Math.max(localBase,
      Math.abs(region.baseHeight[j] - item.chunk.baseHeight[j]));
    if (region.water[j] !== item.chunk.water[j]) localWater++;
  }
  aoiSampleHeight = Math.max(aoiSampleHeight, localHeight);
  aoiSampleBase = Math.max(aoiSampleBase, localBase);
  aoiSampleWater = Math.max(aoiSampleWater, localWater);
  const chunkAdjacent = maxAdjacentHeight(item.chunk.height, item.chunk.size);
  const regionAdjacent = maxAdjacentHeight(region.height, region.size);
  aoiAdjacentDiff = Math.max(aoiAdjacentDiff,
    Math.abs(chunkAdjacent - regionAdjacent));
  const chunkHf = highFrequencyRms(item.chunk.height, item.chunk.size,
    item.chunk.surfaceWater);
  const regionHf = highFrequencyRms(region.height, region.size, item.chunk.surfaceWater);
  aoiHighFreqDiff = Math.max(aoiHighFreqDiff, Math.abs(chunkHf - regionHf));
  if (item.name === 'flat') flatRegionBand = bandingMetric(region);
  console.log(`INFO  chunk<->aoi ${item.name} start=${region.start} height=${localHeight.toExponential(2)} base=${localBase.toExponential(2)} water=${localWater} adjacent=${regionAdjacent.toFixed(3)} m hf=${regionHf.toFixed(4)} m`);
}
check(aoiSampleHeight === 0 && aoiSampleBase === 0 && aoiSampleWater === 0,
  'chunk == AOI-sample an stichproben',
  `hoehe=${aoiSampleHeight.toExponential(2)} · basis=${aoiSampleBase.toExponential(2)} · wasser=${aoiSampleWater}`);
check(aoiAdjacentDiff === 0 && aoiHighFreqDiff < 1e-9,
  'chunk keine neue hochfrequenz',
  `adjacent-diff=${aoiAdjacentDiff.toExponential(2)} · hf-diff=${aoiHighFreqDiff.toExponential(2)} m`);

const flatBand = bandingMetric(flatAoi);
const flatBandDiff = flatRegionBand ? Math.max(
  Math.abs(flatBand.rowCurv - flatRegionBand.rowCurv),
  Math.abs(flatBand.colCurv - flatRegionBand.colCurv),
  Math.abs(flatBand.rowStep - flatRegionBand.rowStep)) : Infinity;
console.log(`INFO  banding flach chunk rowCurv=${flatBand.rowCurv.toFixed(6)} colCurv=${flatBand.colCurv.toFixed(6)} rowStep=${flatBand.rowStep.toFixed(6)} m aoi-diff=${flatBandDiff.toExponential(2)}`);
check(flatBandDiff < 1e-9,
  'banding flach aus aoi geerbt',
  `row ${flatBand.rowCurv.toFixed(6)} · col ${flatBand.colCurv.toFixed(6)} · step ${flatBand.rowStep.toFixed(6)} m · diff ${flatBandDiff.toExponential(2)}`);

function rowBanding(aoi) {
  const size = aoi.size;
  const means = new Float64Array(size);
  for (let y = 0; y < size; y++) {
    let sum = 0;
    for (let x = 0; x < size; x++) {
      sum += aoi.height[y * size + x] - aoi.baseHeight[y * size + x];
    }
    means[y] = sum / size;
  }
  const radius = 24;
  const highpass = new Float64Array(size);
  for (let y = 0; y < size; y++) {
    const lo = Math.max(0, y - radius);
    const hi = Math.min(size - 1, y + radius);
    let sum = 0;
    for (let k = lo; k <= hi; k++) sum += means[k];
    highpass[y] = means[y] - sum / (hi - lo + 1);
  }
  let rms = 0;
  let max = 0;
  let step = 0;
  for (let y = 0; y < size; y++) {
    rms += highpass[y] * highpass[y];
    if (Math.abs(highpass[y]) > max) max = Math.abs(highpass[y]);
    if (y > 0) step += Math.abs(highpass[y] - highpass[y - 1]);
  }
  const pitch = Math.round(aoi.params.metersPerWorldPixel / aoi.params.sampleSpacingM);
  let num = 0;
  let den = 0;
  for (let y = 0; y + pitch < size; y++) num += highpass[y] * highpass[y + pitch];
  for (let y = 0; y < size; y++) den += highpass[y] * highpass[y];
  return {
    rms: Math.sqrt(rms / size),
    max: max,
    step: step / (size - 1),
    pitch: pitch,
    corr: den > 0 ? num / den : 0,
  };
}

const flat1024n0 = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  cx: picks.flat.x, cy: picks.flat.y, size: 1024, noiseStrength: 0,
  structureStrength: 0,
}));
const flat1024n1 = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  cx: picks.flat.x, cy: picks.flat.y, size: 1024, noiseStrength: 1,
  structureStrength: 0,
}));
const flat1024Band0 = rowBanding(flat1024n0);
const flat1024Band1 = rowBanding(flat1024n1);
const flat1024Grid0 = bandingMetric(flat1024n0);
const flat1024Grid1 = bandingMetric(flat1024n1);
console.log(`INFO  aoi banding flach 1024 noise0 rms=${flat1024Band0.rms.toFixed(6)} max=${flat1024Band0.max.toFixed(6)} m`);
console.log(`INFO  aoi banding flach 1024 noise1 rms=${flat1024Band1.rms.toFixed(6)} max=${flat1024Band1.max.toFixed(6)} step=${flat1024Band1.step.toFixed(6)} pitch=${flat1024Band1.pitch} corr=${flat1024Band1.corr.toFixed(3)}`);
check(flat1024Band0.rms < 0.02 && flat1024Band0.max < 0.05,
  'aoi banding flat noise0', `${flat1024Band0.rms.toFixed(6)} / ${flat1024Band0.max.toFixed(6)} m`);
check(flat1024Band1.rms < 0.02 && flat1024Band1.max < 0.05
  && flat1024Band1.step < 0.005 && Math.abs(flat1024Band1.corr) < 0.4,
  'aoi banding flat noise1',
  `rms ${flat1024Band1.rms.toFixed(6)} · max ${flat1024Band1.max.toFixed(6)} · step ${flat1024Band1.step.toFixed(6)} m · lag${flat1024Band1.pitch} ${flat1024Band1.corr.toFixed(3)}`);
check(flat1024Grid0.rowCurv < 0.0015 && flat1024Grid0.rowStep < 0.02,
  'aoi banding zeilendifferenz 1024 base',
  `rowCurv ${flat1024Grid0.rowCurv.toFixed(6)} · rowStep ${flat1024Grid0.rowStep.toFixed(6)} m`);
check(flat1024Grid1.rowCurv < 0.0015 && flat1024Grid1.rowStep < 0.025,
  'aoi banding zeilendifferenz 1024 noise1',
  `rowCurv ${flat1024Grid1.rowCurv.toFixed(6)} · rowStep ${flat1024Grid1.rowStep.toFixed(6)} m`);

function detailBanding(aoi) {
  const size = aoi.size;
  const rowMean = new Float64Array(size);
  const colMean = new Float64Array(size);
  for (let y = 0; y < size; y++) {
    let sum = 0;
    for (let x = 0; x < size; x++) {
      sum += aoi.height[y * size + x] - aoi.baseHeight[y * size + x];
    }
    rowMean[y] = sum / size;
  }
  for (let x = 0; x < size; x++) {
    let sum = 0;
    for (let y = 0; y < size; y++) {
      sum += aoi.height[y * size + x] - aoi.baseHeight[y * size + x];
    }
    colMean[x] = sum / size;
  }
  const radius = 24;
  function band(means) {
    const hp = new Float64Array(size);
    for (let i = 0; i < size; i++) {
      const lo = Math.max(0, i - radius);
      const hi = Math.min(size - 1, i + radius);
      let sum = 0;
      for (let k = lo; k <= hi; k++) sum += means[k];
      hp[i] = means[i] - sum / (hi - lo + 1);
    }
    let rms = 0;
    let step = 0;
    for (let i = 0; i < size; i++) {
      rms += hp[i] * hp[i];
      if (i > 0) step += Math.abs(hp[i] - hp[i - 1]);
    }
    const pitch = Math.round(aoi.params.metersPerWorldPixel / aoi.params.sampleSpacingM);
    let num = 0;
    let den = 0;
    for (let i = 0; i + pitch < size; i++) num += hp[i] * hp[i + pitch];
    for (let i = 0; i < size; i++) den += hp[i] * hp[i];
    const rmsVal = Math.sqrt(rms / size);
    return {
      rms: rmsVal,
      stepNorm: rmsVal > 1e-9 ? step / (size - 1) / rmsVal : 0,
      corr: den > 0 ? num / den : 0,
      pitch: pitch,
    };
  }
  return { row: band(rowMean), col: band(colMean) };
}

const structBanding = detailBanding(size1024);
console.log(`INFO  aoi struktur banding 1024 row corr=${structBanding.row.corr.toFixed(3)} step=${structBanding.row.stepNorm.toFixed(3)} col corr=${structBanding.col.corr.toFixed(3)} step=${structBanding.col.stepNorm.toFixed(3)}`);
check(Math.abs(structBanding.row.corr) < 0.4 && Math.abs(structBanding.col.corr) < 0.4
  && structBanding.row.stepNorm < 0.35 && structBanding.col.stepNorm < 0.35,
  'aoi struktur ohne zeilen-/spaltenbanding',
  `row ${structBanding.row.corr.toFixed(3)}/${structBanding.row.stepNorm.toFixed(3)} · col ${structBanding.col.corr.toFixed(3)}/${structBanding.col.stepNorm.toFixed(3)}`);
console.log(`INFO  aoi struktur 1024 rms=${detail1024.detailRms.toFixed(3)} m max=${detail1024.maxDetail.toFixed(3)} m adjacent=${detail1024.maxAdjacent.toFixed(3)} m stufen=${detail1024.distinct} dirMax=${detail1024.dirMaxShare.toFixed(3)} entropy=${detail1024.dirEntropy.toFixed(2)} x/y=${detail1024.gradRatioXY.toFixed(2)}`);
check(detail1024.detailRms > 0.8 && detail1024.maxDetail > 1.5,
  'aoi struktur rauheit plausibel',
  `rms ${detail1024.detailRms.toFixed(3)} · max ${detail1024.maxDetail.toFixed(3)} m`);
check(detail1024.distinct > 1024, 'aoi struktur nicht nur stuetzwerte',
  `${detail1024.distinct} hoehenstufen`);
check(detail1024.dirMaxShare < 0.30 && detail1024.dirEntropy > 2.0
  && detail1024.gradRatioXY > 0.5 && detail1024.gradRatioXY < 2.0,
  'aoi struktur gradientenrichtungen',
  `max ${detail1024.dirMaxShare.toFixed(3)} · entropy ${detail1024.dirEntropy.toFixed(2)} · x/y ${detail1024.gradRatioXY.toFixed(2)}`);
check(detail1024.maxAdjacent <= 6, 'aoi struktur ohne spruenge',
  `${detail1024.maxAdjacent.toFixed(3)} <= 6.000 m`);

const structMountain = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  cx: picks.mountain.x, cy: picks.mountain.y, size: 256,
}));
const structHill = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  cx: picks.hill.x, cy: picks.hill.y, size: 256,
}));
const structFlat = aoiApi.buildAOI(Object.assign({}, baseOptions, {
  cx: picks.flat.x, cy: picks.flat.y, size: 256,
}));
console.log(`INFO  aoi struktur biome mountain=${structMountain.metrics.structureRms.toFixed(3)} hill=${structHill.metrics.structureRms.toFixed(3)} flat=${structFlat.metrics.structureRms.toFixed(3)} m`);
console.log(`INFO  aoi ridge biome mountain=${structMountain.metrics.structureRidgeRms.toFixed(3)} hill=${structHill.metrics.structureRidgeRms.toFixed(3)} flat=${structFlat.metrics.structureRidgeRms.toFixed(3)} m`);
check(structMountain.metrics.structureRms > structHill.metrics.structureRms * 1.3,
  'aoi struktur gebirge > huegel',
  `${structMountain.metrics.structureRms.toFixed(3)} > ${structHill.metrics.structureRms.toFixed(3)} m`);
check(structHill.metrics.structureRms > structFlat.metrics.structureRms * 1.05,
  'aoi struktur huegel > flach',
  `${structHill.metrics.structureRms.toFixed(3)} > ${structFlat.metrics.structureRms.toFixed(3)} m`);
check(structMountain.metrics.structureRidgeRms
  > structHill.metrics.structureRidgeRms * 2,
  'saoi8 ridge gebirge > huegel',
  `${structMountain.metrics.structureRidgeRms.toFixed(3)} > ${structHill.metrics.structureRidgeRms.toFixed(3)} m`);
check(structHill.metrics.structureRidgeRms
  > structFlat.metrics.structureRidgeRms * 1.2,
  'saoi8 ridge huegel > flach',
  `${structHill.metrics.structureRidgeRms.toFixed(3)} > ${structFlat.metrics.structureRidgeRms.toFixed(3)} m`);

let ditherRowMax = 0;
let ditherColMax = 0;
let ditherRowRms = 0;
let ditherRows = new Float64Array(1024);
let ditherCols = new Float64Array(1024);
let ditherRangeOk = true;
for (let y = 0; y < 1024; y++) {
  for (let x = 0; x < 1024; x++) {
    const value = aoiApi.dither(x, y);
    if (!(value >= -1 && value < 1)) ditherRangeOk = false;
    ditherRows[y] += value;
    ditherCols[x] += value;
  }
}
for (let i = 0; i < 1024; i++) {
  ditherRows[i] /= 1024;
  ditherCols[i] /= 1024;
  if (Math.abs(ditherRows[i]) > ditherRowMax) ditherRowMax = Math.abs(ditherRows[i]);
  if (Math.abs(ditherCols[i]) > ditherColMax) ditherColMax = Math.abs(ditherCols[i]);
  ditherRowRms += ditherRows[i] * ditherRows[i];
}
let ditherLag8 = 0;
let ditherEnergy = 0;
for (let i = 0; i < 1024; i++) ditherEnergy += ditherRows[i] * ditherRows[i];
for (let i = 0; i + 8 < 1024; i++) ditherLag8 += ditherRows[i] * ditherRows[i + 8];
console.log(`INFO  dither bias row=${ditherRowMax.toFixed(4)} col=${ditherColMax.toFixed(4)} rms=${Math.sqrt(ditherRowRms / 1024).toFixed(4)} lag8=${(ditherLag8 / ditherEnergy).toFixed(3)}`);
check(ditherRangeOk && ditherRowMax < 0.08 && ditherColMax < 0.08
  && Math.abs(ditherLag8 / ditherEnergy) < 0.15,
  'aoi dither zeilen/perioden neutral',
  `row ${ditherRowMax.toFixed(4)} · col ${ditherColMax.toFixed(4)} · lag8 ${(ditherLag8 / ditherEnergy).toFixed(3)}`);

const perf1024Runs = [];
for (let i = 0; i < 3; i++) {
  perf1024Runs.push(aoiApi.buildAOI(Object.assign({}, baseOptions, { size: 1024 })));
}
const perf1024Ms = perf1024Runs.map(function (item) { return item.buildMs; });
const perf1024Min = Math.min.apply(null, perf1024Ms);
const perf1024Avg = perf1024Ms.reduce(function (a, b) { return a + b; }, 0)
  / perf1024Ms.length;
console.log(`INFO  performance 1024 runs=${perf1024Ms.map(function (v) { return v.toFixed(2); }).join(', ')} ms min=${perf1024Min.toFixed(2)} avg=${perf1024Avg.toFixed(2)} ms`);
check(perf1024Min <= 2000, 'performance 1024 ziel (<2 s)', `${perf1024Min.toFixed(2)} <= 2000 ms`);
check(perf1024Avg <= 2000, 'performance 1024 mittel (<2 s)', `${perf1024Avg.toFixed(2)} <= 2000 ms`);

let boundaryMax = 0;
let interiorMax = 0;
for (let y = 0; y < 207; y++) {
  const row = y * 207;
  for (let x = 0; x < 206; x++) {
    if (mountainAoi.water[row + x] || mountainAoi.water[row + x + 1]) continue;
    const d = Math.abs(mountainAoi.height[row + x + 1] - mountainAoi.height[row + x]);
    if (x === 68 || x === 137) {
      if (d > boundaryMax) boundaryMax = d;
    } else if (x >= 80 && x <= 126) {
      if (d > interiorMax) interiorMax = d;
    }
  }
}
for (let y = 0; y < 206; y++) {
  const row = y * 207;
  for (let x = 0; x < 207; x++) {
    if (mountainAoi.water[row + x] || mountainAoi.water[row + 207 + x]) continue;
    const d = Math.abs(mountainAoi.height[row + 207 + x] - mountainAoi.height[row + x]);
    if (y === 68 || y === 137) {
      if (d > boundaryMax) boundaryMax = d;
    } else if (y >= 80 && y <= 126) {
      if (d > interiorMax) interiorMax = d;
    }
  }
}
check(boundaryMax <= interiorMax * 1.05 + 0.02,
  'chunk grenzen ohne spruenge',
  `grenze ${boundaryMax.toFixed(3)} m · innen ${interiorMax.toFixed(3)} m`);
check(chunkDetail.waterFlatFail === 0 && chunkDetail.waterSlopeFail === 0,
  'chunk wasser flach', `${chunkDetail.waterFlatFail} / ${chunkDetail.waterSlopeFail}`);

const contours = mountainAoi.contours;
let contourFinite = true;
let contourMin = Infinity;
let contourMax = -Infinity;
let contourMonotone = true;
for (let i = 0; i < contours.levels.length; i++) {
  if (!isFinite(contours.levels[i])) contourFinite = false;
  if (i > 0 && !(contours.levels[i] > contours.levels[i - 1])) contourMonotone = false;
}
for (let i = 0; i < contours.lines.length; i++) {
  const coords = contours.lines[i].coords;
  for (let k = 0; k < coords.length; k++) {
    if (!isFinite(coords[k])) contourFinite = false;
    if (coords[k] < contourMin) contourMin = coords[k];
    if (coords[k] > contourMax) contourMax = coords[k];
  }
}
check(contours && contours.levels.length > 0 && contours.segmentCount > 0,
  'konturen vorhanden', `${contours.segmentCount} segmente / ${contours.levels.length} level`);
check(contourFinite, 'konturen endlich', `${contourMax.toFixed(1)} max`);
check(contourMonotone, 'konturen monoton', `${contours.levels[0].toFixed(2)}..${contours.levels[contours.levels.length - 1].toFixed(2)} m`);
check(contourMin >= -1 && contourMax <= 208, 'konturen im raster',
  `${contourMin.toFixed(1)}..${contourMax.toFixed(1)}`);

const contour1 = buildChunkAt(picks.mountain, { contourInterval: 1 });
const contour10 = buildChunkAt(picks.mountain, { contourInterval: 10 });
check(contour1.contours.levels.length >= contour10.contours.levels.length,
  'konturintervall skaliert',
  `${contour1.contours.levels.length} >= ${contour10.contours.levels.length}`);
check(contour1.contours.segmentCount > contour10.contours.segmentCount,
  'konturdichte skaliert',
  `${contour1.contours.segmentCount} > ${contour10.contours.segmentCount}`);
check(contour1.contours.effectiveInterval <= 1 + 1e-9,
  'konturintervall 1 m', contour1.contours.effectiveInterval.toFixed(3));

check(mountainAoi.metrics.roughnessM > hillAoi.metrics.roughnessM * 1.5,
  'biom-noise gebirge > huegel',
  `${mountainAoi.metrics.roughnessM.toFixed(3)} > ${hillAoi.metrics.roughnessM.toFixed(3)} m`);
check(hillAoi.metrics.roughnessM > flatAoi.metrics.roughnessM * 1.1,
  'biom-noise huegel > flach',
  `${hillAoi.metrics.roughnessM.toFixed(3)} > ${flatAoi.metrics.roughnessM.toFixed(3)} m`);
check(waterAoi.metrics.roughnessM === 0 && waterAoi.metrics.waterShare > 0.9,
  'biom-noise wasser flach',
  `rough=${waterAoi.metrics.roughnessM.toFixed(3)} water=${(waterAoi.metrics.waterShare * 100).toFixed(1)} %`);

let materialRangeOk = true;
for (let i = 0; i < mountainAoi.material.length; i++) {
  if (mountainAoi.material[i] > 6) materialRangeOk = false;
}
const materialSum = mountainAoi.materialShares.reduce(function (a, b) { return a + b; }, 0);
check(materialRangeOk && materialSum === mountainAoi.height.length
  && mountainAoi.materialNames.length === 7,
  'material ids plausibel',
  `${mountainAoi.materialNames.length} ids · summe ${materialSum}`);
let waterMaterialFail = 0;
for (let i = 0; i < waterAoi.surfaceWater.length; i++) {
  if (waterAoi.surfaceWater[i] && waterAoi.material[i] !== 0) waterMaterialFail++;
}
check(waterMaterialFail === 0 && waterAoi.materialShares[0] === waterAoi.height.length,
  'material wasser konsistent', `${waterMaterialFail} abweichungen`);
check(mountainAoi.materialFractions[6] > 0.12,
  'material gebirge fels',
  `${(mountainAoi.materialFractions[6] * 100).toFixed(1)} %`);
check(hillAoi.materialFractions[3] > 0.4,
  'material huegel waldboden',
  `${(hillAoi.materialFractions[3] * 100).toFixed(1)} %`);
check(flatAoi.materialFractions[3] > 0.4,
  'material flach waldboden',
  `${(flatAoi.materialFractions[3] * 100).toFixed(1)} %`);
check(riverChunk.materialFractions[5] > 0.2,
  'material fluss sumpf',
  `${(riverChunk.materialFractions[5] * 100).toFixed(1)} %`);
check((hillAoi.metrics.shoreCells > 0 || riverChunk.metrics.shoreCells > 0)
  && (riverChunk.metrics.shallowCells > 0 || waterAoi.metrics.shallowCells > 0),
  'ufer und flachwasser vorhanden',
  `ufer ${hillAoi.metrics.shoreCells}/${riverChunk.metrics.shoreCells} · flach ${riverChunk.metrics.shallowCells}/${waterAoi.metrics.shallowCells}`);
check(waterAoi.metrics.biomass === 0
  && hillAoi.metrics.biomass > mountainAoi.metrics.biomass,
  'biomasse plausibel',
  `wasser ${waterAoi.metrics.biomass.toFixed(2)} · huegel ${hillAoi.metrics.biomass.toFixed(2)} · gebirge ${mountainAoi.metrics.biomass.toFixed(2)}`);

check(riverChunk.metrics.riverWaterCells > 0
  && riverChunk.metrics.activeRiverCount > 0
  && riverChunk.metrics.waterShare >= riverChunk.metrics.riverWaterShare,
  'aktive fluesse als wasser',
  `${riverChunk.metrics.riverWaterCells} zellen · ${riverChunk.metrics.activeRiverCount} aktiv`);
check(hillAoi.metrics.dryRiverCells > 0 && hillAoi.metrics.dryRiverWaterCells === 0,
  'trockene rinnen kein wasser',
  `trocken ${hillAoi.metrics.dryRiverCells} · wasser ${hillAoi.metrics.dryRiverWaterCells}`);
check(waterAoi.metrics.riverWaterCells === 0
  && mountainAoi.metrics.waterShare === 0,
  'wasser aus aoi-maske',
  `wasser-chunk fluesse ${waterAoi.metrics.riverWaterCells} · gebirge wasser ${(mountainAoi.metrics.waterShare * 100).toFixed(2)} %`);

check(riverChunk.hash === riverChunkAgain.hash
  && riverChunk.deriveHash === riverChunkAgain.deriveHash
  && sameArray(riverChunk.height, riverChunkAgain.height, 0)
  && sameArray(riverChunk.material, riverChunkAgain.material, 0),
  'chunk determinismus fluss', `${riverChunk.hash}/${riverChunk.deriveHash}`);
check(riverChunk.hash === '88985548' && riverChunk.deriveHash === '46057917',
  'wasser-chunk hash unveraendert', `${riverChunk.hash}/${riverChunk.deriveHash}`);
console.log(`INFO  chunk wasserband 621,47 cells=${riverChunk.metrics.waterBandCells} cov=${riverChunk.metrics.waterCoverageSum.toFixed(2)} minW=${riverChunk.metrics.waterBandMinWidthPx.toFixed(2)} px bed=${riverChunk.metrics.waterBedHalfWidthPx.toFixed(2)} iso=${riverChunk.metrics.waterBandIsolatedCells} thin=${riverChunk.metrics.waterBandThinCells} narrow=${riverChunk.metrics.waterBandNarrowCells} comp=${riverChunk.metrics.waterBandComponents} largest=${riverChunk.metrics.waterBandLargestShare.toFixed(4)} hidden=${riverChunk.metrics.waterHiddenStreamCells}`);
check(riverChunk.metrics.waterBandCells > 0
  && riverChunk.metrics.waterBandMinWidthPx >= 3
  && riverChunk.metrics.waterBedMarginPx >= 0,
  'wasserband mindestbreite und bett',
  `${riverChunk.metrics.waterBandCells} zellen · min ${riverChunk.metrics.waterBandMinWidthPx.toFixed(2)} px · bett +${riverChunk.metrics.waterBedMarginPx.toFixed(2)} px`);
check(riverChunk.metrics.waterBandIsolatedCells === 0
  && riverChunk.metrics.waterBandComponents >= 1
  && riverChunk.metrics.waterBandLargestShare >= 0.9
  && riverChunk.metrics.waterBandNarrowCells <= riverChunk.metrics.waterBandComponents * 4
  && riverChunk.metrics.waterBandThinCells <= riverChunk.metrics.waterBandComponents * 2,
  'wasserband 8er-konnektivitaet',
  `iso ${riverChunk.metrics.waterBandIsolatedCells} · thin ${riverChunk.metrics.waterBandThinCells} · narrow ${riverChunk.metrics.waterBandNarrowCells} · komponenten ${riverChunk.metrics.waterBandComponents} · groesste ${(riverChunk.metrics.waterBandLargestShare * 100).toFixed(2)} %`);
check(riverChunk.metrics.waterCoverageSum >= riverChunk.metrics.waterBandCells * 0.85
  && riverChunk.metrics.waterCoverageSum <= riverChunk.metrics.waterBandCells * 1.2
  && riverChunk.metrics.waterCoverageMean >= 0.5
  && riverChunk.metrics.waterCoverageMean <= 1,
  'wasserband coverage plausibel',
  `summe ${riverChunk.metrics.waterCoverageSum.toFixed(2)} / ${riverChunk.metrics.waterBandCells} zellen · mittel ${riverChunk.metrics.waterCoverageMean.toFixed(3)}`);
check(riverChunk.metrics.waterHiddenStreamCells === 0,
  'wasserband keine versteckten rinnsale im legacy-chunk',
  `${riverChunk.metrics.waterHiddenStreamCells} zellen`);
check(sameArray(riverChunk.waterBand, riverChunkAgain.waterBand, 0)
  && sameArray(riverChunk.waterCoverage, riverChunkAgain.waterCoverage, 0),
  'wasserband determinismus', 'band/coverage identisch');
check(mountainAoi.buildMs <= 800, 'chunk performance', `${mountainAoi.buildMs.toFixed(1)} <= 800 ms`);

const saoi9Default = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi9Preset));
const saoi9Again = aoiApi.buildAOI(Object.assign({}, saoiBase, saoi9Preset));
const saoi9Cross = aoiCrossingCheck(saoi9Default, {
  corridor: true, visibleOnly: false, clearance: 2,
});
const saoi9CrossVisible = aoiCrossingCheck(saoi9Default, {
  corridor: true, visibleOnly: true, clearance: 2,
});
console.log(`INFO  saoi9 512 hash=${saoi9Default.hash} profileUp=${saoi9Default.metrics.riverProfileUpwardSegments} bedUp=${saoi9Default.metrics.riverProfileBedUpwardSegments} vnotch=${(saoi9Default.metrics.riverCarveVNotchShare * 100).toFixed(2)} % falloff=${saoi9Default.metrics.riverCarveFalloffMeanM.toFixed(1)} m core=${saoi9Default.metrics.riverCarveCoreDepthMeanM.toFixed(2)} m invis=${saoi9Default.metrics.invisibleRiverMaxCutM.toFixed(3)} m`);
console.log(`INFO  saoi9 cross=${saoi9Cross.crossings}/${saoi9Cross.corridorConflicts} visible=${saoi9CrossVisible.crossings}/${saoi9CrossVisible.corridorConflicts} final=${saoi9Default.metrics.aoiRiverFinalCrossings}/${saoi9Default.metrics.aoiRiverFinalSharedNodeCrossings}/${saoi9Default.metrics.aoiRiverFinalCorridorConflicts} unresolved=${saoi9Default.metrics.aoiRiverUnresolved}`);
check(saoi9Default.params.riverProfileCarve === true
  && saoi9Default.params.riverCrossingGate === 'liang-barsky'
  && saoi9Default.params.riverCarveZoneFactor === 8
  && saoi9Default.params.riverCarveCoreMinM === 1
  && saoi9Default.params.riverCarveCoreMaxM === 3,
  'saoi9 parameter',
  `${saoi9Default.params.riverProfileCarve}/${saoi9Default.params.riverCrossingGate}/${saoi9Default.params.riverCarveZoneFactor}/${saoi9Default.params.riverCarveCoreMinM}-${saoi9Default.params.riverCarveCoreMaxM}`);
check(saoi9Default.metrics.riverProfileUpwardSegments === 0
  && saoi9Default.metrics.riverProfileBedUpwardSegments === 0
  && saoi9Default.metrics.riverProfileMaxRiseM <= 0.001,
  'saoi9 monotones flussprofil',
  `${saoi9Default.metrics.riverProfileUpwardSegments}/${saoi9Default.metrics.riverProfileBedUpwardSegments} auf · max ${saoi9Default.metrics.riverProfileMaxRiseM.toFixed(3)} m`);
check(saoi9Default.metrics.riverCarveVNotchShare < 0.2
  && saoi9Default.metrics.riverCarveFalloffMeanM >= 3
  && saoi9Default.metrics.riverCarveFalloffMeanM <= 7,
  `v-kerben ${(saoi9Default.metrics.riverCarveVNotchShare * 100).toFixed(2)} % · falloff ${saoi9Default.metrics.riverCarveFalloffMeanM.toFixed(1)} m · breite ${saoi9Default.metrics.riverWidthMeanM.toFixed(1)} m`);
check(saoi9Default.metrics.riverCarveCoreDepthMeanM >= 1
  && saoi9Default.metrics.riverCarveCoreDepthMeanM <= 3,
  'saoi9 kernbett 1-3 m',
  `${saoi9Default.metrics.riverCarveCoreDepthMeanM.toFixed(2)} m`);
check(saoi9Default.metrics.invisibleRiverMaxCutM < 0.3
  && saoi9Default.metrics.invisibleRiverBroadCount === 0,
  'saoi9 unsichtbare rinnen ohne smudge',
  `${saoi9Default.metrics.invisibleRiverMaxCutM.toFixed(3)} m · breit ${saoi9Default.metrics.invisibleRiverBroadCount}`);
check(saoi9Cross.crossings === 0 && saoi9Cross.corridorConflicts === 0
  && saoi9CrossVisible.crossings === 0 && saoi9CrossVisible.corridorConflicts === 0
  && saoi9Default.metrics.aoiRiverFinalCrossings === 0
  && saoi9Default.metrics.aoiRiverFinalSharedNodeCrossings === 0
  && saoi9Default.metrics.aoiRiverFinalCorridorConflicts === 0
  && saoi9Default.metrics.aoiRiverUnresolved === 0,
  'saoi9 kreuzungen 0 final',
  `${saoi9Cross.crossings}/${saoi9Cross.corridorConflicts} · final ${saoi9Default.metrics.aoiRiverFinalCrossings}/${saoi9Default.metrics.aoiRiverFinalSharedNodeCrossings}/${saoi9Default.metrics.aoiRiverFinalCorridorConflicts}`);
check(saoi9Default.hash === saoi9Again.hash
  && sameArray(saoi9Default.height, saoi9Again.height, 0),
  'saoi9 determinismus', saoi9Default.hash);
const saoi9RegressionOff = buildChunkAt({ x: 634, y: 532 },
  Object.assign({}, saoi9Preset, { riverCrossingCheck: false }));
const saoi9RegressionOn = buildChunkAt({ x: 634, y: 532 }, saoi9Preset);
const saoi9RegressionOnAgain = buildChunkAt({ x: 634, y: 532 }, saoi9Preset);
const saoi9RegressionOffCount = countDrawnCrossings(saoi9RegressionOff);
const saoi9RegressionOnCount = countDrawnCrossings(saoi9RegressionOn);
const saoi9RegressionNonShared = aoiCrossingCheck(saoi9RegressionOn, {
  corridor: true, visibleOnly: false, clearance: 2,
});
console.log(`INFO  saoi9 regression 634,532 off=${saoi9RegressionOffCount} on=${saoi9RegressionOnCount} metrics=${saoi9RegressionOn.metrics.aoiRiverCrossings}/${saoi9RegressionOn.metrics.aoiRiverSharedNodeCrossings}/${saoi9RegressionOn.metrics.aoiRiverCorridorConflicts} nonshared=${saoi9RegressionNonShared.crossings}/${saoi9RegressionNonShared.corridorConflicts}`);
check(saoi9RegressionOffCount > 0 && saoi9RegressionOnCount === 0
  && saoi9RegressionNonShared.crossings === 0
  && saoi9RegressionNonShared.corridorConflicts === 0
  && saoi9RegressionOn.metrics.aoiRiverCrossings === 0
  && saoi9RegressionOn.metrics.aoiRiverSharedNodeCrossings === 0
  && saoi9RegressionOn.metrics.aoiRiverCorridorConflicts === 0
  && saoi9RegressionOn.metrics.aoiRiverUnresolved === 0,
  'saoi9 regression kreuzung 634,532',
  `${saoi9RegressionOffCount} -> ${saoi9RegressionOnCount} · ${saoi9RegressionOn.metrics.aoiRiverCrossings}/${saoi9RegressionOn.metrics.aoiRiverSharedNodeCrossings}/${saoi9RegressionOn.metrics.aoiRiverCorridorConflicts}`);
check(saoi9RegressionOn.hash === saoi9RegressionOnAgain.hash
  && sameArray(saoi9RegressionOn.height, saoi9RegressionOnAgain.height, 0),
  'saoi9 regression determinismus', saoi9RegressionOn.hash);
const crossingFixOff = buildChunkAt({ x: 504, y: 499 },
  Object.assign({}, saoi7Preset, { riverCrossingCheck: false }));
const crossingFixOn = buildChunkAt({ x: 504, y: 499 }, saoi7Preset);
const crossingFixOnAgain = buildChunkAt({ x: 504, y: 499 }, saoi7Preset);
const crossingFixBefore = pairDrawnCrossings(crossingFixOff,
  [61569, 61159], [61740, 61159], 6);
const crossingFixAfter = pairDrawnCrossings(crossingFixOn,
  [61569, 61159], [61740, 61159], 6);
const crossingFixEdgeA = findIndexEdge(crossingFixOn.rivers, [61569, 61159]);
const crossingFixEdgeB = findIndexEdge(crossingFixOn.rivers, [61740, 61159]);
console.log(`INFO  crossing-fix 504,499 before=${crossingFixBefore} after=${crossingFixAfter} edges=${crossingFixEdgeA}/${crossingFixEdgeB} metrics=${crossingFixOn.metrics.aoiRiverCrossings}/${crossingFixOn.metrics.aoiRiverSharedNodeCrossings}/${crossingFixOn.metrics.aoiRiverCorridorConflicts} gate=${crossingFixOn.metrics.aoiRiverGateAdjusted}/${crossingFixOn.metrics.aoiRiverGateWidthAdjusted}/${crossingFixOn.metrics.aoiRiverGateDisabled}`);
check(crossingFixBefore > 0 && crossingFixAfter === 0
  && crossingFixEdgeA >= 0 && crossingFixEdgeB >= 0
  && crossingFixOn.metrics.aoiRiverCrossings === 0
  && crossingFixOn.metrics.aoiRiverGateDisabled === 0,
  'crossing-fix 504,499 legacy chunk',
  `${crossingFixBefore} -> ${crossingFixAfter} · edges ${crossingFixEdgeA}/${crossingFixEdgeB} · metrics ${crossingFixOn.metrics.aoiRiverCrossings}/${crossingFixOn.metrics.aoiRiverSharedNodeCrossings}/${crossingFixOn.metrics.aoiRiverCorridorConflicts}`);
check(crossingFixOn.hash === crossingFixOnAgain.hash
  && sameArray(crossingFixOn.height, crossingFixOnAgain.height, 0),
  'crossing-fix determinismus', crossingFixOn.hash);
const saoi9Mountain = buildChunkAt({ x: 510, y: 536 }, saoi9Preset);
check(saoi9Mountain.metrics.cliffShare > 0
  && saoi9Mountain.metrics.cliffShare >= mountainAoi.metrics.cliffShare * 0.5,
  'saoi9 klippen erhalten',
  `${(saoi9Mountain.metrics.cliffShare * 100).toFixed(2)} % >= ${(mountainAoi.metrics.cliffShare * 100).toFixed(2)} % × 0.5`);

const saoi11bChunk = buildChunkAt({ x: 504, y: 499 }, saoi9Preset);
const saoi11bChunkAgain = buildChunkAt({ x: 504, y: 499 }, saoi9Preset);
const saoi11bMetrics = saoi9Default.metrics;
check(saoi11bMetrics.riverWaterSectionCount > 0
  && saoi11bMetrics.riverWaterSectionVarianceMaxM < 0.05
  && saoi11bMetrics.riverWaterBlendStepMaxM <= 0.1,
  'saoi11b wasser flach pro abschnitt',
  `${saoi11bMetrics.riverWaterSectionCount} abschnitte · varianz ${saoi11bMetrics.riverWaterSectionVarianceMaxM.toFixed(6)} mÂ² · stufe ${saoi11bMetrics.riverWaterBlendStepMaxM.toFixed(3)} m`);
let waterDepthFormula = true;
let waterDepthFormulaMax = 0;
for (let i = 0; i < saoi9Default.rivers.length; i++) {
  const river = saoi9Default.rivers[i];
  if (!(river.width > 0) || !river.waterLevels) continue;
  const expected = aoiApi.riverWaterDepthForWidth(river.width);
  if (Math.abs(expected - river.waterDepth) > 1e-9) waterDepthFormula = false;
  if (river.waterDepth > waterDepthFormulaMax) waterDepthFormulaMax = river.waterDepth;
}
check(waterDepthFormula && waterDepthFormulaMax <= 3 + 1e-9
  && saoi11bMetrics.riverWaterDepthMaxM <= 3 + 1e-9,
  'saoi11b tiefe nach breite',
  `formel ${waterDepthFormula ? 'ok' : 'abweichung'} · max ${waterDepthFormulaMax.toFixed(3)} m â‰¤ 3 m`);
const waterNodeLevels = new Map();
for (let i = 0; i < saoi9Default.rivers.length; i++) {
  const river = saoi9Default.rivers[i];
  if (!(river.width > 0) || !river.waterLevels || river.waterLevels.length === 0) continue;
  const first = river.waterLevels[0];
  const last = river.waterLevels[river.waterLevels.length - 1];
  const nodeA = 'n' + river.a;
  const nodeB = 'n' + river.b;
  if (!waterNodeLevels.has(nodeA)) waterNodeLevels.set(nodeA, { min: first, max: first });
  else {
    const e = waterNodeLevels.get(nodeA);
    if (first < e.min) e.min = first;
    if (first > e.max) e.max = first;
  }
  if (!waterNodeLevels.has(nodeB)) waterNodeLevels.set(nodeB, { min: last, max: last });
  else {
    const e = waterNodeLevels.get(nodeB);
    if (last < e.min) e.min = last;
    if (last > e.max) e.max = last;
  }
}
let waterNodeLevelDiff = 0;
for (const entry of waterNodeLevels.values()) {
  const diff = entry.max - entry.min;
  if (diff > waterNodeLevelDiff) waterNodeLevelDiff = diff;
}
check(waterNodeLevelDiff < 1e-9,
  'saoi11b sohle am knoten angeglichen',
  `max ${waterNodeLevelDiff.toExponential(2)} m`);
check(saoi11bChunk.metrics.riverWaterCells > 0
  && saoi11bChunk.waterDepth instanceof Float32Array
  && saoi11bChunk.metrics.waterDepthMeanM > 0
  && saoi11bChunk.metrics.waterDepthMaxM <= 3 + 1e-9
  && saoi11bChunk.metrics.waterBlendStepMaxM <= 0.1
  && saoi11bChunk.metrics.waterSectionVarianceMaxM < 0.05
  && saoi11bChunk.metrics.waterSlopeFail === 0
  && saoi11bChunk.metrics.aoiRiverCrossings === 0,
  'saoi11b chunk wasser auf der sohle',
  `${saoi11bChunk.metrics.riverWaterCells} zellen · tiefe ${saoi11bChunk.metrics.waterDepthMeanM.toFixed(2)}/${saoi11bChunk.metrics.waterDepthMaxM.toFixed(2)} m · stufe ${saoi11bChunk.metrics.waterBlendStepMaxM.toFixed(3)} m · varianz ${saoi11bChunk.metrics.waterSectionVarianceMaxM.toFixed(6)} mÂ² · kreuzungen ${saoi11bChunk.metrics.aoiRiverCrossings}`);
check(saoi11bChunk.hash === saoi11bChunkAgain.hash
  && sameArray(saoi11bChunk.height, saoi11bChunkAgain.height, 0)
  && sameArray(saoi11bChunk.waterDepth, saoi11bChunkAgain.waterDepth, 0),
  'saoi11b determinismus', `${saoi11bChunk.hash}/${saoi11bChunk.deriveHash}`);
console.log(`INFO  saoi11b wasserband 504,499 cells=${saoi11bChunk.metrics.waterBandCells} cov=${saoi11bChunk.metrics.waterCoverageSum.toFixed(2)} minW=${saoi11bChunk.metrics.waterBandMinWidthPx.toFixed(2)} px bed=${saoi11bChunk.metrics.waterBedHalfWidthPx.toFixed(2)} iso=${saoi11bChunk.metrics.waterBandIsolatedCells} thin=${saoi11bChunk.metrics.waterBandThinCells} narrow=${saoi11bChunk.metrics.waterBandNarrowCells} comp=${saoi11bChunk.metrics.waterBandComponents} largest=${saoi11bChunk.metrics.waterBandLargestShare.toFixed(4)} hidden=${saoi11bChunk.metrics.waterHiddenStreamCells}`);
check(saoi11bChunk.metrics.waterBandMinWidthPx >= 3
  && saoi11bChunk.metrics.waterBedMarginPx >= 0
  && saoi11bChunk.metrics.waterHiddenStreamCells > 0,
  'saoi11b wasserband mindestbreite, bett und feuchte',
  `min ${saoi11bChunk.metrics.waterBandMinWidthPx.toFixed(2)} px · bett +${saoi11bChunk.metrics.waterBedMarginPx.toFixed(2)} px · feuchte ${saoi11bChunk.metrics.waterHiddenStreamCells} zellen`);
check(saoi11bChunk.metrics.waterBandIsolatedCells === 0
  && saoi11bChunk.metrics.waterBandComponents >= 1
  && saoi11bChunk.metrics.waterBandLargestShare >= 0.9
  && saoi11bChunk.metrics.waterBandNarrowCells <= saoi11bChunk.metrics.waterBandComponents * 4,
  'saoi11b wasserband 8er-konnektivitaet',
  `iso ${saoi11bChunk.metrics.waterBandIsolatedCells} · narrow ${saoi11bChunk.metrics.waterBandNarrowCells} · komponenten ${saoi11bChunk.metrics.waterBandComponents} · groesste ${(saoi11bChunk.metrics.waterBandLargestShare * 100).toFixed(2)} %`);
check(saoi11bChunk.metrics.waterCoverageSum >= saoi11bChunk.metrics.waterBandCells * 0.85
  && saoi11bChunk.metrics.waterCoverageSum <= saoi11bChunk.metrics.waterBandCells * 1.2,
  'saoi11b wasserband coverage plausibel',
  `summe ${saoi11bChunk.metrics.waterCoverageSum.toFixed(2)} / ${saoi11bChunk.metrics.waterBandCells} zellen`);
check(sameArray(saoi11bChunk.waterBand, saoi11bChunkAgain.waterBand, 0)
  && sameArray(saoi11bChunk.waterCoverage, saoi11bChunkAgain.waterCoverage, 0),
  'saoi11b wasserband determinismus', 'band/coverage identisch');
check(aoiApi.riverWater.aaPx === 2 && aoiApi.riverWater.rasterHalfMinPx === 1,
  'w1b wasserband parameter',
  `aaPx=${aoiApi.riverWater.aaPx} rasterHalfMinPx=${aoiApi.riverWater.rasterHalfMinPx}`);
check(saoi9Default.metrics.waterBandMinWidthPx >= 2 && saoi9Default.metrics.waterBandMinWidthPx < 3,
  'w1b wasserband mindestbreite 2 px',
  `minW=${saoi9Default.metrics.waterBandMinWidthPx.toFixed(2)} px`);

const saoi11bConfluence = saoi9Default.metrics;
console.log(`INFO  saoi11b konfluenz zones=${saoi11bConfluence.confluenceZones} pool=${saoi11bConfluence.confluencePoolCells} merged=${saoi11bConfluence.confluenceMergedCells} added=${saoi11bConfluence.confluenceAddedCells} gap=${saoi11bConfluence.confluenceGapMaxPx.toFixed(2)} share=${saoi11bConfluence.confluenceMergedShare.toFixed(4)} levelDiff=${saoi11bConfluence.confluenceWaterLevelDiffM.toExponential(2)}`);
check(saoi11bConfluence.confluenceZones >= 1
  && saoi11bConfluence.confluenceMergedCells > 0
  && saoi11bConfluence.confluencePoolCells >= saoi11bConfluence.confluenceMergedCells
  && saoi11bConfluence.confluenceGapMaxPx <= 1e-9
  && saoi11bConfluence.confluenceMergedShare >= 0.999,
  'saoi11b konfluenz verschmolzen',
  `zonen ${saoi11bConfluence.confluenceZones} · pool ${saoi11bConfluence.confluencePoolCells} zellen · verschmolzen ${saoi11bConfluence.confluenceMergedCells} · luecke ${saoi11bConfluence.confluenceGapMaxPx.toFixed(2)} px · share ${saoi11bConfluence.confluenceMergedShare.toFixed(4)}`);
check(saoi11bConfluence.confluenceWaterLevelDiffM <= 1e-9,
  'saoi11b konfluenz wasserhoehe am knoten',
  `max ${saoi11bConfluence.confluenceWaterLevelDiffM.toExponential(2)} m`);
check(sameArray(saoi9Default.waterBand, saoi9Again.waterBand, 0)
  && sameArray(saoi9Default.waterCoverage, saoi9Again.waterCoverage, 0),
  'saoi11b konfluenz determinismus', 'band/coverage identisch');

const saoi11bChunkConfluence = saoi11bChunk.metrics;
console.log(`INFO  saoi11b chunk konfluenz zones=${saoi11bChunkConfluence.confluenceZones} pool=${saoi11bChunkConfluence.confluencePoolCells} merged=${saoi11bChunkConfluence.confluenceMergedCells} added=${saoi11bChunkConfluence.confluenceAddedCells} gap=${saoi11bChunkConfluence.confluenceGapMaxPx.toFixed(2)} share=${saoi11bChunkConfluence.confluenceMergedShare.toFixed(4)} levelDiff=${saoi11bChunkConfluence.confluenceWaterLevelDiffM.toExponential(2)}`);
check(saoi11bChunkConfluence.confluenceZones >= 1
  && saoi11bChunkConfluence.confluenceMergedCells > 0
  && saoi11bChunkConfluence.confluencePoolCells >= saoi11bChunkConfluence.confluenceMergedCells
  && saoi11bChunkConfluence.confluenceGapMaxPx <= 1e-9
  && saoi11bChunkConfluence.confluenceMergedShare >= 0.999,
  'saoi11b chunk konfluenz verschmolzen',
  `zonen ${saoi11bChunkConfluence.confluenceZones} · pool ${saoi11bChunkConfluence.confluencePoolCells} zellen · verschmolzen ${saoi11bChunkConfluence.confluenceMergedCells} · luecke ${saoi11bChunkConfluence.confluenceGapMaxPx.toFixed(2)} px · share ${saoi11bChunkConfluence.confluenceMergedShare.toFixed(4)}`);
check(saoi11bChunkConfluence.confluenceWaterLevelDiffM <= 1e-9,
  'saoi11b chunk konfluenz wasserhoehe am knoten',
  `max ${saoi11bChunkConfluence.confluenceWaterLevelDiffM.toExponential(2)} m`);

console.log(fail === 0 ? 'AOI_OK' : 'AOI_FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
