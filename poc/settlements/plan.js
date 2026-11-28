(function (root) {
'use strict';

const S = root.WORLD_SETTLEMENTS;
const OUT = 0, GRASS = 1, WATER = 2, WALL = 3, ROAD = 4, PLAZA = 5,
  HOUSE = 6, GARDEN = 7, GREEN = 8, FARM = 9, FIELD = 10, ORCHARD = 11,
  CRAFT = 12, BARN = 13, STABLE = 14, STONE = 15, GRANARY = 16,
  PATH = 17;
const NATION_NAMES = ['Aurelmark', 'Kronwald', 'Seehain'];
const DIMS = {
  weiler: { w: 64, h: 56 },
  dorf: { w: 88, h: 72 },
  kirchdorf: { w: 96, h: 76 },
  kleinstadt: { w: 144, h: 116 },
  mittelstadt: { w: 176, h: 140 }
};
const CROPS = ['Weizen', 'Gerste', 'Roggen', 'Gemüse', 'Wiese', 'Obstgarten'];
const HOUSEHOLD_CAPACITY = 6;
const BUILT_MIN = 0.40;
const BUILT_MAX = 0.50;
const CRAFT_TYPES = [
  { key: 'smithy', name: 'Schmiede', prop: 'Amboss' },
  { key: 'bakery', name: 'Bäckerei', prop: 'Backofen' },
  { key: 'weaving', name: 'Weberei', prop: 'Webstuhl' },
  { key: 'brewery', name: 'Brauerei', prop: 'Fass' }
];
const TOWNHOUSE_SLOTS = ['eastChurch', 'northGreen', 'southChurch',
  'southGreen', 'eastGreen'];

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function hash2(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) +
    Math.imul(seed, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function mulberry32(a) {
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = list[i];
    list[i] = list[j];
    list[j] = t;
  }
  return list;
}

function planDimsFor(site) {
  const key = S.TIERS[site.tier].key;
  if (S.siteDims) return S.siteDims(site.pop, site.tier);
  return DIMS[key];
}

function housesTargetFor(site) {
  return S.householdsFor ? S.householdsFor(site.pop) :
    Math.ceil(site.pop / HOUSEHOLD_CAPACITY);
}

function laneGrid(plan, rng, rect, spacing, width) {
  let made = 0;
  function carves(x0, y0, x1, y1, horiz) {
    let start = -1;
    if (horiz) {
      for (let x = x0; x <= x1; x++) {
        const ok = x < x1 && tileAt(plan, x, y0) === GRASS &&
          !plan.occ[y0 * plan.W + x];
        if (ok && start < 0) start = x;
        if (!ok && start >= 0) {
          carvePathRect(plan, start, y0, x - start, width);
          plan.roads.push({ id: plan.roads.length, kind: 'lane',
            x1: start, y1: y0, x2: x - 1, y2: y0, width: width });
          if (x - start >= 4) made++;
          start = -1;
        }
      }
    } else {
      for (let y = y0; y <= y1; y++) {
        const ok = y < y1 && tileAt(plan, x0, y) === GRASS &&
          !plan.occ[y * plan.W + x0];
        if (ok && start < 0) start = y;
        if (!ok && start >= 0) {
          carvePathRect(plan, x0, start, width, y - start);
          plan.roads.push({ id: plan.roads.length, kind: 'lane',
            x1: x0, y1: start, x2: x0, y2: y - 1, width: width });
          if (y - start >= 4) made++;
          start = -1;
        }
      }
    }
  }
  for (let y = rect.y0 + spacing; y < rect.y1 - 2; y += spacing) {
    carves(rect.x0, y, rect.x1, y, true);
  }
  for (let x = rect.x0 + spacing; x < rect.x1 - 2; x += spacing) {
    carves(x, rect.y0, x, rect.y1, false);
  }
  plan.gridLanes = (plan.gridLanes || 0) + made;
  return made;
}

function densityStats(plan, rect) {
  const x0 = Math.max(0, rect.x0), y0 = Math.max(0, rect.y0);
  const x1 = Math.min(plan.W, rect.x1), y1 = Math.min(plan.H, rect.y1);
  let area = 0, built = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      area++;
      const t = tileAt(plan, x, y);
      if (t === ROAD || t === PLAZA || t === GREEN || t === HOUSE ||
          t === GARDEN || t === CRAFT || t === BARN || t === STABLE ||
          t === GRANARY || t === PATH || t === WALL) {
        built++;
      }
    }
  }
  plan.innerArea = area;
  plan.builtArea = built;
  plan.builtRatio = area ? built / area : 0;
  return plan.builtRatio;
}

function villageCoreRect(plan) {
  const share = plan.tierKey === 'kirchdorf' ? 0.12 : 0.12;
  const inset = Math.max(12, Math.round(Math.min(plan.W, plan.H) * share));
  return { x0: inset, y0: inset, x1: plan.W - inset,
    y1: plan.usableH - inset, w: plan.W - inset * 2,
    h: plan.usableH - inset * 2 };
}

function rectOutside(rect, outer) {
  return rect.x + rect.w <= outer.x0 || rect.x >= outer.x1 ||
    rect.y + rect.h <= outer.y0 || rect.y >= outer.y1;
}

function ensureDensityMin(plan, rng, rect, min) {
  let stats = densityStats(plan, rect);
  let made = 0;
  let guard = 0;
  while (stats < min && guard++ < 16) {
    let added = false;
    for (let size = 10; size >= 4 && !added; size -= 2) {
      const tries = 30;
      for (let t = 0; t < tries && !added; t++) {
        const x = rect.x0 + 2 + Math.floor(rng() *
          Math.max(1, rect.x1 - rect.x0 - size - 4));
        const y = rect.y0 + 2 + Math.floor(rng() *
          Math.max(1, rect.y1 - rect.y0 - size - 4));
        if (!freeRect(plan, x, y, size, size)) continue;
        markRect(plan, x, y, size, size, GARDEN);
        added = true;
        made++;
      }
    }
    if (!added) break;
    stats = densityStats(plan, rect);
  }
  plan.densityFill = made;
  return stats;
}

function applyCapacity(plan, site, houses, rect) {
  plan.householdCapacity = HOUSEHOLD_CAPACITY;
  plan.capacityTarget = housesTargetFor(site);
  plan.houses = houses;
  plan.capacity = houses * HOUSEHOLD_CAPACITY;
  plan.density = densityStats(plan, rect);
}

function tileAt(plan, x, y) {
  if (x < 0 || y < 0 || x >= plan.W || y >= plan.H) return -1;
  return plan.tiles[y * plan.W + x];
}

function setTile(plan, x, y, value) {
  if (x < 0 || y < 0 || x >= plan.W || y >= plan.H) return;
  plan.tiles[y * plan.W + x] = value;
}

function fillRect(plan, x, y, w, h, value) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setTile(plan, xx, yy, value);
  }
}

function freeRect(plan, x, y, w, h) {
  if (x < 1 || y < 1 || x + w > plan.usableW - 1 ||
      y + h > plan.usableH - 1) return false;
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (tileAt(plan, xx, yy) !== GRASS) return false;
      if (plan.occ[yy * plan.W + xx]) return false;
    }
  }
  return true;
}

function freeRectEdge(plan, x, y, w, h) {
  if (x < 1 || y < 1 || x + w > plan.usableW ||
      y + h > plan.usableH) return false;
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (tileAt(plan, xx, yy) !== GRASS) return false;
      if (plan.occ[yy * plan.W + xx]) return false;
    }
  }
  return true;
}

function markRect(plan, x, y, w, h, value) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      setTile(plan, xx, yy, value);
      plan.occ[yy * plan.W + xx] = 1;
    }
  }
}

function clearOccRect(plan, x, y, w, h) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (xx >= 0 && yy >= 0 && xx < plan.W && yy < plan.H) {
        plan.occ[yy * plan.W + xx] = 0;
      }
    }
  }
}

function carvePathRect(plan, x, y, w, h) {
  let any = false;
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (tileAt(plan, xx, yy) !== GRASS) continue;
      if (plan.occ[yy * plan.W + xx]) continue;
      setTile(plan, xx, yy, ROAD);
      any = true;
    }
  }
  return any;
}

function canBuildRect(plan, x, y, w, h) {
  return freeRect(plan, x, y, w, h);
}

function frontageBox(fx, fy, dir, front, depth) {
  if (dir === 'N') return { x: fx, y: fy - depth, w: front, h: depth };
  if (dir === 'S') return { x: fx, y: fy + 1, w: front, h: depth };
  if (dir === 'W') return { x: fx - depth, y: fy, w: depth, h: front };
  return { x: fx + 1, y: fy, w: depth, h: front };
}

function frontageLine(plan, box, dir) {
  const cells = [];
  if (dir === 'N' || dir === 'S') {
    const y = dir === 'N' ? box.y + box.h : box.y - 1;
    for (let x = box.x; x < box.x + box.w; x++) cells.push([x, y]);
  } else {
    const x = dir === 'W' ? box.x + box.w : box.x - 1;
    for (let y = box.y; y < box.y + box.h; y++) cells.push([x, y]);
  }
  return cells;
}

function frontageOk(plan, box, dir) {
  const cells = frontageLine(plan, box, dir);
  for (let k = 0; k < cells.length; k++) {
    if (!isWalkable(tileAt(plan, cells[k][0], cells[k][1]))) return false;
  }
  return true;
}

function doorFor(box, dir) {
  if (dir === 'N') return { x: box.x + Math.floor(box.w / 2),
    y: box.y + box.h };
  if (dir === 'S') return { x: box.x + Math.floor(box.w / 2),
    y: box.y - 1 };
  if (dir === 'W') return { x: box.x + box.w,
    y: box.y + Math.floor(box.h / 2) };
  return { x: box.x - 1, y: box.y + Math.floor(box.h / 2) };
}

function heightAt(plan, x, y) {
  const hf = plan.height;
  const gx = clamp(Math.floor(x / hf.cell), 0, hf.w - 1);
  const gy = clamp(Math.floor(y / hf.cell), 0, hf.h - 1);
  return hf.levels[gy * hf.w + gx];
}

function buildHeight(plan, site) {
  const cell = 10;
  const w = Math.ceil(plan.W / cell);
  const h = Math.ceil(plan.H / cell);
  const levels = new Uint8Array(w * h);
  const base = clamp(Math.round(site.height / 120), 0, 4);
  const tilt = hash2(site.x, site.y, plan.seed * 3 + 1) * 2 - 1;
  for (let gy = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++) {
      const nx = (gx + 0.5) / w - 0.5;
      const ny = (gy + 0.5) / h - 0.5;
      const noise = hash2(gx, gy, plan.seed + site.id * 31) - 0.5;
      const v = base + 0.9 + 1.3 * (nx * tilt + ny * (1 - tilt)) +
        0.9 * noise;
      levels[gy * w + gx] = clamp(Math.round(v), 0, 4);
    }
  }
  plan.height = { cell: cell, w: w, h: h, levels: levels, baseLevel: base };
}

function setWaterLevels(plan, rect) {
  const hf = plan.height;
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const gx = clamp(Math.floor(x / hf.cell), 0, hf.w - 1);
      const gy = clamp(Math.floor(y / hf.cell), 0, hf.h - 1);
      hf.levels[gy * hf.w + gx] = 0;
    }
  }
}

function placeWater(plan, site) {
  let kind = null;
  if (site.feat.river >= 0.35) kind = 'river';
  else if (site.feat.coast >= 0.5) kind = 'coast';
  if (!kind) {
    plan.river = { present: false, kind: null, rect: null };
    return;
  }
  let rect;
  if (kind === 'river') {
    rect = { x: 0, y: plan.H - 6, w: plan.W, h: 6 };
    plan.usableH = plan.H - 6;
  } else {
    rect = { x: plan.W - 6, y: 0, w: 6, h: plan.H };
    plan.usableW = plan.W - 6;
  }
  fillRect(plan, rect.x, rect.y, rect.w, rect.h, WATER);
  setWaterLevels(plan, rect);
  plan.river = { present: true, kind: kind, rect: rect };
}

function addPoi(plan, type, name, x, y, w, h, primary, dir, door) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) plan.occ[yy * plan.W + xx] = 1;
  }
  const poi = { id: plan.pois.length, type: type, name: name, x: x, y: y,
    w: w, h: h, primary: !!primary, dir: dir || 'S', door: door,
    dock: { adjacent: false, option: 1, merge: false } };
  plan.pois.push(poi);
  return poi;
}

function addWell(plan, x, y) {
  if (tileAt(plan, x, y) !== GREEN || plan.occ[y * plan.W + x]) return;
  for (let yy = y; yy < y + 2; yy++) {
    for (let xx = x; xx < x + 2; xx++) plan.occ[yy * plan.W + xx] = 1;
  }
  plan.wells.push({ x: x, y: y, w: 2, h: 2 });
}








function carveConnector(plan, poi) {
  let target = null;
  for (let y = 1; y < plan.usableH - 1; y++) {
    for (let x = 1; x < plan.usableW - 1; x++) {
      if (tileAt(plan, x, y) !== ROAD) continue;
      const dx = Math.max(poi.x - x, 0, x - (poi.x + poi.w - 1));
      const dy = Math.max(poi.y - y, 0, y - (poi.y + poi.h - 1));
      const d = dx + dy;
      if (!target || d < target.d) target = { x: x, y: y, d: d };
    }
  }
  if (!target) return;
  let sx = Math.floor(poi.x + poi.w / 2);
  let sy = poi.y - 1;
  let x = sx, y = sy;
  const put = function (xx, yy) {
    const t = tileAt(plan, xx, yy);
    if (t === ROAD || t === GREEN || t === PLAZA) return true;
    if (t !== GRASS && t !== FARM) return false;
    setTile(plan, xx, yy, ROAD);
    return true;
  };
  if (!put(x, y)) return;
  while (y !== target.y) {
    y += y < target.y ? 1 : -1;
    if (!put(x, y)) return;
  }
  while (x !== target.x) {
    x += x < target.x ? 1 : -1;
    if (!put(x, y)) return;
  }
  plan.roads.push({ id: plan.roads.length, kind: 'connector',
    x1: sx, y1: sy, x2: target.x, y2: target.y, width: 2,
    bridge: true });
  plan.bridges.push({ x1: sx, y1: sy, x2: target.x, y2: target.y,
    width: 2, mill: true, kind: 'steg' });
  poi.dock = { adjacent: false, option: 1, merge: true };
}




function fieldTarget(site, tierKey) {
  if (tierKey === 'weiler') {
    return clamp(2 + (site.pop > 200 ? 1 : 0) +
      (site.pop > 280 ? 1 : 0), 2, 4);
  }
  if (tierKey === 'dorf') {
    return clamp(Math.round(site.pop / 150) + 1, 4, 8);
  }
  return clamp(Math.round(site.pop / 300) + 3, 5, 8);
}

function nearestFarm(plan, field) {
  let best = null;
  const cx = field.x + field.w / 2;
  const cy = field.y + field.h / 2;
  for (let k = 0; k < plan.farmsteads.length; k++) {
    const f = plan.farmsteads[k];
    const fx = f.x + f.w / 2;
    const fy = f.y + f.h / 2;
    const d = Math.hypot(cx - fx, cy - fy);
    if (!best || d < best.d) best = { id: f.id, d: d };
  }
  return best;
}

function cropFor(index, tierKey) {
  const seq = tierKey === 'weiler' ?
    ['Weizen', 'Wiese', 'Gerste', 'Obstgarten'] :
    ['Weizen', 'Wiese', 'Gerste', 'Obstgarten', 'Roggen', 'Gemüse'];
  return seq[index % seq.length];
}

function addFieldTrees(field, rng) {
  const trees = [];
  const count = 4 + Math.floor(rng() * 3);
  for (let k = 0; k < count; k++) {
    trees.push({ x: field.x + 1 + Math.floor(rng() * (field.w - 2)),
      y: field.y + 1 + Math.floor(rng() * (field.h - 2)) });
  }
  field.trees = trees;
}

function addAnimals(plan, field, rng) {
  const kinds = ['Kuh', 'Schaf', 'Ziege'];
  const count = 2 + Math.floor(rng() * 2);
  for (let k = 0; k < count; k++) {
    plan.animals.push({ x: field.x + 1 +
      Math.floor(rng() * (field.w - 2)), y: field.y + 1 +
      Math.floor(rng() * (field.h - 2)),
      kind: kinds[Math.floor(rng() * kinds.length)], fieldId: field.id });
  }
}


