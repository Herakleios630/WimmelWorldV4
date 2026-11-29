(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const hydro = isNode ? require('./hydrology.js') : root.WORLD_V2_HYDRO;
  const carve = isNode ? require('./river/carve.js') : root.WORLD_V2_RIVER_CARVE;
  const water = isNode ? require('./river/water.js') : root.WORLD_V2_RIVER_WATER;
  const api = factory(hydro, carve, water);
  if (isNode) module.exports = api;
  else root.WORLD_V2_DETAIL = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro, carve, water) {
  'use strict';

  if (!hydro || typeof hydro.hashString !== 'function' || typeof hydro.hex8 !== 'function') {
    throw new Error('detail: hydrology module required (WORLD_V2_HYDRO)');
  }
  if (!carve || typeof carve.carveRivers !== 'function'
    || typeof carve.sampleBilinear !== 'function') {
    throw new Error('detail: river/carve module required (WORLD_V2_RIVER_CARVE)');
  }
  if (!water || typeof water.buildRiverWater !== 'function') {
    throw new Error('detail: river/water module required (WORLD_V2_RIVER_WATER)');
  }

  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;
  const WORLD_METERS = 71000;

  const DEFAULTS = {
    sizeM: 1000,
    cellM: 1,
    verticalScaleMeters: 1000,
    marginCells: 3,
    seaLevel: 0,
  };

  const MATERIAL = {
    GRASS: 0,
    DIRT: 1,
    ROCK: 2,
    SAND: 3,
    MUD: 4,
    GRAVEL: 5,
    SNOW: 6,
    WATER: 7,
  };
  const MATERIAL_NAMES = ['grass', 'dirt', 'rock', 'sand', 'mud', 'gravel', 'snow', 'water'];
  const WATER_COVERAGE_THRESHOLD = 0.5;

  function hashNumber(hash, value, scale) {
    hash ^= Math.round(value * scale) & 0xffffffff;
    hash = Math.imul(hash, FNV_PRIME);
    return hash >>> 0;
  }

  function mix(hash, value) {
    hash ^= value >>> 0;
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
    return hash;
  }

  function pchipSlope(v0, v1, v2) {
    const d0 = v1 - v0;
    const d1 = v2 - v1;
    if (d0 * d1 <= 0) return 0;
    const sum = d0 + d1;
    if (sum === 0) return 0;
    return 2 * d0 * d1 / sum;
  }

  function hermite1(v0, v1, v2, v3, t) {
    const m0 = pchipSlope(v0, v1, v2);
    const m1 = pchipSlope(v1, v2, v3);
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * v1 + h10 * m0 + h01 * v2 + h11 * m1;
  }

  function sampleMonotone(field, res, x, y) {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const tx = x - fx;
    const ty = y - fy;
    let x0 = fx - 1;
    let x1 = fx;
    let x2 = fx + 1;
    let x3 = fx + 2;
    let y0 = fy - 1;
    let y1 = fy;
    let y2 = fy + 1;
    let y3 = fy + 2;
    if (x0 < 0) x0 = 0;
    else if (x0 > res - 1) x0 = res - 1;
    if (x1 < 0) x1 = 0;
    else if (x1 > res - 1) x1 = res - 1;
    if (x2 < 0) x2 = 0;
    else if (x2 > res - 1) x2 = res - 1;
    if (x3 < 0) x3 = 0;
    else if (x3 > res - 1) x3 = res - 1;
    if (y0 < 0) y0 = 0;
    else if (y0 > res - 1) y0 = res - 1;
    if (y1 < 0) y1 = 0;
    else if (y1 > res - 1) y1 = res - 1;
    if (y2 < 0) y2 = 0;
    else if (y2 > res - 1) y2 = res - 1;
    if (y3 < 0) y3 = 0;
    else if (y3 > res - 1) y3 = res - 1;
    const r0 = y0 * res;
    const r1 = y1 * res;
    const r2 = y2 * res;
    const r3 = y3 * res;
    const v0 = hermite1(field[r0 + x0], field[r0 + x1], field[r0 + x2], field[r0 + x3], tx);
    const v1 = hermite1(field[r1 + x0], field[r1 + x1], field[r1 + x2], field[r1 + x3], tx);
    const v2 = hermite1(field[r2 + x0], field[r2 + x1], field[r2 + x2], field[r2 + x3], tx);
    const v3 = hermite1(field[r3 + x0], field[r3 + x1], field[r3 + x2], field[r3 + x3], tx);
    return hermite1(v0, v1, v2, v3, ty);
  }

  function sampleBicubic(field, res, x, y) {
    const A = -0.5;
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const tx = x - fx;
    const ty = y - fy;
    const xi = [fx - 1, fx, fx + 1, fx + 2];
    const yi = [fy - 1, fy, fy + 1, fy + 2];
    let min = Infinity;
    let max = -Infinity;
    for (let r = 0; r < 4; r++) {
      let cy = yi[r];
      if (cy < 0) cy = 0;
      else if (cy > res - 1) cy = res - 1;
      yi[r] = cy;
      const row = cy * res;
      for (let c = 0; c < 4; c++) {
        let cx = xi[c];
        if (cx < 0) cx = 0;
        else if (cx > res - 1) cx = res - 1;
        xi[c] = cx;
        const v = field[row + cx];
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    const tx2 = tx * tx;
    const tx3 = tx2 * tx;
    const ty2 = ty * ty;
    const ty3 = ty2 * ty;
    const wx0 = -A * tx3 + 2 * A * tx2 - A * tx;
    const wx1 = (2 - A) * tx3 - (3 - A) * tx2 + 1;
    const wx2 = (A - 2) * tx3 + (3 - 2 * A) * tx2 + A * tx;
    const wx3 = A * tx3 - A * tx2;
    const wy0 = -A * ty3 + 2 * A * ty2 - A * ty;
    const wy1 = (2 - A) * ty3 - (3 - A) * ty2 + 1;
    const wy2 = (A - 2) * ty3 + (3 - 2 * A) * ty2 + A * ty;
    const wy3 = A * ty3 - A * ty2;
    const r0 = yi[0] * res;
    const r1 = yi[1] * res;
    const r2 = yi[2] * res;
    const r3 = yi[3] * res;
    const v0 = field[r0 + xi[0]] * wx0 + field[r0 + xi[1]] * wx1
      + field[r0 + xi[2]] * wx2 + field[r0 + xi[3]] * wx3;
    const v1 = field[r1 + xi[0]] * wx0 + field[r1 + xi[1]] * wx1
      + field[r1 + xi[2]] * wx2 + field[r1 + xi[3]] * wx3;
    const v2 = field[r2 + xi[0]] * wx0 + field[r2 + xi[1]] * wx1
      + field[r2 + xi[2]] * wx2 + field[r2 + xi[3]] * wx3;
    const v3 = field[r3 + xi[0]] * wx0 + field[r3 + xi[1]] * wx1
      + field[r3 + xi[2]] * wx2 + field[r3 + xi[3]] * wx3;
    let sum = v0 * wy0 + v1 * wy1 + v2 * wy2 + v3 * wy3;
    if (sum < min) sum = min;
    else if (sum > max) sum = max;
    return sum;
  }

  function transformProfile(profile, xM, yM, res, cellM, mpp, marginCells) {
    const edges = [];
    for (let e = 0; e < profile.edges.length; e++) {
      const edge = profile.edges[e];
      const src = edge.points;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let s = 0; s < src.length; s++) {
        const lx = (src[s].x * mpp - xM) / cellM;
        const ly = (src[s].y * mpp - yM) / cellM;
        if (lx < minX) minX = lx;
        if (lx > maxX) maxX = lx;
        if (ly < minY) minY = ly;
        if (ly > maxY) maxY = ly;
      }
      const pad = ((((edge.width || 0) / 2) + ((edge.bankWidth || 0) / 2)
        + ((edge.floodplainWidth || 0) / 2) + (edge.wallWidth || 0)) / cellM) + marginCells;
      if (maxX + pad <= 0 || minX - pad >= res) continue;
      if (maxY + pad <= 0 || minY - pad >= res) continue;
      const points = new Array(src.length);
      for (let s = 0; s < src.length; s++) {
        const p = src[s];
        points[s] = {
          x: (p.x * mpp - xM) / cellM,
          y: (p.y * mpp - yM) / cellM,
          arc: p.arc,
          h: p.h,
          waterElevation: p.waterElevation,
          bedElevation: p.bedElevation,
          width: p.width,
          depth: p.depth,
          bankHeight: p.bankHeight,
          bankWidth: p.bankWidth,
          floodplainWidth: p.floodplainWidth,
          floodplainGrade: p.floodplainGrade,
          wallWidth: p.wallWidth,
          order: p.order,
          volume: p.volume,
        };
      }
      edges.push({
        id: edge.id,
        from: edge.from,
        to: edge.to,
        order: edge.order,
        volume: edge.volume,
        length: edge.length,
        width: edge.width,
        depth: edge.depth,
        bankHeight: edge.bankHeight,
        bankWidth: edge.bankWidth,
        floodplainWidth: edge.floodplainWidth,
        floodplainGrade: edge.floodplainGrade,
        wallWidth: edge.wallWidth,
        drop: edge.drop,
        lifted: edge.lifted,
        points: points,
      });
    }
    return edges;
  }

  function lowerPriority(a, b) {
    if (a.order !== b.order) return a.order < b.order;
    if (a.volume !== b.volume) return a.volume < b.volume;
    return a.id > b.id;
  }

  function shrinkAue(edge, deltaM) {
    const before = edge.floodplainWidth;
    if (!(before > 0)) return 0;
    const after = Math.max(0, before - deltaM);
    const ratio = after / before;
    edge.floodplainWidth = after;
    for (let s = 0; s < edge.points.length; s++) {
      edge.points[s].floodplainWidth *= ratio;
    }
    return before - after;
  }

  function pruneAueOverlapsLocal(profileApi, edges, res, worldMeters, marginM) {
    const local = new Array(edges.length);
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      const points = new Array(edge.points.length);
      for (let s = 0; s < edge.points.length; s++) points[s] = Object.assign({}, edge.points[s]);
      local[i] = Object.assign({}, edge, { points: points });
    }
    const mpp = worldMeters / res;
    const maxIter = Math.max(4, local.length * 8);
    for (let iter = 0; iter < maxIter; iter++) {
      let changed = false;
      for (let i = 0; i < local.length; i++) {
        for (let j = i + 1; j < local.length; j++) {
          if (profileApi.edgesAdjacent(local[i], local[j])) continue;
          const clearance = Math.sqrt(profileApi.polylineMinDistanceSq(
            local[i].points, local[j].points)) * mpp
            - (profileApi.edgeAueOuterM(local[i]) + profileApi.edgeAueOuterM(local[j]));
          if (clearance >= marginM) continue;
          const delta = 2 * (marginM - clearance) + 1e-6;
          const victim = lowerPriority(local[i], local[j]) ? i : j;
          const other = victim === i ? j : i;
          if (shrinkAue(local[victim], delta) > 0) changed = true;
          else if (shrinkAue(local[other], delta) > 0) changed = true;
        }
      }
      if (!changed) break;
    }
    return local;
  }

  function buildDetailWindow(core, profile, options) {
    if (!core || !core.surfaceGrid || !core.heightGrid || !core.res) {
      throw new Error('detail: terrain-core result with surfaceGrid/heightGrid required');
    }
    if (!profile || !Array.isArray(profile.edges)) {
      throw new Error('detail: profile result required');
    }
    const opts = Object.assign({}, DEFAULTS, options || {});
    const sizeM = Number(opts.sizeM);
    const cellM = Number(opts.cellM);
    const xM = Number(opts.xM);
    const yM = Number(opts.yM);
    if (!(sizeM > 0)) throw new Error('detail: sizeM invalid');
    if (!(cellM > 0)) throw new Error('detail: cellM invalid');
    if (!isFinite(xM) || !isFinite(yM)) throw new Error('detail: xM/yM invalid');
    if (xM < 0 || yM < 0 || xM + sizeM > WORLD_METERS || yM + sizeM > WORLD_METERS) {
      throw new Error('detail: window outside world');
    }
    const res = Math.round(sizeM / cellM);
    if (!(res > 0) || Math.abs(res * cellM - sizeM) > 1e-6) {
      throw new Error('detail: sizeM/cellM not integral');
    }
    const verticalScaleMeters = Number(opts.verticalScaleMeters);
    if (!(verticalScaleMeters > 0)) throw new Error('detail: verticalScaleMeters invalid');
    const seaLevel = Number(opts.seaLevel);
    if (!isFinite(seaLevel)) throw new Error('detail: seaLevel invalid');
    const maskTol = 0.05 / verticalScaleMeters;
    const mpp = WORLD_METERS / core.res;
    const started = Date.now();

    const basis = new Float32Array(res * res);
    const baseHeights = new Float32Array(res * res);
    for (let gy = 0; gy < res; gy++) {
      const worldY = yM + (gy + 0.5) * cellM;
      const gpy = worldY / mpp;
      for (let gx = 0; gx < res; gx++) {
        const worldX = xM + (gx + 0.5) * cellM;
        const gpx = worldX / mpp;
        let sx = gpx;
        let sy = gpy;
        if (sx < 0) sx = 0;
        else if (sx > core.res - 1) sx = core.res - 1;
        if (sy < 0) sy = 0;
        else if (sy > core.res - 1) sy = core.res - 1;
        let value = sampleMonotone(core.heightGrid, core.res, sx, sy);
        if (!isFinite(value)) value = 0;
        basis[gy * res + gx] = value;
        let base = carve.sampleBilinear(core.heightGrid, core.res, sx, sy);
        if (!isFinite(base)) base = 0;
        baseHeights[gy * res + gx] = base;
      }
    }

    const marginCells = Number(opts.marginCells);
    if (!isFinite(marginCells) || marginCells < 0) throw new Error('detail: marginCells invalid');
    const profileApi = (typeof module === 'object' && module.exports)
      ? require('./river/profile.js')
      : globalThis.WORLD_V2_RIVER_PROFILE;
    if (!profileApi || typeof profileApi.edgeAueOuterM !== 'function'
      || typeof profileApi.polylineMinDistanceSq !== 'function'
      || typeof profileApi.edgesAdjacent !== 'function') {
      throw new Error('detail: river/profile module required for local Aue cleanup');
    }
    let edges = transformProfile(profile, xM, yM, res, cellM, mpp, marginCells);
    edges = pruneAueOverlapsLocal(profileApi, edges, res, sizeM, 1);
    const localProfile = {
      res: res,
      worldMeters: sizeM,
      verticalScaleMeters: verticalScaleMeters,
      profileHash: profile.profileHash,
      edges: edges,
    };
    const carved = carve.carveRivers(localProfile, { res: res, height: basis }, {
      worldMeters: sizeM,
      verticalScaleMeters: verticalScaleMeters,
    });
    const riverWater = water.buildRiverWater(localProfile, { worldMeters: sizeM });

    const lakeGrid = core.lakeGrid;
    const lakeLevels = core.lakeLevels;
    const lakeGridOk = !!lakeGrid && !!lakeLevels
      && lakeGrid.length === core.res * core.res;
    const waterMask = new Uint8Array(res * res);
    const waterLevelBase = new Float32Array(res * res);
    let lakeCells = 0;
    let seaCells = 0;
    let shoreCells = 0;
    for (let gy = 0; gy < res; gy++) {
      const worldY = yM + (gy + 0.5) * cellM;
      const gpy = worldY / mpp;
      for (let gx = 0; gx < res; gx++) {
        const worldX = xM + (gx + 0.5) * cellM;
        const gpx = worldX / mpp;
        let lakeLevel = null;
        if (lakeGridOk) {
          const bx = Math.floor(gpx);
          const by = Math.floor(gpy);
          let best = Infinity;
          for (let dy = -1; dy <= 1; dy++) {
            const cy = by + dy;
            if (cy < 0 || cy >= core.res) continue;
            const row = cy * core.res;
            for (let dx = -1; dx <= 1; dx++) {
              const cx = bx + dx;
              if (cx < 0 || cx >= core.res) continue;
              const id = lakeGrid[row + cx];
              if (id < 0) continue;
              const ox = gpx - (cx + 0.5);
              const oy = gpy - (cy + 0.5);
              const d = ox * ox + oy * oy;
              if (d < best) {
                best = d;
                lakeLevel = lakeLevels[id];
              }
            }
          }
        }
        const p = gy * res + gx;
        const level = lakeLevel === null ? seaLevel : lakeLevel;
        waterLevelBase[p] = level * verticalScaleMeters;
        if (baseHeights[p] <= level + maskTol) {
          waterMask[p] = 1;
          if (lakeLevel === null) seaCells++;
          else lakeCells++;
        }
      }
    }
    let maxStep = 0;
    for (let gy = 0; gy < res; gy++) {
      for (let gx = 0; gx < res; gx++) {
        const p = gy * res + gx;
        if (!waterMask[p]) continue;
        let shore = false;
        for (let k = 0; k < 4; k++) {
          let nx = gx;
          let ny = gy;
          if (k === 0) nx++;
          else if (k === 1) nx--;
          else if (k === 2) ny++;
          else ny--;
          if (nx < 0 || ny < 0 || nx >= res || ny >= res) continue;
          const n = ny * res + nx;
          if (waterMask[n]) continue;
          shore = true;
          const diff = Math.abs(baseHeights[p] - baseHeights[n]);
          if (diff > maxStep) maxStep = diff;
        }
        if (shore) shoreCells++;
      }
    }

    const cellCount = res * res;
    const slopeField = new Float32Array(cellCount);
    const slopeScale = verticalScaleMeters / (2 * cellM);
    for (let gy = 0; gy < res; gy++) {
      const yt = gy > 0 ? gy - 1 : gy;
      const yb = gy < res - 1 ? gy + 1 : gy;
      for (let gx = 0; gx < res; gx++) {
        const xl = gx > 0 ? gx - 1 : gx;
        const xr = gx < res - 1 ? gx + 1 : gx;
        const dx = (carved.height[gy * res + xr]
          - carved.height[gy * res + xl]) * slopeScale;
        const dy = (carved.height[yb * res + gx]
          - carved.height[yt * res + gx]) * slopeScale;
        slopeField[gy * res + gx] = Math.sqrt(dx * dx + dy * dy);
      }
    }

    const waterLevel = new Float32Array(cellCount);
    const waterCoverage = new Float32Array(cellCount);
    const waterDepth = new Float32Array(cellCount);
    const flow = new Float32Array(cellCount);
    const material = new Uint8Array(cellCount);
    const materialCounts = new Array(MATERIAL_NAMES.length).fill(0);
    let layerWaterCells = 0;
    let layerDepthCells = 0;
    for (let p = 0; p < cellCount; p++) {
      const riverCoverage = riverWater.waterCoverage[p];
      const riverLevel = riverCoverage > 0 ? riverWater.waterSurface[p] : -1;
      const maskWet = waterMask[p] === 1;
      const coverage = Math.max(riverCoverage, maskWet ? 1 : 0);
      let level = maskWet ? waterLevelBase[p] : -1;
      if (riverLevel > level) level = riverLevel;
      waterCoverage[p] = coverage;
      if (coverage > 0 && level >= 0) {
        const bed = carved.height[p] * verticalScaleMeters;
        let depth = level - bed;
        if (coverage >= WATER_COVERAGE_THRESHOLD && depth < maskTol * verticalScaleMeters) {
          depth = maskTol * verticalScaleMeters;
        }
        waterLevel[p] = level;
        waterDepth[p] = depth > 0 ? depth : 0;
        if (waterDepth[p] > 0) layerDepthCells++;
      } else {
        waterLevel[p] = -1;
        waterDepth[p] = 0;
      }
      const edgeIndex = riverWater.waterEdge[p];
      if (edgeIndex >= 0 && edges[edgeIndex]) {
        flow[p] = edges[edgeIndex].volume * Math.min(1, riverCoverage);
      }
      let id;
      if (coverage >= WATER_COVERAGE_THRESHOLD) {
        id = MATERIAL.WATER;
        layerWaterCells++;
      } else {
        const zone = carved.zone[p];
        const h = carved.height[p];
        const slope = slopeField[p];
        if (zone === carve.ZONE.CORE) id = MATERIAL.GRAVEL;
        else if (zone === carve.ZONE.BANK) id = MATERIAL.SAND;
        else if (slope >= 0.55) id = MATERIAL.ROCK;
        else if (h >= 0.86) id = MATERIAL.SNOW;
        else if (slope >= 0.22) id = MATERIAL.DIRT;
        else if (h <= 0.012) id = MATERIAL.SAND;
        else if (zone === carve.ZONE.FLOODPLAIN || (h <= 0.035 && slope < 0.08)) {
          id = MATERIAL.MUD;
        } else id = MATERIAL.GRASS;
      }
      material[p] = id;
      materialCounts[id]++;
    }
    let layerHash = hydro.hashString(FNV_OFFSET,
      'n6e-layer:' + String(profile.profileHash || ''));
    for (let i = 0; i < cellCount; i += 17) {
      layerHash = hashNumber(layerHash, waterLevel[i], 1000);
      layerHash = hashNumber(layerHash, waterCoverage[i], 1000);
      layerHash = hashNumber(layerHash, waterDepth[i], 1000);
      layerHash = hashNumber(layerHash, flow[i], 1000);
      layerHash = mix(layerHash, material[i]);
    }
    layerHash = hydro.hex8(layerHash);

    let hash = hydro.hashString(FNV_OFFSET, 'n6b:' + String(profile.profileHash || ''));
    hash = hashNumber(hash, res, 1);
    hash = hashNumber(hash, xM, 1);
    hash = hashNumber(hash, yM, 1);
    hash = hashNumber(hash, cellM, 1e6);
    for (let i = 0; i < carved.height.length; i += 97) {
      hash = hashNumber(hash, carved.height[i], 1e9);
    }
    let bandCells = 0;
    for (let i = 0; i < riverWater.waterBand.length; i++) {
      const band = riverWater.waterBand[i];
      if (band) bandCells++;
      hash = mix(hash, band);
    }
    hash = hashNumber(hash, bandCells, 1);
    for (let i = 0; i < waterMask.length; i += 37) {
      hash = mix(hash, waterMask[i]);
    }
    for (let i = 0; i < cellCount; i += 31) {
      hash = hashNumber(hash, waterLevel[i], 1000);
      hash = hashNumber(hash, waterCoverage[i], 1000);
      hash = hashNumber(hash, waterDepth[i], 1000);
      hash = mix(hash, material[i]);
    }
    for (let i = 0; i < materialCounts.length; i++) {
      hash = hashNumber(hash, materialCounts[i], 1);
    }
    hash = hydro.hashString(hash, layerHash);
    hash = hashNumber(hash, lakeCells, 1);
    hash = hashNumber(hash, seaCells, 1);
    hash = hashNumber(hash, shoreCells, 1);

    return {
      res: res,
      cellM: cellM,
      sizeM: sizeM,
      xM: xM,
      yM: yM,
      height: carved.height,
      zone: carved.zone,
      water: riverWater,
      waterLayer: {
        waterLevel: waterLevel,
        waterCoverage: waterCoverage,
        waterDepth: waterDepth,
        flow: flow,
        material: material,
        materialNames: MATERIAL_NAMES,
        waterCoverageThreshold: WATER_COVERAGE_THRESHOLD,
        layerHash: layerHash,
        metrics: {
          waterCells: layerWaterCells,
          depthCells: layerDepthCells,
          materialCounts: materialCounts,
        },
      },
      localEdges: edges,
      localRes: res,
      localWorldMeters: sizeM,
      waterMask: waterMask,
      maskMetrics: {
        lakeCells: lakeCells,
        seaCells: seaCells,
        shoreCells: shoreCells,
        maxStep: maxStep,
      },
      profileHash: profile.profileHash,
      carveHash: carved.carveHash,
      waterHash: riverWater.waterHash,
      detailHash: hydro.hex8(hash),
      metrics: {
        worldMeters: sizeM,
        verticalScaleMeters: verticalScaleMeters,
        mpp: mpp,
        edgeCount: edges.length,
        bandCells: bandCells,
        layerWaterCells: layerWaterCells,
        materialCounts: materialCounts,
        buildMs: Date.now() - started,
      },
    };
  }

  return {
    WORLD_METERS: WORLD_METERS,
    DEFAULTS: DEFAULTS,
    MATERIAL: MATERIAL,
    MATERIAL_NAMES: MATERIAL_NAMES,
    WATER_COVERAGE_THRESHOLD: WATER_COVERAGE_THRESHOLD,
    sampleBicubic: sampleBicubic,
    sampleMonotone: sampleMonotone,
    buildDetailWindow: buildDetailWindow,
  };
});
