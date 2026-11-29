(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_RENDER = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WORLD_METERS = 71000;

  const STOPS = [
    { h: 0.000, c: [34, 72, 132] },
    { h: 0.012, c: [64, 120, 168] },
    { h: 0.022, c: [204, 192, 148] },
    { h: 0.045, c: [110, 146, 86] },
    { h: 0.220, c: [92, 134, 76] },
    { h: 0.400, c: [148, 134, 94] },
    { h: 0.560, c: [140, 132, 120] },
    { h: 0.720, c: [122, 118, 114] },
    { h: 0.860, c: [236, 240, 244] },
    { h: 1.000, c: [255, 255, 255] },
  ];

  const MATERIAL_COLORS = [
    [96, 132, 74],
    [128, 104, 72],
    [128, 126, 124],
    [206, 192, 146],
    [96, 110, 80],
    [146, 142, 128],
    [238, 242, 246],
    [64, 118, 176],
  ];

  const SHORE_COLOR = [150, 196, 220];
  const DEEP_WATER = [36, 78, 140];
  const SHALLOW_WATER = [70, 132, 178];

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function terrainColor(h) {
    if (!isFinite(h)) return [0, 0, 0];
    if (h <= STOPS[0].h) return STOPS[0].c;
    const last = STOPS[STOPS.length - 1];
    if (h >= last.h) return last.c;
    for (let i = 0; i < STOPS.length - 1; i++) {
      const a = STOPS[i];
      const b = STOPS[i + 1];
      if (h <= b.h) {
        const t = (h - a.h) / (b.h - a.h);
        return [
          a.c[0] + (b.c[0] - a.c[0]) * t,
          a.c[1] + (b.c[1] - a.c[1]) * t,
          a.c[2] + (b.c[2] - a.c[2]) * t,
        ];
      }
    }
    return last.c;
  }

  function materialColor(id) {
    const color = MATERIAL_COLORS[id];
    return color || MATERIAL_COLORS[0];
  }

  function waterColor(depth) {
    if (isFinite(depth) && depth < 1.5) return SHALLOW_WATER;
    return DEEP_WATER;
  }

  function blur3(src, res) {
    const out = new Float32Array(src.length);
    for (let y = 0; y < res; y++) {
      const yt = y > 0 ? y - 1 : y;
      const yb = y < res - 1 ? y + 1 : y;
      for (let x = 0; x < res; x++) {
        const xl = x > 0 ? x - 1 : x;
        const xr = x < res - 1 ? x + 1 : x;
        let sum = 0;
        for (let yy = yt; yy <= yb; yy++) {
          const row = yy * res;
          sum += src[row + xl] + src[row + x] + src[row + xr];
        }
        out[y * res + x] = sum / ((yb - yt + 1) * (xr - xl + 1));
      }
    }
    return out;
  }

  function hex8(hash) {
    const s = (hash >>> 0).toString(16);
    return ('00000000' + s).slice(-8);
  }

  function layerField(layer, name, res) {
    if (!layer || !layer[name] || layer[name].length !== res * res) return null;
    return layer[name];
  }

  function renderWorld(model, options) {
    if (!model) throw new Error('render: model required');
    const opts = options || {};
    const res = model.res | 0;
    const height = model.height;
    const water = model.water;
    if (!(res > 0) || !height || height.length !== res * res) {
      throw new Error('render: height field must be res*res');
    }
    if (!water || !water.waterBand || !water.waterCoverage
      || water.waterBand.length !== res * res
      || water.waterCoverage.length !== res * res) {
      throw new Error('render: water band/coverage must be res*res');
    }
    const mode = opts.mode === 'material' || opts.mode === 'height' || opts.mode === 'water'
      ? opts.mode : 'height';
    const depthField = water.waterDepth && water.waterDepth.length === res * res
      ? water.waterDepth : null;
    const shoreField = water.shore && water.shore.length === res * res
      ? water.shore : null;
    const lakeField = model.lakeMask && model.lakeMask.length === res * res
      ? model.lakeMask : null;
    const material = model.material && model.material.length === res * res
      ? model.material : null;
    const layer = model.waterLayer || null;
    const layerLevel = layerField(layer, 'waterLevel', res);
    const layerCoverage = layerField(layer, 'waterCoverage', res);
    const layerDepth = layerField(layer, 'waterDepth', res);
    const threshold = layer && layer.waterCoverageThreshold > 0
      ? layer.waterCoverageThreshold : 0.5;

    const worldMeters = opts.worldMeters > 0 ? opts.worldMeters : WORLD_METERS;
    const metersPerPixel = worldMeters / res;
    const rgba = new Uint8ClampedArray(4 * res * res);
    const blurred = blur3(height, res);
    const gradientScale = 60 * ((WORLD_METERS / 1024) / metersPerPixel);
    const Lx = -0.70710678;
    const Ly = -0.70710678;
    const Lz = 0.70710678;

    let waterPixels = 0;
    let shorePixels = 0;
    let waterMaterialPixels = 0;
    let minH = Infinity;
    let maxH = -Infinity;

    for (let y = 0; y < res; y++) {
      const yt = y > 0 ? y - 1 : y;
      const yb = y < res - 1 ? y + 1 : y;
      for (let x = 0; x < res; x++) {
        const p = y * res + x;
        const h = height[p];
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;

        let base;
        if (mode === 'material' && material) {
          base = materialColor(material[p]);
        } else if (mode === 'water') {
          const c = terrainColor(h);
          const g = (c[0] + c[1] + c[2]) / 3;
          base = [g * 0.82, g * 0.88, g * 0.92];
        } else {
          base = terrainColor(h);
        }
        const xl = x > 0 ? x - 1 : x;
        const xr = x < res - 1 ? x + 1 : x;
        const dx = blurred[y * res + xr] - blurred[y * res + xl];
        const dy = blurred[yb * res + x] - blurred[yt * res + x];
        const nx = -dx * gradientScale;
        const ny = -dy * gradientScale;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        const dot = (nx * Lx + ny * Ly + Lz) * inv;
        const shadeAmt = mode === 'water' ? 0.35 : 0.55;
        const shade = 0.55 + shadeAmt * (dot > 0 ? dot : 0);

        let r = base[0] * shade;
        let g = base[1] * shade;
        let b = base[2] * shade;

        if (layerCoverage && layerLevel) {
          const coverage = layerCoverage[p];
          if (coverage >= threshold) {
            waterPixels++;
            const depth = layerDepth ? layerDepth[p] : 0;
            const wc = waterColor(depth);
            r = wc[0];
            g = wc[1];
            b = wc[2];
            if (material && material[p] === 7) waterMaterialPixels++;
          } else if (coverage > 0) {
            shorePixels++;
            const a = clamp01(coverage) * 0.5;
            r = r * (1 - a) + SHORE_COLOR[0] * a;
            g = g * (1 - a) + SHORE_COLOR[1] * a;
            b = b * (1 - a) + SHORE_COLOR[2] * a;
          }
        } else if (water.waterBand[p]) {
          waterPixels++;
          const a = clamp01(water.waterCoverage[p]);
          const wc = waterColor(depthField ? depthField[p] : 2);
          r = r * (1 - a) + wc[0] * a;
          g = g * (1 - a) + wc[1] * a;
          b = b * (1 - a) + wc[2] * a;
        } else if (lakeField && lakeField[p] === 1) {
          waterPixels++;
          r = DEEP_WATER[0];
          g = DEEP_WATER[1];
          b = DEEP_WATER[2];
        } else if (shoreField && shoreField[p] === 1) {
          shorePixels++;
          const a = clamp01(water.waterCoverage[p]) * 0.5;
          r = r * (1 - a) + SHORE_COLOR[0] * a;
          g = g * (1 - a) + SHORE_COLOR[1] * a;
          b = b * (1 - a) + SHORE_COLOR[2] * a;
        }

        const o = p * 4;
        rgba[o] = r;
        rgba[o + 1] = g;
        rgba[o + 2] = b;
        rgba[o + 3] = 255;
      }
    }

    let hash = 0x811c9dc5;
    for (let i = 0; i < rgba.length; i++) {
      hash ^= rgba[i];
      hash = Math.imul(hash, 0x01000193);
    }
    hash = hash >>> 0;

    return {
      rgba: rgba,
      width: res,
      height: res,
      hash: hex8(hash),
      mode: mode,
      metrics: {
        waterPixels: waterPixels,
        landPixels: res * res - waterPixels,
        shorePixels: shorePixels,
        waterMaterialPixels: waterMaterialPixels,
        minH: minH,
        maxH: maxH,
      },
      worldMeters: worldMeters,
    };
  }

  return {
    WORLD_METERS: WORLD_METERS,
    MATERIAL_COLORS: MATERIAL_COLORS,
    renderWorld: renderWorld,
    terrainColor: terrainColor,
    materialColor: materialColor,
    waterColor: waterColor,
  };
});
