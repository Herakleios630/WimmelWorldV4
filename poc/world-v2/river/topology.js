(function (root, factory) {
  const hydro = (typeof module === 'object' && module.exports)
    ? require('../hydrology.js')
    : root.WORLD_V2_HYDRO;
  const api = factory(hydro);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_RIVER_TOPOLOGY = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro) {
  'use strict';

  if (!hydro || typeof hydro.edgeId !== 'function') {
    throw new Error('river/topology: hydrology module required (WORLD_V2_HYDRO)');
  }

  const DEFAULTS = {
    minDistance: 0.6,
    maxRerouteHops: 2,
    maxPruneShare: 0.02,
    nodeRadiusFactor: 3,
  };

  const FNV_PRIME = 0x01000193;
  const CONFLUENCE_SAMPLES = 12;

  function smoothstep01(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
  }

  function dMinAt(distToNode, baseMinDist, nodeRadius) {
    if (nodeRadius <= 0) return baseMinDist;
    return baseMinDist * smoothstep01(distToNode / nodeRadius);
  }

  function sharedNodeId(e1, e2) {
    if (e1.from === e2.from || e1.from === e2.to) return e1.from;
    if (e1.to === e2.from || e1.to === e2.to) return e1.to;
    return null;
  }

  function confluenceConflict(state, p1, p2, sharedId, baseMinDist, nodeRadius) {
    const node = nodeOf(state, sharedId);
    if (!node) return false;
    const s1 = p1.a.id === sharedId ? p1.a : p1.b;
    const t1 = p1.a.id === sharedId ? p1.b : p1.a;
    const s2 = p2.a.id === sharedId ? p2.a : p2.b;
    const t2 = p2.a.id === sharedId ? p2.b : p2.a;
    for (let k = 1; k <= CONFLUENCE_SAMPLES; k++) {
      const f = k / CONFLUENCE_SAMPLES;
      const ax = s1.x + (t1.x - s1.x) * f;
      const ay = s1.y + (t1.y - s1.y) * f;
      const bx = s2.x + (t2.x - s2.x) * f;
      const by = s2.y + (t2.y - s2.y) * f;
      const needA = dMinAt(Math.hypot(ax - node.x, ay - node.y), baseMinDist, nodeRadius);
      const needB = dMinAt(Math.hypot(bx - node.x, by - node.y), baseMinDist, nodeRadius);
      if (pointSegmentDistance(ax, ay, s2.x, s2.y, t2.x, t2.y) + 1e-9 < needA) return true;
      if (pointSegmentDistance(bx, by, s1.x, s1.y, t1.x, t1.y) + 1e-9 < needB) return true;
    }
    return false;
  }

  function hashNumber(hash, value, scale) {
    const rounded = Math.round(value * scale);
    hash ^= rounded & 0xffffffff;
    hash = Math.imul(hash, FNV_PRIME);
    return hash >>> 0;
  }

  function orientation(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }

  function pointSegmentDistance(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    let t = lengthSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lengthSq : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const qx = ax + t * dx;
    const qy = ay + t * dy;
    return Math.hypot(px - qx, py - qy);
  }

  function segmentDistance(a, b, c, d) {
    const d1 = pointSegmentDistance(c.x, c.y, a.x, a.y, b.x, b.y);
    const d2 = pointSegmentDistance(d.x, d.y, a.x, a.y, b.x, b.y);
    const d3 = pointSegmentDistance(a.x, a.y, c.x, c.y, d.x, d.y);
    const d4 = pointSegmentDistance(b.x, b.y, c.x, c.y, d.x, d.y);
    let best = d1;
    if (d2 < best) best = d2;
    if (d3 < best) best = d3;
    if (d4 < best) best = d4;
    return best;
  }

  function bboxGap(a, b, c, d) {
    const ax0 = Math.min(a.x, b.x);
    const ax1 = Math.max(a.x, b.x);
    const ay0 = Math.min(a.y, b.y);
    const ay1 = Math.max(a.y, b.y);
    const cx0 = Math.min(c.x, d.x);
    const cx1 = Math.max(c.x, d.x);
    const cy0 = Math.min(c.y, d.y);
    const cy1 = Math.max(c.y, d.y);
    let dx = cx0 > ax1 ? cx0 - ax1 : (ax0 > cx1 ? ax0 - cx1 : 0);
    let dy = cy0 > ay1 ? cy0 - ay1 : (ay0 > cy1 ? ay0 - cy1 : 0);
    if (dx === 0 && dy === 0) return 0;
    return Math.hypot(dx, dy);
  }

  function makeState(net) {
    if (!net || !Array.isArray(net.nodes) || !Array.isArray(net.edges)) {
      throw new Error('river/topology: network result required');
    }
    const nodeById = new Map();
    for (let i = 0; i < net.nodes.length; i++) nodeById.set(net.nodes[i].id, net.nodes[i]);
    const originalOutletIds = new Set();
    for (let i = 0; i < net.nodes.length; i++) {
      if (net.nodes[i].kind === 'outlet') originalOutletIds.add(net.nodes[i].id);
    }
    const edges = net.edges.map(function (edge) {
      return {
        id: edge.id,
        from: edge.from,
        to: edge.to,
        fromIndex: edge.fromIndex,
        toIndex: edge.toIndex,
        order: edge.order,
        volume: edge.volume,
        perennial: edge.perennial,
      };
    });
    const outById = new Map();
    const inById = new Map();
    function noteIn(edge) {
      let list = inById.get(edge.to);
      if (!list) {
        list = [];
        inById.set(edge.to, list);
      }
      list.push(edge);
    }
    for (let i = 0; i < edges.length; i++) {
      outById.set(edges[i].from, edges[i]);
      noteIn(edges[i]);
    }
    return {
      nodeById: nodeById,
      originalOutletIds: originalOutletIds,
      edges: edges,
      outById: outById,
      inById: inById,
      noteIn: noteIn,
    };
  }

  function addEdge(state, edge) {
    state.edges.push(edge);
    state.outById.set(edge.from, edge);
    state.noteIn(edge);
  }

  function removeEdge(state, edge) {
    const index = state.edges.indexOf(edge);
    if (index === -1) return false;
    state.edges.splice(index, 1);
    if (state.outById.get(edge.from) === edge) state.outById.delete(edge.from);
    const list = state.inById.get(edge.to);
    if (list) {
      const at = list.indexOf(edge);
      if (at !== -1) list.splice(at, 1);
      if (list.length === 0) state.inById.delete(edge.to);
    }
    return true;
  }

  function nodeOf(state, id) {
    return state.nodeById.get(id);
  }

  function sharesNode(e1, e2) {
    return e1.from === e2.from || e1.from === e2.to
      || e1.to === e2.from || e1.to === e2.to;
  }

  function properCrossing(a, b, c, d) {
    const o1 = orientation(a.x, a.y, b.x, b.y, c.x, c.y);
    const o2 = orientation(a.x, a.y, b.x, b.y, d.x, d.y);
    const o3 = orientation(c.x, c.y, d.x, d.y, a.x, a.y);
    const o4 = orientation(c.x, c.y, d.x, d.y, b.x, b.y);
    return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0))
      && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
  }

  function scan(state, minDistance, nodeRadius) {
    const edges = state.edges;
    const count = edges.length;
    const points = edges.map(function (edge) {
      const a = nodeOf(state, edge.from);
      const b = nodeOf(state, edge.to);
      return { a: a, b: b };
    });
    let maxChord = 0;
    for (let i = 0; i < count; i++) {
      const p = points[i];
      const chord = Math.hypot(p.a.x - p.b.x, p.a.y - p.b.y);
      if (chord > maxChord) maxChord = chord;
    }
    const cell = Math.max(1e-6, maxChord + minDistance);
    const grid = new Map();
    for (let i = 0; i < count; i++) {
      const p = points[i];
      const x0 = Math.floor((Math.min(p.a.x, p.b.x) - minDistance) / cell);
      const x1 = Math.floor((Math.max(p.a.x, p.b.x) + minDistance) / cell);
      const y0 = Math.floor((Math.min(p.a.y, p.b.y) - minDistance) / cell);
      const y1 = Math.floor((Math.max(p.a.y, p.b.y) + minDistance) / cell);
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          const key = x + ',' + y;
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(i);
        }
      }
    }
    const seen = new Set();
    const conflicts = [];
    let crossings = 0;
    let minDist = Infinity;
    let confluenceChecked = 0;
    let confluenceConflicts = 0;
    for (const bucket of grid.values()) {
      for (let i = 0; i < bucket.length; i++) {
        for (let j = i + 1; j < bucket.length; j++) {
          const a = bucket[i];
          const b = bucket[j];
          const key = a < b ? a * count + b : b * count + a;
          if (seen.has(key)) continue;
          seen.add(key);
          const e1 = edges[a];
          const e2 = edges[b];
          const p1 = points[a];
          const p2 = points[b];
          const shared = sharedNodeId(e1, e2);
          if (shared !== null) {
            confluenceChecked++;
            if (confluenceConflict(state, p1, p2, shared, minDistance, nodeRadius)) {
              confluenceConflicts++;
              conflicts.push({ i: a, j: b });
            }
            continue;
          }
          if (bboxGap(p1.a, p1.b, p2.a, p2.b) >= minDistance) continue;
          const crossing = properCrossing(p1.a, p1.b, p2.a, p2.b);
          const distance = segmentDistance(p1.a, p1.b, p2.a, p2.b);
          if (distance < minDist) minDist = distance;
          if (crossing) crossings++;
          if (crossing || distance < minDistance) conflicts.push({ i: a, j: b });
        }
      }
    }
    conflicts.sort(function (p, q) {
      return p.i - q.i || p.j - q.j;
    });
    return {
      conflicts: conflicts,
      crossings: crossings,
      minDistance: isFinite(minDist) ? minDist : Infinity,
      confluenceChecked: confluenceChecked,
      confluenceConflicts: confluenceConflicts,
    };
  }

  function preferred(a, b) {
    if (a.order !== b.order) return a.order > b.order;
    if (a.volume !== b.volume) return a.volume > b.volume;
    if (a.fromIndex !== b.fromIndex) return a.fromIndex < b.fromIndex;
    return a.id < b.id;
  }

  function upstreamContains(state, startId, targetId) {
    const seen = new Set();
    const stack = [startId];
    while (stack.length > 0) {
      const id = stack.pop();
      if (id === targetId) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      const incoming = state.inById.get(id);
      if (incoming) {
        for (let i = 0; i < incoming.length; i++) stack.push(incoming[i].from);
      }
    }
    return false;
  }

  function edgeConflicts(state, edge, minDistance) {
    const a = nodeOf(state, edge.from);
    const b = nodeOf(state, edge.to);
    let count = 0;
    for (let i = 0; i < state.edges.length; i++) {
      const other = state.edges[i];
      if (other === edge) continue;
      const c = nodeOf(state, other.from);
      const d = nodeOf(state, other.to);
      if (sharedNodeId(edge, other) !== null) continue;
      if (bboxGap(a, b, c, d) >= minDistance) continue;
      if (properCrossing(a, b, c, d)
        || segmentDistance(a, b, c, d) < minDistance) count++;
    }
    return count;
  }

  function tryMerge(state, victim) {
    if (state.originalOutletIds.has(victim.to)) return false;
    const incoming = state.inById.get(victim.from);
    if (incoming && incoming.length > 0) return false;
    removeEdge(state, victim);
    state.nodeById.delete(victim.from);
    return true;
  }

  function rerouteCandidates(state, victim) {
    const nodeId = victim.to;
    const incoming = state.inById.get(nodeId);
    if (!incoming || incoming.length < 2) return [];
    const skip = state.outById.get(nodeId);
    const candidates = [];
    for (let i = 0; i < incoming.length; i++) {
      const edge = incoming[i];
      if (edge === victim) continue;
      if (edge.from === victim.from) continue;
      if (skip && edge.from === skip.to) continue;
      const candidate = nodeOf(state, edge.from);
      if (candidate) candidates.push(candidate);
    }
    candidates.sort(function (p, q) { return p.index - q.index; });
    return candidates;
  }

  function tryReroute(state, victim, maxHops, minDistance, log) {
    const candidates = rerouteCandidates(state, victim);
    for (let c = 0; c < candidates.length; c++) {
      const candidate = candidates[c];
      if (upstreamContains(state, victim.from, candidate.id)) continue;
      const rerouted = {
        id: hydro.edgeId(victim.fromIndex, candidate.index),
        from: victim.from,
        to: candidate.id,
        fromIndex: victim.fromIndex,
        toIndex: candidate.index,
        order: victim.order,
        volume: victim.volume,
        perennial: victim.perennial,
      };
      removeEdge(state, victim);
      addEdge(state, rerouted);
      if (edgeConflicts(state, rerouted, minDistance) === 0) {
        if (log) {
          log.push({ node: victim.to, from: victim.from, to: candidate.id, toIndex: candidate.index });
        }
        return true;
      }
      removeEdge(state, rerouted);
      addEdge(state, victim);
    }
    return false;
  }

  function pruneOrphans(state) {
    const remove = new Set();
    const stack = [];
    for (const id of state.nodeById.keys()) {
      if (!state.outById.has(id) && !state.originalOutletIds.has(id)) stack.push(id);
    }
    while (stack.length > 0) {
      const id = stack.pop();
      if (remove.has(id)) continue;
      remove.add(id);
      const incoming = state.inById.get(id);
      if (incoming) {
        for (let i = 0; i < incoming.length; i++) stack.push(incoming[i].from);
      }
    }
    return remove;
  }

  function tryPrune(state, victim, maxPruneShare) {
    if (state.originalOutletIds.has(victim.to)) return null;
    removeEdge(state, victim);
    const remove = pruneOrphans(state);
    const share = remove.size / Math.max(1, state.nodeById.size);
    if (share > maxPruneShare) {
      addEdge(state, victim);
      return null;
    }
    const removedEdges = [];
    for (let i = 0; i < state.edges.length; i++) {
      const edge = state.edges[i];
      if (remove.has(edge.from) || remove.has(edge.to)) removedEdges.push(edge);
    }
    let volume = victim.volume;
    for (let i = 0; i < removedEdges.length; i++) {
      volume += removedEdges[i].volume;
      removeEdge(state, removedEdges[i]);
    }
    for (const id of remove) state.nodeById.delete(id);
    return volume;
  }

  function makeRiverTopology(net, options) {
    const opts = Object.assign({}, DEFAULTS, options || {});
    const nodeRadius = opts.nodeRadiusFactor * opts.minDistance;
    const state = makeState(net);
    const before = scan(state, opts.minDistance, nodeRadius);
    let mergeCount = 0;
    let rerouteCount = 0;
    let pruneCount = 0;
    let removedVolume = 0;
    let unresolved = 0;
    const reroutes = [];

    const limit = state.edges.length * 2 + 32;
    let guard = 0;
    while (guard++ < limit) {
      const current = scan(state, opts.minDistance, nodeRadius);
      if (current.conflicts.length === 0) break;
      const pair = current.conflicts[0];
      const a = state.edges[pair.i];
      const b = state.edges[pair.j];
      const victim = preferred(a, b) ? b : a;
      const keeper = victim === a ? b : a;
      const volume = victim.volume;
      let resolved = false;
      if (tryMerge(state, victim)) {
        mergeCount++;
        removedVolume += volume;
        resolved = true;
      } else if (tryReroute(state, victim, opts.maxRerouteHops, opts.minDistance, reroutes)) {
        rerouteCount++;
        resolved = true;
      } else if (tryMerge(state, keeper)) {
        mergeCount++;
        removedVolume += keeper.volume;
        resolved = true;
      } else if (tryReroute(state, keeper, opts.maxRerouteHops, opts.minDistance, reroutes)) {
        rerouteCount++;
        resolved = true;
      } else {
        const prunedVolume = tryPrune(state, victim, opts.maxPruneShare);
        if (prunedVolume !== null) {
          pruneCount++;
          removedVolume += prunedVolume;
          resolved = true;
        }
      }
      if (!resolved) {
        unresolved++;
        break;
      }
    }

    const after = scan(state, opts.minDistance, nodeRadius);
    const nodes = [];
    for (const node of state.nodeById.values()) {
      const out = state.outById.get(node.id);
      const incoming = state.inById.get(node.id);
      const isOutlet = state.originalOutletIds.has(node.id);
      if (!out && !isOutlet && (!incoming || incoming.length === 0)) continue;
      nodes.push({
        id: node.id,
        index: node.index,
        x: node.x,
        y: node.y,
        height: node.height,
        order: node.order,
        volume: node.volume,
        perennial: node.perennial,
        kind: isOutlet ? 'outlet' : 'channel',
        downstream: out ? out.to : null,
        downstreamIndex: out ? out.toIndex : -1,
        upstreamCount: incoming ? incoming.length : 0,
      });
    }
    nodes.sort(function (p, q) { return p.index - q.index; });
    const edges = state.edges.slice().sort(function (p, q) {
      return p.fromIndex - q.fromIndex || p.toIndex - q.toIndex;
    });

    let edgeVolumeSumIn = 0;
    let edgeVolumeSumOut = 0;
    let outletVolumeIn = 0;
    let outletVolumeOut = 0;
    for (let i = 0; i < net.edges.length; i++) edgeVolumeSumIn += net.edges[i].volume;
    for (let i = 0; i < net.nodes.length; i++) {
      if (net.nodes[i].kind === 'outlet') outletVolumeIn += net.nodes[i].volume;
    }
    for (let i = 0; i < edges.length; i++) edgeVolumeSumOut += edges[i].volume;
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].kind === 'outlet') outletVolumeOut += nodes[i].volume;
    }

    let topologyHash = hydro.hashString(0x811c9dc5, String(net.networkHash));
    topologyHash = hashNumber(topologyHash, net.res || 0, 1);
    topologyHash = hashNumber(topologyHash, nodes.length, 1);
    topologyHash = hashNumber(topologyHash, edges.length, 1);
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      topologyHash = hydro.hashString(topologyHash, node.id);
      topologyHash = hashNumber(topologyHash, node.order, 1);
      topologyHash = hashNumber(topologyHash, node.volume, 1e6);
      topologyHash = hashNumber(topologyHash, node.perennial ? 1 : 0, 1);
      topologyHash = hashNumber(topologyHash, node.downstreamIndex, 1);
    }
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      topologyHash = hydro.hashString(topologyHash, edge.id);
      topologyHash = hashNumber(topologyHash, edge.order, 1);
      topologyHash = hashNumber(topologyHash, edge.volume, 1e6);
      topologyHash = hashNumber(topologyHash, edge.perennial ? 1 : 0, 1);
      topologyHash = hashNumber(topologyHash, edge.toIndex, 1);
    }

    return {
      res: net.res,
      hash: net.networkHash,
      topologyHash: hydro.hex8(topologyHash),
      nodeIds: nodes.map(function (node) { return node.id; }),
      edgeIds: edges.map(function (edge) { return edge.id; }),
      nodes: nodes,
      edges: edges,
      metrics: {
        minDistance: opts.minDistance,
        nodeRadiusFactor: opts.nodeRadiusFactor,
        nodeRadius: nodeRadius,
        maxRerouteHops: opts.maxRerouteHops,
        maxPruneShare: opts.maxPruneShare,
        conflictsBefore: before.conflicts.length,
        crossingsBefore: before.crossings,
        minDistanceBefore: before.minDistance,
        confluenceCheckedBefore: before.confluenceChecked,
        confluenceConflictsBefore: before.confluenceConflicts,
        conflictsAfter: after.conflicts.length,
        crossingsAfter: after.crossings,
        minDistanceAfter: after.minDistance,
        confluenceCheckedAfter: after.confluenceChecked,
        confluenceConflictsAfter: after.confluenceConflicts,
        mergeCount: mergeCount,
        rerouteCount: rerouteCount,
        pruneCount: pruneCount,
        rerouteDetails: reroutes,
        unresolved: unresolved,
        nodeCount: nodes.length,
        edgeCount: edges.length,
        edgeVolumeSumIn: edgeVolumeSumIn,
        edgeVolumeSumOut: edgeVolumeSumOut,
        removedVolume: removedVolume,
        outletVolumeIn: outletVolumeIn,
        outletVolumeOut: outletVolumeOut,
      },
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    makeRiverTopology: makeRiverTopology,
    segmentDistance: segmentDistance,
  };
});