function hashPlan(plan) {
  let h = 2166136261;
  function mix(text) {
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  }
  if (plan.center) mix(plan.center.x + ':' + plan.center.y);
  mix(plan.networkName || '');
  for (let k = 0; k < plan.ports.length; k++) {
    const p = plan.ports[k];
    mix([p.side, p.kind, p.x, p.y].join(':'));
  }
  mix(String(plan.sideStreets || 0));
  for (let i = 0; i < plan.tiles.length; i++) mix(String(plan.tiles[i]));
  for (let k = 0; k < plan.pois.length; k++) {
    const p = plan.pois[k];
    mix([p.type, p.x, p.y, p.w, p.h].join(':'));
  }
  for (let k = 0; k < plan.townhouses.length; k++) {
    const p = plan.townhouses[k];
    mix([p.x, p.y, p.w, p.h, p.kit, p.dir, p.storeys].join(':'));
  }
  for (let k = 0; k < plan.farmsteads.length; k++) {
    const p = plan.farmsteads[k];
    mix([p.kind, p.x, p.y, p.w, p.h].join(':'));
  }
  for (let k = 0; k < plan.crafts.length; k++) {
    const p = plan.crafts[k];
    mix([p.type, p.x, p.y].join(':'));
  }
  for (let k = 0; k < plan.fields.length; k++) {
    const p = plan.fields[k];
    mix([p.crop, p.ripeness.toFixed(4), p.x, p.y, p.w, p.h].join(':'));
  }
  for (let k = 0; k < plan.roads.length; k++) {
    const r = plan.roads[k];
    mix([r.kind, r.x1, r.y1, r.x2, r.y2, r.width,
      r.bridge ? 1 : 0].join(':'));
  }
  for (let k = 0; k < plan.bridges.length; k++) {
    const b = plan.bridges[k];
    mix([b.x1, b.y1, b.x2, b.y2, b.width, b.kind].join(':'));
  }
  for (let k = 0; k < plan.height.levels.length; k++) {
    mix(String(plan.height.levels[k]));
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}




function hashText(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function roadGraphHash(plan) {
  const parts = plan.roads.map(function (r) {
    return [r.kind, r.x1.toFixed(2), r.y1.toFixed(2),
      r.x2.toFixed(2), r.y2.toFixed(2), r.width,
      r.bridge ? 1 : 0].join(',');
  }).sort();
  return hashText((plan.networkName || '') + '|' + parts.join(';'));
}






function procCenter(plan, rng) {
  let cx = Math.round(plan.W * (0.45 + rng() * 0.1));
  let cy = Math.round(plan.H * (0.45 + rng() * 0.1));
  if (plan.river.present && plan.river.kind === 'river') {
    cy = Math.min(cy, plan.usableH - 24);
  }
  if (plan.river.present && plan.river.kind === 'coast') {
    cx = Math.min(cx, plan.usableW - 24);
  }
  cx = clamp(cx, 16, plan.W - 20);
  cy = clamp(cy, 14, plan.usableH - 22);
  return { x: cx, y: cy };
}

function procCore(plan, site, rng) {
  const W = plan.W;
  const c = procCenter(plan, rng);
  const gw = 10 + Math.floor(rng() * 3);
  const gh = 10 + Math.floor(rng() * 3);
  let gx = clamp(c.x - Math.floor(gw / 2), 2, W - gw - 2);
  let gy = clamp(c.y - Math.floor(gh / 2), 2, plan.usableH - gh - 2);
  if (!freeRect(plan, gx, gy, gw, gh)) {
    for (let r = 1; r <= 6 && !freeRect(plan, gx, gy, gw, gh); r++) {
      gx = clamp(c.x - Math.floor(gw / 2) + r * (r % 2 ? 1 : -1),
        2, W - gw - 2);
      gy = clamp(c.y - Math.floor(gh / 2) + r * (r % 3 ? 1 : -1),
        2, plan.usableH - gh - 2);
    }
  }
  fillRect(plan, gx, gy, gw, gh, GREEN);
  plan.green = { x: gx, y: gy, w: gw, h: gh };
  addWell(plan, gx + 2, gy + 2);
  addWell(plan, gx + gw - 4, gy + gh - 4);
  if (plan.tierKey === 'weiler') {
    const sides = shuffle(['E', 'W', 'N', 'S'], rng);
    for (let k = 0; k < sides.length; k++) {
      const s = sides[k];
      let box;
      if (s === 'E') box = { x: gx + gw, y: gy + 2, w: 3, h: 6 };
      else if (s === 'W') box = { x: gx - 3, y: gy + 2, w: 3, h: 6 };
      else if (s === 'N') box = { x: gx + 2, y: gy - 6, w: 6, h: 3 };
      else box = { x: gx + 2, y: gy + gh, w: 6, h: 3 };
      if (!canBuildRect(plan, box.x, box.y, box.w, box.h)) continue;
      const door = s === 'E' ? { x: gx + gw - 1, y: gy + 5 } :
        s === 'W' ? { x: gx, y: gy + 5 } :
        s === 'N' ? { x: gx + 5, y: gy } :
        { x: gx + 5, y: gy + gh - 1 };
      addPoi(plan, 'chapel', 'Kapelle', box.x, box.y, box.w, box.h,
        site.primary === 'chapel', s, door);
      plan.chapel = plan.pois[plan.pois.length - 1];
      break;
    }
  } else {
    const sides = shuffle(['E', 'W', 'N', 'S'], rng);
    for (let k = 0; k < sides.length; k++) {
      const s = sides[k];
      const cs = { x: 0, y: 0, w: 14, h: 12 };
      if (s === 'E') {
        cs.x = gx + gw; cs.y = gy + Math.round((gh - 12) / 2);
      } else if (s === 'W') {
        cs.x = gx - 14; cs.y = gy + Math.round((gh - 12) / 2);
      } else if (s === 'N') {
        cs.x = gx + Math.round((gw - 14) / 2); cs.y = gy - 12;
      } else {
        cs.x = gx + Math.round((gw - 14) / 2); cs.y = gy + gh;
      }
      if (!canBuildRect(plan, cs.x, cs.y, cs.w, cs.h)) continue;
      fillRect(plan, cs.x, cs.y, cs.w, cs.h, PLAZA);
      plan.churchSquare = cs;
      const church = { x: cs.x + 3, y: cs.y + 1, w: 8, h: 10 };
      const door = { x: cs.x + 7, y: cs.y + 11 };
      addPoi(plan, 'church', 'Pfarrkirche', church.x, church.y,
        church.w, church.h, site.primary === 'church', s, door);
      plan.church = plan.pois[plan.pois.length - 1];
      break;
    }
  }
  const coreRects = [];
  if (plan.green) coreRects.push(plan.green);
  if (plan.churchSquare) coreRects.push(plan.churchSquare);
  let bx = plan.W, by = plan.H, bx2 = 0, by2 = 0;
  for (let k = 0; k < coreRects.length; k++) {
    const r = coreRects[k];
    bx = Math.min(bx, r.x); by = Math.min(by, r.y);
    bx2 = Math.max(bx2, r.x + r.w); by2 = Math.max(by2, r.y + r.h);
  }
  const hubs = [
    { x: Math.floor((bx + bx2) / 2) - 1, y: by2 + 2 },
    { x: bx2 + 2, y: Math.floor((by + by2) / 2) - 1 },
    { x: bx - 4, y: Math.floor((by + by2) / 2) - 1 },
    { x: Math.floor((bx + bx2) / 2) - 1, y: by - 4 }
  ];
  for (let k = 0; k < hubs.length; k++) {
    const h = hubs[k];
    if (!freeRect(plan, h.x, h.y, 3, 3)) continue;
    markRect(plan, h.x, h.y, 3, 3, ROAD);
    clearOccRect(plan, h.x, h.y, 3, 3);
    plan.hub = h;
    plan.center = { x: h.x + 1, y: h.y + 1 };
    plan.start = plan.center;
    break;
  }
  if (!plan.center) {
    for (let y = 3; y < plan.usableH - 4 && !plan.center; y += 3) {
      for (let x = 3; x < plan.W - 4 && !plan.center; x += 3) {
        if (!freeRect(plan, x, y, 3, 3)) continue;
        markRect(plan, x, y, 3, 3, ROAD);
        clearOccRect(plan, x, y, 3, 3);
        plan.hub = { x: x, y: y };
        plan.center = { x: x + 1, y: y + 1 };
        plan.start = plan.center;
      }
    }
  }
  connectHubToCore(plan, coreRects);
  placeEarlyFrontHouses(plan, rng);
}

function placeEarlyFrontHouses(plan, rng) {
  if (plan.tierKey === 'weiler') return;
  const targets = [];
  if (plan.green) targets.push({ rect: plan.green, type: 'green' });
  if (plan.churchSquare) {
    targets.push({ rect: plan.churchSquare, type: 'churchSquare' });
  }
  for (let t = 0; t < targets.length; t++) {
    const target = targets[t];
    const r = target.rect;
    const cands = [];
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const dirs = ['N', 'S', 'W', 'E'];
        for (let d = 0; d < dirs.length; d++) {
          const box = frontageBox(x, y, dirs[d], 3, 5);
          if (!canBuildRect(plan, box.x, box.y, box.w, box.h)) continue;
          if (!frontageOk(plan, box, dirs[d])) continue;
          if (frontTypeOf(plan, box, dirs[d]) !== target.type) continue;
          cands.push({ x: x, y: y, dir: dirs[d] });
        }
      }
    }
    shuffle(cands, rng);
    for (let k = 0; k < cands.length; k++) {
      if (tryTownhouse(plan, cands[k].x, cands[k].y,
          cands[k].dir, 'S')) break;
    }
  }
}

function connectHubToCore(plan, coreRects) {
  let best = null;
  for (let k = 0; k < coreRects.length; k++) {
    const r = coreRects[k];
    const tx = clamp(plan.center.x, r.x, r.x + r.w - 1);
    const ty = clamp(plan.center.y, r.y, r.y + r.h - 1);
    const d = Math.abs(tx - plan.center.x) + Math.abs(ty - plan.center.y);
    if (!best || d < best.d) best = { x: tx, y: ty, d: d };
  }
  if (!best || best.d < 1) return;
  let x = plan.center.x, y = plan.center.y;
  while (x !== best.x) {
    x += x < best.x ? 1 : -1;
    carvePathRect(plan, x, y - 1, 1, 2);
  }
  while (y !== best.y) {
    y += y < best.y ? 1 : -1;
    carvePathRect(plan, x - 1, y, 2, 1);
  }
  plan.roads.push({ id: plan.roads.length, kind: 'lane',
    x1: plan.center.x, y1: plan.center.y,
    x2: best.x, y2: best.y, width: 2 });
}

function procPortCount(site, tierKey, rng) {
  let count = 2 + (rng() < 0.55 ? 1 : 0);
  if (tierKey === 'kirchdorf' && rng() < 0.6) count++;
  if (site.feat.river >= 0.35 && rng() < 0.5) count++;
  return clamp(count, 2, 4);
}

function procPorts(plan, site, rng) {
  const target = procPortCount(site, plan.tierKey, rng);
  const ports = [];
  const minDist = 10;
  function validPad(x, y) {
    if (!freeRect(plan, x, y, 3, 3)) return false;
    if (Math.hypot(x + 1 - plan.center.x, y + 1 - plan.center.y) < 12) {
      return false;
    }
    for (let k = 0; k < ports.length; k++) {
      if (Math.hypot(x - ports[k].x, y - ports[k].y) < minDist) return false;
    }
    return true;
  }
  function addPort(x, y, side, kind) {
    if (!validPad(x, y)) return false;
    markRect(plan, x, y, 3, 3, ROAD);
        clearOccRect(plan, x, y, 3, 3);
    ports.push({ id: ports.length, x: x, y: y, side: side,
      kind: kind, connected: false,
      dock: { x: x + 1, y: y + 1, option: 1, merge: false } });
    return true;
  }
  if (plan.river.present && plan.river.kind === 'river') {
    const y = plan.usableH - 4;
    for (let t = 0; t < 12; t++) {
      const x = 3 + Math.floor(rng() * (plan.W - 8));
      if (addPort(x, y, 'S', 'mill')) break;
    }
  } else if (plan.river.present && plan.river.kind === 'coast') {
    const x = plan.usableW - 4;
    for (let t = 0; t < 12; t++) {
      const y = 3 + Math.floor(rng() * (plan.usableH - 8));
      if (addPort(x, y, 'E', 'coast')) break;
    }
  }
  const sides = shuffle(['N', 'S', 'W', 'E'], rng);
  let guard = 0;
  while (ports.length < target && guard++ < 80) {
    const side = sides[guard % sides.length];
    let x, y;
    if (side === 'N') { x = 3 + Math.floor(rng() * (plan.W - 8)); y = 2; }
    else if (side === 'S') {
      x = 3 + Math.floor(rng() * (plan.W - 8)); y = plan.H - 5;
    } else if (side === 'W') {
      x = 2; y = 3 + Math.floor(rng() * (plan.usableH - 8));
    } else {
      x = plan.W - 5; y = 3 + Math.floor(rng() * (plan.usableH - 8));
    }
    addPort(x, y, side, 'world');
  }
  plan.ports = ports;
}

function can3(plan, x, y) {
  if (x < 1 || y < 1 || x >= plan.W - 1 || y >= plan.usableH - 1) {
    return false;
  }
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const t = tileAt(plan, x + dx, y + dy);
      if (t === WATER || t === GREEN || t === PLAZA || t === STONE) {
        return false;
      }
      if (plan.occ[(y + dy) * plan.W + x + dx]) return false;
    }
  }
  return true;
}

function pathCells(sx, sy, ex, ey, mode, mid) {
  const cells = [];
  function add(x, y) {
    const last = cells[cells.length - 1];
    if (!last || last[0] !== x || last[1] !== y) cells.push([x, y]);
  }
  if (mode === 'HV') {
    const step = ex >= sx ? 1 : -1;
    for (let x = sx; x !== ex + step; x += step) add(x, sy);
    const step2 = ey >= sy ? 1 : -1;
    for (let y = sy; y !== ey + step2; y += step2) add(ex, y);
  } else if (mode === 'VH') {
    const step = ey >= sy ? 1 : -1;
    for (let y = sy; y !== ey + step; y += step) add(sx, y);
    const step2 = ex >= sx ? 1 : -1;
    for (let x = sx; x !== ex + step2; x += step2) add(x, ey);
  } else if (mode === 'HVH') {
    const x1 = mid;
    const step = x1 >= sx ? 1 : -1;
    for (let x = sx; x !== x1 + step; x += step) add(x, sy);
    const step2 = ey >= sy ? 1 : -1;
    for (let y = sy; y !== ey + step2; y += step2) add(x1, y);
    const step3 = ex >= x1 ? 1 : -1;
    for (let x = x1; x !== ex + step3; x += step3) add(x, ey);
  } else {
    const y1 = mid;
    const step = y1 >= sy ? 1 : -1;
    for (let y = sy; y !== y1 + step; y += step) add(sx, y);
    const step2 = ex >= sx ? 1 : -1;
    for (let x = sx; x !== ex + step2; x += step2) add(x, y1);
    const step3 = ey >= y1 ? 1 : -1;
    for (let y = y1; y !== ey + step3; y += step3) add(ex, y);
  }
  return cells;
}

function pathValid(plan, cells) {
  for (let k = 0; k < cells.length; k++) {
    if (!can3(plan, cells[k][0], cells[k][1])) return false;
  }
  return true;
}

function bfsRoad(plan, sx, sy, ex, ey) {
  const seen = new Int32Array(plan.W * plan.H);
  seen.fill(-1);
  const start = sy * plan.W + sx;
  const goal = ey * plan.W + ex;
  const queue = [start];
  seen[start] = start;
  let head = 0;
  while (head < queue.length) {
    const i = queue[head++];
    if (i === goal) break;
    const x = i % plan.W, y = (i / plan.W) | 0;
    const n = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (let k = 0; k < n.length; k++) {
      const xx = n[k][0], yy = n[k][1];
      if (xx < 1 || yy < 1 || xx >= plan.W - 1 ||
          yy >= plan.usableH - 1) continue;
      const j = yy * plan.W + xx;
      if (seen[j] !== -1 || !can3(plan, xx, yy)) continue;
      seen[j] = i;
      queue.push(j);
    }
  }
  if (seen[goal] === -1) return null;
  const cells = [];
  let cur = goal;
  while (cur !== start) {
    cells.push([cur % plan.W, (cur / plan.W) | 0]);
    cur = seen[cur];
  }
  cells.push([sx, sy]);
  cells.reverse();
  return cells;
}

function carveRoadPath(plan, cells, width) {
  let merged = false;
  for (let k = 0; k < cells.length; k++) {
    const x = cells[k][0], y = cells[k][1];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = tileAt(plan, x + dx, y + dy);
        if (t === ROAD) merged = true;
        if (t === GRASS || t === ROAD) {
          setTile(plan, x + dx, y + dy, ROAD);
        }
      }
    }
  }
  let runStart = 0;
  for (let k = 1; k <= cells.length; k++) {
    let change = k === cells.length;
    if (!change) {
      const d1x = cells[k][0] - cells[k - 1][0];
      const d1y = cells[k][1] - cells[k - 1][1];
      const d0x = k >= 2 ? cells[k - 1][0] - cells[k - 2][0] : d1x;
      const d0y = k >= 2 ? cells[k - 1][1] - cells[k - 2][1] : d1y;
      change = d1x !== d0x || d1y !== d0y;
    }
    if (change) {
      const a = cells[runStart], b = cells[k - 1];
      if (a[0] !== b[0] || a[1] !== b[1]) {
        plan.roads.push({ id: plan.roads.length, kind: 'main',
          x1: a[0], y1: a[1], x2: b[0], y2: b[1], width: width });
      }
      runStart = k - 1;
    }
  }
  return merged;
}

