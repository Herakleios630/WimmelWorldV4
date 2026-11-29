(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_AOI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const TERRAIN_DRAINAGE = root.WORLD_TERRAIN
    || (typeof require === 'function' ? (function () {
      try {
        return require('./terrain.js');
      } catch (error) {
        return null;
      }
    })() : null);

  const DEFAULTS = {
    size: 1024,
    microreliefMeters: 0.6,
    worldMeters: 71000,
    reliefMeters: 1200,
    seaLevelMeters: 0,
    noiseOctaves: 4,
    noiseBaseWavelengthM: 32,
    noiseLacunarity: 2,
    noisePersistence: 0.5,
    amplitudeCapFactor: 1.8,
    coastFadeMeters: 48,
    slopeRef: 0.30,
    heightFactorLow: 0.35,
    heightFactorSpan: 0.90,
    slopeFactorLow: 0.55,
    slopeFactorSpan: 0.90,
    sampleQuantizationPx: 0.000001,
    noiseQuantizationM: 0.001,
    noiseStrength: 1,
    multiscale: false,
    midWavelengthM: 96,
    ridgeWavelengthM: 140,
    midOctaves: 3,
    ridgeOctaves: 3,
    multiscaleCapFactor: 7.0,
    structure: true,
    structureStrength: 1,
    structureAmplitudeM: 24,
    structureWavelengthM: 720,
    structureRidgeWavelengthM: 380,
    structureValleyWavelengthM: 460,
    structureWarpWavelengthM: 700,
    structureWarpAmplitudeM: 15,
    structureWarpStrength: 0.18,
    structureFbmStrength: 0.38,
    structureRidgeStrength: 1.00,
    structureValleyStrength: 0.34,
    structureBillowStrength: 0,
    structureRidgeSlopeLow: 0.15,
    structureRidgeSlopeSpan: 0.55,
    structureOctaves: 2,
    structureLacunarity: 1.7,
    structurePersistence: 0.5,
    structureHeightLow: 0.30,
    structureHeightSpan: 0.70,
    structureSlopeLow: 0.35,
    structureSlopeSpan: 0.65,
    structureCapFactor: 2.4,
    erosionStrength: 0.55,
    erosionIterations: 8,
    erosionDiffusion: 0.05,
    erosionHalo: 8,
    erosionHardness: 0,
    erosionHardnessScaleM: 420,
    sedimentCapacityM: 0,
    talusStrength: 0,
    talusSlopeThreshold: 0.45,
    depositionStrength: 0,
    smoothStrength: 0,
    smoothRadius: 2,
    valleyBlendStrength: 0,
    terrainCutoffM: 0,
    riverWidthScale: 0,
    riverWidthExponent: 0.4,
    riverPipeline: 'v2',
    riverDensityMinOrder: 2,
    riverDensityScoreMin: 2.0,
    riverCrossingCheck: true,
    riverCrossingClearanceM: 2,
    riverCrossingGate: 'legacy',
    riverCrossingNodeExclusionM: 6,
    riverDepthScale: 1,
    riverMainVolume: 6.5,
    riverDepthMaxM: 9,
    riverProfileCarve: false,
    riverCarveZoneFactor: 7,
    riverCarveCoreMinM: 1,
    riverCarveCoreMaxM: 3,
    riverProfileMinDropM: 0.05,
    contourInterval: 10,
    contourMaxLevels: 512,
  };
  const SIZE_OPTIONS = [256, 512, 1024, 1725];
  const BIOME_FACTORS = [0, 0.55, 0.70, 0.90, 1.00, 0.80, 0.35, 1.35, 0.60];
  const BIOME_NOISE = [
    { fine: 0.00, mid: 0.00, ridge: 0.00, msFine: 1.00 },
    { fine: 0.55, mid: 0.35, ridge: 0.00, msFine: 1.00 },
    { fine: 0.70, mid: 0.45, ridge: 0.00, msFine: 1.00 },
    { fine: 0.90, mid: 0.85, ridge: 0.15, msFine: 0.85 },
    { fine: 1.00, mid: 1.25, ridge: 0.35, msFine: 0.80 },
    { fine: 0.80, mid: 0.60, ridge: 0.00, msFine: 0.90 },
    { fine: 0.35, mid: 0.20, ridge: 0.00, msFine: 1.00 },
    { fine: 1.35, mid: 2.40, ridge: 3.40, msFine: 0.60 },
    { fine: 0.60, mid: 1.40, ridge: 1.80, msFine: 0.80 },
  ];
  const BIOME_STRUCTURE = [
    { wave: 0.00, ridge: 0.00, valley: 0.00 },
    { wave: 0.12, ridge: 0.00, valley: 0.05 },
    { wave: 0.25, ridge: 0.05, valley: 0.12 },
    { wave: 0.50, ridge: 0.45, valley: 0.30 },
    { wave: 0.65, ridge: 0.60, valley: 0.38 },
    { wave: 0.55, ridge: 0.08, valley: 0.25 },
    { wave: 0.20, ridge: 0.00, valley: 0.18 },
    { wave: 0.90, ridge: 1.90, valley: 1.00 },
    { wave: 0.65, ridge: 1.30, valley: 0.70 },
  ];
  const BIOME_NAMES = [
    'Wasser',
    'Küste',
    'Tundra',
    'Taiga/Nadelwald',
    'Gemäßigter Misch-/Laubwald',
    'Grasland/Steppe',
    'Feuchtgebiet/Sumpf',
    'Gebirge/Fels',
    'Schnee/Eis',
  ];
  const CHUNK_DEFAULTS = {
    samples: 69,
    meters: 69,
    span: 3,
    windowSamples: 207,
    windowMeters: 207,
  };
  const CHUNK_MATERIAL_NAMES = [
    'Wasser',
    'Sand/Kies',
    'Gras',
    'Waldboden',
    'Erde',
    'Schlamm/Sumpf',
    'Fels',
  ];
  const CHUNK_MATERIAL_COLORS = [
    [38, 96, 150],
    [214, 198, 152],
    [108, 150, 72],
    [70, 102, 56],
    [138, 112, 78],
    [90, 104, 72],
    [128, 124, 120],
  ];
  const CHUNK_MATERIAL_BIOMASS = [0, 0.04, 0.60, 0.95, 0.22, 0.72, 0.03];
  const CHUNK_DERIVATION = {
    method: 'aoi-copy-1m',
    version: 1,
    sourceSize: 256,
  };
  const CHUNK_SHORE_DISTANCE = 3;
  const CHUNK_SHALLOW_DISTANCE = 2;
  const CHUNK_CLASS_MARGIN = 18;
  const SEED_SALT = 0x9e3779b1;
  const MID_SEED_SALT = 0x51ed270b;
  const RIDGE_SEED_SALT = 0x2545f491;
  const WARP_SEED_SALT = 0x68e31da4;
  const STRUCT_SEED_SALT = 0x1b56c4e9;
  const VALLEY_SEED_SALT = 0x7f4a7c15;
  const RIDGE_MF_SEED_SALT = 0x27d4eb2d;
  const VALLEY_MF_SEED_SALT = 0x165667b1;
  const BILLOW_SEED_SALT = 0x3c6ef372;
  const HARDNESS_SEED_SALT = 0x6b8b4567;
  const RIVER_CROSSING_ITERATIONS = 8;
  const RIVER_CROSSING_REACH_M = 6;
  const BIOME_HARDNESS = [0.20, 0.25, 0.40, 0.55, 0.50, 0.35, 0.15, 0.85, 0.70];
  const SLOPE_HIST_EDGES = [0.1, 0.25, 0.5, 1.0, 2.0, 3.0, 4.0, 6.0];
  const CLIFF_SLOPE_THRESHOLD = 1.0;
  const VALLEY_EDGE_REACH_M = 28;
  const HOLE_DEPTH_M = 0.15;
  const STREAM_M = 0.5;
  const STREAM_N = 1.0;
  const STREAM_K = 1.8;
  const STREAM_MAX_CUT_M = 1.4;
  const STREAM_MAX_TOTAL_M = 24;
  const RIVER_WIDTH_MIN_M = 4;
  const RIVER_WIDTH_MAX_M = 26;
  const RIVER_VALLEY_REACH_M = 24;
  const RIVER_WIDTH_PHYSICAL_MIN_M = 1;
  const RIVER_WIDTH_PHYSICAL_MAX_M = 20;
  const RIVER_WIDTH_PHYSICAL_K = 0.7;
  const RIVER_WIDTH_DRY_VOLUME = 0.05;
  const RIVER_DEPTH_PHYSICAL_MIN_RATIO = 0.35;
  const RIVER_DEPTH_DRY_SCALE = 0.15;
  const RIVER_DEPTH_DRY_MAX_M = 0.3;
  const RIVER_PROFILE_TOLERANCE_M = 0.001;
  const RIVER_CARVE_MAX_INFLUENCE_M = 100;
  const RIVER_WATER_DEPTH_K = 0.4;
  const RIVER_WATER_DEPTH_EXP = 0.65;
  const RIVER_WATER_DEPTH_MAX_M = 3;
  const RIVER_WATER_SHALLOW_DEPTH_M = 0.6;
  const RIVER_WATER_SHORE_MIN_M = 3;
  const RIVER_WATER_SHORE_MAX_M = 7;
  const RIVER_WATER_BLEND_M = 4;
  const RIVER_WATER_SECTION_DROP_M = 0.08;
  const RIVER_WATER_SECTION_MAX = 1024;
  const RIVER_WATER_MIN_BACH_M = 2;
  const RIVER_WATER_RASTER_HALF_MIN_PX = 1;
  const RIVER_WATER_AA_PX = 2;
  const RIVER_WATER_COVERAGE_THRESHOLD = 0.5;
  const CONFLUENCE_POOL_RADIUS_WIDTHS = 2.5;
  const CONFLUENCE_POOL_RADIUS_MIN_M = 2.5;
  const CONFLUENCE_POOL_RADIUS_MAX_M = 10;
  const CONFLUENCE_POOL_AA_PX = 1;
  const RIVER_CROSSING_GATE_ITERATIONS = 14;
  const CUTOFF_SLOPE_FULL = Math.tan(25 * Math.PI / 180);
  const CUTOFF_SLOPE_HALF = Math.tan(35 * Math.PI / 180);
  const HASH_START = 0x811c9dc5;

  function nowMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : 0;
  }

  function clamp(value, lo, hi) {
    if (value < lo) return lo;
    if (value > hi) return hi;
    return value;
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function finiteOr(value, fallback) {
    const n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function wavelengthOr(value, fallback, lo, hi) {
    const n = finiteOr(value, fallback);
    return clamp(n > 0 ? n : fallback, lo, hi);
  }

  function normalizeSize(value) {
    const n = Number(value);
    return SIZE_OPTIONS.indexOf(n) >= 0 ? n : DEFAULTS.size;
  }

  function normalizeSeed(value) {
    const n = Number(value);
    if (!isFinite(n) || n <= 0) return 1;
    return n >>> 0;
  }

  function octavesForCutoff(baseWavelength, requested, cutoffM, lacunarity) {
    if (!(cutoffM > 0) || !(requested > 0)) return requested;
    const threshold = cutoffM;
    let wavelength = baseWavelength;
    let count = 1;
    while (count < requested && wavelength / lacunarity >= threshold) {
      wavelength /= lacunarity;
      count++;
    }
    return count;
  }

  function riverWidthBandFor(order) {
    if (order <= 1) return [RIVER_WIDTH_PHYSICAL_MIN_M, 1];
    if (order === 2) return [1, 3];
    if (order <= 4) return [3, 10];
    return [10, RIVER_WIDTH_PHYSICAL_MAX_M];
  }

  function riverWaterActive(river) {
    return river.perennial === 1 || (river.order || 1) >= 2;
  }

  function normalizeOptions(options) {
    const opts = options || {};
    const terrain = opts.terrain;
    if (!terrain || !terrain.surfaceGrid || !terrain.mask || !terrain.res) {
      throw new Error('aoi: terrain with surfaceGrid, mask and res required');
    }
    const res = Number(terrain.res);
    let chunkX = NaN;
    let chunkY = NaN;
    const chunkOpt = opts.chunk;
    if (chunkOpt && typeof chunkOpt === 'object') {
      chunkX = finiteOr(chunkOpt.x, NaN);
      chunkY = finiteOr(chunkOpt.y, NaN);
    } else if (typeof chunkOpt === 'string') {
      const parts = chunkOpt.split(',');
      chunkX = finiteOr(parts[0], NaN);
      chunkY = finiteOr(parts[1], NaN);
    }
    if (!isFinite(chunkX) || !isFinite(chunkY)) {
      chunkX = finiteOr(opts.chunkX, NaN);
      chunkY = finiteOr(opts.chunkY, NaN);
    }
    let chunkSpan = Math.round(finiteOr(opts.chunkSpan, CHUNK_DEFAULTS.span));
    if (!(chunkSpan >= 1) || chunkSpan % 2 === 0) chunkSpan = CHUNK_DEFAULTS.span;
    if (chunkSpan > 7) chunkSpan = 7;
    const chunkMode = isFinite(chunkX) && isFinite(chunkY);
    let size = normalizeSize(opts.size === undefined ? DEFAULTS.size : opts.size);
    let cx = clamp(finiteOr(opts.cx, res / 2), 0, res);
    let cy = clamp(finiteOr(opts.cy, res / 2), 0, res);
    if (chunkMode) {
      chunkX = clamp(Math.round(chunkX), 0, res - 1);
      chunkY = clamp(Math.round(chunkY), 0, res - 1);
      size = CHUNK_DEFAULTS.samples * chunkSpan;
      cx = chunkX + 0.5;
      cy = chunkY + 0.5;
    }
    const worldMeters = finiteOr(opts.worldMeters, DEFAULTS.worldMeters) > 0
      ? finiteOr(opts.worldMeters, DEFAULTS.worldMeters) : DEFAULTS.worldMeters;
    const reliefMeters = finiteOr(opts.reliefMeters, DEFAULTS.reliefMeters) > 0
      ? finiteOr(opts.reliefMeters, DEFAULTS.reliefMeters) : DEFAULTS.reliefMeters;
    const microrelief = clamp(finiteOr(opts.microreliefMeters, DEFAULTS.microreliefMeters), 0, 10);
    const octaves = clamp(Math.round(finiteOr(opts.noiseOctaves, DEFAULTS.noiseOctaves)), 1, 8);
    const climate = opts.climate || null;
    let biomeGrid = opts.biome || null;
    let biomeRes = opts.biomeRes ? Number(opts.biomeRes) : 0;
    if (!biomeGrid && climate && climate.biome) {
      biomeGrid = climate.biome;
      biomeRes = Number(climate.res) || res;
    }
    if (biomeGrid && (!biomeRes || biomeGrid.length !== biomeRes * biomeRes)) {
      biomeGrid = null;
      biomeRes = 0;
    }
    const structure = !chunkMode
      && (opts.structure === undefined ? DEFAULTS.structure : !!opts.structure);
    const structureStrength = clamp(finiteOr(opts.structureStrength,
      DEFAULTS.structureStrength), 0, 2);
    const structureAmplitudeM = clamp(finiteOr(opts.structureAmplitudeM,
      DEFAULTS.structureAmplitudeM), 0, 80);
    const structureFbmStrength = clamp(finiteOr(opts.structureFbmStrength,
      DEFAULTS.structureFbmStrength), 0, 2);
    const structureRidgeStrength = clamp(finiteOr(opts.structureRidgeStrength,
      DEFAULTS.structureRidgeStrength), 0, 3);
    const structureValleyStrength = clamp(finiteOr(opts.structureValleyStrength,
      DEFAULTS.structureValleyStrength), 0, 2);
    const structureBillowStrength = clamp(finiteOr(opts.structureBillowStrength,
      DEFAULTS.structureBillowStrength), 0, 2);
    const structureRidgeSlopeLow = clamp(finiteOr(opts.structureRidgeSlopeLow,
      DEFAULTS.structureRidgeSlopeLow), 0, 1);
    const structureRidgeSlopeSpan = clamp(finiteOr(opts.structureRidgeSlopeSpan,
      DEFAULTS.structureRidgeSlopeSpan), 0.05, 1);
    const erosionIterations = clamp(Math.round(finiteOr(opts.erosionIterations,
      DEFAULTS.erosionIterations)), 0, 16);
    const erosionHalo = clamp(Math.round(finiteOr(opts.erosionHalo,
      DEFAULTS.erosionHalo)), 2, 64);
    const erosionHardness = clamp(finiteOr(opts.erosionHardness,
      DEFAULTS.erosionHardness), 0, 1);
    const erosionHardnessScaleM = finiteOr(opts.erosionHardnessScaleM,
      DEFAULTS.erosionHardnessScaleM) > 0
      ? finiteOr(opts.erosionHardnessScaleM, DEFAULTS.erosionHardnessScaleM)
      : DEFAULTS.erosionHardnessScaleM;
    const sedimentCapacityM = clamp(finiteOr(opts.sedimentCapacityM,
      DEFAULTS.sedimentCapacityM), 0, 8);
    const talusStrength = clamp(finiteOr(opts.talusStrength,
      DEFAULTS.talusStrength), 0, 1);
    const talusSlopeThreshold = clamp(finiteOr(opts.talusSlopeThreshold,
      DEFAULTS.talusSlopeThreshold), 0.05, 4);
    const depositionStrength = clamp(finiteOr(opts.depositionStrength,
      DEFAULTS.depositionStrength), 0, 1);
    const smoothStrength = clamp(finiteOr(opts.smoothStrength,
      DEFAULTS.smoothStrength), 0, 1);
    const smoothRadius = clamp(Math.round(finiteOr(opts.smoothRadius,
      DEFAULTS.smoothRadius)), 1, 3);
    const valleyBlendStrength = clamp(finiteOr(opts.valleyBlendStrength,
      DEFAULTS.valleyBlendStrength), 0, 1);
    const terrainCutoffM = clamp(finiteOr(opts.terrainCutoffM,
      DEFAULTS.terrainCutoffM), 0, 32);
    const riverWidthScale = clamp(finiteOr(opts.riverWidthScale,
      DEFAULTS.riverWidthScale), 0, 3);
    const riverPipeline = opts.riverPipeline === 'legacy' ? 'legacy'
      : (opts.riverPipeline === 'v2' ? 'v2' : DEFAULTS.riverPipeline);
    const riverWidthExponent = clamp(finiteOr(opts.riverWidthExponent,
      DEFAULTS.riverWidthExponent), 0.35, 0.45);
    const riverDensityMinOrder = clamp(Math.round(finiteOr(opts.riverDensityMinOrder,
      DEFAULTS.riverDensityMinOrder)), 1, 5);
    const riverDensityScoreMin = clamp(finiteOr(opts.riverDensityScoreMin,
      DEFAULTS.riverDensityScoreMin), 0, 5);
    const riverCrossingCheck = opts.riverCrossingCheck === undefined
      ? DEFAULTS.riverCrossingCheck : !!opts.riverCrossingCheck;
    const riverCrossingClearanceM = clamp(finiteOr(opts.riverCrossingClearanceM,
      DEFAULTS.riverCrossingClearanceM), 0, 16);
    const riverCrossingGate = opts.riverCrossingGate === 'liang-barsky'
      ? 'liang-barsky' : 'legacy';
    const riverCrossingNodeExclusionM = clamp(finiteOr(opts.riverCrossingNodeExclusionM,
      DEFAULTS.riverCrossingNodeExclusionM), 0, 24);
    const riverProfileCarve = opts.riverProfileCarve === undefined
      ? DEFAULTS.riverProfileCarve : !!opts.riverProfileCarve;
    const riverCarveZoneFactor = clamp(finiteOr(opts.riverCarveZoneFactor,
      DEFAULTS.riverCarveZoneFactor), 6, 10);
    const riverCarveCoreMinM = clamp(finiteOr(opts.riverCarveCoreMinM,
      DEFAULTS.riverCarveCoreMinM), 0.2, 3);
    const riverCarveCoreMaxM = clamp(finiteOr(opts.riverCarveCoreMaxM,
      DEFAULTS.riverCarveCoreMaxM), riverCarveCoreMinM, 5);
    const riverProfileMinDropM = clamp(finiteOr(opts.riverProfileMinDropM,
      DEFAULTS.riverProfileMinDropM), 0.001, 1);
    const noiseBaseWavelengthM = finiteOr(opts.noiseBaseWavelengthM,
      DEFAULTS.noiseBaseWavelengthM) > 0
      ? finiteOr(opts.noiseBaseWavelengthM, DEFAULTS.noiseBaseWavelengthM)
      : DEFAULTS.noiseBaseWavelengthM;
    const noiseLacunarity = finiteOr(opts.noiseLacunarity,
      DEFAULTS.noiseLacunarity) > 1
      ? finiteOr(opts.noiseLacunarity, DEFAULTS.noiseLacunarity)
      : DEFAULTS.noiseLacunarity;
    const midWavelengthM = finiteOr(opts.midWavelengthM,
      DEFAULTS.midWavelengthM) > 0
      ? finiteOr(opts.midWavelengthM, DEFAULTS.midWavelengthM) : DEFAULTS.midWavelengthM;
    const ridgeWavelengthM = finiteOr(opts.ridgeWavelengthM,
      DEFAULTS.ridgeWavelengthM) > 0
      ? finiteOr(opts.ridgeWavelengthM, DEFAULTS.ridgeWavelengthM) : DEFAULTS.ridgeWavelengthM;
    const midOctaves = clamp(Math.round(finiteOr(opts.midOctaves, DEFAULTS.midOctaves)), 1, 8);
    const ridgeOctaves = clamp(Math.round(finiteOr(opts.ridgeOctaves, DEFAULTS.ridgeOctaves)), 1, 8);
    const structureOctaves = clamp(Math.round(finiteOr(opts.structureOctaves,
      DEFAULTS.structureOctaves)), 1, 6);
    const structureLacunarity = finiteOr(opts.structureLacunarity,
      DEFAULTS.structureLacunarity) > 1
      ? finiteOr(opts.structureLacunarity, DEFAULTS.structureLacunarity)
      : DEFAULTS.structureLacunarity;
    const structureWavelengthM = wavelengthOr(opts.structureWavelengthM,
      DEFAULTS.structureWavelengthM, 200, 1000);
    const structureRidgeWavelengthM = wavelengthOr(opts.structureRidgeWavelengthM,
      DEFAULTS.structureRidgeWavelengthM, 60, 600);
    const structureValleyWavelengthM = wavelengthOr(opts.structureValleyWavelengthM,
      DEFAULTS.structureValleyWavelengthM, 60, 600);
    const structureWarpWavelengthM = wavelengthOr(opts.structureWarpWavelengthM,
      DEFAULTS.structureWarpWavelengthM, 120, 1000);
    const structureWarpAmplitudeM = clamp(finiteOr(opts.structureWarpAmplitudeM,
      DEFAULTS.structureWarpAmplitudeM), 0, 60);
    const structureBandOctaves = Math.min(structureOctaves, 2);
    const noiseOctavesEff = octavesForCutoff(noiseBaseWavelengthM, octaves,
      terrainCutoffM, noiseLacunarity);
    const midOctavesEff = octavesForCutoff(midWavelengthM, midOctaves,
      terrainCutoffM, noiseLacunarity);
    const ridgeOctavesEff = octavesForCutoff(ridgeWavelengthM, ridgeOctaves,
      terrainCutoffM, noiseLacunarity);
    const structureBroadOctavesEff = octavesForCutoff(structureWavelengthM,
      structureBandOctaves, terrainCutoffM, structureLacunarity);
    const structureRidgeOctavesEff = octavesForCutoff(structureRidgeWavelengthM,
      structureBandOctaves, terrainCutoffM, structureLacunarity);
    const structureValleyOctavesEff = octavesForCutoff(structureValleyWavelengthM,
      structureBandOctaves, terrainCutoffM, structureLacunarity);
    const structureFineActive = false;
    return {
      terrain: terrain,
      terrainRes: res,
      terrainSeed: normalizeSeed(terrain.seed),
      seed: normalizeSeed(opts.seed === undefined ? terrain.seed : opts.seed),
      size: size,
      cx: cx,
      cy: cy,
      chunkMode: chunkMode,
      chunkX: chunkMode ? chunkX : null,
      chunkY: chunkMode ? chunkY : null,
      chunkSpan: chunkSpan,
      multiscale: opts.multiscale === undefined ? chunkMode : !!opts.multiscale,
      noiseStrength: clamp(finiteOr(opts.noiseStrength, DEFAULTS.noiseStrength), 0, 3),
      structure: structure,
      structureStrength: structureStrength,
      structureAmplitudeM: structureAmplitudeM,
      structureWavelengthM: structureWavelengthM,
      structureRidgeWavelengthM: structureRidgeWavelengthM,
      structureValleyWavelengthM: structureValleyWavelengthM,
      structureWarpWavelengthM: structureWarpWavelengthM,
      structureWarpAmplitudeM: structureWarpAmplitudeM,
      structureWarpStrength: clamp(finiteOr(opts.structureWarpStrength,
        DEFAULTS.structureWarpStrength), 0, 1.5),
      structureFbmStrength: structureFbmStrength,
      structureRidgeStrength: structureRidgeStrength,
      structureValleyStrength: structureValleyStrength,
      structureBillowStrength: structureBillowStrength,
      structureRidgeSlopeLow: structureRidgeSlopeLow,
      structureRidgeSlopeSpan: structureRidgeSlopeSpan,
      structureOctaves: structureOctaves,
      structureLacunarity: structureLacunarity,
      structurePersistence: clamp(finiteOr(opts.structurePersistence,
        DEFAULTS.structurePersistence), 0, 1),
      structureHeightLow: clamp(finiteOr(opts.structureHeightLow,
        DEFAULTS.structureHeightLow), 0, 1),
      structureHeightSpan: clamp(finiteOr(opts.structureHeightSpan,
        DEFAULTS.structureHeightSpan), 0, 1),
      structureSlopeLow: clamp(finiteOr(opts.structureSlopeLow,
        DEFAULTS.structureSlopeLow), 0, 1),
      structureSlopeSpan: clamp(finiteOr(opts.structureSlopeSpan,
        DEFAULTS.structureSlopeSpan), 0, 1),
      structureCapFactor: finiteOr(opts.structureCapFactor,
        DEFAULTS.structureCapFactor) > 0
        ? finiteOr(opts.structureCapFactor, DEFAULTS.structureCapFactor)
        : DEFAULTS.structureCapFactor,
      erosionStrength: clamp(finiteOr(opts.erosionStrength,
        DEFAULTS.erosionStrength), 0, 2),
      erosionIterations: erosionIterations,
      erosionDiffusion: clamp(finiteOr(opts.erosionDiffusion,
        DEFAULTS.erosionDiffusion), 0, 0.2),
      erosionHalo: erosionHalo,
      erosionHardness: erosionHardness,
      erosionHardnessScaleM: erosionHardnessScaleM,
      sedimentCapacityM: sedimentCapacityM,
      talusStrength: talusStrength,
      talusSlopeThreshold: talusSlopeThreshold,
      depositionStrength: depositionStrength,
      smoothStrength: smoothStrength,
      smoothRadius: smoothRadius,
      valleyBlendStrength: valleyBlendStrength,
      riverDensityMinOrder: riverDensityMinOrder,
      riverDensityScoreMin: riverDensityScoreMin,
      riverCrossingCheck: riverCrossingCheck,
      riverCrossingClearanceM: riverCrossingClearanceM,
      riverCrossingGate: riverCrossingGate,
      riverCrossingNodeExclusionM: riverCrossingNodeExclusionM,
      riverProfileCarve: riverProfileCarve,
      riverCarveZoneFactor: riverCarveZoneFactor,
      riverCarveCoreMinM: riverCarveCoreMinM,
      riverCarveCoreMaxM: riverCarveCoreMaxM,
      riverProfileMinDropM: riverProfileMinDropM,
      riverDepthScale: clamp(finiteOr(opts.riverDepthScale,
        DEFAULTS.riverDepthScale), 0, 2.5),
      riverMainVolume: finiteOr(opts.riverMainVolume,
        DEFAULTS.riverMainVolume) > 0
        ? finiteOr(opts.riverMainVolume, DEFAULTS.riverMainVolume)
        : DEFAULTS.riverMainVolume,
      riverDepthMaxM: clamp(finiteOr(opts.riverDepthMaxM,
        DEFAULTS.riverDepthMaxM), 0, 20),
      worldMeters: worldMeters,
      metersPerWorldPixel: worldMeters / res,
      sampleSpacingM: chunkMode ? (worldMeters / res) / CHUNK_DEFAULTS.samples : 1,
      reliefMeters: reliefMeters,
      seaLevelMeters: finiteOr(opts.seaLevelMeters, DEFAULTS.seaLevelMeters),
      microreliefMeters: microrelief,
      noiseOctaves: octaves,
      noiseBaseWavelengthM: noiseBaseWavelengthM,
      noiseLacunarity: noiseLacunarity,
      noisePersistence: clamp(finiteOr(opts.noisePersistence, DEFAULTS.noisePersistence), 0, 1),
      midWavelengthM: midWavelengthM,
      ridgeWavelengthM: ridgeWavelengthM,
      midOctaves: midOctaves,
      ridgeOctaves: ridgeOctaves,
      noiseOctavesEff: noiseOctavesEff,
      midOctavesEff: midOctavesEff,
      ridgeOctavesEff: ridgeOctavesEff,
      structureBroadOctavesEff: structureBroadOctavesEff,
      structureRidgeOctavesEff: structureRidgeOctavesEff,
      structureValleyOctavesEff: structureValleyOctavesEff,
      structureFineActive: structureFineActive,
      terrainCutoffM: terrainCutoffM,
      riverWidthScale: riverWidthScale,
      riverWidthExponent: riverWidthExponent,
      riverPipeline: riverPipeline,
      multiscaleCapFactor: finiteOr(opts.multiscaleCapFactor,
        DEFAULTS.multiscaleCapFactor) > 0
        ? finiteOr(opts.multiscaleCapFactor, DEFAULTS.multiscaleCapFactor)
        : DEFAULTS.multiscaleCapFactor,
      contourInterval: finiteOr(opts.contourInterval, DEFAULTS.contourInterval) > 0
        ? finiteOr(opts.contourInterval, DEFAULTS.contourInterval) : 0,
      contourMaxLevels: clamp(Math.round(finiteOr(opts.contourMaxLevels,
        DEFAULTS.contourMaxLevels)), 1, 2048),
      contours: opts.contours === undefined ? chunkMode : !!opts.contours,
      biomeNames: opts.biomeNames || (climate && climate.biomeNames) || BIOME_NAMES.slice(),
      amplitudeCapFactor: finiteOr(opts.amplitudeCapFactor,
        DEFAULTS.amplitudeCapFactor) > 0
        ? finiteOr(opts.amplitudeCapFactor, DEFAULTS.amplitudeCapFactor)
        : DEFAULTS.amplitudeCapFactor,
      coastFadeMeters: Math.max(1, finiteOr(opts.coastFadeMeters, DEFAULTS.coastFadeMeters)),
      slopeRef: finiteOr(opts.slopeRef, DEFAULTS.slopeRef) > 0
        ? finiteOr(opts.slopeRef, DEFAULTS.slopeRef) : DEFAULTS.slopeRef,
      nodes: opts.nodes || terrain.nodes || null,
      biomeGrid: biomeGrid,
      biomeRes: biomeRes,
      climateHash: climate && climate.hash ? climate.hash : null,
    };
  }

  function hash2(x, y, seed) {
    let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  function blendBiomeProfile(grid, res, wx, wy) {
    const x = clamp(wx, 0, res - 1);
    const y = clamp(wy, 0, res - 1);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(res - 1, x0 + 1);
    const y1 = Math.min(res - 1, y0 + 1);
    const u = fade(x - x0);
    const v = fade(y - y0);
    const w00 = (1 - u) * (1 - v);
    const w10 = u * (1 - v);
    const w01 = (1 - u) * v;
    const w11 = u * v;
    const b00 = grid[y0 * res + x0];
    const b10 = grid[y0 * res + x1];
    const b01 = grid[y1 * res + x0];
    const b11 = grid[y1 * res + x1];
    const p00 = b00 >= 0 && b00 < BIOME_NOISE.length ? BIOME_NOISE[b00] : null;
    const p10 = b10 >= 0 && b10 < BIOME_NOISE.length ? BIOME_NOISE[b10] : null;
    const p01 = b01 >= 0 && b01 < BIOME_NOISE.length ? BIOME_NOISE[b01] : null;
    const p11 = b11 >= 0 && b11 < BIOME_NOISE.length ? BIOME_NOISE[b11] : null;
    return {
      fine: (p00 ? p00.fine : 0) * w00 + (p10 ? p10.fine : 0) * w10
        + (p01 ? p01.fine : 0) * w01 + (p11 ? p11.fine : 0) * w11,
      mid: (p00 ? p00.mid : 0) * w00 + (p10 ? p10.mid : 0) * w10
        + (p01 ? p01.mid : 0) * w01 + (p11 ? p11.mid : 0) * w11,
      ridge: (p00 ? p00.ridge : 0) * w00 + (p10 ? p10.ridge : 0) * w10
        + (p01 ? p01.ridge : 0) * w01 + (p11 ? p11.ridge : 0) * w11,
      msFine: (p00 ? p00.msFine : 1) * w00 + (p10 ? p10.msFine : 1) * w10
        + (p01 ? p01.msFine : 1) * w01 + (p11 ? p11.msFine : 1) * w11,
    };
  }

  function blendStructureProfile(grid, res, wx, wy, out) {
    const x = clamp(wx, 0, res - 1);
    const y = clamp(wy, 0, res - 1);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(res - 1, x0 + 1);
    const y1 = Math.min(res - 1, y0 + 1);
    const u = fade(x - x0);
    const v = fade(y - y0);
    const w00 = (1 - u) * (1 - v);
    const w10 = u * (1 - v);
    const w01 = (1 - u) * v;
    const w11 = u * v;
    const b00 = grid[y0 * res + x0];
    const b10 = grid[y0 * res + x1];
    const b01 = grid[y1 * res + x0];
    const b11 = grid[y1 * res + x1];
    const n00 = b00 >= 0 && b00 < BIOME_NOISE.length ? BIOME_NOISE[b00] : null;
    const n10 = b10 >= 0 && b10 < BIOME_NOISE.length ? BIOME_NOISE[b10] : null;
    const n01 = b01 >= 0 && b01 < BIOME_NOISE.length ? BIOME_NOISE[b01] : null;
    const n11 = b11 >= 0 && b11 < BIOME_NOISE.length ? BIOME_NOISE[b11] : null;
    const s00 = b00 >= 0 && b00 < BIOME_STRUCTURE.length ? BIOME_STRUCTURE[b00] : null;
    const s10 = b10 >= 0 && b10 < BIOME_STRUCTURE.length ? BIOME_STRUCTURE[b10] : null;
    const s01 = b01 >= 0 && b01 < BIOME_STRUCTURE.length ? BIOME_STRUCTURE[b01] : null;
    const s11 = b11 >= 0 && b11 < BIOME_STRUCTURE.length ? BIOME_STRUCTURE[b11] : null;
    out[0] = (n00 ? n00.fine : 0) * w00 + (n10 ? n10.fine : 0) * w10
      + (n01 ? n01.fine : 0) * w01 + (n11 ? n11.fine : 0) * w11;
    out[1] = (n00 ? n00.mid : 0) * w00 + (n10 ? n10.mid : 0) * w10
      + (n01 ? n01.mid : 0) * w01 + (n11 ? n11.mid : 0) * w11;
    out[2] = (n00 ? n00.ridge : 0) * w00 + (n10 ? n10.ridge : 0) * w10
      + (n01 ? n01.ridge : 0) * w01 + (n11 ? n11.ridge : 0) * w11;
    out[3] = (n00 ? n00.msFine : 0) * w00 + (n10 ? n10.msFine : 0) * w10
      + (n01 ? n01.msFine : 0) * w01 + (n11 ? n11.msFine : 0) * w11;
    out[4] = (s00 ? s00.wave : 0) * w00 + (s10 ? s10.wave : 0) * w10
      + (s01 ? s01.wave : 0) * w01 + (s11 ? s11.wave : 0) * w11;
    out[5] = (s00 ? s00.ridge : 0) * w00 + (s10 ? s10.ridge : 0) * w10
      + (s01 ? s01.ridge : 0) * w01 + (s11 ? s11.ridge : 0) * w11;
    out[6] = (s00 ? s00.valley : 0) * w00 + (s10 ? s10.valley : 0) * w10
      + (s01 ? s01.valley : 0) * w01 + (s11 ? s11.valley : 0) * w11;
  }

  function valueNoise(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = fade(xf);
    const v = fade(yf);
    const a = hash2(xi, yi, seed);
    const b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed);
    const d = hash2(xi + 1, yi + 1, seed);
    return mix(mix(a, b, u), mix(c, d, u), v);
  }

  function fbm(x, y, seed, octaves, lacunarity, persistence) {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const octaveSeed = (seed + Math.imul(o + 1, SEED_SALT)) >>> 0;
      const value = valueNoise(x * freq + 19.19, y * freq + 47.53, octaveSeed);
      sum += amp * (value * 2 - 1);
      norm += amp;
      amp *= persistence;
      freq *= lacunarity;
    }
    return norm > 0 ? sum / norm : 0;
  }

  function ridgedFbm(x, y, seed, octaves, lacunarity, persistence) {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const octaveSeed = (seed + Math.imul(o + 1, RIDGE_SEED_SALT)) >>> 0;
      const value = valueNoise(x * freq + 3.17, y * freq + 11.71, octaveSeed);
      const ridge = 1 - Math.abs(value * 2 - 1);
      sum += amp * (ridge * 2 - 1);
      norm += amp;
      amp *= persistence;
      freq *= lacunarity;
    }
    return norm > 0 ? sum / norm : 0;
  }

  function ridgeMultifractal(x, y, seed, octaves, lacunarity, persistence, gain, offset) {
    let amp = 0.5;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    let weight = 1;
    for (let o = 0; o < octaves; o++) {
      const octaveSeed = (seed + Math.imul(o + 1, RIDGE_MF_SEED_SALT)) >>> 0;
      const value = valueNoise(x * freq + 7.31, y * freq + 23.17, octaveSeed);
      let ridge = offset - Math.abs(value * 2 - 1);
      ridge = ridge * ridge;
      ridge *= weight;
      weight = clamp(ridge * gain, 0, 1);
      sum += amp * ridge;
      norm += amp;
      amp *= persistence;
      freq *= lacunarity;
    }
    return norm > 0 ? (sum / norm) * 2 - 1 : 0;
  }

  function microNoiseDetail(state, worldX, worldY, heightFactor, slopeFactor,
    slopeNorm, coastFade, fineProfile, midProfile, ridgeProfile) {
    const strength = state.noiseStrength;
    if (!(strength > 0)) return 0;
    const qn = DEFAULTS.noiseQuantizationM;
    let detail = 0;
    const fineAmp = state.microreliefMeters * heightFactor * slopeFactor
      * fineProfile * coastFade * strength;
    if (fineAmp > 0) {
      const noiseX = Math.round(worldX / state.noiseBaseWavelengthM / qn) * qn;
      const noiseY = Math.round(worldY / state.noiseBaseWavelengthM / qn) * qn;
      detail += fbm(noiseX, noiseY, state.seed, state.noiseOctavesEff,
        state.noiseLacunarity, state.noisePersistence) * fineAmp;
    }
    if (state.multiscale) {
      const midAmp = state.microreliefMeters * midProfile
        * (0.35 + 0.65 * slopeNorm) * heightFactor * coastFade * strength;
      if (midAmp > 0) {
        const midX = Math.round(worldX / state.midWavelengthM / qn) * qn;
        const midY = Math.round(worldY / state.midWavelengthM / qn) * qn;
        detail += fbm(midX, midY, (state.seed ^ MID_SEED_SALT) >>> 0,
          state.midOctavesEff, state.noiseLacunarity, state.noisePersistence) * midAmp;
      }
      const ridgeGain = clamp((slopeNorm - 0.25) / 0.75, 0, 1);
      const ridgeAmp = state.microreliefMeters * ridgeProfile
        * ridgeGain * heightFactor * coastFade * strength;
      if (ridgeAmp > 0) {
        const ridgeX = Math.round(worldX / state.ridgeWavelengthM / qn) * qn;
        const ridgeY = Math.round(worldY / state.ridgeWavelengthM / qn) * qn;
        detail += ridgedFbm(ridgeX, ridgeY, (state.seed ^ RIDGE_SEED_SALT) >>> 0,
          state.ridgeOctavesEff, state.noiseLacunarity, state.noisePersistence) * ridgeAmp;
      }
    }
    return detail;
  }

  function billowFbm(x, y, seed, octaves, lacunarity, persistence) {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const octaveSeed = (seed + Math.imul(o + 1, BILLOW_SEED_SALT)) >>> 0;
      const value = valueNoise(x * freq + 5.77, y * freq + 31.13, octaveSeed);
      const billow = Math.abs(value * 2 - 1);
      sum += amp * (billow * 2 - 1);
      norm += amp;
      amp *= persistence;
      freq *= lacunarity;
    }
    return norm > 0 ? sum / norm : 0;
  }

  function structureAt(state, worldX, worldY, amp, waveGain, ridgeGain,
    valleyGain, riverFlat, out) {
    const qn = DEFAULTS.noiseQuantizationM;
    const warpW = state.structureWarpWavelengthM;
    const warpX = Math.round(worldX / warpW / qn) * qn;
    const warpY = Math.round(worldY / warpW / qn) * qn;
    const warpAmp = state.structureWarpStrength * state.structureWarpAmplitudeM;
    const dx = fbm(warpX, warpY, (state.seed ^ WARP_SEED_SALT) >>> 0, 2,
      state.structureLacunarity, state.structurePersistence) * warpAmp;
    const dy = fbm(warpX + 17.13, warpY - 9.71, (state.seed ^ (WARP_SEED_SALT + 1)) >>> 0,
      2, state.structureLacunarity, state.structurePersistence) * warpAmp;
    const wx = worldX + dx;
    const wy = worldY + dy;
    const broadX = Math.round(wx / state.structureWavelengthM / qn) * qn;
    const broadY = Math.round(wy / state.structureWavelengthM / qn) * qn;
    const ridgeX = Math.round(wx / state.structureRidgeWavelengthM / qn) * qn;
    const ridgeY = Math.round(wy / state.structureRidgeWavelengthM / qn) * qn;
    const valleyX = Math.round(wx / state.structureValleyWavelengthM / qn) * qn;
    const valleyY = Math.round(wy / state.structureValleyWavelengthM / qn) * qn;
    const billowW = state.structureWavelengthM * 0.5;
    const billowX = Math.round(wx / billowW / qn) * qn;
    const billowY = Math.round(wy / billowW / qn) * qn;
    const broad = fbm(broadX, broadY, (state.seed ^ STRUCT_SEED_SALT) >>> 0,
      state.structureBroadOctavesEff, state.structureLacunarity, state.structurePersistence);
    const ridge = ridgeMultifractal(ridgeX, ridgeY,
      (state.seed ^ RIDGE_SEED_SALT) >>> 0, state.structureRidgeOctavesEff,
      state.structureLacunarity, state.structurePersistence, 2.0, 1.0);
    const valley = ridgeMultifractal(valleyX, valleyY,
      (state.seed ^ VALLEY_MF_SEED_SALT) >>> 0, state.structureValleyOctavesEff,
      state.structureLacunarity, state.structurePersistence, 1.7, 1.0);
    const billow = state.structureBillowStrength > 0
      ? billowFbm(billowX, billowY, (state.seed ^ BILLOW_SEED_SALT) >>> 0,
        Math.min(state.structureBroadOctavesEff, 2), state.structureLacunarity,
        state.structurePersistence) : 0;
    const fbmTerm = state.structureFbmStrength * waveGain * broad;
    const ridgeTerm = state.structureRidgeStrength * ridgeGain * ridge;
    const valleyTerm = state.structureValleyStrength * valleyGain * Math.max(0, valley);
    const billowTerm = state.structureBillowStrength * waveGain * billow;
    let value = fbmTerm + ridgeTerm - valleyTerm + billowTerm;
    value = clamp(value, -1.2, 1.2);
    out[0] = amp * riverFlat * value * 0.48;
    out[1] = clamp(Math.max(0, -broad) * 0.30 + Math.max(0, valley) * 0.50
      + Math.max(0, ridge) * 0.20, 0, 1);
    out[2] = clamp(Math.max(0, ridge) * 0.75 + Math.max(0, -valley) * 0.25, 0, 1);
    out[3] = fbmTerm;
    out[4] = ridgeTerm;
    out[5] = -valleyTerm;
    out[6] = billowTerm;
  }

  function riverWidthFor(volume, mainVolume, scale, order, exponent, visible) {
    if (scale > 0) {
      const ord = order >= 1 ? Math.round(order) : 1;
      const flow = visible === false ? 0 : Math.max(RIVER_WIDTH_DRY_VOLUME, volume);
      const accum = flow * Math.pow(ord, 3);
      const raw = RIVER_WIDTH_PHYSICAL_K * Math.pow(accum, exponent);
      const band = riverWidthBandFor(ord);
      return clamp(clamp(raw, band[0], band[1]) * scale,
        RIVER_WIDTH_PHYSICAL_MIN_M, RIVER_WIDTH_PHYSICAL_MAX_M);
    }
    const ratio = mainVolume > 0 ? Math.max(0, volume) / mainVolume : 1;
    return clamp(RIVER_WIDTH_MIN_M + 11 * Math.sqrt(ratio),
      RIVER_WIDTH_MIN_M, RIVER_WIDTH_MAX_M);
  }

  function riverDepthFor(volume, mainVolume, maxDepth) {
    const ratio = mainVolume > 0 ? Math.max(0, volume) / mainVolume : 1;
    const depth = 0.5 + 3.5 * Math.pow(ratio, 0.6);
    return depth < maxDepth ? depth : maxDepth;
  }

  function riverPhysicalDepthFor(volume, mainVolume, maxDepth, scale, visible) {
    const ratio = mainVolume > 0 ? clamp(Math.max(0, volume) / mainVolume, 0, 1) : 1;
    const depth = maxDepth * (RIVER_DEPTH_PHYSICAL_MIN_RATIO
      + (1 - RIVER_DEPTH_PHYSICAL_MIN_RATIO) * Math.pow(ratio, 0.6));
    return depth * scale * (visible === false ? RIVER_DEPTH_DRY_SCALE : 1);
  }

  function riverWaterDepthForWidth(width) {
    const w = width > 0 ? width : RIVER_WIDTH_PHYSICAL_MIN_M;
    return Math.min(RIVER_WATER_DEPTH_MAX_M,
      RIVER_WATER_DEPTH_K * Math.pow(w, RIVER_WATER_DEPTH_EXP));
  }

  function riverWaterShoreForWidth(width) {
    const w = width > 0 ? width : RIVER_WIDTH_PHYSICAL_MIN_M;
    return clamp(RIVER_WATER_SHORE_MIN_M
      + (w - RIVER_WIDTH_PHYSICAL_MIN_M) * 0.2,
      RIVER_WATER_SHORE_MIN_M, RIVER_WATER_SHORE_MAX_M);
  }

  function riverWaterCoreRadiusForWidth(width) {
    const w = width > 0 ? width : RIVER_WIDTH_PHYSICAL_MIN_M;
    return Math.max(0.75, w * 0.5) + 1;
  }

  function waterBandHalfFor(width) {
    if (!(width >= RIVER_WATER_MIN_BACH_M)) return 0;
    const half = width * 0.5;
    return half > RIVER_WATER_RASTER_HALF_MIN_PX ? half : RIVER_WATER_RASTER_HALF_MIN_PX;
  }

  function riverEndLevel(river, atStart) {
    const levels = river && river.waterLevels;
    if (!levels || levels.length === 0) return NaN;
    return atStart ? levels[0] : levels[levels.length - 1];
  }

  function confluencePointAt(river, atStart, distance) {
    const points = river.points && river.points.length >= 4 ? river.points
      : [river.ax, river.ay, river.bx, river.by];
    const count = points.length / 2;
    let acc = 0;
    if (atStart) {
      for (let k = 1; k < count; k++) {
        const ax = points[(k - 1) * 2];
        const ay = points[(k - 1) * 2 + 1];
        const bx = points[k * 2];
        const by = points[k * 2 + 1];
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (acc + len >= distance) {
          const f = len > 0 ? (distance - acc) / len : 0;
          return { x: ax + dx * f, y: ay + dy * f };
        }
        acc += len;
      }
      return { x: points[(count - 1) * 2], y: points[(count - 1) * 2 + 1] };
    }
    for (let k = count - 2; k >= 0; k--) {
      const ax = points[k * 2];
      const ay = points[k * 2 + 1];
      const bx = points[(k + 1) * 2];
      const by = points[(k + 1) * 2 + 1];
      const dx = ax - bx;
      const dy = ay - by;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (acc + len >= distance) {
        const f = len > 0 ? (distance - acc) / len : 0;
        return { x: bx + dx * f, y: by + dy * f };
      }
      acc += len;
    }
    return { x: points[0], y: points[1] };
  }

  function collectConfluencePools(rivers, spacing) {
    const pools = [];
    if (!rivers || rivers.length === 0) return pools;
    const nodes = new Map();
    let order = 0;
    function addNode(id, river, atStart) {
      if (id === undefined) return;
      let entry = nodes.get(id);
      if (!entry) {
        entry = { id: id, order: order++, x: NaN, y: NaN, edges: [] };
        nodes.set(id, entry);
      }
      const x = atStart ? river.ax : river.bx;
      const y = atStart ? river.ay : river.by;
      if (!isFinite(entry.x)) {
        entry.x = x;
        entry.y = y;
      }
      const half = waterBandHalfFor(river.width);
      const depth = river.waterDepth > 0 ? river.waterDepth
        : riverWaterDepthForWidth(river.width);
      entry.edges.push({
        river: river,
        atStart: atStart,
        half: half,
        banded: half > 0,
        depth: depth,
        level: riverEndLevel(river, atStart),
      });
    }
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      if (!riverWaterActive(river) || !((river.width || 0) > 0)) continue;
      if (river.a !== undefined && river.a === river.b) {
        addNode(river.a, river, true);
        continue;
      }
      addNode(river.a, river, true);
      addNode(river.b, river, false);
    }
    const spacingSafe = spacing > 0 ? spacing : 1;
    for (const entry of nodes.values()) {
      if (entry.edges.length < 2) continue;
      let banded = 0;
      let widthMax = 0;
      let depthMax = 0;
      let levelMin = Infinity;
      let levelMax = -Infinity;
      let levelCount = 0;
      for (let i = 0; i < entry.edges.length; i++) {
        const edge = entry.edges[i];
        if (edge.banded) {
          banded++;
          if (edge.river.width > widthMax) widthMax = edge.river.width;
        }
        if (edge.depth > depthMax) depthMax = edge.depth;
        if (isFinite(edge.level)) {
          levelCount++;
          if (edge.level < levelMin) levelMin = edge.level;
          if (edge.level > levelMax) levelMax = edge.level;
        }
      }
      if (banded < 2) continue;
      const radiusM = clamp(CONFLUENCE_POOL_RADIUS_WIDTHS * widthMax,
        CONFLUENCE_POOL_RADIUS_MIN_M, CONFLUENCE_POOL_RADIUS_MAX_M);
      const bandedEdges = [];
      for (let i = 0; i < entry.edges.length; i++) {
        if (entry.edges[i].banded) bandedEdges.push(entry.edges[i]);
      }
      pools.push({
        id: entry.id,
        order: entry.order,
        x: entry.x,
        y: entry.y,
        radiusM: radiusM,
        radiusPx: radiusM / spacingSafe,
        widthMax: widthMax,
        depth: depthMax,
        level: levelCount > 0 ? levelMin : NaN,
        levelDiff: levelCount > 1 ? levelMax - levelMin : 0,
        edges: entry.edges,
        bandedEdges: bandedEdges,
      });
    }
    pools.sort(function (a, b) { return a.order - b.order; });
    return pools;
  }

  function stampConfluencePools(pools, size, coverage, band, riverMask, depthGrid,
    surfaceMask) {
    let mergedCells = 0;
    let addedCells = 0;
    let poolCells = 0;
    const aa = CONFLUENCE_POOL_AA_PX;
    for (let p = 0; p < pools.length; p++) {
      const pool = pools[p];
      const radius = pool.radiusPx;
      const limit = radius + aa;
      const minX = Math.max(0, Math.floor(pool.x - limit));
      const maxX = Math.min(size - 1, Math.ceil(pool.x + limit));
      const minY = Math.max(0, Math.floor(pool.y - limit));
      const maxY = Math.min(size - 1, Math.ceil(pool.y + limit));
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5 - pool.y;
        const row = y * size;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5 - pool.x;
          const dist = Math.sqrt(px * px + py * py);
          if (dist > limit) continue;
          const cov = clamp((radius + aa * 0.5 - dist) / aa, 0, 1);
          if (!(cov > 0)) continue;
          const idx = row + x;
          poolCells++;
          if (cov > coverage[idx]) coverage[idx] = cov;
          if (cov < RIVER_WATER_COVERAGE_THRESHOLD) continue;
          mergedCells++;
          if (!band[idx]) {
            band[idx] = 1;
            addedCells++;
          }
          if (riverMask && !(surfaceMask && surfaceMask[idx])) {
            riverMask[idx] = 1;
            if (depthGrid && pool.depth > depthGrid[idx]) depthGrid[idx] = pool.depth;
          }
        }
      }
    }
    return { mergedCells: mergedCells, addedCells: addedCells, poolCells: poolCells };
  }

  function measureConfluencePools(pools, size, band) {
    let gapMaxPx = 0;
    let samples = 0;
    let merged = 0;
    for (let p = 0; p < pools.length; p++) {
      const pool = pools[p];
      const edges = pool.bandedEdges;
      const radius = pool.radiusPx;
      for (let i = 0; i < edges.length; i++) {
        for (let j = i + 1; j < edges.length; j++) {
          const a = edges[i];
          const b = edges[j];
          const halfSum = a.half + b.half;
          for (let d = 0.5; d <= radius - 0.5 + 1e-9; d += 0.5) {
            const pa = confluencePointAt(a.river, a.atStart, d);
            const pb = confluencePointAt(b.river, b.atStart, d);
            const mx = Math.floor((pa.x + pb.x) * 0.5);
            const my = Math.floor((pa.y + pb.y) * 0.5);
            if (mx < 0 || my < 0 || mx >= size || my >= size) continue;
            samples++;
            if (band[my * size + mx]) {
              merged++;
            } else {
              const dx = pa.x - pb.x;
              const dy = pa.y - pb.y;
              const gap = Math.sqrt(dx * dx + dy * dy) - halfSum;
              if (gap > gapMaxPx) gapMaxPx = gap;
            }
          }
        }
      }
    }
    return {
      gapMaxPx: gapMaxPx,
      mergedShare: samples > 0 ? merged / samples : 0,
      samples: samples,
    };
  }

  function emptyConfluenceMetrics() {
    return {
      zones: 0,
      mergedCells: 0,
      addedCells: 0,
      poolCells: 0,
      gapMaxPx: 0,
      mergedShare: 0,
      waterLevelDiffM: 0,
    };
  }

  function mergeConfluenceWater(rivers, size, spacing, coverage, band, riverMask,
    depthGrid, surfaceMask) {
    const pools = collectConfluencePools(rivers, spacing);
    if (pools.length === 0) return emptyConfluenceMetrics();
    const stamp = stampConfluencePools(pools, size, coverage, band, riverMask,
      depthGrid, surfaceMask);
    const measure = measureConfluencePools(pools, size, band);
    let waterLevelDiffM = 0;
    for (let i = 0; i < pools.length; i++) {
      if (pools[i].levelDiff > waterLevelDiffM) {
        waterLevelDiffM = pools[i].levelDiff;
      }
    }
    return {
      zones: pools.length,
      mergedCells: stamp.mergedCells,
      addedCells: stamp.addedCells,
      poolCells: stamp.poolCells,
      gapMaxPx: measure.gapMaxPx,
      mergedShare: measure.mergedShare,
      waterLevelDiffM: waterLevelDiffM,
    };
  }

  function riverNearestLevel(river, x, y, spacing) {
    if (!river.waterLevels || river.waterLevels.length === 0) return null;
    const points = river.points && river.points.length >= 4 ? river.points
      : [river.ax, river.ay, river.bx, river.by];
    const count = points.length / 2;
    let bestD2 = Infinity;
    let bestS = 0;
    let acc = 0;
    for (let k = 1; k < count; k++) {
      const ax = points[(k - 1) * 2];
      const ay = points[(k - 1) * 2 + 1];
      const bx = points[k * 2];
      const by = points[k * 2 + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const len = Math.sqrt(len2);
      let t = len2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / len2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const qx = ax + dx * t - x;
      const qy = ay + dy * t - y;
      const d2 = qx * qx + qy * qy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestS = acc + len * t;
      }
      acc += len;
    }
    return { d2: bestD2, level: riverWaterLevelAt(river, bestS * spacing) };
  }

  function applyConfluenceBeds(pools, fields, halo, pad, size, spacing) {
    if (!pools || pools.length === 0 || !fields || !fields.profile) return;
    const spacingSafe = spacing > 0 ? spacing : 1;
    for (let p = 0; p < pools.length; p++) {
      const pool = pools[p];
      if (!isFinite(pool.level)) continue;
      const edges = pool.bandedEdges;
      if (edges.length === 0) continue;
      const radius = pool.radiusPx;
      const minX = Math.max(0, Math.floor(pool.x - radius));
      const maxX = Math.min(size - 1, Math.ceil(pool.x + radius));
      const minY = Math.max(0, Math.floor(pool.y - radius));
      const maxY = Math.min(size - 1, Math.ceil(pool.y + radius));
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5 - pool.y;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5 - pool.x;
          if (Math.sqrt(px * px + py * py) > radius) continue;
          let weightSum = 0;
          let levelSum = 0;
          for (let i = 0; i < edges.length; i++) {
            const near = riverNearestLevel(edges[i].river, x + 0.5, y + 0.5,
              spacingSafe);
            if (!near || !isFinite(near.level)) continue;
            const d = Math.sqrt(near.d2);
            const w = 1 / ((d + 0.5) * (d + 0.5));
            weightSum += w;
            levelSum += w * near.level;
          }
          if (!(weightSum > 0)) continue;
          const hidx = (y + pad) * halo + (x + pad);
          fields.coreMask[hidx] = 1;
          fields.coreBed[hidx] = levelSum / weightSum;
        }
      }
    }
  }

  function riverWaterLevelAt(river, sM) {
    const levels = river && river.waterLevels;
    if (!levels || levels.length === 0) return 0;
    const count = levels.length;
    if (count === 1) return levels[0];
    const sectionM = river.waterSectionM > 0 ? river.waterSectionM : 1;
    let idx = Math.floor(sM / sectionM);
    if (idx < 0) idx = 0;
    else if (idx > count - 1) idx = count - 1;
    if (sectionM <= RIVER_WATER_BLEND_M) {
      if (idx >= count - 1) return levels[count - 1];
      const t = clamp(sM / sectionM - idx, 0, 1);
      return levels[idx] + (levels[idx + 1] - levels[idx]) * t;
    }
    const start = idx * sectionM;
    const end = start + sectionM;
    const dStart = sM - start;
    const dEnd = end - sM;
    let level = levels[idx];
    if (idx > 0 && dStart < RIVER_WATER_BLEND_M * 0.5) {
      const f = 0.5 + dStart / RIVER_WATER_BLEND_M;
      level = levels[idx - 1] + (levels[idx] - levels[idx - 1]) * f;
    } else if (idx < count - 1 && dEnd < RIVER_WATER_BLEND_M * 0.5) {
      const f = 0.5 + dEnd / RIVER_WATER_BLEND_M;
      level = levels[idx + 1] + (levels[idx] - levels[idx + 1]) * f;
    }
    return level;
  }

  function segmentDistanceSq(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const qx = ax + dx * t - px;
    const qy = ay + dy * t - py;
    return qx * qx + qy * qy;
  }

  function pointSegmentDistance(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const qx = ax + dx * t - px;
    const qy = ay + dy * t - py;
    return Math.sqrt(qx * qx + qy * qy);
  }

  function clipSegmentRect(x0, y0, x1, y1, size) {
    let t0 = 0;
    let t1 = 1;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const p = [-dx, dx, -dy, dy];
    const q = [x0, size - x0, y0, size - y0];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) {
        if (q[i] < 0) return null;
      } else {
        const r = q[i] / p[i];
        if (p[i] < 0) {
          if (r > t1) return null;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return null;
          if (r < t1) t1 = r;
        }
      }
    }
    if (t0 > t1) return null;
    return [x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1];
  }

  function segmentDistanceClipped(ax, ay, bx, by, cx, cy, dx, dy, size) {
    const a = clipSegmentRect(ax, ay, bx, by, size);
    if (!a) return null;
    const b = clipSegmentRect(cx, cy, dx, dy, size);
    if (!b) return null;
    let best = pointSegmentDistance(a[0], a[1], b[0], b[1], b[2], b[3]);
    let d = pointSegmentDistance(a[2], a[3], b[0], b[1], b[2], b[3]);
    if (d < best) best = d;
    d = pointSegmentDistance(b[0], b[1], a[0], a[1], a[2], a[3]);
    if (d < best) best = d;
    d = pointSegmentDistance(b[2], b[3], a[0], a[1], a[2], a[3]);
    if (d < best) best = d;
    function cross(px, py, qx, qy, rx, ry) {
      return (qx - px) * (ry - py) - (qy - py) * (rx - px);
    }
    function onSegment(px, py, qx, qy, rx, ry) {
      return rx >= Math.min(px, qx) - 1e-9 && rx <= Math.max(px, qx) + 1e-9
        && ry >= Math.min(py, qy) - 1e-9 && ry <= Math.max(py, qy) + 1e-9;
    }
    const o1 = cross(a[0], a[1], a[2], a[3], b[0], b[1]);
    const o2 = cross(a[0], a[1], a[2], a[3], b[2], b[3]);
    const o3 = cross(b[0], b[1], b[2], b[3], a[0], a[1]);
    const o4 = cross(b[0], b[1], b[2], b[3], a[2], a[3]);
    let hit = false;
    if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0))
      && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) hit = true;
    if (!hit && o1 === 0 && onSegment(a[0], a[1], a[2], a[3], b[0], b[1])) hit = true;
    if (!hit && o2 === 0 && onSegment(a[0], a[1], a[2], a[3], b[2], b[3])) hit = true;
    if (!hit && o3 === 0 && onSegment(b[0], b[1], b[2], b[3], a[0], a[1])) hit = true;
    if (!hit && o4 === 0 && onSegment(b[0], b[1], b[2], b[3], a[2], a[3])) hit = true;
    if (hit) best = 0;
    return { dist: best, a: a, b: b };
  }

  function polylineSegmentCount(points) {
    return points && points.length >= 4 ? points.length / 2 - 1 : 1;
  }

  function polylineSegmentAt(points, ax, ay, bx, by, k) {
    if (!points || points.length < 4) {
      return [ax, ay, bx, by];
    }
    const n = points.length / 2;
    const x0 = k === 0 ? ax : points[k * 2];
    const y0 = k === 0 ? ay : points[k * 2 + 1];
    const x1 = k === n - 1 ? bx : points[(k + 1) * 2];
    const y1 = k === n - 1 ? by : points[(k + 1) * 2 + 1];
    return [x0, y0, x1, y1];
  }

  function segmentPairNearestPoint(ax, ay, bx, by, cx, cy, dx, dy) {
    let best = Infinity;
    let px = ax;
    let py = ay;
    let info = segmentNearestInfo(ax, ay, cx, cy, dx, dy);
    best = info.d2;
    info = segmentNearestInfo(bx, by, cx, cy, dx, dy);
    if (info.d2 < best) {
      best = info.d2;
      px = bx;
      py = by;
    }
    info = segmentNearestInfo(cx, cy, ax, ay, bx, by);
    if (info.d2 < best) {
      best = info.d2;
      px = ax + (bx - ax) * info.t;
      py = ay + (by - ay) * info.t;
    }
    info = segmentNearestInfo(dx, dy, ax, ay, bx, by);
    if (info.d2 < best) {
      px = ax + (bx - ax) * info.t;
      py = ay + (by - ay) * info.t;
    }
    return [px, py];
  }

  function riverPolylineDistance(a, b, size, shared, nodeExclusion) {
    const ap = a.points;
    const bp = b.points;
    const an = polylineSegmentCount(ap);
    const bn = polylineSegmentCount(bp);
    const radius = nodeExclusion > 0 ? nodeExclusion : 0;
    const radius2 = radius * radius;
    let minDist = Infinity;
    for (let i = 0; i < an; i++) {
      const sa = polylineSegmentAt(ap, a.ax, a.ay, a.bx, a.by, i);
      for (let j = 0; j < bn; j++) {
        const sb = polylineSegmentAt(bp, b.ax, b.ay, b.bx, b.by, j);
        const result = segmentDistanceClipped(sa[0], sa[1], sa[2], sa[3],
          sb[0], sb[1], sb[2], sb[3], size);
        if (!result) continue;
        if (shared && radius2 > 0) {
          let px;
          let py;
          if (result.dist <= 1e-9) {
            const info = segmentPairInfo(sa[0], sa[1], sa[2], sa[3],
              sb[0], sb[1], sb[2], sb[3], size);
            if (info && info.hit) {
              px = info.hx;
              py = info.hy;
            } else {
              const contact = segmentPairNearestPoint(result.a[0], result.a[1],
                result.a[2], result.a[3], result.b[0], result.b[1],
                result.b[2], result.b[3]);
              px = contact[0];
              py = contact[1];
            }
          } else {
            const contact = segmentPairNearestPoint(result.a[0], result.a[1],
              result.a[2], result.a[3], result.b[0], result.b[1],
              result.b[2], result.b[3]);
            px = contact[0];
            py = contact[1];
          }
          const dx = px - shared[0];
          const dy = py - shared[1];
          if (dx * dx + dy * dy <= radius2) continue;
        }
        if (result.dist < minDist) minDist = result.dist;
      }
    }
    return minDist;
  }

  function resolveAoiRivers(rivers, size, clearance, options) {
    const opts = options || {};
    const corridor = !!opts.corridor;
    const visibleOnly = !!opts.visibleOnly;
    const checkSharedNodes = !!opts.checkSharedNodes;
    const nodeExclusion = clamp(finiteOr(opts.nodeExclusion,
      DEFAULTS.riverCrossingNodeExclusionM), 0, 64);
    const count = rivers.length;
    const base = new Array(count);
    const factor = new Float32Array(count);
    const active = new Uint8Array(count);
    const baseWidth = new Float32Array(count);
    const floorWidth = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const river = rivers[i];
      factor[i] = 1;
      baseWidth[i] = river.width > 0 ? river.width : 0;
      floorWidth[i] = corridor ? riverWidthBandFor(river.order || 1)[0] : 0;
      if (river.points && river.points.length >= 4) {
        base[i] = new Float32Array(river.points);
        active[i] = 1;
      }
    }
    function visibleAt(i) {
      if (!visibleOnly) return true;
      return riverWaterActive(rivers[i]);
    }
    function rewrite(i) {
      const river = rivers[i];
      const src = base[i];
      if (!src) return;
      const n = src.length / 2;
      const ax = src[0];
      const ay = src[1];
      const bx = src[src.length - 2];
      const by = src[src.length - 1];
      const out = river.points;
      out[0] = ax;
      out[1] = ay;
      for (let k = 2; k < src.length - 2; k += 2) {
        const t = (k / 2) / (n - 1);
        const px = ax + (bx - ax) * t;
        const py = ay + (by - ay) * t;
        out[k] = px + (src[k] - px) * factor[i];
        out[k + 1] = py + (src[k + 1] - py) * factor[i];
      }
      out[out.length - 2] = bx;
      out[out.length - 1] = by;
    }
    const cell = Math.max(8, size / 64);
    const buckets = new Map();
    function bucketKey(cx, cy) {
      return cx + ',' + cy;
    }
    function bboxInsert(i) {
      const river = rivers[i];
      let minX = river.ax;
      let maxX = river.ax;
      let minY = river.ay;
      let maxY = river.ay;
      const pts = river.points;
      if (pts && pts.length >= 4) {
        for (let k = 0; k < pts.length; k += 2) {
          if (pts[k] < minX) minX = pts[k];
          if (pts[k] > maxX) maxX = pts[k];
          if (pts[k + 1] < minY) minY = pts[k + 1];
          if (pts[k + 1] > maxY) maxY = pts[k + 1];
        }
      } else {
        if (river.bx < minX) minX = river.bx;
        if (river.bx > maxX) maxX = river.bx;
        if (river.by < minY) minY = river.by;
        if (river.by > maxY) maxY = river.by;
      }
      const reach = clearance + (corridor ? (river.width || 0) + 2 : 2);
      minX -= reach;
      maxX += reach;
      minY -= reach;
      maxY += reach;
      const cx0 = Math.floor(minX / cell);
      const cx1 = Math.floor(maxX / cell);
      const cy0 = Math.floor(minY / cell);
      const cy1 = Math.floor(maxY / cell);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const key = bucketKey(cx, cy);
          let list = buckets.get(key);
          if (!list) {
            list = [];
            buckets.set(key, list);
          }
          list.push(i);
        }
      }
    }
    for (let i = 0; i < count; i++) bboxInsert(i);
    function evaluate() {
      const offenders = new Uint8Array(count);
      let crossings = 0;
      let sharedNodeCrossings = 0;
      let minDist = Infinity;
      let minCorridor = Infinity;
      let corridorConflicts = 0;
      let measured = 0;
      for (let i = 0; i < count; i++) {
        if (visibleOnly && !visibleAt(i)) continue;
        const river = rivers[i];
        let minX = river.ax;
        let maxX = river.ax;
        let minY = river.ay;
        let maxY = river.ay;
        const pts = river.points;
        if (pts && pts.length >= 4) {
          for (let k = 0; k < pts.length; k += 2) {
            if (pts[k] < minX) minX = pts[k];
            if (pts[k] > maxX) maxX = pts[k];
            if (pts[k + 1] < minY) minY = pts[k + 1];
            if (pts[k + 1] > maxY) maxY = pts[k + 1];
          }
        } else {
          if (river.bx < minX) minX = river.bx;
          if (river.bx > maxX) maxX = river.bx;
          if (river.by < minY) minY = river.by;
          if (river.by > maxY) maxY = river.by;
        }
        const reach = clearance + (corridor ? (river.width || 0) + 2 : 0);
        minX -= reach;
        maxX += reach;
        minY -= reach;
        maxY += reach;
        const cx0 = Math.floor(minX / cell);
        const cx1 = Math.floor(maxX / cell);
        const cy0 = Math.floor(minY / cell);
        const cy1 = Math.floor(maxY / cell);
        const seen = new Set();
        for (let cx = cx0; cx <= cx1; cx++) {
          for (let cy = cy0; cy <= cy1; cy++) {
            const list = buckets.get(bucketKey(cx, cy));
            if (!list) continue;
            for (let n = 0; n < list.length; n++) {
              const j = list[n];
              if (j <= i || seen.has(j)) continue;
              const other = rivers[j];
              if (visibleOnly && !visibleAt(j)) continue;
              const shared = riverSharedNodePoint(river, other);
              if (shared && !corridor && !checkSharedNodes) continue;
              seen.add(j);
              const exclusion = shared
                ? Math.max(nodeExclusion, 2 * Math.max(river.width || 0,
                  other.width || 0)) : 0;
              const dist = riverPolylineDistance(river, other, size, shared, exclusion);
              if (!isFinite(dist)) continue;
              measured++;
              if (dist < minDist) minDist = dist;
              if (corridor) {
                const corridorDist = dist
                  - ((river.width || 0) + (other.width || 0)) * 0.5;
                if (corridorDist < minCorridor) minCorridor = corridorDist;
                if (dist <= 1e-9 || corridorDist < clearance - 1e-9) {
                  if (dist <= 1e-9) {
                    crossings++;
                    if (shared) sharedNodeCrossings++;
                  } else {
                    corridorConflicts++;
                  }
                  offenders[i] = 1;
                  offenders[j] = 1;
                }
              } else if (dist <= 1e-9 || dist < clearance - 1e-9) {
                if (dist <= 1e-9) {
                  crossings++;
                  if (shared) sharedNodeCrossings++;
                }
                offenders[i] = 1;
                offenders[j] = 1;
              }
            }
          }
        }
      }
      return {
        crossings: crossings,
        sharedNodeCrossings: sharedNodeCrossings,
        minClearance: minDist,
        minCorridor: corridor ? minCorridor : minDist,
        corridorConflicts: corridorConflicts,
        offenders: offenders,
        measured: measured,
      };
    }
    let conflict = evaluate();
    let iterations = 0;
    while ((conflict.crossings > 0 || conflict.corridorConflicts > 0
      || (!corridor && conflict.minClearance < clearance - 1e-9))
      && iterations < RIVER_CROSSING_ITERATIONS) {
      let changed = 0;
      for (let i = 0; i < count; i++) {
        if (!conflict.offenders[i]) continue;
        let touched = false;
        if (corridor && rivers[i].width > floorWidth[i] + 1e-9) {
          const nextWidth = Math.max(floorWidth[i], rivers[i].width * 0.6);
          if (nextWidth < rivers[i].width - 1e-9) {
            rivers[i].width = nextWidth;
            touched = true;
          }
        }
        if (active[i] && factor[i] > 0) {
          const nextFactor = factor[i] > 0.25 ? factor[i] * 0.5 : 0;
          if (nextFactor < factor[i]) {
            factor[i] = nextFactor;
            rewrite(i);
            touched = true;
          }
        }
        if (touched) changed++;
      }
      iterations++;
      if (changed === 0) break;
      conflict = evaluate();
    }
    let adjusted = 0;
    let widthAdjusted = 0;
    for (let i = 0; i < count; i++) {
      if (factor[i] < 0.999) adjusted++;
      if (rivers[i].width < baseWidth[i] - 1e-9) widthAdjusted++;
    }
    return {
      crossings: conflict.crossings,
      sharedNodeCrossings: conflict.sharedNodeCrossings,
      minClearance: isFinite(conflict.minClearance) ? conflict.minClearance : clearance,
      minCorridor: isFinite(conflict.minCorridor) ? conflict.minCorridor : clearance,
      corridorConflicts: conflict.corridorConflicts,
      measured: conflict.measured,
      iterations: iterations,
      adjusted: adjusted,
      widthAdjusted: widthAdjusted,
      disabled: 0,
      unresolved: conflict.crossings > 0 || conflict.corridorConflicts > 0
        || (!corridor && conflict.minClearance < clearance - 1e-9),
    };
  }

  function smoothstep01(value) {
    if (value <= 0) return 0;
    if (value >= 1) return 1;
    return value * value * (3 - 2 * value);
  }

  function monotoneProfile(observations, minLevel, minDrop) {
    const n = observations.length;
    if (n === 0) return observations;
    const means = new Float64Array(n);
    const weights = new Float64Array(n);
    const starts = new Int32Array(n);
    const ends = new Int32Array(n);
    let blocks = 0;
    for (let k = 0; k < n; k++) {
      means[blocks] = observations[k];
      weights[blocks] = 1;
      starts[blocks] = k;
      ends[blocks] = k;
      blocks++;
      while (blocks > 1 && means[blocks - 2] < means[blocks - 1]) {
        const w = weights[blocks - 2] + weights[blocks - 1];
        means[blocks - 2] = (means[blocks - 2] * weights[blocks - 2]
          + means[blocks - 1] * weights[blocks - 1]) / w;
        weights[blocks - 2] = w;
        ends[blocks - 2] = ends[blocks - 1];
        blocks--;
      }
    }
    const out = new Float64Array(n);
    for (let b = 0; b < blocks; b++) {
      const value = means[b];
      for (let k = starts[b]; k <= ends[b]; k++) out[k] = value;
    }
    out[0] = Math.max(minLevel, observations[0]);
    const perVertexDrop = n > 1 ? minDrop / (n - 1) : 0;
    let prev = out[0];
    for (let k = 1; k < n; k++) {
      let target = out[k];
      if (target > prev - perVertexDrop) target = prev - perVertexDrop;
      if (target < minLevel) target = minLevel;
      if (target > prev) target = prev;
      out[k] = target;
      prev = target;
    }
    return out;
  }

  function segmentNearestInfo(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const qx = ax + dx * t - px;
    const qy = ay + dy * t - py;
    return { d2: qx * qx + qy * qy, t: t };
  }

  function segmentPairInfo(ax, ay, bx, by, cx, cy, dx, dy, size) {
    const a = clipSegmentRect(ax, ay, bx, by, size);
    if (!a) return null;
    const b = clipSegmentRect(cx, cy, dx, dy, size);
    if (!b) return null;
    const rx = a[2] - a[0];
    const ry = a[3] - a[1];
    const sx = b[2] - b[0];
    const sy = b[3] - b[1];
    const qx = b[0] - a[0];
    const qy = b[1] - a[1];
    const denom = rx * sy - ry * sx;
    const qr = qx * ry - qy * rx;
    let hit = false;
    let hx = 0;
    let hy = 0;
    if (Math.abs(denom) > 1e-12) {
      const t = (qx * sy - qy * sx) / denom;
      const u = (qx * ry - qy * rx) / denom;
      if (t >= -1e-12 && t <= 1 + 1e-12 && u >= -1e-12 && u <= 1 + 1e-12) {
        hit = true;
        hx = a[0] + rx * t;
        hy = a[1] + ry * t;
      }
    } else if (Math.abs(qr) <= 1e-12) {
      const rr = rx * rx + ry * ry;
      const ss = sx * sx + sy * sy;
      if (rr > 0 || ss > 0) {
        const useR = rr >= ss;
        const ux = useR ? rx : sx;
        const uy = useR ? ry : sy;
        const ul = ux * ux + uy * uy;
        const t0 = ul > 0 ? ((b[0] - a[0]) * ux + (b[1] - a[1]) * uy) / ul : 0;
        const t1 = ul > 0 ? ((b[2] - a[0]) * ux + (b[3] - a[1]) * uy) / ul : 0;
        const lo = Math.max(0, Math.min(t0, t1));
        const hi = Math.min(1, Math.max(t0, t1));
        if (hi >= lo - 1e-12) {
          hit = true;
          const t = clamp(lo, 0, 1);
          hx = a[0] + rx * t;
          hy = a[1] + ry * t;
        }
      }
    }
    let best = pointSegmentDistance(a[0], a[1], b[0], b[1], b[2], b[3]);
    let d = pointSegmentDistance(a[2], a[3], b[0], b[1], b[2], b[3]);
    if (d < best) best = d;
    d = pointSegmentDistance(b[0], b[1], a[0], a[1], a[2], a[3]);
    if (d < best) best = d;
    d = pointSegmentDistance(b[2], b[3], a[0], a[1], a[2], a[3]);
    if (d < best) best = d;
    if (hit) best = 0;
    return { dist: best, hit: hit, hx: hx, hy: hy };
  }

  function riverSharedNodePoint(a, b) {
    const eps = 1e-6;
    if (Math.abs(a.ax - b.ax) < eps && Math.abs(a.ay - b.ay) < eps) {
      return [a.ax, a.ay];
    }
    if (Math.abs(a.ax - b.bx) < eps && Math.abs(a.ay - b.by) < eps) {
      return [a.ax, a.ay];
    }
    if (Math.abs(a.bx - b.ax) < eps && Math.abs(a.by - b.ay) < eps) {
      return [a.bx, a.by];
    }
    if (Math.abs(a.bx - b.bx) < eps && Math.abs(a.by - b.by) < eps) {
      return [a.bx, a.by];
    }
    return null;
  }

  function riverSegmentHasPoint(river, k, px, py) {
    const eps = 1e-6;
    const n = polylineSegmentCount(river.points);
    const seg = polylineSegmentAt(river.points, river.ax, river.ay, river.bx, river.by, k);
    if (k === 0 && Math.abs(seg[0] - px) < eps && Math.abs(seg[1] - py) < eps) return true;
    if (k === n - 1 && Math.abs(seg[2] - px) < eps && Math.abs(seg[3] - py) < eps) return true;
    return false;
  }

  function evaluateAoiRiversLiangBarsky(rivers, size, clearance, options) {
    const opts = options || {};
    const corridor = !!opts.corridor;
    const visibleOnly = opts.visibleOnly === undefined ? true : !!opts.visibleOnly;
    const nodeExclusion = opts.nodeExclusion === undefined ? 6 : opts.nodeExclusion;
    const count = rivers.length;
    const offenders = new Uint8Array(count);
    let crossings = 0;
    let sharedNodeCrossings = 0;
    let corridorConflicts = 0;
    let minDist = Infinity;
    let minCorridor = Infinity;
    let measured = 0;
    function visibleAt(i) {
      if (!visibleOnly) return true;
      return riverWaterActive(rivers[i]);
    }
    for (let i = 0; i < count; i++) {
      if (!visibleAt(i)) continue;
      const a = rivers[i];
      if (!((a.width || 0) > 0)) continue;
      const an = polylineSegmentCount(a.points);
      for (let j = i + 1; j < count; j++) {
        if (!visibleAt(j)) continue;
        const b = rivers[j];
        if (!((b.width || 0) > 0)) continue;
        const shared = riverSharedNodePoint(a, b);
        const bn = polylineSegmentCount(b.points);
        let pairHit = false;
        let pairCorridor = false;
        let pairMin = Infinity;
        for (let k = 0; k < an; k++) {
          const sa = polylineSegmentAt(a.points, a.ax, a.ay, a.bx, a.by, k);
          const aNear = shared ? riverSegmentHasPoint(a, k, shared[0], shared[1]) : false;
          for (let l = 0; l < bn; l++) {
            const sb = polylineSegmentAt(b.points, b.ax, b.ay, b.bx, b.by, l);
            const info = segmentPairInfo(sa[0], sa[1], sa[2], sa[3],
              sb[0], sb[1], sb[2], sb[3], size);
            if (!info) continue;
            let ignore = false;
            if (shared) {
              const bNear = riverSegmentHasPoint(b, l, shared[0], shared[1]);
              if (info.hit) {
                const hx = info.hx - shared[0];
                const hy = info.hy - shared[1];
                if (hx * hx + hy * hy <= nodeExclusion * nodeExclusion) ignore = true;
              } else if (aNear || bNear) {
                ignore = true;
              }
            }
            if (ignore) continue;
            if (info.dist < pairMin) pairMin = info.dist;
            if (info.hit) {
              pairHit = true;
            } else if (corridor) {
              const half = ((a.width || 0) + (b.width || 0)) * 0.5;
              if (info.dist - half < clearance - 1e-9) pairCorridor = true;
            } else if (info.dist < clearance - 1e-9) {
              pairCorridor = true;
            }
          }
        }
        if (!(pairMin < Infinity)) continue;
        measured++;
        if (pairMin < minDist) minDist = pairMin;
        const halfSum = ((a.width || 0) + (b.width || 0)) * 0.5;
        const corridorDist = pairMin - halfSum;
        if (corridorDist < minCorridor) minCorridor = corridorDist;
        if (pairHit) {
          crossings++;
          if (shared) sharedNodeCrossings++;
          offenders[i] = 1;
          offenders[j] = 1;
        } else if (pairCorridor) {
          corridorConflicts++;
          offenders[i] = 1;
          offenders[j] = 1;
        }
      }
    }
    return {
      crossings: crossings,
      sharedNodeCrossings: sharedNodeCrossings,
      corridorConflicts: corridorConflicts,
      minClearance: isFinite(minDist) ? minDist : clearance,
      minCorridor: isFinite(minCorridor) ? minCorridor : clearance,
      measured: measured,
      offenders: offenders,
    };
  }

  function resolveAoiRiversLiangBarsky(rivers, size, clearance, options) {
    const opts = options || {};
    const corridor = !!opts.corridor;
    const visibleOnly = opts.visibleOnly === undefined ? true : !!opts.visibleOnly;
    const nodeExclusion = opts.nodeExclusion === undefined ? 6 : opts.nodeExclusion;
    const count = rivers.length;
    const base = new Array(count);
    const baseWidth = new Float32Array(count);
    const factor = new Float32Array(count);
    const active = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const river = rivers[i];
      factor[i] = 1;
      baseWidth[i] = river.width > 0 ? river.width : 0;
      if (river.points && river.points.length >= 4) {
        base[i] = new Float32Array(river.points);
        active[i] = 1;
      }
    }
    function rewrite(i) {
      const river = rivers[i];
      const src = base[i];
      if (!src) return;
      const n = src.length / 2;
      const ax = src[0];
      const ay = src[1];
      const bx = src[src.length - 2];
      const by = src[src.length - 1];
      const out = river.points;
      out[0] = ax;
      out[1] = ay;
      for (let k = 2; k < src.length - 2; k += 2) {
        const t = (k / 2) / (n - 1);
        const px = ax + (bx - ax) * t;
        const py = ay + (by - ay) * t;
        out[k] = px + (src[k] - px) * factor[i];
        out[k + 1] = py + (src[k + 1] - py) * factor[i];
      }
      out[out.length - 2] = bx;
      out[out.length - 1] = by;
    }
    let conflict = evaluateAoiRiversLiangBarsky(rivers, size, clearance, {
      corridor: corridor,
      visibleOnly: visibleOnly,
      nodeExclusion: nodeExclusion,
    });
    let iterations = 0;
    while ((conflict.crossings > 0 || conflict.corridorConflicts > 0)
      && iterations < RIVER_CROSSING_GATE_ITERATIONS) {
      let changed = 0;
      for (let i = 0; i < count; i++) {
        if (!conflict.offenders[i]) continue;
        let touched = false;
        if (active[i] && factor[i] > 0) {
          const nextFactor = factor[i] > 0.25 ? factor[i] * 0.5 : 0;
          if (nextFactor < factor[i]) {
            factor[i] = nextFactor;
            rewrite(i);
            touched = true;
          }
        } else if (rivers[i].width > 0) {
          const nextWidth = rivers[i].width > 0.5 ? rivers[i].width * 0.5 : 0;
          if (nextWidth < rivers[i].width) {
            rivers[i].width = nextWidth;
            touched = true;
          }
        }
        if (touched) changed++;
      }
      iterations++;
      if (changed === 0) break;
      conflict = evaluateAoiRiversLiangBarsky(rivers, size, clearance, {
        corridor: corridor,
        visibleOnly: visibleOnly,
        nodeExclusion: nodeExclusion,
      });
    }
    let disabled = 0;
    if (conflict.crossings > 0 || conflict.corridorConflicts > 0) {
      for (let i = 0; i < count; i++) {
        if (!conflict.offenders[i] || !((rivers[i].width || 0) > 0)) continue;
        rivers[i].width = 0;
        factor[i] = 0;
        rewrite(i);
        disabled++;
      }
      conflict = evaluateAoiRiversLiangBarsky(rivers, size, clearance, {
        corridor: corridor,
        visibleOnly: visibleOnly,
        nodeExclusion: nodeExclusion,
      });
    }
    let adjusted = 0;
    let widthAdjusted = 0;
    for (let i = 0; i < count; i++) {
      if (factor[i] < 0.999) adjusted++;
      if (rivers[i].width < baseWidth[i] - 1e-9) widthAdjusted++;
    }
    return {
      crossings: conflict.crossings,
      sharedNodeCrossings: conflict.sharedNodeCrossings,
      minClearance: conflict.minClearance,
      minCorridor: conflict.minCorridor,
      corridorConflicts: conflict.corridorConflicts,
      measured: conflict.measured,
      iterations: iterations,
      adjusted: adjusted,
      widthAdjusted: widthAdjusted,
      disabled: disabled,
      unresolved: conflict.crossings > 0 || conflict.corridorConflicts > 0,
    };
  }

  function buildRiverFieldsProfile(state, rivers, halo, pad, half, baseAll, waterAll) {
    const total = halo * halo;
    const spacing = state.sampleSpacingM > 0 ? state.sampleSpacingM : 1;
    const sea = state.seaLevelMeters;
    const drainage = new Float32Array(total);
    drainage.fill(1);
    const incision = new Float32Array(total);
    const dist = new Float32Array(total);
    dist.fill(Infinity);
    const widthGrid = new Float32Array(total);
    const volumeGrid = new Float32Array(total);
    const orderGrid = new Uint8Array(total);
    const visibleGrid = new Uint8Array(total);
    const dryGrid = state.riverWidthScale > 0 ? new Uint8Array(total) : null;
    const bedGrid = new Float32Array(total);
    const weightGrid = new Float32Array(total);
    const targetGrid = new Float32Array(total);
    targetGrid.fill(Infinity);
    const coreBed = new Float32Array(total);
    const coreMask = new Uint8Array(total);
    const minLevel = sea + 0.02;
    const minDrop = state.riverProfileMinDropM;
    const result = {
      drainage: drainage,
      incision: incision,
      dist: dist,
      width: widthGrid,
      volume: volumeGrid,
      order: orderGrid,
      visible: visibleGrid,
      dry: dryGrid,
      bed: bedGrid,
      weight: weightGrid,
      coreBed: coreBed,
      coreMask: coreMask,
      profile: true,
      reach: Math.ceil(RIVER_CARVE_MAX_INFLUENCE_M / spacing + 6),
    };
    if (!rivers || rivers.length === 0 || !baseAll) return result;
    const nodeCount = state.nodes ? state.nodes.length : 0;
    const nodeHeight = new Float64Array(nodeCount);
    nodeHeight.fill(NaN);
    const edges = [];
    function nodeId(river, start) {
      const id = start ? river.a : river.b;
      return id !== undefined && id >= 0 && id < nodeCount ? id : -1;
    }
    function sampleNodeHeight(x, y) {
      return sampleBilinear(baseAll, halo, x + pad, y + pad);
    }
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      if (!((river.width || 0) > 0) || !riverWaterActive(river)) continue;
      const keyA = nodeId(river, true);
      const keyB = nodeId(river, false);
      if (keyA >= 0 && !isFinite(nodeHeight[keyA])) {
        nodeHeight[keyA] = sampleNodeHeight(river.ax, river.ay);
      }
      if (keyB >= 0 && !isFinite(nodeHeight[keyB])) {
        nodeHeight[keyB] = sampleNodeHeight(river.bx, river.by);
      }
      const points = river.points && river.points.length >= 4 ? river.points : null;
      const n = points ? points.length / 2 : 2;
      const vx = new Float64Array(n);
      const vy = new Float64Array(n);
      const cum = new Float64Array(n);
      if (points) {
        for (let k = 0; k < n; k++) {
          vx[k] = points[k * 2];
          vy[k] = points[k * 2 + 1];
        }
      } else {
        vx[0] = river.ax;
        vy[0] = river.ay;
        vx[1] = river.bx;
        vy[1] = river.by;
      }
      let length = 0;
      for (let k = 1; k < n; k++) {
        const dx = vx[k] - vx[k - 1];
        const dy = vy[k] - vy[k - 1];
        length += Math.sqrt(dx * dx + dy * dy);
        cum[k] = length;
      }
      edges.push({
        index: i,
        river: river,
        keyA: keyA,
        keyB: keyB,
        vx: vx,
        vy: vy,
        cum: cum,
        length: length * spacing,
        volume: river.volume || 0,
      });
    }
    edges.sort(function (a, b) {
      return a.volume - b.volume || a.index - b.index;
    });
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < edges.length; i++) {
        const edge = edges[i];
        if (edge.keyA < 0 || edge.keyB < 0) continue;
        let hA = nodeHeight[edge.keyA];
        let hB = nodeHeight[edge.keyB];
        if (!isFinite(hA) || !isFinite(hB)) continue;
        const drop = Math.max(minDrop, edge.length * 0.0005);
        if (hB > hA - drop) {
          hB = hA - drop;
          nodeHeight[edge.keyB] = hB;
        }
      }
    }
    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e];
      const river = edge.river;
      edge.hA = edge.keyA >= 0 ? nodeHeight[edge.keyA]
        : sampleNodeHeight(river.ax, river.ay);
      edge.hB = edge.keyB >= 0 ? nodeHeight[edge.keyB]
        : sampleNodeHeight(river.bx, river.by);
      if (!isFinite(edge.hA) || !isFinite(edge.hB)) continue;
      const countV = edge.vx.length;
      const depthM = riverWaterDepthForWidth(river.width);
      river.depth = depthM;
      river.waterDepth = depthM;
      const observations = new Float64Array(countV);
      for (let k = 0; k < countV; k++) {
        observations[k] = sampleBilinear(baseAll, halo,
          edge.vx[k] + pad, edge.vy[k] + pad);
      }
      const surfaceProfile = monotoneProfile(observations, minLevel,
        Math.max(minDrop, edge.length * 0.0005));
      const dropM = Math.max(0, edge.hA - edge.hB);
      let sectionCount = dropM > 1e-9
        ? Math.max(2, Math.ceil(dropM / RIVER_WATER_SECTION_DROP_M) + 1) : 1;
      if (sectionCount > RIVER_WATER_SECTION_MAX) sectionCount = RIVER_WATER_SECTION_MAX;
      const sectionM = edge.length / sectionCount;
      const waterLevels = new Float64Array(sectionCount);
      for (let k = 0; k < sectionCount; k++) {
        const t = sectionCount > 1 ? k / (sectionCount - 1) : 1;
        waterLevels[k] = edge.hA + (edge.hB - edge.hA) * t;
      }
      river.waterLevels = waterLevels;
      river.waterSectionM = sectionM;
      river.waterSectionCount = sectionCount;
      river.waterLengthM = edge.length;
      river.waterLevelStartM = edge.hA;
      river.waterLevelEndM = edge.hB;
      const bedProfile = new Float64Array(countV);
      for (let k = 0; k < countV; k++) {
        bedProfile[k] = riverWaterLevelAt(river, edge.cum[k] * spacing);
      }
      edge.surfaceProfile = surfaceProfile;
      edge.bedProfile = bedProfile;
      edge.depth = depthM;
      river.profileBed = bedProfile;
      river.profileSurface = surfaceProfile;
    }
    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e];
      edge.markOnly = false;
      const river = edge.river;
      const widthM = river.width;
      const coreM = riverWaterCoreRadiusForWidth(widthM);
      const shoreM = riverWaterShoreForWidth(widthM);
      let influenceM = coreM + shoreM;
      if (influenceM > RIVER_CARVE_MAX_INFLUENCE_M) influenceM = RIVER_CARVE_MAX_INFLUENCE_M;
      const valleyReach = Math.max(influenceM, RIVER_VALLEY_REACH_M);
      edge.widthM = widthM;
      edge.coreM = coreM;
      edge.influenceM = influenceM;
      edge.invValley2 = 1 / (valleyReach * valleyReach);
      edge.volume = river.volume || 0;
      edge.order = river.order || 1;
      edge.visible = river.display !== 0 ? 1 : 0;
      edge.bboxReach = Math.ceil(influenceM / spacing);
      edge.limitM = influenceM;
      const limitPx = influenceM / spacing;
      edge.limit2 = limitPx * limitPx * 1.000000000001;
      edge.levels = river.waterLevels;
      edge.levelCount = river.waterLevels ? river.waterLevels.length : 0;
      edge.waterSectionM = river.waterSectionM;
    }
    const markers = [];
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      if ((river.width || 0) > 0
        && (river.display !== 0 || riverWaterActive(river))) continue;
      const widthM = river.width || 0;
      const reach = Math.ceil(Math.max(2, widthM * 1.5) / spacing + 2);
      const points = river.points && river.points.length >= 4 ? river.points : null;
      const n = points ? points.length / 2 : 2;
      const vx = new Float64Array(n);
      const vy = new Float64Array(n);
      if (points) {
        for (let k = 0; k < n; k++) {
          vx[k] = points[k * 2];
          vy[k] = points[k * 2 + 1];
        }
      } else {
        vx[0] = river.ax;
        vy[0] = river.ay;
        vx[1] = river.bx;
        vy[1] = river.by;
      }
      markers.push({
        index: i,
        river: river,
        vx: vx,
        vy: vy,
        cum: null,
        markOnly: true,
        widthM: widthM,
        volume: river.volume || 0,
        order: river.order || 1,
        visible: 0,
        bboxReach: reach,
        limitM: reach * spacing,
        limit2: reach * reach * 1.000000000001,
      });
    }
    for (let i = 0; i < markers.length; i++) edges.push(markers[i]);
    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e];
      const markOnly = edge.markOnly;
      if (!markOnly && (!isFinite(edge.hA) || !isFinite(edge.hB))) continue;
      const vx = edge.vx;
      const vy = edge.vy;
      const cum = edge.cum;
      const countV = vx.length;
      const widthM = edge.widthM;
      const volume = edge.volume;
      const order = edge.order;
      const visible = edge.visible;
      const reach = edge.bboxReach;
      const limitM = edge.limitM;
      const limit2 = edge.limit2;
      const coreM = edge.coreM;
      const influenceM = edge.influenceM;
      const invValley2 = edge.invValley2;
      const levels = edge.levels;
      const levelCount = edge.levelCount;
      const waterSectionM = edge.waterSectionM;
      for (let s = 0; s < countV - 1; s++) {
        const sax = vx[s] + pad;
        const say = vy[s] + pad;
        const sbx = vx[s + 1] + pad;
        const sby = vy[s + 1] + pad;
        const s0M = markOnly ? 0 : cum[s] * spacing;
        const segM = markOnly ? 0
          : Math.max(0, (cum[s + 1] - cum[s]) * spacing);
        let x0 = Math.floor(Math.min(sax, sbx) - reach);
        let y0 = Math.floor(Math.min(say, sby) - reach);
        let x1 = Math.ceil(Math.max(sax, sbx) + reach);
        let y1 = Math.ceil(Math.max(say, sby) + reach);
        if (x0 < 0) x0 = 0;
        if (y0 < 0) y0 = 0;
        if (x1 >= halo) x1 = halo - 1;
        if (y1 >= halo) y1 = halo - 1;
        if (x1 < x0 || y1 < y0) continue;
        const sdx = sbx - sax;
        const sdy = sby - say;
        const slen2 = sdx * sdx + sdy * sdy;
        for (let hy = y0; hy <= y1; hy++) {
          const row = hy * halo;
          for (let hx = x0; hx <= x1; hx++) {
            let segT = slen2 > 0 ? ((hx - sax) * sdx + (hy - say) * sdy) / slen2 : 0;
            if (segT < 0) segT = 0;
            else if (segT > 1) segT = 1;
            const qx = sax + sdx * segT - hx;
            const qy = say + sdy * segT - hy;
            const d2 = qx * qx + qy * qy;
            if (d2 > limit2) continue;
            const dM = Math.sqrt(d2) * spacing;
            if (dM > limitM) continue;
            const idx = row + hx;
            if (dM < dist[idx]) {
              dist[idx] = dM;
              widthGrid[idx] = widthM;
              volumeGrid[idx] = volume;
              orderGrid[idx] = order;
              visibleGrid[idx] = visible;
              if (dryGrid) dryGrid[idx] = markOnly ? 1 : 0;
            }
            if (markOnly) continue;
            let w = 0;
            if (dM <= coreM) w = 1;
            else {
              const wt = (dM - coreM) / (influenceM - coreM);
              w = 1 - smoothstep01(wt);
            }
            if (!(w > 0)) continue;
            const levelS = s0M + segT * segM;
            let level;
            if (levelCount === 1) level = levels[0];
            else if (levelCount > 1) {
              const sectionM = waterSectionM > 0 ? waterSectionM : 1;
              let li = Math.floor(levelS / sectionM);
              if (li < 0) li = 0;
              else if (li > levelCount - 1) li = levelCount - 1;
              if (sectionM <= RIVER_WATER_BLEND_M) {
                if (li >= levelCount - 1) level = levels[levelCount - 1];
                else {
                  const f = clamp(levelS / sectionM - li, 0, 1);
                  level = levels[li] + (levels[li + 1] - levels[li]) * f;
                }
              } else {
                const start = li * sectionM;
                const end = start + sectionM;
                const dStart = levelS - start;
                const dEnd = end - levelS;
                let lv = levels[li];
                if (li > 0 && dStart < RIVER_WATER_BLEND_M * 0.5) {
                  const f = 0.5 + dStart / RIVER_WATER_BLEND_M;
                  lv = levels[li - 1] + (levels[li] - levels[li - 1]) * f;
                } else if (li < levelCount - 1 && dEnd < RIVER_WATER_BLEND_M * 0.5) {
                  const f = 0.5 + dEnd / RIVER_WATER_BLEND_M;
                  lv = levels[li + 1] + (levels[li] - levels[li + 1]) * f;
                }
                level = lv;
              }
            } else {
              level = 0;
            }
            if (dM <= coreM) {
              if (!coreMask[idx] || level < coreBed[idx]) {
                coreBed[idx] = level;
                coreMask[idx] = 1;
              }
            }
            const base = baseAll[idx];
            const target = base + (level - base) * w;
            if (target < targetGrid[idx]) {
              targetGrid[idx] = target;
              bedGrid[idx] = level;
              weightGrid[idx] = w;
              const cut = base - target;
              if (cut > incision[idx]) incision[idx] = cut;
            }
            const drain = volume * Math.exp(-(dM * dM) * invValley2);
            if (drainage[idx] < 1 + drain) drainage[idx] = 1 + drain;
          }
        }
      }
    }
    return result;
  }

  function buildRiverFields(state, halo, pad, half) {
    const total = halo * halo;
    const drainage = new Float32Array(total);
    drainage.fill(1);
    const incision = new Float32Array(total);
    const dist = new Float32Array(total);
    dist.fill(Infinity);
    const widthGrid = new Float32Array(total);
    const volumeGrid = new Float32Array(total);
    const orderGrid = new Uint8Array(total);
    const dryGrid = state.riverWidthScale > 0 ? new Uint8Array(total) : null;
    const nodes = state.nodes;
    const terrain = state.terrain;
    const edgeOrder = terrain.riverOrder || null;
    const edgeDisplay = terrain.riverDisplay || null;
    const widthLimit = state.riverWidthScale > 0
      ? RIVER_WIDTH_PHYSICAL_MAX_M : RIVER_WIDTH_MAX_M;
    const result = {
      drainage: drainage,
      incision: incision,
      dist: dist,
      width: widthGrid,
      volume: volumeGrid,
      order: orderGrid,
      dry: dryGrid,
      reach: Math.ceil(widthLimit + RIVER_VALLEY_REACH_M + 4),
    };
    if (!nodes || !terrain.rivers || !terrain.volumes) return result;
    const mpp = state.metersPerWorldPixel;
    const spacing = state.sampleSpacingM;
    const mainVolume = state.riverMainVolume;
    const depthMax = state.riverDepthMaxM;
    const scale = state.riverDepthScale;
    const meanderPoints = terrain.riverPoints;
    const meanderOffsets = terrain.riverPointOffsets;
    const scratch = new Float64Array(((terrain.riverMeanderSegments || 16) + 2) * 2);
    for (let i = 0; i < terrain.rivers.length; i++) {
      const edge = terrain.rivers[i];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      if (!a || !b) continue;
      const volume = ((terrain.volumes[edge[0]] || 0)
        + (terrain.volumes[edge[1]] || 0)) * 0.5;
      if (!(volume > 0)) continue;
      const order = edgeOrder ? (edgeOrder[i] || 1) : 1;
      const visible = edgeDisplay ? !!edgeDisplay[i] : true;
      const ax = (a.x - state.cx) * mpp / spacing + half - 0.5 + pad;
      const ay = (a.y - state.cy) * mpp / spacing + half - 0.5 + pad;
      const bx = (b.x - state.cx) * mpp / spacing + half - 0.5 + pad;
      const by = (b.y - state.cy) * mpp / spacing + half - 0.5 + pad;
      const width = riverWidthFor(volume, mainVolume, state.riverWidthScale,
        order, state.riverWidthExponent, visible);
      const halfWidth = width * 0.5;
      const depth = state.riverWidthScale > 0 && depthMax > DEFAULTS.riverDepthMaxM
        ? riverPhysicalDepthFor(volume, mainVolume, depthMax, scale, visible)
        : riverDepthFor(volume, mainVolume, depthMax) * scale;
      const valleyReach = width * 0.95 + RIVER_VALLEY_REACH_M;
      const reach = valleyReach > halfWidth + 1 ? valleyReach : halfWidth + 1;
      const adx = bx - ax;
      const ady = by - ay;
      const chord = Math.sqrt(adx * adx + ady * ady);
      const margin = chord * 0.3 + reach;
      if (Math.min(ax, bx) - margin >= halo || Math.max(ax, bx) + margin < 0
        || Math.min(ay, by) - margin >= halo || Math.max(ay, by) + margin < 0) {
        continue;
      }
      let count = 0;
      scratch[0] = ax;
      scratch[1] = ay;
      count++;
      if (meanderPoints && meanderOffsets && meanderOffsets.length > i + 1) {
        for (let k = meanderOffsets[i]; k < meanderOffsets[i + 1]; k++) {
          scratch[count * 2] = (meanderPoints[k * 2] - state.cx) * mpp / spacing
            + half - 0.5 + pad;
          scratch[count * 2 + 1] = (meanderPoints[k * 2 + 1] - state.cy) * mpp
            / spacing + half - 0.5 + pad;
          count++;
        }
      }
      scratch[count * 2] = bx;
      scratch[count * 2 + 1] = by;
      count++;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let k = 0; k < count; k++) {
        const px = scratch[k * 2];
        const py = scratch[k * 2 + 1];
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      if (maxX + reach < 0 || minX - reach >= halo
        || maxY + reach < 0 || minY - reach >= halo) {
        continue;
      }
      const invReach2 = 1 / (valleyReach * valleyReach);
      const reach2 = reach * reach;
      for (let s = 0; s < count - 1; s++) {
        const sax = scratch[s * 2];
        const say = scratch[s * 2 + 1];
        const sbx = scratch[(s + 1) * 2];
        const sby = scratch[(s + 1) * 2 + 1];
        let x0 = Math.floor(Math.min(sax, sbx) - reach);
        let y0 = Math.floor(Math.min(say, sby) - reach);
        let x1 = Math.ceil(Math.max(sax, sbx) + reach);
        let y1 = Math.ceil(Math.max(say, sby) + reach);
        if (x0 < 0) x0 = 0;
        if (y0 < 0) y0 = 0;
        if (x1 >= halo) x1 = halo - 1;
        if (y1 >= halo) y1 = halo - 1;
        if (x1 < x0 || y1 < y0) continue;
        for (let hy = y0; hy <= y1; hy++) {
          const row = hy * halo;
          for (let hx = x0; hx <= x1; hx++) {
            const d2 = segmentDistanceSq(hx, hy, sax, say, sbx, sby);
            if (d2 > reach2) continue;
            const idx = row + hx;
            const d = Math.sqrt(d2);
            if (d < dist[idx]) {
              dist[idx] = d;
              widthGrid[idx] = width;
              volumeGrid[idx] = volume;
              orderGrid[idx] = order;
              if (dryGrid) dryGrid[idx] = visible ? 0 : 1;
            }
            const drain = visible || state.riverWidthScale <= 0
              ? volume * Math.exp(-d2 * invReach2)
              : volume * RIVER_DEPTH_DRY_SCALE * Math.exp(-d2 * invReach2);
            if (drainage[idx] < 1 + drain) drainage[idx] = 1 + drain;
            if (depth > 0 && d < halfWidth) {
              const q = d / halfWidth;
              const profile = Math.pow(1 - q * q, 1.25);
              const cut = depth * profile;
              if (cut > incision[idx]) incision[idx] = cut;
            }
          }
        }
      }
    }
    return result;
  }

  function erodeHeight(source, base, waterGrid, drainage, gridSize, spacing,
    iterations, strength, diffusion, seaLevelMeters, floorDepth, mainVolume,
    hardness, hardnessStrength, ridgeProtect) {
    if (!(iterations > 0) || !(strength > 0)) return source;
    const total = source.length;
    const floor = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const value = base[i] - floorDepth;
      floor[i] = value > seaLevelMeters + 0.02 ? value : seaLevelMeters + 0.02;
    }
    let a = new Float32Array(total);
    a.set(source);
    let b = new Float32Array(total);
    const invSpacing = spacing > 0 ? 1 / spacing : 1;
    const accRef = mainVolume > 0 ? mainVolume : 1;
    const aeffGrid = new Float64Array(total);
    for (let i = 0; i < total; i++) {
      const aeff = Math.pow(Math.max(1, drainage[i]) / accRef, STREAM_M);
      aeffGrid[i] = strength * STREAM_K * aeff;
    }
    const resistGrid = hardnessStrength > 0 && hardness
      ? new Float64Array(total) : null;
    if (resistGrid) {
      for (let i = 0; i < total; i++) {
        resistGrid[i] = 1 + hardnessStrength * (0.5 - hardness[i]) * 2;
      }
    }
    for (let it = 0; it < iterations; it++) {
      b.set(a);
      for (let y = 1; y < gridSize - 1; y++) {
        const row = y * gridSize;
        for (let x = 1; x < gridSize - 1; x++) {
          const idx = row + x;
          if (waterGrid[idx]) {
            b[idx] = base[idx];
            continue;
          }
          const h = a[idx];
          const hL = a[idx - 1];
          const hR = a[idx + 1];
          const hU = a[idx - gridSize];
          const hD = a[idx + gridSize];
          const gx = (hR - hL) * 0.5 * invSpacing;
          const gy = (hD - hU) * 0.5 * invSpacing;
          let slope = Math.sqrt(gx * gx + gy * gy);
          if (slope > 1.2) slope = 1.2;
          let e = aeffGrid[idx] * slope;
          if (resistGrid) {
            const resist = resistGrid[idx];
            e *= resist > 0.1 ? resist : 0.1;
          }
          const protect = ridgeProtect ? ridgeProtect[idx] : 0;
          if (protect > 0) e *= 1 - 0.6 * protect;
          if (e > STREAM_MAX_CUT_M) e = STREAM_MAX_CUT_M;
          const fl = floor[idx];
          const maxCut = h - fl;
          if (e > maxCut) e = maxCut > 0 ? maxCut : 0;
          const lap = hL + hR + hU + hD - 4 * h;
          let value = h - e + diffusion * (1 - 0.35 * protect) * 0.5 * lap;
          if (value < fl) value = fl;
          if (!isFinite(value)) value = fl;
          b[idx] = value;
        }
      }
      const swap = a;
      a = b;
      b = swap;
    }
    return a;
  }

  function limitSlope(field, base, waterGrid, gridSize, maxStep, passes,
    seaLevelMeters, floorDepth) {
    const total = field.length;
    const floor = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const value = base[i] - floorDepth;
      floor[i] = value > seaLevelMeters + 0.02 ? value : seaLevelMeters + 0.02;
    }
    for (let pass = 0; pass < passes; pass++) {
      for (let y = 1; y < gridSize - 1; y++) {
        const row = y * gridSize;
        for (let x = 1; x < gridSize - 1; x++) {
          const idx = row + x;
          if (waterGrid[idx]) {
            field[idx] = base[idx];
            continue;
          }
          let upper = Infinity;
          if (!waterGrid[idx - 1]) {
            const limit = field[idx - 1] + maxStep;
            if (limit < upper) upper = limit;
          }
          if (!waterGrid[idx + 1]) {
            const limit = field[idx + 1] + maxStep;
            if (limit < upper) upper = limit;
          }
          if (!waterGrid[idx - gridSize]) {
            const limit = field[idx - gridSize] + maxStep;
            if (limit < upper) upper = limit;
          }
          if (!waterGrid[idx + gridSize]) {
            const limit = field[idx + gridSize] + maxStep;
            if (limit < upper) upper = limit;
          }
          if (field[idx] > upper) field[idx] = upper;
          if (field[idx] < floor[idx]) field[idx] = floor[idx];
        }
      }
    }
  }

  function buildHardnessField(state, halo, pad, half, biomeIndex) {
    const total = halo * halo;
    const out = new Float32Array(total);
    const mpp = state.metersPerWorldPixel;
    const spacing = state.sampleSpacingM;
    const worldCenterX = state.cx * mpp;
    const worldCenterY = state.cy * mpp;
    const scale = state.erosionHardnessScaleM;
    const seed = (state.seed ^ HARDNESS_SEED_SALT) >>> 0;
    const coreSize = state.size;
    const biomeGrid = state.biomeGrid;
    const biomeRes = state.biomeRes;
    const biomeScale = biomeGrid ? biomeRes / state.terrainRes : 0;
    for (let hy = 0; hy < halo; hy++) {
      const y = hy - pad;
      const worldY = worldCenterY + (y + 0.5 - half) * spacing;
      for (let hx = 0; hx < halo; hx++) {
        const x = hx - pad;
        const worldX = worldCenterX + (x + 0.5 - half) * spacing;
        let biome = -1;
        if (biomeGrid) {
          const bx = clamp(Math.floor(worldX / mpp * biomeScale), 0, biomeRes - 1);
          const by = clamp(Math.floor(worldY / mpp * biomeScale), 0, biomeRes - 1);
          biome = biomeGrid[by * biomeRes + bx];
        } else if (x >= 0 && y >= 0 && x < coreSize && y < coreSize) {
          biome = biomeIndex[y * coreSize + x];
        }
        const biomeH = biome >= 0 && biome < BIOME_HARDNESS.length
          ? BIOME_HARDNESS[biome] : 0.5;
        const n = fbm(worldX / scale, worldY / scale, seed, 3, 2, 0.5);
        const n01 = 0.5 + 0.5 * n;
        out[hy * halo + hx] = clamp(0.55 * n01 + 0.45 * biomeH, 0, 1);
      }
    }
    return out;
  }

  function computeStepField(field, waterGrid, gridSize, spacing) {
    const total = gridSize * gridSize;
    const step = new Float32Array(total);
    const inv = spacing > 0 ? 1 / spacing : 1;
    for (let y = 1; y < gridSize - 1; y++) {
      const row = y * gridSize;
      for (let x = 1; x < gridSize - 1; x++) {
        const idx = row + x;
        if (waterGrid[idx]) continue;
        const gx = (field[idx + 1] - field[idx - 1]) * 0.5 * inv;
        const gy = (field[idx + gridSize] - field[idx - gridSize]) * 0.5 * inv;
        step[idx] = Math.sqrt(gx * gx + gy * gy);
      }
    }
    return step;
  }

  function buildCliffGuard(field, waterGrid, gridSize, spacing, radius) {
    const step = computeStepField(field, waterGrid, gridSize, spacing);
    const guard = new Uint8Array(field.length);
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        if (step[row + x] < CLIFF_SLOPE_THRESHOLD) continue;
        const y0 = y - radius > 0 ? y - radius : 0;
        const y1 = y + radius < gridSize ? y + radius : gridSize - 1;
        const x0 = x - radius > 0 ? x - radius : 0;
        const x1 = x + radius < gridSize ? x + radius : gridSize - 1;
        for (let ny = y0; ny <= y1; ny++) {
          const nrow = ny * gridSize;
          for (let nx = x0; nx <= x1; nx++) guard[nrow + nx] = 1;
        }
      }
    }
    return guard;
  }

  function applySlopeDiffusion(field, waterGrid, base, gridSize, spacing, strength,
    threshold, seaLevelMeters, floorDepth, passes) {
    const total = field.length;
    const floor = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const value = base[i] - floorDepth;
      floor[i] = value > seaLevelMeters + 0.02 ? value : seaLevelMeters + 0.02;
    }
    let a = new Float32Array(total);
    a.set(field);
    let b = new Float32Array(total);
    const amount = clamp(strength, 0, 1) * 0.25;
    const guard = buildCliffGuard(a, waterGrid, gridSize, spacing, 2);
    for (let pass = 0; pass < passes; pass++) {
      const step = computeStepField(a, waterGrid, gridSize, spacing);
      b.set(a);
      for (let y = 1; y < gridSize - 1; y++) {
        const row = y * gridSize;
        for (let x = 1; x < gridSize - 1; x++) {
          const idx = row + x;
          if (waterGrid[idx]) {
            b[idx] = base[idx];
            continue;
          }
          if (guard[idx]) continue;
          if (step[idx] >= threshold
            || step[idx - 1] >= threshold || step[idx + 1] >= threshold
            || step[idx - gridSize] >= threshold || step[idx + gridSize] >= threshold) {
            continue;
          }
          const lap = a[idx - 1] + a[idx + 1] + a[idx - gridSize]
            + a[idx + gridSize] - 4 * a[idx];
          let value = a[idx] + amount * lap;
          if (value < floor[idx]) value = floor[idx];
          b[idx] = value;
        }
      }
      const swap = a;
      a = b;
      b = swap;
    }
    return a;
  }

  function activeRiverCell(riverFields, idx) {
    if (!riverFields || !riverFields.order) return false;
    const order = riverFields.order[idx];
    if (!(order >= 2)) return false;
    const dist = riverFields.dist[idx];
    if (!isFinite(dist)) return false;
    return dist <= riverFields.width[idx] * 0.5 + 1;
  }

  function spreadSediment(field, sediment, waterGrid, riverFields, base, gridSize,
    spacing, threshold, seaLevelMeters, floorDepth, passes, activeMask) {
    const total = field.length;
    const original = new Float32Array(total);
    original.set(sediment);
    const step = computeStepField(field, waterGrid, gridSize, spacing);
    let a = new Float32Array(total);
    a.set(sediment);
    let b = new Float32Array(total);
    for (let pass = 0; pass < passes; pass++) {
      b.set(a);
      for (let y = 1; y < gridSize - 1; y++) {
        const row = y * gridSize;
        for (let x = 1; x < gridSize - 1; x++) {
          const idx = row + x;
          if (waterGrid[idx] || step[idx] >= threshold
            || (activeMask ? activeMask[idx] : activeRiverCell(riverFields, idx))) continue;
          let sum = 4 * a[idx];
          let count = 4;
          for (let oy = -1; oy <= 1; oy++) {
            const ny = y + oy;
            if (ny < 1 || ny >= gridSize - 1) continue;
            for (let ox = -1; ox <= 1; ox++) {
              if (ox === 0 && oy === 0) continue;
              const nx = x + ox;
              if (nx < 1 || nx >= gridSize - 1) continue;
              const nidx = ny * gridSize + nx;
              if (waterGrid[nidx] || step[nidx] >= threshold
                || (activeMask ? activeMask[nidx] : activeRiverCell(riverFields, nidx))) continue;
              sum += a[nidx];
              count++;
            }
          }
          b[idx] = sum / count;
        }
      }
      const swap = a;
      a = b;
      b = swap;
    }
    const floor = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const value = base[i] - floorDepth;
      floor[i] = value > seaLevelMeters + 0.02 ? value : seaLevelMeters + 0.02;
    }
    for (let i = 0; i < total; i++) {
      const delta = a[i] - original[i];
      if (delta === 0) continue;
      field[i] += delta;
      if (field[i] < floor[i]) field[i] = floor[i];
      sediment[i] = a[i];
    }
  }

  function applySedimentProcesses(field, preField, base, waterGrid, riverFields,
    gridSize, spacing, state, sediment) {
    const total = field.length;
    const capacity = state.sedimentCapacityM;
    if (!(capacity > 0)) return 0;
    const talus = state.talusStrength;
    const deposition = state.depositionStrength;
    if (!(talus > 0) && !(deposition > 0)) return 0;
    const threshold = state.talusSlopeThreshold;
    const available = new Float32Array(total);
    const slope = computeStepField(field, waterGrid, gridSize, spacing);
    const guard = buildCliffGuard(field, waterGrid, gridSize, spacing, 2);
    const activeMask = riverFields && riverFields.order
      ? new Uint8Array(total) : null;
    if (activeMask) {
      for (let i = 0; i < total; i++) {
        if (activeRiverCell(riverFields, i)) activeMask[i] = 1;
      }
    }
    const orderArr = riverFields && riverFields.order
      ? riverFields.order : new Uint8Array(total);
    const blocked = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      blocked[i] = waterGrid[i] || guard[i] || (activeMask && activeMask[i]) ? 1 : 0;
    }
    for (let i = 0; i < total; i++) {
      if (waterGrid[i] || guard[i]) continue;
      const removed = preField[i] - field[i];
      if (removed > 0) available[i] = removed;
    }
    let deposited = 0;
    if (talus > 0) {
      for (let y = 1; y < gridSize - 1; y++) {
        const row = y * gridSize;
        for (let x = 1; x < gridSize - 1; x++) {
          const idx = row + x;
          if (available[idx] <= 0 || slope[idx] < threshold) continue;
          const fieldC = field[idx];
          let best = -1;
          let bestScore = Infinity;
          let bestDrop = 0;
          for (let oy = -3; oy <= 3; oy++) {
            const ny = y + oy;
            if (ny < 1 || ny >= gridSize - 1) continue;
            for (let ox = -3; ox <= 3; ox++) {
              if (ox === 0 && oy === 0) continue;
              const nx = x + ox;
              if (nx < 1 || nx >= gridSize - 1) continue;
              const nidx = ny * gridSize + nx;
              if (blocked[nidx]) continue;
              const drop = fieldC - field[nidx];
              if (!(drop > 0.001)) continue;
              const score = -drop + slope[nidx] * 0.5 - sediment[nidx] * 0.25;
              if (score < bestScore) {
                bestScore = score;
                best = nidx;
                bestDrop = drop;
              }
            }
          }
          if (best < 0) continue;
          const room = capacity - sediment[best];
          if (!(room > 0)) continue;
          let amount = available[idx] * talus * 0.35;
          if (amount > bestDrop * 0.4) amount = bestDrop * 0.4;
          if (amount > room) amount = room;
          if (amount > available[idx]) amount = available[idx];
          if (!(amount > 0)) continue;
          field[best] += amount;
          sediment[best] += amount;
          available[idx] -= amount;
          deposited += amount;
        }
      }
    }
    if (deposition > 0) {
      const radius = 4;
      const side = radius * 2 + 1;
      const neighborCount = side * side;
      const neighborOffset = new Int32Array(neighborCount);
      const neighborScore = new Float64Array(neighborCount);
      let ni = 0;
      for (let oy = -radius; oy <= radius; oy++) {
        for (let ox = -radius; ox <= radius; ox++) {
          neighborOffset[ni] = oy * gridSize + ox;
          neighborScore[ni] = Math.sqrt(ox * ox + oy * oy) * 0.05;
          ni++;
        }
      }
      for (let y = 1; y < gridSize - 1; y++) {
        const row = y * gridSize;
        const interiorY = y > radius && y + radius < gridSize - 1;
        for (let x = 1; x < gridSize - 1; x++) {
          const idx = row + x;
          if (available[idx] <= 0) continue;
          const fieldC = field[idx];
          let best = -1;
          let bestScore = Infinity;
          if (interiorY && x > radius && x + radius < gridSize - 1) {
            for (let k = 0; k < neighborCount; k++) {
              const nidx = idx + neighborOffset[k];
              if (blocked[nidx]) continue;
              const order = orderArr[nidx];
              if (order >= 2) continue;
              if (order === 0 && slope[nidx] > threshold * 0.85) continue;
              let score = (order === 1 ? 0 : 1) + slope[nidx] * 0.5
                + neighborScore[k] - sediment[nidx] * 0.25;
              const rise = field[nidx] - fieldC;
              if (rise > 0) score += rise * 0.5;
              if (nidx === idx) score -= 0.5;
              if (score < bestScore) {
                bestScore = score;
                best = nidx;
              }
            }
          } else {
            for (let oy = -radius; oy <= radius; oy++) {
              const ny = y + oy;
              if (ny < 1 || ny >= gridSize - 1) continue;
              const orow = (oy + radius) * side;
              for (let ox = -radius; ox <= radius; ox++) {
                const nx = x + ox;
                if (nx < 1 || nx >= gridSize - 1) continue;
                const nidx = ny * gridSize + nx;
                if (blocked[nidx]) continue;
                const order = orderArr[nidx];
                if (order >= 2) continue;
                if (order === 0 && slope[nidx] > threshold * 0.85) continue;
                let score = (order === 1 ? 0 : 1) + slope[nidx] * 0.5
                  + neighborScore[orow + ox + radius] - sediment[nidx] * 0.25;
                const rise = field[nidx] - fieldC;
                if (rise > 0) score += rise * 0.5;
                if (nidx === idx) score -= 0.5;
                if (score < bestScore) {
                  bestScore = score;
                  best = nidx;
                }
              }
            }
          }
          if (best < 0) continue;
          const order = orderArr[best];
          const room = capacity - sediment[best];
          if (!(room > 0)) continue;
          let amount = available[idx] * deposition * (order === 1 ? 0.75 : 0.5);
          if (amount > room) amount = room;
          if (amount > available[idx]) amount = available[idx];
          if (!(amount > 0)) continue;
          field[best] += amount;
          sediment[best] += amount;
          available[idx] -= amount;
          deposited += amount;
        }
      }
    }
    if (deposited > 0) {
      const floorDepth = STREAM_MAX_TOTAL_M
        + state.riverDepthMaxM * state.riverDepthScale;
      spreadSediment(field, sediment, waterGrid, riverFields, base, gridSize,
        spacing, threshold, state.seaLevelMeters, floorDepth, 3, activeMask);
    }
    return deposited;
  }

  function gaussianWeights(radius) {
    const sigma = Math.max(0.6, radius * 0.62);
    const weights = new Float64Array(radius * 2 + 1);
    let norm = 0;
    for (let o = -radius; o <= radius; o++) {
      const w = Math.exp(-(o * o) / (2 * sigma * sigma));
      weights[o + radius] = w;
      norm += w;
    }
    for (let i = 0; i < weights.length; i++) weights[i] /= norm;
    return weights;
  }

  function blurField(field, gridSize, radius) {
    const weights = gaussianWeights(radius);
    const tmp = new Float32Array(field.length);
    const out = new Float32Array(field.length);
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        let sum = 0;
        for (let o = -radius; o <= radius; o++) {
          let xx = x + o;
          if (xx < 0) xx = 0;
          else if (xx >= gridSize) xx = gridSize - 1;
          sum += field[row + xx] * weights[o + radius];
        }
        tmp[row + x] = sum;
      }
    }
    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        let sum = 0;
        for (let o = -radius; o <= radius; o++) {
          let yy = y + o;
          if (yy < 0) yy = 0;
          else if (yy >= gridSize) yy = gridSize - 1;
          sum += tmp[yy * gridSize + x] * weights[o + radius];
        }
        out[y * gridSize + x] = sum;
      }
    }
    return out;
  }

  function blurMaskedField(field, waterGrid, gridSize, radius) {
    const weights = gaussianWeights(radius);
    const tmp = new Float32Array(field.length);
    const out = new Float32Array(field.length);
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx]) {
          tmp[idx] = field[idx];
          continue;
        }
        let sum = 0;
        let norm = 0;
        for (let o = -radius; o <= radius; o++) {
          let xx = x + o;
          if (xx < 0) xx = 0;
          else if (xx >= gridSize) xx = gridSize - 1;
          const nidx = row + xx;
          if (waterGrid[nidx]) continue;
          const w = weights[o + radius];
          sum += field[nidx] * w;
          norm += w;
        }
        tmp[idx] = norm > 0 ? sum / norm : field[idx];
      }
    }
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx]) {
          out[idx] = field[idx];
          continue;
        }
        let sum = 0;
        let norm = 0;
        for (let o = -radius; o <= radius; o++) {
          let yy = y + o;
          if (yy < 0) yy = 0;
          else if (yy >= gridSize) yy = gridSize - 1;
          const nidx = yy * gridSize + x;
          if (waterGrid[nidx]) continue;
          const w = weights[o + radius];
          sum += tmp[nidx] * w;
          norm += w;
        }
        out[idx] = norm > 0 ? sum / norm : field[idx];
      }
    }
    return out;
  }

  function medianNeighborhood(field, waterGrid, gridSize, x, y, radius, scratch) {
    let count = 0;
    for (let oy = -radius; oy <= radius; oy++) {
      const ny = y + oy;
      if (ny < 0 || ny >= gridSize) continue;
      const row = ny * gridSize;
      for (let ox = -radius; ox <= radius; ox++) {
        const nx = x + ox;
        if (nx < 0 || nx >= gridSize) continue;
        const nidx = row + nx;
        if (waterGrid[nidx]) continue;
        scratch[count++] = field[nidx];
      }
    }
    if (count === 0) return field[y * gridSize + x];
    const k = (count - 1) >> 1;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const pl = scratch[lo];
      const pm = scratch[mid];
      const ph = scratch[hi];
      let pivot;
      if (pl < pm) {
        if (pm < ph) pivot = pm;
        else pivot = pl < ph ? ph : pl;
      } else if (pl < ph) {
        pivot = pl;
      } else {
        pivot = pm < ph ? ph : pm;
      }
      let i = lo;
      let j = hi;
      while (i <= j) {
        while (scratch[i] < pivot) i++;
        while (scratch[j] > pivot) j--;
        if (i <= j) {
          const tmp = scratch[i];
          scratch[i] = scratch[j];
          scratch[j] = tmp;
          i++;
          j--;
        }
      }
      if (k <= j) hi = j;
      else if (k >= i) lo = i;
      else break;
    }
    return scratch[k];
  }

  function buildSlopeMask(field, waterGrid, riverFields, gridSize, spacing, threshold) {
    const step = computeStepField(field, waterGrid, gridSize, spacing);
    const blocked = new Uint8Array(field.length);
    const riverGuard = new Uint8Array(field.length);
    if (riverFields && riverFields.order) {
      for (let y = 0; y < gridSize; y++) {
        const row = y * gridSize;
        for (let x = 0; x < gridSize; x++) {
          if (!activeRiverCell(riverFields, row + x)) continue;
          const y0 = y - 2 > 0 ? y - 2 : 0;
          const y1 = y + 2 < gridSize ? y + 2 : gridSize - 1;
          const x0 = x - 2 > 0 ? x - 2 : 0;
          const x1 = x + 2 < gridSize ? x + 2 : gridSize - 1;
          for (let ny = y0; ny <= y1; ny++) {
            const nrow = ny * gridSize;
            for (let nx = x0; nx <= x1; nx++) riverGuard[nrow + nx] = 1;
          }
        }
      }
    }
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx] || riverGuard[idx]) {
          blocked[idx] = 1;
          continue;
        }
        if (step[idx] >= threshold) {
          blocked[idx] = 1;
          continue;
        }
        for (let oy = -1; oy <= 1 && !blocked[idx]; oy++) {
          const ny = y + oy;
          if (ny < 0 || ny >= gridSize) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            if (nx < 0 || nx >= gridSize) continue;
            if (step[ny * gridSize + nx] >= threshold) {
              blocked[idx] = 1;
              break;
            }
          }
        }
      }
    }
    return blocked;
  }

  function isLocalPit(field, waterGrid, gridSize, idx, x, y) {
    let min = Infinity;
    let count = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const ny = y + oy;
      if (ny < 0 || ny >= gridSize) return false;
      const row = ny * gridSize;
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oy === 0) continue;
        const nx = x + ox;
        if (nx < 0 || nx >= gridSize) return false;
        const nidx = row + nx;
        if (waterGrid[nidx]) return false;
        if (field[nidx] < min) min = field[nidx];
        count++;
      }
    }
    return count === 8 && field[idx] < min - 0.02;
  }

  function applyCleanupSmoothing(field, waterGrid, riverFields, base, gridSize,
    spacing, strength, radius, threshold, seaLevelMeters, floorDepth) {
    if (!(strength > 0)) return field;
    const total = field.length;
    const floor = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const value = base[i] - floorDepth;
      floor[i] = value > seaLevelMeters + 0.02 ? value : seaLevelMeters + 0.02;
    }
    const medianRadius = radius > 2 ? 2 : radius;
    const scratch = new Float64Array((medianRadius * 2 + 1) * (medianRadius * 2 + 1));
    let a = new Float32Array(total);
    a.set(field);
    let b = new Float32Array(total);
    b.set(a);
    const blocked = buildSlopeMask(a, waterGrid, riverFields, gridSize, spacing,
      threshold);
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx]) continue;
        const pit = blocked[idx]
          && isLocalPit(a, waterGrid, gridSize, idx, x, y);
        if (blocked[idx] && !pit) continue;
        if (pit && activeRiverCell(riverFields, idx)) continue;
        b[idx] = a[idx] + strength * (medianNeighborhood(a, waterGrid, gridSize,
          x, y, medianRadius, scratch) - a[idx]);
        if (b[idx] < floor[idx]) b[idx] = floor[idx];
      }
    }
    let swap = a;
    a = b;
    b = swap;
    const target = blurField(a, gridSize, radius);
    const blocked2 = buildSlopeMask(a, waterGrid, riverFields, gridSize, spacing,
      threshold);
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx] || blocked2[idx]) continue;
        b[idx] = a[idx] + strength * 0.65 * (target[idx] - a[idx]);
        if (b[idx] < floor[idx]) b[idx] = floor[idx];
      }
    }
    return b;
  }

  function applyCutoffSmoothing(field, waterGrid, riverFields, base, gridSize,
    spacing, cutoffM, seaLevelMeters, floorDepth) {
    if (!(cutoffM > 0)) return field;
    const total = field.length;
    const radius = clamp(Math.round(cutoffM), 1, 12);
    const medianRadius = radius > 3 ? 3 : radius;
    const floor = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const value = base[i] - floorDepth;
      floor[i] = value > seaLevelMeters + 0.02 ? value : seaLevelMeters + 0.02;
    }
    const step = computeStepField(field, waterGrid, gridSize, spacing);
    const lap = new Float32Array(total);
    const detail = new Float32Array(total);
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx]) continue;
        detail[idx] = field[idx] - base[idx];
      }
    }
    for (let y = 1; y < gridSize - 1; y++) {
      const row = y * gridSize;
      for (let x = 1; x < gridSize - 1; x++) {
        const idx = row + x;
        if (waterGrid[idx]) continue;
        lap[idx] = field[idx - 1] + field[idx + 1] + field[idx - gridSize]
          + field[idx + gridSize] - 4 * field[idx];
      }
    }
    const median = new Float32Array(total);
    median.set(detail);
    const scratch = new Float64Array((medianRadius * 2 + 1) * (medianRadius * 2 + 1));
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx]) continue;
        median[idx] = medianNeighborhood(detail, waterGrid, gridSize, x, y,
          medianRadius, scratch);
      }
    }
    const target = blurMaskedField(median, waterGrid, gridSize, radius);
    const weights = new Float32Array(total);
    const blocked = new Uint8Array(total);
    const curvatureRef = Math.max(0.25, cutoffM * 0.06);
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx]) continue;
        const value = step[idx];
        if (value >= CUTOFF_SLOPE_HALF || activeRiverCell(riverFields, idx)) {
          blocked[idx] = 1;
          continue;
        }
        const tier = value <= CUTOFF_SLOPE_FULL ? 1 : 0.5;
        const curvature = Math.abs(lap[idx]);
        const curvatureWeight = curvature / (curvature + curvatureRef);
        weights[idx] = tier * (0.35 + 0.65 * curvatureWeight);
      }
    }
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (!blocked[idx]) continue;
        const y0 = y > 0 ? y - 1 : 0;
        const y1 = y + 1 < gridSize ? y + 1 : gridSize - 1;
        const x0 = x > 0 ? x - 1 : 0;
        const x1 = x + 1 < gridSize ? x + 1 : gridSize - 1;
        for (let ny = y0; ny <= y1; ny++) {
          const nrow = ny * gridSize;
          for (let nx = x0; nx <= x1; nx++) weights[nrow + nx] = 0;
        }
      }
    }
    const smoothWeights = blurField(weights, gridSize, 2);
    for (let i = 0; i < total; i++) {
      if (blocked[i]) smoothWeights[i] = 0;
    }
    const out = new Float32Array(total);
    out.set(field);
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx] || blocked[idx]) continue;
        const weight = smoothWeights[idx];
        if (!(weight > 0)) continue;
        const current = detail[idx];
        const smoothedDetail = current + weight * (target[idx] - current);
        let smoothed = base[idx] + smoothedDetail;
        if (smoothed < floor[idx]) smoothed = floor[idx];
        out[idx] = smoothed;
      }
    }
    return out;
  }

  function applyValleyShoulderBlend(field, waterGrid, riverFields, base, gridSize,
    spacing, strength, threshold, seaLevelMeters, floorDepth) {
    if (!(strength > 0) || !riverFields || !riverFields.order) return field;
    const total = field.length;
    const floor = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const value = base[i] - floorDepth;
      floor[i] = value > seaLevelMeters + 0.02 ? value : seaLevelMeters + 0.02;
    }
    const step = computeStepField(field, waterGrid, gridSize, spacing);
    const target = blurField(field, gridSize, 2);
    const out = new Float32Array(total);
    out.set(field);
    const reach = VALLEY_EDGE_REACH_M;
    for (let y = 0; y < gridSize; y++) {
      const row = y * gridSize;
      for (let x = 0; x < gridSize; x++) {
        const idx = row + x;
        if (waterGrid[idx] || activeRiverCell(riverFields, idx)) continue;
        if (riverFields.order[idx] !== 1) continue;
        const dist = riverFields.dist[idx];
        if (!isFinite(dist)) continue;
        const halfWidth = riverFields.width[idx] * 0.5;
        if (dist > reach) continue;
        if (step[idx] >= threshold) continue;
        let t = (dist - halfWidth * 0.4) / (reach - halfWidth * 0.4);
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const weight = strength * (1 - 0.85 * t);
        if (!(weight > 0)) continue;
        let value = field[idx] + weight * (target[idx] - field[idx]);
        if (value < floor[idx]) value = floor[idx];
        out[idx] = value;
      }
    }
    return out;
  }

  function measureValleyEdgeSlope(field, waterGrid, riverFields, gridSize,
    spacing) {
    if (!riverFields || !riverFields.order) {
      return { mean: 0, max: 0, count: 0 };
    }
    const step = computeStepField(field, waterGrid, gridSize, spacing);
    const reach = VALLEY_EDGE_REACH_M;
    let sum = 0;
    let max = 0;
    let count = 0;
    for (let i = 0; i < field.length; i++) {
      if (waterGrid[i] || riverFields.order[i] !== 1) continue;
      const dist = riverFields.dist[i];
      if (!isFinite(dist) || dist > reach) continue;
      const halfWidth = riverFields.width[i] * 0.5;
      if (dist <= halfWidth * 0.4) continue;
      const value = step[i];
      sum += value;
      if (value > max) max = value;
      count++;
    }
    return { mean: count > 0 ? sum / count : 0, max: max, count: count };
  }

  function measureSurfaceDetail(height, water, size) {
    let lapSum2 = 0;
    let land = 0;
    let holes = 0;
    for (let y = 0; y < size; y++) {
      const row = y * size;
      for (let x = 0; x < size; x++) {
        const idx = row + x;
        if (water[idx]) continue;
        land++;
        if (x > 0 && x + 1 < size && y > 0 && y + 1 < size) {
          const lap = height[idx - 1] + height[idx + 1] + height[idx - size]
            + height[idx + size] - 4 * height[idx];
          lapSum2 += lap * lap;
        }
        if (x > 0 && x + 1 < size && y > 0 && y + 1 < size) {
          let min = Infinity;
          for (let oy = -1; oy <= 1; oy++) {
            const nrow = (y + oy) * size;
            for (let ox = -1; ox <= 1; ox++) {
              if (ox === 0 && oy === 0) continue;
              const value = height[nrow + x + ox];
              if (value < min) min = value;
            }
          }
          if (height[idx] < min - HOLE_DEPTH_M) holes++;
        }
      }
    }
    return {
      highFreqRms: land > 0 ? Math.sqrt(lapSum2 / land) : 0,
      holeCount: holes,
      holeShare: land > 0 ? holes / land : 0,
      land: land,
    };
  }

  function measureRidgeValleyMetrics(height, water, size) {
    const step = 4;
    const threshold = 0.02;
    let ridge = 0;
    let valley = 0;
    let count = 0;
    if (size <= step * 2) {
      return { ridgeShare: 0, valleyShare: 0, ridgeValleyRatio: 0, sampleCount: 0 };
    }
    for (let y = step; y < size - step; y++) {
      const row = y * size;
      for (let x = step; x < size - step; x++) {
        const idx = row + x;
        if (water[idx]) continue;
        const iL = idx - step;
        const iR = idx + step;
        const iU = idx - step * size;
        const iD = idx + step * size;
        if (water[iL] || water[iR] || water[iU] || water[iD]) continue;
        const lap = height[iL] + height[iR] + height[iU] + height[iD]
          - 4 * height[idx];
        count++;
        if (lap < -threshold) ridge++;
        else if (lap > threshold) valley++;
      }
    }
    return {
      ridgeShare: count > 0 ? ridge / count : 0,
      valleyShare: count > 0 ? valley / count : 0,
      ridgeValleyRatio: valley > 0 ? ridge / valley : 0,
      sampleCount: count,
    };
  }

  function measureDirectionDiversity(height, water, size) {
    const bins = new Float64Array(16);
    let total = 0;
    for (let y = 1; y < size - 1; y++) {
      const row = y * size;
      for (let x = 1; x < size - 1; x++) {
        const idx = row + x;
        if (water[idx] || water[idx - 1] || water[idx + 1]
          || water[idx - size] || water[idx + size]) continue;
        const gx = (height[idx + 1] - height[idx - 1]) * 0.5;
        const gy = (height[idx + size] - height[idx - size]) * 0.5;
        const mag = Math.sqrt(gx * gx + gy * gy);
        if (!(mag > 0)) continue;
        let angle = Math.atan2(gy, gx);
        if (angle < 0) angle += Math.PI * 2;
        const bin = Math.floor(angle / (Math.PI * 2) * 16) % 16;
        bins[bin] += mag;
        total += mag;
      }
    }
    let peak = 0;
    let entropy = 0;
    for (let i = 0; i < 16; i++) {
      const p = total > 0 ? bins[i] / total : 0;
      if (p > peak) peak = p;
      if (p > 0) entropy -= p * Math.log(p);
    }
    return { directionEntropy: entropy, directionPeakShare: peak };
  }

  function measureContourMetrics(height, water, size, spacing, interval) {
    const result = {
      contourSamples: 0,
      contourCurvatureMean: 0,
      contourCurvatureMax: 0,
      contourRadiusMeanM: 0,
      contourStraightShare50: 0,
      contourStraightShare150: 0,
      contourTurnDegPer50m: 0,
      contourReversalsPer100m: 0,
    };
    if (!(interval > 0) || size < 3 || !(spacing > 0)) return result;
    const invSpacing = 1 / spacing;
    let samples = 0;
    let curvatureSum = 0;
    let curvatureMax = 0;
    let straight50 = 0;
    let straight150 = 0;
    let turnSum = 0;
    let reversals = 0;
    let pairs = 0;
    for (let y = 1; y < size - 1; y++) {
      const row = y * size;
      for (let x = 1; x < size - 1; x++) {
        const idx = row + x;
        if (water[idx] || water[idx - 1] || water[idx + 1]
          || water[idx - size] || water[idx + size]) continue;
        const center = height[idx];
        const level = Math.floor(center / interval);
        if (Math.floor(height[idx - 1] / interval) === level
          && Math.floor(height[idx + 1] / interval) === level
          && Math.floor(height[idx - size] / interval) === level
          && Math.floor(height[idx + size] / interval) === level) continue;
        const hx = (height[idx + 1] - height[idx - 1]) * 0.5 * invSpacing;
        const hy = (height[idx + size] - height[idx - size]) * 0.5 * invSpacing;
        const grad2 = hx * hx + hy * hy;
        if (!(grad2 > 1e-10)) continue;
        const hxx = (height[idx + 1] + height[idx - 1] - 2 * center)
          * invSpacing * invSpacing;
        const hyy = (height[idx + size] + height[idx - size] - 2 * center)
          * invSpacing * invSpacing;
        const hxy = (height[idx + size + 1] - height[idx + size - 1]
          - height[idx - size + 1] + height[idx - size - 1])
          * 0.25 * invSpacing * invSpacing;
        const numerator = Math.abs(hx * hx * hyy - 2 * hx * hy * hxy
          + hy * hy * hxx);
        const curvature = numerator / Math.pow(grad2, 1.5);
        samples++;
        curvatureSum += curvature;
        if (curvature > curvatureMax) curvatureMax = curvature;
        if (curvature <= 1 / 50) straight50++;
        if (curvature <= 1 / 150) straight150++;
        turnSum += curvature * 50 * 180 / Math.PI;
        const tangent = Math.atan2(hx, -hy);
        const nx = idx + 1;
        if (!water[nx] && !water[nx + 1] && !water[nx - 1]
          && !water[nx + size] && !water[nx - size]) {
          const nlevel = Math.floor(height[nx] / interval);
          if (Math.floor(height[nx - 1] / interval) !== nlevel
            || Math.floor(height[nx + 1] / interval) !== nlevel
            || Math.floor(height[nx - size] / interval) !== nlevel
            || Math.floor(height[nx + size] / interval) !== nlevel) {
            const nhx = (height[nx + 1] - height[nx - 1]) * 0.5 * invSpacing;
            const nhy = (height[nx + size] - height[nx - size]) * 0.5 * invSpacing;
            if (nhx * nhx + nhy * nhy > 1e-10) {
              let delta = Math.atan2(nhx, -nhy) - tangent;
              if (delta > Math.PI) delta -= Math.PI * 2;
              else if (delta < -Math.PI) delta += Math.PI * 2;
              if (Math.abs(delta) > Math.PI * 0.5) reversals++;
              pairs++;
            }
          }
        }
        const ny = idx + size;
        if (!water[ny] && !water[ny + 1] && !water[ny - 1]
          && !water[ny + size] && !water[ny - size]) {
          const nlevel = Math.floor(height[ny] / interval);
          if (Math.floor(height[ny - 1] / interval) !== nlevel
            || Math.floor(height[ny + 1] / interval) !== nlevel
            || Math.floor(height[ny - size] / interval) !== nlevel
            || Math.floor(height[ny + size] / interval) !== nlevel) {
            const nhx = (height[ny + 1] - height[ny - 1]) * 0.5 * invSpacing;
            const nhy = (height[ny + size] - height[ny - size]) * 0.5 * invSpacing;
            if (nhx * nhx + nhy * nhy > 1e-10) {
              let delta = Math.atan2(nhx, -nhy) - tangent;
              if (delta > Math.PI) delta -= Math.PI * 2;
              else if (delta < -Math.PI) delta += Math.PI * 2;
              if (Math.abs(delta) > Math.PI * 0.5) reversals++;
              pairs++;
            }
          }
        }
      }
    }
    if (samples > 0) {
      result.contourSamples = samples;
      result.contourCurvatureMean = curvatureSum / samples;
      result.contourCurvatureMax = curvatureMax;
      result.contourRadiusMeanM = curvatureSum > 0
        ? samples / curvatureSum : 100000;
      result.contourStraightShare50 = straight50 / samples;
      result.contourStraightShare150 = straight150 / samples;
      result.contourTurnDegPer50m = turnSum / samples;
      result.contourReversalsPer100m = pairs > 0
        ? reversals / (pairs * spacing / 100) : 0;
    }
    return result;
  }

  function buildShadeFields(height, size) {
    return {
      height: blurField(height, size, 2),
      base: blurField(height, size, 6),
    };
  }

  function measureRiverIncision(height, water, size, rivers, mainVolume) {
    let allSum = 0;
    let allCount = 0;
    let allMax = 0;
    let mainSum = 0;
    let mainCount = 0;
    let mainMax = 0;
    let brookSum = 0;
    let brookCount = 0;
    let brookMax = 0;
    let order1Sum = 0;
    let order1Count = 0;
    let order1Max = 0;
    let activeSum = 0;
    let activeCount = 0;
    let activeMax = 0;
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      const points = river.points;
      const segments = [];
      if (points && points.length >= 4) {
        let total = 0;
        const lengths = [];
        for (let k = 1; k < points.length / 2; k++) {
          const sx = points[k * 2] - points[k * 2 - 2];
          const sy = points[k * 2 + 1] - points[k * 2 - 1];
          const seg = Math.sqrt(sx * sx + sy * sy);
          lengths.push(seg);
          total += seg;
        }
        const ts = [0.3, 0.5, 0.7];
        for (let t = 0; t < ts.length; t++) {
          const target = total * ts[t];
          let acc = 0;
          let seg = 0;
          while (seg < lengths.length - 1 && acc + lengths[seg] < target) {
            acc += lengths[seg];
            seg++;
          }
          const f = lengths[seg] > 0 ? (target - acc) / lengths[seg] : 0;
          const ax = points[seg * 2];
          const ay = points[seg * 2 + 1];
          const bx = points[seg * 2 + 2];
          const by = points[seg * 2 + 3];
          const dx = bx - ax;
          const dy = by - ay;
          const len = Math.sqrt(dx * dx + dy * dy);
          if (!(len > 0)) continue;
          segments.push({
            cx: ax + dx * f,
            cy: ay + dy * f,
            px: -dy / len,
            py: dx / len,
          });
        }
      } else {
        const dx = river.bx - river.ax;
        const dy = river.by - river.ay;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (!(len > 0)) continue;
        const px = -dy / len;
        const py = dx / len;
        const ts = [0.3, 0.5, 0.7];
        for (let k = 0; k < ts.length; k++) {
          segments.push({
            cx: river.ax + dx * ts[k],
            cy: river.ay + dy * ts[k],
            px: px,
            py: py,
          });
        }
      }
      const bankDist = Math.max(river.width * 0.9, river.width * 0.5 + 4);
      let depth = 0;
      for (let k = 0; k < segments.length; k++) {
        const cx = segments[k].cx;
        const cy = segments[k].cy;
        const px = segments[k].px;
        const py = segments[k].py;
        const lx = cx + px * bankDist;
        const ly = cy + py * bankDist;
        const rx = cx - px * bankDist;
        const ry = cy - py * bankDist;
        if (lx < 0 || ly < 0 || rx < 0 || ry < 0
          || lx > size - 1 || ly > size - 1 || rx > size - 1 || ry > size - 1) continue;
        const mxi = Math.round(cx);
        const myi = Math.round(cy);
        if (water[myi * size + mxi]) continue;
        const center = sampleBilinear(height, size, cx, cy);
        const left = sampleBilinear(height, size, lx, ly);
        const right = sampleBilinear(height, size, rx, ry);
        const cut = Math.min(left, right) - center;
        if (cut > depth) depth = cut;
      }
      if (!(depth > 0)) continue;
      allSum += depth;
      allCount++;
      if (depth > allMax) allMax = depth;
      if (river.volume >= mainVolume) {
        mainSum += depth;
        mainCount++;
        if (depth > mainMax) mainMax = depth;
      } else if (river.volume < mainVolume * 0.4) {
        brookSum += depth;
        brookCount++;
        if (depth > brookMax) brookMax = depth;
      }
      if (river.order <= 1) {
        order1Sum += depth;
        order1Count++;
        if (depth > order1Max) order1Max = depth;
      } else if (river.order >= 3) {
        activeSum += depth;
        activeCount++;
        if (depth > activeMax) activeMax = depth;
      }
    }
    return {
      incisionMaxM: allMax,
      incisionMeanM: allCount > 0 ? allSum / allCount : 0,
      incisionMainM: mainCount > 0 ? mainSum / mainCount : 0,
      incisionMainMaxM: mainMax,
      incisionBrookM: brookCount > 0 ? brookSum / brookCount : 0,
      incisionBrookMaxM: brookMax,
      incisionMainCount: mainCount,
      incisionBrookCount: brookCount,
      incisionSections: allCount,
      incisionOrder1M: order1Count > 0 ? order1Sum / order1Count : 0,
      incisionOrder1MaxM: order1Max,
      incisionOrder1Count: order1Count,
      incisionActiveM: activeCount > 0 ? activeSum / activeCount : 0,
      incisionActiveMaxM: activeMax,
      incisionActiveCount: activeCount,
    };
  }

  function riverSampleAt(river, t) {
    const points = river.points;
    if (!points || points.length < 4) {
      const dx = river.bx - river.ax;
      const dy = river.by - river.ay;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (!(len > 0)) return null;
      const f = clamp(t, 0, 1);
      return {
        x: river.ax + dx * f,
        y: river.ay + dy * f,
        nx: -dy / len,
        ny: dx / len,
      };
    }
    const n = points.length / 2;
    const lengths = new Float64Array(n - 1);
    let total = 0;
    for (let k = 1; k < n; k++) {
      const dx = points[k * 2] - points[k * 2 - 2];
      const dy = points[k * 2 + 1] - points[k * 2 - 1];
      lengths[k - 1] = Math.sqrt(dx * dx + dy * dy);
      total += lengths[k - 1];
    }
    if (!(total > 0)) return null;
    const target = total * clamp(t, 0, 1);
    let acc = 0;
    let seg = 0;
    while (seg < lengths.length - 1 && acc + lengths[seg] < target) {
      acc += lengths[seg];
      seg++;
    }
    const f = lengths[seg] > 0 ? (target - acc) / lengths[seg] : 0;
    const ax = points[seg * 2];
    const ay = points[seg * 2 + 1];
    const bx = points[seg * 2 + 2];
    const by = points[seg * 2 + 3];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (!(len > 0)) return null;
    return {
      x: ax + dx * f,
      y: ay + dy * f,
      nx: -dy / len,
      ny: dx / len,
    };
  }

  function measureRiverProfileMetrics(height, water, baseHeight, size, rivers, spacing) {
    let upward = 0;
    let bedUpward = 0;
    let sections = 0;
    let maxRise = 0;
    let bedSections = 0;
    let bedMaxRise = 0;
    let cutSum = 0;
    let cutCount = 0;
    let cutMax = 0;
    let fillMax = 0;
    let waterSectionCount = 0;
    let waterSectionVarianceMax = 0;
    let waterBlendStepMax = 0;
    let waterDepthSum = 0;
    let waterDepthMax = 0;
    let waterDepthCount = 0;
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      const flatProfile = !!(river.waterLevels && river.waterLevels.length > 0);
      const skip = flatProfile ? !riverWaterActive(river) : river.display === 0;
      if (!(river.width > 0) || skip) continue;
      const points = river.points;
      const n = points && points.length >= 4 ? points.length / 2 : 2;
      let prev = null;
      for (let k = 0; k < n; k++) {
        const x = points ? points[k * 2] : (k === 0 ? river.ax : river.bx);
        const y = points ? points[k * 2 + 1] : (k === 0 ? river.ay : river.by);
        if (x < 0 || y < 0 || x > size - 1 || y > size - 1) {
          prev = null;
          continue;
        }
        const cellX = clamp(Math.round(x), 0, size - 1);
        const cellY = clamp(Math.round(y), 0, size - 1);
        if (water[cellY * size + cellX]) {
          prev = null;
          continue;
        }
        const value = height[cellY * size + cellX];
        const baseValue = baseHeight[cellY * size + cellX];
        const cut = baseValue - value;
        if (cut > 0) {
          cutSum += cut;
          cutCount++;
          if (cut > cutMax) cutMax = cut;
        } else if (-cut > fillMax) {
          fillMax = -cut;
        }
        if (prev !== null) {
          sections++;
          const rise = value - prev;
          if (rise > RIVER_PROFILE_TOLERANCE_M) {
            upward++;
            if (rise > maxRise) maxRise = rise;
          }
        }
        prev = value;
      }
      const bed = river.profileBed;
      if (bed && bed.length > 1) {
        let prevBed = null;
        for (let k = 0; k < bed.length; k++) {
          if (prevBed !== null) {
            bedSections++;
            const rise = bed[k] - prevBed;
            if (rise > RIVER_PROFILE_TOLERANCE_M) {
              bedUpward++;
              if (rise > bedMaxRise) bedMaxRise = rise;
            }
          }
          prevBed = bed[k];
        }
      }
      const levels = river.waterLevels;
      if (levels && levels.length > 0) {
        waterSectionCount += levels.length;
        if (river.waterDepth > 0) {
          waterDepthSum += river.waterDepth;
          waterDepthCount++;
          if (river.waterDepth > waterDepthMax) waterDepthMax = river.waterDepth;
        }
        const sectionM = river.waterSectionM;
        if (sectionM >= RIVER_WATER_BLEND_M && levels.length > 1) {
          const halfBlend = RIVER_WATER_BLEND_M * 0.5;
          for (let k = 0; k < levels.length; k++) {
            const a = k * sectionM + halfBlend;
            const b = (k + 1) * sectionM - halfBlend;
            if (b - a < 0.5) continue;
            let sum = 0;
            let sum2 = 0;
            let count = 0;
            for (let s = a; s <= b; s += 0.25) {
              const value = riverWaterLevelAt(river, s);
              sum += value;
              sum2 += value * value;
              count++;
            }
            if (count < 2) continue;
            const variance = Math.max(0, sum2 / count - (sum / count) * (sum / count));
            if (variance > waterSectionVarianceMax) waterSectionVarianceMax = variance;
          }
        }
        for (let k = 1; k < levels.length; k++) {
          const step = Math.abs(levels[k] - levels[k - 1]);
          if (step > waterBlendStepMax) waterBlendStepMax = step;
        }
      }
    }
    return {
      upwardSegments: upward,
      sections: sections,
      maxRiseM: maxRise,
      bedUpwardSegments: bedUpward,
      bedSections: bedSections,
      bedMaxRiseM: bedMaxRise,
      coreCutMeanM: cutCount > 0 ? cutSum / cutCount : 0,
      coreCutMaxM: cutMax,
      coreFillMaxM: fillMax,
      waterSectionCount: waterSectionCount,
      waterSectionVarianceMaxM: waterSectionVarianceMax,
      waterBlendStepMaxM: waterBlendStepMax,
      waterDepthMeanM: waterDepthCount > 0 ? waterDepthSum / waterDepthCount : 0,
      waterDepthMaxM: waterDepthMax,
    };
  }

  function measureRiverCarveMetrics(height, water, baseHeight, size, rivers,
    spacing, zoneFactor, visibleBrush) {
    let sections = 0;
    let vNotch = 0;
    let depthSum = 0;
    let depthMax = 0;
    let halfWidthSum = 0;
    let falloffSum = 0;
    let falloffMin = Infinity;
    let broad = 0;
    let invisibleSections = 0;
    let invisibleMaxCut = 0;
    let invisibleBroad = 0;
    let coreDepthSum = 0;
    let coreDepthCount = 0;
    let coreDepthMax = 0;
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      const visible = river.display !== 0 && (river.width || 0) > 0;
      const width = Math.max(0.5, river.width || 0.5);
      if (visible) {
        const coreDepth = finiteOr(river.depth, 0);
        coreDepthSum += coreDepth;
        coreDepthCount++;
        if (coreDepth > coreDepthMax) coreDepthMax = coreDepth;
      }
      const flatWater = !!(river.waterLevels && river.waterLevels.length > 0);
      const influence = flatWater
        ? riverWaterCoreRadiusForWidth(width) + riverWaterShoreForWidth(width)
        : Math.max(2, width * zoneFactor * 0.5);
      const ts = [0.3, 0.5, 0.7];
      for (let t = 0; t < ts.length; t++) {
        const sample = riverSampleAt(river, ts[t]);
        if (!sample) continue;
        const centerX = sample.x;
        const centerY = sample.y;
        const nx = sample.nx;
        const ny = sample.ny;
        const edgeL = sampleBilinear(height, size,
          centerX + nx * influence / spacing, centerY + ny * influence / spacing);
        const edgeR = sampleBilinear(height, size,
          centerX - nx * influence / spacing, centerY - ny * influence / spacing);
        const edgeBL = sampleBilinear(baseHeight, size,
          centerX + nx * influence / spacing, centerY + ny * influence / spacing);
        const edgeBR = sampleBilinear(baseHeight, size,
          centerX - nx * influence / spacing, centerY - ny * influence / spacing);
        const center = sampleBilinear(height, size, centerX, centerY);
        const centerBase = sampleBilinear(baseHeight, size, centerX, centerY);
        if (water[clamp(Math.round(centerY), 0, size - 1) * size
          + clamp(Math.round(centerX), 0, size - 1)]) continue;
        const bank = Math.max(edgeL, edgeR);
        const bankBase = Math.max(edgeBL, edgeBR);
        const depth = bank - center;
        const baseDepth = bankBase - centerBase;
        const cut = Math.max(0, baseDepth);
        if (!visible) {
          const cellIdx = clamp(Math.round(centerY), 0, size - 1) * size
            + clamp(Math.round(centerX), 0, size - 1);
          if (visibleBrush && visibleBrush[cellIdx]) continue;
          invisibleSections++;
          const controlDist = (2 * width + 4) / spacing;
          const controlL = sampleBilinear(baseHeight, size,
            centerX + nx * controlDist, centerY + ny * controlDist)
            - sampleBilinear(height, size,
              centerX + nx * controlDist, centerY + ny * controlDist);
          const controlR = sampleBilinear(baseHeight, size,
            centerX - nx * controlDist, centerY - ny * controlDist)
            - sampleBilinear(height, size,
              centerX - nx * controlDist, centerY - ny * controlDist);
          const control = (controlL + controlR) * 0.5;
          const carveCut = Math.max(0, (centerBase - center) - control);
          if (carveCut > invisibleMaxCut) invisibleMaxCut = carveCut;
          let fall = 0;
          const steps = Math.ceil(influence / spacing);
          for (let s = 1; s <= steps; s++) {
            const d = s * spacing;
            const hL = sampleBilinear(height, size,
              centerX + nx * d / spacing, centerY + ny * d / spacing);
            const hR = sampleBilinear(height, size,
              centerX - nx * d / spacing, centerY - ny * d / spacing);
            const bL = sampleBilinear(baseHeight, size,
              centerX + nx * d / spacing, centerY + ny * d / spacing);
            const bR = sampleBilinear(baseHeight, size,
              centerX - nx * d / spacing, centerY - ny * d / spacing);
            const dep = ((bL - hL) + (bR - hR)) * 0.5 - control;
            if (dep < 0.05) {
              fall = d;
              break;
            }
          }
          if (carveCut > 0.05 && fall > Math.max(2 * width, width + 2)) invisibleBroad++;
          continue;
        }
        if (flatWater) {
          const waterDepth = river.waterDepth > 0
            ? river.waterDepth : riverWaterDepthForWidth(width);
          const halfWidth = width * 0.5;
          const falloff = riverWaterShoreForWidth(width);
          sections++;
          depthSum += waterDepth;
          if (waterDepth > depthMax) depthMax = waterDepth;
          halfWidthSum += halfWidth;
          falloffSum += falloff;
          if (falloff < falloffMin) falloffMin = falloff;
          if (falloff > RIVER_WATER_SHORE_MAX_M + 0.001) broad++;
          continue;
        }
        if (!(depth > 0)) continue;
        sections++;
        depthSum += depth;
        if (depth > depthMax) depthMax = depth;
        const steps = Math.max(2, Math.ceil(influence / spacing));
        let halfWidth = 0;
        let falloff = 0;
        for (let s = 1; s <= steps; s++) {
          const d = s * spacing;
          const hL = sampleBilinear(height, size,
            centerX + nx * d / spacing, centerY + ny * d / spacing);
          const hR = sampleBilinear(height, size,
            centerX - nx * d / spacing, centerY - ny * d / spacing);
          const h = Math.max(hL, hR);
          if (bank - h >= depth * 0.5) halfWidth = d;
          if (bank - h >= 0.1) falloff = d;
        }
        if (halfWidth < Math.max(1, width * 0.75)) vNotch++;
        halfWidthSum += halfWidth;
        falloffSum += falloff;
        if (falloff < falloffMin) falloffMin = falloff;
        if (falloff > Math.max(2 * width, width + 2)) broad++;
      }
    }
    return {
      sections: sections,
      vNotchCount: vNotch,
      vNotchShare: sections > 0 ? vNotch / sections : 0,
      depthMeanM: sections > 0 ? depthSum / sections : 0,
      depthMaxM: depthMax,
      halfWidthMeanM: sections > 0 ? halfWidthSum / sections : 0,
      falloffMeanM: sections > 0 ? falloffSum / sections : 0,
      falloffMinM: isFinite(falloffMin) ? falloffMin : 0,
      broadCount: broad,
      coreDepthMeanM: coreDepthCount > 0 ? coreDepthSum / coreDepthCount : 0,
      coreDepthMaxM: coreDepthMax,
      invisibleSections: invisibleSections,
      invisibleMaxCutM: invisibleMaxCut,
      invisibleBroadCount: invisibleBroad,
    };
  }

  function sampleBilinear(grid, res, wx, wy) {
    const x = clamp(wx, 0, res - 1);
    const y = clamp(wy, 0, res - 1);
    let x0 = Math.floor(x);
    let y0 = Math.floor(y);
    let x1 = x0 + 1;
    let y1 = y0 + 1;
    if (x1 >= res) x1 = res - 1;
    if (y1 >= res) y1 = res - 1;
    const fx = x - x0;
    const fy = y - y0;
    const r0 = y0 * res;
    const r1 = y1 * res;
    const a = mix(grid[r0 + x0], grid[r0 + x1], fx);
    const b = mix(grid[r1 + x0], grid[r1 + x1], fx);
    return mix(a, b, fy);
  }

  function cubicRow(grid, row, x0, x1, x2, x3, ax, bx, cx, dx) {
    return ax * grid[row + x0] + bx * grid[row + x1]
      + cx * grid[row + x2] + dx * grid[row + x3];
  }

  function sampleBicubic(grid, res, wx, wy) {
    const x = clamp(wx, 0, res - 1);
    const y = clamp(wy, 0, res - 1);
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const x0 = xi > 0 ? xi - 1 : 0;
    const x1 = xi;
    const x2 = xi + 1 < res ? xi + 1 : res - 1;
    const x3 = xi + 2 < res ? xi + 2 : res - 1;
    const y0 = yi > 0 ? yi - 1 : 0;
    const y1 = yi;
    const y2 = yi + 1 < res ? yi + 1 : res - 1;
    const y3 = yi + 2 < res ? yi + 2 : res - 1;
    const fx2 = fx * fx;
    const fx3 = fx2 * fx;
    const ax = -0.5 * fx + fx2 - 0.5 * fx3;
    const bx = 1 - 2.5 * fx2 + 1.5 * fx3;
    const cx = 0.5 * fx + 2 * fx2 - 1.5 * fx3;
    const dx = -0.5 * fx2 + 0.5 * fx3;
    const fy2 = fy * fy;
    const fy3 = fy2 * fy;
    const ay = -0.5 * fy + fy2 - 0.5 * fy3;
    const by = 1 - 2.5 * fy2 + 1.5 * fy3;
    const cy = 0.5 * fy + 2 * fy2 - 1.5 * fy3;
    const dy = -0.5 * fy2 + 0.5 * fy3;
    const r0 = y0 * res;
    const r1 = y1 * res;
    const r2 = y2 * res;
    const r3 = y3 * res;
    const a = cubicRow(grid, r0, x0, x1, x2, x3, ax, bx, cx, dx);
    const b = cubicRow(grid, r1, x0, x1, x2, x3, ax, bx, cx, dx);
    const c = cubicRow(grid, r2, x0, x1, x2, x3, ax, bx, cx, dx);
    const d = cubicRow(grid, r3, x0, x1, x2, x3, ax, bx, cx, dx);
    let value = ay * a + by * b + cy * c + dy * d;
    let lo = a < b ? a : b;
    if (c < lo) lo = c;
    if (d < lo) lo = d;
    let hi = a > b ? a : b;
    if (c > hi) hi = c;
    if (d > hi) hi = d;
    if (value < lo) value = lo;
    else if (value > hi) value = hi;
    return value;
  }

  function containsRect(minX, minY, maxX, maxY, size) {
    return maxX >= -1 && maxY >= -1 && minX <= size && minY <= size;
  }

  function buildContours(height, water, size, interval, maxLevels) {
    const field = blurField(height, size, 2);
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < field.length; i++) {
      if (water[i]) continue;
      if (field[i] < min) min = field[i];
      if (field[i] > max) max = field[i];
    }
    const empty = {
      enabled: true,
      interval: interval,
      effectiveInterval: interval,
      min: 0,
      max: 0,
      levels: [],
      lines: [],
      segmentCount: 0,
      truncated: false,
    };
    if (!(interval > 0) || !isFinite(min) || !isFinite(max) || !(max > min)) return empty;
    let effective = interval;
    const range = max - min;
    if (range / effective > maxLevels) effective = range / maxLevels;
    const start = Math.ceil((min + 1e-6) / effective) * effective;
    const levels = [];
    for (let level = start; level < max - 1e-6; level += effective) levels.push(level);
    if (levels.length === 0) {
      empty.min = min;
      empty.max = max;
      empty.effectiveInterval = effective;
      return empty;
    }
    const lines = new Array(levels.length);
    for (let i = 0; i < levels.length; i++) lines[i] = { level: levels[i], coords: [] };
    let segmentCount = 0;
    for (let y = 0; y < size - 1; y++) {
      const row = y * size;
      for (let x = 0; x < size - 1; x++) {
        const i00 = row + x;
        const i10 = i00 + 1;
        const i01 = i00 + size;
        const i11 = i01 + 1;
        if (water[i00] || water[i10] || water[i01] || water[i11]) continue;
        const v00 = field[i00];
        const v10 = field[i10];
        const v01 = field[i01];
        const v11 = field[i11];
        let cellMin = v00;
        let cellMax = v00;
        if (v10 < cellMin) cellMin = v10;
        if (v10 > cellMax) cellMax = v10;
        if (v01 < cellMin) cellMin = v01;
        if (v01 > cellMax) cellMax = v01;
        if (v11 < cellMin) cellMin = v11;
        if (v11 > cellMax) cellMax = v11;
        if (!(cellMax > cellMin)) continue;
        const lowIndex = Math.max(0, Math.ceil((cellMin - start) / effective));
        const highIndex = Math.min(levels.length - 1,
          Math.ceil((cellMax - start) / effective) - 1);
        for (let li = lowIndex; li <= highIndex; li++) {
          const level = levels[li];
          let count = 0;
          let ax = 0;
          let ay = 0;
          let bx = 0;
          let by = 0;
          if ((v00 < level && v10 >= level) || (v10 < level && v00 >= level)) {
            const t = (level - v00) / (v10 - v00);
            if (count === 0) { ax = x + t; ay = y; } else { bx = x + t; by = y; }
            count++;
          }
          if ((v10 < level && v11 >= level) || (v11 < level && v10 >= level)) {
            const t = (level - v10) / (v11 - v10);
            if (count === 0) { ax = x + 1; ay = y + t; } else { bx = x + 1; by = y + t; }
            count++;
          }
          if ((v01 < level && v11 >= level) || (v11 < level && v01 >= level)) {
            const t = (level - v01) / (v11 - v01);
            if (count === 0) { ax = x + t; ay = y + 1; } else { bx = x + t; by = y + 1; }
            count++;
          }
          if ((v00 < level && v01 >= level) || (v01 < level && v00 >= level)) {
            const t = (level - v00) / (v01 - v00);
            if (count === 0) { ax = x; ay = y + t; } else { bx = x; by = y + t; }
            count++;
          }
          if (count < 2) continue;
          const coords = lines[li].coords;
          coords.push(ax, ay, bx, by);
          segmentCount++;
        }
      }
    }
    const outLines = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].coords.length === 0) continue;
      outLines.push({ level: lines[i].level, coords: new Float32Array(lines[i].coords) });
    }
    return {
      enabled: true,
      interval: interval,
      effectiveInterval: effective,
      min: min,
      max: max,
      levels: levels,
      lines: outLines,
      segmentCount: segmentCount,
      truncated: effective > interval + 1e-9,
    };
  }

  function buildChunkInfo(state) {
    if (!state.chunkMode) return null;
    const samples = CHUNK_DEFAULTS.samples;
    const span = state.chunkSpan;
    const cells = [];
    const neighbors = [];
    let centerIndex = -1;
    for (let ky = 0; ky < span; ky++) {
      for (let kx = 0; kx < span; kx++) {
        const cx = state.chunkX + kx - (span - 1) / 2;
        const cy = state.chunkY + ky - (span - 1) / 2;
        const x0 = kx * samples;
        const y0 = ky * samples;
        const isCenter = kx === (span - 1) / 2 && ky === (span - 1) / 2;
        const cell = {
          cx: cx,
          cy: cy,
          x0: x0,
          y0: y0,
          x1: x0 + samples - 1,
          y1: y0 + samples - 1,
          samples: samples,
          meters: CHUNK_DEFAULTS.meters,
          metersActual: state.metersPerWorldPixel,
          center: isCenter,
          inside: cx >= 0 && cy >= 0
            && cx < state.terrainRes && cy < state.terrainRes,
        };
        cells.push(cell);
        if (isCenter) {
          centerIndex = cells.length - 1;
        } else {
          neighbors.push({
            cx: cx,
            cy: cy,
            dx: kx - (span - 1) / 2,
            dy: ky - (span - 1) / 2,
            x0: x0,
            y0: y0,
            inside: cell.inside,
          });
        }
      }
    }
    const boundaries = [];
    for (let k = 1; k < span; k++) boundaries.push(k * samples);
    return {
      cx: state.chunkX,
      cy: state.chunkY,
      size: samples,
      samples: samples,
      meters: CHUNK_DEFAULTS.meters,
      metersActual: state.metersPerWorldPixel,
      span: span,
      windowSamples: span * samples,
      windowMeters: span * CHUNK_DEFAULTS.meters,
      windowMetersActual: span * state.metersPerWorldPixel,
      sampleSpacingM: state.sampleSpacingM,
      originX: state.chunkX - (span - 1) / 2,
      originY: state.chunkY - (span - 1) / 2,
      cells: cells,
      neighbors: neighbors,
      centerIndex: centerIndex,
      boundaries: boundaries,
      metersPerChunk: state.metersPerWorldPixel,
    };
  }

  function buildChunkRaster(state) {
    if (state.chunkMode) return null;
    const metersPerChunk = state.metersPerWorldPixel;
    const pitch = metersPerChunk / state.sampleSpacingM;
    const half = state.size / 2;
    const halfPx = half * state.sampleSpacingM / metersPerChunk;
    const leftWorld = state.cx - halfPx;
    const rightWorld = state.cx + halfPx;
    const topWorld = state.cy - halfPx;
    const bottomWorld = state.cy + halfPx;
    const boundariesX = [];
    const boundariesY = [];
    for (let k = Math.ceil(leftWorld); k <= Math.floor(rightWorld); k++) {
      if (k <= leftWorld || k >= rightWorld) continue;
      boundariesX.push((k - state.cx) * pitch + half);
    }
    for (let k = Math.ceil(topWorld); k <= Math.floor(bottomWorld); k++) {
      if (k <= topWorld || k >= bottomWorld) continue;
      boundariesY.push((k - state.cy) * pitch + half);
    }
    const countX = Math.ceil(state.size * state.sampleSpacingM / CHUNK_DEFAULTS.meters);
    const countY = countX;
    return {
      samples: CHUNK_DEFAULTS.samples,
      meters: CHUNK_DEFAULTS.meters,
      metersActual: metersPerChunk,
      pitchSamples: pitch,
      countX: countX,
      countY: countY,
      boundariesX: Float32Array.from(boundariesX),
      boundariesY: Float32Array.from(boundariesY),
    };
  }

  function aoiDither(x, y) {
    let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1)
      ^ 0x9e3779b1) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296 * 2 - 1;
  }

  function buildHash(state, height, water, baseHeight, rivers, lakes, extras) {
    let h = HASH_START >>> 0;
    function add(value) {
      h ^= (value >>> 0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    function addString(text) {
      for (let i = 0; i < text.length; i++) add(text.charCodeAt(i));
    }
    add(state.seed);
    add(state.terrainSeed);
    add(state.size);
    add(Math.round(state.cx * 1000));
    add(Math.round(state.cy * 1000));
    add(Math.round(state.microreliefMeters * 1000));
    add(state.noiseOctaves);
    add(Math.round(state.noiseBaseWavelengthM * 1000));
    add(Math.round(state.worldMeters * 10));
    add(Math.round(state.reliefMeters * 10));
    addString(state.terrain.hash ? String(state.terrain.hash) : '');
    addString(state.climateHash || '');
    for (let i = 0; i < height.length; i++) {
      add(Math.round(height[i] * 100));
      add(Math.round(baseHeight[i] * 100));
      add(water[i]);
    }
    add(rivers.length);
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      add(Math.round(river.ax * 100));
      add(Math.round(river.ay * 100));
      add(Math.round(river.bx * 100));
      add(Math.round(river.by * 100));
      add(Math.round(river.volume * 1000));
    }
    add(lakes.length);
    for (let i = 0; i < lakes.length; i++) {
      const lake = lakes[i];
      add(lake.id);
      add(Math.round(lake.level * 100000));
      add(Math.round(lake.spill * 100000));
      add(lake.aoiArea);
    }
    if (extras) {
      addString(extras.tag || '');
      add(Math.round(extras.chunkX || 0));
      add(Math.round(extras.chunkY || 0));
      add(Math.round(extras.chunkSpan || 0));
      add(extras.multiscale ? 1 : 0);
      add(Math.round((extras.noiseStrength || 0) * 1000));
      if (extras.structure) {
        add(1);
        add(Math.round((extras.structureStrength || 0) * 1000));
        add(Math.round((extras.structureAmplitudeM || 0) * 100));
        add(Math.round((extras.structureWavelengthM || 0) * 100));
        add(Math.round((extras.structureRidgeWavelengthM || 0) * 100));
        add(Math.round((extras.structureValleyWavelengthM || 0) * 100));
        add(Math.round((extras.structureWarpWavelengthM || 0) * 100));
        add(Math.round((extras.structureWarpStrength || 0) * 1000));
        add(Math.round((extras.structureFbmStrength || 0) * 1000));
        add(Math.round((extras.structureRidgeStrength || 0) * 1000));
        add(Math.round((extras.structureValleyStrength || 0) * 1000));
        add(Math.round((extras.structureBillowStrength || 0) * 1000));
        add(Math.round((extras.structureRidgeSlopeLow || 0) * 1000));
        add(Math.round((extras.structureRidgeSlopeSpan || 0) * 1000));
        add(Math.round((extras.erosionStrength || 0) * 1000));
        add(Math.round(extras.erosionIterations || 0));
        add(Math.round((extras.erosionDiffusion || 0) * 1000));
        add(Math.round((extras.riverDepthScale || 0) * 1000));
        add(Math.round((extras.riverMainVolume || 0) * 100));
        add(Math.round((extras.riverDepthMaxM || 0) * 100));
        if (extras.erosionHardness > 0) {
          add(1);
          add(Math.round(extras.erosionHardness * 1000));
          add(Math.round((extras.erosionHardnessScaleM || 0) * 10));
        }
        if (extras.sedimentCapacityM > 0
          && (extras.depositionStrength > 0 || extras.talusStrength > 0)) {
          add(2);
          add(Math.round(extras.sedimentCapacityM * 1000));
        }
        if (extras.talusStrength > 0) {
          add(3);
          add(Math.round(extras.talusStrength * 1000));
          add(Math.round((extras.talusSlopeThreshold || 0) * 1000));
        }
        if (extras.depositionStrength > 0) {
          add(4);
          add(Math.round(extras.depositionStrength * 1000));
        }
        if (extras.smoothStrength > 0) {
          add(8);
          add(Math.round(extras.smoothStrength * 1000));
          add(extras.smoothRadius || 0);
        }
        if (extras.valleyBlendStrength > 0) {
          add(9);
          add(Math.round(extras.valleyBlendStrength * 1000));
        }
        if (extras.riverDensityMinOrder !== 2) {
          add(5);
          add(extras.riverDensityMinOrder || 0);
        }
        if (extras.riverDensityScoreMin !== 2.0) {
          add(6);
          add(Math.round((extras.riverDensityScoreMin || 0) * 1000));
        }
        if (extras.riverCrossingCheck === false) {
          add(7);
          add(Math.round((extras.riverCrossingClearanceM || 0) * 1000));
        }
      }
      if (extras.terrainCutoffM > 0) {
        add(10);
        add(Math.round(extras.terrainCutoffM * 100));
      }
      if (extras.riverWidthScale > 0) {
        add(11);
        add(Math.round(extras.riverWidthScale * 1000));
        add(Math.round((extras.riverWidthExponent || 0) * 1000));
      }
      if (extras.riverProfileCarve) {
        add(12);
        add(Math.round((extras.riverCarveZoneFactor || 0) * 100));
        add(Math.round((extras.riverCarveCoreMinM || 0) * 100));
        add(Math.round((extras.riverCarveCoreMaxM || 0) * 100));
        add(Math.round((extras.riverProfileMinDropM || 0) * 1000));
        addString(extras.riverCrossingGate || '');
        add(Math.round((extras.riverCrossingNodeExclusionM || 0) * 100));
      }
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function collectAoiRiversV2(state, size, half, mpp, spacing, water) {
    const rivers = [];
    const system = state.riverSystem;
    if (!system || !system.edges) return rivers;
    const nodes = state.nodes || state.terrain.nodes;
    const geometry = system.geometry;
    const profiles = system.profile ? system.profile.profiles : null;
    for (let i = 0; i < system.edges.length; i++) {
      const edge = system.edges[i];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      if (!a || !b) continue;
      const profile = profiles ? profiles[i] : null;
      const ax = (a.x - state.cx) * mpp / spacing + half - 0.5;
      const ay = (a.y - state.cy) * mpp / spacing + half - 0.5;
      const bx = (b.x - state.cx) * mpp / spacing + half - 0.5;
      const by = (b.y - state.cy) * mpp / spacing + half - 0.5;
      const chord = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
      const margin = chord * 0.3 + 1;
      if (!containsRect(Math.min(ax, bx) - margin, Math.min(ay, by) - margin,
        Math.max(ax, bx) + margin, Math.max(ay, by) + margin, size)) continue;
      const mx = Math.round((ax + bx) * 0.5);
      const my = Math.round((ay + by) * 0.5);
      if (mx >= 0 && mx < size && my >= 0 && my < size
        && water[my * size + mx]) continue;
      let points = null;
      if (geometry && geometry.points && geometry.offsets
        && geometry.offsets.length > i + 1) {
        const count = geometry.offsets[i + 1] - geometry.offsets[i];
        if (count > 0) {
          points = new Float32Array((count + 2) * 2);
          points[0] = ax;
          points[1] = ay;
          let o = 2;
          for (let k = geometry.offsets[i]; k < geometry.offsets[i + 1]; k++) {
            points[o] = (geometry.points[k * 2] - state.cx) * mpp / spacing
              + half - 0.5;
            points[o + 1] = (geometry.points[k * 2 + 1] - state.cy) * mpp
              / spacing + half - 0.5;
            o += 2;
          }
          points[o] = bx;
          points[o + 1] = by;
        }
      }
      const width = profile && profile.width > 0 ? profile.width
        : riverWidthFor(system.flow[i] || 0, state.riverMainVolume,
          state.riverWidthScale, system.order[i] || 1,
          state.riverWidthExponent, !!system.display[i]);
      const depth = profile && profile.depth > 0 ? profile.depth
        : riverDepthFor(system.flow[i] || 0, state.riverMainVolume,
          state.riverDepthMaxM) * state.riverDepthScale;
      rivers.push({
        a: edge[0],
        b: edge[1],
        ax: ax,
        ay: ay,
        bx: bx,
        by: by,
        points: points,
        sinuosity: 1,
        volume: system.flow[i] || 0,
        order: system.order[i] || 1,
        perennial: system.perennial[i] || 0,
        display: system.display[i] || 0,
        width: width,
        depth: depth,
        profileSurface: profile ? profile.waterElevation : null,
        profileBed: profile ? profile.bedElevation : null,
      });
    }
    return rivers;
  }

  function collectAoiRivers(state, size, half, mpp, spacing, water) {
    const rivers = [];
    if (state.riverSystem) return collectAoiRiversV2(state, size, half, mpp,
      spacing, water);
    if (!state.nodes || !state.terrain || !state.terrain.rivers
      || !state.terrain.volumes) return rivers;
    const terrain = state.terrain;
    const nodes = state.nodes;
    const volumes = terrain.volumes;
    const meanderPoints = terrain.riverPoints;
    const meanderOffsets = terrain.riverPointOffsets;
    const edgeOrder = terrain.riverOrder || null;
    const edgePerennial = terrain.riverPerennial || null;
    const edgeDisplay = terrain.riverDisplay || null;
    for (let i = 0; i < terrain.rivers.length; i++) {
      const edge = terrain.rivers[i];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      if (!a || !b) continue;
      const ax = (a.x - state.cx) * mpp / spacing + half - 0.5;
      const ay = (a.y - state.cy) * mpp / spacing + half - 0.5;
      const bx = (b.x - state.cx) * mpp / spacing + half - 0.5;
      const by = (b.y - state.cy) * mpp / spacing + half - 0.5;
      const chord = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
      const margin = chord * 0.3 + 1;
      if (!containsRect(Math.min(ax, bx) - margin, Math.min(ay, by) - margin,
        Math.max(ax, bx) + margin, Math.max(ay, by) + margin, size)) continue;
      const mx = Math.round((ax + bx) * 0.5);
      const my = Math.round((ay + by) * 0.5);
      if (mx >= 0 && mx < size && my >= 0 && my < size
        && water[my * size + mx]) continue;
      let points = null;
      if (meanderPoints && meanderOffsets && meanderOffsets.length > i + 1) {
        const count = meanderOffsets[i + 1] - meanderOffsets[i];
        if (count > 0) {
          points = new Float32Array((count + 2) * 2);
          points[0] = ax;
          points[1] = ay;
          let o = 2;
          for (let k = meanderOffsets[i]; k < meanderOffsets[i + 1]; k++) {
            points[o] = (meanderPoints[k * 2] - state.cx) * mpp / spacing
              + half - 0.5;
            points[o + 1] = (meanderPoints[k * 2 + 1] - state.cy) * mpp
              / spacing + half - 0.5;
            o += 2;
          }
          points[o] = bx;
          points[o + 1] = by;
        }
      }
      const volume = ((volumes[edge[0]] || 0) + (volumes[edge[1]] || 0)) * 0.5;
      rivers.push({
        a: edge[0],
        b: edge[1],
        ax: ax,
        ay: ay,
        bx: bx,
        by: by,
        points: points,
        sinuosity: 1,
        volume: volume,
        order: edgeOrder ? edgeOrder[i] : 1,
        perennial: edgePerennial ? edgePerennial[i] : 1,
        display: edgeDisplay ? edgeDisplay[i] : 1,
        width: riverWidthFor(volume, state.riverMainVolume,
          state.riverWidthScale, edgeOrder ? edgeOrder[i] : 1,
          state.riverWidthExponent, edgeDisplay ? !!edgeDisplay[i] : true),
        depth: riverDepthFor(volume, state.riverMainVolume,
          state.riverDepthMaxM) * state.riverDepthScale,
      });
    }
    return rivers;
  }

  function buildAOI(options) {
    const t0 = nowMs();
    const state = normalizeOptions(options);
    const terrain = state.terrain;
    if (state.riverPipeline === 'v2' && TERRAIN_DRAINAGE
      && TERRAIN_DRAINAGE.ensureRiverSystem) {
      state.riverSystem = TERRAIN_DRAINAGE.ensureRiverSystem(terrain, {
        reliefMeters: state.reliefMeters,
      });
    }
    if (TERRAIN_DRAINAGE && TERRAIN_DRAINAGE.applyRiverDrainage
      && options && options.climate) {
      TERRAIN_DRAINAGE.applyRiverDrainage(terrain, options.climate, state.nodes, {
        minOrder: state.riverDensityMinOrder,
        scoreMin: state.riverDensityScoreMin,
      });
    }
    const res = state.terrainRes;
    const size = state.size;
    const total = size * size;
    const half = size / 2;
    const mpp = state.metersPerWorldPixel;
    const spacing = state.sampleSpacingM;
    const relief = state.reliefMeters;
    const surface = terrain.surfaceGrid;
    const riverSystem = state.riverPipeline === 'v2' ? state.riverSystem : null;
    const mask = terrain.mask;
    const lakeGrid = terrain.lakeGrid || null;
    const lakeLevels = terrain.lakeLevels || null;
    const lakeMeta = terrain.lakes || [];
    const lakeCount = lakeMeta.length;
    const biomeGrid = state.biomeGrid;
    const biomeRes = state.biomeRes;
    const biomeScale = biomeGrid ? biomeRes / res : 1;
    const sampleBase = state.chunkMode ? sampleBilinear : sampleBicubic;
    const qx = DEFAULTS.sampleQuantizationPx;
    const qn = DEFAULTS.noiseQuantizationM;
    const height = new Float32Array(total);
    const baseHeight = new Float32Array(total);
    const water = new Uint8Array(total);
    const slope = new Float32Array(total);
    const lakeAoiArea = new Int32Array(lakeCount);
    const biomeIndex = new Int8Array(total).fill(-1);
    const baseMinMax = { min: Infinity, max: -Infinity };
    const worldCenterX = state.cx * mpp;
    const worldCenterY = state.cy * mpp;
    const multiscale = state.multiscale;
    const strength = state.noiseStrength;
    const structureActive = state.structure && state.structureStrength > 0
      && state.structureAmplitudeM > 0;
    const erosionActive = structureActive && state.erosionIterations > 0
      && state.erosionStrength > 0;
    const incisionActive = structureActive && state.riverDepthScale > 0;
    const hardnessActive = erosionActive && state.erosionHardness > 0;
    const talusActive = structureActive && state.talusStrength > 0;
    const depositionActive = structureActive && state.depositionStrength > 0
      && state.sedimentCapacityM > 0;
    const sedimentActive = structureActive && state.sedimentCapacityM > 0
      && (state.talusStrength > 0 || state.depositionStrength > 0);
    const smoothActive = structureActive && state.smoothStrength > 0;
    const valleyBlendActive = structureActive && state.valleyBlendStrength > 0;
    const cutoffActive = state.terrainCutoffM > 0;
    const riverWidthActive = state.riverWidthScale > 0;
    const riverWidthLimit = state.riverWidthScale > 0
      ? RIVER_WIDTH_PHYSICAL_MAX_M : RIVER_WIDTH_MAX_M;
    const riverReach = state.riverProfileCarve
      ? Math.ceil(RIVER_CARVE_MAX_INFLUENCE_M
        / (state.sampleSpacingM > 0 ? state.sampleSpacingM : 1) + 6)
      : Math.ceil(riverWidthLimit + RIVER_VALLEY_REACH_M + 4);
    const pad = structureActive
      ? Math.max(1, state.erosionIterations + 4, state.erosionHalo, riverReach) : 1;
    const halo = size + 2 * pad;
    const baseAll = new Float32Array(halo * halo);
    const waterAll = new Uint8Array(halo * halo);
    const ridgeProtect = structureActive ? new Float32Array(halo * halo) : null;
    const microCap = state.microreliefMeters
      * (multiscale ? state.multiscaleCapFactor : state.amplitudeCapFactor);
    const structureCap = structureActive
      ? state.structureAmplitudeM * state.structureStrength * state.structureCapFactor : 0;
    const detailCap = microCap + structureCap + (structureActive
      ? state.riverDepthMaxM * state.riverDepthScale + STREAM_MAX_TOTAL_M + 4 : 0);
    const structureScratch = new Float64Array(7);
    const profileScratch = new Float64Array(7);
    let waterCount = 0;
    let landSamples = 0;
    let detailSum2 = 0;
    let detailMax = 0;
    let structureSum2 = 0;
    let structureMax = 0;
    let structureFbmSum2 = 0;
    let structureRidgeSum2 = 0;
    let structureValleySum2 = 0;
    let structureBillowSum2 = 0;
    let heightMin = Infinity;
    let heightMax = -Infinity;
    let sediment = null;
    let sedimentSum = 0;
    let sedimentMax = 0;
    let sedimentCells = 0;
    let depositedMass = 0;
    let valleyEdgeMetric = { mean: 0, max: 0, count: 0 };
    let riverFieldMetrics = null;
    let earlyRivers = null;
    let earlyConflict = null;
    let confluencePools = null;
    let profileCarveMask = null;
    let cliffCount = 0;
    let steepCount = 0;
    let hardnessSum = 0;
    let hardnessMin = 1;
    let hardnessMax = 0;
    let hardnessCount = 0;
    const slopeHistogram = new Int32Array(SLOPE_HIST_EDGES.length + 1);

    for (let hy = 0; hy < halo; hy++) {
      const y = hy - pad;
      const worldY = worldCenterY + (y + 0.5 - half) * spacing;
      const wy = Math.round((state.cy + (y + 0.5 - half) * spacing / mpp) / qx) * qx;
      const iy = clamp(Math.floor(wy), 0, res - 1);
      for (let hx = 0; hx < halo; hx++) {
        const x = hx - pad;
        const wx = Math.round((state.cx + (x + 0.5 - half) * spacing / mpp) / qx) * qx;
        const ix = clamp(Math.floor(wx), 0, res - 1);
        const baseIdx = iy * res + ix;
        const lakeId = lakeGrid ? lakeGrid[baseIdx] : -1;
        const isWater = !mask[baseIdx] || lakeId >= 0;
        const hidx = hy * halo + hx;
        if (isWater) {
          waterAll[hidx] = 1;
          if (lakeId >= 0 && lakeId < lakeCount && lakeLevels) {
            baseAll[hidx] = lakeLevels[lakeId] * relief;
          } else {
            baseAll[hidx] = state.seaLevelMeters;
          }
        } else {
          baseAll[hidx] = riverSystem
            ? sampleBilinear(riverSystem.carve.height, res, wx, wy)
            : sampleBase(surface, res, wx, wy) * relief;
        }
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const idx = y * size + x;
        baseHeight[idx] = baseAll[hidx];
        water[idx] = waterAll[hidx];
        if (isWater) {
          waterCount++;
          if (lakeId >= 0 && lakeId < lakeCount) lakeAoiArea[lakeId]++;
        }
        if (biomeGrid) {
          const bx = clamp(Math.floor(wx * biomeScale), 0, biomeRes - 1);
          const by = clamp(Math.floor(wy * biomeScale), 0, biomeRes - 1);
          biomeIndex[idx] = biomeGrid[by * biomeRes + bx];
        }
        if (baseHeight[idx] < baseMinMax.min) baseMinMax.min = baseHeight[idx];
        if (baseHeight[idx] > baseMinMax.max) baseMinMax.max = baseHeight[idx];
      }
    }

    if (structureActive) {
      const extHeight = new Float32Array(halo * halo);
      if (state.riverProfileCarve) {
        earlyRivers = collectAoiRivers(state, size, half, mpp, spacing, water);
        if (state.riverCrossingCheck && earlyRivers.length > 1) {
          earlyConflict = resolveAoiRiversLiangBarsky(earlyRivers, size,
            state.riverCrossingClearanceM, {
              corridor: true,
              visibleOnly: true,
              nodeExclusion: state.riverCrossingNodeExclusionM,
            });
        }
      }
      const riverFields = state.riverProfileCarve
        ? buildRiverFieldsProfile(state, earlyRivers, halo, pad, half, baseAll, waterAll)
        : buildRiverFields(state, halo, pad, half);
      riverFieldMetrics = riverFields;
      if (riverFields.profile) {
        confluencePools = collectConfluencePools(earlyRivers, spacing);
        applyConfluenceBeds(confluencePools, riverFields, halo, pad, size, spacing);
        profileCarveMask = new Uint8Array(total);
        for (let y = 0; y < size; y++) {
          const row = y * size;
          const hrow = (y + pad) * halo;
          for (let x = 0; x < size; x++) {
            if (riverFields.weight[hrow + x + pad] > 0) profileCarveMask[row + x] = 1;
          }
        }
      }
      for (let hy = 0; hy < halo; hy++) {
        const y = hy - pad;
        const worldY = worldCenterY + (y + 0.5 - half) * spacing;
        for (let hx = 0; hx < halo; hx++) {
          const hidx = hy * halo + hx;
          if (waterAll[hidx]) {
            extHeight[hidx] = baseAll[hidx];
            continue;
          }
          const x = hx - pad;
          const worldX = worldCenterX + (x + 0.5 - half) * spacing;
          const xL = hx > 0 ? hidx - 1 : hidx;
          const xR = hx + 1 < halo ? hidx + 1 : hidx;
          const yU = hy > 0 ? hidx - halo : hidx;
          const yD = hy + 1 < halo ? hidx + halo : hidx;
          const gx = (baseAll[xR] - baseAll[xL]) * 0.5;
          const gy = (baseAll[yD] - baseAll[yU]) * 0.5;
          const baseSlope = Math.sqrt(gx * gx + gy * gy);
          const base = baseAll[hidx];
          const h01 = clamp(base / relief, 0, 1);
          const heightFactor = state.structureHeightLow + state.structureHeightSpan * h01;
          const slopeNorm = clamp(baseSlope / state.slopeRef, 0, 1);
          const slopeFactor = state.structureSlopeLow + state.structureSlopeSpan * slopeNorm;
          const coastFade = clamp(base / state.coastFadeMeters, 0, 1);
          let fineProfile;
          let midProfile;
          let ridgeProfile;
          let waveGain;
          let ridgeGain;
          let valleyGain;
          if (biomeGrid) {
            const bwx = worldX / mpp * (biomeRes / res);
            const bwy = worldY / mpp * (biomeRes / res);
            blendStructureProfile(biomeGrid, biomeRes, bwx, bwy, profileScratch);
            fineProfile = multiscale
              ? profileScratch[0] * profileScratch[3] : profileScratch[0];
            midProfile = profileScratch[1];
            ridgeProfile = profileScratch[2];
            waveGain = profileScratch[4];
            ridgeGain = profileScratch[5];
            valleyGain = profileScratch[6];
          } else {
            const coreIdx = hy >= pad && hy < pad + size && hx >= pad && hx < pad + size
              ? (hy - pad) * size + (hx - pad) : -1;
            const biome = coreIdx >= 0 ? biomeIndex[coreIdx] : -1;
            const profile = biome >= 0 && biome < BIOME_NOISE.length ? BIOME_NOISE[biome] : null;
            fineProfile = profile
              ? (multiscale ? profile.fine * profile.msFine : profile.fine) : 1;
            midProfile = profile ? profile.mid : 0;
            ridgeProfile = profile ? profile.ridge : 0;
            const structProfile = biome >= 0 && biome < BIOME_STRUCTURE.length
              ? BIOME_STRUCTURE[biome] : null;
            waveGain = structProfile ? structProfile.wave : 0.70;
            ridgeGain = structProfile ? structProfile.ridge : 0.60;
            valleyGain = structProfile ? structProfile.valley : 0.50;
          }
          const ridgeGate = clamp((slopeNorm - state.structureRidgeSlopeLow)
            / state.structureRidgeSlopeSpan, 0, 1);
          ridgeGain *= ridgeGate;
          const riverDist = riverFields.dist[hidx];
          const riverWidth = riverFields.width[hidx];
          const riverFlat = isFinite(riverDist)
            ? 0.52 + 0.48 * clamp(riverDist
              / (riverWidth * 0.9 + RIVER_VALLEY_REACH_M), 0, 1)
            : 1;
          const micro = microNoiseDetail(state, worldX, worldY, heightFactor,
            slopeFactor, slopeNorm, coastFade, fineProfile, midProfile, ridgeProfile);
          const amp = state.structureAmplitudeM * state.structureStrength
            * heightFactor * slopeFactor * coastFade;
          structureAt(state, worldX, worldY, amp, waveGain, ridgeGain, valleyGain,
            riverFlat, structureScratch);
          const struct = structureScratch[0];
          if (ridgeProtect) ridgeProtect[hidx] = structureScratch[2];
          let total = micro + struct;
          if (total > detailCap) total = detailCap;
          else if (total < -detailCap) total = -detailCap;
          extHeight[hidx] = base + total;
          if (hy >= pad && hy < pad + size && hx >= pad && hx < pad + size) {
            structureSum2 += struct * struct;
            const fbmTerm = structureScratch[3];
            const ridgeTerm = structureScratch[4];
            const valleyTerm = structureScratch[5];
            const billowTerm = structureScratch[6];
            structureFbmSum2 += fbmTerm * fbmTerm;
            structureRidgeSum2 += ridgeTerm * ridgeTerm;
            structureValleySum2 += valleyTerm * valleyTerm;
            structureBillowSum2 += billowTerm * billowTerm;
            const structAbs = Math.abs(struct);
            if (structAbs > structureMax) structureMax = structAbs;
          }
        }
      }
      const floorDepth = STREAM_MAX_TOTAL_M
        + state.riverDepthMaxM * state.riverDepthScale;
      const hardnessField = hardnessActive
        ? buildHardnessField(state, halo, pad, half, biomeIndex) : null;
      if (hardnessField) {
        for (let y = 0; y < size; y++) {
          const hrow = (y + pad) * halo;
          for (let x = 0; x < size; x++) {
            if (water[y * size + x]) continue;
            const value = hardnessField[hrow + x + pad];
            hardnessSum += value;
            hardnessCount++;
            if (value < hardnessMin) hardnessMin = value;
            if (value > hardnessMax) hardnessMax = value;
          }
        }
      }
      const eroded = erosionActive
        ? erodeHeight(extHeight, baseAll, waterAll, riverFields.drainage, halo,
          spacing, state.erosionIterations, state.erosionStrength,
          state.erosionDiffusion, state.seaLevelMeters, floorDepth,
          state.riverMainVolume, hardnessField, state.erosionHardness,
          ridgeProtect)
        : extHeight;
      let finalExt = new Float32Array(halo * halo);
      const minLevel = state.seaLevelMeters + 0.02;
      const dryMask = riverFields.dry;
      for (let hidx = 0; hidx < finalExt.length; hidx++) {
        if (waterAll[hidx]) {
          finalExt[hidx] = baseAll[hidx];
          continue;
        }
        let value = eroded[hidx];
        if (incisionActive && !riverFields.profile) {
          let cut = riverFields.incision[hidx];
          if (hardnessActive && hardnessField) {
            const resist = 1 + state.erosionHardness
              * (0.5 - hardnessField[hidx]) * 2;
            cut *= resist > 0.1 ? resist : 0.1;
          }
          value -= cut;
        }
        if (dryMask && dryMask[hidx]) {
          const dryFloor = baseAll[hidx] - RIVER_DEPTH_DRY_MAX_M;
          if (value < dryFloor) value = dryFloor;
        }
        const floor = baseAll[hidx] - floorDepth;
        const minValue = floor > minLevel ? floor : minLevel;
        finalExt[hidx] = value < minValue ? minValue : value;
      }
      limitSlope(finalExt, baseAll, waterAll, halo, 4.2, 3,
        state.seaLevelMeters, floorDepth);
      if (talusActive) {
        const talusPasses = 3 + Math.round(state.talusStrength * 4);
        finalExt = applySlopeDiffusion(finalExt, waterAll, baseAll, halo, spacing,
          state.talusStrength, state.talusSlopeThreshold, state.seaLevelMeters,
          floorDepth, talusPasses);
      }
      let sedimentAll = null;
      if (sedimentActive) {
        sedimentAll = new Float32Array(halo * halo);
        depositedMass = applySedimentProcesses(finalExt, extHeight, baseAll,
          waterAll, riverFields, halo, spacing, state, sedimentAll);
      }
      if (smoothActive) {
        finalExt = applyCleanupSmoothing(finalExt, waterAll, riverFields, baseAll,
          halo, spacing, state.smoothStrength, state.smoothRadius,
          CLIFF_SLOPE_THRESHOLD, state.seaLevelMeters, floorDepth);
      }
      if (valleyBlendActive) {
        finalExt = applyValleyShoulderBlend(finalExt, waterAll, riverFields, baseAll,
          halo, spacing, state.valleyBlendStrength, CLIFF_SLOPE_THRESHOLD,
          state.seaLevelMeters, floorDepth);
      }
      if (cutoffActive) {
        finalExt = applyCutoffSmoothing(finalExt, waterAll, riverFields, baseAll,
          halo, spacing, state.terrainCutoffM, state.seaLevelMeters, floorDepth);
      }
      if (incisionActive && riverFields.profile) {
        for (let hidx = 0; hidx < finalExt.length; hidx++) {
          if (waterAll[hidx]) continue;
          const weight = riverFields.weight[hidx];
          if (!(weight > 0) && !riverFields.coreMask[hidx]) continue;
          let target = riverFields.coreMask[hidx]
            ? riverFields.coreBed[hidx]
            : finalExt[hidx] + (riverFields.bed[hidx] - finalExt[hidx]) * weight;
          const floor = baseAll[hidx] - floorDepth;
          const minValue = floor > minLevel ? floor : minLevel;
          if (target < minValue) target = minValue;
          finalExt[hidx] = target;
        }
      }
      valleyEdgeMetric = measureValleyEdgeSlope(finalExt, waterAll, riverFields,
        halo, spacing);
      for (let y = 0; y < size; y++) {
        const row = y * size;
        const hrow = (y + pad) * halo;
        for (let x = 0; x < size; x++) {
          const idx = row + x;
          if (water[idx]) {
            height[idx] = baseHeight[idx];
            continue;
          }
          if (sedimentAll) {
            const fill = sedimentAll[hrow + x + pad];
            if (fill > 0) {
              if (!sediment) sediment = new Float32Array(total);
              sediment[idx] = fill;
              sedimentSum += fill;
              sedimentCells++;
              if (fill > sedimentMax) sedimentMax = fill;
            }
          }
          let detail = finalExt[hrow + x + pad] - baseHeight[idx];
          const flatCore = riverFields.profile && riverFields.coreMask
            && riverFields.coreMask[hrow + x + pad];
          if (!flatCore) {
            if (detail > detailCap) detail = detailCap;
            else if (detail < -detailCap) detail = -detailCap;
          }
          height[idx] = baseHeight[idx] + detail;
          landSamples++;
          detailSum2 += detail * detail;
          const detailAbs = Math.abs(detail);
          if (detailAbs > detailMax) detailMax = detailAbs;
          if (height[idx] < heightMin) heightMin = height[idx];
          if (height[idx] > heightMax) heightMax = height[idx];
        }
      }
    } else {
      for (let y = 0; y < size; y++) {
        const row = y * size;
        const hrow = (y + pad) * halo;
        const worldY = worldCenterY + (y + 0.5 - half) * spacing;
        for (let x = 0; x < size; x++) {
          const idx = row + x;
          if (water[idx]) {
            height[idx] = baseHeight[idx];
            continue;
          }
          const hidx = hrow + x + pad;
          const worldX = worldCenterX + (x + 0.5 - half) * spacing;
          const gx = (baseAll[hidx + 1] - baseAll[hidx - 1]) * 0.5;
          const gy = (baseAll[hidx + halo] - baseAll[hidx - halo]) * 0.5;
          const baseSlope = Math.sqrt(gx * gx + gy * gy);
          const h01 = clamp(baseHeight[idx] / relief, 0, 1);
          const heightFactor = DEFAULTS.heightFactorLow + DEFAULTS.heightFactorSpan * h01;
          const slopeNorm = clamp(baseSlope / state.slopeRef, 0, 1);
          const slopeFactor = DEFAULTS.slopeFactorLow
            + DEFAULTS.slopeFactorSpan * slopeNorm;
          const biome = biomeIndex[idx];
          let fineProfile;
          let midProfile;
          let ridgeProfile;
          if (state.chunkMode && biomeGrid) {
            const bwx = worldX / mpp * (biomeRes / res);
            const bwy = worldY / mpp * (biomeRes / res);
            const blended = blendBiomeProfile(biomeGrid, biomeRes, bwx, bwy);
            fineProfile = multiscale ? blended.fine * blended.msFine : blended.fine;
            midProfile = blended.mid;
            ridgeProfile = blended.ridge;
          } else {
            const biomeFactor = biome >= 0 && biome < BIOME_FACTORS.length
              ? BIOME_FACTORS[biome] : 1;
            const profile = biome >= 0 && biome < BIOME_NOISE.length
              ? BIOME_NOISE[biome] : null;
            fineProfile = profile
              ? (multiscale ? profile.fine * profile.msFine : profile.fine)
              : biomeFactor;
            midProfile = profile ? profile.mid : 0;
            ridgeProfile = profile ? profile.ridge : 0;
          }
          const coastFade = clamp(baseHeight[idx] / state.coastFadeMeters, 0, 1);
          let detail = microNoiseDetail(state, worldX, worldY, heightFactor,
            slopeFactor, slopeNorm, coastFade, fineProfile, midProfile, ridgeProfile);
          if (detail > detailCap) detail = detailCap;
          else if (detail < -detailCap) detail = -detailCap;
          height[idx] = baseHeight[idx] + detail;
          landSamples++;
          detailSum2 += detail * detail;
          const detailAbs = Math.abs(detail);
          if (detailAbs > detailMax) detailMax = detailAbs;
          if (height[idx] < heightMin) heightMin = height[idx];
          if (height[idx] > heightMax) heightMax = height[idx];
        }
      }
    }

    if (cutoffActive && !structureActive) {
      const cutoffField = new Float32Array(total);
      cutoffField.set(height);
      const cutoffOut = applyCutoffSmoothing(cutoffField, water, null, baseHeight,
        size, spacing, state.terrainCutoffM, state.seaLevelMeters, detailCap);
      for (let i = 0; i < total; i++) {
        if (!water[i]) height[i] = cutoffOut[i];
      }
    }

    for (let y = 0; y < size; y++) {
      const row = y * size;
      for (let x = 0; x < size; x++) {
        const idx = row + x;
        if (water[idx]) {
          height[idx] = baseHeight[idx];
          slope[idx] = 0;
          continue;
        }
        const xL = x > 0 ? idx - 1 : idx;
        const xR = x + 1 < size ? idx + 1 : idx;
        const yU = y > 0 ? row - size + x : idx;
        const yD = y + 1 < size ? row + size + x : idx;
        const dzdx = (height[xR] - height[xL]) * 0.5;
        const dzdy = (height[yD] - height[yU]) * 0.5;
        const value = Math.sqrt(dzdx * dzdx + dzdy * dzdy);
        slope[idx] = value;
        let bin = 0;
        while (bin < SLOPE_HIST_EDGES.length && value >= SLOPE_HIST_EDGES[bin]) bin++;
        slopeHistogram[bin]++;
        if (value >= CLIFF_SLOPE_THRESHOLD) cliffCount++;
        else if (value >= CLIFF_SLOPE_THRESHOLD * 0.6) steepCount++;
      }
    }

    const surfaceDetail = measureSurfaceDetail(height, water, size);
    const contourMetrics = measureContourMetrics(height, water, size, spacing,
      state.contourInterval > 0 ? state.contourInterval : DEFAULTS.contourInterval);
    const ridgeValleyMetrics = measureRidgeValleyMetrics(height, water, size);
    const directionMetrics = measureDirectionDiversity(height, water, size);
    const shadeFields = buildShadeFields(height, size);

    const rivers = earlyRivers || collectAoiRivers(state, size, half, mpp, spacing, water);
    let riverSinuositySum = 0;
    let riverSinuosityMin = Infinity;
    let riverSinuosityMax = 0;
    let riverSinuosityCount = 0;
    let aoiConflict = {
      crossings: 0,
      sharedNodeCrossings: 0,
      minClearance: state.riverCrossingClearanceM,
      minCorridor: state.riverCrossingClearanceM,
      corridorConflicts: 0,
      measured: 0,
      iterations: 0,
      adjusted: 0,
      widthAdjusted: 0,
      disabled: 0,
      unresolved: false,
    };
    if (state.riverCrossingCheck && rivers.length > 1) {
      if (state.riverProfileCarve && state.riverCrossingGate === 'liang-barsky') {
        aoiConflict = earlyConflict || resolveAoiRiversLiangBarsky(rivers, size,
          state.riverCrossingClearanceM, {
            corridor: true,
            visibleOnly: true,
            nodeExclusion: state.riverCrossingNodeExclusionM,
          });
      } else {
        const physical = state.riverWidthScale > 0;
        aoiConflict = resolveAoiRivers(rivers, size, state.riverCrossingClearanceM, {
          corridor: physical,
          visibleOnly: physical,
          nodeExclusion: state.riverCrossingNodeExclusionM,
        });
      }
    }
    const aoiWaterCoverage = new Float32Array(total);
    const aoiWaterBand = new Uint8Array(total);
    const aoiWaterWet = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      if (!water[i]) continue;
      aoiWaterCoverage[i] = 1;
      aoiWaterBand[i] = 1;
    }
    let aoiWaterBandMinHalf = Infinity;
    let aoiWaterBedHalf = Infinity;
    if (riverSystem && riverSystem.water) {
      const globalWater = riverSystem.water;
      for (let y = 0; y < size; y++) {
        const row = y * size;
        const worldY = worldCenterY + (y + 0.5 - half) * spacing;
        const wy = Math.round((state.cy + (y + 0.5 - half) * spacing / mpp) / qx) * qx;
        const iy = clamp(Math.floor(wy), 0, res - 1);
        for (let x = 0; x < size; x++) {
          const worldX = worldCenterX + (x + 0.5 - half) * spacing;
          const wx = Math.round((state.cx + (x + 0.5 - half) * spacing / mpp) / qx) * qx;
          const ix = clamp(Math.floor(wx), 0, res - 1);
          const idx = row + x;
          const cov = sampleBilinear(globalWater.waterCoverage, res,
            clamp(wx, 0, res - 1), clamp(wy, 0, res - 1));
          const src = iy * res + ix;
          if (cov > aoiWaterCoverage[idx]) aoiWaterCoverage[idx] = cov;
          if (globalWater.waterBand[src] || cov >= 0.5) aoiWaterBand[idx] = 1;
          if (globalWater.waterWet[src]) aoiWaterWet[idx] = 1;
        }
      }
    } else {
      for (let i = 0; i < rivers.length; i++) {
        const river = rivers[i];
        if (!riverWaterActive(river)) continue;
        rasterizeRiverWater(river, size, null, null, 0, aoiWaterCoverage,
          aoiWaterBand, aoiWaterWet);
      }
    }
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      if (!riverWaterActive(river)) continue;
      const half = waterBandHalfFor(river.width);
      if (!(half > 0)) continue;
      if (half < aoiWaterBandMinHalf) aoiWaterBandMinHalf = half;
      const bed = riverWaterCoreRadiusForWidth(river.width);
      if (bed < aoiWaterBedHalf) aoiWaterBedHalf = bed;
    }
    const aoiConfluenceMetrics = !riverSystem
      && confluencePools && confluencePools.length > 0
      ? mergeConfluenceWater(rivers, size, spacing, aoiWaterCoverage, aoiWaterBand,
        null, null, null)
      : emptyConfluenceMetrics();
    const aoiWaterBandMetrics = measureWaterBand(size, aoiWaterBand, aoiWaterCoverage);
    let aoiWaterHiddenCells = 0;
    for (let i = 0; i < total; i++) {
      if (aoiWaterWet[i]) aoiWaterHiddenCells++;
    }
    let visibleRiverLength = 0;
    let visibleRiverCount = 0;
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      const points = river.points;
      let length = 0;
      if (points) {
        let px = points[0];
        let py = points[1];
        for (let k = 1; k < points.length / 2; k++) {
          const qx = points[k * 2];
          const qy = points[k * 2 + 1];
          length += Math.sqrt((qx - px) * (qx - px) + (qy - py) * (qy - py));
          px = qx;
          py = qy;
        }
      } else {
        const dx = river.bx - river.ax;
        const dy = river.by - river.ay;
        length = Math.sqrt(dx * dx + dy * dy);
      }
      const dx = river.bx - river.ax;
      const dy = river.by - river.ay;
      const chord = Math.sqrt(dx * dx + dy * dy);
      river.sinuosity = chord > 1e-9 ? length / chord : 1;
      riverSinuositySum += river.sinuosity;
      riverSinuosityCount++;
      if (river.sinuosity < riverSinuosityMin) riverSinuosityMin = river.sinuosity;
      if (river.sinuosity > riverSinuosityMax) riverSinuosityMax = river.sinuosity;
      if (river.display) {
        visibleRiverCount++;
        visibleRiverLength += length;
      }
    }
    let riverWidthMin = Infinity;
    let riverWidthMax = 0;
    let riverWidthSum = 0;
    let riverWidthCount = 0;
    let riverWidthVisibleSum = 0;
    let riverWidthVisibleCount = 0;
    let riverWidthOrder1Sum = 0;
    let riverWidthOrder1Count = 0;
    let riverWidthOrder2Sum = 0;
    let riverWidthOrder2Count = 0;
    let riverWidthOrder3Sum = 0;
    let riverWidthOrder3Count = 0;
    let riverWidthMainSum = 0;
    let riverWidthMainCount = 0;
    for (let i = 0; i < rivers.length; i++) {
      const river = rivers[i];
      const width = river.width;
      riverWidthSum += width;
      riverWidthCount++;
      if (width < riverWidthMin) riverWidthMin = width;
      if (width > riverWidthMax) riverWidthMax = width;
      if (river.display) {
        riverWidthVisibleSum += width;
        riverWidthVisibleCount++;
      }
      if (river.order <= 1) {
        riverWidthOrder1Sum += width;
        riverWidthOrder1Count++;
      } else if (river.order === 2) {
        riverWidthOrder2Sum += width;
        riverWidthOrder2Count++;
      } else if (river.order <= 4) {
        riverWidthOrder3Sum += width;
        riverWidthOrder3Count++;
      } else {
        riverWidthMainSum += width;
        riverWidthMainCount++;
      }
    }
    const riverWidthStats = {
      minM: riverWidthCount > 0 ? riverWidthMin : 0,
      maxM: riverWidthCount > 0 ? riverWidthMax : 0,
      meanM: riverWidthCount > 0 ? riverWidthSum / riverWidthCount : 0,
      visibleMeanM: riverWidthVisibleCount > 0
        ? riverWidthVisibleSum / riverWidthVisibleCount : 0,
      order1MeanM: riverWidthOrder1Count > 0
        ? riverWidthOrder1Sum / riverWidthOrder1Count : 0,
      order1Count: riverWidthOrder1Count,
      order2MeanM: riverWidthOrder2Count > 0
        ? riverWidthOrder2Sum / riverWidthOrder2Count : 0,
      order2Count: riverWidthOrder2Count,
      order3MeanM: riverWidthOrder3Count > 0
        ? riverWidthOrder3Sum / riverWidthOrder3Count : 0,
      order3Count: riverWidthOrder3Count,
      mainMeanM: riverWidthMainCount > 0
        ? riverWidthMainSum / riverWidthMainCount : 0,
      mainCount: riverWidthMainCount,
    };
    const incision = measureRiverIncision(height, water, size, rivers,
      state.riverMainVolume);
    const profileMetrics = measureRiverProfileMetrics(height, water, baseHeight, size,
      rivers, spacing);
    const carveMetrics = measureRiverCarveMetrics(height, water, baseHeight, size,
      rivers, spacing, state.riverCarveZoneFactor, profileCarveMask);
    const visibleFinalCrossings = state.riverProfileCarve
      && state.riverCrossingGate === 'liang-barsky'
      ? evaluateAoiRiversLiangBarsky(rivers, size, state.riverCrossingClearanceM, {
        corridor: true,
        visibleOnly: true,
        nodeExclusion: state.riverCrossingNodeExclusionM,
      })
      : null;

    const lakes = [];
    for (let id = 0; id < lakeCount; id++) {
      if (lakeAoiArea[id] <= 0) continue;
      const lake = lakeMeta[id];
      lakes.push({
        id: id,
        area: lake.area,
        level: lake.level,
        spill: lake.spill,
        maxDepth: lake.maxDepth,
        aoiArea: lakeAoiArea[id],
      });
    }

    const chunks = buildChunkInfo(state);
    const chunkRaster = buildChunkRaster(state);
    let centerBiome = -1;
    if (chunks) {
      const cell = chunks.cells[chunks.centerIndex];
      const counts = new Int32Array(BIOME_NAMES.length);
      for (let y = cell.y0; y <= cell.y1; y++) {
        const row = y * size;
        for (let x = cell.x0; x <= cell.x1; x++) {
          const biome = biomeIndex[row + x];
          if (biome >= 0 && biome < counts.length) counts[biome]++;
        }
      }
      let best = -1;
      for (let i = 0; i < counts.length; i++) {
        if (counts[i] > best) {
          best = counts[i];
          if (best > 0) centerBiome = i;
        }
      }
      chunks.centerBiome = centerBiome;
      chunks.centerBiomeName = centerBiome >= 0 ? state.biomeNames[centerBiome] : '';
      chunks.centerBiomeCounts = Array.from(counts);
    }
    const contours = state.contours && state.contourInterval > 0
      ? buildContours(height, water, size, state.contourInterval, state.contourMaxLevels)
      : null;

    const structureFbmRms = landSamples > 0
      ? Math.sqrt(structureFbmSum2 / landSamples) : 0;
    const structureRidgeRms = landSamples > 0
      ? Math.sqrt(structureRidgeSum2 / landSamples) : 0;
    const structureValleyRms = landSamples > 0
      ? Math.sqrt(structureValleySum2 / landSamples) : 0;
    const structureBillowRms = landSamples > 0
      ? Math.sqrt(structureBillowSum2 / landSamples) : 0;
    const structureTermSum = structureFbmRms + structureRidgeRms
      + structureValleyRms + structureBillowRms;

    const params = {
      seed: state.seed,
      size: size,
      cx: state.cx,
      cy: state.cy,
      worldMeters: state.worldMeters,
      metersPerWorldPixel: mpp,
      sampleSpacingM: state.sampleSpacingM,
      chunkMetersActual: state.chunkMode ? mpp : null,
      chunkWindowMetersActual: state.chunkMode ? mpp * state.chunkSpan : null,
      chunkTiling: state.chunkMode ? 'base-pixel-lattice' : 'aoi-meters',
      terrainRes: res,
      terrainHash: terrain.hash || null,
      climateHash: state.climateHash,
      reliefMeters: relief,
      seaLevelMeters: state.seaLevelMeters,
      microreliefMeters: state.microreliefMeters,
      amplitudeCapFactor: state.amplitudeCapFactor,
      noiseOctaves: state.noiseOctaves,
      noiseBaseWavelengthM: state.noiseBaseWavelengthM,
      noiseLacunarity: state.noiseLacunarity,
      noisePersistence: state.noisePersistence,
      biomeFactors: BIOME_FACTORS.slice(),
      coastFadeMeters: state.coastFadeMeters,
      slopeRef: state.slopeRef,
      interpolation: state.chunkMode ? 'bilinear' : 'bicubic',
      waterMask: 'nearest-mask-plus-lake-grid',
      seamMode: 'global-world-coordinates',
      sampleQuantizationPx: qx,
      noiseQuantizationM: qn,
      multiscale: state.multiscale,
      noiseStrength: state.noiseStrength,
      midWavelengthM: state.midWavelengthM,
      ridgeWavelengthM: state.ridgeWavelengthM,
      midOctaves: state.midOctaves,
      ridgeOctaves: state.ridgeOctaves,
      multiscaleCapFactor: state.multiscaleCapFactor,
      detailCapMeters: detailCap,
      structure: state.structure,
      structureActive: structureActive,
      structureStrength: state.structureStrength,
      structureAmplitudeM: state.structureAmplitudeM,
      structureWavelengthM: state.structureWavelengthM,
      structureRidgeWavelengthM: state.structureRidgeWavelengthM,
      structureValleyWavelengthM: state.structureValleyWavelengthM,
      structureWarpWavelengthM: state.structureWarpWavelengthM,
      structureWarpAmplitudeM: state.structureWarpAmplitudeM,
      structureWarpStrength: state.structureWarpStrength,
      structureFbmStrength: state.structureFbmStrength,
      structureRidgeStrength: state.structureRidgeStrength,
      structureValleyStrength: state.structureValleyStrength,
      structureBillowStrength: state.structureBillowStrength,
      structureRidgeSlopeLow: state.structureRidgeSlopeLow,
      structureRidgeSlopeSpan: state.structureRidgeSlopeSpan,
      structureOctaves: state.structureOctaves,
      structureLacunarity: state.structureLacunarity,
      structurePersistence: state.structurePersistence,
      structureHeightLow: state.structureHeightLow,
      structureHeightSpan: state.structureHeightSpan,
      structureSlopeLow: state.structureSlopeLow,
      structureSlopeSpan: state.structureSlopeSpan,
      structureCapMeters: structureCap,
      erosionStrength: state.erosionStrength,
      erosionIterations: state.erosionIterations,
      erosionDiffusion: state.erosionDiffusion,
      erosionActive: erosionActive,
      erosionHalo: state.erosionHalo,
      erosionHardness: state.erosionHardness,
      erosionHardnessActive: hardnessActive,
      erosionHardnessScaleM: state.erosionHardnessScaleM,
      sedimentCapacityM: state.sedimentCapacityM,
      sedimentActive: sedimentActive,
      talusStrength: state.talusStrength,
      talusActive: talusActive,
      talusSlopeThreshold: state.talusSlopeThreshold,
      depositionStrength: state.depositionStrength,
      depositionActive: depositionActive,
      smoothStrength: state.smoothStrength,
      smoothRadius: state.smoothRadius,
      smoothActive: smoothActive,
      valleyBlendStrength: state.valleyBlendStrength,
      valleyBlendActive: valleyBlendActive,
      terrainCutoffM: state.terrainCutoffM,
      cutoffActive: cutoffActive,
      cutoffSlopeFullDeg: 25,
      cutoffSlopeHalfDeg: 35,
      noiseOctavesEff: state.noiseOctavesEff,
      structureRidgeOctavesEff: state.structureRidgeOctavesEff,
      structureFineActive: state.structureFineActive,
      riverWidthScale: state.riverWidthScale,
      riverWidthPhysical: riverWidthActive,
      riverWidthExponent: state.riverWidthExponent,
      riverWidthMaxM: riverWidthLimit,
      cliffSlopeThreshold: CLIFF_SLOPE_THRESHOLD,
      riverDensityMinOrder: state.riverDensityMinOrder,
      riverDensityScoreMin: state.riverDensityScoreMin,
      riverCrossingCheck: state.riverCrossingCheck,
      riverCrossingClearanceM: state.riverCrossingClearanceM,
      riverCrossingActive: state.riverCrossingCheck && aoiConflict.measured > 0,
      riverCrossingCorridor: state.riverCrossingCheck && state.riverWidthScale > 0,
      riverCrossingVisibleOnly: state.riverCrossingCheck && state.riverWidthScale > 0,
      riverCrossingGate: state.riverCrossingGate,
      riverCrossingNodeExclusionM: state.riverCrossingNodeExclusionM,
      riverProfileCarve: state.riverProfileCarve,
      riverCarveZoneFactor: state.riverCarveZoneFactor,
      riverCarveCoreMinM: state.riverCarveCoreMinM,
      riverCarveCoreMaxM: state.riverCarveCoreMaxM,
      riverProfileMinDropM: state.riverProfileMinDropM,
      riverDepthScale: state.riverDepthScale,
      riverMainVolume: state.riverMainVolume,
      riverDepthMaxM: state.riverDepthMaxM,
      riverIncisionActive: incisionActive,
      streamPowerM: STREAM_M,
      streamPowerN: STREAM_N,
      streamPowerK: STREAM_K,
      streamMaxCutM: STREAM_MAX_CUT_M,
      streamMaxTotalM: STREAM_MAX_TOTAL_M,
      detailPad: pad,
      biomeNoise: BIOME_NOISE.map(function (entry) {
        return { fine: entry.fine, mid: entry.mid, ridge: entry.ridge, msFine: entry.msFine };
      }),
      biomeStructure: BIOME_STRUCTURE.map(function (entry) {
        return { wave: entry.wave, ridge: entry.ridge, valley: entry.valley };
      }),
      chunkMode: state.chunkMode,
      chunkGrid: chunkRaster ? {
        samples: chunkRaster.samples,
        meters: chunkRaster.meters,
        metersActual: chunkRaster.metersActual,
        pitchSamples: chunkRaster.pitchSamples,
        countX: chunkRaster.countX,
        countY: chunkRaster.countY,
      } : null,
      chunk: state.chunkMode ? {
        x: state.chunkX,
        y: state.chunkY,
        span: state.chunkSpan,
        samples: CHUNK_DEFAULTS.samples,
        meters: CHUNK_DEFAULTS.meters,
        metersActual: mpp,
        sampleSpacingM: state.sampleSpacingM,
        windowMetersActual: mpp * state.chunkSpan,
      } : null,
      contours: state.contours && state.contourInterval > 0,
      contourInterval: state.contourInterval,
      contourMaxLevels: state.contourMaxLevels,
    };

    const extras = state.chunkMode || state.multiscale || state.structure
      || state.terrainCutoffM > 0 || state.riverWidthScale > 0 ? {
      tag: state.chunkMode ? 'chunk' : (state.structure ? 'structure' : 'multiscale'),
      chunkX: state.chunkX || 0,
      chunkY: state.chunkY || 0,
      chunkSpan: state.chunkMode ? state.chunkSpan : 0,
      multiscale: state.multiscale,
      noiseStrength: state.noiseStrength,
      structure: state.structure,
      structureStrength: state.structureStrength,
      structureAmplitudeM: state.structureAmplitudeM,
      structureWavelengthM: state.structureWavelengthM,
      structureRidgeWavelengthM: state.structureRidgeWavelengthM,
      structureValleyWavelengthM: state.structureValleyWavelengthM,
      structureWarpWavelengthM: state.structureWarpWavelengthM,
      structureWarpAmplitudeM: state.structureWarpAmplitudeM,
      structureWarpStrength: state.structureWarpStrength,
      structureFbmStrength: state.structureFbmStrength,
      structureRidgeStrength: state.structureRidgeStrength,
      structureValleyStrength: state.structureValleyStrength,
      structureBillowStrength: state.structureBillowStrength,
      structureRidgeSlopeLow: state.structureRidgeSlopeLow,
      structureRidgeSlopeSpan: state.structureRidgeSlopeSpan,
      erosionStrength: state.erosionStrength,
      erosionIterations: state.erosionIterations,
      erosionDiffusion: state.erosionDiffusion,
      erosionHardness: state.erosionHardness,
      erosionHardnessScaleM: state.erosionHardnessScaleM,
      sedimentCapacityM: state.sedimentCapacityM,
      talusStrength: state.talusStrength,
      talusSlopeThreshold: state.talusSlopeThreshold,
      depositionStrength: state.depositionStrength,
      smoothStrength: state.smoothStrength,
      smoothRadius: state.smoothRadius,
      valleyBlendStrength: state.valleyBlendStrength,
      riverDensityMinOrder: state.riverDensityMinOrder,
      riverDensityScoreMin: state.riverDensityScoreMin,
      riverCrossingCheck: state.riverCrossingCheck,
      riverCrossingClearanceM: state.riverCrossingClearanceM,
      riverCrossingGate: state.riverCrossingGate,
      riverCrossingNodeExclusionM: state.riverCrossingNodeExclusionM,
      riverProfileCarve: state.riverProfileCarve,
      riverCarveZoneFactor: state.riverCarveZoneFactor,
      riverCarveCoreMinM: state.riverCarveCoreMinM,
      riverCarveCoreMaxM: state.riverCarveCoreMaxM,
      riverProfileMinDropM: state.riverProfileMinDropM,
      riverDepthScale: state.riverDepthScale,
      riverMainVolume: state.riverMainVolume,
      riverDepthMaxM: state.riverDepthMaxM,
      terrainCutoffM: state.terrainCutoffM,
      riverWidthScale: state.riverWidthScale,
      riverWidthExponent: state.riverWidthExponent,
    } : null;
    const hash = buildHash(state, height, water, baseHeight, rivers, lakes, extras);
    return {
      height: height,
      water: water,
      waterBand: aoiWaterBand,
      waterCoverage: aoiWaterCoverage,
      waterWet: aoiWaterWet,
      slope: slope,
      sediment: sediment,
      shadeHeight: shadeFields.height,
      shadeBase: shadeFields.base,
      rivers: rivers,
      lakes: lakes,
      contours: contours,
      chunks: chunks,
      chunkRaster: chunkRaster,
      biome: biomeIndex,
      Biome: biomeIndex,
      biomeNames: state.biomeNames,
      cx: state.cx,
      cy: state.cy,
      size: size,
      params: params,
      hash: hash,
      buildMs: nowMs() - t0,
      baseHeight: baseHeight,
      metrics: {
        waterShare: total > 0 ? waterCount / total : 0,
        waterBandCells: aoiWaterBandMetrics.cells,
        waterBandShare: total > 0 ? aoiWaterBandMetrics.cells / total : 0,
        waterCoverageSum: aoiWaterBandMetrics.coverageSum,
        waterCoverageMean: aoiWaterBandMetrics.cells > 0
          ? aoiWaterBandMetrics.coverageSum / aoiWaterBandMetrics.cells : 0,
        waterBandIsolatedCells: aoiWaterBandMetrics.isolated,
        waterBandThinCells: aoiWaterBandMetrics.thin,
        waterBandNarrowCells: aoiWaterBandMetrics.narrow,
        waterBandComponents: aoiWaterBandMetrics.components,
        waterBandLargestShare: aoiWaterBandMetrics.largestShare,
        waterBandMinWidthPx: isFinite(aoiWaterBandMinHalf) ? aoiWaterBandMinHalf * 2 : 0,
        waterBedHalfWidthPx: isFinite(aoiWaterBedHalf) ? aoiWaterBedHalf : 0,
        waterBedMarginPx: isFinite(aoiWaterBandMinHalf) && isFinite(aoiWaterBedHalf)
          ? aoiWaterBedHalf - aoiWaterBandMinHalf : 0,
        waterHiddenStreamCells: aoiWaterHiddenCells,
        waterBandThreshold: RIVER_WATER_COVERAGE_THRESHOLD,
        waterBandMinBachM: RIVER_WATER_MIN_BACH_M,
        confluenceZones: aoiConfluenceMetrics.zones,
        confluenceMergedCells: aoiConfluenceMetrics.mergedCells,
        confluenceAddedCells: aoiConfluenceMetrics.addedCells,
        confluencePoolCells: aoiConfluenceMetrics.poolCells,
        confluenceGapMaxPx: aoiConfluenceMetrics.gapMaxPx,
        confluenceMergedShare: aoiConfluenceMetrics.mergedShare,
        confluenceWaterLevelDiffM: aoiConfluenceMetrics.waterLevelDiffM,
        confluencePoolRadiusMaxM: confluencePools && confluencePools.length > 0
          ? confluencePools.reduce(function (a, b) {
            return a.radiusM > b.radiusM ? a : b;
          }).radiusM : 0,
        baseMin: isFinite(baseMinMax.min) ? baseMinMax.min : 0,
        baseMax: isFinite(baseMinMax.max) ? baseMinMax.max : 0,
        baseRange: isFinite(baseMinMax.min) ? baseMinMax.max - baseMinMax.min : 0,
        riverCount: rivers.length,
        lakeCount: lakes.length,
        landSamples: landSamples,
        detailMax: detailMax,
        detailRms: landSamples > 0 ? Math.sqrt(detailSum2 / landSamples) : 0,
        roughnessM: landSamples > 0 ? Math.sqrt(detailSum2 / landSamples) : 0,
        structureRms: landSamples > 0 ? Math.sqrt(structureSum2 / landSamples) : 0,
        structureMax: structureMax,
        structureCap: structureCap,
        structureActive: structureActive,
        structureFbmRms: structureFbmRms,
        structureRidgeRms: structureRidgeRms,
        structureValleyRms: structureValleyRms,
        structureBillowRms: structureBillowRms,
        structureFbmShare: structureTermSum > 0 ? structureFbmRms / structureTermSum : 0,
        structureRidgeShare: structureTermSum > 0 ? structureRidgeRms / structureTermSum : 0,
        structureValleyShare: structureTermSum > 0
          ? structureValleyRms / structureTermSum : 0,
        structureBillowShare: structureTermSum > 0
          ? structureBillowRms / structureTermSum : 0,
        ridgeShare: ridgeValleyMetrics.ridgeShare,
        valleyShare: ridgeValleyMetrics.valleyShare,
        ridgeValleyRatio: ridgeValleyMetrics.ridgeValleyRatio,
        ridgeValleySamples: ridgeValleyMetrics.sampleCount,
        directionEntropy: directionMetrics.directionEntropy,
        directionPeakShare: directionMetrics.directionPeakShare,
        incisionMaxM: incision.incisionMaxM,
        incisionMeanM: incision.incisionMeanM,
        incisionMainM: incision.incisionMainM,
        incisionMainMaxM: incision.incisionMainMaxM,
        incisionBrookM: incision.incisionBrookM,
        incisionBrookMaxM: incision.incisionBrookMaxM,
        incisionMainCount: incision.incisionMainCount,
        incisionBrookCount: incision.incisionBrookCount,
        incisionSections: incision.incisionSections,
        incisionOrder1M: incision.incisionOrder1M,
        incisionOrder1MaxM: incision.incisionOrder1MaxM,
        incisionOrder1Count: incision.incisionOrder1Count,
        incisionActiveM: incision.incisionActiveM,
        incisionActiveMaxM: incision.incisionActiveMaxM,
        incisionActiveCount: incision.incisionActiveCount,
        hardnessMean: hardnessCount > 0 ? hardnessSum / hardnessCount : 0,
        hardnessMin: hardnessCount > 0 ? hardnessMin : 0,
        hardnessMax: hardnessCount > 0 ? hardnessMax : 0,
        hardnessActive: hardnessActive,
        sedimentMaxM: sedimentMax,
        sedimentMeanM: sedimentCells > 0 ? sedimentSum / sedimentCells : 0,
        sedimentVolumeM3: sedimentSum * spacing * spacing,
        sedimentCells: sedimentCells,
        depositedMassM3: depositedMass * spacing * spacing,
        sedimentActive: sedimentActive,
        talusActive: talusActive,
        depositionActive: depositionActive,
        smoothActive: smoothActive,
        smoothStrength: state.smoothStrength,
        smoothRadius: state.smoothRadius,
        valleyBlendActive: valleyBlendActive,
        valleyBlendStrength: state.valleyBlendStrength,
        highFreqRms: surfaceDetail.highFreqRms,
        holeCount: surfaceDetail.holeCount,
        holeShare: surfaceDetail.holeShare,
        contourSamples: contourMetrics.contourSamples,
        contourCurvatureMean: contourMetrics.contourCurvatureMean,
        contourCurvatureMax: contourMetrics.contourCurvatureMax,
        contourRadiusMeanM: contourMetrics.contourRadiusMeanM,
        contourStraightShare50: contourMetrics.contourStraightShare50,
        contourStraightShare150: contourMetrics.contourStraightShare150,
        contourTurnDegPer50m: contourMetrics.contourTurnDegPer50m,
        contourReversalsPer100m: contourMetrics.contourReversalsPer100m,
        terrainCutoffM: state.terrainCutoffM,
        cutoffActive: cutoffActive,
        riverWidthScale: state.riverWidthScale,
        riverWidthPhysical: riverWidthActive,
        riverWidthMinM: riverWidthStats.minM,
        riverWidthMaxM: riverWidthStats.maxM,
        riverWidthMeanM: riverWidthStats.meanM,
        riverWidthVisibleMeanM: riverWidthStats.visibleMeanM,
        riverWidthOrder1MeanM: riverWidthStats.order1MeanM,
        riverWidthOrder1Count: riverWidthStats.order1Count,
        riverWidthOrder2MeanM: riverWidthStats.order2MeanM,
        riverWidthOrder2Count: riverWidthStats.order2Count,
        riverWidthOrder3MeanM: riverWidthStats.order3MeanM,
        riverWidthOrder3Count: riverWidthStats.order3Count,
        riverWidthMainMeanM: riverWidthStats.mainMeanM,
        riverWidthMainCount: riverWidthStats.mainCount,
        valleyEdgeSlopeMean: valleyEdgeMetric.mean,
        valleyEdgeSlopeMax: valleyEdgeMetric.max,
        valleyEdgeCount: valleyEdgeMetric.count,
        riverCrossingCheck: state.riverCrossingCheck,
        cliffSlopeThreshold: CLIFF_SLOPE_THRESHOLD,
        cliffShare: landSamples > 0 ? cliffCount / landSamples : 0,
        steepShare: landSamples > 0 ? steepCount / landSamples : 0,
        slopeHistogram: Array.from(slopeHistogram),
        slopeHistogramEdges: SLOPE_HIST_EDGES.slice(),
        visibleRiverCount: visibleRiverCount,
        visibleRiverLengthM: visibleRiverLength * spacing,
        visibleRiverDensity: size > 0
          ? visibleRiverLength * spacing / (size * size) * 1000 : 0,
        visibleRiverShare: rivers.length > 0 ? visibleRiverCount / rivers.length : 0,
        aoiRiverCrossings: aoiConflict.crossings,
        aoiRiverSharedNodeCrossings: aoiConflict.sharedNodeCrossings || 0,
        aoiRiverMinClearanceM: aoiConflict.minClearance,
        aoiRiverCorridorConflicts: aoiConflict.corridorConflicts,
        aoiRiverCorridorClearanceM: aoiConflict.minCorridor,
        aoiRiverConflictPairs: aoiConflict.measured,
        aoiRiverConflictIterations: aoiConflict.iterations,
        aoiRiverAdjustedCount: aoiConflict.adjusted,
        aoiRiverWidthAdjustedCount: aoiConflict.widthAdjusted,
        aoiRiverDisabledCount: aoiConflict.disabled || 0,
        aoiRiverUnresolved: aoiConflict.unresolved ? 1 : 0,
        aoiRiverFinalCrossings: visibleFinalCrossings ? visibleFinalCrossings.crossings : 0,
        aoiRiverFinalSharedNodeCrossings: visibleFinalCrossings
          ? visibleFinalCrossings.sharedNodeCrossings : 0,
        aoiRiverFinalCorridorConflicts: visibleFinalCrossings
          ? visibleFinalCrossings.corridorConflicts : 0,
        aoiRiverFinalMinCorridorM: visibleFinalCrossings
          ? visibleFinalCrossings.minCorridor : state.riverCrossingClearanceM,
        riverProfileUpwardSegments: profileMetrics.upwardSegments,
        riverProfileSections: profileMetrics.sections,
        riverProfileMaxRiseM: profileMetrics.maxRiseM,
        riverProfileBedUpwardSegments: profileMetrics.bedUpwardSegments,
        riverProfileBedSections: profileMetrics.bedSections,
        riverProfileBedMaxRiseM: profileMetrics.bedMaxRiseM,
        riverCoreCutMeanM: profileMetrics.coreCutMeanM,
        riverCoreCutMaxM: profileMetrics.coreCutMaxM,
        riverCoreFillMaxM: profileMetrics.coreFillMaxM,
        riverWaterSectionCount: profileMetrics.waterSectionCount,
        riverWaterSectionVarianceMaxM: profileMetrics.waterSectionVarianceMaxM,
        riverWaterBlendStepMaxM: profileMetrics.waterBlendStepMaxM,
        riverWaterDepthMeanM: profileMetrics.waterDepthMeanM,
        riverWaterDepthMaxM: profileMetrics.waterDepthMaxM,
        riverCarveSections: carveMetrics.sections,
        riverCarveVNotchShare: carveMetrics.vNotchShare,
        riverCarveDepthMeanM: carveMetrics.depthMeanM,
        riverCarveDepthMaxM: carveMetrics.depthMaxM,
        riverCarveHalfWidthMeanM: carveMetrics.halfWidthMeanM,
        riverCarveFalloffMeanM: carveMetrics.falloffMeanM,
        riverCarveFalloffMinM: carveMetrics.falloffMinM,
        riverCarveBroadCount: carveMetrics.broadCount,
        riverCarveCoreDepthMeanM: carveMetrics.coreDepthMeanM,
        riverCarveCoreDepthMaxM: carveMetrics.coreDepthMaxM,
        invisibleRiverSections: carveMetrics.invisibleSections,
        invisibleRiverMaxCutM: carveMetrics.invisibleMaxCutM,
        invisibleRiverBroadCount: carveMetrics.invisibleBroadCount,
        riverDensityMinOrder: state.riverDensityMinOrder,
        riverDensityScoreMin: state.riverDensityScoreMin,
        riverSinuosityMean: riverSinuosityCount > 0
          ? riverSinuositySum / riverSinuosityCount : 1,
        riverSinuosityMin: riverSinuosityCount > 0 ? riverSinuosityMin : 1,
        riverSinuosityMax: riverSinuosityCount > 0 ? riverSinuosityMax : 1,
        riverSinuosityCount: riverSinuosityCount,
        riverOrderHistogram: terrain.metrics && terrain.metrics.riverOrderHistogram
          ? terrain.metrics.riverOrderHistogram.slice() : null,
        riverOrderMax: terrain.metrics ? terrain.metrics.riverOrderMax : 0,
        riverDisplayEdges: terrain.metrics ? terrain.metrics.riverDisplayEdges : 0,
        riverDisplayShare: terrain.metrics ? terrain.metrics.riverDisplayShare : 0,
        riverDisplayDensity: terrain.metrics ? terrain.metrics.riverDisplayDensity : 0,
        riverAllDensity: terrain.metrics ? terrain.metrics.riverAllDensity : 0,
        riverPerennialDensity: terrain.metrics ? terrain.metrics.riverPerennialDensity : 0,
        riverCrossings: terrain.metrics ? terrain.metrics.riverCrossings : 0,
        riverSplits: terrain.metrics ? terrain.metrics.riverSplits : 0,
        riverMinClearance: terrain.metrics ? terrain.metrics.riverMinClearance : 0,
        riverClearancePx: terrain.metrics ? terrain.metrics.riverClearancePx : 0,
        riverSinuosityConstrainedCount: terrain.metrics
          ? terrain.metrics.riverSinuosityConstrainedCount : 0,
        riverSinuosityNaturalMin: terrain.metrics
          ? terrain.metrics.riverSinuosityNaturalMin : 1,
        riverSinuosityNaturalMax: terrain.metrics
          ? terrain.metrics.riverSinuosityNaturalMax : 1,
        riverConfluenceZones: terrain.metrics
          ? terrain.metrics.riverConfluenceZones : 0,
        riverConfluenceApproachMean: terrain.metrics
          ? terrain.metrics.riverConfluenceApproachMean : 1,
        riverConfluenceApproachMedian: terrain.metrics
          ? terrain.metrics.riverConfluenceApproachMedian : 1,
        riverConfluenceApproachMin: terrain.metrics
          ? terrain.metrics.riverConfluenceApproachMin : 1,
        riverConfluenceApproachBelow108: terrain.metrics
          ? terrain.metrics.riverConfluenceApproachBelow108 : 0,
        riverConfluenceNearMean: terrain.metrics
          ? terrain.metrics.riverConfluenceNearMean : 1,
        riverConfluenceNearMedian: terrain.metrics
          ? terrain.metrics.riverConfluenceNearMedian : 1,
        riverConfluenceNearBelow108: terrain.metrics
          ? terrain.metrics.riverConfluenceNearBelow108 : 0,
        riverConfluenceStraightCount: terrain.metrics
          ? terrain.metrics.riverConfluenceStraightCount : 0,
        riverDepthScale: state.riverDepthScale,
        riverMainVolume: state.riverMainVolume,
        heightMin: isFinite(heightMin) ? heightMin : 0,
        heightMax: isFinite(heightMax) ? heightMax : 0,
        contourSegments: contours ? contours.segmentCount : 0,
        contourLevels: contours ? contours.levels.length : 0,
        contourEffectiveInterval: contours ? contours.effectiveInterval : 0,
        chunkCenterBiome: centerBiome,
        chunkCenterBiomeName: centerBiome >= 0 ? state.biomeNames[centerBiome] : '',
      },
    };
  }

  function chunkSourceSize(windowSamples) {
    const needed = windowSamples + 2 * CHUNK_CLASS_MARGIN + 8;
    if (needed <= 256) return 256;
    if (needed <= 512) return 512;
    return 1024;
  }

  function chunkSourceStart(sourceSize, windowSamples) {
    return Math.floor(sourceSize / 2) - Math.floor(windowSamples / 2);
  }

  function chunkSourceOptions(options, terrain, sourceSize, cx, cy) {
    const opts = options || {};
    const source = {
      terrain: terrain,
      nodes: opts.nodes || terrain.nodes,
      climate: opts.climate || null,
      seed: opts.seed === undefined ? terrain.seed : opts.seed,
      size: sourceSize,
      cx: cx,
      cy: cy,
      multiscale: false,
      contours: false,
      contourInterval: 0,
      structure: opts.structure === undefined ? true : !!opts.structure,
    };
    const keys = [
      'biome', 'biomeRes', 'biomeNames',
      'noiseStrength', 'noiseOctaves', 'noiseBaseWavelengthM',
      'noiseLacunarity', 'noisePersistence',
      'amplitudeCapFactor', 'coastFadeMeters', 'slopeRef',
      'microreliefMeters', 'worldMeters', 'reliefMeters', 'seaLevelMeters',
      'structureStrength', 'structureAmplitudeM', 'structureWavelengthM',
      'structureRidgeWavelengthM', 'structureValleyWavelengthM',
      'structureWarpWavelengthM', 'structureWarpAmplitudeM', 'structureWarpStrength', 'structureOctaves',
      'structureLacunarity', 'structurePersistence', 'structureHeightLow',
      'structureFbmStrength', 'structureRidgeStrength', 'structureValleyStrength',
      'structureBillowStrength', 'structureRidgeSlopeLow', 'structureRidgeSlopeSpan',
      'structureHeightSpan', 'structureSlopeLow', 'structureSlopeSpan',
      'structureCapFactor', 'erosionStrength', 'erosionIterations',
      'erosionDiffusion', 'erosionHalo', 'erosionHardness',
      'erosionHardnessScaleM', 'sedimentCapacityM', 'talusStrength',
      'talusSlopeThreshold', 'depositionStrength', 'smoothStrength',
      'smoothRadius', 'valleyBlendStrength', 'riverDensityMinOrder',
      'riverDensityScoreMin', 'riverCrossingCheck', 'riverCrossingClearanceM',
      'riverCrossingGate', 'riverCrossingNodeExclusionM',
      'riverProfileCarve', 'riverCarveZoneFactor', 'riverCarveCoreMinM',
      'riverCarveCoreMaxM', 'riverProfileMinDropM',
      'riverDepthScale', 'riverMainVolume', 'riverDepthMaxM',
      'midWavelengthM', 'ridgeWavelengthM', 'midOctaves', 'ridgeOctaves',
      'multiscaleCapFactor', 'terrainCutoffM', 'riverWidthScale',
      'riverWidthExponent', 'riverPipeline',
    ];
    for (let i = 0; i < keys.length; i++) {
      if (opts[keys[i]] !== undefined) source[keys[i]] = opts[keys[i]];
    }
    return source;
  }

  function chunkSourceInfo(state) {
    return {
      size: state.size,
      start: chunkSourceStart(state.size, state.windowSamples),
      windowSamples: state.windowSamples,
      span: state.span,
      chunkX: state.chunkX,
      chunkY: state.chunkY,
      mpp: state.metersPerWorldPixel,
      res: state.terrainRes,
    };
  }

  function buildDerivedChunkInfo(info) {
    const samples = CHUNK_DEFAULTS.samples;
    const meters = CHUNK_DEFAULTS.meters;
    const span = info.span;
    const halfSpan = (span - 1) / 2;
    const cells = [];
    const neighbors = [];
    let centerIndex = -1;
    for (let ky = 0; ky < span; ky++) {
      for (let kx = 0; kx < span; kx++) {
        const cx = info.chunkX + (kx - halfSpan) * meters / info.mpp;
        const cy = info.chunkY + (ky - halfSpan) * meters / info.mpp;
        const x0 = kx * samples;
        const y0 = ky * samples;
        const isCenter = kx === halfSpan && ky === halfSpan;
        const inside = cx >= 0 && cy >= 0 && cx < info.res && cy < info.res;
        const cell = {
          cx: cx,
          cy: cy,
          x0: x0,
          y0: y0,
          x1: x0 + samples - 1,
          y1: y0 + samples - 1,
          samples: samples,
          meters: meters,
          metersActual: 1,
          sampleSpacingM: 1,
          center: isCenter,
          inside: inside,
        };
        cells.push(cell);
        if (isCenter) centerIndex = cells.length - 1;
        else {
          neighbors.push({
            cx: cx,
            cy: cy,
            dx: kx - halfSpan,
            dy: ky - halfSpan,
            x0: x0,
            y0: y0,
            inside: inside,
          });
        }
      }
    }
    const boundaries = [];
    for (let k = 1; k < span; k++) boundaries.push(k * samples);
    return {
      cx: info.chunkX,
      cy: info.chunkY,
      size: samples,
      samples: samples,
      meters: meters,
      metersActual: 1,
      sampleSpacingM: 1,
      span: span,
      windowSamples: info.windowSamples,
      windowMeters: info.windowSamples,
      windowMetersActual: info.windowSamples,
      originX: info.chunkX - halfSpan * meters / info.mpp,
      originY: info.chunkY - halfSpan * meters / info.mpp,
      cells: cells,
      neighbors: neighbors,
      centerIndex: centerIndex,
      boundaries: boundaries,
      metersPerChunk: meters,
      derivation: CHUNK_DERIVATION.method,
    };
  }

  function rasterizeRiverWater(river, size, mask, values, value, coverage, band, wet) {
    const width = river.width > 0 ? river.width : RIVER_WIDTH_MIN_M;
    const bandHalf = waterBandHalfFor(width);
    const visible = bandHalf > 0;
    const coreHalf = visible ? bandHalf : Math.max(0.75, width * 0.5);
    const coreHalf2 = coreHalf * coreHalf;
    const reach = bandHalf + RIVER_WATER_AA_PX;
    const reach2 = reach * reach;
    const aaSpan = RIVER_WATER_AA_PX;
    const aaOuter = bandHalf + aaSpan * 0.5;
    function markSegment(ax, ay, bx, by) {
      const pad = coverage ? Math.max(coreHalf, reach) : coreHalf;
      const minX = Math.max(0, Math.floor(Math.min(ax, bx) - pad));
      const maxX = Math.min(size - 1, Math.ceil(Math.max(ax, bx) + pad));
      const minY = Math.max(0, Math.floor(Math.min(ay, by) - pad));
      const maxY = Math.min(size - 1, Math.ceil(Math.max(ay, by) + pad));
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5;
        const row = y * size;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const qx = ax + dx * t - px;
          const qy = ay + dy * t - py;
          const d2 = qx * qx + qy * qy;
          if (d2 <= coreHalf2) {
            const idx = row + x;
            if (!coverage || visible) {
              if (mask) mask[idx] = 1;
              if (values && value > values[idx]) values[idx] = value;
            }
          }
          if (!coverage || !visible) {
            if (wet && !visible && d2 <= coreHalf2) wet[row + x] = 1;
            continue;
          }
          if (d2 > reach2) continue;
          const d = Math.sqrt(d2);
          const covT = clamp((aaOuter - d) / aaSpan, 0, 1);
          const cov = covT * covT * (3 - 2 * covT);
          const idx = row + x;
          if (cov > coverage[idx]) coverage[idx] = cov;
          if (band && cov >= RIVER_WATER_COVERAGE_THRESHOLD) band[idx] = 1;
        }
      }
    }
    const points = river.points;
    if (points && points.length >= 4) {
      for (let k = 0; k + 3 < points.length; k += 2) {
        markSegment(points[k], points[k + 1], points[k + 2], points[k + 3]);
      }
    } else {
      markSegment(river.ax, river.ay, river.bx, river.by);
    }
  }

  function measureWaterBand(size, band, coverage) {
    const total = size * size;
    let cells = 0;
    let coverageSum = 0;
    let isolated = 0;
    let thin = 0;
    let narrow = 0;
    for (let i = 0; i < total; i++) {
      if (!band[i]) continue;
      cells++;
      if (coverage) coverageSum += coverage[i];
      const x = i % size;
      const y = (i - x) / size;
      let neighbors = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = y + oy;
        if (ny < 0 || ny >= size) continue;
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const nx = x + ox;
          if (nx < 0 || nx >= size) continue;
          if (band[ny * size + nx]) neighbors++;
        }
      }
      if (neighbors === 0) isolated++;
      if (neighbors <= 1) thin++;
      if (neighbors <= 2) narrow++;
    }
    const visited = new Uint8Array(total);
    const stack = new Int32Array(total);
    let components = 0;
    let largest = 0;
    for (let start = 0; start < total; start++) {
      if (!band[start] || visited[start]) continue;
      components++;
      let head = 0;
      let tail = 0;
      stack[tail++] = start;
      visited[start] = 1;
      let count = 0;
      while (head < tail) {
        const i = stack[head++];
        count++;
        const x = i % size;
        const y = (i - x) / size;
        for (let oy = -1; oy <= 1; oy++) {
          const ny = y + oy;
          if (ny < 0 || ny >= size) continue;
          for (let ox = -1; ox <= 1; ox++) {
            if (ox === 0 && oy === 0) continue;
            const nx = x + ox;
            if (nx < 0 || nx >= size) continue;
            const j = ny * size + nx;
            if (!band[j] || visited[j]) continue;
            visited[j] = 1;
            stack[tail++] = j;
          }
        }
      }
      if (count > largest) largest = count;
    }
    return {
      cells: cells,
      coverageSum: coverageSum,
      isolated: isolated,
      thin: thin,
      narrow: narrow,
      components: components,
      largestShare: cells > 0 ? largest / cells : 0,
    };
  }

  function chunkWaterFields(size, surfaceWater, water, height, baseHeight, maxDist) {
    const total = size * size;
    const dist = new Uint8Array(total).fill(255);
    const ref = new Float32Array(total);
    const type = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    for (let i = 0; i < total; i++) {
      if (!surfaceWater[i]) continue;
      dist[i] = 0;
      ref[i] = water[i] ? baseHeight[i] : height[i];
      type[i] = water[i] ? 0 : 1;
      queue[tail++] = i;
    }
    while (head < tail) {
      const i = queue[head++];
      const next = dist[i] + 1;
      if (next > maxDist) continue;
      const x = i % size;
      const y = (i - x) / size;
      relax(i - 1, next, i, x > 0);
      relax(i + 1, next, i, x + 1 < size);
      relax(i - size, next, i, y > 0);
      relax(i + size, next, i, y + 1 < size);
    }
    function relax(j, next, from, ok) {
      if (!ok || dist[j] <= next) return;
      dist[j] = next;
      ref[j] = ref[from];
      type[j] = type[from];
      queue[tail++] = j;
    }
    return { dist: dist, ref: ref, type: type };
  }

  function chunkLandDistance(size, surfaceWater, maxDist) {
    const total = size * size;
    const dist = new Uint8Array(total).fill(255);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    for (let i = 0; i < total; i++) {
      if (surfaceWater[i]) continue;
      dist[i] = 0;
      queue[tail++] = i;
    }
    while (head < tail) {
      const i = queue[head++];
      const next = dist[i] + 1;
      if (next > maxDist) continue;
      const x = i % size;
      const y = (i - x) / size;
      relax(i - 1, next, x > 0);
      relax(i + 1, next, x + 1 < size);
      relax(i - size, next, y > 0);
      relax(i + size, next, y + 1 < size);
    }
    function relax(j, next, ok) {
      if (!ok || dist[j] <= next) return;
      dist[j] = next;
      queue[tail++] = j;
    }
    return dist;
  }

  function classifyChunkMaterials(size, height, baseHeight, water, surfaceWater,
    slope, biome, cliffThreshold) {
    const total = size * size;
    const fields = chunkWaterFields(size, surfaceWater, water, height,
      baseHeight, CHUNK_SHORE_DISTANCE);
    const landDist = chunkLandDistance(size, surfaceWater, CHUNK_SHALLOW_DISTANCE);
    const material = new Uint8Array(total);
    const shallow = new Uint8Array(total);
    const counts = new Int32Array(CHUNK_MATERIAL_NAMES.length);
    let shoreCells = 0;
    let shallowCells = 0;
    let biomassSum = 0;
    for (let i = 0; i < total; i++) {
      let id;
      if (surfaceWater[i]) {
        id = 0;
        if (landDist[i] <= CHUNK_SHALLOW_DISTANCE) {
          shallow[i] = 1;
          shallowCells++;
        }
      } else {
        const b = biome[i];
        const s = slope[i];
        const d = fields.dist[i];
        const refH = fields.ref[i];
        const bank = d <= CHUNK_SHORE_DISTANCE
          && height[i] - refH <= (fields.type[i] ? 2.0 : 2.5);
        if (b === 6 || (d <= 2 && s < 0.06 && height[i] - refH < 0.6)) {
          id = 5;
        } else if (bank && s < 0.55) {
          id = 1;
          shoreCells++;
        } else if (s >= cliffThreshold || b === 8 || (b === 7 && s >= 0.35)) {
          id = 6;
        } else if (b === 3 || b === 4) {
          id = s >= 0.65 ? 4 : 3;
        } else if (b === 5 || b === 2) {
          id = s >= 0.55 ? 4 : 2;
        } else if (b === 1) {
          id = s >= 0.5 ? 4 : 2;
        } else if (b === 7) {
          id = s >= 0.2 ? 4 : 2;
        } else {
          id = s >= 0.45 ? 4 : 2;
        }
      }
      material[i] = id;
      counts[id]++;
      biomassSum += CHUNK_MATERIAL_BIOMASS[id];
    }
    return {
      material: material,
      shallow: shallow,
      counts: counts,
      shoreCells: shoreCells,
      shallowCells: shallowCells,
      biomass: total > 0 ? biomassSum / total : 0,
      waterDist: fields.dist,
    };
  }

  function chunkDeriveHash(source, info, height, baseHeight, water, surfaceWater,
    riverWater, material, rivers) {
    let h = HASH_START >>> 0;
    function add(value) {
      h ^= (value >>> 0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    add(CHUNK_DERIVATION.version);
    add(info.sourceSize);
    add(info.start);
    add(info.windowSamples);
    add(info.span);
    add(Math.round(info.chunkX * 1000));
    add(Math.round(info.chunkY * 1000));
    add(Math.round(source.params.metersPerWorldPixel * 1000));
    for (let i = 0; i < height.length; i++) {
      add(Math.round(height[i] * 100));
      add(Math.round(baseHeight[i] * 100));
      add(water[i]);
      add(surfaceWater[i]);
      add(riverWater[i]);
      add(material[i]);
    }
    add(rivers.length);
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function deriveChunkAOI(source, options) {
    const t0 = nowMs();
    const opts = options || {};
    const sourceSize = source.size;
    const span = opts.span;
    const chunkX = opts.chunkX;
    const chunkY = opts.chunkY;
    const windowSamples = span * CHUNK_DEFAULTS.samples;
    const start = chunkSourceStart(sourceSize, windowSamples);
    const total = windowSamples * windowSamples;
    const height = new Float32Array(total);
    const baseHeight = new Float32Array(total);
    const water = new Uint8Array(total);
    const biome = new Int8Array(total).fill(-1);
    const shadeHeight = new Float32Array(total);
    const shadeBase = new Float32Array(total);
    for (let y = 0; y < windowSamples; y++) {
      const srcRow = (start + y) * sourceSize + start;
      const row = y * windowSamples;
      for (let x = 0; x < windowSamples; x++) {
        const idx = row + x;
        const src = srcRow + x;
        height[idx] = source.height[src];
        baseHeight[idx] = source.baseHeight[src];
        water[idx] = source.water[src];
        if (source.biome) biome[idx] = source.biome[src];
        if (source.shadeHeight) shadeHeight[idx] = source.shadeHeight[src];
        if (source.shadeBase) shadeBase[idx] = source.shadeBase[src];
      }
    }
    const classMargin = CHUNK_CLASS_MARGIN;
    const classStart = start - classMargin;
    const classSize = windowSamples + classMargin * 2;
    const classTotal = classSize * classSize;
    const classHeight = new Float32Array(classTotal);
    const classBase = new Float32Array(classTotal);
    const classWater = new Uint8Array(classTotal);
    const classSurface = new Uint8Array(classTotal);
    const classRiver = new Uint8Array(classTotal);
    const classDry = new Uint8Array(classTotal);
    const classCoverage = new Float32Array(classTotal);
    const classBand = new Uint8Array(classTotal);
    const classWet = new Uint8Array(classTotal);
    const classBiome = new Int8Array(classTotal).fill(-1);
    for (let y = 0; y < classSize; y++) {
      const srcRow = (classStart + y) * sourceSize + classStart;
      const row = y * classSize;
      for (let x = 0; x < classSize; x++) {
        const idx = row + x;
        const src = srcRow + x;
        classHeight[idx] = source.height[src];
        classBase[idx] = source.baseHeight[src];
        classWater[idx] = source.water[src];
        classSurface[idx] = source.water[src];
        if (classWater[idx]) {
          classCoverage[idx] = 1;
          classBand[idx] = 1;
        }
        if (source.biome) classBiome[idx] = source.biome[src];
      }
    }
    const rivers = [];
    const classRivers = [];
    const classRiverDepth = new Float32Array(classTotal);
    const sourceRivers = source.rivers || [];
    for (let i = 0; i < sourceRivers.length; i++) {
      const river = sourceRivers[i];
      const active = riverWaterActive(river);
      const margin = (river.width || RIVER_WIDTH_MIN_M) * 0.5 + 2;
      let minX = Math.min(river.ax, river.bx);
      let maxX = Math.max(river.ax, river.bx);
      let minY = Math.min(river.ay, river.by);
      let maxY = Math.max(river.ay, river.by);
      if (river.points && river.points.length >= 4) {
        for (let k = 0; k < river.points.length; k += 2) {
          if (river.points[k] < minX) minX = river.points[k];
          if (river.points[k] > maxX) maxX = river.points[k];
          if (river.points[k + 1] < minY) minY = river.points[k + 1];
          if (river.points[k + 1] > maxY) maxY = river.points[k + 1];
        }
      }
      const classHit = maxX + margin >= classStart
        && minX - margin <= classStart + classSize
        && maxY + margin >= classStart
        && minY - margin <= classStart + classSize;
      if (!classHit) continue;
      const movedClass = Object.assign({}, river);
      movedClass.ax = river.ax - classStart;
      movedClass.ay = river.ay - classStart;
      movedClass.bx = river.bx - classStart;
      movedClass.by = river.by - classStart;
      if (river.points && river.points.length >= 4) {
        const points = new Float32Array(river.points.length);
        for (let k = 0; k < river.points.length; k++) {
          points[k] = river.points[k] - classStart;
        }
        movedClass.points = points;
      } else {
        movedClass.points = null;
      }
      const outputHit = maxX + margin >= start
        && minX - margin <= start + windowSamples
        && maxY + margin >= start
        && minY - margin <= start + windowSamples;
      let outputIndex = -1;
      if (outputHit) {
        const moved = Object.assign({}, river);
        moved.ax = river.ax - start;
        moved.ay = river.ay - start;
        moved.bx = river.bx - start;
        moved.by = river.by - start;
        if (river.points && river.points.length >= 4) {
          const points = new Float32Array(river.points.length);
          for (let k = 0; k < river.points.length; k++) {
            points[k] = river.points[k] - start;
          }
          moved.points = points;
        } else {
          moved.points = null;
        }
        outputIndex = rivers.length;
        rivers.push(moved);
      }
      classRivers.push({ river: movedClass, active: active, outputIndex: outputIndex });
    }
    let chunkConflict = null;
    if (opts.riverCrossingCheck && rivers.length > 1
      && !source.params.riverProfileCarve) {
      if (opts.riverCrossingGate === 'liang-barsky') {
        chunkConflict = resolveAoiRiversLiangBarsky(rivers, windowSamples,
          opts.riverCrossingClearanceM, {
            corridor: true,
            visibleOnly: true,
            nodeExclusion: opts.riverCrossingNodeExclusionM,
          });
      } else {
        const corridor = source.params.riverWidthScale > 0;
        chunkConflict = resolveAoiRivers(rivers, windowSamples,
          opts.riverCrossingClearanceM, {
            corridor: corridor,
            visibleOnly: true,
            checkSharedNodes: true,
            nodeExclusion: opts.riverCrossingNodeExclusionM,
          });
      }
    }
    for (let i = 0; i < classRivers.length; i++) {
      const entry = classRivers[i];
      const movedClass = entry.river;
      if (entry.outputIndex >= 0) {
        const moved = rivers[entry.outputIndex];
        movedClass.ax = moved.ax + classMargin;
        movedClass.ay = moved.ay + classMargin;
        movedClass.bx = moved.bx + classMargin;
        movedClass.by = moved.by + classMargin;
        movedClass.width = moved.width;
        movedClass.display = moved.display;
        if (moved.points) {
          const points = new Float32Array(moved.points.length);
          for (let k = 0; k < moved.points.length; k++) {
            points[k] = moved.points[k] + classMargin;
          }
          movedClass.points = points;
        }
      }
      if (entry.active) {
        const depthValue = movedClass.waterDepth > 0
          ? movedClass.waterDepth : riverWaterDepthForWidth(movedClass.width);
        rasterizeRiverWater(movedClass, classSize, classRiver, classRiverDepth, depthValue,
          classCoverage, classBand, classWet);
      } else {
        rasterizeRiverWater(movedClass, classSize, classDry);
      }
    }
    if (source.params.riverProfileCarve) {
      const classPoolRivers = [];
      for (let i = 0; i < classRivers.length; i++) {
        if (classRivers[i].active) classPoolRivers.push(classRivers[i].river);
      }
      const classPools = collectConfluencePools(classPoolRivers, 1);
      if (classPools.length > 0) {
        stampConfluencePools(classPools, classSize, classCoverage, classBand,
          classRiver, classRiverDepth, classSurface);
      }
    }
    for (let i = 0; i < classTotal; i++) {
      if (classRiver[i]) classSurface[i] = 1;
    }
    const classSlope = new Float32Array(classTotal);
    for (let y = 0; y < classSize; y++) {
      const row = y * classSize;
      for (let x = 0; x < classSize; x++) {
        const idx = row + x;
        if (classSurface[idx]) continue;
        const xL = x > 0 ? idx - 1 : idx;
        const xR = x + 1 < classSize ? idx + 1 : idx;
        const yU = y > 0 ? idx - classSize : idx;
        const yD = y + 1 < classSize ? idx + classSize : idx;
        const dzdx = (classHeight[xR] - classHeight[xL]) * 0.5;
        const dzdy = (classHeight[yD] - classHeight[yU]) * 0.5;
        classSlope[idx] = Math.sqrt(dzdx * dzdx + dzdy * dzdy);
      }
    }
    const classMaterial = classifyChunkMaterials(classSize, classHeight,
      classBase, classWater, classSurface, classSlope, classBiome,
      CLIFF_SLOPE_THRESHOLD);
    const material = new Uint8Array(total);
    const shallow = new Uint8Array(total);
    const surfaceWater = new Uint8Array(total);
    const riverWater = new Uint8Array(total);
    const waterDepth = new Float32Array(total);
    const waterCoverage = new Float32Array(total);
    const waterBand = new Uint8Array(total);
    const waterWet = new Uint8Array(total);
    const slope = new Float32Array(total);
    for (let y = 0; y < windowSamples; y++) {
      const row = y * windowSamples;
      const classRow = (y + classMargin) * classSize + classMargin;
      for (let x = 0; x < windowSamples; x++) {
        const idx = row + x;
        const cidx = classRow + x;
        material[idx] = classMaterial.material[cidx];
        shallow[idx] = classMaterial.shallow[cidx];
        surfaceWater[idx] = classSurface[cidx];
        riverWater[idx] = classRiver[cidx];
        waterDepth[idx] = classRiverDepth[cidx];
        waterCoverage[idx] = classCoverage[cidx];
        waterBand[idx] = classBand[cidx];
        waterWet[idx] = classWet[cidx];
        slope[idx] = classSlope[cidx];
      }
    }
    const chunkConfluenceMetrics = source.params.riverProfileCarve
      ? mergeConfluenceWater(rivers, windowSamples, 1, waterCoverage, waterBand,
        riverWater, waterDepth, water)
      : emptyConfluenceMetrics();
    const waterBandMetrics = measureWaterBand(windowSamples, waterBand, waterCoverage);
    let waterBandMinHalf = Infinity;
    let waterBedHalf = Infinity;
    for (let i = 0; i < rivers.length; i++) {
      const width = rivers[i].width;
      const half = waterBandHalfFor(width);
      if (!(half > 0)) continue;
      if (half < waterBandMinHalf) waterBandMinHalf = half;
      const bed = riverWaterCoreRadiusForWidth(width);
      if (bed < waterBedHalf) waterBedHalf = bed;
    }
    let waterHiddenStreamCells = 0;
    for (let i = 0; i < total; i++) {
      if (waterWet[i]) waterHiddenStreamCells++;
    }
    const flatWaterActive = !!source.params.riverProfileCarve
      && source.params.riverWidthScale > 0;
    if (flatWaterActive) {
      for (let i = 0; i < total; i++) {
        if (riverWater[i] && waterDepth[i] > 0
          && waterDepth[i] <= RIVER_WATER_SHALLOW_DEPTH_M) shallow[i] = 1;
      }
    }
    let dryRiverCells = 0;
    let dryRiverWaterCells = 0;
    let dryRiverMaskCells = 0;
    for (let y = 0; y < windowSamples; y++) {
      const row = y * windowSamples;
      const classRow = (y + classMargin) * classSize + classMargin;
      for (let x = 0; x < windowSamples; x++) {
        const idx = row + x;
        const cidx = classRow + x;
        if (!classDry[cidx] || classRiver[cidx]) continue;
        dryRiverCells++;
        if (!surfaceWater[idx]) continue;
        if (water[idx]) dryRiverMaskCells++;
        else dryRiverWaterCells++;
      }
    }
    const materialFields = {
      material: material,
      shallow: shallow,
      counts: new Int32Array(CHUNK_MATERIAL_NAMES.length),
      shoreCells: 0,
      shallowCells: 0,
      biomass: 0,
    };
    let biomassSum = 0;
    for (let i = 0; i < total; i++) {
      const id = material[i];
      materialFields.counts[id]++;
      biomassSum += CHUNK_MATERIAL_BIOMASS[id];
      if (id === 1) materialFields.shoreCells++;
      if (shallow[i]) materialFields.shallowCells++;
    }
    materialFields.biomass = total > 0 ? biomassSum / total : 0;
    const lakes = [];
    const lakeGrid = opts.terrain && opts.terrain.lakeGrid ? opts.terrain.lakeGrid : null;
    if (source.lakes && source.lakes.length > 0 && lakeGrid) {
      const mpp = source.params.metersPerWorldPixel;
      const spacing = source.params.sampleSpacingM;
      const qx = DEFAULTS.sampleQuantizationPx;
      const res = opts.terrain.res;
      const counts = new Map();
      for (let y = 0; y < windowSamples; y++) {
        for (let x = 0; x < windowSamples; x++) {
          const sx = start + x;
          const sy = start + y;
          const wx = Math.round((source.params.cx
            + (sx + 0.5 - sourceSize / 2) * spacing / mpp) / qx) * qx;
          const wy = Math.round((source.params.cy
            + (sy + 0.5 - sourceSize / 2) * spacing / mpp) / qx) * qx;
          const ix = clamp(Math.floor(wx), 0, res - 1);
          const iy = clamp(Math.floor(wy), 0, res - 1);
          const id = lakeGrid[iy * res + ix];
          if (id < 0) continue;
          counts.set(id, (counts.get(id) || 0) + 1);
        }
      }
      for (let i = 0; i < source.lakes.length; i++) {
        const lake = source.lakes[i];
        const area = counts.get(lake.id) || 0;
        if (area <= 0) continue;
        lakes.push({
          id: lake.id,
          area: lake.area,
          level: lake.level,
          spill: lake.spill,
          maxDepth: lake.maxDepth,
          aoiArea: area,
        });
      }
    }
    const interval = opts.contourInterval > 0 ? opts.contourInterval : 0;
    const contours = opts.contours && interval > 0
      ? buildContours(height, surfaceWater, windowSamples, interval,
        opts.contourMaxLevels) : null;
    const chunks = buildDerivedChunkInfo({
      span: span,
      windowSamples: windowSamples,
      chunkX: chunkX,
      chunkY: chunkY,
      mpp: source.params.metersPerWorldPixel,
      res: opts.terrain.res,
    });
    let centerBiome = -1;
    const cell = chunks.cells[chunks.centerIndex];
    const biomeCounts = new Int32Array(BIOME_NAMES.length);
    for (let y = cell.y0; y <= cell.y1; y++) {
      const row = y * windowSamples;
      for (let x = cell.x0; x <= cell.x1; x++) {
        const value = biome[row + x];
        if (value >= 0 && value < biomeCounts.length) biomeCounts[value]++;
      }
    }
    let best = -1;
    for (let i = 0; i < biomeCounts.length; i++) {
      if (biomeCounts[i] > best) {
        best = biomeCounts[i];
        if (best > 0) centerBiome = i;
      }
    }
    chunks.centerBiome = centerBiome;
    chunks.centerBiomeName = centerBiome >= 0 ? source.biomeNames[centerBiome] : '';
    chunks.centerBiomeCounts = Array.from(biomeCounts);
    let waterCount = 0;
    let waterMaskCount = 0;
    let riverWaterCount = 0;
    let waterDepthSum = 0;
    let waterDepthMax = 0;
    let waterDepthCells = 0;
    let waterLevelSum = 0;
    let waterLevelSum2 = 0;
    let waterStepMax = 0;
    let waterFlatPair = 0;
    let waterPair = 0;
    let baseMin = Infinity;
    let baseMax = -Infinity;
    let heightMin = Infinity;
    let heightMax = -Infinity;
    let detailMax = 0;
    let detailSum2 = 0;
    let landSamples = 0;
    let cliffCount = 0;
    let steepCount = 0;
    let boundaryStepMax = 0;
    let maxAdjacent = 0;
    for (let y = 0; y < windowSamples; y++) {
      const row = y * windowSamples;
      for (let x = 0; x < windowSamples; x++) {
        const idx = row + x;
        if (surfaceWater[idx]) waterCount++;
        if (water[idx]) waterMaskCount++;
        if (riverWater[idx]) {
          riverWaterCount++;
          waterDepthCells++;
          const depthValue = waterDepth[idx];
          waterDepthSum += depthValue;
          if (depthValue > waterDepthMax) waterDepthMax = depthValue;
          const levelValue = height[idx];
          waterLevelSum += levelValue;
          waterLevelSum2 += levelValue * levelValue;
        }
        if (baseHeight[idx] < baseMin) baseMin = baseHeight[idx];
        if (baseHeight[idx] > baseMax) baseMax = baseHeight[idx];
        if (!surfaceWater[idx]) {
          landSamples++;
          const detail = height[idx] - baseHeight[idx];
          const abs = Math.abs(detail);
          detailSum2 += detail * detail;
          if (abs > detailMax) detailMax = abs;
          if (!(height[idx] >= heightMin)) heightMin = height[idx];
          if (!(height[idx] <= heightMax)) heightMax = height[idx];
          if (slope[idx] >= CLIFF_SLOPE_THRESHOLD) cliffCount++;
          else if (slope[idx] >= CLIFF_SLOPE_THRESHOLD * 0.6) steepCount++;
        }
        if (x + 1 < windowSamples) {
          const diff = Math.abs(height[idx + 1] - height[idx]);
          if (diff > maxAdjacent) maxAdjacent = diff;
          if (riverWater[idx] && riverWater[idx + 1]) {
            waterPair++;
            if (diff <= 0.02) waterFlatPair++;
            if (diff > waterStepMax) waterStepMax = diff;
          }
          if (x === CHUNK_DEFAULTS.samples - 1 || x === 2 * CHUNK_DEFAULTS.samples - 1) {
            if (diff > boundaryStepMax) boundaryStepMax = diff;
          }
        }
        if (y + 1 < windowSamples) {
          const diff = Math.abs(height[idx + windowSamples] - height[idx]);
          if (diff > maxAdjacent) maxAdjacent = diff;
          if (riverWater[idx] && riverWater[idx + windowSamples]) {
            waterPair++;
            if (diff <= 0.02) waterFlatPair++;
            if (diff > waterStepMax) waterStepMax = diff;
          }
          if (y === CHUNK_DEFAULTS.samples - 1 || y === 2 * CHUNK_DEFAULTS.samples - 1) {
            if (diff > boundaryStepMax) boundaryStepMax = diff;
          }
        }
      }
    }
    const materialShares = materialFields.counts;
    const materialFractions = new Float32Array(CHUNK_MATERIAL_NAMES.length);
    let materialDominant = 0;
    for (let i = 0; i < materialShares.length; i++) {
      materialFractions[i] = total > 0 ? materialShares[i] / total : 0;
      if (materialShares[i] > materialShares[materialDominant]) materialDominant = i;
    }
    const surfaceDetail = measureSurfaceDetail(height, surfaceWater, windowSamples);
    const shadeFields = source.shadeHeight && source.shadeBase
      ? null : buildShadeFields(height, windowSamples);
    const minLevel = source.params.seaLevelMeters;
    const seaLevel = minLevel;
    let waterFlatFail = 0;
    let waterSlopeFail = 0;
    for (let i = 0; i < total; i++) {
      if (!water[i]) continue;
      if (height[i] !== baseHeight[i]) waterFlatFail++;
      if (slope[i] !== 0) waterSlopeFail++;
    }
    const params = Object.assign({}, source.params, {
      size: windowSamples,
      cx: chunkX + 0.5,
      cy: chunkY + 0.5,
      sampleSpacingM: 1,
      chunkMetersActual: 1,
      chunkWindowMetersActual: windowSamples,
      chunkTiling: 'aoi-1m-window',
      interpolation: 'aoi-inherited',
      seamMode: 'aoi-shared-samples',
      chunkMode: true,
      chunkGrid: null,
      multiscale: false,
      contours: !!contours,
      contourInterval: interval,
      riverCrossingCheck: opts.riverCrossingCheck,
      riverCrossingClearanceM: opts.riverCrossingClearanceM,
      riverCrossingGate: opts.riverCrossingGate,
      riverCrossingNodeExclusionM: opts.riverCrossingNodeExclusionM,
      riverProfileCarve: opts.riverProfileCarve,
      chunk: {
        x: chunkX,
        y: chunkY,
        span: span,
        samples: CHUNK_DEFAULTS.samples,
        meters: CHUNK_DEFAULTS.meters,
        metersActual: 1,
        sampleSpacingM: 1,
        windowMetersActual: windowSamples,
        sourceSize: sourceSize,
      },
      derivation: {
        method: CHUNK_DERIVATION.method,
        version: CHUNK_DERIVATION.version,
        sourceSize: sourceSize,
        sourceHash: source.hash,
        sourceInterpolation: source.params.interpolation,
        windowSamples: windowSamples,
        windowMeters: windowSamples,
        startIndex: start,
        sampleSpacingM: 1,
        materialVersion: 1,
        legacyNoiseHash: opts.noiseStrength,
        legacyMultiscaleHash: opts.multiscale,
      },
    });
    const info = {
      sourceSize: sourceSize,
      start: start,
      windowSamples: windowSamples,
      span: span,
      chunkX: chunkX,
      chunkY: chunkY,
    };
    const extras = {
      tag: 'chunk',
      chunkX: chunkX,
      chunkY: chunkY,
      chunkSpan: span,
      multiscale: opts.multiscale,
      noiseStrength: opts.noiseStrength,
      structure: false,
    };
    const hashState = {
      seed: source.params.seed,
      terrainSeed: normalizeSeed(opts.terrain.seed),
      size: windowSamples,
      cx: chunkX + 0.5,
      cy: chunkY + 0.5,
      microreliefMeters: source.params.microreliefMeters,
      noiseOctaves: source.params.noiseOctaves,
      noiseBaseWavelengthM: source.params.noiseBaseWavelengthM,
      worldMeters: source.params.worldMeters,
      reliefMeters: source.params.reliefMeters,
      terrain: opts.terrain,
      climateHash: source.params.climateHash,
    };
    const hash = buildHash(hashState, height, water, baseHeight, rivers, lakes, extras);
    const deriveHash = chunkDeriveHash(source, info, height, baseHeight, water,
      surfaceWater, riverWater, materialFields.material, rivers);
    const buildMs = nowMs() - t0;
    return {
      height: height,
      baseHeight: baseHeight,
      water: water,
      surfaceWater: surfaceWater,
      riverWater: riverWater,
      waterDepth: waterDepth,
      waterCoverage: waterCoverage,
      waterBand: waterBand,
      waterWet: waterWet,
      shallow: materialFields.shallow,
      slope: slope,
      sediment: null,
      shadeHeight: source.shadeHeight ? shadeHeight : shadeFields.height,
      shadeBase: source.shadeBase ? shadeBase : shadeFields.base,
      rivers: rivers,
      lakes: lakes,
      contours: contours,
      chunks: chunks,
      chunkRaster: null,
      biome: biome,
      Biome: biome,
      biomeNames: source.biomeNames,
      material: materialFields.material,
      materialNames: CHUNK_MATERIAL_NAMES.slice(),
      materialColors: CHUNK_MATERIAL_COLORS.map(function (entry) {
        return entry.slice();
      }),
      materialShares: Array.from(materialShares),
      materialFractions: Array.from(materialFractions),
      materialDominant: materialDominant,
      materialDominantName: CHUNK_MATERIAL_NAMES[materialDominant],
      biomass: materialFields.biomass,
      cx: chunkX + 0.5,
      cy: chunkY + 0.5,
      size: windowSamples,
      params: params,
      hash: hash,
      deriveHash: deriveHash,
      buildMs: opts.buildMs !== undefined ? opts.buildMs : buildMs,
      derivation: params.derivation,
      metrics: {
        waterShare: total > 0 ? waterCount / total : 0,
        waterMaskShare: total > 0 ? waterMaskCount / total : 0,
        riverWaterShare: total > 0 ? riverWaterCount / total : 0,
        surfaceWaterShare: total > 0 ? waterCount / total : 0,
        waterMaskCells: waterMaskCount,
        riverWaterCells: riverWaterCount,
        surfaceWaterCells: waterCount,
        dryRiverCells: dryRiverCells,
        dryRiverWaterCells: dryRiverWaterCells,
        dryRiverMaskCells: dryRiverMaskCells,
        shallowCells: materialFields.shallowCells,
        shoreCells: materialFields.shoreCells,
        materialShares: Array.from(materialShares),
        materialFractions: Array.from(materialFractions),
        materialDominant: materialDominant,
        materialDominantName: CHUNK_MATERIAL_NAMES[materialDominant],
        biomass: materialFields.biomass,
        baseMin: isFinite(baseMin) ? baseMin : 0,
        baseMax: isFinite(baseMax) ? baseMax : 0,
        baseRange: isFinite(baseMin) ? baseMax - baseMin : 0,
        heightMin: isFinite(heightMin) ? heightMin : 0,
        heightMax: isFinite(heightMax) ? heightMax : 0,
        landSamples: landSamples,
        detailMax: detailMax,
        detailRms: landSamples > 0 ? Math.sqrt(detailSum2 / landSamples) : 0,
        roughnessM: landSamples > 0 ? Math.sqrt(detailSum2 / landSamples) : 0,
        highFreqRms: surfaceDetail.highFreqRms,
        holeCount: surfaceDetail.holeCount,
        holeShare: surfaceDetail.holeShare,
        cliffShare: landSamples > 0 ? cliffCount / landSamples : 0,
        steepShare: landSamples > 0 ? steepCount / landSamples : 0,
        cliffSlopeThreshold: CLIFF_SLOPE_THRESHOLD,
        boundaryStepMax: boundaryStepMax,
        maxAdjacent: maxAdjacent,
        waterFlatFail: waterFlatFail,
        waterSlopeFail: waterSlopeFail,
        waterDepthCells: waterDepthCells,
        waterDepthMeanM: waterDepthCells > 0 ? waterDepthSum / waterDepthCells : 0,
        waterDepthMaxM: waterDepthMax,
        waterLevelVarianceM: waterDepthCells > 0
          ? Math.max(0, waterLevelSum2 / waterDepthCells
            - (waterLevelSum / waterDepthCells) * (waterLevelSum / waterDepthCells)) : 0,
        waterStepMaxM: waterStepMax,
        waterFlatShare: waterPair > 0 ? waterFlatPair / waterPair : 0,
        waterBlendStepMaxM: source.metrics.riverWaterBlendStepMaxM || 0,
        waterSectionVarianceMaxM: source.metrics.riverWaterSectionVarianceMaxM || 0,
        waterBandCells: waterBandMetrics.cells,
        waterBandShare: total > 0 ? waterBandMetrics.cells / total : 0,
        waterCoverageSum: waterBandMetrics.coverageSum,
        waterCoverageMean: waterBandMetrics.cells > 0
          ? waterBandMetrics.coverageSum / waterBandMetrics.cells : 0,
        waterBandIsolatedCells: waterBandMetrics.isolated,
        waterBandThinCells: waterBandMetrics.thin,
        waterBandNarrowCells: waterBandMetrics.narrow,
        waterBandComponents: waterBandMetrics.components,
        waterBandLargestShare: waterBandMetrics.largestShare,
        waterBandMinWidthPx: isFinite(waterBandMinHalf) ? waterBandMinHalf * 2 : 0,
        waterBedHalfWidthPx: isFinite(waterBedHalf) ? waterBedHalf : 0,
        waterBedMarginPx: isFinite(waterBandMinHalf) && isFinite(waterBedHalf)
          ? waterBedHalf - waterBandMinHalf : 0,
        waterHiddenStreamCells: waterHiddenStreamCells,
        waterBandThreshold: RIVER_WATER_COVERAGE_THRESHOLD,
        waterBandMinBachM: RIVER_WATER_MIN_BACH_M,
        confluenceZones: chunkConfluenceMetrics.zones,
        confluenceMergedCells: chunkConfluenceMetrics.mergedCells,
        confluenceAddedCells: chunkConfluenceMetrics.addedCells,
        confluencePoolCells: chunkConfluenceMetrics.poolCells,
        confluenceGapMaxPx: chunkConfluenceMetrics.gapMaxPx,
        confluenceMergedShare: chunkConfluenceMetrics.mergedShare,
        confluenceWaterLevelDiffM: chunkConfluenceMetrics.waterLevelDiffM,
        riverCount: rivers.length,
        activeRiverCount: rivers.filter(function (river) {
          return riverWaterActive(river);
        }).length,
        aoiRiverCrossings: chunkConflict ? chunkConflict.crossings : 0,
        aoiRiverSharedNodeCrossings: chunkConflict
          ? chunkConflict.sharedNodeCrossings : 0,
        aoiRiverCorridorConflicts: chunkConflict
          ? chunkConflict.corridorConflicts : 0,
        aoiRiverCorridorClearanceM: chunkConflict
          ? chunkConflict.minCorridor : opts.riverCrossingClearanceM,
        aoiRiverGateIterations: chunkConflict ? chunkConflict.iterations : 0,
        aoiRiverGateAdjusted: chunkConflict ? chunkConflict.adjusted : 0,
        aoiRiverGateWidthAdjusted: chunkConflict ? chunkConflict.widthAdjusted : 0,
        aoiRiverGateDisabled: chunkConflict ? chunkConflict.disabled : 0,
        aoiRiverUnresolved: chunkConflict && chunkConflict.unresolved ? 1 : 0,
        riverSinuosityMean: source.metrics.riverSinuosityMean || 1,
        riverSinuosityMin: source.metrics.riverSinuosityMin || 1,
        riverSinuosityMax: source.metrics.riverSinuosityMax || 1,
        riverCrossings: source.metrics.riverCrossings || 0,
        riverConfluenceZones: source.metrics.riverConfluenceZones || 0,
        riverConfluenceApproachMean: source.metrics.riverConfluenceApproachMean || 1,
        riverConfluenceApproachMin: source.metrics.riverConfluenceApproachMin || 1,
        riverConfluenceStraightCount: source.metrics.riverConfluenceStraightCount || 0,
        lakeCount: lakes.length,
        contourSegments: contours ? contours.segmentCount : 0,
        contourLevels: contours ? contours.levels.length : 0,
        contourEffectiveInterval: contours ? contours.effectiveInterval : 0,
        chunkCenterBiome: centerBiome,
        chunkCenterBiomeName: centerBiome >= 0 ? source.biomeNames[centerBiome] : '',
        sourceSize: sourceSize,
        sourceHash: source.hash,
        windowStart: start,
        derivationMs: buildMs,
        deriveHash: deriveHash,
        seaLevelMeters: seaLevel,
      },
    };
  }

  function buildChunkAOI(options) {
    const t0 = nowMs();
    const opts = Object.assign({}, options || {});
    const terrain = opts.terrain;
    if (!terrain || !terrain.surfaceGrid || !terrain.mask || !terrain.res) {
      throw new Error('aoi: terrain with surfaceGrid, mask and res required');
    }
    const res = Number(terrain.res);
    let chunkX = NaN;
    let chunkY = NaN;
    const chunkOpt = opts.chunk;
    if (chunkOpt && typeof chunkOpt === 'object') {
      chunkX = finiteOr(chunkOpt.x, NaN);
      chunkY = finiteOr(chunkOpt.y, NaN);
    } else if (typeof chunkOpt === 'string') {
      const parts = chunkOpt.split(',');
      chunkX = finiteOr(parts[0], NaN);
      chunkY = finiteOr(parts[1], NaN);
    }
    if (!isFinite(chunkX) || !isFinite(chunkY)) {
      chunkX = finiteOr(opts.chunkX, res / 2);
      chunkY = finiteOr(opts.chunkY, res / 2);
    }
    chunkX = clamp(chunkX, 0, res - 1);
    chunkY = clamp(chunkY, 0, res - 1);
    let span = Math.round(finiteOr(opts.chunkSpan, CHUNK_DEFAULTS.span));
    if (!(span >= 1) || span % 2 === 0) span = CHUNK_DEFAULTS.span;
    if (span > 7) span = 7;
    const windowSamples = span * CHUNK_DEFAULTS.samples;
    let sourceSize = opts.sourceSize
      ? Math.round(opts.sourceSize) : chunkSourceSize(windowSamples);
    if (SIZE_OPTIONS.indexOf(sourceSize) < 0) sourceSize = chunkSourceSize(windowSamples);
    const minimumSource = windowSamples + 2 * CHUNK_CLASS_MARGIN + 8;
    if (sourceSize < minimumSource) sourceSize = chunkSourceSize(minimumSource);
    const contours = opts.contours === undefined ? true : !!opts.contours;
    const noiseStrength = clamp(finiteOr(opts.noiseStrength, 1), 0, 3);
    const multiscale = opts.multiscale === undefined ? true : !!opts.multiscale;
    const source = buildAOI(chunkSourceOptions(opts, terrain, sourceSize,
      chunkX + 0.5, chunkY + 0.5));
    return deriveChunkAOI(source, {
      terrain: terrain,
      chunkX: chunkX,
      chunkY: chunkY,
      span: span,
      windowSamples: windowSamples,
      sourceSize: sourceSize,
      contours: contours,
      contourInterval: finiteOr(opts.contourInterval, DEFAULTS.contourInterval),
      contourMaxLevels: opts.contourMaxLevels,
      noiseStrength: noiseStrength,
      multiscale: multiscale,
      riverCrossingCheck: opts.riverCrossingCheck === undefined
        ? true : !!opts.riverCrossingCheck,
      riverCrossingClearanceM: finiteOr(opts.riverCrossingClearanceM,
        DEFAULTS.riverCrossingClearanceM),
      riverCrossingGate: opts.riverCrossingGate === 'liang-barsky'
        ? 'liang-barsky' : 'legacy',
      riverCrossingNodeExclusionM: finiteOr(opts.riverCrossingNodeExclusionM,
        DEFAULTS.riverCrossingNodeExclusionM),
      riverProfileCarve: opts.riverProfileCarve === undefined
        ? false : !!opts.riverProfileCarve,
      buildMs: nowMs() - t0,
    });
  }

  function aoiKey(options) {
    const state = normalizeOptions(options);
    const parts = [
      state.seed,
      state.size,
      state.cx.toFixed(6),
      state.cy.toFixed(6),
      state.microreliefMeters.toFixed(4),
      state.noiseOctaves,
      state.terrain.hash || '',
      state.climateHash || '',
    ];
    if (state.chunkMode || state.multiscale) {
      parts.push(state.chunkMode ? state.chunkX : 'm');
      parts.push(state.chunkMode ? state.chunkY : 'm');
      parts.push(state.chunkSpan);
      parts.push(state.multiscale ? 'ms1' : 'ms0');
      parts.push(state.noiseStrength.toFixed(3));
      parts.push(state.contours ? String(state.contourInterval) : 'c0');
    }
    if (state.structure) {
      parts.push('s1');
      parts.push(state.structureStrength.toFixed(3));
      parts.push(state.structureAmplitudeM.toFixed(3));
      parts.push(state.structureWavelengthM.toFixed(3));
      parts.push(state.structureRidgeWavelengthM.toFixed(3));
      parts.push(state.structureValleyWavelengthM.toFixed(3));
      parts.push(state.structureWarpWavelengthM.toFixed(3));
      parts.push(state.structureWarpAmplitudeM.toFixed(3));
      parts.push(state.structureWarpStrength.toFixed(3));
      parts.push(state.structureFbmStrength.toFixed(3));
      parts.push(state.structureRidgeStrength.toFixed(3));
      parts.push(state.structureValleyStrength.toFixed(3));
      parts.push(state.structureBillowStrength.toFixed(3));
      parts.push(state.structureRidgeSlopeLow.toFixed(3));
      parts.push(state.structureRidgeSlopeSpan.toFixed(3));
      parts.push(state.erosionStrength.toFixed(3));
      parts.push(state.erosionIterations);
      parts.push(state.erosionDiffusion.toFixed(3));
      parts.push(state.riverDepthScale.toFixed(3));
      parts.push(state.riverMainVolume.toFixed(3));
      if (state.erosionHardness > 0) parts.push('h' + state.erosionHardness.toFixed(3)
        + '/' + state.erosionHardnessScaleM.toFixed(0));
      if (state.sedimentCapacityM > 0
        && (state.depositionStrength > 0 || state.talusStrength > 0)) {
        parts.push('sed' + state.sedimentCapacityM.toFixed(3));
      }
      if (state.talusStrength > 0) parts.push('t' + state.talusStrength.toFixed(3)
        + '/' + state.talusSlopeThreshold.toFixed(3));
      if (state.depositionStrength > 0) parts.push('dep' + state.depositionStrength.toFixed(3));
      if (state.smoothStrength > 0) parts.push('sm' + state.smoothStrength.toFixed(3)
        + '/' + state.smoothRadius);
      if (state.valleyBlendStrength > 0) parts.push('vb'
        + state.valleyBlendStrength.toFixed(3));
      if (state.riverDensityMinOrder !== 2) parts.push('dm' + state.riverDensityMinOrder);
      if (state.riverDensityScoreMin !== 2.0) parts.push('ds'
        + state.riverDensityScoreMin.toFixed(3));
      if (!state.riverCrossingCheck) parts.push('xc0');
    } else {
      parts.push('s0');
    }
    if (state.terrainCutoffM > 0) parts.push('cut' + state.terrainCutoffM.toFixed(2));
    if (state.riverWidthScale > 0) parts.push('rw' + state.riverWidthScale.toFixed(3)
      + '/' + state.riverWidthExponent.toFixed(3));
    if (state.riverProfileCarve) {
      parts.push('pc' + state.riverCarveZoneFactor.toFixed(2)
        + '/' + state.riverCarveCoreMinM.toFixed(2)
        + '/' + state.riverCarveCoreMaxM.toFixed(2)
        + '/' + state.riverProfileMinDropM.toFixed(3)
        + '/' + state.riverCrossingGate
        + '/' + state.riverCrossingNodeExclusionM.toFixed(2));
    }
    if (state.riverPipeline !== DEFAULTS.riverPipeline) {
      parts.push('rp' + state.riverPipeline);
    }
    return parts.join('|');
  }

  function worldPxToCanvas(wx, wy, worldRes, canvasWidth, canvasHeight) {
    return {
      x: wx * canvasWidth / worldRes,
      y: wy * canvasHeight / worldRes,
    };
  }

  function canvasToWorldPx(cx, cy, worldRes, canvasWidth, canvasHeight) {
    return {
      x: cx * worldRes / canvasWidth,
      y: cy * worldRes / canvasHeight,
    };
  }

  function aoiToWorldPx(sx, sy, cx, cy, size, sampleSpacingM, metersPerWorldPixel) {
    const spacingPx = sampleSpacingM / metersPerWorldPixel;
    const half = size * 0.5;
    return {
      x: cx + (sx - half) * spacingPx,
      y: cy + (sy - half) * spacingPx,
    };
  }

  function worldPxToAoi(wx, wy, cx, cy, size, sampleSpacingM, metersPerWorldPixel) {
    const samplesPerPx = metersPerWorldPixel / sampleSpacingM;
    const half = size * 0.5;
    return {
      x: (wx - cx) * samplesPerPx + half,
      y: (wy - cy) * samplesPerPx + half,
    };
  }

  return {
    buildAOI: buildAOI,
    buildChunkAOI: buildChunkAOI,
    buildContours: buildContours,
    resolveAoiRivers: resolveAoiRivers,
    riverWaterDepthForWidth: riverWaterDepthForWidth,
    riverWaterShoreForWidth: riverWaterShoreForWidth,
    waterBandHalfFor: waterBandHalfFor,
    riverWaterLevelAt: riverWaterLevelAt,
    riverWater: {
      blendM: RIVER_WATER_BLEND_M,
      sectionDropM: RIVER_WATER_SECTION_DROP_M,
      depthK: RIVER_WATER_DEPTH_K,
      depthExponent: RIVER_WATER_DEPTH_EXP,
      depthMaxM: RIVER_WATER_DEPTH_MAX_M,
      shallowDepthM: RIVER_WATER_SHALLOW_DEPTH_M,
      shoreMinM: RIVER_WATER_SHORE_MIN_M,
      shoreMaxM: RIVER_WATER_SHORE_MAX_M,
      minBachM: RIVER_WATER_MIN_BACH_M,
      rasterHalfMinPx: RIVER_WATER_RASTER_HALF_MIN_PX,
      aaPx: RIVER_WATER_AA_PX,
      coverageThreshold: RIVER_WATER_COVERAGE_THRESHOLD,
    },
    dither: aoiDither,
    riverPipelineDefault: DEFAULTS.riverPipeline,
    ditherAmplitude: 1,
    sampling: {
      bilinear: sampleBilinear,
      bicubic: sampleBicubic,
    },
    chunkDefaults: CHUNK_DEFAULTS,
    aoiKey: aoiKey,
    normalizeOptions: normalizeOptions,
    defaults: DEFAULTS,
    sizeOptions: SIZE_OPTIONS,
    coords: {
      convention: 'world/canvas/aoi: x right, y down; world and canvas origin top-left; aoi pixel edges at integers, sample centers at +0.5',
      worldPxToCanvas: worldPxToCanvas,
      canvasToWorldPx: canvasToWorldPx,
      aoiToWorldPx: aoiToWorldPx,
      worldPxToAoi: worldPxToAoi,
    },
    biomeFactors: BIOME_FACTORS.slice(),
    biomeNoise: BIOME_NOISE.map(function (entry) {
      return { fine: entry.fine, mid: entry.mid, ridge: entry.ridge, msFine: entry.msFine };
    }),
    biomeNames: BIOME_NAMES.slice(),
    worldToSample: function (wx, wy, cx, cy, metersPerWorldPixel, size) {
      const half = size / 2;
      return {
        x: (wx - cx) * metersPerWorldPixel + half - 0.5,
        y: (wy - cy) * metersPerWorldPixel + half - 0.5,
      };
    },
    sampleToWorld: function (sx, sy, cx, cy, metersPerWorldPixel, size) {
      const half = size / 2;
      return {
        x: cx + (sx + 0.5 - half) / metersPerWorldPixel,
        y: cy + (sy + 0.5 - half) / metersPerWorldPixel,
      };
    },
  };
});
