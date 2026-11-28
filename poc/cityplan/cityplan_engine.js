(function (root) {
'use strict';

const G = root.WORLD_GEN;
const S = root.WORLD_SETTLEMENTS;
const E = root.SETTLEMENT_ENGINE;

const POI_NAMES = {
  market: 'Markt', green: 'Dorfplatz', chapel: 'Kapelle',
  church: 'Kirche', cathedral: 'Kathedrale', castle: 'Burg'
};

const GATE_NAMES = {
  N: 'Nordtor', S: 'Südtor', W: 'Westtor', E: 'Osttor'
};

function hash2i(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^
    Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rectOf(r) {
  return { x: r.x0, y: r.y0, w: r.x1 - r.x0 + 1, h: r.y1 - r.y0 + 1 };
}

function rectCenter(r) {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

function tierConfig(key) {
  const T = E && E.tierConfigs;
  if (!T || typeof T.resolve !== 'function') return null;
  return T.resolve(key);
}

function buildModel(seed) {
  if (!G || !S || typeof G.buildWorld !== 'function' ||
      typeof S.build !== 'function') return null;
  const world = G.buildWorld(seed);
  return { seed: seed, world: world, model: S.build(world) };
}

function sitesForTier(data, key) {
  if (!data || !data.model) return [];
  const sites = data.model.sites.slice();
  const filter = sites.filter(function (s) {
    return S.TIERS[s.tier].key === key;
  });
  const list = filter.length ? filter : sites;
  return list.sort(function (a, b) { return a.id - b.id; });
}

function defaultSite(list) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].feat && list[i].feat.river >= 0.35) return list[i];
  }
  return list.length ? list[0] : null;
}

function siteLabel(site, data) {
  if (!site || !data || !data.model) return '';
  const tier = S.TIERS[site.tier];
  const nation = data.model.nations[site.nation];
  return '#' + site.id + ' · ' + tier.name + ' · ' +
    (nation ? nation.name : 'Nation ' + site.nation) + ' · ' + site.pop + ' EW';
}

function fallbackSite(key, site) {
  const cfg = tierConfig(key);
  const ew = cfg && cfg.ew ? cfg.ew[1] : 9000;
  const dims = cfg && cfg.site ? cfg.site : { w: 600, h: 600 };
  return {
    id: site && site.id != null ? site.id : 0,
    nation: 0, pop: ew, population: ew, tier: -1,
    siteW: dims.w, siteH: dims.h, siteArea: dims.w * dims.h,
    feat: { river: 0, coast: 0 }
  };
}

function deriveTrees(eng) {
  const out = [];
  const t = eng.tiles, W = eng.W, H = eng.H;
  for (let y = 4; y < H - 4; y += 5) {
    for (let x = 4; x < W - 4; x += 5) {
      const p = y * W + x;
      if (t[p] !== E.constants.GARDEN) continue;
      if (hash2i(x, y, eng.seed + 301) < 0.34) out.push({ x: x, y: y });
    }
  }
  return out;
}

function deriveTowers(eng) {
  const out = [];
  const t = eng.tiles, W = eng.W, H = eng.H;
  const gates = eng.gates || [];
  for (let y = 0; y < H; y += 18) {
    for (let x = 0; x < W; x += 18) {
      const p = y * W + x;
      if (t[p] !== E.constants.WALL) continue;
      const outer =
        (x > 0 && t[p - 1] !== E.constants.WALL) ||
        (x < W - 1 && t[p + 1] !== E.constants.WALL) ||
        (y > 0 && t[p - W] !== E.constants.WALL) ||
        (y < H - 1 && t[p + W] !== E.constants.WALL);
      if (!outer) continue;
      if (hash2i(x, y, eng.seed + 701) > 0.42) continue;
      if (gates.some(function (g) {
        return Math.hypot(g.gx - x, g.gy - y) < 10;
      })) continue;
      out.push({ x: x + 0.5, y: y + 0.5, r: 1.2 });
    }
  }
  return out;
}

