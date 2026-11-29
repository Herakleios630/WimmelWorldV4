(function () {
  'use strict';

  const path = require('path');
  const terrainCore = require(path.join(__dirname, 'terrain-core.js'));
  const hydro = require(path.join(__dirname, 'hydrology.js'));

  const failures = [];
  function check(condition, label, detail) {
    if (!condition) {
      failures.push(label + (detail === undefined ? '' : ' [' + detail + ']'));
      console.log('FAIL ' + label + (detail === undefined ? '' : ' [' + detail + ']'));
    }
  }

  function analyze(core, result, tag) {
    const nodeById = new Map();
    const edgeById = new Map();
    const seenNodeIds = new Set();
    const seenEdgeIds = new Set();
    const outEdge = new Map();
    for (const node of result.drainageNet.nodes) {
      check(!seenNodeIds.has(node.id), tag + ' node id unique', node.id);
      seenNodeIds.add(node.id);
      check(node.id === hydro.nodeId(node.index), tag + ' node id stable', node.id);
      nodeById.set(node.id, node);
    }
    for (const edge of result.drainageNet.edges) {
      check(!seenEdgeIds.has(edge.id), tag + ' edge id unique', edge.id);
      seenEdgeIds.add(edge.id);
      check(edge.id === hydro.edgeId(edge.fromIndex, edge.toIndex),
        tag + ' edge id stable', edge.id);
      check(nodeById.has(edge.from), tag + ' edge from resolves', edge.id);
      check(nodeById.has(edge.to), tag + ' edge to resolves', edge.id);
      check(!outEdge.has(edge.from), tag + ' single downstream per channel', edge.from);
      outEdge.set(edge.from, edge.id);
      edgeById.set(edge.id, edge);
    }

    const channels = result.drainageNet.nodes.filter(function (n) { return n.kind === 'channel'; });
    const outlets = result.drainageNet.nodes.filter(function (n) { return n.kind === 'outlet'; });
    check(outlets.length > 0, tag + ' outlets exist', outlets.length);
    check(channels.every(function (n) { return n.downstream !== null; }),
      tag + ' all channel nodes have downstream');
    check(outlets.every(function (n) { return n.downstream === null && n.upstreamCount > 0; }),
      tag + ' outlets are terminal sinks with inflow');

    let reached = 0;
    let maxDepth = 0;
    for (const node of result.drainageNet.nodes) {
      let current = node;
      let depth = 0;
      let terminal = false;
      while (depth <= result.drainageNet.nodes.length) {
        if (current.kind === 'outlet') {
          terminal = true;
          break;
        }
        const next = current.downstream === null ? null : nodeById.get(current.downstream);
        if (!next) break;
        current = next;
        depth++;
      }
      if (terminal) reached++;
      if (depth > maxDepth) maxDepth = depth;
      check(terminal, tag + ' path reaches outlet', node.id);
    }
    const terminalShare = result.drainageNet.nodes.length > 0
      ? reached / result.drainageNet.nodes.length : 0;
    check(terminalShare === 1, tag + ' coast/terminal share 100%', terminalShare.toFixed(4));

    const leaves = result.drainageNet.nodes.filter(function (n) {
      return n.upstreamCount === 0 && n.kind === 'channel';
    });
    check(leaves.length > 0, tag + ' leaves exist', leaves.length);
    check(leaves.every(function (n) { return n.strahler === 1; }), tag + ' leaves strahler 1');
    const sources = result.sources.slice();
    const sourceSet = new Set(sources);
    check(sources.length > 0, tag + ' sources exist', sources.length);
    check(sources.length <= leaves.length, tag + ' sources are headwaters',
      sources.length + '/' + leaves.length);
    for (const id of sources) {
      const node = nodeById.get(id);
      check(!!node && node.kind === 'channel' && node.upstreamCount === 0,
        tag + ' source is channel headwater', id);
      if (node) {
        check(node.source === true, tag + ' source flag set', id);
        check(node.sourceScore >= result.metrics.sourceScoreThreshold,
          tag + ' source score above threshold', node.sourceScore.toFixed(4));
        check(node.outletAccumulation >= result.metrics.sourceAccumulationMin,
          tag + ' source accumulation above threshold', node.outletAccumulation);
      }
    }
    for (const node of result.drainageNet.nodes) {
      if (node.source) check(sourceSet.has(node.id), tag + ' source flag matches list', node.id);
    }

    const hist = result.metrics.orderHistogram;
    check(hist[1] > 0, tag + ' order 1 present', hist[1]);
    for (let i = 2; i <= result.metrics.orderMax; i++) {
      check(hist[i - 1] >= hist[i], tag + ' strahler histogram non-increasing',
        i + ':' + hist[i - 1] + '>=' + hist[i]);
    }
    check(result.metrics.orderMax >= 2 && result.metrics.orderMax <= 9,
      tag + ' order max plausible', result.metrics.orderMax);
    check(hist[result.metrics.orderMax] > 0, tag + ' max order present',
      result.metrics.orderMax);

    for (const edge of result.drainageNet.edges) {
      check(edge.order >= 1 && edge.order <= 9, tag + ' edge order range', edge.id);
      check(isFinite(edge.volume) && edge.volume > 0, tag + ' edge volume positive', edge.id);
      check(edge.accumulation >= 1, tag + ' edge accumulation >= 1', edge.id);
      const target = nodeById.get(edge.to);
      if (target && target.kind === 'channel') {
        const nextEdgeId = outEdge.get(edge.to);
        const nextEdge = nextEdgeId ? edgeById.get(nextEdgeId) : null;
        if (edge.river) {
          check(!!nextEdge && nextEdge.river,
            tag + ' river net downstream-closed', edge.id);
        }
      }
    }
    check(result.metrics.riverEdgeCount > 0, tag + ' river net non-empty',
      result.metrics.riverEdgeCount);
    check(result.metrics.riverEdgeCount < result.metrics.edgeCount,
      tag + ' river net thinned', result.metrics.riverEdgeCount + '/' + result.metrics.edgeCount);

    for (const edge of result.riverNet.edges) {
      check(edge.river === true, tag + ' river edge flagged', edge.id);
      check(edgeById.has(edge.id), tag + ' river edge subset', edge.id);
    }
    for (const node of result.riverNet.nodes) {
      check(nodeById.has(node.id), tag + ' river node subset', node.id);
    }

    check(/^[0-9a-f]{8}$/.test(result.hydrologyHash), tag + ' hydrology hash format',
      result.hydrologyHash);
    check(/^[0-9a-f]{8}$/.test(result.hash), tag + ' terrain hash format', result.hash);
    check(result.metrics.nodeCount === result.drainageNet.nodes.length,
      tag + ' nodeCount metric', result.metrics.nodeCount);
    check(result.metrics.edgeCount === result.drainageNet.edges.length,
      tag + ' edgeCount metric', result.metrics.edgeCount);
    check(result.metrics.accumulationMax > 1, tag + ' accumulation grows',
      result.metrics.accumulationMax);
    check(result.metrics.volumeMax >= result.metrics.volumeMin,
      tag + ' volume range ordered');
    check(maxDepth > 1, tag + ' drainage depth > 1', maxDepth);

    console.log('INFO ' + tag
      + ' nodes=' + result.metrics.nodeCount
      + ' edges=' + result.metrics.edgeCount
      + ' leaves=' + result.metrics.leafCount
      + ' sources=' + result.metrics.sourceCount
      + ' outlets=' + result.metrics.outletCount
      + ' lakes=' + result.metrics.lakeCount
      + ' orderMax=' + result.metrics.orderMax
      + ' hist=' + result.metrics.orderHistogram.slice(1, result.metrics.orderMax + 1).join('/')
      + ' accMax=' + result.metrics.accumulationMax
      + ' vol=' + result.metrics.volumeMin.toFixed(3) + '..'
      + result.metrics.volumeMax.toFixed(3)
      + ' riverEdges=' + result.metrics.riverEdgeCount
      + ' (' + (result.metrics.riverEdgeShare * 100).toFixed(1) + '%)'
      + ' terminalShare=' + terminalShare.toFixed(3)
      + ' hash=' + result.hydrologyHash
      + ' ms=' + result.metrics.buildMs);
    return { sources: sources, hash: result.hydrologyHash, metrics: result.metrics };
  }

  const t0 = Date.now();
  console.log('build terrain-core 512 #1');
  const coreA = terrainCore.buildTerrainCore({ seed: 7, res: 512 });
  const tCoreA = Date.now() - t0;
  const hydA = hydro.makeHydrology(coreA, {});
  const infoA = analyze(coreA, hydA, '512');

  console.log('build terrain-core 512 #2 (determinism)');
  const tB = Date.now();
  const coreB = terrainCore.buildTerrainCore({ seed: 7, res: 512 });
  const tCoreB = Date.now() - tB;
  const hydB = hydro.makeHydrology(coreB, {});
  check(coreB.hash === coreA.hash, 'terrain hash deterministic 512',
    coreA.hash + '/' + coreB.hash);
  check(hydB.hydrologyHash === hydA.hydrologyHash, 'hydrology hash deterministic 512',
    hydA.hydrologyHash + '/' + hydB.hydrologyHash);
  check(JSON.stringify(hydB.sources) === JSON.stringify(hydA.sources),
    'source ids deterministic 512',
    hydA.sources.length + '/' + hydB.sources.length);
  check(hydB.riverNet.edgeIds.length === hydA.riverNet.edgeIds.length,
    'river net deterministic 512',
    hydA.riverNet.edgeIds.length + '/' + hydB.riverNet.edgeIds.length);
  check(JSON.stringify(hydB.riverNet.edgeIds) === JSON.stringify(hydA.riverNet.edgeIds),
    'river net ids deterministic 512');

  console.log('build terrain-core 1024');
  const tC = Date.now();
  const coreC = terrainCore.buildTerrainCore({ seed: 7, res: 1024 });
  const tCoreC = Date.now() - tC;
  const hydC = hydro.makeHydrology(coreC, {});
  analyze(coreC, hydC, '1024');

  check(coreA.res === 512, 'core res 512', coreA.res);
  check(coreC.res === 1024, 'core res 1024', coreC.res);
  check(hydC.hydrologyHash !== hydA.hydrologyHash, 'hydrology hash differs by scale',
    hydA.hydrologyHash + '/' + hydC.hydrologyHash);
  check(hydA.metrics.riverEdgeCount > 0 && hydC.metrics.riverEdgeCount > 0,
    'river net non-empty at both scales');

  const totalMs = Date.now() - t0;
  console.log('INFO 512 core ms=' + tCoreA + '/' + tCoreB
    + ' 1024 core ms=' + tCoreC + ' total ms=' + totalMs);
  check(totalMs < 30000, 'quick-check under 30s', totalMs + 'ms');

  if (failures.length > 0) {
    console.log('N1B_FAIL ' + failures.length);
    process.exit(1);
  }
  console.log('N1B_OK');
}());
