(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_TERRAIN = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function loadLegacy() {
    if (typeof module === 'object' && module.exports) {
      return require('../world/terrain.js');
    }
    if (root && root.WORLD_TERRAIN) return root.WORLD_TERRAIN;
    throw new Error('WORLD_TERRAIN (poc/world/terrain.js) not loaded');
  }

  function legacyOptions(options) {
    const opts = options || {};
    return {
      seed: opts.seed,
      res: opts.res,
      radius: opts.radius,
    };
  }

  function toCore(result) {
    return {
      seed: result.seed,
      res: result.res,
      height: result.height,
      heightGrid: result.heightGrid,
      heightRaw: result.heightRaw,
      surfaceGrid: result.surfaceGrid,
      mask: result.mask,
      land: result.land,
      lakes: result.lakes,
      lakeGrid: result.lakeGrid,
      lakeLevels: result.lakeLevels,
      rivers: result.rivers,
      volumes: result.volumes,
      nodes: result.nodes,
      hash: result.hash,
    };
  }

  function buildTerrainCore(options) {
    const legacy = loadLegacy();
    return toCore(legacy.buildTerrain(legacyOptions(options)));
  }

  function buildTerrainCoreAsync(options, onProgress) {
    const legacy = loadLegacy();
    if (!legacy || typeof legacy.buildTerrainAsync !== 'function') {
      throw new Error('WORLD_TERRAIN.buildTerrainAsync not available');
    }
    const progress = typeof onProgress === 'function' ? onProgress : null;
    return Promise.resolve(
      legacy.buildTerrainAsync(legacyOptions(options), progress)
    ).then(toCore);
  }

  return {
    buildTerrainCore: buildTerrainCore,
    buildTerrainCoreAsync: buildTerrainCoreAsync,
  };
});
