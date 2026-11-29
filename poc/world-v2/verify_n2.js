(function () {
  'use strict';

  const path = require('path');
  const terrainCore = require(path.join(__dirname, 'terrain-core.js'));
  const hydro = require(path.join(__dirname, 'hydrology.js'));
  const riverNetwork = require(path.join(__dirname, 'river', 'network.js'));
  const riverTopology = require(path.join(__dirname, 'river', 'topology.js'));

  const failures = [];
  function check(condition, label, detail) {
    if (!condition) {
      failures.push(label + (detail === undefined ? '' : ' [' + detail + ']'));
      console.log('FAIL ' + label + (detail === undefined ? '' : ' [' + detail + ']'));
    }
  }

  function near(a, b, tolerance) {
    return Math.abs(a - b) <= tolerance;
  }

  function confluenceMetric(solved) {
    const nodeById = new Map();
    for (const node of solved.nodes) nodeById.set(node.id, node);
    const incoming = new Map();
    for (const edge of solved.edges) {
      let list = incoming.get(edge.to);
      if (!list) {
        list = [];
        incoming.set(edge.to, list);
      }
      list.push(edge);
    }
    let checked = 0;
    let nearGap = Infinity;
    let farGap = 0;
    let nearNode = null;
    for (const entry of incoming) {
      const node = nodeById.get(entry[0]);
      const list = entry[1];
      if (!node || list.length < 2) continue;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a1 = nodeById.get(list[i].from);
          const a2 = nodeById.get(list[j].from);
          if (!a1 || !a2) continue;
          checked++;
          const near1x = node.x + (a1.x - node.x) * 0.05;
          const near1y = node.y + (a1.y - node.y) * 0.05;
          const near2x = node.x + (a2.x - node.x) * 0.05;
          const near2y = node.y + (a2.y - node.y) * 0.05;
          const nearDist = Math.hypot(near1x - near2x, near1y - near2y);
          const farDist = Math.hypot(a1.x - a2.x, a1.y - a2.y);
          if (nearDist < nearGap) {
            nearGap = nearDist;
            nearNode = node.id;
          }
          if (farDist > farGap) farGap = farDist;
        }
      }
    }
    return { checked: checked, nearGap: nearGap, farGap: farGap, nearNode: nearNode };
  }


  function reachable(solved) {
    const byId = new Map();
    for (const node of solved.nodes) byId.set(node.id, node);
    for (const node of solved.nodes) {
      let current = node;
      let depth = 0;
      let terminal = false;
      while (depth <= solved.nodes.length) {
        if (current.kind === 'outlet') { terminal = true; break; }
        if (current.downstream === null) break;
        current = byId.get(current.downstream);
        if (!current) break;
        depth++;
      }
      if (!terminal) return false;
    }
    return true;
  }

  function analyzeNetwork(net, hydrology, tag) {
    const nodeIds = new Set();
    const nodeById = new Map();
    const outFrom = new Map();
    check(net.nodes.length > 0, tag + ' river nodes exist', net.nodes.length);
    check(net.edges.length > 0, tag + ' river edges exist', net.edges.length);
    check(net.edges.length < net.metrics.drainageEdgeCount, tag + ' river net thinned',
      net.edges.length + '/' + net.metrics.drainageEdgeCount);
    check(net.metrics.edgeShare < 0.5, tag + ' river net clearly smaller',
      (net.metrics.edgeShare * 100).toFixed(1) + '%');

    for (const node of net.nodes) {
      check(!nodeIds.has(node.id), tag + ' node id unique', node.id);
      nodeIds.add(node.id);
      nodeById.set(node.id, node);
      check(node.id === hydro.nodeId(node.index), tag + ' node id stable', node.id);
      check(typeof node.perennial === 'boolean', tag + ' node perennial boolean', node.id);
      check(isFinite(node.order) && node.order >= 1, tag + ' node order', node.id);
      check(isFinite(node.volume) && node.volume >= 0, tag + ' node volume', node.id);
      check(!Object.prototype.hasOwnProperty.call(node, 'display'),
        tag + ' node has no display', node.id);
      check(!Object.prototype.hasOwnProperty.call(node, 'active'),
        tag + ' node has no active', node.id);
    }
    for (const edge of net.edges) {
      check(nodeById.has(edge.from), tag + ' edge from resolves', edge.id);
      check(nodeById.has(edge.to), tag + ' edge to resolves', edge.id);
      check(edge.id === hydro.edgeId(edge.fromIndex, edge.toIndex),
        tag + ' edge id stable', edge.id);
      check(!outFrom.has(edge.from), tag + ' single downstream per node', edge.from);
      outFrom.set(edge.from, edge.id);
      check(typeof edge.perennial === 'boolean', tag + ' edge perennial boolean', edge.id);
      check(edge.perennial === nodeById.get(edge.from).perennial,
        tag + ' edge perennial follows source node', edge.id);
      check(isFinite(edge.volume) && edge.volume > 0, tag + ' edge volume positive', edge.id);
      check(!Object.prototype.hasOwnProperty.call(edge, 'display'),
        tag + ' edge has no display', edge.id);
      check(!Object.prototype.hasOwnProperty.call(edge, 'active'),
        tag + ' edge has no active', edge.id);
    }
    for (const node of net.nodes) {
      if (node.kind === 'channel') {
        check(outFrom.has(node.id), tag + ' channel has downstream', node.id);
      }
    }
    let outlets = 0;
    for (const node of net.nodes) if (node.kind === 'outlet') outlets++;
    check(outlets > 0, tag + ' outlets exist', outlets);
    check(net.sources.every(function (id) { return nodeIds.has(id); }),
      tag + ' sources are retained nodes', net.sources.length);
    check(net.metrics.perennialNodeCount > 0, tag + ' perennial nodes exist',
      net.metrics.perennialNodeCount);
    check(/^[0-9a-f]{8}$/.test(net.networkHash), tag + ' network hash format', net.networkHash);
    check(net.metrics.riverOrderMin === riverNetwork.DEFAULTS.riverOrderMin,
      tag + ' order default', net.metrics.riverOrderMin);
    check(net.metrics.riverVolumeFactor === riverNetwork.DEFAULTS.riverVolumeFactor,
      tag + ' volume factor default', net.metrics.riverVolumeFactor);
    return nodeById;
  }

  function analyzeTopology(net, solved, tag, requireResolution) {
    const metrics = solved.metrics;
    check(metrics.crossingsBefore === 0, tag + ' no crossings before geometry',
      metrics.crossingsBefore);
    check(metrics.crossingsAfter === 0, tag + ' no crossings after topology',
      metrics.crossingsAfter);
    check(metrics.conflictsAfter === 0, tag + ' min distance respected after topology',
      metrics.conflictsAfter);
    check(metrics.unresolved === 0, tag + ' all conflicts resolved', metrics.unresolved);
    check(metrics.minDistanceAfter >= metrics.minDistance - 1e-9,
      tag + ' chord min distance holds',
      metrics.minDistanceAfter + '/' + metrics.minDistance);
    check(metrics.mergeCount + metrics.rerouteCount + metrics.pruneCount
      <= metrics.conflictsBefore, tag + ' resolutions bounded by conflicts',
      (metrics.mergeCount + metrics.rerouteCount + metrics.pruneCount)
        + '/' + metrics.conflictsBefore);
    if (requireResolution) {
      check(metrics.conflictsBefore > 0, tag + ' conflicts detected before topology',
        metrics.conflictsBefore);
      check(metrics.mergeCount + metrics.rerouteCount + metrics.pruneCount > 0,
        tag + ' topology actually resolved conflicts');
    }
    check(near(metrics.outletVolumeIn, metrics.outletVolumeOut, 1e-9),
      tag + ' outlet volume conserved',
      metrics.outletVolumeIn + '/' + metrics.outletVolumeOut);
    check(near(metrics.edgeVolumeSumIn - metrics.edgeVolumeSumOut, metrics.removedVolume,
      1e-6 * Math.max(1, metrics.edgeVolumeSumIn)), tag + ' merged volume conserved',
      (metrics.edgeVolumeSumIn - metrics.edgeVolumeSumOut) + '/' + metrics.removedVolume);
    check(solved.nodeIds.length === metrics.nodeCount, tag + ' solved node count',
      solved.nodeIds.length);
    check(solved.edgeIds.length === metrics.edgeCount, tag + ' solved edge count',
      solved.edgeIds.length);
    check(reachable(solved), tag + ' every solved node reaches an outlet');

    const nodeById = new Map();
    for (const node of solved.nodes) nodeById.set(node.id, node);
    const outFrom = new Set();
    for (const edge of solved.edges) {
      check(nodeById.has(edge.from), tag + ' solved edge from resolves', edge.id);
      check(nodeById.has(edge.to), tag + ' solved edge to resolves', edge.id);
      check(edge.id === hydro.edgeId(edge.fromIndex, edge.toIndex),
        tag + ' solved edge id stable', edge.id);
      check(!outFrom.has(edge.from), tag + ' solved single downstream', edge.from);
      outFrom.add(edge.from);
    }
    check(/^[0-9a-f]{8}$/.test(solved.topologyHash), tag + ' topology hash format',
      solved.topologyHash);

    const rerouteDetails = metrics.rerouteDetails || [];
    check(rerouteDetails.length === metrics.rerouteCount,
      tag + ' reroute log matches count',
      rerouteDetails.length + '/' + metrics.rerouteCount);
    const netNeighbors = new Set();
    const netDownstream = new Map();
    for (const edge of net.edges) {
      netNeighbors.add(edge.from + '|' + edge.to);
      netNeighbors.add(edge.to + '|' + edge.from);
      if (!netDownstream.has(edge.from)) netDownstream.set(edge.from, edge.to);
    }
    for (const detail of rerouteDetails) {
      check(detail.node !== detail.to, tag + ' reroute not self',
        detail.node + '->' + detail.to);
      check(netNeighbors.has(detail.node + '|' + detail.to),
        tag + ' reroute targets direct neighbor',
        detail.node + '->' + detail.to);
      check(netDownstream.get(detail.node) !== detail.to,
        tag + ' reroute never skips node',
        detail.node + '->' + detail.to);
    }


    console.log('INFO ' + tag + ' network drainageEdges=' + net.metrics.drainageEdgeCount
      + ' riverEdges=' + net.metrics.edgeCount
      + ' share=' + (net.metrics.edgeShare * 100).toFixed(1) + '%'
      + ' riverNodes=' + net.metrics.nodeCount
      + ' outlets=' + net.metrics.outletCount
      + ' perennialNodes=' + net.metrics.perennialNodeCount
      + ' orderMin=' + net.metrics.riverOrderMin
      + ' volumeFactor=' + net.metrics.riverVolumeFactor
      + ' volumeMin=' + net.metrics.riverVolumeMin.toFixed(3)
      + ' hash=' + net.networkHash);
    console.log('INFO ' + tag + ' topology conflictsBefore=' + metrics.conflictsBefore
      + ' crossings=' + metrics.crossingsBefore + '->' + metrics.crossingsAfter
      + ' merges=' + metrics.mergeCount
      + ' reroutes=' + metrics.rerouteCount
      + ' prunes=' + metrics.pruneCount
      + ' minDist=' + (isFinite(metrics.minDistanceAfter)
        ? metrics.minDistanceAfter.toFixed(3) : 'inf')
      + '/' + metrics.minDistance
      + ' outletVol=' + metrics.outletVolumeIn.toFixed(3)
      + ' removedVol=' + metrics.removedVolume.toFixed(3)
      + ' topologyHash=' + solved.topologyHash);
  }

  const t0 = Date.now();
  console.log('build 512 #1');
  const coreA = terrainCore.buildTerrainCore({ seed: 7, res: 512 });
  const hydA = hydro.makeHydrology(coreA, {});
  const tNetA = Date.now();
  const netA = riverNetwork.makeRiverNetwork(hydA, {});
  const netMsA = Date.now() - tNetA;
  analyzeNetwork(netA, hydA, '512');
  const tTopoA = Date.now();
  const solvedA = riverTopology.makeRiverTopology(netA, {});
  const topoMsA = Date.now() - tTopoA;
  analyzeTopology(netA, solvedA, '512', true);

  console.log('build 512 #2 (determinism)');
  const coreB = terrainCore.buildTerrainCore({ seed: 7, res: 512 });
  const hydB = hydro.makeHydrology(coreB, {});
  const netB = riverNetwork.makeRiverNetwork(hydB, {});
  const solvedB = riverTopology.makeRiverTopology(netB, {});
  check(coreB.hash === coreA.hash, 'terrain hash deterministic 512',
    coreA.hash + '/' + coreB.hash);
  check(hydB.hydrologyHash === hydA.hydrologyHash, 'hydrology hash deterministic 512');
  check(netB.networkHash === netA.networkHash, 'network hash deterministic 512',
    netA.networkHash + '/' + netB.networkHash);
  check(JSON.stringify(netB.nodeIds) === JSON.stringify(netA.nodeIds),
    'network node ids deterministic 512');
  check(JSON.stringify(netB.edgeIds) === JSON.stringify(netA.edgeIds),
    'network edge ids deterministic 512');
  check(solvedB.topologyHash === solvedA.topologyHash, 'topology hash deterministic 512',
    solvedA.topologyHash + '/' + solvedB.topologyHash);
  check(JSON.stringify(solvedB.edgeIds) === JSON.stringify(solvedA.edgeIds),
    'topology edge ids deterministic 512');

  const confluenceA = confluenceMetric(solvedA);
  const confluenceB = confluenceMetric(solvedB);
  check(confluenceA.checked > 0, '512 confluence pairs measured', confluenceA.checked);
  check(confluenceA.nearGap < riverTopology.DEFAULTS.minDistance,
    '512 shared-node edges approach near confluence',
    confluenceA.nearGap + '/' + riverTopology.DEFAULTS.minDistance);
  check(confluenceA.farGap > confluenceA.nearGap,
    '512 shared-node edges diverge away from confluence',
    confluenceA.nearGap + '->' + confluenceA.farGap);
  check(solvedA.metrics.confluenceCheckedAfter > 0,
    '512 confluence pairs checked by topology', solvedA.metrics.confluenceCheckedAfter);
  check(solvedA.metrics.confluenceConflictsAfter === 0,
    '512 confluence conflicts resolved after topology',
    solvedA.metrics.confluenceConflictsAfter);
  check(solvedA.metrics.nodeRadius > 0
    && solvedA.metrics.nodeRadius <= 3 * solvedA.metrics.minDistance + 1e-9,
    '512 confluence node radius within 2-3 band widths',
    solvedA.metrics.nodeRadius + '/' + solvedA.metrics.minDistance);
  check(solvedA.metrics.minDistanceAfter >= solvedA.metrics.minDistance - 1e-9,
    '512 foreign pairs hold base min distance',
    solvedA.metrics.minDistanceAfter + '/' + solvedA.metrics.minDistance);
  check(confluenceA.nearGap <= 0.1,
    '512 confluence near gap <= 0.1', confluenceA.nearGap.toFixed(4));
  check(solvedA.metrics.rerouteCount >= 4,
    '512 reroutes >= 4', solvedA.metrics.rerouteCount);
  check(solvedA.metrics.pruneCount <= 2,
    '512 prunes <= 2', solvedA.metrics.pruneCount);
  check(solvedA.metrics.removedVolume <= 100,
    '512 removed volume <= 100', solvedA.metrics.removedVolume.toFixed(3));
  check(confluenceB.checked === confluenceA.checked
    && confluenceB.nearGap === confluenceA.nearGap,
    '512 confluence approach deterministic',
    confluenceA.nearGap + '/' + confluenceB.nearGap);
  console.log('INFO 512 confluence checked=' + confluenceA.checked
    + ' nearGap=' + confluenceA.nearGap.toFixed(4)
    + ' farGap=' + confluenceA.farGap.toFixed(4)
    + ' conflictsBefore=' + solvedA.metrics.confluenceConflictsBefore
    + ' conflictsAfter=' + solvedA.metrics.confluenceConflictsAfter
    + ' nodeRadius=' + solvedA.metrics.nodeRadius.toFixed(3));

  console.log('build 1024');
  const coreC = terrainCore.buildTerrainCore({ seed: 7, res: 1024 });
  const hydC = hydro.makeHydrology(coreC, {});
  const netC = riverNetwork.makeRiverNetwork(hydC, {});
  analyzeNetwork(netC, hydC, '1024');
  const solvedC = riverTopology.makeRiverTopology(netC, {});
  analyzeTopology(netC, solvedC, '1024', false);

  check(coreA.res === 512 && coreC.res === 1024, 'resolution 512/1024',
    coreA.res + '/' + coreC.res);
  check(netC.networkHash !== netA.networkHash, 'network hash differs by scale');
  check(netC.metrics.edgeCount > 0 && solvedC.metrics.edgeCount > 0,
    '1024 net non-empty');

  const totalMs = Date.now() - t0;
  console.log('INFO timings totalMs=' + totalMs
    + ' network512Ms=' + netMsA
    + ' topology512Ms=' + topoMsA); 
  check(totalMs < 30000, 'quick-check under 30s', totalMs + 'ms');

  if (failures.length > 0) {
    console.log('N2_FAIL ' + failures.length);
    process.exit(1);
  }
  console.log('N2_OK');
}());

