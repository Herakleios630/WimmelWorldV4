(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_RIVER_PROFILE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TERRAIN_WORLD_METERS = 71000;
  const MIN_DROP_DEFAULT = 0.05;
  const WIDTH_MIN_M = 4;
  const WIDTH_MAX_M = 26;
  const WATER_DEPTH_K = 0.4;
  const WATER_DEPTH_EXP = 0.65;
  const WATER_DEPTH_MAX_M = 3;
  const HASH_OFFSET = 0x811c9dc5 >>> 0;
  const HASH_PRIME = 0x01000193 >>> 0;

  function clamp(value, lo, hi) {
    if (value < lo) return lo;
    if (value > hi) return hi;
    return value;
  }

  // Pool-adjacent-violators for a non-increasing sequence.
  function pavaDecreasing(values) {
    const n = values.length;
    const out = new Float64Array(n);
    if (n === 0) return out;
    const means = new Float64Array(n);
    const weights = new Float64Array(n);
    const starts = new Int32Array(n);
    const ends = new Int32Array(n);
    let blocks = 0;
    for (let k = 0; k < n; k++) {
      means[blocks] = values[k];
      weights[blocks] = 1;
      starts[blocks] = k;
      ends[blocks] = k;
      blocks++;
      while (blocks > 1 && means[blocks - 2] < means[blocks - 1]) {
        const w = weights[blocks - 2] + weights[blocks - 1];
        means[blocks - 2] = (means[blocks - 2] * weights[blocks - 2]
          + means[blocks - 1] * weights[blocks - 1]) / w;
        weights[blocks - 2] = w;
        ends[blocks - 2] = ends[blocks - 1];
        blocks--;
      }
    }
    for (let b = 0; b < blocks; b++) {
      const value = means[b];
      for (let k = starts[b]; k <= ends[b]; k++) out[k] = value;
    }
    return out;
  }

  // Lower downstream node elevations until every edge drops by minDrop.
  // The source terrain is never modified; only the profile node heights are
  // derived from it. Topological order keeps confluences consistent.
  function enforceNodeHeights(nodeCount, rivers, sourceHeights, minDrop) {
    const heights = new Float64Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const value = sourceHeights[i];
      if (!Number.isFinite(value)) {
        throw new Error('river profile: non-finite node height at ' + i);
      }
      heights[i] = value;
    }
    const incoming = new Int32Array(nodeCount);
    const outgoing = new Array(nodeCount);
    for (let e = 0; e < rivers.length; e++) {
      const a = rivers[e][0];
      const b = rivers[e][1];
      if (!(a >= 0 && a < nodeCount && b >= 0 && b < nodeCount)) {
        throw new Error('river profile: invalid edge ' + e);
      }
      incoming[b]++;
      let list = outgoing[a];
      if (!list) {
        list = [];
        outgoing[a] = list;
      }
      list.push(e);
    }
    const queue = new Int32Array(nodeCount);
    let head = 0;
    let tail = 0;
    for (let i = 0; i < nodeCount; i++) {
      if (incoming[i] === 0) queue[tail++] = i;
    }
    let processed = 0;
    while (head < tail) {
      const a = queue[head++];
      processed++;
      const list = outgoing[a];
      if (!list) continue;
      const limit = heights[a] - minDrop;
      for (let q = 0; q < list.length; q++) {
        const e = list[q];
        const b = rivers[e][1];
        if (heights[b] > limit) heights[b] = limit;
        if (--incoming[b] === 0) queue[tail++] = b;
      }
    }
    if (processed < nodeCount) {
      throw new Error('river profile: river graph contains a cycle');
    }
    return heights;
  }

  function widthForVolume(volume, mainVolume) {
    const ratio = mainVolume > 0 ? clamp(Math.max(0, volume) / mainVolume, 0, 1) : 1;
    return clamp(WIDTH_MIN_M + 11 * Math.sqrt(ratio), WIDTH_MIN_M, WIDTH_MAX_M);
  }

  function depthForWidth(width) {
    return Math.min(WATER_DEPTH_MAX_M,
      WATER_DEPTH_K * Math.pow(width, WATER_DEPTH_EXP));
  }

  function inferInterior(options, edgeCount) {
    if (edgeCount === 0) return 0;
    const offsets = options.riverPointOffsets;
    if (offsets && offsets.length >= 2) {
      const span = offsets[1] - offsets[0];
      if (span > 0) return span;
    }
    if (options.riverMeanderSegments > 0) {
      return options.riverMeanderSegments - 1;
    }
    return 0;
  }

  function buildRiverProfiles(options) {
    if (!options) throw new Error('river profile: options required');
    const nodes = options.nodes || [];
    const rivers = options.rivers || [];
    const volumes = options.volumes || [];
    const points = options.riverPoints || null;
    const offsets = options.riverPointOffsets || null;
    const riverOrder = options.riverOrder || null;
    const nodeCount = nodes.length;
    const edgeCount = rivers.length;
    const minDrop = options.minDrop === undefined
      ? MIN_DROP_DEFAULT : options.minDrop;
    if (!(minDrop >= 0)) throw new Error('river profile: invalid minDrop');
    const worldMpp = options.worldMpp > 0 ? options.worldMpp
      : (options.res > 0 ? TERRAIN_WORLD_METERS / options.res : 0);
    if (!(worldMpp > 0)) {
      throw new Error('river profile: res or worldMpp required');
    }
    if (!options.nodeHeights || options.nodeHeights.length < nodeCount) {
      throw new Error('river profile: nodeHeights required');
    }
    const interior = inferInterior(options, edgeCount);
    const hasGeometry = interior > 0 && points && offsets
      && offsets.length === edgeCount + 1;
    const pointCount = hasGeometry ? interior + 1 : 2;

    let mainVolume = options.mainVolume > 0 ? options.mainVolume : 0;
    if (!(mainVolume > 0)) {
      for (let e = 0; e < edgeCount; e++) {
        const a = rivers[e][0];
        const b = rivers[e][1];
        const v = Math.max(volumes[a] || 0, volumes[b] || 0);
        if (v > mainVolume) mainVolume = v;
      }
    }
    if (!(mainVolume > 0)) mainVolume = 1;

    const rawNodeHeights = new Float64Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const value = options.nodeHeights[i];
      if (!Number.isFinite(value)) {
        throw new Error('river profile: non-finite node height at ' + i);
      }
      rawNodeHeights[i] = value;
    }
    const nodeHeights = enforceNodeHeights(nodeCount, rivers,
      rawNodeHeights, minDrop);

    const profiles = new Array(edgeCount);
    let uphillSegments = 0;
    let totalSegments = 0;
    let maxRiseM = 0;
    let minEdgeDrop = Infinity;
    let maxEdgeDrop = 0;
    let totalLength = 0;

    for (let e = 0; e < edgeCount; e++) {
      const edge = rivers[e];
      const a = edge[0];
      const b = edge[1];
      const hA = nodeHeights[a];
      const hB = nodeHeights[b];
      const count = hasGeometry ? pointCount : 2;
      const s = new Float64Array(count);
      let prevX = 0;
      let prevY = 0;
      for (let k = 0; k < count; k++) {
        let x;
        let y;
        if (k === 0) {
          x = nodes[a].x;
          y = nodes[a].y;
        } else if (k === count - 1) {
          x = nodes[b].x;
          y = nodes[b].y;
        } else {
          const p = offsets[e] + k - 1;
          x = points[p * 2];
          y = points[p * 2 + 1];
        }
        if (k > 0) {
          const dx = x - prevX;
          const dy = y - prevY;
          s[k] = s[k - 1] + Math.sqrt(dx * dx + dy * dy) * worldMpp;
        }
        prevX = x;
        prevY = y;
      }
      const length = s[count - 1];
      totalLength += length;
      const raw = new Float64Array(count);
      for (let k = 0; k < count; k++) {
        const t = length > 0 ? s[k] / length
          : (count > 1 ? k / (count - 1) : 0);
        raw[k] = hA + (hB - hA) * t;
      }
      const iso = pavaDecreasing(raw);
      const height = new Float64Array(count);
      height[0] = raw[0];
      const perVertexDrop = count > 1 ? minDrop / (count - 1) : 0;
      for (let k = 1; k < count; k++) {
        let value = iso[k];
        const limit = height[k - 1] - perVertexDrop;
        if (value > limit) value = limit;
        height[k] = value;
      }
      const water = height;
      const volume = Math.max(volumes[a] || 0, volumes[b] || 0);
      const width = widthForVolume(volume, mainVolume);
      const depth = depthForWidth(width);
      const bed = new Float64Array(count);
      let up = 0;
      let riseMax = 0;
      for (let k = 0; k < count; k++) {
        bed[k] = height[k] - depth;
        if (k > 0) {
          totalSegments++;
          const rise = height[k] - height[k - 1];
          if (rise > 0) {
            up++;
            if (rise > riseMax) riseMax = rise;
          }
        }
      }
      uphillSegments += up;
      if (riseMax > maxRiseM) maxRiseM = riseMax;
      const drop = height[0] - height[count - 1];
      if (drop < minEdgeDrop) minEdgeDrop = drop;
      if (drop > maxEdgeDrop) maxEdgeDrop = drop;
      profiles[e] = {
        edge: e,
        a: a,
        b: b,
        order: riverOrder && e < riverOrder.length ? riverOrder[e] : 1,
        volume: volume,
        width: width,
        depth: depth,
        pointCount: count,
        arcLength: length,
        s: s,
        h: height,
        waterElevation: water,
        bedElevation: bed,
        drop: drop,
        uphillSegments: up,
        maxRiseM: riseMax,
      };
    }

    let hash = HASH_OFFSET;
    function mix(value) {
      hash ^= (value >>> 0);
      hash = Math.imul(hash, HASH_PRIME) >>> 0;
    }
    mix(edgeCount);
    mix(Math.round(minDrop * 1e6));
    mix(Math.round(worldMpp * 1e6));
    for (let e = 0; e < edgeCount; e++) {
      const profile = profiles[e];
      mix(profile.a);
      mix(profile.b);
      mix(Math.round(profile.width * 1e3));
      mix(Math.round(profile.depth * 1e3));
      for (let k = 0; k < profile.pointCount; k++) {
        mix(Math.round(profile.s[k] * 1e3));
        mix(Math.round(profile.h[k] * 1e6));
      }
    }
    const profileHash = hash.toString(16).padStart(8, '0');

    if (!Number.isFinite(minEdgeDrop)) minEdgeDrop = 0;
    return {
      profiles: profiles,
      nodeHeights: nodeHeights,
      rawNodeHeights: rawNodeHeights,
      edgeCount: edgeCount,
      pointCount: pointCount,
      minDrop: minDrop,
      worldMpp: worldMpp,
      totalLength: totalLength,
      totalSegments: totalSegments,
      uphillSegments: uphillSegments,
      maxRiseM: maxRiseM,
      minEdgeDrop: minEdgeDrop,
      maxEdgeDrop: maxEdgeDrop,
      mainVolume: mainVolume,
      profileHash: profileHash,
    };
  }

  return {
    buildRiverProfiles: buildRiverProfiles,
    enforceNodeHeights: enforceNodeHeights,
    pavaDecreasing: pavaDecreasing,
    widthForVolume: widthForVolume,
    depthForWidth: depthForWidth,
    MIN_DROP_DEFAULT: MIN_DROP_DEFAULT,
    TERRAIN_WORLD_METERS: TERRAIN_WORLD_METERS,
  };
});
