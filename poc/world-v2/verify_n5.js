(function () {
  'use strict';

  const fs = require('fs');
  const path = require('path');
  const terrainCore = require(path.join(__dirname, 'terrain-core.js'));
  const hydro = require(path.join(__dirname, 'hydrology.js'));
  const riverNetwork = require(path.join(__dirname, 'river', 'network.js'));
  const riverTopology = require(path.join(__dirname, 'river', 'topology.js'));
  const riverMeander = require(path.join(__dirname, 'river', 'meander.js'));
  const riverProfile = require(path.join(__dirname, 'river', 'profile.js'));
  const riverWater = require(path.join(__dirname, 'river', 'water.js'));

  const SEED = 7;
  const SECTION_DROP_M = riverWater.DEFAULTS.sectionDropM;
  const AA_PX = riverWater.DEFAULTS.aaPx;
  const failures = [];
  function check(condition, label, detail) {
    if (!condition) {
      failures.push(label + (detail === undefined ? '' : ' [' + detail + ']'));
      console.log('FAIL ' + label + (detail === undefined ? '' : ' [' + detail + ']'));
    }
  }

  const t0 = Date.now();

  function buildProfile(res) {
    const core = terrainCore.buildTerrainCore({ seed: SEED, res: res });
    const hyd = hydro.makeHydrology(core, {});
    const net = riverNetwork.makeRiverNetwork(hyd, {});
    const solved = riverTopology.makeRiverTopology(net, {});
    const meander = riverMeander.makeMeander(solved, { seed: core.seed });
    return riverProfile.makeRiverProfile(solved, meander, { core: core });
  }

  function distToPolyline(points, px, py) {
    let best = Infinity;
    for (let i = 0; i < points.length - 1; i++) {
      const ax = points[i].x;
      const ay = points[i].y;
      const bx = points[i + 1].x;
      const by = points[i + 1].y;
      const vx = bx - ax;
      const vy = by - ay;
      const len2 = vx * vx + vy * vy;
      let t = len2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / len2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const dx = px - (ax + vx * t);
      const dy = py - (ay + vy * t);
      const d2 = dx * dx + dy * dy;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  }

  function fileChecks() {
    const files = [
      path.join(__dirname, 'river', 'water.js'),
      path.join(__dirname, 'verify_n5.js'),
    ];
    for (let i = 0; i < files.length; i++) {
      const name = path.basename(files[i]);
      const buf = fs.readFileSync(files[i]);
      const bom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
      check(!bom, name + ' no BOM');
      const lines = buf.toString('utf8').split('\n').length;
      check(lines < 800, name + ' under 800 lines', lines);
    }
  }

  function waterChecks(profile, result, tag) {
    check(result.res === profile.res, tag + ' water res', result.res + '/' + profile.res);
    check(result.metrics.edgeCount === profile.edges.length, tag + ' water edge count',
      result.metrics.edgeCount + '/' + profile.edges.length);
    check(result.metrics.sectionMaxStep <= SECTION_DROP_M + 1e-9,
      tag + ' section max step', result.metrics.sectionMaxStep);
    check(/^[0-9a-f]{8}$/.test(result.waterHash), tag + ' water hash format', result.waterHash);

    const res = result.res;
    const cellCount = res * res;
    let band = 0;
    let shore = 0;
    let shallow = 0;
    let nan = 0;
    let levelErrors = 0;
    let maxLevelError = 0;
    let depthErrors = 0;
    let coverageBandErrors = 0;
    let coverageShoreErrors = 0;
    let distanceErrors = 0;
    let maxDistanceOver = 0;

    for (let p = 0; p < cellCount; p++) {
      const cov = result.waterCoverage[p];
      const surface = result.waterSurface[p];
      const depth = result.waterDepth[p];
      if (!isFinite(cov) || !isFinite(surface) || !isFinite(depth)) nan++;
      const isBand = result.waterBand[p];
      if (isBand) {
        band++;
        if (!isFinite(surface)) nan++;
        if (!(depth > 0)) depthErrors++;
        if (!(cov >= 0.5)) coverageBandErrors++;
        const ce = result.waterEdge[p];
        const cs = result.waterSection[p];
        const info = ce >= 0 ? result.edgeInfo[ce] : null;
        if (!info || cs < 0 || cs >= info.count) {
          levelErrors++;
        } else {
          const expected = info.levels[cs];
          const err = Math.abs(surface - expected);
          if (err > 1e-4) levelErrors++;
          if (err > maxLevelError) maxLevelError = err;
        }
        const cx = (p % res) + 0.5;
        const cy = ((p / res) | 0) + 0.5;
        if (!info) {
          distanceErrors++;
        } else {
          const limit = info.halfPx + AA_PX + 0.5;
          const dCoverage = distToPolyline(profile.edges[ce].points, cx, cy);
          if (dCoverage > limit) distanceErrors++;
          if (dCoverage - limit > maxDistanceOver) maxDistanceOver = dCoverage - limit;
        }
      } else if (result.shore[p] === 1) {
        shore++;
        if (!(cov > 0 && cov < 0.5)) coverageShoreErrors++;
        if (result.waterEdge[p] !== -1 || result.waterSection[p] !== -1) coverageShoreErrors++;
      }
      if (result.shallow[p] === 1) shallow++;
    }

    check(result.metrics.bandCells === band, tag + ' band cell count',
      result.metrics.bandCells + '/' + band);
    check(result.metrics.shoreCells === shore, tag + ' shore cell count',
      result.metrics.shoreCells + '/' + shore);
    check(result.metrics.shallowCells === shallow, tag + ' shallow cell count',
      result.metrics.shallowCells + '/' + shallow);
    check(nan === 0, tag + ' no NaN', nan);
    check(levelErrors === 0, tag + ' surface equals section level',
      levelErrors + ' maxErr=' + maxLevelError);
    check(depthErrors === 0, tag + ' band depth positive', depthErrors);
    check(coverageBandErrors === 0, tag + ' band coverage at least 0.5', coverageBandErrors);
    check(coverageShoreErrors === 0, tag + ' shore coverage below 0.5', coverageShoreErrors);
    check(distanceErrors === 0, tag + ' band cells within reach of source edge',
      distanceErrors + ' maxOver=' + maxDistanceOver.toFixed(3));
    check(result.metrics.bandIsolatedCells === 0, tag + ' no isolated band cells',
      result.metrics.bandIsolatedCells);

    console.log('INFO ' + tag + ' bandCells=' + result.metrics.bandCells
      + ' coverageMean=' + result.metrics.coverageMean.toFixed(4)
      + ' surface=' + result.metrics.surfaceMin.toFixed(3)
      + '/' + result.metrics.surfaceMax.toFixed(3)
      + ' sectionMaxStep=' + result.metrics.sectionMaxStep
      + ' overlapCells=' + result.metrics.overlapCells
      + ' overlapMaxSpreadM=' + result.metrics.overlapMaxSpreadM.toFixed(4)
      + ' nodeArmSpreadMaxM=' + result.metrics.nodeArmSpreadMaxM.toFixed(4)
      + ' nodeArmSpreadNodes=' + result.metrics.nodeArmSpreadNodes
      + ' bandComponents=' + result.metrics.bandComponents
      + ' shore=' + result.metrics.shoreCells
      + ' shallow=' + result.metrics.shallowCells
      + ' width=' + result.metrics.widthMin.toFixed(2)
      + '/' + result.metrics.widthMax.toFixed(2)
      + ' waterMs=' + result.metrics.waterMs
      + ' waterHash=' + result.waterHash);
  }

  function runRes(res, tag) {
    console.log('build ' + tag);
    const profile = buildProfile(res);
    const first = riverWater.buildRiverWater(profile, {});
    waterChecks(profile, first, tag);
    const second = riverWater.buildRiverWater(profile, {});
    check(first.waterHash === second.waterHash, tag + ' water deterministic',
      first.waterHash + '/' + second.waterHash);
    return first;
  }

  fileChecks();
  const waterA = runRes(512, '512');
  const waterB = runRes(1024, '1024');

  check(waterA.metrics.sectionMaxStep <= SECTION_DROP_M + 1e-9
    && waterB.metrics.sectionMaxStep <= SECTION_DROP_M + 1e-9,
    'section max step both resolutions',
    waterA.metrics.sectionMaxStep + '/' + waterB.metrics.sectionMaxStep);
  check(waterA.metrics.bandIsolatedCells === 0
    && waterB.metrics.bandIsolatedCells === 0, 'no isolated band cells both resolutions');
  check(waterA.metrics.bandCells > 0 && waterB.metrics.bandCells > 0,
    'band cells present both resolutions',
    waterA.metrics.bandCells + '/' + waterB.metrics.bandCells);

  const totalMs = Date.now() - t0;
  console.log('INFO timings totalMs=' + totalMs
    + ' water512Ms=' + waterA.metrics.waterMs
    + ' water1024Ms=' + waterB.metrics.waterMs);
  check(totalMs < 30000, 'quick-check under 30s', totalMs + 'ms');

  if (failures.length > 0) {
    console.log('N5_FAIL ' + failures.length);
    process.exit(1);
  }
  console.log('N5_OK');
}());