function connectPorts(plan, rng) {
  for (let i = 0; i < plan.ports.length; i++) {
    const p = plan.ports[i];
    const sx = plan.center.x, sy = plan.center.y;
    const ex = p.dock.x, ey = p.dock.y;
    const candidates = [];
    const modes = ['HV', 'VH'];
    for (let m = 0; m < modes.length; m++) {
      candidates.push({ cells: pathCells(sx, sy, ex, ey, modes[m]),
        mode: modes[m] });
    }
    const dx = ex - sx, dy = ey - sy;
    const midsX = [Math.round(sx + dx * 0.33), Math.round(sx + dx * 0.5),
      Math.round(sx + dx * 0.66), Math.round(sx + dx * 0.25 + (rng() - 0.5) * 8),
      Math.round(sx + dx * 0.75 + (rng() - 0.5) * 8)];
    for (let k = 0; k < midsX.length; k++) {
      candidates.push({ cells: pathCells(sx, sy, ex, ey, 'HVH', midsX[k]),
        mode: 'HVH' });
    }
    const midsY = [Math.round(sy + dy * 0.33), Math.round(sy + dy * 0.5),
      Math.round(sy + dy * 0.66), Math.round(sy + dy * 0.25 + (rng() - 0.5) * 8),
      Math.round(sy + dy * 0.75 + (rng() - 0.5) * 8)];
    for (let k = 0; k < midsY.length; k++) {
      candidates.push({ cells: pathCells(sx, sy, ex, ey, 'VHV', midsY[k]),
        mode: 'VHV' });
    }
    let chosen = null;
    let bestScore = Infinity;
    for (let k = 0; k < candidates.length; k++) {
      const c = candidates[k];
      if (!pathValid(plan, c.cells)) continue;
      const bends = c.mode.length - 1;
      const score = c.cells.length + bends * 4 + rng() * 7;
      if (score < bestScore) { bestScore = score; chosen = c; }
    }
    if (!chosen) {
      const cells = bfsRoad(plan, sx, sy, ex, ey);
      if (cells) chosen = { cells: cells, mode: 'BFS' };
    }
    if (!chosen) continue;
    const merged = carveRoadPath(plan, chosen.cells, 3);
    p.connected = true;
    p.dock.merge = merged;
    p.dock.option = 1;
    plan.streets++;
  }
}

function sideStreet(plan, rng) {
  const roads = [];
  for (let y = 1; y < plan.usableH - 1; y++) {
    for (let x = 1; x < plan.W - 1; x++) {
      if (tileAt(plan, x, y) === ROAD) roads.push({ x: x, y: y });
    }
  }
  if (!roads.length) return 0;
  shuffle(roads, rng);
  const dirs = shuffle(['N', 'S', 'W', 'E'], rng);
  for (let r = 0; r < roads.length; r++) {
    const p = roads[r];
    for (let d = 0; d < dirs.length; d++) {
      const dir = dirs[d];
      const dx = dir === 'E' ? 1 : (dir === 'W' ? -1 : 0);
      const dy = dir === 'S' ? 1 : (dir === 'N' ? -1 : 0);
      const len = 10 + Math.floor(rng() * 20);
      let cells = [];
      let ok = true;
      for (let s = 1; s <= len; s++) {
        const x = p.x + dx * s, y = p.y + dy * s;
        if (x < 2 || y < 2 || x >= plan.W - 2 ||
            y >= plan.usableH - 2) { ok = false; break; }
        let free = true;
        if (dx !== 0) {
          if (tileAt(plan, x, y - 1) !== GRASS &&
              tileAt(plan, x, y - 1) !== ROAD) free = false;
          if (tileAt(plan, x, y) !== GRASS &&
              tileAt(plan, x, y) !== ROAD) free = false;
        } else {
          if (tileAt(plan, x - 1, y) !== GRASS &&
              tileAt(plan, x - 1, y) !== ROAD) free = false;
          if (tileAt(plan, x, y) !== GRASS &&
              tileAt(plan, x, y) !== ROAD) free = false;
        }
        if (!free) { ok = false; break; }
        cells.push([x, y]);
      }
      if (!ok || cells.length < 4) continue;
      for (let s = 0; s < cells.length; s++) {
        const x = cells[s][0], y = cells[s][1];
        if (dx !== 0) {
          setTile(plan, x, y - 1, ROAD);
          setTile(plan, x, y, ROAD);
        } else {
          setTile(plan, x - 1, y, ROAD);
          setTile(plan, x, y, ROAD);
        }
      }
      const last = cells[cells.length - 1];
      plan.roads.push({ id: plan.roads.length, kind: 'lane',
        x1: p.x, y1: p.y, x2: last[0], y2: last[1], width: 2 });
      return 1;
    }
  }
  return 0;
}

function procSideStreets(plan, rng, count) {
  let made = 0;
  for (let k = 0; k < count + 4 && made < count; k++) {
    made += sideStreet(plan, rng);
  }
  plan.sideStreets = made;
}


function frontTypeOf(plan, box, dir) {
  const cells = frontageLine(plan, box, dir);
  let green = true, plaza = true;
  for (let k = 0; k < cells.length; k++) {
    const t = tileAt(plan, cells[k][0], cells[k][1]);
    if (t !== GREEN) green = false;
    if (t !== PLAZA) plaza = false;
  }
  if (green) return 'green';
  if (plaza) return 'churchSquare';
  return 'street';
}

function insideCoreBox(plan, box) {
  const c = plan.coreRect;
  if (!c) return true;
  return box.x >= c.x0 && box.y >= c.y0 &&
    box.x + box.w <= c.x1 && box.y + box.h <= c.y1;
}

function tryTownhouse(plan, fx, fy, dir, kit) {
  const front = kit === 'M' ? 4 : 3;
  const depth = kit === 'M' ? 6 + (plan.seed % 3) : 5 + (plan.seed % 2);
  const box = frontageBox(fx, fy, dir, front, depth);
  if (!insideCoreBox(plan, box)) return false;
  if (!canBuildRect(plan, box.x, box.y, box.w, box.h)) return false;
  if (!frontageOk(plan, box, dir)) return false;
  const door = doorFor(box, dir);
  markRect(plan, box.x, box.y, box.w, box.h, HOUSE);
  plan.townhouses.push({ id: plan.townhouses.length, kit: kit,
    x: box.x, y: box.y, w: box.w, h: box.h, front: front, depth: depth,
    dir: dir, storeys: 2, frontType: frontTypeOf(plan, box, dir),
    door: door });
  return true;
}

function frontageCandidates(plan, rng, roadOnly, radius, max) {
  const list = [];
  const cap = max ? max * 4 : 0;
  for (let y = 1; y < plan.usableH - 1; y++) {
    for (let x = 1; x < plan.W - 1; x++) {
      const t = tileAt(plan, x, y);
      if (roadOnly ? t !== ROAD : !isWalkable(t)) continue;
      if (radius && Math.hypot(x - plan.center.x, y - plan.center.y) > radius) {
        continue;
      }
      list.push({ x: x, y: y, dir: 'N' });
      list.push({ x: x, y: y, dir: 'S' });
      list.push({ x: x, y: y, dir: 'W' });
      list.push({ x: x, y: y, dir: 'E' });
      if (cap && list.length >= cap) {
        shuffle(list, rng);
        return list;
      }
    }
  }
  shuffle(list, rng);
  return list;
}

function placeSquareRows(plan, rng, limit) {
  const rects = [];
  if (plan.green) rects.push(plan.green);
  if (plan.churchSquare) rects.push(plan.churchSquare);
  for (let r = 0; r < rects.length; r++) {
    const rect = rects[r];
    const edges = [
      { side: 'N', dir: 'N', y: rect.y, x0: rect.x, x1: rect.x + rect.w },
      { side: 'S', dir: 'S', y: rect.y + rect.h - 1, x0: rect.x,
        x1: rect.x + rect.w },
      { side: 'W', dir: 'W', x: rect.x, y0: rect.y, y1: rect.y + rect.h },
      { side: 'E', dir: 'E', x: rect.x + rect.w - 1, y0: rect.y,
        y1: rect.y + rect.h }
    ];
    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e];
      if (edge.dir === 'N' || edge.dir === 'S') {
        for (let x = edge.x0; x < edge.x1; x++) {
          if (plan.townhouses.length >= limit) return;
          const kit = rng() < 0.55 ? 'S' : 'M';
          tryTownhouse(plan, x, edge.y, edge.dir, kit);
        }
      } else {
        for (let y = edge.y0; y < edge.y1; y++) {
          if (plan.townhouses.length >= limit) return;
          const kit = rng() < 0.55 ? 'S' : 'M';
          tryTownhouse(plan, edge.x, y, edge.dir, kit);
        }
      }
    }
  }
}

function placeTownhousesProc(plan, site, rng) {
  const count = plan.capacityTarget;
  if (!count) return;
  placeSquareRows(plan, rng, count);
  let placed = plan.townhouses.length;
  let mUsed = plan.townhouses.some(function (t) { return t.kit === 'M'; });
  let list = frontageCandidates(plan, rng, false, 0);
  function tryAll(filter) {
    for (let k = 0; k < list.length; k++) {
      const c = list[k];
      const kit = !mUsed && rng() < 0.5 ? 'M' : 'S';
      const front = kit === 'M' ? 4 : 3;
      const depth = kit === 'M' ? 6 : 5;
      const box = frontageBox(c.x, c.y, c.dir, front, depth);
      if (!insideCoreBox(plan, box)) continue;
      if (!canBuildRect(plan, box.x, box.y, box.w, box.h)) continue;
      if (!frontageOk(plan, box, c.dir)) continue;
      const ft = frontTypeOf(plan, box, c.dir);
      if (filter && ft !== filter) continue;
      if (tryTownhouse(plan, c.x, c.y, c.dir, kit)) {
        if (kit === 'M') mUsed = true;
        placed++;
        return true;
      }
    }
    return false;
  }
  function hasFront(type) {
    return plan.townhouses.some(function (t) {
      return t.frontType === type;
    });
  }
  if (placed < count && !hasFront('green')) tryAll('green');
  if (placed < count && !hasFront('churchSquare')) tryAll('churchSquare');
  let guard = 0;
  while (placed < count && guard++ < count * 2) {
    if (!tryAll(null)) break;
  }
  let extra = 0;
  while (placed < count && extra++ < 3) {
    laneGrid(plan, rng, plan.coreRect, 18, 3);
    list = frontageCandidates(plan, rng, false, 0, 30000);
    while (placed < count && tryAll(null)) {}
  }
}

function placeCraftsProc(plan, site, rng) {
  const count = plan.tierKey === 'weiler' ?
    (site.pop > 250 ? 1 : 0) :
    (plan.tierKey === 'dorf' ? (site.pop > 650 ? 2 : 1) :
      (site.pop > 2100 ? 3 : 2));
  if (!count) return;
  const types = CRAFT_TYPES.slice();
  shuffle(types, rng);
  const list = frontageCandidates(plan, rng, true, 34);
  let placed = 0;
  for (let k = 0; k < list.length && placed < count; k++) {
    const c = list[k];
    const box = frontageBox(c.x, c.y, c.dir, 6, 6);
    if (!canBuildRect(plan, box.x, box.y, 6, 6)) continue;
    const door = doorFor(box, c.dir);
    if (tileAt(plan, door.x, door.y) !== ROAD) continue;
    const yards = [
      { x: box.x, y: c.dir === 'N' ? box.y - 2 : box.y + 6, w: 6, h: 2 },
      { x: c.dir === 'W' ? box.x - 2 : box.x + 6, y: box.y, w: 2, h: 6 }
    ];
    let yard = null;
    for (let j = 0; j < yards.length; j++) {
      if (freeRect(plan, yards[j].x, yards[j].y, yards[j].w, yards[j].h)) {
        yard = yards[j];
        break;
      }
    }
    if (!yard) continue;
    markRect(plan, box.x, box.y, 6, 6, CRAFT);
    markRect(plan, yard.x, yard.y, yard.w, yard.h, FARM);
    const type = types[placed % types.length];
    const props = [];
    for (let j = 0; j < 2; j++) {
      props.push({ x: yard.x + Math.floor(yard.w * (0.3 + j * 0.4)),
        y: yard.y + Math.floor(yard.h / 2) });
    }
    plan.crafts.push({ id: plan.crafts.length, type: type.key,
      name: type.name, prop: type.prop, x: box.x, y: box.y, w: 6, h: 6,
      yard: yard, props: props, door: door });
    placed++;
  }
  plan.craftsCount = plan.crafts.length;
}

function farmLocal(kind, fw) {
  const house = { x: 0, y: fw - 6, w: 4, h: 6, dir: 'N' };
  const barn = kind === 'U' ?
    { x: 0, y: fw - 10, w: 10, h: 5 } :
    { x: 5, y: fw - 9, w: 4, h: 6 };
  const stable = kind === 'U' ? { x: 8, y: fw - 6, w: 2, h: 6 } : null;
  return { house: house, barn: barn, stable: stable };
}

function mapFarmRect(r, fw, dir, fx, fy) {
  if (dir === 'N') return { x: fx + r.x, y: fy - fw + r.y,
    w: r.w, h: r.h };
  if (dir === 'S') return { x: fx + r.x, y: fy + 1 + fw - r.y - r.h,
    w: r.w, h: r.h };
  if (dir === 'W') return { x: fx - fw + r.y, y: fy + fw - r.x - r.w,
    w: r.h, h: r.w };
  return { x: fx + 1 + fw - r.y - r.h, y: fy + r.x, w: r.h, h: r.w };
}

function yardDoor(plan, rect) {
  const pts = [
    { x: rect.x - 1, y: rect.y + Math.floor(rect.h / 2) },
    { x: rect.x + rect.w, y: rect.y + Math.floor(rect.h / 2) },
    { x: rect.x + Math.floor(rect.w / 2), y: rect.y - 1 },
    { x: rect.x + Math.floor(rect.w / 2), y: rect.y + rect.h }
  ];
  for (let k = 0; k < pts.length; k++) {
    if (tileAt(plan, pts[k].x, pts[k].y) === PATH) return pts[k];
  }
  return null;
}

function farmAt(plan, fx, fy, dir, kind, fw) {
  let plot;
  if (dir === 'N') plot = { x: fx, y: fy - fw, w: fw, h: fw };
  else if (dir === 'S') plot = { x: fx, y: fy + 1, w: fw, h: fw };
  else if (dir === 'W') plot = { x: fx - fw, y: fy, w: fw, h: fw };
  else plot = { x: fx + 1, y: fy, w: fw, h: fw };
  if (!canBuildRect(plan, plot.x, plot.y, fw, fw)) return null;
  const local = farmLocal(kind, fw);
  const house = mapFarmRect(local.house, fw, dir, fx, fy);
  const barn = mapFarmRect(local.barn, fw, dir, fx, fy);
  const stable = local.stable ?
    mapFarmRect(local.stable, fw, dir, fx, fy) : null;
  const streetDoor = (dir === 'N' || dir === 'S') ?
    { x: house.x + 2, y: fy } :
    { x: fx, y: house.y + Math.floor(house.h / 2) };
  if (tileAt(plan, streetDoor.x, streetDoor.y) !== ROAD) return null;
  const gate = (dir === 'N' || dir === 'S') ?
    { x: fx + fw - 2, y: fy } : { x: fx, y: plot.y + fw - 2 };
  if (tileAt(plan, gate.x, gate.y) !== ROAD) return null;
  markRect(plan, plot.x, plot.y, fw, fw, FARM);
  for (let y = house.y; y < house.y + house.h; y++) {
    for (let x = house.x; x < house.x + house.w; x++) setTile(plan, x, y, HOUSE);
  }
  for (let y = barn.y; y < barn.y + barn.h; y++) {
    for (let x = barn.x; x < barn.x + barn.w; x++) setTile(plan, x, y, BARN);
  }
  if (stable) {
    for (let y = stable.y; y < stable.y + stable.h; y++) {
      for (let x = stable.x; x < stable.x + stable.w; x++) {
        setTile(plan, x, y, STABLE);
      }
    }
  }
  for (let y = plot.y; y < plot.y + fw; y++) {
    for (let x = plot.x; x < plot.x + fw; x++) {
      if (tileAt(plan, x, y) === FARM) setTile(plan, x, y, PATH);
    }
  }
  const houseDoor = yardDoor(plan, house);
  const barnDoor = yardDoor(plan, barn);
  const stableDoor = stable ? yardDoor(plan, stable) : null;
  const farm = { id: plan.farmsteads.length, kind: kind, x: plot.x,
    y: plot.y, w: fw, h: fw, house: house, barn: barn, stable: stable,
    door: houseDoor || streetDoor, streetDoor: streetDoor,
    barnDoor: barnDoor, stableDoor: stableDoor, gate: gate,
    fence: { x: plot.x, y: plot.y, w: fw, h: fw,
      gateSide: dir === 'N' ? 'S' : (dir === 'S' ? 'N' :
        (dir === 'W' ? 'E' : 'W')) },
    yard: { x: plot.x, y: plot.y, w: fw, h: fw } };
  plan.farmsteads.push(farm);
  return farm;
}

function placeFarmsProc(plan, site, rng) {
  const count = plan.tierKey === 'weiler' ? (site.pop > 200 ? 2 : 1) :
    (plan.tierKey === 'dorf' ? 4 : 5);
  const list = [];
  for (let y = 2; y < plan.usableH - 2; y++) {
    for (let x = 2; x < plan.W - 2; x++) {
      if (tileAt(plan, x, y) !== ROAD) continue;
      const d = Math.hypot(x - plan.center.x, y - plan.center.y);
      if (d < plan.W * 0.18) continue;
      list.push({ x: x, y: y, dir: 'N', d: d });
      list.push({ x: x, y: y, dir: 'S', d: d });
      list.push({ x: x, y: y, dir: 'W', d: d });
      list.push({ x: x, y: y, dir: 'E', d: d });
    }
  }
  shuffle(list, rng);
  list.sort(function (a, b) { return b.d - a.d; });
  let placed = 0;
  for (let k = 0; k < list.length && placed < count; k++) {
    const c = list[k];
    const order = placed === 0 ? ['L', 'U'] : (rng() < 0.5 ? ['U', 'L'] : ['L', 'U']);
    for (let j = 0; j < order.length; j++) {
      const kind = order[j];
      const fw = kind === 'U' ? 10 : 9;
      if (farmAt(plan, c.x, c.y, c.dir, kind, fw)) { placed++; break; }
    }
  }
  plan.farms = plan.farmsteads.length;
}

