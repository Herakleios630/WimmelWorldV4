(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_RIVER_CARVE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TERRAIN_WORLD_METERS = 71000;
  const CHUNK_METERS = 69;
  const DEFAULT_RADIUS_CHUNKS = 2;
  const MIN_RADIUS_CHUNKS = 1;
  const MAX_RADIUS_CHUNKS = 3;
  const MAX_CORE_SHARE = 0.6;
  const FALLOFF_WIDTH_FACTOR = 7;
  const MIN_CORE_CELLS = 0.75;
  const MIN_FALLOFF_CELLS = 0;
  const HASH_OFFSET = 0x811c9dc5 >>> 0;
  const HASH_PRIME = 0x01000193 >>> 0;

  function smoothstep(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
  }

  // Strong S-curve from the core/bed radius (weight 0) to the full brush
  // radius (weight 1). Applied over the whole falloff annulus so the bank
  // rises smoothly and monotonically back to the natural terrain.
  function falloffBlend(t) {
    return smoothstep(t);
  }

  function resolveRadius(options) {
    let chunks = options.radiusChunks;
    if (chunks === undefined || chunks === null) {
      chunks = DEFAULT_RADIUS_CHUNKS;
    } else if (!Number.isFinite(chunks)) {
      throw new Error('river carve: invalid radiusChunks');
    }
    if (chunks < MIN_RADIUS_CHUNKS) chunks = MIN_RADIUS_CHUNKS;
    if (chunks > MAX_RADIUS_CHUNKS) chunks = MAX_RADIUS_CHUNKS;
    const chunkMeters = options.chunkMeters > 0
      ? options.chunkMeters : CHUNK_METERS;
    return { chunks: chunks, chunkMeters: chunkMeters,
      radiusMeters: chunks * chunkMeters };
  }

  function resolveEdges(options, edgeCount) {
    if (options.edges) {
      const list = [];
      for (let i = 0; i < options.edges.length; i++) {
        const e = options.edges[i];
        if (!(e >= 0 && e < edgeCount)) {
          throw new Error('river carve: invalid edge ' + e);
        }
        list.push(e);
      }
      return list;
    }
    const perennial = options.perennial || null;
    const display = options.display || null;
    const list = [];
    for (let e = 0; e < edgeCount; e++) {
      const isPerennial = perennial ? perennial[e] === 1 : false;
      const isDisplay = display ? display[e] === 1 : false;
      if ((perennial || display) && !isPerennial && !isDisplay) continue;
      list.push(e);
    }
    return list;
  }

  function endpointIndexes(options, profile, e) {
    let a = profile.a;
    let b = profile.b;
    if (a === undefined && options.rivers && options.rivers[e]) {
      a = options.rivers[e][0];
      b = options.rivers[e][1];
    }
    if (!options.nodes || !options.nodes[a] || !options.nodes[b]) {
      throw new Error('river carve: missing endpoints for edge ' + e);
    }
    return [a, b];
  }

  function buildPolyline(options, profile, e) {
    const nodes = options.nodes;
    const geometry = options.geometry || {};
    const points = geometry.points;
    const offsets = geometry.offsets;
    const count = profile.pointCount > 1 ? profile.pointCount : 2;
    const ends = endpointIndexes(options, profile, e);
    const a = nodes[ends[0]];
    const b = nodes[ends[1]];
    const xs = new Float64Array(count);
    const ys = new Float64Array(count);
    const bed = new Float64Array(count);
    const water = new Float64Array(count);
    let interior = 0;
    if (offsets && offsets.length > e + 1) interior = offsets[e + 1] - offsets[e];
    if (points && interior > 0 && count === interior + 1) {
      xs[0] = a.x;
      ys[0] = a.y;
      for (let k = 1; k < count - 1; k++) {
        const p = offsets[e] + k - 1;
        xs[k] = points[p * 2];
        ys[k] = points[p * 2 + 1];
      }
      xs[count - 1] = b.x;
      ys[count - 1] = b.y;
    } else {
      for (let k = 0; k < count; k++) {
        const t = count > 1 ? k / (count - 1) : 0;
        xs[k] = a.x + (b.x - a.x) * t;
        ys[k] = a.y + (b.y - a.y) * t;
      }
    }
    const bedSrc = profile.bedElevation;
    const waterSrc = profile.waterElevation;
    const depth = profile.depth > 0 ? profile.depth : 0;
    for (let k = 0; k < count; k++) {
      const t = count > 1 ? k / (count - 1) : 0;
      let h;
      if (waterSrc && waterSrc.length >= count) h = waterSrc[k];
      else if (waterSrc && waterSrc.length > 0) {
        h = waterSrc[0] + (waterSrc[waterSrc.length - 1] - waterSrc[0]) * t;
      } else {
        h = 0;
      }
      let value;
      if (bedSrc && bedSrc.length >= count) value = bedSrc[k];
      else if (bedSrc && bedSrc.length > 0) {
        value = bedSrc[0] + (bedSrc[bedSrc.length - 1] - bedSrc[0]) * t;
      } else {
        value = h - depth;
      }
      if (!Number.isFinite(value) || !Number.isFinite(h)) {
        throw new Error('river carve: non-finite profile at edge ' + e + ' point ' + k);
      }
      water[k] = h;
      bed[k] = value;
    }
    return { count: count, xs: xs, ys: ys, bed: bed, water: water };
  }

  function hashField(values, res, edgeCount) {
    let hash = HASH_OFFSET;
    const words = new Uint32Array(values.buffer, values.byteOffset,
      values.length);
    for (let i = 0; i < words.length; i++) {
      hash ^= words[i];
      hash = Math.imul(hash, HASH_PRIME) >>> 0;
    }
    hash ^= res >>> 0;
    hash = Math.imul(hash, HASH_PRIME) >>> 0;
    hash ^= edgeCount >>> 0;
    hash = Math.imul(hash, HASH_PRIME) >>> 0;
    return hash.toString(16).padStart(8, '0');
  }

  // Carve the terrain height field along the meander polylines. Each selected
  // edge is visited once over its own bounding box; the nearest segment gives
  // the bed/water elevation and the falloff uses one smoothstep. The target
  // envelope is `min(terrain, bankBlend)` so the terrain is never raised.
  function carveHeights(options) {
    if (!options) throw new Error('river carve: options required');
    const src = options.heights || options.heightGrid;
    const res = options.res;
    if (!src || typeof src.length !== 'number') {
      throw new Error('river carve: heights required');
    }
    if (!(res > 0) || (res | 0) !== res) {
      throw new Error('river carve: res required');
    }
    const total = res * res;
    if (src.length < total) {
      throw new Error('river carve: heights shorter than res*res');
    }
    const profiles = options.profiles;
    if (!profiles || typeof profiles.length !== 'number') {
      throw new Error('river carve: profiles required');
    }
    if (!options.nodes) throw new Error('river carve: nodes required');
    const worldMpp = options.worldMpp > 0
      ? options.worldMpp : TERRAIN_WORLD_METERS / res;
    const radius = resolveRadius(options);
    const reachCells = radius.radiusMeters / worldMpp;
    const edgeCount = profiles.length;
    const edges = resolveEdges(options, edgeCount);

    const out = new Float32Array(total);
    out.set(src.subarray ? src.subarray(0, total) : src);
    const envelope = new Float32Array(total);
    envelope.fill(Infinity);
    const coreMask = new Uint8Array(total);

    let selected = 0;
    for (let q = 0; q < edges.length; q++) {
      const e = edges[q];
      const profile = profiles[e];
      if (!profile) throw new Error('river carve: missing profile ' + e);
      const line = buildPolyline(options, profile, e);
      const count = line.count;
      if (count < 2) continue;
      selected++;
      const widthM = profile.width > 0 ? profile.width : 0;
      let coreCells = Math.max(widthM * 0.5 / worldMpp, MIN_CORE_CELLS);
      const maxCore = reachCells * MAX_CORE_SHARE;
      if (coreCells > maxCore) coreCells = maxCore;
      const falloffCells = reachCells - coreCells;
      const reach = reachCells;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let k = 0; k < count; k++) {
        const x = line.xs[k];
        const y = line.ys[k];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      let x0 = Math.floor(minX - reach);
      let x1 = Math.ceil(maxX + reach);
      let y0 = Math.floor(minY - reach);
      let y1 = Math.ceil(maxY + reach);
      if (x0 < 0) x0 = 0;
      if (y0 < 0) y0 = 0;
      if (x1 > res - 1) x1 = res - 1;
      if (y1 > res - 1) y1 = res - 1;
      const core2 = coreCells * coreCells;
      for (let py = y0; py <= y1; py++) {
        const row = py * res;
        for (let px = x0; px <= x1; px++) {
          let bestD2 = Infinity;
          let bestK = 0;
          let bestT = 0;
          for (let k = 1; k < count; k++) {
            const ax = line.xs[k - 1];
            const ay = line.ys[k - 1];
            const vx = line.xs[k] - ax;
            const vy = line.ys[k] - ay;
            const len2 = vx * vx + vy * vy;
            let t = 0;
            if (len2 > 1e-12) {
              t = ((px - ax) * vx + (py - ay) * vy) / len2;
              if (t < 0) t = 0;
              else if (t > 1) t = 1;
            }
            const dx = px - (ax + vx * t);
            const dy = py - (ay + vy * t);
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestK = k;
              bestT = t;
            }
          }
          if (!(bestD2 < reach * reach)) continue;
          const d = Math.sqrt(bestD2);
          // The nearest segment also fixes the arc-length position s via
          // bestK/bestT, so bedValue is the longitudinal profile at s.
          const bedValue = line.bed[bestK - 1]
            + (line.bed[bestK] - line.bed[bestK - 1]) * bestT;
          const idx = row + px;
          let floor;
          if (bestD2 <= core2) {
            floor = bedValue;
            coreMask[idx] = 1;
          } else {
            const u = (d - coreCells) / falloffCells;
            const base = src[idx];
            floor = bedValue + (base - bedValue) * falloffBlend(u);
          }
          if (floor < envelope[idx]) envelope[idx] = floor;
        }
      }
    }

    let carvedCells = 0;
    let coreCells = 0;
    let cutCells = 0;
    let maxCut = 0;
    for (let i = 0; i < total; i++) {
      const floor = envelope[i];
      if (!(floor < Infinity)) continue;
      carvedCells++;
      if (coreMask[i]) coreCells++;
      const value = src[i];
      if (floor < value) {
        out[i] = floor;
        cutCells++;
        const cut = value - floor;
        if (cut > maxCut) maxCut = cut;
      }
    }

    return {
      height: out,
      res: res,
      envelope: envelope,
      coreMask: coreMask,
      edges: edges,
      edgeCount: edges.length,
      totalEdges: edgeCount,
      selectedEdges: selected,
      carvedCells: carvedCells,
      coreCells: coreCells,
      cutCells: cutCells,
      maxCut: maxCut,
      worldMpp: worldMpp,
      radiusChunks: radius.chunks,
      chunkMeters: radius.chunkMeters,
      radiusMeters: radius.radiusMeters,
      reachCells: reachCells,
      falloffWidthFactor: FALLOFF_WIDTH_FACTOR,
      minCoreCells: MIN_CORE_CELLS,
      minFalloffCells: MIN_FALLOFF_CELLS,
      hash: hashField(out, res, edges.length),
    };
  }

  return {
    carveHeights: carveHeights,
    smoothstep: smoothstep,
    falloffBlend: falloffBlend,
    TERRAIN_WORLD_METERS: TERRAIN_WORLD_METERS,
    CHUNK_METERS: CHUNK_METERS,
    DEFAULT_RADIUS_CHUNKS: DEFAULT_RADIUS_CHUNKS,
    MIN_RADIUS_CHUNKS: MIN_RADIUS_CHUNKS,
    MAX_RADIUS_CHUNKS: MAX_RADIUS_CHUNKS,
    FALLOFF_WIDTH_FACTOR: FALLOFF_WIDTH_FACTOR,
    MIN_CORE_CELLS: MIN_CORE_CELLS,
    MIN_FALLOFF_CELLS: MIN_FALLOFF_CELLS,
  };
});
