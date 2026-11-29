(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const hydro = isNode ? require('../hydrology.js') : root.WORLD_V2_HYDRO;
  const clearance = isNode
    ? require('./meanderClearance.js')
    : root.WORLD_V2_RIVER_MEANDER_CLEARANCE;
  const api = factory(hydro, clearance);
  if (isNode) module.exports = api;
  else root.WORLD_V2_RIVER_MEANDER = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro, clearance) {
  'use strict';

  if (!hydro || typeof hydro.hashString !== 'function') {
    throw new Error('river/meander: hydrology module required (WORLD_V2_HYDRO)');
  }
  if (!clearance || typeof clearance.resolveClearance !== 'function') {
    throw new Error('river/meander: clearance module required (WORLD_V2_RIVER_MEANDER_CLEARANCE)');
  }

  const DEFAULTS = {
    minSinuosity: 1.24,
    maxSinuosity: 1.44,
    halfWaveMin: 2,
    halfWaveMax: 5,
    samplesPerHalfWave: 16,
  };

  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;

  function clamp01(value) {
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
  }

  function hashNumber(hash, value, scale) {
    const rounded = Math.round(value * scale);
    hash ^= rounded & 0xffffffff;
    hash = Math.imul(hash, FNV_PRIME);
    return hash >>> 0;
  }

  function edgeParams(seed, edge) {
    let hash = hydrologyHash(seed);
    hash = hydro.hashString(hash, edge.id);
    hash = hydro.hashString(hash, edge.from);
    hash = hydro.hashString(hash, edge.to);
    const side = (hash & 1) === 0 ? 1 : -1;
    const span = DEFAULTS.halfWaveMax - DEFAULTS.halfWaveMin + 1;
    const halfWaves = DEFAULTS.halfWaveMin + ((hash >>> 1) % span);
    return {
      hash: hash,
      side: side,
      phase: side > 0 ? 0 : Math.PI,
      halfWaves: halfWaves,
    };
  }

  function hydrologyHash(seed) {
    return hydro.hashString(FNV_OFFSET, 'n3:' + String(seed));
  }

  function completeEllipticE(k) {
    let a = 1;
    let b = Math.sqrt(1 - k * k);
    let c = k;
    let sum = 0.5 * c * c;
    let factor = 1;
    for (let n = 0; n < 12; n++) {
      const an = (a + b) * 0.5;
      const bn = Math.sqrt(a * b);
      const cn = (a - b) * 0.5;
      a = an;
      b = bn;
      c = cn;
      sum += factor * c * c;
      factor *= 2;
    }
    const K = Math.PI / (2 * a);
    return K * (1 - sum);
  }

  function sinuosityOfC(c) {
    const root = Math.sqrt(1 + c * c);
    const k = c / root;
    return (2 / Math.PI) * root * completeEllipticE(k);
  }

  const cCache = new Map();

  function solveC(target) {
    const key = Math.round(target * 10000);
    const cached = cCache.get(key);
    if (cached !== undefined) return cached;
    let lo = 0;
    let hi = 4;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) * 0.5;
      if (sinuosityOfC(mid) < key / 10000) lo = mid;
      else hi = mid;
    }
    const value = (lo + hi) * 0.5;
    cCache.set(key, value);
    return value;
  }

  function targetSinuosity(edge, orderMax, volumeMax) {
    const orderSpan = Math.max(1e-9, orderMax - 1);
    const orderFrac = clamp01((edge.order - 1) / orderSpan);
    const volumeFrac = volumeMax > 0
      ? clamp01(Math.log1p(edge.volume) / Math.log1p(volumeMax))
      : 0;
    const raw = DEFAULTS.minSinuosity
      + (DEFAULTS.maxSinuosity - DEFAULTS.minSinuosity)
        * (0.65 * orderFrac + 0.35 * volumeFrac);
    return Math.round(raw * 1000) / 1000;
  }

  function candidateGeometry(from, to, side, halfWaves, scale, target) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const chord = Math.hypot(dx, dy);
    let amplitude = 0;
    let points;
    if (chord > 1e-9) {
      const c = solveC(target);
      amplitude = (c * chord / (Math.PI * halfWaves)) * scale;
      const nx = -dy / chord;
      const ny = dx / chord;
      const segments = halfWaves * DEFAULTS.samplesPerHalfWave;
      points = new Array(segments + 1);
      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const lateral = side * amplitude * Math.sin(Math.PI * halfWaves * t);
        points[s] = {
          x: from.x + dx * t + nx * lateral,
          y: from.y + dy * t + ny * lateral,
        };
      }
      points[0] = { x: from.x, y: from.y };
      points[segments] = { x: to.x, y: to.y };
    } else {
      points = [{ x: from.x, y: from.y }, { x: to.x, y: to.y }];
    }
    let length = 0;
    for (let s = 1; s < points.length; s++) {
      length += Math.hypot(points[s].x - points[s - 1].x,
        points[s].y - points[s - 1].y);
    }
    const sinuosity = chord > 1e-9 ? length / chord : 1;
    return {
      side: side,
      halfWaves: halfWaves,
      phase: side > 0 ? 0 : Math.PI,
      amplitude: amplitude,
      points: points,
      length: length,
      sinuosity: sinuosity,
      chord: chord,
    };
  }

  function candidateOrder(params) {
    const combos = [];
    for (const side of [1, -1]) {
      for (let hw = DEFAULTS.halfWaveMin; hw <= DEFAULTS.halfWaveMax; hw++) {
        combos.push({ side: side, halfWaves: hw });
      }
    }
    let seedIdx = 0;
    for (let i = 0; i < combos.length; i++) {
      if (combos[i].side === params.side && combos[i].halfWaves === params.halfWaves) {
        seedIdx = i;
        break;
      }
    }
    const seedCombo = combos[seedIdx];
    const others = [];
    for (let i = 0; i < combos.length; i++) {
      if (i !== seedIdx) others.push(combos[i]);
    }
    const start = params.hash % others.length;
    const order = [seedCombo];
    for (let k = 0; k < others.length; k++) {
      order.push(others[(start + k) % others.length]);
    }
    return order;
  }

  function makeMeander(solved, options) {
    if (!solved || !Array.isArray(solved.nodes) || !Array.isArray(solved.edges)) {
      throw new Error('river/meander: topology result required');
    }
    const opts = options || {};
    const seed = opts.seed;
    if (!isFinite(seed)) {
      throw new Error('river/meander: terrain seed required');
    }
    const started = Date.now();
    const clearStart = Date.now();
    const mpp = clearance.DEFAULTS.worldWidthM / solved.res;
    const minClr = (opts.minClearanceM === undefined
      ? clearance.DEFAULTS.minClearanceM : opts.minClearanceM) / mpp;
    const sharedR = (opts.sharedNodeRadiusM === undefined
      ? clearance.DEFAULTS.sharedNodeRadiusM : opts.sharedNodeRadiusM) / mpp;
    const nodeById = new Map();
    for (let i = 0; i < solved.nodes.length; i++) {
      nodeById.set(solved.nodes[i].id, solved.nodes[i]);
    }
    let orderMax = 1;
    let volumeMax = 0;
    for (let i = 0; i < solved.edges.length; i++) {
      const edge = solved.edges[i];
      if (edge.order > orderMax) orderMax = edge.order;
      if (edge.volume > volumeMax) volumeMax = edge.volume;
    }

    const prepared = new Array(solved.edges.length);
    for (let i = 0; i < solved.edges.length; i++) {
      const edge = solved.edges[i];
      const from = nodeById.get(edge.from);
      const to = nodeById.get(edge.to);
      if (!from || !to) {
        throw new Error('river/meander: edge endpoint missing for ' + edge.id);
      }
      prepared[i] = {
        edge: edge,
        from: from,
        to: to,
        target: targetSinuosity(edge, orderMax, volumeMax),
        params: edgeParams(seed, edge),
      };
    }

    const seedEdges = new Array(prepared.length);
    for (let i = 0; i < prepared.length; i++) {
      const p = prepared[i];
      const geo = candidateGeometry(p.from, p.to, p.params.side, p.params.halfWaves,
        1, p.target);
      seedEdges[i] = {
        id: p.edge.id,
        from: p.edge.from,
        to: p.edge.to,
        points: geo.points,
      };
    }
    const crossConflictsBefore = clearance.crossCheck({ edges: seedEdges }, solved, {})
      .crossConflicts;

    const acceptedHash = clearance.createHash();
    const edges = [];
    const initialDirty = [];
    let resolvedByPhase = 0;
    let resolvedByAmplitude = 0;
    for (let i = 0; i < prepared.length; i++) {
      const p = prepared[i];
      const order = candidateOrder(p.params);
      let chosen = null;
      let isStraight = false;
      for (let k = 0; k < order.length; k++) {
        const combo = order[k];
        const geo = candidateGeometry(p.from, p.to, combo.side, combo.halfWaves,
          1, p.target);
        const res = clearance.checkPoints(acceptedHash, p.edge.from, p.edge.to,
          geo.points, nodeById, minClr, sharedR, null);
        if (!res.conflict) {
          chosen = geo;
          if (k > 0) resolvedByPhase++;
          break;
        }
      }
      if (!chosen) {
        for (let a = 0; a < clearance.AMPLITUDE_SCALES.length; a++) {
          const scale = clearance.AMPLITUDE_SCALES[a];
          const geo = candidateGeometry(p.from, p.to, p.params.side,
            p.params.halfWaves, scale, p.target);
          const res = clearance.checkPoints(acceptedHash, p.edge.from, p.edge.to,
            geo.points, nodeById, minClr, sharedR, null);
          if (!res.conflict) {
            chosen = geo;
            resolvedByAmplitude++;
            if (scale === 0) isStraight = true;
            break;
          }
        }
      }
      if (!chosen) {
        isStraight = true;
        initialDirty.push(i);
        chosen = candidateGeometry(p.from, p.to, p.params.side, p.params.halfWaves,
          0, p.target);
      }
      edges.push({
        id: p.edge.id,
        from: p.edge.from,
        to: p.edge.to,
        order: p.edge.order,
        volume: p.edge.volume,
        halfWaves: chosen.halfWaves,
        side: chosen.side,
        phase: chosen.phase,
        amplitude: chosen.amplitude,
        targetSinuosity: p.target,
        sinuosity: chosen.sinuosity,
        chordLength: chosen.chord,
        length: chosen.length,
        straight: isStraight || chosen.amplitude === 0,
        points: chosen.points,
      });
      clearance.insertPolyline(acceptedHash, i, p.edge.from, p.edge.to, chosen.points);
    }

    const resolution = clearance.resolveClearance({
      edges: edges,
      solved: solved,
      nodeById: nodeById,
      prepared: prepared,
      buildCandidate: candidateGeometry,
      candidateOrder: candidateOrder,
      initialDirty: initialDirty,
      options: opts,
    });
    const remaining = resolution.remaining;
    const unresolvedConflicts = remaining.crossConflicts;
    let unresolvedPairs = [];
    if (unresolvedConflicts > 0) {
      unresolvedPairs = clearance.crossCheck({ edges: edges }, solved, { detail: true }).pairs;
    }

    let pointCount = 0;
    let sinuositySum = 0;
    let sinuosityMin = Infinity;
    let sinuosityMax = -Infinity;
    let straightCount = 0;
    let amplitudeMin = Infinity;
    let amplitudeMax = 0;
    let targetMin = Infinity;
    let targetMax = 0;
    let straightFallback = 0;
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      sinuositySum += edge.sinuosity;
      if (edge.sinuosity < sinuosityMin) sinuosityMin = edge.sinuosity;
      if (edge.sinuosity > sinuosityMax) sinuosityMax = edge.sinuosity;
      if (edge.sinuosity < 1.05) straightCount++;
      if (edge.amplitude < amplitudeMin) amplitudeMin = edge.amplitude;
      if (edge.amplitude > amplitudeMax) amplitudeMax = edge.amplitude;
      if (edge.amplitude === 0) straightFallback++;
      if (edge.targetSinuosity < targetMin) targetMin = edge.targetSinuosity;
      if (edge.targetSinuosity > targetMax) targetMax = edge.targetSinuosity;
      pointCount += edge.points.length;
    }

    let meanderHash = hydro.hashString(FNV_OFFSET, 'n3m:' + String(solved.topologyHash || solved.hash));
    meanderHash = hashNumber(meanderHash, seed, 1);
    meanderHash = hashNumber(meanderHash, edges.length, 1);
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      meanderHash = hydro.hashString(meanderHash, edge.id);
      meanderHash = hashNumber(meanderHash, edge.halfWaves, 1);
      meanderHash = hashNumber(meanderHash, edge.side, 1);
      meanderHash = hashNumber(meanderHash, edge.amplitude, 1e6);
      meanderHash = hashNumber(meanderHash, edge.sinuosity, 1e6);
      for (let s = 0; s < edge.points.length; s++) {
        meanderHash = hashNumber(meanderHash, edge.points[s].x, 1e6);
        meanderHash = hashNumber(meanderHash, edge.points[s].y, 1e6);
      }
    }

    const edgeCount = edges.length;
    return {
      res: solved.res,
      seed: seed,
      topologyHash: solved.topologyHash || solved.hash,
      meanderHash: hydro.hex8(meanderHash),
      edgeIds: edges.map(function (edge) { return edge.id; }),
      edges: edges,
      metrics: {
        edgeCount: edgeCount,
        pointCount: pointCount,
        samplesPerHalfWave: DEFAULTS.samplesPerHalfWave,
        halfWaveMin: DEFAULTS.halfWaveMin,
        halfWaveMax: DEFAULTS.halfWaveMax,
        minClearanceM: clearance.DEFAULTS.minClearanceM,
        sharedNodeRadiusM: clearance.DEFAULTS.sharedNodeRadiusM,
        targetMin: targetMin,
        targetMax: targetMax,
        sinuosityMin: sinuosityMin,
        sinuosityMax: sinuosityMax,
        sinuosityMean: edgeCount > 0 ? sinuositySum / edgeCount : 0,
        straightShare: edgeCount > 0 ? straightCount / edgeCount : 0,
        amplitudeMin: amplitudeMin,
        amplitudeMax: amplitudeMax,
        crossConflictsBefore: crossConflictsBefore,
        resolvedByPhase: resolvedByPhase,
        resolvedByAmplitude: resolvedByAmplitude,
        straightFallback: straightFallback,
        unresolvedConflicts: unresolvedConflicts,
        repairIterations: resolution.repairIterations,
        repairChanged: resolution.repairChanged,
        clusterComponents: resolution.clusterComponents,
        clusterRepaired: resolution.clusterRepaired,
        clusterIterations: resolution.clusterIterations,
        unresolvedPairs: unresolvedPairs,
        measuredMinClearanceM: resolution.minClearanceM,
        crossCheckMs: Date.now() - clearStart,
        orderMax: orderMax,
        volumeMax: volumeMax,
        buildMs: Date.now() - started,
      },
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    makeMeander: makeMeander,
    crossCheck: clearance.crossCheck,
  };
});
