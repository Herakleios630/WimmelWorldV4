(function () {
'use strict';

const G = window.WORLD_GEN;
const S = window.WORLD_SETTLEMENTS;
const E = window.SETTLEMENT_ENGINE;
const C = window.CHUNK_CITY;
const K = E.constants;
const $ = function (id) { return document.getElementById(id); };
const q = new URLSearchParams(location.search);
const TIER_KEYS = ['weiler', 'dorf', 'kirchdorf', 'kleinstadt',
  'mittelstadt', 'grossstadt', 'metropole'];
const HAS_TIER_QUERY = TIER_KEYS.indexOf(q.get('tier')) >= 0;
const SHOW_TESTS = q.get('selftest') === '1';
const CELL = 10;
const MASK_W = 60;
const MASK_H = 60;
const WORLD_W = 600;
const WORLD_H = 600;

const COLORS = {
  [K.GRASS]: '#3e6030', [K.WATER]: '#2d5c82', [K.ROAD]: '#b09a70',
  [K.PLAZA]: '#b2a17c', [K.HOUSE]: '#8a5a3a', [K.GARDEN]: '#4f7a3f',
  [K.WALL]: '#77736d', [K.CHURCH]: '#7b6f86', [K.CASTLE]: '#6f6a63',
  [K.GREEN]: '#6c9a52', [K.BRIDGE]: '#89663e'
};
const ROOF = ['#b96a3f', '#c47a45', '#a85f3a', '#d08a4e', '#9a5f36'];
const CRAFT_COLOR = '#6f86b0';

const WH = {
  seed: parseSeed(q.get('seed')),
  tier: HAS_TIER_QUERY ? q.get('tier') : 'kleinstadt',
  size: q.get('size') === '50' ? 50 : 100,
  chunks: q.get('chunks') === '1',
  ports: q.get('ports') === '1',
  pois: q.get('pois') === '1',
  blocks: q.get('blocks') === '1',
  zoom: parseFloat(q.get('zoom')) || 0,
  cx: parseFloat(q.get('cx')) || 300,
  cy: parseFloat(q.get('cy')) || 290
};

let world = null;
let model = null;
let site = null;
let plan = null;
let portCache = null;
let initialSiteId = q.get('site');
let worldMs = 0;
let modelMs = 0;
let testTimer = null;

function parseSeed(v) {
  const n = parseInt(v, 10);
  return isFinite(n) ? Math.max(1, Math.min(999999, Math.round(n))) : 7;
}

function allSites() {
  return model.sites.slice().sort(function (a, b) { return a.id - b.id; });
}

function sitesForTier() {
  if (WH.tier === 'metropole') return allSites();
  return allSites().filter(function (s) {
    return S.TIERS[s.tier].key === WH.tier;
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

function pickSite(list, preferId) {
  if (preferId != null) {
    const want = String(preferId);
    for (let k = 0; k < list.length; k++) {
      if (String(list[k].id) === want) return list[k];
    }
  }
  if (WH.tier === 'metropole') return largestSite(list);
  return riverFirst(list);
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

function tierConfig(key) {
  const t = E.tierConfigs && E.tierConfigs.TIERS;
  return (t && t[key]) || { key: key, name: key, wall: false, market: false,
    gateCount: 0, pois: {} };
}

function tierName(key) {
  return tierConfig(key).name;
}

function siteWater() {
  const f = (site && site.feat) || {};
  const river = f.river || 0;
  const coast = f.coast || 0;
  let kind = 'keins';
  if (river >= 0.35) kind = 'Fluss';
  if (coast >= 0.45) kind = 'Küste';
  return { river: river, coast: coast, kind: kind };
}

function portList() {
  if (!plan) return [];
  return E.portsFor({
    tiles: plan.tiles, roadClass: plan.roadClass, axes: plan.roads.axes
  }, WH.size);
}

function maskBBox() {
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  const m = plan.mask;
  for (let j = 0; j < MASK_H; j++) {
    for (let i = 0; i < MASK_W; i++) {
      if (!m[j * MASK_W + i]) continue;
      const x = i * CELL, y = j * CELL;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x + CELL - 1 > x1) x1 = x + CELL - 1;
      if (y + CELL - 1 > y1) y1 = y + CELL - 1;
    }
  }
  if (x1 < 0) return { x0: 0, y0: 0, x1: WORLD_W - 1, y1: WORLD_H - 1 };
  return { x0: x0, y0: y0, x1: x1, y1: y1 };
}

function resizeCanvas(canvas) {
  const w = canvas.clientWidth || 1100;
  const h = canvas.clientHeight || 900;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function drawPorts(ctx, ports, ox, oy, scale) {
  for (let k = 0; k < ports.length; k++) {
    const port = ports[k];
    ctx.fillStyle = port.cls === 'main' ? '#3fb6ff' : '#bfeaff';
    ctx.beginPath();
    ctx.arc(ox + port.x * scale, oy + port.y * scale,
      Math.max(1.6, scale * (port.cls === 'main' ? 2 : 1.2)), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNodes(ctx, nodes, ox, oy, scale) {
  ctx.fillStyle = '#7fe0c0';
  ctx.strokeStyle = '#7fe0c0';
  for (let k = 0; k < nodes.length; k++) {
    const n = nodes[k];
    ctx.beginPath();
    ctx.arc(ox + n.x * scale, oy + n.y * scale,
      Math.max(2.2, scale * 2.4), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChunks(ctx, view, ox, oy, scale) {
  ctx.strokeStyle = 'rgba(255,230,170,.38)';
  ctx.setLineDash([4, 4]);
  for (let k = 1; k * WH.size < WORLD_W; k++) {
    const x = k * WH.size;
    ctx.beginPath();
    ctx.moveTo(ox + x * scale, oy + view.y0 * scale);
    ctx.lineTo(ox + x * scale, oy + view.y1 * scale);
    ctx.stroke();
  }
  for (let k = 1; k * WH.size < WORLD_H; k++) {
    const y = k * WH.size;
    ctx.beginPath();
    ctx.moveTo(ox + view.x0 * scale, oy + y * scale);
    ctx.lineTo(ox + view.x1 * scale, oy + y * scale);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawPois(ctx, ox, oy, scale) {
  const p = plan.pois;
  const worship = p.worship;
  const labels = [
    ['Markt', p.market],
    [worship === 'cathedral' ? 'Kathedrale' :
      (worship === 'chapel' ? 'Kapelle' : 'Kirche'),
      worship ? p[worship] : null],
    ['Burg', p.castle]
  ];
  ctx.font = 'bold 14px Consolas, monospace';
  ctx.textAlign = 'center';
  for (let k = 0; k < labels.length; k++) {
    const name = labels[k][0], r = labels[k][1];
    if (!r) continue;
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    ctx.fillStyle = 'rgba(10,13,17,.8)';
    ctx.fillText(name, ox + cx * scale + 1, oy + cy * scale + 1);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(name, ox + cx * scale, oy + cy * scale);
  }
  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(255,233,176,.7)';
  ctx.lineWidth = 1;
  for (let k = 0; k < labels.length; k++) {
    const r = labels[k][1];
    if (!r) continue;
    ctx.strokeRect(ox + r.x0 * scale, oy + r.y0 * scale,
      r.w * scale, r.h * scale);
  }
}

function draw() {
  const canvas = $('map');
  if (!canvas || !plan) return;
  const ctx = canvas.getContext('2d');
  resizeCanvas(canvas);
  const bb = maskBBox();
  const view = {
    x0: Math.max(0, bb.x0 - 8), y0: Math.max(0, bb.y0 - 8),
    x1: Math.min(WORLD_W - 1, bb.x1 + 8),
    y1: Math.min(WORLD_H - 1, bb.y1 + 8)
  };
  const vw = view.x1 - view.x0 + 1, vh = view.y1 - view.y0 + 1;
  let scale = Math.min((canvas.width - 20) / vw, (canvas.height - 20) / vh);
  let ox, oy;
  if (WH.zoom > 0) {
    scale *= WH.zoom;
    ox = canvas.width / 2 - WH.cx * scale;
    oy = canvas.height / 2 - WH.cy * scale;
  } else {
    ox = (canvas.width - vw * scale) / 2 - view.x0 * scale;
    oy = (canvas.height - vh * scale) / 2 - view.y0 * scale;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const wx0 = Math.max(0, Math.floor(-ox / scale));
  const wy0 = Math.max(0, Math.floor(-oy / scale));
  const wx1 = Math.min(WORLD_W - 1, Math.ceil((canvas.width - ox) / scale));
  const wy1 = Math.min(WORLD_H - 1, Math.ceil((canvas.height - oy) / scale));
  for (let y = wy0; y <= wy1; y++) {
    for (let x = wx0; x <= wx1; x++) {
      const p = y * WORLD_W + x;
      const t = plan.tiles[p];
      let c = COLORS[t] || '#101216';
      if (t === K.ROAD && plan.roadClass[p] === K.ROAD_GASSE) {
        c = '#7c6f5a';
      }
      ctx.fillStyle = c;
      ctx.fillRect(ox + x * scale, oy + y * scale, scale + 0.4, scale + 0.4);
    }
  }
  for (let k = 0; k < plan.houses.length; k++) {
    const h = plan.houses[k];
    ctx.fillStyle = h.type === 'craft' ? CRAFT_COLOR :
      ROOF[h.color % ROOF.length];
    ctx.fillRect(ox + h.x0 * scale, oy + h.y0 * scale,
      h.w * scale, h.h * scale);
    ctx.strokeStyle = h.type === 'craft'
      ? 'rgba(225,235,255,.75)' : 'rgba(20,15,10,.35)';
    ctx.strokeRect(ox + h.x0 * scale, oy + h.y0 * scale,
      h.w * scale, h.h * scale);
    if (h.door) {
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(ox + h.door.x * scale, oy + h.door.y * scale,
        Math.max(1, scale), Math.max(1, scale));
    }
  }
  if (plan.pois.market && plan.pois.market.fountain) {
    const f = plan.pois.market.fountain;
    ctx.fillStyle = '#2d5c82';
    ctx.fillRect(ox + (f.x - f.r) * scale, oy + (f.y - f.r) * scale,
      (f.r * 2 + 1) * scale, (f.r * 2 + 1) * scale);
    ctx.strokeStyle = '#b9d8ea';
    ctx.strokeRect(ox + (f.x - f.r) * scale, oy + (f.y - f.r) * scale,
      (f.r * 2 + 1) * scale, (f.r * 2 + 1) * scale);
  }
  for (let k = 0; k < plan.gates.length; k++) {
    const g = plan.gates[k];
    ctx.fillStyle = '#6b4a2d';
    const r = Math.max(3, scale * 4);
    ctx.fillRect(ox + g.gx * scale - r / 2, oy + g.gy * scale - r / 2, r, r);
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(ox + g.gx * scale, oy + g.gy * scale,
      Math.max(2, scale * 2), 0, Math.PI * 2);
    ctx.fill();
  }
  if (WH.ports) drawPorts(ctx, portCache || [], ox, oy, scale);
  if ((WH.chunks || WH.ports) && plan.roads.mainNodes) {
    drawNodes(ctx, plan.roads.mainNodes, ox, oy, scale);
  }
  if (WH.blocks) {
    ctx.strokeStyle = 'rgba(127,224,192,.9)';
    ctx.lineWidth = 1;
    for (let k = 0; k < plan.blocks.length; k++) {
      const b = plan.blocks[k];
      ctx.strokeRect(ox + b.x0 * scale, oy + b.y0 * scale,
        b.w * scale, b.h * scale);
    }
  }
  if (WH.chunks) drawChunks(ctx, view, ox, oy, scale);
  if (WH.pois) drawPois(ctx, ox, oy, scale);
  updatePanels();
}

function updatePanels() {
  if (!plan) return;
  const m = plan.metrics || {};
  const ports = portCache || [];
  let main = 0;
  for (let k = 0; k < ports.length; k++) {
    if (ports[k].cls === 'main') main++;
  }
  const water = siteWater();
  const cfg = tierConfig(WH.tier);
  const lines = [
    'Seed ' + WH.seed + ' · Site #' + site.id + ' · ' +
      S.TIERS[site.tier].name + ' · ' + model.nations[site.nation].name,
    'Engine-Tier ' + tierName(WH.tier) + ' (' + WH.tier + ') · ' +
      plan.W + '×' + plan.H + ' m',
    'Hash: ' + plan.contentHash,
    'Build: ' + plan.buildMs.toFixed(0) + ' ms · Welt ' +
      worldMs.toFixed(0) + ' ms · Modell ' + modelMs.toFixed(0) + ' ms',
    'Häuser: ' + plan.houses.length + ' (Werkstätten ' +
      (plan.workshops ? plan.workshops.length : 0) + ')',
    'Blöcke: ' + plan.blocks.length + ' · Plots: ' + plan.plots.length,
    'Tore: ' + plan.gates.length + ' (Mauer ' +
      (m.wall ? 'ja' : 'nein') + ')',
    'Ports (' + WH.size + ' m): ' + ports.length + ' (main ' + main +
      ', gasse ' + (ports.length - main) + ')',
    'Straße: ' + (m.roadLen || 0) + ' m · bebaut ' +
      (m.builtPct || 0).toFixed(1) + ' %',
    'Site-Wasser: ' + water.kind + ' · river ' + water.river.toFixed(3) +
      ' · coast ' + water.coast.toFixed(3),
    'Engine-Plan: kein Wasser (Engine-Wasserlogik unverändert)'
  ];
  $('stats').textContent = lines.join('\n');
  const sw = $('siteWater');
  if (sw) {
    sw.textContent = 'Site-Wasser: ' + water.kind + ' (river ' +
      water.river.toFixed(2) + ' · coast ' + water.coast.toFixed(2) +
      ') · Engine ohne Wasser';
  }
  const hud = $('hud');
  if (hud) {
    hud.textContent = 'Seed ' + WH.seed + ' · ' + tierName(WH.tier) +
      ' · Site #' + site.id + '\n' +
      'Site-Wasser: ' + water.kind + ' · Chunk ' + WH.size + ' m\n' +
      (WH.zoom > 0 ? 'Zoom ' + WH.zoom + ' @ ' + WH.cx + '/' + WH.cy
        : 'Ansicht: ganze Stadt') + ' · Hash ' + plan.contentHash;
  }
}

function writeURL() {
  const u = new URLSearchParams();
  u.set('seed', String(WH.seed));
  u.set('tier', WH.tier);
  if (site) u.set('site', String(site.id));
  if (WH.size === 50) u.set('size', '50');
  if (WH.chunks) u.set('chunks', '1');
  if (WH.ports) u.set('ports', '1');
  if (WH.pois) u.set('pois', '1');
  if (WH.blocks) u.set('blocks', '1');
  if (SHOW_TESTS) u.set('selftest', '1');
  try { history.replaceState(null, '', location.pathname + '?' + u.toString()); }
  catch (e) {}
}

function setToggleLabel(id, label, on) {
  const el = $(id);
  if (el) el.textContent = label + (on ? ' an' : ' aus');
}

function updateToggleLabels() {
  setToggleLabel('chunkBtn', 'Chunk-Grenzen', WH.chunks);
  setToggleLabel('portBtn', 'Ports', WH.ports);
  setToggleLabel('poiBtn', 'POIs', WH.pois);
  setToggleLabel('blockBtn', 'Blockkanten', WH.blocks);
}

function renderPlan() {
  plan = E.generateSite({ tierKey: WH.tier }, site, WH.seed);
  portCache = portList();
  draw();
  writeURL();
  scheduleSelfTest();
}

function build() {
  const seed = parseSeed($('seed').value);
  WH.seed = seed;
  const t0 = performance.now();
  world = G.buildWorld(seed);
  const t1 = performance.now();
  model = S.build(world);
  const t2 = performance.now();
  worldMs = t1 - t0;
  modelMs = t2 - t1;
  if (!HAS_TIER_QUERY && initialSiteId != null) {
    const found = allSites().filter(function (v) {
      return String(v.id) === String(initialSiteId);
    })[0];
    if (found) WH.tier = S.TIERS[found.tier].key;
  }
  $('seed').value = String(seed);
  $('tier').value = WH.tier;
  populateSites(initialSiteId);
  initialSiteId = null;
  renderPlan();
}

function onTier() {
  const key = $('tier').value;
  WH.tier = TIER_KEYS.indexOf(key) >= 0 ? key : 'kleinstadt';
  populateSites(null);
  renderPlan();
}

function onSite() {
  const id = $('site').value;
  const found = sitesForTier().filter(function (s) {
    return String(s.id) === String(id);
  })[0];
  if (!found) return;
  site = found;
  if (WH.tier !== 'metropole') {
    const k = S.TIERS[site.tier].key;
    if (k !== WH.tier) {
      WH.tier = k;
      $('tier').value = k;
    }
  }
  renderPlan();
}

function onSize() {
  WH.size = $('size').value === '50' ? 50 : 100;
  portCache = portList();
  draw();
  writeURL();
}

function onToggle(id, key, label) {
  WH[key] = !WH[key];
  setToggleLabel(id, label, WH[key]);
  draw();
  writeURL();
}

function testSiteForTier(key) {
  if (key === 'metropole') return largestSite(allSites());
  const list = allSites().filter(function (s) {
    return S.TIERS[s.tier].key === key;
  });
  return list.length ? riverFirst(list) : largestSite(allSites());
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
    const cfg = tierConfig(key);
    const testSite = testSiteForTier(key);
    if (!testSite) {
      add('Engine ' + key + ' Site', false, 'kein Site');
      continue;
    }
    const a = E.generateSite({ tierKey: key }, testSite, WH.seed);
    const b = E.generateSite({ tierKey: key }, testSite, WH.seed);
    const m = a.metrics || {};
    add('Engine ' + key + ' Build/Häuser', !!a.contentHash &&
      a.houses.length > 0 && a.blocks.length > 0,
      a.houses.length + ' H / ' + a.blocks.length + ' B / ' + a.contentHash);
    const wallOk = cfg.wall ?
      (m.wall === true && a.gates.length === cfg.gateCount) :
      (m.wall === false && a.gates.length === 0);
    const marketOk = cfg.market ? !!a.pois.market : !a.pois.market;
    add('Engine ' + key + ' Mauer/Tore/Markt', wallOk && marketOk,
      'wall=' + m.wall + ', Tore=' + a.gates.length + ', Markt=' +
      !!a.pois.market);
    add('Engine ' + key + ' Hash', /^[0-9a-f]{8}$/.test(a.contentHash) &&
      a.contentHash === b.contentHash, a.contentHash + ' / ' + b.contentHash);
  }
  const again = E.generateSite({ tierKey: WH.tier }, site, WH.seed);
  add('Hash aktuell stabil', again.contentHash === plan.contentHash,
    plan.contentHash + ' / ' + again.contentHash);
  const water = siteWater();
  add('Site-Wasser aus S1a', water.river >= 0 && water.river <= 1 &&
    water.coast >= 0 && water.coast <= 1,
    water.kind + ' · r=' + water.river.toFixed(3) + ' c=' +
    water.coast.toFixed(3));
  return { ok: ok, lines: lines };
}

function chunkChecks() {
  const lines = [];
  if (!C || typeof C.selftest !== 'function') {
    return { ok: false, chunkOk: false,
      lines: ['FAIL Chunk-POC 50/50 CHUNK_CITY_OK · nicht geladen'] };
  }
  const savedSeed = C.state.seed;
  const savedWater = C.state.water;
  C.state.seed = 7;
  C.state.water = 'river';
  let ok = false;
  let err = null;
  try {
    ok = C.selftest();
  } catch (e) {
    err = e && e.message ? e.message : String(e);
  }
  C.state.seed = savedSeed;
  C.state.water = savedWater;
  const list = C.lastSelftest || [];
  let pass = 0;
  for (let k = 0; k < list.length; k++) if (list[k].ok) pass++;
  const chunkOk = ok && list.length === 50 && pass === 50;
  lines.push((chunkOk ? 'PASS ' : 'FAIL ') +
    'Chunk-POC 50/50 CHUNK_CITY_OK · ' + pass + '/' + list.length +
    (err ? ' · ' + err : ''));
  return { ok: chunkOk, chunkOk: chunkOk, lines: lines };
}

function runSelfTest() {
  if (!plan) return;
  const eng = engineChecks();
  const chunk = chunkChecks();
  const lines = eng.lines.concat(chunk.lines);
  const ok = eng.ok && chunk.ok;
  lines.push(ok ? 'S3B_CHUNKS_ENGINE_OK' : 'S3B_CHUNKS_ENGINE_FAILED');
  lines.push(chunk.chunkOk ? 'CHUNK_CITY_OK' : 'CHUNK_CITY_FAILED');
  window.S3B_CHUNKS_ENGINE_OK = ok;
  window.S3B_CHUNKS_ENGINE_SELFTEST = lines.join('\n');
  window.CHUNK_CITY_OK = chunk.chunkOk;
  const box = $('selftest');
  if (box) {
    box.textContent = lines.join('\n');
    box.className = SHOW_TESTS || !ok ? (ok ? 'ok' : 'bad') : '';
  }
  const badge = $('badge');
  if (badge) {
    badge.textContent = ok ? 'S3B_OK · CHUNK_CITY_OK' :
      'S3B_FAILED · CHUNK_CITY_' + (chunk.chunkOk ? 'OK' : 'FAILED');
    badge.className = ok ? 'ok' : 'bad';
  }
}

function scheduleSelfTest() {
  clearTimeout(testTimer);
  const badge = $('badge');
  if (badge) {
    badge.textContent = 'Selbsttest läuft …';
    badge.className = '';
  }
  testTimer = setTimeout(runSelfTest, 80);
}

function init() {
  if (q.has('seed')) WH.seed = parseSeed(q.get('seed'));
  $('seed').value = String(WH.seed);
  $('tier').value = WH.tier;
  $('size').value = String(WH.size);
  updateToggleLabels();
  $('rebuild').addEventListener('click', build);
  $('seed').addEventListener('change', build);
  $('tier').addEventListener('change', onTier);
  $('site').addEventListener('change', onSite);
  $('size').addEventListener('change', onSize);
  $('chunkBtn').addEventListener('click', function () {
    onToggle('chunkBtn', 'chunks', 'Chunk-Grenzen');
  });
  $('portBtn').addEventListener('click', function () {
    onToggle('portBtn', 'ports', 'Ports');
  });
  $('poiBtn').addEventListener('click', function () {
    onToggle('poiBtn', 'pois', 'POIs');
  });
  $('blockBtn').addEventListener('click', function () {
    onToggle('blockBtn', 'blocks', 'Blockkanten');
  });
  window.addEventListener('resize', draw);
  setTimeout(build, 10);
}

init();

})();