function fieldGateOnSide(plan, x, y, w, h, side, allowPath) {
  const offs = [];
  if (side === 'N' || side === 'S') {
    const yy = side === 'N' ? y - 1 : y + h;
    for (let i = 0; i < w; i++) offs.push(i);
    offs.sort(function (a, b) {
      return Math.abs(a - (w - 1) / 2) - Math.abs(b - (w - 1) / 2) || a - b;
    });
    for (let k = 0; k < offs.length; k++) {
      const t = tileAt(plan, x + offs[k], yy);
      if (t === ROAD || (allowPath && t === PATH)) {
        return { side: side, x: x + offs[k], y: yy };
      }
    }
  } else {
    const xx = side === 'W' ? x - 1 : x + w;
    for (let i = 0; i < h; i++) offs.push(i);
    offs.sort(function (a, b) {
      return Math.abs(a - (h - 1) / 2) - Math.abs(b - (h - 1) / 2) || a - b;
    });
    for (let k = 0; k < offs.length; k++) {
      const t = tileAt(plan, xx, y + offs[k]);
      if (t === ROAD || (allowPath && t === PATH)) {
        return { side: side, x: xx, y: y + offs[k] };
      }
    }
  }
  return null;
}

function fieldCandidate(plan, x, y, w, h, rng, allowPath) {
  if (!canBuildRect(plan, x, y, w, h)) return null;
  const sides = ['N', 'S', 'W', 'E'];
  for (let k = 0; k < sides.length; k++) {
    const gate = fieldGateOnSide(plan, x, y, w, h, sides[k], allowPath);
    if (!gate) continue;
    const cx = x + w / 2, cy = y + h / 2;
    let best = null;
    for (let f = 0; f < plan.farmsteads.length; f++) {
      const farm = plan.farmsteads[f];
      const d = Math.hypot(cx - (farm.x + farm.w / 2),
        cy - (farm.y + farm.h / 2));
      if (!best || d < best.d) best = { id: farm.id, d: d };
    }
    if (!best || best.d > 65) continue;
    let score = best.d + rng() * 10;
    if (plan.granary) {
      score += Math.hypot(cx - plan.granary.x - 3,
        cy - plan.granary.y - 3) * 0.25;
    }
    return { x: x, y: y, w: w, h: h, gate: gate,
      gateSide: gate.side, farmId: best.id, farmDistance: best.d,
      score: score };
  }
  return null;
}

function placeFieldsProc(plan, site, rng) {
  const target = plan.tierKey === 'weiler' ?
    clamp(2 + (site.pop > 200 ? 1 : 0) + (site.pop > 280 ? 1 : 0), 2, 4) :
    (plan.tierKey === 'dorf' ? clamp(Math.round(site.pop / 150) + 1, 4, 8) :
      clamp(Math.round(site.pop / 300) + 3, 5, 8));
  const candidates = [];
  const sizes = [[11, 7], [10, 7], [10, 6], [9, 6], [8, 6], [8, 5], [7, 5]];
  for (let s = 0; s < sizes.length; s++) {
    const w = sizes[s][0], h = sizes[s][1];
    for (let y = 2; y < plan.usableH - h - 1; y += 1) {
      for (let x = 2; x < plan.W - w - 1; x += 1) {
        if (plan.coreRect && !rectOutside({ x: x, y: y, w: w, h: h },
            plan.coreRect)) {
          continue;
        }
        const c = fieldCandidate(plan, x, y, w, h, rng);
        if (c) candidates.push(c);
      }
    }
  }
  candidates.sort(function (a, b) { return a.score - b.score; });
  let placed = 0;
  for (let k = 0; k < candidates.length && placed < target; k++) {
    const c = candidates[k];
    if (!canBuildRect(plan, c.x, c.y, c.w, c.h)) continue;
    const crop = cropFor(placed, plan.tierKey);
    const field = { id: plan.fields.length, x: c.x, y: c.y, w: c.w,
      h: c.h, crop: crop,
      ripeness: 0.3 + hash2(c.x, c.y, plan.seed + site.id * 7) * 0.65,
      pasture: crop === 'Wiese', gate: c.gate,
      fence: { x: c.x, y: c.y, w: c.w, h: c.h, gateSide: c.gateSide },
      trees: [], farmId: c.farmId, farmDistance: c.farmDistance };
    markRect(plan, c.x, c.y, c.w, c.h,
      crop === 'Obstgarten' ? ORCHARD : FIELD);
    if (crop === 'Obstgarten') addFieldTrees(field, rng);
    if (field.pasture) addAnimals(plan, field, rng);
    plan.fields.push(field);
    placed++;
  }
  let area = 0;
  for (let k = 0; k < plan.fields.length; k++) {
    area += plan.fields[k].w * plan.fields[k].h;
  }
  plan.fieldArea = area;
  plan.fieldShare = area / (plan.W * plan.H);
  plan.pastures = plan.fields.filter(function (f) { return f.pasture; }).length;
}

function findGranary(plan, rng, filter) {
  const list = frontageCandidates(plan, rng, true, 0, 8000);
  let best = null;
  for (let k = 0; k < list.length; k++) {
    const c = list[k];
    const box = frontageBox(c.x, c.y, c.dir, 6, 6);
    if (filter && !filter(box)) continue;
    if (!canBuildRect(plan, box.x, box.y, 6, 6)) continue;
    const door = doorFor(box, c.dir);
    if (tileAt(plan, door.x, door.y) !== ROAD) continue;
    let dist = 999;
    for (let f = 0; f < plan.fields.length; f++) {
      const d = Math.hypot(box.x + 3 - (plan.fields[f].x + plan.fields[f].w / 2),
        box.y + 3 - (plan.fields[f].y + plan.fields[f].h / 2));
      if (d < dist) dist = d;
    }
    if (!best || dist < best.dist) {
      best = { x: box.x, y: box.y, dir: c.dir, door: door, dist: dist };
    }
  }
  return best;
}

function clearField(plan, f) {
  for (let y = f.y; y < f.y + f.h; y++) {
    for (let x = f.x; x < f.x + f.w; x++) {
      setTile(plan, x, y, GRASS);
      plan.occ[y * plan.W + x] = 0;
    }
  }
  plan.animals = plan.animals.filter(function (a) {
    return a.fieldId !== f.id;
  });
  let area = 0;
  for (let k = 0; k < plan.fields.length; k++) {
    area += plan.fields[k].w * plan.fields[k].h;
  }
  plan.fieldArea = area;
  plan.fieldShare = area / (plan.W * plan.H);
  plan.pastures = plan.fields.filter(function (f2) {
    return f2.pasture;
  }).length;
}

function placeGranaryProc(plan, rng) {
  const outer = plan.coreRect ? function (box) {
    return rectOutside(box, plan.coreRect);
  } : null;
  function find() {
    return findGranary(plan, rng, outer) || findGranary(plan, rng, null);
  }
  let best = find();
  const minFields = plan.tierKey === 'weiler' ? 2 : 4;
  let guard = 0;
  while (!best && plan.fields.length > minFields && guard++ < 4) {
    const f = plan.fields.pop();
    clearField(plan, f);
    best = find();
  }
  if (!best) return;
  markRect(plan, best.x, best.y, 6, 6, GRANARY);
  let yard = null;
  const yards = [
    { x: best.x, y: best.dir === 'N' ? best.y - 2 : best.y + 6, w: 6, h: 2 },
    { x: best.dir === 'W' ? best.x - 2 : best.x + 6, y: best.y, w: 2, h: 6 }
  ];
  for (let k = 0; k < yards.length; k++) {
    if (freeRect(plan, yards[k].x, yards[k].y, yards[k].w, yards[k].h)) {
      yard = yards[k];
      break;
    }
  }
  if (yard) markRect(plan, yard.x, yard.y, yard.w, yard.h, FARM);
  plan.granary = { x: best.x, y: best.y, w: 6, h: 6, yard: yard,
    door: best.door, fieldDistance: best.dist };
}

function placeMillProc(plan, site) {
  if (!plan.river.present || plan.river.kind !== 'river') return;
  let best = null;
  for (let y = plan.usableH - 6; y >= plan.usableH - 12; y--) {
    for (let x = 2; x < plan.W - 8; x++) {
    if (!freeRectEdge(plan, x, y, 6, 6)) continue;
    let dist = Math.hypot(x + 3 - plan.center.x, y + 3 - plan.center.y);
    dist += (plan.usableH - 6 - y) * 3;
      if (!best || dist < best.dist) best = { x: x, y: y, dist: dist };
    }
  }
  if (!best) {
    const y = plan.usableH - 6;
    for (let x = 2; x < plan.W - 8 && !best; x++) {
      let ok = true;
      for (let yy = y; yy < y + 6 && ok; yy++) {
        for (let xx = x; xx < x + 6; xx++) {
          if (tileAt(plan, xx, yy) === WATER) { ok = false; break; }
        }
      }
      if (!ok) continue;
      for (let yy = y; yy < y + 6; yy++) {
        for (let xx = x; xx < x + 6; xx++) {
          setTile(plan, xx, yy, GRASS);
          plan.occ[yy * plan.W + xx] = 0;
        }
      }
      best = { x: x, y: y };
    }
  }
  if (!best) return;
  addPoi(plan, 'watermill', 'Wassermühle', best.x, best.y, 6, 6,
    site.primary === 'watermill', 'N', null);
  plan.mill = plan.pois[plan.pois.length - 1];
  carveConnector(plan, plan.mill);
  const m = plan.mill;
  const pts = [];
  for (let x = m.x; x < m.x + m.w; x++) {
    pts.push({ x: x, y: m.y - 1 });
    pts.push({ x: x, y: m.y + m.h });
  }
  for (let y = m.y; y < m.y + m.h; y++) {
    pts.push({ x: m.x - 1, y: y });
    pts.push({ x: m.x + m.w, y: y });
  }
  for (let k = 0; k < pts.length; k++) {
    if (isWalkable(tileAt(plan, pts[k].x, pts[k].y))) {
      m.door = pts[k];
      break;
    }
  }
  if (m.door) {
    m.dock = { adjacent: true, option: 1, merge: false };
  }
}

function placeStoneProc(plan) {
  const spots = [
    { x: 1, y: 1, w: 4, h: 3 },
    { x: plan.W - 5, y: 1, w: 4, h: 3 },
    { x: 1, y: plan.usableH - 4, w: 4, h: 3 },
    { x: plan.W - 5, y: plan.usableH - 4, w: 4, h: 3 }
  ];
  let count = 0;
  for (let k = 0; k < spots.length && count < 2; k++) {
    const s = spots[k];
    if (!freeRect(plan, s.x, s.y, s.w, s.h)) continue;
    markRect(plan, s.x, s.y, s.w, s.h, STONE);
    plan.stonePatches.push(s);
    count++;
  }
}

function townCore(plan, site, rng) {
  const W = plan.W;
  let cx = Math.round(W * (0.48 + rng() * 0.06));
  let cy = Math.round(plan.usableH * (0.48 + rng() * 0.06));
  const mw = 20 + Math.floor(rng() * 11);
  const mh = 20 + Math.floor(rng() * 11);
  const mx = clamp(cx - Math.floor(mw / 2), 18, W - mw - 18);
  const my = clamp(cy - Math.floor(mh / 2), 16, plan.usableH - mh - 16);
  fillRect(plan, mx, my, mw, mh, PLAZA);
  plan.market = { x: mx, y: my, w: mw, h: mh };
  plan.center = { x: mx + mw / 2, y: my + mh / 2 };
  plan.start = { x: Math.round(plan.center.x), y: Math.round(plan.center.y) };
  addPoi(plan, 'market', 'Markt', mx, my, mw, mh, true, 'S', null);
}

function townChurchSquare(plan, site, rng) {
  const m = plan.market;
  const csW = plan.tierKey === 'mittelstadt' ? 18 : 14;
  const csH = plan.tierKey === 'mittelstadt' ? 16 : 12;
  const wi = plan.wall.inner;
  let best = null;
  function scan(x0, x1, y0, y1, step) {
    for (let y = y0; y + csH <= y1; y += step) {
      for (let x = x0; x + csW <= x1; x += step) {
        let free = true;
        for (let yy = y; yy < y + csH && free; yy++) {
          for (let xx = x; xx < x + csW; xx++) {
            const t = tileAt(plan, xx, yy);
            if (t !== GRASS && t !== ROAD) { free = false; break; }
            if (plan.occ[yy * plan.W + xx]) { free = false; break; }
          }
        }
        if (!free) continue;
        let linked = false;
        for (let yy = y; yy < y + csH && !linked; yy++) {
          if (isWalkable(tileAt(plan, x - 1, yy))) linked = true;
          if (isWalkable(tileAt(plan, x + csW, yy))) linked = true;
        }
        for (let xx = x; xx < x + csW && !linked; xx++) {
          if (isWalkable(tileAt(plan, xx, y - 1))) linked = true;
          if (isWalkable(tileAt(plan, xx, y + csH))) linked = true;
        }
        if (!linked) continue;
        const d = Math.hypot(x + csW / 2 - m.x - m.w / 2,
          y + csH / 2 - m.y - m.h / 2) + rng() * 8;
        if (!best || d < best.d) best = { x: x, y: y, d: d };
      }
    }
  }
  const radius = Math.max(80, Math.round(Math.max(plan.W, plan.H) * 0.2));
  scan(Math.max(wi.x0 + 2, Math.floor(plan.center.x - radius)),
    Math.min(wi.x1 - 2, Math.ceil(plan.center.x + radius)),
    Math.max(wi.y0 + 2, Math.floor(plan.center.y - radius)),
    Math.min(wi.y1 - 2, Math.ceil(plan.center.y + radius)), 3);
  if (!best) scan(wi.x0 + 2, wi.x1 - 2, wi.y0 + 2, wi.y1 - 2, 4);
  if (!best) return;
  const x = best.x, y = best.y;
  fillRect(plan, x, y, csW, csH, PLAZA);
  plan.churchSquare = { x: x, y: y, w: csW, h: csH };
  const cw = plan.tierKey === 'mittelstadt' ? 10 : 8;
  const ch = plan.tierKey === 'mittelstadt' ? 14 : 10;
  const cx = x + Math.floor((csW - cw) / 2);
  const cy = y + Math.floor((csH - ch) / 2);
  addPoi(plan, 'church', 'Pfarrkirche', cx, cy, cw, ch, false,
    'S', { x: cx + Math.floor(cw / 2), y: cy + ch });
  plan.church = plan.pois[plan.pois.length - 1];
}

function townRasterWall(plan, points, t) {
  const r = Math.max(1, Math.floor(t / 2));
  for (let k = 0; k < points.length; k++) {
    const a = points[k];
    const b = points[(k + 1) % points.length];
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(a.x + (b.x - a.x) * s / steps);
      const y = Math.round(a.y + (b.y - a.y) * s / steps);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (tileAt(plan, x + dx, y + dy) === GRASS) {
            setTile(plan, x + dx, y + dy, WALL);
          }
        }
      }
    }
  }
}

function townWall(plan, site, rng) {
  const W = plan.W;
  const x0 = 14 + Math.floor(rng() * 6);
  const y0 = 14 + Math.floor(rng() * 6);
  const x1 = W - 15 - Math.floor(rng() * 6);
  const y1 = plan.usableH - 15 - Math.floor(rng() * 6);
  const t = 2 + Math.floor(rng() * 2);
  const o = [];
  for (let k = 0; k < 8; k++) o.push(Math.floor(rng() * 5));
  const points = [
    { x: x0 + o[0], y: y0 }, { x: x1 - o[1], y: y0 },
    { x: x1, y: y0 + o[2] }, { x: x1, y: y1 - o[3] },
    { x: x1 - o[4], y: y1 }, { x: x0 + o[5], y: y1 },
    { x: x0, y: y1 - o[6] }, { x: x0, y: y0 + o[7] }
  ];
  townRasterWall(plan, points, t);
  const gx = clamp(Math.round(plan.center.x + (rng() - 0.5) * 6),
    plan.market.x + 2, plan.market.x + plan.market.w - 3);
  const gy = clamp(Math.round(plan.center.y + (rng() - 0.5) * 6),
    plan.market.y + 2, plan.market.y + plan.market.h - 3);
  const gates = [
    { side: 'N', x: gx, y: y0 },
    { side: 'S', x: gx, y: y1 },
    { side: 'E', x: x1, y: gy },
    { side: 'W', x: x0, y: gy }
  ];
  for (let k = 0; k < gates.length; k++) {
    const g = gates[k];
    if (g.side === 'N' || g.side === 'S') {
      fillRect(plan, g.x - 3, g.side === 'N' ? y0 - 2 : y1 - t - 2,
        7, t + 4, ROAD);
    } else {
      fillRect(plan, g.side === 'W' ? x0 - 2 : x1 - t - 2, g.y - 3,
        t + 4, 7, ROAD);
    }
  }
  plan.wall = { points: points, thickness: t,
    bounds: { x0: x0, y0: y0, x1: x1, y1: y1 },
    inner: { x0: x0 + t + 2, y0: y0 + t + 2,
      x1: x1 - t - 2, y1: y1 - t - 2 },
    gates: gates };
  plan.gates = gates;
  plan.ports = gates.map(function (g, i) {
    return { id: i, side: g.side, kind: 'gate', x: g.x, y: g.y,
      connected: true, dock: { x: g.x, y: g.y, option: 1, merge: true } };
  });
}

function townFillRoad(plan, x, y, w, h) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      const t = tileAt(plan, xx, yy);
      if (plan.occ[yy * plan.W + xx]) continue;
      if (t === GRASS || t === ROAD || t === PLAZA) {
        setTile(plan, xx, yy, ROAD);
      }
    }
  }
}

