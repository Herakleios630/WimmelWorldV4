(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_RIVER_WATER = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TERRAIN_WORLD_METERS = 71000;
  const SECTION_DROP_M = 0.08;
  const SECTION_MAX = 16384;
  const RASTER_HALF_MIN_PX = 1.0;
  const AA_PX = 2;
  const COVERAGE_THRESHOLD = 0.5;
  const SHALLOW_DEPTH_M = 0.6;
  const POOL_RADIUS_FACTOR = 2.5;
  const POOL_RADIUS_MIN_PX = 2.0;
  const WET_SCALE = 255;
  const SURFACE_SENTINEL = -1;
  const HASH_OFFSET = 0x811c9dc5 >>> 0;
  const HASH_PRIME = 0x01000193 >>> 0;

  function coverageFor(distancePx, halfPx) {
    const t = (halfPx + AA_PX * 0.5 - distancePx) / AA_PX;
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

  function sectionLevel(info, index) {
    if (info.count <= 1) return info.hStart;
    return info.hStart
      + (info.hEnd - info.hStart) * (index / (info.count - 1));
  }

  function buildRiverWater(options) {
    if (!options) throw new Error('river water: options required');
    const res = Number(options.res);
    if (!(res > 0)) throw new Error('river water: res required');
    const nodes = options.nodes || [];
    const rivers = options.rivers || [];
    const profiles = options.profiles
      || (options.profileResult && options.profileResult.profiles) || null;
    const nodeHeights = options.nodeHeights
      || (options.profileResult && options.profileResult.nodeHeights) || null;
    const points = options.riverPoints || null;
    const offsets = options.riverPointOffsets || null;
    if (!profiles || profiles.length !== rivers.length) {
      throw new Error('river water: profiles required');
    }
    const worldMpp = options.worldMpp > 0 ? options.worldMpp
      : TERRAIN_WORLD_METERS / res;
    const edgeCount = rivers.length;
    const nodeCount = nodes.length;
    const active = options.active && options.active.length >= edgeCount
      ? options.active : null;
    function isActive(e) {
      return active ? (Number(active[e]) ? 1 : 0) : 1;
    }

    const cellCount = res * res;
    const waterBand = new Uint8Array(cellCount);
    const waterCoverage = new Float32Array(cellCount);
    const waterWet = new Uint8Array(cellCount);
    const waterSurface = new Float32Array(cellCount);
    waterSurface.fill(SURFACE_SENTINEL);
    const waterDepth = new Float32Array(cellCount);
    const shallow = new Uint8Array(cellCount);
    const shore = new Uint8Array(cellCount);
    const waterEdge = new Int32Array(cellCount);
    waterEdge.fill(-1);
    const waterSection = new Int32Array(cellCount);
    waterSection.fill(-1);
    const waterPool = new Uint8Array(cellCount);
    const waterWetEdge = new Int32Array(cellCount);
    waterWetEdge.fill(-1);

    const bestDist2 = new Float32Array(cellCount);
    const bestArc = new Float32Array(cellCount);
    const stamp = new Int32Array(cellCount);
    let stampId = 0;
    const touched = [];

    let maxCount = 2;
    for (let e = 0; e < edgeCount; e++) {
      const count = profiles[e].pointCount || 2;
      if (count > maxCount) maxCount = count;
    }
    let scratchX = new Float64Array(maxCount);
    let scratchY = new Float64Array(maxCount);
    let scratchS = new Float64Array(maxCount);

    function fillPolyline(e) {
      const profile = profiles[e];
      const count = profile.pointCount || 2;
      if (scratchX.length < count) {
        scratchX = new Float64Array(count);
        scratchY = new Float64Array(count);
        scratchS = new Float64Array(count);
      }
      const edge = rivers[e];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      const hasS = profile.s && profile.s.length >= count;
      let prevX = 0;
      let prevY = 0;
      for (let k = 0; k < count; k++) {
        let x;
        let y;
        if (k === 0) {
          x = a.x;
          y = a.y;
        } else if (k === count - 1) {
          x = b.x;
          y = b.y;
        } else {
          if (!points || !offsets) {
            throw new Error('river water: riverPoints required');
          }
          const p = offsets[e] + k - 1;
          x = points[p * 2];
          y = points[p * 2 + 1];
        }
        scratchX[k] = x;
        scratchY[k] = y;
        if (hasS) {
          scratchS[k] = profile.s[k];
        } else if (k === 0) {
          scratchS[k] = 0;
        } else {
          const dx = x - prevX;
          const dy = y - prevY;
          scratchS[k] = scratchS[k - 1] + Math.sqrt(dx * dx + dy * dy) * worldMpp;
        }
        prevX = x;
        prevY = y;
      }
      return count;
    }

    function pointAtArc(e, targetS) {
      const count = fillPolyline(e);
      const length = scratchS[count - 1];
      let d = targetS;
      if (d < 0) d = 0;
      else if (d > length) d = length;
      let k = 0;
      while (k < count - 1 && scratchS[k + 1] < d) k++;
      if (k >= count - 1) return [scratchX[count - 1], scratchY[count - 1]];
      const span = scratchS[k + 1] - scratchS[k];
      const t = span > 1e-12 ? (d - scratchS[k]) / span : 0;
      return [
        scratchX[k] + (scratchX[k + 1] - scratchX[k]) * t,
        scratchY[k] + (scratchY[k + 1] - scratchY[k]) * t,
      ];
    }

    const edgeInfo = new Array(edgeCount);
    let activeEdges = 0;
    let bandHalfMin = Infinity;

    for (let e = 0; e < edgeCount; e++) {
      const profile = profiles[e];
      const count = fillPolyline(e);
      if (count < 2) continue;
      const activeEdge = isActive(e);
      const width = profile.width;
      const depth = profile.depth;
      const half = Math.max(RASTER_HALF_MIN_PX, width * 0.5 / worldMpp);
      const reach = half + AA_PX;
      let sectionCount = 1;
      let hStart = 0;
      let hEnd = 0;
      if (activeEdge) {
        activeEdges++;
        hStart = profile.waterElevation[0];
        hEnd = profile.waterElevation[count - 1];
        const drop = hStart - hEnd;
        if (drop > 0) {
          sectionCount = Math.ceil(drop / SECTION_DROP_M) + 1;
          if (sectionCount > SECTION_MAX) sectionCount = SECTION_MAX;
        }
        if (sectionCount < 1) sectionCount = 1;
        edgeInfo[e] = {
          edge: e,
          count: sectionCount,
          hStart: hStart,
          hEnd: hEnd,
          stepMax: sectionCount > 1 ? Math.abs(drop) / (sectionCount - 1) : 0,
          width: width,
          depth: depth,
          halfPx: half,
        };
        if (half < bandHalfMin) bandHalfMin = half;
      }
      const length = scratchS[count - 1];
      stampId++;
      touched.length = 0;
      for (let k = 0; k < count - 1; k++) {
        const ax = scratchX[k];
        const ay = scratchY[k];
        const bx = scratchX[k + 1];
        const by = scratchY[k + 1];
        const s0 = scratchS[k];
        const s1 = scratchS[k + 1];
        const minX = Math.max(0, Math.floor(Math.min(ax, bx) - reach - 0.5));
        const maxX = Math.min(res - 1, Math.ceil(Math.max(ax, bx) + reach - 0.5));
        const minY = Math.max(0, Math.floor(Math.min(ay, by) - reach - 0.5));
        const maxY = Math.min(res - 1, Math.ceil(Math.max(ay, by) + reach - 0.5));
        const vx = bx - ax;
        const vy = by - ay;
        const len2 = vx * vx + vy * vy;
        const reach2 = reach * reach;
        for (let y = minY; y <= maxY; y++) {
          const py = y + 0.5;
          const row = y * res;
          for (let x = minX; x <= maxX; x++) {
            const px = x + 0.5;
            let t = len2 > 0
              ? ((px - ax) * vx + (py - ay) * vy) / len2 : 0;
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
        const cov = coverageFor(Math.sqrt(bestDist2[p]), half);
        if (cov <= 0) continue;
        if (activeEdge) {
          if (cov > waterCoverage[p]) {
            const index = sectionIndex(bestArc[p], length, sectionCount);
            waterCoverage[p] = cov;
            waterEdge[p] = e;
            waterSection[p] = index;
            waterSurface[p] = sectionLevel(edgeInfo[e], index);
            waterDepth[p] = depth;
          }
        } else {
          const wet = (cov * WET_SCALE + 0.5) | 0;
          if (wet > waterWet[p]) {
            waterWet[p] = wet;
            waterWetEdge[p] = e;
          }
        }
      }
    }

    const activeIncoming = new Int32Array(nodeCount);
    const incHead = new Int32Array(nodeCount);
    incHead.fill(-1);
    const incNext = new Int32Array(edgeCount * 2);
    const incEdge = new Int32Array(edgeCount * 2);
    let incUsed = 0;
    for (let e = 0; e < edgeCount; e++) {
      if (!isActive(e)) continue;
      const a = rivers[e][0];
      const b = rivers[e][1];
      activeIncoming[b]++;
      incEdge[incUsed] = e;
      incNext[incUsed] = incHead[a];
      incHead[a] = incUsed;
      incUsed++;
      incEdge[incUsed] = e;
      incNext[incUsed] = incHead[b];
      incHead[b] = incUsed;
      incUsed++;
    }

    const confluences = [];
    let poolCells = 0;
    let confluenceMergedCells = 0;
    let confluenceAddedCells = 0;
    for (let n = 0; n < nodeCount; n++) {
      if (activeIncoming[n] < 2) continue;
      const node = nodes[n];
      let level = nodeHeights ? nodeHeights[n] : undefined;
      let maxHalf = RASTER_HALF_MIN_PX;
      let maxDepth = 0;
      let levelDiff = 0;
      const armEdges = [];
      for (let it = incHead[n]; it >= 0; it = incNext[it]) {
        const e = incEdge[it];
        const profile = profiles[e];
        const count = profile.pointCount || 2;
        const isStart = rivers[e][0] === n;
        const nodeWater = isStart
          ? profile.waterElevation[0]
          : profile.waterElevation[count - 1];
        if (level === undefined) level = nodeWater;
        const diff = Math.abs(nodeWater - level);
        if (diff > levelDiff) levelDiff = diff;
        const half = Math.max(RASTER_HALF_MIN_PX,
          profile.width * 0.5 / worldMpp);
        if (half > maxHalf) maxHalf = half;
        if (profile.depth > maxDepth) maxDepth = profile.depth;
        armEdges.push({ edge: e, start: isStart });
      }
      if (!Number.isFinite(level)) continue;
      const radius = Math.max(POOL_RADIUS_MIN_PX, maxHalf * POOL_RADIUS_FACTOR);
      const cx = node.x;
      const cy = node.y;
      const minX = Math.max(0, Math.floor(cx - radius - 0.5));
      const maxX = Math.min(res - 1, Math.ceil(cx + radius - 0.5));
      const minY = Math.max(0, Math.floor(cy - radius - 0.5));
      const maxY = Math.min(res - 1, Math.ceil(cy + radius - 0.5));
      const reach = radius + AA_PX * 0.5;
      let poolMin = Infinity;
      let poolMax = -Infinity;
      let nodePoolCells = 0;
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5;
        const row = y * res;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          const dx = px - cx;
          const dy = py - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > reach) continue;
          const cov = coverageFor(dist, radius);
          if (cov <= 0) continue;
          const p = row + x;
          const wasBand = waterCoverage[p] >= COVERAGE_THRESHOLD;
          if (cov > waterCoverage[p]) waterCoverage[p] = cov;
          waterSurface[p] = level;
          waterEdge[p] = -1;
          waterSection[p] = -1;
          waterPool[p] = 1;
          if (maxDepth > waterDepth[p]) waterDepth[p] = maxDepth;
          poolCells++;
          nodePoolCells++;
          if (wasBand) confluenceMergedCells++;
          else confluenceAddedCells++;
          if (level < poolMin) poolMin = level;
          if (level > poolMax) poolMax = level;
        }
      }
      const arms = [];
      for (let a = 0; a < armEdges.length; a++) {
        const e = armEdges[a].edge;
        const profile = profiles[e];
        const count = profile.pointCount || 2;
        const length = profile.s ? profile.s[count - 1] : profile.arcLength;
        const armDistance = Math.min(length * 0.5, radius * worldMpp * 0.5);
        const arc = armEdges[a].start ? armDistance : length - armDistance;
        const point = pointAtArc(e, arc);
        arms.push({ edge: e, x: point[0], y: point[1] });
      }
      confluences.push({
        node: n,
        x: cx,
        y: cy,
        level: level,
        radiusPx: radius,
        levelDiffM: levelDiff,
        poolMin: poolMin,
        poolMax: poolMax,
        poolCells: nodePoolCells,
        arms: arms,
      });
    }

    function bandStats(band) {
      const visited = new Uint8Array(cellCount);
      const queue = new Int32Array(cellCount);
      let components = 0;
      let largest = 0;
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
        if (size > largest) largest = size;
        if (size === 1) isolated++;
      }
      return {
        components: components,
        isolated: isolated,
        largestShare: components > 0 ? largest / bandCells : 0,
      };
    }

    let bandCells = 0;
    let coverageSum = 0;
    let wetCells = 0;
    let wetSum = 0;
    let shallowCells = 0;
    let shoreCells = 0;
    for (let p = 0; p < cellCount; p++) {
      const cov = waterCoverage[p];
      const band = cov >= COVERAGE_THRESHOLD ? 1 : 0;
      waterBand[p] = band;
      if (band) {
        bandCells++;
        coverageSum += cov;
        if (waterDepth[p] <= SHALLOW_DEPTH_M) {
          shallow[p] = 1;
          shallowCells++;
        }
        waterWet[p] = 0;
        waterWetEdge[p] = -1;
      } else if (cov > 0) {
        shore[p] = 1;
        shoreCells++;
      }
      if (waterWet[p] > 0) {
        wetCells++;
        wetSum += waterWet[p];
      }
    }

    const stats = bandStats(waterBand);
    const waterBandMinWidthPx = bandHalfMin === Infinity ? 0 : bandHalfMin * 2;

    let hash = HASH_OFFSET;
    function mix(value) {
      hash ^= (value >>> 0);
      hash = Math.imul(hash, HASH_PRIME) >>> 0;
    }
    mix(res);
    mix(edgeCount);
    mix(activeEdges);
    mix(bandCells);
    mix(wetCells);
    mix(poolCells);
    mix(confluences.length);
    for (let p = 0; p < cellCount; p++) {
      mix(waterBand[p]);
      mix(Math.round(waterCoverage[p] * 1000));
      mix(waterWet[p]);
      mix(Math.round((waterSurface[p] + 1) * 1000));
      mix(waterDepth[p] > 0 ? Math.round(waterDepth[p] * 1000) : 0);
      mix(shallow[p]);
      mix(shore[p]);
      mix(waterEdge[p] + 1);
      mix(waterSection[p] + 1);
      mix(waterPool[p]);
      mix(waterWetEdge[p] + 1);
    }
    const waterHash = hash.toString(16).padStart(8, '0');

    return {
      waterBand: waterBand,
      waterCoverage: waterCoverage,
      waterWet: waterWet,
      waterSurface: waterSurface,
      waterDepth: waterDepth,
      shallow: shallow,
      shore: shore,
      waterEdge: waterEdge,
      waterSection: waterSection,
      waterPool: waterPool,
      waterWetEdge: waterWetEdge,
      res: res,
      worldMpp: worldMpp,
      activeEdges: activeEdges,
      inactiveEdges: edgeCount - activeEdges,
      bandCells: bandCells,
      coverageSum: coverageSum,
      coverageMean: bandCells > 0 ? coverageSum / bandCells : 0,
      wetCells: wetCells,
      wetSum: wetSum,
      shallowCells: shallowCells,
      shoreCells: shoreCells,
      bandComponents: stats.components,
      bandIsolatedCells: stats.isolated,
      bandLargestShare: stats.largestShare,
      waterBandMinWidthPx: waterBandMinWidthPx,
      poolCells: poolCells,
      confluenceMergedCells: confluenceMergedCells,
      confluenceAddedCells: confluenceAddedCells,
      confluences: confluences,
      edgeInfo: edgeInfo,
      waterHash: waterHash,
      geometryHash: options.geometryHash || null,
      profileHash: options.profileHash || null,
    };
  }

  return {
    buildRiverWater: buildRiverWater,
    coverageFor: coverageFor,
    SECTION_DROP_M: SECTION_DROP_M,
    RASTER_HALF_MIN_PX: RASTER_HALF_MIN_PX,
    AA_PX: AA_PX,
    COVERAGE_THRESHOLD: COVERAGE_THRESHOLD,
    SHALLOW_DEPTH_M: SHALLOW_DEPTH_M,
    TERRAIN_WORLD_METERS: TERRAIN_WORLD_METERS,
  };
});
