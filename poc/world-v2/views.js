(function (root) {
  'use strict';

  const WORLD_METERS = 71000;
  const LAKE_GRID_M = 69;
  const DETAIL_GRID_M = 69;
  let detailMaskRef = null;

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function lakeMaskFromGrid(lakeGrid, res) {
    if (!lakeGrid || lakeGrid.length !== res * res) {
      throw new Error('views: lakeGrid must be res*res');
    }
    const mask = new Uint8Array(res * res);
    for (let i = 0; i < mask.length; i++) {
      if (lakeGrid[i] >= 0) mask[i] = 1;
    }
    return mask;
  }

  function sampleLakeMask(lakeGrid, gridRes, res, xM, yM, sizeM) {
    if (!lakeGrid || lakeGrid.length !== gridRes * gridRes) {
      throw new Error('views: lakeGrid must be gridRes*gridRes');
    }
    if (!(res > 0) || !(sizeM > 0)) throw new Error('views: res/sizeM invalid');
    const mpp = WORLD_METERS / gridRes;
    const cellM = sizeM / res;
    const mask = new Uint8Array(res * res);
    for (let y = 0; y < res; y++) {
      const gpy = (yM + (y + 0.5) * cellM) / mpp;
      const gy = clamp(Math.floor(gpy), 0, gridRes - 1);
      const row = gy * gridRes;
      for (let x = 0; x < res; x++) {
        const gpx = (xM + (x + 0.5) * cellM) / mpp;
        const gx = clamp(Math.floor(gpx), 0, gridRes - 1);
        if (lakeGrid[row + gx] >= 0) mask[y * res + x] = 1;
      }
    }
    return mask;
  }

  function cropMask(mask, res, x, y, size) {
    if (!mask || mask.length !== res * res) {
      throw new Error('views: mask must be res*res');
    }
    if (!(size > 0) || x < 0 || y < 0 || x + size > res || y + size > res) {
      throw new Error('views: crop outside mask');
    }
    const out = new Uint8Array(size * size);
    for (let row = 0; row < size; row++) {
      const from = (y + row) * res + x;
      out.set(mask.subarray(from, from + size), row * size);
    }
    return out;
  }

  function paintImage(canvas, render) {
    canvas.width = render.width;
    canvas.height = render.height;
    const ctx = canvas.getContext('2d');
    const img = new ImageData(new Uint8ClampedArray(render.rgba), render.width, render.height);
    ctx.putImageData(img, 0, 0);
    return ctx;
  }

  function paintMain(canvas, render, aoi) {
    const ctx = paintImage(canvas, render);
    if (!aoi || !(aoi.sizeM > 0)) return;
    const worldMeters = render.worldMeters > 0 ? render.worldMeters : WORLD_METERS;
    const px = (aoi.xM / worldMeters) * render.width;
    const py = (aoi.yM / worldMeters) * render.height;
    const w = (aoi.sizeM / worldMeters) * render.width;
    const h = (aoi.sizeM / worldMeters) * render.height;
    ctx.fillStyle = 'rgba(255, 96, 64, 0.22)';
    ctx.fillRect(px, py, w, h);
    ctx.strokeStyle = 'rgba(255, 236, 210, 0.95)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, w, h);
    ctx.strokeStyle = 'rgba(20, 24, 30, 0.85)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px - 1, py - 1, w + 2, h + 2);
  }

  function paintDetail(canvas, aoi, mode) {
    const waterMask = aoi.waterMask && aoi.waterMask.length === aoi.res * aoi.res
      ? aoi.waterMask : null;
    if (waterMask) detailMaskRef = { mask: waterMask, res: aoi.res };
    const layer = aoi.waterLayer || null;
    const render = root.WORLD_V2_RENDER.renderWorld({
      res: aoi.res,
      height: aoi.height,
      water: aoi.water,
      lakeMask: waterMask,
      material: layer ? layer.material : null,
      waterLayer: layer,
    }, { worldMeters: aoi.sizeM, mode: mode });
    const ctx = paintImage(canvas, render);
    const step = (DETAIL_GRID_M / aoi.sizeM) * render.width;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    for (let p = step; p < render.width; p += step) {
      ctx.beginPath();
      ctx.moveTo(Math.round(p) + 0.5, 0);
      ctx.lineTo(Math.round(p) + 0.5, render.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, Math.round(p) + 0.5);
      ctx.lineTo(render.width, Math.round(p) + 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 236, 210, 0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, render.width - 3, render.height - 3);
    return render;
  }

  function chunkWater(window) {
    return {
      waterBand: window.waterBand,
      waterCoverage: window.waterCoverage,
      waterSurface: window.waterSurface,
      waterDepth: window.waterDepth,
      waterEdge: window.waterEdge,
      waterSection: window.waterSection,
    };
  }

  function chunkLayer(window) {
    if (!window.waterLevel || !window.material) return null;
    return {
      waterLevel: window.waterLevel,
      waterCoverage: window.waterCoverage,
      waterDepth: window.waterDepth,
      waterCoverageThreshold: window.waterCoverageThreshold,
    };
  }

  function paintChunks(canvas, window, lakeMask, mode) {
    let mask = lakeMask;
    if (detailMaskRef && window && window.res > 0) {
      const size = window.res;
      const x = window.x | 0;
      const y = window.y | 0;
      if (x >= 0 && y >= 0 && x + size <= detailMaskRef.res
        && y + size <= detailMaskRef.res) {
        mask = cropMask(detailMaskRef.mask, detailMaskRef.res, x, y, size);
      }
    }
    const worldMeters = window.span * window.chunk * window.cellM;
    const render = root.WORLD_V2_RENDER.renderWorld({
      res: window.res,
      height: window.height,
      water: chunkWater(window),
      lakeMask: mask,
      material: window.material || null,
      waterLayer: chunkLayer(window),
    }, {
      worldMeters: worldMeters > 0 ? worldMeters : WORLD_METERS,
      mode: mode,
    });
    const ctx = paintImage(canvas, render);
    const step = window.chunk;
    ctx.strokeStyle = 'rgba(255, 214, 96, 0.95)';
    ctx.lineWidth = 2;
    for (let p = step; p < render.width; p += step) {
      ctx.beginPath();
      ctx.moveTo(Math.round(p) + 0.5, 0);
      ctx.lineTo(Math.round(p) + 0.5, render.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, Math.round(p) + 0.5);
      ctx.lineTo(render.width, Math.round(p) + 0.5);
      ctx.stroke();
    }
    ctx.font = 'bold 11px Consolas, monospace';
    ctx.textBaseline = 'top';
    for (let i = 0; i < window.chunks.length; i++) {
      const entry = window.chunks[i];
      const lx = entry.x - window.x;
      const ly = entry.y - window.y;
      const text = 'c' + i + ' ' + entry.hash;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillText(text, lx + 4, ly + 4);
      ctx.fillStyle = 'rgba(255, 250, 220, 0.98)';
      ctx.fillText(text, lx + 3, ly + 3);
    }
    return render;
  }

  function eventWorld(canvas, ev, worldMeters) {
    const rect = canvas.getBoundingClientRect();
    const fx = rect.width > 0 ? (ev.clientX - rect.left) / rect.width : 0;
    const fy = rect.height > 0 ? (ev.clientY - rect.top) / rect.height : 0;
    const px = clamp(Math.floor(fx * canvas.width), 0, canvas.width - 1);
    const py = clamp(Math.floor(fy * canvas.height), 0, canvas.height - 1);
    return {
      px: px,
      py: py,
      worldX: ((px + 0.5) / canvas.width) * worldMeters,
      worldY: ((py + 0.5) / canvas.height) * worldMeters,
    };
  }

  root.WORLD_V2_VIEWS = {
    WORLD_METERS: WORLD_METERS,
    LAKE_GRID_M: LAKE_GRID_M,
    DETAIL_GRID_M: DETAIL_GRID_M,
    lakeMaskFromGrid: lakeMaskFromGrid,
    sampleLakeMask: sampleLakeMask,
    cropMask: cropMask,
    paintMain: paintMain,
    paintDetail: paintDetail,
    paintChunks: paintChunks,
    eventWorld: eventWorld,
  };
}(typeof globalThis !== 'undefined' ? globalThis : this));
