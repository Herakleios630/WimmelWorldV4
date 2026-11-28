(function () {
'use strict';

const G = window.WORLD_GEN;
const S = window.WORLD_SETTLEMENTS;
const E = window.SETTLEMENT_ENGINE;
const R = window.WORLD_PLAN_RENDER;
const $ = function (id) { return document.getElementById(id); };
const q = new URLSearchParams(location.search);
const SHOT = q.get('shot') === '1';
const TIER_KEYS = ['weiler', 'dorf', 'kirchdorf', 'kleinstadt',
  'mittelstadt', 'grossstadt', 'metropole'];
const TIER_QUERY = q.get('tier');
const HAS_TIER_QUERY = TIER_KEYS.indexOf(TIER_QUERY) >= 0;
const TILE_MAP = [1, 2, 4, 5, 6, 7, 3, 6, 3, 8, 17];
const HOUSE_KITS = ['S', 'M', 'L', 'XL', 'W'];
const POI_NAMES = {
  chapel: 'Kapelle', church: 'Kirche', cathedral: 'Kathedrale',
  market: 'Markt', green: 'Dorfplatz', castle: 'Burg'
};
let world = null;
let model = null;
let site = null;
let plan = null;
let tierKey = HAS_TIER_QUERY ? TIER_QUERY : 'dorf';
let overlay = q.get('overlay') === '1';
let initialSiteId = q.get('site');
let cache = {};
let worldMs = 0;
let modelMs = 0;

function seedFromInput() {
  const v = parseInt($('seed').value, 10);
  return isFinite(v) ? Math.max(1, Math.min(999999, Math.round(v))) : 7;
}

function engineTierConfig(key) {
  const t = E.tierConfigs && E.tierConfigs.TIERS;
  return (t && t[key]) || { key: key, name: key, wall: false, market: false,
    pois: {} };
}

function tierName(key) {
  return engineTierConfig(key).name;
}

function allSites() {
  return model.sites.slice().sort(function (a, b) { return a.id - b.id; });
}

function sitesForTier() {
  if (tierKey === 'metropole') return allSites();
  return allSites().filter(function (s) {
    return S.TIERS[s.tier].key === tierKey;
  });
}

function largestSite(list) {
  let best = null;
  for (let k = 0; k < list.length; k++) {
    const s = list[k];
    if (!best || s.pop > best.pop ||
        (s.pop === best.pop && (s.siteArea || 0) > (best.siteArea || 0))) {
      best = s;
    }
  }
  return best;
}

function riverFirst(list) {
  for (let k = 0; k < list.length; k++) {
    if (list[k].feat.river >= 0.35) return list[k];
  }
  return list.length ? list[0] : null;
}

function defaultSite(list) {
  return riverFirst(list);
}

function pickSite(list, preferId) {
  if (preferId != null) {
    const want = String(preferId);
    for (let k = 0; k < list.length; k++) {
      if (String(list[k].id) === want) return list[k];
    }
  }
  if (tierKey === 'metropole') return largestSite(list);
  return defaultSite(list);
}

function siteLabel(s) {
  return '#' + s.id + ' · ' + S.TIERS[s.tier].name + ' · ' +
    model.nations[s.nation].name + ' · ' + s.pop + ' EW';
}

function populateSites(preferId) {
  const list = sitesForTier();
  const sel = $('site');
  sel.innerHTML = '';
  for (let k = 0; k < list.length; k++) {
    const opt = document.createElement('option');
    opt.value = String(list[k].id);
    opt.textContent = siteLabel(list[k]);
    sel.appendChild(opt);
  }
  const chosen = pickSite(list, preferId);
  site = chosen;
  sel.value = chosen ? String(chosen.id) : '';
}

function chip(color, label) {
  const s = document.createElement('span');
  s.className = 'chip';
  const sw = document.createElement('span');
  sw.className = 'sw';
  sw.style.background = color;
  s.appendChild(sw);
  s.appendChild(document.createTextNode(label));
  return s;
}

function note(text) {
  const s = document.createElement('span');
  s.className = 'note';
  s.textContent = text;
  return s;
}

function rectOf(r) {
  return { x: r.x0, y: r.y0, w: r.x1 - r.x0 + 1, h: r.y1 - r.y0 + 1 };
}

function mapTiles(eng) {
  const src = eng.tiles;
  const out = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    out[i] = TILE_MAP[v] != null ? TILE_MAP[v] : 1;
  }
  return out;
}

function mapPois(eng) {
  const out = [];
  const p = eng.pois || {};
  const push = function (type, name, r, primary) {
    if (!r) return;
    out.push({ id: out.length, type: type, name: name, x: r.x, y: r.y,
      w: r.w, h: r.h, primary: !!primary, dir: 'S', door: null });
  };
  if (p.market) push('market', POI_NAMES.market, rectOf(p.market), true);
  const w = p.worship;
  if (w && p[w]) {
    const src = p[w];
    const r = src.building ?
      { x: src.building.x, y: src.building.y,
        w: src.building.w, h: src.building.h } : rectOf(src);
    push(w, POI_NAMES[w] || w, r, true);
  }
  if (p.castle) {
    const src = p.castle;
    const r = src.keep ?
      { x: src.keep.x, y: src.keep.y, w: src.keep.w, h: src.keep.h } :
      rectOf(src);
    push('castle', POI_NAMES.castle, r, false);
  }
  return out;
}

function mapGates(eng) {
  return (eng.gates || []).map(function (g) {
    return { x: Math.round(g.gx), y: Math.round(g.gy), side: g.side };
  });
}

function mapRoads(eng) {
  const axes = (eng.roads && eng.roads.axes) || [];
  return axes.map(function (a) {
    return { x1: a.x0, y1: a.y0, x2: a.x1, y2: a.y1,
      width: a.w || 7, kind: a.cls === 'main' ? 'main' : 'lane',
      bridge: false };
  });
}

function mapPorts(eng) {
  return (eng.ports || []).map(function (p) {
    return { x: p.x, y: p.y, kind: p.cls === 'main' ? 'main' : 'gasse',
      width: p.width, dir: p.dir, link: p.link };
  });
}

function mapHouses(eng) {
  return (eng.houses || []).map(function (h, i) {
    const kit = h.type === 'craft' ? 'W' : (HOUSE_KITS[h.color] || 'S');
    return { id: i, x: h.x0, y: h.y0, w: h.w, h: h.h,
      dir: h.dir || 'S', kit: kit, single: false, garden: null };
  });
}

function centerOf(eng) {
  const p = (eng.pois && (eng.pois.market || eng.pois.green)) || null;
  if (p) {
    return { x: Math.round((p.x0 + p.x1) / 2),
      y: Math.round((p.y0 + p.y1) / 2) };
  }
  return { x: Math.round(eng.W / 2), y: Math.round(eng.H / 2) };
}

function adapt(eng) {
  const cfg = eng.config || {};
  const metrics = eng.metrics || {};
  const gates = mapGates(eng);
  const wall = cfg.wall ? { points: [], thickness: 3, inner: null } : null;
  const market = eng.pois.market ? rectOf(eng.pois.market) : null;
  const green = eng.pois.green ? rectOf(eng.pois.green) : null;
  const worship = eng.pois.worship && eng.pois[eng.pois.worship] ?
    rectOf(eng.pois[eng.pois.worship]) : null;
  const center = centerOf(eng);
  const houses = mapHouses(eng);
  return {
    adapter: 'engine', kind: 'engine', tierKey: eng.tierKey,
    tierName: cfg.tierName || cfg.name || eng.tierKey, seed: eng.seed,
    siteId: site ? site.id : null, nation: site ? site.nation : null,
    nationName: site ? model.nations[site.nation].name : '',
    pop: site ? site.pop : 0, siteHeight: site ? site.height : 0,
    siteRiver: site && site.feat ? site.feat.river : 0,
    siteCoast: site && site.feat ? site.feat.coast : 0,
    W: eng.W, H: eng.H, tiles: mapTiles(eng),
    roads: mapRoads(eng), pois: mapPois(eng),
    townhouses: [], plots: houses, farmsteads: [], crafts: [],
    wells: [], fields: [], stonePatches: [], animals: [], bridges: [],
    granary: null, mill: null, market: market, wall: wall, gates: gates,
    green: green, churchSquare: worship, church: null, chapel: null,
    river: { present: false, kind: null, rect: null },
    height: { w: 0, h: 0, cell: 10, levels: [] },
    center: center, start: center, hub: center,
    ports: [], chunkPorts: mapPorts(eng), externalRoads: 0, sideStreets: 0,
    streets: (eng.roads && eng.roads.axes) ? eng.roads.axes.length : 0,
    networkName: 'Engine · ' + (cfg.tierName || cfg.name || eng.tierKey),
    farms: 0, craftsCount: 0, pastures: 0, fieldArea: 0, fieldShare: 0,
    hash: eng.contentHash, bsp: 0, bspTarget: 0, civic: [],
    householdCapacity: metrics.household || 0, houses: metrics.houses || 0,
    capacity: metrics.houseCapacity || 0,
    capacityTarget: cfg.houseTarget || 0,
    innerArea: 0, builtArea: 0, builtRatio: (metrics.builtPct || 0) / 100,
    density: (metrics.builtPct || 0) / 100, gridLanes: 0, coreRect: null,
    siteW: site && site.siteW ? site.siteW : eng.W,
    siteH: site && site.siteH ? site.siteH : eng.H,
    siteArea: site && site.siteArea ? site.siteArea : eng.W * eng.H,
    buildMs: eng.buildMs, metrics: metrics
  };
}

function drawLegend() {
  const el = $('legend');
  el.innerHTML = '';
  if (!plan) return;
  const worship = plan.pois.filter(function (p) {
    return p.type === 'church' || p.type === 'chapel' ||
      p.type === 'cathedral';
  })[0];
  if (plan.market) {
    el.appendChild(chip(R.POI_COLORS.market, 'Markt'));
    if (plan.wall) el.appendChild(chip(R.COLORS[3], 'Mauer'));
    if (plan.wall && plan.gates.length) {
      el.appendChild(chip('#704e2e', 'Tor'));
    }
    if (worship) {
      el.appendChild(chip(R.POI_COLORS[worship.type] || '#d8d2c2',
        worship.name));
    }
    for (let k = 0; k < HOUSE_KITS.length; k++) {
      el.appendChild(chip(R.HOUSE_COLORS[HOUSE_KITS[k]], HOUSE_KITS[k]));
    }
    if (plan.pois.some(function (p) { return p.type === 'castle'; })) {
      el.appendChild(chip(R.POI_COLORS.castle, 'Burg'));
    }
    el.appendChild(chip(R.COLORS[4], 'Straße'));
    el.appendChild(chip(R.COLORS[2], 'Wasser'));
    el.appendChild(note('Engine ' + plan.tierName + ' · Tore ' +
      plan.gates.length + ' · Dichte ' +
      (plan.metrics.builtPct || 0).toFixed(1) +
      ' % · Höfe/Felder/Höhen-Overlay folgen in S4'));
    return;
  }
  el.appendChild(chip(R.COLORS[4], 'Straße'));
  if (plan.green) el.appendChild(chip(R.COLORS[8], 'Dorfplatz'));
  if (worship) {
    el.appendChild(chip(R.POI_COLORS[worship.type] || '#d8d2c2',
      worship.name));
  }
  el.appendChild(chip(R.COLORS[7], 'Garten'));
  for (let k = 0; k < HOUSE_KITS.length; k++) {
    el.appendChild(chip(R.HOUSE_COLORS[HOUSE_KITS[k]], HOUSE_KITS[k]));
  }
  el.appendChild(chip(R.COLORS[2], 'Wasser'));
  el.appendChild(note('Engine ' + plan.tierName + ' · Häuser ' +
    plan.metrics.houses + ' · Dichte ' +
    (plan.metrics.builtPct || 0).toFixed(1) +
    ' % · Höfe/Felder/Höhen-Overlay folgen in S4'));
}

function renderStats() {
  const m = plan.metrics || {};
  const counts = {};
  for (let k = 0; k < plan.pois.length; k++) {
    const t = plan.pois[k].type;
    counts[t] = (counts[t] || 0) + 1;
  }
  const poiText = Object.keys(counts).sort().map(function (k) {
    return k + ' ' + counts[k];
  }).join(' · ') || '–';
  const lines = [
    'Site #' + site.id + ' · ' + model.nations[site.nation].name +
      ' · S1a-Tier ' + S.TIERS[site.tier].name,
    'Engine-Tier ' + plan.tierName + ' (' + tierKey + ')' +
      (tierKey === 'metropole' ? ' · Metropole-Config auf größtem Site' : ''),
    'Netz ' + plan.networkName + ' · Zentrum ' + plan.center.x + ',' +
      plan.center.y,
    'Einwohner ' + site.pop + ' · Site-Fläche ' +
      (plan.siteArea / 10000).toFixed(1) + ' ha · Kante ' +
      site.siteEdge + ' m',
    'Plan ' + plan.W + '×' + plan.H + ' m · Mauer ' +
      (m.wall ? 'ja · ' + (m.gates || 0) + ' Tore' : 'nein'),
    'Markt ' + (plan.market ?
      plan.market.w + '×' + plan.market.h + ' m' : 'nein') +
      ' · Häuser ' + (m.houses || 0),
    'Plots ' + (m.plots || 0) + ' · Werkstätten ' + (m.workshops || 0) +
      ' · Kapazität ' + (m.houseCapacity || 0) + ' EW · Haushalt ' +
      (m.household || 0) + ' EW',
    'Dichte ' + (m.builtPct || 0).toFixed(1) + '% · Straßen ' +
      (m.roadLen || 0) + ' m · Chunk-Anschlüsse ' + (m.ports || 0),
    'POIs ' + poiText,
    'Hash ' + plan.hash,
    'Welt ' + worldMs.toFixed(0) + ' ms · Modell ' +
      modelMs.toFixed(0) + ' ms · Engine ' +
      (plan.buildMs || 0).toFixed(0) + ' ms',
    'Höfe/Felder/Höhen-Overlay folgen in S4'
  ];
  $('stats').textContent = lines.join('\n');
}

function writeURL() {
  const u = new URLSearchParams();
  u.set('seed', String(world ? world.seed : seedFromInput()));
  u.set('tier', tierKey);
  if (site) u.set('site', String(site.id));
  if (overlay) u.set('overlay', '1');
  if (SHOT) u.set('shot', '1');
  try { history.replaceState(null, '', location.pathname + '?' + u.toString()); }
  catch (e) {}
}

function draw() {
  if (!site) return;
  const key = world.seed + ':' + tierKey + ':' + site.id;
  if (!cache[key]) {
    cache[key] = adapt(E.generateSite({ tierKey: tierKey }, site, world.seed));
  }
  plan = cache[key];
  R.render(plan, $('plan'), { overlay: overlay });
  $('title').textContent = 'S3a · ' + plan.tierName + ' (' + tierKey +
    ') · Site #' + site.id + ' · ' + S.TIERS[site.tier].name +
    ' · Seed ' + world.seed;
  $('meta').textContent = model.nations[site.nation].name + ' · ' +
    plan.W + '×' + plan.H + ' m · ' + plan.gates.length + ' Tore · Dichte ' +
    (plan.metrics.builtPct || 0).toFixed(1) + '% · Hash ' + plan.hash +
    (tierKey === 'metropole' ? ' · Metropole-Config auf größtem Site' : '');
  renderStats();
  drawLegend();
  writeURL();
}

function canvasCheck() {
  const cv = $('plan');
  const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0, sum = 0, sum2 = 0, alpha = 0;
  for (let i = 0; i < data.length; i += 4 * 97) {
    const v = data[i] + data[i + 1] + data[i + 2];
    sum += v;
    sum2 += v * v;
    if (data[i + 3] > 0) alpha++;
    n++;
  }
  const mean = sum / n;
  const variance = sum2 / n - mean * mean;
  return variance > 400 && alpha > n * 0.9;
}

function testSiteForTier(key) {
  if (key === 'metropole') return largestSite(allSites());
  const list = allSites().filter(function (s) {
    return S.TIERS[s.tier].key === key;
  });
  return list.length ? defaultSite(list) : largestSite(allSites());
}

function engineChecks() {
  const lines = [];
  let ok = true;
  const add = function (name, pass, detail) {
    if (!pass) ok = false;
    lines.push((pass ? 'PASS ' : 'FAIL ') + name +
      (detail ? ' · ' + detail : ''));
  };
  for (let i = 0; i < TIER_KEYS.length; i++) {
    const key = TIER_KEYS[i];
    const cfg = engineTierConfig(key);
    const testSite = testSiteForTier(key);
    if (!testSite) {
      add('Engine ' + key, false, 'kein Site');
      continue;
    }
    const a = E.generateSite({ tierKey: key }, testSite, world.seed);
    const b = E.generateSite({ tierKey: key }, testSite, world.seed);
    const m = a.metrics || {};
    add('Engine ' + key + ' Häuser>0', (m.houses || 0) > 0,
      (m.houses || 0) + ' Häuser');
    const wallOk = cfg.wall ?
      (m.wall === true && a.gates.length > 0) :
      (m.wall === false && a.gates.length === 0);
    add('Engine ' + key + ' Mauer', wallOk, m.wall ? 'ja' : 'nein');
    const marketOk = cfg.market ? !!a.pois.market : !a.pois.market;
    add('Engine ' + key + ' Markt', marketOk, cfg.market ? 'ja' : 'nein');
    const needCath = !!(cfg.pois && cfg.pois.cathedral > 0);
    add('Engine ' + key + ' Kathedrale',
      needCath ? !!a.pois.cathedral : !a.pois.cathedral,
      needCath ? 'ja' : 'nein');
    add('Engine ' + key + ' Determinismus', a.contentHash === b.contentHash,
      a.contentHash + ' / ' + b.contentHash);
  }
  return { ok: ok, lines: lines };
}

function runTests() {
  const base = S.selfTest(world, model);
  const eng = engineChecks();
  const lines = base.lines.concat(eng.lines);
  const cvOk = canvasCheck();
  lines.push((cvOk ? 'PASS ' : 'FAIL ') + 'Plan-Canvas sichtbar und variiert');
  const ok = base.ok && eng.ok && cvOk;
  $('badge').textContent = ok ? 'SETTLEMENTS_OK' : 'SETTLEMENTS_FAILED';
  $('badge').className = ok ? 'ok' : 'bad';
  $('stamp').textContent = ok ? 'SETTLEMENTS_OK' : 'SETTLEMENTS_FAILED';
  $('stamp').className = ok ? '' : 'bad';
  $('tests').textContent = lines.join('\n');
  window.SETTLEMENTS_OK = ok;
  window.TIER_SETTLEMENTS_OK = eng.ok;
  window.SETTLEMENTS_SELFTEST = lines.join('\n');
}

function build() {
  const seed = seedFromInput();
  cache = {};
  const t0 = performance.now();
  world = G.buildWorld(seed);
  const t1 = performance.now();
  model = S.build(world);
  const t2 = performance.now();
  worldMs = t1 - t0;
  modelMs = t2 - t1;
  if (initialSiteId != null && !HAS_TIER_QUERY) {
    const s = allSites().filter(function (v) {
      return String(v.id) === String(initialSiteId);
    })[0];
    if (s) tierKey = S.TIERS[s.tier].key;
  }
  $('seed').value = String(seed);
  $('tier').value = tierKey;
  populateSites(initialSiteId);
  initialSiteId = null;
  draw();
  runTests();
}

function onTier() {
  tierKey = $('tier').value;
  if (TIER_KEYS.indexOf(tierKey) < 0) tierKey = 'dorf';
  populateSites(null);
  draw();
}

function onSite() {
  const id = $('site').value;
  const found = sitesForTier().filter(function (s) {
    return String(s.id) === String(id);
  })[0];
  if (!found) return;
  site = found;
  if (tierKey !== 'metropole') {
    const k = S.TIERS[site.tier].key;
    if (k !== tierKey) {
      tierKey = k;
      $('tier').value = k;
    }
  }
  draw();
}

function onOverlay() {
  overlay = $('overlay').checked;
  draw();
}

function init() {
  if (SHOT) document.body.classList.add('shot');
  if (q.has('seed')) $('seed').value = q.get('seed');
  $('overlay').checked = overlay;
  $('tier').value = tierKey;
  $('regen').addEventListener('click', build);
  $('seed').addEventListener('change', build);
  $('tier').addEventListener('change', onTier);
  $('site').addEventListener('change', onSite);
  $('overlay').addEventListener('change', onOverlay);
  $('maplink').addEventListener('click', function (e) {
    e.preventDefault();
    location.href = 'index.html?seed=' + seedFromInput();
  });
  setTimeout(build, 20);
}

init();

})();
