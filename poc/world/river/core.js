(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_RIVER_CORE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MEANDER_MIN_SINUOSITY = 1.15;
  const MEANDER_MAX_SINUOSITY = 1.5;
  const MEANDER_VOLUME_LOW = 1.4;
  const MEANDER_VOLUME_SPAN = 30;
  const MEANDER_MAX_LATERAL = 0.27;
  const MEANDER_SEGMENTS = 16;
  const MEANDER_END_BLEND = 0.15;
  const MEANDER_TABLE_STEPS = 64;
  const TERRAIN_WORLD_METERS = 71000;

  function meanderSmoothstep(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
  }

  function meanderWindow(u) {
    return meanderSmoothstep(u / MEANDER_END_BLEND)
      * meanderSmoothstep((1 - u) / MEANDER_END_BLEND);
  }

  function meanderOffsetRatio(u) {
    return meanderWindow(u) * Math.sin(2 * Math.PI * u);
  }

  function meanderSinuosityOf(aOverL) {
    let px = 0;
    let py = 0;
    let length = 0;
    for (let i = 1; i <= MEANDER_SEGMENTS; i++) {
      const u = i / MEANDER_SEGMENTS;
      const x = u;
      const y = aOverL * meanderOffsetRatio(u);
      const dx = x - px;
      const dy = y - py;
      length += Math.sqrt(dx * dx + dy * dy);
      px = x;
      py = y;
    }
    return length;
  }

  function makeMeanderLut() {
    const sinuosity = new Float64Array(MEANDER_TABLE_STEPS + 1);
    const ratio = new Float64Array(MEANDER_TABLE_STEPS + 1);
    for (let i = 0; i <= MEANDER_TABLE_STEPS; i++) {
      ratio[i] = MEANDER_MAX_LATERAL * i / MEANDER_TABLE_STEPS;
      sinuosity[i] = meanderSinuosityOf(ratio[i]);
    }
    return { sinuosity: sinuosity, ratio: ratio };
  }

  const MEANDER_LUT = makeMeanderLut();

  function meanderAmplitudeRatio(target) {
    const s = MEANDER_LUT.sinuosity;
    const r = MEANDER_LUT.ratio;
    const last = s.length - 1;
    if (!(target > s[0])) return 0;
    if (target >= s[last]) return r[last];
    let lo = 0;
    let hi = last;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (s[mid] <= target) lo = mid;
      else hi = mid;
    }
    const span = s[hi] - s[lo];
    const t = span > 0 ? (target - s[lo]) / span : 0;
    return r[lo] + (r[hi] - r[lo]) * t;
  }

  function meanderTargetSinuosity(volume) {
    let f = (volume - MEANDER_VOLUME_LOW) / MEANDER_VOLUME_SPAN;
    if (f < 0) f = 0;
    else if (f > 1) f = 1;
    f = Math.sqrt(f);
    return MEANDER_MIN_SINUOSITY
      + (MEANDER_MAX_SINUOSITY - MEANDER_MIN_SINUOSITY) * f;
  }

  function meanderEdgeHash(seed, res, a, b) {
    let h = (seed >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (res >>> 0), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ ((a + 1) >>> 0), 0xc2b2ae35) >>> 0;
    h = Math.imul(h ^ ((b + 1) >>> 0), 0x27d4eb2f) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x2545f491) >>> 0;
    h ^= h >>> 13;
    return h >>> 0;
  }

  function writeMeanderEdge(points, e, a, b, dx, dy, chord, amplitude) {
    const interior = MEANDER_SEGMENTS - 1;
    const write = e * interior;
    if (!(chord > 1e-9)) {
      for (let k = 0; k < interior; k++) {
        points[(write + k) * 2] = a.x;
        points[(write + k) * 2 + 1] = a.y;
      }
      return;
    }
    const nx = -dy / chord;
    const ny = dx / chord;
    for (let k = 1; k < MEANDER_SEGMENTS; k++) {
      const u = k / MEANDER_SEGMENTS;
      const off = amplitude * meanderOffsetRatio(u);
      points[(write + k - 1) * 2] = a.x + dx * u + nx * off;
      points[(write + k - 1) * 2 + 1] = a.y + dy * u + ny * off;
    }
  }

  function measureMeanderEdge(points, e, a, b, chord) {
    const interior = MEANDER_SEGMENTS - 1;
    const write = e * interior;
    let px = a.x;
    let py = a.y;
    let pdx = 0;
    let pdy = 0;
    let hasPrev = false;
    let length = 0;
    let maxTurn = 0;
    for (let k = 1; k <= MEANDER_SEGMENTS; k++) {
      let cx;
      let cy;
      if (k === MEANDER_SEGMENTS) {
        cx = b.x;
        cy = b.y;
      } else {
        cx = points[(write + k - 1) * 2];
        cy = points[(write + k - 1) * 2 + 1];
      }
      const sx = cx - px;
      const sy = cy - py;
      const seg = Math.sqrt(sx * sx + sy * sy);
      length += seg;
      if (hasPrev && seg > 1e-9) {
        const pseg = Math.sqrt(pdx * pdx + pdy * pdy);
        if (pseg > 1e-9) {
          let dot = (pdx * sx + pdy * sy) / (pseg * seg);
          if (dot > 1) dot = 1;
          else if (dot < -1) dot = -1;
          const turn = Math.acos(dot) * 180 / Math.PI;
          if (turn > maxTurn) maxTurn = turn;
        }
      }
      pdx = sx;
      pdy = sy;
      hasPrev = true;
      px = cx;
      py = cy;
    }
    return { length: length, maxTurn: maxTurn };
  }

  function buildRiverGeometry(nodes, rivers, volume, seed, res, mainThreshold) {
    const edgeCount = rivers.length;
    const interior = MEANDER_SEGMENTS - 1;
    const points = new Float32Array(edgeCount * interior * 2);
    const offsets = new Int32Array(edgeCount + 1);
    const amplitudeFactor = new Float32Array(edgeCount);
    const amplitude = new Float32Array(edgeCount);
    const chordLength = new Float64Array(edgeCount);
    const threshold = mainThreshold > 0 ? mainThreshold : 8;
    for (let e = 0; e <= edgeCount; e++) offsets[e] = e * interior;
    for (let e = 0; e < edgeCount; e++) {
      amplitudeFactor[e] = 1;
      const edge = rivers[e];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const chord = Math.sqrt(dx * dx + dy * dy);
      chordLength[e] = chord;
      if (chord > 1e-9) {
        const v = Math.max(volume[edge[0]] || 0, volume[edge[1]] || 0);
        const target = meanderTargetSinuosity(v);
        const side = (meanderEdgeHash(seed, res, edge[0], edge[1]) & 1) ? 1 : -1;
        amplitude[e] = meanderAmplitudeRatio(target) * chord * side;
      }
      writeMeanderEdge(points, e, a, b, dx, dy, chord, amplitude[e]);
    }
    const inEdges = new Array(nodes.length);
    for (let e = 0; e < edgeCount; e++) {
      const b = rivers[e][1];
      let list = inEdges[b];
      if (!list) {
        list = [];
        inEdges[b] = list;
      }
      list.push(e);
    }
    function polylinePoint(e, j) {
      if (j === 0) {
        const a = nodes[rivers[e][0]];
        return [a.x, a.y];
      }
      if (j === MEANDER_SEGMENTS) {
        const b = nodes[rivers[e][1]];
        return [b.x, b.y];
      }
      const p = e * interior + j - 1;
      return [points[p * 2], points[p * 2 + 1]];
    }
    function approachSinuosity(e, loPx, hiPx) {
      const n = MEANDER_SEGMENTS;
      const xs = new Float64Array(n + 1);
      const ys = new Float64Array(n + 1);
      const cum = new Float64Array(n + 1);
      for (let j = 0; j <= n; j++) {
        const p = polylinePoint(e, j);
        xs[j] = p[0];
        ys[j] = p[1];
      }
      cum[n] = 0;
      for (let j = n - 1; j >= 0; j--) {
        const dx = xs[j] - xs[j + 1];
        const dy = ys[j] - ys[j + 1];
        cum[j] = cum[j + 1] + Math.sqrt(dx * dx + dy * dy);
      }
      const total = cum[0];
      if (!(total > 1e-9)) return 1;
      let dHi = hiPx < total ? hiPx : total;
      let dLo = loPx < dHi ? loPx : dHi;
      if (dHi - dLo < 1e-9) {
        dLo = 0;
        dHi = total;
      }
      function at(d) {
        let j = 0;
        while (j < n && cum[j + 1] > d) j++;
        const span = cum[j] - cum[j + 1];
        const t = span > 1e-12 ? (d - cum[j + 1]) / span : 0;
        return [xs[j + 1] + (xs[j] - xs[j + 1]) * t,
          ys[j + 1] + (ys[j] - ys[j + 1]) * t];
      }
      const far = at(dHi);
      const near = at(dLo);
      let length = 0;
      let px = far[0];
      let py = far[1];
      for (let j = 1; j < n; j++) {
        if (cum[j] >= dHi - 1e-12 || cum[j] <= dLo + 1e-12) continue;
        length += Math.sqrt((xs[j] - px) * (xs[j] - px)
          + (ys[j] - py) * (ys[j] - py));
        px = xs[j];
        py = ys[j];
      }
      length += Math.sqrt((near[0] - px) * (near[0] - px)
        + (near[1] - py) * (near[1] - py));
      const chord = Math.sqrt((far[0] - near[0]) * (far[0] - near[0])
        + (far[1] - near[1]) * (far[1] - near[1]));
      return chord > 1e-9 ? length / chord : 1;
    }
    const worldMpp = TERRAIN_WORLD_METERS / res;
    const approachVals = [];
    const nearVals = [];
    let zoneStraight = 0;
    for (let n = 0; n < nodes.length; n++) {
      const list = inEdges[n];
      if (!list || list.length < 2) continue;
      for (let q = 0; q < list.length; q++) {
        const e = list[q];
        const s = approachSinuosity(e, 20 / worldMpp, 100 / worldMpp);
        approachVals.push(s);
        if (s < 1.0) zoneStraight++;
        nearVals.push(approachSinuosity(e, 0, 80 / worldMpp));
      }
    }
    function summarize(values) {
      if (values.length === 0) {
        return { mean: 1, median: 1, min: 1, below: 0 };
      }
      let sum = 0;
      let min = Infinity;
      let below = 0;
      for (let i = 0; i < values.length; i++) {
        const v = values[i];
        sum += v;
        if (v < min) min = v;
        if (v < 1.08) below++;
      }
      const sorted = values.slice().sort(function (a, b) { return a - b; });
      const mid = sorted.length >> 1;
      const median = sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) * 0.5 : sorted[mid];
      return { mean: sum / values.length, median: median, min: min, below: below };
    }
    const approachStats = summarize(approachVals);
    const nearStats = summarize(nearVals);
    let sinuositySum = 0;
    let sinuosityMin = Infinity;
    let sinuosityMax = 0;
    let naturalSum = 0;
    let naturalCount = 0;
    let naturalMin = Infinity;
    let naturalMax = 0;
    let constrainedSum = 0;
    let constrainedCount = 0;
    let constrainedMin = Infinity;
    let mainSum = 0;
    let mainCount = 0;
    let brookSum = 0;
    let brookCount = 0;
    let maxTurnDeg = 0;
    let totalLength = 0;
    const lengths = new Float32Array(edgeCount);
    for (let e = 0; e < edgeCount; e++) {
      const edge = rivers[e];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      const chord = chordLength[e];
      const measuredEdge = measureMeanderEdge(points, e, a, b, chord);
      const length = measuredEdge.length;
      lengths[e] = length;
      if (measuredEdge.maxTurn > maxTurnDeg) maxTurnDeg = measuredEdge.maxTurn;
      const sinuosity = chord > 1e-9 ? length / chord : 1;
      sinuositySum += sinuosity;
      if (sinuosity < sinuosityMin) sinuosityMin = sinuosity;
      if (sinuosity > sinuosityMax) sinuosityMax = sinuosity;
      totalLength += length;
      if (amplitudeFactor[e] > 0.999) {
        naturalSum += sinuosity;
        naturalCount++;
        if (sinuosity < naturalMin) naturalMin = sinuosity;
        if (sinuosity > naturalMax) naturalMax = sinuosity;
      } else {
        constrainedSum += sinuosity;
        constrainedCount++;
        if (sinuosity < constrainedMin) constrainedMin = sinuosity;
      }
      const v = Math.max(volume[edge[0]] || 0, volume[edge[1]] || 0);
      if (v >= threshold) {
        mainSum += sinuosity;
        mainCount++;
      } else if (v < threshold * 0.4) {
        brookSum += sinuosity;
        brookCount++;
      }
    }
    let geometryHash = 0x811c9dc5 >>> 0;
    for (let i = 0; i < edgeCount * interior * 2; i++) {
      geometryHash ^= (Math.round(points[i] * 1000) >>> 0);
      geometryHash = Math.imul(geometryHash, 0x01000193) >>> 0;
    }
    return {
      points: points,
      offsets: offsets,
      segments: MEANDER_SEGMENTS,
      geometryHash: geometryHash.toString(16).padStart(8, '0'),
      sinuosityMean: edgeCount > 0 ? sinuositySum / edgeCount : 1,
      sinuosityMin: edgeCount > 0 ? sinuosityMin : 1,
      sinuosityMax: edgeCount > 0 ? sinuosityMax : 1,
      sinuosityNaturalMin: naturalCount > 0 ? naturalMin : 1,
      sinuosityNaturalMax: naturalCount > 0 ? naturalMax : 1,
      sinuosityNaturalMean: naturalCount > 0 ? naturalSum / naturalCount : 1,
      sinuosityConstrainedMin: constrainedCount > 0 ? constrainedMin : 1,
      sinuosityConstrainedMean: constrainedCount > 0 ? constrainedSum / constrainedCount : 1,
      sinuosityConstrainedCount: constrainedCount,
      sinuosityMainMean: mainCount > 0 ? mainSum / mainCount : 1,
      sinuosityBrookMean: brookCount > 0 ? brookSum / brookCount : 1,
      sinuosityMainCount: mainCount,
      sinuosityBrookCount: brookCount,
      maxTurnDeg: maxTurnDeg,
      totalLength: totalLength,
      lengths: lengths,
      amplitude: amplitude,
      amplitudeFactor: amplitudeFactor,
      confluenceApproachCount: approachVals.length,
      confluenceApproachMean: approachStats.mean,
      confluenceApproachMedian: approachStats.median,
      confluenceApproachMin: approachStats.min,
      confluenceApproachBelow108: approachStats.below,
      confluenceNearMean: nearStats.mean,
      confluenceNearMedian: nearStats.median,
      confluenceNearBelow108: nearStats.below,
      confluenceStraightCount: zoneStraight,
      edgeCount: edgeCount,
    };
  }

  return {
    buildRiverGeometry: buildRiverGeometry,
    writeMeanderEdge: writeMeanderEdge,
    measureMeanderEdge: measureMeanderEdge,
    meanderOffsetRatio: meanderOffsetRatio,
    meanderAmplitudeRatio: meanderAmplitudeRatio,
    meanderTargetSinuosity: meanderTargetSinuosity,
    MEANDER_SEGMENTS: MEANDER_SEGMENTS,
    TERRAIN_WORLD_METERS: TERRAIN_WORLD_METERS,
  };
});
