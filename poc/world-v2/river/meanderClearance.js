(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_RIVER_MEANDER_CLEARANCE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULTS = {
    minClearanceM: 16,
    sharedNodeRadiusM: 32,
    cellPx: 1,
    worldWidthM: 71000,
  };
  const AMPLITUDE_SCALES = [0.85, 0.7, 0.55, 0.4, 0.25, 0.1, 0];
  const EPS = 1e-12;

  function orientation(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }

  function onSegment(ax, ay, bx, by, px, py) {
    return px >= Math.min(ax, bx) - EPS && px <= Math.max(ax, bx) + EPS
      && py >= Math.min(ay, by) - EPS && py <= Math.max(ay, by) + EPS;
  }

  function segmentsIntersect(a, b, c, d) {
    const o1 = orientation(a.x, a.y, b.x, b.y, c.x, c.y);
    const o2 = orientation(a.x, a.y, b.x, b.y, d.x, d.y);
    const o3 = orientation(c.x, c.y, d.x, d.y, a.x, a.y);
    const o4 = orientation(c.x, c.y, d.x, d.y, b.x, b.y);
    if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0))
      && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
    if (Math.abs(o1) < EPS && onSegment(a.x, a.y, b.x, b.y, c.x, c.y)) return true;
    if (Math.abs(o2) < EPS && onSegment(a.x, a.y, b.x, b.y, d.x, d.y)) return true;
    if (Math.abs(o3) < EPS && onSegment(c.x, c.y, d.x, d.y, a.x, a.y)) return true;
    if (Math.abs(o4) < EPS && onSegment(c.x, c.y, d.x, d.y, b.x, b.y)) return true;
    return false;
  }

  function closestPoints(a, b, c, d) {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const vx = d.x - c.x;
    const vy = d.y - c.y;
    const wx = a.x - c.x;
    const wy = a.y - c.y;
    const a2 = ux * ux + uy * uy;
    const b2 = ux * vx + uy * vy;
    const c2 = vx * vx + vy * vy;
    const d2 = ux * wx + uy * wy;
    const e2 = vx * wx + vy * wy;
    const D = a2 * c2 - b2 * b2;
    let sN = 0;
    let sD = 1;
    let tN = 0;
    let tD = 1;
    if (D < EPS) {
      sN = 0;
      sD = 1;
      tN = e2;
      tD = c2;
    } else {
      sN = b2 * e2 - c2 * d2;
      tN = a2 * e2 - b2 * d2;
      if (sN < 0) {
        sN = 0;
        tN = e2;
        tD = c2;
      } else if (sN > D) {
        sN = D;
        tN = e2 + b2;
        tD = c2;
      }
    }
    if (tN < 0) {
      tN = 0;
      if (-d2 < 0) sN = 0;
      else if (-d2 > a2) sN = D;
      else {
        sN = -d2;
        sD = a2;
      }
    } else if (tN > tD) {
      tN = tD;
      if (-d2 + b2 < 0) sN = 0;
      else if (-d2 + b2 > a2) sN = D;
      else {
        sN = -d2 + b2;
        sD = a2;
      }
    }
    const s = Math.abs(sN) < EPS ? 0 : sN / sD;
    const t = Math.abs(tN) < EPS ? 0 : tN / tD;
    const px = a.x + ux * s;
    const py = a.y + uy * s;
    const qx = c.x + vx * t;
    const qy = c.y + vy * t;
    const dx = px - qx;
    const dy = py - qy;
    return { dist2: dx * dx + dy * dy, px: px, py: py, qx: qx, qy: qy };
  }

  function pairVerdict(a, b, c, d, fromId, toId, rec, nodeById, minClr, sharedR) {
    if (Math.min(a.x, b.x) - minClr > Math.max(c.x, d.x)) return null;
    if (Math.max(a.x, b.x) + minClr < Math.min(c.x, d.x)) return null;
    if (Math.min(a.y, b.y) - minClr > Math.max(c.y, d.y)) return null;
    if (Math.max(a.y, b.y) + minClr < Math.min(c.y, d.y)) return null;
    let shared = null;
    if (fromId === rec.fromId || fromId === rec.toId) shared = fromId;
    else if (toId === rec.fromId || toId === rec.toId) shared = toId;
    const inter = segmentsIntersect(a, b, c, d);
    const cp = closestPoints(a, b, c, d);
    const dist = Math.sqrt(cp.dist2);
    if (shared !== null) {
      const node = nodeById.get(shared);
      if (node) {
        if (inter) {
          const mx = (cp.px + cp.qx) * 0.5;
          const my = (cp.py + cp.qy) * 0.5;
          if (Math.hypot(mx - node.x, my - node.y) <= sharedR) {
            return { conflict: false, intersect: false, dist: dist, ignored: true };
          }
        } else if (dist < minClr) {
          const mx = (cp.px + cp.qx) * 0.5;
          const my = (cp.py + cp.qy) * 0.5;
          if (Math.hypot(mx - node.x, my - node.y) <= sharedR) {
            return { conflict: false, intersect: false, dist: dist, ignored: true };
          }
        }
      }
    }
    return {
      conflict: inter || dist < minClr,
      intersect: inter,
      dist: dist,
      ignored: false,
    };
  }

  function createHash() {
    return { cell: DEFAULTS.cellPx, map: new Map(), count: 0 };
  }

  function insertSegment(hash, rec) {
    rec.id = hash.count++;
    rec.cells = [];
    const c = hash.cell;
    const ix0 = Math.floor(Math.min(rec.ax, rec.bx) / c);
    const ix1 = Math.floor(Math.max(rec.ax, rec.bx) / c);
    const iy0 = Math.floor(Math.min(rec.ay, rec.by) / c);
    const iy1 = Math.floor(Math.max(rec.ay, rec.by) / c);
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const key = ix + ',' + iy;
        let arr = hash.map.get(key);
        if (!arr) {
          arr = [];
          hash.map.set(key, arr);
        }
        arr.push(rec);
        rec.cells.push(key);
      }
    }
    return rec;
  }

  function removeSegment(hash, rec) {
    for (let k = 0; k < rec.cells.length; k++) {
      const arr = hash.map.get(rec.cells[k]);
      if (!arr) continue;
      const idx = arr.indexOf(rec);
      if (idx >= 0) arr.splice(idx, 1);
    }
    rec.cells = null;
  }

  function insertPolyline(hash, edgeIndex, fromId, toId, points) {
    const records = new Array(points.length - 1);
    for (let s = 0; s < points.length - 1; s++) {
      records[s] = insertSegment(hash, {
        edgeIndex: edgeIndex,
        fromId: fromId,
        toId: toId,
        ax: points[s].x,
        ay: points[s].y,
        bx: points[s + 1].x,
        by: points[s + 1].y,
      });
    }
    return records;
  }

  function segmentNeighbors(hash, a, b, pad) {
    const out = [];
    const seen = new Set();
    const c = hash.cell;
    const ix0 = Math.floor((Math.min(a.x, b.x) - pad) / c);
    const ix1 = Math.floor((Math.max(a.x, b.x) + pad) / c);
    const iy0 = Math.floor((Math.min(a.y, b.y) - pad) / c);
    const iy1 = Math.floor((Math.max(a.y, b.y) + pad) / c);
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const arr = hash.map.get(ix + ',' + iy);
        if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const rec = arr[k];
          if (seen.has(rec.id)) continue;
          seen.add(rec.id);
          out.push(rec);
        }
      }
    }
    return out;
  }

  function isSkipped(skip, idx) {
    if (skip === null || skip === undefined) return false;
    if (typeof skip === 'number') return idx === skip;
    return skip.has(idx);
  }

  function checkPoints(hash, fromId, toId, points, nodeById, minClr, sharedR, skip) {
    let minDist = Infinity;
    for (let s = 0; s < points.length - 1; s++) {
      const a = points[s];
      const b = points[s + 1];
      const neighbors = segmentNeighbors(hash, a, b, minClr);
      for (let k = 0; k < neighbors.length; k++) {
        const rec = neighbors[k];
        if (isSkipped(skip, rec.edgeIndex)) continue;
        const v = pairVerdict(a, b, { x: rec.ax, y: rec.ay }, { x: rec.bx, y: rec.by },
          fromId, toId, rec, nodeById, minClr, sharedR);
        if (!v || v.ignored) continue;
        if (v.dist < minDist) minDist = v.dist;
        if (v.conflict) return { conflict: true, minDist: minDist };
      }
    }
    return { conflict: false, minDist: minDist };
  }

  function polylineConflict(pa, fromA, toA, pb, fromB, toB, nodeById, minClr, sharedR) {
    const rec = { fromId: fromB, toId: toB, edgeIndex: -1 };
    for (let i = 0; i < pa.length - 1; i++) {
      for (let j = 0; j < pb.length - 1; j++) {
        const v = pairVerdict(pa[i], pa[i + 1], pb[j], pb[j + 1],
          fromA, toA, rec, nodeById, minClr, sharedR);
        if (v && v.conflict) return true;
      }
    }
    return false;
  }

  function clearanceOptions(solved, options) {
    const opts = options || {};
    const res = solved && solved.res ? solved.res : opts.res;
    const mpp = DEFAULTS.worldWidthM / res;
    const minClearanceM = opts.minClearanceM === undefined
      ? DEFAULTS.minClearanceM : opts.minClearanceM;
    const sharedNodeRadiusM = opts.sharedNodeRadiusM === undefined
      ? DEFAULTS.sharedNodeRadiusM : opts.sharedNodeRadiusM;
    return {
      mpp: mpp,
      minClr: minClearanceM / mpp,
      sharedR: sharedNodeRadiusM / mpp,
      minClearanceM: minClearanceM,
    };
  }

  function crossCheck(result, solved, options) {
    if (!result || !Array.isArray(result.edges)) {
      throw new Error('river/meanderClearance: meander result required');
    }
    const opts = options || {};
    const clr = clearanceOptions(solved || result, opts);
    const nodeById = new Map();
    if (solved && Array.isArray(solved.nodes)) {
      for (let i = 0; i < solved.nodes.length; i++) {
        nodeById.set(solved.nodes[i].id, solved.nodes[i]);
      }
    }
    const hash = createHash();
    const started = Date.now();
    const detail = opts.detail ? [] : null;
    const involved = new Set();
    let conflicts = 0;
    let intersections = 0;
    let minPx = Infinity;
    for (let i = 0; i < result.edges.length; i++) {
      const edge = result.edges[i];
      const points = edge.points;
      const local = new Map();
      for (let s = 0; s < points.length - 1; s++) {
        const a = points[s];
        const b = points[s + 1];
        const neighbors = segmentNeighbors(hash, a, b, clr.minClr);
        for (let k = 0; k < neighbors.length; k++) {
          const rec = neighbors[k];
          const v = pairVerdict(a, b, { x: rec.ax, y: rec.ay }, { x: rec.bx, y: rec.by },
            edge.from, edge.to, rec, nodeById, clr.minClr, clr.sharedR);
          if (!v || v.ignored) continue;
          if (v.dist < minPx) minPx = v.dist;
          if (v.intersect) intersections++;
          if (!v.conflict) continue;
          let info = local.get(rec.edgeIndex);
          if (!info) {
            info = { dist: Infinity, intersect: false };
            local.set(rec.edgeIndex, info);
          }
          if (v.dist < info.dist) info.dist = v.dist;
          if (v.intersect) info.intersect = true;
        }
      }
      for (const entry of local) {
        const j = entry[0];
        const info = entry[1];
        conflicts++;
        involved.add(i);
        involved.add(j);
        if (detail) {
          const other = result.edges[j];
          let shared = null;
          if (edge.from === other.from || edge.from === other.to) shared = edge.from;
          else if (edge.to === other.from || edge.to === other.to) shared = edge.to;
          detail.push({
            a: edge.id,
            b: other.id,
            shared: shared,
            intersect: info.intersect,
            dist: info.dist,
          });
        }
      }
      insertPolyline(hash, i, edge.from, edge.to, points);
    }
    return {
      crossConflicts: conflicts,
      crossIntersections: intersections,
      minClearanceM: isFinite(minPx) ? minPx * clr.mpp : 0,
      crossCheckMs: Date.now() - started,
      involved: involved,
      pairs: detail || [],
    };
  }

  function scanEdges(hash, edges, indexList, nodeById, clr, wantDetails) {
    const involved = new Set();
    const pairMap = new Map();
    let minPx = Infinity;
    for (let t = 0; t < indexList.length; t++) {
      const i = indexList[t];
      const edge = edges[i];
      const points = edge.points;
      for (let s = 0; s < points.length - 1; s++) {
        const a = points[s];
        const b = points[s + 1];
        const neighbors = segmentNeighbors(hash, a, b, clr.minClr);
        for (let k = 0; k < neighbors.length; k++) {
          const rec = neighbors[k];
          const j = rec.edgeIndex;
          if (j === i) continue;
          const v = pairVerdict(a, b, { x: rec.ax, y: rec.ay }, { x: rec.bx, y: rec.by },
            edge.from, edge.to, rec, nodeById, clr.minClr, clr.sharedR);
          if (!v || v.ignored) continue;
          if (v.dist < minPx) minPx = v.dist;
          if (!v.conflict) continue;
          const lo = i < j ? i : j;
          const hi = i < j ? j : i;
          const key = lo + ':' + hi;
          let info = pairMap.get(key);
          if (!info) {
            info = { i: lo, j: hi, dist: Infinity, intersect: false };
            pairMap.set(key, info);
          }
          if (v.dist < info.dist) info.dist = v.dist;
          if (v.intersect) info.intersect = true;
        }
      }
    }
    const pairs = [];
    for (const info of pairMap.values()) {
      involved.add(info.i);
      involved.add(info.j);
      if (wantDetails) {
        const ea = edges[info.i];
        const eb = edges[info.j];
        let shared = null;
        if (ea.from === eb.from || ea.from === eb.to) shared = ea.from;
        else if (ea.to === eb.from || ea.to === eb.to) shared = ea.to;
        pairs.push({
          a: ea.id,
          b: eb.id,
          shared: shared,
          intersect: info.intersect,
          dist: info.dist,
        });
      }
    }
    return {
      crossConflicts: pairMap.size,
      crossIntersections: 0,
      minClearanceM: isFinite(minPx) ? minPx * clr.mpp : 0,
      crossCheckMs: 0,
      involved: involved,
      pairs: pairs,
    };
  }

  function candidateList(prepared, buildCandidate, candidateOrder) {
    const order = candidateOrder(prepared.params);
    const list = [];
    for (let k = 0; k < order.length; k++) {
      const combo = order[k];
      list.push(buildCandidate(prepared.from, prepared.to, combo.side, combo.halfWaves,
        1, prepared.target));
    }
    for (let a = 0; a < AMPLITUDE_SCALES.length; a++) {
      list.push(buildCandidate(prepared.from, prepared.to, prepared.params.side,
        prepared.params.halfWaves, AMPLITUDE_SCALES[a], prepared.target));
    }
    return list;
  }

  function commitGeometry(edges, hash, records, idx, geo) {
    const edge = edges[idx];
    const changed = geo.side !== edge.side || geo.halfWaves !== edge.halfWaves
      || geo.amplitude !== edge.amplitude;
    if (changed || (geo.amplitude === 0) !== edge.straight) {
      for (let r = 0; r < records[idx].length; r++) removeSegment(hash, records[idx][r]);
      records[idx] = insertPolyline(hash, idx, edge.from, edge.to, geo.points);
      edge.halfWaves = geo.halfWaves;
      edge.side = geo.side;
      edge.phase = geo.phase;
      edge.amplitude = geo.amplitude;
      edge.sinuosity = geo.sinuosity;
      edge.length = geo.length;
      edge.chordLength = geo.chord;
      edge.straight = geo.amplitude === 0;
      edge.points = geo.points;
      return true;
    }
    return false;
  }

  function resolveOne(idx, edges, prepared, hash, records, nodeById, clr, buildCandidate,
    candidateOrder) {
    const current = edges[idx];
    const list = candidateList(prepared[idx], buildCandidate, candidateOrder);
    for (let c = 0; c < list.length; c++) {
      const geo = list[c];
      const res = checkPoints(hash, current.from, current.to, geo.points,
        nodeById, clr.minClr, clr.sharedR, idx);
      if (!res.conflict) return commitGeometry(edges, hash, records, idx, geo);
    }
    return false;
  }

  function idToIndexMap(edges) {
    const map = new Map();
    for (let i = 0; i < edges.length; i++) map.set(edges[i].id, i);
    return map;
  }

  function buildComponents(pairs, idToIndex) {
    const adj = new Map();
    for (let p = 0; p < pairs.length; p++) {
      const i = idToIndex.get(pairs[p].a);
      const j = idToIndex.get(pairs[p].b);
      if (i === undefined || j === undefined) continue;
      if (!adj.has(i)) adj.set(i, []);
      if (!adj.has(j)) adj.set(j, []);
      adj.get(i).push(j);
      adj.get(j).push(i);
    }
    const starts = Array.from(adj.keys()).sort(function (a, b) { return a - b; });
    const visited = new Set();
    const components = [];
    for (let s = 0; s < starts.length; s++) {
      const start = starts[s];
      if (visited.has(start)) continue;
      const comp = [];
      const queue = [start];
      visited.add(start);
      while (queue.length > 0) {
        const cur = queue.pop();
        comp.push(cur);
        const next = adj.get(cur);
        for (let n = 0; n < next.length; n++) {
          if (!visited.has(next[n])) {
            visited.add(next[n]);
            queue.push(next[n]);
          }
        }
      }
      comp.sort(function (a, b) { return a - b; });
      components.push(comp);
    }
    components.sort(function (a, b) { return a[0] - b[0]; });
    return components;
  }

  function solveComponent(comp, edges, prepared, hash, records, nodeById, clr,
    buildCandidate, candidateOrder) {
    const compSet = new Set(comp);
    const lists = new Array(comp.length);
    for (let c = 0; c < comp.length; c++) {
      lists[c] = candidateList(prepared[comp[c]], buildCandidate, candidateOrder);
    }
    const chosen = new Array(comp.length);
    function dfs(pos) {
      if (pos === comp.length) return true;
      const idx = comp[pos];
      const edge = edges[idx];
      const list = lists[pos];
      for (let c = 0; c < list.length; c++) {
        const geo = list[c];
        const res = checkPoints(hash, edge.from, edge.to, geo.points,
          nodeById, clr.minClr, clr.sharedR, compSet);
        if (res.conflict) continue;
        let bad = false;
        for (let q = 0; q < pos; q++) {
          const j = comp[q];
          if (polylineConflict(geo.points, edge.from, edge.to,
            chosen[q].points, edges[j].from, edges[j].to,
            nodeById, clr.minClr, clr.sharedR)) {
            bad = true;
            break;
          }
        }
        if (bad) continue;
        chosen[pos] = geo;
        if (dfs(pos + 1)) return true;
      }
      return false;
    }
    if (!dfs(0)) return false;
    for (let c = 0; c < comp.length; c++) {
      commitGeometry(edges, hash, records, comp[c], chosen[c]);
    }
    return true;
  }

  function resolveClearance(ctx) {
    const edges = ctx.edges;
    const solved = ctx.solved;
    const nodeById = ctx.nodeById;
    const prepared = ctx.prepared;
    const buildCandidate = ctx.buildCandidate;
    const candidateOrder = ctx.candidateOrder;
    const clr = clearanceOptions(solved, ctx.options);
    const hash = createHash();
    const records = new Array(edges.length);
    for (let i = 0; i < edges.length; i++) {
      records[i] = insertPolyline(hash, i, edges[i].from, edges[i].to, edges[i].points);
    }
    let repairIterations = 0;
    let repairChanged = 0;
    let dirty = Array.isArray(ctx.initialDirty)
      ? ctx.initialDirty.slice().sort(function (a, b) { return a - b; })
      : null;
    let remaining = dirty
      ? scanEdges(hash, edges, dirty, nodeById, clr, false)
      : crossCheck({ edges: edges }, solved, {});
    if (remaining.crossConflicts > 0) {
      for (let iter = 1; iter <= 4; iter++) {
        repairIterations = iter;
        const targets = Array.from(remaining.involved).sort(function (a, b) {
          return a - b;
        });
        const changedSet = new Set(remaining.involved);
        for (let t = 0; t < targets.length; t++) {
          if (resolveOne(targets[t], edges, prepared, hash, records, nodeById, clr,
            buildCandidate, candidateOrder)) {
            repairChanged++;
            changedSet.add(targets[t]);
          }
        }
        dirty = Array.from(changedSet).sort(function (a, b) { return a - b; });
        remaining = scanEdges(hash, edges, dirty, nodeById, clr, false);
        if (remaining.crossConflicts === 0) break;
      }
    }
    let clusterComponents = 0;
    let clusterRepaired = 0;
    let clusterIterations = 0;
    if (remaining.crossConflicts > 0) {
      const idToIndex = idToIndexMap(edges);
      for (let sweep = 1; sweep <= 4; sweep++) {
        clusterIterations = sweep;
        const dirtyList = Array.from(remaining.involved).sort(function (a, b) {
          return a - b;
        });
        const detail = scanEdges(hash, edges, dirtyList, nodeById, clr, true);
        if (detail.crossConflicts === 0) {
          remaining = detail;
          break;
        }
        const components = buildComponents(detail.pairs, idToIndex);
        clusterComponents = components.length;
        const changedSet = new Set(detail.involved);
        let changed = false;
        for (let c = 0; c < components.length; c++) {
          const comp = components[c];
          if (comp.length > 4) continue;
          if (solveComponent(comp, edges, prepared, hash, records, nodeById, clr,
            buildCandidate, candidateOrder)) {
            clusterRepaired++;
            changed = true;
            for (let m = 0; m < comp.length; m++) changedSet.add(comp[m]);
          }
        }
        dirty = Array.from(changedSet).sort(function (a, b) { return a - b; });
        remaining = scanEdges(hash, edges, dirty, nodeById, clr, false);
        if (remaining.crossConflicts === 0) break;
        if (!changed) break;
      }
    }
    return {
      repairIterations: repairIterations,
      repairChanged: repairChanged,
      clusterComponents: clusterComponents,
      clusterRepaired: clusterRepaired,
      clusterIterations: clusterIterations,
      remaining: remaining,
      minClearanceM: remaining.minClearanceM,
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    AMPLITUDE_SCALES: AMPLITUDE_SCALES,
    createHash: createHash,
    insertPolyline: insertPolyline,
    removeSegment: removeSegment,
    checkPoints: checkPoints,
    crossCheck: crossCheck,
    resolveClearance: resolveClearance,
  };
});