function townExternal(plan, gate, sx, sy, ex, ey) {
  let water = false;
  const w = 7;
  if (gate.side === 'N' || gate.side === 'S') {
    const x = gate.x - 3;
    const y1 = Math.min(sy, ey), y2 = Math.max(sy, ey);
    for (let y = y1; y <= y2; y++) {
      for (let x2 = x; x2 < x + w; x2++) {
        const t = tileAt(plan, x2, y);
        if (t === WATER) water = true;
        if (t === GRASS || t === ROAD || t === WATER) {
          setTile(plan, x2, y, ROAD);
        }
      }
    }
  } else {
    const y = gate.y - 3;
    const x1 = Math.min(sx, ex), x2 = Math.max(sx, ex);
    for (let x = x1; x <= x2; x++) {
      for (let y2 = y; y2 < y + w; y2++) {
        const t = tileAt(plan, x, y2);
        if (t === WATER) water = true;
        if (t === GRASS || t === ROAD || t === WATER) {
          setTile(plan, x, y2, ROAD);
        }
      }
    }
  }
  if (water) {
    plan.bridges.push({ x1: sx, y1: sy, x2: ex, y2: ey,
      width: w, kind: 'bruecke' });
  }
  plan.roads.push({ id: plan.roads.length, kind: 'main',
    x1: sx, y1: sy, x2: ex, y2: ey, width: 7,
    bridge: water });
}

function townRoads(plan, site, rng) {
  const m = plan.market;
  for (let k = 0; k < plan.gates.length; k++) {
    const g = plan.gates[k];
    if (g.side === 'N') {
      townFillRoad(plan, g.x - 3, g.y, 7, m.y - g.y);
      plan.roads.push({ id: plan.roads.length, kind: 'main',
        x1: g.x, y1: g.y, x2: g.x, y2: m.y - 1, width: 7 });
      townExternal(plan, g, g.x, g.y, g.x, 2);
    } else if (g.side === 'S') {
      townFillRoad(plan, g.x - 3, m.y + m.h, 7, g.y - m.y - m.h);
      plan.roads.push({ id: plan.roads.length, kind: 'main',
        x1: g.x, y1: m.y + m.h, x2: g.x, y2: g.y, width: 7 });
      townExternal(plan, g, g.x, g.y, g.x, plan.H - 2);
    } else if (g.side === 'W') {
      townFillRoad(plan, g.x, g.y - 3, m.x - g.x, 7);
      plan.roads.push({ id: plan.roads.length, kind: 'main',
        x1: g.x, y1: g.y, x2: m.x - 1, y2: g.y, width: 7 });
      townExternal(plan, g, g.x, g.y, 2, g.y);
    } else {
      townFillRoad(plan, m.x + m.w, g.y - 3, g.x - m.x - m.w, 7);
      plan.roads.push({ id: plan.roads.length, kind: 'main',
        x1: m.x + m.w, y1: g.y, x2: g.x, y2: g.y, width: 7 });
      townExternal(plan, g, g.x, g.y, plan.W - 2, g.y);
    }
  }
  plan.streets = 4;
  plan.externalRoads = 4;
  const wall = plan.wall;
  const rx0 = wall.bounds.x0 + wall.thickness + 5;
  const ry0 = wall.bounds.y0 + wall.thickness + 5;
  const rx1 = wall.bounds.x1 - wall.thickness - 5;
  const ry1 = wall.bounds.y1 - wall.thickness - 5;
  const ring = [
    { x: rx0, y: ry0, w: rx1 - rx0, h: 4 },
    { x: rx0, y: ry1 - 4, w: rx1 - rx0, h: 4 },
    { x: rx0, y: ry0, w: 4, h: ry1 - ry0 },
    { x: rx1 - 4, y: ry0, w: 4, h: ry1 - ry0 }
  ];
  for (let k = 0; k < ring.length; k++) {
    const r = ring[k];
    townFillRoad(plan, r.x, r.y, r.w, r.h);
    const horiz = r.w > r.h;
    plan.roads.push({ id: plan.roads.length, kind: 'lane',
      x1: r.x, y1: r.y + (horiz ? 2 : Math.floor(r.h / 2)),
      x2: r.x + (horiz ? r.w - 1 : 2), y2: r.y + (horiz ? 2 : r.h - 1),
      width: 4 });
  }
  plan.sideStreets = 4;
}

function townLanes(plan, rng, count) {
  const roads = [];
  for (let y = plan.wall.inner.y0; y < plan.wall.inner.y1; y++) {
    for (let x = plan.wall.inner.x0; x < plan.wall.inner.x1; x++) {
      if (tileAt(plan, x, y) === ROAD) roads.push({ x: x, y: y });
    }
  }
  shuffle(roads, rng);
  const dirs = shuffle(['N', 'S', 'W', 'E'], rng);
  let made = 0;
  for (let r = 0; r < roads.length && made < count; r++) {
    const p = roads[r];
    for (let d = 0; d < dirs.length && made < count; d++) {
      const dir = dirs[d];
      const dx = dir === 'E' ? 1 : (dir === 'W' ? -1 : 0);
      const dy = dir === 'S' ? 1 : (dir === 'N' ? -1 : 0);
      const len = 8 + Math.floor(rng() * 12);
      const cells = [];
      let ok = true;
      for (let s = 1; s <= len; s++) {
        const x = p.x + dx * s, y = p.y + dy * s;
        if (x < plan.wall.inner.x0 || y < plan.wall.inner.y0 ||
            x >= plan.wall.inner.x1 || y >= plan.wall.inner.y1) {
          ok = false;
          break;
        }
        let free = true;
        for (let k = -2; k <= 1; k++) {
          const xx = dx !== 0 ? x : x + k;
          const yy = dy !== 0 ? y : y + k;
          const t = tileAt(plan, xx, yy);
          if (t !== GRASS && t !== ROAD) free = false;
        }
        if (!free) { ok = false; break; }
        cells.push([x, y]);
      }
      if (!ok || cells.length < 6) continue;
      for (let s = 0; s < cells.length; s++) {
        const x = cells[s][0], y = cells[s][1];
        if (dx !== 0) carvePathRect(plan, x, y - 2, 1, 4);
        else carvePathRect(plan, x - 2, y, 4, 1);
      }
      const last = cells[cells.length - 1];
      plan.roads.push({ id: plan.roads.length, kind: 'lane',
        x1: p.x, y1: p.y, x2: last[0], y2: last[1], width: 4 });
      made++;
    }
  }
  plan.sideStreets += made;
}

function insideWallBox(plan, box) {
  const i = plan.wall.inner;
  return box.x >= i.x0 && box.y >= i.y0 &&
    box.x + box.w <= i.x1 && box.y + box.h <= i.y1;
}

function townPoiSpecs(plan, rng) {
  const specs = [
    { type: 'markthalle', name: 'Markthalle', w: 10, h: 14 },
    { type: 'rathaus', name: 'Rathaus', w: 8, h: 10 },
    { type: 'guildhall', name: 'Gildenhaus', w: 6, h: 8 },
    { type: 'inn', name: 'Gasthaus', w: 6, h: 8 }
  ];
  const castle = plan.tierKey === 'mittelstadt' ? rng() < 0.7 :
    rng() < 0.35;
  if (castle) specs.push({ type: 'castle', name: 'Burg',
    w: 13, h: 14 });
  return specs;
}

function placeTownPoi(plan, spec, rng) {
  const list = frontageCandidates(plan, rng, false, 0, 12000);
  for (let k = 0; k < list.length; k++) {
    const c = list[k];
    if (!insideWallBox(plan, { x: c.x, y: c.y, w: 1, h: 1 })) continue;
    const box = frontageBox(c.x, c.y, c.dir, spec.w, spec.h);
    if (!insideWallBox(plan, box)) continue;
    if (!canBuildRect(plan, box.x, box.y, spec.w, spec.h)) continue;
    const door = doorFor(box, c.dir);
    if (!isWalkable(tileAt(plan, door.x, door.y))) continue;
    addPoi(plan, spec.type, spec.name, box.x, box.y, box.w, box.h,
      false, c.dir, door);
    const poi = plan.pois[plan.pois.length - 1];
    poi.dock = { adjacent: true, option: 1, merge: false };
    return poi;
  }
  return null;
}

function placeMarketCivic(plan, spec, rng) {
  const m = plan.market;
  const cx = m.x + m.w / 2;
  const cy = m.y + m.h / 2;
  const list = [];
  for (let x = m.x; x < m.x + m.w; x++) {
    list.push({ x: x, y: m.y, dir: 'N' });
    list.push({ x: x, y: m.y + m.h - 1, dir: 'S' });
  }
  for (let y = m.y; y < m.y + m.h; y++) {
    list.push({ x: m.x, y: y, dir: 'W' });
    list.push({ x: m.x + m.w - 1, y: y, dir: 'E' });
  }
  shuffle(list, rng);
  for (let k = 0; k < list.length; k++) {
    const c = list[k];
    if ((c.dir === 'N' || c.dir === 'S') &&
        Math.abs(c.x + 0.5 - cx) <= 4) continue;
    if ((c.dir === 'W' || c.dir === 'E') &&
        Math.abs(c.y + 0.5 - cy) <= 4) continue;
    const box = frontageBox(c.x, c.y, c.dir, spec.w, spec.h);
    if (plan.wall && !insideWallBox(plan, box)) continue;
    if ((c.dir === 'N' || c.dir === 'S') &&
        !(box.x + box.w <= cx - 4 || box.x >= cx + 4)) continue;
    if ((c.dir === 'W' || c.dir === 'E') &&
        !(box.y + box.h <= cy - 4 || box.y >= cy + 4)) continue;
    if (!canBuildRect(plan, box.x, box.y, spec.w, spec.h)) continue;
    const door = doorFor(box, c.dir);
    if (tileAt(plan, door.x, door.y) !== PLAZA) continue;
    addPoi(plan, spec.type, spec.name, box.x, box.y, box.w, box.h,
      false, c.dir, door);
    const poi = plan.pois[plan.pois.length - 1];
    poi.dock = { adjacent: true, option: 1, merge: false };
    return poi;
  }
  return null;
}

function townMarketCivics(plan, site, rng) {
  const specs = townPoiSpecs(plan, rng);
  plan.civic = [];
  for (let k = 0; k < specs.length; k++) {
    if (specs[k].type === 'castle') continue;
    const poi = placeMarketCivic(plan, specs[k], rng);
    if (poi) plan.civic.push(poi);
  }
}

function townPois(plan, site, rng) {
  const specs = townPoiSpecs(plan, rng);
  if (!plan.civic) plan.civic = [];
  for (let k = 0; k < specs.length; k++) {
    const has = plan.pois.some(function (p) {
      return p.type === specs[k].type;
    });
    if (has) continue;
    const poi = placeMarketCivic(plan, specs[k], rng) ||
      placeTownPoi(plan, specs[k], rng);
    if (poi) plan.civic.push(poi);
  }
}

function townKit(index, rng) {
  const fixed = ['S', 'M', 'L', 'XL', 'W'];
  let kit;
  if (index < fixed.length) kit = fixed[index];
  else {
    const r = rng();
    kit = r < 0.34 ? 'S' : (r < 0.68 ? 'M' : (r < 0.82 ? 'L' :
      (r < 0.92 ? 'XL' : 'W')));
  }
  if (kit === 'S') return { kit: 'S', front: 3, depth: 5 + (index % 2),
    single: false };
  if (kit === 'M') return { kit: 'M', front: 4, depth: 6 + (index % 3),
    single: false };
  if (kit === 'L') return { kit: 'L', front: 4, depth: 7 + (index % 3),
    single: true };
  if (kit === 'XL') return { kit: 'XL', front: 5, depth: 9 + (index % 4),
    single: true };
  return { kit: 'W', front: 6, depth: 6, single: true };
}

function behindBox(box, dir, depth) {
  if (dir === 'N') return { x: box.x, y: box.y - depth, w: box.w, h: depth };
  if (dir === 'S') return { x: box.x, y: box.y + box.h, w: box.w, h: depth };
  if (dir === 'W') return { x: box.x - depth, y: box.y, w: depth, h: box.h };
  return { x: box.x + box.w, y: box.y, w: depth, h: box.h };
}

function townPlotAt(plan, c, kit, rng) {
  const box = frontageBox(c.x, c.y, c.dir, kit.front, kit.depth);
  if (!insideWallBox(plan, box)) return null;
  if (!canBuildRect(plan, box.x, box.y, box.w, box.h)) return null;
  if (!frontageOk(plan, box, c.dir)) return null;
  if (kit.single) {
    for (let y = box.y - 1; y <= box.y + box.h; y++) {
      for (let x = box.x - 1; x <= box.x + box.w; x++) {
        if (x < 0 || y < 0 || x >= plan.W || y >= plan.H) continue;
        if (plan.occ[y * plan.W + x]) return null;
      }
    }
  }
  let garden = behindBox(box, c.dir, 2 + Math.floor(rng() * 3));
  if (!insideWallBox(plan, garden) || !canBuildRect(plan, garden.x,
      garden.y, garden.w, garden.h)) {
    garden = null;
  }
  markRect(plan, box.x, box.y, box.w, box.h, HOUSE);
  if (garden) markRect(plan, garden.x, garden.y, garden.w, garden.h, GARDEN);
  if (kit.single) {
    for (let y = box.y - 1; y <= box.y + box.h; y++) {
      for (let x = box.x - 1; x <= box.x + box.w; x++) {
        if (x < 0 || y < 0 || x >= plan.W || y >= plan.H) continue;
        plan.occ[y * plan.W + x] = 1;
      }
    }
  }
  const door = doorFor(box, c.dir);
  const plot = { id: plan.plots.length, x: box.x, y: box.y, w: box.w,
    h: box.h, kit: kit.kit, front: kit.front, depth: kit.depth,
    single: kit.single, dir: c.dir, door: door, garden: garden,
    frontage: true };
  plan.plots.push(plot);
  return plot;
}

function smallTownKit(rng) {
  if (rng() < 0.55) {
    return { kit: 'S', front: 3, depth: 5 + Math.floor(rng() * 2),
      single: false };
  }
  return { kit: 'M', front: 4, depth: 6 + Math.floor(rng() * 3),
    single: false };
}

function placeRectFrontRows(plan, rect, rng, limit) {
  const edges = [
    { dir: 'N', y: rect.y, x0: rect.x, x1: rect.x + rect.w, horiz: true },
    { dir: 'S', y: rect.y + rect.h - 1, x0: rect.x,
      x1: rect.x + rect.w, horiz: true },
    { dir: 'W', x: rect.x, y0: rect.y, y1: rect.y + rect.h },
    { dir: 'E', x: rect.x + rect.w - 1, y0: rect.y,
      y1: rect.y + rect.h }
  ];
  for (let e = 0; e < edges.length; e++) {
    const edge = edges[e];
    if (edge.horiz) {
      for (let x = edge.x0; x < edge.x1; x++) {
        if (plan.plots.length >= limit) return;
        townPlotAt(plan, { x: x, y: edge.y, dir: edge.dir },
          smallTownKit(rng), rng);
      }
    } else {
      for (let y = edge.y0; y < edge.y1; y++) {
        if (plan.plots.length >= limit) return;
        townPlotAt(plan, { x: edge.x, y: y, dir: edge.dir },
          smallTownKit(rng), rng);
      }
    }
  }
}

function placeStreetRows(plan, rng, limit) {
  const list = frontageCandidates(plan, rng, true, 0);
  let index = 0;
  for (let k = 0; k < list.length && plan.plots.length < limit; k++) {
    const c = list[k];
    if (!insideWallBox(plan, { x: c.x, y: c.y, w: 1, h: 1 })) continue;
    townPlotAt(plan, c, townKit(index++, rng), rng);
  }
}

function placeSingleKits(plan, rng, limit) {
  const kits = [
    { kit: 'L', front: 4, depth: 8, single: true },
    { kit: 'XL', front: 5, depth: 10, single: true },
    { kit: 'W', front: 6, depth: 6, single: true }
  ];
  const list = frontageCandidates(plan, rng, false, 0);
  for (let s = 0; s < kits.length; s++) {
    for (let k = 0; k < list.length; k++) {
      if (plan.plots.length >= limit) return;
      const c = list[k];
      if (!insideWallBox(plan, { x: c.x, y: c.y, w: 1, h: 1 })) continue;
      if (townPlotAt(plan, c, kits[s], rng)) break;
    }
  }
}

function townPlots(plan, site, rng) {
  const target = plan.capacityTarget;
  if (plan.market) placeRectFrontRows(plan, plan.market, rng, target);
  if (plan.churchSquare) {
    placeRectFrontRows(plan, plan.churchSquare, rng, target);
  }
  placeSingleKits(plan, rng, target);
  placeStreetRows(plan, rng, target);
  let extra = 0;
  while (plan.plots.length < target && extra++ < 3) {
    laneGrid(plan, rng, plan.wall.inner, 18, 4);
    placeStreetRows(plan, rng, target);
  }
  plan.bspTarget = target;
  plan.bsp = plan.plots.length;
}

