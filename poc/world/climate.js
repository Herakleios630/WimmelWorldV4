(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_CLIMATE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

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
  const BIOME_COLORS = [
    '#1e3048',
    '#d8c98a',
    '#a9b8a4',
    '#245c47',
    '#58a35a',
    '#c2b96c',
    '#4f8f7a',
    '#8a8580',
    '#eef4f8',
  ];
  const BIOME_RGB = [
    [30, 48, 72],
    [216, 201, 138],
    [169, 184, 164],
    [36, 92, 71],
    [88, 163, 90],
    [194, 185, 108],
    [79, 143, 122],
    [138, 133, 128],
    [238, 244, 248],
  ];
  const VEGETATION_NAMES = [
    'Wasser',
    'Schnee/Eis',
    'Fels',
    'Alpinrasen',
    'Krummholz',
    'Tundra-Vegetation',
    'Gras/Steppe',
    'Schilf/Feuchtvegetation',
    'Nadelwald',
    'Mischwald',
    'Laubwald',
    'Küstenvegetation',
  ];
  const VEGETATION_COLORS = [
    '#1e3048',
    '#eef4f8',
    '#8a8580',
    '#9aa77a',
    '#6b7a4a',
    '#9fb3a3',
    '#b7b36a',
    '#6f8f5f',
    '#245c43',
    '#3f7f4f',
    '#6aa84f',
    '#c9c07a',
  ];
  const VEGETATION_RGB = [
    [30, 48, 72],
    [238, 244, 248],
    [138, 133, 128],
    [154, 167, 122],
    [107, 122, 74],
    [159, 179, 163],
    [183, 179, 106],
    [111, 143, 95],
    [36, 92, 67],
    [63, 127, 79],
    [106, 168, 79],
    [201, 192, 122],
  ];
  const WATER = 0;
  const COAST = 1;
  const TUNDRA = 2;
  const TAIGA = 3;
  const TEMPERATE_FOREST = 4;
  const GRASSLAND = 5;
  const WETLAND = 6;
  const ALPINE = 7;
  const SNOW = 8;
  const VEG_WATER = 0;
  const VEG_SNOW = 1;
  const VEG_ROCK = 2;
  const VEG_ALPINE_MEADOW = 3;
  const VEG_KRUMMHOLZ = 4;
  const VEG_TUNDRA = 5;
  const VEG_GRASS = 6;
  const VEG_REEDS = 7;
  const VEG_CONIFER = 8;
  const VEG_MIXED = 9;
  const VEG_DECIDUOUS = 10;
  const VEG_COAST = 11;

  const DEFAULTS = {
    latitudeDeg: 48,
    latitudeSpanDeg: 20,
    equatorTempC: 30,
    latitudeTempDropCPerDeg: 0.42,
    reliefMeters: 3200,
    lapseRateCPerKm: 6.5,
    inlandMeanCoolC: 1.5,
    seasonalBaseC: 8,
    seasonalContinentC: 10,
    continentalityScalePx: 260,
    continentalityStrength: 1,
    basePrecipMm: 700,
    coastalPrecipMm: 350,
    coastalWetScalePx: 90,
    orographicPrecipMm: 700,
    orographicHeightRange: 0.22,
    orographicDistancePx: 24,
    orographicSmoothPx: 3,
    continentalDryMm: 220,
    latitudePrecipMmPerDeg: 3,
    windFromDeg: 270,
    riverMoistureVolume: 16,
    moisturePrecipScaleMm: 1800,
    moistureWaterScalePx: 36,
    moistureGroundwaterScalePx: 160,
    moistureFactor: 1,
    treeLineSummerC: 10,
    snowSummerC: 3,
    krummholzBandC: 2.5,
    treeLineMoistureMinMm: 350,
    windTreeLinePenalty: 0.15,
    tundraSummerC: 8,
    taigaSummerC: 14,
    taigaMoistureMin: 0.40,
    forestMoistureMin: 0.50,
    forestPrecipMinMm: 650,
    wetlandMoistureMin: 0.45,
    wetlandSlopeMax: 0.012,
    wetlandWaterRangePx: 6,
    riverWetlandRangePx: 2,
    coastBandPx: 6,
    coastHeightMax: 0.18,
    alpineRockSlope: 0.01,
  };
  const RANGES = {
    latitudeDeg: [-70, 80],
    latitudeSpanDeg: [2, 60],
    equatorTempC: [10, 40],
    latitudeTempDropCPerDeg: [0, 0.8],
    reliefMeters: [500, 8000],
    lapseRateCPerKm: [0.2, 12],
    inlandMeanCoolC: [0, 8],
    seasonalBaseC: [0, 25],
    seasonalContinentC: [0, 30],
    continentalityScalePx: [20, 2000],
    continentalityStrength: [0, 2],
    basePrecipMm: [50, 4000],
    coastalPrecipMm: [0, 4000],
    coastalWetScalePx: [4, 1000],
    orographicPrecipMm: [0, 4000],
    orographicHeightRange: [0.01, 1],
    orographicDistancePx: [1, 256],
    orographicSmoothPx: [0, 16],
    continentalDryMm: [0, 4000],
    latitudePrecipMmPerDeg: [-50, 50],
    windFromDeg: [0, 360],
    riverMoistureVolume: [0, 100000],
    moisturePrecipScaleMm: [100, 8000],
    moistureWaterScalePx: [1, 500],
    moistureGroundwaterScalePx: [1, 2000],
    moistureFactor: [0, 2],
    treeLineSummerC: [-10, 30],
    snowSummerC: [-20, 20],
    krummholzBandC: [0, 15],
    treeLineMoistureMinMm: [0, 3000],
    windTreeLinePenalty: [0, 1],
    tundraSummerC: [-10, 25],
    taigaSummerC: [-5, 30],
    taigaMoistureMin: [0, 1],
    forestMoistureMin: [0, 1],
    forestPrecipMinMm: [0, 4000],
    wetlandMoistureMin: [0, 1],
    wetlandSlopeMax: [0, 0.5],
    wetlandWaterRangePx: [0, 1000],
    riverWetlandRangePx: [0, 1000],
    coastBandPx: [0, 100],
    coastHeightMax: [0, 1],
    alpineRockSlope: [0, 0.5],
  };
  const PARAM_KEYS = Object.keys(DEFAULTS);
  const INF = 1e12;
  const SQRT2 = Math.SQRT2;

  function clamp(value, lo, hi) {
    if (value < lo) return lo;
    if (value > hi) return hi;
    return value;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function normalizeClimate(input) {
    const src = input || {};
    const out = {};
    for (let i = 0; i < PARAM_KEYS.length; i++) {
      const key = PARAM_KEYS[i];
      let value = src[key];
      if (value === undefined || value === null || value === '') {
        value = DEFAULTS[key];
      }
      value = Number(value);
      if (!isFinite(value)) value = DEFAULTS[key];
      const range = RANGES[key];
      out[key] = clamp(value, range[0], range[1]);
    }
    if (out.latitudeSpanDeg <= 0) out.latitudeSpanDeg = DEFAULTS.latitudeSpanDeg;
    out.windFromDeg = ((out.windFromDeg % 360) + 360) % 360;
    return out;
  }

  function climateKey(input) {
    const opts = normalizeClimate(input);
    const parts = [];
    for (let i = 0; i < PARAM_KEYS.length; i++) {
      const key = PARAM_KEYS[i];
      parts.push(key + '=' + opts[key].toFixed(6));
    }
    return parts.join(';');
  }

  function distanceTransform(source, res) {
    const total = res * res;
    const out = new Float32Array(total);
    for (let i = 0; i < total; i++) out[i] = source[i] ? 0 : INF;
    for (let y = 0; y < res; y++) {
      const row = y * res;
      for (let x = 0; x < res; x++) {
        const idx = row + x;
        let d = out[idx];
        if (d === 0) continue;
        if (x > 0) {
          const v = out[idx - 1] + 1;
          if (v < d) d = v;
        }
        if (y > 0) {
          if (x > 0) {
            const v = out[idx - res - 1] + SQRT2;
            if (v < d) d = v;
          }
          const vu = out[idx - res] + 1;
          if (vu < d) d = vu;
          if (x + 1 < res) {
            const v = out[idx - res + 1] + SQRT2;
            if (v < d) d = v;
          }
        }
        out[idx] = d;
      }
    }
    for (let y = res - 1; y >= 0; y--) {
      const row = y * res;
      for (let x = res - 1; x >= 0; x--) {
        const idx = row + x;
        let d = out[idx];
        if (d === 0) continue;
        if (x + 1 < res) {
          const v = out[idx + 1] + 1;
          if (v < d) d = v;
        }
        if (y + 1 < res) {
          if (x + 1 < res) {
            const v = out[idx + res + 1] + SQRT2;
            if (v < d) d = v;
          }
          const vd = out[idx + res] + 1;
          if (vd < d) d = vd;
          if (x > 0) {
            const v = out[idx + res - 1] + SQRT2;
            if (v < d) d = v;
          }
        }
        out[idx] = d;
      }
    }
    return out;
  }

  function plotLine(mask, res, x0, y0, x1, y1) {
    let x = Math.round(x0);
    let y = Math.round(y0);
    const ex = Math.round(x1);
    const ey = Math.round(y1);
    const dx = Math.abs(ex - x);
    const dy = Math.abs(ey - y);
    const sx = x < ex ? 1 : -1;
    const sy = y < ey ? 1 : -1;
    let err = dx - dy;
    while (true) {
      if (x >= 0 && x < res && y >= 0 && y < res) mask[y * res + x] = 1;
      if (x === ex && y === ey) break;
      const e2 = err * 2;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
  }

  function riverMaskOf(terrain, res, threshold) {
    const mask = new Uint8Array(res * res);
    const nodes = terrain.nodes;
    const rivers = terrain.rivers;
    const volumes = terrain.volumes;
    if (!nodes || !rivers || !volumes || !(threshold >= 0)) return mask;
    for (let i = 0; i < rivers.length; i++) {
      const a = rivers[i][0];
      const b = rivers[i][1];
      if ((volumes[a] + volumes[b]) * 0.5 < threshold) continue;
      const na = nodes[a];
      const nb = nodes[b];
      if (!na || !nb) continue;
      plotLine(mask, res, na.x, na.y, nb.x, nb.y);
    }
    return mask;
  }

  function boxBlur(src, res, radius) {
    if (!(radius > 0)) {
      const copy = new Float32Array(src.length);
      copy.set(src);
      return copy;
    }
    const r = Math.max(1, Math.round(radius));
    const size = r * 2 + 1;
    const tmp = new Float32Array(src.length);
    for (let y = 0; y < res; y++) {
      const row = y * res;
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const x = k < 0 ? 0 : (k >= res ? res - 1 : k);
        sum += src[row + x];
      }
      for (let x = 0; x < res; x++) {
        tmp[row + x] = sum / size;
        const outX = x - r;
        const inX = x + r + 1;
        const outClamped = outX < 0 ? 0 : outX;
        const inClamped = inX >= res ? res - 1 : inX;
        sum += src[row + inClamped] - src[row + outClamped];
      }
    }
    const out = new Float32Array(src.length);
    for (let x = 0; x < res; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const y = k < 0 ? 0 : (k >= res ? res - 1 : k);
        sum += tmp[y * res + x];
      }
      for (let y = 0; y < res; y++) {
        out[y * res + x] = sum / size;
        const outY = y - r;
        const inY = y + r + 1;
        const outClamped = outY < 0 ? 0 : outY;
        const inClamped = inY >= res ? res - 1 : inY;
        sum += tmp[inClamped * res + x] - tmp[outClamped * res + x];
      }
    }
    return out;
  }

  function sampleBilinear(field, res, x, y) {
    let fx = x;
    let fy = y;
    if (fx < 0) fx = 0;
    else if (fx > res - 1) fx = res - 1;
    if (fy < 0) fy = 0;
    else if (fy > res - 1) fy = res - 1;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = x0 + 1 < res ? x0 + 1 : x0;
    const y1 = y0 + 1 < res ? y0 + 1 : y0;
    const tx = fx - x0;
    const ty = fy - y0;
    const top = lerp(field[y0 * res + x0], field[y0 * res + x1], tx);
    const bottom = lerp(field[y1 * res + x0], field[y1 * res + x1], tx);
    return lerp(top, bottom, ty);
  }

  function hashClimate(seed, res, terrainHash, signature, arrays) {
    let h = 0x811c9dc5 >>> 0;
    function add(v) {
      h ^= (v >>> 0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    function addText(text) {
      for (let i = 0; i < text.length; i++) add(text.charCodeAt(i));
    }
    add(seed);
    add(res);
    addText(terrainHash || '');
    addText(signature);
    for (let a = 0; a < arrays.length; a++) {
      const arr = arrays[a];
      add(arr.length);
      for (let i = 0; i < arr.length; i++) add(Math.round(arr[i] * 1000) + 65536);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function* buildClimateGen(options) {
    const t0 = performance.now();
    const opts = normalizeClimate(options && options.climate ? options.climate : options);
    const terrain = options && options.terrain ? options.terrain : options;
    if (!terrain || !terrain.heightGrid || !terrain.mask) {
      throw new Error('climate: terrain mit heightGrid und mask erforderlich');
    }
    const res = Number(options && options.res) === 512 || Number(options && options.res) === 1024
      ? Number(options.res)
      : (terrain.res === 512 ? 512 : 1024);
    const total = res * res;
    const seed = ((Number(options && options.seed) >>> 0) || (Number(terrain.seed) >>> 0) || 1);
    const scale = res / 1024;
    const mask = terrain.mask;
    const heightGrid = terrain.heightGrid;
    const surfaceGrid = terrain.surfaceGrid || heightGrid;
    const lakeMask = terrain.lakeMask || new Uint8Array(total);
    const signature = climateKey(opts);
    const params = Object.assign({}, opts, {
      seed: seed,
      res: res,
      terrainHash: terrain.hash || '',
      signature: signature,
      pixelScale: scale,
      effectiveContinentalityScalePx: Math.max(1, opts.continentalityScalePx * scale),
      effectiveCoastalWetScalePx: Math.max(1, opts.coastalWetScalePx * scale),
      effectiveOrographicDistancePx: Math.max(1, opts.orographicDistancePx * scale),
      effectiveOrographicSmoothPx: Math.max(0, opts.orographicSmoothPx * scale),
      effectiveMoistureWaterScalePx: Math.max(1, opts.moistureWaterScalePx * scale),
      effectiveMoistureGroundwaterScalePx: Math.max(1, opts.moistureGroundwaterScalePx * scale),
      effectiveWetlandWaterRangePx: Math.max(1, opts.wetlandWaterRangePx * scale),
      effectiveRiverWetlandRangePx: Math.max(1, opts.riverWetlandRangePx * scale),
      effectiveCoastBandPx: Math.max(1, opts.coastBandPx * scale),
      lapseTotalC: opts.lapseRateCPerKm * opts.reliefMeters / 1000,
    });
    const temperature = new Float32Array(total);
    const tempSummer = new Float32Array(total);
    const tempWinter = new Float32Array(total);
    const precipitation = new Float32Array(total);
    const moisture = new Float32Array(total);
    const biome = new Uint8Array(total);
    const vegetation = new Uint8Array(total);
    const vegetationDensity = new Float32Array(total);
    const treeLine = new Float32Array(total);
    const treeLineMask = new Uint8Array(total);

    yield { phase: 'climate', step: 'water', progress: 0.04 };
    const oceanSource = new Uint8Array(total);
    for (let i = 0; i < total; i++) oceanSource[i] = mask[i] ? 0 : 1;
    const oceanDistance = distanceTransform(oceanSource, res);
    const riverMask = riverMaskOf(terrain, res, opts.riverMoistureVolume);
    const waterSource = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      waterSource[i] = (!mask[i] || lakeMask[i]) ? 1 : 0;
    }
    const waterDistance = distanceTransform(waterSource, res);
    const riverDistance = distanceTransform(riverMask, res);

    yield { phase: 'climate', step: 'temperature', progress: 0.24 };
    const smoothRadius = Math.max(0, Math.round(params.effectiveOrographicSmoothPx));
    const smoothHeight = boxBlur(surfaceGrid, res, smoothRadius);
    const windRad = opts.windFromDeg * Math.PI / 180;
    const windX = -Math.sin(windRad);
    const windY = -Math.cos(windRad);
    const orographicDistance = params.effectiveOrographicDistancePx;
    const lapseTotal = params.lapseTotalC;
    const contScale = params.effectiveContinentalityScalePx;
    const coastScale = params.effectiveCoastalWetScalePx;
    const waterScale = params.effectiveMoistureWaterScalePx;
    const groundwaterScale = params.effectiveMoistureGroundwaterScalePx;
    const wetlandWaterRange = params.effectiveWetlandWaterRangePx;
    const riverWetlandRange = params.effectiveRiverWetlandRangePx;
    const coastBand = params.effectiveCoastBandPx;
    const krummholzBandH = lapseTotal > 0 ? opts.krummholzBandC / lapseTotal : 0;
    const moistureFactor = opts.moistureFactor;
    const biomeCounts = new Int32Array(BIOME_NAMES.length);
    const vegetationCounts = new Int32Array(VEGETATION_NAMES.length);
    let landPixels = 0;
    let dryLandPixels = 0;
    let lakePixels = 0;
    let waterPixels = 0;
    let tempMin = Infinity;
    let tempMax = -Infinity;
    let tempSum = 0;
    let summerMin = Infinity;
    let summerMax = -Infinity;
    let summerSum = 0;
    let winterMin = Infinity;
    let winterMax = -Infinity;
    let winterSum = 0;
    let precipMin = Infinity;
    let precipMax = -Infinity;
    let precipSum = 0;
    let moistureMin = Infinity;
    let moistureMax = -Infinity;
    let moistureSum = 0;
    let treeLineMin = Infinity;
    let treeLineMax = -Infinity;
    let treeLineSum = 0;
    let forestPixels = 0;
    let snowPixels = 0;
    let wetlandPixels = 0;
    let tundraPixels = 0;
    let alpinePixels = 0;
    let coastPixels = 0;
    let luvSum = 0;
    let luvCount = 0;
    let leeSum = 0;
    let leeCount = 0;
    let seasonalitySum = 0;
    let seasonalityCount = 0;
    let sumH = 0;
    let sumH2 = 0;
    let sumT = 0;
    let sumT2 = 0;
    let sumHT = 0;
    let nan = 0;

    for (let y = 0; y < res; y++) {
      const row = y * res;
      const latitude = opts.latitudeDeg + (0.5 - (y + 0.5) / res) * opts.latitudeSpanDeg;
      const seaMeanBase = opts.equatorTempC - opts.latitudeTempDropCPerDeg * Math.abs(latitude);
      for (let x = 0; x < res; x++) {
        const idx = row + x;
        const land = mask[idx] ? 1 : 0;
        const lake = lakeMask[idx] ? 1 : 0;
        const isDryLand = land && !lake;
        const surface = isDryLand ? surfaceGrid[idx] : (lake ? surfaceGrid[idx] : 0);
        const oceanDist = oceanDistance[idx];
        const waterDist = waterDistance[idx];
        const riverDist = riverDistance[idx];
        const contRaw = 1 - Math.exp(-oceanDist / contScale);
        const continentality = clamp(contRaw * opts.continentalityStrength, 0, 1.5);
        const coastWet = Math.exp(-oceanDist / coastScale);
        const waterWet = Math.exp(-waterDist / waterScale);
        const groundwater = Math.exp(-waterDist / groundwaterScale);
        const upX = x - windX * orographicDistance;
        const upY = y - windY * orographicDistance;
        const upX2 = x - windX * orographicDistance * 2;
        const upY2 = y - windY * orographicDistance * 2;
        const hHere = smoothHeight[idx];
        const hUp1 = sampleBilinear(smoothHeight, res, upX, upY);
        const hUp2 = sampleBilinear(smoothHeight, res, upX2, upY2);
        const hUp = hUp1 * 0.6 + hUp2 * 0.4;
        const rise = hHere - hUp;
        const oro = isDryLand ? clamp(rise / opts.orographicHeightRange, -1, 1) : 0;
        const windExposure = oro > 0 ? oro : 0;
        const meanSea = seaMeanBase - opts.inlandMeanCoolC * continentality;
        const seasonAmp = opts.seasonalBaseC + opts.seasonalContinentC * continentality;
        const lapseHere = lapseTotal * surface;
        let mean = meanSea - lapseHere;
        let summer = mean + seasonAmp;
        let winter = mean - seasonAmp;
        if (!isFinite(mean)) {
          mean = 0;
          nan++;
        }
        if (!isFinite(summer)) summer = mean;
        if (!isFinite(winter)) winter = mean;
        temperature[idx] = mean;
        tempSummer[idx] = summer;
        tempWinter[idx] = winter;
        const latitudeGain = (opts.latitudeDeg - latitude) * opts.latitudePrecipMmPerDeg;
        let precip = opts.basePrecipMm + opts.coastalPrecipMm * coastWet + latitudeGain
          - opts.continentalDryMm * continentality + opts.orographicPrecipMm * oro;
        precip = clamp(precip, 60, 4500);
        if (!isFinite(precip)) {
          precip = 60;
          nan++;
        }
        precipitation[idx] = precip;
        const precipN = clamp(precip / opts.moisturePrecipScaleMm, 0, 1);
        const tempDry = clamp((mean - 5) / 25, 0, 1);
        let moist = (0.55 * precipN + 0.22 * waterWet + 0.15 * groundwater
          + 0.08 * (1 - tempDry)) * moistureFactor;
        moist = clamp(moist, 0, 1);
        moisture[idx] = moist;
        const seasonality = clamp(0.10 + 0.08 * continentality - 0.06 * coastWet, 0, 0.35);
        seasonalitySum += seasonality;
        seasonalityCount++;
        const slope = isDryLand ? (function () {
          const xL = x > 0 ? idx - 1 : idx;
          const xR = x + 1 < res ? idx + 1 : idx;
          const yU = y > 0 ? idx - res : idx;
          const yD = y + 1 < res ? idx + res : idx;
          const gx = (heightGrid[xR] - heightGrid[xL]) * 0.5;
          const gy = (heightGrid[yD] - heightGrid[yU]) * 0.5;
          return Math.sqrt(gx * gx + gy * gy) * scale;
        })() : 0;
        let treeH = lapseTotal > 0 ? (meanSea + seasonAmp - opts.treeLineSummerC) / lapseTotal : 0;
        treeH = clamp(treeH, 0, 1);
        if (precip < opts.treeLineMoistureMinMm && opts.treeLineMoistureMinMm > 0) {
          treeH *= 0.7 + 0.3 * (precip / opts.treeLineMoistureMinMm);
        }
        treeH *= 1 - opts.windTreeLinePenalty * windExposure;
        treeH = clamp(treeH, 0, 1);
        let snowH = lapseTotal > 0 ? (meanSea + seasonAmp - opts.snowSummerC) / lapseTotal : 0;
        snowH = clamp(snowH, 0, 1);
        let bio = WATER;
        if (!land || lake) {
          bio = WATER;
        } else if (surface >= snowH) {
          bio = SNOW;
        } else if (summer < opts.tundraSummerC) {
          bio = TUNDRA;
        } else if (surface >= treeH) {
          bio = ALPINE;
        } else if (moist >= opts.wetlandMoistureMin && slope <= opts.wetlandSlopeMax
          && (waterDist <= wetlandWaterRange || riverDist <= riverWetlandRange)) {
          bio = WETLAND;
        } else if (oceanDist <= coastBand && surface <= opts.coastHeightMax) {
          bio = COAST;
        } else if (summer < opts.taigaSummerC && moist >= opts.taigaMoistureMin) {
          bio = TAIGA;
        } else if (moist >= opts.forestMoistureMin && precip >= opts.forestPrecipMinMm) {
          bio = TEMPERATE_FOREST;
        } else {
          bio = GRASSLAND;
        }
        let veg = VEG_WATER;
        if (!land || lake) {
          veg = VEG_WATER;
        } else if (bio === SNOW) {
          veg = VEG_SNOW;
        } else if (bio === TUNDRA) {
          veg = VEG_TUNDRA;
        } else if (surface >= treeH) {
          if (surface <= treeH + krummholzBandH && bio !== SNOW) veg = VEG_KRUMMHOLZ;
          else if (slope > opts.alpineRockSlope) veg = VEG_ROCK;
          else veg = VEG_ALPINE_MEADOW;
        } else if (bio === WETLAND) {
          veg = VEG_REEDS;
        } else if (bio === TAIGA) {
          veg = VEG_CONIFER;
        } else if (bio === TEMPERATE_FOREST) {
          veg = (summer >= 16 && moist >= 0.55) ? VEG_DECIDUOUS : VEG_MIXED;
        } else if (bio === GRASSLAND) {
          veg = VEG_GRASS;
        } else if (bio === COAST) {
          veg = VEG_COAST;
        }
        let density = 0;
        if (veg === VEG_CONIFER) {
          density = clamp(0.55 + 0.35 * moist - 0.20 * Math.max(0, summer - 14) / 10, 0.2, 1);
        } else if (veg === VEG_MIXED || veg === VEG_DECIDUOUS) {
          density = clamp(0.55 + 0.40 * moist, 0.25, 1);
        } else if (veg === VEG_KRUMMHOLZ) {
          density = 0.25;
        } else if (veg === VEG_REEDS) {
          density = clamp(0.60 + 0.30 * moist, 0.3, 0.95);
        } else if (veg === VEG_GRASS) {
          density = clamp(0.25 + 0.35 * moist, 0.15, 0.8);
        } else if (veg === VEG_TUNDRA) {
          density = clamp(0.15 + 0.20 * moist, 0.1, 0.5);
        } else if (veg === VEG_COAST) {
          density = clamp(0.25 + 0.25 * moist, 0.1, 0.6);
        } else if (veg === VEG_ALPINE_MEADOW) {
          density = clamp(0.18 + 0.20 * moist, 0.1, 0.5);
        } else if (veg === VEG_ROCK) {
          density = slope > opts.alpineRockSlope ? 0.03 : 0.10;
        }
        biome[idx] = bio;
        vegetation[idx] = veg;
        vegetationDensity[idx] = density;
        treeLine[idx] = land && !lake ? treeH : 0;
        const treeFlag = land && !lake && surface <= treeH ? 1 : 0;
        treeLineMask[idx] = treeFlag;
        biomeCounts[bio]++;
        vegetationCounts[veg]++;
        if (!land) {
          waterPixels++;
        } else if (lake) {
          lakePixels++;
          waterPixels++;
        } else {
          landPixels++;
          dryLandPixels++;
          if (mean < tempMin) tempMin = mean;
          if (mean > tempMax) tempMax = mean;
          tempSum += mean;
          if (summer < summerMin) summerMin = summer;
          if (summer > summerMax) summerMax = summer;
          summerSum += summer;
          if (winter < winterMin) winterMin = winter;
          if (winter > winterMax) winterMax = winter;
          winterSum += winter;
          if (precip < precipMin) precipMin = precip;
          if (precip > precipMax) precipMax = precip;
          precipSum += precip;
          if (moist < moistureMin) moistureMin = moist;
          if (moist > moistureMax) moistureMax = moist;
          moistureSum += moist;
          if (treeH < treeLineMin) treeLineMin = treeH;
          if (treeH > treeLineMax) treeLineMax = treeH;
          treeLineSum += treeH;
          if (veg === VEG_CONIFER || veg === VEG_MIXED || veg === VEG_DECIDUOUS) forestPixels++;
          if (bio === SNOW) snowPixels++;
          if (bio === WETLAND) wetlandPixels++;
          if (bio === TUNDRA) tundraPixels++;
          if (bio === ALPINE) alpinePixels++;
          if (bio === COAST) coastPixels++;
          if (oro > 0.05) {
            luvSum += precip;
            luvCount++;
          } else if (oro < -0.05) {
            leeSum += precip;
            leeCount++;
          }
          sumH += surface;
          sumH2 += surface * surface;
          sumT += mean;
          sumT2 += mean * mean;
          sumHT += surface * mean;
        }
        if (!isFinite(mean) || !isFinite(precip) || !isFinite(moist) || !isFinite(treeH)
          || !isFinite(density)) nan++;
      }
      if ((y & 63) === 63) {
        yield { phase: 'climate', step: 'fields', progress: 0.24 + 0.52 * (y + 1) / res };
      }
    }

    yield { phase: 'climate', step: 'biomes', progress: 0.82 };
    let landAdjacency = 0;
    let tundraForestAdjacency = 0;
    let snowForestAdjacency = 0;
    for (let y = 0; y < res; y++) {
      const row = y * res;
      for (let x = 0; x < res; x++) {
        const idx = row + x;
        if (!mask[idx] || lakeMask[idx]) continue;
        const a = biome[idx];
        if (x + 1 < res) {
          const j = idx + 1;
          if (mask[j] && !lakeMask[j]) {
            landAdjacency++;
            const b = biome[j];
            if ((a === TUNDRA && b === TEMPERATE_FOREST) || (a === TEMPERATE_FOREST && b === TUNDRA)) {
              tundraForestAdjacency++;
            }
            if ((a === SNOW && b === TEMPERATE_FOREST) || (a === TEMPERATE_FOREST && b === SNOW)) {
              snowForestAdjacency++;
            }
          }
        }
        if (y + 1 < res) {
          const j = idx + res;
          if (mask[j] && !lakeMask[j]) {
            landAdjacency++;
            const b = biome[j];
            if ((a === TUNDRA && b === TEMPERATE_FOREST) || (a === TEMPERATE_FOREST && b === TUNDRA)) {
              tundraForestAdjacency++;
            }
            if ((a === SNOW && b === TEMPERATE_FOREST) || (a === TEMPERATE_FOREST && b === SNOW)) {
              snowForestAdjacency++;
            }
          }
        }
      }
    }

    const meanH = dryLandPixels > 0 ? sumH / dryLandPixels : 0;
    const meanT = dryLandPixels > 0 ? sumT / dryLandPixels : 0;
    let heightTempCorrelation = 0;
    if (dryLandPixels > 1) {
      const cov = sumHT / dryLandPixels - meanH * meanT;
      const varH = sumH2 / dryLandPixels - meanH * meanH;
      const varT = sumT2 / dryLandPixels - meanT * meanT;
      if (varH > 0 && varT > 0) heightTempCorrelation = cov / Math.sqrt(varH * varT);
    }
    const biomeShares = new Array(BIOME_NAMES.length);
    for (let i = 0; i < BIOME_NAMES.length; i++) {
      biomeShares[i] = total > 0 ? biomeCounts[i] / total : 0;
    }
    const vegetationShares = new Array(VEGETATION_NAMES.length);
    for (let i = 0; i < VEGETATION_NAMES.length; i++) {
      vegetationShares[i] = total > 0 ? vegetationCounts[i] / total : 0;
    }
    const metrics = {
      landPixels: landPixels,
      dryLandPixels: dryLandPixels,
      lakePixels: lakePixels,
      waterPixels: waterPixels,
      tempMeanMin: tempMin,
      tempMeanMax: tempMax,
      tempMeanAvg: dryLandPixels > 0 ? tempSum / dryLandPixels : 0,
      tempSummerMin: summerMin,
      tempSummerMax: summerMax,
      tempSummerAvg: dryLandPixels > 0 ? summerSum / dryLandPixels : 0,
      tempWinterMin: winterMin,
      tempWinterMax: winterMax,
      tempWinterAvg: dryLandPixels > 0 ? winterSum / dryLandPixels : 0,
      precipMin: precipMin,
      precipMax: precipMax,
      precipAvg: dryLandPixels > 0 ? precipSum / dryLandPixels : 0,
      moistureMin: moistureMin,
      moistureMax: moistureMax,
      moistureAvg: dryLandPixels > 0 ? moistureSum / dryLandPixels : 0,
      treeLineMin: treeLineMin,
      treeLineMax: treeLineMax,
      treeLineAvg: dryLandPixels > 0 ? treeLineSum / dryLandPixels : 0,
      forestShare: dryLandPixels > 0 ? forestPixels / dryLandPixels : 0,
      snowShare: dryLandPixels > 0 ? snowPixels / dryLandPixels : 0,
      wetlandShare: dryLandPixels > 0 ? wetlandPixels / dryLandPixels : 0,
      tundraShare: dryLandPixels > 0 ? tundraPixels / dryLandPixels : 0,
      alpineShare: dryLandPixels > 0 ? alpinePixels / dryLandPixels : 0,
      coastShare: dryLandPixels > 0 ? coastPixels / dryLandPixels : 0,
      biomeCounts: Array.from(biomeCounts),
      biomeShares: biomeShares,
      vegetationCounts: Array.from(vegetationCounts),
      vegetationShares: vegetationShares,
      heightTempCorrelation: heightTempCorrelation,
      luvPrecipAvg: luvCount > 0 ? luvSum / luvCount : 0,
      leePrecipAvg: leeCount > 0 ? leeSum / leeCount : 0,
      luvLeeRatio: leeCount > 0 && leeSum > 0 ? (luvSum / luvCount) / (leeSum / leeCount) : 0,
      precipSeasonalityAvg: seasonalityCount > 0 ? seasonalitySum / seasonalityCount : 0,
      landAdjacency: landAdjacency,
      tundraForestAdjacency: tundraForestAdjacency,
      snowForestAdjacency: snowForestAdjacency,
      tundraForestAdjacencyShare: landAdjacency > 0 ? tundraForestAdjacency / landAdjacency : 0,
      snowForestAdjacencyShare: landAdjacency > 0 ? snowForestAdjacency / landAdjacency : 0,
      nan: nan,
    };

    yield { phase: 'climate', step: 'hash', progress: 0.95 };
    const hash = hashClimate(seed, res, terrain.hash || '', signature, [
      temperature,
      tempSummer,
      tempWinter,
      precipitation,
      moisture,
      biome,
      vegetation,
      vegetationDensity,
      treeLine,
      treeLineMask,
    ]);
    const buildMs = performance.now() - t0;
    return {
      seed: seed,
      res: res,
      temperature: temperature,
      tempSummer: tempSummer,
      tempWinter: tempWinter,
      precipitation: precipitation,
      moisture: moisture,
      biome: biome,
      vegetation: vegetation,
      vegetationDensity: vegetationDensity,
      treeLine: treeLine,
      treeLineMask: treeLineMask,
      biomeNames: BIOME_NAMES,
      biomeColors: BIOME_COLORS,
      biomeRgb: BIOME_RGB,
      vegetationNames: VEGETATION_NAMES,
      vegetationColors: VEGETATION_COLORS,
      vegetationRgb: VEGETATION_RGB,
      params: params,
      metrics: metrics,
      hash: hash,
      buildMs: buildMs,
    };
  }

  function buildClimate(options) {
    const gen = buildClimateGen(options);
    let step = gen.next();
    while (!step.done) step = gen.next();
    return step.value;
  }

  async function buildClimateAsync(options, onProgress) {
    const gen = buildClimateGen(options);
    let step = gen.next();
    while (!step.done) {
      if (onProgress) onProgress(step.value);
      await new Promise(function (resolve) { setTimeout(resolve, 0); });
      step = gen.next();
    }
    return step.value;
  }

  return {
    buildClimate: buildClimate,
    buildClimateAsync: buildClimateAsync,
    climateDefaults: DEFAULTS,
    climateRanges: RANGES,
    climateOptions: normalizeClimate,
    climateKey: climateKey,
    biomeNames: BIOME_NAMES,
    biomeColors: BIOME_COLORS,
    biomeRgb: BIOME_RGB,
    vegetationNames: VEGETATION_NAMES,
    vegetationColors: VEGETATION_COLORS,
    vegetationRgb: VEGETATION_RGB,
  };
});
