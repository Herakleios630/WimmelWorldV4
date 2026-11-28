const { buildTerrain } = require('./terrain.js');
const climateApi = require('./climate.js');

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

const RESOLUTIONS = [512, 1024];
const SEEDS = [7, 8];
const TERRAIN_LIMIT_MS = 60000;
const CLIMATE_LIMIT_MS = 15000;
const EPS = 1e-9;

function sameArray(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function sum(values) {
  let value = 0;
  for (let i = 0; i < values.length; i++) value += values[i];
  return value;
}

function analyzeClimate(terrain, climate) {
  const res = climate.res;
  const mask = terrain.mask;
  const lakeMask = terrain.lakeMask || new Uint8Array(res * res);
  const height = terrain.surfaceGrid || terrain.heightGrid;
  const n = res * res;
  const cm = climate.metrics;
  let nan = 0;
  let maxAdjacentTemp = 0;
  let tempJumps = 0;
  let forestAboveTreeLine = 0;
  let alpineBelowTreeLine = 0;
  let treeLineMismatch = 0;
  let waterBiomeMismatch = 0;
  let snowWarm = 0;
  let snowCount = 0;
  let snowMinHeight = Infinity;
  let snowMaxTemp = -Infinity;
  let forestCount = 0;
  let maxForestHeight = -Infinity;
  let minNonForestAboveTreeLine = Infinity;
  let biomeCountSum = 0;
  let vegetationCountSum = 0;
  for (let i = 0; i < n; i++) {
    if (!isFinite(climate.temperature[i]) || !isFinite(climate.tempSummer[i])
      || !isFinite(climate.tempWinter[i]) || !isFinite(climate.precipitation[i])
      || !isFinite(climate.moisture[i]) || !isFinite(climate.treeLine[i])
      || !isFinite(climate.vegetationDensity[i])) nan++;
    const water = !mask[i] || lakeMask[i];
    if (water) {
      if (climate.biome[i] !== 0) waterBiomeMismatch++;
      continue;
    }
    const h = height[i];
    const tree = climate.treeLine[i];
    const treeFlag = climate.treeLineMask[i] ? 1 : 0;
    if (treeFlag !== (h <= tree ? 1 : 0)) treeLineMismatch++;
    const veg = climate.vegetation[i];
    const bio = climate.biome[i];
    if (veg === 8 || veg === 9 || veg === 10) {
      forestCount++;
      if (h > maxForestHeight) maxForestHeight = h;
      if (h > tree + EPS) forestAboveTreeLine++;
    }
    if (bio === 2 || bio === 7 || bio === 8) {
      if (h < tree - EPS) alpineBelowTreeLine++;
      if (h < minNonForestAboveTreeLine) minNonForestAboveTreeLine = h;
    }
    if (bio === 8) {
      snowCount++;
      if (h < snowMinHeight) snowMinHeight = h;
      if (climate.tempSummer[i] > snowMaxTemp) snowMaxTemp = climate.tempSummer[i];
      if (climate.tempSummer[i] > climate.params.snowSummerC + 1e-3) snowWarm++;
    }
  }
  for (let y = 0; y < res; y++) {
    const row = y * res;
    for (let x = 0; x < res; x++) {
      const i = row + x;
      if (!mask[i] || lakeMask[i]) continue;
      if (x + 1 < res && mask[i + 1] && !lakeMask[i + 1]) {
        const d = Math.abs(climate.temperature[i] - climate.temperature[i + 1]);
        if (d > maxAdjacentTemp) maxAdjacentTemp = d;
        if (d > 2) tempJumps++;
      }
      if (y + 1 < res && mask[i + res] && !lakeMask[i + res]) {
        const d = Math.abs(climate.temperature[i] - climate.temperature[i + res]);
        if (d > maxAdjacentTemp) maxAdjacentTemp = d;
        if (d > 2) tempJumps++;
      }
    }
  }
  for (let i = 0; i < cm.biomeCounts.length; i++) biomeCountSum += cm.biomeCounts[i];
  for (let i = 0; i < cm.vegetationCounts.length; i++) {
    vegetationCountSum += cm.vegetationCounts[i];
  }
  const bandCount = 5;
  const bandLo = cm.treeLineAvg;
  const bandSpan = (1 - bandLo) / bandCount;
  const bandLand = new Array(bandCount).fill(0);
  const bandForest = new Array(bandCount).fill(0);
  for (let i = 0; i < n; i++) {
    if (!mask[i] || lakeMask[i]) continue;
    const t = (height[i] - bandLo) / bandSpan;
    if (t < 0) continue;
    const band = Math.min(bandCount - 1, Math.floor(t));
    bandLand[band]++;
    const veg = climate.vegetation[i];
    if (veg === 8 || veg === 9 || veg === 10) bandForest[band]++;
  }
  const forestBands = bandLand.map(function (count, index) {
    return count > 0 ? bandForest[index] / count : 0;
  });
  let treeLineMonotonicViolations = 0;
  for (let i = 1; i < bandCount; i++) {
    if (forestBands[i] > forestBands[i - 1] + 0.05) treeLineMonotonicViolations++;
  }
  return {
    nan: nan,
    maxAdjacentTemp: maxAdjacentTemp,
    tempJumps: tempJumps,
    forestAboveTreeLine: forestAboveTreeLine,
    alpineBelowTreeLine: alpineBelowTreeLine,
    treeLineMismatch: treeLineMismatch,
    waterBiomeMismatch: waterBiomeMismatch,
    snowWarm: snowWarm,
    snowCount: snowCount,
    snowMinHeight: snowMinHeight,
    snowMaxTemp: snowMaxTemp,
    forestCount: forestCount,
    maxForestHeight: maxForestHeight,
    minNonForestAboveTreeLine: minNonForestAboveTreeLine,
    biomeCountSum: biomeCountSum,
    vegetationCountSum: vegetationCountSum,
    forestBands: forestBands,
    treeLineMonotonicViolations: treeLineMonotonicViolations,
  };
}

function biomeCheck(climate, detail, tag) {
  const cm = climate.metrics;
  check(cm.nan === 0, `klima ohne NaN ${tag}`, `${cm.nan}`);
  check(cm.tempMeanMin > -60 && cm.tempMeanMax < 60 && cm.tempMeanMax - cm.tempMeanMin > 5,
    `temperaturbereich plausibel ${tag}`,
    `${cm.tempMeanMin.toFixed(1)}..${cm.tempMeanMax.toFixed(1)} °C`);
  check(cm.tempSummerMax > cm.tempMeanMax && cm.tempWinterMin < cm.tempMeanMin,
    `jahreszeiten getrennt ${tag}`,
    `sommer max ${cm.tempSummerMax.toFixed(1)}, winter min ${cm.tempWinterMin.toFixed(1)}`);
  check(cm.precipMin >= 0 && cm.precipMax <= 4500 && cm.precipMax - cm.precipMin > 100,
    `niederschlag plausibel ${tag}`,
    `${Math.round(cm.precipMin)}..${Math.round(cm.precipMax)} mm`);
  check(cm.heightTempCorrelation < -0.6, `temperatur faellt mit hoehe ${tag}`,
    `r=${cm.heightTempCorrelation.toFixed(3)}`);
  check(detail.maxAdjacentTemp <= 3, `keine temperatursprunge ${tag}`,
    `max=${detail.maxAdjacentTemp.toFixed(3)} °C, >2=${detail.tempJumps}`);
  check(cm.luvLeeRatio > 1.15, `luv feuchter als lee ${tag}`,
    `${cm.luvPrecipAvg.toFixed(0)} / ${cm.leePrecipAvg.toFixed(0)} mm = ${cm.luvLeeRatio.toFixed(2)}`);
  check(cm.tundraForestAdjacencyShare < 0.005, `tundra nicht direkt am regenwald ${tag}`,
    `${cm.tundraForestAdjacency}/${cm.landAdjacency}`);
  check(cm.snowForestAdjacencyShare < 0.005, `schnee nicht direkt am regenwald ${tag}`,
    `${cm.snowForestAdjacency}/${cm.landAdjacency}`);
  check(detail.forestAboveTreeLine === 0, `wald nur unter baumgrenze ${tag}`,
    `${detail.forestAboveTreeLine}`);
  check(detail.alpineBelowTreeLine === 0, `alpin/tundra/schnee nur ueber baumgrenze ${tag}`,
    `${detail.alpineBelowTreeLine}`);
  check(detail.treeLineMismatch === 0, `baumgrenzen-maske konsistent ${tag}`,
    `${detail.treeLineMismatch}`);
  check(detail.treeLineMonotonicViolations === 0, `baumgrenze monoton mit hoehe ${tag}`,
    detail.forestBands.map(function (value) { return (value * 100).toFixed(1); }).join(' '));
  check(detail.waterBiomeMismatch === 0, `wasser-biom konsistent ${tag}`,
    `${detail.waterBiomeMismatch}`);
  check(detail.snowWarm === 0 && (detail.snowCount === 0 || detail.snowMinHeight > 0.5),
    `schnee nur oben ${tag}`,
    `${detail.snowCount} px, minH=${detail.snowCount ? detail.snowMinHeight.toFixed(3) : '-'}`);
  check(cm.treeLineMax > cm.treeLineMin, `baumgrenze variiert ${tag}`,
    `${cm.treeLineMin.toFixed(3)}..${cm.treeLineMax.toFixed(3)}`);
  check(cm.moistureMax > cm.moistureMin + 0.1, `feuchte variiert ${tag}`,
    `${cm.moistureMin.toFixed(3)}..${cm.moistureMax.toFixed(3)}`);
  check(detail.biomeCountSum === climate.res * climate.res, `biom-flaechen vollstaendig ${tag}`,
    `${detail.biomeCountSum}/${climate.res * climate.res}`);
  check(detail.vegetationCountSum === climate.res * climate.res,
    `vegetations-flaechen vollstaendig ${tag}`,
    `${detail.vegetationCountSum}/${climate.res * climate.res}`);
  let landBiomes = 0;
  for (let i = 1; i < cm.biomeCounts.length; i++) {
    if (cm.biomeCounts[i] > 0) landBiomes++;
  }
  check(landBiomes >= 6, `biomvielfalt ${tag}`, `${landBiomes}/8 landbiome`);
  check(cm.biomeCounts[3] > 0 && cm.biomeCounts[4] > 0 && cm.biomeCounts[5] > 0,
    `wald und grasland vorhanden ${tag}`,
    `taiga=${cm.biomeCounts[3]} wald=${cm.biomeCounts[4]} gras=${cm.biomeCounts[5]}`);
}

const baseBuilds = new Map();
const summaries = [];
for (const res of RESOLUTIONS) {
  const radius = res === 512 ? 1 : 2;
  for (const seed of SEEDS) {
    const tTerrain = performance.now();
    const terrain = buildTerrain({ seed: seed, res: res, radius: radius });
    const terrainMs = performance.now() - tTerrain;
    const tClimate = performance.now();
    const climate = climateApi.buildClimate({ terrain: terrain, seed: seed, res: res });
    const climateMs = performance.now() - tClimate;
    const tag = `${res}/${seed}`;
    console.log(`INFO  ${tag} terrain=${terrainMs.toFixed(0)} ms climate=${climateMs.toFixed(0)} ms terrainHash=${terrain.hash} climateHash=${climate.hash}`);
    console.log(`INFO  ${tag} temp=${climate.metrics.tempMeanMin.toFixed(1)}..${climate.metrics.tempMeanMax.toFixed(1)} °C precip=${Math.round(climate.metrics.precipMin)}..${Math.round(climate.metrics.precipMax)} mm treeLine=${climate.metrics.treeLineMin.toFixed(3)}..${climate.metrics.treeLineMax.toFixed(3)} forest=${(climate.metrics.forestShare * 100).toFixed(1)} % snow=${(climate.metrics.snowShare * 100).toFixed(2)} %`);
    check(terrainMs <= TERRAIN_LIMIT_MS, `terrain build-zeit ${tag}`,
      `${terrainMs.toFixed(0)} ms <= ${TERRAIN_LIMIT_MS} ms`);
    check(climateMs <= CLIMATE_LIMIT_MS, `klima build-zeit ${tag}`,
      `${climateMs.toFixed(0)} ms <= ${CLIMATE_LIMIT_MS} ms`);
    check(/^[0-9a-f]{8}$/.test(climate.hash), `klima hash-format ${tag}`, climate.hash);
    const detail = analyzeClimate(terrain, climate);
    biomeCheck(climate, detail, tag);
    baseBuilds.set(tag, { terrain: terrain, climate: climate, detail: detail });
    summaries.push({ res: res, seed: seed, terrainMs: terrainMs, climateMs: climateMs,
      terrainHash: terrain.hash, climateHash: climate.hash,
      tempMin: climate.metrics.tempMeanMin, tempMax: climate.metrics.tempMeanMax,
      precipMin: climate.metrics.precipMin, precipMax: climate.metrics.precipMax,
      forestShare: climate.metrics.forestShare, snowShare: climate.metrics.snowShare,
      biomes: climate.metrics.biomeCounts, treeLineMin: climate.metrics.treeLineMin,
      treeLineMax: climate.metrics.treeLineMax });
  }
  const first = baseBuilds.get(`${res}/7`).terrain;
  const again = climateApi.buildClimate({ terrain: first, seed: 7, res: res });
  const original = baseBuilds.get(`${res}/7`).climate;
  check(again.hash === original.hash, `determinismus hash ${res}`,
    `${original.hash} == ${again.hash}`);
  check(sameArray(again.temperature, original.temperature), `determinismus temperatur ${res}`,
    `${original.temperature.length} px`);
  check(sameArray(again.precipitation, original.precipitation),
    `determinismus niederschlag ${res}`, `${original.precipitation.length} px`);
  check(sameArray(again.biome, original.biome), `determinismus biome ${res}`,
    `${original.biome.length} px`);
  check(baseBuilds.get(`${res}/7`).climate.hash !== baseBuilds.get(`${res}/8`).climate.hash,
    `seed-varianten ${res}`,
    `${baseBuilds.get(`${res}/7`).climate.hash} != ${baseBuilds.get(`${res}/8`).climate.hash}`);
}

const base512 = baseBuilds.get('512/7');
const terrain512 = base512.terrain;
const warm = climateApi.buildClimate({
  terrain: terrain512,
  seed: 7,
  res: 512,
  climate: { lapseRateCPerKm: 9 },
});
check(warm.metrics.tempMeanAvg < base512.climate.metrics.tempMeanAvg,
  'lapse rate kuehlt staerker',
  `${warm.metrics.tempMeanAvg.toFixed(2)} < ${base512.climate.metrics.tempMeanAvg.toFixed(2)} °C`);
check(warm.hash !== base512.climate.hash, 'lapse-rate parameter hash',
  `${base512.climate.hash} != ${warm.hash}`);
const wet = climateApi.buildClimate({
  terrain: terrain512,
  seed: 7,
  res: 512,
  climate: { moistureFactor: 1.35 },
});
check(wet.metrics.moistureAvg > base512.climate.metrics.moistureAvg,
  'feuchte-faktor erhoeht feuchte',
  `${wet.metrics.moistureAvg.toFixed(3)} > ${base512.climate.metrics.moistureAvg.toFixed(3)}`);
check(wet.metrics.wetlandShare >= base512.climate.metrics.wetlandShare,
  'feuchte-faktor erhoeht feuchtgebiete',
  `${(wet.metrics.wetlandShare * 100).toFixed(2)} % >= ${(base512.climate.metrics.wetlandShare * 100).toFixed(2)} %`);
check(wet.hash !== base512.climate.hash, 'feuchte parameter hash',
  `${base512.climate.hash} != ${wet.hash}`);
const eastWind = climateApi.buildClimate({
  terrain: terrain512,
  seed: 7,
  res: 512,
  climate: { windFromDeg: 90 },
});
check(eastWind.hash !== base512.climate.hash, 'windrichtung parameter hash',
  `${base512.climate.hash} != ${eastWind.hash}`);
check(eastWind.metrics.luvLeeRatio > 1.05, 'windrichtung luv/lee',
  `ratio=${eastWind.metrics.luvLeeRatio.toFixed(2)}`);
const continental = climateApi.buildClimate({
  terrain: terrain512,
  seed: 7,
  res: 512,
  climate: { continentalityStrength: 1.5 },
});
check(continental.hash !== base512.climate.hash, 'kontinentalitaet parameter hash',
  `${base512.climate.hash} != ${continental.hash}`);
check(continental.metrics.precipAvg < base512.climate.metrics.precipAvg,
  'kontinentalitaet trocknet',
  `${continental.metrics.precipAvg.toFixed(0)} < ${base512.climate.metrics.precipAvg.toFixed(0)} mm`);

const signatures = new Set();
for (const item of summaries) signatures.add(item.climateHash);
check(signatures.size === summaries.length, 'res/seed klima-hashes eindeutig',
  `${signatures.size}/${summaries.length}`);
check(new Set(summaries.map(function (s) { return s.terrainHash; })).size === summaries.length,
  'res/seed terrain-hashes eindeutig', `${summaries.length}`);

console.log('INFO  summary');
for (let i = 0; i < summaries.length; i++) {
  const s = summaries[i];
  console.log(`INFO  ${s.res}/${s.seed} terrain=${s.terrainMs.toFixed(0)} ms climate=${s.climateMs.toFixed(0)} ms terrainHash=${s.terrainHash} climateHash=${s.climateHash} temp=${s.tempMin.toFixed(1)}..${s.tempMax.toFixed(1)} °C precip=${Math.round(s.precipMin)}..${Math.round(s.precipMax)} mm forest=${(s.forestShare * 100).toFixed(1)} % snow=${(s.snowShare * 100).toFixed(2)} % treeLine=${s.treeLineMin.toFixed(3)}..${s.treeLineMax.toFixed(3)}`);
  console.log(`INFO  ${s.res}/${s.seed} biome=${s.biomes.join('/')}`);
}

console.log(fail === 0 ? 'CLIMATE_OK' : 'CLIMATE_FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