function townFarms(plan, site, rng) {
  const count = plan.tierKey === 'kleinstadt' ?
    (site.pop > 5000 ? 4 : 3) : (site.pop > 12000 ? 6 : 5);
  const list = [];
  for (let y = 2; y < plan.H - 2; y++) {
    for (let x = 2; x < plan.W - 2; x++) {
      if (tileAt(plan, x, y) !== ROAD) continue;
      const outside = x < plan.wall.bounds.x0 || x > plan.wall.bounds.x1 ||
        y < plan.wall.bounds.y0 || y > plan.wall.bounds.y1;
      if (!outside) continue;
      const d = Math.hypot(x - plan.center.x, y - plan.center.y);
      list.push({ x: x, y: y, dir: 'N', d: d });
      list.push({ x: x, y: y, dir: 'S', d: d });
      list.push({ x: x, y: y, dir: 'W', d: d });
      list.push({ x: x, y: y, dir: 'E', d: d });
    }
  }
  shuffle(list, rng);
  list.sort(function (a, b) { return b.d - a.d; });
  let placed = 0;
  for (let k = 0; k < list.length && placed < count; k++) {
    const c = list[k];
    const order = ['L', 'U'];
    for (let j = 0; j < order.length; j++) {
      const kind = order[j];
      const fw = kind === 'U' ? 10 : 9;
      if (farmAt(plan, c.x, c.y, c.dir, kind, fw)) { placed++; break; }
    }
  }
  plan.farms = plan.farmsteads.length;
}

function townFields(plan, site, rng) {
  const target = plan.tierKey === 'kleinstadt' ? 4 : 6;
  const wall = plan.wall.bounds;
  const candidates = [];
  const sizes = [[11, 7], [10, 7], [10, 6], [9, 6], [8, 6], [8, 5],
    [7, 5]];
  for (let s = 0; s < sizes.length; s++) {
    const w = sizes[s][0], h = sizes[s][1];
    for (let y = 2; y < plan.usableH - h - 1; y += 3) {
      for (let x = 2; x < plan.W - w - 1; x += 3) {
        if (!rectOutside({ x: x, y: y, w: w, h: h },
            { x0: wall.x0, y0: wall.y0, x1: wall.x1, y1: wall.y1 })) {
          continue;
        }
        const c = fieldCandidate(plan, x, y, w, h, rng, true);
        if (c) candidates.push(c);
      }
    }
  }
  candidates.sort(function (a, b) { return a.score - b.score; });
  let placed = 0;
  for (let k = 0; k < candidates.length && placed < target; k++) {
    const c = candidates[k];
    if (!canBuildRect(plan, c.x, c.y, c.w, c.h)) continue;
    const crop = cropFor(placed, plan.tierKey);
    const field = { id: plan.fields.length, x: c.x, y: c.y, w: c.w,
      h: c.h, crop: crop,
      ripeness: 0.3 + hash2(c.x, c.y, plan.seed + site.id * 7) * 0.65,
      pasture: crop === 'Wiese', gate: c.gate,
      fence: { x: c.x, y: c.y, w: c.w, h: c.h, gateSide: c.gateSide },
      trees: [], farmId: c.farmId, farmDistance: c.farmDistance };
    markRect(plan, c.x, c.y, c.w, c.h,
      crop === 'Obstgarten' ? ORCHARD : FIELD);
    if (crop === 'Obstgarten') addFieldTrees(field, rng);
    if (field.pasture) addAnimals(plan, field, rng);
    plan.fields.push(field);
    placed++;
  }
  let area = 0;
  for (let k = 0; k < plan.fields.length; k++) {
    area += plan.fields[k].w * plan.fields[k].h;
  }
  plan.fieldArea = area;
  plan.fieldShare = area / (plan.W * plan.H);
  plan.pastures = plan.fields.filter(function (f) { return f.pasture; }).length;
}

function townGranary(plan, rng) {
  const wall = plan.wall.bounds;
  const list = frontageCandidates(plan, rng, true, 0);
  let best = null;
  for (let k = 0; k < list.length; k++) {
    const c = list[k];
    if (!rectOutside({ x: c.x, y: c.y, w: 1, h: 1 },
        { x0: wall.x0, y0: wall.y0, x1: wall.x1, y1: wall.y1 })) {
      continue;
    }
    const box = frontageBox(c.x, c.y, c.dir, 6, 6);
    if (!canBuildRect(plan, box.x, box.y, 6, 6)) continue;
    const door = doorFor(box, c.dir);
    const dt = tileAt(plan, door.x, door.y);
    if (dt !== ROAD && dt !== PATH) continue;
    let dist = 999;
    if (plan.fields.length) {
      for (let f = 0; f < plan.fields.length; f++) {
        const d = Math.hypot(box.x + 3 -
          (plan.fields[f].x + plan.fields[f].w / 2),
          box.y + 3 - (plan.fields[f].y + plan.fields[f].h / 2));
        if (d < dist) dist = d;
      }
    } else {
      for (let f = 0; f < plan.farmsteads.length; f++) {
        const q = plan.farmsteads[f];
        const d = Math.hypot(box.x + 3 - (q.x + q.w / 2),
          box.y + 3 - (q.y + q.h / 2));
        if (d < dist) dist = d;
      }
    }
    if (!best || dist < best.dist) {
      best = { x: box.x, y: box.y, dir: c.dir, door: door, dist: dist };
    }
  }
  if (!best) return;
  markRect(plan, best.x, best.y, 6, 6, GRANARY);
  let yard = null;
  const yards = [
    { x: best.x, y: best.dir === 'N' ? best.y - 2 : best.y + 6,
      w: 6, h: 2 },
    { x: best.dir === 'W' ? best.x - 2 : best.x + 6, y: best.y,
      w: 2, h: 6 }
  ];
  for (let k = 0; k < yards.length; k++) {
    if (freeRect(plan, yards[k].x, yards[k].y, yards[k].w, yards[k].h)) {
      yard = yards[k];
      break;
    }
  }
  if (yard) markRect(plan, yard.x, yard.y, yard.w, yard.h, FARM);
  plan.granary = { x: best.x, y: best.y, w: 6, h: 6, yard: yard,
    door: best.door, fieldDistance: best.dist };
}

function buildTown(site, seed) {
  const tierKey = S.TIERS[site.tier].key;
  const dims = planDimsFor(site);
  const W = dims.w, H = dims.h;
  const tiles = new Uint8Array(W * H);
  tiles.fill(GRASS);
  const rng = mulberry32(seed * 100003 + site.id * 7919 +
    site.tier * 104729 + 17);
  const plan = {
    kind: 'town', tierKey: tierKey, tierName: S.TIERS[site.tier].name,
    seed: seed, siteId: site.id, nation: site.nation,
    nationName: NATION_NAMES[site.nation], pop: site.pop,
    siteHeight: site.height, siteRiver: site.feat.river,
    siteCoast: site.feat.coast, W: W, H: H, tiles: tiles,
    occ: new Uint8Array(W * H), usableW: W, usableH: H,
    roads: [], pois: [], townhouses: [], farmsteads: [], crafts: [],
    wells: [], fields: [], stonePatches: [], animals: [], bridges: [],
    plots: [], bsp: 0, bspTarget: 0, civic: [],
    wall: null, gates: [], market: null, church: null, chapel: null,
    granary: null, mill: null, green: null, churchSquare: null,
    river: null, height: null, center: null, start: null,
    ports: [], externalRoads: 0, sideStreets: 0, streets: 0,
    networkName: '', farms: 0, craftsCount: 0, pastures: 0,
    fieldArea: 0, fieldShare: 0, hash: '',
    householdCapacity: HOUSEHOLD_CAPACITY, houses: 0, capacity: 0,
    capacityTarget: housesTargetFor(site), innerArea: 0, builtArea: 0,
    builtRatio: 0, density: 0, gridLanes: 0, coreRect: null,
    siteW: site.siteW || W, siteH: site.siteH || H,
    siteArea: site.siteArea || W * H
  };
  buildHeight(plan, site);
  placeWater(plan, site);
  townCore(plan, site, rng);
  townMarketCivics(plan, site, rng);
  townWall(plan, site, rng);
  townRoads(plan, site, rng);
  townLanes(plan, rng, 8);
  laneGrid(plan, rng, plan.wall.inner,
    tierKey === 'kleinstadt' ? 30 : 28, 4);
  pruneOrphanRoads(plan);
  townChurchSquare(plan, site, rng);
  placeMillProc(plan, site);
  townPois(plan, site, rng);
  townFarms(plan, site, rng);
  townGranary(plan, rng);
  townFields(plan, site, rng);
  townPlots(plan, site, rng);
  if (plan.market) paveSquareBorder(plan, plan.market, PLAZA);
  if (plan.churchSquare) paveSquareBorder(plan, plan.churchSquare, PLAZA);
  pruneOrphanRoads(plan);
  ensureDensityMin(plan, rng, plan.wall.inner, BUILT_MIN);
  applyCapacity(plan, site, plan.plots.length, plan.wall.inner);
  plan.networkName = 'Stadtnetz · 4 Tore · BSP ' + plan.bsp +
    ' · ' + Math.round(plan.builtRatio * 100) + '%';
  plan.hash = hashPlan(plan);
  return plan;
}

function buildPlan(site, seed) {
  const tierKey = S.TIERS[site.tier].key;
  if (tierKey === 'kleinstadt' || tierKey === 'mittelstadt') {
    return buildTown(site, seed);
  }
  if (tierKey !== 'weiler' && tierKey !== 'dorf' &&
      tierKey !== 'kirchdorf') {
    throw new Error('S1b plan only: ' + tierKey);
  }
  const dims = planDimsFor(site);
  const W = dims.w, H = dims.h;
  const tiles = new Uint8Array(W * H);
  tiles.fill(GRASS);
  const rng = mulberry32(seed * 100003 + site.id * 7919 +
    site.tier * 104729 + 17);
  const plan = {
    tierKey: tierKey, tierName: S.TIERS[site.tier].name, seed: seed,
    siteId: site.id, nation: site.nation,
    nationName: NATION_NAMES[site.nation], pop: site.pop,
    siteHeight: site.height, siteRiver: site.feat.river,
    siteCoast: site.feat.coast, W: W, H: H, tiles: tiles,
    occ: new Uint8Array(W * H), usableW: W, usableH: H,
    roads: [], pois: [], townhouses: [], farmsteads: [], crafts: [],
    wells: [], fields: [], stonePatches: [], animals: [], bridges: [],
    granary: null, mill: null, market: null, wall: null, green: null,
    churchSquare: null, church: null, chapel: null, river: null,
    height: null, center: null, hub: null, ports: [], sideStreets: 0,
    networkName: '', streets: 0, farms: 0, craftsCount: 0,
    pastures: 0, fieldArea: 0, fieldShare: 0, start: null, hash: '',
    plots: [], bsp: 0, bspTarget: 0,
    householdCapacity: HOUSEHOLD_CAPACITY, houses: 0, capacity: 0,
    capacityTarget: housesTargetFor(site), innerArea: 0, builtArea: 0,
    builtRatio: 0, density: 0, gridLanes: 0, coreRect: null,
    siteW: site.siteW || W, siteH: site.siteH || H,
    siteArea: site.siteArea || W * H
  };
  plan.coreRect = villageCoreRect(plan);
  buildHeight(plan, site);
  placeWater(plan, site);
  procCore(plan, site, rng);
  procPorts(plan, site, rng);
  connectPorts(plan, rng);
  procSideStreets(plan, rng, tierKey === 'weiler' ? 2 : 4);
  laneGrid(plan, rng, plan.coreRect,
    tierKey === 'weiler' ? 17 : 18, 3);
  pruneOrphanRoads(plan);
  plan.networkName = 'Prozedural · ' + plan.ports.length +
    ' Anschlüsse · ' + plan.sideStreets + ' Gassen';
  placeMillProc(plan, site);
  placeFarmsProc(plan, site, rng);
  placeCraftsProc(plan, site, rng);
  procSideStreets(plan, rng, 6);
  placeFieldsProc(plan, site, rng);
  placeGranaryProc(plan, rng);
  placeTownhousesProc(plan, site, rng);
  placeStoneProc(plan);
  plan.networkName = 'Prozedural · ' + plan.ports.length +
    ' Anschlüsse · ' + plan.sideStreets + ' Gassen';
  if (plan.green) paveSquareBorder(plan, plan.green, GREEN);
  if (plan.churchSquare) paveSquareBorder(plan, plan.churchSquare, PLAZA);
  pruneOrphanRoads(plan);
  ensureDensityMin(plan, rng, plan.coreRect, BUILT_MIN);
  applyCapacity(plan, site, plan.townhouses.length, plan.coreRect);
  plan.hash = hashPlan(plan);
  return plan;
}

function tierKeyOf(site) { return S.TIERS[site.tier].key; }

function findSite(model, key, pred) {
  for (let k = 0; k < model.sites.length; k++) {
    const s = model.sites[k];
    if (tierKeyOf(s) !== key) continue;
    if (pred && !pred(s)) continue;
    return s;
  }
  return null;
}

function hasMill(plan) {
  return plan.pois.some(function (p) { return p.type === 'watermill'; });
}

function hasChurch(plan) {
  return plan.pois.some(function (p) {
    return p.type === 'church' || p.type === 'chapel';
  });
}

function doorOk(plan, door, allowed) {
  if (!door) return false;
  const t = tileAt(plan, door.x, door.y);
  return allowed.indexOf(t) >= 0;
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
    a.y < b.y + b.h && a.y + a.h > b.y;
}

function planGeomOk(plan) {
  let bad = 0;
  const houseUsed = new Uint8Array(plan.W * plan.H);
  for (let k = 0; k < plan.townhouses.length; k++) {
    const t = plan.townhouses[k];
    for (let y = t.y; y < t.y + t.h; y++) {
      for (let x = t.x; x < t.x + t.w; x++) {
        const i = y * plan.W + x;
        houseUsed[i]++;
        if (houseUsed[i] > 1) bad++;
      }
    }
  }
  for (let k = 0; k < plan.fields.length; k++) {
    const f = plan.fields[k];
    for (let j = 0; j < plan.farmsteads.length; j++) {
      if (rectsOverlap(f, plan.farmsteads[j])) bad++;
    }
    for (let j = 0; j < plan.townhouses.length; j++) {
      if (rectsOverlap(f, plan.townhouses[j])) bad++;
    }
    for (let j = 0; j < plan.crafts.length; j++) {
      if (rectsOverlap(f, plan.crafts[j])) bad++;
    }
    if (plan.granary && rectsOverlap(f, plan.granary)) bad++;
    for (let j = 0; j < plan.stonePatches.length; j++) {
      if (rectsOverlap(f, plan.stonePatches[j])) bad++;
    }
  }
  return bad === 0;
}

function isWalkable(value) {
  return value === ROAD || value === PLAZA || value === GREEN ||
    value === PATH;
}

