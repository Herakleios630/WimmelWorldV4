(function () {
'use strict';

const E = window.SETTLEMENT_ENGINE;
const C = window.CITYPLAN_ENGINE;
const $ = function (id) { return document.getElementById(id); };
const canvas = $('plan');
const ctx = canvas.getContext('2d');
const q = new URLSearchParams(location.search);
const TIER_KEYS = E && E.tierConfigs && E.tierConfigs.KEYS ?
  E.tierConfigs.KEYS.slice() : ['kleinstadt'];
const ISO_Z = 1.6;

const state = {
  seed: q.get('seed') != null ? (parseInt(q.get('seed'), 10) || 7) : 7,
  tier: q.get('tier') || 'kleinstadt',
  siteId: q.get('site'),
  wall: q.get('wall') !== '0',
  roads: q.get('roads') !== '0',
  houses: q.get('houses') !== '0',
  gardens: q.get('gardens') !== '0',
  trees: q.get('trees') !== '0',
  labels: q.get('labels') !== '0',
  ref: q.get('ref') !== '0',
  view: q.get('view') === 'top' ? 'top' : 'iso',
  selftest: q.get('selftest') !== '0'
};

if (TIER_KEYS.indexOf(state.tier) < 0) state.tier = 'kleinstadt';

if (!E || !C) {
  const box = $('selftest');
  box.className = 'bad';
  box.textContent = 'ENGINE_MISSING';
  const status = $('status');
  if (status) { status.className = 'bad'; status.textContent = 'ENGINE_MISSING'; }
  return;
}

const T = E.constants;
const OUTSIDE = -1;
const COLORS = {};
COLORS[OUTSIDE] = '#263b24';
COLORS[T.GRASS] = '#3f6132';
COLORS[T.WATER] = '#2d5c82';
COLORS[T.ROAD] = '#8f8064';
COLORS[T.PLAZA] = '#b2a17c';
COLORS[T.HOUSE] = '#8a5a3a';
COLORS[T.GARDEN] = '#4f7a3f';
COLORS[T.WALL] = '#77736d';
COLORS[T.CHURCH] = '#6d6c78';
COLORS[T.CASTLE] = '#6f6a63';
COLORS[T.GREEN] = '#b2a17c';
COLORS[T.BRIDGE] = '#89663e';

const ROOF = ['#b96a3f', '#c47a45', '#a85f3a', '#d08a4e', '#8a5a3a',
  '#7a6a68', '#9a4a3a'];

let data = null;
let site = null;
let plan = null;
let isoScale = { s: 1, cx: 0, cy: 0 };

function resize() {
  const w = canvas.clientWidth || 900;
  const h = canvas.clientHeight || 800;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function fit() {
  const s = Math.min((canvas.width - 16) / plan.W,
    (canvas.height - 16) / plan.H);
  return { s: s, ox: (canvas.width - plan.W * s) / 2,
    oy: (canvas.height - plan.H * s) / 2 };
}

function isoP(x, y, z, s, cx, cy) {
  return [cx + (x - y) * s,
    cy + ((x + y) - plan.H) * s * 0.5 - z * s * ISO_Z];
}

function isoPoly(pts, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function visibleTile(v) {
  if (v === T.GRASS) return false;
  if (v === T.WALL && (!state.wall || !plan.kpis.wall)) return false;
  if ((v === T.ROAD || v === T.BRIDGE) && !state.roads) return false;
  if (v === T.HOUSE && !state.houses) return false;
  if ((v === T.GARDEN || v === T.GREEN) && !state.gardens) return false;
  return true;
}

function facadePoint(h) {
  const d = h.door || { x: h.x, y: h.y };
  return {
    x: Math.max(h.x, Math.min(h.x + h.w - 1, d.x)),
    y: Math.max(h.y, Math.min(h.y + h.h - 1, d.y))
  };
}

function drawTopTiles(s, ox, oy) {
  const W = plan.W, H = plan.H, tiles = plan.tiles;
  ctx.fillStyle = COLORS[OUTSIDE];
  ctx.fillRect(ox, oy, W * s, H * s);
  const cell = plan.cell || 10;
  const cols = Math.ceil(W / cell);
  if (plan.mask) {
    ctx.fillStyle = COLORS[T.GRASS];
    for (let j = 0; j * cell < H; j++) {
      for (let i = 0; i * cell < W; i++) {
        if (!plan.mask[j * cols + i]) continue;
        ctx.fillRect(ox + i * cell * s, oy + j * cell * s,
          cell * s + 0.3, cell * s + 0.3);
      }
    }
  } else {
    ctx.fillStyle = COLORS[T.GRASS];
    ctx.fillRect(ox, oy, W * s, H * s);
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = tiles[y * W + x];
      if (!visibleTile(v)) continue;
      ctx.fillStyle = COLORS[v] || '#101216';
      ctx.fillRect(ox + x * s, oy + y * s, s + 0.25, s + 0.25);
    }
  }
}

function drawTopHouses(s, ox, oy) {
  if (!state.houses) return;
  ctx.strokeStyle = 'rgba(24,38,22,.30)';
  ctx.lineWidth = 1;
  for (let i = 0; i < plan.plots.length; i++) {
    const p = plan.plots[i];
    ctx.strokeRect(ox + p.x0 * s, oy + p.y0 * s, p.w * s, p.h * s);
  }
  for (let i = 0; i < plan.houses.length; i++) {
    const h = plan.houses[i];
    const px = ox + h.x * s, py = oy + h.y * s;
    ctx.fillStyle = ROOF[h.color % ROOF.length];
    ctx.fillRect(px, py, h.w * s, h.h * s);
    ctx.strokeStyle = 'rgba(40,20,12,.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, h.w * s - 1, h.h * s - 1);
    const d = facadePoint(h);
    const bs = Math.max(1, s * 0.8);
    ctx.fillStyle = '#e3b45e';
    ctx.fillRect(ox + d.x * s + s * 0.5 - bs * 0.5,
      oy + d.y * s + s * 0.5 - bs * 0.5, bs, bs);
  }
}

function drawTopPois(s, ox, oy) {
  const poi = plan.pois;
  if (poi.castle && poi.castle.keep) {
    const k = poi.castle.keep;
    ctx.fillStyle = '#8d8476';
    ctx.fillRect(ox + k.x * s, oy + k.y * s, k.w * s, k.h * s);
    ctx.strokeStyle = '#4e4a43';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + k.x * s, oy + k.y * s, k.w * s, k.h * s);
  }
  if (poi.worship && poi.worship.building) {
    const b = poi.worship.building;
    const roof = poi.worship.type === 'cathedral' ? '#56627a' :
      (poi.worship.type === 'chapel' ? '#7b746a' : '#657489');
    ctx.fillStyle = roof;
    ctx.fillRect(ox + b.x * s, oy + b.y * s, b.w * s, b.h * s);
    ctx.strokeStyle = 'rgba(30,34,44,.6)';
    ctx.strokeRect(ox + b.x * s, oy + b.y * s, b.w * s, b.h * s);
  }
  if (poi.market && poi.market.fountain) {
    const f = poi.market.fountain;
    ctx.fillStyle = '#3c6d8c';
    ctx.beginPath();
    ctx.arc(ox + f.x * s, oy + f.y * s, Math.max(1, f.r * s), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTopWalls(s, ox, oy) {
  if (!state.wall || !plan.kpis.wall) return;
  for (let i = 0; i < plan.towers.length; i++) {
    const t = plan.towers[i];
    ctx.fillStyle = '#8f8a80';
    ctx.beginPath();
    ctx.arc(ox + t.x * s, oy + t.y * s, s * (t.r + 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < plan.gates.length; i++) {
    const g = plan.gates[i];
    const ang = Math.atan2(g.tangent[1], g.tangent[0]);
    ctx.save();
    ctx.translate(ox + g.x * s, oy + g.y * s);
    ctx.rotate(ang);
    ctx.fillStyle = '#8f8a80';
    ctx.fillRect(-s * 4.2, -s * 2.2, s * 8.4, s * 4.4);
    ctx.fillStyle = '#d7b27a';
    ctx.fillRect(-s * 1.5, -s * 2.9, s * 3.0, s * 5.8);
    ctx.fillStyle = '#77736d';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * s * 3.5, 0, s * 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawTopTrees(s, ox, oy) {
  if (!state.trees) return;
  for (let i = 0; i < plan.trees.length; i++) {
    const t = plan.trees[i];
    ctx.fillStyle = '#2f6b2e';
    ctx.beginPath();
    ctx.arc(ox + (t.x + 0.5) * s, oy + (t.y + 0.5) * s,
      Math.max(1, s * 0.9), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTopLabels(s, ox, oy) {
  if (!state.labels) return;
  ctx.save();
  ctx.font = Math.max(9, s * 2.1) + 'px Consolas, monospace';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(10,10,10,.85)';
  ctx.fillStyle = '#f0e2c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (let i = 0; i < plan.labels.length; i++) {
    const l = plan.labels[i];
    ctx.strokeText(l.text, ox + l.x * s, oy + l.y * s);
    ctx.fillText(l.text, ox + l.x * s, oy + l.y * s);
  }
  ctx.restore();
}

function drawTop() {
  resize();
  const f = fit();
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawTopTiles(f.s, f.ox, f.oy);
  drawTopHouses(f.s, f.ox, f.oy);
  drawTopPois(f.s, f.ox, f.oy);
  drawTopWalls(f.s, f.ox, f.oy);
  drawTopTrees(f.s, f.ox, f.oy);
  drawTopLabels(f.s, f.ox, f.oy);
}

function isoBox(x, y, w, d, z0, z1, top, side) {
  const s = isoScale.s, cx = isoScale.cx, cy = isoScale.cy;
  const A0 = isoP(x, y, z0, s, cx, cy);
  const B0 = isoP(x + w, y, z0, s, cx, cy);
  const C0 = isoP(x + w, y + d, z0, s, cx, cy);
  const D0 = isoP(x, y + d, z0, s, cx, cy);
  const A1 = isoP(x, y, z1, s, cx, cy);
  const B1 = isoP(x + w, y, z1, s, cx, cy);
  const C1 = isoP(x + w, y + d, z1, s, cx, cy);
  const D1 = isoP(x, y + d, z1, s, cx, cy);
  isoPoly([D0, C0, C1, D1], side);
  isoPoly([B0, C0, C1, B1], side);
  isoPoly([A1, B1, C1, D1], top);
}

function extrudeRect(r, h, top, side) {
  const poly = [[r.x, r.y], [r.x + r.w, r.y],
    [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  const lo = poly.map(function (p) {
    return isoP(p[0], p[1], 0, isoScale.s, isoScale.cx, isoScale.cy);
  });
  const hi = poly.map(function (p) {
    return isoP(p[0], p[1], h, isoScale.s, isoScale.cx, isoScale.cy);
  });
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    isoPoly([lo[i], lo[j], hi[j], hi[i]], side);
  }
  isoPoly(hi, top, 'rgba(20,20,20,.35)');
}

function drawHouseIso(h) {
  const s = isoScale.s, cx = isoScale.cx, cy = isoScale.cy;
  const x = h.x, y = h.y, w = h.w, d = h.h;
  const A0 = isoP(x, y, 0, s, cx, cy);
  const B0 = isoP(x + w, y, 0, s, cx, cy);
  const C0 = isoP(x + w, y + d, 0, s, cx, cy);
  const D0 = isoP(x, y + d, 0, s, cx, cy);
  const A1 = isoP(x, y, 4.2, s, cx, cy);
  const B1 = isoP(x + w, y, 4.2, s, cx, cy);
  const C1 = isoP(x + w, y + d, 4.2, s, cx, cy);
  const D1 = isoP(x, y + d, 4.2, s, cx, cy);
  const roof = ROOF[h.color % ROOF.length];
  isoPoly([D0, C0, C1, D1], '#c9b89a');
  isoPoly([B0, C0, C1, B1], '#b9a98c');
  if (w >= d) {
    const R0 = isoP(x, y + d / 2, 5.6, s, cx, cy);
    const R1 = isoP(x + w, y + d / 2, 5.6, s, cx, cy);
    isoPoly([D1, C1, R1, R0], roof);
    isoPoly([A1, B1, R1, R0], roof);
  } else {
    const R0 = isoP(x + w / 2, y, 5.6, s, cx, cy);
    const R1 = isoP(x + w / 2, y + d, 5.6, s, cx, cy);
    isoPoly([A1, D1, R1, R0], roof);
    isoPoly([B1, C1, R1, R0], roof);
  }
}

function drawIsoGround() {
  const s = isoScale.s, cx = isoScale.cx, cy = isoScale.cy;
  const W = plan.W, H = plan.H;
  isoPoly([
    isoP(0, 0, 0, s, cx, cy), isoP(W, 0, 0, s, cx, cy),
    isoP(W, H, 0, s, cx, cy), isoP(0, H, 0, s, cx, cy)
  ], COLORS[OUTSIDE]);
  const cell = plan.cell || 10;
  const cols = Math.ceil(W / cell);
  if (plan.mask) {
    for (let j = 0; j * cell < H; j++) {
      for (let i = 0; i * cell < W; i++) {
        if (!plan.mask[j * cols + i]) continue;
        const x0 = i * cell, y0 = j * cell;
        isoPoly([
          isoP(x0, y0, 0, s, cx, cy),
          isoP(x0 + cell, y0, 0, s, cx, cy),
          isoP(x0 + cell, y0 + cell, 0, s, cx, cy),
          isoP(x0, y0 + cell, 0, s, cx, cy)
        ], COLORS[T.GRASS]);
      }
    }
  } else {
    isoPoly([
      isoP(0, 0, 0, s, cx, cy), isoP(W, 0, 0, s, cx, cy),
      isoP(W, H, 0, s, cx, cy), isoP(0, H, 0, s, cx, cy)
    ], COLORS[T.GRASS]);
  }
  const tiles = plan.tiles;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = tiles[y * W + x];
      if (!visibleTile(v)) continue;
      const a = isoP(x, y, 0, s, cx, cy);
      const b = isoP(x + 1, y, 0, s, cx, cy);
      const c = isoP(x + 1, y + 1, 0, s, cx, cy);
      const d = isoP(x, y + 1, 0, s, cx, cy);
      isoPoly([a, b, c, d], COLORS[v] || '#101216');
    }
  }
}

function isoObjects() {
  const s = isoScale.s, cx = isoScale.cx, cy = isoScale.cy;
  const objs = [];
  if (state.wall && plan.kpis.wall) {
    for (let y = 0; y < plan.H; y++) {
      for (let x = 0; x < plan.W; x++) {
        if (plan.tiles[y * plan.W + x] !== T.WALL) continue;
        const xx = x, yy = y;
        objs.push({ d: xx + yy, fn: function () {
          isoBox(xx, yy, 1, 1, 0, 5.2, '#8b867c', '#625f59');
        } });
      }
    }
    for (let i = 0; i < plan.towers.length; i++) {
      const t = plan.towers[i];
      objs.push({ d: t.x + t.y + 0.01, fn: function () {
        isoBox(t.x - t.r, t.y - t.r, t.r * 2, t.r * 2, 0, 7.0,
          '#9b9488', '#6c6760');
      } });
    }
    for (let i = 0; i < plan.gates.length; i++) {
      const g = plan.gates[i];
      const tx = g.tangent[0] * 3.4, ty = g.tangent[1] * 3.4;
      for (const side of [-1, 1]) {
        const gx = g.x + tx * side - 1.2;
        const gy = g.y + ty * side - 1.2;
        objs.push({ d: gx + gy + 0.02, fn: function () {
          isoBox(gx, gy, 2.4, 2.4, 0, 7.2, '#9b9488', '#6c6760');
        } });
      }
    }
  }
  if (state.houses) {
    for (let i = 0; i < plan.houses.length; i++) {
      const h = plan.houses[i];
      objs.push({ d: h.x + h.w / 2 + h.y + h.h / 2 + 0.1,
        fn: function () { drawHouseIso(h); } });
    }
  }
  const poi = plan.pois;
  if (poi.castle) {
    objs.push({ d: poi.castle.rect.x + poi.castle.rect.w / 2 +
      poi.castle.rect.y + poi.castle.rect.h / 2, fn: function () {
      extrudeRect(poi.castle.rect, 5.2, '#8d8476', '#625f59');
      if (poi.castle.keep) {
        extrudeRect(poi.castle.keep, 8.0, '#9b9488', '#6c6760');
      }
    } });
  }
  if (poi.worship && poi.worship.building) {
    const b = poi.worship.building;
    const h = poi.worship.type === 'cathedral' ? 9.5 : 7.0;
    objs.push({ d: b.x + b.w / 2 + b.y + b.h / 2, fn: function () {
      extrudeRect(b, h, '#56627a', '#3f4a5d');
    } });
  }
  if (poi.market && poi.market.fountain) {
    const f = poi.market.fountain;
    objs.push({ d: f.x + f.y + 0.05, fn: function () {
      const p = isoP(f.x, f.y, 0.3, s, cx, cy);
      ctx.fillStyle = '#3c6d8c';
      ctx.beginPath();
      ctx.arc(p[0], p[1], Math.max(1, f.r * s), 0, Math.PI * 2);
      ctx.fill();
    } });
  }
  if (state.trees) {
    for (let i = 0; i < plan.trees.length; i++) {
      const t = plan.trees[i];
      objs.push({ d: t.x + t.y + 0.2, fn: function () {
        const a = isoP(t.x + 0.5, t.y + 0.5, 0, s, cx, cy);
        const b = isoP(t.x + 0.5, t.y + 0.5, 3.2, s, cx, cy);
        ctx.strokeStyle = '#5a3a20';
        ctx.lineWidth = Math.max(1, s * 0.2);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        ctx.fillStyle = '#2f6b2e';
        ctx.beginPath();
        ctx.arc(b[0], b[1], Math.max(2, s * 0.9), 0, Math.PI * 2);
        ctx.fill();
      } });
    }
  }
  objs.sort(function (a, b) { return a.d - b.d; });
  return objs;
}

function drawIso() {
  resize();
  const s = Math.min((canvas.width - 40) / (plan.W * 2.0),
    (canvas.height - 100) / (plan.H * 0.62));
  isoScale = { s: s, cx: canvas.width * 0.5, cy: canvas.height * 0.5 };
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawIsoGround();
  const objs = isoObjects();
  for (let i = 0; i < objs.length; i++) objs[i].fn();
  if (state.labels) {
    ctx.save();
    ctx.font = Math.max(9, s * 2.1) + 'px Consolas, monospace';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10,10,10,.85)';
    ctx.fillStyle = '#f0e2c4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let i = 0; i < plan.labels.length; i++) {
      const l = plan.labels[i];
      const p = isoP(l.x, l.y, l.z, s, isoScale.cx, isoScale.cy);
      ctx.strokeText(l.text, p[0], p[1]);
      ctx.fillText(l.text, p[0], p[1]);
    }
    ctx.restore();
  }
}

function updatePanels() {
  const k = plan.kpis;
  const siteText = plan.site ?
    'Site #' + plan.site.id + ' · ' + plan.site.pop + ' EW' : 'ohne Site';
  $('hud').textContent =
    'Engine ' + plan.tierName + ' · ' + siteText + '\n' +
    'Häuser ' + k.houses + ' · Plots ' + k.plots +
    ' · Bäume ' + k.trees + '\n' +
    'Mauer ' + (k.wall ? 'ja · ' + k.gates + ' Tore' : 'nein') + '\n' +
    'Hash ' + k.hash + ' · ' + k.buildMs.toFixed(1) + ' ms';
  $('legend').textContent =
    'Engine-Plan · Tiles/Houses/Plots\n' +
    (plan.pois.market ? 'Markt ' : '') +
    (plan.pois.green ? 'Dorfplatz ' : '') +
    (plan.pois.worship ? plan.pois.worship.name + ' ' : '') +
    (plan.pois.castle ? 'Burg ' : '') + '\n' +
    'Mauer · Tor · Straße · Garten · Baum';
  $('kpis').textContent =
    plan.tierName + ' (' + plan.tierKey + ')\n' +
    'Häuser: ' + k.houses + ' · Plots: ' + k.plots + '\n' +
    'Blöcke: ' + k.blocks + ' · Bäume: ' + k.trees + '\n' +
    'Mauer: ' + (k.wall ? 'ja' : 'nein') + ' · Tore: ' + k.gates + '\n' +
    'Dichte: ' + k.builtPct.toFixed(1) + ' %\n' +
    'Build: ' + k.buildMs.toFixed(1) + ' ms\n' +
    'Hash: ' + k.hash;
}

function draw() {
  if (!plan) return;
  if (state.view === 'top') drawTop(); else drawIso();
  updatePanels();
}

function check(list, name, ok, detail) {
  list.push({ name: name, ok: !!ok, detail: detail });
}

function sameRect(r, e) {
  if (!r && !e) return true;
  if (!r || !e) return false;
  return r.x === e.x0 && r.y === e.y0 &&
    r.w === (e.x1 - e.x0 + 1) && r.h === (e.y1 - e.y0 + 1);
}

function tileAt(p, x, y) {
  return p.tiles[y * p.W + x];
}

function canvasCheck() {
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0, sum = 0, sum2 = 0, alpha = 0;
  for (let i = 0; i < d.length; i += 4 * 97) {
    const v = d[i] + d[i + 1] + d[i + 2];
    sum += v;
    sum2 += v * v;
    if (d[i + 3] > 0) alpha++;
    n++;
  }
  const mean = sum / n;
  const variance = sum2 / n - mean * mean;
  return variance > 400 && alpha > n * 0.9;
}

function runTests() {
  const out = [];
  const cfg = C.tierConfig(state.tier);
  const rawA = E.generateSite({ tierKey: state.tier }, site, state.seed);
  const rawB = E.generateSite({ tierKey: state.tier }, site, state.seed);
  const a = C.adapt(rawA, site, data);
  const b = C.adapt(rawB, site, data);
  const worshipWant = cfg.pois.cathedral > 0 ? 'cathedral' :
    (cfg.pois.church > 0 ? 'church' :
      (cfg.pois.chapel > 0 ? 'chapel' : null));
  const m = a.metrics;
  check(out, 'Engine-Build', a.kpis.houses > 0 && a.kpis.blocks > 0,
    a.kpis.houses + ' Häuser · ' + a.kpis.blocks + ' Blöcke');
  check(out, 'POI Markt', (!!a.pois.market) === !!cfg.market,
    cfg.market ? 'ja' : 'nein');
  check(out, 'POI Kult', a.pois.worship ?
    a.pois.worship.type === worshipWant : worshipWant === null,
    worshipWant || 'keiner');
  check(out, 'POI Burg', (!!a.pois.castle) === (!!rawA.pois.castle),
    a.pois.castle ? 'ja' : 'nein');
  check(out, 'POI-Identität',
    sameRect(a.pois.market, rawA.pois.market) &&
    (!a.pois.worship ||
      sameRect(a.pois.worship.rect, rawA.pois[worshipWant])) &&
    sameRect(a.pois.castle ? a.pois.castle.rect : null, rawA.pois.castle),
    a.pois.worship ? a.pois.worship.name : 'ohne Kult');
  check(out, 'Mauer/Tore',
    m.wall === cfg.wall && a.gates.length === (cfg.wall ? cfg.gateCount : 0) &&
    (cfg.wall ? a.kpis.wallTiles > 0 : a.kpis.wallTiles === 0),
    (m.wall ? 'Mauer' : 'offen') + ' · ' + a.gates.length + ' Tore · ' +
    a.kpis.wallTiles + ' Wandtiles');
  const mid = function (r) {
    return { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) };
  };
  const mk = a.pois.market ? mid(a.pois.market) : null;
  const wb = a.pois.worship && a.pois.worship.building ?
    mid(a.pois.worship.building) : null;
  const ck = a.pois.castle && a.pois.castle.keep ?
    mid(a.pois.castle.keep) : null;
  check(out, 'POI im Plan',
    (!mk || tileAt(a, mk.x, mk.y) === T.PLAZA) &&
    (!wb || tileAt(a, wb.x, wb.y) === T.CHURCH) &&
    (!ck || tileAt(a, ck.x, ck.y) === T.CASTLE),
    'Markt · Kult · Keep');
  check(out, 'Determinismus', a.hash === b.hash && a.hash === rawA.contentHash,
    a.hash);
  const cvOk = canvasCheck();
  check(out, 'Canvas sichtbar', cvOk, canvas.width + '×' + canvas.height);
  const ok = out.every(function (o) { return o.ok; });
  const box = $('selftest');
  box.className = ok ? 'ok' : 'bad';
  box.textContent = out.map(function (o) {
    return (o.ok ? 'PASS ' : 'FAIL ') + o.name +
      (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : '');
  }).join('\n') + '\nCITYPLAN_ENGINE_' + (ok ? 'OK' : 'FAILED');
  const status = $('status');
  if (status) {
    status.className = ok ? 'ok' : 'bad';
    status.textContent = ok ? 'CITYPLAN_ENGINE_OK' : 'CITYPLAN_ENGINE_FAILED';
  }
  window.CITYPLAN_ENGINE_OK = ok;
  window.CITYPLAN_SELFTEST = out;
  return ok;
}

function syncButtons() {
  const map = [['wallBtn', 'wall', 'Mauer'], ['roadBtn', 'roads', 'Straßen'],
    ['houseBtn', 'houses', 'Häuser'], ['gardenBtn', 'gardens', 'Gärten'],
    ['treeBtn', 'trees', 'Bäume'], ['labelBtn', 'labels', 'Labels']];
  for (const item of map) {
    $(item[0]).textContent = item[2] + (state[item[1]] ? ' an' : ' aus');
  }
}

function refreshSites(prefer) {
  const list = C.sitesForTier(data, state.tier);
  const sel = $('site');
  sel.innerHTML = '';
  for (let i = 0; i < list.length; i++) {
    const opt = document.createElement('option');
    opt.value = String(list[i].id);
    opt.textContent = C.siteLabel(list[i], data);
    sel.appendChild(opt);
  }
  let chosen = null;
  if (prefer != null) {
    for (let i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(prefer)) { chosen = list[i]; break; }
    }
  }
  if (!chosen) chosen = C.defaultSite(list);
  site = chosen;
  state.siteId = site ? String(site.id) : null;
  sel.value = state.siteId || '';
}

function rebuildPlan() {
  plan = C.buildPlan(state.seed, state.tier, site, data);
}

function updateQuery() {
  const u = new URLSearchParams();
  u.set('seed', String(state.seed));
  u.set('tier', state.tier);
  if (state.siteId != null) u.set('site', state.siteId);
  if (state.view === 'top') u.set('view', 'top');
  try {
    history.replaceState(null, '', location.pathname + '?' + u.toString());
  } catch (err) {}
}

function refresh() {
  rebuildPlan();
  draw();
  updateQuery();
  if (state.selftest) runTests();
}

function onSeed() {
  state.seed = parseInt($('seed').value, 10) || 7;
  data = C.buildModel(state.seed);
  refreshSites(state.siteId);
  refresh();
}

function onTier() {
  state.tier = $('tier').value;
  if (TIER_KEYS.indexOf(state.tier) < 0) state.tier = 'kleinstadt';
  refreshSites(null);
  refresh();
}

function onSite() {
  state.siteId = $('site').value;
  const list = C.sitesForTier(data, state.tier);
  site = null;
  for (let i = 0; i < list.length; i++) {
    if (String(list[i].id) === state.siteId) { site = list[i]; break; }
  }
  refresh();
}

function init() {
  $('seed').value = String(state.seed);
  const tierSel = $('tier');
  for (let i = 0; i < TIER_KEYS.length; i++) {
    const cfg = C.tierConfig(TIER_KEYS[i]);
    const opt = document.createElement('option');
    opt.value = TIER_KEYS[i];
    opt.textContent = cfg ? cfg.name : TIER_KEYS[i];
    tierSel.appendChild(opt);
  }
  tierSel.value = state.tier;
  data = C.buildModel(state.seed);
  refreshSites(state.siteId);
  syncButtons();
  rebuildPlan();
  draw();
  if (state.selftest) runTests();
  $('rebuild').addEventListener('click', onSeed);
  tierSel.addEventListener('change', onTier);
  $('site').addEventListener('change', onSite);
  $('isoBtn').addEventListener('click', function () {
    state.view = 'iso'; draw(); updateQuery();
  });
  $('topBtn').addEventListener('click', function () {
    state.view = 'top'; draw(); updateQuery();
  });
  const toggles = [['wallBtn', 'wall'], ['roadBtn', 'roads'],
    ['houseBtn', 'houses'], ['gardenBtn', 'gardens'],
    ['treeBtn', 'trees'], ['labelBtn', 'labels']];
  for (const item of toggles) {
    $(item[0]).addEventListener('click', function () {
      state[item[1]] = !state[item[1]];
      syncButtons();
      draw();
    });
  }
  $('jsonBtn').addEventListener('click', function () {
    const payload = {
      seed: plan.seed, tierKey: plan.tierKey, tierName: plan.tierName,
      site: plan.site, hash: plan.hash, W: plan.W, H: plan.H,
      pois: {
        market: plan.pois.market, green: plan.pois.green,
        worship: plan.pois.worship, castle: plan.pois.castle
      },
      gates: plan.gates, houses: plan.houses, plots: plan.plots,
      blocks: plan.blocks, roads: plan.roads.axes,
      ports: plan.ports, metrics: plan.metrics, kpis: plan.kpis
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)],
      { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cityplan_' + state.seed + '_' + state.tier + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  const refimg = $('refimg');
  $('ref1').addEventListener('click', function () { refimg.src = 'ref/image1.jpg'; });
  $('ref2').addEventListener('click', function () { refimg.src = 'ref/image2.jpg'; });
  $('refToggle').addEventListener('click', function () {
    const pane = $('refpane');
    const on = pane.style.display !== 'none';
    pane.style.display = on ? 'none' : 'flex';
    $('refToggle').textContent = on ? 'Ref an' : 'Ref aus';
  });
  window.addEventListener('resize', draw);
}

init();

})();
