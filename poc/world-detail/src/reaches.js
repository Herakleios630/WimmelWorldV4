(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_DETAIL_REACHES = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WORLD_METERS = 71000;
  const MIN_WIDTH_M = 2;
  const MAX_WIDTH_M = 20;
  const SINUOSITY_MIN = 1.15;
  const SINUOSITY_MAX = 1.50;
  const WAVELENGTH_MIN_WIDTHS = 8;
  const WAVELENGTH_MAX_WIDTHS = 12;
  const ELIGIBLE_LENGTH_WIDTHS = 16;
  const MIN_SAMPLES = 16;
  const MAX_SAMPLES = 768;
  const SAMPLES_PER_WAVE = 14;

  function clamp(value, lo, hi) {
    if (value < lo) return lo;
    if (value > hi) return hi;
    return value;
  }

  function hashText(hash, text) {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i) & 0xff;
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  function hashNumber(hash, value, scale) {
    hash ^= Math.round(value * scale) & 0xffffffff;
    hash = Math.imul(hash, 0x01000193);
    return hash >>> 0;
  }

  function hex8(hash) {
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  function nodeIndex(node) {
    return node && isFinite(node.index) ? node.index : -1;
  }

  function buildGraph(hydro) {
    const nodeById = new Map();
    for (let i = 0; i < hydro.riverNet.nodes.length; i++) {
      nodeById.set(hydro.riverNet.nodes[i].id, hydro.riverNet.nodes[i]);
    }
    const outEdge = new Map();
    const inEdges = new Map();
    for (let i = 0; i < hydro.riverNet.edges.length; i++) {
      const edge = hydro.riverNet.edges[i];
      outEdge.set(edge.from, edge);
      let list = inEdges.get(edge.to);
      if (!list) {
        list = [];
        inEdges.set(edge.to, list);
      }
      list.push(edge);
    }
    return { nodeById: nodeById, outEdge: outEdge, inEdges: inEdges };
  }

  function inDegree(graph, id) {
    const list = graph.inEdges.get(id);
    return list ? list.length : 0;
  }

  function isBoundary(graph, node) {
    if (inDegree(graph, node.id) !== 1) return true;
    if (!graph.outEdge.has(node.id)) return true;
    if (node.kind === 'outlet' || node.downstream === null) return true;
    return false;
  }

  function volumeRange(hydro) {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < hydro.riverNet.edges.length; i++) {
      const value = hydro.riverNet.edges[i].volume;
      if (value < min) min = value;
      if (value > max) max = value;
    }
    if (!isFinite(min) || !isFinite(max) || max - min < 1e-9) {
      return { min: 0, max: 1 };
    }
    return { min: Math.log1p(min), max: Math.log1p(max) };
  }

  function reachWidth(order, volume, orderMax, range) {
    const orderNorm = clamp((order - 1) / Math.max(1, orderMax - 1), 0, 1);
    const span = Math.max(1e-9, range.max - range.min);
    const volumeNorm = clamp((Math.log1p(volume) - range.min) / span, 0, 1);
    const mix = clamp(0.55 * orderNorm + 0.45 * volumeNorm, 0, 1);
    return MIN_WIDTH_M + (MAX_WIDTH_M - MIN_WIDTH_M) * mix;
  }

  const SPLINE_POINT = { x: 0, y: 0 };

  function centripetal(a, b, c, d, u) {
    const d01 = Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)) || 1e-6;
    const d12 = Math.sqrt(Math.hypot(c.x - b.x, c.y - b.y)) || 1e-6;
    const d23 = Math.sqrt(Math.hypot(d.x - c.x, d.y - c.y)) || 1e-6;
    const t0 = 0;
    const t1 = d01;
    const t2 = t1 + d12;
    const t3 = t2 + d23;
    const t = t1 + (t2 - t1) * u;
    const a1 = (t1 - t) / (t1 - t0);
    const a2 = (t - t0) / (t1 - t0);
    const b1 = (t2 - t) / (t2 - t1);
    const b2 = (t - t1) / (t2 - t1);
    const c1 = (t3 - t) / (t3 - t2);
    const c2 = (t - t2) / (t3 - t2);
    const ax = a1 * a.x + a2 * b.x;
    const ay = a1 * a.y + a2 * b.y;
    const bx = b1 * b.x + b2 * c.x;
    const by = b1 * b.y + b2 * c.y;
    const cx = c1 * c.x + c2 * d.x;
    const cy = c1 * c.y + c2 * d.y;
    const d1 = (t2 - t) / (t2 - t0);
    const d2 = (t - t0) / (t2 - t0);
    const e1 = (t3 - t) / (t3 - t1);
    const e2 = (t - t1) / (t3 - t1);
    const px = d1 * ax + d2 * bx;
    const py = d1 * ay + d2 * by;
    const qx = e1 * bx + e2 * cx;
    const qy = e1 * by + e2 * cy;
    const f1 = (t2 - t) / (t2 - t1);
    const f2 = (t - t1) / (t2 - t1);
    SPLINE_POINT.x = f1 * px + f2 * qx;
    SPLINE_POINT.y = f1 * py + f2 * qy;
    return SPLINE_POINT;
  }

  function polylineLength(points) {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
    return length;
  }

  function buildBase(points, widthM) {
    const n = points.length;
    const pad = new Array(n + 2);
    pad[0] = n >= 2
      ? { x: 2 * points[0].x - points[1].x, y: 2 * points[0].y - points[1].y }
      : { x: points[0].x, y: points[0].y };
    for (let i = 0; i < n; i++) pad[i + 1] = points[i];
    pad[n + 1] = n >= 2
      ? {
        x: 2 * points[n - 1].x - points[n - 2].x,
        y: 2 * points[n - 1].y - points[n - 2].y,
      }
      : { x: points[0].x, y: points[0].y };
    const chords = new Array(Math.max(1, n - 1));
    let baseLength = 0;
    for (let i = 0; i < n - 1; i++) {
      const d = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
      chords[i] = d;
      baseLength += d;
    }
    if (!(baseLength > 1e-9)) baseLength = 1e-9;
    const chord = Math.hypot(points[n - 1].x - points[0].x, points[n - 1].y - points[0].y);
    const lambda = WAVELENGTH_MIN_WIDTHS * widthM;
    const desired = clamp(
      Math.ceil(SAMPLES_PER_WAVE * baseLength / lambda), MIN_SAMPLES, MAX_SAMPLES
    );
    const subCounts = new Array(Math.max(1, n - 1));
    let sampleTotal = 0;
    for (let i = 0; i < n - 1; i++) {
      const sub = Math.max(2, Math.round(desired * chords[i] / baseLength));
      subCounts[i] = sub;
      sampleTotal += sub;
    }
    const count = sampleTotal + 1;
    const x = new Float64Array(count);
    const y = new Float64Array(count);
    const s = new Float64Array(count);
    let at = 0;
    for (let i = 0; i < n - 1; i++) {
      const a = pad[i];
      const b = pad[i + 1];
      const c = pad[i + 2];
      const d = pad[i + 3];
      const sub = subCounts[i];
      for (let j = 0; j < sub; j++) {
        const point = centripetal(a, b, c, d, j / sub);
        x[at] = point.x;
        y[at] = point.y;
        at++;
      }
    }
    x[at] = points[n - 1].x;
    y[at] = points[n - 1].y;
    let running = 0;
    for (let i = 0; i < count; i++) {
      if (i > 0) running += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
      s[i] = running;
    }
    const nx = new Float64Array(count);
    const ny = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const lo = i > 0 ? i - 1 : 0;
      const hi = i + 1 < count ? i + 1 : count - 1;
      let tx = x[hi] - x[lo];
      let ty = y[hi] - y[lo];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      nx[i] = -ty;
      ny[i] = tx;
    }
    return {
      x: x, y: y, s: s, nx: nx, ny: ny, count: count,
      length: running, chord: chord, baseLength: baseLength,
      lambda: lambda,
    };
  }

  function meanderLength(base, amplitude, side, phase) {
    const count = base.count;
    const lambda = base.lambda;
    const total = base.length || 1e-9;
    let prevX = base.x[0];
    let prevY = base.y[0];
    let length = 0;
    for (let i = 0; i < count; i++) {
      const t = base.s[i] / total;
      const env = Math.sin(Math.PI * t);
      const wave = Math.sin(2 * Math.PI * base.s[i] / lambda + phase);
      const d = side * amplitude * env * env * wave;
      const px = base.x[i] + base.nx[i] * d;
      const py = base.y[i] + base.ny[i] * d;
      if (i > 0) length += Math.hypot(px - prevX, py - prevY);
      prevX = px;
      prevY = py;
    }
    return length;
  }

  function applyMeander(base, amplitude, side, phase) {
    const count = base.count;
    const lambda = base.lambda;
    const total = base.length || 1e-9;
    const x = new Float64Array(count);
    const y = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const t = base.s[i] / total;
      const env = Math.sin(Math.PI * t);
      const wave = Math.sin(2 * Math.PI * base.s[i] / lambda + phase);
      const d = side * amplitude * env * env * wave;
      x[i] = base.x[i] + base.nx[i] * d;
      y[i] = base.y[i] + base.ny[i] * d;
    }
    return { x: x, y: y, s: base.s, count: count };
  }

  function sinuosityOf(length, chord) {
    return chord > 1e-9 ? length / chord : 1;
  }

  function minCurvatureRadius(base) {
    let min = Infinity;
    for (let i = 2; i < base.count; i++) {
      const p0x = base.x[i - 2];
      const p0y = base.y[i - 2];
      const p1x = base.x[i - 1];
      const p1y = base.y[i - 1];
      const p2x = base.x[i];
      const p2y = base.y[i];
      const ax = p1x - p0x;
      const ay = p1y - p0y;
      const bx = p2x - p1x;
      const by = p2y - p1y;
      const la = Math.hypot(ax, ay);
      const lb = Math.hypot(bx, by);
      if (!(la > 1e-9) || !(lb > 1e-9)) continue;
      const cross = ax * by - ay * bx;
      const dot = ax * bx + ay * by;
      const angle = Math.abs(Math.atan2(cross, dot));
      if (angle < 1e-7) continue;
      const radius = (0.5 * (la + lb)) / angle;
      if (radius < min) min = radius;
    }
    return min;
  }

  function calibrate(base, targetSinuosity) {
    const chord = base.chord;
    const baseLength = base.length;
    const baseSinuosity = sinuosityOf(baseLength, chord);
    const side = (base.seed & 1) ? 1 : -1;
    const phase = ((base.seed >>> 8) % 4096) / 4096 * Math.PI * 2;
    let amplitude = 0;
    if (targetSinuosity > baseSinuosity + 1e-4) {
      let lo = 0;
      const radiusCap = 0.55 * minCurvatureRadius(base);
      let hi = Math.min(0.30 * base.lambda, 0.20 * base.baseLength, radiusCap);
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) * 0.5;
        const length = meanderLength(base, mid, side, phase);
        if (sinuosityOf(length, chord) < targetSinuosity) lo = mid;
        else hi = mid;
      }
      amplitude = (lo + hi) * 0.5;
    }
    return {
      side: side,
      phase: phase,
      wavelengthM: base.lambda,
      amplitudeM: amplitude,
      targetSinuosity: targetSinuosity,
    };
  }

  function makeReach(start, nodeIds, edges, graph, mpp, orderMax, range) {
    let order = 1;
    let volume = 0;
    const edgeIds = new Array(edges.length);
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      edgeIds[i] = edge.id;
      if (edge.order > order) order = edge.order;
      if (edge.volume > volume) volume = edge.volume;
    }
    if (order < start.strahler) order = start.strahler;
    const end = graph.nodeById.get(nodeIds[nodeIds.length - 1]);
    const startIndex = nodeIndex(start);
    const endIndex = nodeIndex(end);
    const id = 'r' + startIndex.toString(36) + '_'
      + endIndex.toString(36) + '_' + order.toString(36);
    const widthM = reachWidth(order, volume, orderMax, range);
    const points = [];
    for (let i = 0; i < nodeIds.length; i++) {
      const node = graph.nodeById.get(nodeIds[i]);
      points.push({ x: node.x * mpp, y: node.y * mpp });
    }
    const base = buildBase(points, widthM);
    const span = Math.max(1e-9, range.max - range.min);
    const volumeNorm = clamp((Math.log1p(volume) - range.min) / span, 0, 1);
    const targetSinuosity = SINUOSITY_MIN + 0.20 * volumeNorm;
    base.seed = hashText(0x811c9dc5, id);
    const meander = calibrate(base, targetSinuosity);
    const center = applyMeander(base, meander.amplitudeM, meander.side, meander.phase);
    const sinuosity = sinuosityOf(base.length, base.chord);
    const meanderSinuosity = sinuosityOf(meanderLength(base,
      meander.amplitudeM, meander.side, meander.phase), base.chord);
    const baseLength = polylineLength(points);
    return {
      id: id,
      startNodeId: start.id,
      endNodeId: end.id,
      startIndex: startIndex,
      endIndex: endIndex,
      order: order,
      volume: volume,
      edgeIds: edgeIds,
      nodeIds: nodeIds,
      widthM: widthM,
      lengthM: baseLength,
      meanderLengthM: meanderSinuosity * base.chord,
      chordM: base.chord,
      sinuosity: meanderSinuosity,
      baseSinuosity: sinuosity,
      baseSinuous: baseLength >= ELIGIBLE_LENGTH_WIDTHS * widthM
        && sinuosity > SINUOSITY_MAX,
      eligible: baseLength >= ELIGIBLE_LENGTH_WIDTHS * widthM
        && sinuosity <= SINUOSITY_MAX,
      targetSinuosity: targetSinuosity,
      meander: meander,
      points: center,
    };
  }

  function buildReaches(hydro, macro) {
    if (!hydro || !hydro.riverNet) {
      throw new Error('buildReaches: hydro result required');
    }
    const res = (macro && macro.res) || hydro.res;
    if (!isFinite(res) || res <= 0) {
      throw new Error('buildReaches: res invalid');
    }
    const mpp = WORLD_METERS / res;
    const graph = buildGraph(hydro);
    const range = volumeRange(hydro);
    const orderMax = hydro.orderMax || 1;
    const starts = [];
    for (let i = 0; i < hydro.riverNet.nodes.length; i++) {
      const node = hydro.riverNet.nodes[i];
      if (!graph.outEdge.has(node.id)) continue;
      if (inDegree(graph, node.id) !== 1) starts.push(node);
    }
    starts.sort(function (a, b) { return nodeIndex(a) - nodeIndex(b); });
    const reaches = [];
    for (let s = 0; s < starts.length; s++) {
      const start = starts[s];
      const nodeIds = [start.id];
      const edges = [];
      let node = start;
      let guard = 0;
      while (graph.outEdge.has(node.id)) {
        const edge = graph.outEdge.get(node.id);
        edges.push(edge);
        node = graph.nodeById.get(edge.to);
        if (!node) throw new Error('buildReaches: edge target missing ' + edge.id);
        nodeIds.push(node.id);
        guard++;
        if (guard > hydro.riverNet.edges.length + 2) {
          throw new Error('buildReaches: cycle in river net');
        }
        if (isBoundary(graph, node)) break;
      }
      if (edges.length === 0) continue;
      reaches.push(makeReach(start, nodeIds, edges, graph, mpp, orderMax, range));
    }
    let hash = 0x811c9dc5;
    hash = hashText(hash, String(hydro.hash || ''));
    hash = hashText(hash, String(hydro.hydrologyHash || ''));
    let edgeCount = 0;
    let lengthMin = Infinity;
    let lengthMax = 0;
    let lengthSum = 0;
    let sinMin = Infinity;
    let sinMax = 0;
    let sinSum = 0;
    let eligibleCount = 0;
    let baseSinuousCount = 0;
    let widthMin = Infinity;
    let widthMax = 0;
    for (let r = 0; r < reaches.length; r++) {
      const reach = reaches[r];
      edgeCount += reach.edgeIds.length;
      if (reach.baseSinuous) baseSinuousCount++;
      if (reach.eligible) {
        eligibleCount++;
        if (reach.sinuosity < sinMin) sinMin = reach.sinuosity;
        if (reach.sinuosity > sinMax) sinMax = reach.sinuosity;
        sinSum += reach.sinuosity;
      }
      if (reach.lengthM < lengthMin) lengthMin = reach.lengthM;
      if (reach.lengthM > lengthMax) lengthMax = reach.lengthM;
      lengthSum += reach.lengthM;
      if (reach.widthM < widthMin) widthMin = reach.widthM;
      if (reach.widthM > widthMax) widthMax = reach.widthM;
      hash = hashText(hash, reach.id);
      hash = hashText(hash, reach.startNodeId);
      hash = hashText(hash, reach.endNodeId);
      hash = hashNumber(hash, reach.order, 1);
      hash = hashNumber(hash, reach.widthM, 100);
      hash = hashNumber(hash, reach.lengthM, 100);
      hash = hashNumber(hash, reach.sinuosity, 1000);
      hash = hashNumber(hash, reach.meander.amplitudeM, 100);
      hash = hashNumber(hash, reach.meander.wavelengthM, 100);
      const px = reach.points.x;
      const py = reach.points.y;
      for (let i = 0; i < reach.points.count; i++) {
        hash = hashNumber(hash, px[i], 100);
        hash = hashNumber(hash, py[i], 100);
      }
    }
    if (!isFinite(lengthMin)) lengthMin = 0;
    if (!isFinite(sinMin)) sinMin = 0;
    if (!isFinite(widthMin)) widthMin = 0;
    const reachHash = hex8(hash);
    return {
      hash: reachHash,
      worldMeters: WORLD_METERS,
      metersPerPixel: mpp,
      reaches: reaches,
      metrics: {
        reachCount: reaches.length,
        edgeCount: edgeCount,
        lengthMinM: lengthMin,
        lengthMeanM: reaches.length ? lengthSum / reaches.length : 0,
        lengthMaxM: lengthMax,
        sinuosityMin: sinMin,
        sinuosityMean: eligibleCount ? sinSum / eligibleCount : 0,
        sinuosityMax: sinMax,
        eligibleCount: eligibleCount,
        baseSinuousCount: baseSinuousCount,
        widthMinM: widthMin,
        widthMaxM: widthMax,
      },
    };
  }

  return {
    WORLD_METERS: WORLD_METERS,
    MIN_WIDTH_M: MIN_WIDTH_M,
    MAX_WIDTH_M: MAX_WIDTH_M,
    SINUOSITY_MIN: SINUOSITY_MIN,
    SINUOSITY_MAX: SINUOSITY_MAX,
    WAVELENGTH_MIN_WIDTHS: WAVELENGTH_MIN_WIDTHS,
    WAVELENGTH_MAX_WIDTHS: WAVELENGTH_MAX_WIDTHS,
    ELIGIBLE_LENGTH_WIDTHS: ELIGIBLE_LENGTH_WIDTHS,
    buildReaches: buildReaches,
  };
});