function bfsWalk(plan, sx, sy) {
  const seen = new Uint8Array(plan.W * plan.H);
  if (!isWalkable(tileAt(plan, sx, sy))) return seen;
  const queue = [sy * plan.W + sx];
  seen[queue[0]] = 1;
  let head = 0;
  while (head < queue.length) {
    const i = queue[head++];
    const x = i % plan.W;
    const y = (i / plan.W) | 0;
    const n = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (let k = 0; k < n.length; k++) {
      const xx = n[k][0], yy = n[k][1];
      if (xx < 0 || yy < 0 || xx >= plan.W || yy >= plan.H) continue;
      const j = yy * plan.W + xx;
      if (seen[j] || !isWalkable(plan.tiles[j])) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return seen;
}

function poiAccessible(plan, poi, seen) {
  for (let y = poi.y - 1; y <= poi.y + poi.h; y++) {
    for (let x = poi.x - 1; x <= poi.x + poi.w; x++) {
      const inside = x >= poi.x && x < poi.x + poi.w &&
        y >= poi.y && y < poi.y + poi.h;
      if (inside || x < 0 || y < 0 || x >= plan.W || y >= plan.H) continue;
      if (seen[y * plan.W + x]) return true;
    }
  }
  return false;
}

function rectContains(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.w &&
    y >= rect.y && y < rect.y + rect.h;
}

function dimsFit(rect, a, b) {
  return (rect.w === a && rect.h === b) ||
    (rect.w === b && rect.h === a);
}

function selfTest(world, model) {
  const out = [];
  let ok = true;
  function add(name, pass, detail) {
    if (!pass) ok = false;
    out.push((pass ? 'PASS ' : 'FAIL ') + name +
      (detail ? ' · ' + detail : ''));
  }
  const weilerSite = findSite(model, 'weiler');
  const dorfSite = findSite(model, 'dorf');
  const kirchSite = findSite(model, 'kirchdorf');
  const riverSite = findSite(model, 'dorf', function (s) {
    return s.feat.river >= 0.35;
  }) || findSite(model, 'kirchdorf', function (s) {
    return s.feat.river >= 0.35;
  }) || findSite(model, 'weiler', function (s) {
    return s.feat.river >= 0.35;
  });
  const drySite = findSite(model, 'dorf', function (s) {
    return s.feat.river < 0.35;
  }) || findSite(model, 'kirchdorf', function (s) {
    return s.feat.river < 0.35;
  }) || findSite(model, 'weiler', function (s) {
    return s.feat.river < 0.35;
  });
  const plans = [];
  const sources = [weilerSite, dorfSite, kirchSite, riverSite, drySite];
  const seen = {};
  for (let k = 0; k < sources.length; k++) {
    const s = sources[k];
    if (!s || seen[s.id]) continue;
    seen[s.id] = 1;
    plans.push({ site: s, plan: buildPlan(s, world.seed) });
  }
  function byTier(key) {
    for (let k = 0; k < plans.length; k++) {
      if (plans[k].plan.tierKey === key) return plans[k].plan;
    }
    return null;
  }
  const pWeiler = byTier('weiler');
  const pDorf = byTier('dorf');
  const pKirch = byTier('kirchdorf');
  add('Weiler/Dorf/Kirchdorf-Pläne', !!pWeiler && !!pDorf && !!pKirch,
    plans.length + ' Pläne');

  let wallBad = 0, marketBad = 0, greenBad = 0, churchBad = 0;
  let wellBad = 0, portBad = 0, sideBad = 0, millBad = 0;
  for (let k = 0; k < plans.length; k++) {
    const p = plans[k].plan;
    if (p.wall !== null) wallBad++;
    for (let j = 0; j < p.pois.length; j++) {
      const t = p.pois[j].type;
      if (t === 'market' || t === 'sidemarket') marketBad++;
    }
    if (p.market !== null) marketBad++;
    if (!p.green) greenBad++;
    if (!hasChurch(p)) churchBad++;
    if (p.wells.length < 1) wellBad++;
    if (!p.center || !p.hub || !p.start) portBad++;
    if (p.ports.length < 2 || p.ports.length > 4) portBad++;
    for (let j = 0; j < p.ports.length; j++) {
      if (!p.ports[j].connected) portBad++;
    }
    if (p.sideStreets < 1) sideBad++;
    const wantMill = p.river.present && p.river.kind === 'river';
    if (hasMill(p) !== wantMill) millBad++;
  }
  add('Dorf ohne Mauer', wallBad === 0, wallBad + ' falsch');
  add('Dorf ohne Markt', marketBad === 0, marketBad + ' falsch');
  add('Dorfplatz/Grün', greenBad === 0, greenBad + ' falsch');
  add('Kirche/Kapelle', churchBad === 0, churchBad + ' falsch');
  add('Mühle nur am Fluss', millBad === 0, millBad + ' falsch');
  add('Brunnen', wellBad === 0, wellBad + ' falsch');
  add('Zentrum + 2–4 Anschlüsse', portBad === 0, portBad + ' falsch');
  add('Seitenstraßen', sideBad === 0, sideBad + ' falsch');

  const want = {
    weiler: { farms: [1, 2], crafts: [0, 1], fields: [2, 4] },
    dorf: { farms: [2, 4], crafts: [1, 2], fields: [4, 8] },
    kirchdorf: { farms: [3, 5], crafts: [2, 3], fields: [4, 8] }
  };
  let countBad = 0, farmOuterBad = 0;
  let capacityBad = 0, targetBad = 0, densityBad = 0;
  for (let k = 0; k < plans.length; k++) {
    const p = plans[k].plan;
    const w = want[p.tierKey];
    if (!w) { countBad++; continue; }
    if (p.farms < w.farms[0] || p.farms > w.farms[1]) countBad++;
    if (p.crafts.length < w.crafts[0] || p.crafts.length > w.crafts[1]) {
      countBad++;
    }
    if (p.fields.length < w.fields[0] ||
        p.fields.length > w.fields[1]) countBad++;
    if (p.capacity < p.pop / 7) capacityBad++;
    if (p.townhouses.length !== p.capacityTarget) targetBad++;
    if (p.builtRatio < BUILT_MIN || p.builtRatio > BUILT_MAX) densityBad++;
    for (let f = 0; f < p.farmsteads.length; f++) {
      const farm = p.farmsteads[f];
      const d = Math.hypot(farm.x + farm.w / 2 - p.center.x,
        farm.y + farm.h / 2 - p.center.y);
      if (d < p.W * 0.18) farmOuterBad++;
    }
  }
  add('Tier-Anzahlen Höfe/Crafts/Felder', countBad === 0,
    countBad + ' falsch');
  add('Höfe am Rand (Dorf)', farmOuterBad === 0,
    farmOuterBad + ' falsch');
  add('Hauskapazität ≥ EW/7', capacityBad === 0,
    capacityBad + ' falsch');
  add('Hausziel aus EW', targetBad === 0, targetBad + ' falsch');
  add('Dichte 40–50 % (Dorf)', densityBad === 0,
    densityBad + ' falsch');

  let squareBad = 0, frontBad = 0, doorBad = 0;
  for (let k = 0; k < plans.length; k++) {
    const p = plans[k].plan;
    if (p.tierKey === 'weiler') {
      if (!p.chapel || p.churchSquare !== null) squareBad++;
      if (!doorOk(p, p.chapel && p.chapel.door,
          [GREEN, PLAZA])) doorBad++;
      continue;
    }
    if (!p.churchSquare || !p.church) { squareBad++; continue; }
    if (!doorOk(p, p.church.door, [PLAZA])) doorBad++;
    const cs = p.churchSquare;
    if (!rectContains(cs, p.church.x, p.church.y) ||
        !rectContains(cs, p.church.x + p.church.w - 1,
          p.church.y + p.church.h - 1)) {
      frontBad++;
    }
    if (Math.abs((cs.x + cs.w / 2) -
        (p.church.x + p.church.w / 2)) > 2 ||
        Math.abs((cs.y + cs.h / 2) -
        (p.church.y + p.church.h / 2)) > 2) {
      frontBad++;
    }
    if (squareCoverage(p, cs) < 0.95 ||
        squareCoverage(p, p.green) < 0.95) {
      frontBad++;
    }
    let churchFronts = 0, greenFronts = 0;
    for (let j = 0; j < p.townhouses.length; j++) {
      const t = p.townhouses[j];
      if (t.frontType === 'churchSquare') churchFronts++;
      if (t.frontType === 'green') greenFronts++;
      if (!doorOk(p, t.door, [PATH, ROAD, GREEN, PLAZA])) doorBad++;
    }
    if (churchFronts < 1 || greenFronts < 1) frontBad++;
    if (!p.green || p.wells.length < 1) squareBad++;
  }
  add('Kirchenplatz mit Fronthäusern', squareBad === 0,
    squareBad + ' falsch');
  add('Dorfplatz-Fronten', frontBad === 0, frontBad + ' falsch');

  let farmBad = 0, craftBad = 0, townBad = 0, granaryBad = 0;
  for (let k = 0; k < plans.length; k++) {
    const p = plans[k].plan;
    for (let j = 0; j < p.farmsteads.length; j++) {
      const f = p.farmsteads[j];
      if (f.w !== f.h || (f.w !== 9 && f.w !== 10)) farmBad++;
      if (!dimsFit(f.house, 4, 6)) farmBad++;
      if (f.kind === 'L') {
        if (!dimsFit(f.barn, 4, 6) || f.stable !== null) farmBad++;
      } else {
        if (!dimsFit(f.barn, 10, 5)) farmBad++;
        if (!f.stable || !dimsFit(f.stable, 2, 6)) farmBad++;
      }
      if (!doorOk(p, f.door, [PATH, ROAD, PLAZA])) doorBad++;
      if (f.barnDoor && !doorOk(p, f.barnDoor, [PATH])) doorBad++;
      if (f.stableDoor && !doorOk(p, f.stableDoor, [PATH])) doorBad++;
    }
    for (let j = 0; j < p.crafts.length; j++) {
      const c = p.crafts[j];
      if (c.w !== 6 || c.h !== 6) craftBad++;
      if (!c.yard || c.yard.w < 1 || c.yard.h < 1) craftBad++;
      if (!c.props || c.props.length < 1) craftBad++;
      if (!doorOk(p, c.door, [PATH, ROAD, PLAZA])) doorBad++;
    }
    for (let j = 0; j < p.townhouses.length; j++) {
      const t = p.townhouses[j];
      if (t.kit === 'S') {
        if (t.front !== 3 || t.depth < 5 || t.depth > 6) townBad++;
      } else if (t.kit === 'M') {
        if (t.front !== 4 || t.depth < 6 || t.depth > 8) townBad++;
      } else townBad++;
      if (t.storeys !== 2) townBad++;
    }
    if (!p.granary) granaryBad++;
    else {
      if (p.granary.w !== 6 || p.granary.h !== 6) granaryBad++;
      if (!doorOk(p, p.granary.door, [PATH, ROAD, PLAZA])) doorBad++;
      if (p.granary.fieldDistance == null ||
          p.granary.fieldDistance > 120) granaryBad++;
    }
  }
  add('Farm-Footprints exakt', farmBad === 0, farmBad + ' falsch');
  add('Craft-Footprints 6×6 + Hofprops', craftBad === 0,
    craftBad + ' falsch');
  add('Stadthaus-Footprints 2-geschossig', townBad === 0,
    townBad + ' falsch');
  add('Speicher 6×6 am Feld', granaryBad === 0, granaryBad + ' falsch');
  add('Türen an Platz/Straße', doorBad === 0, doorBad + ' falsch');

  let fieldBad = 0, fieldCropBad = 0, fieldOverlapBad = 0;
  let proximityBad = 0, pastureBad = 0, orchardBad = 0;
  for (let k = 0; k < plans.length; k++) {
    const p = plans[k].plan;
    const w = want[p.tierKey];
    if (p.fields.length < w.fields[0] ||
        p.fields.length > w.fields[1]) fieldBad++;
    let hasPasture = false, hasOrchard = false;
    for (let j = 0; j < p.fields.length; j++) {
      const f = p.fields[j];
      if (CROPS.indexOf(f.crop) < 0) fieldCropBad++;
      if (!(f.ripeness >= 0 && f.ripeness <= 1)) fieldCropBad++;
      if (f.crop === 'Wiese' && f.pasture) hasPasture = true;
      if (f.crop === 'Obstgarten') hasOrchard = true;
      if (!f.fence) fieldBad++;
      for (let y = f.y; y < f.y + f.h; y++) {
        for (let x = f.x; x < f.x + f.w; x++) {
          const t = tileAt(p, x, y);
          if (t !== FIELD && t !== ORCHARD) fieldBad++;
          if (t === WATER || t === STONE || t === ROAD || t === WALL) {
            fieldOverlapBad++;
          }
        }
      }
      for (let m = 0; m < p.stonePatches.length; m++) {
        if (rectsOverlap(f, p.stonePatches[m])) fieldOverlapBad++;
      }
      if (f.farmId < 0 || f.farmDistance > 65) proximityBad++;
    }
    if (!hasPasture || p.animals.length < 1) pastureBad++;
    if (p.tierKey !== 'weiler' && !hasOrchard) orchardBad++;
    if (!(p.fieldShare > 0.002)) fieldBad++;
  }
  add('Feldanzahl je Tier', fieldBad === 0, fieldBad + ' falsch');
  add('Kultur/Reifegrad', fieldCropBad === 0, fieldCropBad + ' falsch');
  add('Felder nicht auf Wasser/Stein/Straße', fieldOverlapBad === 0,
    fieldOverlapBad + ' falsch');
  add('Hof→Feld-Nähe', proximityBad === 0, proximityBad + ' falsch');
  add('Weiden am Rand + Tiere', pastureBad === 0, pastureBad + ' falsch');
  add('Obstgärten vorhanden', orchardBad === 0, orchardBad + ' falsch');

  let geomBad = 0;
  for (let k = 0; k < plans.length; k++) {
    if (!planGeomOk(plans[k].plan)) geomBad++;
  }
  add('Keine Overlaps', geomBad === 0, geomBad + ' falsch');

  let graphBad = 0, entranceBad = 0, throughBad = 0;
  let widthBad = 0, bridgeBad = 0;
  for (let k = 0; k < plans.length; k++) {
    const p = plans[k].plan;
    const startX = p.start.x, startY = p.start.y;
    const seen = bfsWalk(p, startX, startY);
    for (let i = 0; i < p.tiles.length; i++) {
      if (isWalkable(p.tiles[i]) && !seen[i]) graphBad++;
    }
    if (p.green) {
      const gx = p.green.x + 1, gy = p.green.y + 1;
      if (!seen[gy * p.W + gx]) graphBad++;
    }
    if (p.churchSquare) {
      const cx = p.churchSquare.x + 1, cy = p.churchSquare.y + 1;
      if (!seen[cy * p.W + cx]) graphBad++;
    }
    for (let j = 0; j < p.townhouses.length; j++) {
      const t = p.townhouses[j];
      if (!seen[t.door.y * p.W + t.door.x]) entranceBad++;
    }
    for (let j = 0; j < p.farmsteads.length; j++) {
      const f = p.farmsteads[j];
      const door = f.door;
      const dt = tileAt(p, door.x, door.y);
      if ((dt !== ROAD && dt !== PATH) ||
          !seen[door.y * p.W + door.x]) entranceBad++;
      if (f.barnDoor && !seen[f.barnDoor.y * p.W + f.barnDoor.x]) {
        entranceBad++;
      }
      if (f.stableDoor && !seen[f.stableDoor.y * p.W + f.stableDoor.x]) {
        entranceBad++;
      }
      if (tileAt(p, f.gate.x, f.gate.y) !== ROAD) entranceBad++;
    }
    for (let j = 0; j < p.crafts.length; j++) {
      const c = p.crafts[j];
      if (tileAt(p, c.door.x, c.door.y) !== ROAD ||
          !seen[c.door.y * p.W + c.door.x]) entranceBad++;
    }
    if (p.granary) {
      const d = p.granary.door;
      if (tileAt(p, d.x, d.y) !== ROAD ||
          !seen[d.y * p.W + d.x]) entranceBad++;
    }
    for (let j = 0; j < p.fields.length; j++) {
      const f = p.fields[j];
      if (!f.gate || tileAt(p, f.gate.x, f.gate.y) !== ROAD ||
          !seen[f.gate.y * p.W + f.gate.x]) entranceBad++;
    }
    if (p.mill && !poiAccessible(p, p.mill, seen)) graphBad++;
    if (p.river.present && p.river.kind === 'river') {
      if (!p.mill || p.bridges.length < 1) bridgeBad++;
      else {
        const b = p.bridges[0];
        if (b.width !== 2) bridgeBad++;
        if (!poiAccessible(p, p.mill, seen)) bridgeBad++;
        if (!seen[b.y2 * p.W + b.x2]) bridgeBad++;
      }
    }
    for (let y = 1; y < p.usableH - 1; y++) {
      for (let x = 1; x < p.usableW - 1; x++) {
        if (tileAt(p, x, y) !== ROAD) continue;
        for (let j = 0; j < p.townhouses.length; j++) {
          if (rectContains(p.townhouses[j], x, y)) throughBad++;
        }
        for (let j = 0; j < p.farmsteads.length; j++) {
          const f = p.farmsteads[j];
          if (rectContains(f.house, x, y) || rectContains(f.barn, x, y) ||
              (f.stable && rectContains(f.stable, x, y))) throughBad++;
        }
        for (let j = 0; j < p.fields.length; j++) {
          if (rectContains(p.fields[j], x, y)) throughBad++;
        }
        for (let j = 0; j < p.crafts.length; j++) {
          if (rectContains(p.crafts[j], x, y)) throughBad++;
        }
        if (p.granary && rectContains(p.granary, x, y)) throughBad++;
      }
    }
    for (let j = 0; j < p.roads.length; j++) {
      const r = p.roads[j];
      if (r.width < 2 || r.width > 4) widthBad++;
      if (r.kind === 'main' && (r.width < 3 || r.width > 4)) widthBad++;
    }
  }
  add('Weggraph zusammenhängend', graphBad === 0, graphBad + ' falsch');
  add('Eingänge am Weg', entranceBad === 0, entranceBad + ' falsch');
  add('Keine Wege durch Häuser/Felder', throughBad === 0,
    throughBad + ' falsch');
  add('Wegebreiten 2–4 m', widthBad === 0, widthBad + ' falsch');
  add('Steg zur Mühle', bridgeBad === 0, bridgeBad + ' falsch');

  const networkSigs = {};
  const seedList = [1, 7, 42, 999];
  for (let k = 0; k < seedList.length; k++) {
    const pl = buildPlan(dorfSite, seedList[k]);
    networkSigs[roadGraphHash(pl)] = 1;
  }
  const distinctNetworks = Object.keys(networkSigs).length;
  add('Netz-Vielfalt 1/7/42/999', distinctNetworks === 4,
    distinctNetworks + '/4');

  let detBad = 0;
  for (let k = 0; k < plans.length; k++) {
    const again = buildPlan(plans[k].site, world.seed);
    if (again.hash !== plans[k].plan.hash) detBad++;
  }
  add('Determinismus', detBad === 0, detBad + ' falsch');

  let doorAuditBad = 0;
  for (let k = 0; k < plans.length; k++) {
    doorAuditBad += auditDoors(plans[k].plan);
  }
  add('Türen Front/Hof', doorAuditBad === 0, doorAuditBad + ' falsch');

  const townRes = townSelfTest(world, model);
  out.push.apply(out, townRes.lines);
  ok = ok && townRes.ok;

  return { ok: ok, lines: out };
}

function paveSquareBorder(plan, rect, tile) {
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      if (x !== rect.x && x !== rect.x + rect.w - 1 &&
          y !== rect.y && y !== rect.y + rect.h - 1) continue;
      const dirs = [];
      if (y === rect.y) dirs.push([x, y - 1]);
      if (y === rect.y + rect.h - 1) dirs.push([x, y + 1]);
      if (x === rect.x) dirs.push([x - 1, y]);
      if (x === rect.x + rect.w - 1) dirs.push([x + 1, y]);
      for (let d = 0; d < dirs.length; d++) {
        const xx = dirs[d][0], yy = dirs[d][1];
        if (xx < 0 || yy < 0 || xx >= plan.W || yy >= plan.H) continue;
        if (tileAt(plan, xx, yy) === GRASS) setTile(plan, xx, yy, tile);
      }
    }
  }
}

