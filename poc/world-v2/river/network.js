(function (root, factory) {
  const hydro = (typeof module === 'object' && module.exports)
    ? require('../hydrology.js')
    : root.WORLD_V2_HYDRO;
  const api = factory(hydro);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_RIVER_NETWORK = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro) {
  'use strict';

  if (!hydro || typeof hydro.nodeId !== 'function') {
    throw new Error('river/network: hydrology module required (WORLD_V2_HYDRO)');
  }

  const DEFAULTS = {
    riverOrderMin: 3,
    riverVolumeFactor: 8.0,
  };

  const FNV_PRIME = 0x01000193;

  function hashNumber(hash, value, scale) {
    const rounded = Math.round(value * scale);
    hash ^= rounded & 0xffffffff;
    hash = Math.imul(hash, FNV_PRIME);
    return hash >>> 0;
  }

  function assertHydrology(input) {
    if (!input || !input.drainageNet) {
      throw new Error('river/network: hydrology result required');
    }
    if (!Array.isArray(input.drainageNet.nodes) || !Array.isArray(input.drainageNet.edges)) {
      throw new Error('river/network: drainageNet nodes/edges missing');
    }
    if (!isFinite(input.res) || input.res <= 0) {
      throw new Error('river/network: res missing');
    }
  }

  function positiveBaseWater(hydrology, edges) {
    if (hydrology.metrics && hydrology.metrics.baseWater > 0) {
      return hydrology.metrics.baseWater;
    }
    let base = Infinity;
    for (let i = 0; i < edges.length; i++) {
      const v = edges[i].volume;
      if (v > 0 && v < base) base = v;
    }
    return isFinite(base) ? base : 1;
  }

  function makeRiverNetwork(hydrology, options) {
    assertHydrology(hydrology);
    const opts = Object.assign({}, DEFAULTS, options || {});
    const started = Date.now();
    const drainage = hydrology.drainageNet;
    const nodesIn = drainage.nodes;
    const edgesIn = drainage.edges;
    const baseWater = positiveBaseWater(hydrology, edgesIn);
    const riverVolumeMin = baseWater * opts.riverVolumeFactor;

    const outEdgeByFrom = new Map();
    for (let i = 0; i < edgesIn.length; i++) {
      const edge = edgesIn[i];
      if (outEdgeByFrom.has(edge.fromIndex)) {
        throw new Error('river/network: duplicate downstream for ' + edge.fromIndex);
      }
      outEdgeByFrom.set(edge.fromIndex, edge);
    }

    const selected = new Set();
    for (let i = 0; i < edgesIn.length; i++) {
      const edge = edgesIn[i];
      if (edge.order < opts.riverOrderMin && edge.volume < riverVolumeMin) continue;
      let walk = edge;
      while (walk && !selected.has(walk.id)) {
        selected.add(walk.id);
        walk = outEdgeByFrom.get(walk.toIndex);
      }
    }

    const retainedEdges = [];
    const retainedEdgeByFromIndex = new Map();
    for (let i = 0; i < edgesIn.length; i++) {
      const edge = edgesIn[i];
      if (!selected.has(edge.id)) continue;
      retainedEdges.push(edge);
      retainedEdgeByFromIndex.set(edge.fromIndex, edge);
    }

    const nodeById = new Map();
    for (let i = 0; i < nodesIn.length; i++) {
      const node = nodesIn[i];
      nodeById.set(node.id, node);
    }
    const outgoingVolume = new Map();
    const incomingMaxVolume = new Map();
    const upstreamCount = new Map();
    const retainedNodeIds = new Set();
    for (let i = 0; i < retainedEdges.length; i++) {
      const edge = retainedEdges[i];
      outgoingVolume.set(edge.fromIndex, edge.volume);
      const previous = incomingMaxVolume.get(edge.toIndex);
      incomingMaxVolume.set(edge.toIndex,
        previous === undefined || edge.volume > previous ? edge.volume : previous);
      upstreamCount.set(edge.toIndex, (upstreamCount.get(edge.toIndex) || 0) + 1);
      retainedNodeIds.add(edge.from);
      retainedNodeIds.add(edge.to);
    }

    const fullSourceUpstream = new Map();
    const fullRemaining = new Map();
    const fullQueue = [];
    for (let i = 0; i < nodesIn.length; i++) {
      const node = nodesIn[i];
      fullSourceUpstream.set(node.id, node.source === true);
      fullRemaining.set(node.id, node.upstreamCount);
      if (node.upstreamCount === 0) fullQueue.push(node);
    }
    let fullRead = 0;
    while (fullRead < fullQueue.length) {
      const node = fullQueue[fullRead++];
      if (node.downstreamIndex === -1) continue;
      const parent = nodeById.get(hydro.nodeId(node.downstreamIndex));
      if (!parent) continue;
      if (fullSourceUpstream.get(node.id)) fullSourceUpstream.set(parent.id, true);
      const left = fullRemaining.get(parent.id) - 1;
      fullRemaining.set(parent.id, left);
      if (left === 0) fullQueue.push(parent);
    }

    const sourceSet = new Set(hydrology.sources || []);
    const nodes = [];
    for (let i = 0; i < nodesIn.length; i++) {
      const node = nodesIn[i];
      if (!retainedNodeIds.has(node.id)) continue;
      const out = retainedEdgeByFromIndex.get(node.index);
      const downstream = out ? out.to : null;
      nodes.push({
        id: node.id,
        index: node.index,
        x: node.x,
        y: node.y,
        height: node.height,
        order: node.strahler,
        volume: outgoingVolume.has(node.index)
          ? outgoingVolume.get(node.index)
          : (incomingMaxVolume.get(node.index) || 0),
        perennial: fullSourceUpstream.get(node.id) === true,
        kind: out ? 'channel' : 'outlet',
        downstream: downstream,
        downstreamIndex: out ? out.toIndex : -1,
        upstreamCount: upstreamCount.get(node.index) || 0,
      });
    }

    const nodeByIndex = new Map();
    for (let i = 0; i < nodes.length; i++) nodeByIndex.set(nodes[i].index, nodes[i]);

    const remaining = new Map();
    const leafQueue = [];
    for (let i = 0; i < nodes.length; i++) {
      remaining.set(nodes[i].index, nodes[i].upstreamCount);
      if (nodes[i].upstreamCount === 0) leafQueue.push(nodes[i]);
    }
    const leafCount = leafQueue.length;
    let read = 0;
    while (read < leafQueue.length) {
      const node = leafQueue[read++];
      if (node.downstreamIndex === -1) continue;
      const parent = nodeByIndex.get(node.downstreamIndex);
      if (!parent) continue;
      if (node.perennial) parent.perennial = true;
      const left = remaining.get(parent.index) - 1;
      remaining.set(parent.index, left);
      if (left === 0) leafQueue.push(parent);
    }

    const edges = [];
    for (let i = 0; i < retainedEdges.length; i++) {
      const edge = retainedEdges[i];
      const from = nodeByIndex.get(edge.fromIndex);
      edges.push({
        id: edge.id,
        index: edge.index,
        from: edge.from,
        to: edge.to,
        fromIndex: edge.fromIndex,
        toIndex: edge.toIndex,
        order: edge.order,
        volume: edge.volume,
        perennial: from.perennial,
      });
    }

    let volumeSum = 0;
    let perennialNodeCount = 0;
    let perennialEdgeCount = 0;
    let outletCount = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].perennial) perennialNodeCount++;
      if (nodes[i].kind === 'outlet') outletCount++;
    }
    for (let i = 0; i < edges.length; i++) {
      volumeSum += edges[i].volume;
      if (edges[i].perennial) perennialEdgeCount++;
    }

    let networkHash = hydro.hashString(0x811c9dc5, String(hydrology.hash));
    networkHash = hashNumber(networkHash, hydrology.res, 1);
    networkHash = hashNumber(networkHash, nodes.length, 1);
    networkHash = hashNumber(networkHash, edges.length, 1);
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      networkHash = hydro.hashString(networkHash, node.id);
      networkHash = hashNumber(networkHash, node.order, 1);
      networkHash = hashNumber(networkHash, node.volume, 1e6);
      networkHash = hashNumber(networkHash, node.perennial ? 1 : 0, 1);
      networkHash = hashNumber(networkHash, node.downstreamIndex, 1);
    }
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      networkHash = hydro.hashString(networkHash, edge.id);
      networkHash = hashNumber(networkHash, edge.order, 1);
      networkHash = hashNumber(networkHash, edge.volume, 1e6);
      networkHash = hashNumber(networkHash, edge.perennial ? 1 : 0, 1);
    }

    return {
      res: hydrology.res,
      hash: hydrology.hash,
      networkHash: hydro.hex8(networkHash),
      nodeIds: nodes.map(function (node) { return node.id; }),
      edgeIds: edges.map(function (edge) { return edge.id; }),
      nodes: nodes,
      edges: edges,
      sources: nodes.filter(function (node) { return sourceSet.has(node.id); })
        .map(function (node) { return node.id; }),
      metrics: {
        drainageNodeCount: nodesIn.length,
        drainageEdgeCount: edgesIn.length,
        nodeCount: nodes.length,
        edgeCount: edges.length,
        edgeShare: edgesIn.length > 0 ? edges.length / edgesIn.length : 0,
        sourceCount: nodes.filter(function (node) { return node.upstreamCount === 0; }).length,
        hydrologySourceCount: (hydrology.sources || []).length,
        leafCount: leafCount,
        outletCount: outletCount,
        perennialNodeCount: perennialNodeCount,
        perennialEdgeCount: perennialEdgeCount,
        volumeSum: volumeSum,
        baseWater: baseWater,
        riverVolumeMin: riverVolumeMin,
        riverOrderMin: opts.riverOrderMin,
        riverVolumeFactor: opts.riverVolumeFactor,
        buildMs: Date.now() - started,
      },
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    makeRiverNetwork: makeRiverNetwork,
    nodeId: hydro.nodeId,
    edgeId: hydro.edgeId,
    hashString: hydro.hashString,
    hex8: hydro.hex8,
  };
});


