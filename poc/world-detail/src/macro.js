(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_DETAIL_MACRO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const terrainApi = isNode
    ? require('../../world/terrain.js')
    : root.WORLD_TERRAIN;

  if (!terrainApi || typeof terrainApi.buildTerrain !== 'function') {
    throw new Error('WORLD_DETAIL_MACRO: terrain API unavailable');
  }

  // Single source of the vertical relief. Taken from the v1 terrain module
  // (poc/world/terrain.js, RIVER_SYSTEM_RELIEF_M, exported as
  // riverSystemReliefMeters). This module adds no own 1000/1200 constant.
  const RELIEF_M = terrainApi.riverSystemReliefMeters;

  if (!(typeof RELIEF_M === 'number' && RELIEF_M > 0)) {
    throw new Error('WORLD_DETAIL_MACRO: terrain relief is unavailable');
  }

  // L0 adapter: call the existing v1 generator once and forward its data
  // unchanged. No own generator, no mutation of the macro data.
  function buildMacro(seed, res) {
    const terrain = terrainApi.buildTerrain({ seed: seed, res: res });
    return {
      height: terrain.height,
      heightGrid: terrain.heightGrid,
      volumes: terrain.volumes,
      surfaceGrid: terrain.surfaceGrid,
      lakeGrid: terrain.lakeGrid,
      lakeLevels: terrain.lakeLevels,
      mask: terrain.mask,
      land: terrain.land,
      nodes: terrain.nodes,
      rivers: terrain.rivers,
      res: terrain.res,
      seed: terrain.seed,
      hash: terrain.hash,
      terrainHash: terrain.hash,
      reliefM: RELIEF_M,
    };
  }

  return {
    RELIEF_M: RELIEF_M,
    buildMacro: buildMacro,
  };
});
