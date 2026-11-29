(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_RIVER_TOPO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Chord-level topology cleanup. Runs on the node/edge graph before any
  // meander geometry is written. It never changes node positions, volumes,
  // heights, display or carve data; it only rewires edges and moves edge
  // flow between edges when a merge is unavoidable.

  const DEFAULT_MIN_DISTANCE = 1.2;
  const DEFAULT_MAX_PASSES = 6;
  const MAX_REROUTE_SKIP = 2;
  const EPS = 1e-9;

  function pointSegmentDistance(px, py, ax, ay, bx, by) {
    const vx = bx - ax;
    const vy = by - ay;
    const len = vx * vx + vy * vy;
    let t = len > 0 ? ((px - ax) * vx + (py - ay) * vy) / len : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const qx = ax + vx * t;
    const qy = ay + vy * t;
    return Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
  }

  function segmentOrientation(ax, ay, bx, by, cx, cy) {
    const value = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    return value > 0 ? 1 : (value < 0 ? -1 : 0);
  }

  function pointOnSegment(ax, ay, bx, by, px, py) {
    return px >= Math.min(ax, bx) && px <= Math.max(ax, bx)
      && py >= Math.min(ay, by) && py <= Math.max(ay, by);
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const o1 = segmentOrientation(ax, ay, bx, by, cx, cy);
    const o2 = segmentOrientation(ax, ay, bx, by, dx, dy);
    const o3 = segmentOrientation(cx, cy, dx, dy, ax, ay);
    const o4 = segmentOrientation(cx, cy, dx, dy, bx, by);
    if (o1 !== o2 && o3 !== o4) return true;
    if (o1 === 0 && pointOnSegment(ax, ay, bx, by, cx, cy)) return true;
    if (o2 === 0 && pointOnSegment(ax, ay, bx, by, dx, dy)) return true;
    if (o3 === 0 && pointOnSegment(cx, cy, dx, dy, ax, ay)) return true;
    if (o4 === 0 && pointOnSegment(cx, cy, dx, dy, bx, by)) return true;
    return false;
  }

  function segmentDistance(ax, ay, bx, by, cx, cy, dx, dy) {
    if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
    let best = pointSegmentDistance(ax, ay, cx, cy, dx, dy);
    let d = pointSegmentDistance(bx, by, cx, cy, dx, dy);
    if (d < best) best = d;
    d = pointSegmentDistance(cx, cy, ax, ay, bx, by);
    if (d < best) best = d;
    d = pointSegmentDistance(dx, dy, ax, ay, bx, by);
    if (d < best) best = d;
    return best;
  }

  function makeGrid(nodes, edges, active, cell) {
    const buckets = new Map();
    function insert(e) {
      const edge = edges[e];
      if (!edge) return;
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      const cx0 = Math.floor(x0 / cell);
      const cx1 = Math.floor(x1 / cell);
      const cy0 = Math.floor(y0 / cell);
      const cy1 = Math.floor(y1 / cell);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const key = cx + ',' + cy;
          let list = buckets.get(key);
          if (!list) {
            list = [];
            buckets.set(key, list);
          }
          list.push(e);
        }
      }
    }
    for (let e = 0; e < edges.length; e++) {
      if (active[e]) insert(e);
    }
    return { buckets: buckets, cell: cell, insert: insert };
  }

  function eachNearby(grid, nodes, edges, e, reach, visit) {
    const edge = edges[e];
    if (!edge) return;
    const a = nodes[edge[0]];
    const b = nodes[edge[1]];
    const cell = grid.cell;
    const cx0 = Math.floor((Math.min(a.x, b.x) - reach) / cell);
    const cx1 = Math.floor((Math.max(a.x, b.x) + reach) / cell);
    const cy0 = Math.floor((Math.min(a.y, b.y) - reach) / cell);
    const cy1 = Math.floor((Math.max(a.y, b.y) + reach) / cell);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const list = grid.buckets.get(cx + ',' + cy);
        if (!list) continue;
        for (let n = 0; n < list.length; n++) visit(list[n]);
      }
    }
  }

  function sharesNode(edges, e, j) {
    const x = edges[e];
    const y = edges[j];
    return x[0] === y[0] || x[0] === y[1] || x[1] === y[0] || x[1] === y[1];
  }

  function edgeDistance(nodes, edges, e, j) {
    const x = edges[e];
    const y = edges[j];
    const a = nodes[x[0]];
    const b = nodes[x[1]];
    const c = nodes[y[0]];
    const d = nodes[y[1]];
    return segmentDistance(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
  }

  function detectActive(nodes, edges, active, minDistance) {
    const cell = Math.max(2, minDistance * 2);
    const grid = makeGrid(nodes, edges, active, cell);
    const seen = new Int32Array(edges.length);
    seen.fill(-1);
    const pairs = [];
    let crossings = 0;
    let proximity = 0;
    let minDistanceObserved = Infinity;
    let measured = 0;
    for (let e = 0; e < edges.length; e++) {
      if (!active[e] || !edges[e]) continue;
      eachNearby(grid, nodes, edges, e, minDistance, function (j) {
        if (j <= e || seen[j] === e || !active[j] || !edges[j]) return;
        seen[j] = e;
        if (sharesNode(edges, e, j)) return;
        const dist = edgeDistance(nodes, edges, e, j);
        measured++;
        if (dist < minDistanceObserved) minDistanceObserved = dist;
        if (dist <= EPS) {
          crossings++;
          pairs.push({ e: e, j: j, dist: dist, crossing: true });
        } else if (dist < minDistance - EPS) {
          proximity++;
          pairs.push({ e: e, j: j, dist: dist, crossing: false });
        }
      });
    }
    return {
      minDistance: minDistance,
      crossings: crossings,
      proximity: proximity,
      pairs: pairs,
      measured: measured,
      minDistanceObserved: measured > 0 ? minDistanceObserved : minDistance,
    };
  }

  function detectConflicts(nodes, rivers, options) {
    const opts = options || {};
    const minDistance = opts.minDistance != null ? opts.minDistance : DEFAULT_MIN_DISTANCE;
    const active = new Uint8Array(rivers.length);
    active.fill(1);
    const result = detectActive(nodes, rivers, active, minDistance);
    const pairs = result.pairs;
    return {
      minDistance: minDistance,
      crossings: result.crossings,
      proximity: result.proximity,
      pairs: pairs,
      measured: result.measured,
      minDistanceObserved: result.minDistanceObserved,
    };
  }

  function edgeConflictStats(nodes, edges, active, grid, e, minDistance) {
    let crossings = 0;
    let proximity = 0;
    const seen = new Set();
    eachNearby(grid, nodes, edges, e, minDistance, function (j) {
      if (j === e || seen.has(j) || !active[j] || !edges[j]) return;
      seen.add(j);
      if (sharesNode(edges, e, j)) return;
      const dist = edgeDistance(nodes, edges, e, j);
      if (dist <= EPS) crossings++;
      else if (dist < minDistance - EPS) proximity++;
    });
    return { crossings: crossings, proximity: proximity, total: crossings * 1000000 + proximity };
  }

  function hashTopology(edges, active, flow, minDistance) {
    let h = 0x811c9dc5 >>> 0;
    h = Math.imul(h ^ (Math.round(minDistance * 1000) >>> 0), 0x01000193) >>> 0;
    for (let e = 0; e < edges.length; e++) {
      if (!active[e]) continue;
      const edge = edges[e];
      h = Math.imul(h ^ ((edge[0] + 1) >>> 0), 0x01000193) >>> 0;
      h = Math.imul(h ^ ((edge[1] + 1) >>> 0), 0x01000193) >>> 0;
      h = Math.imul(h ^ (Math.round(flow[e] * 1000) >>> 0), 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  function resolveTopology(input) {
    const nodes = input.nodes;
    const sourceRivers = input.rivers || [];
    const volumes = input.volumes || [];
    const minDistance = input.minDistance != null ? input.minDistance : DEFAULT_MIN_DISTANCE;
    const maxPasses = input.maxPasses != null ? input.maxPasses : DEFAULT_MAX_PASSES;
    const sourceOrder = input.order || input.riverOrder || null;
    const edgeCount = sourceRivers.length;

    const edges = new Array(edgeCount);
    const active = new Uint8Array(edgeCount);
    active.fill(1);
    const flow = new Float64Array(edgeCount);
    const rank = new Uint8Array(edgeCount);
    const outEdge = new Int32Array(nodes.length);
    outEdge.fill(-1);
    const inCount = new Int32Array(nodes.length);
    for (let e = 0; e < edgeCount; e++) {
      const a = sourceRivers[e][0];
      const b = sourceRivers[e][1];
      edges[e] = [a, b];
      outEdge[a] = e;
      inCount[b]++;
      const va = volumes[a] || 0;
      const vb = volumes[b] || 0;
      flow[e] = va > vb ? va : vb;
      rank[e] = sourceOrder ? (sourceOrder[e] || 0) : 0;
    }

    let volumeSumBefore = 0;
    for (let e = 0; e < edgeCount; e++) volumeSumBefore += flow[e];

    function downstreamNodeOf(node) {
      const e = outEdge[node];
      if (e < 0 || !active[e] || !edges[e] || edges[e][0] !== node) return -1;
      return edges[e][1];
    }

    function betterThan(e, j) {
      if (rank[e] !== rank[j]) return rank[e] > rank[j];
      if (flow[e] !== flow[j]) return flow[e] > flow[j];
      return e < j;
    }

    function reachesDownstream(from, target) {
      let d = from;
      let guard = 0;
      while (d >= 0 && guard <= nodes.length) {
        if (d === target) return true;
        d = downstreamNodeOf(d);
        guard++;
      }
      return false;
    }

    function rerouteTargets(b, winner, a) {
      const targets = [];
      let d = b;
      for (let s = 0; s < MAX_REROUTE_SKIP; s++) {
        d = downstreamNodeOf(d);
        if (d < 0) break;
        targets.push(d);
      }
      const we = edges[winner];
      if (we) {
        targets.push(we[0]);
        targets.push(we[1]);
      }
      const seen = new Set();
      const out = [];
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (t < 0 || t === a || t === b || seen.has(t)) continue;
        seen.add(t);
        if (reachesDownstream(t, a)) continue;
        out.push(t);
      }
      return out;
    }

    const cell = Math.max(2, minDistance * 2);
    const grid = makeGrid(nodes, edges, active, cell);
    const affected = [];
    let rerouteCount = 0;
    let mergeCount = 0;
    let passCount = 0;
    const conflictsBefore = detectActive(nodes, edges, active, minDistance);

    for (let pass = 0; pass < maxPasses; pass++) {
      const conflicts = detectActive(nodes, edges, active, minDistance);
      if (conflicts.crossings === 0 && conflicts.proximity === 0) break;
      passCount = pass + 1;
      const actionsBefore = rerouteCount + mergeCount;
      const pairs = conflicts.pairs.slice();
      for (let p = 0; p < pairs.length; p++) {
        const pair = pairs[p];
        const e = pair.e;
        const j = pair.j;
        if (!active[e] || !active[j]) continue;
        if (sharesNode(edges, e, j)) continue;
        const current = edgeDistance(nodes, edges, e, j);
        if (!(current <= EPS || current < minDistance - EPS)) continue;
        const loser = betterThan(e, j) ? j : e;
        const winner = loser === e ? j : e;
        if (!active[loser] || !active[winner]) continue;

        const before = edgeConflictStats(nodes, edges, active, grid, loser, minDistance);
        if (before.crossings === 0 && before.proximity === 0) continue;

        const a = edges[loser][0];
        const b = edges[loser][1];
        let accepted = false;
        const targets = rerouteTargets(b, winner, a);
        let bestTarget = -1;
        let bestStats = null;
        for (let t = 0; t < targets.length; t++) {
          const d = targets[t];
          edges[loser][1] = d;
          const stats = edgeConflictStats(nodes, edges, active, grid, loser, minDistance);
          edges[loser][1] = b;
          if (stats.crossings === 0 && stats.total < before.total
            && (!bestStats || stats.total < bestStats.total)) {
            bestTarget = d;
            bestStats = stats;
          }
        }
        if (bestTarget >= 0) {
          edges[loser][1] = bestTarget;
          inCount[b]--;
          inCount[bestTarget]++;
          grid.insert(loser);
          rerouteCount++;
          affected.push({
            edge: loser, winner: winner, action: 'reroute', skip: 1,
            from: [a, b], to: [a, bestTarget],
            conflictsBefore: before.proximity + before.crossings,
            conflictsAfter: bestStats.proximity + bestStats.crossings,
          });
          accepted = true;
        }
        if (accepted) continue;

        if (inCount[a] === 0) {
          active[loser] = 0;
          flow[winner] += flow[loser];
          flow[loser] = 0;
          inCount[b]--;
          outEdge[a] = -1;
          mergeCount++;
          affected.push({
            edge: loser, winner: winner, action: 'merge', skip: 0,
            from: [a, b], to: null,
            conflictsBefore: before.proximity + before.crossings,
            conflictsAfter: 0,
          });
        }
      }
      if (rerouteCount + mergeCount === actionsBefore) break;
    }

    const conflictsAfter = detectActive(nodes, edges, active, minDistance);
    let volumeSumAfter = 0;
    const outEdges = [];
    const outFlow = [];
    const outOrder = [];
    const outSource = [];
    for (let e = 0; e < edgeCount; e++) {
      if (!active[e]) continue;
      volumeSumAfter += flow[e];
      outEdges.push([edges[e][0], edges[e][1]]);
      outFlow.push(flow[e]);
      outOrder.push(rank[e]);
      outSource.push(e);
    }

    return {
      nodes: nodes,
      edges: outEdges,
      flow: outFlow,
      order: outOrder,
      sourceEdge: outSource,
      minDistance: minDistance,
      edgeCount: outEdges.length,
      removedEdges: edgeCount - outEdges.length,
      crossingsBeforeGeom: conflictsAfter.crossings,
      proximityAfter: conflictsAfter.proximity,
      minDistanceAfter: conflictsAfter.minDistanceObserved,
      conflictsBeforeTopology: {
        crossings: conflictsBefore.crossings,
        proximity: conflictsBefore.proximity,
        pairs: conflictsBefore.pairs.length,
      },
      conflictsAfterTopology: {
        crossings: conflictsAfter.crossings,
        proximity: conflictsAfter.proximity,
        pairs: conflictsAfter.pairs.length,
      },
      rerouteCount: rerouteCount,
      mergeCount: mergeCount,
      passCount: passCount,
      unresolved: conflictsAfter.crossings + conflictsAfter.proximity,
      volumeSumBefore: volumeSumBefore,
      volumeSumAfter: volumeSumAfter,
      affected: affected,
      topologyHash: hashTopology(edges, active, flow, minDistance),
    };
  }

  return {
    resolveTopology: resolveTopology,
    detectConflicts: detectConflicts,
    segmentDistance: segmentDistance,
    DEFAULT_MIN_DISTANCE: DEFAULT_MIN_DISTANCE,
    MAX_REROUTE_SKIP: MAX_REROUTE_SKIP,
  };
});
