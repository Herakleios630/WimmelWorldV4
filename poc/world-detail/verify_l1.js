(function () {
  'use strict';

  const path = require('path');
  const macroApi = require(path.join(__dirname, 'src', 'macro.js'));
  const hydroApi = require(path.join(__dirname, 'src', 'hydro.js'));
  const reachApi = require(path.join(__dirname, 'src', 'reaches.js'));

  const SEEDS = [7, 8];
  const RESOLUTIONS = [512, 1024];
  const ID_PATTERN = /^r[0-9a-z]+_[0-9a-z]+_[0-9a-z]+$/;
  const C1_MAX_TURN_RAD = 1.15;
  const SIN_TOLERANCE = 0.02;

  const failures = [];
  let checks = 0;

  function check(condition, label, detail) {
    checks++;
    if (!condition) {
      failures.push(label + (detail === undefined ? '' : ' [' + detail + ']'));
      console.log('FAIL ' + label + (detail === undefined ? '' : ' [' + detail + ']'));
    }
  }

  function distance(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function orient(ax, ay, bx, by, cx, cy) {
    const value = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (value > 1e-9) return 1;
    if (value < -1e-9) return -1;
    return 0;
  }

  function onSegment(ax, ay, bx, by, px, py) {
    return px >= Math.min(ax, bx) - 1e-9 && px <= Math.max(ax, bx) + 1e-9
      && py >= Math.min(ay, by) - 1e-9 && py <= Math.max(ay, by) + 1e-9;
  }

  function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
    if ((Math.abs(ax - cx) < 1e-9 && Math.abs(ay - cy) < 1e-9)
      || (Math.abs(ax - dx) < 1e-9 && Math.abs(ay - dy) < 1e-9)
      || (Math.abs(bx - cx) < 1e-9 && Math.abs(by - cy) < 1e-9)
      || (Math.abs(bx - dx) < 1e-9 && Math.abs(by - dy) < 1e-9)) {
      return false;
    }
    const o1 = orient(ax, ay, bx, by, cx, cy);
    const o2 = orient(ax, ay, bx, by, dx, dy);
    const o3 = orient(cx, cy, dx, dy, ax, ay);
    const o4 = orient(cx, cy, dx, dy, bx, by);
    if (o1 !== o2 && o3 !== o4) return true;
    if (o1 === 0 && onSegment(ax, ay, bx, by, cx, cy)) return true;
    if (o2 === 0 && onSegment(ax, ay, bx, by, dx, dy)) return true;
    if (o3 === 0 && onSegment(cx, cy, dx, dy, ax, ay)) return true;
    if (o4 === 0 && onSegment(cx, cy, dx, dy, bx, by)) return true;
    return false;
  }

  function cellKey(cx, cy) {
    return cx * 100003 + cy;
  }

  function selfMinDistance(points, widthM) {
    const x = points.x;
    const y = points.y;
    const n = points.count;
    let min = Infinity;
    if (n <= 64) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 3; j < n; j++) {
          const d = distance(x[i], y[i], x[j], y[j]);
          if (d < min) min = d;
        }
      }
      return min;
    }
    const cell = Math.max(widthM * 3, 12);
    const map = new Map();
    for (let i = 0; i < n; i++) {
      const key = cellKey(Math.floor(x[i] / cell), Math.floor(y[i] / cell));
      let list = map.get(key);
      if (!list) {
        list = [];
        map.set(key, list);
      }
      list.push(i);
    }
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(x[i] / cell);
      const cy = Math.floor(y[i] / cell);
      for (let ox = -2; ox <= 2; ox++) {
        for (let oy = -2; oy <= 2; oy++) {
          const list = map.get(cellKey(cx + ox, cy + oy));
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const j = list[k];
            if (j <= i + 2) continue;
            const d = distance(x[i], y[i], x[j], y[j]);
            if (d < min) min = d;
          }
        }
      }
    }
    return min;
  }

  function selfCrossings(points, widthM) {
    const x = points.x;
    const y = points.y;
    const n = points.count;
    const segs = n - 1;
    let count = 0;
    if (segs <= 64) {
      for (let i = 0; i < segs; i++) {
        for (let j = i + 2; j < segs; j++) {
          if (segmentsCross(x[i], y[i], x[i + 1], y[i + 1],
            x[j], y[j], x[j + 1], y[j + 1])) count++;
        }
      }
      return count;
    }
    const cell = Math.max(widthM * 2, 10);
    const map = new Map();
    for (let i = 0; i < segs; i++) {
      const minX = Math.floor(Math.min(x[i], x[i + 1]) / cell);
      const maxX = Math.floor(Math.max(x[i], x[i + 1]) / cell);
      const minY = Math.floor(Math.min(y[i], y[i + 1]) / cell);
      const maxY = Math.floor(Math.max(y[i], y[i + 1]) / cell);
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cy = minY; cy <= maxY; cy++) {
          const key = cellKey(cx, cy);
          let list = map.get(key);
          if (!list) {
            list = [];
            map.set(key, list);
          }
          list.push(i);
        }
      }
    }
    const seen = new Set();
    for (const list of map.values()) {
      for (let a = 0; a < list.length; a++) {
        for (let b = a + 1; b < list.length; b++) {
          let i = list[a];
          let j = list[b];
          if (i > j) { const t = i; i = j; j = t; }
          if (j <= i + 1) continue;
          const key = i * 100000 + j;
          if (seen.has(key)) continue;
          seen.add(key);
          if (segmentsCross(x[i], y[i], x[i + 1], y[i + 1],
            x[j], y[j], x[j + 1], y[j + 1])) count++;
        }
      }
    }
    return count;
  }

  function reachBBox(reach) {
    const x = reach.points.x;
    const y = reach.points.y;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < reach.points.count; i++) {
      if (x[i] < minX) minX = x[i];
      if (x[i] > maxX) maxX = x[i];
      if (y[i] < minY) minY = y[i];
      if (y[i] > maxY) maxY = y[i];
    }
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  function analyzePair(a, b, threshold, state) {
    const ax = a.points.x;
    const ay = a.points.y;
    const bx = b.points.x;
    const by = b.points.y;
    for (let i = 0; i < a.points.count; i++) {
      for (let j = 0; j < b.points.count; j++) {
        const d = distance(ax[i], ay[i], bx[j], by[j]);
        if (d < state.minDistance) state.minDistance = d;
        if (d < threshold) state.closePairs++;
      }
    }
    for (let i = 0; i < a.points.count - 1; i++) {
      for (let j = 0; j < b.points.count - 1; j++) {
        if (segmentsCross(ax[i], ay[i], ax[i + 1], ay[i + 1],
          bx[j], by[j], bx[j + 1], by[j + 1])) {
          state.crossings++;
        }
      }
    }
  }

  function analyzeConfig(seed, res, macroData, hydro, reachResult, state) {
    check(hydro.hash === macroData.hash, 'hydro hash equals macro hash',
      seed + '/' + res);
    check(hydro.res === res, 'hydro res', hydro.res);

    const nodeById = new Map();
    for (let i = 0; i < hydro.riverNet.nodes.length; i++) {
      nodeById.set(hydro.riverNet.nodes[i].id, hydro.riverNet.nodes[i]);
    }
    const outEdge = new Map();
    const inCount = new Map();
    for (let i = 0; i < hydro.riverNet.edges.length; i++) {
      const edge = hydro.riverNet.edges[i];
      outEdge.set(edge.from, edge);
      inCount.set(edge.to, (inCount.get(edge.to) || 0) + 1);
    }

    const seenEdge = new Set();
    const seenId = new Set();
    let duplicateEdges = 0;
    let duplicateIds = 0;
    let maxTurn = 0;
    let selfCross = 0;
    let selfClose = 0;
    let minSelf = Infinity;
    let lastStartIndex = -1;
    let endpointErrors = 0;
    let chainErrors = 0;
    let c1Errors = 0;
    let phaseErrors = 0;
    let sinErrors = 0;
    let lengthStepErrors = 0;
    const mpp = reachResult.metersPerPixel;

    for (let r = 0; r < reachResult.reaches.length; r++) {
      const reach = reachResult.reaches[r];
      if (seenId.has(reach.id)) duplicateIds++;
      seenId.add(reach.id);
      check(ID_PATTERN.test(reach.id), 'stable reach id pattern', reach.id);
      check(reach.startIndex > lastStartIndex, 'deterministic reach order', reach.id);
      lastStartIndex = reach.startIndex;
      check(reach.order >= 1, 'reach order positive', reach.id);

      const start = nodeById.get(reach.startNodeId);
      const end = nodeById.get(reach.endNodeId);
      check(!!start && !!end, 'reach endpoints resolve', reach.id);
      if (!start || !end) continue;
      check(outEdge.has(start.id) && (inCount.get(start.id) || 0) !== 1,
        'start anchored at source/junction', reach.id);
      const endIn = inCount.get(end.id) || 0;
      check(endIn !== 1 || !outEdge.has(end.id) || end.kind === 'outlet'
        || end.downstream === null, 'end anchored at junction/source/outlet', reach.id);

      for (let i = 0; i < reach.edgeIds.length; i++) {
        const edge = outEdge.get(reach.nodeIds[i]);
        if (!edge || edge.id !== reach.edgeIds[i]
          || edge.to !== reach.nodeIds[i + 1]) chainErrors++;
        if (seenEdge.has(edge ? edge.id : reach.edgeIds[i])) duplicateEdges++;
        if (edge) seenEdge.add(edge.id);
      }

      const x = reach.points.x;
      const y = reach.points.y;
      const n = reach.points.count;
      if (n < 2) {
        lengthStepErrors++;
        continue;
      }
      const startDx = x[0] - start.x * mpp;
      const startDy = y[0] - start.y * mpp;
      const endDx = x[n - 1] - end.x * mpp;
      const endDy = y[n - 1] - end.y * mpp;
      if (Math.hypot(startDx, startDy) > 1e-6
        || Math.hypot(endDx, endDy) > 1e-6) endpointErrors++;

      let prevAngle = null;
      for (let i = 1; i < n; i++) {
        const dx = x[i] - x[i - 1];
        const dy = y[i] - y[i - 1];
        const step = Math.hypot(dx, dy);
        if (!(step > 1e-9)) {
          lengthStepErrors++;
          continue;
        }
        const angle = Math.atan2(dy, dx);
        if (prevAngle !== null) {
          let turn = angle - prevAngle;
          while (turn > Math.PI) turn -= Math.PI * 2;
          while (turn < -Math.PI) turn += Math.PI * 2;
          const abs = Math.abs(turn);
          if (abs > maxTurn) maxTurn = abs;
          if (abs > C1_MAX_TURN_RAD) c1Errors++;
        }
        prevAngle = angle;
      }

      const meander = reach.meander;
      const wavelengthOk = meander.wavelengthM >= reachApi.WAVELENGTH_MIN_WIDTHS * reach.widthM - 1e-6
        && meander.wavelengthM <= reachApi.WAVELENGTH_MAX_WIDTHS * reach.widthM + 1e-6;
      const amplitudeOk = meander.amplitudeM >= 0
        && meander.amplitudeM <= 0.30 * meander.wavelengthM + 1e-6;
      if (!wavelengthOk || !amplitudeOk || !isFinite(meander.phase)
        || (meander.side !== 1 && meander.side !== -1)) phaseErrors++;

      if (reach.eligible) {
        if (reach.sinuosity < reachApi.SINUOSITY_MIN - SIN_TOLERANCE
          || reach.sinuosity > reachApi.SINUOSITY_MAX + SIN_TOLERANCE) sinErrors++;
      }

      const minSelfReach = selfMinDistance(reach.points, reach.widthM);
      if (minSelfReach < minSelf) minSelf = minSelfReach;
      if (minSelfReach < reach.widthM * 0.75) selfClose++;
      selfCross += selfCrossings(reach.points, reach.widthM);
    }

    check(duplicateIds === 0, 'reach ids unique', duplicateIds);
    check(duplicateEdges === 0, 'river edge assigned once', duplicateEdges);
    check(chainErrors === 0, 'reach edge chain aligns with node chain', chainErrors);
    check(endpointErrors === 0, 'reach endpoints exact at nodes', endpointErrors);
    check(lengthStepErrors === 0, 'reach centerline has no zero steps', lengthStepErrors);
    check(c1Errors === 0, 'reach centerline C1 turn bound', c1Errors);
    check(phaseErrors === 0, 'single meander phase/side per reach', phaseErrors);
    check(selfCross === 0, 'no reach self-crossings', selfCross);
    check(selfClose === 0, 'reach self minimum clearance', selfClose);
    check(sinErrors === 0, 'sinuosity inside target band', sinErrors);
    check(seenEdge.size === hydro.riverNet.edges.length,
      'reaches cover all river edges', seenEdge.size + '/' + hydro.riverNet.edges.length);

    const idList = reachResult.reaches.map(function (reach) { return reach.id; })
      .sort().join(',');
    return { idList: idList, maxTurn: maxTurn, minSelf: minSelf };
  }

  function interReach(reaches, state) {
    const boxes = new Array(reaches.length);
    for (let i = 0; i < reaches.length; i++) {
      const box = reachBBox(reaches[i]);
      box.reach = reaches[i];
      boxes[i] = box;
    }
    boxes.sort(function (a, b) { return a.minX - b.minX; });
    const active = [];
    const margin = 22;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      let write = 0;
      for (let a = 0; a < active.length; a++) {
        if (active[a].maxX + margin >= box.minX) active[write++] = active[a];
      }
      active.length = write;
      for (let a = 0; a < active.length; a++) {
        const other = active[a];
        const ra = other.reach;
        const rb = box.reach;
        if (ra.startNodeId === rb.startNodeId || ra.endNodeId === rb.endNodeId
          || ra.startNodeId === rb.endNodeId || ra.endNodeId === rb.startNodeId) {
          continue;
        }
        const threshold = 0.5 * (ra.widthM + rb.widthM) + 1;
        if (other.maxY + threshold < box.minY || box.maxY + threshold < other.minY) continue;
        analyzePair(ra, rb, threshold, state);
      }
      active.push(box);
    }
  }

  function runConfig(seed, res) {
    const t0 = Date.now();
    const macroData = macroApi.buildMacro(seed, res);
    const macroHashBefore = macroData.hash;
    const hydroA = hydroApi.buildHydro(macroData);
    const reachA = reachApi.buildReaches(hydroA, macroData);
    const hydroB = hydroApi.buildHydro(macroData);
    const reachB = reachApi.buildReaches(hydroB, macroData);
    const macroHashAfter = macroData.hash;
    const label = 'seed=' + seed + ' res=' + res;

    check(macroHashAfter === macroHashBefore, 'macro hash unchanged', label);
    check(reachA.hash === reachB.hash, 'reach hash deterministic', label);
    check(hydroA.hydrologyHash === hydroB.hydrologyHash,
      'hydrology hash deterministic', label);
    check(reachA.reaches.length === reachB.reaches.length,
      'reach count deterministic', label);
    const checksBefore = checks;

    const state = { minDistance: Infinity, crossings: 0, closePairs: 0 };
    const cfg = analyzeConfig(seed, res, macroData, hydroA, reachA, state);
    interReach(reachA.reaches, state);

    const idsA = reachA.reaches.map(function (reach) { return reach.id; }).join(',');
    const idsB = reachB.reaches.map(function (reach) { return reach.id; }).join(',');
    check(idsA === idsB, 'reach ids deterministic', label);
    check(state.crossings === 0, 'no reach crossings between reaches', state.crossings);
    check(state.closePairs === 0, 'minimum distance between reaches', state.closePairs);

    const minDistance = Math.min(cfg.minSelf, state.minDistance);
    const m = reachA.metrics;
    console.log('INFO seed=' + seed + ' res=' + res
      + ' reaches=' + m.reachCount
      + ' riverEdges=' + hydroA.riverNet.edges.length
      + ' lengthsM=' + m.lengthMinM.toFixed(1) + '/' + m.lengthMeanM.toFixed(1)
      + '/' + m.lengthMaxM.toFixed(1)
      + ' sinuosity=' + m.sinuosityMin.toFixed(3) + '/' + m.sinuosityMean.toFixed(3)
      + '/' + m.sinuosityMax.toFixed(3)
      + ' eligible=' + m.eligibleCount
      + ' baseSinuous=' + m.baseSinuousCount
      + ' widthsM=' + m.widthMinM.toFixed(1) + '/' + m.widthMaxM.toFixed(1)
      + ' crossings=' + (state.crossings)
      + ' minDistanceM=' + (isFinite(minDistance) ? minDistance.toFixed(2) : 'n/a')
      + ' maxTurnRad=' + cfg.maxTurn.toFixed(3)
      + ' hydro=' + hydroA.hydrologyHash
      + ' reach=' + reachA.hash
      + ' ms=' + (Date.now() - t0)
      + ' checks=' + (checks - checksBefore));
  }

  for (let s = 0; s < SEEDS.length; s++) {
    for (let r = 0; r < RESOLUTIONS.length; r++) {
      runConfig(SEEDS[s], RESOLUTIONS[r]);
    }
  }

  if (failures.length > 0) {
    console.log('L1_FAIL failures=' + failures.length + ' checks=' + checks);
    process.exitCode = 1;
  } else {
    console.log('L1_OK checks=' + checks);
  }
})();
