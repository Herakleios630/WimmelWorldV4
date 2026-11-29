(function (root, factory) {
  const hydro = (typeof module === 'object' && module.exports)
    ? require('../hydrology.js')
    : root.WORLD_V2_HYDRO;
  const api = factory(hydro);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_RIVER_WATER = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro) {
  'use strict';

  if (!hydro || typeof hydro.hashString !== 'function' || typeof hydro.hex8 !== 'function') {
    throw new Error('river/water: hydrology module required (WORLD_V2_HYDRO)');
  }

  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;
  const SURFACE_SENTINEL = -1;

  const DEFAULTS = {
    worldMeters: 71000,
    minHalfPx: 1.0,
    aaPx: 2,
    coverageThreshold: 0.5,
    sectionDropM: 0.08,
    shallowDepthM: 0.6,
  };

  function coverageFor(distancePx, halfPx, aaPx) {
    const t = (halfPx + aaPx * 0.5 - distancePx) / aaPx;
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
  }

  function sectionIndex(arc, length, count) {
    if (count <= 1) return 0;
    let t = length > 0 ? arc / length : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    let index = (t * count) | 0;
    if (index >= count) index = count - 1;
    return index;
  }

  function buildRiverWater(profileResult, options) {
    if (!profileResult || !Array.isArray(profileResult.edges)) {
      throw new Error('river/water: profileResult required');
    }
    const opts = Object.assign({}, DEFAULTS, options || {});
    const res = Number(profileResult.res);
    if (!(res > 0) || res !== Math.floor(res)) {
      throw new Error('river/water: profileResult.res invalid');
    }
    const worldMeters = Number(opts.worldMeters);
    if (!(worldMeters > 0)) throw new Error('river/water: worldMeters invalid');
    const minHalfPx = Number(opts.minHalfPx);
    if (!(minHalfPx >= 0)) throw new Error('river/water: minHalfPx invalid');
    const aaPx = Number(opts.aaPx);
    if (!(aaPx > 0)) throw new Error('river/water: aaPx invalid');
    const coverageThreshold = Number(opts.coverageThreshold);
    if (!(coverageThreshold > 0 && coverageThreshold <= 1)) {
      throw new Error('river/water: coverageThreshold invalid');
    }
    const sectionDropM = Number(opts.sectionDropM);
    if (!(sectionDropM > 0)) throw new Error('river/water: sectionDropM invalid');
    const shallowDepthM = Number(opts.shallowDepthM);
    if (!isFinite(shallowDepthM)) throw new Error('river/water: shallowDepthM invalid');

    const started = Date.now();
    const worldMpp = worldMeters / res;
    const edges = profileResult.edges;
    const edgeCount = edges.length;

    let x0 = 0;
    let y0 = 0;
    let x1 = res - 1;
    let y1 = res - 1;
    if (opts.window) {
      const w = opts.window;
      x0 = Math.max(0, Math.floor(Math.min(Number(w.x0), Number(w.x1))));
      y0 = Math.max(0, Math.floor(Math.min(Number(w.y0), Number(w.y1))));
      x1 = Math.min(res - 1, Math.ceil(Math.max(Number(w.x0), Number(w.x1))) - 1);
      y1 = Math.min(res - 1, Math.ceil(Math.max(Number(w.y0), Number(w.y1))) - 1);
      if (x1 < x0 || y1 < y0) throw new Error('river/water: window invalid');
    }

    const edgeInfo = new Array(edgeCount);
    let pointCount = 0;
    let sectionMaxStep = 0;
    let widthMin = Infinity;
    let widthMax = 0;
    for (let e = 0; e < edgeCount; e++) {
      const edge = edges[e];
      const pts = edge.points;
      if (!Array.isArray(pts) || pts.length < 2) {
        throw new Error('river/water: edge points required for ' + edge.id);
      }
      const count = pts.length;
      pointCount += count;
      const hStart = Number(pts[0].waterElevation);
      const hEnd = Number(pts[count - 1].waterElevation);
      const drop = hStart - hEnd;
      let sectionCount = 1;
      if (drop > 0) sectionCount = Math.max(1, Math.ceil(drop / sectionDropM) + 1);
      const levels = new Float64Array(sectionCount);
      if (sectionCount > 1) {
        for (let i = 0; i < sectionCount; i++) {
          levels[i] = hStart + (hEnd - hStart) * (i / (sectionCount - 1));
        }
      } else {
        levels[0] = hStart;
      }
      const stepMax = sectionCount > 1 ? drop / (sectionCount - 1) : 0;
      if (stepMax > sectionMaxStep) sectionMaxStep = stepMax;
      const width = Number(edge.width !== undefined ? edge.width : pts[0].width);
      const depth = Number(edge.depth !== undefined ? edge.depth : pts[0].depth);
      const halfPx = Math.max(minHalfPx, width * 0.5 / worldMpp);
      if (width < widthMin) widthMin = width;
      if (width > widthMax) widthMax = width;
      edgeInfo[e] = {
        edge: e,
        id: edge.id,
        count: sectionCount,
        hStart: hStart,
        hEnd: hEnd,
        stepMax: stepMax,
        width: width,
        depth: depth,
        halfPx: halfPx,
        length: Number(pts[count - 1].arc),
        levels: levels,
      };
    }

    const cellCount = res * res;
    const waterBand = new Uint8Array(cellCount);
    const waterCoverage = new Float32Array(cellCount);
    const waterSurface = new Float32Array(cellCount);
    waterSurface.fill(Infinity);
    const waterDepth = new Float32Array(cellCount);
    const shallow = new Uint8Array(cellCount);
    const shore = new Uint8Array(cellCount);
    const waterEdge = new Int32Array(cellCount);
    waterEdge.fill(-1);
    const waterSection = new Int32Array(cellCount);
    waterSection.fill(-1);

    const bestDist2 = new Float32Array(cellCount);
    const bestArc = new Float32Array(cellCount);
    const stamp = new Int32Array(cellCount);
    const coverCount = new Uint16Array(cellCount);
    const levelMin = new Float32Array(cellCount);
    levelMin.fill(Infinity);
    const levelMax = new Float32Array(cellCount);
    levelMax.fill(-Infinity);
    let stampId = 0;
    const touched = [];

    for (let e = 0; e < edgeCount; e++) {
      const info = edgeInfo[e];
      const pts = edges[e].points;
      const count = pts.length;
      const half = info.halfPx;
      const reach = half + aaPx;
      const reach2 = reach * reach;
      const length = info.length;
      stampId++;
      touched.length = 0;
      for (let k = 0; k < count - 1; k++) {
        const ax = Number(pts[k].x);
        const ay = Number(pts[k].y);
        const bx = Number(pts[k + 1].x);
        const by = Number(pts[k + 1].y);
        const s0 = Number(pts[k].arc);
        const s1 = Number(pts[k + 1].arc);
        const minX = Math.max(x0, Math.floor(Math.min(ax, bx) - reach - 0.5));
        const maxX = Math.min(x1, Math.ceil(Math.max(ax, bx) + reach - 0.5));
        const minY = Math.max(y0, Math.floor(Math.min(ay, by) - reach - 0.5));
        const maxY = Math.min(y1, Math.ceil(Math.max(ay, by) + reach - 0.5));
        if (minX > maxX || minY > maxY) continue;
        const vx = bx - ax;
        const vy = by - ay;
        const len2 = vx * vx + vy * vy;
        for (let y = minY; y <= maxY; y++) {
          const py = y + 0.5;
          const row = y * res;
          for (let x = minX; x <= maxX; x++) {
            const px = x + 0.5;
            let t = len2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / len2 : 0;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
            const qx = ax + vx * t;
            const qy = ay + vy * t;
            const dx = px - qx;
            const dy = py - qy;
            const d2 = dx * dx + dy * dy;
            if (d2 > reach2) continue;
            const p = row + x;
            const arc = s0 + (s1 - s0) * t;
            if (stamp[p] !== stampId) {
              stamp[p] = stampId;
              bestDist2[p] = d2;
              bestArc[p] = arc;
              touched.push(p);
            } else if (d2 < bestDist2[p]) {
              bestDist2[p] = d2;
              bestArc[p] = arc;
            }
          }
        }
      }
      for (let q = 0; q < touched.length; q++) {
        const p = touched[q];
        const cov = coverageFor(Math.sqrt(bestDist2[p]), half, aaPx);
        if (cov <= 0) continue;
        const index = sectionIndex(bestArc[p], length, info.count);
        const level = info.levels[index];
        coverCount[p]++;
        if (cov > waterCoverage[p]) {
          waterCoverage[p] = cov;
          waterEdge[p] = e;
          waterSection[p] = index;
          waterSurface[p] = level;
          waterDepth[p] = info.depth;
        }
        if (level < levelMin[p]) levelMin[p] = level;
        if (level > levelMax[p]) levelMax[p] = level;
      }
    }

    let bandCells = 0;
    let coverageSum = 0;
    let shoreCells = 0;
    let shallowCells = 0;
    let surfaceMin = Infinity;
    let surfaceMaxValue = -Infinity;
    let overlapCells = 0;
    let overlapMaxSpreadM = 0;
    for (let p = 0; p < cellCount; p++) {
      const cov = waterCoverage[p];
      const band = cov >= coverageThreshold ? 1 : 0;
      waterBand[p] = band;
      if (band) {
        bandCells++;
        coverageSum += cov;
        if (waterDepth[p] <= shallowDepthM) {
          shallow[p] = 1;
          shallowCells++;
        }
        const surface = waterSurface[p];
        if (surface < surfaceMin) surfaceMin = surface;
        if (surface > surfaceMaxValue) surfaceMaxValue = surface;
      } else {
        waterEdge[p] = -1;
        waterSection[p] = -1;
        if (cov > 0) {
          shore[p] = 1;
          shoreCells++;
        }
      }
      if (!(cov > 0)) waterSurface[p] = SURFACE_SENTINEL;
      if (coverCount[p] >= 2) {
        overlapCells++;
        const spread = levelMax[p] - levelMin[p];
        if (spread > overlapMaxSpreadM) overlapMaxSpreadM = spread;
      }
    }

    const nodeLevels = new Map();
    for (let e = 0; e < edgeCount; e++) {
      const edge = edges[e];
      const pts = edge.points;
      const a = Number(pts[0].waterElevation);
      const b = Number(pts[pts.length - 1].waterElevation);
      let arr = nodeLevels.get(edge.from);
      if (!arr) { arr = []; nodeLevels.set(edge.from, arr); }
      arr.push(a);
      arr = nodeLevels.get(edge.to);
      if (!arr) { arr = []; nodeLevels.set(edge.to, arr); }
      arr.push(b);
    }
    let nodeArmSpreadMaxM = 0;
    let nodeArmSpreadNodes = 0;
    nodeLevels.forEach(function (levels) {
      if (levels.length < 2) return;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < levels.length; i++) {
        if (levels[i] < lo) lo = levels[i];
        if (levels[i] > hi) hi = levels[i];
      }
      const spread = hi - lo;
      if (spread > nodeArmSpreadMaxM) nodeArmSpreadMaxM = spread;
      if (spread > 0.08) nodeArmSpreadNodes++;
    });

    function bandStats(band) {
      const visited = new Uint8Array(cellCount);
      const queue = new Int32Array(cellCount);
      let components = 0;
      let isolated = 0;
      for (let p = 0; p < cellCount; p++) {
        if (!band[p] || visited[p]) continue;
        components++;
        visited[p] = 1;
        queue[0] = p;
        let head = 0;
        let tail = 1;
        let size = 0;
        while (head < tail) {
          const q = queue[head++];
          size++;
          const qx = q % res;
          const qy = (q / res) | 0;
          for (let oy = -1; oy <= 1; oy++) {
            const ny = qy + oy;
            if (ny < 0 || ny >= res) continue;
            for (let ox = -1; ox <= 1; ox++) {
              if (ox === 0 && oy === 0) continue;
              const nx = qx + ox;
              if (nx < 0 || nx >= res) continue;
              const nq = ny * res + nx;
              if (band[nq] && !visited[nq]) {
                visited[nq] = 1;
                queue[tail++] = nq;
              }
            }
          }
        }
        if (size === 1) isolated++;
      }
      return { components: components, isolated: isolated };
    }

    const stats = bandStats(waterBand);

    let hash = hydro.hashString(FNV_OFFSET,
      'n5w:' + String(profileResult.profileHash || ''));
    function mix(value) {
      hash ^= (value >>> 0);
      hash = Math.imul(hash, FNV_PRIME) >>> 0;
    }
    mix(res);
    mix(edgeCount);
    mix(pointCount);
    mix(bandCells);
    for (let p = 0; p < cellCount; p++) {
      mix(waterBand[p]);
      mix(Math.round(waterCoverage[p] * 1000));
      mix(Math.round((waterSurface[p] + 1) * 1000));
      mix(Math.round(waterDepth[p] * 1000));
      mix(shallow[p]);
      mix(shore[p]);
      mix(waterEdge[p] + 1);
      mix(waterSection[p] + 1);
    }
    const waterHash = hydro.hex8(hash);

    const metrics = {
      edgeCount: edgeCount,
      pointCount: pointCount,
      bandCells: bandCells,
      coverageMean: bandCells > 0 ? coverageSum / bandCells : 0,
      shoreCells: shoreCells,
      shallowCells: shallowCells,
      surfaceMin: bandCells > 0 ? surfaceMin : 0,
      surfaceMax: bandCells > 0 ? surfaceMaxValue : 0,
      sectionMaxStep: sectionMaxStep,
      overlapCells: overlapCells,
      overlapMaxSpreadM: overlapMaxSpreadM,
      nodeArmSpreadMaxM: nodeArmSpreadMaxM,
      nodeArmSpreadNodes: nodeArmSpreadNodes,
      bandComponents: stats.components,
      bandIsolatedCells: stats.isolated,
      waterMs: Date.now() - started,
      widthMin: widthMin === Infinity ? 0 : widthMin,
      widthMax: widthMax,
    };

    return {
      res: res,
      worldMpp: worldMpp,
      waterBand: waterBand,
      waterCoverage: waterCoverage,
      waterSurface: waterSurface,
      waterDepth: waterDepth,
      shallow: shallow,
      shore: shore,
      waterEdge: waterEdge,
      waterSection: waterSection,
      edgeInfo: edgeInfo,
      metrics: metrics,
      waterHash: waterHash,
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    buildRiverWater: buildRiverWater,
    coverageFor: coverageFor,
    SURFACE_SENTINEL: SURFACE_SENTINEL,
  };
});
