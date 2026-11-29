(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_DETAIL_HYDRO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const hydroApi = isNode
    ? require('../../world-v2/hydrology.js')
    : root.WORLD_V2_HYDRO;

  if (!hydroApi || typeof hydroApi.makeHydrology !== 'function') {
    throw new Error('WORLD_DETAIL_HYDRO: hydrology API unavailable');
  }

  const REQUIRED_MACRO_FIELDS = [
    'nodes', 'height', 'heightGrid', 'rivers', 'volumes', 'res', 'hash',
  ];

  function assertMacro(macro) {
    if (!macro || typeof macro !== 'object') {
      throw new Error('buildHydro: macro object required');
    }
    for (let i = 0; i < REQUIRED_MACRO_FIELDS.length; i++) {
      const field = REQUIRED_MACRO_FIELDS[i];
      if (macro[field] === undefined || macro[field] === null) {
        throw new Error('buildHydro: macro.' + field + ' missing');
      }
    }
    if (!isFinite(macro.res) || macro.res <= 0) {
      throw new Error('buildHydro: macro.res invalid');
    }
  }

  // L1 hydrology adapter. The v2 module is called read-only on the macro data;
  // it builds its own node/edge views and never mutates the macro arrays.
  function buildHydro(macro) {
    assertMacro(macro);
    const core = {
      nodes: macro.nodes,
      height: macro.height,
      heightGrid: macro.heightGrid,
      rivers: macro.rivers,
      volumes: macro.volumes,
      res: macro.res,
      hash: macro.hash,
      lakes: macro.lakes || null,
    };
    const hyd = hydroApi.makeHydrology(core, {});
    const outlets = [];
    for (let i = 0; i < hyd.drainageNet.nodes.length; i++) {
      const node = hyd.drainageNet.nodes[i];
      if (node.kind === 'outlet') outlets.push(node.id);
    }
    return {
      res: hyd.res,
      hash: hyd.hash,
      sourceHash: hyd.hash,
      hydrologyHash: hyd.hydrologyHash,
      nodes: hyd.drainageNet.nodes,
      drainageEdges: hyd.drainageNet.edges,
      sources: hyd.sources.slice(),
      outlets: outlets,
      riverNet: hyd.riverNet,
      orderMax: hyd.metrics.orderMax,
      metrics: hyd.metrics,
    };
  }

  return {
    REQUIRED_MACRO_FIELDS: REQUIRED_MACRO_FIELDS,
    buildHydro: buildHydro,
  };
});
