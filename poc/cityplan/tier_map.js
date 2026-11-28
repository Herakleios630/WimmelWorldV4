(function () {
  'use strict';

  const CORE = window.POI_CORE;
  const $ = (id) => document.getElementById(id);
  const canvas = $('map');
  const ctx = canvas.getContext('2d');
  const q = new URLSearchParams(location.search);

  const OUT = 0, GRASS = 1, WATER = 2, WALL = 3, ROAD = 4, PLAZA = 5,
    HOUSE = 6, GARDEN = 7, CASTLE = 8, CATHEDRAL = 9, CHURCH = 10,
    GUILDHALL = 11, MILL = 12, WINDMILL = 13, CHAPEL = 14, GREEN = 15,
    SIDEMARKET = 16, MONASTERY = 17, HARBOR = 18, SHRINE = 19,
    CLOSE = 20, TOWNHALL = 21, INN = 22, HOSPITAL = 23,
    BATHHOUSE = 24, GRANARY = 25, WAREHOUSE = 26;

  const qHeight = q.get('height') === '1' || q.get('debug') === '1';
  const state = {
    seed: q.get('seed') != null ? (parseInt(q.get('seed'), 10) || 7) : 7,
    tier: CORE.TIERS[q.get('tier')] ? q.get('tier') : 'dorf',
    view: q.get('view') === 'top' || qHeight ? 'top' : 'iso',
    height: qHeight,
    selftest: q.get('selftest') === '1'
  };

  const SIZES = {
    chapel: [3, 6], green: [8, 8], church: [8, 10], market: [20, 20],
    sidemarket: [10, 10], castle: [13, 14], cathedral: [16, 24],
    monastery: [12, 16], harbor: [10, 6], guildhall: [6, 8],
    townhall: [8, 10], inn: [6, 8], hospital: [11, 12],
    bathhouse: [5, 7], granary: [6, 8], warehouse: [8, 12],
    watermill: [6, 6], windmill: [4, 4], shrine: [2, 3],
    parish: [10, 14], marketHall: [8, 12], gatehouse: [4, 2],
    tower: [2, 2]
  };
  const TILE = {
    chapel: CHAPEL, green: GREEN, church: CHURCH, market: PLAZA,
    sidemarket: SIDEMARKET, castle: CASTLE, cathedral: CATHEDRAL,
    monastery: MONASTERY, harbor: HARBOR, guildhall: GUILDHALL,
    townhall: TOWNHALL, inn: INN, hospital: HOSPITAL,
    bathhouse: BATHHOUSE, granary: GRANARY, warehouse: WAREHOUSE,
    watermill: MILL, windmill: WINDMILL, shrine: SHRINE,
    parish: CHURCH, marketHall: GUILDHALL
  };
  const LABEL = {
    chapel: 'Kapelle', green: 'Dorfplatz', church: 'Pfarrkirche',
    market: 'Hauptmarkt', sidemarket: 'Nebenmarkt', castle: 'Burg',
    cathedral: 'Kathedrale', monastery: 'Kloster', harbor: 'Hafen',
    guildhall: 'Gilde', townhall: 'Rathaus', inn: 'Gasthaus',
    hospital: 'Spital', bathhouse: 'Badstube', granary: 'Kornspeicher',
    warehouse: 'Lagerhaus', watermill: 'Wassermühle',
    windmill: 'Windmühle', shrine: 'Schrein', parish: 'Stadtkirche',
    marketHall: 'Markthalle'
  };
  const CLOSE_TILE = { plaza: PLAZA, close: CLOSE, garden: GARDEN };
  const HOUSE_KITS = {
    S: { front: 3, depth: [5, 6], weight: 38 },
    M: { front: 4, depth: [6, 8], weight: 47 },
    L: { front: 4, depth: [7, 9], weight: 9, single: true },
    XL: { front: 5, depth: [9, 12], weight: 3, single: true },
    W: { front: 6, depth: [6, 6], weight: 3, single: true }
  };

  let plan = null;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function pickHouse(rng, single) {
    const names = single ? ['L', 'XL', 'W'] : ['S', 'M'];
    let total = 0;
    for (const name of names) total += HOUSE_KITS[name].weight;
    let r = rng() * total;
    let name = names[names.length - 1];
    for (const n of names) {
      r -= HOUSE_KITS[n].weight;
      if (r <= 0) { name = n; break; }
    }
    const kit = HOUSE_KITS[name];
    const depth = kit.depth[0] +
      Math.floor(rng() * (kit.depth[1] - kit.depth[0] + 1));
    return { name, front: kit.front, depth, single: !!kit.single };
  }

  function pointInPoly(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      if (((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function distSeg(px, py, a, b) {
    const vx = b.x - a.x, vy = b.y - a.y;
    const wx = px - a.x, wy = py - a.y;
    const t = clamp((wx * vx + wy * vy) / (vx * vx + vy * vy || 1), 0, 1);
    return Math.hypot(px - (a.x + vx * t), py - (a.y + vy * t));
  }

  function build(seed, tierKey) {
    const t0 = performance.now();
    const sel = CORE.selectPois(seed, tierKey);
    const W = sel.w, H = sel.h;
    const height = sel.heightField;
    const tiles = new Uint8Array(W * H).fill(GRASS);
    const occ = new Uint8Array(W * H);
    const wall = sel.wall ? sel.wallPoly.map(p => ({
      x: p.x * W, y: p.y * H
    })) : null;
    const inside = (x, y) => wall ? pointInPoly(wall, x + 0.5, y + 0.5) : true;
    const hcell = (x, y) => {
      const gx = clamp(Math.floor(x / height.cell), 0, height.w - 1);
      const gy = clamp(Math.floor(y / height.cell), 0, height.h - 1);
      return gy * height.w + gx;
    };
    const hlevel = (x, y) => height.heightLevel[hcell(x, y)];
    const town = (() => {
      let best = null;
      for (let gy = 0; gy < height.h; gy++) {
        for (let gx = 0; gx < height.w; gx++) {
          if (!height.buildable[gy * height.w + gx]) continue;
          const d = Math.hypot((gx + 0.5) / height.w - 0.5,
            (gy + 0.5) / height.h - 0.48);
          if (!best || d < best.d) best = { gx, gy, d };
        }
      }
      if (!best) return { x: Math.round(W * 0.5), y: Math.round(H * 0.48) };
      return {
        x: Math.round((best.gx + 0.5) * height.cell),
        y: Math.round((best.gy + 0.5) * height.cell)
      };
    })();
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 :
      tiles[y * W + x];
    const set = (x, y, v) => {
      if (x >= 0 && y >= 0 && x < W && y < H) tiles[y * W + x] = v;
    };
    const raster = (pts, width, value, cond) => {
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s], b = pts[s + 1];
        const x0 = Math.floor(Math.min(a.x, b.x) - width - 1);
        const x1 = Math.ceil(Math.max(a.x, b.x) + width + 1);
        const y0 = Math.floor(Math.min(a.y, b.y) - width - 1);
        const y1 = Math.ceil(Math.max(a.y, b.y) + width + 1);
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (x < 0 || y < 0 || x >= W || y >= H) continue;
            if (distSeg(x + 0.5, y + 0.5, a, b) <= width / 2) {
              if (!cond || cond(x, y)) tiles[y * W + x] = value;
            }
          }
        }
      }
    };
    const fillRect = (x, y, w, h, v) => {
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) set(xx, yy, v);
      }
    };
    const clearGate = (g) => {
      for (let yy = Math.floor(g.y - 3); yy <= Math.ceil(g.y + 3); yy++) {
        for (let xx = Math.floor(g.x - 3); xx <= Math.ceil(g.x + 3); xx++) {
          if (Math.hypot(xx + 0.5 - g.x, yy + 0.5 - g.y) < 3.2) {
            if (at(xx, yy) === WALL) set(xx, yy, ROAD);
          }
        }
      }
    };

    if (sel.river) {
      const pts = [];
      for (let x = -1; x <= W + 1; x += 4) {
        pts.push({ x: x, y: H * 0.94 + Math.sin(x * 0.11) * 1.5 });
      }
      raster(pts, 5, WATER, null);
    }

    const gates = [];
    if (sel.wall) {
      for (let i = 0; i < wall.length; i++) {
        const a = wall[i], b = wall[(i + 1) % wall.length];
        raster([a, b], 2.2, WALL, null);
      }
      const count = tierKey === 'kleinstadt' ? 2 : 3;
      for (const g of sel.gates.slice(0, count)) {
        gates.push({ x: g.x * W, y: g.y * H, name: g.name,
          heightLevel: g.heightLevel });
      }
      for (const g of gates) {
        clearGate(g);
        raster([{ x: town.x, y: town.y }, { x: g.x, y: g.y }], 4,
          ROAD, null);
      }
    }

    const pois = [];
    let placeFailed = 0;
    const validSpot = (x0, y0, w, h, type, outside) => {
      if (x0 < 1 || y0 < 1 || x0 + w > W - 1 || y0 + h > H - 1) {
        return false;
      }
      const pavedOk = type === 'castle' || type === 'cathedral' ||
        type === 'monastery';
      for (let yy = y0; yy < y0 + h; yy++) {
        for (let xx = x0; xx < x0 + w; xx++) {
          const t = at(xx, yy);
          if (t !== GRASS && t !== GARDEN && t !== ROAD &&
              !(pavedOk && t === PLAZA)) {
            return false;
          }
          if (occ[yy * W + xx]) return false;
          if (sel.wall && !outside && !inside(xx, yy)) {
            return false;
          }
        }
      }
      if (!pavedOk && !height.buildable[hcell(x0 + w / 2, y0 + h / 2)]) {
        return false;
      }
      return true;
    };
    const placePoi = (p) => {
      const fallback = SIZES[p.type] || [5, 5];
      const w = p.w || fallback[0], h = p.h || fallback[1];
      const close = p.close || { w: w, h: h };
      const rw = Math.max(w, close.w), rh = Math.max(h, close.h);
      let px = Math.round(p.anchor.x * W - rw / 2);
      let py = Math.round(p.anchor.y * H - rh / 2);
      px = clamp(px, 1, W - rw - 1);
      py = clamp(py, 1, H - rh - 1);
      const big = p.type === 'castle' || p.type === 'cathedral' ||
        p.type === 'monastery';
      const box = (x0, y0) => ({
        bx: x0 + Math.floor((rw - w) / 2),
        by: y0 + Math.floor((rh - h) / 2)
      });
      const centerBuildable = (x0, y0) => {
        const b = box(x0, y0);
        const i = hcell(b.bx + Math.floor(w / 2),
          b.by + Math.floor(h / 2));
        return !!height.buildable[i];
      };
      let best = null;
      let bestScore = -Infinity;
      const consider = (x0, y0) => {
        if (!validSpot(x0, y0, rw, rh, p.type, p.outside)) return;
        if (big && !centerBuildable(x0, y0)) return;
        const b = box(x0, y0);
        let lvl = 0, waterNear = 0;
        for (let yy = b.by; yy < b.by + h; yy += 2) {
          for (let xx = b.bx; xx < b.bx + w; xx += 2) {
            const i = hcell(xx, yy);
            lvl += height.heightLevel[i];
            if (height.water[i] ||
                height.classes[i] === 'sumpf') waterNear++;
          }
        }
        let score = -Math.hypot(x0 - px, y0 - py);
        if (big) {
          const ci = hcell(b.bx + Math.floor(w / 2),
            b.by + Math.floor(h / 2));
          score += height.heightLevel[ci] * 40 + lvl * 2;
        }
        if (p.type === 'market') score += lvl * 3;
        if (p.type === 'harbor' || p.type === 'watermill') {
          score += waterNear * 3 - lvl * 2;
        }
        if (score > bestScore) {
          bestScore = score;
          best = { x: x0, y: y0 };
        }
      };
      consider(px, py);
      if (!best) {
        const limit = Math.max(big ? 14 : 10,
          Math.ceil(Math.max(rw, rh) / 2) + 4);
        const step = Math.max(rw, rh) >= 18 ? 2 : 1;
        for (let ry = -limit; ry <= limit; ry += step) {
          for (let rx = -limit; rx <= limit; rx += step) {
            consider(px + rx, py + ry);
          }
        }
      }
      if (!best) {
        for (let y0 = 1; y0 <= H - rh - 1; y0++) {
          for (let x0 = 1; x0 <= W - rw - 1; x0++) {
            consider(x0, y0);
          }
        }
      }
      if (!best) placeFailed++;
      const rx = best ? best.x : px;
      const ry = best ? best.y : py;
      const b = box(rx, ry);
      const closeTile = CLOSE_TILE[p.closeKind] || PLAZA;
      fillRect(rx, ry, rw, rh, closeTile);
      fillRect(b.bx, b.by, w, h, TILE[p.type]);
      let maxLevel = 0, minLevel = 9;
      for (let yy = ry; yy < ry + rh; yy++) {
        for (let xx = rx; xx < rx + rw; xx++) {
          occ[yy * W + xx] = 1;
          const lvl = hlevel(xx, yy);
          if (lvl > maxLevel) maxLevel = lvl;
          if (lvl < minLevel) minLevel = lvl;
        }
      }
      const centerLevel = hlevel(b.bx + Math.floor(w / 2),
        b.by + Math.floor(h / 2));
      const poi = {
        type: p.type, primary: p.primary, x: b.bx, y: b.by, w, h,
        rx, ry, rw, rh, closeKind: p.closeKind || 'plaza',
        outside: !!p.outside, sector: p.sector, faith: p.faith,
        ax: p.anchor.x, ay: p.anchor.y,
        heightLevel: centerLevel, maxHeightLevel: maxLevel,
        minHeightLevel: minLevel,
        height: centerLevel * height.cell
      };
      pois.push(poi);
      return true;
    };
    const placeOrder = sel.pois.map((p, i) => ({ p, i })).sort((a, b) => {
      const rank = (p) => {
        if (p.type === 'market') return 0;
        if (p.primary) return 1;
        if (p.type === 'castle' || p.type === 'cathedral') return 2;
        if (p.type === 'monastery') return 3;
        if (p.type === 'sidemarket') return 4;
        if (CORE.CATALOG[p.type].worship) return 5;
        if (p.type === 'watermill' || p.type === 'windmill' ||
            p.type === 'harbor') return 7;
        return 6;
      };
      const d = rank(a.p) - rank(b.p);
      return d || a.i - b.i;
    });
    for (const item of placeOrder) placePoi(item.p);

    const lanes = [];
    const diagonals = [];
    const roadRng = CORE.rng32(seed * 3571 + 23);
    const cx = town.x;
    const cy = town.y;
    if (!sel.wall) {
      const hw = Math.round(W * 0.18), hh = Math.round(H * 0.18);
      raster([{ x: cx - hw, y: cy }, { x: cx + hw, y: cy }], 2, ROAD,
        (x, y) => inside(x, y) && at(x, y) === GRASS);
      lanes.push({ axis: 'h', pos: cy, start: cx - hw, end: cx + hw, w: 2 });
      raster([{ x: cx, y: cy - hh }, { x: cx, y: cy + hh }], 2, ROAD,
        (x, y) => inside(x, y) && at(x, y) === GRASS);
      lanes.push({ axis: 'v', pos: cx, start: cy - hh, end: cy + hh, w: 2 });
    }
    const roadTiles = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (at(x, y) === ROAD) roadTiles.push({ x, y });
      }
    }
    const branchCount = tierKey === 'grossstadt' ? 40 :
      (tierKey === 'stadt' ? 24 : (tierKey === 'kleinstadt' ? 12 :
        (tierKey === 'dorf' ? 6 : 2)));
    for (let i = 0; i < branchCount && roadTiles.length; i++) {
      const startTile = roadTiles[Math.floor(roadRng() * roadTiles.length)];
      const axis = roadRng() < 0.5 ? 'h' : 'v';
      const dir = roadRng() < 0.5 ? 1 : -1;
      const len = Math.round((axis === 'h' ? W : H) *
        (0.12 + roadRng() * 0.2));
      const a = axis === 'h'
        ? { x: startTile.x, y: startTile.y }
        : { x: startTile.x, y: startTile.y };
      const b = axis === 'h'
        ? { x: Math.max(1, Math.min(W - 2, a.x + dir * len)), y: a.y }
        : { x: a.x, y: Math.max(1, Math.min(H - 2, a.y + dir * len)) };
      raster([a, b], 2, ROAD, (x, y) => inside(x, y) &&
        (at(x, y) === GRASS || at(x, y) === GARDEN));
      lanes.push({ axis, pos: axis === 'h' ? a.y : a.x,
        start: axis === 'h' ? Math.min(a.x, b.x) : Math.min(a.y, b.y),
        end: axis === 'h' ? Math.max(a.x, b.x) : Math.max(a.y, b.y), w: 2 });
      roadTiles.push({ x: b.x, y: b.y });
      if (roadRng() < 0.35) {
        const turnAxis = axis === 'h' ? 'v' : 'h';
        const turnDir = roadRng() < 0.5 ? 1 : -1;
        const turnLen = Math.round((turnAxis === 'h' ? W : H) *
          (0.05 + roadRng() * 0.12));
        const c = turnAxis === 'h'
          ? { x: Math.max(1, Math.min(W - 2, b.x + turnDir * turnLen)), y: b.y }
          : { x: b.x, y: Math.max(1, Math.min(H - 2, b.y + turnDir * turnLen)) };
        raster([b, c], 2, ROAD, (x, y) => inside(x, y) &&
          (at(x, y) === GRASS || at(x, y) === GARDEN));
        lanes.push({ axis: turnAxis, pos: turnAxis === 'h' ? b.y : b.x,
          start: turnAxis === 'h' ? Math.min(b.x, c.x) : Math.min(b.y, c.y),
          end: turnAxis === 'h' ? Math.max(b.x, c.x) : Math.max(b.y, c.y), w: 2 });
      }
    }
    const diagCount = tierKey === 'grossstadt' ? 4 :
      (tierKey === 'stadt' ? 3 : 2);
    for (let i = 0; i < diagCount; i++) {
      if (!roadTiles.length) break;
      const a = roadTiles[Math.floor(roadRng() * roadTiles.length)];
      const b = {
        x: Math.round(W * (0.18 + roadRng() * 0.6)),
        y: Math.round(H * (0.18 + roadRng() * 0.6))
      };
      raster([{ x: a.x, y: a.y }, b], 2, ROAD, (x, y) => inside(x, y) &&
        (at(x, y) === GRASS || at(x, y) === GARDEN));
      diagonals.push([{ x: a.x, y: a.y }, b]);
    }
    const carvePath = (poi) => {
      if (poi.type === 'market' || poi.type === 'green') return;
      let best = null;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (at(x, y) !== ROAD) continue;
          const d = Math.abs(x - (poi.x + poi.w / 2)) +
            Math.abs(y - (poi.y + poi.h / 2));
          if (!best || d < best.d) best = { x: x, y: y, d: d };
        }
      }
      if (!best) return;
      let x = Math.round(poi.x + poi.w / 2);
      let y = Math.round(poi.y + poi.h / 2);
      while (x !== best.x) {
        x += x < best.x ? 1 : -1;
        const tt = at(x, y);
        if (tt === GRASS || tt === GARDEN || tt === WALL || tt === OUT) {
          set(x, y, ROAD);
        }
      }
      while (y !== best.y) {
        y += y < best.y ? 1 : -1;
        const tt = at(x, y);
        if (tt === GRASS || tt === GARDEN || tt === WALL || tt === OUT) {
          set(x, y, ROAD);
        }
      }
      let adj = false;
      for (let yy = poi.y; yy < poi.y + poi.h; yy++) {
        for (let xx = poi.x; xx < poi.x + poi.w; xx++) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (at(xx + dx, yy + dy) === ROAD) adj = true;
          }
        }
      }
      if (!adj) {
        set(poi.x + poi.w, Math.floor(poi.y + poi.h / 2), ROAD);
      }
    };
    for (const p of pois) carvePath(p);

    const houses = [];
    const houseRng = CORE.rng32(seed * 104729 + 13);
    let housesWanted = sel.houses[1];
    const canHouse = (x0, y0, sx, sy) => {
      if (x0 < 0 || y0 < 0 || x0 + sx > W || y0 + sy > H) {
        return false;
      }
      for (let y = y0; y < y0 + sy; y++) {
        for (let x = x0; x < x0 + sx; x++) {
          if (!inside(x, y)) return false;
          const t = at(x, y);
          if (t !== GRASS && t !== GARDEN) return false;
          if (occ[y * W + x]) return false;
          if (height.cliff[hcell(x, y)]) return false;
        }
      }
      return true;
    };
    const placeHouse = (x0, y0, sx, sy, dir, house, single) => {
      for (let y = y0; y < y0 + sy; y++) {
        for (let x = x0; x < x0 + sx; x++) {
          set(x, y, HOUSE);
          occ[y * W + x] = 1;
        }
      }
      houses.push({ x: x0, y: y0, w: sx, h: sy, dir: dir,
        kit: house.name, front: house.front, depth: house.depth,
        single: !!single });
    };
    const reserveRing = (x0, y0, sx, sy) => {
      for (let y = y0 - 1; y <= y0 + sy; y++) {
        for (let x = x0 - 1; x <= x0 + sx; x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          if (x >= x0 && x < x0 + sx && y >= y0 && y < y0 + sy) {
            continue;
          }
          occ[y * W + x] = 1;
        }
      }
    };
    const roadFrontage = (x0, y0, sx, sy, dir) => {
      if (dir === 'N' || dir === 'S') {
        const ry = dir === 'N' ? y0 + sy : y0 - 1;
        for (let x = x0; x < x0 + sx; x++) {
          if (at(x, ry) !== ROAD && at(x, ry) !== PLAZA) return false;
        }
      } else {
        const rx = dir === 'W' ? x0 + sx : x0 - 1;
        for (let y = y0; y < y0 + sy; y++) {
          if (at(rx, y) !== ROAD && at(rx, y) !== PLAZA) return false;
        }
      }
      return true;
    };
    const houseBox = (rx, ry, dir, house) => {
      const fw = house.front, hd = house.depth;
      if (dir === 'N') return [rx, ry - hd, fw, hd];
      if (dir === 'S') return [rx, ry + 1, fw, hd];
      if (dir === 'W') return [rx - hd, ry, hd, fw];
      return [rx + 1, ry, hd, fw];
    };
    const singleQuota = Math.min(30, Math.round(housesWanted * 0.12));
    let singlesPlaced = 0;
    let singleTries = 0;
    while (singlesPlaced < singleQuota && singleTries < 5000) {
      singleTries++;
      const rx = 1 + Math.floor(houseRng() * (W - 2));
      const ry = 1 + Math.floor(houseRng() * (H - 2));
      if (at(rx, ry) !== ROAD) continue;
      const dir = ['N', 'S', 'W', 'E'][Math.floor(houseRng() * 4)];
      const house = pickHouse(houseRng, true);
      const box = houseBox(rx, ry, dir, house);
      const x0 = box[0], y0 = box[1], sx = box[2], sy = box[3];
      if (!canHouse(x0, y0, sx, sy)) continue;
      if (!roadFrontage(x0, y0, sx, sy, dir)) continue;
      let ringOk = true;
      for (let y = y0 - 1; y <= y0 + sy && ringOk; y++) {
        for (let x = x0 - 1; x <= x0 + sx; x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          if (x >= x0 && x < x0 + sx && y >= y0 && y < y0 + sy) {
            continue;
          }
          if (at(x, y) === HOUSE || occ[y * W + x]) {
            ringOk = false;
            break;
          }
        }
      }
      if (!ringOk) continue;
      placeHouse(x0, y0, sx, sy, dir, house, true);
      reserveRing(x0, y0, sx, sy);
      singlesPlaced++;
    }
    const placeRow = (lane, dir) => {
      const roadA = lane.pos - Math.floor(lane.w / 2);
      const roadB = roadA + lane.w - 1;
      const start = lane.start, end = lane.end;
      let t = start;
      while (t < end - 4) {
        if (houses.length >= housesWanted) break;
        const house = pickHouse(houseRng, false);
        const fw = house.front, hd = house.depth;
        let x0, y0, sx, sy;
        if (lane.axis === 'h') {
          x0 = t;
          y0 = dir === 'N' ? roadA - hd : roadB + 1;
          sx = fw; sy = hd;
        } else {
          x0 = dir === 'W' ? roadA - hd : roadB + 1;
          y0 = t;
          sx = hd; sy = fw;
        }
        if (canHouse(x0, y0, sx, sy) &&
            roadFrontage(x0, y0, sx, sy, dir)) {
          placeHouse(x0, y0, sx, sy, dir, house, false);
          t += fw + 1;
        } else t++;
        if (houses.length >= housesWanted) break;
      }
    };
    for (const lane of lanes) {
      if (lane.axis === 'h') {
        placeRow(lane, 'N');
        placeRow(lane, 'S');
      } else {
        placeRow(lane, 'W');
        placeRow(lane, 'E');
      }
      if (houses.length >= housesWanted) break;
    }

    for (let y = 1; y < H - 1 && houses.length < housesWanted; y++) {
      for (let x = 1; x < W - 1 && houses.length < housesWanted; x++) {
        if (at(x, y) !== ROAD) continue;
        for (const dir of ['N', 'S', 'W', 'E']) {
          if (houses.length >= housesWanted) break;
          const house = pickHouse(houseRng, false);
          const box = houseBox(x, y, dir, house);
          const x0 = box[0], y0 = box[1], sx = box[2], sy = box[3];
          if (!canHouse(x0, y0, sx, sy)) continue;
          if (!roadFrontage(x0, y0, sx, sy, dir)) continue;
          placeHouse(x0, y0, sx, sy, dir, house, false);
        }
      }
    }

    let garden = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!inside(x, y)) continue;
        if (at(x, y) === GRASS) { set(x, y, GARDEN); garden++; }
        else if (at(x, y) === GARDEN) garden++;
      }
    }
    const trees = [];
    const rng = CORE.rng32(seed * 31 + 7);
    let tries = 0;
    while (trees.length < Math.min(30, Math.max(4, Math.floor(W * H / 350))) &&
      tries < 800) {
      tries++;
      const x = Math.floor(rng() * W);
      const y = Math.floor(rng() * H);
      if (at(x, y) === GARDEN && !occ[y * W + x]) trees.push({ x, y });
    }

    let overlaps = 0, doorBad = 0, poiBad = 0;
    for (const h of houses) {
      if (!inside(h.x, h.y)) doorBad++;
      const cx = h.x + Math.floor(h.w / 2);
      const cy = h.y + Math.floor(h.h / 2);
      const door = h.dir === 'N' ? { x: cx, y: h.y + h.h }
        : h.dir === 'S' ? { x: cx, y: h.y - 1 }
          : h.dir === 'W' ? { x: h.x + h.w, y: cy }
            : { x: h.x - 1, y: cy };
      const t = at(door.x, door.y);
      if (t !== ROAD && t !== PLAZA) doorBad++;
    }
    for (const p of pois) {
      if (p.type === 'market' || p.type === 'green') continue;
      let ok = false;
      for (let y = p.y; y < p.y + p.h && !ok; y++) {
        for (let x = p.x; x < p.x + p.w; x++) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (at(x + dx, y + dy) === ROAD) ok = true;
          }
        }
      }
      if (!ok) poiBad++;
    }
    const hash = CORE.hashString(JSON.stringify({
      seed, tierKey, pois: pois.map(p => [p.type, p.x, p.y]),
      houses: houses.map(h => [h.x, h.y, h.w, h.h]),
      height: sel.heightGrid,
      h: Array.from(sel.heightLevel).filter((v, i) => i % 7 === 0).join(''),
      m: Array.from(tiles)
    }));
    return {
      W, H, tiles, wall, gates, river: sel.river, laneCount: lanes.length,
      pois, houses, trees, primary: sel.primary,
      tier: sel.tier, tierName: sel.tierName,
      faith: sel.faith, nation: sel.nation, bishopSeat: sel.bishopSeat,
      counts: sel.counts, perType: sel.perType,
      height: sel.height, heightLevel: sel.heightLevel,
      classes: sel.classes, steepness: sel.steepness,
      buildable: sel.buildable, cliff: sel.cliff,
      heightField: sel.heightField, heightGrid: sel.heightGrid,
      maxBuildableLevel: sel.maxBuildableLevel,
      wallPoly: sel.wallPoly, gateInfo: sel.gates,
      budgetLeft: sel.budgetLeft, budget: sel.budget,
      houseRange: sel.houses, gardenFraction: garden / Math.max(1, W * H),
      overlaps, doorBad, poiBad, placeFailed,
      buildMs: performance.now() - t0, hash
    };
  }

  function resize() {
    const w = canvas.clientWidth || 900;
    const h = canvas.clientHeight || 800;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
    }
  }

  function fit(plan) {
    const s = Math.min((canvas.width - 20) / plan.W,
      (canvas.height - 50) / plan.H);
    return { s, ox: (canvas.width - plan.W * s) / 2,
      oy: (canvas.height - plan.H * s) / 2 };
  }

  function colors() {
    return {
      [OUT]: '#263b24', [GRASS]: '#3f6132', [WATER]: '#2d5c82',
      [WALL]: '#77736d', [ROAD]: '#8f8064', [PLAZA]: '#b2a17c',
      [HOUSE]: '#8a5a3a', [GARDEN]: '#4f7a3f', [CASTLE]: '#6f6a63',
      [CATHEDRAL]: '#56627a', [CHURCH]: '#7b6f86', [GUILDHALL]: '#8a6a4a',
      [MILL]: '#8b6b4a', [WINDMILL]: '#9a8a6a', [CHAPEL]: '#8a7f9a',
      [GREEN]: '#6c9a52', [SIDEMARKET]: '#a99770',
      [MONASTERY]: '#7d7a86', [HARBOR]: '#6d7f8a',
      [SHRINE]: '#8a7f9a', [CLOSE]: '#5d7a58', [TOWNHALL]: '#8f7a52',
      [INN]: '#9a6a4a', [HOSPITAL]: '#7a8a8a', [BATHHOUSE]: '#6f8a92',
      [GRANARY]: '#9a8a5a', [WAREHOUSE]: '#7d7468'
    };
  }

  const HEIGHT_COLORS = ['#2d5c82', '#57705a', '#648f4c', '#9a8f52',
    '#8f8478'];
  const HEIGHT_NAMES = ['Wasser', 'Sumpf', 'Ebene', 'Hügel', 'Fels'];

  function drawHeightTop(plan, s, ox, oy) {
    const f = plan.heightField;
    const cell = f.cell * s;
    const col = colors();
    for (let gy = 0; gy < f.h; gy++) {
      for (let gx = 0; gx < f.w; gx++) {
        const lvl = f.heightLevel[gy * f.w + gx];
        ctx.fillStyle = HEIGHT_COLORS[lvl];
        ctx.fillRect(ox + gx * cell, oy + gy * cell,
          cell + 0.4, cell + 0.4);
      }
    }
    for (let y = 0; y < plan.H; y++) {
      for (let x = 0; x < plan.W; x++) {
        const t = plan.tiles[y * plan.W + x];
        if (t === GRASS || t === GARDEN || t === HOUSE) continue;
        ctx.fillStyle = col[t] || '#101216';
        ctx.fillRect(ox + x * s, oy + y * s, s + 0.2, s + 0.2);
      }
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(18,26,18,.6)';
    for (let gy = 0; gy < f.h; gy++) {
      for (let gx = 0; gx < f.w; gx++) {
        const i = gy * f.w + gx;
        if (gx + 1 < f.w && f.heightLevel[i] !==
            f.heightLevel[i + 1]) {
          const x = ox + (gx + 1) * cell;
          ctx.beginPath();
          ctx.moveTo(x, oy + gy * cell);
          ctx.lineTo(x, oy + (gy + 1) * cell);
          ctx.stroke();
        }
        if (gy + 1 < f.h && f.heightLevel[i] !==
            f.heightLevel[i + f.w]) {
          const y = oy + (gy + 1) * cell;
          ctx.beginPath();
          ctx.moveTo(ox + gx * cell, y);
          ctx.lineTo(ox + (gx + 1) * cell, y);
          ctx.stroke();
        }
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    for (let gx = 0; gx <= f.w; gx++) {
      ctx.beginPath();
      ctx.moveTo(ox + gx * cell, oy);
      ctx.lineTo(ox + gx * cell, oy + plan.H * s);
      ctx.stroke();
    }
    for (let gy = 0; gy <= f.h; gy++) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + gy * cell);
      ctx.lineTo(ox + plan.W * s, oy + gy * cell);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,120,90,.8)';
    for (let gy = 0; gy < f.h; gy++) {
      for (let gx = 0; gx < f.w; gx++) {
        if (!f.cliff[gy * f.w + gx]) continue;
        const x = ox + (gx + 0.5) * cell;
        const y = oy + (gy + 0.5) * cell;
        ctx.beginPath();
        ctx.moveTo(x - 3, y - 3);
        ctx.lineTo(x + 3, y + 3);
        ctx.moveTo(x + 3, y - 3);
        ctx.lineTo(x - 3, y + 3);
        ctx.stroke();
      }
    }
  }

  function drawHeightLegend(plan, ox, oy) {
    let ly = oy;
    ctx.fillStyle = 'rgba(11,13,16,.75)';
    ctx.fillRect(ox - 4, oy - 4, 132, 78);
    ctx.font = '10px Consolas, monospace';
    for (let lvl = 0; lvl < 5; lvl++) {
      ctx.fillStyle = HEIGHT_COLORS[lvl];
      ctx.fillRect(ox, ly, 13, 10);
      ctx.strokeStyle = 'rgba(0,0,0,.5)';
      ctx.strokeRect(ox, ly, 13, 10);
      ctx.fillStyle = '#e8f0f8';
      ctx.fillText(lvl + ' ' + HEIGHT_NAMES[lvl], ox + 18, ly + 9);
      ly += 13;
    }
    const hi = plan.heightField;
    let best = 0;
    for (let i = 0; i < hi.buildable.length; i++) {
      if (hi.buildable[i] && hi.heightLevel[i] > best) {
        best = hi.heightLevel[i];
      }
    }
    ctx.fillStyle = '#ffd76a';
    ctx.fillText('max. bebaubar h' + best, ox + 18, ly + 9);
  }

  function drawTop(plan) {
    const { s, ox, oy } = fit(plan);
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const col = colors();
    if (state.height) {
      drawHeightTop(plan, s, ox, oy);
    } else {
      for (let y = 0; y < plan.H; y++) {
        for (let x = 0; x < plan.W; x++) {
          const t = plan.tiles[y * plan.W + x];
          ctx.fillStyle = col[t] || '#101216';
          ctx.fillRect(ox + x * s, oy + y * s, s + 0.3, s + 0.3);
        }
      }
    }
    const roof = ['#b96a3f', '#c47a45', '#a85f3a', '#d08a4e'];
    for (const h of plan.houses) {
      ctx.fillStyle = roof[(h.x + h.y) % roof.length];
      ctx.fillRect(ox + h.x * s, oy + h.y * s, h.w * s, h.h * s);
      ctx.strokeStyle = 'rgba(30,20,10,.4)';
      ctx.strokeRect(ox + h.x * s, oy + h.y * s, h.w * s, h.h * s);
    }
    if (state.height) {
      ctx.strokeStyle = '#8f8a80';
      ctx.lineWidth = Math.max(2, s * 0.6);
      if (plan.wall) {
        ctx.beginPath();
        for (let i = 0; i < plan.wall.length; i++) {
          const x = ox + plan.wall[i].x * s;
          const y = oy + plan.wall[i].y * s;
          if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      for (const g of plan.gates) {
        ctx.fillStyle = '#ffd76a';
        ctx.fillRect(ox + g.x * s - 3, oy + g.y * s - 3, 6, 6);
      }
    }
    ctx.font = '11px Consolas, monospace';
    for (let i = 0; i < plan.pois.length; i++) {
      const p = plan.pois[i];
      ctx.fillStyle = p.primary ? '#ffd76a' : '#f0e2c4';
      ctx.beginPath();
      ctx.arc(ox + (p.x + p.w / 2) * s, oy + (p.y + p.h / 2) * s,
        Math.max(3, s * 0.8), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0e2c4';
      ctx.fillText(LABEL[p.type] + ' h' + p.heightLevel,
        ox + (p.x + p.w / 2) * s + 6,
        oy + (p.y + p.h / 2) * s + 4 + (i % 2 ? 11 : 0));
    }
    ctx.fillStyle = '#dce6f2';
    ctx.font = '12px Consolas, monospace';
    ctx.fillText(plan.tierName + ' · Seed ' + state.seed + ' · ' +
      plan.houses.length + ' Häuser · ' + plan.pois.length + ' POIs · ' +
      plan.faith + (state.height ? ' · Höhen-Debug' : ''),
      ox, oy - 10);
    if (state.height) drawHeightLegend(plan, ox + 8, oy + 8);
  }

  function isoP(plan, x, y, z, s, cx, cy) {
    return [cx + (x - y) * s,
      cy + ((x + y) - (plan.W + plan.H) / 2) * s * 0.5 - z * s * 0.62];
  }

  function drawIso(plan) {
    const s = Math.min((canvas.width - 20) / (plan.W * 2.1),
      (canvas.height - 50) / (plan.H * 0.8));
    const cx = canvas.width * 0.5, cy = canvas.height * 0.52;
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const col = colors();
    for (let y = 0; y < plan.H; y++) {
      for (let x = 0; x < plan.W; x++) {
        const t = plan.tiles[y * plan.W + x];
        if (t === HOUSE) continue;
        const a = isoP(plan, x, y, 0, s, cx, cy);
        const b = isoP(plan, x + 1, y, 0, s, cx, cy);
        const c = isoP(plan, x + 1, y + 1, 0, s, cx, cy);
        const d = isoP(plan, x, y + 1, 0, s, cx, cy);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
        ctx.lineTo(d[0], d[1]); ctx.closePath();
        ctx.fillStyle = col[t] || '#101216'; ctx.fill();
      }
    }
    const objs = [];
    for (let y = 0; y < plan.H; y++) {
      for (let x = 0; x < plan.W; x++) {
        if (plan.tiles[y * plan.W + x] !== WALL) continue;
        objs.push({ d: x + y, fn: () => drawBox(plan, x, y, 1, 1,
          0, 5.2, 5.2, '#8b867c', '#625f59', s, cx, cy) });
      }
    }
    for (const h of plan.houses) {
      objs.push({ d: h.x + h.w / 2 + h.y + h.h / 2,
        fn: () => drawBox(plan, h.x, h.y, h.w, h.h, 0, 4.2, 5.4,
          ['#b96a3f', '#c47a45', '#a85f3a', '#d08a4e'][(h.x + h.y) % 4],
          '#c9b89a', s, cx, cy) });
    }
    const pcol = { castle: '#8d8476', cathedral: '#56627a',
      church: '#7b6f86', market: '#b2a17c', sidemarket: '#a99770',
      green: '#6c9a52', chapel: '#8a7f9a', monastery: '#7d7a86',
      harbor: '#6d7f8a', shrine: '#8a7f9a', guildhall: '#8a6a4a',
      townhall: '#8f7a52', inn: '#9a6a4a', hospital: '#7a8a8a',
      bathhouse: '#6f8a92', granary: '#9a8a5a', warehouse: '#7d7468',
      watermill: '#8b6b4a', windmill: '#9a8a6a' };
    for (const p of plan.pois) {
      const h = p.type === 'cathedral' ? 8 : (p.type === 'castle' ? 5.5 :
        (p.type === 'monastery' ? 6 : 4.5));
      objs.push({ d: p.x + p.w / 2 + p.y + p.h / 2 + 0.1,
        fn: () => drawBox(plan, p.x, p.y, p.w, p.h, 0, h, h,
          pcol[p.type] || '#8a6a4a', '#5b5b5b', s, cx, cy) });
    }
    objs.sort((a, b) => a.d - b.d);
    for (const o of objs) o.fn();
    ctx.fillStyle = '#dce6f2';
    ctx.font = '12px Consolas, monospace';
    const lab = isoP(plan, 4, plan.H + 2, 0, s, cx, cy);
    ctx.fillText(plan.tierName + ' · ISO · ' + plan.houses.length +
      ' Häuser', lab[0], lab[1]);
  }

  function drawBox(plan, x, y, w, d, z0, z1, roofH, top, side, s, cx, cy) {
    const A0 = isoP(plan, x, y, z0, s, cx, cy);
    const B0 = isoP(plan, x + w, y, z0, s, cx, cy);
    const C0 = isoP(plan, x + w, y + d, z0, s, cx, cy);
    const D0 = isoP(plan, x, y + d, z0, s, cx, cy);
    const A1 = isoP(plan, x, y, z1, s, cx, cy);
    const B1 = isoP(plan, x + w, y, z1, s, cx, cy);
    const C1 = isoP(plan, x + w, y + d, z1, s, cx, cy);
    const D1 = isoP(plan, x, y + d, z1, s, cx, cy);
    const poly = (pts, fill) => {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    poly([D0, C0, C1, D1], side);
    poly([B0, C0, C1, B1], side);
    poly([A1, B1, C1, D1], top);
    if (roofH > z1) {
      const R = isoP(plan, x + w / 2, y + d / 2, roofH, s, cx, cy);
      poly([A1, B1, R], top);
      poly([B1, C1, R], top);
      poly([C1, D1, R], top);
      poly([D1, A1, R], top);
    }
  }

  function draw() {
    resize();
    if (state.view === 'top') drawTop(plan); else drawIso(plan);
    const k = plan;
    $('stats').textContent =
      'Tier: ' + k.tierName + '\n' +
      'Karte: ' + k.W + '×' + k.H + '\n' +
      'Hausziel: ' + k.houseRange[0] + '–' + k.houseRange[1] + '\n' +
      'Gebaut: ' + k.houses.length + ' Häuser\n' +
      'POIs: ' + k.pois.length + '  ·  Primär ' +
      LABEL[k.primary.type] + '\n' +
      'Märkte: ' + k.counts.marketMain + '+' + k.counts.marketSide +
      '  ·  Kult ' + k.counts.worship + ' (' + k.faith + ')\n' +
      'Klöster: ' + k.counts.monastery + '  ·  Burg/Kathedrale ' +
      k.counts.castle + '/' + k.counts.cathedral + '\n' +
      'Höhe: max bebaubar h' + k.maxBuildableLevel + '\n' +
      'Footprint: Kit + Close/Platz\n' +
      'Budget übrig: ' + k.budgetLeft + '\n' +
      'Gärten: ' + (k.gardenFraction * 100).toFixed(1) + ' %\n' +
      'Hash: ' + k.hash;
    $('listbody').textContent = k.pois.map(p =>
      (p.primary ? '★ ' : '  ') + LABEL[p.type].padEnd(13) +
      (p.w + '×' + p.h).padEnd(7) + ('+' + p.rw + '×' + p.rh).padEnd(9) +
      p.sector.padEnd(10) + 'h' + p.heightLevel +
      (p.faith ? '  ' + p.faith : '')
    ).join('\n') + '\n\nPrimär: ' + LABEL[k.primary.type] +
      '\nTüren: ' + (k.doorBad ? k.doorBad + ' schlecht' : 'ok') +
      '\nPOI-Anschluss: ' + (k.poiBad ? k.poiBad + ' fehlt' : 'ok');
  }

  function check(list, name, ok, detail) {
    list.push({ name, ok: !!ok, detail });
  }

  function sameHeight(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a.heightLevel[i] !== b.heightLevel[i]) return false;
    }
    return true;
  }

  function selftest() {
    const out = [];
    let det = true, primaryBad = 0, marketBad = 0, countBad = 0;
    let dupBad = 0, castleBad = 0, marketPosBad = 0, waterBad = 0;
    let houseBad = 0, doorBad = 0, poiBad = 0, heightBad = 0, gateBad = 0;
    let closeBad = 0, reserveBad = 0, sizeBad = 0;
    let insideBad = 0, outsideBad = 0, placeBad = 0, pmBad = 0;
    let houseKitBad = 0, singleBad = 0, workshopBad = 0;
    let singleSeen = 0, workshopSeen = 0;
    const kit = CORE.CATALOG;
    const kitBad = !(kit.market.footprint.indexOf('20×20–30×30') >= 0 &&
      kit.sidemarket.footprint.indexOf('10×10–14×14') >= 0 &&
      kit.cathedral.footprint.indexOf('12×24') >= 0 &&
      kit.cathedral.dims[1] === 24 &&
      kit.castle.footprint.indexOf('Keep 5×5') >= 0 &&
      kit.castle.dims[0] === 13 &&
      kit.church.dims[0] === 8 && kit.church.dims[1] === 10 &&
      kit.guildhall.dims[0] === 6 && kit.guildhall.dims[1] === 8 &&
      kit.marketHall.dims[0] === 8 && kit.marketHall.dims[1] === 12 &&
      kit.townhall.dims[0] === 8 && kit.inn.dims[0] === 6 &&
      kit.hospital.dims[0] === 11 && kit.bathhouse.dims[0] === 5 &&
      kit.granary.dims[0] === 6 && kit.warehouse.dims[0] === 8);
    for (const tier of CORE.ORDER) {
      const lim = CORE.TIERS[tier].counts;
      for (let seed = 1; seed <= 12; seed++) {
        const a = build(seed, tier);
        const b = build(seed, tier);
        if (a.hash !== b.hash) det = false;
        if (!sameHeight(a, b)) det = false;
        if (a.pois.filter(p => p.primary).length !== 1) primaryBad++;
        if (lim.marketMain && a.counts.marketMain !== 1) marketBad++;
        if (a.counts.marketSide < lim.marketSide[0] ||
            a.counts.marketSide > lim.marketSide[1] ||
            a.counts.worship < lim.worship[0] ||
            a.counts.worship > lim.worship[1] ||
            a.counts.monastery < lim.monastery[0] ||
            a.counts.monastery > lim.monastery[1] ||
            a.counts.castle > lim.castle[1] ||
            a.counts.cathedral > lim.cathedral ||
            a.counts.harbor > lim.harbor) {
          countBad++;
        }
        placeBad += a.placeFailed || 0;
        const seen = {};
        for (let pi = 0; pi < a.pois.length; pi++) {
          const p = a.pois[pi];
          seen[p.type] = (seen[p.type] || 0) + 1;
          if (seen[p.type] > 1 && !CORE.REPEATABLE[p.type]) dupBad++;
          if ((p.type === 'castle' || p.type === 'cathedral') &&
              p.heightLevel !== a.maxBuildableLevel) castleBad++;
          if (p.rw < p.w || p.rh < p.h || p.x < p.rx || p.y < p.ry ||
              p.x + p.w > p.rx + p.rw || p.y + p.h > p.ry + p.rh ||
              p.rx < 0 || p.ry < 0 || p.rx + p.rw > a.W ||
              p.ry + p.rh > a.H) {
            closeBad++;
          }
          const isOut = p.type === 'watermill' || p.type === 'windmill';
          if (isOut !== !!p.outside) outsideBad++;
          if (!p.outside && a.wall) {
            for (let yy = p.ry; yy < p.ry + p.rh; yy++) {
              for (let xx = p.rx; xx < p.rx + p.rw; xx++) {
                if (!pointInPoly(a.wall, xx + 0.5, yy + 0.5)) {
                  insideBad++;
                  yy = p.ry + p.rh;
                  break;
                }
              }
            }
          }
          if (p.type === 'market' &&
              (p.w < 20 || p.w > 30 || p.w !== p.h)) sizeBad++;
          if (p.type === 'sidemarket' &&
              (p.w < 10 || p.w > 14 || p.w !== p.h)) sizeBad++;
          for (let pj = 0; pj < pi; pj++) {
            const q = a.pois[pj];
            if (!(p.rx + p.rw <= q.rx || q.rx + q.rw <= p.rx ||
                p.ry + p.rh <= q.ry || q.ry + q.rh <= p.ry)) {
              reserveBad++;
              if ((p.primary && q.type === 'market') ||
                  (q.primary && p.type === 'market')) {
                pmBad++;
              }
            }
          }
        }
        const m = a.pois.find(p => p.type === 'market');
        if (m) {
          const dx = (m.ax - 0.5) / 0.5;
          const dy = (m.ay - 0.48) / 0.5;
          if (Math.hypot(dx, dy) > 0.62 || m.heightLevel < 1) {
            marketPosBad++;
          }
        }
        for (let i = 0; i < a.heightLevel.length; i++) {
          if (a.classes[i] === 'wasser' && a.heightLevel[i] !== 0) {
            waterBad++;
          }
        }
        if (!a.height || !a.heightLevel || !a.classes ||
            a.height.length !== a.heightGrid.w * a.heightGrid.h) {
          heightBad++;
        }
        const gateWanted = a.wall ? (tier === 'kleinstadt' ? 2 : 3) : 0;
        if (a.gates.length !== gateWanted) gateBad++;
        if (a.houses.length > CORE.TIERS[tier].houses[1]) houseBad++;
        for (const h of a.houses) {
          const hk = HOUSE_KITS[h.kit];
          if (!hk || h.front !== hk.front || h.depth < hk.depth[0] ||
              h.depth > hk.depth[1]) {
            houseKitBad++;
          }
          if (h.kit === 'L' || h.kit === 'XL' || h.kit === 'W') {
            singleSeen++;
            if (!h.single) singleBad++;
            if (h.kit === 'W') {
              workshopSeen++;
              if (h.front !== 6 || h.depth !== 6) workshopBad++;
            }
            for (let y = h.y - 1; y <= h.y + h.h; y++) {
              for (let x = h.x - 1; x <= h.x + h.w; x++) {
                if (x < 0 || y < 0 || x >= a.W || y >= a.H) continue;
                if (x >= h.x && x < h.x + h.w && y >= h.y &&
                    y < h.y + h.h) {
                  continue;
                }
                if (a.tiles[y * a.W + x] === HOUSE) singleBad++;
              }
            }
          }
        }
        if (a.doorBad) doorBad++;
        if (a.poiBad) poiBad++;
      }
    }
    const alts = {};
    for (const tier of CORE.ORDER) {
      alts[tier] = {};
      for (let seed = 1; seed <= 60; seed++) {
        alts[tier][CORE.selectPois(seed, tier).primary.type] = true;
      }
    }
    const altReq = [
      ['weiler', ['chapel', 'green']],
      ['dorf', ['church', 'green', 'watermill', 'windmill']],
      ['kleinstadt', ['market', 'castle', 'monastery']],
      ['stadt', ['market', 'castle', 'cathedral']],
      ['grossstadt', ['market', 'castle', 'cathedral', 'harbor']]
    ];
    let altBad = 0;
    for (const req of altReq) {
      for (const type of req[1]) {
        if (!alts[req[0]][type]) altBad++;
      }
    }
    check(out, 'Determinismus', det, null);
    check(out, 'Genau ein Primär-POI', primaryBad === 0, primaryBad);
    check(out, 'Markt ab Kleinstadt', marketBad === 0, marketBad);
    check(out, 'POI-Anzahlen in Spannen', countBad === 0, countBad);
    check(out, 'Duplikate nur erlaubt', dupBad === 0, dupBad);
    check(out, 'Kit-Footprints', !kitBad, null);
    check(out, 'Close/Platz reserviert', closeBad === 0, closeBad);
    check(out, 'Reserven überlappungsfrei', reserveBad === 0, reserveBad);
    check(out, 'Alle POIs in der Wand', insideBad === 0, insideBad);
    check(out, 'Außen-Ausnahmen markiert', outsideBad === 0, outsideBad);
    check(out, 'Kein Placement-Fallback', placeBad === 0, placeBad);
    check(out, 'Primär/Markt getrennt', pmBad === 0, pmBad);
    check(out, 'Marktgrößen 20–30 / 10–14', sizeBad === 0, sizeBad);
    check(out, 'Primär-Alternativen', altBad === 0, altBad);
    check(out, 'Burg/Kathedrale max. bebaubar', castleBad === 0,
      castleBad);
    check(out, 'Markt zentral-hoch', marketPosBad === 0, marketPosBad);
    check(out, 'Wasser niedrig', waterBad === 0, waterBad);
    check(out, 'Height exponiert', heightBad === 0, heightBad);
    check(out, 'Tore an Übergängen', gateBad === 0, gateBad);
    check(out, 'Hauszahl <= Maximum', houseBad === 0, houseBad);
    check(out, 'Haus-Kits S/M/L/XL/W', houseKitBad === 0, houseKitBad);
    check(out, 'L/XL/W als Einzelparzelle', singleBad === 0, singleBad);
    check(out, 'Werkstatt 6×6 vorhanden', workshopBad === 0 &&
      workshopSeen > 0, { bad: workshopBad, seen: workshopSeen,
        singles: singleSeen });
    check(out, 'Türen an Straße', doorBad === 0, doorBad);
    check(out, 'POIs an Straße', poiBad === 0, poiBad);
    const ok = out.every(o => o.ok);
    const box = $('selftest');
    box.className = ok ? 'ok' : 'bad';
    box.textContent = out.map(o => (o.ok ? 'PASS ' : 'FAIL ') + o.name +
      (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : '')).join('\n') +
      '\nTIER_MAP_' + (ok ? 'OK' : 'FAILED');
    window.TIER_MAP.lastSelftest = out;
    return ok;
  }

  const sel = $('tier');
  for (const key of CORE.ORDER) {
    const o = document.createElement('option');
    o.value = key; o.textContent = CORE.TIERS[key].name;
    if (key === state.tier) o.selected = true;
    sel.appendChild(o);
  }
  $('seed').value = String(state.seed);
  if (state.height) $('heightBtn').textContent = 'Höhen-Debug an';
  const rebuild = () => {
    state.seed = parseInt($('seed').value, 10) || 7;
    state.tier = sel.value;
    plan = build(state.seed, state.tier);
    draw();
    if (state.selftest) selftest();
  };
  $('rebuild').addEventListener('click', rebuild);
  $('isoBtn').addEventListener('click', () => { state.view = 'iso'; draw(); });
  $('topBtn').addEventListener('click', () => { state.view = 'top'; draw(); });
  $('heightBtn').addEventListener('click', () => {
    state.height = !state.height;
    state.view = 'top';
    $('heightBtn').textContent = state.height ? 'Höhen-Debug an' :
      'Höhen-Debug aus';
    draw();
  });
  sel.addEventListener('change', rebuild);
  window.addEventListener('resize', draw);
  window.TIER_MAP = { state, build, selftest, lastSelftest: null };
  plan = build(state.seed, state.tier);
  draw();
  if (state.selftest) selftest();
})();
