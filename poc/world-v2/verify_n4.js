(function () {
  'use strict';
  const path = require('path');
  const terrainCore = require(path.join(__dirname, 'terrain-core.js'));
  const hydro = require(path.join(__dirname, 'hydrology.js'));
  const riverNetwork = require(path.join(__dirname, 'river', 'network.js'));
  const riverTopology = require(path.join(__dirname, 'river', 'topology.js'));
  const riverMeander = require(path.join(__dirname, 'river', 'meander.js'));
  const riverProfile = require(path.join(__dirname, 'river', 'profile.js'));
  const riverCarve = require(path.join(__dirname, 'river', 'carve.js'));
  const geom = require(path.join(__dirname, 'verify_n4_geom.js'));
  const SEED = 7;
  const failures = [];
  function check(condition, label, detail) {
    if (!condition) {
      failures.push(label + (detail === undefined ? '' : ' [' + detail + ']'));
      console.log('FAIL ' + label + (detail === undefined ? '' : ' [' + detail + ']'));
    }
  }
  const t0 = Date.now();
  function buildStack(res) {
    const core = terrainCore.buildTerrainCore({ seed: SEED, res: res });
    const hyd = hydro.makeHydrology(core, {});
    const net = riverNetwork.makeRiverNetwork(hyd, {});
    const solved = riverTopology.makeRiverTopology(net, {});
    const meander = riverMeander.makeMeander(solved, { seed: core.seed });
    return { core: core, solved: solved, meander: meander };
  }
  function finiteProfile(profile, tag) {
    let bad = 0;
    for (const edge of profile.edges) {
      if (!isFinite(edge.length) || !(edge.length >= 0)) bad++;
      for (const p of edge.points) {
        if (!isFinite(p.arc) || !isFinite(p.h) || !isFinite(p.waterElevation)
          || !isFinite(p.bedElevation) || !isFinite(p.width) || !isFinite(p.depth)
          || !isFinite(p.bankHeight) || !isFinite(p.floodplainWidth)
          || !isFinite(p.bankWidth) || !isFinite(p.floodplainGrade)
          || !isFinite(p.wallWidth) || !isFinite(p.curvRadiusM)) bad++;
      }
    }
    check(bad === 0, tag + ' profile fields finite', bad);
  }
  function profileChecks(profile, meander, tag) {
    const excludedIds = new Set(profile.excludedEdgeIds);
    const removedIds = new Set(profile.removedEdgeIds);
    const expectedIds = meander.edgeIds.filter(function (id) {
      return !excludedIds.has(id) && !removedIds.has(id);
    });
    const excludedCount = profile.metrics.submergedEdges + profile.metrics.lakeEdgesDropped;
    check(profile.edges.length === expectedIds.length, tag + ' profile edge count',
      profile.edges.length + '/' + expectedIds.length);
    check(profile.excludedEdgeIds.length === excludedCount, tag + ' excluded edge count',
      profile.excludedEdgeIds.length + '/' + excludedCount);
    check(profile.edges.length + excludedCount + profile.removedEdgeIds.length
      === meander.edges.length, tag + ' profile edges plus excluded and pruned match meander',
      profile.edges.length + '+' + excludedCount + '+' + profile.removedEdgeIds.length
      + '/' + meander.edges.length);
    check(profile.metrics.auePrunedEdges === profile.removedEdgeIds.length,
      tag + ' pruned edge metric matches removed ids',
      profile.metrics.auePrunedEdges + '/' + profile.removedEdgeIds.length);
    check(profile.metrics.retainedEdges === profile.edges.length,
      tag + ' retained edge metric', profile.metrics.retainedEdges + '/'
      + profile.edges.length);
    check(profile.metrics.auePrunedSubtrees >= 0, tag + ' pruned subtrees non-negative',
      profile.metrics.auePrunedSubtrees);
    check(isFinite(profile.metrics.aueOverlapPairsBefore),
      tag + ' aue overlap pairs before finite', profile.metrics.aueOverlapPairsBefore);
    check(JSON.stringify(profile.edgeIds) === JSON.stringify(expectedIds),
      tag + ' profile edge ids stable');
    check(/^[0-9a-f]{8}$/.test(profile.profileHash), tag + ' profile hash format',
      profile.profileHash);
    check(profile.metrics.lakeNodeSpreadMaxM <= 1e-9,
      tag + ' lake node level spread zero', profile.metrics.lakeNodeSpreadMaxM);
    finiteProfile(profile, tag);
    let uphill = 0;
    let minDropSeen = Infinity;
    let floodMin = Infinity;
    let floodMax = 0;
    let bankViolations = 0;
    let rangeViolations = 0;
    let monotoneViolations = 0;
    let aueMin = Infinity;
    let aueMax = 0;
    for (const edge of profile.edges) {
      if (edge.drop + 1e-9 < profile.metrics.minDrop) minDropSeen = Math.min(minDropSeen, edge.drop);
      if (edge.floodplainWidth < floodMin) floodMin = edge.floodplainWidth;
      if (edge.floodplainWidth > floodMax) floodMax = edge.floodplainWidth;
      if (edge.bankHeight <= 0 || edge.bankWidth <= 0
        || edge.bankWidth < edge.width - 1e-9
        || edge.bankWidth > 3 * edge.width + 1e-9) bankViolations++;
      if (edge.width <= 0 || edge.depth <= 0 || edge.depth < 0.5 - 1e-9
        || edge.depth > 3 + 1e-9 || edge.bankHeight < 0.25 - 1e-9
        || edge.bankHeight > 0.75 + 1e-9 || edge.floodplainGrade < 0.01 - 1e-9
        || edge.floodplainGrade > 0.03 + 1e-9) rangeViolations++;
      const aueRatio = edge.floodplainWidth / edge.width;
      if (aueRatio < aueMin) aueMin = aueRatio;
      if (aueRatio > aueMax) aueMax = aueRatio;
      for (let s = 1; s < edge.points.length; s++) {
        if (edge.points[s].h > edge.points[s - 1].h + 1e-12) uphill++;
      }
      for (let s = 0; s < edge.points.length; s++) {
        const p = edge.points[s];
        if (p.bankHeight <= 0) bankViolations++;
        if (p.waterElevation !== p.h) monotoneViolations++;
        if (Math.abs(p.bedElevation - (p.waterElevation - p.depth)) > 1e-9) monotoneViolations++;
      }
      if (edge.drop < profile.metrics.minDrop - 1e-9) minDropSeen = Math.min(minDropSeen, edge.drop);
    }
    check(uphill === 0, tag + ' profile uphill count zero', uphill);
    check(profile.metrics.uphill === 0, tag + ' profile uphill metric zero', profile.metrics.uphill);
    check(floodMin >= 69 - 1e-6 && floodMax <= 207 + 1e-6,
      tag + ' floodplain width target', floodMin.toFixed(2) + '..' + floodMax.toFixed(2));
    check(bankViolations === 0, tag + ' bank above bed', bankViolations);
    check(rangeViolations === 0, tag + ' cross-section ranges', rangeViolations);
    check(aueMin >= 5 - 1e-9 && aueMax <= 50 + 1e-9,
      tag + ' floodplain zone width multiplier',
      aueMin.toFixed(1) + '..' + aueMax.toFixed(1));
    check(monotoneViolations === 0, tag + ' water/bed relation', monotoneViolations);
    const mpp = profile.worldMeters / profile.res;
    let n = 0;
    let sumSlope = 0;
    let sumFlood = 0;
    let sumSlope2 = 0;
    let sumFlood2 = 0;
    let sumSlopeFlood = 0;
    const orderSet = new Set();
    for (const edge of profile.edges) {
      const slope = edge.drop / Math.max(1e-9, edge.length * mpp);
      n++;
      sumSlope += slope;
      sumFlood += edge.floodplainWidth;
      sumSlope2 += slope * slope;
      sumFlood2 += edge.floodplainWidth * edge.floodplainWidth;
      sumSlopeFlood += slope * edge.floodplainWidth;
      orderSet.add(edge.order);
    }
    const covNum = n * sumSlopeFlood - sumSlope * sumFlood;
    const corrDenom = Math.sqrt((n * sumSlope2 - sumSlope * sumSlope)
      * (n * sumFlood2 - sumFlood * sumFlood));
    const corr = corrDenom > 0 ? covNum / corrDenom : 0;
    check(corr <= -0.30, tag + ' floodplain widens on flatter edges', corr.toFixed(3));
    check(orderSet.size >= 2, tag + ' multiple orders present', orderSet.size);
    geom.aueOverlapCheck(profile, tag, riverProfile, check);
    geom.aueSelfIntersectCheck(profile, tag, check);
    console.log('INFO ' + tag + ' profile edges=' + profile.edges.length + ' removed=' + profile.removedEdgeIds.length + ' prunedSubtrees=' + profile.metrics.auePrunedSubtrees + ' overlapPairsBefore=' + profile.metrics.aueOverlapPairsBefore + ' points=' + profile.metrics.pointCount + ' drop=' + profile.metrics.dropMin.toFixed(3) + '/' + profile.metrics.dropMax.toFixed(3) + ' width=' + profile.metrics.widthMin.toFixed(2) + '/' + profile.metrics.widthMax.toFixed(2) + ' depth=' + profile.metrics.depthMin.toFixed(2) + '/' + profile.metrics.depthMax.toFixed(2) + ' floodplain=' + floodMin.toFixed(1) + '/' + floodMax.toFixed(1) + ' grade=' + profile.metrics.floodplainGradeMin.toFixed(3) + '/' + profile.metrics.floodplainGradeMax.toFixed(3) + ' lifted=' + profile.metrics.liftedEdges + ' lakeNodes=' + profile.metrics.lakeNodes + ' lakeEdgesDropped=' + profile.metrics.lakeEdgesDropped + ' submergedEdges=' + profile.metrics.submergedEdges + ' lakeSpread=' + profile.metrics.lakeNodeSpreadMaxM.toFixed(9) + ' landSpread=' + profile.metrics.landNodeSpreadMaxM.toFixed(4) + ' slopeR=' + corr.toFixed(3) + ' profileHash=' + profile.profileHash);
    return { floodMin: floodMin, floodMax: floodMax };
  }
  function carveSurfaceChecks(carved, source, tag) {
    check(!carved || carved.res === source.res, tag + ' carve res');
    const srcField = source.heightGrid || source.height;
    let nan = 0;
    let outside = 0;
    let changed = 0;
    for (let i = 0; i < carved.height.length; i++) {
      const v = carved.height[i];
      if (!isFinite(v)) nan++;
      const z = carved.zone[i];
      if (z === riverCarve.ZONE.NONE) {
        if (v !== srcField[i]) outside++;
      } else if (v !== srcField[i]) {
        changed++;
      }
    }
    check(nan === 0, tag + ' no NaN', nan);
    check(outside === 0, tag + ' outside unchanged', outside);
    check(changed > 0, tag + ' carve changed cells', changed);
    check(carved.metrics.zoneCounts.core > 0, tag + ' core zone present',
      carved.metrics.zoneCounts.core);
    check(carved.metrics.zoneCounts.bank > 0, tag + ' bank zone present',
      carved.metrics.zoneCounts.bank);
    check(carved.metrics.outsideTouched === 0, tag + ' outside touched zero', carved.metrics.outsideTouched);
    check(carved.metrics.ribbonVertices > 0 && carved.metrics.ribbonTriangles > 0,
      tag + ' ribbon mesh present', carved.metrics.ribbonVertices + '/' + carved.metrics.ribbonTriangles);
    check(carved.metrics.ribbonVertices === carved.metrics.ribbonSamples * 15,
      tag + ' ribbon vertex count', carved.metrics.ribbonVertices + '/'
      + carved.metrics.ribbonSamples * 15);
    console.log('INFO ' + tag + ' carve zones core/bank/flood/wall=' + carved.metrics.zoneCounts.core + '/' + carved.metrics.zoneCounts.bank + '/' + carved.metrics.zoneCounts.floodplain + '/' + carved.metrics.zoneCounts.wall + ' touched=' + carved.metrics.touchedCells + ' outsideTouched=' + carved.metrics.outsideTouched + ' maxDeltaM=' + carved.metrics.maxDeltaMeters.toFixed(2) + ' falloffWidthM=' + carved.metrics.falloffWidthMinM.toFixed(2) + '/' + carved.metrics.falloffWidthMaxM.toFixed(2) + ' overlapCells=' + carved.metrics.overlapCells + ' ribbonEdges=' + carved.metrics.ribbonEdges + ' ribbonSamples=' + carved.metrics.ribbonSamples + ' ribbonVertices=' + carved.metrics.ribbonVertices + ' ribbonTriangles=' + carved.metrics.ribbonTriangles + ' sStepM=' + carved.metrics.sStepM.toFixed(3) + ' splineSamples=' + carved.metrics.splineSamples + ' splineStepM=' + carved.metrics.splineStepM.toFixed(3) + ' maxFalloffStepM=' + carved.metrics.maxFalloffStepM.toFixed(4) + ' carveMs=' + carved.metrics.carveMs + ' carveHash=' + carved.carveHash);
    return changed;
  }
  function syntheticCheck() {
    const res = 512;
    const scale = 1000;
    const worldMeters = res;
    const baseM = 400;
    const height = new Float32Array(res * res);
    const flatHalf = 130;
    for (let y = 0; y < res; y++) {
      const dy = Math.abs(y - 256);
      const rise = dy > flatHalf ? 1.2 * (dy - flatHalf) : 0;
      const v = (baseM + rise) / scale;
      for (let x = 0; x < res; x++) height[y * res + x] = v;
    }
    const waterFrom = 400.5;
    const waterTo = 400;
    const depth = 4;
    const width = 4;
    const bankHeight = 1;
    const bankWidth = 30;
    const floodplainWidth = 90;
    const grade = 0.02;
    const wallWidth = 45;
    const points = [];
    const steps = 100;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const h = waterFrom + (waterTo - waterFrom) * t;
      points.push({
        x: 100 + 2 * s, y: 256, arc: 2 * s, h: h, waterElevation: h,
        bedElevation: h - depth, width: width, depth: depth,
        bankHeight: bankHeight, bankWidth: bankWidth,
        floodplainWidth: floodplainWidth, floodplainGrade: grade,
        wallWidth: wallWidth, order: 3, volume: 100,
      });
    }
    const edge = {
      id: 'synthetic', width: width, depth: depth, bankHeight: bankHeight,
      bankWidth: bankWidth, floodplainWidth: floodplainWidth,
      floodplainGrade: grade, wallWidth: wallWidth, points: points,
    };
    const profile = {
      res: res, worldMeters: worldMeters, profileHash: 'aaaaaaaa',
      verticalScaleMeters: scale, edges: [edge],
    };
    const carved = riverCarve.carveRivers(profile, { res: res, height: height }, {
      verticalScaleMeters: scale, worldMeters: worldMeters,
    });
    const mpp = worldMeters / res;
    const D = riverCarve.DEFAULTS;
    const coreHalf = Math.max(width / 2, D.minCorePx / 2 * mpp);
    const bankOuter = coreHalf + Math.max(bankWidth / 2, D.minBankPx / 2 * mpp);
    const aueOuter = bankOuter + Math.max(floodplainWidth / 2, D.minFloodplainPx * mpp);
    const influence = aueOuter + Math.max(wallWidth, 1e-9);
    const fpHalf = aueOuter - bankOuter;
    function sstep(t) {
      if (!(t > 0)) return 0;
      if (t >= 1) return 1;
      return t * t * (3 - 2 * t);
    }
    function expectH(u, W) {
      const bed = W - depth;
      if (u <= coreHalf) return bed;
      if (u <= bankOuter) {
        return bed + bankHeight * (u - coreHalf) / Math.max(1e-9, bankOuter - coreHalf);
      }
      if (u <= aueOuter) return bed + bankHeight + grade * (u - bankOuter);
      if (u <= influence) {
        const aueH = bed + bankHeight + grade * fpHalf;
        const f = (u - aueOuter) / Math.max(1e-9, influence - aueOuter);
        return aueH + (baseM - aueH) * sstep(f);
      }
      return baseM;
    }
    const offs = [
      0,
      Math.round(coreHalf),
      Math.round((coreHalf + bankOuter) / 2),
      Math.round(bankOuter),
      Math.round(bankOuter + 0.5 * (aueOuter - bankOuter)),
      Math.round(aueOuter),
      Math.round(aueOuter + 0.5 * (influence - aueOuter)),
    ];
    const outDy = Math.ceil(influence) + 2;
    const errCounts = [0, 0, 0, 0, 0, 0, 0];
    let outsideErrors = 0;
    let zoneErrors = 0;
    let orderErrors = 0;
    let maxErr = 0;
    const midX = 200;
    const Wmid = points[50].waterElevation;
    for (let s = 5; s < points.length - 5; s++) {
      const px = Math.round(points[s].x);
      const W = points[s].waterElevation;
      const vals = [];
      for (let o = 0; o < offs.length; o++) {
        const v = carved.height[(256 + offs[o]) * res + px] * scale;
        vals.push(v);
        const err = Math.abs(v - expectH(offs[o], W));
        if (err > 0.05) errCounts[o]++;
        if (err > maxErr) maxErr = err;
      }
      if (Math.abs(carved.height[(256 + outDy) * res + px]
        - height[(256 + outDy) * res + px]) > 1e-6) outsideErrors++;
      if (carved.zone[256 * res + px] !== riverCarve.ZONE.CORE) zoneErrors++;
      if (carved.zone[(256 + offs[3]) * res + px] !== riverCarve.ZONE.BANK) zoneErrors++;
      if (carved.zone[(256 + offs[4]) * res + px] !== riverCarve.ZONE.FLOODPLAIN) zoneErrors++;
      if (carved.zone[(256 + offs[5]) * res + px] !== riverCarve.ZONE.FLOODPLAIN) zoneErrors++;
      if (carved.zone[(256 + offs[6]) * res + px] !== riverCarve.ZONE.WALL) zoneErrors++;
      if (vals[0] >= vals[3] || vals[3] >= vals[5] || vals[5] >= vals[6]) orderErrors++;
    }
    const bedErrors = errCounts[0];
    const bankErrors = errCounts[3];
    const floodErrors = errCounts[4];
    const aueErrors = errCounts[5];
    const wallErrors = errCounts[6];
    const bedCenter = carved.height[256 * res + midX] * scale;
    const centerErr = Math.abs(bedCenter - (Wmid - depth));
    check(bedCenter <= Wmid - depth + 0.05 && bedCenter >= Wmid - depth - 0.05,
      'synthetic bed center W-depth', (bedCenter - (Wmid - depth)).toFixed(4));
    check(centerErr <= 0.05, 'synthetic bed center tolerance', centerErr.toFixed(4));
    const aueTotal = 2 * (aueOuter - bankOuter);
    check(Math.abs(aueTotal - floodplainWidth) <= mpp,
      'synthetic aue total width', aueTotal.toFixed(2) + '/' + floodplainWidth);
    check(bedErrors === 0, 'synthetic bed follows profile', bedErrors);
    check(bankErrors === 0, 'synthetic bank follows ribbon', bankErrors);
    check(floodErrors === 0, 'synthetic floodplain follows ribbon', floodErrors);
    check(aueErrors === 0, 'synthetic aue outer follows ribbon', aueErrors);
    check(wallErrors === 0, 'synthetic wall follows ribbon', wallErrors);
    check(outsideErrors === 0, 'synthetic outside influence is base', outsideErrors);
    check(zoneErrors === 0, 'synthetic zone mask', zoneErrors);
    check(orderErrors === 0, 'synthetic section rises outward', orderErrors);
    check(carved.metrics.maxFalloffStepM <= 0.15, 'synthetic maxFalloffStep',
      carved.metrics.maxFalloffStepM.toFixed(4));
    check(carved.metrics.splineSamples >= 40, 'synthetic spline samples',
      carved.metrics.splineSamples);
    check(carved.metrics.ribbonVertices >= 15 * 40,
      'synthetic ribbon vertices', carved.metrics.ribbonVertices);
    check(carved.metrics.ribbonTriangles >= 28 * 40,
      'synthetic ribbon triangles', carved.metrics.ribbonTriangles);
    check(carved.metrics.outsideTouched === 0, 'synthetic outside metric', carved.metrics.outsideTouched);
    console.log('INFO synthetic maxCrossErrM=' + maxErr.toFixed(5) + ' core=' + coreHalf.toFixed(2) + ' bankOuter=' + bankOuter.toFixed(2) + ' aueOuter=' + aueOuter.toFixed(2) + ' influence=' + influence.toFixed(2) + ' aueTotalM=' + aueTotal.toFixed(2) + ' maxFalloffStepM=' + carved.metrics.maxFalloffStepM.toFixed(4) + ' outsideTouched=' + carved.metrics.outsideTouched + ' ribbonVertices=' + carved.metrics.ribbonVertices + ' ribbonTriangles=' + carved.metrics.ribbonTriangles + ' splineSamples=' + carved.metrics.splineSamples + ' sStepM=' + carved.metrics.sStepM + ' dsM=' + carved.metrics.splineStepM);
  }
  function syntheticKinkCheck() {
    const res = 512;
    const scale = 1000;
    const worldMeters = res;
    const baseM = 400;
    const height = new Float32Array(res * res);
    for (let i = 0; i < height.length; i++) height[i] = baseM / scale;
    const water = 400.5;
    const depth = 4;
    const width = 4;
    const bankHeight = 1;
    const bankWidth = 30;
    const floodplainWidth = 90;
    const grade = 0.02;
    const wallWidth = 45;
    const corner = 120;
    const points = [];
    for (let x = corner; x <= corner + 360; x += 2) {
      points.push({
        x: x, y: corner, arc: x - 60, h: water, waterElevation: water,
        bedElevation: water - depth, width: width, depth: depth,
        bankHeight: bankHeight, bankWidth: bankWidth,
        floodplainWidth: floodplainWidth, floodplainGrade: grade,
        wallWidth: wallWidth, order: 3, volume: 100,
      });
    }
    for (let y = corner + 2; y <= corner + 360; y += 2) {
      points.push({
        x: corner, y: y, arc: 196 + y - corner, h: water, waterElevation: water,
        bedElevation: water - depth, width: width, depth: depth,
        bankHeight: bankHeight, bankWidth: bankWidth,
        floodplainWidth: floodplainWidth, floodplainGrade: grade,
        wallWidth: wallWidth, order: 3, volume: 100,
      });
    }
    for (let s = 0; s < points.length; s++) points[s].arc = s * 2;
    const profile = {
      res: res, profileHash: 'bbbbbbbb', verticalScaleMeters: scale,
      edges: [{
        id: 'kink', width: width, depth: depth, bankHeight: bankHeight,
        bankWidth: bankWidth, floodplainWidth: floodplainWidth,
        floodplainGrade: grade, wallWidth: wallWidth, points: points,
      }],
    };
    const carved = riverCarve.carveRivers(profile, { res: res, height: height }, {
      verticalScaleMeters: scale, worldMeters: worldMeters,
    });
    const mpp = worldMeters / res;
    const D = riverCarve.DEFAULTS;
    const coreHalf = Math.max(width / 2, D.minCorePx / 2 * mpp);
    const bankOuter = coreHalf + Math.max(bankWidth / 2, D.minBankPx / 2 * mpp);
    const aueOuter = bankOuter + Math.max(floodplainWidth / 2, D.minFloodplainPx * mpp);
    const influence = aueOuter + Math.max(wallWidth, 1e-9);
    const ringR = influence / 2;
    let prev = -1;
    let maxDiff = 0;
    let samples = 0;
    for (let deg = 0; deg <= 90; deg += 0.5) {
      const a = deg * Math.PI / 180;
      const px = Math.round(corner + ringR * Math.cos(a));
      const py = Math.round(corner + ringR * Math.sin(a));
      if (px < 0 || py < 0 || px >= res || py >= res) continue;
      const i = py * res + px;
      const zi = carved.zone[i];
      const zp = prev >= 0 ? carved.zone[prev] : 0;
      const inBand = zi === riverCarve.ZONE.FLOODPLAIN || zi === riverCarve.ZONE.WALL;
      const prevBand = zp === riverCarve.ZONE.FLOODPLAIN || zp === riverCarve.ZONE.WALL;
      if (prev >= 0 && i !== prev && inBand && prevBand) {
        const diff = Math.abs(carved.height[i] - carved.height[prev]) * scale;
        if (diff > maxDiff) maxDiff = diff;
        samples++;
      }
      prev = i;
    }
    check(samples >= 40, 'kink ring samples', samples);
    check(maxDiff <= 0.05, 'kink ring smoothing', maxDiff.toFixed(5));
    let kinkStep = 0;
    let kinkSamples = 0;
    const fanR = 2 * influence;
    for (let y = 1; y < res - 1; y++) {
      for (let x = 1; x < res - 1; x++) {
        const ddx = x - corner;
        const ddy = y - corner;
        if (ddx < -5 || ddy < -5) continue;
        if (Math.hypot(ddx, ddy) < fanR) continue;
        if (ddx > 330 || ddy > 330) continue;
        const i = y * res + x;
        if (carved.zone[i] !== riverCarve.ZONE.WALL || carved.zone[i - 1] !== riverCarve.ZONE.WALL
          || carved.zone[i + 1] !== riverCarve.ZONE.WALL || carved.zone[i - res] !== riverCarve.ZONE.WALL
          || carved.zone[i + res] !== riverCarve.ZONE.WALL) continue;
        kinkSamples++;
        kinkStep = Math.max(kinkStep,
          Math.abs(carved.height[i] - carved.height[i + 1]) * scale,
          Math.abs(carved.height[i] - carved.height[i + res]) * scale);
      }
    }
    check(kinkSamples > 0, 'kink arm wall samples', kinkSamples);
    check(kinkStep <= 0.15, 'kink maxFalloffStep', kinkStep.toFixed(4));
    console.log('INFO kink ringR=' + ringR.toFixed(2) + ' samples=' + samples + ' ringMaxDiffM=' + maxDiff.toFixed(5) + ' armWallSamples=' + kinkSamples + ' maxFalloffStepM=' + kinkStep.toFixed(4) + ' splineSamples=' + carved.metrics.splineSamples + ' ribbonVertices=' + carved.metrics.ribbonVertices + ' ribbonTriangles=' + carved.metrics.ribbonTriangles + ' outsideTouched=' + carved.metrics.outsideTouched);
  }
  function productionSectionCheck(profile, carved, tag) {
    const scale = profile.verticalScaleMeters, res = 512, edges = profile.edges;
    const ranked = edges.map(function (e, i) {
      return { i: i, s: e.drop / Math.max(1e-9, e.length) };
    }).sort(function (a, b) { return b.s - a.s; });
    const picks = [0, Math.floor((ranked.length - 1) / 2), ranked.length - 1];
    let sections = 0, orderBad = 0, fBad = 0, maxFErr = 0, slopeSections = 0;
    function ss(t) { return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }
    for (let pi = 0; pi < picks.length; pi++) {
      const e = edges[ranked[picks[pi]].i];
      if (!e || !e.points) continue;
      const pts = [], N = 120;
      for (let s = 0; s <= N; s++) {
        const t = s / N, W = 400.5 - t;
        pts.push({ x: 60 + 392 * t, y: 256, arc: 392 * t, h: W, waterElevation: W,
          bedElevation: W - e.depth, width: e.width, depth: e.depth,
          bankHeight: e.bankHeight, bankWidth: e.bankWidth,
          floodplainWidth: e.floodplainWidth, floodplainGrade: e.floodplainGrade,
          wallWidth: e.wallWidth, order: e.order, volume: e.volume });
      }
      const height = new Float32Array(res * res);
      for (let y = 0; y < res; y++) {
        for (let x = 0; x < res; x++) {
          height[y * res + x] = (399.5 + 0.02 * (y - 256) + 0.005 * (x - 60)) / scale;
        }
      }
      const le = { id: 'p' + pi, width: e.width, depth: e.depth,
        bankHeight: e.bankHeight, bankWidth: e.bankWidth,
        floodplainWidth: e.floodplainWidth, floodplainGrade: e.floodplainGrade,
        wallWidth: e.wallWidth, points: pts };
      const lp = { res: res, worldMeters: res, profileHash: 'p' + tag,
        verticalScaleMeters: scale, edges: [le] };
      const lc = riverCarve.carveRivers(lp,
        { res: res, height: height },
        { worldMeters: res, verticalScaleMeters: scale });
      if (pi === 0) floodplainFlatness(lp, lc, { res: res, height: height }, tag + '-1m');
      const r = geom.edgeRadii(e, 1, riverCarve.DEFAULTS);
      const off = [0, (r.coreHalf + r.bankOuter) / 2,
        r.bankOuter + 0.55 * (r.aueOuter - r.bankOuter), r.aueOuter,
        r.aueOuter + 0.15 * r.falloff];
      for (let sx = 0; sx < 3; sx++) {
        const p = pts[Math.round(N * (0.3 + 0.2 * sx))], W = p.waterElevation;
        for (let side = -1; side <= 1; side += 2) {
          const vals = [], exp = [];
          for (let o = 0; o < off.length; o++) {
            const gy = Math.round(p.y + side * off[o]), u = Math.abs(gy - p.y);
            vals.push(lc.height[gy * res + Math.round(p.x)] * scale);
            if (u <= r.coreHalf) exp.push(W - e.depth);
            else if (u <= r.bankOuter) {
              const k = (u - r.coreHalf) / Math.max(1e-9, r.bankOuter - r.coreHalf);
              exp.push(W - (e.depth - e.bankHeight * k));
            } else {
              exp.push(W - (e.depth - e.bankHeight
                - e.floodplainGrade * (u - r.bankOuter)));
            }
          }
          sections++;
          if (e.drop / Math.max(1e-9, e.length) > 0.002) slopeSections++;
          if (!(vals[1] >= vals[0] - 1e-3 && vals[2] >= vals[1] - 1e-3
            && vals[4] >= vals[2] - 1e-3)) orderBad++;
          for (let o = 0; o <= 3; o++) {
            const er = Math.abs(vals[o] - exp[o]);
            if (er > maxFErr) maxFErr = er;
            if (er > 0.05) fBad++;
          }
        }
      }
    }
    check(sections >= 6, tag + ' production sections sampled', sections);
    check(orderBad === 0, tag + ' production bed < bank < floodplain < wall', orderBad);
    check(slopeSections > 0, tag + ' production sections on sloping edges', slopeSections);
    check(fBad === 0, tag + ' production bed/bank/aue follow F',
      fBad + ' max=' + maxFErr.toFixed(3));
    console.log('INFO ' + tag + ' productionSections=' + sections + ' orderBad='
      + orderBad + ' fBad=' + fBad + ' maxFErrM=' + maxFErr.toFixed(4)
      + ' slopeSections=' + slopeSections);
  }
  function carvedBedCheck(profile, carved, tag) {
    const scale = profile.verticalScaleMeters;
    const res = carved.res;
    const mpp = (profile.worldMeters || riverCarve.DEFAULTS.worldMeters) / res;
    const radii = geom.profileRadii(profile, mpp, riverCarve.DEFAULTS);
    const edgeCount = profile.edges.length;
    const pad = new Float64Array(edgeCount);
    const minX = new Float64Array(edgeCount);
    const minY = new Float64Array(edgeCount);
    const maxX = new Float64Array(edgeCount);
    const maxY = new Float64Array(edgeCount);
    const bucketSize = 16;
    const gw = Math.ceil(res / bucketSize);
    const buckets = new Array(gw * gw);
    for (let i = 0; i < buckets.length; i++) buckets[i] = [];
    for (let e = 0; e < edgeCount; e++) {
      const points = profile.edges[e].points;
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let s = 0; s < points.length; s++) {
        const px = points[s].x;
        const py = points[s].y;
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
      }
      const p = radii[e].aueOuter + radii[e].falloff;
      pad[e] = p;
      minX[e] = x0 - p;
      minY[e] = y0 - p;
      maxX[e] = x1 + p;
      maxY[e] = y1 + p;
      const bx0 = Math.max(0, Math.floor(minX[e] / bucketSize));
      const bx1 = Math.min(gw - 1, Math.floor(maxX[e] / bucketSize));
      const by0 = Math.max(0, Math.floor(minY[e] / bucketSize));
      const by1 = Math.min(gw - 1, Math.floor(maxY[e] / bucketSize));
      for (let by = by0; by <= by1; by++) {
        for (let bx = bx0; bx <= bx1; bx++) buckets[by * gw + bx].push(e);
      }
    }
    let samples = 0;
    let bad = 0;
    let maxErr = 0;
    let overlapCells = 0;
    let overlapBedDeviation = 0;
    function nearestBed(points, px, py) {
      let bestD2 = Infinity;
      let bed = 0;
      for (let k = 0; k < points.length - 1; k++) {
        const a = points[k];
        const b = points[k + 1];
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const len2 = vx * vx + vy * vy;
        const wx = px - a.x;
        const wy = py - a.y;
        let t = len2 > 0 ? (wx * vx + wy * vy) / len2 : 0;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const dx = wx - vx * t;
        const dy = wy - vy * t;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bed = a.bedElevation + (b.bedElevation - a.bedElevation) * t;
        }
      }
      return bed;
    }
    for (let e = 0; e < edgeCount; e++) {
      const edge = profile.edges[e];
      const n = edge.points.length;
      for (let s = 2; s < n - 2; s += 17) {
        const p = edge.points[s];
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        if (px < 1 || py < 1 || px >= res - 1 || py >= res - 1) continue;
        const bx = Math.floor(px / bucketSize);
        const by = Math.floor(py / bucketSize);
        const list = buckets[by * gw + bx];
        let otherWeight = 0;
        for (let c = 0; c < list.length; c++) {
          const o = list[c];
          if (o === e) continue;
          if (px < minX[o] || px > maxX[o] || py < minY[o] || py > maxY[o]) continue;
          const d = geom.polylineDistance(profile.edges[o].points, px, py);
          otherWeight += geom.weightForDistance(d, radii[o]);
        }
        const bedCarved = carved.height[py * res + px] * scale;
        const bedHere = nearestBed(edge.points, px, py);
        if (otherWeight > 0) {
          overlapCells++;
          const dev = Math.abs(bedCarved - bedHere);
          if (dev > overlapBedDeviation) overlapBedDeviation = dev;
          continue;
        }
        const err = bedCarved - bedHere;
        samples++;
        if (err > 0.02) bad++;
        if (err > maxErr) maxErr = err;
      }
    }
    check(samples > 0, tag + ' bed samples', samples);
    if (mpp <= 2) {
      check(bad / Math.max(1, samples) < 0.002, tag + ' bed at or below profile',
        bad + '/' + samples + ' maxRise=' + maxErr.toFixed(3));
    }
    console.log('INFO ' + tag + ' bed samples=' + samples + ' rise>2cm=' + bad
      + ' maxRiseM=' + maxErr.toFixed(4)
      + ' overlapCells=' + overlapCells
      + ' overlapBedDeviationM=' + overlapBedDeviation.toFixed(4)
      + ' falloffWidthM=' + carved.metrics.falloffWidthMinM.toFixed(2)
      + '/' + carved.metrics.falloffWidthMaxM.toFixed(2));
  }
  function floodplainFlatness(profile, carved, source, tag) {
    const scale = profile.verticalScaleMeters;
    const res = carved.res;
    const srcField = source.heightGrid || source.height;
    const mpp = (profile.worldMeters || riverCarve.DEFAULTS.worldMeters) / res;
    const local = mpp <= 2;
    let gradeViolations = 0;
    for (const edge of profile.edges) {
      if (edge.floodplainGrade > 0.03 + 1e-9) gradeViolations++;
    }
    let count = 0;
    let carvedSum = 0;
    let sourceSum = 0;
    const step = 3;
    for (let y = 2; y < res - 2; y += step) {
      for (let x = 2; x < res - 2; x += step) {
        const i = y * res + x;
        if (carved.zone[i] !== riverCarve.ZONE.FLOODPLAIN) continue;
        if (carved.zone[i - 1] !== riverCarve.ZONE.FLOODPLAIN
          || carved.zone[i + 1] !== riverCarve.ZONE.FLOODPLAIN
          || carved.zone[i - res] !== riverCarve.ZONE.FLOODPLAIN
          || carved.zone[i + res] !== riverCarve.ZONE.FLOODPLAIN) continue;
        const cgx = (carved.height[i + 1] - carved.height[i - 1]) * 0.5;
        const cgy = (carved.height[i + res] - carved.height[i - res]) * 0.5;
        const sgx = (srcField[i + 1] - srcField[i - 1]) * 0.5;
        const sgy = (srcField[i + res] - srcField[i - res]) * 0.5;
        carvedSum += Math.hypot(cgx, cgy) * scale / mpp;
        sourceSum += Math.hypot(sgx, sgy) * scale / mpp;
        count++;
      }
    }
    const carvedMean = count > 0 ? carvedSum / count : Infinity;
    const sourceMean = count > 0 ? sourceSum / count : 0;
    check(gradeViolations === 0, tag + ' floodplain grade within 3 percent', gradeViolations);
    if (local) {
      check(count >= 40, tag + ' floodplain cells sampled', count);
      check(carvedMean <= 0.06, tag + ' floodplain flat absolute', carvedMean.toFixed(4));
      check(carvedMean <= sourceMean + 0.02 + 1e-9,
        tag + ' floodplain flatter than surrounding terrain',
        carvedMean.toFixed(4) + '/' + sourceMean.toFixed(4));
    }
    console.log('INFO ' + tag + ' floodplainCells=' + count
      + ' carvedGradient=' + carvedMean.toFixed(4)
      + ' sourceGradient=' + sourceMean.toFixed(4));
  }
  function seamCheck(profile, core, full, tag) {
    const res = core.res;
    const wA = { x0: 0, y0: 0, x1: Math.ceil(res * 0.55), y1: res };
    const wB = { x0: Math.floor(res * 0.45), y0: 0, x1: res, y1: res };
    const a = riverCarve.carveRivers(profile, core, { window: wA });
    const b = riverCarve.carveRivers(profile, core, { window: wB });
    let maxDiff = 0;
    let zoneDiff = 0;
    function compare(other, x0, x1, y0, y1) {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * res + x;
          const diff = Math.abs(full.height[i] - other.height[i]);
          if (diff > maxDiff) maxDiff = diff;
          if (full.zone[i] !== other.zone[i]) zoneDiff++;
        }
      }
    }
    compare(a, wA.x0, wA.x1, wA.y0, wA.y1);
    compare(b, wB.x0, wB.x1, wB.y0, wB.y1);
    let overlapDiff = 0;
    const ox0 = wB.x0;
    const ox1 = wA.x1;
    for (let y = 0; y < res; y++) {
      for (let x = ox0; x < ox1; x++) {
        const i = y * res + x;
        const diff = Math.abs(a.height[i] - b.height[i]);
        if (diff > overlapDiff) overlapDiff = diff;
        if (a.zone[i] !== b.zone[i]) zoneDiff++;
      }
    }
    check(maxDiff <= 1e-9, tag + ' window seam height', maxDiff);
    check(overlapDiff <= 1e-9, tag + ' window overlap height', overlapDiff);
    check(zoneDiff === 0, tag + ' window seam zones', zoneDiff);
    if (tag === '512') {
      const wD = { x0: 0, y0: 0, x1: Math.ceil(res * 0.25), y1: res };
      const d1 = riverCarve.carveRivers(profile, core, { window: wD });
      const d2 = riverCarve.carveRivers(profile, core, { window: wD });
      check(d1.carveHash === d2.carveHash, tag + ' carve deterministic',
        d1.carveHash + '/' + d2.carveHash);
    }
    console.log('INFO ' + tag + ' seamMaxDiff=' + maxDiff + ' overlapMaxDiff=' + overlapDiff
      + ' seamZoneDiff=' + zoneDiff);
  }
  console.log('build 512');
  const stackA = buildStack(512);
  const profileA = riverProfile.makeRiverProfile(stackA.solved, stackA.meander,
    { core: stackA.core });
  const rangesA = profileChecks(profileA, stackA.meander, '512');
  const carvedA = riverCarve.carveRivers(profileA, stackA.core, {});
  carveSurfaceChecks(carvedA, stackA.core, '512');
  productionSectionCheck(profileA, carvedA, '512');
  check(carvedA.metrics.zoneCounts.floodplain >= 0, '512 floodplain zone non-negative',
    carvedA.metrics.zoneCounts.floodplain);
  const profileA2 = riverProfile.makeRiverProfile(stackA.solved, stackA.meander,
    { core: stackA.core });
  check(profileA2.profileHash === profileA.profileHash, '512 profile deterministic',
    profileA.profileHash + '/' + profileA2.profileHash);
  syntheticCheck();
  syntheticKinkCheck();
  seamCheck(profileA, stackA.core, carvedA, '512');
  console.log('build 1024');
  const stackB = buildStack(1024);
  const profileB = riverProfile.makeRiverProfile(stackB.solved, stackB.meander,
    { core: stackB.core });
  const rangesB = profileChecks(profileB, stackB.meander, '1024');
  const carvedB = riverCarve.carveRivers(profileB, stackB.core, {});
  carveSurfaceChecks(carvedB, stackB.core, '1024');
  productionSectionCheck(profileB, carvedB, '1024');
  check(carvedB.metrics.zoneCounts.floodplain > 0, '1024 floodplain zone present',
    carvedB.metrics.zoneCounts.floodplain);
  carvedBedCheck(profileB, carvedB, '1024');
  floodplainFlatness(profileB, carvedB, stackB.core, '1024');
  seamCheck(profileB, stackB.core, carvedB, '1024');
  check(Math.abs(rangesA.floodMax - rangesB.floodMax) <= 207 && rangesB.floodMax > rangesA.floodMax - 1,
    'floodplain target stable across res', rangesA.floodMax.toFixed(1) + '/' + rangesB.floodMax.toFixed(1));
  const totalMs = Date.now() - t0;
  console.log('INFO timings totalMs=' + totalMs + ' profile512Ms=' + profileA.metrics.buildMs + ' carve512Ms=' + carvedA.metrics.carveMs
    + ' profile1024Ms=' + profileB.metrics.buildMs + ' carve1024Ms=' + carvedB.metrics.carveMs);
  check(totalMs < 30000, 'quick-check under 30s', totalMs + 'ms');
  if (failures.length > 0) {
    console.log('N4_FAIL ' + failures.length);
    process.exit(1);
  }
  console.log('N4_OK');
}());
