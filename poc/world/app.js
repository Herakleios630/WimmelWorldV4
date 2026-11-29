(function () {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  const seedEl = $('seed');
  const resEl = $('res');
  const radiusEl = $('radius');
  const viewEl = $('viewmode');
  const presetEl = $('preset');
  const kspEl = $('ksp');
  const depthEl = $('depth');
  const sedEl = $('sed');
  const lakeAreaEl = $('lakearea');
  const mainRiverEl = $('mainriver');
  const brooksEl = $('brooks');
  const mountainsEl = $('mountains');
  const itersEl = $('iters');
  const kspOut = $('kspOut');
  const depthOut = $('depthOut');
  const sedOut = $('sedOut');
  const lakeAreaOut = $('lakeareaOut');
  const mainRiverOut = $('mainriverOut');
  const mountainsOut = $('mountainsOut');
  const itersOut = $('itersOut');
  const latitudeEl = $('latitude');
  const lapseEl = $('lapse');
  const windEl = $('wind');
  const continentalityEl = $('continentality');
  const moistureFactorEl = $('moisturefactor');
  const latitudeOut = $('latitudeOut');
  const lapseOut = $('lapseOut');
  const windOut = $('windOut');
  const continentalityOut = $('continentalityOut');
  const moistureFactorOut = $('moisturefactorOut');
  const aoiSizeEl = $('aoisize');
  const aoiMicroEl = $('aoimicro');
  const aoiMicroOut = $('aoimicroOut');
  const aoiStructureEl = $('aoistructure');
  const aoiStructureOut = $('aoistructureOut');
  const aoiFbmEl = $('aoifbm');
  const aoiFbmOut = $('aoifbmOut');
  const aoiRidgeEl = $('aoiridge');
  const aoiRidgeOut = $('aoiridgeOut');
  const aoiValleyStrengthEl = $('aoivalleystrength');
  const aoiValleyStrengthOut = $('aoivalleystrengthOut');
  const aoiBillowEl = $('aoibillow');
  const aoiBillowOut = $('aoibillowOut');
  const aoiWarpEl = $('aoiwarp');
  const aoiWarpOut = $('aoiwarpOut');
  const aoiErosionEl = $('aoierosion');
  const aoiErosionOut = $('aoierosionOut');
  const aoiItersEl = $('aoiiters');
  const aoiItersOut = $('aoiitersOut');
  const aoiRiverDepthEl = $('aoiriverdepth');
  const aoiRiverDepthOut = $('aoiriverdepthOut');
  const aoiHardnessEl = $('aoihardness');
  const aoiHardnessOut = $('aoihardnessOut');
  const aoiSedimentEl = $('aoisediment');
  const aoiSedimentOut = $('aoisedimentOut');
  const aoiTalusEl = $('aoitalus');
  const aoiTalusOut = $('aoitalusOut');
  const aoiDepositionEl = $('aoideposition');
  const aoiDepositionOut = $('aoidepositionOut');
  const aoiSmoothEl = $('aoismooth');
  const aoiSmoothOut = $('aoismoothOut');
  const aoiSmoothRadiusEl = $('aoismoothradius');
  const aoiSmoothRadiusOut = $('aoismoothradiusOut');
const aoiValleyEl = $('aoivalley');
const aoiValleyOut = $('aoivalleyOut');
const aoiCutoffEl = $('aoicutoff');
const aoiCutoffOut = $('aoicutoffOut');
const aoiRiverWidthEl = $('aoiriverwidth');
const aoiRiverWidthOut = $('aoiriverwidthOut');
const aoiPreset6El = $('aoipreset6');
  const aoiDensityEl = $('aoidensity');
  const aoiDensityOut = $('aoidensityOut');
  const aoiShadeEl = $('aoishade');
  const aoiCxEl = $('aoicx');
  const aoiCyEl = $('aoicy');
  const aoiNavEl = $('aoinav');
  const chunkXEl = $('chunkx');
  const chunkYEl = $('chunky');
  const chunkViewEl = $('chunkview');
  const contourToggleEl = $('contourtoggle');
  const contourIntervalEl = $('contourinterval');
  const chunkNavEl = $('chunknav');
  const legendEl = $('legend');
  const canvas = $('view');
  const stageEl = $('stage');
  const previewsEl = $('previews');
  const aoiPreviewCanvas = $('aoiPreview');
  const chunkPreviewCanvas = $('chunkPreview');
  const aoiPreviewMetaEl = $('aoiPreviewMeta');
  const chunkPreviewMetaEl = $('chunkPreviewMeta');
  const statsEl = $('stats');
  const barEl = $('loadfill');
  const phaseEl = $('loadphase');
  const query = new URLSearchParams(window.location.search);
  const CACHE_VERSION = 7;
  const CLIMATE_CACHE_VERSION = 1;
  const DB_NAME = 'wimmelworld-world-cache';
  const STORE = 'world';
  const DB_TIMEOUT = 5000;
  const TERRAIN_API = window.WORLD_TERRAIN;
  const CLIMATE_API = window.WORLD_CLIMATE;
  const AOI_API = window.WORLD_AOI;
  const PRESET_NAMES = ['dandrino', 'spielbar', 'gebirge', 'realistisch'];
  const CLIMATE_VIEWS = ['temperature', 'precipitation', 'moisture', 'biome', 'vegetation'];
  const VIEWS = ['terrain', 'lakes', 'both', 'nodes', 'mask'].concat(CLIMATE_VIEWS, ['aoi', 'chunk']);
  const DITHER8 = [
    0, 32, 8, 40, 2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44, 4, 36, 14, 46, 6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47, 7, 39, 13, 45, 5, 37,
    63, 31, 55, 23, 61, 29, 53, 21,
  ];
  const OVERVIEW_WIDTH = 720;
  let baseLandscape = TERRAIN_API.landscapeOptions(TERRAIN_API.landscapePresets.realistisch);
  let baseClimate = CLIMATE_API.climateOptions(CLIMATE_API.climateDefaults);

  if (query.get('seed')) seedEl.value = query.get('seed');
  if (query.get('res') === '512' || query.get('res') === '1024') resEl.value = query.get('res');
  if (query.get('radius') && isFinite(parseFloat(query.get('radius')))) {
    radiusEl.value = query.get('radius');
  }
  if (VIEWS.indexOf(query.get('view')) >= 0) {
    viewEl.value = query.get('view');
  }
  if (query.get('shot') === '1') document.body.classList.add('shot');
  const riverMode = query.get('rivers') === '1';
  let brooksMode = query.get('brooks') === '1' || query.get('rinnsale') === '1';
  if (brooksEl) brooksEl.value = brooksMode ? '1' : '0';
  const initialAoiRes = parseInt(resEl.value, 10) === 512 ? 512 : 1024;
  const AOI_SIZE_OPTIONS = AOI_API.sizeOptions;
  function normalizeAoiSize(value) {
    const n = Number(value);
    return AOI_SIZE_OPTIONS.indexOf(n) >= 0 ? n : AOI_API.defaults.size;
  }
  function cycleAoiSize(size, delta) {
    let index = AOI_SIZE_OPTIONS.indexOf(normalizeAoiSize(size));
    if (index < 0) index = AOI_SIZE_OPTIONS.indexOf(AOI_API.defaults.size);
    index = clampValue(index + delta, 0, AOI_SIZE_OPTIONS.length - 1);
    return AOI_SIZE_OPTIONS[index];
  }
  const AOI_PRESETS6 = {
    v2: {
      microrelief: 0.45, structure: 1, erosion: 1, iters: 10, riverDepth: 0.15,
      riverDepthMax: 9, hardness: 0, sediment: 2.5, talus: 0.45, deposition: 0.05,
      smooth: 0.55, smoothRadius: 3, valley: 0.55, densityMinOrder: 2,
      densityScoreMin: 2.4, cutoff: 12, riverWidth: 1,
      fbm: 0.38, ridge: 1.0, valleyStrength: 0.34, billow: 0, warp: 0.18,
      riverProfile: true, riverZone: 8, riverCoreMin: 1, riverCoreMax: 3,
      riverGate: 'liang-barsky', riverNodeExclusion: 6, riverProfileDrop: 0.05,
    },
    neutral: {
      microrelief: 0.6, structure: 1, erosion: 0.55, iters: 8, riverDepth: 1,
      riverDepthMax: 9, hardness: 0, sediment: 0, talus: 0, deposition: 0,
      smooth: 0, smoothRadius: 2, valley: 0, densityMinOrder: 2,
      densityScoreMin: 2, cutoff: 0, riverWidth: 0,
      fbm: 0.38, ridge: 1.0, valleyStrength: 0.34, billow: 0, warp: 0.18,
    },
    ruhig: {
      microrelief: 0.45, structure: 0.15, erosion: 0.15, iters: 10, riverDepth: 0.15,
      riverDepthMax: 20, hardness: 0, sediment: 2.5, talus: 0.45, deposition: 0.05,
      smooth: 0.55, smoothRadius: 3, valley: 0.55, densityMinOrder: 2,
      densityScoreMin: 2.4, cutoff: 12, riverWidth: 1,
      fbm: 0.38, ridge: 1.0, valleyStrength: 0.34, billow: 0, warp: 0.18,
      riverProfile: true, riverZone: 8, riverCoreMin: 1, riverCoreMax: 3,
      riverGate: 'liang-barsky', riverNodeExclusion: 6, riverProfileDrop: 0.05,
    },
    a: {
      microrelief: 0.45, structure: 1, erosion: 0.55, iters: 8, riverDepth: 1,
      riverDepthMax: 9, hardness: 0, sediment: 1.5, talus: 0, deposition: 0.35,
      smooth: 1, smoothRadius: 3, valley: 0.6, densityMinOrder: 2,
      densityScoreMin: 2, cutoff: 12, riverWidth: 1,
      fbm: 0.38, ridge: 1.0, valleyStrength: 0.34, billow: 0, warp: 0.2,
    },
    b: {
      microrelief: 0.7, structure: 1.25, erosion: 0.7, iters: 10, riverDepth: 1.1,
      riverDepthMax: 9, hardness: 0.35, sediment: 2, talus: 1, deposition: 0.2,
      smooth: 0.8, smoothRadius: 2, valley: 0.35, densityMinOrder: 2,
      densityScoreMin: 2, cutoff: 10, riverWidth: 0.9,
      fbm: 0.42, ridge: 1.25, valleyStrength: 0.4, billow: 0.05, warp: 0.22,
    },
    c: {
      microrelief: 0.15, structure: 0.75, erosion: 0.4, iters: 6, riverDepth: 0.8,
      riverDepthMax: 9, hardness: 0, sediment: 0.5, talus: 0, deposition: 0.1,
      smooth: 1, smoothRadius: 3, valley: 0.8, densityMinOrder: 2,
      densityScoreMin: 2, cutoff: 16, riverWidth: 0.8,
      fbm: 0.34, ridge: 0.85, valleyStrength: 0.3, billow: 0, warp: 0.16,
    },
    saoi9: {
      microrelief: 0.6, structure: 1, erosion: 0.15, iters: 10, riverDepth: 0.5,
      riverDepthMax: 5, hardness: 0, sediment: 0, talus: 0, deposition: 0,
      smooth: 0, smoothRadius: 2, valley: 0, densityMinOrder: 3,
      densityScoreMin: 3.2, cutoff: 0, riverWidth: 1,
      fbm: 0.38, ridge: 1, valleyStrength: 0.34, billow: 0, warp: 0.18,
      riverProfile: true, riverZone: 8, riverCoreMin: 1, riverCoreMax: 3,
      riverGate: 'liang-barsky', riverNodeExclusion: 6, riverProfileDrop: 0.05,
    },
  };
  const AOI_PRESET_DEFAULT = 'v2';
  const aoiInitial = AOI_PRESETS6[AOI_PRESET_DEFAULT];
  const aoiState = {
    cx: clampValue(finiteValue(query.get('cx'), initialAoiRes / 2), 0, initialAoiRes),
    cy: clampValue(finiteValue(query.get('cy'), initialAoiRes / 2), 0, initialAoiRes),
    size: normalizeAoiSize(query.get('aoiSize') !== null
      ? query.get('aoiSize') : query.get('size')),
    chunkGrid: query.get('chunkgrid') !== '0',
    microrelief: clampValue(finiteValue(query.get('micro'), aoiInitial.microrelief), 0, 2),
    structure: clampValue(finiteValue(query.get('structure'), aoiInitial.structure), 0, 2),
    fbm: clampValue(finiteValue(query.get('fbm'), aoiInitial.fbm), 0, 2),
    ridge: clampValue(finiteValue(query.get('ridge'), aoiInitial.ridge), 0, 3),
    valleyStrength: clampValue(finiteValue(query.get('valleystrength'),
      aoiInitial.valleyStrength), 0, 2),
    billow: clampValue(finiteValue(query.get('billow'), aoiInitial.billow), 0, 2),
    warp: clampValue(finiteValue(query.get('warp'), aoiInitial.warp), 0, 1.5),
    erosion: clampValue(finiteValue(query.get('erosion'), aoiInitial.erosion), 0, 1.5),
    iters: clampValue(Math.round(finiteValue(query.get('aoiIters') !== null
      ? query.get('aoiIters') : query.get('iters'), aoiInitial.iters)), 0, 16),
    riverDepth: clampValue(finiteValue(query.get('riverdepth'), aoiInitial.riverDepth), 0, 2.5),
    riverDepthMax: clampValue(finiteValue(query.get('depthmax'), aoiInitial.riverDepthMax), 1, 40),
    hardness: clampValue(finiteValue(query.get('hardness'), aoiInitial.hardness), 0, 1),
    sediment: clampValue(finiteValue(query.get('sediment'), aoiInitial.sediment), 0, 8),
    talus: clampValue(finiteValue(query.get('talus'), aoiInitial.talus), 0, 1),
    deposition: clampValue(finiteValue(query.get('deposition'), aoiInitial.deposition), 0, 1),
    smooth: clampValue(finiteValue(query.get('smooth'), aoiInitial.smooth), 0, 1),
    smoothRadius: clampValue(Math.round(finiteValue(query.get('smoothradius'),
      aoiInitial.smoothRadius)), 1, 3),
    valley: clampValue(finiteValue(query.get('valley'), aoiInitial.valley), 0, 1),
    cutoff: clampValue(finiteValue(query.get('cutoff'), aoiInitial.cutoff), 0, 20),
    riverWidth: clampValue(finiteValue(query.get('riverwidth'), aoiInitial.riverWidth), 0, 2),
    riverPipeline: query.get('riverpipeline') === 'legacy' ? 'legacy' : 'v2',
    riverProfile: query.get('riverprofile') === '1'
      || (query.get('riverprofile') === null && !!aoiInitial.riverProfile),
    riverZone: clampValue(finiteValue(query.get('riverzone'),
      aoiInitial.riverZone === undefined ? 8 : aoiInitial.riverZone), 6, 10),
    riverCoreMin: clampValue(finiteValue(query.get('rivercoremin'),
      aoiInitial.riverCoreMin === undefined ? 1 : aoiInitial.riverCoreMin), 0.2, 3),
    riverCoreMax: clampValue(finiteValue(query.get('rivercoremax'),
      aoiInitial.riverCoreMax === undefined ? 3 : aoiInitial.riverCoreMax), 1, 5),
    riverGate: query.get('rivergate') === 'liang-barsky'
      || (query.get('rivergate') === null && aoiInitial.riverGate === 'liang-barsky')
      ? 'liang-barsky' : 'legacy',
    riverNodeExclusion: clampValue(finiteValue(query.get('rivernodeexclusion'),
      aoiInitial.riverNodeExclusion === undefined ? 6 : aoiInitial.riverNodeExclusion), 0, 24),
    riverProfileDrop: clampValue(finiteValue(query.get('riverprofiledrop'),
      aoiInitial.riverProfileDrop === undefined ? 0.05 : aoiInitial.riverProfileDrop), 0.001, 1),
    densityMinOrder: clampValue(Math.round(finiteValue(query.get('density'),
      aoiInitial.densityMinOrder)), 2, 5),
    densityScoreMin: clampValue(finiteValue(query.get('densityscore'),
      aoiInitial.densityScoreMin), 0, 5),
    shade: query.get('shade') === 'hill' ? 'hill' : 'height',
  };
  const chunkQuery = (query.get('chunk') || '').split(',');
  const hasChunkQuery = chunkQuery.length >= 2 && chunkQuery[0] !== '' && chunkQuery[1] !== '';
  const defaultChunkX = viewEl.value === 'terrain' && !hasChunkQuery
    ? Math.floor(aoiState.cx) : 7;
  const defaultChunkY = viewEl.value === 'terrain' && !hasChunkQuery
    ? Math.floor(aoiState.cy) : 7;
  const chunkState = {
    x: clampValue(Math.round(finiteValue(chunkQuery[0], defaultChunkX)), 0, initialAoiRes - 1),
    y: clampValue(Math.round(finiteValue(chunkQuery[1], defaultChunkY)), 0, initialAoiRes - 1),
    view: query.get('chunkview') === 'material' ? 'material' : 'relief',
    contours: query.get('contours') !== '0',
    interval: [1, 5, 10].indexOf(parseInt(query.get('interval'), 10)) >= 0
      ? parseInt(query.get('interval'), 10) : 5,
    showGrid: query.get('grid') !== '0',
  };

  let cache = null;
  let overviewLayer = null;
  let overviewHit = null;
  let busy = false;
  let pending = false;
  let dbPromise = null;
  let sliderTimer = null;
  let aoiCache = null;
  let chunkCache = null;

  function clampValue(value, lo, hi) {
    if (value < lo) return lo;
    if (value > hi) return hi;
    return value;
  }

  function finiteValue(value, fallback) {
    if (value === null || value === undefined || value === '') return fallback;
    const number = Number(value);
    return isFinite(number) ? number : fallback;
  }

  function applyAoiPreset6(name, redraw) {
    const preset = AOI_PRESETS6[name];
    if (!preset) return;
    aoiState.microrelief = preset.microrelief;
    aoiState.structure = preset.structure;
    aoiState.fbm = preset.fbm;
    aoiState.ridge = preset.ridge;
    aoiState.valleyStrength = preset.valleyStrength;
    aoiState.billow = preset.billow;
    aoiState.warp = preset.warp;
    aoiState.erosion = preset.erosion;
    aoiState.iters = preset.iters;
    aoiState.riverDepth = preset.riverDepth;
    aoiState.riverDepthMax = preset.riverDepthMax === undefined ? 9 : preset.riverDepthMax;
    aoiState.hardness = preset.hardness;
    aoiState.sediment = preset.sediment;
    aoiState.talus = preset.talus;
    aoiState.deposition = preset.deposition;
    aoiState.smooth = preset.smooth;
    aoiState.smoothRadius = preset.smoothRadius;
    aoiState.valley = preset.valley;
    aoiState.densityMinOrder = preset.densityMinOrder;
    aoiState.densityScoreMin = preset.densityScoreMin;
    aoiState.cutoff = preset.cutoff;
    aoiState.riverWidth = preset.riverWidth;
    aoiState.riverProfile = !!preset.riverProfile;
    aoiState.riverZone = preset.riverZone === undefined ? 8 : preset.riverZone;
    aoiState.riverCoreMin = preset.riverCoreMin === undefined ? 1 : preset.riverCoreMin;
    aoiState.riverCoreMax = preset.riverCoreMax === undefined ? 3 : preset.riverCoreMax;
    aoiState.riverGate = preset.riverGate === 'liang-barsky' ? 'liang-barsky' : 'legacy';
    aoiState.riverNodeExclusion = preset.riverNodeExclusion === undefined
      ? 6 : preset.riverNodeExclusion;
    aoiState.riverProfileDrop = preset.riverProfileDrop === undefined
      ? 0.05 : preset.riverProfileDrop;
    if (aoiPreset6El) aoiPreset6El.value = name;
    syncAoiControls();
    if (!redraw || !cache) return;
    if (overviewActive()) drawOverview(cache);
    else if (viewEl.value === 'aoi') redrawAoi(cache);
    else if (viewEl.value === 'chunk') redrawChunk(cache);
  }

  function setOutput(el, text) {
    if (el) el.textContent = text;
  }

  function setLandscapeControls(options) {
    if (kspEl) kspEl.value = options.kSp;
    if (depthEl) depthEl.value = Math.round(options.maxValleyDepth * 100);
    if (sedEl) sedEl.value = options.kCap;
    if (lakeAreaEl) lakeAreaEl.value = options.lakeMinArea;
    if (mainRiverEl) mainRiverEl.value = options.mainRiverThreshold;
    if (mountainsEl) mountainsEl.value = Math.round(options.mountainShare * 100);
    if (itersEl) itersEl.value = options.iterations;
    updateLandscapeOutputs();
  }

  function updateLandscapeOutputs() {
    if (kspEl) setOutput(kspOut, Number(kspEl.value).toFixed(3));
    if (depthEl) setOutput(depthOut, Math.round(Number(depthEl.value)) + ' %');
    if (sedEl) setOutput(sedOut, Number(sedEl.value).toFixed(3));
    if (lakeAreaEl) setOutput(lakeAreaOut, Math.round(Number(lakeAreaEl.value)) + ' px²');
    if (mainRiverEl) setOutput(mainRiverOut, String(Math.round(Number(mainRiverEl.value))));
    if (mountainsEl) setOutput(mountainsOut, Math.round(Number(mountainsEl.value)) + ' %');
    if (itersEl) setOutput(itersOut, String(Math.round(Number(itersEl.value))));
  }

  function windLabel(deg) {
    const dirs = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
    const index = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return Math.round(deg) + '° ' + dirs[index];
  }

  function setClimateControls(options) {
    if (latitudeEl) latitudeEl.value = options.latitudeDeg;
    if (lapseEl) lapseEl.value = options.lapseRateCPerKm / 10;
    if (windEl) windEl.value = options.windFromDeg;
    if (continentalityEl) continentalityEl.value = options.continentalityStrength;
    if (moistureFactorEl) moistureFactorEl.value = options.moistureFactor;
    updateClimateOutputs();
  }

  function updateClimateOutputs() {
    if (latitudeEl) setOutput(latitudeOut, Math.round(Number(latitudeEl.value)) + '°');
    if (lapseEl) setOutput(lapseOut, Number(lapseEl.value).toFixed(2) + ' °C/100 m');
    if (windEl) setOutput(windOut, windLabel(Number(windEl.value)));
    if (continentalityEl) {
      setOutput(continentalityOut, Number(continentalityEl.value).toFixed(1) + '×');
    }
    if (moistureFactorEl) {
      setOutput(moistureFactorOut, Number(moistureFactorEl.value).toFixed(2) + '×');
    }
  }

  function readClimate() {
    const merged = Object.assign({}, baseClimate, {
      latitudeDeg: parseFloat(latitudeEl.value),
      lapseRateCPerKm: parseFloat(lapseEl.value) * 10,
      windFromDeg: parseFloat(windEl.value),
      continentalityStrength: parseFloat(continentalityEl.value),
      moistureFactor: parseFloat(moistureFactorEl.value),
    });
    return CLIMATE_API.climateOptions(merged);
  }

  function applyPreset(name, doRender) {
    const key = PRESET_NAMES.indexOf(name) >= 0 ? name : 'realistisch';
    presetEl.value = key;
    baseLandscape = TERRAIN_API.landscapeOptions(TERRAIN_API.landscapePresets[key]);
    setLandscapeControls(baseLandscape);
    if (doRender) render(false);
  }

  function readLandscape() {
    const merged = Object.assign({}, baseLandscape, {
      kSp: parseFloat(kspEl.value),
      maxValleyDepth: parseFloat(depthEl.value) / 100,
      kCap: parseFloat(sedEl.value),
      lakeMinArea: parseFloat(lakeAreaEl.value),
      mainRiverThreshold: parseFloat(mainRiverEl.value),
      mountainShare: parseFloat(mountainsEl.value) / 100,
      iterations: parseInt(itersEl.value, 10),
    });
    return TERRAIN_API.landscapeOptions(merged);
  }

  function scheduleLiveBuild() {
    if (sliderTimer) clearTimeout(sliderTimer);
    sliderTimer = setTimeout(function () {
      sliderTimer = null;
      render(false);
    }, 350);
  }

  function nextTick() {
    return new Promise(function (resolve) { setTimeout(resolve, 0); });
  }

  function setProgress(pct, label) {
    const clamped = Math.max(0, Math.min(100, pct));
    if (barEl) barEl.style.width = clamped + '%';
    if (phaseEl) {
      phaseEl.textContent = label + (clamped > 0 ? ' · ' + Math.round(clamped) + ' %' : '');
    }
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      let request;
      try {
        request = window.indexedDB.open(DB_NAME, 1);
      } catch (err) {
        resolve(null);
        return;
      }
      request.onupgradeneeded = function () {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { resolve(null); };
      request.onblocked = function () { resolve(null); };
    });
    return dbPromise;
  }

  function withTimeout(promise, ms, fallback) {
    return new Promise(function (resolve) {
      let done = false;
      const timer = setTimeout(function () {
        if (done) return;
        done = true;
        resolve(fallback);
      }, ms);
      promise.then(function (value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(value);
      }, function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(fallback);
      });
    });
  }

  async function dbGet(key) {
    const db = await openDb();
    if (!db) return null;
    return new Promise(function (resolve) {
      let request;
      try {
        request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      } catch (err) {
        resolve(null);
        return;
      }
      request.onsuccess = function () { resolve(request.result || null); };
      request.onerror = function () { resolve(null); };
    });
  }

  async function dbPut(key, value) {
    const db = await openDb();
    if (!db) return false;
    return new Promise(function (resolve) {
      let request;
      try {
        request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(value, key);
      } catch (err) {
        resolve(false);
        return;
      }
      request.onsuccess = function () { resolve(true); };
      request.onerror = function () { resolve(false); };
    });
  }

  async function dbDelete(key) {
    const db = await openDb();
    if (!db) return;
    await new Promise(function (resolve) {
      let request;
      try {
        request = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(key);
      } catch (err) {
        resolve();
        return;
      }
      request.onsuccess = function () { resolve(); };
      request.onerror = function () { resolve(); };
    });
  }

  async function dbDeletePrefix(prefix) {
    const db = await openDb();
    if (!db) return;
    await new Promise(function (resolve) {
      let request;
      try {
        request = db.transaction(STORE, 'readwrite').objectStore(STORE).openCursor();
      } catch (err) {
        resolve();
        return;
      }
      request.onsuccess = function () {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        if (String(cursor.key).indexOf(prefix) === 0) cursor.delete();
        cursor.continue();
      };
      request.onerror = function () { resolve(); };
    });
  }

  async function dbClear() {
    const db = await openDb();
    if (!db) return;
    await new Promise(function (resolve) {
      let request;
      try {
        request = db.transaction(STORE, 'readwrite').objectStore(STORE).clear();
      } catch (err) {
        resolve();
        return;
      }
      request.onsuccess = function () { resolve(); };
      request.onerror = function () { resolve(); };
    });
  }

  function step1Key(seed, res) {
    return 'v' + CACHE_VERSION + '|step1|' + res + '|' + seed;
  }

  function step2Key(seed, res, radius) {
    return 'v' + CACHE_VERSION + '|step2|' + res + '|' + seed + '|' + radius.toFixed(3);
  }

  function step3Key(seed, res, radius, landscapeSignature) {
    return 'v' + CACHE_VERSION + '|step3|' + res + '|' + seed + '|' + radius.toFixed(3)
      + '|' + landscapeSignature;
  }

  function climateCacheKey(seed, res, terrainHash, climateSignature) {
    return 'v' + CACHE_VERSION + '|climate' + CLIMATE_CACHE_VERSION + '|' + res + '|' + seed
      + '|' + terrainHash + '|' + climateSignature;
  }

  function climateCachePrefix(seed, res) {
    return 'v' + CACHE_VERSION + '|climate' + CLIMATE_CACHE_VERSION + '|' + res + '|' + seed + '|';
  }

  function packMask(cont, stats, maskMs) {
    return {
      v: CACHE_VERSION,
      kind: 'step1',
      seed: cont.seed,
      res: cont.size,
      mask: cont.mask,
      stats: stats,
      maskMs: maskMs,
    };
  }

  function packGraph(graph) {
    const n = graph.nodes.length;
    const e = graph.edges.length;
    const t = graph.triangles.length;
    const xy = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      xy[i * 2] = graph.nodes[i].x;
      xy[i * 2 + 1] = graph.nodes[i].y;
    }
    const pe = new Int32Array(e * 2);
    for (let i = 0; i < e; i++) {
      pe[i * 2] = graph.edges[i][0];
      pe[i * 2 + 1] = graph.edges[i][1];
    }
    const pt = new Int32Array(t * 3);
    for (let i = 0; i < t; i++) {
      pt[i * 3] = graph.triangles[i][0];
      pt[i * 3 + 1] = graph.triangles[i][1];
      pt[i * 3 + 2] = graph.triangles[i][2];
    }
    return {
      v: CACHE_VERSION,
      kind: 'step2',
      seed: graph.seed,
      res: graph.res,
      radius: graph.radius,
      hash: graph.hash,
      nodeMs: graph.nodeMs,
      delaunayMs: graph.delaunayMs,
      buildMs: graph.buildMs,
      n: n,
      e: e,
      t: t,
      xy: xy,
      pe: pe,
      pt: pt,
    };
  }

  function unpackGraph(rec) {
    const n = rec.n;
    const nodes = new Array(n);
    for (let i = 0; i < n; i++) {
      nodes[i] = { x: rec.xy[i * 2], y: rec.xy[i * 2 + 1] };
    }
    return {
      seed: rec.seed,
      res: rec.res,
      radius: rec.radius,
      hash: rec.hash,
      nodeMs: rec.nodeMs,
      delaunayMs: rec.delaunayMs,
      buildMs: rec.buildMs,
      nodes: nodes,
      edges: null,
      triangles: null,
      edgeFlat: rec.pe,
      triFlat: rec.pt,
      edgeCount: rec.e,
      triangleCount: rec.t,
      packed: true,
    };
  }

  function materializeGraph(graph) {
    if (graph.edges) return graph;
    const e = graph.edgeCount;
    const pe = graph.edgeFlat;
    const edges = new Array(e);
    for (let i = 0; i < e; i++) edges[i] = [pe[i * 2], pe[i * 2 + 1]];
    const t = graph.triangleCount;
    const pt = graph.triFlat;
    const triangles = new Array(t);
    for (let i = 0; i < t; i++) triangles[i] = [pt[i * 3], pt[i * 3 + 1], pt[i * 3 + 2]];
    graph.edges = edges;
    graph.triangles = triangles;
    return graph;
  }

  function packTerrain(terrain, wallMs, landShare) {
    const rivers = new Int32Array(terrain.rivers.length * 2);
    for (let i = 0; i < terrain.rivers.length; i++) {
      rivers[i * 2] = terrain.rivers[i][0];
      rivers[i * 2 + 1] = terrain.rivers[i][1];
    }
    const mouths = new Int32Array(terrain.mouths.length * 2);
    for (let i = 0; i < terrain.mouths.length; i++) {
      mouths[i * 2] = terrain.mouths[i].land;
      mouths[i * 2 + 1] = terrain.mouths[i].ocean;
    }
    return {
      v: CACHE_VERSION,
      kind: 'step3',
      seed: terrain.seed,
      res: terrain.res,
      radius: terrain.radius,
      hash: terrain.hash,
      buildMs: terrain.buildMs,
      wallMs: wallMs,
      timings: terrain.timings,
      landShare: landShare,
      mask: terrain.mask,
      heightGrid: terrain.heightGrid,
      surfaceGrid: terrain.surfaceGrid,
      rivers: rivers,
      riverPoints: terrain.riverPoints,
      riverPointOffsets: terrain.riverPointOffsets,
      riverMeanderSegments: terrain.riverMeanderSegments,
      riverLengths: terrain.riverLengths,
      riverAmplitude: terrain.riverAmplitude,
      riverAmplitudeFactor: terrain.riverAmplitudeFactor,
      riverOrder: terrain.riverOrder,
      riverPerennial: terrain.riverPerennial,
      riverDisplay: terrain.riverDisplay,
      riverTopoEdges: terrain.riverTopoEdges,
      strahler: terrain.strahler,
      volumes: terrain.volumes,
      mouths: mouths,
      landscape: terrain.landscape,
      paramSignature: terrain.paramSignature,
      params: terrain.params,
      metrics: terrain.metrics,
      lakeMask: terrain.lakeMask,
      lakeGrid: terrain.lakeGrid,
      lakeLevels: terrain.lakeLevels,
      lakeSpills: terrain.lakeSpills,
      lakeAreas: terrain.lakeAreas,
      lakes: terrain.lakes,
    };
  }

  function unpackTerrain(rec) {
    const rivers = new Array(rec.rivers.length / 2);
    for (let i = 0; i < rivers.length; i++) {
      rivers[i] = [rec.rivers[i * 2], rec.rivers[i * 2 + 1]];
    }
    const mouths = new Array(rec.mouths.length / 2);
    for (let i = 0; i < mouths.length; i++) {
      mouths[i] = { land: rec.mouths[i * 2], ocean: rec.mouths[i * 2 + 1] };
    }
    const res = rec.res;
    return {
      seed: rec.seed,
      res: res,
      radius: rec.radius,
      hash: rec.hash,
      buildMs: rec.wallMs,
      timings: rec.timings,
      landShare: rec.landShare,
      mask: rec.mask,
      heightGrid: rec.heightGrid,
      surfaceGrid: rec.surfaceGrid || rec.heightGrid,
      rivers: rivers,
      riverPoints: rec.riverPoints || null,
      riverPointOffsets: rec.riverPointOffsets || null,
      riverMeanderSegments: rec.riverMeanderSegments || 16,
      riverLengths: rec.riverLengths || null,
      riverAmplitude: rec.riverAmplitude || null,
      riverAmplitudeFactor: rec.riverAmplitudeFactor || null,
      riverOrder: rec.riverOrder || null,
      riverPerennial: rec.riverPerennial || null,
      riverDisplay: rec.riverDisplay || null,
      riverTopoEdges: rec.riverTopoEdges || null,
      strahler: rec.strahler || null,
      volumes: rec.volumes,
      mouths: mouths,
      landscape: rec.landscape,
      paramSignature: rec.paramSignature,
      params: rec.params,
      metrics: rec.metrics,
      lakeMask: rec.lakeMask || new Uint8Array(res * res),
      lakeGrid: rec.lakeGrid || new Int32Array(res * res).fill(-1),
      lakeLevels: rec.lakeLevels || new Float32Array(0),
      lakeSpills: rec.lakeSpills || new Float32Array(0),
      lakeAreas: rec.lakeAreas || new Int32Array(0),
      lakes: rec.lakes || [],
    };
  }

  function packClimate(climate, buildMs) {
    return {
      v: CACHE_VERSION,
      climateV: CLIMATE_CACHE_VERSION,
      kind: 'climate',
      seed: climate.seed,
      res: climate.res,
      terrainHash: climate.params.terrainHash,
      signature: climate.params.signature,
      hash: climate.hash,
      buildMs: buildMs,
      temperature: climate.temperature,
      tempSummer: climate.tempSummer,
      tempWinter: climate.tempWinter,
      precipitation: climate.precipitation,
      moisture: climate.moisture,
      biome: climate.biome,
      vegetation: climate.vegetation,
      vegetationDensity: climate.vegetationDensity,
      treeLine: climate.treeLine,
      treeLineMask: climate.treeLineMask,
      params: climate.params,
      metrics: climate.metrics,
    };
  }

  function unpackClimate(rec) {
    return {
      seed: rec.seed,
      res: rec.res,
      temperature: rec.temperature,
      tempSummer: rec.tempSummer,
      tempWinter: rec.tempWinter,
      precipitation: rec.precipitation,
      moisture: rec.moisture,
      biome: rec.biome,
      vegetation: rec.vegetation,
      vegetationDensity: rec.vegetationDensity,
      treeLine: rec.treeLine,
      treeLineMask: rec.treeLineMask,
      biomeNames: CLIMATE_API.biomeNames,
      biomeColors: CLIMATE_API.biomeColors,
      biomeRgb: CLIMATE_API.biomeRgb,
      vegetationNames: CLIMATE_API.vegetationNames,
      vegetationColors: CLIMATE_API.vegetationColors,
      vegetationRgb: CLIMATE_API.vegetationRgb,
      params: rec.params,
      metrics: rec.metrics,
      hash: rec.hash,
      buildMs: rec.buildMs,
    };
  }

  function climateRecordValid(rec, seed, res, terrainHash, signature) {
    if (!rec || rec.v !== CACHE_VERSION || rec.climateV !== CLIMATE_CACHE_VERSION) return false;
    if (rec.seed !== seed || rec.res !== res) return false;
    if (rec.terrainHash !== terrainHash || rec.signature !== signature) return false;
    const total = res * res;
    const arrays = [rec.temperature, rec.tempSummer, rec.tempWinter, rec.precipitation,
      rec.moisture, rec.biome, rec.vegetation, rec.vegetationDensity, rec.treeLine,
      rec.treeLineMask];
    for (let i = 0; i < arrays.length; i++) {
      if (!arrays[i] || arrays[i].length !== total) return false;
    }
    return true;
  }

  function readParams() {
    const seed = Math.max(1, Math.min(999999999, parseInt(seedEl.value, 10) || 1));
    seedEl.value = seed;
    const res = parseInt(resEl.value, 10) === 512 ? 512 : 1024;
    const raw = radiusEl.value.trim();
    let radius;
    if (raw !== '') {
      const value = parseFloat(raw);
      if (isFinite(value) && value > 0) radius = value;
    }
    if (radius === undefined) radius = window.WORLD_NODES.defaultRadius(res);
    const landscape = readLandscape();
    const landscapeSignature = TERRAIN_API.landscapeKey(landscape);
    const climate = readClimate();
    const climateSignature = CLIMATE_API.climateKey(climate);
    return {
      seed: seed,
      res: res,
      radius: radius,
      landscape: landscape,
      landscapeSignature: landscapeSignature,
      climate: climate,
      climateSignature: climateSignature,
    };
  }

  function removeResetQuery() {
    if (!query.has('reset')) return;
    query.delete('reset');
    const rest = query.toString();
    const url = window.location.pathname + (rest ? '?' + rest : '');
    try {
      window.history.replaceState(null, '', url);
    } catch (err) {
      return;
    }
  }

  async function handleReset(params) {
    const mode = query.get('reset');
    if (!mode) return;
    if (mode === 'all') {
      setProgress(1, 'Cache leeren (alle)');
      await withTimeout(dbClear(), DB_TIMEOUT, null);
    } else {
      setProgress(1, 'Cache leeren');
      await withTimeout(dbDelete(step1Key(params.seed, params.res)), DB_TIMEOUT, null);
      await withTimeout(dbDelete(step2Key(params.seed, params.res, params.radius)), DB_TIMEOUT, null);
      await withTimeout(dbDelete(step3Key(params.seed, params.res, params.radius,
        params.landscapeSignature)), DB_TIMEOUT, null);
      await withTimeout(dbDeletePrefix(climateCachePrefix(params.seed, params.res)),
        DB_TIMEOUT, null);
    }
    removeResetQuery();
  }

  async function build(params, force) {
    const tStart = performance.now();
    const seed = params.seed;
    const res = params.res;
    const radius = params.radius;
    const key1 = step1Key(seed, res);
    const key2 = step2Key(seed, res, radius);
    const key3 = step3Key(seed, res, radius, params.landscapeSignature);
    let hitMask = false;
    let hitGraph = false;
    let hitTerrain = false;

    setProgress(2, 'Cache prüfen');
    await nextTick();

    let maskRec = force ? null : await withTimeout(dbGet(key1), DB_TIMEOUT, null);
    let cont;
    let maskStats;
    let maskMs;
    if (maskRec && maskRec.v === CACHE_VERSION && maskRec.mask && maskRec.mask.length === res * res) {
      cont = { mask: maskRec.mask, size: res, seed: seed };
      maskStats = maskRec.stats;
      maskMs = 0;
      hitMask = true;
    } else {
      setProgress(4, 'Maske');
      await nextTick();
      const tMask = performance.now();
      cont = window.ContinentStep1.generate(seed, res);
      maskStats = window.ContinentStep1.analyze(cont.mask, res);
      maskMs = performance.now() - tMask;
      await withTimeout(dbPut(key1, packMask(cont, maskStats, maskMs)), DB_TIMEOUT, false);
    }

    let graphRec = force ? null : await withTimeout(dbGet(key2), DB_TIMEOUT, null);
    let graph;
    if (graphRec && graphRec.v === CACHE_VERSION && graphRec.xy && graphRec.xy.length === graphRec.n * 2) {
      graph = unpackGraph(graphRec);
      hitGraph = true;
      setProgress(48, 'Nodes/Delaunay · Cache');
    } else {
      setProgress(10, 'Nodes (Poisson)');
      await nextTick();
      const tGraph = performance.now();
      graph = await window.WORLD_NODES.generateAsync(seed, res, radius, function (step) {
        if (step.phase === 'nodes') {
          setProgress(12, 'Nodes (Poisson)');
        } else if (step.phase === 'delaunay') {
          const p = Math.max(0, Math.min(1, step.progress || 0));
          setProgress(24 + 24 * p, 'Delaunay');
        }
      });
      graph.edgeCount = graph.edges.length;
      graph.triangleCount = graph.triangles.length;
      graph.buildMs = performance.now() - tGraph;
      await withTimeout(dbPut(key2, packGraph(graph)), DB_TIMEOUT, false);
    }

    let terrainRec = force ? null : await withTimeout(dbGet(key3), DB_TIMEOUT, null);
    let terrain;
    let terrainMs = 0;
    if (terrainRec && terrainRec.v === CACHE_VERSION && terrainRec.heightGrid
      && terrainRec.heightGrid.length === res * res
      && terrainRec.surfaceGrid && terrainRec.surfaceGrid.length === res * res
      && terrainRec.riverPoints && terrainRec.riverPointOffsets
      && terrainRec.paramSignature === params.landscapeSignature) {
      terrain = unpackTerrain(terrainRec);
      terrainMs = terrainRec.wallMs || 0;
      hitTerrain = true;
      setProgress(98, 'Terrain/Seen · Cache');
    } else {
      materializeGraph(graph);
      setProgress(50, 'Terrain');
      await nextTick();
      const tTerrain = performance.now();
      terrain = await window.WORLD_TERRAIN.buildTerrainAsync({
        seed: seed,
        res: res,
        radius: graph.radius,
        mask: cont.mask,
        graph: graph,
        landscape: params.landscape,
      }, function (step) {
        if (step.phase === 'rivers') {
          setProgress(72, 'Rivers');
        } else if (step.phase === 'erosion') {
          const p = Math.max(0, Math.min(1, step.progress || 0));
          setProgress(74 + 18 * p, 'Erosion · ' + (step.iteration || 0) + '/' + params.landscape.iterations);
        } else if (step.phase === 'lakes') {
          const p = Math.max(0, Math.min(1, step.progress || 0));
          setProgress(92 + 3 * p, 'Seen');
        } else if (step.phase === 'metrics') {
          setProgress(96, 'Metriken');
        } else if (step.phase === 'terrain' && step.step === 'render') {
          setProgress(74, 'Terrain · Rendering');
        } else if (step.phase === 'terrain' && step.step === 'fields') {
          setProgress(56, 'Terrain · Felder');
        } else if (step.phase === 'terrain' && step.step === 'heights') {
          setProgress(64, 'Terrain · Höhen');
        } else {
          setProgress(52, 'Terrain');
        }
      });
      terrainMs = performance.now() - tTerrain;
      let landPixels = 0;
      for (let i = 0; i < terrain.mask.length; i++) if (terrain.mask[i]) landPixels++;
      const landShare = landPixels / terrain.mask.length;
      setProgress(97, 'Cache schreiben');
      await nextTick();
      await withTimeout(dbPut(key3, packTerrain(terrain, terrainMs, landShare)), DB_TIMEOUT, false);
      terrain.landShare = landShare;
    }

    const keyClimate = climateCacheKey(seed, res, terrain.hash, params.climateSignature);
    let hitClimate = false;
    let climateMs = 0;
    let climate;
    let climateRec = force ? null : await withTimeout(dbGet(keyClimate), DB_TIMEOUT, null);
    if (climateRecordValid(climateRec, seed, res, terrain.hash, params.climateSignature)) {
      climate = unpackClimate(climateRec);
      climateMs = climateRec.buildMs || 0;
      hitClimate = true;
      setProgress(99, 'Klima/Biome · Cache');
    } else {
      setProgress(98, 'Klima/Biome');
      await nextTick();
      const tClimate = performance.now();
      climate = await CLIMATE_API.buildClimateAsync({
        terrain: terrain,
        seed: seed,
        res: res,
        climate: params.climate,
      }, function (step) {
        const p = Math.max(0, Math.min(1, step.progress || 0));
        let label = 'Klima';
        if (step.step === 'water') label = 'Wasser';
        else if (step.step === 'temperature') label = 'Temperatur';
        else if (step.step === 'fields') label = 'Felder';
        else if (step.step === 'biomes') label = 'Biome';
        else if (step.step === 'hash') label = 'Hash';
        setProgress(98 + 1.9 * p, 'Klima/Biome · ' + label);
      });
      climateMs = performance.now() - tClimate;
      setProgress(99.6, 'Klima/Biome · Cache schreiben');
      await nextTick();
      await withTimeout(dbPut(keyClimate, packClimate(climate, climateMs)), DB_TIMEOUT, false);
    }
    if (terrain && climate && TERRAIN_API.applyRiverDrainage) {
      TERRAIN_API.applyRiverDrainage(terrain, climate, graph.nodes);
    }

    const allHit = hitMask && hitGraph && hitTerrain && hitClimate;
    const entry = {
      seed: seed,
      res: res,
      radius: radius,
      radiusKey: String(graph.radius),
      cont: cont,
      maskStats: maskStats,
      maskMs: maskMs,
      hitMask: hitMask,
      graph: graph,
      hitGraph: hitGraph,
      terrain: terrain,
      terrainMs: terrainMs,
      terrainLandShare: terrain.landShare,
      hitTerrain: hitTerrain,
      climate: climate,
      climateMs: climateMs,
      hitClimate: hitClimate,
      allHit: allHit,
      landscapeSignature: params.landscapeSignature,
      climateSignature: params.climateSignature,
      cacheMs: performance.now() - tStart,
    };
    cache = entry;
    return entry;
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function ditherOffset(x, y) {
    return (DITHER8[((y & 7) << 3) | (x & 7)] + 0.5) / 64 - 0.5;
  }

  const SMOOTH9 = [1, 8, 28, 56, 70, 56, 28, 8, 1];

  function smoothField(src, size) {
    const radius = (SMOOTH9.length - 1) / 2;
    const tmp = new Float32Array(src.length);
    const out = new Float32Array(src.length);
    for (let y = 0; y < size; y++) {
      const row = y * size;
      for (let x = 0; x < size; x++) {
        let sum = 0;
        let norm = 0;
        for (let o = -radius; o <= radius; o++) {
          const xx = x + o;
          if (xx < 0 || xx >= size) continue;
          const w = SMOOTH9[o + radius];
          sum += src[row + xx] * w;
          norm += w;
        }
        tmp[row + x] = sum / norm;
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let sum = 0;
        let norm = 0;
        for (let o = -radius; o <= radius; o++) {
          const yy = y + o;
          if (yy < 0 || yy >= size) continue;
          const w = SMOOTH9[o + radius];
          sum += tmp[yy * size + x] * w;
          norm += w;
        }
        out[y * size + x] = sum / norm;
      }
    }
    return out;
  }

  function overviewActive() {
    return viewEl.value === 'terrain';
  }

  function syncStage() {
    const active = overviewActive();
    if (previewsEl) previewsEl.hidden = !active;
    if (stageEl) stageEl.classList.toggle('single', !active);
  }

  function worldMpp(entry) {
    return AOI_API.defaults.worldMeters / entry.res;
  }

  function canvasWorldRes() {
    return cache ? cache.res : initialAoiRes;
  }

  function worldPxToCanvas(wx, wy, canvasWidth, canvasHeight) {
    return AOI_API.coords.worldPxToCanvas(wx, wy, canvasWorldRes(),
      canvasWidth === undefined ? canvas.width : canvasWidth,
      canvasHeight === undefined ? canvas.height : canvasHeight);
  }

  function canvasToWorldPx(cx, cy, canvasWidth, canvasHeight) {
    return AOI_API.coords.canvasToWorldPx(cx, cy, canvasWorldRes(),
      canvasWidth === undefined ? canvas.width : canvasWidth,
      canvasHeight === undefined ? canvas.height : canvasHeight);
  }

  function aoiToWorldPx(sx, sy, cx, cy, size, sampleSpacingM, metersPerWorldPixel) {
    return AOI_API.coords.aoiToWorldPx(sx, sy, cx, cy, size, sampleSpacingM,
      metersPerWorldPixel);
  }

  function worldPxToAoi(wx, wy, cx, cy, size, sampleSpacingM, metersPerWorldPixel) {
    return AOI_API.coords.worldPxToAoi(wx, wy, cx, cy, size, sampleSpacingM,
      metersPerWorldPixel);
  }

  function terrainColor(t) {
    if (t < 0.28) {
      const k = t / 0.28;
      return [mix(0.18, 0.30, k), mix(0.27, 0.40, k), mix(0.17, 0.22, k)];
    }
    if (t < 0.62) {
      const k = (t - 0.28) / 0.34;
      return [mix(0.30, 0.46, k), mix(0.40, 0.45, k), mix(0.22, 0.31, k)];
    }
    if (t < 0.86) {
      const k = (t - 0.62) / 0.24;
      return [mix(0.46, 0.55, k), mix(0.45, 0.50, k), mix(0.31, 0.42, k)];
    }
    const k = (t - 0.86) / 0.14;
    return [mix(0.55, 0.96, k), mix(0.50, 0.96, k), mix(0.42, 0.92, k)];
  }

  const HEIGHT_SHADE_STOPS = [
    [34, 68, 104], [46, 104, 74], [112, 138, 66], [188, 170, 96],
    [150, 120, 88], [236, 236, 232],
  ];

  function heightColor(t) {
    const c = rampColor(t, 0, 1, HEIGHT_SHADE_STOPS);
    return [c[0] / 255, c[1] / 255, c[2] / 255];
  }

  function drawTerrain(entry, lakeMode) {
    const terrain = entry.terrain;
    const nodes = entry.graph.nodes;
    const res = entry.res;
    const grid = terrain.heightGrid;
    const mask = terrain.mask;
    const lakeMask = terrain.lakeMask;
    const lakeGrid = terrain.lakeGrid;
    const lakeLevels = terrain.lakeLevels;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(res, res);
    const data = img.data;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < grid.length; i++) {
      if (!mask[i]) continue;
      const v = grid[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const span = hi - lo || 1;
    const relief = 30 * res / 512;
    const alt = 35 * Math.PI / 180;
    const az = 315 * Math.PI / 180;
    const lx = Math.cos(alt) * Math.sin(az);
    const ly = Math.cos(alt) * Math.cos(az);
    const lz = Math.sin(alt);
    for (let y = 0; y < res; y++) {
      const row = y * res;
      for (let x = 0; x < res; x++) {
        const idx = row + x;
        const yUp = y > 0 ? idx - res : idx;
        const yDn = y < res - 1 ? idx + res : idx;
        const o = idx * 4;
        if (!mask[idx]) {
          data[o] = 38;
          data[o + 1] = 58;
          data[o + 2] = 88;
          data[o + 3] = 255;
          continue;
        }
        if (lakeMask && lakeMask[idx]) {
          const id = lakeGrid ? lakeGrid[idx] : -1;
          const level = id >= 0 && lakeLevels ? lakeLevels[id] : grid[idx];
          const depth = level - grid[idx];
          const k = depth > 0 ? Math.min(1, 0.42 + depth * 14) : 0.42;
          if (lakeMode) {
            data[o] = 28 + 42 * k;
            data[o + 1] = 92 + 70 * k;
            data[o + 2] = 150 + 76 * k;
          } else {
            data[o] = 22 + 30 * k;
            data[o + 1] = 66 + 52 * k;
            data[o + 2] = 112 + 58 * k;
          }
          data[o + 3] = 255;
          continue;
        }
        const xL = x > 0 ? idx - 1 : idx;
        const xR = x < res - 1 ? idx + 1 : idx;
        const dzdx = (grid[xR] - grid[xL]) * 0.5 * relief;
        const dzdn = (grid[yUp] - grid[yDn]) * 0.5 * relief;
        const nx = -dzdx;
        const ny = -dzdn;
        const len = Math.sqrt(nx * nx + ny * ny + 1);
        let dot = (nx * lx + ny * ly + lz) / len;
        if (dot < 0) dot = 0;
        let shade = 0.40 + 0.80 * dot;
        if (shade < 0.18) shade = 0.18;
        if (shade > 1.18) shade = 1.18;
        if (riverMode) shade *= 0.55;
        if (lakeMode) shade *= 0.48;
        const t = (grid[idx] - lo) / span;
        const col = terrainColor(t);
        data[o] = Math.min(255, col[0] * shade * 255);
        data[o + 1] = Math.min(255, col[1] * shade * 255);
        data[o + 2] = Math.min(255, col[2] * shade * 255);
        data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const rivers = terrain.rivers;
    const volumes = terrain.volumes;
    const display = terrain.riverDisplay;
    const order = terrain.riverOrder;
    let vmax = 0;
    for (let i = 0; i < volumes.length; i++) if (volumes[i] > vmax) vmax = volumes[i];
    const vspan = vmax - 0.8 || 1;
    const scale = res / 1024;
    function inLake(idx) {
      if (!lakeMask) return false;
      const node = nodes[idx];
      const px = Math.min(res - 1, Math.max(0, Math.floor(node.x)));
      const py = Math.min(res - 1, Math.max(0, Math.floor(node.y)));
      return lakeMask[py * res + px] === 255;
    }
    const riverPoints = terrain.riverPoints;
    const riverOffsets = terrain.riverPointOffsets;
    function traceRiver(i) {
      const edge = rivers[i];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      ctx.moveTo(a.x, a.y);
      if (riverPoints && riverOffsets && riverOffsets.length > i + 1) {
        for (let k = riverOffsets[i]; k < riverOffsets[i + 1]; k++) {
          ctx.lineTo(riverPoints[k * 2], riverPoints[k * 2 + 1]);
        }
      }
      ctx.lineTo(b.x, b.y);
    }
    function isVisible(i) {
      return !display || display[i] !== 0;
    }
    ctx.lineCap = 'round';
    if (riverMode) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(70,130,200,0.30)';
      ctx.lineWidth = Math.max(0.4, 0.5 * scale);
      for (let i = 0; i < rivers.length; i++) {
        if (inLake(rivers[i][0]) || inLake(rivers[i][1])) continue;
        traceRiver(i);
      }
      ctx.stroke();
    } else if (brooksMode) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(150,195,240,0.34)';
      ctx.lineWidth = Math.max(0.45, 0.75 * scale);
      for (let i = 0; i < rivers.length; i++) {
        if (isVisible(i) || !order || order[i] !== 1) continue;
        if (inLake(rivers[i][0]) || inLake(rivers[i][1])) continue;
        traceRiver(i);
      }
      ctx.stroke();
    }
    for (let i = 0; i < rivers.length; i++) {
      if (!riverMode && !isVisible(i)) continue;
      const edge = rivers[i];
      if (inLake(edge[0]) || inLake(edge[1])) continue;
      const v = (volumes[edge[0]] + volumes[edge[1]]) * 0.5;
      let k = (v - 0.8) / vspan;
      if (k < 0) k = 0;
      if (k > 1) k = 1;
      k = Math.sqrt(k);
      if (k < (riverMode ? 0.04 : 0.06)) continue;
      ctx.beginPath();
      const edgeOrder = order ? order[i] : 1;
      const orderBoost = edgeOrder >= 4 ? 0.10 : (edgeOrder >= 3 ? 0.05 : 0);
      const alpha = Math.min(1, (riverMode ? 0.45 + 0.55 * k : 0.28 + 0.55 * k) + orderBoost);
      ctx.strokeStyle = 'rgba(110,175,250,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.5, (riverMode ? 0.5 + 2.8 * k : 0.45 + 1.9 * k) * scale);
      traceRiver(i);
      ctx.stroke();
    }
  }

  function rampColor(value, lo, hi, stops) {
    let t = hi > lo ? (value - lo) / (hi - lo) : 0;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    const scaled = t * (stops.length - 1);
    const index = Math.min(stops.length - 2, Math.floor(scaled));
    const k = scaled - index;
    const a = stops[index];
    const b = stops[index + 1];
    return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  }

  function legendGradient(title, stops, lo, hi, mean, unit) {
    const css = stops.map(function (c, i) {
      return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ') '
        + (i / (stops.length - 1) * 100).toFixed(0) + '%';
    }).join(', ');
    return '<span class="legend-title">' + title + '</span>'
      + '<span>' + lo + '</span>'
      + '<span class="legend-gradient" style="background:linear-gradient(90deg,' + css + ')"></span>'
      + '<span>' + hi + (unit ? ' ' + unit : '') + '</span>'
      + '<span>Ø ' + mean + '</span>';
  }

  function updateLegend(view) {
    if (!legendEl) return;
    if (view === 'aoi') {
      const aoi = aoiCache && aoiCache.aoi;
      if (!aoi) {
        legendEl.hidden = true;
        legendEl.innerHTML = '';
        return;
      }
      const m = aoi.metrics;
      const mode = aoiState.shade === 'height' ? 'Höhen-Farben' : 'Hillshade';
      legendEl.innerHTML = legendGradient('AOI-Höhe · ' + mode, HEIGHT_SHADE_STOPS,
        Math.round(m.heightMin) + ' m', Math.round(m.heightMax) + ' m',
        Math.round((m.heightMin + m.heightMax) * 0.5) + ' m', '')
        + '<span class="legend-swatch">Rauheit ' + m.roughnessM.toFixed(2)
        + ' m · Struktur ' + m.structureRms.toFixed(2) + ' m</span>';
      legendEl.hidden = false;
      return;
    }
    if (view === 'chunk') {
      const chunk = chunkCache && chunkCache.aoi;
      if (!chunk) {
        legendEl.hidden = true;
        legendEl.innerHTML = '';
        return;
      }
      if (chunkState.view === 'material') {
        let html = '<span class="legend-title">Material · Chunk '
          + chunkState.x + ',' + chunkState.y + '</span>';
        for (let i = 0; i < chunk.materialNames.length; i++) {
          const color = chunk.materialColors[i];
          const share = chunk.materialFractions[i] || 0;
          html += '<span class="legend-swatch"><i style="background:rgb('
            + color[0] + ',' + color[1] + ',' + color[2] + ')"></i>'
            + chunk.materialNames[i] + ' ' + (share * 100).toFixed(1) + ' %</span>';
        }
        html += '<span class="legend-swatch">Biomasse '
          + (chunk.metrics.biomass * 100).toFixed(1) + ' %</span>';
        legendEl.innerHTML = html;
        legendEl.hidden = false;
        return;
      }
      const metrics = chunk.metrics;
      legendEl.innerHTML = legendGradient('Chunk-Höhe · Relieffarben',
        HEIGHT_SHADE_STOPS,
        Math.round(metrics.heightMin) + ' m', Math.round(metrics.heightMax) + ' m',
        Math.round((metrics.heightMin + metrics.heightMax) * 0.5) + ' m', '')
        + '<span class="legend-swatch">Rauheit ' + metrics.roughnessM.toFixed(2)
        + ' m · Wasser ' + (metrics.waterShare * 100).toFixed(1) + ' %</span>';
      legendEl.hidden = false;
      return;
    }
    if (CLIMATE_VIEWS.indexOf(view) < 0 || !cache || !cache.climate) {
      legendEl.hidden = true;
      legendEl.innerHTML = '';
      return;
    }
    const climate = cache.climate;
    const m = climate.metrics;
    let html = '';
    if (view === 'temperature') {
      html = legendGradient('Temperatur Jahresmittel',
        [[44, 62, 143], [74, 163, 217], [126, 207, 170], [247, 213, 92],
          [233, 143, 74], [196, 58, 48]],
        m.tempMeanMin.toFixed(1) + ' °C', m.tempMeanMax.toFixed(1) + ' °C',
        m.tempMeanAvg.toFixed(1) + ' °C', '');
    } else if (view === 'precipitation') {
      html = legendGradient('Niederschlag',
        [[214, 196, 150], [186, 168, 118], [128, 166, 146], [66, 140, 160],
          [46, 100, 150], [28, 58, 120]],
        Math.round(m.precipMin) + ' mm', Math.round(m.precipMax) + ' mm',
        Math.round(m.precipAvg) + ' mm', '/ Jahr');
    } else if (view === 'moisture') {
      html = legendGradient('Feuchte',
        [[196, 178, 128], [160, 178, 126], [96, 166, 136], [52, 132, 160],
          [30, 76, 132]],
        'trocken ' + m.moistureMin.toFixed(2), 'feucht ' + m.moistureMax.toFixed(2),
        m.moistureAvg.toFixed(2), '');
    }
    if (view === 'biome') {
      html = '<span class="legend-title">Biome</span>';
      for (let i = 0; i < climate.biomeNames.length; i++) {
        const count = m.biomeCounts[i];
        html += '<span class="legend-swatch"><i style="background:' + climate.biomeColors[i]
          + '"></i>' + climate.biomeNames[i] + ' ' + count + '</span>';
      }
    } else if (view === 'vegetation') {
      html = '<span class="legend-title">Vegetation</span>';
      for (let i = 0; i < climate.vegetationNames.length; i++) {
        const count = m.vegetationCounts[i];
        html += '<span class="legend-swatch"><i style="background:' + climate.vegetationColors[i]
          + '"></i>' + climate.vegetationNames[i] + ' ' + count + '</span>';
      }
      html += '<span class="legend-swatch"><i style="background:#ebe1be"></i>Baumgrenze</span>';
    }
    legendEl.innerHTML = html;
    legendEl.hidden = false;
  }

  function drawClimate(entry, view) {
    const climate = entry.climate;
    const terrain = entry.terrain;
    const res = entry.res;
    const mask = terrain.mask;
    const lakeMask = terrain.lakeMask;
    const grid = terrain.heightGrid;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(res, res);
    const data = img.data;
    const m = climate.metrics;
    const tempStops = [[44, 62, 143], [74, 163, 217], [126, 207, 170],
      [247, 213, 92], [233, 143, 74], [196, 58, 48]];
    const precipStops = [[214, 196, 150], [186, 168, 118], [128, 166, 146],
      [66, 140, 160], [46, 100, 150], [28, 58, 120]];
    const moistStops = [[196, 178, 128], [160, 178, 126], [96, 166, 136],
      [52, 132, 160], [30, 76, 132]];
    const relief = 30 * res / 512;
    const alt = 35 * Math.PI / 180;
    const az = 315 * Math.PI / 180;
    const lx = Math.cos(alt) * Math.sin(az);
    const ly = Math.cos(alt) * Math.cos(az);
    const lz = Math.sin(alt);
    for (let y = 0; y < res; y++) {
      const row = y * res;
      for (let x = 0; x < res; x++) {
        const idx = row + x;
        const yUp = y > 0 ? idx - res : idx;
        const yDn = y < res - 1 ? idx + res : idx;
        const o = idx * 4;
        if (!mask[idx] || (lakeMask && lakeMask[idx])) {
          data[o] = 30;
          data[o + 1] = 48;
          data[o + 2] = 72;
          data[o + 3] = 255;
          continue;
        }
        let rgb;
        let factor = 1;
        if (view === 'temperature') {
          rgb = rampColor(climate.temperature[idx], m.tempMeanMin, m.tempMeanMax, tempStops);
        } else if (view === 'precipitation') {
          rgb = rampColor(climate.precipitation[idx], m.precipMin, m.precipMax, precipStops);
        } else if (view === 'moisture') {
          rgb = rampColor(climate.moisture[idx], m.moistureMin, m.moistureMax, moistStops);
        } else if (view === 'biome') {
          rgb = climate.biomeRgb[climate.biome[idx]];
          factor = 1.00;
        } else {
          const veg = climate.vegetation[idx];
          rgb = climate.vegetationRgb[veg];
          if (veg >= 3 && veg <= 11) {
            factor = 0.58 + 0.42 * climate.vegetationDensity[idx];
          }
          if ((x + 1 < res && mask[idx + 1] && !(lakeMask && lakeMask[idx + 1])
            && climate.treeLineMask[idx + 1] !== climate.treeLineMask[idx])
            || (y + 1 < res && mask[idx + res] && !(lakeMask && lakeMask[idx + res])
              && climate.treeLineMask[idx + res] !== climate.treeLineMask[idx])) {
            rgb = [235, 225, 190];
            factor = 1;
          }
        }
        const xL = x > 0 ? idx - 1 : idx;
        const xR = x < res - 1 ? idx + 1 : idx;
        const dzdx = (grid[xR] - grid[xL]) * 0.5 * relief;
        const dzdn = (grid[yUp] - grid[yDn]) * 0.5 * relief;
        const nx = -dzdx;
        const ny = -dzdn;
        const len = Math.sqrt(nx * nx + ny * ny + 1);
        let dot = (nx * lx + ny * ly + lz) / len;
        if (dot < 0) dot = 0;
        let shade;
        if (view === 'biome') shade = 0.90 + 0.16 * dot;
        else if (view === 'vegetation') shade = 0.86 + 0.20 * dot;
        else shade = 0.82 + 0.28 * dot;
        if (shade < 0.58) shade = 0.58;
        if (shade > 1.10) shade = 1.10;
        const k = factor * shade;
        data[o] = Math.min(255, Math.max(0, rgb[0] * k));
        data[o + 1] = Math.min(255, Math.max(0, rgb[1] * k));
        data[o + 2] = Math.min(255, Math.max(0, rgb[2] * k));
        data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function aoiKeyFor(entry) {
    return [
      entry.terrain.hash || '',
      entry.climate ? entry.climate.hash : '',
      aoiState.cx.toFixed(8),
      aoiState.cy.toFixed(8),
      aoiState.size,
      aoiState.microrelief.toFixed(4),
      aoiState.structure.toFixed(4),
      aoiState.fbm.toFixed(4),
      aoiState.ridge.toFixed(4),
      aoiState.valleyStrength.toFixed(4),
      aoiState.billow.toFixed(4),
      aoiState.warp.toFixed(4),
      aoiState.erosion.toFixed(4),
      aoiState.iters,
      aoiState.riverDepth.toFixed(4),
      aoiState.riverDepthMax.toFixed(2),
      aoiState.hardness.toFixed(4),
      aoiState.sediment.toFixed(4),
      aoiState.talus.toFixed(4),
      aoiState.deposition.toFixed(4),
      aoiState.smooth.toFixed(4),
    aoiState.smoothRadius,
    aoiState.valley.toFixed(4),
    aoiState.cutoff.toFixed(3),
    aoiState.riverWidth.toFixed(3),
    aoiState.densityMinOrder,
      aoiState.densityScoreMin.toFixed(4),
      aoiState.riverProfile ? 1 : 0,
      aoiState.riverZone.toFixed(2),
      aoiState.riverCoreMin.toFixed(2),
      aoiState.riverCoreMax.toFixed(2),
      aoiState.riverGate,
      aoiState.riverNodeExclusion.toFixed(2),
      aoiState.riverProfileDrop.toFixed(3),
      aoiState.riverPipeline,
    ].join('|');
  }

  function ensureAoi(entry) {
    const key = aoiKeyFor(entry);
    if (aoiCache && aoiCache.key === key) return aoiCache.aoi;
    const aoi = AOI_API.buildAOI({
      terrain: entry.terrain,
      nodes: entry.graph.nodes,
      climate: entry.climate,
      seed: entry.seed,
      cx: aoiState.cx,
      cy: aoiState.cy,
      size: aoiState.size,
      microreliefMeters: aoiState.microrelief,
      structureStrength: aoiState.structure,
      structureFbmStrength: aoiState.fbm,
      structureRidgeStrength: aoiState.ridge,
      structureValleyStrength: aoiState.valleyStrength,
      structureBillowStrength: aoiState.billow,
      structureWarpStrength: aoiState.warp,
      erosionStrength: aoiState.erosion,
      erosionIterations: aoiState.iters,
      riverDepthScale: aoiState.riverDepth,
      riverDepthMaxM: aoiState.riverDepthMax,
      erosionHardness: aoiState.hardness,
      sedimentCapacityM: aoiState.sediment,
      talusStrength: aoiState.talus,
      depositionStrength: aoiState.deposition,
      smoothStrength: aoiState.smooth,
      smoothRadius: aoiState.smoothRadius,
      valleyBlendStrength: aoiState.valley,
      terrainCutoffM: aoiState.cutoff,
      riverWidthScale: aoiState.riverWidth,
      riverDensityMinOrder: aoiState.densityMinOrder,
      riverDensityScoreMin: aoiState.densityScoreMin,
      riverProfileCarve: aoiState.riverProfile,
      riverCarveZoneFactor: aoiState.riverZone,
      riverCarveCoreMinM: aoiState.riverCoreMin,
      riverCarveCoreMaxM: aoiState.riverCoreMax,
      riverCrossingGate: aoiState.riverGate,
      riverCrossingNodeExclusionM: aoiState.riverNodeExclusion,
      riverProfileMinDropM: aoiState.riverProfileDrop,
      riverPipeline: aoiState.riverPipeline,
    });
    aoiCache = { key: key, aoi: aoi };
    return aoi;
  }

  function paintAoi(aoi, target, options) {
    const settings = options || {};
    const size = aoi.size;
    const maxView = settings.maxSize || 1024;
    const view = size > maxView ? maxView : size;
    const coordScale = view / size;
    if (target.width !== view || target.height !== view) {
      target.width = view;
      target.height = view;
    }
    const ctx = target.getContext('2d');
    const img = ctx.createImageData(view, view);
    const data = img.data;
    const sourceHeight = aoi.height;
    const sourceWater = aoi.water;
    const sourceBase = aoi.baseHeight;
    let height = sourceHeight;
    let water = sourceWater;
    let baseHeight = sourceBase;
    const seaLevel = aoi.params.seaLevelMeters;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < sourceHeight.length; i++) {
      if (sourceWater[i]) continue;
      if (sourceHeight[i] < lo) lo = sourceHeight[i];
      if (sourceHeight[i] > hi) hi = sourceHeight[i];
    }
    if (!(hi > lo)) {
      lo = aoi.metrics.baseMin;
      hi = aoi.metrics.baseMax > lo ? aoi.metrics.baseMax : lo + 1;
    }
    if (view !== size) {
      height = new Float32Array(view * view);
      water = new Uint8Array(view * view);
      baseHeight = new Float32Array(view * view);
      const scale = size / view;
      for (let y = 0; y < view; y++) {
        const sy = (y + 0.5) * scale - 0.5;
        const y0 = Math.max(0, Math.min(size - 1, Math.floor(sy)));
        const y1 = Math.min(size - 1, y0 + 1);
        const fy = sy - y0;
        const wy = Math.max(0, Math.min(size - 1, Math.round(sy)));
        for (let x = 0; x < view; x++) {
          const sx = (x + 0.5) * scale - 0.5;
          const x0 = Math.max(0, Math.min(size - 1, Math.floor(sx)));
          const x1 = Math.min(size - 1, x0 + 1);
          const fx = sx - x0;
          const wx = Math.max(0, Math.min(size - 1, Math.round(sx)));
          const i00 = y0 * size + x0;
          const i10 = y0 * size + x1;
          const i01 = y1 * size + x0;
          const i11 = y1 * size + x1;
          const target_i = y * view + x;
          const h0 = sourceHeight[i00] + (sourceHeight[i10] - sourceHeight[i00]) * fx;
          const h1 = sourceHeight[i01] + (sourceHeight[i11] - sourceHeight[i01]) * fx;
          height[target_i] = h0 + (h1 - h0) * fy;
          const b0 = sourceBase[i00] + (sourceBase[i10] - sourceBase[i00]) * fx;
          const b1 = sourceBase[i01] + (sourceBase[i11] - sourceBase[i01]) * fx;
          baseHeight[target_i] = b0 + (b1 - b0) * fy;
          water[target_i] = sourceWater[wy * size + wx];
        }
      }
    }
    const span = hi - lo || 1;
    const shadeHeight = aoi.shadeHeight && view === size
      ? aoi.shadeHeight : smoothField(height, view);
    const shadeBase = aoi.shadeBase && view === size
      ? aoi.shadeBase : smoothField(baseHeight, view);
    const baseExaggeration = 2;
    const detailExaggeration = 12;
    const alt = 35 * Math.PI / 180;
    const az = 315 * Math.PI / 180;
    const lx = Math.cos(alt) * Math.sin(az);
    const ly = Math.cos(alt) * Math.cos(az);
    const lz = Math.sin(alt);
    for (let y = 0; y < view; y++) {
      const row = y * view;
      for (let x = 0; x < view; x++) {
        const idx = row + x;
        const yUp = y > 0 ? idx - view : idx;
        const yDn = y < view - 1 ? idx + view : idx;
        const o = idx * 4;
        if (water[idx]) {
          const lake = baseHeight[idx] > seaLevel + 1e-4;
          data[o] = lake ? 38 : 26;
          data[o + 1] = lake ? 96 : 62;
          data[o + 2] = lake ? 150 : 104;
          data[o + 3] = 255;
          continue;
        }
        const t = (height[idx] - lo) / span;
        let shade = 1;
        let col;
        if (settings.shade === 'height') {
          col = heightColor(t);
        } else {
          const xL = x > 0 ? idx - 1 : idx;
          const xR = x + 1 < view ? idx + 1 : idx;
          let dzdx = (shadeBase[xR] - shadeBase[xL]) * 0.5 * baseExaggeration;
          let dzdn = (shadeBase[yUp] - shadeBase[yDn]) * 0.5 * baseExaggeration;
          let nx = -dzdx;
          let ny = -dzdn;
          let len = Math.sqrt(nx * nx + ny * ny + 1);
          let dotBase = (nx * lx + ny * ly + lz) / len;
          if (dotBase < 0) dotBase = 0;
          dzdx = ((shadeHeight[xR] - shadeBase[xR])
            - (shadeHeight[xL] - shadeBase[xL])) * 0.5 * detailExaggeration;
          dzdn = ((shadeHeight[yUp] - shadeBase[yUp])
            - (shadeHeight[yDn] - shadeBase[yDn])) * 0.5 * detailExaggeration;
          nx = -dzdx;
          ny = -dzdn;
          len = Math.sqrt(nx * nx + ny * ny + 1);
          let dotDetail = (nx * lx + ny * ly + lz) / len;
          if (dotDetail < 0) dotDetail = 0;
          shade = 0.34 + 0.44 * dotBase + 0.32 * dotDetail;
          if (shade < 0.20) shade = 0.20;
          if (shade > 1.20) shade = 1.20;
          col = terrainColor(t);
        }
        const dither = AOI_API.dither(x, y) * AOI_API.ditherAmplitude;
        data[o] = Math.min(255, Math.max(0, col[0] * shade * 255 + dither));
        data[o + 1] = Math.min(255, Math.max(0, col[1] * shade * 255 + dither));
        data[o + 2] = Math.min(255, Math.max(0, col[2] * shade * 255 + dither));
        data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    let vmax = 0;
    for (let i = 0; i < aoi.rivers.length; i++) {
      if (aoi.rivers[i].volume > vmax) vmax = aoi.rivers[i].volume;
    }
    ctx.lineCap = 'round';
    function strokeAoiRiver(river, alpha, width, scaled) {
      const s = scaled ? coordScale : 1;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(110,180,255,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = width;
      if (river.points && river.points.length >= 4) {
        ctx.moveTo(river.points[0] * s, river.points[1] * s);
        for (let p = 2; p < river.points.length; p += 2) {
          ctx.lineTo(river.points[p] * s, river.points[p + 1] * s);
        }
      } else {
        ctx.moveTo(river.ax * s, river.ay * s);
        ctx.lineTo(river.bx * s, river.by * s);
      }
      ctx.stroke();
    }
    if (brooksMode) {
      for (let i = 0; i < aoi.rivers.length; i++) {
        const river = aoi.rivers[i];
        if (river.display !== 0 || river.order !== 1) continue;
        strokeAoiRiver(river, 0.30, Math.max(0.6, 0.9) * coordScale, true);
      }
    }
    for (let i = 0; i < aoi.rivers.length; i++) {
      const river = aoi.rivers[i];
      if (!riverMode && river.display === 0) continue;
      const k = vmax > 0 ? Math.sqrt(river.volume / vmax) : 0;
      const lineWidth = aoi.params.riverWidthPhysical
        ? Math.max(0.8, river.width) * coordScale
        : Math.max(0.6, 0.8 + 3.2 * k) * coordScale;
      strokeAoiRiver(river, 0.32 + 0.55 * k, lineWidth, true);
    }
    for (let y = 0; y < view; y++) {
      const row = y * view;
      let x = 0;
      while (x < view) {
        const idx = row + x;
        if (!water[idx]) {
          x++;
          continue;
        }
        const lake = baseHeight[idx] > seaLevel + 1e-4;
        let end = x + 1;
        while (end < view && water[row + end]
          && (baseHeight[row + end] > seaLevel + 1e-4) === lake) {
          end++;
        }
        ctx.fillStyle = lake ? 'rgb(38,96,150)' : 'rgb(26,62,104)';
        ctx.fillRect(x, y, end - x, 1);
        x = end;
      }
    }
    const raster = aoi.chunkRaster;
    if (raster && settings.grid) {
      ctx.strokeStyle = 'rgba(233,161,74,0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < raster.boundariesX.length; i++) {
        const px = Math.round(raster.boundariesX[i] * coordScale) - 0.5;
        if (px < 0 || px > view) continue;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, view);
      }
      for (let i = 0; i < raster.boundariesY.length; i++) {
        const py = Math.round(raster.boundariesY[i] * coordScale) - 0.5;
        if (py < 0 || py > view) continue;
        ctx.moveTo(0, py);
        ctx.lineTo(view, py);
      }
      ctx.stroke();
    }
  }

  function drawAOI(entry) {
    const aoi = ensureAoi(entry);
    canvas.style.width = (aoi.size === 256 ? 512 : Math.min(aoi.size, 1024)) + 'px';
    paintAoi(aoi, canvas, { grid: aoiState.chunkGrid, shade: aoiState.shade });
    updateLegend('aoi');
    return aoi;
  }

  function formatAoiCoord(value) {
    return String(Math.round(value * 10) / 10);
  }

  function syncAoiControls() {
    const limit = cache ? cache.res : initialAoiRes;
    if (aoiSizeEl) aoiSizeEl.value = String(aoiState.size);
    if (aoiCxEl) {
      aoiCxEl.max = String(limit);
      aoiCxEl.value = formatAoiCoord(aoiState.cx);
    }
    if (aoiCyEl) {
      aoiCyEl.max = String(limit);
      aoiCyEl.value = formatAoiCoord(aoiState.cy);
    }
    if (aoiMicroEl) aoiMicroEl.value = aoiState.microrelief;
    setOutput(aoiMicroOut, aoiState.microrelief.toFixed(2) + ' m');
    if (aoiStructureEl) aoiStructureEl.value = aoiState.structure;
    setOutput(aoiStructureOut, aoiState.structure.toFixed(2) + '×');
    if (aoiFbmEl) aoiFbmEl.value = aoiState.fbm;
    setOutput(aoiFbmOut, aoiState.fbm.toFixed(2));
    if (aoiRidgeEl) aoiRidgeEl.value = aoiState.ridge;
    setOutput(aoiRidgeOut, aoiState.ridge.toFixed(2));
    if (aoiValleyStrengthEl) aoiValleyStrengthEl.value = aoiState.valleyStrength;
    setOutput(aoiValleyStrengthOut, aoiState.valleyStrength.toFixed(2));
    if (aoiBillowEl) aoiBillowEl.value = aoiState.billow;
    setOutput(aoiBillowOut, aoiState.billow.toFixed(2));
    if (aoiWarpEl) aoiWarpEl.value = aoiState.warp;
    setOutput(aoiWarpOut, aoiState.warp.toFixed(2));
    if (aoiErosionEl) aoiErosionEl.value = aoiState.erosion;
    setOutput(aoiErosionOut, aoiState.erosion.toFixed(2));
    if (aoiItersEl) aoiItersEl.value = aoiState.iters;
    setOutput(aoiItersOut, String(aoiState.iters));
    if (aoiRiverDepthEl) aoiRiverDepthEl.value = aoiState.riverDepth;
    setOutput(aoiRiverDepthOut, aoiState.riverDepth.toFixed(2) + '×');
    if (aoiHardnessEl) aoiHardnessEl.value = aoiState.hardness;
    setOutput(aoiHardnessOut, aoiState.hardness.toFixed(2));
    if (aoiSedimentEl) aoiSedimentEl.value = aoiState.sediment;
    setOutput(aoiSedimentOut, aoiState.sediment.toFixed(2) + ' m');
    if (aoiTalusEl) aoiTalusEl.value = aoiState.talus;
    setOutput(aoiTalusOut, aoiState.talus.toFixed(2));
    if (aoiDepositionEl) aoiDepositionEl.value = aoiState.deposition;
    setOutput(aoiDepositionOut, aoiState.deposition.toFixed(2));
    if (aoiSmoothEl) aoiSmoothEl.value = aoiState.smooth;
    setOutput(aoiSmoothOut, aoiState.smooth.toFixed(2));
    if (aoiSmoothRadiusEl) aoiSmoothRadiusEl.value = aoiState.smoothRadius;
    setOutput(aoiSmoothRadiusOut, aoiState.smoothRadius + ' px');
    if (aoiValleyEl) aoiValleyEl.value = aoiState.valley;
    setOutput(aoiValleyOut, aoiState.valley.toFixed(2));
    if (aoiCutoffEl) aoiCutoffEl.value = aoiState.cutoff;
    setOutput(aoiCutoffOut, aoiState.cutoff > 0 ? aoiState.cutoff + ' m' : 'aus');
    if (aoiRiverWidthEl) aoiRiverWidthEl.value = aoiState.riverWidth;
    setOutput(aoiRiverWidthOut, aoiState.riverWidth > 0
      ? aoiState.riverWidth.toFixed(2) + '×' : 'neutral');
    if (aoiDensityEl) aoiDensityEl.value = aoiState.densityMinOrder;
    setOutput(aoiDensityOut, 'O' + aoiState.densityMinOrder);
    if (aoiShadeEl) aoiShadeEl.value = aoiState.shade;
  }

  function showAoiStatus(entry, aoi) {
    aoiState.cx = aoi.cx;
    aoiState.cy = aoi.cy;
    syncAoiControls();
    const metrics = aoi.metrics;
    const mpp = worldMpp(entry);
    const raster = aoi.chunkRaster;
    statsEl.textContent = 'AOI cx ' + aoi.cx.toFixed(1) + ' px ('
      + (aoi.cx * mpp).toFixed(1) + ' m) · cy ' + aoi.cy.toFixed(1) + ' px ('
      + (aoi.cy * mpp).toFixed(1) + ' m)'
      + ' · ' + aoi.size + '² (' + aoi.size + ' m)'
      + (raster ? ' · Chunks ' + raster.countX + '×' + raster.countY
        + ' (' + raster.meters + ' m nominal)' : '')
      + ' · Mikrorelief ' + aoi.params.microreliefMeters.toFixed(2) + ' m'
      + ' · Struktur ' + aoi.params.structureStrength.toFixed(2) + '×'
      + ' (FBM ' + (metrics.structureFbmShare * 100).toFixed(0) + ' %'
      + ' · Ridge ' + (metrics.structureRidgeShare * 100).toFixed(0) + ' %'
      + ' · Valley ' + (metrics.structureValleyShare * 100).toFixed(0) + ' %'
      + ' · Warp ' + aoi.params.structureWarpStrength.toFixed(2) + ')'
      + ' · Rücken ' + (metrics.ridgeShare * 100).toFixed(1) + ' %'
      + ' · Täler ' + (metrics.valleyShare * 100).toFixed(1) + ' %'
      + ' · Erosion ' + aoi.params.erosionStrength.toFixed(2)
      + ' × ' + aoi.params.erosionIterations + ' Iter.'
      + ' · Flusstiefe ' + aoi.params.riverDepthScale.toFixed(2) + '×'
      + '/' + aoi.params.riverDepthMaxM.toFixed(0) + ' m'
      + ' · Härte ' + aoi.params.erosionHardness.toFixed(2)
      + ' · Sediment ' + aoi.params.sedimentCapacityM.toFixed(2) + ' m'
      + ' · Talus ' + aoi.params.talusStrength.toFixed(2)
      + ' · Deposition ' + aoi.params.depositionStrength.toFixed(2)
      + ' · Glättung ' + aoi.params.smoothStrength.toFixed(2)
      + '/' + aoi.params.smoothRadius + ' px'
      + ' · Talrand ' + aoi.params.valleyBlendStrength.toFixed(2)
      + ' · Cutoff ' + (aoi.params.terrainCutoffM > 0
        ? aoi.params.terrainCutoffM.toFixed(0) + ' m' : 'aus')
      + ' · Flussbreite ' + (aoi.params.riverWidthPhysical
        ? aoi.params.riverWidthScale.toFixed(2) + '×' : 'neutral')
      + ' · Dichte O' + aoi.params.riverDensityMinOrder
      + ' · Rauheit ' + metrics.roughnessM.toFixed(2) + ' m'
      + ' · HF ' + metrics.highFreqRms.toFixed(3) + ' m'
      + ' · Löcher ' + metrics.holeCount
      + ' · Detail max ' + metrics.detailMax.toFixed(2) + ' m'
      + ' · Einschnitt max ' + metrics.incisionMaxM.toFixed(2) + ' m'
      + ' · Haupt ' + metrics.incisionMainMaxM.toFixed(2) + ' m'
      + ' · Bach ' + metrics.incisionBrookMaxM.toFixed(2) + ' m'
      + ' · Hash ' + aoi.hash + ' · ' + formatMs(aoi.buildMs)
      + ' · Basis ' + metrics.baseMin.toFixed(1) + '..' + metrics.baseMax.toFixed(1) + ' m'
      + ' · Wasser ' + (metrics.waterShare * 100).toFixed(2) + ' %'
      + ' · Flüsse ' + metrics.riverCount + ' · Seen ' + metrics.lakeCount
      + ' · Sinuosität Ø ' + metrics.riverSinuosityMean.toFixed(2)
      + ' (' + (metrics.riverSinuosityNaturalMin !== undefined
        ? metrics.riverSinuosityNaturalMin : metrics.riverSinuosityMin).toFixed(2)
      + '–' + (metrics.riverSinuosityNaturalMax !== undefined
        ? metrics.riverSinuosityNaturalMax : metrics.riverSinuosityMax).toFixed(2) + ')'
      + ' · Klippen ' + (metrics.cliffShare * 100).toFixed(1) + ' %'
      + ' · Steil ' + (metrics.steepShare * 100).toFixed(1) + ' %'
      + ' · Sediment max ' + metrics.sedimentMaxM.toFixed(2) + ' m'
      + ' · Rinnen O1 ' + metrics.incisionOrder1MaxM.toFixed(2) + ' m'
      + ' · Aktiv ' + metrics.incisionActiveMaxM.toFixed(2) + ' m'
      + ' · Sichtbar ' + metrics.visibleRiverCount + ' ('
      + (metrics.visibleRiverShare * 100).toFixed(1) + ' % · '
      + metrics.visibleRiverDensity.toFixed(1) + ' m/1000 m²)'
      + ' · Kreuzungen AOI ' + metrics.aoiRiverCrossings
      + ' · Korridor ' + metrics.aoiRiverCorridorConflicts
      + ' · Profil auf ' + (metrics.riverProfileUpwardSegments || 0)
      + ' · V-Kerben ' + ((metrics.riverCarveVNotchShare || 0) * 100).toFixed(1) + ' %'
      + ' · Falloff ' + (metrics.riverCarveFalloffMeanM || 0).toFixed(1) + ' m'
      + ' · Kernbett ' + (metrics.riverCarveCoreDepthMeanM || 0).toFixed(2) + ' m'
      + ' · Wasser-Tiefe Ø ' + (metrics.riverWaterDepthMeanM || 0).toFixed(2) + ' m'
      + ' · Wasser-Stufe ' + (metrics.riverWaterBlendStepMaxM || 0).toFixed(3) + ' m'
      + ' · Wasser-Varianz ' + (metrics.riverWaterSectionVarianceMaxM || 0).toFixed(4)
      + ' · Splits ' + (metrics.riverSplits || 0)
      + ' · Seed ' + entry.seed;
    document.body.dataset.view = 'aoi';
    document.body.dataset.aoiCx = aoi.cx.toFixed(2);
    document.body.dataset.aoiCy = aoi.cy.toFixed(2);
    document.body.dataset.aoiCxM = (aoi.cx * mpp).toFixed(2);
    document.body.dataset.aoiCyM = (aoi.cy * mpp).toFixed(2);
    document.body.dataset.aoiMetersPerPixel = mpp.toFixed(6);
    document.body.dataset.aoiSampleSpacingM = aoi.params.sampleSpacingM.toFixed(6);
    document.body.dataset.aoiSize = String(aoi.size);
    document.body.dataset.aoiHash = aoi.hash;
    document.body.dataset.aoiBuildMs = String(Math.round(aoi.buildMs));
    document.body.dataset.aoiMicrorelief = aoi.params.microreliefMeters.toFixed(2);
    document.body.dataset.aoiStructureStrength = metrics.structureActive
      ? aoi.params.structureStrength.toFixed(2) : '0.00';
    document.body.dataset.aoiStructureFbm = aoi.params.structureFbmStrength.toFixed(2);
    document.body.dataset.aoiStructureRidge = aoi.params.structureRidgeStrength.toFixed(2);
    document.body.dataset.aoiStructureValleyStrength =
      aoi.params.structureValleyStrength.toFixed(2);
    document.body.dataset.aoiStructureBillow = aoi.params.structureBillowStrength.toFixed(2);
    document.body.dataset.aoiStructureWarp = aoi.params.structureWarpStrength.toFixed(2);
    document.body.dataset.aoiStructureFbmShare =
      (metrics.structureFbmShare * 100).toFixed(2);
    document.body.dataset.aoiStructureRidgeShare =
      (metrics.structureRidgeShare * 100).toFixed(2);
    document.body.dataset.aoiStructureValleyShare =
      (metrics.structureValleyShare * 100).toFixed(2);
    document.body.dataset.aoiRidgeShare = (metrics.ridgeShare * 100).toFixed(2);
    document.body.dataset.aoiValleyShare = (metrics.valleyShare * 100).toFixed(2);
    document.body.dataset.aoiDirectionEntropy = metrics.directionEntropy.toFixed(3);
    document.body.dataset.aoiDirectionPeak = metrics.directionPeakShare.toFixed(3);
    document.body.dataset.aoiErosionStrength = aoi.params.erosionStrength.toFixed(2);
    document.body.dataset.aoiErosionIterations = String(aoi.params.erosionIterations);
    document.body.dataset.aoiRiverDepth = aoi.params.riverDepthScale.toFixed(2);
    document.body.dataset.aoiRiverDepthMax = aoi.params.riverDepthMaxM.toFixed(2);
    document.body.dataset.aoiHardness = aoi.params.erosionHardness.toFixed(2);
    document.body.dataset.aoiSediment = aoi.params.sedimentCapacityM.toFixed(2);
    document.body.dataset.aoiTalus = aoi.params.talusStrength.toFixed(2);
    document.body.dataset.aoiDeposition = aoi.params.depositionStrength.toFixed(2);
    document.body.dataset.aoiSmooth = aoi.params.smoothStrength.toFixed(2);
    document.body.dataset.aoiSmoothRadius = String(aoi.params.smoothRadius);
    document.body.dataset.aoiValley = aoi.params.valleyBlendStrength.toFixed(2);
    document.body.dataset.aoiCutoff = aoi.params.terrainCutoffM.toFixed(2);
    document.body.dataset.aoiCutoffActive = metrics.cutoffActive ? '1' : '0';
    document.body.dataset.aoiRiverWidthScale = aoi.params.riverWidthScale.toFixed(2);
    document.body.dataset.aoiRiverWidthPhysical = metrics.riverWidthPhysical ? '1' : '0';
    document.body.dataset.aoiRiverWidthMin = metrics.riverWidthMinM.toFixed(3);
    document.body.dataset.aoiRiverWidthMax = metrics.riverWidthMaxM.toFixed(3);
    document.body.dataset.aoiRiverWidthMean = metrics.riverWidthMeanM.toFixed(3);
    document.body.dataset.aoiRiverWidthOrder1 = metrics.riverWidthOrder1MeanM.toFixed(3);
    document.body.dataset.aoiRiverWidthOrder2 = metrics.riverWidthOrder2MeanM.toFixed(3);
    document.body.dataset.aoiRiverWidthOrder3 = metrics.riverWidthOrder3MeanM.toFixed(3);
    document.body.dataset.aoiRiverWidthMain = metrics.riverWidthMainMeanM.toFixed(3);
    document.body.dataset.aoiRiverWaterSections = String(metrics.riverWaterSectionCount || 0);
    document.body.dataset.aoiRiverWaterVariance =
      (metrics.riverWaterSectionVarianceMaxM || 0).toFixed(4);
    document.body.dataset.aoiRiverWaterStep =
      (metrics.riverWaterBlendStepMaxM || 0).toFixed(4);
    document.body.dataset.aoiRiverWaterDepthMean =
      (metrics.riverWaterDepthMeanM || 0).toFixed(3);
    document.body.dataset.aoiRiverWaterDepthMax =
      (metrics.riverWaterDepthMaxM || 0).toFixed(3);
    document.body.dataset.aoiContourStraight50 = (metrics.contourStraightShare50 * 100).toFixed(2);
    document.body.dataset.aoiContourStraight150 = (metrics.contourStraightShare150 * 100).toFixed(2);
    document.body.dataset.aoiContourTurn = metrics.contourTurnDegPer50m.toFixed(3);
    document.body.dataset.aoiContourReversals = metrics.contourReversalsPer100m.toFixed(3);
    document.body.dataset.aoiHighFreq = metrics.highFreqRms.toFixed(4);
    document.body.dataset.aoiHoles = String(metrics.holeCount);
    document.body.dataset.aoiHoleShare = (metrics.holeShare * 100).toFixed(4);
    document.body.dataset.aoiValleyEdgeSlope = metrics.valleyEdgeSlopeMean.toFixed(4);
    document.body.dataset.aoiCliffSlopeThreshold = metrics.cliffSlopeThreshold.toFixed(2);
    document.body.dataset.aoiDensity = String(aoi.params.riverDensityMinOrder);
    document.body.dataset.aoiDensityScore = aoi.params.riverDensityScoreMin.toFixed(2);
    document.body.dataset.aoiCliffShare = (metrics.cliffShare * 100).toFixed(2);
    document.body.dataset.aoiSteepShare = (metrics.steepShare * 100).toFixed(2);
    document.body.dataset.aoiSedimentMax = metrics.sedimentMaxM.toFixed(3);
    document.body.dataset.aoiIncisionOrder1 = metrics.incisionOrder1MaxM.toFixed(3);
    document.body.dataset.aoiIncisionActive = metrics.incisionActiveMaxM.toFixed(3);
    document.body.dataset.aoiVisibleDensity = metrics.visibleRiverDensity.toFixed(3);
    document.body.dataset.aoiVisibleRivers = String(metrics.visibleRiverCount);
    document.body.dataset.aoiVisibleShare = (metrics.visibleRiverShare * 100).toFixed(2);
    document.body.dataset.aoiCrossings = String(metrics.aoiRiverCrossings);
    document.body.dataset.aoiCrossingMinClearance = metrics.aoiRiverMinClearanceM.toFixed(3);
    document.body.dataset.aoiCorridorConflicts = String(metrics.aoiRiverCorridorConflicts);
    document.body.dataset.aoiCorridorClearance = metrics.aoiRiverCorridorClearanceM.toFixed(3);
    document.body.dataset.aoiRiverFinalCrossings = String(metrics.aoiRiverFinalCrossings || 0);
    document.body.dataset.aoiRiverFinalSharedCrossings = String(
      metrics.aoiRiverFinalSharedNodeCrossings || 0);
    document.body.dataset.aoiRiverFinalCorridor = String(
      metrics.aoiRiverFinalCorridorConflicts || 0);
    document.body.dataset.aoiRiverProfileUp = String(metrics.riverProfileUpwardSegments || 0);
    document.body.dataset.aoiRiverProfileMaxRise = (metrics.riverProfileMaxRiseM || 0).toFixed(3);
    document.body.dataset.aoiRiverVNotch = (metrics.riverCarveVNotchShare || 0).toFixed(4);
    document.body.dataset.aoiRiverFalloff = (metrics.riverCarveFalloffMeanM || 0).toFixed(2);
    document.body.dataset.aoiRiverCoreDepth = (metrics.riverCarveCoreDepthMeanM || 0).toFixed(2);
    document.body.dataset.aoiRiverInvisibleCut = (metrics.invisibleRiverMaxCutM || 0).toFixed(3);
    document.body.dataset.aoiIncisionMax = metrics.incisionMaxM.toFixed(3);
    document.body.dataset.aoiIncisionMain = metrics.incisionMainMaxM.toFixed(3);
    document.body.dataset.aoiIncisionBrook = metrics.incisionBrookMaxM.toFixed(3);
    document.body.dataset.aoiRiversMain = String(metrics.incisionMainCount);
    document.body.dataset.aoiRiversBrook = String(metrics.incisionBrookCount);
    document.body.dataset.aoiRoughness = metrics.roughnessM.toFixed(3);
    document.body.dataset.aoiStructureRms = metrics.structureRms.toFixed(3);
    document.body.dataset.aoiStructureMax = metrics.structureMax.toFixed(3);
    document.body.dataset.aoiShade = aoiState.shade;
    document.body.dataset.aoiWater = (metrics.waterShare * 100).toFixed(2);
    document.body.dataset.aoiWaterBand = String(metrics.waterBandCells || 0);
    document.body.dataset.aoiWaterBandShare = (metrics.waterBandShare * 100 || 0).toFixed(2);
    document.body.dataset.aoiWaterCoverage = (metrics.waterCoverageSum || 0).toFixed(2);
    document.body.dataset.aoiWaterMinWidth = (metrics.waterBandMinWidthPx || 0).toFixed(2);
    document.body.dataset.aoiWaterIsolated = String(metrics.waterBandIsolatedCells || 0);
    document.body.dataset.aoiWaterNarrow = String(metrics.waterBandNarrowCells || 0);
    document.body.dataset.aoiWaterComponents = String(metrics.waterBandComponents || 0);
    document.body.dataset.aoiWaterLargestShare = (metrics.waterBandLargestShare || 0).toFixed(4);
    document.body.dataset.aoiWaterBedMargin = (metrics.waterBedMarginPx || 0).toFixed(2);
    document.body.dataset.aoiRivers = String(metrics.riverCount);
    document.body.dataset.aoiSinuosity = metrics.riverSinuosityMean.toFixed(3);
    document.body.dataset.aoiSinuosityMin = metrics.riverSinuosityMin.toFixed(3);
    document.body.dataset.aoiSinuosityMax = metrics.riverSinuosityMax.toFixed(3);
    document.body.dataset.aoiConfluenceZones = String(metrics.riverConfluenceZones || 0);
    document.body.dataset.aoiConfluenceSinuosity =
      (metrics.riverConfluenceApproachMean || 0).toFixed(3);
    document.body.dataset.aoiConfluenceSinuosityMedian =
      (metrics.riverConfluenceApproachMedian || 0).toFixed(3);
    document.body.dataset.aoiConfluenceSinuosityMin =
      (metrics.riverConfluenceApproachMin || 0).toFixed(3);
    document.body.dataset.aoiConfluenceNearSinuosity =
      (metrics.riverConfluenceNearMean || 0).toFixed(3);
    document.body.dataset.aoiConfluenceStraight =
      String(metrics.riverConfluenceStraightCount || 0);
    document.body.dataset.aoiConfluenceMergeZones = String(metrics.confluenceZones || 0);
    document.body.dataset.aoiConfluenceMergedCells =
      String(metrics.confluenceMergedCells || 0);
    document.body.dataset.aoiConfluenceAddedCells =
      String(metrics.confluenceAddedCells || 0);
    document.body.dataset.aoiConfluencePoolCells =
      String(metrics.confluencePoolCells || 0);
    document.body.dataset.aoiConfluenceGap = (metrics.confluenceGapMaxPx || 0).toFixed(2);
    document.body.dataset.aoiConfluenceMergedShare =
      (metrics.confluenceMergedShare || 0).toFixed(4);
    document.body.dataset.aoiConfluenceWaterLevelDiff =
      (metrics.confluenceWaterLevelDiffM || 0).toFixed(6);
    document.body.dataset.aoiLakes = String(metrics.lakeCount);
    document.body.dataset.aoiBaseMin = metrics.baseMin.toFixed(2);
    document.body.dataset.aoiBaseMax = metrics.baseMax.toFixed(2);
    document.body.dataset.aoiChunksX = raster ? String(raster.countX) : '';
    document.body.dataset.aoiChunksY = raster ? String(raster.countY) : '';
    document.body.dataset.aoiChunks = raster ? raster.countX + 'x' + raster.countY : '';
  }

  function redrawAoi(entry) {
    if (!entry) return;
    const aoi = draw(entry, 'aoi');
    if (aoi) showAoiStatus(entry, aoi);
  }

  function panAoi(entry, dxMeters, dyMeters) {
    if (!entry) return;
    const mpp = AOI_API.defaults.worldMeters / entry.res;
    aoiState.cx = clampValue(aoiState.cx + dxMeters / mpp, 0, entry.res);
    aoiState.cy = clampValue(aoiState.cy + dyMeters / mpp, 0, entry.res);
    syncAoiControls();
    redrawAoi(entry);
  }

  function setAoiSize(entry, size) {
    aoiState.size = normalizeAoiSize(size);
    syncAoiControls();
    redrawAoi(entry);
  }

  function chunkKeyFor(entry) {
    return [
      entry.terrain.hash || '',
      entry.climate ? entry.climate.hash : '',
      chunkState.x,
      chunkState.y,
      chunkState.contours ? 1 : 0,
      chunkState.interval,
      aoiState.microrelief.toFixed(3),
      aoiState.structure.toFixed(3),
      aoiState.fbm.toFixed(3),
      aoiState.ridge.toFixed(3),
      aoiState.valleyStrength.toFixed(3),
      aoiState.billow.toFixed(3),
      aoiState.warp.toFixed(3),
      aoiState.erosion.toFixed(3),
      aoiState.iters,
      aoiState.riverDepth.toFixed(3),
      aoiState.riverDepthMax.toFixed(2),
      aoiState.hardness.toFixed(3),
      aoiState.sediment.toFixed(3),
      aoiState.talus.toFixed(3),
      aoiState.deposition.toFixed(3),
      aoiState.smooth.toFixed(3),
      aoiState.smoothRadius,
      aoiState.valley.toFixed(3),
      aoiState.cutoff.toFixed(3),
      aoiState.riverWidth.toFixed(3),
      aoiState.densityMinOrder,
      aoiState.densityScoreMin.toFixed(3),
      aoiState.riverProfile ? 1 : 0,
      aoiState.riverZone.toFixed(2),
      aoiState.riverCoreMin.toFixed(2),
      aoiState.riverCoreMax.toFixed(2),
      aoiState.riverGate,
      aoiState.riverNodeExclusion.toFixed(2),
      aoiState.riverProfileDrop.toFixed(3),
      aoiState.riverPipeline,
    ].join('|');
  }

  function ensureChunkAoi(entry) {
    const key = chunkKeyFor(entry);
    if (chunkCache && chunkCache.key === key) return chunkCache.aoi;
    const aoi = AOI_API.buildChunkAOI({
      terrain: entry.terrain,
      nodes: entry.graph.nodes,
      climate: entry.climate,
      seed: entry.seed,
      chunkX: chunkState.x,
      chunkY: chunkState.y,
      noiseStrength: 1,
      microreliefMeters: aoiState.microrelief,
      structureStrength: aoiState.structure,
      structureFbmStrength: aoiState.fbm,
      structureRidgeStrength: aoiState.ridge,
      structureValleyStrength: aoiState.valleyStrength,
      structureBillowStrength: aoiState.billow,
      structureWarpStrength: aoiState.warp,
      erosionStrength: aoiState.erosion,
      erosionIterations: aoiState.iters,
      riverDepthScale: aoiState.riverDepth,
      riverDepthMaxM: aoiState.riverDepthMax,
      erosionHardness: aoiState.hardness,
      sedimentCapacityM: aoiState.sediment,
      talusStrength: aoiState.talus,
      depositionStrength: aoiState.deposition,
      smoothStrength: aoiState.smooth,
      smoothRadius: aoiState.smoothRadius,
      valleyBlendStrength: aoiState.valley,
      terrainCutoffM: aoiState.cutoff,
      riverWidthScale: aoiState.riverWidth,
      riverDensityMinOrder: aoiState.densityMinOrder,
      riverDensityScoreMin: aoiState.densityScoreMin,
      riverProfileCarve: aoiState.riverProfile,
      riverCarveZoneFactor: aoiState.riverZone,
      riverCarveCoreMinM: aoiState.riverCoreMin,
      riverCarveCoreMaxM: aoiState.riverCoreMax,
      riverCrossingGate: aoiState.riverGate,
      riverCrossingNodeExclusionM: aoiState.riverNodeExclusion,
      riverProfileMinDropM: aoiState.riverProfileDrop,
      riverPipeline: aoiState.riverPipeline,
      contours: chunkState.contours,
      contourInterval: chunkState.interval,
    });
    chunkCache = { key: key, aoi: aoi };
    return aoi;
  }

  function drawChunkContours(aoi, ctx) {
    const contours = aoi.contours;
    if (!contours || !contours.lines || contours.lines.length === 0) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    let index = 0;
    for (let i = 0; i < contours.lines.length; i++) {
      const line = contours.lines[i];
      const coords = line.coords;
      ctx.beginPath();
      for (let k = 0; k < coords.length; k += 4) {
        ctx.moveTo(coords[k], coords[k + 1]);
        ctx.lineTo(coords[k + 2], coords[k + 3]);
      }
      const major = index % 5 === 0;
      ctx.strokeStyle = major ? 'rgba(26,18,10,0.55)' : 'rgba(26,18,10,0.38)';
      ctx.lineWidth = major ? 1.1 : 0.7;
      ctx.stroke();
      index++;
    }
    index = 0;
    for (let i = 0; i < contours.lines.length; i++) {
      const coords = contours.lines[i].coords;
      ctx.beginPath();
      for (let k = 0; k < coords.length; k += 4) {
        ctx.moveTo(coords[k], coords[k + 1]);
        ctx.lineTo(coords[k + 2], coords[k + 3]);
      }
      const major = index % 5 === 0;
      ctx.strokeStyle = major ? 'rgba(255,244,214,0.78)' : 'rgba(255,240,205,0.46)';
      ctx.lineWidth = major ? 0.9 : 0.55;
      ctx.stroke();
      index++;
    }
  }

  function paintChunk(aoi, target, options) {
    const settings = options || {};
    const size = aoi.size;
    if (target.width !== size || target.height !== size) {
      target.width = size;
      target.height = size;
    }
    const ctx = target.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const height = aoi.height;
    const baseHeight = aoi.baseHeight;
    const water = aoi.water;
    const surfaceWater = aoi.surfaceWater || water;
    const riverWater = aoi.riverWater || null;
    const shallowWater = aoi.shallow || null;
    const material = aoi.material || null;
    const materialColors = aoi.materialColors || null;
    const seaLevel = aoi.params.seaLevelMeters;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < height.length; i++) {
      if (surfaceWater[i]) continue;
      if (height[i] < lo) lo = height[i];
      if (height[i] > hi) hi = height[i];
    }
    if (!(hi > lo)) {
      lo = aoi.metrics.baseMin;
      hi = aoi.metrics.baseMax > lo ? aoi.metrics.baseMax : lo + 1;
    }
    const rawSpan = hi - lo || 1;
    const colorSpan = Math.max(60, rawSpan);
    const colorLo = (lo + hi) * 0.5 - colorSpan * 0.5;
    const shadeHeight = aoi.shadeHeight && aoi.shadeHeight.length === height.length
      ? aoi.shadeHeight : smoothField(height, size);
    const shadeBase = aoi.shadeBase && aoi.shadeBase.length === baseHeight.length
      ? aoi.shadeBase : smoothField(baseHeight, size);
    const materialMode = !!settings.material;
    const coverage = aoi.waterCoverage || null;
    const wetMask = aoi.waterWet || null;
    const baseExaggeration = 2;
    const detailExaggeration = 12;
    const alt = 35 * Math.PI / 180;
    const az = 315 * Math.PI / 180;
    const lx = Math.cos(alt) * Math.sin(az);
    const ly = Math.cos(alt) * Math.cos(az);
    const lz = Math.sin(alt);
    for (let y = 0; y < size; y++) {
      const row = y * size;
      for (let x = 0; x < size; x++) {
        const idx = row + x;
        const yUp = y > 0 ? idx - size : idx;
        const yDn = y < size - 1 ? idx + size : idx;
        const o = idx * 4;
        const cov = coverage ? Math.min(1, Math.max(0, coverage[idx]))
          : (surfaceWater[idx] ? 1 : 0);
        if (materialMode && material && materialColors) {
          const id = material[idx];
          const col = materialColors[id] || materialColors[0];
          const lift = surfaceWater[idx] && shallowWater && shallowWater[idx] ? 1.18 : 1;
          const dither = ditherOffset(x, y);
          data[o] = Math.min(255, Math.max(0, col[0] * lift + dither));
          data[o + 1] = Math.min(255, Math.max(0, col[1] * lift + dither));
          data[o + 2] = Math.min(255, Math.max(0, col[2] * lift + dither));
          data[o + 3] = 255;
          continue;
        }
        const xL = x > 0 ? idx - 1 : idx;
        const xR = x + 1 < size ? idx + 1 : idx;
        let dzdx = (shadeBase[xR] - shadeBase[xL]) * 0.5 * baseExaggeration;
        let dzdn = (shadeBase[yUp] - shadeBase[yDn]) * 0.5 * baseExaggeration;
        let nx = -dzdx;
        let ny = -dzdn;
        let len = Math.sqrt(nx * nx + ny * ny + 1);
        let dotBase = (nx * lx + ny * ly + lz) / len;
        if (dotBase < 0) dotBase = 0;
        const dL = shadeHeight[xL] - shadeBase[xL];
        const dR = shadeHeight[xR] - shadeBase[xR];
        const dU = shadeHeight[yUp] - shadeBase[yUp];
        const dD = shadeHeight[yDn] - shadeBase[yDn];
        dzdx = (dR - dL) * 0.5 * detailExaggeration;
        dzdn = (dU - dD) * 0.5 * detailExaggeration;
        nx = -dzdx;
        ny = -dzdn;
        len = Math.sqrt(nx * nx + ny * ny + 1);
        let dotDetail = (nx * lx + ny * ly + lz) / len;
        if (dotDetail < 0) dotDetail = 0;
        let shade = 0.34 + 0.44 * dotBase + 0.32 * dotDetail;
        if (shade < 0.20) shade = 0.20;
        if (shade > 1.20) shade = 1.20;
        let t = (height[idx] - colorLo) / colorSpan;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const col = settings.shade === 'height' ? heightColor(t) : terrainColor(t);
        const dither = ditherOffset(x, y);
        let red = col[0] * shade * 255 + dither;
        let green = col[1] * shade * 255 + dither;
        let blue = col[2] * shade * 255 + dither;
        if (cov > 0) {
          const isRiver = riverWater
            && (riverWater[idx] || (cov < 1 && !surfaceWater[idx]));
          const isShallow = shallowWater && shallowWater[idx];
          let wr;
          let wg;
          let wb;
          if (isRiver) {
            const depthGrid = aoi.params && aoi.params.riverProfileCarve
              ? aoi.waterDepth : null;
            if (depthGrid) {
              const deep = Math.min(1, Math.max(0, depthGrid[idx] / 3));
              wr = 66 - 38 * deep;
              wg = 150 - 58 * deep;
              wb = 198 - 46 * deep;
            } else {
              wr = 44;
              wg = 112;
              wb = 168;
            }
          } else if (aoi.baseHeight[idx] > seaLevel + 1e-4) {
            wr = 38;
            wg = 96;
            wb = 150;
          } else {
            wr = 26;
            wg = 62;
            wb = 104;
          }
          if (isShallow) {
            wr += 20;
            wg += 26;
            wb += 18;
          }
          red = red * (1 - cov) + wr * cov;
          green = green * (1 - cov) + wg * cov;
          blue = blue * (1 - cov) + wb * cov;
        } else if (wetMask && wetMask[idx]) {
          red = red * 0.86 + 58 * 0.14;
          green = green * 0.88 + 74 * 0.12;
          blue = blue * 0.92 + 54 * 0.08;
        }
        data[o] = Math.min(255, Math.max(0, red));
        data[o + 1] = Math.min(255, Math.max(0, green));
        data[o + 2] = Math.min(255, Math.max(0, blue));
        data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const flatWaterRaster = !!(riverWater
      && aoi.params && aoi.params.riverProfileCarve
      && aoi.params.riverWidthScale > 0);
    if (!materialMode && !flatWaterRaster) {
      let vmax = 0;
      for (let i = 0; i < aoi.rivers.length; i++) {
        if (aoi.rivers[i].volume > vmax) vmax = aoi.rivers[i].volume;
      }
      ctx.lineCap = 'round';
      function strokePaintedRiver(river, alpha, width) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(110,180,255,' + alpha.toFixed(3) + ')';
        ctx.lineWidth = width;
        if (river.points && river.points.length >= 4) {
          ctx.moveTo(river.points[0], river.points[1]);
          for (let p = 2; p < river.points.length; p += 2) {
            ctx.lineTo(river.points[p], river.points[p + 1]);
          }
        } else {
          ctx.moveTo(river.ax, river.ay);
          ctx.lineTo(river.bx, river.by);
        }
        ctx.stroke();
      }
      if (brooksMode) {
        for (let i = 0; i < aoi.rivers.length; i++) {
          const river = aoi.rivers[i];
          if (river.display !== 0 || river.order !== 1) continue;
          strokePaintedRiver(river, 0.30, Math.max(0.6, 0.9));
        }
      }
      for (let i = 0; i < aoi.rivers.length; i++) {
        const river = aoi.rivers[i];
        if (!riverMode && river.display === 0) continue;
        const k = vmax > 0 ? Math.sqrt(river.volume / vmax) : 0;
        strokePaintedRiver(river, 0.32 + 0.55 * k, Math.max(0.6, 0.8 + 3.2 * k));
      }
    }
    if (settings.contours) drawChunkContours(aoi, ctx);
    const chunks = aoi.chunks;
    if (chunks && settings.grid) {
      ctx.strokeStyle = 'rgba(233,161,74,0.55)';
      ctx.lineWidth = 0.5;
      for (let i = 0; i < chunks.boundaries.length; i++) {
        const b = chunks.boundaries[i] - 0.5;
        ctx.beginPath();
        ctx.moveTo(b, 0);
        ctx.lineTo(b, size);
        ctx.moveTo(0, b);
        ctx.lineTo(size, b);
        ctx.stroke();
      }
      const center = chunks.cells[chunks.centerIndex];
      ctx.strokeStyle = 'rgba(255,224,150,0.95)';
      ctx.lineWidth = 1;
      ctx.strokeRect(center.x0 - 0.5, center.y0 - 0.5, chunks.size, chunks.size);
      ctx.strokeStyle = 'rgba(233,161,74,0.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
    }
  }

  function chunkMaterialText(aoi) {
    const names = aoi.materialNames || [];
    const fractions = aoi.materialFractions || [];
    const parts = [];
    for (let i = 0; i < names.length; i++) {
      parts.push(names[i] + ' ' + ((fractions[i] || 0) * 100).toFixed(1) + ' %');
    }
    return parts.join(' · ');
  }

  function applyChunkDataset(aoi) {
    const body = document.body;
    const chunks = aoi.chunks;
    const metrics = aoi.metrics;
    body.dataset.chunkMode = '1';
    body.dataset.chunkX = String(chunkState.x);
    body.dataset.chunkY = String(chunkState.y);
    body.dataset.chunkSize = String(chunks.size);
    body.dataset.chunkWindow = String(chunks.windowSamples);
    body.dataset.chunkBiome = chunks.centerBiomeName || '';
    body.dataset.chunkBiomeIndex = String(chunks.centerBiome);
    body.dataset.chunkHash = aoi.hash;
    body.dataset.chunkDeriveHash = aoi.deriveHash;
    body.dataset.chunkBuildMs = String(Math.round(aoi.buildMs));
    body.dataset.chunkDerivation = aoi.params.derivation.method;
    body.dataset.chunkSourceSize = String(aoi.params.derivation.sourceSize);
    body.dataset.chunkSeamMode = aoi.params.seamMode;
    body.dataset.chunkBoundaryStep = metrics.boundaryStepMax.toFixed(3);
    body.dataset.chunkMaxAdjacent = metrics.maxAdjacent.toFixed(3);
    body.dataset.chunkContours = chunkState.contours ? '1' : '0';
    body.dataset.chunkContourInterval = String(aoi.params.contourInterval);
    body.dataset.chunkSegments = String(metrics.contourSegments);
    body.dataset.chunkRoughness = metrics.roughnessM.toFixed(3);
    body.dataset.chunkCrossings = String(metrics.aoiRiverCrossings || 0);
    body.dataset.chunkCorridorConflicts = String(metrics.aoiRiverCorridorConflicts || 0);
    body.dataset.chunkGateAdjusted = String(metrics.aoiRiverGateAdjusted || 0);
    body.dataset.chunkGateDisabled = String(metrics.aoiRiverGateDisabled || 0);
    body.dataset.chunkSinuosity = (metrics.riverSinuosityMean || 0).toFixed(3);
    body.dataset.chunkConfluenceZones = String(metrics.riverConfluenceZones || 0);
    body.dataset.chunkConfluenceSinuosity =
      (metrics.riverConfluenceApproachMean || 0).toFixed(3);
    body.dataset.chunkConfluenceStraight =
      String(metrics.riverConfluenceStraightCount || 0);
    body.dataset.chunkConfluenceMergeZones = String(metrics.confluenceZones || 0);
    body.dataset.chunkConfluenceMergedCells =
      String(metrics.confluenceMergedCells || 0);
    body.dataset.chunkConfluenceAddedCells =
      String(metrics.confluenceAddedCells || 0);
    body.dataset.chunkConfluencePoolCells =
      String(metrics.confluencePoolCells || 0);
    body.dataset.chunkConfluenceGap = (metrics.confluenceGapMaxPx || 0).toFixed(2);
    body.dataset.chunkConfluenceMergedShare =
      (metrics.confluenceMergedShare || 0).toFixed(4);
    body.dataset.chunkConfluenceWaterLevelDiff =
      (metrics.confluenceWaterLevelDiffM || 0).toFixed(6);
    body.dataset.chunkWater = (metrics.waterShare * 100).toFixed(2);
    body.dataset.chunkWaterMask = (metrics.waterMaskShare * 100).toFixed(2);
    body.dataset.chunkRiverWater = (metrics.riverWaterShare * 100).toFixed(2);
    body.dataset.chunkWaterDepth = (metrics.waterDepthMeanM || 0).toFixed(3);
    body.dataset.chunkWaterDepthMax = (metrics.waterDepthMaxM || 0).toFixed(3);
    body.dataset.chunkWaterStep = (metrics.waterBlendStepMaxM || 0).toFixed(4);
    body.dataset.chunkWaterStepRaw = (metrics.waterStepMaxM || 0).toFixed(4);
    body.dataset.chunkWaterFlat = (metrics.waterFlatShare || 0).toFixed(3);
    body.dataset.chunkWaterLevelVariance =
      (metrics.waterLevelVarianceM || 0).toFixed(4);
    body.dataset.chunkWaterSectionVariance =
      (metrics.waterSectionVarianceMaxM || 0).toFixed(4);
    body.dataset.chunkWaterBand = String(metrics.waterBandCells || 0);
    body.dataset.chunkWaterBandShare = (metrics.waterBandShare * 100 || 0).toFixed(2);
    body.dataset.chunkWaterCoverage = (metrics.waterCoverageSum || 0).toFixed(2);
    body.dataset.chunkWaterCoverageMean = (metrics.waterCoverageMean || 0).toFixed(3);
    body.dataset.chunkWaterMinWidth = (metrics.waterBandMinWidthPx || 0).toFixed(2);
    body.dataset.chunkWaterIsolated = String(metrics.waterBandIsolatedCells || 0);
    body.dataset.chunkWaterNarrow = String(metrics.waterBandNarrowCells || 0);
    body.dataset.chunkWaterComponents = String(metrics.waterBandComponents || 0);
    body.dataset.chunkWaterLargestShare = (metrics.waterBandLargestShare || 0).toFixed(4);
    body.dataset.chunkWaterBedMargin = (metrics.waterBedMarginPx || 0).toFixed(2);
    body.dataset.chunkWaterHidden = String(metrics.waterHiddenStreamCells || 0);
    body.dataset.chunkShallow = String(metrics.shallowCells);
    body.dataset.chunkShore = String(metrics.shoreCells);
    body.dataset.chunkBiomass = (metrics.biomass * 100).toFixed(2);
    body.dataset.chunkMaterial = aoi.materialDominantName;
    body.dataset.chunkMaterials = chunkMaterialText(aoi);
    body.dataset.chunkMetersActual = '1.0000';
    body.dataset.chunkSampleSpacing = '1.000000';
    body.dataset.chunkWindowMetersActual = String(chunks.windowMetersActual);
    body.dataset.chunkGrid = chunkState.showGrid ? '1' : '0';
    body.dataset.chunkView = chunkState.view;
  }

  function drawChunk(entry) {
    const aoi = ensureChunkAoi(entry);
    canvas.style.width = (aoi.size * 3) + 'px';
    paintChunk(aoi, canvas, {
      grid: chunkState.showGrid,
      contours: chunkState.contours,
      material: chunkState.view === 'material',
    });
    updateLegend('chunk');
    return aoi;
  }

  function syncChunkControls() {
    const limit = cache ? cache.res : initialAoiRes;
    if (chunkXEl) {
      chunkXEl.max = String(limit - 1);
      chunkXEl.value = String(chunkState.x);
    }
    if (chunkYEl) {
      chunkYEl.max = String(limit - 1);
      chunkYEl.value = String(chunkState.y);
    }
    if (chunkViewEl) chunkViewEl.value = chunkState.view;
    if (contourToggleEl) contourToggleEl.value = chunkState.contours ? '1' : '0';
    if (contourIntervalEl) contourIntervalEl.value = String(chunkState.interval);
  }

  function showChunkStatus(entry, aoi) {
    const chunks = aoi.chunks;
    if (chunks) {
      chunkState.x = Math.round(chunks.cx);
      chunkState.y = Math.round(chunks.cy);
    }
    syncChunkControls();
    const metrics = aoi.metrics;
    const contourText = aoi.contours
      ? aoi.contours.interval.toFixed(0) + ' m · ' + aoi.contours.segmentCount + ' Seg.'
      : 'aus';
    const dominantShare = aoi.materialFractions[aoi.materialDominant] || 0;
    statsEl.textContent = 'Chunk ' + chunkState.x + ',' + chunkState.y
      + ' · 3×3 · ' + chunks.size + '² (' + chunks.meters + ' m)'
      + ' · Fenster ' + chunks.windowSamples + '² (' + chunks.windowMeters + ' m)'
      + ' · Biom ' + (chunks.centerBiomeName || '–')
      + ' · Material ' + aoi.materialDominantName + ' '
      + (dominantShare * 100).toFixed(1) + ' %'
      + ' · Biomasse ' + (metrics.biomass * 100).toFixed(1) + ' %'
      + ' · Wasser ' + (metrics.waterShare * 100).toFixed(1) + ' % (Fluss '
      + (metrics.riverWaterShare * 100).toFixed(1) + ' %, Flach ' + metrics.shallowCells + ')'
      + ' · Tiefe Ø ' + (metrics.waterDepthMeanM || 0).toFixed(2) + ' m / max '
      + (metrics.waterDepthMaxM || 0).toFixed(2) + ' m'
      + ' · Stufe ' + (metrics.waterBlendStepMaxM || 0).toFixed(3) + ' m'
      + ' · Varianz ' + (metrics.waterSectionVarianceMaxM || 0).toFixed(4)
      + ' · Ufer ' + metrics.shoreCells
      + ' · Höhenlinien ' + contourText
      + ' · Rauheit ' + metrics.roughnessM.toFixed(2) + ' m'
      + ' · Basis ' + metrics.baseMin.toFixed(1) + '..' + metrics.baseMax.toFixed(1) + ' m'
      + ' · Hash ' + aoi.hash + ' · Ableitung ' + aoi.deriveHash
      + ' · ' + formatMs(aoi.buildMs)
      + ' · Materialanteile ' + chunkMaterialText(aoi)
      + ' · Seed ' + entry.seed;
    document.body.dataset.view = 'chunk';
    applyChunkDataset(aoi);
  }

  function redrawChunk(entry) {
    if (!entry) return;
    const aoi = draw(entry, 'chunk');
    if (aoi) showChunkStatus(entry, aoi);
  }

  function panChunk(entry, dxChunks, dyChunks) {
    if (!entry) return;
    const limit = entry.res - 1;
    chunkState.x = clampValue(chunkState.x + dxChunks, 0, limit);
    chunkState.y = clampValue(chunkState.y + dyChunks, 0, limit);
    syncChunkControls();
    redrawChunk(entry);
  }

  function dominantBiome(aoi) {
    if (!aoi.biome || !aoi.biome.length) return '–';
    const counts = new Int32Array(aoi.biomeNames.length);
    for (let i = 0; i < aoi.biome.length; i++) {
      const biome = aoi.biome[i];
      if (biome >= 0 && biome < counts.length) counts[biome]++;
    }
    let best = -1;
    for (let i = 0; i < counts.length; i++) {
      if (best < 0 || counts[i] > counts[best]) best = i;
    }
    return best >= 0 && counts[best] > 0 ? aoi.biomeNames[best] : '–';
  }

  function aoiWorldRect(entry) {
    const mpp = worldMpp(entry);
    const min = aoiToWorldPx(0, 0, aoiState.cx, aoiState.cy,
      aoiState.size, 1, mpp);
    const max = aoiToWorldPx(aoiState.size, aoiState.size, aoiState.cx,
      aoiState.cy, aoiState.size, 1, mpp);
    return {
      left: min.x,
      top: min.y,
      width: max.x - min.x,
      height: max.y - min.y,
    };
  }

  function chunkRangeInAoi(entry) {
    const rect = aoiWorldRect(entry);
    const res = entry.res;
    let minX = Math.ceil(rect.left - 0.5);
    let maxX = Math.floor(rect.left + rect.width - 0.5);
    let minY = Math.ceil(rect.top - 0.5);
    let maxY = Math.floor(rect.top + rect.height - 0.5);
    if (minX > maxX) {
      const mid = Math.round(rect.left + rect.width * 0.5 - 0.5);
      minX = mid;
      maxX = mid;
    }
    if (minY > maxY) {
      const mid = Math.round(rect.top + rect.height * 0.5 - 0.5);
      minY = mid;
      maxY = mid;
    }
    return {
      minX: clampValue(minX, 0, res - 1),
      maxX: clampValue(maxX, 0, res - 1),
      minY: clampValue(minY, 0, res - 1),
      maxY: clampValue(maxY, 0, res - 1),
    };
  }

  function ensureChunkInAoi(entry) {
    const range = chunkRangeInAoi(entry);
    chunkState.x = clampValue(chunkState.x, range.minX, range.maxX);
    chunkState.y = clampValue(chunkState.y, range.minY, range.maxY);
  }

  function ensureAoiContainsChunk(entry) {
    const rect = aoiWorldRect(entry);
    const cx = chunkState.x + 0.5;
    const cy = chunkState.y + 0.5;
    if (cx < rect.left || cx > rect.left + rect.width) {
      aoiState.cx = clampValue(cx, 0, entry.res);
    }
    if (cy < rect.top || cy > rect.top + rect.height) {
      aoiState.cy = clampValue(cy, 0, entry.res);
    }
  }

  function chunksInAoi(entry) {
    const range = chunkRangeInAoi(entry);
    const list = [];
    for (let y = range.minY; y <= range.maxY; y++) {
      for (let x = range.minX; x <= range.maxX; x++) list.push({ x: x, y: y });
    }
    return list;
  }

  function stepChunkWithinAoi(entry, delta) {
    const list = chunksInAoi(entry);
    if (!list.length) return;
    let index = -1;
    for (let i = 0; i < list.length; i++) {
      if (list[i].x === chunkState.x && list[i].y === chunkState.y) {
        index = i;
        break;
      }
    }
    if (index < 0) index = 0;
    index = (index + delta % list.length + list.length) % list.length;
    chunkState.x = list[index].x;
    chunkState.y = list[index].y;
    syncChunkControls();
    drawOverview(entry);
  }

  function overviewGeometry(entry) {
    const rect = aoiWorldRect(entry);
    const topLeft = worldPxToCanvas(rect.left, rect.top);
    const bottomRight = worldPxToCanvas(rect.left + rect.width,
      rect.top + rect.height);
    const chunkTopLeft = worldPxToCanvas(chunkState.x, chunkState.y);
    const chunkBottomRight = worldPxToCanvas(chunkState.x + 1,
      chunkState.y + 1);
    return {
      left: topLeft.x,
      top: topLeft.y,
      width: bottomRight.x - topLeft.x,
      height: bottomRight.y - topLeft.y,
      chunkLeft: chunkTopLeft.x,
      chunkTop: chunkTopLeft.y,
      chunkWidth: chunkBottomRight.x - chunkTopLeft.x,
      chunkHeight: chunkBottomRight.y - chunkTopLeft.y,
      world: rect,
    };
  }

  function drawOverview(entry) {
    syncStage();
    const res = entry.res;
    if (canvas.width !== res || canvas.height !== res) {
      canvas.width = res;
      canvas.height = res;
    }
    canvas.style.width = (res === 1024 ? OVERVIEW_WIDTH : res) + 'px';
    const ctx = canvas.getContext('2d');
    const key = (entry.terrain.hash || '') + '|' + res + '|' + (brooksMode ? 'b1' : 'b0');
    if (!overviewLayer || overviewLayer.key !== key) {
      drawTerrain(entry, false);
      overviewLayer = { key: key, image: ctx.getImageData(0, 0, res, res) };
    } else {
      ctx.putImageData(overviewLayer.image, 0, 0);
    }
    const g = overviewGeometry(entry);
    const center = worldPxToCanvas(aoiState.cx, aoiState.cy);
    const arm = Math.max(6, Math.round(res / 128));
    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = 'rgba(0,0,0,0.82)';
    ctx.lineWidth = Math.max(2, res / 512);
    ctx.strokeRect(g.left, g.top, g.width, g.height);
    ctx.beginPath();
    ctx.moveTo(center.x - arm, center.y);
    ctx.lineTo(center.x + arm, center.y);
    ctx.moveTo(center.x, center.y - arm);
    ctx.lineTo(center.x, center.y + arm);
    ctx.stroke();
    ctx.strokeStyle = '#e9a14a';
    ctx.lineWidth = Math.max(1, res / 1024);
    ctx.strokeRect(g.left, g.top, g.width, g.height);
    ctx.beginPath();
    ctx.moveTo(center.x - arm, center.y);
    ctx.lineTo(center.x + arm, center.y);
    ctx.moveTo(center.x, center.y - arm);
    ctx.lineTo(center.x, center.y + arm);
    ctx.stroke();
    ctx.fillStyle = 'rgba(120,200,255,0.20)';
    ctx.fillRect(g.chunkLeft, g.chunkTop, g.chunkWidth, g.chunkHeight);
    ctx.strokeStyle = 'rgba(0,0,0,0.82)';
    ctx.lineWidth = Math.max(2, res / 512);
    ctx.strokeRect(g.chunkLeft, g.chunkTop, g.chunkWidth, g.chunkHeight);
    ctx.strokeStyle = '#bfe6ff';
    ctx.lineWidth = Math.max(1, res / 1024);
    ctx.strokeRect(g.chunkLeft, g.chunkTop, g.chunkWidth, g.chunkHeight);
    ctx.font = Math.max(10, Math.round(res / 80)) + 'px Consolas, monospace';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#ffffff';
    const labelY = g.top > 16 ? g.top - 4 : g.top + Math.max(g.height, arm) + 14;
    ctx.fillText('AOI ' + aoiState.size + ' m', g.left, labelY);
    ctx.restore();
    const aoi = ensureAoi(entry);
    const chunk = ensureChunkAoi(entry);
    paintAoi(aoi, aoiPreviewCanvas, { maxSize: 258, shade: aoiState.shade });
    paintChunk(chunk, chunkPreviewCanvas, { grid: false, contours: false });
    updateLegend('terrain');
    updateOverviewStatus(entry, aoi, chunk);
    overviewHit = g;
  }

  function updateOverviewStatus(entry, aoi, chunk) {
    updateStatus(entry);
    const aoiBiome = dominantBiome(aoi);
    const chunks = chunk.chunks;
    const aoiMetrics = aoi.metrics;
    const aoiRaster = aoi.chunkRaster;
    const mpp = worldMpp(entry);
    const rect = aoiWorldRect(entry);
    statsEl.textContent = 'Terrain ' + entry.terrain.hash
      + ' · Sinuosität Ø ' + entry.terrain.metrics.riverSinuosityMean.toFixed(2)
      + ' (' + (entry.terrain.metrics.riverSinuosityNaturalMin !== undefined
        ? entry.terrain.metrics.riverSinuosityNaturalMin
        : entry.terrain.metrics.riverSinuosityMin).toFixed(2)
      + '–' + (entry.terrain.metrics.riverSinuosityNaturalMax !== undefined
        ? entry.terrain.metrics.riverSinuosityNaturalMax
        : entry.terrain.metrics.riverSinuosityMax).toFixed(2) + ')'
      + ' · Kreuzungen ' + (entry.terrain.metrics.riverCrossings || 0)
      + ' · Splits ' + (entry.terrain.metrics.riverSplits || 0)
      + ' · sichtbar ' + ((entry.terrain.metrics.riverDisplayShare || 0) * 100).toFixed(1) + ' %'
      + ' · Knicke max ' + entry.terrain.metrics.riverMaxTurnDeg.toFixed(0) + '°'
      + ' · AOI cx ' + aoi.cx.toFixed(1) + ' px (' + (aoi.cx * mpp).toFixed(1) + ' m)'
      + ' cy ' + aoi.cy.toFixed(1) + ' px (' + (aoi.cy * mpp).toFixed(1) + ' m)'
      + ' · ' + aoi.size + '² (' + aoi.size + ' m)'
      + (aoiRaster ? ' · Chunks ' + aoiRaster.countX + '×' + aoiRaster.countY : '')
      + ' · Biom ' + aoiBiome
      + ' · Einschnitt ' + aoiMetrics.incisionMainMaxM.toFixed(2) + '/'
      + aoiMetrics.incisionBrookMaxM.toFixed(2) + ' m (Haupt/Bach)'
      + ' · Hash ' + aoi.hash + ' · ' + formatMs(aoi.buildMs)
      + ' · Chunk ' + chunkState.x + ',' + chunkState.y
      + ' · ' + chunks.size + '² (' + chunks.meters + ' m, '
      + (chunks.metersActual || 1).toFixed(2) + ' m Raster)'
      + ' · Fenster ' + chunks.windowSamples + '²'
      + ' · Biom ' + (chunks.centerBiomeName || '–')
      + ' · Material ' + chunk.materialDominantName + ' '
      + ((chunk.materialFractions[chunk.materialDominant] || 0) * 100).toFixed(1) + ' %'
      + ' · Biomasse ' + (chunk.metrics.biomass * 100).toFixed(1) + ' %'
      + ' · Hash ' + chunk.hash + ' · Ableitung ' + chunk.deriveHash
      + ' · ' + formatMs(chunk.buildMs)
      + ' · Seed ' + entry.seed;
    if (aoiPreviewMetaEl) {
      aoiPreviewMetaEl.textContent = aoi.cx.toFixed(1) + ',' + aoi.cy.toFixed(1)
        + ' · ' + aoi.size + '² · ' + aoiBiome + ' · ' + aoi.hash;
    }
    if (chunkPreviewMetaEl) {
      chunkPreviewMetaEl.textContent = chunkState.x + ',' + chunkState.y
        + ' · 3×3 · ' + (chunks.centerBiomeName || '–') + ' · ' + chunk.hash;
    }
    const rectTopLeft = worldPxToCanvas(rect.left, rect.top);
    const rectBottomRight = worldPxToCanvas(rect.left + rect.width,
      rect.top + rect.height);
    const rectAoiTopLeft = worldPxToAoi(rect.left, rect.top, aoi.cx, aoi.cy,
      aoi.size, aoi.params.sampleSpacingM, mpp);
    const rectAoiBottomRight = worldPxToAoi(rect.left + rect.width,
      rect.top + rect.height, aoi.cx, aoi.cy, aoi.size,
      aoi.params.sampleSpacingM, mpp);
    const body = document.body;
    body.dataset.view = 'terrain';
    body.dataset.overview = '1';
    body.dataset.aoiCx = aoi.cx.toFixed(2);
    body.dataset.aoiCy = aoi.cy.toFixed(2);
    body.dataset.aoiCxM = (aoi.cx * mpp).toFixed(2);
    body.dataset.aoiCyM = (aoi.cy * mpp).toFixed(2);
    body.dataset.aoiMetersPerPixel = mpp.toFixed(6);
    body.dataset.aoiSampleSpacingM = aoi.params.sampleSpacingM.toFixed(6);
    body.dataset.aoiWorldLeft = rect.left.toFixed(6);
    body.dataset.aoiWorldTop = rect.top.toFixed(6);
    body.dataset.aoiWorldWidth = rect.width.toFixed(6);
    body.dataset.aoiWorldHeight = rect.height.toFixed(6);
    body.dataset.aoiRectCenterX = (rect.left + rect.width * 0.5).toFixed(4);
    body.dataset.aoiRectCenterY = (rect.top + rect.height * 0.5).toFixed(4);
    body.dataset.aoiRectAoiLeft = rectAoiTopLeft.x.toFixed(6);
    body.dataset.aoiRectAoiTop = rectAoiTopLeft.y.toFixed(6);
    body.dataset.aoiRectAoiRight = rectAoiBottomRight.x.toFixed(6);
    body.dataset.aoiRectAoiBottom = rectAoiBottomRight.y.toFixed(6);
    body.dataset.aoiRectCanvasLeft = rectTopLeft.x.toFixed(6);
    body.dataset.aoiRectCanvasTop = rectTopLeft.y.toFixed(6);
    body.dataset.aoiRectCanvasWidth = (rectBottomRight.x - rectTopLeft.x).toFixed(6);
    body.dataset.aoiRectCanvasHeight = (rectBottomRight.y - rectTopLeft.y).toFixed(6);
    body.dataset.aoiPreviewCx = aoi.cx.toFixed(2);
    body.dataset.aoiPreviewCy = aoi.cy.toFixed(2);
    body.dataset.aoiSize = String(aoi.size);
    body.dataset.aoiHash = aoi.hash;
    body.dataset.aoiBuildMs = String(Math.round(aoi.buildMs));
    body.dataset.aoiMicrorelief = aoi.params.microreliefMeters.toFixed(2);
    body.dataset.aoiStructureStrength = aoiMetrics.structureActive
      ? aoi.params.structureStrength.toFixed(2) : '0.00';
    body.dataset.aoiErosionStrength = aoi.params.erosionStrength.toFixed(2);
    body.dataset.aoiErosionIterations = String(aoi.params.erosionIterations);
    body.dataset.aoiRiverDepth = aoi.params.riverDepthScale.toFixed(2);
    body.dataset.aoiHardness = aoi.params.erosionHardness.toFixed(2);
    body.dataset.aoiSediment = aoi.params.sedimentCapacityM.toFixed(2);
    body.dataset.aoiTalus = aoi.params.talusStrength.toFixed(2);
    body.dataset.aoiDeposition = aoi.params.depositionStrength.toFixed(2);
    body.dataset.aoiDensity = String(aoi.params.riverDensityMinOrder);
    body.dataset.aoiCliffShare = (aoiMetrics.cliffShare * 100).toFixed(2);
    body.dataset.aoiSteepShare = (aoiMetrics.steepShare * 100).toFixed(2);
    body.dataset.aoiSedimentMax = aoiMetrics.sedimentMaxM.toFixed(3);
    body.dataset.aoiIncisionOrder1 = aoiMetrics.incisionOrder1MaxM.toFixed(3);
    body.dataset.aoiIncisionActive = aoiMetrics.incisionActiveMaxM.toFixed(3);
    body.dataset.aoiVisibleDensity = aoiMetrics.visibleRiverDensity.toFixed(3);
    body.dataset.aoiVisibleRivers = String(aoiMetrics.visibleRiverCount);
    body.dataset.aoiCrossings = String(aoiMetrics.aoiRiverCrossings);
    body.dataset.aoiIncisionMax = aoiMetrics.incisionMaxM.toFixed(3);
    body.dataset.aoiIncisionMain = aoiMetrics.incisionMainMaxM.toFixed(3);
    body.dataset.aoiIncisionBrook = aoiMetrics.incisionBrookMaxM.toFixed(3);
    body.dataset.aoiRiversMain = String(aoiMetrics.incisionMainCount);
    body.dataset.aoiRiversBrook = String(aoiMetrics.incisionBrookCount);
    body.dataset.aoiRoughness = aoiMetrics.roughnessM.toFixed(3);
    body.dataset.aoiStructureRms = aoiMetrics.structureRms.toFixed(3);
    body.dataset.aoiStructureMax = aoiMetrics.structureMax.toFixed(3);
    body.dataset.aoiShade = aoiState.shade;
    body.dataset.aoiWater = (aoiMetrics.waterShare * 100).toFixed(2);
    body.dataset.aoiRivers = String(aoiMetrics.riverCount);
    body.dataset.aoiLakes = String(aoiMetrics.lakeCount);
    body.dataset.aoiBaseMin = aoiMetrics.baseMin.toFixed(2);
    body.dataset.aoiBaseMax = aoiMetrics.baseMax.toFixed(2);
    body.dataset.aoiChunksX = aoiRaster ? String(aoiRaster.countX) : '';
    body.dataset.aoiChunksY = aoiRaster ? String(aoiRaster.countY) : '';
    body.dataset.aoiChunks = aoiRaster ? aoiRaster.countX + 'x' + aoiRaster.countY : '';
    body.dataset.aoiBiome = aoiBiome;
    applyChunkDataset(chunk);
  }

  function handleOverviewClick(event) {
    if (!cache) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const bx = (event.clientX - rect.left) / rect.width * canvas.width;
    const by = (event.clientY - rect.top) / rect.height * canvas.height;
    const world = canvasToWorldPx(bx, by);
    aoiState.cx = clampValue(world.x, 0, cache.res);
    aoiState.cy = clampValue(world.y, 0, cache.res);
    ensureChunkInAoi(cache);
    syncAoiControls();
    syncChunkControls();
    drawOverview(cache);
  }

  function panOverviewAoi(entry, dxMeters, dyMeters) {
    if (!entry) return;
    const mpp = worldMpp(entry);
    aoiState.cx = clampValue(aoiState.cx + dxMeters / mpp, 0, entry.res);
    aoiState.cy = clampValue(aoiState.cy + dyMeters / mpp, 0, entry.res);
    ensureChunkInAoi(entry);
    syncAoiControls();
    syncChunkControls();
    drawOverview(entry);
  }

  function drawMaskAndNodes(entry, view) {
    const res = entry.res;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, res, res);
    if (view !== 'nodes') {
      const img = ctx.createImageData(res, res);
      const data = img.data;
      const mask = entry.cont.mask;
      for (let i = 0; i < mask.length; i++) {
        const o = i * 4;
        if (mask[i]) {
          data[o] = 34;
          data[o + 1] = 48;
          data[o + 2] = 40;
        } else {
          data[o] = 5;
          data[o + 1] = 8;
          data[o + 2] = 11;
        }
        data[o + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    if (view !== 'mask') {
      const graph = materializeGraph(entry.graph);
      ctx.lineWidth = res === 512 ? 0.25 : 0.35;
      ctx.strokeStyle = 'rgba(122,178,228,0.30)';
      ctx.beginPath();
      for (let i = 0; i < graph.edges.length; i++) {
        const a = graph.nodes[graph.edges[i][0]];
        const b = graph.nodes[graph.edges[i][1]];
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      const size = res === 512 ? 1 : 1;
      const half = size / 2;
      ctx.fillStyle = '#e9a14a';
      for (let i = 0; i < graph.nodes.length; i++) {
        ctx.fillRect(graph.nodes[i].x - half, graph.nodes[i].y - half, size, size);
      }
    }
  }

  function draw(entry, view) {
    const res = entry.res;
    if (view === 'terrain') {
      drawOverview(entry);
      return null;
    }
    document.body.dataset.view = view;
    if (view === 'chunk') return drawChunk(entry);
    if (view === 'aoi') return drawAOI(entry);
    if (canvas.width !== res || canvas.height !== res) {
      canvas.width = res;
      canvas.height = res;
    }
    canvas.style.width = res + 'px';
    if (view === 'lakes') {
      drawTerrain(entry, true);
    } else if (CLIMATE_VIEWS.indexOf(view) >= 0 && entry.climate) {
      drawClimate(entry, view);
    } else {
      drawMaskAndNodes(entry, view);
    }
    updateLegend(view);
  }

  function formatMs(ms) {
    if (!isFinite(ms)) return '0';
    if (ms >= 1000) return (ms / 1000).toFixed(2) + ' s';
    return Math.round(ms) + ' ms';
  }

  function setRiverHierarchyDataset(terrain) {
    const body = document.body;
    const m = terrain && terrain.metrics ? terrain.metrics : null;
    const keys = ['riverOrders', 'riverOrderMax', 'riverPerennialEdges',
      'riverPerennialShare', 'riverVisibleEdges', 'riverVisibleShare',
      'riverVisibleDensity', 'riverAllDensity', 'riverPerennialDensity',
      'riverCrossings', 'riverSplits', 'riverMinClearance', 'riverClearance',
      'riverConstrained', 'riverSinuosityNaturalMin', 'riverSinuosityNaturalMax',
      'riverDrainageApplied', 'riverConfluenceZones', 'riverConfluenceSinuosity',
      'riverConfluenceSinuosityMin', 'riverConfluenceStraight'];
    if (!m) {
      for (let i = 0; i < keys.length; i++) body.dataset[keys[i]] = '';
      return;
    }
    const hist = m.riverOrderHistogram || [];
    body.dataset.riverOrders = hist.slice(1).join(',');
    body.dataset.riverOrderMax = String(m.riverOrderMax || 0);
    body.dataset.riverPerennialEdges = String(m.riverPerennialEdges || 0);
    body.dataset.riverPerennialShare = (m.riverPerennialShare || 0).toFixed(4);
    body.dataset.riverVisibleEdges = String(m.riverDisplayEdges || 0);
    body.dataset.riverVisibleShare = (m.riverDisplayShare || 0).toFixed(4);
    body.dataset.riverVisibleDensity = (m.riverDisplayDensity || 0).toFixed(3);
    body.dataset.riverAllDensity = (m.riverAllDensity || 0).toFixed(3);
    body.dataset.riverPerennialDensity = (m.riverPerennialDensity || 0).toFixed(3);
    body.dataset.riverCrossings = String(m.riverCrossings || 0);
    body.dataset.riverSplits = String(m.riverSplits || 0);
    body.dataset.riverMinClearance = (m.riverMinClearance || 0).toFixed(3);
    body.dataset.riverClearance = (m.riverClearancePx || 0).toFixed(3);
    body.dataset.riverConstrained = String(m.riverSinuosityConstrainedCount || 0);
    body.dataset.riverSinuosityNaturalMin = (m.riverSinuosityNaturalMin || 0).toFixed(3);
    body.dataset.riverSinuosityNaturalMax = (m.riverSinuosityNaturalMax || 0).toFixed(3);
    body.dataset.riverDrainageApplied = String(m.riverDrainageApplied || 0);
    body.dataset.riverConfluenceZones = String(m.riverConfluenceZones || 0);
    body.dataset.riverConfluenceSinuosity =
      (m.riverConfluenceApproachMean || 0).toFixed(3);
    body.dataset.riverConfluenceSinuosityMin =
      (m.riverConfluenceApproachMin || 0).toFixed(3);
    body.dataset.riverConfluenceStraight =
      String(m.riverConfluenceStraightCount || 0);
    body.dataset.riverDisplayMinOrder = String(m.riverDisplayMinOrder || 0);
    body.dataset.riverDisplayScoreMin = (m.riverDisplayScoreMin || 0).toFixed(3);
    body.dataset.riverBrooks = brooksMode ? '1' : '0';
  }

  function updateStatus(entry) {
    const graph = entry.graph;
    const terrain = entry.terrain;
    const edgeCount = graph.edges ? graph.edges.length : graph.edgeCount;
    const triCount = graph.triangles ? graph.triangles.length : graph.triangleCount;
    let status = 'Seed ' + entry.seed + ' · ' + entry.res + '² · Nodes ' + graph.nodes.length
      + ' · Kanten ' + edgeCount + ' · Dreiecke ' + triCount;
    if (terrain) {
      status += ' · Rivers ' + terrain.rivers.length + ' · Mündungen ' + terrain.mouths.length;
    }
    status += ' · r ' + graph.radius + ' px · Hash ' + (terrain ? terrain.hash : graph.hash);
    if (terrain) status += ' · Build ' + formatMs(entry.terrainMs);
    status += ' · Poisson ' + formatMs(graph.nodeMs) + ' · Delaunay ' + formatMs(graph.delaunayMs);
    if (terrain && terrain.timings) {
      const tm = terrain.timings;
      status += ' (Maske ' + formatMs(tm.maskMs) + ' · Felder ' + formatMs(tm.fieldsMs)
        + ' · Höhen ' + formatMs(tm.heightMs) + ' · Rivers ' + formatMs(tm.riversMs)
        + ' · Render ' + formatMs(tm.renderMs) + ' · Erosion ' + formatMs(tm.erosionMs)
        + ' · Seen ' + formatMs(tm.lakesMs) + ' · Metriken ' + formatMs(tm.metricsMs) + ')';
    }
    status += ' · Land ' + (entry.maskStats.landFraction * 100).toFixed(1) + ' %';
    if (terrain) status += ' · Terrain-Land ' + (entry.terrainLandShare * 100).toFixed(1) + ' %';
    const metrics = terrain ? terrain.metrics : null;
    if (metrics) {
      status += ' · Flachland ' + (metrics.flatShare * 100).toFixed(1) + ' %'
        + ' · Seen ' + metrics.lakeCount + ' (' + metrics.lakeAreaPixels + ' px, '
        + (metrics.lakeAreaShare * 100).toFixed(2) + ' %)'
        + ' · Taltiefe ' + metrics.valleyDepthPct.toFixed(1) + ' %'
        + ' · Hauptfluss ' + (metrics.mainRiverShare * 100).toFixed(1) + ' %';
      if (metrics.riverSinuosityMean !== undefined) {
        const smin = metrics.riverSinuosityNaturalMin !== undefined
          ? metrics.riverSinuosityNaturalMin : metrics.riverSinuosityMin;
        const smax = metrics.riverSinuosityNaturalMax !== undefined
          ? metrics.riverSinuosityNaturalMax : metrics.riverSinuosityMax;
        status += ' · Sinuosität Ø ' + metrics.riverSinuosityMean.toFixed(2)
          + ' (nat. ' + smin.toFixed(2) + '–' + smax.toFixed(2) + ')'
          + ' · Knicke max ' + metrics.riverMaxTurnDeg.toFixed(0) + '°';
      }
      const hist = metrics.riverOrderHistogram;
      if (hist) {
        const parts = [];
        for (let o = 1; o < hist.length && o <= 6; o++) {
          if (hist[o] > 0) parts.push('O' + o + ' ' + hist[o]);
        }
        status += ' · Ordnung ' + parts.join(' · ')
          + ' · sichtbar ' + ((metrics.riverDisplayShare || 0) * 100).toFixed(1) + ' % ('
          + (metrics.riverDisplayDensity || 0).toFixed(0) + ' px/1000 px²)'
          + ' · Kreuzungen ' + (metrics.riverCrossings || 0)
          + ' · Splits ' + (metrics.riverSplits || 0)
          + ' · gedämpft ' + (metrics.riverSinuosityConstrainedCount || 0);
      }
    }
    const climate = entry.climate;
    const climateMetrics = climate ? climate.metrics : null;
    if (climate && climateMetrics) {
      status += ' · Klima ' + climate.hash + ' (' + formatMs(entry.climateMs) + ')'
        + ' · Temp ' + climateMetrics.tempMeanMin.toFixed(1) + '..'
        + climateMetrics.tempMeanMax.toFixed(1) + ' °C'
        + ' · N ' + Math.round(climateMetrics.precipMin) + '..'
        + Math.round(climateMetrics.precipMax) + ' mm'
        + ' · Wald ' + (climateMetrics.forestShare * 100).toFixed(1) + ' %'
        + ' · Baumgrenze ' + climateMetrics.treeLineMin.toFixed(2) + '..'
        + climateMetrics.treeLineMax.toFixed(2);
    }
    const hits = (entry.hitMask ? 1 : 0) + (entry.hitGraph ? 1 : 0)
      + (entry.hitTerrain ? 1 : 0) + (entry.hitClimate ? 1 : 0);
    status += entry.allHit
      ? ' · Cache-Hit ' + formatMs(entry.cacheMs)
      : ' · Cache ' + hits + '/4 · ' + formatMs(entry.cacheMs);
    statsEl.textContent = status;
    document.body.dataset.cacheHit = entry.allHit ? '1' : '0';
    document.body.dataset.view = viewEl.value;
    document.body.dataset.nodes = String(graph.nodes.length);
    document.body.dataset.edges = String(edgeCount);
    document.body.dataset.radius = String(graph.radius);
    document.body.dataset.hash = terrain ? terrain.hash : graph.hash;
    document.body.dataset.buildMs = terrain ? String(Math.round(entry.terrainMs)) : '';
    document.body.dataset.landscapeKey = entry.landscapeSignature || '';
    document.body.dataset.climateKey = entry.climateSignature || '';
    if (climate && climateMetrics) {
      document.body.dataset.climateHash = climate.hash;
      document.body.dataset.climateBuildMs = String(Math.round(entry.climateMs));
      document.body.dataset.climateCacheHit = entry.hitClimate ? '1' : '0';
      document.body.dataset.temperatureMin = climateMetrics.tempMeanMin.toFixed(2);
      document.body.dataset.temperatureMax = climateMetrics.tempMeanMax.toFixed(2);
      document.body.dataset.temperatureAvg = climateMetrics.tempMeanAvg.toFixed(2);
      document.body.dataset.summerMin = climateMetrics.tempSummerMin.toFixed(2);
      document.body.dataset.summerMax = climateMetrics.tempSummerMax.toFixed(2);
      document.body.dataset.winterMin = climateMetrics.tempWinterMin.toFixed(2);
      document.body.dataset.winterMax = climateMetrics.tempWinterMax.toFixed(2);
      document.body.dataset.precipMin = Math.round(climateMetrics.precipMin);
      document.body.dataset.precipMax = Math.round(climateMetrics.precipMax);
      document.body.dataset.precipAvg = Math.round(climateMetrics.precipAvg);
      document.body.dataset.moistureAvg = climateMetrics.moistureAvg.toFixed(3);
      document.body.dataset.forestShare = (climateMetrics.forestShare * 100).toFixed(2);
      document.body.dataset.snowShare = (climateMetrics.snowShare * 100).toFixed(3);
      document.body.dataset.wetlandShare = (climateMetrics.wetlandShare * 100).toFixed(2);
      document.body.dataset.tundraShare = (climateMetrics.tundraShare * 100).toFixed(2);
      document.body.dataset.alpineShare = (climateMetrics.alpineShare * 100).toFixed(2);
      document.body.dataset.coastShare = (climateMetrics.coastShare * 100).toFixed(2);
      document.body.dataset.treeLineMin = climateMetrics.treeLineMin.toFixed(3);
      document.body.dataset.treeLineMax = climateMetrics.treeLineMax.toFixed(3);
      document.body.dataset.treeLineAvg = climateMetrics.treeLineAvg.toFixed(3);
      document.body.dataset.biomeCounts = climateMetrics.biomeCounts.join(',');
      document.body.dataset.vegetationCounts = climateMetrics.vegetationCounts.join(',');
      document.body.dataset.heightTempCorrelation = climateMetrics.heightTempCorrelation.toFixed(3);
      document.body.dataset.luvLeeRatio = climateMetrics.luvLeeRatio.toFixed(3);
      document.body.dataset.tundraForestAdjacency =
        String(climateMetrics.tundraForestAdjacency);
      document.body.dataset.snowForestAdjacency = String(climateMetrics.snowForestAdjacency);
    } else {
      document.body.dataset.climateHash = '';
      document.body.dataset.climateBuildMs = '';
      document.body.dataset.climateCacheHit = '';
    }
    if (metrics) {
      document.body.dataset.flatShare = (metrics.flatShare * 100).toFixed(2);
      document.body.dataset.lakes = String(metrics.lakeCount);
      document.body.dataset.lakeArea = String(metrics.lakeAreaPixels);
      document.body.dataset.lakeAreaShare = (metrics.lakeAreaShare * 100).toFixed(2);
      document.body.dataset.valleyDepth = metrics.valleyDepthPct.toFixed(2);
      document.body.dataset.mainRiver = (metrics.mainRiverShare * 100).toFixed(2);
      document.body.dataset.sinuosityMean = metrics.riverSinuosityMean !== undefined
        ? metrics.riverSinuosityMean.toFixed(3) : '';
      document.body.dataset.sinuosityMin = metrics.riverSinuosityMin !== undefined
        ? metrics.riverSinuosityMin.toFixed(3) : '';
      document.body.dataset.sinuosityMax = metrics.riverSinuosityMax !== undefined
        ? metrics.riverSinuosityMax.toFixed(3) : '';
      document.body.dataset.riverKinkDeg = metrics.riverMaxTurnDeg !== undefined
        ? metrics.riverMaxTurnDeg.toFixed(1) : '';
      document.body.dataset.riverGeometryHash = metrics.riverGeometryHash || '';
    } else {
      document.body.dataset.flatShare = '';
      document.body.dataset.lakes = '';
      document.body.dataset.lakeArea = '';
      document.body.dataset.lakeAreaShare = '';
      document.body.dataset.valleyDepth = '';
      document.body.dataset.mainRiver = '';
      document.body.dataset.sinuosityMean = '';
      document.body.dataset.sinuosityMin = '';
      document.body.dataset.sinuosityMax = '';
      document.body.dataset.riverKinkDeg = '';
      document.body.dataset.riverGeometryHash = '';
    }
  }

  async function render(force) {
    if (busy) {
      pending = true;
      return;
    }
    busy = true;
    document.body.classList.remove('ready');
    document.body.dataset.ready = '0';
    const params = readParams();
    try {
      await handleReset(params);
      setProgress(2, 'Start');
      const entry = await build(params, force);
      setRiverHierarchyDataset(entry.terrain);
      if (viewEl.value === 'terrain') {
        ensureAoiContainsChunk(entry);
        syncAoiControls();
        syncChunkControls();
        drawOverview(entry);
      } else {
        const aoi = draw(entry, viewEl.value);
        if (aoi && viewEl.value === 'chunk') showChunkStatus(entry, aoi);
        else if (aoi) showAoiStatus(entry, aoi);
        else updateStatus(entry);
      }
      setProgress(100, entry.allHit ? 'Cache-Hit ' + formatMs(entry.cacheMs) : 'Fertig');
      document.body.classList.add('ready');
      document.body.dataset.ready = '1';
      window.__worldReady = entry;
      const metrics = entry.terrain && entry.terrain.metrics;
      const climateMetrics = entry.climate && entry.climate.metrics;
      console.log('[world] build ' + formatMs(entry.cacheMs)
        + ' nodes=' + entry.graph.nodes.length
        + ' edges=' + (entry.graph.edges ? entry.graph.edges.length : entry.graph.edgeCount)
        + ' hash=' + (entry.terrain ? entry.terrain.hash : entry.graph.hash)
        + (metrics ? ' flat=' + (metrics.flatShare * 100).toFixed(1)
          + '% lakes=' + metrics.lakeCount
          + ' depth=' + metrics.valleyDepthPct.toFixed(1) + '%' : '')
        + (climateMetrics ? ' climate=' + entry.climate.hash
          + ' temp=' + climateMetrics.tempMeanMin.toFixed(1) + '..'
          + climateMetrics.tempMeanMax.toFixed(1)
          + ' precip=' + Math.round(climateMetrics.precipMin) + '..'
          + Math.round(climateMetrics.precipMax)
          + ' forest=' + (climateMetrics.forestShare * 100).toFixed(1) + '%' : '')
        + (entry.allHit ? ' cache-hit' : ' cache-miss'));
    } catch (err) {
      setProgress(0, 'Fehler');
      statsEl.textContent = 'Fehler: ' + (err && err.message ? err.message : String(err));
      console.error(err);
    }
    busy = false;
    if (pending) {
      pending = false;
      render(false);
    }
  }

  $('regen').addEventListener('click', function () {
    render(true);
  });
  seedEl.addEventListener('change', function () { render(false); });
  resEl.addEventListener('change', function () { render(false); });
  radiusEl.addEventListener('change', function () { render(false); });
  viewEl.addEventListener('change', function () {
    syncStage();
    if (!cache) return;
    if (viewEl.value === 'terrain') {
      ensureAoiContainsChunk(cache);
      syncAoiControls();
      syncChunkControls();
      drawOverview(cache);
      return;
    }
    const aoi = draw(cache, viewEl.value);
    if (aoi && viewEl.value === 'chunk') showChunkStatus(cache, aoi);
    else if (aoi) showAoiStatus(cache, aoi);
    else updateStatus(cache);
  });
  if (brooksEl) {
    brooksEl.addEventListener('change', function () {
      brooksMode = brooksEl.value === '1';
      if (!cache) return;
      setRiverHierarchyDataset(cache.terrain);
      updateStatus(cache);
      if (viewEl.value === 'terrain') {
        overviewLayer = null;
        drawOverview(cache);
      } else if (viewEl.value === 'lakes') {
        drawTerrain(cache, true);
      } else if (viewEl.value === 'aoi') {
        redrawAoi(cache);
      } else if (viewEl.value === 'chunk') {
        redrawChunk(cache);
      }
    });
  }
  if (aoiSizeEl) {
    aoiSizeEl.addEventListener('change', function () {
      aoiState.size = normalizeAoiSize(aoiSizeEl.value);
      syncAoiControls();
      if (cache && overviewActive()) {
        ensureChunkInAoi(cache);
        drawOverview(cache);
      } else if (cache && viewEl.value === 'aoi') {
        redrawAoi(cache);
      }
    });
  }
  if (aoiMicroEl) {
    aoiMicroEl.addEventListener('input', function () {
      aoiState.microrelief = clampValue(finiteValue(aoiMicroEl.value, 0.6), 0, 2);
      setOutput(aoiMicroOut, aoiState.microrelief.toFixed(2) + ' m');
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
      else if (cache && viewEl.value === 'chunk') redrawChunk(cache);
    });
  }
  if (aoiStructureEl) {
    aoiStructureEl.addEventListener('input', function () {
      aoiState.structure = clampValue(finiteValue(aoiStructureEl.value, 1), 0, 2);
      setOutput(aoiStructureOut, aoiState.structure.toFixed(2) + '×');
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiFbmEl) {
    aoiFbmEl.addEventListener('input', function () {
      aoiState.fbm = clampValue(finiteValue(aoiFbmEl.value, 0.38), 0, 2);
      setOutput(aoiFbmOut, aoiState.fbm.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiRidgeEl) {
    aoiRidgeEl.addEventListener('input', function () {
      aoiState.ridge = clampValue(finiteValue(aoiRidgeEl.value, 1), 0, 3);
      setOutput(aoiRidgeOut, aoiState.ridge.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiValleyStrengthEl) {
    aoiValleyStrengthEl.addEventListener('input', function () {
      aoiState.valleyStrength = clampValue(finiteValue(aoiValleyStrengthEl.value, 0.34), 0, 2);
      setOutput(aoiValleyStrengthOut, aoiState.valleyStrength.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiBillowEl) {
    aoiBillowEl.addEventListener('input', function () {
      aoiState.billow = clampValue(finiteValue(aoiBillowEl.value, 0), 0, 2);
      setOutput(aoiBillowOut, aoiState.billow.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiWarpEl) {
    aoiWarpEl.addEventListener('input', function () {
      aoiState.warp = clampValue(finiteValue(aoiWarpEl.value, 0.18), 0, 1.5);
      setOutput(aoiWarpOut, aoiState.warp.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiErosionEl) {
    aoiErosionEl.addEventListener('input', function () {
      aoiState.erosion = clampValue(finiteValue(aoiErosionEl.value, 0.55), 0, 1.5);
      setOutput(aoiErosionOut, aoiState.erosion.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiItersEl) {
    aoiItersEl.addEventListener('input', function () {
      aoiState.iters = clampValue(Math.round(finiteValue(aoiItersEl.value, 8)), 0, 16);
      setOutput(aoiItersOut, String(aoiState.iters));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiRiverDepthEl) {
    aoiRiverDepthEl.addEventListener('input', function () {
      aoiState.riverDepth = clampValue(finiteValue(aoiRiverDepthEl.value, 1), 0, 2.5);
      setOutput(aoiRiverDepthOut, aoiState.riverDepth.toFixed(2) + '×');
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiHardnessEl) {
    aoiHardnessEl.addEventListener('input', function () {
      aoiState.hardness = clampValue(finiteValue(aoiHardnessEl.value, 0), 0, 1);
      setOutput(aoiHardnessOut, aoiState.hardness.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiSedimentEl) {
    aoiSedimentEl.addEventListener('input', function () {
      aoiState.sediment = clampValue(finiteValue(aoiSedimentEl.value, 0), 0, 5);
      setOutput(aoiSedimentOut, aoiState.sediment.toFixed(2) + ' m');
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiTalusEl) {
    aoiTalusEl.addEventListener('input', function () {
      aoiState.talus = clampValue(finiteValue(aoiTalusEl.value, 0), 0, 1);
      setOutput(aoiTalusOut, aoiState.talus.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiDepositionEl) {
    aoiDepositionEl.addEventListener('input', function () {
      aoiState.deposition = clampValue(finiteValue(aoiDepositionEl.value, 0), 0, 1);
      setOutput(aoiDepositionOut, aoiState.deposition.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiSmoothEl) {
    aoiSmoothEl.addEventListener('input', function () {
      aoiState.smooth = clampValue(finiteValue(aoiSmoothEl.value, 0), 0, 1);
      setOutput(aoiSmoothOut, aoiState.smooth.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiSmoothRadiusEl) {
    aoiSmoothRadiusEl.addEventListener('input', function () {
      aoiState.smoothRadius = clampValue(Math.round(finiteValue(aoiSmoothRadiusEl.value, 2)), 1, 3);
      setOutput(aoiSmoothRadiusOut, aoiState.smoothRadius + ' px');
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiValleyEl) {
    aoiValleyEl.addEventListener('input', function () {
      aoiState.valley = clampValue(finiteValue(aoiValleyEl.value, 0), 0, 1);
      setOutput(aoiValleyOut, aoiState.valley.toFixed(2));
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiCutoffEl) {
    aoiCutoffEl.addEventListener('input', function () {
      aoiState.cutoff = clampValue(Math.round(finiteValue(aoiCutoffEl.value, 0)), 0, 20);
      setOutput(aoiCutoffOut, aoiState.cutoff > 0 ? aoiState.cutoff + ' m' : 'aus');
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
      else if (cache && viewEl.value === 'chunk') redrawChunk(cache);
    });
  }
  if (aoiRiverWidthEl) {
    aoiRiverWidthEl.addEventListener('input', function () {
      aoiState.riverWidth = clampValue(finiteValue(aoiRiverWidthEl.value, 0), 0, 2);
      setOutput(aoiRiverWidthOut, aoiState.riverWidth > 0
        ? aoiState.riverWidth.toFixed(2) + '×' : 'neutral');
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
      else if (cache && viewEl.value === 'chunk') redrawChunk(cache);
    });
  }
  if (aoiPreset6El) {
    aoiPreset6El.addEventListener('change', function () {
      if (aoiPreset6El.value === 'custom') return;
      applyAoiPreset6(aoiPreset6El.value, true);
    });
  }
  if (aoiDensityEl) {
    aoiDensityEl.addEventListener('input', function () {
      aoiState.densityMinOrder = clampValue(Math.round(finiteValue(aoiDensityEl.value, 2)), 2, 5);
      setOutput(aoiDensityOut, 'O' + aoiState.densityMinOrder);
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  if (aoiShadeEl) {
    aoiShadeEl.addEventListener('change', function () {
      aoiState.shade = aoiShadeEl.value === 'height' ? 'height' : 'hill';
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'aoi') redrawAoi(cache);
    });
  }
  const aoiPresetSliders = [aoiMicroEl, aoiStructureEl, aoiFbmEl, aoiRidgeEl,
    aoiValleyStrengthEl, aoiBillowEl, aoiWarpEl, aoiErosionEl, aoiItersEl,
    aoiRiverDepthEl, aoiHardnessEl, aoiSedimentEl, aoiTalusEl, aoiDepositionEl,
    aoiSmoothEl, aoiSmoothRadiusEl, aoiValleyEl, aoiCutoffEl, aoiRiverWidthEl,
    aoiDensityEl];
  for (let i = 0; i < aoiPresetSliders.length; i++) {
    if (aoiPresetSliders[i]) {
      aoiPresetSliders[i].addEventListener('input', function () {
        if (aoiPreset6El) aoiPreset6El.value = 'custom';
      });
    }
  }

  function commitAoiCenter() {
    const limit = cache ? cache.res : initialAoiRes;
    if (aoiCxEl) aoiState.cx = clampValue(finiteValue(aoiCxEl.value, aoiState.cx), 0, limit);
    if (aoiCyEl) aoiState.cy = clampValue(finiteValue(aoiCyEl.value, aoiState.cy), 0, limit);
    syncAoiControls();
    if (cache && overviewActive()) {
      ensureChunkInAoi(cache);
      syncChunkControls();
      drawOverview(cache);
    } else if (cache && viewEl.value === 'aoi') {
      redrawAoi(cache);
    }
  }
  if (aoiCxEl) aoiCxEl.addEventListener('change', commitAoiCenter);
  if (aoiCyEl) aoiCyEl.addEventListener('change', commitAoiCenter);
  function commitChunkCenter() {
    const limit = cache ? cache.res - 1 : initialAoiRes - 1;
    if (chunkXEl) chunkState.x = clampValue(Math.round(finiteValue(chunkXEl.value, chunkState.x)), 0, limit);
    if (chunkYEl) chunkState.y = clampValue(Math.round(finiteValue(chunkYEl.value, chunkState.y)), 0, limit);
    if (cache && overviewActive()) {
      ensureAoiContainsChunk(cache);
      syncAoiControls();
    }
    syncChunkControls();
    if (cache && overviewActive()) drawOverview(cache);
    else if (cache && viewEl.value === 'chunk') redrawChunk(cache);
  }
  if (chunkXEl) chunkXEl.addEventListener('change', commitChunkCenter);
  if (chunkYEl) chunkYEl.addEventListener('change', commitChunkCenter);
  if (chunkViewEl) {
    chunkViewEl.addEventListener('change', function () {
      chunkState.view = chunkViewEl.value === 'material' ? 'material' : 'relief';
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'chunk') redrawChunk(cache);
    });
  }
  if (contourToggleEl) {
    contourToggleEl.addEventListener('change', function () {
      chunkState.contours = contourToggleEl.value === '1';
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'chunk') redrawChunk(cache);
    });
  }
  if (contourIntervalEl) {
    contourIntervalEl.addEventListener('change', function () {
      const value = parseInt(contourIntervalEl.value, 10);
      if ([1, 5, 10].indexOf(value) >= 0) chunkState.interval = value;
      if (cache && overviewActive()) drawOverview(cache);
      else if (cache && viewEl.value === 'chunk') redrawChunk(cache);
    });
  }
  if (chunkNavEl) {
    const chunkButtons = chunkNavEl.querySelectorAll('[data-chunk-pan]');
    for (let i = 0; i < chunkButtons.length; i++) {
      chunkButtons[i].addEventListener('click', function () {
        if (!cache) return;
        const dir = chunkButtons[i].getAttribute('data-chunk-pan');
        let dx = 0;
        let dy = 0;
        if (dir === 'left') dx = -1;
        else if (dir === 'right') dx = 1;
        else if (dir === 'up') dy = -1;
        else if (dir === 'down') dy = 1;
        viewEl.value = 'chunk';
        panChunk(cache, dx, dy);
      });
    }
  }
  if (aoiNavEl) {
    const panButtons = aoiNavEl.querySelectorAll('[data-pan]');
    for (let i = 0; i < panButtons.length; i++) {
      panButtons[i].addEventListener('click', function () {
        if (!cache) return;
        const dir = panButtons[i].getAttribute('data-pan');
        const step = aoiState.size * 0.25;
        let dx = 0;
        let dy = 0;
        if (dir === 'left') dx = -step;
        else if (dir === 'right') dx = step;
        else if (dir === 'up') dy = -step;
        else if (dir === 'down') dy = step;
        viewEl.value = 'aoi';
        panAoi(cache, dx, dy);
      });
    }
  }
  canvas.addEventListener('click', function (event) {
    if (!cache) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (viewEl.value === 'terrain') {
      handleOverviewClick(event);
      return;
    }
    if (viewEl.value === 'chunk') {
      if (!chunkCache) return;
      const aoi = chunkCache.aoi;
      const chunks = aoi.chunks;
      if (!chunks) return;
      const sx = (event.clientX - rect.left) / rect.width * aoi.size;
      const sy = (event.clientY - rect.top) / rect.height * aoi.size;
      const cellX = clampValue(Math.floor(sx / chunks.size), 0, chunks.span - 1);
      const cellY = clampValue(Math.floor(sy / chunks.size), 0, chunks.span - 1);
      const cell = chunks.cells[cellY * chunks.span + cellX];
      chunkState.x = clampValue(Math.round(cell.cx), 0, cache.res - 1);
      chunkState.y = clampValue(Math.round(cell.cy), 0, cache.res - 1);
      syncChunkControls();
      redrawChunk(cache);
    } else if (viewEl.value === 'aoi') {
      if (!aoiCache) return;
      const aoi = aoiCache.aoi;
      const sx = (event.clientX - rect.left) / rect.width * aoi.size;
      const sy = (event.clientY - rect.top) / rect.height * aoi.size;
      const target = aoiToWorldPx(sx, sy, aoi.cx, aoi.cy, aoi.size,
        aoi.params.sampleSpacingM, worldMpp(cache));
      aoiState.cx = clampValue(target.x, 0, cache.res);
      aoiState.cy = clampValue(target.y, 0, cache.res);
      syncAoiControls();
      redrawAoi(cache);
    } else {
      const bx = (event.clientX - rect.left) / rect.width * canvas.width;
      const by = (event.clientY - rect.top) / rect.height * canvas.height;
      const world = canvasToWorldPx(bx, by);
      aoiState.cx = clampValue(world.x, 0, cache.res);
      aoiState.cy = clampValue(world.y, 0, cache.res);
      viewEl.value = 'aoi';
      syncAoiControls();
      redrawAoi(cache);
    }
  });
  canvas.addEventListener('wheel', function (event) {
    if (!cache || !overviewActive() || !overviewHit) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const bx = (event.clientX - rect.left) / rect.width * canvas.width;
    const by = (event.clientY - rect.top) / rect.height * canvas.height;
    const g = overviewHit;
    if (bx < g.left || bx > g.left + g.width
      || by < g.top || by > g.top + g.height) return;
    event.preventDefault();
    stepChunkWithinAoi(cache, event.deltaY > 0 ? 1 : -1);
  }, { passive: false });
  if (aoiPreviewCanvas) {
    aoiPreviewCanvas.addEventListener('click', function (event) {
      if (!cache || !overviewActive()) return;
      const rect = aoiPreviewCanvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const aoi = ensureAoi(cache);
      const u = (event.clientX - rect.left) / rect.width;
      const v = (event.clientY - rect.top) / rect.height;
      const target = aoiToWorldPx(u * aoi.size, v * aoi.size, aoi.cx,
        aoi.cy, aoi.size, aoi.params.sampleSpacingM, worldMpp(cache));
      aoiState.cx = clampValue(target.x, 0, cache.res);
      aoiState.cy = clampValue(target.y, 0, cache.res);
      ensureChunkInAoi(cache);
      syncAoiControls();
      syncChunkControls();
      drawOverview(cache);
    });
  }
  if (chunkPreviewCanvas) {
    chunkPreviewCanvas.addEventListener('click', function (event) {
      if (!cache || !overviewActive()) return;
      const rect = chunkPreviewCanvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const aoi = ensureChunkAoi(cache);
      const chunks = aoi.chunks;
      if (!chunks) return;
      const u = (event.clientX - rect.left) / rect.width;
      const v = (event.clientY - rect.top) / rect.height;
      const cellX = clampValue(Math.floor(u * chunks.span), 0, chunks.span - 1);
      const cellY = clampValue(Math.floor(v * chunks.span), 0, chunks.span - 1);
      const cell = chunks.cells[cellY * chunks.span + cellX];
      chunkState.x = clampValue(Math.round(cell.cx), 0, cache.res - 1);
      chunkState.y = clampValue(Math.round(cell.cy), 0, cache.res - 1);
      ensureAoiContainsChunk(cache);
      syncAoiControls();
      syncChunkControls();
      drawOverview(cache);
    });
    chunkPreviewCanvas.addEventListener('wheel', function (event) {
      if (!cache || !overviewActive()) return;
      event.preventDefault();
      stepChunkWithinAoi(cache, event.deltaY > 0 ? 1 : -1);
    }, { passive: false });
  }
  document.addEventListener('keydown', function (event) {
    if (!cache) return;
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (viewEl.value === 'terrain') {
      const step = aoiState.size * 0.25;
      if (event.key === 'ArrowLeft') panOverviewAoi(cache, -step, 0);
      else if (event.key === 'ArrowRight') panOverviewAoi(cache, step, 0);
      else if (event.key === 'ArrowUp') panOverviewAoi(cache, 0, -step);
      else if (event.key === 'ArrowDown') panOverviewAoi(cache, 0, step);
      else return;
      event.preventDefault();
      return;
    }
    if (viewEl.value === 'chunk') {
      if (event.key === 'ArrowLeft') panChunk(cache, -1, 0);
      else if (event.key === 'ArrowRight') panChunk(cache, 1, 0);
      else if (event.key === 'ArrowUp') panChunk(cache, 0, -1);
      else if (event.key === 'ArrowDown') panChunk(cache, 0, 1);
      else return;
      event.preventDefault();
      return;
    }
    if (viewEl.value !== 'aoi') return;
    const step = aoiState.size * 0.25;
    if (event.key === 'ArrowLeft') panAoi(cache, -step, 0);
    else if (event.key === 'ArrowRight') panAoi(cache, step, 0);
    else if (event.key === 'ArrowUp') panAoi(cache, 0, -step);
    else if (event.key === 'ArrowDown') panAoi(cache, 0, step);
    else if (event.key === '+' || event.key === '=') setAoiSize(cache, cycleAoiSize(aoiState.size, -1));
    else if (event.key === '-' || event.key === '_') setAoiSize(cache, cycleAoiSize(aoiState.size, 1));
    else return;
    event.preventDefault();
  });
  presetEl.addEventListener('change', function () {
    applyPreset(presetEl.value, true);
  });
  const sliders = [kspEl, depthEl, sedEl, lakeAreaEl, mainRiverEl, mountainsEl, itersEl];
  for (let i = 0; i < sliders.length; i++) {
    sliders[i].addEventListener('input', function () {
      presetEl.value = 'custom';
      updateLandscapeOutputs();
      scheduleLiveBuild();
    });
    sliders[i].addEventListener('change', function () {
      presetEl.value = 'custom';
      updateLandscapeOutputs();
      scheduleLiveBuild();
    });
  }
  const climateSliders = [latitudeEl, lapseEl, windEl, continentalityEl, moistureFactorEl];
  for (let i = 0; i < climateSliders.length; i++) {
    climateSliders[i].addEventListener('input', function () {
      updateClimateOutputs();
      scheduleLiveBuild();
    });
    climateSliders[i].addEventListener('change', function () {
      updateClimateOutputs();
      scheduleLiveBuild();
    });
  }
  const initialPreset = query.get('preset');
  if (initialPreset && PRESET_NAMES.indexOf(initialPreset) >= 0) {
    applyPreset(initialPreset, false);
  } else {
    presetEl.value = 'realistisch';
    baseLandscape = TERRAIN_API.landscapeOptions(TERRAIN_API.landscapePresets.realistisch);
    setLandscapeControls(baseLandscape);
  }
  setClimateControls(baseClimate);
  if (query.get('latitude') && isFinite(parseFloat(query.get('latitude')))) {
    latitudeEl.value = query.get('latitude');
  }
  if (query.get('lapse') && isFinite(parseFloat(query.get('lapse')))) {
    lapseEl.value = query.get('lapse');
  }
  if (query.get('wind') && isFinite(parseFloat(query.get('wind')))) {
    windEl.value = query.get('wind');
  }
  if (query.get('continentality') && isFinite(parseFloat(query.get('continentality')))) {
    continentalityEl.value = query.get('continentality');
  }
  if (query.get('moisture') && isFinite(parseFloat(query.get('moisture')))) {
    moistureFactorEl.value = query.get('moisture');
  }
  updateClimateOutputs();
  const initialAoiPreset6 = query.get('aoipreset');
  if (initialAoiPreset6 && AOI_PRESETS6[initialAoiPreset6]) {
    applyAoiPreset6(initialAoiPreset6, false);
  } else if (aoiPreset6El) {
    aoiPreset6El.value = AOI_PRESET_DEFAULT;
  }
  syncAoiControls();
  syncChunkControls();
  syncStage();
  render(false);
})();