function pruneOrphanRoads(plan) {
  const doors = new Uint8Array(plan.W * plan.H);
  for (let k = 0; k < plan.pois.length; k++) {
    const d = plan.pois[k].door;
    if (d) doors[d.y * plan.W + d.x] = 1;
  }
  for (let k = 0; k < plan.plots.length; k++) {
    const d = plan.plots[k].door;
    if (d) doors[d.y * plan.W + d.x] = 1;
  }
  const seen = new Uint8Array(plan.W * plan.H);
  const start = plan.start.y * plan.W + plan.start.x;
  const queue = [start];
  seen[start] = 1;
  let head = 0;
  while (head < queue.length) {
    const i = queue[head++], x = i % plan.W, y = (i / plan.W) | 0;
    const n = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (let k = 0; k < n.length; k++) {
      const xx = n[k][0], yy = n[k][1];
      if (xx < 0 || yy < 0 || xx >= plan.W || yy >= plan.H) continue;
      const j = yy * plan.W + xx;
      if (seen[j] || !isWalkable(plan.tiles[j])) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  for (let i = 0; i < plan.tiles.length; i++) {
    if (seen[i] || !isWalkable(plan.tiles[i])) continue;
    const comp = [i];
    seen[i] = 1;
    let h = 0, keep = false;
    while (h < comp.length) {
      const j = comp[h++], x = j % plan.W, y = (j / plan.W) | 0;
      if (plan.tiles[j] !== ROAD || doors[j]) keep = true;
      const n = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
      for (let k = 0; k < n.length; k++) {
        const xx = n[k][0], yy = n[k][1];
        if (xx < 0 || yy < 0 || xx >= plan.W || yy >= plan.H) continue;
        const jj = yy * plan.W + xx;
        if (seen[jj] || !isWalkable(plan.tiles[jj])) continue;
        seen[jj] = 1;
        comp.push(jj);
      }
    }
    if (!keep) {
      for (let k = 0; k < comp.length; k++) setTile(plan, comp[k] % plan.W,
        (comp[k] / plan.W) | 0, GRASS);
    }
  }
}

function squareCoverage(plan, rect) {
  let total = 0, covered = 0;
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      if (x !== rect.x && x !== rect.x + rect.w - 1 &&
          y !== rect.y && y !== rect.y + rect.h - 1) continue;
      total++;
      const dirs = [];
      if (y === rect.y) dirs.push([x, y - 1]);
      if (y === rect.y + rect.h - 1) dirs.push([x, y + 1]);
      if (x === rect.x) dirs.push([x - 1, y]);
      if (x === rect.x + rect.w - 1) dirs.push([x + 1, y]);
      let ok = false;
      for (let d = 0; d < dirs.length; d++) {
        const xx = dirs[d][0], yy = dirs[d][1];
        if (xx < 0 || yy < 0 || xx >= plan.W || yy >= plan.H) continue;
        const t = plan.tiles[yy * plan.W + xx];
        if (t !== GRASS && t !== WATER) ok = true;
      }
      if (ok) covered++;
    }
  }
  return total ? covered / total : 0;
}

function auditDoors(plan) {
  const seen = bfsWalk(plan, plan.start.x, plan.start.y);
  const allowed = [ROAD, PLAZA, GREEN, PATH];
  let bad = 0;
  function ok(door, list, requireSeen) {
    if (!door) return false;
    const t = tileAt(plan, door.x, door.y);
    if (list.indexOf(t) < 0) return false;
    if (requireSeen && !seen[door.y * plan.W + door.x]) return false;
    return true;
  }
  function frontDoor(box, dir, door) {
    if (!door) return false;
    const cells = frontageLine(plan, box, dir);
    for (let k = 0; k < cells.length; k++) {
      if (cells[k][0] === door.x && cells[k][1] === door.y) return true;
    }
    return false;
  }
  for (let k = 0; k < plan.townhouses.length; k++) {
    const t = plan.townhouses[k];
    if (!ok(t.door, allowed, true) || !frontDoor(t, t.dir, t.door)) bad++;
  }
  const plots = plan.plots || [];
  for (let k = 0; k < plots.length; k++) {
    const t = plots[k];
    if (!ok(t.door, allowed, true) || !frontDoor(t, t.dir, t.door)) bad++;
    if (t.garden) {
      const g = t.garden;
      if (t.door.x >= g.x && t.door.x < g.x + g.w &&
          t.door.y >= g.y && t.door.y < g.y + g.h) bad++;
    }
  }
  for (let k = 0; k < plan.farmsteads.length; k++) {
    const f = plan.farmsteads[k];
    if (!ok(f.door, [PATH], true)) bad++;
    if (f.barnDoor && !ok(f.barnDoor, [PATH], true)) bad++;
    if (f.stableDoor && !ok(f.stableDoor, [PATH], true)) bad++;
    if (!ok(f.gate, [ROAD], true)) bad++;
  }
  for (let k = 0; k < plan.crafts.length; k++) {
    if (!ok(plan.crafts[k].door, allowed, true)) bad++;
  }
  if (plan.granary && !ok(plan.granary.door, allowed, true)) bad++;
  if (plan.church && !ok(plan.church.door, allowed, true)) bad++;
  if (plan.chapel && !ok(plan.chapel.door, allowed, true)) bad++;
  if (plan.mill && !ok(plan.mill.door, allowed, true)) bad++;
  for (let k = 0; k < plan.fields.length; k++) {
    if (!ok(plan.fields[k].gate, [ROAD, PATH], true)) bad++;
  }
  return bad;
}

function townSelfTest(world, model) {
  const out = [];
  let ok = true;
  function add(name, pass, detail) {
    if (!pass) ok = false;
    out.push((pass ? 'PASS ' : 'FAIL ') + name +
      (detail ? ' · ' + detail : ''));
  }
  const kleinSite = findSite(model, 'kleinstadt');
  const stadtSite = findSite(model, 'mittelstadt');
  const townPlans = [];
  if (kleinSite) townPlans.push({ site: kleinSite,
    plan: buildPlan(kleinSite, world.seed) });
  if (stadtSite) townPlans.push({ site: stadtSite,
    plan: buildPlan(stadtSite, world.seed) });
  add('Stadtpläne', townPlans.length === 2, townPlans.length + '/2');

  let wallBad = 0, marketBad = 0, poiBad = 0, dockBad = 0;
  let roadBad = 0, parallelBad = 0, graphBad = 0, bspBad = 0;
  let plotBad = 0, gardenBad = 0, farmBad = 0, bridgeBad = 0;
  let squareBad = 0, civicBad = 0, capacityBad = 0, densityBad = 0;
  let fieldBad = 0, granaryBad = 0;
  const kitSeen = { S: 0, M: 0, L: 0, XL: 0, W: 0 };
  for (let t = 0; t < townPlans.length; t++) {
    const p = townPlans[t].plan;
    const seen = bfsWalk(p, p.start.x, p.start.y);
    for (let i = 0; i < p.tiles.length; i++) {
      if (isWalkable(p.tiles[i]) && !seen[i]) graphBad++;
    }
    if (!p.wall || p.wall.gates.length !== 4 ||
        p.wall.thickness < 2 || p.wall.thickness > 3) wallBad++;
    else {
      for (let k = 0; k < p.wall.gates.length; k++) {
        const g = p.wall.gates[k];
        const tile = tileAt(p, g.x, g.y);
        if (tile !== ROAD && tile !== PLAZA) wallBad++;
        if (tileAt(p, g.x, g.y) === WATER) wallBad++;
        if (!doorOk(p, { x: g.x, y: g.y }, [ROAD, PLAZA])) wallBad++;
      }
    }
    if (!p.market || p.market.w < 20 || p.market.w > 30 ||
        p.market.h < 20 || p.market.h > 30) marketBad++;
    if (!p.churchSquare || !p.church ||
        !doorOk(p, p.church.door, [PLAZA, ROAD])) {
      marketBad++;
    } else {
      const cs = p.churchSquare;
      if (!rectContains(cs, p.church.x, p.church.y) ||
          !rectContains(cs, p.church.x + p.church.w - 1,
            p.church.y + p.church.h - 1)) {
        marketBad++;
      }
      if (Math.abs((cs.x + cs.w / 2) -
          (p.church.x + p.church.w / 2)) > 2 ||
          Math.abs((cs.y + cs.h / 2) -
          (p.church.y + p.church.h / 2)) > 2) {
        marketBad++;
      }
    }
    if (p.market && squareCoverage(p, p.market) < 0.95) squareBad++;
    if (p.churchSquare && squareCoverage(p, p.churchSquare) < 0.95) {
      squareBad++;
    }
    const types = {};
    for (let k = 0; k < p.pois.length; k++) {
      types[p.pois[k].type] = 1;
      if (p.pois[k].door) {
        if (!isWalkable(tileAt(p, p.pois[k].door.x, p.pois[k].door.y)) ||
            !seen[p.pois[k].door.y * p.W + p.pois[k].door.x]) {
          dockBad++;
        }
        if ((p.pois[k].type === 'rathaus' ||
            p.pois[k].type === 'guildhall' ||
            p.pois[k].type === 'markthalle' ||
            p.pois[k].type === 'inn') &&
            !rectContains(p.market, p.pois[k].door.x,
              p.pois[k].door.y)) {
          civicBad++;
        }
      }
    }
    if (!types.rathaus || !types.guildhall || !types.markthalle ||
        !types.inn) poiBad++;
    if (types.cathedral) poiBad++;
    for (let k = 0; k < p.pois.length; k++) {
      const poi = p.pois[k];
      if (poi.type === 'rathaus' && !dimsFit(poi, 8, 10)) poiBad++;
      if (poi.type === 'guildhall' && !dimsFit(poi, 6, 8)) poiBad++;
      if (poi.type === 'markthalle' && !dimsFit(poi, 10, 14)) poiBad++;
      if (poi.type === 'inn' && !dimsFit(poi, 6, 8)) poiBad++;
      if (poi.type === 'castle' && !dimsFit(poi, 13, 14)) poiBad++;
    }
    const mains = p.roads.filter(function (r) { return r.kind === 'main'; });
    const lanes = p.roads.filter(function (r) { return r.kind === 'lane'; });
    if (mains.length < 4) roadBad++;
    for (let k = 0; k < mains.length; k++) {
      if (mains[k].width !== 7) roadBad++;
      const a = mains[k];
      const av = a.x1 === a.x2;
      for (let j = k + 1; j < mains.length; j++) {
        const b = mains[j];
        const bv = b.x1 === b.x2;
        if (av !== bv) continue;
        if (av && Math.abs(a.x1 - b.x1) <= 8) {
          const o = Math.min(Math.max(a.y1, a.y2), Math.max(b.y1, b.y2)) -
            Math.max(Math.min(a.y1, a.y2), Math.min(b.y1, b.y2));
          if (o > 8) parallelBad++;
        }
        if (!av && Math.abs(a.y1 - b.y1) <= 8) {
          const o = Math.min(Math.max(a.x1, a.x2), Math.max(b.x1, b.x2)) -
            Math.max(Math.min(a.x1, a.x2), Math.min(b.x1, b.x2));
          if (o > 8) parallelBad++;
        }
      }
    }
    for (let k = 0; k < lanes.length; k++) {
      if (lanes[k].width !== 4) roadBad++;
    }
    if (p.externalRoads < 2 || p.externalRoads > 4) roadBad++;
    if (p.sideStreets < 1) roadBad++;
    if (p.bsp !== p.plots.length || p.bsp !== p.capacityTarget ||
        p.capacity < p.pop / 7) bspBad++;
    if (p.builtRatio < BUILT_MIN || p.builtRatio > BUILT_MAX) densityBad++;
    if (!p.fields.length) fieldBad++;
    if (!p.granary) granaryBad++;
    for (let k = 0; k < p.fields.length; k++) {
      const f = p.fields[k];
      const b = p.wall.bounds;
      const outside = f.x + f.w <= b.x0 || f.x >= b.x1 ||
        f.y + f.h <= b.y0 || f.y >= b.y1;
      if (!outside) fieldBad++;
      if (!doorOk(p, f.gate, [ROAD, PATH])) fieldBad++;
    }
    let gardens = 0;
    const used = new Uint8Array(p.W * p.H);
    for (let k = 0; k < p.plots.length; k++) {
      const plot = p.plots[k];
      if (kitSeen[plot.kit] != null) kitSeen[plot.kit]++;
      else plotBad++;
      if ((plot.kit === 'L' || plot.kit === 'XL' || plot.kit === 'W') &&
          !plot.single) plotBad++;
      if (plot.kit === 'W' && (plot.w !== 6 || plot.h !== 6)) plotBad++;
      if (!plot.frontage || !doorOk(p, plot.door, [PATH, ROAD, PLAZA, GREEN])) {
        plotBad++;
      }
      if (!frontageOk(p, plot, plot.dir)) plotBad++;
      if (plot.garden) gardens++;
      for (let y = plot.y; y < plot.y + plot.h; y++) {
        for (let x = plot.x; x < plot.x + plot.w; x++) {
          if (x < 0 || y < 0 || x >= p.W || y >= p.H) {
            plotBad++;
            continue;
          }
          const i = y * p.W + x;
          used[i]++;
          if (used[i] > 1) plotBad++;
        }
      }
    }
    if (gardens < 1) gardenBad++;
    if (p.farms < 2 || p.farms > 8) farmBad++;
    for (let k = 0; k < p.farmsteads.length; k++) {
      const f = p.farmsteads[k];
      const b = p.wall.bounds;
      const outside = f.x + f.w <= b.x0 || f.x >= b.x1 ||
        f.y + f.h <= b.y0 || f.y >= b.y1;
      if (!outside) farmBad++;
      const d = Math.hypot(f.x + f.w / 2 - p.center.x,
        f.y + f.h / 2 - p.center.y);
      if (d < p.W * 0.2) farmBad++;
      if (!doorOk(p, f.door, [PATH, ROAD])) farmBad++;
      if (!seen[f.door.y * p.W + f.door.x]) farmBad++;
      if (f.barnDoor && !doorOk(p, f.barnDoor, [PATH])) farmBad++;
      if (f.stableDoor && !doorOk(p, f.stableDoor, [PATH])) farmBad++;
      if (!doorOk(p, f.gate, [ROAD])) farmBad++;
    }
    if (p.siteRiver >= 0.35 && p.bridges.length < 1) bridgeBad++;
  }
  add('Mauer + 4 Tore', wallBad === 0, wallBad + ' falsch');
  add('Markt 20–30 m + Kirche', marketBad === 0, marketBad + ' falsch');
  add('Platzfront ≥95 %', squareBad === 0, squareBad + ' falsch');
  add('Stadt-POIs', poiBad === 0, poiBad + ' falsch');
  add('Civic am Markt', civicBad === 0, civicBad + ' falsch');
  add('Hauptstraßen 7 m + Gassen 4 m', roadBad === 0, roadBad + ' falsch');
  add('Keine parallelen Mains', parallelBad === 0, parallelBad + ' falsch');
  add('POI-Docking', dockBad === 0, dockBad + ' falsch');
  add('Stadt-Weggraph zusammenhängend', graphBad === 0, graphBad + ' falsch');
  add('Hauskapazität ≥ EW/7 (Stadt)', bspBad === 0, bspBad + ' falsch');
  add('Häuser / BSP aus EW', bspBad === 0, bspBad + ' falsch');
  add('Dichte 40–50 % (Stadt)', densityBad === 0, densityBad + ' falsch');
  add('Außenfelder vorhanden', fieldBad === 0, fieldBad + ' falsch');
  add('Speicher außerhalb', granaryBad === 0, granaryBad + ' falsch');
  add('Plot-Kits/Frontage', plotBad === 0, plotBad + ' falsch');
  add('Gärten/freie Lots', gardenBad === 0, gardenBad + ' falsch');
  add('Höfe am Rand', farmBad === 0, farmBad + ' falsch');
  add('Stadt-Brücke/Fluss', bridgeBad === 0, bridgeBad + ' falsch');
  add('Alle Plot-Kits S/M/L/XL/W',
    kitSeen.S > 0 && kitSeen.M > 0 && kitSeen.L > 0 &&
    kitSeen.XL > 0 && kitSeen.W > 0,
    [kitSeen.S, kitSeen.M, kitSeen.L, kitSeen.XL, kitSeen.W].join('/'));

  const townSigs = {};
  const sigSite = kleinSite || stadtSite;
  const seeds = [1, 7, 42];
  if (sigSite) {
    for (let k = 0; k < seeds.length; k++) {
      const p = buildPlan(sigSite, seeds[k]);
      townSigs[roadGraphHash(p)] = 1;
    }
  }
  const distinctTowns = Object.keys(townSigs).length;
  add('Stadt-Netz-Vielfalt 1/7/42', distinctTowns === 3,
    distinctTowns + '/3');

  let townDoorBad = 0;
  for (let t = 0; t < townPlans.length; t++) {
    townDoorBad += auditDoors(townPlans[t].plan);
  }
  add('Stadt-Türen am Weg/Platz', townDoorBad === 0,
    townDoorBad + ' falsch');

  let detBad = 0;
  for (let t = 0; t < townPlans.length; t++) {
    const again = buildPlan(townPlans[t].site, world.seed);
    if (again.hash !== townPlans[t].plan.hash) detBad++;
  }
  add('Determinismus Stadt', detBad === 0, detBad + ' falsch');
  return { ok: ok, lines: out };
}

root.WORLD_PLANS = {
  buildPlan: buildPlan, selfTest: selfTest, DIMS: DIMS, KITS: {},
  POI_SIZE: { church: { w: 8, h: 10 }, chapel: { w: 3, h: 6 },
    watermill: { w: 6, h: 6 } },
  TILE: { OUT: OUT, GRASS: GRASS, WATER: WATER, WALL: WALL, ROAD: ROAD,
    PLAZA: PLAZA, HOUSE: HOUSE, GARDEN: GARDEN, GREEN: GREEN, FARM: FARM,
    FIELD: FIELD, ORCHARD: ORCHARD, CRAFT: CRAFT, BARN: BARN,
    STABLE: STABLE, STONE: STONE, GRANARY: GRANARY, PATH: PATH },
  CROPS: CROPS, hashPlan: hashPlan,
  roadGraphHash: roadGraphHash, tierKeyOf: tierKeyOf
};

})(typeof window !== 'undefined' ? window : globalThis);

