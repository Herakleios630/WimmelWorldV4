(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const hydro = isNode ? require('./hydrology.js') : root.WORLD_V2_HYDRO;
  const api = factory(hydro);
  if (isNode) module.exports = api;
  else root.WORLD_V2_CHUNK = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro) {
  'use strict';

  if (!hydro || typeof hydro.hashString !== 'function' || typeof hydro.hex8 !== 'function') {
    throw new Error('chunk: hydrology module required (WORLD_V2_HYDRO)');
  }

  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;
  const DEFAULTS = { size: 69, span: 3, chunk: 69 };
  const RIVER_ARRAYS = ['waterBand', 'waterSurface', 'waterEdge', 'waterSection'];
  const LAYER_ARRAYS = ['waterLevel', 'waterCoverage', 'waterDepth', 'flow', 'material'];
  const WATER_ARRAYS = ['waterBand', 'waterCoverage', 'waterSurface', 'waterEdge', 'waterSection'];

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

  function assertAoi(aoi) {
    if (!aoi || !(aoi.res > 0) || !aoi.height || !aoi.zone || !aoi.water) {
      throw new Error('chunk: aoi result required');
    }
    if (aoi.height.length !== aoi.res * aoi.res || aoi.zone.length !== aoi.res * aoi.res) {
      throw new Error('chunk: aoi height/zone length mismatch');
    }
    for (let i = 0; i < RIVER_ARRAYS.length; i++) {
      const value = aoi.water[RIVER_ARRAYS[i]];
      if (!value || value.length !== aoi.res * aoi.res) {
        throw new Error('chunk: aoi water array invalid ' + RIVER_ARRAYS[i]);
      }
    }
    if (!aoi.waterLayer) throw new Error('chunk: aoi water layer required');
    for (let i = 0; i < LAYER_ARRAYS.length; i++) {
      const value = aoi.waterLayer[LAYER_ARRAYS[i]];
      if (!value || value.length !== aoi.res * aoi.res) {
        throw new Error('chunk: aoi layer array invalid ' + LAYER_ARRAYS[i]);
      }
    }
  }

  function copyBlock(field, res, x, y, size) {
    const out = new field.constructor(size * size);
    for (let row = 0; row < size; row++) {
      const from = (y + row) * res + x;
      out.set(field.subarray(from, from + size), row * size);
    }
    return out;
  }

  function hashBlock(block) {
    let hash = hydro.hashString(FNV_OFFSET, 'n6b-chunk:' + block.res
      + ':' + block.x + ':' + block.y);
    const count = block.res * block.res;
    for (let i = 0; i < count; i++) {
      hash = hashNumber(hash, block.height[i], 1e9);
      hash = mix(hash, block.zone[i]);
      hash = mix(hash, block.waterBand[i]);
      hash = hashNumber(hash, block.waterCoverage[i], 1e6);
      hash = hashNumber(hash, block.waterSurface[i], 1e3);
      hash = mix(hash, block.waterEdge[i] + 1);
      hash = mix(hash, block.waterSection[i] + 1);
      hash = hashNumber(hash, block.waterLevel[i], 1e3);
      hash = hashNumber(hash, block.waterDepth[i], 1e6);
      hash = hashNumber(hash, block.flow[i], 1e3);
      hash = mix(hash, block.material[i]);
    }
    return hydro.hex8(hash);
  }

  function extractChunk(aoi, options) {
    assertAoi(aoi);
    const opts = Object.assign({}, DEFAULTS, options || {});
    const size = Math.round(Number(opts.size));
    const x = Math.round(Number(opts.x));
    const y = Math.round(Number(opts.y));
    if (!(size > 0)) throw new Error('chunk: size invalid');
    if (!isFinite(x) || !isFinite(y)) throw new Error('chunk: x/y invalid');
    if (x < 0 || y < 0 || x + size > aoi.res || y + size > aoi.res) {
      throw new Error('chunk: chunk outside aoi');
    }
    const layer = aoi.waterLayer;
    const block = {
      res: size,
      x: x,
      y: y,
      cellM: aoi.cellM,
      sizeM: aoi.sizeM,
      height: copyBlock(aoi.height, aoi.res, x, y, size),
      zone: copyBlock(aoi.zone, aoi.res, x, y, size),
      waterBand: copyBlock(aoi.water.waterBand, aoi.res, x, y, size),
      waterSurface: copyBlock(aoi.water.waterSurface, aoi.res, x, y, size),
      waterEdge: copyBlock(aoi.water.waterEdge, aoi.res, x, y, size),
      waterSection: copyBlock(aoi.water.waterSection, aoi.res, x, y, size),
      waterLevel: copyBlock(layer.waterLevel, aoi.res, x, y, size),
      waterCoverage: copyBlock(layer.waterCoverage, aoi.res, x, y, size),
      waterDepth: copyBlock(layer.waterDepth, aoi.res, x, y, size),
      flow: copyBlock(layer.flow, aoi.res, x, y, size),
      material: copyBlock(layer.material, aoi.res, x, y, size),
      materialNames: layer.materialNames,
      waterCoverageThreshold: layer.waterCoverageThreshold,
    };
    block.chunkHash = hashBlock(block);
    return block;
  }

  function extractChunkWindow(aoi, options) {
    assertAoi(aoi);
    const opts = Object.assign({}, DEFAULTS, options || {});
    const span = Math.round(Number(opts.span));
    const chunk = Math.round(Number(opts.chunk));
    const x = Math.round(Number(opts.x));
    const y = Math.round(Number(opts.y));
    if (!(span > 0)) throw new Error('chunk: span invalid');
    if (!(chunk > 0)) throw new Error('chunk: chunk invalid');
    if (!isFinite(x) || !isFinite(y)) throw new Error('chunk: x/y invalid');
    const res = span * chunk;
    if (x < 0 || y < 0 || x + res > aoi.res || y + res > aoi.res) {
      throw new Error('chunk: window outside aoi');
    }
    const layer = aoi.waterLayer;
    const window = {
      res: res,
      x: x,
      y: y,
      span: span,
      chunk: chunk,
      cellM: aoi.cellM,
      sizeM: aoi.sizeM,
      height: new aoi.height.constructor(res * res),
      zone: new aoi.zone.constructor(res * res),
      waterBand: new aoi.water.waterBand.constructor(res * res),
      waterSurface: new aoi.water.waterSurface.constructor(res * res),
      waterEdge: new aoi.water.waterEdge.constructor(res * res),
      waterSection: new aoi.water.waterSection.constructor(res * res),
      waterLevel: new layer.waterLevel.constructor(res * res),
      waterCoverage: new layer.waterCoverage.constructor(res * res),
      waterDepth: new layer.waterDepth.constructor(res * res),
      flow: new layer.flow.constructor(res * res),
      material: new layer.material.constructor(res * res),
      materialNames: layer.materialNames,
      waterCoverageThreshold: layer.waterCoverageThreshold,
      chunks: [],
    };
    const fields = ['height', 'zone', 'waterBand', 'waterSurface', 'waterEdge',
      'waterSection', 'waterLevel', 'waterCoverage', 'waterDepth', 'flow', 'material'];
    for (let cy = 0; cy < span; cy++) {
      for (let cx = 0; cx < span; cx++) {
        const block = extractChunk(aoi, {
          x: x + cx * chunk,
          y: y + cy * chunk,
          size: chunk,
        });
        for (let f = 0; f < fields.length; f++) {
          const field = fields[f];
          for (let row = 0; row < chunk; row++) {
            const to = (cy * chunk + row) * res + cx * chunk;
            const from = row * chunk;
            window[field].set(block[field].subarray(from, from + chunk), to);
          }
        }
        window.chunks.push({
          x: block.x,
          y: block.y,
          size: block.res,
          hash: block.chunkHash,
        });
      }
    }
    let hash = hydro.hashString(FNV_OFFSET, 'n6b-window:' + res + ':' + x + ':' + y);
    for (let i = 0; i < window.chunks.length; i++) {
      const entry = window.chunks[i];
      hash = hashNumber(hash, entry.x, 1);
      hash = hashNumber(hash, entry.y, 1);
      hash = hashNumber(hash, entry.size, 1);
      hash = hydro.hashString(hash, entry.hash);
    }
    window.windowHash = hydro.hex8(hash);
    return window;
  }

  return {
    DEFAULTS: DEFAULTS,
    RIVER_ARRAYS: RIVER_ARRAYS,
    LAYER_ARRAYS: LAYER_ARRAYS,
    WATER_ARRAYS: WATER_ARRAYS,
    extractChunk: extractChunk,
    extractChunkWindow: extractChunkWindow,
  };
});
