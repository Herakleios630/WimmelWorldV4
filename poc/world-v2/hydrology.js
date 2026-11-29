(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_HYDRO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULTS = {
    sourceElevationLow: 0.02,
    sourceElevationHigh: 0.80,
    sourceScoreThreshold: 0.12,
    sourceAccumulationMin: 20,
    riverOrderMin: 2,
    riverVolumeFactor: 2.0,
  };

  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;
  const HASH_LIMIT = 4294967295;

  function hashString(hash, text) {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i) & 0xff;
      hash = Math.imul(hash, FNV_PRIME);
    }
    return hash >>> 0;
  }

  function hashNumber(hash, value, scale) {
    const rounded = Math.round(value * scale);
    hash ^= rounded & HASH_LIMIT;
    hash = Math.imul(hash, FNV_PRIME);
    return hash >>> 0;
  }

  function hex8(hash) {
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  function nodeId(index) {
    return 'n' + index.toString(36);
  }

  function edgeId(fromIndex, toIndex) {
    return 'e' + fromIndex.toString(36) + '_' + toIndex.toString(36);
  }

  function clamp01(value) {
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
  }

  function percentile(values, q) {
    if (values.length === 0) return 0;
    const sorted = Float64Array.from(values);
    sorted.sort();
    const pos = (sorted.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  function localTerrain(grid, res, x, y) {
    let px = Math.floor(x);
    let py = Math.floor(y);
    if (px < 0) px = 0;
    else if (px >= res) px = res - 1;
    if (py < 0) py = 0;
    else if (py >= res) py = res - 1;
    const xm = px > 0 ? px - 1 : px;
    const xp = px + 1 < res ? px + 1 : px;
    const ym = py > 0 ? py - 1 : py;
    const yp = py + 1 < res ? py + 1 : py;
    const c = grid[py * res + px];
    const l = grid[py * res + xm];
    const r = grid[py * res + xp];
    const u = grid[ym * res + px];
    const d = grid[yp * res + px];
    const gx = (r - l) * 0.5;
    const gy = (d - u) * 0.5;
    return {
      gradient: Math.sqrt(gx * gx + gy * gy),
      concavity: l + r + u + d - 4 * c,
    };
  }

  function assertCore(core) {
    if (!core) throw new Error('hydrology: terrain-core result required');
    if (!core.nodes || !core.height || !core.heightGrid) {
      throw new Error('hydrology: nodes/height/heightGrid missing');
    }
    if (!core.rivers || !core.volumes) {
      throw new Error('hydrology: rivers/volumes missing');
    }
    if (!isFinite(core.res) || core.res <= 0) {
      throw new Error('hydrology: res missing');
    }
  }

  function buildTopology(core) {
    const nodeCount = core.nodes.length;
    const downstream = new Int32Array(nodeCount);
    downstream.fill(-1);
    const upstreamCount = new Int32Array(nodeCount);
    const edgeCount = core.rivers.length;
    const edgeFrom = new Int32Array(edgeCount);
    const edgeTo = new Int32Array(edgeCount);
    for (let e = 0; e < edgeCount; e++) {
      const pair = core.rivers[e];
      const a = pair[0];
      const b = pair[1];
      if (downstream[a] !== -1) {
        throw new Error('hydrology: duplicate downstream for node ' + a);
      }
      downstream[a] = b;
      upstreamCount[b]++;
      edgeFrom[e] = a;
      edgeTo[e] = b;
    }
    const head = new Int32Array(nodeCount);
    head.fill(-1);
    const nextEdge = new Int32Array(edgeCount);
    nextEdge.fill(-1);
    for (let e = 0; e < edgeCount; e++) {
      const b = edgeTo[e];
      nextEdge[e] = head[b];
      head[b] = e;
    }
    return {
      downstream: downstream,
      upstreamCount: upstreamCount,
      head: head,
      nextEdge: nextEdge,
      edgeFrom: edgeFrom,
      edgeTo: edgeTo,
    };
  }

  function topologicalOrder(topology, nodeCount) {
    const downstream = topology.downstream;
    const remaining = Int32Array.from(topology.upstreamCount);
    const queue = new Int32Array(nodeCount);
    let tail = 0;
    let networkCount = 0;
    for (let i = 0; i < nodeCount; i++) {
      const active = downstream[i] !== -1 || remaining[i] > 0;
      if (!active) continue;
      networkCount++;
      if (remaining[i] === 0) queue[tail++] = i;
    }
    let read = 0;
    while (read < tail) {
      const node = queue[read++];
      const out = downstream[node];
      if (out === -1) continue;
      remaining[out]--;
      if (remaining[out] === 0) queue[tail++] = out;
    }
    if (tail !== networkCount) {
      throw new Error('hydrology: drainage cycle detected');
    }
    return { order: queue.slice(0, tail), networkCount: networkCount };
  }

  function makeHydrology(core, options) {
    assertCore(core);
    const opts = Object.assign({}, DEFAULTS, options || {});
    const started = Date.now();
    const nodeCount = core.nodes.length;
    const edgeCount = core.rivers.length;
    const res = core.res;
    const grid = core.heightGrid;
    const heights = core.height;
    const volumes = core.volumes;
    const topo = buildTopology(core);
    const orderResult = topologicalOrder(topo, nodeCount);
    const topoOrder = orderResult.order;
    const networkCount = orderResult.networkCount;
    const downstream = topo.downstream;

    const accumulation = new Float64Array(nodeCount);
    const strahler = new Uint8Array(nodeCount);
    const outletAccumulation = new Float64Array(nodeCount);
    for (let i = 0; i < networkCount; i++) accumulation[topoOrder[i]] = 1;

    for (let o = 0; o < topoOrder.length; o++) {
      const node = topoOrder[o];
      let max = 0;
      let maxCount = 0;
      for (let e = topo.head[node]; e !== -1; e = topo.nextEdge[e]) {
        const value = strahler[topo.edgeFrom[e]] || 1;
        if (value > max) {
          max = value;
          maxCount = 1;
        } else if (value === max) {
          maxCount++;
        }
      }
      strahler[node] = max === 0 ? 1 : (maxCount >= 2 ? max + 1 : max);
      const out = downstream[node];
      if (out !== -1) accumulation[out] += accumulation[node];
    }

    for (let o = topoOrder.length - 1; o >= 0; o--) {
      const node = topoOrder[o];
      const out = downstream[node];
      outletAccumulation[node] = out === -1 ? accumulation[node] : outletAccumulation[out];
    }

    const leafIndices = [];
    for (let o = 0; o < topoOrder.length; o++) {
      const node = topoOrder[o];
      if (topo.head[node] === -1 && downstream[node] !== -1) leafIndices.push(node);
    }

    const concavityAbs = [];
    const gradientValues = [];
    for (let i = 0; i < leafIndices.length; i++) {
      const leaf = leafIndices[i];
      const features = localTerrain(grid, res, core.nodes[leaf].x, core.nodes[leaf].y);
      concavityAbs.push(Math.abs(features.concavity));
      gradientValues.push(features.gradient);
    }
    const concavityScale = percentile(concavityAbs, 0.95) || 1e-6;
    const gradientScale = percentile(gradientValues, 0.95) || 1e-6;

    const sourceFlags = new Uint8Array(nodeCount);
    const sourceScores = new Float64Array(nodeCount);
    sourceScores.fill(-1);
    const sourceIds = [];
    const elevationLow = opts.sourceElevationLow;
    const elevationHigh = opts.sourceElevationHigh;
    const elevationSpan = Math.max(1e-9, elevationHigh - elevationLow);
    for (let i = 0; i < leafIndices.length; i++) {
      const leaf = leafIndices[i];
      const features = localTerrain(grid, res, core.nodes[leaf].x, core.nodes[leaf].y);
      const elevation = clamp01((heights[leaf] - elevationLow) / elevationSpan);
      const concavity = clamp01(0.5 + features.concavity / (2 * concavityScale));
      const moistureProxy = clamp01(1 - features.gradient / (2 * gradientScale));
      const score = moistureProxy * elevation * concavity;
      sourceScores[leaf] = score;
      if (score >= opts.sourceScoreThreshold
        && outletAccumulation[leaf] >= opts.sourceAccumulationMin) {
        sourceFlags[leaf] = 1;
        sourceIds.push(nodeId(leaf));
      }
    }

    let baseWater = Infinity;
    for (let i = 0; i < networkCount; i++) {
      const node = topoOrder[i];
      const value = volumes[node];
      if (value > 0 && value < baseWater) baseWater = value;
    }
    if (!isFinite(baseWater)) baseWater = 1;
    const riverVolumeMin = baseWater * opts.riverVolumeFactor;

    const outEdgeOf = new Int32Array(nodeCount);
    outEdgeOf.fill(-1);
    for (let e = 0; e < edgeCount; e++) outEdgeOf[topo.edgeFrom[e]] = e;

    const riverFlags = new Uint8Array(edgeCount);
    for (let e = 0; e < edgeCount; e++) {
      const from = topo.edgeFrom[e];
      const volume = volumes[from] || 0;
      const order = strahler[from] || 1;
      if (order >= opts.riverOrderMin || volume >= riverVolumeMin) {
        let walk = e;
        while (walk !== -1 && riverFlags[walk] === 0) {
          riverFlags[walk] = 1;
          walk = outEdgeOf[topo.edgeTo[walk]];
        }
      }
    }

    const nodes = [];
    const nodeById = new Map();
    for (let i = 0; i < nodeCount; i++) {
      if (downstream[i] === -1 && topo.upstreamCount[i] === 0) continue;
      const node = {
        id: nodeId(i),
        index: i,
        x: core.nodes[i].x,
        y: core.nodes[i].y,
        height: heights[i],
        kind: downstream[i] === -1 ? 'outlet' : 'channel',
        downstream: downstream[i] === -1 ? null : nodeId(downstream[i]),
        downstreamIndex: downstream[i],
        upstreamCount: topo.upstreamCount[i],
        accumulation: accumulation[i],
        outletAccumulation: outletAccumulation[i],
        strahler: strahler[i],
        source: sourceFlags[i] === 1,
        sourceScore: sourceScores[i],
      };
      nodes.push(node);
      nodeById.set(node.id, node);
    }

    const edges = [];
    const riverNodes = new Set();
    const riverEdgeIds = [];
    const orderHistogram = new Array(10).fill(0);
    let orderMax = 0;
    let volumeMin = Infinity;
    let volumeMax = 0;
    let volumeSum = 0;
    for (let e = 0; e < edgeCount; e++) {
      const from = topo.edgeFrom[e];
      const to = topo.edgeTo[e];
      const order = strahler[from] || 1;
      const volume = volumes[from] || 0;
      const river = riverFlags[e] === 1;
      const edge = {
        id: edgeId(from, to),
        index: e,
        from: nodeId(from),
        to: nodeId(to),
        fromIndex: from,
        toIndex: to,
        volume: volume,
        accumulation: accumulation[from],
        order: order,
        river: river,
      };
      edges.push(edge);
      orderHistogram[Math.min(orderHistogram.length - 1, order)]++;
      if (order > orderMax) orderMax = order;
      if (volume < volumeMin) volumeMin = volume;
      if (volume > volumeMax) volumeMax = volume;
      volumeSum += volume;
      if (river) {
        riverEdgeIds.push(edge.id);
        riverNodes.add(edge.from);
        riverNodes.add(edge.to);
      } else if (riverNodes.has(edge.from) && nodeById.has(edge.to)) {
        riverNodes.add(edge.to);
      }
    }
    if (!isFinite(volumeMin)) volumeMin = 0;

    const riverNodesSorted = [];
    for (const id of riverNodes) riverNodesSorted.push(id);
    riverNodesSorted.sort(function (a, b) {
      return nodeById.get(a).index - nodeById.get(b).index;
    });

    const drainageNet = {
      nodeIds: nodes.map(function (node) { return node.id; }),
      edgeIds: edges.map(function (edge) { return edge.id; }),
      nodes: nodes,
      edges: edges,
    };
    const riverNet = {
      nodeIds: riverNodesSorted,
      edgeIds: riverEdgeIds,
      nodes: riverNodesSorted.map(function (id) { return nodeById.get(id); }),
      edges: edges.filter(function (edge) { return edge.river; }),
    };

    let hydrologyHash = FNV_OFFSET;
    hydrologyHash = hashString(hydrologyHash, String(core.hash));
    hydrologyHash = hashNumber(hydrologyHash, res, 1);
    hydrologyHash = hashNumber(hydrologyHash, networkCount, 1);
    hydrologyHash = hashNumber(hydrologyHash, edgeCount, 1);
    hydrologyHash = hashNumber(hydrologyHash, sourceIds.length, 1);
    hydrologyHash = hashNumber(hydrologyHash, orderMax, 1);
    for (let i = 0; i < orderHistogram.length; i++) {
      hydrologyHash = hashNumber(hydrologyHash, orderHistogram[i], 1);
    }
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      hydrologyHash = hashString(hydrologyHash, node.id);
      hydrologyHash = hashNumber(hydrologyHash, node.strahler, 1);
      hydrologyHash = hashNumber(hydrologyHash, node.source ? 1 : 0, 1);
      hydrologyHash = hashNumber(hydrologyHash, node.accumulation, 1);
    }
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      hydrologyHash = hashString(hydrologyHash, edge.id);
      hydrologyHash = hashNumber(hydrologyHash, edge.order, 1);
      hydrologyHash = hashNumber(hydrologyHash, edge.volume, 1e6);
      hydrologyHash = hashNumber(hydrologyHash, edge.river ? 1 : 0, 1);
    }
    const hydrologyHashHex = hex8(hydrologyHash);

    let outletCount = 0;
    let accumulationMax = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].kind === 'outlet') outletCount++;
      if (nodes[i].accumulation > accumulationMax) {
        accumulationMax = nodes[i].accumulation;
      }
    }
    const leafCount = leafIndices.length;
    const sourceCount = sourceIds.length;

    return {
      res: res,
      hash: core.hash,
      hydrologyHash: hydrologyHashHex,
      drainageNet: drainageNet,
      riverNet: riverNet,
      sources: sourceIds,
      metrics: {
        nodeCount: networkCount,
        edgeCount: edgeCount,
        leafCount: leafCount,
        sourceCount: sourceCount,
        outletCount: outletCount,
        lakeCount: core.lakes ? core.lakes.length : 0,
        orderMax: orderMax,
        orderHistogram: orderHistogram,
        accumulationMax: accumulationMax,
        baseWater: baseWater,
        riverVolumeMin: riverVolumeMin,
        volumeMin: volumeMin,
        volumeMax: volumeMax,
        volumeMean: edgeCount > 0 ? volumeSum / edgeCount : 0,
        riverNodeCount: riverNet.nodeIds.length,
        riverEdgeCount: riverNet.edgeIds.length,
        riverEdgeShare: edgeCount > 0 ? riverNet.edgeIds.length / edgeCount : 0,
        sourceScoreThreshold: opts.sourceScoreThreshold,
        sourceAccumulationMin: opts.sourceAccumulationMin,
        riverOrderMin: opts.riverOrderMin,
        terminalShare: nodes.length > 0 ? 1 : 0,
        buildMs: Date.now() - started,
      },
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    makeHydrology: makeHydrology,
    nodeId: nodeId,
    edgeId: edgeId,
    hashString: hashString,
    hex8: hex8,
  };
});
