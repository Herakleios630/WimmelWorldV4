const { buildTerrain, landscapePresets, landscapeOptions } = require('./terrain.js');

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

const EPS = 1e-9;
const BUILD_LIMIT_MS = 60000;
const SEED = 7;

function build(preset, res, overrides) {
  const landscape = landscapeOptions(Object.assign({}, landscapePresets[preset], overrides || {}));
  const t0 = performance.now();
  const terrain = buildTerrain({
    seed: SEED,
    res: res,
    radius: res === 512 ? 1 : 2,
    landscape: landscape,
  });
  const wallMs = performance.now() - t0;
  return { terrain: terrain, wallMs: wallMs, landscape: landscape };
}

function sameArray(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function lakeCheck(terrain, tag) {
  const res = terrain.res;
  const total = res * res;
  const grid = terrain.heightGrid;
  const surface = terrain.surfaceGrid;
  const mask = terrain.mask;
  const lakeMask = terrain.lakeMask;
  const lakeGrid = terrain.lakeGrid;
  const levels = terrain.lakeLevels;
  const spills = terrain.lakeSpills;
  const areas = terrain.lakeAreas;
  const lakes = terrain.lakes;
  const minArea = terrain.params.lakeMinAreaPx;
  let badMask = 0;
  let badDry = 0;
  let badLake = 0;
  let badSurface = 0;
  let nan = 0;
  let wetCells = 0;
  const rim = new Float64Array(lakes.length);
  rim.fill(Infinity);
  for (let i = 0; i < total; i++) {
    const id = lakeGrid[i];
    if (lakeMask[i]) {
      wetCells++;
      if (id < 0 || id >= lakes.length) {
        badMask++;
        continue;
      }
      if (!mask[i]) badMask++;
      const level = levels[id];
      if (!isFinite(level) || !isFinite(grid[i])) nan++;
      if (!(grid[i] < level - 1e-7)) badDry++;
      if (surface[i] !== level) badSurface++;
      const x = i % res;
      if (x > 0 && lakeGrid[i - 1] < 0 && grid[i - 1] < rim[id]) rim[id] = grid[i - 1];
      if (x + 1 < res && lakeGrid[i + 1] < 0 && grid[i + 1] < rim[id]) rim[id] = grid[i + 1];
      if (i >= res && lakeGrid[i - res] < 0 && grid[i - res] < rim[id]) rim[id] = grid[i - res];
      if (i + res < total && lakeGrid[i + res] < 0 && grid[i + res] < rim[id]) rim[id] = grid[i + res];
    } else {
      if (id >= 0) badMask++;
      if (surface[i] !== grid[i]) badSurface++;
    }
  }
  for (let i = 0; i < lakes.length; i++) {
    const lake = lakes[i];
    if (lake.id !== i) badLake++;
    if (!isFinite(lake.level) || !isFinite(lake.spill)) nan++;
    if (!(lake.level <= lake.spill + 1e-6)) badLake++;
    if (!(lake.level <= rim[i] + 1e-5)) badLake++;
    if (!(lake.maxDepth > 0)) badLake++;
    if (minArea > 0 && !(lake.area >= minArea - 1e-6)) badLake++;
    if (areas[i] !== lake.area) badLake++;
    if (levels[i] !== lake.level) badLake++;
    if (spills[i] !== lake.spill) badLake++;
  }
  let areaSum = 0;
  for (let i = 0; i < areas.length; i++) areaSum += areas[i];
  check(badMask === 0, `seen-maske/grid konsistent ${tag}`, `fehler=${badMask}`);
  check(badDry === 0, `seen nur unter wasserspiegel ${tag}`, `fehler=${badDry}`);
  check(badSurface === 0, `wasserspiegel flach ${tag}`, `fehler=${badSurface}`);
  check(badLake === 0, `seen-metadaten plausibel ${tag}`, `fehler=${badLake}`);
  check(nan === 0, `seen ohne NaN ${tag}`, `${nan}`);
  check(areaSum === wetCells, `seen-flaeche konsistent ${tag}`, `${areaSum}/${wetCells}`);
  check(lakes.length > 0, `seen vorhanden ${tag}`, `${lakes.length} seen, ${areaSum} px`);
  check(lakes.length === 0 || areaSum < total * 0.5, `seen-flaeche begrenzt ${tag}`,
    `${(areaSum / total * 100).toFixed(2)} % grid`);
}

function landscapeChecks(result, dandrino, tag) {
  const terrain = result.terrain;
  const m = terrain.metrics;
  let nan = 0;
  for (let i = 0; i < terrain.heightRaw.length; i++) {
    if (!isFinite(terrain.heightRaw[i])) nan++;
  }
  for (let i = 0; i < terrain.heightGrid.length; i++) {
    if (!isFinite(terrain.heightGrid[i])) nan++;
  }
  check(nan === 0, `keine NaN ${tag}`, `${nan}`);
  check(m.flatShare >= result.landscape.slopeTarget, `flachland-ziel ${tag}`,
    `${(m.flatShare * 100).toFixed(1)} % >= ${(result.landscape.slopeTarget * 100).toFixed(1)} %`);
  check(m.valleyDepthPct <= m.valleyDepthCapPct + 1e-6, `taltiefe cap ${tag}`,
    `${m.valleyDepthPct.toFixed(2)} % <= ${m.valleyDepthCapPct.toFixed(2)} %`);
  check(m.riverMonoShare >= 0.90, `fluesse abwaerts ${tag}`,
    `${(m.riverMonoShare * 100).toFixed(2)} % nicht steigend`);
  check(m.riverSinuosityMean >= 1.15 && m.riverSinuosityMean <= 1.5,
    `maender sinuositaet mittel ${tag}`, `Ø ${m.riverSinuosityMean.toFixed(3)}`);
  check(m.riverSinuosityNaturalMin >= 1.10 && m.riverSinuosityNaturalMax <= 1.52,
    `maender sinuositaet bereich ${tag}`,
    `${m.riverSinuosityNaturalMin.toFixed(3)}..${m.riverSinuosityNaturalMax.toFixed(3)}`);
  check(m.riverMaxTurnDeg <= 60 + 1e-6, `maender keine scharfen knicke ${tag}`,
    `max ${m.riverMaxTurnDeg.toFixed(1)}°`);
  check(m.riverSinuosityMainMean > m.riverSinuosityBrookMean,
    `maender hauptfluss staerker ${tag}`,
    `${m.riverSinuosityMainMean.toFixed(3)} > ${m.riverSinuosityBrookMean.toFixed(3)}`);
  check(m.riverMaxRiseRaw <= terrain.params.maxDelta + EPS, `fluss-anstieg begrenzt ${tag}`,
    `${m.riverMaxRiseRaw.toFixed(4)} <= ${terrain.params.maxDelta}`);
  check(terrain.mouths.length > 0, `muendungen vorhanden ${tag}`, `${terrain.mouths.length}`);
  if (dandrino) {
    const d = dandrino.terrain.metrics;
    check(m.flatShare > d.flatShare, `mehr flachland als dandrino ${tag}`,
      `${(m.flatShare * 100).toFixed(1)} % > ${(d.flatShare * 100).toFixed(1)} %`);
    check(m.p99SlopePct <= d.p99SlopePct + 1e-6, `weniger extremslope als dandrino ${tag}`,
      `${m.p99SlopePct.toFixed(2)} % <= ${d.p99SlopePct.toFixed(2)} %`);
    check(m.hypsometricIntegral > 0.1 && m.hypsometricIntegral < 0.9,
      `hypsometrie plausibel ${tag}`, m.hypsometricIntegral.toFixed(3));
    check(m.valleyDepthPct > 0, `erosion wirksam ${tag}`,
      `${m.valleyDepthPct.toFixed(2)} %`);
  }
}

console.log('INFO  landscape defaults/presets');
console.log('INFO  defaults ' + JSON.stringify(landscapeOptions(landscapePresets.realistisch)));
for (const name of ['dandrino', 'spielbar', 'gebirge', 'realistisch']) {
  console.log('INFO  preset ' + name + ' ' + JSON.stringify(landscapeOptions(landscapePresets[name])));
}

const first512 = build('realistisch', 512);
const again512 = build('realistisch', 512);
check(first512.terrain.hash === again512.terrain.hash, 'determinismus hash 512',
  first512.terrain.hash);
check(sameArray(first512.terrain.heightRaw, again512.terrain.heightRaw),
  'determinismus hoehen 512', `${first512.terrain.heightRaw.length} nodes`);
check(sameArray(first512.terrain.heightGrid, again512.terrain.heightGrid),
  'determinismus grid 512', `${first512.terrain.heightGrid.length} px`);
check(sameArray(first512.terrain.lakeGrid, again512.terrain.lakeGrid),
  'determinismus seen 512', `${first512.terrain.lakes.length} seen`);
check(sameArray(first512.terrain.riverPoints, again512.terrain.riverPoints),
  'determinismus maender 512',
  `${first512.terrain.riverPoints ? first512.terrain.riverPoints.length / 2 : 0} punkte`);
check(sameArray(first512.terrain.riverPointOffsets, again512.terrain.riverPointOffsets),
  'determinismus maender-offsets 512',
  `${first512.terrain.riverPointOffsets ? first512.terrain.riverPointOffsets.length : 0} offsets`);

const changed = build('realistisch', 512, { kSp: 0.012, iterations: 18, lakeMinArea: 64 });
check(changed.terrain.hash !== first512.terrain.hash, 'parameter aendern hash 512',
  `${first512.terrain.hash} != ${changed.terrain.hash}`);
const changedMount = build('realistisch', 512, { mountainShare: 0.85 });
check(changedMount.terrain.hash !== first512.terrain.hash, 'gebirge-parameter hash 512',
  `${first512.terrain.hash} != ${changedMount.terrain.hash}`);

const noLake = build('realistisch', 512, { lakeMinArea: 0 });
let noLakeWet = 0;
for (let i = 0; i < noLake.terrain.lakeMask.length; i++) if (noLake.terrain.lakeMask[i]) noLakeWet++;
check(noLake.terrain.lakes.length === 0 && noLakeWet === 0, 'seen 0 bei mindestflaeche 0',
  `${noLake.terrain.lakes.length} seen, ${noLakeWet} px`);

const dandrino512 = build('dandrino', 512);
const spielbar512 = build('spielbar', 512);
const gebirge512 = build('gebirge', 512);
check(spielbar512.terrain.hash !== first512.terrain.hash
  && gebirge512.terrain.hash !== first512.terrain.hash
  && dandrino512.terrain.hash !== first512.terrain.hash,
  'preset-hashes verschieden 512',
  [first512.terrain.hash, dandrino512.terrain.hash, spielbar512.terrain.hash,
    gebirge512.terrain.hash].join(' '));
check(dandrino512.terrain.metrics.lakeCount === 0, 'dandrino ohne seen',
  `${dandrino512.terrain.metrics.lakeCount}`);
check(dandrino512.terrain.metrics.valleyDepthPct < 1e-9, 'dandrino ohne erosion',
  `${dandrino512.terrain.metrics.valleyDepthPct.toFixed(4)} %`);
check(dandrino512.terrain.params.iterations === 0, 'dandrino iterationen 0',
  `${dandrino512.terrain.params.iterations}`);
check(spielbar512.terrain.metrics.flatShare > dandrino512.terrain.metrics.flatShare,
  'spielbar flacher als dandrino',
  `${(spielbar512.terrain.metrics.flatShare * 100).toFixed(1)} %`);
check(gebirge512.terrain.metrics.flatShare < first512.terrain.metrics.flatShare,
  'gebirge steiler als realistisch',
  `${(gebirge512.terrain.metrics.flatShare * 100).toFixed(1)} % < ${(first512.terrain.metrics.flatShare * 100).toFixed(1)} %`);
check(gebirge512.terrain.metrics.hypsometricIntegral > first512.terrain.metrics.hypsometricIntegral,
  'gebirge mehr hochland',
  `${gebirge512.terrain.metrics.hypsometricIntegral.toFixed(3)} > ${first512.terrain.metrics.hypsometricIntegral.toFixed(3)}`);
check(spielbar512.terrain.metrics.lakeCount > 0, 'spielbar mit seen',
  `${spielbar512.terrain.metrics.lakeCount}`);
check(gebirge512.terrain.metrics.lakeCount > 0, 'gebirge mit seen',
  `${gebirge512.terrain.metrics.lakeCount}`);

lakeCheck(first512.terrain, '512/7');
lakeCheck(spielbar512.terrain, '512/7 spielbar');
lakeCheck(gebirge512.terrain, '512/7 gebirge');
landscapeChecks(first512, dandrino512, '512/7');

const default1024 = build('realistisch', 1024);
const dandrino1024 = build('dandrino', 1024);
const m1024 = default1024.terrain.metrics;
console.log(`INFO  1024 build=${default1024.wallMs.toFixed(0)} ms hash=${default1024.terrain.hash} flat=${(m1024.flatShare * 100).toFixed(1)} % lakes=${m1024.lakeCount}/${m1024.lakeAreaPixels} px depth=${m1024.valleyDepthPct.toFixed(1)} % p99=${m1024.p99SlopePct.toFixed(2)} %`);
console.log('INFO  1024 timings ' + JSON.stringify(default1024.terrain.timings));
check(default1024.wallMs <= BUILD_LIMIT_MS, 'build-zeit 1024',
  `${default1024.wallMs.toFixed(0)} ms <= ${BUILD_LIMIT_MS} ms`);
check(m1024.flatShare >= default1024.landscape.slopeTarget, 'flachland-ziel 1024',
  `${(m1024.flatShare * 100).toFixed(1)} % >= ${(default1024.landscape.slopeTarget * 100).toFixed(1)} %`);
check(m1024.valleyDepthPct <= m1024.valleyDepthCapPct + 1e-6, 'taltiefe cap 1024',
  `${m1024.valleyDepthPct.toFixed(2)} % <= ${m1024.valleyDepthCapPct.toFixed(2)} %`);
check(m1024.riverMonoShare >= 0.90, 'fluesse abwaerts 1024',
  `${(m1024.riverMonoShare * 100).toFixed(2)} %`);
check(m1024.riverMaxRiseRaw <= default1024.terrain.params.maxDelta + EPS,
  'fluss-anstieg begrenzt 1024',
  `${m1024.riverMaxRiseRaw.toFixed(4)} <= ${default1024.terrain.params.maxDelta}`);
check(m1024.riverSinuosityMean >= 1.15 && m1024.riverSinuosityMean <= 1.5,
  'maender sinuositaet mittel 1024', `Ø ${m1024.riverSinuosityMean.toFixed(3)}`);
check(m1024.riverSinuosityNaturalMin >= 1.10 && m1024.riverSinuosityNaturalMax <= 1.52,
  'maender sinuositaet bereich 1024',
  `${m1024.riverSinuosityNaturalMin.toFixed(3)}..${m1024.riverSinuosityNaturalMax.toFixed(3)}`);
check(m1024.riverMaxTurnDeg <= 60 + 1e-6, 'maender keine scharfen knicke 1024',
  `max ${m1024.riverMaxTurnDeg.toFixed(1)}°`);
check(m1024.flatShare > dandrino1024.terrain.metrics.flatShare, 'mehr flachland als dandrino 1024',
  `${(m1024.flatShare * 100).toFixed(1)} % > ${(dandrino1024.terrain.metrics.flatShare * 100).toFixed(1)} %`);
check(m1024.p99SlopePct <= dandrino1024.terrain.metrics.p99SlopePct + 1e-6,
  'weniger extremslope als dandrino 1024',
  `${m1024.p99SlopePct.toFixed(2)} % <= ${dandrino1024.terrain.metrics.p99SlopePct.toFixed(2)} %`);
lakeCheck(default1024.terrain, '1024/7');

console.log('INFO  summary');
for (const item of [first512, dandrino512, spielbar512, gebirge512, default1024, dandrino1024]) {
  const t = item.terrain;
  const m = t.metrics;
  console.log(`INFO  ${t.res}/${t.seed} hash=${t.hash} build=${t.buildMs.toFixed(0)} ms flat=${(m.flatShare * 100).toFixed(1)} % lakes=${m.lakeCount}/${m.lakeAreaPixels} px depth=${m.valleyDepthPct.toFixed(1)} % p99=${m.p99SlopePct.toFixed(2)} % main=${(m.mainRiverShare * 100).toFixed(1)} %`);
}

console.log(fail === 0 ? 'LANDSCAPE_OK' : 'LANDSCAPE_FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
