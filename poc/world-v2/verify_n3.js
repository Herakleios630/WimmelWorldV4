(function () {
  'use strict';

  const path = require('path');
  const terrainCore = require(path.join(__dirname, 'terrain-core.js'));
  const hydro = require(path.join(__dirname, 'hydrology.js'));
  const riverNetwork = require(path.join(__dirname, 'river', 'network.js'));
  const riverTopology = require(path.join(__dirname, 'river', 'topology.js'));
  const riverMeander = require(path.join(__dirname, 'river', 'meander.js'));

  const SEED = 7;
  const failures = [];
  function check(condition, label, detail) {
    if (!condition) {
      failures.push(label + (detail === undefined ? '' : ' [' + detail + ']'));
      console.log('FAIL ' + label + (detail === undefined ? '' : ' [' + detail + ']'));
    }
  }

  function orientation(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }

  function onSegment(ax, ay, bx, by, px, py) {
    return px >= Math.min(ax, bx) - 1e-9 && px <= Math.max(ax, bx) + 1e-9
      && py >= Math.min(ay, by) - 1e-9 && py <= Math.max(ay, by) + 1e-9;
  }

  function segmentsIntersect(a, b, c, d) {
    const o1 = orientation(a.x, a.y, b.x, b.y, c.x, c.y);
    const o2 = orientation(a.x, a.y, b.x, b.y, d.x, d.y);
    const o3 = orientation(c.x, c.y, d.x, d.y, a.x, a.y);
    const o4 = orientation(c.x, c.y, d.x, d.y, b.x, b.y);
    if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0))
      && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
    if (Math.abs(o1) < 1e-12 && onSegment(a.x, a.y, b.x, b.y, c.x, c.y)) return true;
    if (Math.abs(o2) < 1e-12 && onSegment(a.x, a.y, b.x, b.y, d.x, d.y)) return true;
    if (Math.abs(o3) < 1e-12 && onSegment(c.x, c.y, d.x, d.y, a.x, a.y)) return true;
    if (Math.abs(o4) < 1e-12 && onSegment(c.x, c.y, d.x, d.y, b.x, b.y)) return true;
    return false;
  }

  function selfIntersections(points) {
    let count = 0;
    const segments = points.length - 1;
    for (let i = 0; i < segments; i++) {
      for (let j = i + 2; j < segments; j++) {
        if (segmentsIntersect(points[i], points[i + 1], points[j], points[j + 1])) {
          count++;
        }
      }
    }
    return count;
  }

  function maxLateral(edge, from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const chord = Math.hypot(dx, dy);
    if (chord <= 1e-9) return 0;
    const nx = -dy / chord;
    const ny = dx / chord;
    let best = 0;
    for (let i = 0; i < edge.points.length; i++) {
      const px = edge.points[i].x - from.x;
      const py = edge.points[i].y - from.y;
      const lateral = Math.abs(px * nx + py * ny);
      if (lateral > best) best = lateral;
    }
    return best;
  }

  function analyze(meander, solved, tag) {
    check(meander.edges.length === solved.edges.length, tag + ' edge count matches',
      meander.edges.length + '/' + solved.edges.length);
    check(JSON.stringify(meander.edgeIds) === JSON.stringify(solved.edgeIds),
      tag + ' edge ids stable');
    check(/^[0-9a-f]{8}$/.test(meander.meanderHash), tag + ' meander hash format',
      meander.meanderHash);

    const nodeById = new Map();
    for (const node of solved.nodes) nodeById.set(node.id, node);
    const incoming = new Map();
    let pointCount = 0;
    let straightShare = 0;
    let sinMin = Infinity;
    let sinMax = -Infinity;
    let sinSum = 0;
    let selfCount = 0;
    let amplitudeViolations = 0;
    let maxLatRatio = 0;

    for (const edge of meander.edges) {
      const from = nodeById.get(edge.from);
      const to = nodeById.get(edge.to);
      check(!!from && !!to, tag + ' edge endpoints resolve', edge.id);
      if (!from || !to) continue;
      check(edge.points.length >= 2, tag + ' polyline has points', edge.id);
      check(edge.points.length === edge.halfWaves * meander.metrics.samplesPerHalfWave + 1,
        tag + ' polyline sampling', edge.id);
      const first = edge.points[0];
      const last = edge.points[edge.points.length - 1];
      check(first.x === from.x && first.y === from.y,
        tag + ' start endpoint exact', edge.id);
      check(last.x === to.x && last.y === to.y,
        tag + ' end endpoint exact', edge.id);
      check(edge.side === 1 || edge.side === -1, tag + ' side deterministic', edge.id);
      check(edge.phase === (edge.side > 0 ? 0 : Math.PI), tag + ' phase matches side', edge.id);
      check(Number.isInteger(edge.halfWaves) && edge.halfWaves >= 2 && edge.halfWaves <= 5,
        tag + ' half waves in range', edge.id);
      check(isFinite(edge.amplitude) && edge.amplitude >= 0,
        tag + ' amplitude non-negative', edge.id);
      check(edge.targetSinuosity >= 1.2 && edge.targetSinuosity <= 1.5,
        tag + ' target sinuosity in band', edge.id + ' ' + edge.targetSinuosity);
      check(edge.sinuosity >= 0.999 && edge.sinuosity <= 1.5,
        tag + ' sinuosity in band', edge.id + ' ' + edge.sinuosity.toFixed(4));
      if (edge.straight) {
        check(edge.amplitude === 0, tag + ' straight amplitude zero', edge.id);
      }
      check(!Object.prototype.hasOwnProperty.call(edge, 'display'),
        tag + ' no display', edge.id);
      check(!Object.prototype.hasOwnProperty.call(edge, 'active'),
        tag + ' no active', edge.id);
      check(!Object.prototype.hasOwnProperty.call(edge, 'height')
        && !Object.prototype.hasOwnProperty.call(edge, 'profile')
        && !Object.prototype.hasOwnProperty.call(edge, 'water'),
        tag + ' no height/profile/water', edge.id);
      const lat = maxLateral(edge, from, to);
      const ratio = edge.amplitude > 0 ? lat / edge.amplitude : 0;
      if (ratio > maxLatRatio) maxLatRatio = ratio;
      if (edge.amplitude > 0 && ratio < 0.98) amplitudeViolations++;
      if (edge.sinuosity < 1.05) straightShare++;
      if (edge.sinuosity < sinMin) sinMin = edge.sinuosity;
      if (edge.sinuosity > sinMax) sinMax = edge.sinuosity;
      sinSum += edge.sinuosity;
      pointCount += edge.points.length;
      const crossings = selfIntersections(edge.points);
      if (crossings > 0) {
        selfCount += crossings;
        check(false, tag + ' edge has no self intersection', edge.id + ' ' + crossings);
      }
      let list = incoming.get(edge.to);
      if (!list) {
        list = [];
        incoming.set(edge.to, list);
      }
      list.push(edge);
    }

    let confluences = 0;
    for (const entry of incoming) {
      if (entry[1].length < 2) continue;
      confluences++;
      const node = nodeById.get(entry[0]);
      for (const edge of entry[1]) {
        const last = edge.points[edge.points.length - 1];
        check(last.x === node.x && last.y === node.y,
          tag + ' confluence endpoints exact', edge.id + '->' + node.id);
      }
    }
    check(confluences > 0, tag + ' confluences exist', confluences);
    check(amplitudeViolations === 0, tag + ' full amplitude sampled',
      amplitudeViolations + ' edges, max ratio ' + maxLatRatio.toFixed(4));
    check(selfCount === 0, tag + ' no self intersections total', selfCount);
    const straightShareRatio = straightShare / Math.max(1, meander.edges.length);
    const sinuosityMean = sinSum / Math.max(1, meander.edges.length);
    check(straightShareRatio <= 0.02, tag + ' straight share small',
      straightShareRatio.toFixed(4));
    check(sinuosityMean >= 1.20, tag + ' mean sinuosity', sinuosityMean.toFixed(4));
    check(pointCount === meander.metrics.pointCount, tag + ' point count metric',
      pointCount + '/' + meander.metrics.pointCount);

    console.log('INFO ' + tag + ' edges=' + meander.edges.length
      + ' points=' + pointCount
      + ' sinuosity=' + sinMin.toFixed(3) + '/' + sinuosityMean.toFixed(3)
      + '/' + sinMax.toFixed(3)
      + ' straightShare=' + straightShareRatio.toFixed(4)
      + ' selfIntersections=' + selfCount
      + ' confluences=' + confluences
      + ' conflictsBefore=' + meander.metrics.crossConflictsBefore
      + ' resolvedByPhase=' + meander.metrics.resolvedByPhase
      + ' resolvedByAmplitude=' + meander.metrics.resolvedByAmplitude
      + ' straightFallback=' + meander.metrics.straightFallback
      + ' repairIterations=' + meander.metrics.repairIterations
      + ' repairChanged=' + meander.metrics.repairChanged
      + ' clusterComponents=' + meander.metrics.clusterComponents
      + ' clusterRepaired=' + meander.metrics.clusterRepaired
      + ' clusterIterations=' + meander.metrics.clusterIterations
      + ' unresolved=' + meander.metrics.unresolvedConflicts
      + ' measuredMinClearanceM=' + meander.metrics.measuredMinClearanceM.toFixed(3)
      + ' crossCheckMs=' + meander.metrics.crossCheckMs
      + ' meanderHash=' + meander.meanderHash);
    return sinuosityMean;
  }

  function verifyCross(tag, meander, solved) {
    const cross = riverMeander.crossCheck(meander, solved, {});
    check(cross.crossConflicts === 0, tag + ' cross conflicts zero',
      cross.crossConflicts);
    check(cross.crossIntersections === 0, tag + ' cross intersections zero',
      cross.crossIntersections);
    console.log('INFO ' + tag + ' crossConflicts=' + cross.crossConflicts
      + ' crossIntersections=' + cross.crossIntersections
      + ' crossMinClearanceM=' + cross.minClearanceM.toFixed(3)
      + ' crossCheckMs=' + cross.crossCheckMs);
    return cross;
  }

  const t0 = Date.now();
  console.log('build 512 #1');
  const coreA = terrainCore.buildTerrainCore({ seed: SEED, res: 512 });
  const hydA = hydro.makeHydrology(coreA, {});
  const netA = riverNetwork.makeRiverNetwork(hydA, {});
  const solvedA = riverTopology.makeRiverTopology(netA, {});
  const tMeanderA = Date.now();
  const meanderA = riverMeander.makeMeander(solvedA, { seed: coreA.seed });
  const meanderMsA = Date.now() - tMeanderA;
  analyze(meanderA, solvedA, '512');
  verifyCross('512', meanderA, solvedA);

  console.log('build 512 #2 (determinism)');
  const meanderA2 = riverMeander.makeMeander(solvedA, { seed: coreA.seed });
  check(meanderA2.meanderHash === meanderA.meanderHash, 'meander hash deterministic 512',
    meanderA.meanderHash + '/' + meanderA2.meanderHash);
  check(JSON.stringify(meanderA2.edgeIds) === JSON.stringify(meanderA.edgeIds),
    'meander edge ids deterministic 512');
  check(meanderA2.edges.every(function (edge, i) {
    const other = meanderA.edges[i];
    return edge.side === other.side && edge.halfWaves === other.halfWaves
      && edge.phase === other.phase && edge.sinuosity === other.sinuosity;
  }), 'meander parameters deterministic 512');

  const meanderSeed8 = riverMeander.makeMeander(solvedA, { seed: coreA.seed + 1 });
  check(meanderSeed8.meanderHash !== meanderA.meanderHash,
    'meander hash depends on seed', meanderA.meanderHash + '/' + meanderSeed8.meanderHash);

  console.log('build 1024');
  const coreB = terrainCore.buildTerrainCore({ seed: SEED, res: 1024 });
  const hydB = hydro.makeHydrology(coreB, {});
  const netB = riverNetwork.makeRiverNetwork(hydB, {});
  const solvedB = riverTopology.makeRiverTopology(netB, {});
  const meanderB = riverMeander.makeMeander(solvedB, { seed: coreB.seed });
  analyze(meanderB, solvedB, '1024');
  verifyCross('1024', meanderB, solvedB);

  check(coreA.res === 512 && coreB.res === 1024, 'resolution 512/1024',
    coreA.res + '/' + coreB.res);
  check(meanderA.meanderHash !== meanderB.meanderHash, 'meander hash differs by scale');

  const totalMs = Date.now() - t0;
  console.log('INFO timings totalMs=' + totalMs
    + ' meander512Ms=' + meanderMsA
    + ' meander1024Ms=' + meanderB.metrics.buildMs);
  check(totalMs < 30000, 'quick-check under 30s', totalMs + 'ms');

  if (failures.length > 0) {
    console.log('N3_FAIL ' + failures.length);
    process.exit(1);
  }
  console.log('N3_OK');
}());
