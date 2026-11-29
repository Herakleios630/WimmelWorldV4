(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const hydro = isNode ? require('./hydrology.js') : root.WORLD_V2_HYDRO;
  const detail = isNode ? require('./detail.js') : root.WORLD_V2_DETAIL;
  const api = factory(hydro, detail);
  if (isNode) module.exports = api;
  else root.WORLD_V2_AOI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro, detail) {
  'use strict';

  if (!hydro || typeof hydro.hashString !== 'function' || typeof hydro.hex8 !== 'function') {
    throw new Error('aoi: hydrology module required (WORLD_V2_HYDRO)');
  }
  if (!detail || typeof detail.buildDetailWindow !== 'function') {
    throw new Error('aoi: detail module required (WORLD_V2_DETAIL)');
  }

  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;
  const DEFAULTS = { sizeM: 1000 };

  function hashNumber(hash, value, scale) {
    hash ^= Math.round(value * scale) & 0xffffffff;
    hash = Math.imul(hash, FNV_PRIME);
    return hash >>> 0;
  }

  function buildAoi(core, profile, options) {
    const opts = Object.assign({}, DEFAULTS, options || {});
    const sizeM = Number(opts.sizeM);
    if (!(sizeM > 0)) throw new Error('aoi: sizeM invalid');
    const result = detail.buildDetailWindow(core, profile, opts);
    if (!(result.res > 0) || result.res !== Math.floor(result.res)) {
      throw new Error('aoi: res invalid');
    }
    if (!(result.cellM > 0)) throw new Error('aoi: cellM invalid');
    if (!result.height || result.height.length !== result.res * result.res) {
      throw new Error('aoi: height length mismatch');
    }
    if (!result.zone || result.zone.length !== result.res * result.res) {
      throw new Error('aoi: zone length mismatch');
    }
    if (!result.water || !result.water.waterBand
      || result.water.waterBand.length !== result.res * result.res) {
      throw new Error('aoi: water arrays missing');
    }
    const arrays = ['waterBand', 'waterCoverage', 'waterSurface', 'waterEdge', 'waterSection'];
    for (let i = 0; i < arrays.length; i++) {
      const value = result.water[arrays[i]];
      if (!value || value.length !== result.res * result.res) {
        throw new Error('aoi: water array invalid ' + arrays[i]);
      }
    }
    const layer = result.waterLayer;
    if (!layer || !layer.waterLevel || !layer.waterCoverage
      || !layer.waterDepth || !layer.flow || !layer.material) {
      throw new Error('aoi: water layer missing');
    }
    const layerArrays = ['waterLevel', 'waterCoverage', 'waterDepth', 'flow', 'material'];
    for (let i = 0; i < layerArrays.length; i++) {
      const value = layer[layerArrays[i]];
      if (!value || value.length !== result.res * result.res) {
        throw new Error('aoi: water layer array invalid ' + layerArrays[i]);
      }
    }
    if (!/^[0-9a-f]{8}$/.test(String(layer.layerHash || ''))) {
      throw new Error('aoi: layerHash invalid');
    }
    let hash = hydro.hashString(FNV_OFFSET, 'n6b-aoi:' + String(result.detailHash));
    hash = hashNumber(hash, result.res, 1);
    hash = hashNumber(hash, result.xM, 1);
    hash = hashNumber(hash, result.yM, 1);
    hash = hydro.hashString(hash, layer.layerHash);
    return Object.assign({}, result, { aoiHash: hydro.hex8(hash) });
  }

  return {
    DEFAULTS: DEFAULTS,
    buildAoi: buildAoi,
  };
});