function adapt(eng, site, data) {
  const cfg = eng.config;
  const market = eng.pois.market ? rectOf(eng.pois.market) : null;
  if (market && eng.pois.market.fountain) {
    market.fountain = eng.pois.market.fountain;
  }
  const green = eng.pois.green ? rectOf(eng.pois.green) : null;
  const worshipKey = eng.pois.worship;
  const ws = worshipKey ? eng.pois[worshipKey] : null;
  let worship = null;
  if (ws) {
    const building = ws.building ?
      { x: ws.building.x, y: ws.building.y,
        w: ws.building.w, h: ws.building.h } : null;
    worship = {
      type: worshipKey,
      name: POI_NAMES[worshipKey] || worshipKey,
      rect: rectOf(ws),
      building: building,
      center: rectCenter(building || rectOf(ws))
    };
  }
  let castle = null;
  if (eng.pois.castle) {
    const c = eng.pois.castle;
    castle = {
      rect: rectOf(c),
      keep: c.keep ? { x: c.keep.x, y: c.keep.y,
        w: c.keep.w, h: c.keep.h } : null,
      courtyard: c.courtyard ? { x: c.courtyard.x0, y: c.courtyard.y0,
        w: c.courtyard.x1 - c.courtyard.x0 + 1,
        h: c.courtyard.y1 - c.courtyard.y0 + 1 } : null
    };
  }
  const gates = (eng.gates || []).map(function (g) {
    const horiz = g.side === 'N' || g.side === 'S';
    return {
      x: g.gx, y: g.gy, side: g.side, name: GATE_NAMES[g.side] || g.side,
      tangent: horiz ? [1, 0] : [0, 1],
      normal: horiz ? [0, 1] : [1, 0]
    };
  });
  const houses = (eng.houses || []).map(function (h) {
    return {
      x: h.x0, y: h.y0, w: h.w, h: h.h, dir: h.dir || 'S',
      door: h.door, color: h.color || 0, type: h.type || 'house'
    };
  });
  const labels = [];
  if (market) {
    const c = rectCenter(market);
    labels.push({ text: 'Markt', x: c.x, y: c.y, z: 1.0 });
  }
  if (green) {
    const c = rectCenter(green);
    labels.push({ text: 'Dorfplatz', x: c.x, y: c.y, z: 1.0 });
  }
  if (worship) {
    labels.push({ text: worship.name, x: worship.center.x,
      y: worship.center.y, z: worship.type === 'cathedral' ? 10.0 : 7.0 });
  }
  if (castle) {
    const c = rectCenter(castle.keep || castle.rect);
    labels.push({ text: 'Burg', x: c.x, y: c.y, z: 9.0 });
  }
  for (let i = 0; i < gates.length; i++) {
    labels.push({ text: gates[i].name, x: gates[i].x,
      y: gates[i].y, z: 8.0 });
  }
  let wallTiles = 0, gardenTiles = 0, waterTiles = 0, bridgeTiles = 0;
  const C = E.constants;
  for (let i = 0; i < eng.tiles.length; i++) {
    const v = eng.tiles[i];
    if (v === C.WALL) wallTiles++;
    else if (v === C.GARDEN || v === C.GREEN) gardenTiles++;
    else if (v === C.WATER) waterTiles++;
    else if (v === C.BRIDGE) bridgeTiles++;
  }
  const metrics = eng.metrics || {};
  const wallOn = !!metrics.wall;
  const trees = deriveTrees(eng);
  const kpis = {
    houses: houses.length,
    plots: (eng.plots || []).length,
    blocks: (eng.blocks || []).length,
    gates: gates.length,
    wall: wallOn,
    wallTiles: wallOn ? wallTiles : 0,
    trees: trees.length,
    gardenTiles: gardenTiles,
    waterTiles: waterTiles,
    bridgeTiles: bridgeTiles,
    tierKey: eng.tierKey,
    tierName: cfg.tierName,
    hash: eng.contentHash,
    buildMs: eng.buildMs,
    builtPct: metrics.builtPct || 0
  };
  const siteOut = site ? {
    id: site.id, pop: site.pop, nation: site.nation,
    tier: site.tier, river: site.feat ? site.feat.river : 0
  } : null;
  return {
    W: eng.W, H: eng.H, seed: eng.seed, tiles: eng.tiles,
    mask: eng.mask, cell: E.constants.CELL,
    tierKey: eng.tierKey, tierName: cfg.tierName, config: cfg,
    site: siteOut, hash: eng.contentHash, buildMs: eng.buildMs,
    metrics: metrics, kpis: kpis,
    pois: { market: market, green: green, worship: worship,
      castle: castle },
    gates: gates,
    houses: houses,
    plots: eng.plots || [],
    blocks: eng.blocks || [],
    roads: eng.roads || {},
    ports: eng.ports || [],
    trees: trees,
    towers: wallOn ? deriveTowers(eng) : [],
    labels: labels
  };
}

function buildPlan(seed, tierKey, site, data) {
  if (!E || typeof E.generateSite !== 'function') return null;
  const source = site || fallbackSite(tierKey, data);
  const eng = E.generateSite({ tierKey: tierKey }, source, seed);
  return adapt(eng, source, data);
}

root.CITYPLAN_ENGINE = {
  buildModel: buildModel,
  sitesForTier: sitesForTier,
  defaultSite: defaultSite,
  siteLabel: siteLabel,
  tierConfig: tierConfig,
  buildPlan: buildPlan,
  adapt: adapt,
  rectOf: rectOf
};

})(typeof window !== 'undefined' ? window : globalThis);
