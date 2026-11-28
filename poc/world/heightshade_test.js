(function () {
  'use strict';

  const query = new URLSearchParams(window.location.search);
  const body = document.body;
  const statusEl = document.getElementById('status');
  const queryEl = document.getElementById('query');
  const progressEl = document.getElementById('progress');
  const heightCanvas = document.getElementById('heightCanvas');
  const shadeCanvas = document.getElementById('shadeCanvas');
  const SMOOTH9 = [1, 8, 28, 56, 70, 56, 28, 8, 1];
  const RAMP = [
    [0.00, 0.10, 0.25, 0.55],
    [0.12, 0.15, 0.45, 0.72],
    [0.28, 0.25, 0.58, 0.32],
    [0.50, 0.55, 0.60, 0.28],
    [0.68, 0.62, 0.46, 0.26],
    [0.85, 0.78, 0.68, 0.52],
    [1.00, 0.97, 0.97, 0.95]
  ];

  function numberParam(name, fallback) {
    const raw = query.get(name);
    if (raw === null || raw === '') return fallback;
    const value = Number(raw);
    return isFinite(value) ? value : fallback;
  }

  function clamp(value, lo, hi) {
    if (value < lo) return lo;
    if (value > hi) return hi;
    return value;
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function now() {
    return performance.now();
  }

  function nextTick() {
    return new Promise(function (resolve) {
      setTimeout(resolve, 0);
    });
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function setProgress(text) {
    progressEl.textContent = text;
  }

  function setData(name, value) {
    body.setAttribute('data-' + name, String(value));
  }

  const seed = Math.max(1, Math.round(numberParam('seed', 7)));
  const res = numberParam('res', 1024) === 512 ? 512 : 1024;
  const micro = clamp(numberParam('micro', 0.6), 0, 2);
  const noise = clamp(numberParam('noise', 1), 0, 3);
  const sizeOptions = window.WORLD_AOI && window.WORLD_AOI.sizeOptions
    ? window.WORLD_AOI.sizeOptions : [256, 512, 1024, 1725];
  let size = Math.round(numberParam('size', 1024));
  if (sizeOptions.indexOf(size) < 0) size = 1024;
  const cx = clamp(numberParam('cx', res / 2), 0, res);
  const cy = clamp(numberParam('cy', res / 2), 0, res);

  setData('seed', seed);
  setData('cx', cx);
  setData('cy', cy);
  setData('size', size);
  setData('noise', noise);
  setData('micro', micro);
  setData('res', res);
  queryEl.textContent = 'seed ' + seed + ' · cx ' + cx + ' · cy ' + cy
    + ' · size ' + size + ' · noise ' + noise.toFixed(2);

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

  function heightColor(t) {
    const value = clamp(t, 0, 1);
    for (let i = 1; i < RAMP.length; i++) {
      if (value <= RAMP[i][0]) {
        const a = RAMP[i - 1];
        const b = RAMP[i];
        const k = (value - a[0]) / (b[0] - a[0] || 1);
        return [mix(a[1], b[1], k), mix(a[2], b[2], k), mix(a[3], b[3], k)];
      }
    }
    const last = RAMP[RAMP.length - 1];
    return [last[1], last[2], last[3]];
  }

  function profileBand(values, size) {
    const half = 15;
    const prefix = new Float64Array(size + 1);
    for (let i = 0; i < size; i++) prefix[i + 1] = prefix[i] + values[i];
    let sum2 = 0;
    for (let i = 0; i < size; i++) {
      const a = Math.max(0, i - half);
      const b = Math.min(size - 1, i + half);
      const mean = (prefix[b + 1] - prefix[a]) / (b - a + 1);
      const d = values[i] - mean;
      sum2 += d * d;
    }
    return Math.sqrt(sum2 / size);
  }

  function imageBand(data, size) {
    const row = new Float64Array(size);
    const col = new Float64Array(size);
    for (let y = 0; y < size; y++) {
      const off = y * size * 4;
      for (let x = 0; x < size; x++) {
        const o = off + x * 4;
        const lum = (0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]) / 255;
        row[y] += lum;
        col[x] += lum;
      }
    }
    for (let i = 0; i < size; i++) {
      row[i] /= size;
      col[i] /= size;
    }
    const rowBand = profileBand(row, size);
    const colBand = profileBand(col, size);
    return {
      row: rowBand,
      col: colBand,
      ratio: rowBand / (colBand || 1e-9)
    };
  }

  function heightBand(height, size) {
    const row = new Float64Array(size);
    const col = new Float64Array(size);
    for (let y = 0; y < size; y++) {
      const off = y * size;
      for (let x = 0; x < size; x++) {
        const value = height[off + x];
        if (!isFinite(value)) continue;
        row[y] += value;
        col[x] += value;
      }
    }
    for (let i = 0; i < size; i++) {
      row[i] /= size;
      col[i] /= size;
    }
    const rowBand = profileBand(row, size);
    const colBand = profileBand(col, size);
    return {
      row: rowBand,
      col: colBand,
      ratio: rowBand / (colBand || 1e-9)
    };
  }

  function render(aoi) {
    const canvasSize = aoi.size;
    if (heightCanvas.width !== canvasSize || heightCanvas.height !== canvasSize) {
      heightCanvas.width = canvasSize;
      heightCanvas.height = canvasSize;
      shadeCanvas.width = canvasSize;
      shadeCanvas.height = canvasSize;
    }
    const height = aoi.height;
    let lo = Infinity;
    let hi = -Infinity;
    let waterCount = 0;
    for (let i = 0; i < height.length; i++) {
      if (!isFinite(height[i])) continue;
      if (height[i] < lo) lo = height[i];
      if (height[i] > hi) hi = height[i];
      if (aoi.water[i]) waterCount++;
    }
    if (!(hi > lo)) {
      lo = 0;
      hi = lo + 1;
    }
    const span = hi - lo;
    const shadeHeight = smoothField(height, canvasSize);
    const ctxH = heightCanvas.getContext('2d');
    const ctxS = shadeCanvas.getContext('2d');
    const imgH = ctxH.createImageData(canvasSize, canvasSize);
    const imgS = ctxS.createImageData(canvasSize, canvasSize);
    const dataH = imgH.data;
    const dataS = imgS.data;
    const alt = 35 * Math.PI / 180;
    const az = 315 * Math.PI / 180;
    const lx = Math.cos(alt) * Math.sin(az);
    const ly = Math.cos(alt) * Math.cos(az);
    const lz = Math.sin(alt);
    const reliefExaggeration = 5;
    const AOI = window.WORLD_AOI;
    const ditherFn = AOI && typeof AOI.dither === 'function' ? AOI.dither : null;
    const ditherAmp = AOI ? Number(AOI.ditherAmplitude) : 1;
    const ditherScale = isFinite(ditherAmp) ? ditherAmp : 1;
    for (let y = 0; y < canvasSize; y++) {
      const row = y * canvasSize;
      const yUp = y > 0 ? row - canvasSize : row;
      const yDn = y < canvasSize - 1 ? row + canvasSize : row;
      for (let x = 0; x < canvasSize; x++) {
        const idx = row + x;
        const o = idx * 4;
        const t = (height[idx] - lo) / span;
        const col = heightColor(t);
        dataH[o] = Math.min(255, Math.max(0, col[0] * 255));
        dataH[o + 1] = Math.min(255, Math.max(0, col[1] * 255));
        dataH[o + 2] = Math.min(255, Math.max(0, col[2] * 255));
        dataH[o + 3] = 255;
        const xL = x > 0 ? idx - 1 : idx;
        const xR = x + 1 < canvasSize ? idx + 1 : idx;
        const dzdx = (shadeHeight[xR] - shadeHeight[xL]) * 0.5 * reliefExaggeration;
        const dzdn = (shadeHeight[yUp] - shadeHeight[yDn]) * 0.5 * reliefExaggeration;
        const nx = -dzdx;
        const ny = -dzdn;
        const len = Math.sqrt(nx * nx + ny * ny + 1);
        let dot = (nx * lx + ny * ly + lz) / len;
        if (dot < 0) dot = 0;
        let shade = 0.42 + 0.78 * dot;
        if (shade < 0.18) shade = 0.18;
        if (shade > 1.18) shade = 1.18;
        const dither = ditherFn ? ditherFn(x, y) * ditherScale : 0;
        dataS[o] = Math.min(255, Math.max(0, col[0] * shade * 255 + dither));
        dataS[o + 1] = Math.min(255, Math.max(0, col[1] * shade * 255 + dither));
        dataS[o + 2] = Math.min(255, Math.max(0, col[2] * shade * 255 + dither));
        dataS[o + 3] = 255;
      }
    }
    ctxH.putImageData(imgH, 0, 0);
    ctxS.putImageData(imgS, 0, 0);
    return {
      lo: lo,
      hi: hi,
      waterShare: waterCount / height.length,
      height: heightBand(height, canvasSize),
      heightView: imageBand(dataH, canvasSize),
      shadeView: imageBand(dataS, canvasSize)
    };
  }

  function formatRatio(value) {
    if (!isFinite(value)) return '–';
    return value.toFixed(2);
  }

  async function main() {
    const TERRAIN = window.WORLD_TERRAIN;
    const CLIMATE = window.WORLD_CLIMATE;
    const AOI = window.WORLD_AOI;
    if (!TERRAIN || !AOI) {
      throw new Error('Modul fehlt: ' + (!TERRAIN ? 'WORLD_TERRAIN ' : '')
        + (!AOI ? 'WORLD_AOI' : ''));
    }
    setProgress('Terrain wird gebaut …');
    setStatus('Terrain …');
    await nextTick();
    let radius = 2 * res / 1024;
    try {
      if (window.WORLD_NODES && typeof window.WORLD_NODES.defaultRadius === 'function') {
        radius = window.WORLD_NODES.defaultRadius(res);
      }
    } catch (err) {
      radius = 2 * res / 1024;
    }
    let landscape = null;
    try {
      if (TERRAIN.landscapeOptions && TERRAIN.landscapePresets
        && TERRAIN.landscapePresets.realistisch) {
        landscape = TERRAIN.landscapeOptions(TERRAIN.landscapePresets.realistisch);
      }
    } catch (err) {
      landscape = null;
    }
    const terrainOptions = {
      seed: seed,
      res: res,
      radius: radius,
      landscape: landscape || undefined
    };
    const tTerrain = now();
    let terrain;
    if (typeof TERRAIN.buildTerrainAsync === 'function') {
      terrain = await TERRAIN.buildTerrainAsync(terrainOptions, function (step) {
        const phase = step && step.phase ? step.phase : 'Terrain';
        const detail = step && step.step ? ' · ' + step.step : '';
        const pct = step && step.progress !== undefined
          ? ' · ' + Math.round(step.progress * 100) + ' %' : '';
        setProgress('Terrain' + detail + pct);
        setStatus('Terrain' + detail + pct + ' …');
      });
    } else if (typeof TERRAIN.buildTerrain === 'function') {
      terrain = TERRAIN.buildTerrain(terrainOptions);
    } else {
      throw new Error('WORLD_TERRAIN ohne buildTerrain/buildTerrainAsync');
    }
    const terrainMs = now() - tTerrain;
    if (!terrain || !terrain.surfaceGrid) {
      throw new Error('Terrain ohne surfaceGrid');
    }
    setProgress('Klima/Biome …');
    setStatus('Klima/Biome …');
    await nextTick();
    let climate = null;
    let climateMs = 0;
    if (CLIMATE) {
      const tClimate = now();
      if (typeof CLIMATE.buildClimateAsync === 'function') {
        climate = await CLIMATE.buildClimateAsync({
          terrain: terrain,
          seed: seed,
          res: res
        }, function (step) {
          const pct = step && step.progress !== undefined
            ? ' · ' + Math.round(step.progress * 100) + ' %' : '';
          setProgress('Klima/Biome' + pct);
          setStatus('Klima/Biome' + pct + ' …');
        });
      } else if (typeof CLIMATE.buildClimate === 'function') {
        climate = CLIMATE.buildClimate({ terrain: terrain, seed: seed, res: res });
      }
      climateMs = now() - tClimate;
    }
    setProgress('AOI ' + size + '² …');
    setStatus('AOI ' + size + '² …');
    await nextTick();
    const tAoi = now();
    const aoiOptions = {
      terrain: terrain,
      nodes: terrain.nodes,
      seed: seed,
      cx: cx,
      cy: cy,
      size: size,
      noiseStrength: noise,
      microreliefMeters: micro
    };
    if (climate) aoiOptions.climate = climate;
    const aoi = AOI.buildAOI(aoiOptions);
    const aoiMs = now() - tAoi;
    if (!aoi || !aoi.height || aoi.height.length !== aoi.size * aoi.size) {
      throw new Error('AOI ohne gültiges height-Feld');
    }
    setProgress('Rendern …');
    setStatus('Rendern …');
    await nextTick();
    const metrics = render(aoi);
    const terrainHash = (terrain && terrain.hash) || (aoi.params && aoi.params.terrainHash) || '–';
    const climateHash = (climate && climate.hash)
      || (aoi.params && aoi.params.climateHash) || '–';
    const lines = [];
    lines.push('seed=' + seed + '  cx=' + cx + '  cy=' + cy + '  size=' + size
      + '  res=' + res + '  noise=' + noise.toFixed(2) + '  micro=' + micro.toFixed(2) + ' m');
    lines.push('hash terrain=' + terrainHash + '  climate=' + climateHash
      + '  aoi=' + aoi.hash);
    lines.push('height ' + metrics.lo.toFixed(1) + '..' + metrics.hi.toFixed(1) + ' m'
      + '  Wasser ' + (metrics.waterShare * 100).toFixed(2) + ' %'
      + '  Rivers ' + aoi.rivers.length + '  Seen ' + aoi.lakes.length);
    lines.push('build terrain=' + terrainMs.toFixed(0) + ' ms'
      + '  climate=' + climateMs.toFixed(0) + ' ms'
      + '  aoi=' + aoiMs.toFixed(0) + ' ms');
    lines.push('Bandmaß Höhenfeld   Zeilen ' + metrics.height.row.toFixed(3)
      + ' m  Spalten ' + metrics.height.col.toFixed(3)
      + ' m  Ratio ' + formatRatio(metrics.height.ratio));
    lines.push('Bandmaß Höhenbild   Zeilen ' + metrics.heightView.row.toFixed(5)
      + '  Spalten ' + metrics.heightView.col.toFixed(5)
      + '  Ratio ' + formatRatio(metrics.heightView.ratio));
    lines.push('Bandmaß Hillshade   Zeilen ' + metrics.shadeView.row.toFixed(5)
      + '  Spalten ' + metrics.shadeView.col.toFixed(5)
      + '  Ratio ' + formatRatio(metrics.shadeView.ratio));
    setStatus(lines.join('\n'));
    setData('terrain-hash', terrainHash);
    setData('climate-hash', climateHash);
    setData('aoi-hash', aoi.hash);
    setData('height-min', metrics.lo.toFixed(3));
    setData('height-max', metrics.hi.toFixed(3));
    setData('height-row-band', metrics.height.row.toFixed(6));
    setData('height-col-band', metrics.height.col.toFixed(6));
    setData('height-image-row-band', metrics.heightView.row.toFixed(6));
    setData('height-image-col-band', metrics.heightView.col.toFixed(6));
    setData('shade-row-band', metrics.shadeView.row.toFixed(6));
    setData('shade-col-band', metrics.shadeView.col.toFixed(6));
    setData('status', 'ok');
    setData('ready', '1');
  }

  main().catch(function (err) {
    const text = err && err.stack ? err.stack : String(err);
    setStatus('FEHLER: ' + text);
    setData('status', text);
    setData('ready', 'error');
  });
})();
