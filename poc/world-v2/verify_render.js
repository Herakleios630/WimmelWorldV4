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
  const riverCarve = require(path.join(__dirname, 'river', 'carve.js'));
  const riverWater = require(path.join(__dirname, 'river', 'water.js'));
  const render = require(path.join(__dirname, 'render.js'));

  const SEED = 7;
  const RES = 512;
  const failures = [];
  function check(condition, label, detail) {
    if (!condition) {
      failures.push(label + (detail === undefined ? '' : ' [' + detail + ']'));
      console.log('FAIL ' + label + (detail === undefined ? '' : ' [' + detail + ']'));
    }
  }

  function fileChecks() {
    const files = ['render.js', 'ui.js', 'index.html', 'verify_render.js'];
    for (let i = 0; i < files.length; i++) {
      const full = path.join(__dirname, files[i]);
      if (!fs.existsSync(full)) continue;
      const buf = fs.readFileSync(full);
      const bom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
      check(!bom, files[i] + ' no BOM');
      const lines = buf.toString('utf8').split('\n').length;
      check(lines < 800, files[i] + ' under 800 lines', lines);
    }
  }

  const t0 = Date.now();
  const core = terrainCore.buildTerrainCore({ seed: SEED, res: RES });
  const hyd = hydro.makeHydrology(core, {});
  const net = riverNetwork.makeRiverNetwork(hyd, {});
  const solved = riverTopology.makeRiverTopology(net, {});
  const meander = riverMeander.makeMeander(solved, { seed: core.seed });
  const profile = riverProfile.makeRiverProfile(solved, meander, { core: core });
  const carved = riverCarve.carveRivers(profile, core, {});
  const water = riverWater.buildRiverWater(profile, {});

  const model = { res: RES, height: carved.height, water: water };
  const first = render.renderWorld(model);
  const second = render.renderWorld(model);

  let nan = 0;
  for (let i = 0; i < model.height.length; i++) {
    if (!isFinite(model.height[i])) nan++;
  }

  let alphaOk = true;
  for (let i = 3; i < first.rgba.length; i += 4) {
    if (first.rgba[i] !== 255) { alphaOk = false; break; }
  }

  check(first.rgba.length === 4 * RES * RES, 'rgba length',
    first.rgba.length + '/' + (4 * RES * RES));
  check(alphaOk, 'all alpha 255');
  check(first.metrics.waterPixels > 0, 'water pixels present', first.metrics.waterPixels);
  check(first.metrics.landPixels > 0, 'land pixels present', first.metrics.landPixels);
  check(first.metrics.shorePixels > 0, 'shore pixels present', first.metrics.shorePixels);
  check(isFinite(first.metrics.minH) && isFinite(first.metrics.maxH),
    'min/max height finite', first.metrics.minH + '/' + first.metrics.maxH);
  check(nan === 0, 'height has no NaN', nan);
  check(/^[0-9a-f]{8}$/.test(first.hash), 'render hash format', first.hash);
  check(first.hash === second.hash, 'render deterministic',
    first.hash + '/' + second.hash);
  check(first.width === RES && first.height === RES, 'render dimensions',
    first.width + 'x' + first.height);

  const lakeMask = new Uint8Array(RES * RES);
  let lakeCells = 0;
  let lakeOnly = 0;
  for (let i = 0; i < lakeMask.length; i++) {
    if (core.lakeGrid[i] >= 0) {
      lakeMask[i] = 1;
      lakeCells++;
      if (!water.waterBand[i]) lakeOnly++;
    }
  }
  const withLake = render.renderWorld(
    { res: RES, height: carved.height, water: water, lakeMask: lakeMask });
  const withLakeAgain = render.renderWorld(
    { res: RES, height: carved.height, water: water, lakeMask: lakeMask });
  check(lakeCells > 0, 'lake cells present', lakeCells);
  check(lakeOnly > 0, 'lake-only cells present', lakeOnly);
  check(withLake.metrics.waterPixels === first.metrics.waterPixels + lakeOnly,
    'lake mask adds water pixels',
    withLake.metrics.waterPixels + '/' + (first.metrics.waterPixels + lakeOnly));
  check(withLake.hash !== first.hash, 'lake mask changes render',
    withLake.hash + '/' + first.hash);
  check(withLake.hash === withLakeAgain.hash, 'lake render deterministic',
    withLake.hash + '/' + withLakeAgain.hash);
  let lakeAlphaOk = true;
  for (let i = 3; i < withLake.rgba.length; i += 4) {
    if (withLake.rgba[i] !== 255) { lakeAlphaOk = false; break; }
  }
  check(lakeAlphaOk, 'lake render all alpha 255');
  console.log('INFO lakeMask cells=' + lakeCells + ' lakeOnly=' + lakeOnly
    + ' hash=' + withLake.hash + ' waterPixels=' + withLake.metrics.waterPixels);

  const totalMs = Date.now() - t0;
  check(totalMs < 30000, 'render verify under 30s', totalMs + 'ms');

  console.log('INFO render hash=' + first.hash
    + ' waterPixels=' + first.metrics.waterPixels
    + ' landPixels=' + first.metrics.landPixels
    + ' shorePixels=' + first.metrics.shorePixels
    + ' minH=' + first.metrics.minH.toFixed(6)
    + ' maxH=' + first.metrics.maxH.toFixed(6)
    + ' carves=' + carved.carveHash
    + ' water=' + water.waterHash
    + ' ms=' + totalMs);

  fileChecks();

  if (failures.length > 0) {
    console.log('RENDER_FAIL ' + failures.length);
    process.exit(1);
  }
  console.log('RENDER_OK');
}());
