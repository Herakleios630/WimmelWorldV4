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
  const detailApi = require(path.join(__dirname, 'detail.js'));
  const aoiApi = require(path.join(__dirname, 'aoi.js'));
  const chunkApi = require(path.join(__dirname, 'chunk.js'));

  const SEED = 7;
  const RES = 1024;
  const SIZE_M = 1000;
  const OVERLAP_M = 200;
  const WORLD_METERS = detailApi.WORLD_METERS;
  const RIVER_ARRAYS = chunkApi.RIVER_ARRAYS;
  const LAYER_ARRAYS = chunkApi.LAYER_ARRAYS;
  const MATERIAL = detailApi.MATERIAL;
  const failures = [];
  const carveFailures = [];

  function carveCheck(condition, label, detail) {
    if (condition) return;
    const text = 'carve ' + label + (detail === undefined ? '' : ' [' + detail + ']');
    carveFailures.push(text);
    failures.push(text);
    console.log('FAIL ' + text);
  }

  function check(condition, label, detail) {
    if (!condition) {
      failures.push(label + (detail === undefined ? '' : ' [' + detail + ']'));
      console.log('FAIL ' + label + (detail === undefined ? '' : ' [' + detail + ']'));
    }
  }

  function buildChain() {
    const core = terrainCore.buildTerrainCore({ seed: SEED, res: RES });
    const hyd = hydro.makeHydrology(core, {});
    const net = riverNetwork.makeRiverNetwork(hyd, {});
    const solved = riverTopology.makeRiverTopology(net, {});
    const meander = riverMeander.makeMeander(solved, { seed: core.seed });
    const profile = riverProfile.makeRiverProfile(solved, meander, { core: core });
    return { core: core, profile: profile };
  }

  function chooseWindow(globalWater) {
    const mpp = WORLD_METERS / RES;
    const half = SIZE_M / 2;
    const edge = 20;
    for (let p = 0; p < globalWater.waterBand.length; p++) {
      if (!globalWater.waterBand[p]) continue;
      const px = p % RES;
      const py = (p / RES) | 0;
      const wx = (px + 0.5) * mpp;
      const wy = (py + 0.5) * mpp;
      const xM = Math.round(wx - half);
      const yM = Math.round(wy - half);
      if (xM < 0 || yM < 0) continue;
      if (xM + SIZE_M + OVERLAP_M > WORLD_METERS) continue;
      if (yM + SIZE_M + OVERLAP_M > WORLD_METERS) continue;
      if (wx - xM < edge || wy - yM < edge) continue;
      if (xM + SIZE_M - wx < edge || yM + SIZE_M - wy < edge) continue;
      return { xM: xM, yM: yM, px: px, py: py, wx: wx, wy: wy };
    }
    return null;
  }

  function arrayDiff(a, b, common) {
    let maxDiff = 0;
    let mismatches = 0;
    for (let i = 0; i < common.length; i++) {
      const ia = common[i][0];
      const ib = common[i][1];
      const diff = Math.abs(a[ia] - b[ib]);
      if (diff > maxDiff) maxDiff = diff;
      if (diff > 1e-6) mismatches++;
    }
    return { maxDiff: maxDiff, mismatches: mismatches };
  }

  function bandMismatches(a, b, common) {
    let mismatches = 0;
    for (let i = 0; i < common.length; i++) {
      if (a[common[i][0]] !== b[common[i][1]]) mismatches++;
    }
    return mismatches;
  }

  function overlapCheck(aoiA, aoiB, shiftX, shiftY, label) {
    const common = [];
    for (let ay = shiftY; ay < aoiA.res; ay++) {
      const by = ay - shiftY;
      for (let ax = shiftX; ax < aoiA.res; ax++) {
        const bx = ax - shiftX;
        common.push([ay * aoiA.res + ax, by * aoiB.res + bx]);
      }
    }
    const height = arrayDiff(aoiA.height, aoiB.height, common);
    const coverage = arrayDiff(aoiA.water.waterCoverage, aoiB.water.waterCoverage, common);
    const band = bandMismatches(aoiA.water.waterBand, aoiB.water.waterBand, common);
    const level = arrayDiff(aoiA.waterLayer.waterLevel, aoiB.waterLayer.waterLevel, common);
    const layerCoverage = arrayDiff(aoiA.waterLayer.waterCoverage,
      aoiB.waterLayer.waterCoverage, common);
    const depth = arrayDiff(aoiA.waterLayer.waterDepth, aoiB.waterLayer.waterDepth, common);
    const flow = arrayDiff(aoiA.waterLayer.flow, aoiB.waterLayer.flow, common);
    const material = bandMismatches(aoiA.waterLayer.material,
      aoiB.waterLayer.material, common);
    check(height.maxDiff === 0 || height.maxDiff < 1e-5, label + ' height overlap diff',
      height.maxDiff + ' over=' + height.mismatches);
    check(band === 0, label + ' waterBand overlap exact', band);
    check(coverage.maxDiff === 0 || coverage.maxDiff < 1e-5,
      label + ' coverage overlap diff', coverage.maxDiff + ' over=' + coverage.mismatches);
    check(level.maxDiff === 0 || level.maxDiff < 1e-5, label + ' level overlap diff',
      level.maxDiff);
    check(layerCoverage.maxDiff === 0 || layerCoverage.maxDiff < 1e-5,
      label + ' layer coverage overlap diff', layerCoverage.maxDiff);
    check(depth.maxDiff === 0 || depth.maxDiff < 1e-4, label + ' depth overlap diff',
      depth.maxDiff);
    check(flow.maxDiff === 0 || flow.maxDiff < 1e-3, label + ' flow overlap diff',
      flow.maxDiff);
    console.log('INFO ' + label + ' cells=' + common.length + ' h=' + height.maxDiff
      + ' cov=' + coverage.maxDiff + ' band=' + band + ' level=' + level.maxDiff
      + ' mat=' + material);
    return { cells: common.length, heightMaxDiff: height.maxDiff,
      coverageMaxDiff: coverage.maxDiff, bandMismatches: band,
      levelMaxDiff: level.maxDiff, materialMismatches: material };
  }

  function chunkChecks(aoi, tag) {
    const size = 69;
    const chunk = chunkApi.extractChunk(aoi, { x: 0, y: 0, size: size });
    let heightDiff = 0;
    let zoneDiff = 0;
    const riverDiff = {};
    for (let i = 0; i < RIVER_ARRAYS.length; i++) riverDiff[RIVER_ARRAYS[i]] = 0;
    const layerDiff = {};
    for (let i = 0; i < LAYER_ARRAYS.length; i++) layerDiff[LAYER_ARRAYS[i]] = 0;
    for (let cy = 0; cy < size; cy++) {
      for (let cx = 0; cx < size; cx++) {
        const li = cy * size + cx;
        const ai = cy * aoi.res + cx;
        if (chunk.height[li] !== aoi.height[ai]) heightDiff++;
        if (chunk.zone[li] !== aoi.zone[ai]) zoneDiff++;
        for (let w = 0; w < RIVER_ARRAYS.length; w++) {
          const name = RIVER_ARRAYS[w];
          if (chunk[name][li] !== aoi.water[name][ai]) riverDiff[name]++;
        }
        for (let w = 0; w < LAYER_ARRAYS.length; w++) {
          const name = LAYER_ARRAYS[w];
          if (chunk[name][li] !== aoi.waterLayer[name][ai]) layerDiff[name]++;
        }
      }
    }
    let riverClean = true;
    for (let w = 0; w < RIVER_ARRAYS.length; w++) {
      if (riverDiff[RIVER_ARRAYS[w]] !== 0) riverClean = false;
    }
    let layerClean = true;
    for (let w = 0; w < LAYER_ARRAYS.length; w++) {
      if (layerDiff[LAYER_ARRAYS[w]] !== 0) layerClean = false;
    }
    check(heightDiff === 0, tag + ' chunk 69 height identical', heightDiff);
    check(zoneDiff === 0, tag + ' chunk 69 zone identical', zoneDiff);
    check(riverClean, tag + ' chunk 69 river water identical', JSON.stringify(riverDiff));
    check(layerClean, tag + ' chunk 69 layer identical', JSON.stringify(layerDiff));
    check(/^[0-9a-f]{8}$/.test(chunk.chunkHash), tag + ' chunk hash format', chunk.chunkHash);

    const span = 3;
    const chunkSize = 69;
    const window = chunkApi.extractChunkWindow(aoi, { x: 0, y: 0, span: span, chunk: chunkSize });
    const total = span * chunkSize;
    let wHeightDiff = 0;
    let wZoneDiff = 0;
    let wRiverDiff = 0;
    let wLayerDiff = 0;
    for (let y = 0; y < total; y++) {
      for (let x = 0; x < total; x++) {
        const wi = y * total + x;
        const ai = y * aoi.res + x;
        if (window.height[wi] !== aoi.height[ai]) wHeightDiff++;
        if (window.zone[wi] !== aoi.zone[ai]) wZoneDiff++;
        for (let w = 0; w < RIVER_ARRAYS.length; w++) {
          const name = RIVER_ARRAYS[w];
          if (window[name][wi] !== aoi.water[name][ai]) wRiverDiff++;
        }
        for (let w = 0; w < LAYER_ARRAYS.length; w++) {
          const name = LAYER_ARRAYS[w];
          if (window[name][wi] !== aoi.waterLayer[name][ai]) wLayerDiff++;
        }
      }
    }
    check(window.res === 207, tag + ' 3x3 window 207', window.res);
    check(wHeightDiff === 0, tag + ' 3x3 height identical', wHeightDiff);
    check(wZoneDiff === 0, tag + ' 3x3 zone identical', wZoneDiff);
    check(wRiverDiff === 0, tag + ' 3x3 river water identical', wRiverDiff);
    check(wLayerDiff === 0, tag + ' 3x3 layer identical', wLayerDiff);
    check(window.chunks.length === 9, tag + ' 3x3 chunk list', window.chunks.length);
    let chunkHashOk = true;
    for (let i = 0; i < window.chunks.length; i++) {
      const entry = window.chunks[i];
      const single = chunkApi.extractChunk(aoi, { x: entry.x, y: entry.y, size: entry.size });
      if (single.chunkHash !== entry.hash) chunkHashOk = false;
    }
    check(chunkHashOk, tag + ' 3x3 chunk hashes match single chunks');
    console.log('INFO ' + tag + ' chunk69Hash=' + chunk.chunkHash
      + ' window207Hash=' + window.windowHash
      + ' chunkHeightDiff=' + heightDiff
      + ' windowHeightDiff=' + wHeightDiff
      + ' windowLayerDiff=' + wLayerDiff);
    return chunk;
  }
  function layerChecks(aoi, tag) {
    const layer = aoi.waterLayer;
    const count = aoi.res * aoi.res;
    check(!!layer && !!layer.waterLevel && !!layer.waterCoverage
      && !!layer.waterDepth && !!layer.flow && !!layer.material,
      tag + ' water layer arrays');
    if (!layer) return null;
    for (let i = 0; i < LAYER_ARRAYS.length; i++) {
      check(layer[LAYER_ARRAYS[i]].length === count,
        tag + ' layer length ' + LAYER_ARRAYS[i]);
    }
    check(/^[0-9a-f]{8}$/.test(layer.layerHash), tag + ' layerHash format', layer.layerHash);
    const counts = [0, 0, 0, 0, 0, 0, 0, 0];
    const threshold = layer.waterCoverageThreshold;
    let badId = 0;
    let waterMaterial = 0;
    let materialWater = 0;
    let covMismatch = 0;
    let depthBad = 0;
    let levelBad = 0;
    let flowBad = 0;
    for (let i = 0; i < count; i++) {
      const id = layer.material[i];
      if (id < 0 || id >= counts.length) badId++;
      else counts[id]++;
      const wet = layer.waterCoverage[i] >= threshold;
      const expected = aoi.water.waterBand[i] === 1 || aoi.waterMask[i] === 1;
      if (wet !== expected) covMismatch++;
      if (!wet) continue;
      if (id === MATERIAL.WATER) waterMaterial++;
      else materialWater++;
      if (!(layer.waterDepth[i] > 0)) depthBad++;
      if (!(layer.waterLevel[i] >= 0)) levelBad++;
      if (!(layer.flow[i] >= 0)) flowBad++;
    }
    check(covMismatch === 0, tag + ' layer wet only channel/lake', covMismatch);
    check(badId === 0, tag + ' material ids valid 0..7', badId);
    check(materialWater === 0, tag + ' water material only on water', materialWater);
    check(waterMaterial > 0, tag + ' water material cells', waterMaterial);
    check(waterMaterial === layer.metrics.waterCells, tag + ' layer water cell count',
      waterMaterial + '/' + layer.metrics.waterCells);
    check(depthBad === 0, tag + ' layer waterDepth > 0', depthBad);
    check(levelBad === 0, tag + ' layer waterLevel >= 0', levelBad);
    check(flowBad === 0, tag + ' layer flow >= 0', flowBad);
    console.log('INFO ' + tag + ' layer waterCells=' + waterMaterial
      + ' materials=' + counts.join('/') + ' layerHash=' + layer.layerHash
      + ' covMismatch=' + covMismatch + ' depthBad=' + depthBad);
    return { waterCells: waterMaterial, counts: counts };
  }
  function crossSection(aoi) {
    const res = aoi.res, cx = res / 2, cy = res / 2;
    let coreIndex = -1, best = Infinity;
    for (let i = 0; i < aoi.zone.length; i++) {
      if (aoi.zone[i] !== riverCarve.ZONE.CORE) continue;
      const x = i % res, y = (i / res) | 0;
      const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d < best) { best = d; coreIndex = i; }
    }
    if (coreIndex < 0) return null;
    const coreX = coreIndex % res, coreY = (coreIndex / res) | 0;
    let nx = 0, ny = 1, bestD2 = Infinity;
    const edges = aoi.localEdges || [];
    for (const edge of edges) {
      const p = edge.points;
      if (!p || p.length < 2) continue;
      for (let k = 0; k < p.length - 1; k++) {
        const ax = p[k].x, ay = p[k].y, vx = p[k + 1].x - ax, vy = p[k + 1].y - ay;
        const l2 = vx * vx + vy * vy;
        if (!(l2 > 1e-12)) continue;
        let t = ((coreX + 0.5 - ax) * vx + (coreY + 0.5 - ay) * vy) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = coreX + 0.5 - (ax + vx * t), dy = coreY + 0.5 - (ay + vy * t);
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          const l = Math.sqrt(l2);
          nx = -vy / l;
          ny = vx / l;
        }
      }
    }
    const maxR = Math.min(420, Math.max(res, 420));
    let fallback = null;
    for (let s = 0; s < 2; s++) {
      const sign = s === 0 ? 1 : -1, sx = nx * sign, sy = ny * sign;
      let bank = -1, flood = -1, wall = -1;
      for (let r = 1; r <= maxR; r++) {
        const x = coreX + Math.round(sx * r), y = coreY + Math.round(sy * r);
        if (x < 0 || y < 0 || x >= res || y >= res) break;
        const i = y * res + x, z = aoi.zone[i];
        if (z === riverCarve.ZONE.BANK && bank < 0 && flood < 0) bank = i;
        else if (z === riverCarve.ZONE.FLOODPLAIN && bank >= 0 && flood < 0) flood = i;
        else if (z === riverCarve.ZONE.WALL && flood >= 0 && wall < 0) { wall = i; break; }
      }
      if (bank >= 0 && flood >= 0 && wall >= 0) {
        const h = { bed: aoi.height[coreIndex], bank: aoi.height[bank],
          flood: aoi.height[flood], wall: aoi.height[wall] };
        const result = { core: coreIndex, bank: bank, flood: flood, wall: wall,
          direction: sign, heights: h };
        if (h.bed < h.bank && h.bank < h.flood && h.flood < h.wall) return result;
        if (!fallback) fallback = result;
      }
    }
    return fallback;
  }

  function finiteCheck(aoi, tag) {
    let nan = 0;
    let band = 0;
    const zones = [0, 0, 0, 0, 0];
    for (let i = 0; i < aoi.height.length; i++) {
      if (!isFinite(aoi.height[i])) nan++;
      const zone = aoi.zone[i];
      if (zone >= 0 && zone <= 4) zones[zone]++;
      if (aoi.water.waterBand[i]) band++;
      if (!isFinite(aoi.water.waterBand[i])
        || !isFinite(aoi.water.waterCoverage[i])
        || !isFinite(aoi.water.waterSurface[i])) nan++;
    }
    check(nan === 0, tag + ' no NaN', nan);
    check(band > 0, tag + ' waterBand cells', band);
    check(aoi.water.metrics.bandCells === band, tag + ' water band count',
      aoi.water.metrics.bandCells + '/' + band);
    check(zones[riverCarve.ZONE.CORE] > 0, tag + ' zone core', zones[1]);
    check(zones[riverCarve.ZONE.BANK] > 0, tag + ' zone bank', zones[2]);
    check(zones[riverCarve.ZONE.FLOODPLAIN] > 0, tag + ' zone floodplain', zones[3]);
    check(zones[riverCarve.ZONE.WALL] > 0, tag + ' zone wall', zones[4]);
    return { nan: nan, band: band, zones: zones };
  }

  const SEA_LEVEL = 0;

  function clampIndex(value, res) {
    return value < 0 ? 0 : value > res - 1 ? res - 1 : value;
  }

  function nearestLakeLevel(core, gpx, gpy) {
    const bx = Math.floor(gpx);
    const by = Math.floor(gpy);
    let best = Infinity;
    let level = null;
    for (let dy = -1; dy <= 1; dy++) {
      const cy = by + dy;
      if (cy < 0 || cy >= core.res) continue;
      const row = cy * core.res;
      for (let dx = -1; dx <= 1; dx++) {
        const cx = bx + dx;
        if (cx < 0 || cx >= core.res) continue;
        const id = core.lakeGrid[row + cx];
        if (id < 0) continue;
        const ox = gpx - (cx + 0.5);
        const oy = gpy - (cy + 0.5);
        const d = ox * ox + oy * oy;
        if (d < best) {
          best = d;
          level = core.lakeLevels[id];
        }
      }
    }
    return level;
  }

  function heightAt(core, mpp, worldX, worldY) {
    let sx = worldX / mpp;
    let sy = worldY / mpp;
    if (sx < 0) sx = 0;
    else if (sx > core.res - 1) sx = core.res - 1;
    if (sy < 0) sy = 0;
    else if (sy > core.res - 1) sy = core.res - 1;
    const value = riverCarve.sampleBilinear(core.heightGrid, core.res, sx, sy);
    return isFinite(value) ? value : 0;
  }

  function axisOnGrid(coord, mpp) {
    const k = Math.round(coord / mpp);
    return Math.abs(coord - k * mpp) <= 0.6;
  }

  function boundaryStats(mask, res, cellM, xM, yM, mpp, baseField) {
    let boundary = 0;
    let edges = 0;
    let onGrid = 0;
    let maxStep = 0;
    for (let y = 0; y < res; y++) {
      for (let x = 0; x < res; x++) {
        const p = y * res + x;
        if (!mask[p]) continue;
        let edge = false;
        for (let k = 0; k < 4; k++) {
          let nx = x;
          let ny = y;
          if (k === 0) nx++;
          else if (k === 1) nx--;
          else if (k === 2) ny++;
          else ny--;
          if (nx < 0 || ny < 0 || nx >= res || ny >= res) continue;
          const n = ny * res + nx;
          if (mask[n]) continue;
          edge = true;
          edges++;
          let coord;
          if (k === 0) coord = xM + (x + 1) * cellM;
          else if (k === 1) coord = xM + x * cellM;
          else if (k === 2) coord = yM + (y + 1) * cellM;
          else coord = yM + y * cellM;
          if (axisOnGrid(coord, mpp)) onGrid++;
          if (baseField) {
            const diff = Math.abs(baseField[p] - baseField[n]);
            if (diff > maxStep) maxStep = diff;
          }
        }
        if (edge) boundary++;
      }
    }
    return {
      boundary: boundary,
      edges: edges,
      onGrid: onGrid,
      maxStep: maxStep,
      ratio: edges > 0 ? onGrid / edges : 0,
    };
  }

  function nearestLakeMask(core, res, cellM, xM, yM) {
    const mpp = WORLD_METERS / core.res;
    const mask = new Uint8Array(res * res);
    for (let y = 0; y < res; y++) {
      const gy = clampIndex(Math.floor((yM + (y + 0.5) * cellM) / mpp), core.res);
      const row = gy * core.res;
      for (let x = 0; x < res; x++) {
        const gx = clampIndex(Math.floor((xM + (x + 0.5) * cellM) / mpp), core.res);
        if (core.lakeGrid[row + gx] >= 0) mask[y * res + x] = 1;
      }
    }
    return mask;
  }

  function maskAnalysis(aoi, core, tag) {
    const res = aoi.res;
    const cellM = aoi.cellM;
    const mpp = WORLD_METERS / core.res;
    const maskTol = 0.05
      / ((aoi.metrics && aoi.metrics.verticalScaleMeters) || 1000);
    const mask = aoi.waterMask;
    check(!!mask && mask.length === res * res, tag + ' waterMask res*res');
    if (!mask || mask.length !== res * res) return null;
    const baseField = new Float32Array(res * res);
    let badValue = 0;
    let mismatch = 0;
    let lake = 0;
    let sea = 0;
    for (let y = 0; y < res; y++) {
      const worldY = aoi.yM + (y + 0.5) * cellM;
      const gpy = worldY / mpp;
      for (let x = 0; x < res; x++) {
        const worldX = aoi.xM + (x + 0.5) * cellM;
        const gpx = worldX / mpp;
        const p = y * res + x;
        const base = heightAt(core, mpp, worldX, worldY);
        baseField[p] = base;
        const level = nearestLakeLevel(core, gpx, gpy);
        const threshold = (level === null ? SEA_LEVEL : level) + maskTol;
        const expected = baseField[p] <= threshold ? 1 : 0;
        const value = mask[p];
        if (value !== 0 && value !== 1) badValue++;
        if ((value ? 1 : 0) !== expected) mismatch++;
        if (value === 1) {
          if (level === null) sea++;
          else lake++;
        }
      }
    }
    check(badValue === 0, tag + ' waterMask binary', badValue);
    check(mismatch === 0, tag + ' waterMask follows 1m contour', mismatch);
    const metrics = aoi.maskMetrics || {};
    check(metrics.lakeCells === lake, tag + ' mask lakeCells',
      metrics.lakeCells + '/' + lake);
    check(metrics.seaCells === sea, tag + ' mask seaCells',
      metrics.seaCells + '/' + sea);
    const fresh = boundaryStats(mask, res, cellM, aoi.xM, aoi.yM, mpp, baseField);
    check(metrics.shoreCells === fresh.boundary, tag + ' mask shoreCells',
      metrics.shoreCells + '/' + fresh.boundary);
    check(Math.abs(metrics.maxStep - fresh.maxStep) < 1e-6, tag + ' mask maxStep',
      metrics.maxStep + '/' + fresh.maxStep);
    const oldMask = nearestLakeMask(core, res, cellM, aoi.xM, aoi.yM);
    const oldStats = boundaryStats(oldMask, res, cellM, aoi.xM, aoi.yM, mpp, null);
    let ratioOk = true;
    if (oldStats.edges > 0) {
      ratioOk = fresh.edges > 0 && fresh.ratio < 0.6
        && fresh.ratio < oldStats.ratio * 0.6;
    }
    check(ratioOk, tag + ' mask grid-line ratio',
      fresh.ratio.toFixed(3) + '/' + oldStats.ratio.toFixed(3));
    console.log('INFO ' + tag + ' mask lake=' + lake + ' sea=' + sea
      + ' shore=' + fresh.boundary + ' edges=' + fresh.edges
      + ' maxStep=' + fresh.maxStep.toFixed(5)
      + ' gridRatio=' + fresh.ratio.toFixed(3)
      + ' oldGridRatio=' + (oldStats.edges > 0 ? oldStats.ratio.toFixed(3) : 'n/a')
      + ' mismatches=' + mismatch);
    return {
      lake: lake,
      sea: sea,
      shore: fresh.boundary,
      maxStep: fresh.maxStep,
      ratio: fresh.ratio,
      oldRatio: oldStats.ratio,
      oldBoundary: oldStats.boundary,
    };
  }

  function chooseLakeWindow(core) {
    const mpp = WORLD_METERS / core.res;
    const center = WORLD_METERS / 2;
    let best = -1;
    let bestD = Infinity;
    for (let p = 0; p < core.lakeGrid.length; p++) {
      if (core.lakeGrid[p] < 0) continue;
      const px = p % core.res;
      const py = (p / core.res) | 0;
      if (px < 20 || py < 20 || px > core.res - 21 || py > core.res - 21) continue;
      const wx = (px + 0.5) * mpp;
      const wy = (py + 0.5) * mpp;
      const d = (wx - center) * (wx - center) + (wy - center) * (wy - center);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best < 0) return null;
    const px = best % core.res;
    const py = (best / core.res) | 0;
    const wx = (px + 0.5) * mpp;
    const wy = (py + 0.5) * mpp;
    const xM = Math.round(wx - SIZE_M / 2);
    const yM = Math.round(wy - SIZE_M / 2);
    if (xM < 0 || yM < 0) return null;
    if (xM + SIZE_M > WORLD_METERS || yM + SIZE_M > WORLD_METERS) return null;
    return { xM: xM, yM: yM, px: px, py: py };
  }

  function fileChecks() {
    const files = ['detail.js', 'aoi.js', 'chunk.js', 'views.js', 'render.js',
      'ui.js', 'index.html', 'verify_detail.js'];
    for (let i = 0; i < files.length; i++) {
      const file = path.join(__dirname, files[i]);
      const buf = fs.readFileSync(file);
      const bom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
      check(!bom, files[i] + ' no BOM');
      const lines = buf.toString('utf8').split('\n').length;
      check(lines < 800, files[i] + ' under 800 lines', lines);
    }
  }

  function basisChecks(core) {
    const field = core.heightGrid;
    const res = core.res;
    const monotone = detailApi.sampleMonotone;
    check(typeof monotone === 'function', 'sampleMonotone exported');
    check(typeof detailApi.sampleBicubic === 'function', 'sampleBicubic still exported');
    if (typeof monotone !== 'function') return;
    let nodeErr = 0;
    const nodeStep = Math.max(1, Math.floor(res / 64));
    for (let iy = 0; iy < res; iy += nodeStep) {
      for (let ix = 0; ix < res; ix += nodeStep) {
        const expected = field[iy * res + ix];
        const err = Math.abs(monotone(field, res, ix, iy) - expected);
        if (err > nodeErr) nodeErr = err;
      }
    }
    check(nodeErr <= 1e-6, 'basis grid node exact', nodeErr);
    let maxOvershoot = 0;
    const frac = [0.13, 0.37, 0.5, 0.63, 0.87];
    for (let iy = 2; iy < res - 2; iy += 37) {
      for (let ix = 2; ix < res - 2; ix += 37) {
        for (let f = 0; f < frac.length; f++) {
          const x = ix + frac[f];
          const y = iy + frac[(f + 2) % frac.length];
          const value = monotone(field, res, x, y);
          const fx = Math.floor(x);
          const fy = Math.floor(y);
          let min = Infinity;
          let max = -Infinity;
          for (let dy = -1; dy <= 2; dy++) {
            const cy = clampIndex(fy + dy, res);
            for (let dx = -1; dx <= 2; dx++) {
              const cx = clampIndex(fx + dx, res);
              const v = field[cy * res + cx];
              if (v < min) min = v;
              if (v > max) max = v;
            }
          }
          const over = value > max ? value - max : value < min ? min - value : 0;
          if (over > maxOvershoot) maxOvershoot = over;
        }
      }
    }
    check(maxOvershoot <= 1e-7, 'basis no overshoot', maxOvershoot);
    const sres = 64;
    const sfield = new Float32Array(sres * sres);
    for (let y = 0; y < sres; y++) {
      for (let x = 0; x < sres; x++) sfield[y * sres + x] = x < 32 ? 0 : 1;
    }
    let stepMin = Infinity;
    let stepMax = -Infinity;
    let maxBackstep = 0;
    let prev = monotone(sfield, sres, 24, 20.5);
    if (prev < stepMin) stepMin = prev;
    if (prev > stepMax) stepMax = prev;
    for (let s = 1; s <= 320; s++) {
      const v = monotone(sfield, sres, 24 + s * 0.05, 20.5);
      if (v < stepMin) stepMin = v;
      if (v > stepMax) stepMax = v;
      if (prev - v > maxBackstep) maxBackstep = prev - v;
      prev = v;
    }
    check(maxBackstep <= 1e-9, 'basis step no local extrema', maxBackstep);
    check(stepMin >= -1e-9 && stepMax <= 1 + 1e-9, 'basis step in range',
      stepMin + '/' + stepMax);
    console.log('INFO basisNodeErr=' + nodeErr
      + ' basisMaxOvershoot=' + maxOvershoot
      + ' stepMin=' + stepMin
      + ' stepMax=' + stepMax
      + ' maxBackstep=' + maxBackstep);
  }

  const t0 = Date.now();
  fileChecks();

  console.log('build 1024 chain');
  const chain = buildChain();
  const globalWater = riverWater.buildRiverWater(chain.profile, {});
  const globalCarve = riverCarve.carveRivers(chain.profile, chain.core, {});
  console.log('INFO global carveHash=' + globalCarve.carveHash
    + ' waterHash=' + globalWater.waterHash
    + ' bandCells=' + globalWater.metrics.bandCells);
  basisChecks(chain.core);

  const window = chooseWindow(globalWater);
  check(window !== null, 'water window found');
  if (!window) {
    console.log('N6B_FAIL ' + failures.length);
    process.exit(1);
  }
  console.log('INFO window xM=' + window.xM + ' yM=' + window.yM
    + ' sourcePixel=' + window.px + ',' + window.py
    + ' sourceWorld=' + window.wx.toFixed(1) + ',' + window.wy.toFixed(1));

  const baseOptions = { xM: window.xM, yM: window.yM, sizeM: SIZE_M, cellM: 1, seed: SEED };
  const tA = Date.now();
  const aoi = aoiApi.buildAoi(chain.core, chain.profile, baseOptions);
  const buildMs = Date.now() - tA;
  const rssMb = process.memoryUsage().rss / (1024 * 1024);

  check(aoi.res === 1000, 'aoi res 1000', aoi.res);
  check(aoi.cellM === 1, 'aoi cell 1m', aoi.cellM);
  check(aoi.sizeM === 1000, 'aoi size 1000m', aoi.sizeM);
  check(/^[0-9a-f]{8}$/.test(aoi.detailHash), 'detailHash format', aoi.detailHash);
  check(/^[0-9a-f]{8}$/.test(aoi.carveHash), 'carveHash format', aoi.carveHash);
  check(/^[0-9a-f]{8}$/.test(aoi.waterHash), 'waterHash format', aoi.waterHash);
  check(/^[0-9a-f]{8}$/.test(aoi.aoiHash), 'aoiHash format', aoi.aoiHash);
  const aueScan = riverProfile.aueOverlapScan(
    aoi.localEdges, aoi.localRes, aoi.localWorldMeters, 1);
  check(aoi.localEdges.length === aoi.metrics.edgeCount,
    'aoi local edges exposed', aoi.localEdges.length + '/' + aoi.metrics.edgeCount);
  check(aueScan.overlaps === 0, 'aoi aue overlaps zero at 1m', aueScan.overlaps);
  console.log('INFO aoi aueLocal overlaps=' + aueScan.overlaps
    + ' minClearanceM=' + (isFinite(aueScan.minClearanceM)
      ? aueScan.minClearanceM.toFixed(3) : 'Infinity')
    + ' aueRadiusM=' + aueScan.radiusMinM.toFixed(2) + '/' + aueScan.radiusMaxM.toFixed(2));

  const stats = finiteCheck(aoi, 'aoi');
  const maskStats = maskAnalysis(aoi, chain.core, 'aoi');
  const lakeWindow = chooseLakeWindow(chain.core);
  check(lakeWindow !== null, 'lake window found');
  let lakeMaskStats = null;
  if (lakeWindow) {
    const lakeAoi = aoiApi.buildAoi(chain.core, chain.profile, {
      xM: lakeWindow.xM,
      yM: lakeWindow.yM,
      sizeM: SIZE_M,
      cellM: 1,
      seed: SEED,
    });
    lakeMaskStats = maskAnalysis(lakeAoi, chain.core, 'lake');
    check(!!lakeMaskStats && lakeMaskStats.lake > 0
      && lakeMaskStats.oldBoundary > 0, 'lake mask reference',
      lakeMaskStats ? lakeMaskStats.lake + '/' + lakeMaskStats.oldBoundary : 'null');
  }
  const chunkStarted = Date.now();
  chunkChecks(aoi, 'aoi');
  const chunkMs = Date.now() - chunkStarted;
  check(chunkMs < 1000, 'chunk 3x3 under 1 s', chunkMs + 'ms');
  const layerStats = layerChecks(aoi, 'aoi');
  check(buildMs < 2000, 'aoi build under 2 s', buildMs + 'ms');

  const aoiB = aoiApi.buildAoi(chain.core, chain.profile,
    Object.assign({}, baseOptions, { xM: window.xM + OVERLAP_M }));
  const aoiC = aoiApi.buildAoi(chain.core, chain.profile,
    Object.assign({}, baseOptions, { yM: window.yM + OVERLAP_M }));
  const overlapB = overlapCheck(aoi, aoiB, OVERLAP_M, 0, 'A/B x+200');
  const overlapC = overlapCheck(aoi, aoiC, 0, OVERLAP_M, 'A/C y+200');

  const repeat = aoiApi.buildAoi(chain.core, chain.profile, baseOptions);
  check(repeat.detailHash === aoi.detailHash, 'detailHash deterministic',
    repeat.detailHash + '/' + aoi.detailHash);
  check(repeat.aoiHash === aoi.aoiHash, 'aoiHash deterministic',
    repeat.aoiHash + '/' + aoi.aoiHash);
  let maskMismatch = 0;
  if (repeat.waterMask && aoi.waterMask) {
    for (let i = 0; i < aoi.waterMask.length; i++) {
      if (repeat.waterMask[i] !== aoi.waterMask[i]) maskMismatch++;
    }
  }
  check(maskMismatch === 0, 'waterMask deterministic', maskMismatch);
  let layerMismatch = 0;
  for (let w = 0; w < LAYER_ARRAYS.length; w++) {
    const name = LAYER_ARRAYS[w];
    for (let i = 0; i < aoi.waterLayer[name].length; i++) {
      if (repeat.waterLayer[name][i] !== aoi.waterLayer[name][i]) layerMismatch++;
    }
  }
  check(layerMismatch === 0, 'water layer deterministic', layerMismatch);
  check(repeat.waterLayer.layerHash === aoi.waterLayer.layerHash,
    'layerHash deterministic', repeat.waterLayer.layerHash + '/' + aoi.waterLayer.layerHash);

  const section = crossSection(aoi);
  carveCheck(section !== null, 'cross-section found');
  if (section) {
    const h = section.heights;
    carveCheck(h.bed < h.bank, 'cross-section bed < bank', h.bed + '/' + h.bank);
    carveCheck(h.bank < h.flood, 'cross-section bank < floodplain', h.bank + '/' + h.flood);
    carveCheck(h.flood < h.wall, 'cross-section floodplain < wall', h.flood + '/' + h.wall);
    console.log('INFO cross-section direction=' + section.direction
      + ' bed=' + (h.bed * aoi.metrics.verticalScaleMeters).toFixed(3)
      + ' bank=' + (h.bank * aoi.metrics.verticalScaleMeters).toFixed(3)
      + ' floodplain=' + (h.flood * aoi.metrics.verticalScaleMeters).toFixed(3)
      + ' wall=' + (h.wall * aoi.metrics.verticalScaleMeters).toFixed(3) + ' m');
  }

  const totalMs = Date.now() - t0;
  console.log('INFO cells=' + (aoi.res * aoi.res) + ' waterCells=' + stats.band
    + ' zones=' + stats.zones.join('/') + ' detailHash=' + aoi.detailHash
    + ' carveHash=' + aoi.carveHash + ' waterHash=' + aoi.waterHash
    + ' layerHash=' + aoi.waterLayer.layerHash + ' aoiHash=' + aoi.aoiHash
    + ' edgeCount=' + aoi.metrics.edgeCount + ' buildMs=' + buildMs
    + ' chunkMs=' + chunkMs + ' detailMs=' + aoi.metrics.buildMs
    + ' rssMb=' + rssMb.toFixed(1) + ' totalMs=' + totalMs);
  if (layerStats) {
    console.log('INFO layer waterCells=' + layerStats.waterCells
      + ' materials=' + layerStats.counts.join('/')
      + ' depthCells=' + aoi.waterLayer.metrics.depthCells);
  }
  if (maskStats) {
    console.log('INFO mask lake=' + maskStats.lake + ' sea=' + maskStats.sea
      + ' shore=' + maskStats.shore + ' maxStep=' + maskStats.maxStep.toFixed(5)
      + ' gridRatio=' + maskStats.ratio.toFixed(3)
      + ' oldGridRatio=' + maskStats.oldRatio.toFixed(3));
  }
  console.log('INFO overlap A/B cells=' + overlapB.cells
    + ' heightMaxDiff=' + overlapB.heightMaxDiff
    + ' coverageMaxDiff=' + overlapB.coverageMaxDiff
    + ' bandMismatches=' + overlapB.bandMismatches);
  console.log('INFO overlap A/C cells=' + overlapC.cells
    + ' heightMaxDiff=' + overlapC.heightMaxDiff
    + ' coverageMaxDiff=' + overlapC.coverageMaxDiff
    + ' bandMismatches=' + overlapC.bandMismatches);

  check(totalMs < 30000, 'quick-check under 30s', totalMs + 'ms');

  if (failures.length > 0) {
    if (carveFailures.length > 0) console.log('CARVE_FAIL ' + carveFailures.length);
    console.log('N6B_FAIL ' + failures.length);
    process.exit(1);
  }
  console.log('N6B_OK');
}());
