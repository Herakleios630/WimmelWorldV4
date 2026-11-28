(function () {
  'use strict';

  const GRASS = 0, WATER = 1, ROAD = 2, PLAZA = 3, HOUSE = 4,
    GARDEN = 5, WALL = 6, CHURCH = 7, CASTLE = 8, GREEN = 9,
    BRIDGE = 10;

  const ROAD_MAIN = 1, ROAD_GASSE = 2;
  const WORLD_W = 600, WORLD_H = 600, CELL = 10;
  const CELLS_X = WORLD_W / CELL, CELLS_Y = WORLD_H / CELL;
  const MAIN_CHUNK = 100;
  const CHUNK_COLS = WORLD_W / MAIN_CHUNK;
  const CHUNK_ROWS = WORLD_H / MAIN_CHUNK;

  const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  const canvas = $('map');
  const ctx = canvas ? canvas.getContext('2d') : null;
  const root = typeof window !== 'undefined' ? window : globalThis;

  const state = {
    seed: q.get('seed') != null ? (parseInt(q.get('seed'), 10) || 7) : 7,
    size: q.get('size') === '50' ? 50 : 100,
    water: ['none', 'river', 'sea'].includes(q.get('water'))
      ? q.get('water') : 'river',
    chunks: q.get('chunks') === '1',
    ports: q.get('ports') === '1',
    pois: q.get('pois') === '1',
    blocks: q.get('blocks') === '1',
    selftest: q.get('selftest') === '1',
    zoom: parseFloat(q.get('zoom')) || 0,
    cx: parseFloat(q.get('cx')) || 0,
    cy: parseFloat(q.get('cy')) || 0
  };

  let plan = null;

  function hashString(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function rng32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2i(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^
      Math.imul(seed | 0, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function smooth(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise(u, v, seed) {
    const x0 = Math.floor(u), y0 = Math.floor(v);
    const fx = smooth(u - x0), fy = smooth(v - y0);
    const a = hash2i(x0, y0, seed), b = hash2i(x0 + 1, y0, seed);
    const c = hash2i(x0, y0 + 1, seed), d = hash2i(x0 + 1, y0 + 1, seed);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
  }

  function noiseMeters(cx, cy, seed) {
    const n1 = valueNoise(cx / 90, cy / 90, seed) * 2 - 1;
    const n2 = valueNoise(cx / 45 + 31.7, cy / 45 + 11.3, seed + 977) * 2 - 1;
    return n1 * 6 + n2 * 3;
  }

  function emptyPlan(seed, water) {
    const tiles = new Uint8Array(WORLD_W * WORLD_H).fill(GRASS);
    const roadClass = new Uint8Array(WORLD_W * WORLD_H);
    return {
      seed, water, tiles, roadClass,
      W: WORLD_W, H: WORLD_H, cellsX: CELLS_X, cellsY: CELLS_Y,
      mask: new Uint8Array(CELLS_X * CELLS_Y),
      dist: new Uint8Array(WORLD_W * WORLD_H),
      houses: [], gates: [], axes: [], gassen: [], trees: [],
      wallTowers: [], ports: [], pois: { market: null, church: null, castle: null },
      metrics: {}, contentHash: '', buildMs: 0
    };
  }

  function build(seed, water) {
    const t0 = performance.now();
    const plan = emptyPlan(seed, water);
    buildMask(plan);
    buildWallAndWater(plan);
    buildPOIs(plan);
    buildRoads(plan);
    paintWallGasse(plan);
    buildGassen(plan);
    plan.occ = new Uint8Array(WORLD_W * WORLD_H);
    plan.reserved = new Uint8Array(WORLD_W * WORLD_H);
    plan.houses = [];
    plan.covered = new Uint8Array(WORLD_W * WORLD_H);
    plan.plazaCovered = new Uint8Array(WORLD_W * WORLD_H);
    scanFrontagePhase(plan, 'PLAZA');
    buildWorkshops(plan);
    buildHouses(plan);
    finishWorld(plan);
    plan.contentHash = contentHash(plan);
    plan.buildMs = performance.now() - t0;
    return plan;
  }

  function keepLargest(mask) {
    const comp = new Int32Array(mask.length).fill(-1);
    let best = -1, bestSize = 0, cid = 0;
    for (let s = 0; s < mask.length; s++) {
      if (!mask[s] || comp[s] >= 0) continue;
      const stack = [s];
      comp[s] = cid;
      let size = 0;
      while (stack.length) {
        const p = stack.pop();
        size++;
        const i = p % CELLS_X, j = (p / CELLS_X) | 0;
        const nb = [];
        if (i > 0) nb.push(p - 1);
        if (i < CELLS_X - 1) nb.push(p + 1);
        if (j > 0) nb.push(p - CELLS_X);
        if (j < CELLS_Y - 1) nb.push(p + CELLS_X);
        for (const n of nb) {
          if (mask[n] && comp[n] < 0) { comp[n] = cid; stack.push(n); }
        }
      }
      if (size > bestSize) { bestSize = size; best = cid; }
      cid++;
    }
    for (let s = 0; s < mask.length; s++) {
      if (mask[s] && comp[s] !== best) mask[s] = 0;
    }
    return bestSize;
  }

  function fillHoles(mask) {
    const seen = new Uint8Array(mask.length);
    const stack = [];
    for (let i = 0; i < CELLS_X; i++) {
      for (const j of [0, CELLS_Y - 1]) {
        const p = j * CELLS_X + i;
        if (!mask[p] && !seen[p]) { seen[p] = 1; stack.push(p); }
      }
    }
    for (let j = 0; j < CELLS_Y; j++) {
      for (const i of [0, CELLS_X - 1]) {
        const p = j * CELLS_X + i;
        if (!mask[p] && !seen[p]) { seen[p] = 1; stack.push(p); }
      }
    }
    while (stack.length) {
      const p = stack.pop();
      const i = p % CELLS_X, j = (p / CELLS_X) | 0;
      const nb = [];
      if (i > 0) nb.push(p - 1);
      if (i < CELLS_X - 1) nb.push(p + 1);
      if (j > 0) nb.push(p - CELLS_X);
      if (j < CELLS_Y - 1) nb.push(p + CELLS_X);
      for (const n of nb) {
        if (!mask[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    for (let s = 0; s < mask.length; s++) {
      if (!mask[s] && !seen[s]) mask[s] = 1;
    }
  }

  function fillPinches(mask) {
    const add = [];
    for (let j = 0; j < CELLS_Y - 1; j++) {
      for (let i = 0; i < CELLS_X - 1; i++) {
        const a = mask[j * CELLS_X + i];
        const b = mask[j * CELLS_X + i + 1];
        const c = mask[(j + 1) * CELLS_X + i];
        const d = mask[(j + 1) * CELLS_X + i + 1];
        if (a && d && !b && !c) add.push((j + 1) * CELLS_X + i);
        else if (b && c && !a && !d) add.push((j + 1) * CELLS_X + i + 1);
      }
    }
    for (const p of add) mask[p] = 1;
  }

  function removeSpikes(mask) {
    let changed = true, guard = 0;
    while (changed && guard++ < 24) {
      changed = false;
      const rem = [];
      for (let j = 0; j < CELLS_Y; j++) {
        for (let i = 0; i < CELLS_X; i++) {
          const p = j * CELLS_X + i;
          if (!mask[p]) continue;
          let n = 0;
          if (i > 0 && mask[p - 1]) n++;
          if (i < CELLS_X - 1 && mask[p + 1]) n++;
          if (j > 0 && mask[p - CELLS_X]) n++;
          if (j < CELLS_Y - 1 && mask[p + CELLS_X]) n++;
          if (n <= 1) rem.push(p);
        }
      }
      for (const p of rem) { mask[p] = 0; changed = true; }
    }
  }

  function buildMask(plan) {
    const mask = plan.mask;
    const seed = plan.seed;
    for (let j = 0; j < CELLS_Y; j++) {
      for (let i = 0; i < CELLS_X; i++) {
        const cx = i * CELL + CELL / 2, cy = j * CELL + CELL / 2;
        const n = noiseMeters(cx, cy, seed);
        const rx = 245 + n * 0.8, ry = 270 + n;
        const dx = (cx - 300) / rx, dy = (cy - 290) / ry;
        if (dx * dx + dy * dy <= 1) mask[j * CELLS_X + i] = 1;
      }
    }
    fillPinches(mask);
    keepLargest(mask);
    fillHoles(mask);
    removeSpikes(mask);
    keepLargest(mask);
    fillHoles(mask);
    let x0 = CELLS_X, y0 = CELLS_Y, x1 = -1, y1 = -1, n = 0;
    for (let j = 0; j < CELLS_Y; j++) {
      for (let i = 0; i < CELLS_X; i++) {
        if (!mask[j * CELLS_X + i]) continue;
        n++;
        if (i < x0) x0 = i;
        if (i > x1) x1 = i;
        if (j < y0) y0 = j;
        if (j > y1) y1 = j;
      }
    }
    plan.maskCells = n;
    plan.maskBBox = {
      x0: x0 * CELL, y0: y0 * CELL,
      x1: (x1 + 1) * CELL - 1, y1: (y1 + 1) * CELL - 1
    };
  }
  function insideTile(plan, x, y) {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return false;
    return plan.mask[((y / CELL) | 0) * CELLS_X + ((x / CELL) | 0)] === 1;
  }

  function computeDist(plan) {
    const d = plan.dist;
    d.fill(0);
    const queue = new Int32Array(WORLD_W * WORLD_H);
    let head = 0, tail = 0;
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        if (!insideTile(plan, x, y)) continue;
        const p = y * WORLD_W + x;
        if (!insideTile(plan, x - 1, y) || !insideTile(plan, x + 1, y) ||
            !insideTile(plan, x, y - 1) || !insideTile(plan, x, y + 1)) {
          d[p] = 1;
          queue[tail++] = p;
        }
      }
    }
    while (head < tail) {
      const p = queue[head++];
      const x = p % WORLD_W, y = (p / WORLD_W) | 0;
      const dd = d[p] + 1;
      const nb = [p - 1, p + 1, p - WORLD_W, p + WORLD_W];
      for (let k = 0; k < 4; k++) {
        const n = nb[k];
        if (n < 0 || n >= d.length || !insideTile(plan, x + (k === 1 ? 1 : k === 0 ? -1 : 0),
          y + (k === 3 ? 1 : k === 2 ? -1 : 0))) continue;
        if (d[n] === 0) { d[n] = dd; queue[tail++] = n; }
      }
    }
  }

  function cellRuns(plan, side) {
    const runs = [];
    if (side === 'N' || side === 'S') {
      let prev = -2, start = 0;
      for (let i = 0; i <= CELLS_X; i++) {
        let row = -1;
        if (i < CELLS_X) {
          for (let j = side === 'N' ? 0 : CELLS_Y - 1;
            side === 'N' ? j < CELLS_Y : j >= 0; side === 'N' ? j++ : j--) {
            if (plan.mask[j * CELLS_X + i]) { row = j; break; }
          }
        } else row = -2;
        if (row !== prev) {
          if (prev >= 0) runs.push({ a0: start, a1: i - 1, row: prev, side });
          if (row >= 0) start = i;
          prev = row;
        }
      }
    } else {
      let prev = -2, start = 0;
      for (let j = 0; j <= CELLS_Y; j++) {
        let col = -1;
        if (j < CELLS_Y) {
          for (let i = side === 'W' ? 0 : CELLS_X - 1;
            side === 'W' ? i < CELLS_X : i >= 0; side === 'W' ? i++ : i--) {
            if (plan.mask[j * CELLS_X + i]) { col = i; break; }
          }
        } else col = -2;
        if (col !== prev) {
          if (prev >= 0) runs.push({ a0: start, a1: j - 1, row: prev, side });
          if (col >= 0) start = j;
          prev = col;
        }
      }
    }
    return runs;
  }

  function pickGate(plan, side, runs) {
    const center = side === 'N' || side === 'S' ? 300 : 290;
    let best = null;
    for (const run of runs) {
      if ((run.a1 - run.a0 + 1) * CELL < 20) continue;
      const want = Math.round((center - CELL / 2) / CELL);
      const cell = Math.max(run.a0, Math.min(run.a1, want));
      const c = cell * CELL + CELL / 2;
      const d = Math.abs(c - center);
      if (!best || d < best.d) best = { side, run, cell, c, d };
    }
    if (!best) return null;
    return makeGate(side, best.run, best.cell);
  }

  function makeGate(side, run, cell) {
    const cc = cell * CELL + CELL / 2;
    if (side === 'N') {
      const y = run.row * CELL;
      return { side, run, cell, gx: cc, gy: y + 1.5, yOuter: y,
        wall0: y, wall1: y + 2, open0: y + 1, open1: y + 2, inside: y + 3 };
    }
    if (side === 'S') {
      const y = (run.row + 1) * CELL - 1;
      return { side, run, cell, gx: cc, gy: y - 1.5, yOuter: y,
        wall0: y - 2, wall1: y, open0: y - 2, open1: y - 1, inside: y - 3 };
    }
    if (side === 'W') {
      const x = run.row * CELL;
      return { side, run, cell, gx: x + 1.5, gy: cc, xOuter: x,
        wall0: x, wall1: x + 2, open0: x + 1, open1: x + 2, inside: x + 3 };
    }
    const x = (run.row + 1) * CELL - 1;
    return { side, run, cell, gx: x - 1.5, gy: cc, xOuter: x,
      wall0: x - 2, wall1: x, open0: x - 2, open1: x - 1, inside: x - 3 };
  }

  function gateOnRun(side, run, gate) {
    if (!gate || gate.side !== side) return false;
    if (side === 'N') return gate.yOuter === run.row * CELL;
    if (side === 'S') return gate.yOuter === (run.row + 1) * CELL - 1;
    if (side === 'W') return gate.xOuter === run.row * CELL;
    return gate.xOuter === (run.row + 1) * CELL - 1;
  }

  function gateFreeLen(side, run, gate) {
    const a = run.a0 * CELL, b = (run.a1 + 1) * CELL;
    if (!gateOnRun(side, run, gate)) return b - a;
    const g = side === 'N' || side === 'S' ? gate.gx : gate.gy;
    return Math.max(g - 4 - a, b - (g + 4));
  }

  function adjustGatesForCastle(plan, gates) {
    const need = { N: 66, S: 66, W: 56, E: 56 };
    let best = -1e9;
    for (const side of ['N', 'S', 'W', 'E']) {
      for (const run of plan.runs[side]) {
        const free = gateFreeLen(side, run, gates[side]) - need[side] - 10;
        if (free > best) best = free;
      }
    }
    if (best >= 0) return;
    const cands = [];
    for (const side of ['N', 'S', 'W', 'E']) {
      for (const run of plan.runs[side]) {
        const len = (run.a1 - run.a0 + 1) * CELL;
        if (len >= need[side] + 8 + 10) cands.push({ side, run, len });
      }
    }
    cands.sort((u, v) => (v.len - u.len) || (u.side < v.side ? -1 : 1));
    for (const c of cands) {
      for (const cell of [c.run.a0, c.run.a1]) {
        const ng = makeGate(c.side, c.run, cell);
        let ok = true;
        for (const side of ['N', 'S', 'W', 'E']) {
          if (side === c.side) continue;
          const og = gates[side];
          if (og && Math.hypot(ng.gx - og.gx, ng.gy - og.gy) < 80) ok = false;
        }
        if (!ok) continue;
        if (gateFreeLen(c.side, c.run, ng) < need[c.side] + 10) continue;
        gates[c.side] = ng;
        return;
      }
    }
  }

  function carveGate(plan, g) {
    const tiles = plan.tiles, rc = plan.roadClass;
    const put = (x, y, v, c) => {
      if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
      tiles[y * WORLD_W + x] = v;
      if (c != null) rc[y * WORLD_W + x] = c;
    };
    if (g.side === 'N' || g.side === 'S') {
      const y0 = g.side === 'N' ? g.open0 : g.inside - 8;
      const y1 = g.side === 'N' ? g.inside + 8 : g.open1;
      for (let y = y0; y <= y1; y++) {
        for (let x = g.gx - 4; x <= g.gx + 3; x++) put(x, y, ROAD, ROAD_MAIN);
      }
      for (let x = g.gx - 4; x <= g.gx + 3; x++) put(x, g.yOuter, WALL, 0);
    } else {
      const x0 = g.side === 'W' ? g.open0 : g.inside - 8;
      const x1 = g.side === 'W' ? g.inside + 8 : g.open1;
      for (let x = x0; x <= x1; x++) {
        for (let y = g.gy - 4; y <= g.gy + 3; y++) put(x, y, ROAD, ROAD_MAIN);
      }
      for (let y = g.gy - 4; y <= g.gy + 3; y++) put(g.xOuter, y, WALL, 0);
    }
  }

  function buildWallAndWater(plan) {
    computeDist(plan);
    const tiles = plan.tiles;
    plan.wallOuter = [];
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const p = y * WORLD_W + x;
        const d = plan.dist[p];
        if (d >= 1 && d <= 3) {
          tiles[p] = WALL;
          if (d === 1) plan.wallOuter.push({ x, y });
        }
      }
    }
    const runs = { N: cellRuns(plan, 'N'), S: cellRuns(plan, 'S'),
      W: cellRuns(plan, 'W'), E: cellRuns(plan, 'E') };
    plan.runs = runs;
    const gateMap = {};
    for (const side of ['N', 'S', 'W', 'E']) {
      gateMap[side] = pickGate(plan, side, runs[side]);
    }
    adjustGatesForCastle(plan, gateMap);
    for (const side of ['N', 'S', 'W', 'E']) {
      const g = gateMap[side];
      if (g) { plan.gates.push(g); carveGate(plan, g); }
    }
    let maxWallY = -1;
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        if (tiles[y * WORLD_W + x] === WALL && y > maxWallY) maxWallY = y;
      }
    }
    const depth = plan.water === 'sea' ? 28 : plan.water === 'river' ? 16 : 0;
    const waterY = maxWallY + 6;
    plan.maxWallY = maxWallY;
    plan.globalSouth = maxWallY;
    plan.waterY = waterY;
    plan.waterDepth = depth;
    plan.worldBottom = depth > 0 ? waterY + depth - 1 : waterY;
    if (depth > 0) {
      for (let y = waterY; y < waterY + depth && y < WORLD_H; y++) {
        for (let x = 0; x < WORLD_W; x++) tiles[y * WORLD_W + x] = WATER;
      }
    }
    const sg = plan.gates.find(g => g.side === 'S');
    if (sg) {
      const gx = Math.round(sg.gx);
      for (let x = gx - 3; x <= gx + 2; x++) {
        for (let y = sg.yOuter + 1; y < waterY; y++) {
          if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
          const p = y * WORLD_W + x;
          if (tiles[p] !== WALL) {
            tiles[p] = ROAD;
            plan.roadClass[p] = ROAD_MAIN;
          }
        }
        if (depth > 0) {
          for (let y = waterY; y < waterY + depth && y < WORLD_H; y++) {
            if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
            tiles[y * WORLD_W + x] = BRIDGE;
          }
        }
      }
      plan.sGateX = gx;
    }
  }
  function fillRect(plan, x0, y0, w, h, val, cls) {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
        const p = y * WORLD_W + x;
        plan.tiles[p] = val;
        if (cls != null) plan.roadClass[p] = cls;
      }
    }
  }

  function rectInside(plan, x0, y0, w, h, minDist) {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return false;
        const p = y * WORLD_W + x;
        if (plan.dist[p] < minDist) return false;
      }
    }
    return true;
  }

  function rectsGap(a, b, gap) {
    return a.x1 + gap < b.x0 || b.x1 + gap < a.x0 ||
      a.y1 + gap < b.y0 || b.y1 + gap < a.y0;
  }

  function rectPointDist(r, x, y) {
    const dx = Math.max(r.x0 - x, 0, x - r.x1);
    const dy = Math.max(r.y0 - y, 0, y - r.y1);
    return Math.hypot(dx, dy);
  }

  function chunkIndexOf(x, y) {
    return { cx: Math.floor(x / MAIN_CHUNK), cy: Math.floor(y / MAIN_CHUNK) };
  }

  function rectInOneChunk(r, margin) {
    const m = margin == null ? 8 : margin;
    const cx = Math.floor(r.x0 / MAIN_CHUNK);
    const cy = Math.floor(r.y0 / MAIN_CHUNK);
    if (Math.floor(r.x1 / MAIN_CHUNK) !== cx) return null;
    if (Math.floor(r.y1 / MAIN_CHUNK) !== cy) return null;
    const ox = r.x0 - cx * MAIN_CHUNK;
    const oy = r.y0 - cy * MAIN_CHUNK;
    if (ox < m || oy < m) return null;
    if (cx * MAIN_CHUNK + MAIN_CHUNK - (r.x1 + 1) < m) return null;
    if (cy * MAIN_CHUNK + MAIN_CHUNK - (r.y1 + 1) < m) return null;
    return { cx, cy };
  }

  function chunkStats(plan) {
    const out = [];
    for (let cy = 0; cy < CHUNK_ROWS; cy++) {
      for (let cx = 0; cx < CHUNK_COLS; cx++) {
        let wall = 0, inside = 0;
        const x0 = cx * MAIN_CHUNK, y0 = cy * MAIN_CHUNK;
        for (let y = y0; y < y0 + MAIN_CHUNK; y++) {
          for (let x = x0; x < x0 + MAIN_CHUNK; x++) {
            const p = y * WORLD_W + x;
            if (plan.tiles[p] === WALL) wall++;
            if (plan.dist[p] >= 1 && plan.tiles[p] !== WALL) inside++;
          }
        }
        out.push({ cx, cy, wall, inside });
      }
    }
    return out;
  }

  function wallAdjacency(plan, r, side) {
    let n = 0;
    if (side === 'N') {
      const y = r.y0 - 1;
      if (y < 0) return 0;
      for (let x = r.x0; x <= r.x1; x++) {
        if (plan.tiles[y * WORLD_W + x] === WALL) n++;
      }
    } else if (side === 'S') {
      const y = r.y1 + 1;
      if (y >= WORLD_H) return 0;
      for (let x = r.x0; x <= r.x1; x++) {
        if (plan.tiles[y * WORLD_W + x] === WALL) n++;
      }
    } else if (side === 'W') {
      const x = r.x0 - 1;
      if (x < 0) return 0;
      for (let y = r.y0; y <= r.y1; y++) {
        if (plan.tiles[y * WORLD_W + x] === WALL) n++;
      }
    } else {
      const x = r.x1 + 1;
      if (x >= WORLD_W) return 0;
      for (let y = r.y0; y <= r.y1; y++) {
        if (plan.tiles[y * WORLD_W + x] === WALL) n++;
      }
    }
    return n;
  }

  function placeMarket(plan) {
    const stats = chunkStats(plan);
    let best = null, bestScore = 1e9;
    for (const s of stats) {
      if (s.wall !== 0) continue;
      const m = { x0: s.cx * MAIN_CHUNK + 28, y0: s.cy * MAIN_CHUNK + 30,
        w: 44, h: 40, type: 'market' };
      m.x1 = m.x0 + m.w - 1; m.y1 = m.y0 + m.h - 1;
      if (!rectInOneChunk(m, 8)) continue;
      if (!rectInside(plan, m.x0, m.y0, m.w, m.h, 16)) continue;
      const score = Math.hypot(s.cx * MAIN_CHUNK + 50 - 300,
        s.cy * MAIN_CHUNK + 50 - 290);
      if (score < bestScore - 1e-9) { bestScore = score; best = m; }
    }
    if (!best) {
      for (const s of stats) {
        if (s.wall !== 0) continue;
        for (let y = s.cy * MAIN_CHUNK + 8;
          y <= s.cy * MAIN_CHUNK + 92 - 40; y += 4) {
          for (let x = s.cx * MAIN_CHUNK + 8;
            x <= s.cx * MAIN_CHUNK + 92 - 44; x += 4) {
            const m = { x0: x, y0: y, w: 44, h: 40, type: 'market' };
            m.x1 = x + 43; m.y1 = y + 39;
            if (!rectInOneChunk(m, 8)) continue;
            if (!rectInside(plan, x, y, 44, 40, 16)) continue;
            const score = Math.hypot(x + 22 - 300, y + 20 - 290);
            if (score < bestScore) { bestScore = score; best = m; }
          }
        }
      }
    }
    if (!best) {
      best = { x0: 228, y0: 230, w: 44, h: 40, type: 'market' };
      best.x1 = 271; best.y1 = 269;
    }
    fillRect(plan, best.x0, best.y0, best.w, best.h, PLAZA, 0);
    best.fountain = { x: best.x0 + 22, y: best.y0 + 20, r: 3 };
    best.chunk = chunkIndexOf(best.x0, best.y0);
    plan.pois.market = best;
    plan.marketChunk = best.chunk;
    return best;
  }

  function placeChurch(plan, market) {
    const stats = chunkStats(plan);
    let best = null, bestScore = 1e9;
    for (const s of stats) {
      if (s.wall !== 0) continue;
      if (s.cx === market.chunk.cx && s.cy === market.chunk.cy) continue;
      const p = { x0: s.cx * MAIN_CHUNK + 35, y0: s.cy * MAIN_CHUNK + 37,
        w: 30, h: 26, type: 'church' };
      p.x1 = p.x0 + p.w - 1; p.y1 = p.y0 + p.h - 1;
      if (!rectInOneChunk(p, 8)) continue;
      if (!rectInside(plan, p.x0, p.y0, p.w, p.h, 16)) continue;
      if (!rectsGap(p, market, 12)) continue;
      const score = Math.hypot(s.cx * MAIN_CHUNK + 50 - 300,
        s.cy * MAIN_CHUNK + 50 - 290);
      if (score < bestScore - 1e-9) { bestScore = score; best = p; }
    }
    if (!best) {
      for (const s of stats) {
        if (s.wall !== 0) continue;
        if (s.cx === market.chunk.cx && s.cy === market.chunk.cy) continue;
        for (let y = s.cy * MAIN_CHUNK + 8;
          y <= s.cy * MAIN_CHUNK + 92 - 26; y += 4) {
          for (let x = s.cx * MAIN_CHUNK + 8;
            x <= s.cx * MAIN_CHUNK + 92 - 30; x += 4) {
            const p = { x0: x, y0: y, w: 30, h: 26, type: 'church' };
            p.x1 = x + 29; p.y1 = y + 25;
            if (!rectInOneChunk(p, 8)) continue;
            if (!rectInside(plan, x, y, 30, 26, 16)) continue;
            if (!rectsGap(p, market, 12)) continue;
            const score = Math.hypot(x + 15 - 300, y + 13 - 290);
            if (score < bestScore) { bestScore = score; best = p; }
          }
        }
      }
    }
    if (!best) {
      best = { x0: 335, y0: 235, w: 30, h: 26, type: 'church' };
      best.x1 = 364; best.y1 = 260;
    }
    fillRect(plan, best.x0, best.y0, best.w, best.h, PLAZA, 0);
    const b = { x: best.x0 + 8, y: best.y0 + 2, w: 14, h: 22 };
    fillRect(plan, b.x, b.y, b.w, b.h, CHURCH, 0);
    best.building = b;
    best.chunk = chunkIndexOf(best.x0, best.y0);
    plan.pois.church = best;
    return best;
  }

  function validateCastle(plan, r, side, market, church, along) {
    if (!rectInOneChunk(r, 8)) return null;
    if (!rectInside(plan, r.x0, r.y0, r.w, r.h, 4)) return null;
    if (!rectsGap(r, market, 12) || !rectsGap(r, church, 12)) return null;
    for (const g of plan.gates) {
      if (g.side === side) {
        if (side === 'N' || side === 'S') {
          if (!(r.x1 < g.gx - 4 || r.x0 > g.gx + 3)) return null;
        } else if (!(r.y1 < g.gy - 4 || r.y0 > g.gy + 3)) return null;
      } else if (rectPointDist(r, g.gx, g.gy) < 12) return null;
    }
    r.side = side;
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    return { r, score: along * 1000 - Math.hypot(cx - 300, cy - 290) };
  }

  function placeCastle(plan, market, church) {
    let best = null, bestScore = -1;
    for (const side of ['N', 'S', 'W', 'E']) {
      for (const run of plan.runs[side]) {
        const spanA = run.a0 * CELL, spanB = (run.a1 + 1) * CELL;
        const spanLen = spanB - spanA;
        if (spanLen < 56) continue;
        for (const dims of [[66, 56], [56, 66]]) {
          const w = dims[0], h = dims[1];
          const along = side === 'N' || side === 'S' ? w : h;
          const depth = side === 'N' || side === 'S' ? h : w;
          if (along > spanLen) continue;
          if (side === 'N' || side === 'S') {
            const y0 = side === 'N' ? run.row * CELL + 3
              : (run.row + 1) * CELL - 4 - depth + 1;
            const y1 = y0 + depth - 1;
            const chY = Math.floor(y0 / MAIN_CHUNK);
            if (y0 < chY * MAIN_CHUNK + 8 || y1 > chY * MAIN_CHUNK + 92) continue;
            if (Math.floor(y1 / MAIN_CHUNK) !== chY) continue;
            for (let chunkStart = Math.floor(spanA / MAIN_CHUNK) * MAIN_CHUNK;
              chunkStart <= spanB; chunkStart += MAIN_CHUNK) {
              const lo = Math.max(spanA, chunkStart + 8);
              const hi = Math.min(spanB - along, chunkStart + 92 - along);
              for (let x0 = lo; x0 <= hi; x0 += 1) {
                const r = { x0, y0, w, h, side };
                r.x1 = x0 + w - 1; r.y1 = y1;
                if (Math.floor(r.x1 / MAIN_CHUNK) !== Math.floor(r.x0 / MAIN_CHUNK)) continue;
                const cand = validateCastle(plan, r, side, market, church, along);
                if (!cand) continue;
                if (cand.score > bestScore) { bestScore = cand.score; best = cand.r; }
              }
            }
          } else {
            const x0 = side === 'W' ? run.row * CELL + 3
              : (run.row + 1) * CELL - 4 - depth + 1;
            const x1 = x0 + depth - 1;
            const chX = Math.floor(x0 / MAIN_CHUNK);
            if (x0 < chX * MAIN_CHUNK + 8 || x1 > chX * MAIN_CHUNK + 92) continue;
            if (Math.floor(x1 / MAIN_CHUNK) !== chX) continue;
            for (let chunkStart = Math.floor(spanA / MAIN_CHUNK) * MAIN_CHUNK;
              chunkStart <= spanB; chunkStart += MAIN_CHUNK) {
              const lo = Math.max(spanA, chunkStart + 8);
              const hi = Math.min(spanB - along, chunkStart + 92 - along);
              for (let y0 = lo; y0 <= hi; y0 += 1) {
                const r = { x0, y0, w, h, side };
                r.x1 = x1; r.y1 = y0 + h - 1;
                if (h !== along) continue;
                if (Math.floor(r.y1 / MAIN_CHUNK) !== Math.floor(r.y0 / MAIN_CHUNK)) continue;
                const cand = validateCastle(plan, r, side, market, church, along);
                if (!cand) continue;
                if (cand.score > bestScore) { bestScore = cand.score; best = cand.r; }
              }
            }
          }
        }
      }
    }
    if (!best) return null;
    fillRect(plan, best.x0, best.y0, best.w, best.h, CASTLE, 0);
    const ct = { x0: best.x0 + 3, y0: best.y0 + 3,
      x1: best.x1 - 3, y1: best.y1 - 3 };
    fillRect(plan, ct.x0, ct.y0, ct.x1 - ct.x0 + 1, ct.y1 - ct.y0 + 1, GARDEN, 0);
    const kx = Math.round((best.x0 + best.x1) / 2) - 11;
    const ky = Math.round((best.y0 + best.y1) / 2) - 9;
    fillRect(plan, kx, ky, 22, 18, CASTLE, 0);
    const cx = Math.round((best.x0 + best.x1) / 2);
    const cy = Math.round((best.y0 + best.y1) / 2);
    let exit = null;
    if (best.side === 'N') {
      fillRect(plan, cx - 6, best.y1 - 2, 12, 3, PLAZA, 0);
      exit = { x: cx, y: best.y1 + 1 };
    } else if (best.side === 'S') {
      fillRect(plan, cx - 6, best.y0, 12, 3, PLAZA, 0);
      exit = { x: cx, y: best.y0 - 1 };
    } else if (best.side === 'W') {
      fillRect(plan, best.x1 - 2, cy - 6, 3, 12, PLAZA, 0);
      exit = { x: best.x1 + 1, y: cy };
    } else {
      fillRect(plan, best.x0, cy - 6, 3, 12, PLAZA, 0);
      exit = { x: best.x0 - 1, y: cy };
    }
    let fore = null;
    if (best.side === 'N') {
      fore = { x0: cx - 12, y0: best.y1 + 1, w: 24, h: 10 };
    } else if (best.side === 'S') {
      fore = { x0: cx - 12, y0: best.y0 - 10, w: 24, h: 10 };
    } else if (best.side === 'W') {
      fore = { x0: best.x1 + 1, y0: cy - 12, w: 10, h: 24 };
    } else {
      fore = { x0: best.x0 - 10, y0: cy - 12, w: 10, h: 24 };
    }
    fore.x1 = fore.x0 + fore.w - 1;
    fore.y1 = fore.y0 + fore.h - 1;
    if (rectInside(plan, fore.x0, fore.y0, fore.w, fore.h, 4) &&
        rectsGap(fore, market, 0) && rectsGap(fore, church, 0)) {
      fillRect(plan, fore.x0, fore.y0, fore.w, fore.h, PLAZA, 0);
      best.forecourt = fore;
    }
    best.courtyard = ct;
    best.keep = { x: kx, y: ky, w: 22, h: 18 };
    best.exit = exit;
    best.chunk = chunkIndexOf(best.x0, best.y0);
    plan.pois.castle = best;
    return best;
  }

  function buildPOIs(plan) {
    plan.chunkStats = chunkStats(plan);
    const market = placeMarket(plan);
    const church = placeChurch(plan, market);
    placeCastle(plan, market, church);
  }
  function paintMainSeg(plan, x0, y0, x1, y1, link) {
    if (x0 === x1 && y0 === y1) return;
    if (x0 !== x1 && y0 !== y1) return;
    const tiles = plan.tiles;
    if (x0 === x1) {
      const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
      for (let y = lo; y <= hi; y++) {
        for (let ox = -3; ox <= 3; ox++) {
          const x = x0 + ox;
          if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) continue;
          const p = y * WORLD_W + x;
          if (tiles[p] === GRASS || tiles[p] === ROAD) {
            tiles[p] = ROAD;
            plan.roadClass[p] = ROAD_MAIN;
          }
        }
      }
    } else {
      const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      for (let x = lo; x <= hi; x++) {
        for (let oy = -3; oy <= 3; oy++) {
          const y = y0 + oy;
          if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) continue;
          const p = y * WORLD_W + x;
          if (tiles[p] === GRASS || tiles[p] === ROAD) {
            tiles[p] = ROAD;
            plan.roadClass[p] = ROAD_MAIN;
          }
        }
      }
    }
    plan.axes.push({ x0, y0, x1, y1, w: 7, cls: 'main', link });
  }

  function routeToMarket(x, y, dir, m) {
    const pts = [{ x, y }];
    if (dir === 'N' || dir === 'S') {
      if (x >= m.x0 && x <= m.x1) {
        pts.push({ x, y: dir === 'N' ? m.y0 - 1 : m.y1 + 1 });
      } else {
        const cornerX = x < m.x0 ? m.x0 : m.x1;
        const lineY = dir === 'N' ? m.y0 - 3 : m.y1 + 4;
        pts.push({ x, y: lineY });
        pts.push({ x: cornerX, y: lineY });
      }
    } else {
      if (y >= m.y0 && y <= m.y1) {
        pts.push({ x: dir === 'W' ? m.x0 - 1 : m.x1 + 1, y });
      } else {
        const cornerY = y < m.y0 ? m.y0 : m.y1;
        const lineX = dir === 'W' ? m.x0 - 3 : m.x1 + 4;
        pts.push({ x: lineX, y });
        pts.push({ x: lineX, y: cornerY });
      }
    }
    return pts;
  }

  function paintRoute(plan, pts, link) {
    for (let i = 1; i < pts.length; i++) {
      paintMainSeg(plan, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, link);
    }
    plan.routeLinks = plan.routeLinks || {};
    plan.routeLinks[link] = pts;
  }

  function segConflict(plan, x0, y0, x1, y1, link) {
    if (x0 === x1 && y0 === y1) return false;
    const horiz = y0 === y1;
    for (const a of plan.axes) {
      if (a.link === link) continue;
      const aHoriz = a.y0 === a.y1;
      if (aHoriz !== horiz) continue;
      if (horiz) {
        if (Math.abs(y0 - a.y0) >= 32) continue;
        const lo1 = Math.min(x0, x1), hi1 = Math.max(x0, x1);
        const lo2 = Math.min(a.x0, a.x1), hi2 = Math.max(a.x0, a.x1);
        const ov = Math.min(hi1, hi2) - Math.max(lo1, lo2) + 1;
        if (ov >= 30) return true;
      } else {
        if (Math.abs(x0 - a.x0) >= 32) continue;
        const lo1 = Math.min(y0, y1), hi1 = Math.max(y0, y1);
        const lo2 = Math.min(a.y0, a.y1), hi2 = Math.max(a.y0, a.y1);
        const ov = Math.min(hi1, hi2) - Math.max(lo1, lo2) + 1;
        if (ov >= 30) return true;
      }
    }
    return false;
  }

  function inPoiRect(plan, x, y) {
    for (const key of ['market', 'church', 'castle']) {
      const r = plan.pois[key];
      if (r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return true;
    }
    return false;
  }

  function routeClear(plan, pts) {
    const t = plan.tiles;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (a.x === b.x && a.y === b.y) continue;
      if (a.x === b.x) {
        const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y);
        for (let y = lo; y <= hi; y++) {
          for (let ox = -3; ox <= 3; ox++) {
            const x = a.x + ox, p = y * WORLD_W + x;
            if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) return false;
            if (!insideTile(plan, x, y)) return false;
            if (t[p] === WALL || t[p] === WATER || t[p] === PLAZA) return false;
            if (inPoiRect(plan, x, y)) return false;
          }
        }
      } else if (a.y === b.y) {
        const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
        for (let x = lo; x <= hi; x++) {
          for (let oy = -3; oy <= 3; oy++) {
            const y = a.y + oy, p = y * WORLD_W + x;
            if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) return false;
            if (!insideTile(plan, x, y)) return false;
            if (t[p] === WALL || t[p] === WATER || t[p] === PLAZA) return false;
            if (inPoiRect(plan, x, y)) return false;
          }
        }
      } else return false;
    }
    return true;
  }

  function paintMainRouteChecked(plan, pts, link) {
    for (let i = 1; i < pts.length; i++) {
      if (segConflict(plan, pts[i - 1].x, pts[i - 1].y,
        pts[i].x, pts[i].y, link)) return false;
    }
    if (!routeClear(plan, pts)) return false;
    paintRoute(plan, pts, link);
    return true;
  }

  function pointOnGate(plan, side, f) {
    const raw = plan.routeLinks['gate' + side];
    if (!raw || raw.length < 2) return null;
    const rev = raw.slice().reverse();
    const segs = [];
    let total = 0;
    for (let i = 1; i < rev.length; i++) {
      const dx = rev[i].x - rev[i - 1].x, dy = rev[i].y - rev[i - 1].y;
      const len = Math.abs(dx) + Math.abs(dy);
      if (!len) continue;
      segs.push({ x0: rev[i - 1].x, y0: rev[i - 1].y,
        x1: rev[i].x, y1: rev[i].y, len,
        orient: dy === 0 ? 'H' : 'V' });
      total += len;
    }
    if (!total) return null;
    let target = total * f;
    for (const s of segs) {
      if (target <= s.len) {
        const u = target / s.len;
        const x = Math.round(s.x0 + (s.x1 - s.x0) * u);
        const y = Math.round(s.y0 + (s.y1 - s.y0) * u);
        if (plan.tiles[y * WORLD_W + x] !== ROAD) return null;
        return { x, y, orient: s.orient,
          line: s.orient === 'H' ? y : x,
          lo: s.orient === 'H' ? Math.min(s.x0, s.x1) : Math.min(s.y0, s.y1),
          hi: s.orient === 'H' ? Math.max(s.x0, s.x1) : Math.max(s.y0, s.y1) };
      }
      target -= s.len;
    }
    return null;
  }

  function cleanPts(pts) {
    const out = [];
    for (const p of pts) {
      const q = out[out.length - 1];
      if (!q || q.x !== p.x || q.y !== p.y) out.push({ x: p.x, y: p.y });
    }
    return out.length >= 2 ? out : null;
  }

  function clampInt(v, lo, hi) {
    v = Math.round(v);
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function pathLen(pts) {
    let n = 0;
    for (let i = 1; i < pts.length; i++) {
      n += Math.abs(pts[i].x - pts[i - 1].x) +
        Math.abs(pts[i].y - pts[i - 1].y);
    }
    return n;
  }

  function bendCount(pts) {
    let b = 0;
    for (let i = 2; i < pts.length; i++) {
      const ax = Math.sign(pts[i - 1].x - pts[i - 2].x);
      const ay = Math.sign(pts[i - 1].y - pts[i - 2].y);
      const bx = Math.sign(pts[i].x - pts[i - 1].x);
      const by = Math.sign(pts[i].y - pts[i - 1].y);
      if (ax !== bx || ay !== by) b++;
    }
    return b;
  }

  function splitLines(a, b, seed, salt) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const span = hi - lo;
    const out = [];
    if (span < 16) return out;
    for (const f of [0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.86]) {
      const j = (hash2i(Math.round(a) + salt, Math.round(b) + salt * 3,
        seed + 617) - 0.5) * 10;
      const v = Math.round(lo + span * f + j);
      if (v <= lo + 4 || v >= hi - 4) continue;
      if (out.indexOf(v) < 0) out.push(v);
    }
    return out;
  }

  function routeCandidates(S, T, seed, salt, minB, maxB) {
    if (minB == null) minB = 2;
    if (maxB == null) maxB = 4;
    const out = [];
    const seen = new Set();
    const xs = splitLines(S.x, T.x, seed, salt);
    const ys = splitLines(S.y, T.y, seed, salt + 11);
    const add = (pts) => {
      const p = cleanPts(pts);
      if (!p) return;
      const b = bendCount(p);
      if (b < minB || b > maxB) return;
      const key = p.map(o => o.x + ',' + o.y).join(';');
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ pts: p, bends: b, len: pathLen(p) });
    };
    if (minB <= 1) {
      add([S, { x: T.x, y: S.y }, T]);
      add([S, { x: S.x, y: T.y }, T]);
    }
    if (maxB >= 2) {
      for (const my of ys) add([S, { x: S.x, y: my }, { x: T.x, y: my }, T]);
      for (const mx of xs) add([S, { x: mx, y: S.y }, { x: mx, y: T.y }, T]);
    }
    if (maxB >= 3) {
      for (const mx of xs) {
        for (const ny of ys) {
          add([S, { x: mx, y: S.y }, { x: mx, y: ny }, { x: T.x, y: ny }, T]);
          add([S, { x: S.x, y: ny }, { x: mx, y: ny }, { x: mx, y: T.y }, T]);
        }
      }
    }
    out.sort((u, v) => ((u.len + 26 * (u.bends - 2)) -
      (v.len + 26 * (v.bends - 2))) || (u.bends - v.bends) ||
      (u.pts[0].x - v.pts[0].x) || (u.pts[0].y - v.pts[0].y));
    return out;
  }

  function offsetAnchor(gv, lo, hi) {
    let a = clampInt(gv, lo, hi);
    if (Math.abs(a - gv) >= 18) return a;
    const up = Math.min(hi, a + 18), dn = Math.max(lo, a - 18);
    if (up - a >= 18) return up;
    if (a - dn >= 18) return dn;
    return a === lo ? hi : lo;
  }

  function marketAnchor(g, m) {
    if (g.side === 'N') {
      return { x: offsetAnchor(g.gx, m.x0 + 4, m.x1 - 4), y: m.y0 - 1 };
    }
    if (g.side === 'S') {
      return { x: offsetAnchor(g.gx, m.x0 + 4, m.x1 - 4), y: m.y1 + 1 };
    }
    if (g.side === 'W') {
      return { x: m.x0 - 1, y: offsetAnchor(g.gy, m.y0 + 4, m.y1 - 4) };
    }
    return { x: m.x1 + 1, y: offsetAnchor(g.gy, m.y0 + 4, m.y1 - 4) };
  }

  function poiBranchPairs(m, r) {
    const pairs = [];
    let dir = null, gap = 0;
    if (r.x0 > m.x1 && r.x0 - m.x1 > gap) { dir = 'E'; gap = r.x0 - m.x1; }
    if (r.x1 < m.x0 && m.x0 - r.x1 > gap) { dir = 'W'; gap = m.x0 - r.x1; }
    if (r.y0 > m.y1 && r.y0 - m.y1 > gap) { dir = 'S'; gap = r.y0 - m.y1; }
    if (r.y1 < m.y0 && m.y0 - r.y1 > gap) { dir = 'N'; gap = m.y0 - r.y1; }
    const alongX = [m.x0 + 6, Math.round((m.x0 + m.x1) / 2), m.x1 - 6];
    const alongY = [m.y0 + 6, Math.round((m.y0 + m.y1) / 2), m.y1 - 6];
    const crossX = [r.x0 + 4, r.x1 - 4];
    const crossY = [r.y0 + 4, r.y1 - 4];
    if (dir === 'E') {
      for (const sy of alongY) {
        for (const ty of crossY) {
          pairs.push({ S: { x: m.x1 + 1, y: sy }, T: { x: r.x0 - 1, y: ty } });
        }
      }
    } else if (dir === 'W') {
      for (const sy of alongY) {
        for (const ty of crossY) {
          pairs.push({ S: { x: m.x0 - 1, y: sy }, T: { x: r.x1 + 1, y: ty } });
        }
      }
    } else if (dir === 'S') {
      for (const sx of alongX) {
        for (const tx of crossX) {
          pairs.push({ S: { x: sx, y: m.y1 + 1 }, T: { x: tx, y: r.y0 - 1 } });
        }
      }
    } else if (dir === 'N') {
      for (const sx of alongX) {
        for (const tx of crossX) {
          pairs.push({ S: { x: sx, y: m.y0 - 1 }, T: { x: tx, y: r.y1 + 1 } });
        }
      }
    }
    return pairs;
  }

  function mainProximity(plan, pts) {
    let pen = 0;
    for (let i = 1; i < pts.length; i++) {
      const u = pts[i - 1], v = pts[i];
      const horiz = u.y === v.y;
      const lo = Math.min(horiz ? u.x : u.y, horiz ? v.x : v.y);
      const hi = Math.max(horiz ? u.x : u.y, horiz ? v.x : v.y);
      const line = horiz ? u.y : u.x;
      for (const a of plan.axes) {
        const aHoriz = a.y0 === a.y1;
        if (aHoriz !== horiz) continue;
        const aline = aHoriz ? a.y0 : a.x0;
        const d = Math.abs(line - aline);
        if (d >= 24) continue;
        const alo = aHoriz ? Math.min(a.x0, a.x1) : Math.min(a.y0, a.y1);
        const ahi = aHoriz ? Math.max(a.x0, a.x1) : Math.max(a.y0, a.y1);
        const ov = Math.min(hi, ahi) - Math.max(lo, alo) + 1;
        if (ov <= 0) continue;
        pen += (24 - d) * ov;
      }
    }
    return pen;
  }

  function placeSpec(plan, spec, seed) {
    const cands = [];
    for (const pr of spec.pairs) {
      for (const c of routeCandidates(pr.S, pr.T, seed, spec.salt,
        spec.minB, spec.maxB)) {
        cands.push(c);
      }
    }
    const score = (c) => c.len + 26 * (c.bends - 2) +
      mainProximity(plan, c.pts);
    cands.sort((u, v) => (score(u) - score(v)) || (u.bends - v.bends));
    for (const c of cands) {
      if (!boundaryMainOk(c.pts)) continue;
      if (paintMainRouteChecked(plan, c.pts, spec.link)) return c;
    }
    return null;
  }

  const POI_TIERS = { market: 0, church: 1, castle: 2,
    rathaus: 3, townhall: 3, gilde: 3, guild: 3, markethalle: 3,
    kloster: 4, monastery: 4, spital: 4, hospital: 4 };

  function poiTier(k) {
    return POI_TIERS[k] != null ? POI_TIERS[k] : 5;
  }

  function poiPlazaRect(plan, k) {
    const r = plan.pois[k];
    if (!r || r.x0 == null) return null;
    return r.forecourt || r;
  }

  function poiHasMain(plan, r) {
    const t = plan.tiles;
    for (let x = r.x0; x <= r.x1; x++) {
      for (const y of [r.y0 - 1, r.y1 + 1]) {
        if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
        const p = y * WORLD_W + x;
        if (t[p] === ROAD && plan.roadClass[p] === ROAD_MAIN) return true;
      }
    }
    for (let y = r.y0; y <= r.y1; y++) {
      for (const x of [r.x0 - 1, r.x1 + 1]) {
        if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
        const p = y * WORLD_W + x;
        if (t[p] === ROAD && plan.roadClass[p] === ROAD_MAIN) return true;
      }
    }
    return false;
  }

  function poiSortInfo(plan, k) {
    const m = plan.pois.market, r = poiPlazaRect(plan, k);
    const mx = (m.x0 + m.x1) / 2, my = (m.y0 + m.y1) / 2;
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    return { tier: poiTier(k), d: Math.hypot(cx - mx, cy - my) };
  }

  function poiSortList(plan) {
    const out = [];
    for (const k of Object.keys(plan.pois)) {
      if (k === 'market') continue;
      const r = poiPlazaRect(plan, k);
      if (!r) continue;
      const s = poiSortInfo(plan, k);
      out.push({ k, r, tier: s.tier, d: s.d });
    }
    out.sort((a, b) => (a.tier - b.tier) || (a.d - b.d) ||
      (a.k < b.k ? -1 : (a.k > b.k ? 1 : 0)));
    return out;
  }

  function graphAttachCands(plan, r) {
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    const out = [];
    for (const a of plan.axes) {
      const horiz = a.y0 === a.y1;
      const lo = horiz ? Math.min(a.x0, a.x1) : Math.min(a.y0, a.y1);
      const hi = horiz ? Math.max(a.x0, a.x1) : Math.max(a.y0, a.y1);
      const line = horiz ? a.y0 : a.x0;
      const vs = new Set();
      vs.add(clampInt(horiz ? cx : cy, lo, hi));
      vs.add(lo);
      vs.add(hi);
      vs.add(Math.round((lo + hi) / 2));
      for (const v of vs) {
        const p = horiz ? { x: v, y: line } : { x: line, y: v };
        out.push({ p, d: Math.abs(p.x - cx) + Math.abs(p.y - cy),
          link: a.link });
      }
    }
    out.sort((u, v) => (u.d - v.d) || (u.p.x - v.p.x) ||
      (u.p.y - v.p.y) || (u.link < v.link ? -1 : 1));
    return out;
  }

  function dockPoi(plan, key, r, seed, salt) {
    const cands = [];
    const seen = new Set();
    const pushC = (c, start, on) => {
      const sk = c.pts.map(o => o.x + ',' + o.y).join(';') +
        '|' + start.x + ',' + start.y;
      if (seen.has(sk)) return;
      seen.add(sk);
      cands.push({ pts: c.pts, bends: c.bends, len: c.len, start, on });
    };
    for (const ap of graphAttachCands(plan, r).slice(0, 12)) {
      const T = poiEdge(r, ap.p);
      if (!T) continue;
      if (ap.p.x === T.x && ap.p.y === T.y) continue;
      for (const c of routeCandidates(ap.p, T, seed, salt, 1, 2)) {
        pushC(c, ap.p, ap.link);
      }
    }
    const m = plan.pois.market;
    if (m) {
      for (const pr of poiBranchPairs(m, r)) {
        for (const c of routeCandidates(pr.S, pr.T, seed, salt + 3, 1, 2)) {
          pushC(c, pr.S, 'market');
        }
      }
    }
    const score = (c) => c.len + 26 * (c.bends - 2) +
      mainProximity(plan, c.pts) + (c.on === 'market' ? 60 : 0);
    cands.sort((u, v) => (score(u) - score(v)) || (u.bends - v.bends) ||
      (u.start.x - v.start.x) || (u.start.y - v.start.y));
    for (const c of cands) {
      if (!boundaryMainOk(c.pts)) continue;
      if (paintMainRouteChecked(plan, c.pts, key)) return c;
    }
    return null;
  }

  function dockPois(plan, seed) {
    const list = poiSortList(plan);
    plan.dockOrder = list.map(o => o.k);
    plan.dockAttach = {};
    for (let idx = 0; idx < list.length; idx++) {
      const it = list[idx];
      if (poiHasMain(plan, it.r)) continue;
      const res = dockPoi(plan, it.k, it.r, seed,
        1200 + it.k.length * 17 + idx);
      if (!res) continue;
      plan.dockAttach[it.k] = { x: res.start.x, y: res.start.y,
        on: res.on };
      if (res.on !== 'market' &&
          !plan.mainNodes.some(n => n.x === res.start.x && n.y === res.start.y)) {
        plan.mainNodes.push({ x: res.start.x, y: res.start.y,
          link: res.on });
      }
      for (let i = 1; i < res.pts.length - 1; i++) {
        const p = res.pts[i];
        if (plan.mainNodes.some(n => n.x === p.x && n.y === p.y)) continue;
        plan.mainNodes.push({ x: p.x, y: p.y, link: it.k });
      }
    }
  }

  function isGateLink(k) {
    return k === 'gateN' || k === 'gateS' || k === 'gateW' || k === 'gateE';
  }

  function overlapSpan(a0, a1, b0, b1) {
    return Math.min(Math.max(a0, a1), Math.max(b0, b1)) -
      Math.max(Math.min(a0, a1), Math.min(b0, b1)) + 1;
  }

  function axisLen(a) {
    return Math.abs(a.x1 - a.x0) + Math.abs(a.y1 - a.y0);
  }

  function axesToPoints(axes) {
    const pts = [];
    for (const a of axes) {
      if (!pts.length) {
        pts.push({ x: a.x0, y: a.y0 }, { x: a.x1, y: a.y1 });
        continue;
      }
      const last = pts[pts.length - 1];
      if (last.x === a.x0 && last.y === a.y0) {
        pts.push({ x: a.x1, y: a.y1 });
      } else if (last.x === a.x1 && last.y === a.y1) {
        pts.push({ x: a.x0, y: a.y0 });
      } else {
        pts.push({ x: a.x0, y: a.y0 }, { x: a.x1, y: a.y1 });
      }
    }
    return cleanPts(pts);
  }

  function rebuildRouteLinks(plan) {
    const byLink = {};
    for (const a of plan.axes) {
      (byLink[a.link] = byLink[a.link] || []).push(a);
    }
    plan.routeLinks = {};
    for (const link of Object.keys(byLink)) {
      const pts = axesToPoints(byLink[link]);
      if (pts) plan.routeLinks[link] = pts;
    }
  }

  function mergeMainAxes(plan, baseTiles, baseRC) {
    const rank = {};
    (plan.dockOrder || []).forEach((k, i) => { rank[k] = i; });
    let merged = 0;
    for (let guard = 0; guard < 20; guard++) {
      let victim = null, keeper = null;
      for (let i = 0; i < plan.axes.length && !victim; i++) {
        for (let j = i + 1; j < plan.axes.length; j++) {
          const u = plan.axes[i], v = plan.axes[j];
          const uh = u.y0 === u.y1, vh = v.y0 === v.y1;
          if (uh !== vh) continue;
          let dist, ov;
          if (uh) {
            dist = Math.abs(u.y0 - v.y0);
            ov = overlapSpan(u.x0, u.x1, v.x0, v.x1);
          } else {
            dist = Math.abs(u.x0 - v.x0);
            ov = overlapSpan(u.y0, u.y1, v.y0, v.y1);
          }
          if (dist >= 32 || ov <= 30) continue;
          if (isGateLink(u.link) && isGateLink(v.link)) continue;
          if (isGateLink(u.link)) {
            victim = v; keeper = u;
          } else if (isGateLink(v.link)) {
            victim = u; keeper = v;
          } else {
            const pu = 1 + (rank[u.link] != null ? rank[u.link] : 99);
            const pv = 1 + (rank[v.link] != null ? rank[v.link] : 99);
            if (pu > pv || (pu === pv && axisLen(u) < axisLen(v))) {
              victim = u; keeper = v;
            } else {
              victim = v; keeper = u;
            }
          }
          break;
        }
      }
      if (!victim) break;
      plan.axes = plan.axes.filter(a => a !== victim);
      const horiz = keeper.y0 === keeper.y1;
      for (const p of [{ x: victim.x0, y: victim.y0 },
        { x: victim.x1, y: victim.y1 }]) {
        const snap = horiz
          ? { x: clampInt(p.x, Math.min(keeper.x0, keeper.x1),
              Math.max(keeper.x0, keeper.x1)), y: keeper.y0 }
          : { x: keeper.x0, y: clampInt(p.y, Math.min(keeper.y0, keeper.y1),
              Math.max(keeper.y0, keeper.y1)) };
        if (!plan.mainNodes.some(n => n.x === snap.x && n.y === snap.y)) {
          plan.mainNodes.push({ x: snap.x, y: snap.y, link: keeper.link });
        }
      }
      merged++;
    }
    if (merged > 0) {
      plan.tiles.set(baseTiles);
      plan.roadClass.set(baseRC);
      const kept = plan.axes.slice();
      plan.axes = [];
      for (const a of kept) {
        paintMainSeg(plan, a.x0, a.y0, a.x1, a.y1, a.link);
      }
      rebuildRouteLinks(plan);
    }
    plan.mergeCount = merged;
  }

  function internalRoute(plan, quad, fA, fB, mode) {
    const pair = { NE: ['N', 'E'], NW: ['N', 'W'],
      SE: ['S', 'E'], SW: ['S', 'W'] }[quad];
    if (!pair) return null;
    const A = pointOnGate(plan, pair[0], fA);
    const B = pointOnGate(plan, pair[1], fB);
    if (!A || !B) return null;
    if (mode === 'HV' && A.orient === 'V' && B.orient === 'H') {
      return cleanPts([A, { x: B.x, y: A.y }, B]);
    }
    if (mode === 'VH' && A.orient === 'H' && B.orient === 'V') {
      return cleanPts([A, { x: A.x, y: B.y }, B]);
    }
    return null;
  }

  function connectPoi(plan, rect, link, exit, away) {
    const cands = [];
    for (const a of plan.axes) {
      if (a.x0 === a.x1 && a.y0 === a.y1) continue;
      const horiz = a.y0 === a.y1;
      if (horiz) {
        let x, start;
        if (exit) {
          x = exit.x;
          if (x < Math.min(a.x0, a.x1) || x > Math.max(a.x0, a.x1)) continue;
          start = { x: exit.x, y: exit.y };
        } else {
          x = Math.max(Math.min(a.x0, a.x1),
            Math.min(Math.max(a.x0, a.x1), Math.round((rect.x0 + rect.x1) / 2)));
          if (a.y0 < rect.y0) start = { x, y: rect.y0 - 1 };
          else if (a.y0 > rect.y1) start = { x, y: rect.y1 + 1 };
          else continue;
        }
        const end = { x, y: a.y0 };
        if (start.y === end.y) continue;
        if (plan.tiles[end.y * WORLD_W + end.x] !== ROAD) continue;
        cands.push({ pts: cleanPts([start, end]),
          dist: Math.abs(start.y - end.y) });
      } else {
        let y, start;
        if (exit) {
          y = exit.y;
          if (y < Math.min(a.y0, a.y1) || y > Math.max(a.y0, a.y1)) continue;
          start = { x: exit.x, y: exit.y };
        } else {
          y = Math.max(Math.min(a.y0, a.y1),
            Math.min(Math.max(a.y0, a.y1), Math.round((rect.y0 + rect.y1) / 2)));
          if (a.x0 < rect.x0) start = { x: rect.x0 - 1, y };
          else if (a.x0 > rect.x1) start = { x: rect.x1 + 1, y };
          else continue;
        }
        const end = { x: a.x0, y };
        if (start.x === end.x) continue;
        if (plan.tiles[end.y * WORLD_W + end.x] !== ROAD) continue;
        cands.push({ pts: cleanPts([start, end]),
          dist: Math.abs(start.x - end.x) });
      }
    }
    if (exit && (away.x !== 0 || away.y !== 0)) {
      for (const a of plan.axes) {
        const horiz = a.y0 === a.y1;
        if (horiz) {
          const ex = exit.x + away.x;
          if (ex < Math.min(a.x0, a.x1) || ex > Math.max(a.x0, a.x1)) continue;
          const end = { x: ex, y: a.y0 };
          if (plan.tiles[end.y * WORLD_W + end.x] !== ROAD) continue;
          const pts = cleanPts([exit, { x: ex, y: exit.y }, end]);
          if (pts) cands.push({ pts, dist: Math.abs(exit.y - a.y0) + away.x });
        } else {
          const ey = exit.y + away.y;
          if (ey < Math.min(a.y0, a.y1) || ey > Math.max(a.y0, a.y1)) continue;
          const end = { x: a.x0, y: ey };
          if (plan.tiles[end.y * WORLD_W + end.x] !== ROAD) continue;
          const pts = cleanPts([exit, { x: exit.x, y: ey }, end]);
          if (pts) cands.push({ pts, dist: Math.abs(exit.x - a.x0) + away.y });
        }
      }
    }
    cands.sort((u, v) => u.dist - v.dist);
    for (const c of cands) {
      if (paintMainRouteChecked(plan, c.pts, link)) return true;
    }
    return false;
  }

  function nodeFree(plan, x0, y0) {
    if (x0 < 0 || y0 < 0 || x0 + 8 > WORLD_W || y0 + 8 > WORLD_H) return false;
    for (let y = y0; y < y0 + 8; y++) {
      for (let x = x0; x < x0 + 8; x++) {
        const p = y * WORLD_W + x;
        if (!insideTile(plan, x, y)) return false;
        if (plan.dist[p] < 4) return false;
        if (inPoiRect(plan, x, y)) return false;
        const tv = plan.tiles[p];
        if (tv === WALL || tv === WATER || tv === PLAZA ||
            tv === CHURCH || tv === CASTLE || tv === BRIDGE) return false;
      }
    }
    return true;
  }

  function placeChunkNode(plan, s) {
    const prefX = s.cx * MAIN_CHUNK + 30 +
      40 * hash2i(s.cx, s.cy, plan.seed + 701);
    const prefY = s.cy * MAIN_CHUNK + 30 +
      40 * hash2i(s.cx + 31, s.cy + 17, plan.seed + 709);
    let best = null, bestD = 1e9;
    for (let y0 = s.cy * MAIN_CHUNK + 12;
      y0 <= s.cy * MAIN_CHUNK + 80; y0 += 2) {
      for (let x0 = s.cx * MAIN_CHUNK + 12;
        x0 <= s.cx * MAIN_CHUNK + 80; x0 += 2) {
        const cx = x0 + 4, cy = y0 + 4;
        if ((cx % MAIN_CHUNK) === 50 && (cy % MAIN_CHUNK) === 50) continue;
        if (!nodeFree(plan, x0, y0)) continue;
        const d = Math.hypot(cx - prefX, cy - prefY);
        if (d < bestD) {
          bestD = d;
          best = { x0, y0, x1: x0 + 7, y1: y0 + 7, cx, cy };
        }
      }
    }
    return best;
  }

  function boundaryMainOk(pts) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (a.x === b.x && a.y !== b.y) {
        const len = Math.abs(b.y - a.y);
        if (len > 15) {
          const m = a.x % 100;
          if (m < 3 || 100 - m < 3) return false;
        }
      } else if (a.y === b.y && a.x !== b.x) {
        const len = Math.abs(b.x - a.x);
        if (len > 15) {
          const m = a.y % 100;
          if (m < 3 || 100 - m < 3) return false;
        }
      }
    }
    return true;
  }

  function edgePath(plan, A, B) {
    const aC = { x: A.node.cx, y: A.node.cy };
    const bC = { x: B.node.cx, y: B.node.cy };
    const portFracs = [];
    const h = hash2i(Math.min(A.cx, B.cx) * 13 + Math.max(A.cx, B.cx),
      Math.min(A.cy, B.cy) * 17 + Math.max(A.cy, B.cy), plan.seed + 733);
    portFracs.push(0.2 + 0.6 * h);
    for (let f = 0.2; f <= 0.801; f += 0.1) portFracs.push(f);
    if (A.cx !== B.cx && A.cy === B.cy) {
      const xb = Math.max(A.cx, B.cx) * MAIN_CHUNK;
      const l1 = cleanPts([aC, { x: aC.x, y: bC.y }, bC]);
      if (l1 && routeClear(plan, l1) && boundaryMainOk(l1)) {
        return { pts: l1, port: { x: xb, y: bC.y, dir: 'H', width: 7 } };
      }
      const l2 = cleanPts([aC, { x: bC.x, y: aC.y }, bC]);
      if (l2 && routeClear(plan, l2) && boundaryMainOk(l2)) {
        return { pts: l2, port: { x: xb, y: aC.y, dir: 'H', width: 7 } };
      }
      for (const f of portFracs) {
        const yp = Math.round(A.cy * MAIN_CHUNK + MAIN_CHUNK * f);
        const pts = cleanPts([aC, { x: aC.x, y: yp },
          { x: bC.x, y: yp }, bC]);
        if (!pts || !routeClear(plan, pts) || !boundaryMainOk(pts)) continue;
        return { pts, port: { x: xb, y: yp, dir: 'H', width: 7 } };
      }
    } else if (A.cy !== B.cy && A.cx === B.cx) {
      const yb = Math.max(A.cy, B.cy) * MAIN_CHUNK;
      const l1 = cleanPts([aC, { x: bC.x, y: aC.y }, bC]);
      if (l1 && routeClear(plan, l1) && boundaryMainOk(l1)) {
        return { pts: l1, port: { x: bC.x, y: yb, dir: 'V', width: 7 } };
      }
      const l2 = cleanPts([aC, { x: aC.x, y: bC.y }, bC]);
      if (l2 && routeClear(plan, l2) && boundaryMainOk(l2)) {
        return { pts: l2, port: { x: aC.x, y: yb, dir: 'V', width: 7 } };
      }
      for (const f of portFracs) {
        const xp = Math.round(A.cx * MAIN_CHUNK + MAIN_CHUNK * f);
        const pts = cleanPts([aC, { x: xp, y: aC.y },
          { x: xp, y: bC.y }, bC]);
        if (!pts || !routeClear(plan, pts) || !boundaryMainOk(pts)) continue;
        return { pts, port: { x: xp, y: yb, dir: 'V', width: 7 } };
      }
    }
    return null;
  }

  function orthoPath(plan, start, end) {
    const tries = [];
    tries.push([start, { x: end.x, y: start.y }, end]);
    tries.push([start, { x: start.x, y: end.y }, end]);
    for (let m = 0; m <= WORLD_H; m += 8) {
      tries.push([start, { x: start.x, y: m }, { x: end.x, y: m }, end]);
    }
    for (let m = 0; m <= WORLD_W; m += 8) {
      tries.push([start, { x: m, y: start.y }, { x: m, y: end.y }, end]);
    }
    let best = null, bestLen = 1e9;
    for (const raw of tries) {
      const pts = cleanPts(raw);
      if (!pts) continue;
      if (!routeClear(plan, pts) || !boundaryMainOk(pts)) continue;
      let len = 0;
      for (let i = 1; i < pts.length; i++) {
        len += Math.abs(pts[i].x - pts[i - 1].x) +
          Math.abs(pts[i].y - pts[i - 1].y);
      }
      if (len < bestLen) { bestLen = len; best = pts; }
    }
    return best;
  }

  function poiEdge(r, node) {
    const mx = Math.round((r.x0 + r.x1) / 2);
    const my = Math.round((r.y0 + r.y1) / 2);
    if (node.x < r.x0) return { x: r.x0 - 1, y: my };
    if (node.x > r.x1) return { x: r.x1 + 1, y: my };
    if (node.y < r.y0) return { x: mx, y: r.y0 - 1 };
    if (node.y > r.y1) return { x: mx, y: r.y1 + 1 };
    return { x: r.x0 - 1, y: my };
  }

  function buildRoads(plan) {
    const seed = plan.seed;
    const m = plan.pois.market;
    const specs = [];
    for (const g of plan.gates) {
      const S = g.side === 'N' || g.side === 'S'
        ? { x: g.gx, y: g.inside } : { x: g.inside, y: g.gy };
      specs.push({ link: 'gate' + g.side,
        pairs: [{ S, T: marketAnchor(g, m) }],
        salt: 130 + g.side.charCodeAt(0) });
    }
    const byKey = {};
    for (const s of specs) byKey[s.link] = s;
    const orders = [
      ['gateN', 'gateS', 'gateW', 'gateE'],
      ['gateS', 'gateN', 'gateW', 'gateE'],
      ['gateW', 'gateE', 'gateN', 'gateS'],
      ['gateE', 'gateW', 'gateS', 'gateN']
    ];
    const baseTiles = plan.tiles.slice();
    const baseRC = plan.roadClass.slice();
    let best = null, bestN = -1;
    let placed = false;
    for (const order of orders) {
      plan.tiles.set(baseTiles);
      plan.roadClass.set(baseRC);
      plan.axes = [];
      plan.routeLinks = {};
      plan.gateRoutes = {};
      plan.gateLinks = {};
      plan.churchLink = null;
      plan.castleLink = null;
      plan.mainNodes = [];
      plan.dockOrder = [];
      plan.dockAttach = {};
      plan.mergeCount = 0;
      const nodeSeen = new Set();
      let ok = true;
      for (const key of order) {
        const chosen = placeSpec(plan, byKey[key], seed);
        if (!chosen) { ok = false; break; }
        for (let i = 1; i < chosen.pts.length - 1; i++) {
          const p = chosen.pts[i];
          const nk = p.x + ',' + p.y;
          if (nodeSeen.has(nk)) continue;
          nodeSeen.add(nk);
          plan.mainNodes.push({ x: p.x, y: p.y, link: key });
        }
      }
      if (plan.axes.length > bestN) {
        bestN = plan.axes.length;
        best = { tiles: plan.tiles.slice(), rc: plan.roadClass.slice(),
          axes: plan.axes.slice(), links: Object.assign({}, plan.routeLinks),
          mainNodes: plan.mainNodes.slice() };
      }
      if (!ok) continue;
      placed = true;
      break;
    }
    if (!placed && best) {
      plan.tiles.set(best.tiles);
      plan.roadClass.set(best.rc);
      plan.axes = best.axes;
      plan.routeLinks = best.links;
      plan.mainNodes = best.mainNodes;
    }
    dockPois(plan, seed);
    mergeMainAxes(plan, baseTiles, baseRC);
    plan.churchLink = plan.routeLinks.church || null;
    plan.castleLink = plan.routeLinks.castle || null;
    plan.gateRoutes = {};
    plan.gateLinks = {};
    for (const g of plan.gates) {
      const route = plan.routeLinks['gate' + g.side];
      if (!route) continue;
      plan.gateRoutes[g.side] = route.slice();
      plan.gateLinks[g.side] = route.slice();
    }
    plan.chunkNet = null;
  }
  function paintWallGasse(plan) {
    const t = plan.tiles;
    plan.wallGasseTiles = 0;
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const p = y * WORLD_W + x;
        const d = plan.dist[p];
        if (d < 4 || d > 6) continue;
        if (t[p] !== GRASS) continue;
        if (inPoiRect(plan, x, y)) continue;
        t[p] = ROAD;
        plan.roadClass[p] = ROAD_GASSE;
        plan.wallGasseTiles++;
      }
    }
  }

  function buildPlotBuffer(plan, r) {
    const buf = new Uint8Array(WORLD_W * WORLD_H);
    for (const key of ['market', 'church', 'castle']) {
      const R = plan.pois[key];
      if (!R) continue;
      const x0 = Math.max(0, R.x0 - r), x1 = Math.min(WORLD_W - 1, R.x1 + r);
      const y0 = Math.max(0, R.y0 - r), y1 = Math.min(WORLD_H - 1, R.y1 + r);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) buf[y * WORLD_W + x] = 1;
      }
    }
    const F = plan.pois.castle && plan.pois.castle.forecourt;
    if (F) {
      const x0 = Math.max(0, F.x0 - r), x1 = Math.min(WORLD_W - 1, F.x1 + r);
      const y0 = Math.max(0, F.y0 - r), y1 = Math.min(WORLD_H - 1, F.y1 + r);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) buf[y * WORLD_W + x] = 1;
      }
    }
    return buf;
  }

  function gassePaint(plan, x, y) {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return false;
    const p = y * WORLD_W + x;
    if (plan.dist[p] < 7 || plan.plotBuffer[p]) return false;
    const t = plan.tiles[p];
    if (t !== GRASS && t !== ROAD) return false;
    if (t === GRASS) {
      plan.tiles[p] = ROAD;
      plan.roadClass[p] = ROAD_GASSE;
      return true;
    }
    return false;
  }

  function bspTilePaint(plan, free, comp, cid, x, y) {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return false;
    const p = y * WORLD_W + x;
    if (!free[p] || comp[p] !== cid || plan.tiles[p] !== GRASS) return false;
    plan.tiles[p] = ROAD;
    plan.roadClass[p] = ROAD_GASSE;
    return true;
  }

  function bspRecordRuns(plan, axis, s, rect) {
    if (axis === 'X') {
      const cx = s - 1;
      let start = -1;
      for (let y = rect.y0; y <= rect.y1; y++) {
        const p = y * WORLD_W + cx;
        const isG = plan.roadClass[p] === ROAD_GASSE;
        if (isG && start < 0) start = y;
        if (!isG && start >= 0) {
          plan.gassenRuns.push({ dir: 'V', pos: s, a: start, b: y - 1 });
          start = -1;
        }
      }
      if (start >= 0) plan.gassenRuns.push({ dir: 'V', pos: s, a: start, b: rect.y1 });
    } else {
      const cy = s - 1;
      let start = -1;
      for (let x = rect.x0; x <= rect.x1; x++) {
        const p = cy * WORLD_W + x;
        const isG = plan.roadClass[p] === ROAD_GASSE;
        if (isG && start < 0) start = x;
        if (!isG && start >= 0) {
          plan.gassenRuns.push({ dir: 'H', pos: s, a: start, b: x - 1 });
          start = -1;
        }
      }
      if (start >= 0) plan.gassenRuns.push({ dir: 'H', pos: s, a: start, b: rect.x1 });
    }
  }

  function bspPaintSplit(plan, free, comp, cid, axis, s, rect) {
    if (axis === 'X') {
      let start = -1;
      for (let y = rect.y0; y <= rect.y1; y++) {
        let painted = false;
        for (let x = s - 2; x <= s + 1; x++) {
          if (bspTilePaint(plan, free, comp, cid, x, y)) painted = true;
        }
        if (painted && start < 0) start = y;
        if (!painted && start >= 0) {
          plan.gassenRuns.push({ dir: 'V', pos: s, a: start, b: y - 1 });
          start = -1;
        }
      }
      if (start >= 0) {
        plan.gassenRuns.push({ dir: 'V', pos: s, a: start, b: rect.y1 });
      }
    } else {
      let start = -1;
      for (let x = rect.x0; x <= rect.x1; x++) {
        let painted = false;
        for (let y = s - 2; y <= s + 1; y++) {
          if (bspTilePaint(plan, free, comp, cid, x, y)) painted = true;
        }
        if (painted && start < 0) start = x;
        if (!painted && start >= 0) {
          plan.gassenRuns.push({ dir: 'H', pos: s, a: start, b: x - 1 });
          start = -1;
        }
      }
      if (start >= 0) {
        plan.gassenRuns.push({ dir: 'H', pos: s, a: start, b: rect.x1 });
      }
    }
  }

  function bspSplitConflict(plan, axis, s, rect) {
    const lo = axis === 'X' ? rect.y0 : rect.x0;
    const hi = axis === 'X' ? rect.y1 : rect.x1;
    for (const a of plan.axes) {
      const aVert = a.x0 === a.x1;
      if (axis === 'X' ? !aVert : aVert) continue;
      const line = axis === 'X' ? a.x0 : a.y0;
      if (Math.abs(s - line) >= 18) continue;
      const alo = axis === 'X' ? Math.min(a.y0, a.y1) : Math.min(a.x0, a.x1);
      const ahi = axis === 'X' ? Math.max(a.y0, a.y1) : Math.max(a.x0, a.x1);
      if (Math.min(hi, ahi) - Math.max(lo, alo) + 1 >= 20) return true;
    }
    for (const r of plan.gassenRuns) {
      const same = axis === 'X' ? r.dir === 'V' : r.dir === 'H';
      if (!same) continue;
      if (Math.abs(s - r.pos) >= 18) continue;
      if (Math.min(hi, r.b) - Math.max(lo, r.a) + 1 >= 20) return true;
    }
    return false;
  }

  function addBspBlock(plan, free, comp, cid, rect, out) {
    const w = rect.x1 - rect.x0 + 1, h = rect.y1 - rect.y0 + 1;
    if (w < 20 || h < 20 || w > 60 || h > 60) return;
    if (w * h < 400) return;
    let f = 0;
    for (let y = rect.y0; y <= rect.y1; y++) {
      for (let x = rect.x0; x <= rect.x1; x++) {
        const p = y * WORLD_W + x;
        if (free[p] && comp[p] === cid) f++;
      }
    }
    if (f / (w * h) < 0.60) return;
    let front = false;
    for (let x = rect.x0; x <= rect.x1 && !front; x++) {
      if (rect.y0 > 0 && (plan.tiles[(rect.y0 - 1) * WORLD_W + x] === ROAD ||
          plan.tiles[(rect.y0 - 1) * WORLD_W + x] === PLAZA)) front = true;
      if (rect.y1 < WORLD_H - 1 && (plan.tiles[(rect.y1 + 1) * WORLD_W + x] === ROAD ||
          plan.tiles[(rect.y1 + 1) * WORLD_W + x] === PLAZA)) front = true;
    }
    for (let y = rect.y0; y <= rect.y1 && !front; y++) {
      if (rect.x0 > 0 && (plan.tiles[y * WORLD_W + rect.x0 - 1] === ROAD ||
          plan.tiles[y * WORLD_W + rect.x0 - 1] === PLAZA)) front = true;
      if (rect.x1 < WORLD_W - 1 && (plan.tiles[y * WORLD_W + rect.x1 + 1] === ROAD ||
          plan.tiles[y * WORLD_W + rect.x1 + 1] === PLAZA)) front = true;
    }
    if (!front) return;
    out.push({ x0: rect.x0, y0: rect.y0, w, h, area: w * h, free: f });
  }

  function bspShrink(free, comp, cid, rect, keep) {
    let x0 = WORLD_W, y0 = WORLD_H, x1 = -1, y1 = -1;
    for (let y = rect.y0; y <= rect.y1; y++) {
      for (let x = rect.x0; x <= rect.x1; x++) {
        const p = y * WORLD_W + x;
        if (!free[p] || comp[p] !== cid) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < x0 || y1 < y0) return null;
    const r = { x0, y0, x1, y1 };
    if (keep === 'right') r.x1 = rect.x1;
    else if (keep === 'left') r.x0 = rect.x0;
    else if (keep === 'bottom') r.y1 = rect.y1;
    else if (keep === 'top') r.y0 = rect.y0;
    return r;
  }

  function bspRect(plan, free, comp, cid, rect, out, depth) {
    const w = rect.x1 - rect.x0 + 1, h = rect.y1 - rect.y0 + 1;
    if (w <= 0 || h <= 0 || w < 20 || h < 20 || depth > 24) return;
    const need60 = w > 60 || h > 60;
    const need32 = w > 32 || h > 32;
    if (!need32) { addBspBlock(plan, free, comp, cid, rect, out); return; }
    if (!need60 && hash2i(cid * 37 + depth, 29, plan.seed + 913) < 0.20) {
      addBspBlock(plan, free, comp, cid, rect, out);
      return;
    }
    let axis;
    if (w > 60 && h <= 60) axis = 'X';
    else if (h > 60 && w <= 60) axis = 'Y';
    else if (w > 60 && h > 60) axis = w >= h ? 'X' : 'Y';
    else if (w > 32 && h > 32) {
      axis = hash2i(cid * 41 + depth, 47, plan.seed + 917) < 0.5 ? 'X' : 'Y';
    } else axis = w > 32 ? 'X' : 'Y';
    let L = axis === 'X' ? w : h;
    if (L < 44) {
      const otherAxis = axis === 'X' ? 'Y' : 'X';
      const otherL = otherAxis === 'X' ? w : h;
      if (otherL >= 44) { axis = otherAxis; L = otherL; }
      else { addBspBlock(plan, free, comp, cid, rect, out); return; }
    }
    const lo = axis === 'X' ? rect.x0 : rect.y0;
    const hi = axis === 'X' ? rect.x1 : rect.y1;
    const fr = 0.30 + 0.40 * hash2i(cid * 31 + depth,
      (axis === 'X' ? w : h) + 7, plan.seed + 919);
    let s = lo + Math.round(L * fr);
    const minS = lo + 22, maxS = hi - 21;
    if (minS > maxS) { addBspBlock(plan, free, comp, cid, rect, out); return; }
    s = Math.max(minS, Math.min(maxS, s));
    if (bspSplitConflict(plan, axis, s, rect)) {
      let found = false;
      for (let d = 2; d <= 12 && !found; d += 2) {
        for (const ss of [s - d, s + d]) {
          if (ss < minS || ss > maxS) continue;
          if (!bspSplitConflict(plan, axis, ss, rect)) { s = ss; found = true; break; }
        }
      }
      if (!found) { addBspBlock(plan, free, comp, cid, rect, out); return; }
    }
    bspPaintSplit(plan, free, comp, cid, axis, s, rect);
    if (axis === 'X') {
      const l = bspShrink(free, comp, cid,
        { x0: rect.x0, x1: s - 3, y0: rect.y0, y1: rect.y1 }, 'right');
      const r = bspShrink(free, comp, cid,
        { x0: s + 2, x1: rect.x1, y0: rect.y0, y1: rect.y1 }, 'left');
      if (l) bspRect(plan, free, comp, cid, l, out, depth + 1);
      if (r) bspRect(plan, free, comp, cid, r, out, depth + 1);
    } else {
      const t = bspShrink(free, comp, cid,
        { x0: rect.x0, x1: rect.x1, y0: rect.y0, y1: s - 3 }, 'bottom');
      const b = bspShrink(free, comp, cid,
        { x0: rect.x0, x1: rect.x1, y0: s + 2, y1: rect.y1 }, 'top');
      if (t) bspRect(plan, free, comp, cid, t, out, depth + 1);
      if (b) bspRect(plan, free, comp, cid, b, out, depth + 1);
    }
  }

  function recordActualH(plan, cy, x0, x1) {
    let start = -1;
    for (let x = x0; x <= x1; x++) {
      const g = plan.roadClass[cy * WORLD_W + x] === ROAD_GASSE;
      if (g && start < 0) start = x;
      if (!g && start >= 0) {
        plan.gassenRuns.push({ dir: 'H', pos: cy, a: start, b: x - 1 });
        start = -1;
      }
    }
    if (start >= 0) plan.gassenRuns.push({ dir: 'H', pos: cy, a: start, b: x1 });
  }

  function recordActualV(plan, cx, y0, y1) {
    let start = -1;
    for (let y = y0; y <= y1; y++) {
      const g = plan.roadClass[y * WORLD_W + cx] === ROAD_GASSE;
      if (g && start < 0) start = y;
      if (!g && start >= 0) {
        plan.gassenRuns.push({ dir: 'V', pos: cx, a: start, b: y - 1 });
        start = -1;
      }
    }
    if (start >= 0) plan.gassenRuns.push({ dir: 'V', pos: cx, a: start, b: y1 });
  }

  function fallbackPacking(plan, free, used) {
    const remain = new Uint8Array(WORLD_W * WORLD_H);
    for (let p = 0; p < free.length; p++) {
      if (free[p] && !used[p]) remain[p] = 1;
    }
    const seen = new Uint8Array(WORLD_W * WORLD_H);
    for (let s = 0; s < remain.length; s++) {
      if (!remain[s] || seen[s]) continue;
      const st = [s];
      seen[s] = 1;
      let x0 = WORLD_W, y0 = WORLD_H, x1 = -1, y1 = -1, count = 0;
      while (st.length) {
        const p = st.pop();
        count++;
        const x = p % WORLD_W, y = (p / WORLD_W) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        const nb = [];
        if (x > 0) nb.push(p - 1);
        if (x < WORLD_W - 1) nb.push(p + 1);
        if (y > 0) nb.push(p - WORLD_W);
        if (y < WORLD_H - 1) nb.push(p + WORLD_W);
        for (const q of nb) {
          if (remain[q] && !seen[q]) { seen[q] = 1; st.push(q); }
        }
      }
      if (count < 5000) continue;
      const stripH = 30 + 8 * Math.floor(hash2i(x0, y0, plan.seed + 1301) * 4);
      let lastEnd = y0 - 1;
      for (let sy = y0; sy <= y1; sy += stripH + 4) {
        const yy1 = Math.min(y1, sy + stripH - 1);
        if (yy1 - sy + 1 < 20) break;
        lastEnd = yy1;
        if (sy > y0) {
          for (let y = sy - 4; y < sy; y++) {
            for (let x = x0; x <= x1; x++) {
              const p = y * WORLD_W + x;
              if (remain[p]) {
                plan.tiles[p] = ROAD;
                plan.roadClass[p] = ROAD_GASSE;
                remain[p] = 0;
              }
            }
          }
          recordActualH(plan, sy - 2, x0, x1);
        }
        let x = x0;
        while (x <= x1) {
          const w = 26 + Math.floor(hash2i(x, sy, plan.seed + 1307) * 25);
          if (x + w - 1 > x1) break;
          let f = 0;
          for (let y = sy; y <= yy1; y++) {
            for (let xx = x; xx < x + w; xx++) {
              if (remain[y * WORLD_W + xx]) f++;
            }
          }
          if (f / (w * (yy1 - sy + 1)) < 0.60) { x++; continue; }
          const merge = hash2i(x, sy, plan.seed + 1309) < 0.175;
          if (!merge) {
            for (let y = sy; y <= yy1; y++) {
              for (let xx = x + w; xx < x + w + 4 && xx <= x1; xx++) {
                const p = y * WORLD_W + xx;
                if (remain[p]) {
                  plan.tiles[p] = ROAD;
                  plan.roadClass[p] = ROAD_GASSE;
                  remain[p] = 0;
                }
              }
            }
          }
          let front = false;
          const frontAt = (p) => plan.tiles[p] === ROAD || plan.tiles[p] === PLAZA;
          for (let y = sy; y <= yy1 && !front; y++) {
            if (x + w <= x1 && frontAt(y * WORLD_W + x + w)) front = true;
            if (x > 0 && frontAt(y * WORLD_W + x - 1)) front = true;
          }
          for (let xx = x; xx < x + w && !front; xx++) {
            if (sy > 0 && frontAt((sy - 1) * WORLD_W + xx)) front = true;
            if (frontAt((yy1 + 1) * WORLD_W + xx)) front = true;
          }
          if (front) {
            for (let y = sy; y <= yy1; y++) {
              for (let xx = x; xx < x + w; xx++) {
                used[y * WORLD_W + xx] = 1;
                remain[y * WORLD_W + xx] = 0;
              }
            }
            plan.blocks.push({ x0: x, y0: sy, w, h: yy1 - sy + 1,
              area: w * (yy1 - sy + 1), free: f });
            if (!merge) recordActualV(plan, x + w + 1, sy, yy1);
          }
          x += merge ? w : w + 4;
        }
      }
      if (lastEnd >= y0 && lastEnd < y1) {
        const fend = Math.min(y1, lastEnd + 4);
        for (let y = lastEnd + 1; y <= fend; y++) {
          for (let x = x0; x <= x1; x++) {
            const p = y * WORLD_W + x;
            if (remain[p]) {
              plan.tiles[p] = ROAD;
              plan.roadClass[p] = ROAD_GASSE;
              remain[p] = 0;
            }
          }
        }
        recordActualH(plan, lastEnd + 2, x0, x1);
      }
    }
  }

  function cleanupGasseStubs(plan) {
    const keep = new Uint8Array(WORLD_W * WORLD_H);
    for (const r of plan.gassenRuns) {
      if (r.b - r.a + 1 < 14) continue;
      if (r.dir === 'V') {
        for (let y = r.a; y <= r.b; y++) {
          for (let x = r.pos - 2; x <= r.pos + 1; x++) {
            if (x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H) {
              keep[y * WORLD_W + x] = 1;
            }
          }
        }
      } else {
        for (let x = r.a; x <= r.b; x++) {
          for (let y = r.pos - 2; y <= r.pos + 1; y++) {
            if (x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H) {
              keep[y * WORLD_W + x] = 1;
            }
          }
        }
      }
    }
    for (let p = 0; p < plan.tiles.length; p++) {
      if (plan.roadClass[p] === ROAD_GASSE && !keep[p] && plan.dist[p] >= 7) {
        plan.tiles[p] = GRASS;
        plan.roadClass[p] = 0;
      }
    }
    plan.gassenRuns = plan.gassenRuns.filter(r => r.b - r.a + 1 >= 14);
  }

  function capDeadEnds(plan) {
    const t = plan.tiles;
    const allowed = (q) => t[q] === WALL || t[q] === PLAZA ||
      t[q] === CHURCH || t[q] === CASTLE || t[q] === ROAD ||
      plan.plotBuffer[q] === 1 || plan.dist[q] < 10;
    for (const r of plan.gassenRuns) {
      for (const end of [r.a, r.b]) {
        const bx = r.dir === 'V' ? r.pos : (end === r.a ? end - 1 : end + 1);
        const by = r.dir === 'V' ? (end === r.a ? end - 1 : end + 1) : r.pos;
        if (bx < 0 || by < 0 || bx >= WORLD_W || by >= WORLD_H) continue;
        const q = by * WORLD_W + bx;
        if (allowed(q) || t[q] !== GRASS) continue;
        let x0, x1, y0, y1;
        if (r.dir === 'V') {
          x0 = r.pos - 2; x1 = r.pos + 1;
          if (end === r.a) { y0 = by - 3; y1 = by; }
          else { y0 = by; y1 = by + 3; }
        } else {
          y0 = r.pos - 2; y1 = r.pos + 1;
          if (end === r.a) { x0 = bx - 3; x1 = bx; }
          else { x0 = bx; x1 = bx + 3; }
        }
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
            const p = y * WORLD_W + x;
            if (t[p] === GRASS && plan.dist[p] >= 10) t[p] = PLAZA;
          }
        }
      }
    }
  }

  function mergeCloseGassen(plan) {
    const runs = plan.gassenRuns;
    const remove = new Uint8Array(runs.length);
    for (let i = 0; i < runs.length; i++) {
      for (let j = i + 1; j < runs.length; j++) {
        const a = runs[i], b = runs[j];
        if (a.dir !== b.dir || Math.abs(a.pos - b.pos) >= 18) continue;
        if (Math.min(a.b, b.b) - Math.max(a.a, b.a) + 1 < 20) continue;
        const la = a.b - a.a + 1, lb = b.b - b.a + 1;
        remove[la <= lb ? i : j] = 1;
      }
      const r = runs[i];
      for (const ax of plan.axes) {
        const same = (r.dir === 'V' && ax.x0 === ax.x1) ||
          (r.dir === 'H' && ax.y0 === ax.y1);
        if (!same) continue;
        const line = r.dir === 'V' ? ax.x0 : ax.y0;
        if (Math.abs(r.pos - line) >= 18) continue;
        const alo = r.dir === 'V' ? Math.min(ax.y0, ax.y1) : Math.min(ax.x0, ax.x1);
        const ahi = r.dir === 'V' ? Math.max(ax.y0, ax.y1) : Math.max(ax.x0, ax.x1);
        if (Math.min(r.b, ahi) - Math.max(r.a, alo) + 1 >= 20) remove[i] = 1;
      }
    }
    const keep = new Uint8Array(WORLD_W * WORLD_H);
    for (let i = 0; i < runs.length; i++) {
      if (remove[i]) continue;
      const r = runs[i];
      if (r.dir === 'V') {
        for (let y = r.a; y <= r.b; y++) {
          for (let x = r.pos - 2; x <= r.pos + 1; x++) {
            if (x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H) {
              keep[y * WORLD_W + x] = 1;
            }
          }
        }
      } else {
        for (let x = r.a; x <= r.b; x++) {
          for (let y = r.pos - 2; y <= r.pos + 1; y++) {
            if (x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H) {
              keep[y * WORLD_W + x] = 1;
            }
          }
        }
      }
    }
    for (let p = 0; p < plan.tiles.length; p++) {
      if (plan.roadClass[p] === ROAD_GASSE && !keep[p] && plan.dist[p] >= 7) {
        plan.tiles[p] = GRASS;
        plan.roadClass[p] = 0;
      }
    }
    plan.gassenRuns = runs.filter((r, i) => !remove[i]);
  }

  function buildGassen(plan) {
    plan.plotBuffer = buildPlotBuffer(plan, 10);
    plan.blocks = [];
    plan.gassenRuns = [];
    const free = new Uint8Array(WORLD_W * WORLD_H);
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const p = y * WORLD_W + x;
        if (plan.dist[p] >= 7 && plan.tiles[p] === GRASS &&
            !plan.plotBuffer[p]) free[p] = 1;
      }
    }
    const comp = new Int32Array(WORLD_W * WORLD_H).fill(-1);
    let cid = 0;
    for (let s = 0; s < free.length; s++) {
      if (!free[s] || comp[s] >= 0) continue;
      const stack = [s];
      comp[s] = cid;
      let x0 = WORLD_W, y0 = WORLD_H, x1 = -1, y1 = -1, count = 0;
      while (stack.length) {
        const p = stack.pop();
        count++;
        const x = p % WORLD_W, y = (p / WORLD_W) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        const nb = [];
        if (x > 0) nb.push(p - 1);
        if (x < WORLD_W - 1) nb.push(p + 1);
        if (y > 0) nb.push(p - WORLD_W);
        if (y < WORLD_H - 1) nb.push(p + WORLD_W);
        for (const q of nb) {
          if (free[q] && comp[q] < 0) { comp[q] = cid; stack.push(q); }
        }
      }
      if (count >= 200) {
        bspRect(plan, free, comp, cid, { x0, y0, x1, y1 }, plan.blocks, 0);
      }
      cid++;
    }
    plan.districts = cid;
    const used = new Uint8Array(WORLD_W * WORLD_H);
    for (const b of plan.blocks) {
      for (let y = b.y0; y < b.y0 + b.h; y++) {
        for (let x = b.x0; x < b.x0 + b.w; x++) used[y * WORLD_W + x] = 1;
      }
    }
    fallbackPacking(plan, free, used);
    cleanupGasseStubs(plan);
    mergeCloseGassen(plan);
    cleanupGasseStubs(plan);
    capDeadEnds(plan);
    plan.blocks.sort((a, b) => (a.x0 - b.x0) || (a.y0 - b.y0) ||
      (a.w - b.w) || (a.h - b.h));
  }
  function canHouseRect(plan, x0, y0, w, h) {
    if (x0 < 1 || y0 < 1 || x0 + w > WORLD_W - 1 || y0 + h > WORLD_H - 1) {
      return false;
    }
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const p = y * WORLD_W + x;
        if (plan.occ[p]) return false;
        if (plan.reserved && plan.reserved[p]) return false;
        if (plan.tiles[p] !== GRASS) return false;
        if (plan.dist[p] < 7) return false;
      }
    }
    return true;
  }

  function placeHouse(plan, x0, y0, w, h, dir, hAxis, hLine, hStart) {
    const frontLen = hAxis === 'H' ? w : h;
    const door = hAxis === 'H'
      ? { x: hStart + Math.floor(frontLen / 2), y: hLine }
      : { x: hLine, y: hStart + Math.floor(frontLen / 2) };
    const dt = plan.tiles[door.y * WORLD_W + door.x];
    if (dt !== ROAD && dt !== PLAZA) return 0;
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const p = y * WORLD_W + x;
        plan.tiles[p] = HOUSE;
        plan.occ[p] = 1;
      }
    }
    plan.houses.push({ x0, y0, w, h, dir, door, doors: [door],
      color: Math.floor(hash2i(x0, y0, plan.seed + 17) * 5) });
    return frontLen;
  }

  function tryHouseH(plan, dir, y, cursor, maxB, w, h) {
    if (cursor + w - 1 > maxB) return 0;
    const y0 = dir === 'S' ? y - h : y + 1;
    if (!canHouseRect(plan, cursor, y0, w, h)) return 0;
    return placeHouse(plan, cursor, y0, w, h, dir, 'H', y, cursor);
  }

  function tryHouseV(plan, dir, x, cursor, maxB, w, h) {
    if (cursor + w - 1 > maxB) return 0;
    const x0 = dir === 'E' ? x - h : x + 1;
    if (!canHouseRect(plan, x0, cursor, h, w)) return 0;
    return placeHouse(plan, x0, cursor, h, w, dir, 'V', x, cursor);
  }

  function plazaWidths(L, seed) {
    if (L < 4) return null;
    if (L <= 6) return [L];
    if (L === 7) return [6];
    const can = new Uint8Array(L + 1);
    can[0] = 1;
    for (let n = 4; n <= L; n++) {
      if ((n >= 4 && can[n - 4]) || (n >= 5 && can[n - 5]) ||
          (n >= 6 && can[n - 6])) can[n] = 1;
    }
    if (!can[L]) return null;
    const out = [];
    let n = L, k = 0;
    while (n > 0) {
      const opts = [4, 5, 6].filter(w => w <= n && can[n - w]);
      if (!opts.length) return null;
      const w = opts[hash2i(k++, n, seed) % opts.length];
      out.push(w);
      n -= w;
    }
    return out;
  }

  function placeRunH(plan, dir, y, a, b) {
    const plazaRun = plan.tiles[y * WORLD_W + a] === PLAZA &&
      plan.tiles[y * WORLD_W + b] === PLAZA;
    if (plazaRun) {
      const widths = plazaWidths(b - a + 1, plan.seed + y * 7);
      if (widths) {
        let cur = a, ok = true;
        for (const w of widths) {
          const h = 10;
          let used = tryHouseH(plan, dir, y, cur, b, w, h);
          if (!used) used = tryHouseH(plan, dir, y, cur, b, w, 8);
          if (!used) used = tryHouseH(plan, dir, y, cur, b, w, 9);
          if (!used) { ok = false; break; }
          cur += used;
        }
        if (ok) return;
      }
    }
    let cursor = a, firstIdx = -1, lastIdx = -1, gapNext = false;
    const code = dir === 'S' ? 1 : 2;
    let guard = 0;
    while (cursor <= b && guard++ < 4000) {
      const isPlaza = plan.tiles[y * WORLD_W + cursor] === PLAZA;
      if (gapNext) {
        cursor += hash2i(cursor, y + 41, plan.seed + 199) < 0.5 ? 2 : 1;
        gapNext = false;
        continue;
      }
      let w = 4 + Math.floor(hash2i(cursor, y + 13, plan.seed + 107) * 3);
      let h = 10;
      if (cursor === a && b - a + 1 <= 6) w = b - a + 1;
      if (cursor + w - 1 > b) w = b - cursor + 1;
      if (w < 4) break;
      let placed = tryHouseH(plan, dir, y, cursor, b, w, h);
      if (!placed) placed = tryHouseH(plan, dir, y, cursor, b, 4, 8);
      if (!placed) placed = tryHouseH(plan, dir, y, cursor, b, 4, 9);
      if (!placed) placed = tryHouseH(plan, dir, y, cursor, b, 5, 8);
      if (placed) {
        if (firstIdx < 0) firstIdx = plan.houses.length - 1;
        lastIdx = plan.houses.length - 1;
        if (!isPlaza && cursor + placed <= b) {
          gapNext = hash2i(cursor + placed, y * 3 + code,
            plan.seed + 101) < 0.18;
        }
      }
      cursor += placed || 1;
    }
    if (firstIdx >= 0) {
      const fh = plan.houses[firstIdx];
      if (fh.x0 > a) shiftHouse(plan, fh, a - fh.x0, 0);
    }
    if (lastIdx >= 0 && lastIdx !== firstIdx) {
      const lh = plan.houses[lastIdx];
      const end = lh.x0 + lh.w - 1;
      if (end < b) shiftHouse(plan, lh, b - end, 0);
    }
  }

  function placeRunV(plan, dir, x, a, b) {
    const plazaRun = plan.tiles[a * WORLD_W + x] === PLAZA &&
      plan.tiles[b * WORLD_W + x] === PLAZA;
    if (plazaRun) {
      const widths = plazaWidths(b - a + 1, plan.seed + x * 11);
      if (widths) {
        let cur = a, ok = true;
        for (const w of widths) {
          const h = 10;
          let used = tryHouseV(plan, dir, x, cur, b, w, h);
          if (!used) used = tryHouseV(plan, dir, x, cur, b, w, 8);
          if (!used) used = tryHouseV(plan, dir, x, cur, b, w, 9);
          if (!used) { ok = false; break; }
          cur += used;
        }
        if (ok) return;
      }
    }
    let cursor = a, firstIdx = -1, lastIdx = -1, gapNext = false;
    const code = dir === 'E' ? 3 : 4;
    let guard = 0;
    while (cursor <= b && guard++ < 4000) {
      const isPlaza = plan.tiles[cursor * WORLD_W + x] === PLAZA;
      if (gapNext) {
        cursor += hash2i(cursor, x + 41, plan.seed + 299) < 0.5 ? 2 : 1;
        gapNext = false;
        continue;
      }
      let w = 4 + Math.floor(hash2i(cursor, x + 13, plan.seed + 217) * 3);
      let h = 10;
      if (cursor === a && b - a + 1 <= 6) w = b - a + 1;
      if (cursor + w - 1 > b) w = b - cursor + 1;
      if (w < 4) break;
      let placed = tryHouseV(plan, dir, x, cursor, b, w, h);
      if (!placed) placed = tryHouseV(plan, dir, x, cursor, b, 4, 8);
      if (!placed) placed = tryHouseV(plan, dir, x, cursor, b, 4, 9);
      if (!placed) placed = tryHouseV(plan, dir, x, cursor, b, 5, 8);
      if (placed) {
        if (firstIdx < 0) firstIdx = plan.houses.length - 1;
        lastIdx = plan.houses.length - 1;
        if (!isPlaza && cursor + placed <= b) {
          gapNext = hash2i(cursor + placed, x * 3 + code,
            plan.seed + 211) < 0.18;
        }
      }
      cursor += placed || 1;
    }
    if (firstIdx >= 0) {
      const fh = plan.houses[firstIdx];
      if (fh.y0 > a) shiftHouse(plan, fh, 0, a - fh.y0);
    }
    if (lastIdx >= 0 && lastIdx !== firstIdx) {
      const lh = plan.houses[lastIdx];
      const end = lh.y0 + lh.h - 1;
      if (end < b) shiftHouse(plan, lh, 0, b - end);
    }
  }

  function scanFrontagePhase(plan, phase) {
      const match = (p) => phase === 'PLAZA' ? plan.tiles[p] === PLAZA
        : plan.tiles[p] === ROAD && plan.roadClass[p] ===
          (phase === 'MAIN' ? ROAD_MAIN : ROAD_GASSE);
      const scanH = (y, dir, dy) => {
        let start = -1;
        for (let x = 1; x < WORLD_W - 1; x++) {
          const p = y * WORLD_W + x, q = (y + dy) * WORLD_W + x;
          const ok = match(p) && plan.tiles[q] === GRASS && plan.dist[q] >= 7;
          if (ok && start < 0) start = x;
          if (!ok && start >= 0) { placeRunH(plan, dir, y, start, x - 1); start = -1; }
        }
        if (start >= 0) placeRunH(plan, dir, y, start, WORLD_W - 2);
      };
      const scanV = (x, dir, dx) => {
        let start = -1;
        for (let y = 1; y < WORLD_H - 1; y++) {
          const p = y * WORLD_W + x, q = y * WORLD_W + x + dx;
          const ok = match(p) && plan.tiles[q] === GRASS && plan.dist[q] >= 7;
          if (ok && start < 0) start = y;
          if (!ok && start >= 0) { placeRunV(plan, dir, x, start, y - 1); start = -1; }
        }
        if (start >= 0) placeRunV(plan, dir, x, start, WORLD_H - 2);
      };
      for (let y = 1; y < WORLD_H - 1; y++) {
        scanH(y, 'S', -1);
        scanH(y, 'N', 1);
      }
      for (let x = 1; x < WORLD_W - 1; x++) {
        scanV(x, 'E', -1);
        scanV(x, 'W', 1);
      }
  }

  function shiftHouse(plan, h, dx, dy) {
    const nx0 = h.x0 + dx, ny0 = h.y0 + dy;
    const nx1 = nx0 + h.w - 1, ny1 = ny0 + h.h - 1;
    if (nx0 < 1 || ny0 < 1 || nx1 >= WORLD_W - 1 || ny1 >= WORLD_H - 1) return false;
    const ox0 = h.x0, oy0 = h.y0, ox1 = ox0 + h.w - 1, oy1 = oy0 + h.h - 1;
    for (let y = ny0; y <= ny1; y++) {
      for (let x = nx0; x <= nx1; x++) {
        if (x >= ox0 && x <= ox1 && y >= oy0 && y <= oy1) continue;
        const p = y * WORLD_W + x;
        if (plan.tiles[p] !== GRASS || plan.occ[p] ||
            (plan.reserved && plan.reserved[p]) || plan.dist[p] < 7) return false;
      }
    }
    for (let y = oy0; y <= oy1; y++) {
      for (let x = ox0; x <= ox1; x++) {
        if (x >= nx0 && x <= nx1 && y >= ny0 && y <= ny1) continue;
        const p = y * WORLD_W + x;
        plan.tiles[p] = GRASS;
        plan.occ[p] = 0;
      }
    }
    for (let y = ny0; y <= ny1; y++) {
      for (let x = nx0; x <= nx1; x++) {
        if (x >= ox0 && x <= ox1 && y >= oy0 && y <= oy1) continue;
        const p = y * WORLD_W + x;
        plan.tiles[p] = HOUSE;
        plan.occ[p] = 1;
      }
    }
    h.x0 = nx0;
    h.y0 = ny0;
    for (const d of h.doors) { d.x += dx; d.y += dy; }
    h.door = h.doors[0];
    return true;
  }

  function addSideDoors(plan) {
    for (const h of plan.houses) {
      const sides = [];
      if (h.dir !== 'N') sides.push({ key: 'N', line: h.y0 - 1, horiz: true });
      if (h.dir !== 'S') sides.push({ key: 'S', line: h.y0 + h.h, horiz: true });
      if (h.dir !== 'W') sides.push({ key: 'W', line: h.x0 - 1, horiz: false });
      if (h.dir !== 'E') sides.push({ key: 'E', line: h.x0 + h.w, horiz: false });
      const back = h.dir === 'N' ? 'S' : h.dir === 'S' ? 'N' :
        h.dir === 'W' ? 'E' : 'W';
      for (const s of sides) {
        const isBack = s.key === back;
        const roadTiles = [];
        let plazaDoor = null;
        let roadDoor = null;
        const a = s.horiz ? h.x0 : h.y0;
        const b = s.horiz ? h.x0 + h.w - 1 : h.y0 + h.h - 1;
        for (let k = a; k <= b; k++) {
          const x = s.horiz ? k : s.line;
          const y = s.horiz ? s.line : k;
          if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
          const p = y * WORLD_W + x;
          const tv = plan.tiles[p];
          if (isBack ? tv === PLAZA : (tv === ROAD || tv === PLAZA)) {
            roadTiles.push(p);
            if (tv === PLAZA && !plazaDoor) plazaDoor = { x, y };
            if (tv === ROAD && !roadDoor) roadDoor = { x, y };
          }
        }
        const door = plazaDoor || roadDoor;
        if (!door || roadTiles.length < 1) continue;
        h.doors.push(door);
      }
    }
  }

  function workshopYard(x0, y0, w, h, dir) {
    const out = [];
    const x1 = x0 + w - 1, y1 = y0 + h - 1;
    if (dir === 'S') {
      for (let x = x0; x <= x1; x++) out.push([x, y0 - 1]);
      for (let y = y0; y <= y1; y++) out.push([x0 - 1, y]);
      for (let y = y0; y <= y1; y++) out.push([x1 + 1, y]);
    } else if (dir === 'N') {
      for (let x = x0; x <= x1; x++) out.push([x, y1 + 1]);
      for (let y = y0; y <= y1; y++) out.push([x0 - 1, y]);
      for (let y = y0; y <= y1; y++) out.push([x1 + 1, y]);
    } else if (dir === 'E') {
      for (let y = y0; y <= y1; y++) out.push([x0 - 1, y]);
      for (let x = x0; x <= x1; x++) out.push([x, y0 - 1]);
      for (let x = x0; x <= x1; x++) out.push([x, y1 + 1]);
    } else {
      for (let y = y0; y <= y1; y++) out.push([x1 + 1, y]);
      for (let x = x0; x <= x1; x++) out.push([x, y0 - 1]);
      for (let x = x0; x <= x1; x++) out.push([x, y1 + 1]);
    }
    return out;
  }

  function workshopBuildable(plan, x0, y0, dir) {
    if (!canHouseRect(plan, x0, y0, 6, 6)) return false;
    for (let y = y0; y < y0 + 6; y++) {
      for (let x = x0; x < x0 + 6; x++) {
        if (plan.dist[y * WORLD_W + x] < 10) return false;
      }
    }
    const yard = workshopYard(x0, y0, 6, 6, dir);
    for (const [x, y] of yard) {
      if (x < 1 || y < 1 || x >= WORLD_W - 1 || y >= WORLD_H - 1) return false;
      const p = y * WORLD_W + x;
      if (plan.tiles[p] !== GRASS || plan.dist[p] < 7) return false;
      if (plan.occ[p] || plan.reserved[p]) return false;
    }
    return true;
  }

  function buildWorkshops(plan) {
    if (!plan.occ) plan.occ = new Uint8Array(WORLD_W * WORLD_H);
    if (!plan.reserved) plan.reserved = new Uint8Array(WORLD_W * WORLD_H);
    if (!plan.houses) plan.houses = [];
    plan.workshops = [];
    const corners = [];
    for (const b of plan.blocks) {
      corners.push([b.x0, b.y0], [b.x0 + b.w - 1, b.y0],
        [b.x0, b.y0 + b.h - 1], [b.x0 + b.w - 1, b.y0 + b.h - 1]);
    }
    const cornerGrid = new Map();
    for (const c of corners) {
      const k = ((c[0] / 32) | 0) + ':' + ((c[1] / 32) | 0);
      if (!cornerGrid.has(k)) cornerGrid.set(k, []);
      cornerGrid.get(k).push(c);
    }
    const cornerDist = (cx, cy) => {
      let best = 1e9;
      const gx = (cx / 32) | 0, gy = (cy / 32) | 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const arr = cornerGrid.get((gx + dx) + ':' + (gy + dy));
          if (!arr) continue;
          for (const c of arr) {
            const d = Math.hypot(cx - c[0], cy - c[1]);
            if (d < best) best = d;
          }
        }
      }
      return best;
    };
    const t = plan.tiles;
    const cands = [];
    const seen = new Set();
    const addCand = (x0, y0, dir, door, main, gasse) => {
      if (x0 < 1 || y0 < 1 || x0 + 6 > WORLD_W - 1 || y0 + 6 > WORLD_H - 1) return;
      const key = x0 + ':' + y0 + ':' + dir;
      if (seen.has(key)) return;
      seen.add(key);
      if (!workshopBuildable(plan, x0, y0, dir)) return;
      const cx = x0 + 3, cy = y0 + 3;
      cands.push({ x0, y0, dir, door, main, gasse,
        score: cornerDist(cx, cy) - (gasse ? 8 : 0) + (main ? 2 : 0) });
    };
    for (let y = 1; y < WORLD_H - 1; y++) {
      for (let x = 1; x < WORLD_W - 1; x++) {
        const p = y * WORLD_W + x;
        if (t[p] !== ROAD && t[p] !== PLAZA) continue;
        const main = plan.roadClass[p] === ROAD_MAIN;
        if (t[(y - 1) * WORLD_W + x] === GRASS &&
            plan.dist[(y - 1) * WORLD_W + x] >= 10) {
          let front = true, gasse = false;
          for (let k = 0; k < 6; k++) {
            const q = y * WORLD_W + x + k;
            const tt = t[q];
            if (tt !== ROAD && tt !== PLAZA) { front = false; break; }
            if (plan.roadClass[q] === ROAD_GASSE) gasse = true;
          }
          if (front) addCand(x, y - 6, 'S', { x: x + 3, y }, main, gasse);
        }
        if (t[(y + 1) * WORLD_W + x] === GRASS &&
            plan.dist[(y + 1) * WORLD_W + x] >= 10) {
          let front = true, gasse = false;
          for (let k = 0; k < 6; k++) {
            const q = y * WORLD_W + x + k;
            const tt = t[q];
            if (tt !== ROAD && tt !== PLAZA) { front = false; break; }
            if (plan.roadClass[q] === ROAD_GASSE) gasse = true;
          }
          if (front) addCand(x, y + 1, 'N', { x: x + 3, y }, main, gasse);
        }
        if (t[y * WORLD_W + x - 1] === GRASS &&
            plan.dist[y * WORLD_W + x - 1] >= 10) {
          let front = true, gasse = false;
          for (let k = 0; k < 6; k++) {
            const q = (y + k) * WORLD_W + x;
            const tt = t[q];
            if (tt !== ROAD && tt !== PLAZA) { front = false; break; }
            if (plan.roadClass[q] === ROAD_GASSE) gasse = true;
          }
          if (front) addCand(x - 6, y, 'E', { x, y: y + 3 }, main, gasse);
        }
        if (t[y * WORLD_W + x + 1] === GRASS &&
            plan.dist[y * WORLD_W + x + 1] >= 10) {
          let front = true, gasse = false;
          for (let k = 0; k < 6; k++) {
            const q = (y + k) * WORLD_W + x;
            const tt = t[q];
            if (tt !== ROAD && tt !== PLAZA) { front = false; break; }
            if (plan.roadClass[q] === ROAD_GASSE) gasse = true;
          }
          if (front) addCand(x + 1, y, 'W', { x, y: y + 3 }, main, gasse);
        }
      }
    }
    cands.sort((a, b) => (a.score - b.score) || (a.x0 - b.x0) ||
      (a.y0 - b.y0) || (a.dir < b.dir ? -1 : 1));
    const place = (c) => {
      if (!workshopBuildable(plan, c.x0, c.y0, c.dir)) return false;
      for (let y = c.y0; y < c.y0 + 6; y++) {
        for (let x = c.x0; x < c.x0 + 6; x++) {
          const p = y * WORLD_W + x;
          plan.tiles[p] = HOUSE;
          plan.occ[p] = 1;
        }
      }
      const yard = workshopYard(c.x0, c.y0, 6, 6, c.dir);
      for (const [x, y] of yard) plan.reserved[y * WORLD_W + x] = 1;
      plan.houses.push({ x0: c.x0, y0: c.y0, w: 6, h: 6,
        dir: c.dir, door: c.door, doors: [c.door], type: 'craft',
        color: 5 });
      plan.workshops.push({ x0: c.x0, y0: c.y0, dir: c.dir, door: c.door });
      return true;
    };
    for (const minD of [40, 30, 20, 10, 0]) {
      for (const c of cands) {
        if (plan.workshops.length >= 8) break;
        if (!c.gasse) continue;
        const cx = c.x0 + 3, cy = c.y0 + 3;
        let ok = true;
        for (const w of plan.workshops) {
          if (Math.hypot(cx - (w.x0 + 3), cy - (w.y0 + 3)) < minD) {
            ok = false;
            break;
          }
        }
        if (ok) place(c);
      }
      if (plan.workshops.length >= 8) break;
    }
  }

  function buildHouses(plan) {
    if (!plan.occ) plan.occ = new Uint8Array(WORLD_W * WORLD_H);
    if (!plan.reserved) plan.reserved = new Uint8Array(WORLD_W * WORLD_H);
    if (!plan.houses) plan.houses = [];
    plan.covered = new Uint8Array(WORLD_W * WORLD_H);
    plan.plazaCovered = new Uint8Array(WORLD_W * WORLD_H);
    scanFrontagePhase(plan, 'MAIN');
    scanFrontagePhase(plan, 'GASSE');
    addSideDoors(plan);
  }
  function computeCoverage(plan) {
    plan.covered.fill(0);
    plan.plazaCovered.fill(0);
    for (const h of plan.houses) {
      const x1 = h.x0 + h.w - 1, y1 = h.y0 + h.h - 1;
      for (const d of h.doors) {
        let horiz = false, line = 0, a = 0, b = 0;
        if (d.y === h.y0 - 1) { horiz = true; line = d.y; a = h.x0; b = x1; }
        else if (d.y === y1 + 1) { horiz = true; line = d.y; a = h.x0; b = x1; }
        else if (d.x === h.x0 - 1) { horiz = false; line = d.x; a = h.y0; b = y1; }
        else if (d.x === x1 + 1) { horiz = false; line = d.x; a = h.y0; b = y1; }
        else continue;
        for (let k = a; k <= b; k++) {
          const x = horiz ? k : line, y = horiz ? line : k;
          if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
          const p = y * WORLD_W + x;
          if (plan.tiles[p] === ROAD || plan.tiles[p] === PLAZA) {
            plan.covered[p] = 1;
            if (plan.tiles[p] === PLAZA) plan.plazaCovered[p] = 1;
          }
        }
      }
    }
  }

  function finishWorld(plan) {
    const t = plan.tiles;
    const bb = plan.maskBBox;
    let interior = 0, built = 0, garden = 0;
    for (let p = 0; p < t.length; p++) {
      if (plan.dist[p] >= 4 && t[p] === GRASS) t[p] = GARDEN;
      if (plan.dist[p] >= 1 && t[p] !== WALL) interior++;
      if (t[p] === HOUSE || t[p] === CHURCH || t[p] === CASTLE) built++;
      if (t[p] === GARDEN || t[p] === GREEN) garden++;
    }
    plan.trees = [];
    for (let y = bb.y0; y <= bb.y1; y += 5) {
      for (let x = bb.x0; x <= bb.x1; x += 5) {
        if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
        const p = y * WORLD_W + x;
        if (t[p] !== GARDEN) continue;
        if (hash2i(x, y, plan.seed + 301) < 0.34) plan.trees.push({ x, y });
      }
    }
    for (let y = 4; y < WORLD_H - 4; y += 12) {
      for (let x = 4; x < WORLD_W - 4; x += 12) {
        const p = y * WORLD_W + x;
        if (t[p] === GRASS && plan.dist[p] === 0 &&
            hash2i(x, y, plan.seed + 401) < 0.08) plan.trees.push({ x, y });
      }
    }
    plan.wallTowers = [];
    const outer = plan.wallOuter.map(o => ({ x: o.x, y: o.y,
      a: Math.atan2(o.y - 290, o.x - 300) }));
    outer.sort((u, v) => (u.a - v.a) || (u.x - v.x) || (u.y - v.y));
    let lastTower = null;
    for (const o of outer) {
      if (plan.gates.some(g => Math.hypot(g.gx - o.x, g.gy - o.y) < 9)) continue;
      if (!lastTower ||
          Math.hypot(o.x - lastTower.x, o.y - lastTower.y) >= 26) {
        plan.wallTowers.push({ x: o.x, y: o.y });
        lastTower = o;
      }
    }
    let mainLen = 0;
    for (const a of plan.axes) mainLen += Math.hypot(a.x1 - a.x0, a.y1 - a.y0);
    let gasseLen = 0;
    for (const r of plan.gassenRuns) gasseLen += r.b - r.a + 1;
    gasseLen += (plan.wallGasseTiles || 0) / 3;
    computeCoverage(plan);
    const denom = new Uint8Array(WORLD_W * WORLD_H);
    const frontageOk = (q) => (t[q] === GARDEN || t[q] === HOUSE ||
      t[q] === GRASS) && plan.dist[q] >= 7;
    const freeDepthOk = (q, step) => {
      let r = q;
      for (let k = 0; k < 8; k++) {
        if ((t[r] !== GARDEN && t[r] !== GRASS) || plan.dist[r] < 7) return false;
        r += step;
      }
      return true;
    };
    const depthOk = (p, q, step) => plan.covered[p] || freeDepthOk(q, step);
    for (const dy of [-1, 1]) {
      for (let y = 1; y < WORLD_H - 1; y++) {
        let start = -1;
        for (let x = 1; x < WORLD_W - 1; x++) {
          const p = y * WORLD_W + x;
          const q = (y + dy) * WORLD_W + x;
          const ok = (t[p] === ROAD || t[p] === PLAZA) &&
            frontageOk(q) && depthOk(p, q, dy * WORLD_W);
          if (ok && start < 0) start = x;
          if (!ok && start >= 0) {
            if (x - start >= 5) {
              for (let k = start; k < x; k++) denom[y * WORLD_W + k] = 1;
            }
            start = -1;
          }
        }
        if (start >= 0 && WORLD_W - 1 - start >= 5) {
          for (let k = start; k < WORLD_W - 1; k++) denom[y * WORLD_W + k] = 1;
        }
      }
    }
    for (const dx of [-1, 1]) {
      for (let x = 1; x < WORLD_W - 1; x++) {
        let start = -1;
        for (let y = 1; y < WORLD_H - 1; y++) {
          const p = y * WORLD_W + x;
          const q = y * WORLD_W + x + dx;
          const ok = (t[p] === ROAD || t[p] === PLAZA) &&
            frontageOk(q) && depthOk(p, q, dx);
          if (ok && start < 0) start = y;
          if (!ok && start >= 0) {
            if (y - start >= 5) {
              for (let k = start; k < y; k++) denom[k * WORLD_W + x] = 1;
            }
            start = -1;
          }
        }
        if (start >= 0 && WORLD_H - 1 - start >= 5) {
          for (let k = start; k < WORLD_H - 1; k++) denom[k * WORLD_W + x] = 1;
        }
      }
    }
    let den = 0, cov = 0;
    for (let p = 0; p < denom.length; p++) {
      if (!denom[p]) continue;
      den++;
      if (plan.covered[p]) cov++;
    }
    let plazaDen = 0, plazaCov = 0;
    const nearRoadAt = (x, y) => {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const q = (y + dy) * WORLD_W + x + dx;
          if (q >= 0 && q < t.length && t[q] === ROAD) return true;
        }
      }
      return false;
    };
    const plazaRects = [plan.pois.market, plan.pois.church,
      plan.pois.castle && plan.pois.castle.forecourt].filter(Boolean);
    for (const r of plazaRects) {
      for (let y = r.y0; y <= r.y1; y++) {
        for (let x = r.x0; x <= r.x1; x++) {
          if (t[y * WORLD_W + x] !== PLAZA) continue;
          const corner = (x === r.x0 || x === r.x1) &&
            (y === r.y0 || y === r.y1);
          if (corner) continue;
          if (nearRoadAt(x, y)) continue;
          const p = y * WORLD_W + x;
          const covered = plan.plazaCovered[p] === 1;
          let edge = false;
          const nb = [p - 1, p + 1, p - WORLD_W, p + WORLD_W];
          for (const q of nb) {
            const qx = q % WORLD_W, qy = (q / WORLD_W) | 0;
            if (qx >= r.x0 && qx <= r.x1 && qy >= r.y0 && qy <= r.y1) continue;
            if (!frontageOk(q)) continue;
            if (covered) { edge = true; break; }
            if (!freeDepthOk(q, q - p)) continue;
            const sdx = qx - x, sdy = qy - y;
            const ax = sdx === 0 ? 1 : 0, ay = sdx === 0 ? 0 : 1;
            const runAt = (x2, y2) => {
              if (x2 < 0 || y2 < 0 || x2 >= WORLD_W || y2 >= WORLD_H) return false;
              if (t[y2 * WORLD_W + x2] !== PLAZA) return false;
              const q2 = (y2 + sdy) * WORLD_W + x2 + sdx;
              if (q2 < 0 || q2 >= t.length) return false;
              if ((t[q2] !== GARDEN && t[q2] !== GRASS) ||
                  nearRoadAt(x2, y2)) return false;
              return true;
            };
            let run = 1;
            for (let k = 1; runAt(x + ax * k, y + ay * k); k++) run++;
            for (let k = 1; runAt(x - ax * k, y - ay * k); k++) run++;
            if (run < 4) continue;
            edge = true;
            break;
          }
          if (!edge) continue;
          plazaDen++;
          if (covered) plazaCov++;
        }
      }
    }
    plan.metrics = {
      interior, built, garden,
      builtPct: interior ? built * 100 / interior : 0,
      gardenPct: interior ? garden * 100 / interior : 0,
      roadLen: Math.round(mainLen + gasseLen),
      mainLen: Math.round(mainLen),
      gasseLen: Math.round(gasseLen),
      ports: portsFor(plan, state.size).length,
      gates: plan.gates.length,
      frontPct: den ? cov * 100 / den : 0,
      plazaPct: plazaDen ? plazaCov * 100 / plazaDen : 0,
      plazaDen, plazaCov,
      den, cov
    };
  }

  function contentHash(plan) {
    let h = 2166136261 >>> 0;
    const mix = (v) => {
      h ^= (v & 255); h = Math.imul(h, 16777619) >>> 0;
      h ^= ((v >>> 8) & 255); h = Math.imul(h, 16777619) >>> 0;
      h ^= ((v >>> 16) & 255); h = Math.imul(h, 16777619) >>> 0;
    };
    mix(plan.seed);
    mix(plan.water.length);
    for (let i = 0; i < plan.tiles.length; i++) {
      h ^= plan.tiles[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
    for (const hs of plan.houses) {
      mix(hs.x0); mix(hs.y0); mix(hs.w); mix(hs.h);
      for (const d of hs.doors) { mix(d.x); mix(d.y); }
    }
    for (const a of plan.axes) { mix(a.x0); mix(a.y0); mix(a.x1); mix(a.y1); }
    for (const g of plan.gates) { mix(g.gx); mix(g.gy); mix(g.side.charCodeAt(0)); }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function portsFor(plan, chunkSize) {
    const out = [];
    const T = plan.tiles, RC = plan.roadClass;
    const W = WORLD_W, H = WORLD_H;
    const isRoad = (x, y) => x >= 0 && y >= 0 && x < W && y < H &&
      T[y * W + x] === ROAD;
    const linkAt = (x, y) => {
      for (const a of plan.axes) {
        if (a.y0 === a.y1 && Math.abs(a.y0 - y) <= 1 &&
            x >= Math.min(a.x0, a.x1) && x <= Math.max(a.x0, a.x1)) {
          return a.link;
        }
        if (a.x0 === a.x1 && Math.abs(a.x0 - x) <= 1 &&
            y >= Math.min(a.y0, a.y1) && y <= Math.max(a.y0, a.y1)) {
          return a.link;
        }
      }
      return 'gasse';
    };
    const push = (x, y, width, dir, main) => {
      if (width < 2 || width > 10) return;
      out.push({ x, y, dir, width, cls: main ? 'main' : 'gasse',
        link: main ? linkAt(x, y) : 'gasse' });
    };
    for (let k = 1; k * chunkSize < W; k++) {
      const x = k * chunkSize;
      let y = 1;
      while (y < H - 1) {
        if (isRoad(x, y) && isRoad(x - 1, y) && isRoad(x + 1, y)) {
          const s = y;
          while (y < H - 1 && isRoad(x, y) && isRoad(x - 1, y) &&
            isRoad(x + 1, y)) y++;
          let main = false;
          for (let yy = s; yy < y; yy++) {
            if (RC[yy * W + x] === ROAD_MAIN) main = true;
          }
          push(x, Math.round((s + y - 1) / 2), y - s, 'H', main);
        } else y++;
      }
    }
    for (let k = 1; k * chunkSize < H; k++) {
      const y = k * chunkSize;
      let x = 1;
      while (x < W - 1) {
        if (isRoad(x, y) && isRoad(x, y - 1) && isRoad(x, y + 1)) {
          const s = x;
          while (x < W - 1 && isRoad(x, y) && isRoad(x, y - 1) &&
            isRoad(x, y + 1)) x++;
          let main = false;
          for (let xx = s; xx < x; xx++) {
            if (RC[y * W + xx] === ROAD_MAIN) main = true;
          }
          push(Math.round((s + x - 1) / 2), y, x - s, 'V', main);
        } else x++;
      }
    }
    return out;
  }

  const COLORS = {
    [GRASS]: '#3e6030', [WATER]: '#2d5c82', [ROAD]: '#b09a70',
    [PLAZA]: '#b2a17c', [HOUSE]: '#8a5a3a', [GARDEN]: '#4f7a3f',
    [WALL]: '#77736d', [CHURCH]: '#7b6f86', [CASTLE]: '#6f6a63',
    [GREEN]: '#6c9a52', [BRIDGE]: '#89663e'
  };
  const ROOF = ['#b96a3f', '#c47a45', '#a85f3a', '#d08a4e', '#9a5f36'];
  const CRAFT_COLOR = '#6f86b0';

  function resizeCanvas() {
    const w = canvas.clientWidth || 1100;
    const h = canvas.clientHeight || 900;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
    }
  }

  function draw() {
    if (!ctx) return;
    resizeCanvas();
    const p = plan;
    const bb = p.maskBBox;
    let view = { x0: bb.x0 - 8, y0: bb.y0 - 8, x1: bb.x1 + 8, y1: bb.y1 + 8 };
    if (p.worldBottom != null) {
      view.y1 = Math.min(WORLD_H - 1, p.worldBottom + 8);
    }
    view.x0 = Math.max(0, view.x0);
    view.y0 = Math.max(0, view.y0);
    view.x1 = Math.min(WORLD_W - 1, view.x1);
    view.y1 = Math.min(WORLD_H - 1, view.y1);
    const vw = view.x1 - view.x0 + 1, vh = view.y1 - view.y0 + 1;
    let scale = Math.min((canvas.width - 20) / vw, (canvas.height - 20) / vh);
    let ox, oy;
    if (state.zoom > 0) {
      scale *= state.zoom;
      const cx = state.cx || 300, cy = state.cy || 290;
      ox = canvas.width / 2 - cx * scale;
      oy = canvas.height / 2 - cy * scale;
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
        const t = p.tiles[y * WORLD_W + x];
        let c = COLORS[t] || '#101216';
        if (t === ROAD && p.roadClass[y * WORLD_W + x] === ROAD_GASSE) {
          c = '#7c6f5a';
        }
        ctx.fillStyle = c;
        ctx.fillRect(ox + x * scale, oy + y * scale, scale + 0.4, scale + 0.4);
      }
    }
    for (const h of p.houses) {
      ctx.fillStyle = h.type === 'craft' ? CRAFT_COLOR :
        ROOF[h.color % ROOF.length];
      ctx.fillRect(ox + h.x0 * scale, oy + h.y0 * scale,
        h.w * scale, h.h * scale);
      ctx.strokeStyle = h.type === 'craft'
        ? 'rgba(225,235,255,.75)' : 'rgba(20,15,10,.35)';
      ctx.strokeRect(ox + h.x0 * scale, oy + h.y0 * scale,
        h.w * scale, h.h * scale);
      ctx.fillStyle = '#ffd76a';
      const d = h.door;
      ctx.fillRect(ox + d.x * scale, oy + d.y * scale,
        Math.max(1, scale), Math.max(1, scale));
    }
    if (p.pois.market && p.pois.market.fountain) {
      const f = p.pois.market.fountain;
      ctx.fillStyle = '#2d5c82';
      ctx.fillRect(ox + (f.x - f.r) * scale, oy + (f.y - f.r) * scale,
        (f.r * 2 + 1) * scale, (f.r * 2 + 1) * scale);
      ctx.strokeStyle = '#b9d8ea';
      ctx.strokeRect(ox + (f.x - f.r) * scale, oy + (f.y - f.r) * scale,
        (f.r * 2 + 1) * scale, (f.r * 2 + 1) * scale);
    }
    for (const t of p.trees) {
      ctx.fillStyle = '#2f5d2a';
      ctx.beginPath();
      ctx.arc(ox + (t.x + 0.5) * scale, oy + (t.y + 0.5) * scale,
        Math.max(1.2, scale * 0.75), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of p.wallTowers) {
      ctx.fillStyle = '#aaa397';
      ctx.beginPath();
      ctx.arc(ox + t.x * scale, oy + t.y * scale,
        Math.max(2, scale * 1.8), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const g of p.gates) {
      ctx.fillStyle = '#6b4a2d';
      const r = Math.max(3, scale * 4);
      ctx.fillRect(ox + g.gx * scale - r / 2, oy + g.gy * scale - r / 2, r, r);
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(ox + g.gx * scale, oy + g.gy * scale, Math.max(2, scale * 2), 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.ports) {
      for (const port of portsFor(p, state.size)) {
        ctx.fillStyle = port.cls === 'main' ? '#3fb6ff' : '#bfeaff';
        ctx.beginPath();
        ctx.arc(ox + port.x * scale, oy + port.y * scale,
          Math.max(1.6, scale * (port.cls === 'main' ? 2 : 1.2)),
          0, Math.PI * 2);
        ctx.fill();
      }
    }
    if ((state.chunks || state.ports) && p.mainNodes) {
      ctx.fillStyle = '#7fe0c0';
      ctx.strokeStyle = '#7fe0c0';
      for (const n of p.mainNodes) {
        ctx.beginPath();
        ctx.arc(ox + n.x * scale, oy + n.y * scale,
          Math.max(2.2, scale * 2.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (state.blocks) {
      ctx.strokeStyle = 'rgba(127,224,192,.9)';
      ctx.lineWidth = 1;
      for (const b of p.blocks) {
        ctx.strokeRect(ox + b.x0 * scale, oy + b.y0 * scale,
          b.w * scale, b.h * scale);
      }
    }
    if (state.chunks) {
      ctx.strokeStyle = 'rgba(255,230,170,.38)';
      ctx.setLineDash([4, 4]);
      for (let k = 1; k * state.size < WORLD_W; k++) {
        const x = k * state.size;
        ctx.beginPath();
        ctx.moveTo(ox + x * scale, oy + view.y0 * scale);
        ctx.lineTo(ox + x * scale, oy + view.y1 * scale);
        ctx.stroke();
      }
      for (let k = 1; k * state.size < WORLD_H; k++) {
        const y = k * state.size;
        ctx.beginPath();
        ctx.moveTo(ox + view.x0 * scale, oy + y * scale);
        ctx.lineTo(ox + view.x1 * scale, oy + y * scale);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    if (state.pois) {
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.textAlign = 'center';
      const labels = [['Markt', p.pois.market], ['Kirche', p.pois.church],
        ['Burg', p.pois.castle]];
      for (const [name, r] of labels) {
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
      for (const r of [p.pois.market, p.pois.church, p.pois.castle]) {
        if (!r) continue;
        ctx.strokeRect(ox + r.x0 * scale, oy + r.y0 * scale,
          r.w * scale, r.h * scale);
      }
    }
    updatePanels();
  }

  function updatePanels() {
    const p = plan;
    const m = p.metrics || {};
    const ports = portsFor(p, state.size);
    const portMain = ports.filter(x => x.cls === 'main').length;
    const ws = p.workshops ? p.workshops.length : 0;
    if ($('stats')) {
      $('stats').textContent =
        'Häuser: ' + p.houses.length + ' (Werkstätten ' + ws + ')\n' +
        'bebaute Fläche: ' + (m.builtPct || 0).toFixed(1) + ' %\n' +
        'Garten: ' + (m.gardenPct || 0).toFixed(1) + ' %\n' +
        'Straßenlänge: ' + (m.roadLen || 0) + ' m\n' +
        'Ports (' + state.size + ' m): ' + ports.length +
        ' (main ' + portMain + ', gasse ' + (ports.length - portMain) + ')\n' +
        'Bezirke: ' + (p.districts || 0) + ' · Blöcke: ' +
        (p.blocks ? p.blocks.length : 0) + '\n' +
        'Tore: ' + p.gates.length + '\n' +
        'Build: ' + p.buildMs.toFixed(1) + ' ms\n' +
        'Hash: ' + p.contentHash;
    }
    if ($('hud')) {
      $('hud').textContent =
        'Seed ' + state.seed + ' · Wasser ' + state.water +
        ' · Chunk ' + state.size + ' m\n' +
        (state.zoom > 0 ? 'Zoom ' + state.zoom + ' @ ' + state.cx + '/' + state.cy
          : 'Ansicht: ganze Stadt') +
        '\nChunk = Raster; 100/50 ergeben dieselbe Stadt';
    }
  }

  function setToggleLabel(id, label, on) {
    if ($(id)) $(id).textContent = label + (on ? ' an' : ' aus');
  }
  function ssMaskConnected(plan) {
    const m = plan.mask;
    let start = -1;
    for (let i = 0; i < m.length; i++) if (m[i]) { start = i; break; }
    if (start < 0) return false;
    const seen = new Uint8Array(m.length);
    const st = [start]; seen[start] = 1;
    let n = 0;
    while (st.length) {
      const p = st.pop(); n++;
      const i = p % CELLS_X, j = (p / CELLS_X) | 0;
      const nb = [];
      if (i > 0) nb.push(p - 1);
      if (i < CELLS_X - 1) nb.push(p + 1);
      if (j > 0) nb.push(p - CELLS_X);
      if (j < CELLS_Y - 1) nb.push(p + CELLS_X);
      for (const q of nb) if (m[q] && !seen[q]) { seen[q] = 1; st.push(q); }
    }
    return n === plan.maskCells;
  }

  function ssOutsideConnected(plan) {
    const m = plan.mask;
    const seen = new Uint8Array(m.length);
    const st = [];
    for (let i = 0; i < CELLS_X; i++) {
      for (const j of [0, CELLS_Y - 1]) {
        const p = j * CELLS_X + i;
        if (!m[p] && !seen[p]) { seen[p] = 1; st.push(p); }
      }
    }
    for (let j = 0; j < CELLS_Y; j++) {
      for (const i of [0, CELLS_X - 1]) {
        const p = j * CELLS_X + i;
        if (!m[p] && !seen[p]) { seen[p] = 1; st.push(p); }
      }
    }
    let outside = 0, reached = 0;
    for (let p = 0; p < m.length; p++) if (!m[p]) outside++;
    while (st.length) {
      const p = st.pop(); reached++;
      const i = p % CELLS_X, j = (p / CELLS_X) | 0;
      const nb = [];
      if (i > 0) nb.push(p - 1);
      if (i < CELLS_X - 1) nb.push(p + 1);
      if (j > 0) nb.push(p - CELLS_X);
      if (j < CELLS_Y - 1) nb.push(p + CELLS_X);
      for (const q of nb) if (!m[q] && !seen[q]) { seen[q] = 1; st.push(q); }
    }
    return reached === outside;
  }

  function ssWallComps(plan) {
    const t = plan.tiles, seen = new Uint8Array(t.length);
    let comps = 0, max = 0;
    for (let s = 0; s < t.length; s++) {
      if (t[s] !== WALL || seen[s]) continue;
      comps++;
      const st = [s]; seen[s] = 1;
      let n = 0;
      while (st.length) {
        const p = st.pop(); n++;
        const x = p % WORLD_W, y = (p / WORLD_W) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= WORLD_W || ny >= WORLD_H) continue;
            const q = ny * WORLD_W + nx;
            if (t[q] === WALL && !seen[q]) { seen[q] = 1; st.push(q); }
          }
        }
      }
      if (n > max) max = n;
    }
    return { comps, max };
  }

  function ssDirChanges(plan) {
    const top = new Int16Array(CELLS_X).fill(-1);
    const bot = new Int16Array(CELLS_X).fill(-1);
    const left = new Int16Array(CELLS_Y).fill(-1);
    const right = new Int16Array(CELLS_Y).fill(-1);
    for (let i = 0; i < CELLS_X; i++) {
      for (let j = 0; j < CELLS_Y; j++) {
        if (!plan.mask[j * CELLS_X + i]) continue;
        if (top[i] < 0) top[i] = j;
        bot[i] = j;
      }
    }
    for (let j = 0; j < CELLS_Y; j++) {
      for (let i = 0; i < CELLS_X; i++) {
        if (!plan.mask[j * CELLS_X + i]) continue;
        if (left[j] < 0) left[j] = i;
        right[j] = i;
      }
    }
    let c = 0;
    for (let i = 1; i < CELLS_X; i++) {
      if (top[i] >= 0 && top[i - 1] >= 0 && top[i] !== top[i - 1]) c++;
      if (bot[i] >= 0 && bot[i - 1] >= 0 && bot[i] !== bot[i - 1]) c++;
    }
    for (let j = 1; j < CELLS_Y; j++) {
      if (left[j] >= 0 && left[j - 1] >= 0 && left[j] !== left[j - 1]) c++;
      if (right[j] >= 0 && right[j - 1] >= 0 && right[j] !== right[j - 1]) c++;
    }
    return c;
  }

  function ssFlood(plan, starts, target, pass) {
    const t = plan.tiles, seen = new Uint8Array(t.length), st = [];
    for (const s of starts) {
      if (s >= 0 && s < t.length && pass(s) && !seen[s]) { seen[s] = 1; st.push(s); }
    }
    while (st.length) {
      const p = st.pop();
      if (target(p)) return true;
      const x = p % WORLD_W, y = (p / WORLD_W) | 0;
      const nb = [[p - 1, x > 0], [p + 1, x < WORLD_W - 1],
        [p - WORLD_W, y > 0], [p + WORLD_W, y < WORLD_H - 1]];
      for (const [q, ok] of nb) {
        if (!ok || seen[q] || !pass(q)) continue;
        seen[q] = 1; st.push(q);
      }
    }
    return false;
  }

  function selftest() {
    const out = [];
    const check = (name, ok, detail) =>
      out.push({ name, ok: !!ok, detail });
    const a = build(state.seed, state.water);
    const b = build(state.seed, state.water);
    const t = a.tiles, W = WORLD_W, H = WORLD_H;
    const m = a.metrics;
    const inRect = (p, r) => {
      const x = p % W, y = (p / W) | 0;
      return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
    };
    check('Determinismus', a.contentHash === b.contentHash, a.contentHash);
    const h0 = a.contentHash;
    const p100 = portsFor(a, 100), p50 = portsFor(a, 50);
    const h1 = contentHash(a);
    check('Chunk-Rasterunabhaengigkeit',
      h0 === h1 && a.houses.length === b.houses.length &&
      a.tiles.length === b.tiles.length,
      h0 + '/' + h1 + ' ports ' + p100.length + '/' + p50.length);
    const maskOk = ssMaskConnected(a);
    const outsideOk = ssOutsideConnected(a);
    const wc = ssWallComps(a);
    check('Innenmaske zusammenhaengend/keine Loecher',
      maskOk && outsideOk, 'innen ' + maskOk + ', aussen ' + outsideOk);
    check('Wand eine 8er-Komponente', wc.comps === 1,
      'komponenten ' + wc.comps + ', max ' + wc.max);
    let wallOnMask = 0, wallInside = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        if (t[p] !== WALL) continue;
        if (!a.mask[((y / CELL) | 0) * CELLS_X + ((x / CELL) | 0)]) wallOnMask++;
        if (a.dist[p] > 3) wallInside++;
      }
    }
    const changes = ssDirChanges(a);
    check('Wandtreppe auf 10-m-Maske', wallOnMask === 0 && wallInside === 0,
      'ausserhalb ' + wallOnMask + ', innen ' + wallInside);
    check('Wandrichtungswechsel >= 12', changes >= 12, changes);
    let wallStripBad = 0, wallStripN = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x;
        if (t[p] !== WALL) continue;
        const d0 = a.dist[p];
        if (d0 < 1 || d0 > 3) continue;
        let cur = p, d = d0;
        for (let k = 0; k < 3; k++) {
          let best = cur, bd = d;
          for (const q of [cur - 1, cur + 1, cur - W, cur + W,
            cur - W - 1, cur - W + 1, cur + W - 1, cur + W + 1]) {
            if (a.dist[q] > bd) { best = q; bd = a.dist[q]; }
          }
          if (best === cur) break;
          cur = best;
          d = bd;
        }
        wallStripN++;
        const tv = t[cur];
        if (tv === WALL || tv === WATER || tv === GRASS) wallStripBad++;
      }
    }
    check('Wand-Innenstreifen <= 4 m belegt', wallStripBad === 0,
      wallStripBad + ' von ' + wallStripN);
    let stripGreen = 0, stripRoad = 0;
    for (let p = 0; p < t.length; p++) {
      const d = a.dist[p];
      if (d < 4 || d > 6) continue;
      if (t[p] === ROAD) stripRoad++;
      else if (t[p] === GRASS || t[p] === GARDEN || t[p] === GREEN) stripGreen++;
    }
    check('Wandstreifen 3 m ohne gruenen Innenstreifen',
      stripGreen === 0 && stripRoad > 0,
      'gruen ' + stripGreen + ', strasse ' + stripRoad);
    let waterCount = 0, waterAbove = 0, waterInside = 0, waterEdgeBad = 0;
    for (let p = 0; p < t.length; p++) {
      if (t[p] !== WATER) continue;
      waterCount++;
      const y = (p / W) | 0, x = p % W;
      if (y < a.waterY) waterAbove++;
      if (insideTile(a, x, y) || a.dist[p] >= 1) waterInside++;
    }
    let bridgeOk = a.waterDepth === 0;
    if (a.waterDepth > 0) {
      for (let x = 0; x < W; x++) {
        const inBridge = a.sGateX != null && x >= a.sGateX - 3 && x <= a.sGateX + 2;
        const want = inBridge ? BRIDGE : WATER;
        if (t[a.waterY * W + x] !== want) waterEdgeBad++;
      }
      if (a.sGateX != null) {
        bridgeOk = t[a.waterY * W + a.sGateX] === BRIDGE &&
          t[(a.waterY + a.waterDepth - 1) * W + a.sGateX] === BRIDGE &&
          t[a.waterY * W + a.sGateX - 4] === WATER &&
          t[a.waterY * W + a.sGateX + 3] === WATER;
      } else bridgeOk = false;
    }
    check('Wasser gerade Oberkante', waterAbove === 0 && waterInside === 0 &&
      (a.waterDepth === 0 ? waterCount === 0 : waterEdgeBad === 0),
      'wasser ' + waterCount + ', oberhalb ' + waterAbove +
      ', innen ' + waterInside + ', kante ' + waterEdgeBad);
    check('Suedtor-Bruecke kreuzt Wasser', bridgeOk, bridgeOk);
    let gateOpen = 0, gateLinked = 0;
    for (const g of a.gates) {
      let clear = 0;
      if (g.side === 'N' || g.side === 'S') {
        const row = g.side === 'N' ? g.open1 : g.open0;
        for (let x = g.gx - 4; x <= g.gx + 3; x++) {
          if (t[row * W + x] !== WALL) clear++;
        }
      } else {
        const col = g.side === 'W' ? g.open1 : g.open0;
        for (let y = g.gy - 4; y <= g.gy + 3; y++) {
          if (t[y * W + col] !== WALL) clear++;
        }
      }
      if (clear === 8) gateOpen++;
      let start;
      if (g.side === 'N') start = g.open1 * W + g.gx;
      else if (g.side === 'S') start = g.open0 * W + g.gx;
      else if (g.side === 'W') start = g.gy * W + g.open1;
      else start = g.gy * W + g.open0;
      const pass = (p) => (t[p] === ROAD && a.roadClass[p] === ROAD_MAIN) ||
        t[p] === PLAZA;
      if (ssFlood(a, [start], (p) => inRect(p, a.pois.market) && t[p] === PLAZA, pass)) {
        gateLinked++;
      }
    }
    check('Genau 4 Tore in 8-m-Wandoeffnung',
      a.gates.length === 4 && gateOpen === 4,
      a.gates.length + '/' + gateOpen);
    check('Tore mit Hauptstrasse zum Markt', gateLinked === 4, gateLinked);
    let plazaOutside = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        if (t[p] !== PLAZA) continue;
        if (!insideTile(a, x, y) || a.dist[p] < 1) plazaOutside++;
      }
    }
    check('Genau 1 Markt / 1 Kirche / 1 Burg',
      a.pois.market && a.pois.church && a.pois.castle,
      (a.pois.market ? 1 : 0) + '/' + (a.pois.church ? 1 : 0) + '/' +
      (a.pois.castle ? 1 : 0));
    check('Plaetze innerhalb der Wand', plazaOutside === 0, plazaOutside);
    const poiChunkOk = ['market', 'church', 'castle'].every(k => {
      const r = a.pois[k];
      return r && rectInOneChunk(r, 8) && r.chunk;
    });
    check('POIs in einem 100-m-Chunk (8 m Rand)', poiChunkOk,
      ['market', 'church', 'castle'].map(k => a.pois[k] &&
        (a.pois[k].chunk.cx + ',' + a.pois[k].chunk.cy)).join(' / '));
    check('Platzfront >= 95 %', m.plazaPct >= 95,
      m.plazaPct.toFixed(1) + ' % (' + m.plazaCov + '/' + m.plazaDen + ')');
    let orthoBad = 0;
    for (const ax of a.axes) {
      if (ax.x0 !== ax.x1 && ax.y0 !== ax.y1) orthoBad++;
    }
    const bendsOf = (pts) => {
      let b = 0;
      for (let i = 2; i < pts.length; i++) {
        const d1 = Math.sign(pts[i - 1].x - pts[i - 2].x) + ',' +
          Math.sign(pts[i - 1].y - pts[i - 2].y);
        const d2 = Math.sign(pts[i].x - pts[i - 1].x) + ',' +
          Math.sign(pts[i].y - pts[i - 1].y);
        if (d1 !== d2) b++;
      }
      return b;
    };
    let gateBends2 = 0, gateRouteBad = 0;
    for (const side of ['N', 'S', 'W', 'E']) {
      const route = a.gateRoutes && a.gateRoutes[side];
      if (!route) { gateRouteBad++; continue; }
      if (bendsOf(route) >= 2) gateBends2++;
    }
    const gateKeys = ['gateN', 'gateS', 'gateW', 'gateE'];
    const backbone = gateKeys.concat(['church', 'castle']);
    const links = [...new Set(a.axes.map(ax => ax.link))];
    const linkSet = new Set(links);
    let routeMissing = 0;
    for (const k of backbone) if (!a.routeLinks[k]) routeMissing++;
    const treeBad = links.filter(k => /^main[0-9]/.test(k)).length;
    check('Hauptnetz: 4 Torrouten + Kirche/Burg, Abzweige erlaubt',
      routeMissing === 0 && treeBad === 0 && links.length >= 6,
      'fehlt ' + routeMissing + ', links ' + links.join('/'));
    let bendOut = 0;
    const bendTxt = [];
    for (const k of gateKeys) {
      const route = a.routeLinks[k];
      const b = route ? bendsOf(route) : -1;
      bendTxt.push(k + ' ' + b);
      if (b < 2 || b > 4) bendOut++;
    }
    check('Torrouten 2-4 Knicke', bendOut === 0, bendTxt.join(', '));
    let branchOut = 0;
    const branchTxt = [];
    for (const k of links) {
      if (gateKeys.indexOf(k) >= 0) continue;
      const route = a.routeLinks[k];
      const b = route ? bendsOf(route) : -1;
      branchTxt.push(k + ' ' + b);
      if (b < 1 || b > 2) branchOut++;
    }
    check('Abzweige 1-2 Knicke', branchOut === 0, branchTxt.join(', '));
    const nodes = a.mainNodes || [];
    const onRoute = (n) => {
      for (const k of links) {
        const r = a.routeLinks[k];
        if (!r) continue;
        for (let i = 1; i < r.length; i++) {
          const u = r[i - 1], v = r[i];
          if (u.x === v.x && Math.abs(n.x - u.x) <= 1 &&
              n.y >= Math.min(u.y, v.y) - 1 &&
              n.y <= Math.max(u.y, v.y) + 1) return true;
          if (u.y === v.y && Math.abs(n.y - u.y) <= 1 &&
              n.x >= Math.min(u.x, v.x) - 1 &&
              n.x <= Math.max(u.x, v.x) + 1) return true;
        }
      }
      return false;
    };
    let nodeOff = 0;
    const nodeChunks = new Set();
    for (const n of nodes) {
      if (!onRoute(n)) nodeOff++;
      nodeChunks.add(Math.floor(n.x / MAIN_CHUNK) + ',' +
        Math.floor(n.y / MAIN_CHUNK));
    }
    const interiorChunks = a.chunkStats.filter(s => s.inside >= 1000).length;
    check('Hauptknoten nur auf Routen, nicht pro Chunk',
      nodeOff === 0 && nodes.length >= 8 && nodes.length <= 24 &&
      nodeChunks.size < interiorChunks,
      nodes.length + ' Knoten, ' + nodeChunks.size + '/' + interiorChunks +
      ' Chunks, ' + nodeOff + ' daneben');
    const nonMarket = Object.keys(a.pois).filter(k => k !== 'market' &&
      a.pois[k] && a.pois[k].x0 != null);
    let orderBad = 0;
    const seenPoi = new Set();
    for (let i = 0; i < a.dockOrder.length; i++) {
      const k = a.dockOrder[i];
      if (seenPoi.has(k)) orderBad++;
      seenPoi.add(k);
      if (i > 0) {
        const p = poiSortInfo(a, a.dockOrder[i - 1]);
        const q = poiSortInfo(a, k);
        if (q.tier < p.tier ||
            (q.tier === p.tier && q.d < p.d - 1e-9)) orderBad++;
      }
    }
    for (const k of nonMarket) if (!seenPoi.has(k)) orderBad++;
    check('POI-Docking-Reihenfolge',
      orderBad === 0 && a.dockOrder.length === nonMarket.length &&
      a.dockOrder.join('>') === b.dockOrder.join('>') &&
      a.mergeCount === b.mergeCount,
      a.dockOrder.join('>') + ', merge ' + a.mergeCount);
    let badBoundary = 0;
    for (const ax of a.axes) {
      if (ax.x0 === ax.x1) {
        const len = Math.abs(ax.y1 - ax.y0), m100 = ax.x0 % MAIN_CHUNK;
        if (len > 15 && (m100 < 3 || 100 - m100 < 3)) badBoundary++;
      } else {
        const len = Math.abs(ax.x1 - ax.x0), m100 = ax.y0 % MAIN_CHUNK;
        if (len > 15 && (m100 < 3 || 100 - m100 < 3)) badBoundary++;
      }
    }
    check('Hauptstrassen nicht auf 100-m-Grenzen', badBoundary === 0, badBoundary);
    const nearMain = (r) => {
      let n = 0;
      for (let x = r.x0; x <= r.x1; x++) {
        if (t[(r.y0 - 1) * W + x] === ROAD && a.roadClass[(r.y0 - 1) * W + x] === ROAD_MAIN) n++;
        if (t[(r.y1 + 1) * W + x] === ROAD && a.roadClass[(r.y1 + 1) * W + x] === ROAD_MAIN) n++;
      }
      for (let y = r.y0; y <= r.y1; y++) {
        if (t[y * W + r.x0 - 1] === ROAD && a.roadClass[y * W + r.x0 - 1] === ROAD_MAIN) n++;
        if (t[y * W + r.x1 + 1] === ROAD && a.roadClass[y * W + r.x1 + 1] === ROAD_MAIN) n++;
      }
      return n;
    };
    const mainPass = (p) => (t[p] === ROAD && a.roadClass[p] === ROAD_MAIN) ||
      t[p] === PLAZA;
    const marketStart = a.pois.market.y0 * W + a.pois.market.x0;
    const poiList = Object.keys(a.pois).filter(k => a.pois[k] &&
      a.pois[k].x0 != null).map(k =>
      ({ k, r: a.pois[k].forecourt || a.pois[k] }));
    let poiNearBad = 0, poiConnBad = 0;
    const poiTxt = [], connTxt = [];
    for (const { k, r } of poiList) {
      const n = nearMain(r);
      poiTxt.push(k + ' ' + n);
      if (n === 0) poiNearBad++;
      if (k === 'market') { connTxt.push('markt hub'); continue; }
      const ok = ssFlood(a, [marketStart],
        (p) => inRect(p, r) && t[p] === PLAZA, mainPass);
      connTxt.push(k + ' ' + ok);
      if (!ok) poiConnBad++;
    }
    check('Hauptachsen orthogonal', orthoBad === 0, orthoBad);
    check('Tor->Markt 4 Pfade >= 2 Knicke',
      gateRouteBad === 0 && gateBends2 === 4, gateBends2 + '/4');
    check('Alle POIs ROAD_MAIN am Platzrand', poiNearBad === 0,
      poiTxt.join(', '));
    check('Alle POIs per ROAD_MAIN erreichbar', poiConnBad === 0,
      connTxt.join(', '));
    const pointOnAxis = (p, skip) => a.axes.some(ax => ax.link !== skip &&
      ((ax.x0 === ax.x1 && Math.abs(p.x - ax.x0) <= 1 &&
        p.y >= Math.min(ax.y0, ax.y1) - 1 &&
        p.y <= Math.max(ax.y0, ax.y1) + 1) ||
       (ax.y0 === ax.y1 && Math.abs(p.y - ax.y0) <= 1 &&
        p.x >= Math.min(ax.x0, ax.x1) - 1 &&
        p.x <= Math.max(ax.x0, ax.x1) + 1)));
    const nearMarket = (p) => p.x >= a.pois.market.x0 - 1 &&
      p.x <= a.pois.market.x1 + 1 && p.y >= a.pois.market.y0 - 1 &&
      p.y <= a.pois.market.y1 + 1;
    let dockBad = 0;
    const dockTxt = [];
    for (const k of nonMarket) {
      const route = a.routeLinks[k];
      if (!route) {
        const rr = poiPlazaRect(a, k);
        if (rr && poiHasMain(a, rr)) { dockTxt.push(k + ' direkt'); continue; }
        dockBad++;
        dockTxt.push(k + ' -');
        continue;
      }
      const S = route[0];
      const ok = nearMarket(S) || pointOnAxis(S, k);
      if (!ok) dockBad++;
      dockTxt.push(k + ' ' + ok);
    }
    check('POI-Ast am Hauptgraph', dockBad === 0, dockTxt.join(', '));
    let mainPar = 0;
    for (let i = 0; i < a.axes.length; i++) {
      for (let j = i + 1; j < a.axes.length; j++) {
        const u = a.axes[i], v = a.axes[j];
        const uh = u.y0 === u.y1, vh = v.y0 === v.y1;
        if (uh !== vh) continue;
        if (uh) {
          const dist = Math.abs(u.y0 - v.y0);
          if (dist <= 0 || dist >= 32) continue;
          const ov = Math.min(Math.max(u.x0, u.x1), Math.max(v.x0, v.x1)) -
            Math.max(Math.min(u.x0, u.x1), Math.min(v.x0, v.x1)) + 1;
          if (ov > 30) mainPar++;
        } else {
          const dist = Math.abs(u.x0 - v.x0);
          if (dist <= 0 || dist >= 32) continue;
          const ov = Math.min(Math.max(u.y0, u.y1), Math.max(v.y0, v.y1)) -
            Math.max(Math.min(u.y0, u.y1), Math.min(v.y0, v.y1)) + 1;
          if (ov > 30) mainPar++;
        }
      }
    }
    const mainShare = m.roadLen ? m.mainLen / m.roadLen : 0;
    check('Keine parallelen Hauptstrassen', mainPar === 0,
      'paare ' + mainPar + ', merge ' + a.mergeCount);
    check('Hauptstrassenanteil <= 40 %',
      mainShare <= 0.40 && m.mainLen < 4000,
      Math.round(m.mainLen) + ' m / ' + Math.round(m.roadLen) + ' m = ' +
      (100 * mainShare).toFixed(1) + ' %');
    let parBad = 0;
    for (let i = 0; i < a.gassenRuns.length; i++) {
      const r = a.gassenRuns[i];
      for (let j = i + 1; j < a.gassenRuns.length; j++) {
        const q = a.gassenRuns[j];
        if (r.dir !== q.dir || Math.abs(r.pos - q.pos) >= 18) continue;
        if (Math.min(r.b, q.b) - Math.max(r.a, q.a) + 1 >= 20) parBad++;
      }
      for (const ax of a.axes) {
        const same = (r.dir === 'V' && ax.x0 === ax.x1) ||
          (r.dir === 'H' && ax.y0 === ax.y1);
        if (!same) continue;
        const line = r.dir === 'V' ? ax.x0 : ax.y0;
        if (Math.abs(r.pos - line) >= 18) continue;
        const alo = r.dir === 'V' ? Math.min(ax.y0, ax.y1) :
          Math.min(ax.x0, ax.x1);
        const ahi = r.dir === 'V' ? Math.max(ax.y0, ax.y1) :
          Math.max(ax.x0, ax.x1);
        if (Math.min(r.b, ahi) - Math.max(r.a, alo) + 1 >= 20) parBad++;
      }
    }
    let gasseOnPoi = 0;
    for (let p = 0; p < t.length; p++) {
      if (a.roadClass[p] !== ROAD_GASSE) continue;
      if (t[p] === PLAZA || t[p] === CHURCH || t[p] === CASTLE ||
          t[p] === WALL || t[p] === WATER) gasseOnPoi++;
    }
    let ends = 0, dead = 0;
    for (const r of a.gassenRuns) {
      for (const end of [r.a, r.b]) {
        const bx = r.dir === 'V' ? r.pos : (end === r.a ? end - 1 : end + 1);
        const by = r.dir === 'V' ? (end === r.a ? end - 1 : end + 1) : r.pos;
        ends++;
        if (bx < 0 || by < 0 || bx >= W || by >= H) continue;
        const q = by * W + bx;
        const okEnd = t[q] === WALL || t[q] === PLAZA || t[q] === CHURCH ||
          t[q] === CASTLE || t[q] === ROAD ||
          a.roadClass[q] === ROAD_MAIN || a.plotBuffer[q] === 1 ||
          a.dist[q] < 10;
        if (!okEnd) dead++;
      }
    }
    const deadRatio = ends ? dead / ends : 0;
    const dims = [];
    for (const b of a.blocks) { dims.push(b.w, b.h); }
    const freq = {};
    for (const d of dims) freq[d] = (freq[d] || 0) + 1;
    let maxFreq = 0;
    for (const k in freq) if (freq[k] > maxFreq) maxFreq = freq[k];
    const minDim = dims.length ? Math.min(...dims) : 0;
    const maxDim = dims.length ? Math.max(...dims) : 0;
    const distinct = Object.keys(freq).length;
    const blockOk = a.blocks.length >= 8 && minDim >= 20 && maxDim <= 60 &&
      distinct >= 5 && dims.length > 0 && maxFreq / dims.length <= 0.40;
    let maxV = 0, maxH = 0;
    for (const r of a.gassenRuns) {
      const len = r.b - r.a + 1;
      if (r.dir === 'V' && len > maxV) maxV = len;
      if (r.dir === 'H' && len > maxH) maxH = len;
    }
    const bb = a.maskBBox;
    const bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1;
    const noGlobalLine = maxV <= bh * 0.6 && maxH <= bw * 0.6;
    check('Blockmasse 20-60 m, >=5 Groessen', blockOk,
      'bloecke ' + a.blocks.length + ', ' + minDim + '-' + maxDim +
      ', ' + distinct + ' Groessen, max ' +
      (dims.length ? (100 * maxFreq / dims.length).toFixed(1) : 0) + ' %');
    check('Bloecke deutlich unter 237', a.blocks.length >= 100 &&
      a.blocks.length <= 190, a.blocks.length);
    check('Keine globale 26-m-Gassenlinie', noGlobalLine,
      'maxV ' + maxV + '/' + bh + ', maxH ' + maxH + '/' + bw);
    check('Gassen >=18m parallel zu Strassen', parBad === 0, parBad);
    check('Gassen nicht durch Platz/Burg/Wand', gasseOnPoi === 0, gasseOnPoi);
    check('Gassen Sackgassen < 5 %', deadRatio < 0.05,
      (deadRatio * 100).toFixed(1) + ' % (' + dead + '/' + ends + ')');
    const occ2 = new Uint8Array(W * H);
    let overlap = 0, doorBad = 0, houseBad = 0;
    for (const hs of a.houses) {
      for (let y = hs.y0; y < hs.y0 + hs.h; y++) {
        for (let x = hs.x0; x < hs.x0 + hs.w; x++) {
          const p = y * W + x;
          if (occ2[p]) overlap++;
          occ2[p] = 1;
          if (a.dist[p] < 7 || t[p] === WATER || t[p] === WALL) houseBad++;
        }
      }
      for (const d of hs.doors) {
        const dt = t[d.y * W + d.x];
        if (dt !== ROAD && dt !== PLAZA) doorBad++;
      }
    }
    check('Haeuser ohne Ueberlappung', overlap === 0, overlap);
    check('Alle Tueren auf ROAD/PLAZA', doorBad === 0, doorBad);
    check('Haeuser nur innen, nicht auf Wasser', houseBad === 0, houseBad);
    check('Haeuser >= 600', a.houses.length >= 600, a.houses.length);
    let wsBad = 0, wsMin = 1e9;
    for (const hs of a.houses) {
      if (hs.type !== 'craft') continue;
      if (hs.w !== 6 || hs.h !== 6) wsBad++;
      for (const d of hs.doors) {
        const dt = t[d.y * W + d.x];
        if (dt !== ROAD && dt !== PLAZA) wsBad++;
      }
    }
    for (let i = 0; i < a.workshops.length; i++) {
      for (let j = i + 1; j < a.workshops.length; j++) {
        const d = Math.hypot(a.workshops[i].x0 - a.workshops[j].x0,
          a.workshops[i].y0 - a.workshops[j].y0);
        if (d < wsMin) wsMin = d;
      }
    }
    check('8 Werkstaetten, Tueren, Abstand >= 40 m',
      a.workshops.length === 8 && wsBad === 0 && (a.workshops.length < 2 || wsMin >= 40),
      a.workshops.length + ', min ' + (wsMin === 1e9 ? 0 : wsMin).toFixed(1));
    let wsGasseBad = 0;
    for (const w of a.workshops) {
      let gasse = 0;
      const x1 = w.x0 + 5, y1 = w.y0 + 5;
      for (let x = w.x0; x <= x1; x++) {
        for (const y of [w.y0 - 1, y1 + 1]) {
          const p = y * W + x;
          if (t[p] === ROAD && a.roadClass[p] === ROAD_GASSE) gasse++;
        }
      }
      for (let y = w.y0; y <= y1; y++) {
        for (const x of [w.x0 - 1, x1 + 1]) {
          const p = y * W + x;
          if (t[p] === ROAD && a.roadClass[p] === ROAD_GASSE) gasse++;
        }
      }
      if (gasse === 0) wsGasseBad++;
    }
    check('Werkstaetten mit Gassenanschluss',
      a.workshops.length === 8 && wsGasseBad === 0, wsGasseBad);
    let plazaHouseBad = 0;
    for (const h of a.houses) {
      const sides = [
        { horiz: true, line: h.y0 - 1, a: h.x0, b: h.x0 + h.w - 1 },
        { horiz: true, line: h.y0 + h.h, a: h.x0, b: h.x0 + h.w - 1 },
        { horiz: false, line: h.x0 - 1, a: h.y0, b: h.y0 + h.h - 1 },
        { horiz: false, line: h.x0 + h.w, a: h.y0, b: h.y0 + h.h - 1 }
      ];
      for (const s of sides) {
        let plaza = false;
        for (let k = s.a; k <= s.b; k++) {
          const x = s.horiz ? k : s.line;
          const y = s.horiz ? s.line : k;
          if (x >= 0 && y >= 0 && x < W && y < H && t[y * W + x] === PLAZA) {
            plaza = true;
            break;
          }
        }
        if (!plaza) continue;
        let door = false;
        for (const d of h.doors) {
          const onSide = s.horiz ? (d.y === s.line && d.x >= s.a && d.x <= s.b)
            : (d.x === s.line && d.y >= s.a && d.y <= s.b);
          if (onSide && t[d.y * W + d.x] === PLAZA) { door = true; break; }
        }
        if (!door) plazaHouseBad++;
      }
    }
    check('Haeuser am Platz mit Tuer zum Platz', plazaHouseBad === 0, plazaHouseBad);
    check('Frontabdeckung >= 92 %', m.frontPct >= 92,
      m.frontPct.toFixed(1) + ' % (' + m.cov + '/' + m.den + ')');
    check('Bebaute Flaeche 50-70 %', m.builtPct >= 50 && m.builtPct <= 70,
      m.builtPct.toFixed(1) + ' %');
    check('Garten 18-30 %', m.gardenPct >= 18 && m.gardenPct <= 30,
      m.gardenPct.toFixed(1) + ' %');
    let portBad = 0, maxSide = 0, portTotal = 0;
    let p100Total = 0, p100Main = 0, p100Gasse = 0, p100LinkBad = 0;
    for (const size of [100, 50]) {
      const ports = portsFor(a, size);
      const sides = new Map();
      for (const port of ports) {
        portTotal++;
        if (size === 100) {
          p100Total++;
          if (port.cls === 'main') {
            p100Main++;
            if (!linkSet.has(port.link)) p100LinkBad++;
          } else p100Gasse++;
        }
        const p = port.y * W + port.x;
        if (t[p] !== ROAD || t[p] === WALL) portBad++;
        if (port.width < 2 || port.width > 10) portBad++;
        if (port.dir === 'H') {
          if (t[port.y * W + port.x - 1] !== ROAD ||
              t[port.y * W + port.x + 1] !== ROAD) portBad++;
          if (port.cls === 'main') {
            const key = 'V' + port.x + ':' + Math.floor(port.y / size);
            sides.set(key, (sides.get(key) || 0) + 1);
          }
        } else {
          if (t[(port.y - 1) * W + port.x] !== ROAD ||
              t[(port.y + 1) * W + port.x] !== ROAD) portBad++;
          if (port.cls === 'main') {
            const key = 'H' + port.y + ':' + Math.floor(port.x / size);
            sides.set(key, (sides.get(key) || 0) + 1);
          }
        }
      }
      for (const n of sides.values()) if (n > maxSide) maxSide = n;
    }
    check('Ports beidseitig ROAD, nicht auf WALL', portBad === 0,
      portBad + ' von ' + portTotal);
    check('Ports max 3 main pro Chunkseite', maxSide <= 3, maxSide);
    check('Ports >= 20 inkl. Gassen (100 m)', p100Total >= 20 && p100Gasse > 0,
      p100Total + ' (main ' + p100Main + ', gasse ' + p100Gasse + ')');
    check('Main-Ports auf Hauptnetz', p100Main > 0 && p100LinkBad === 0,
      p100Main + ' main, ' + p100LinkBad + ' fremd');
    check('Build < 500 ms', Math.min(a.buildMs, b.buildMs) < 500,
      Math.min(a.buildMs, b.buildMs).toFixed(1) + ' ms');
    const ok = out.every(o => o.ok);
    root.CHUNK_CITY.lastSelftest = out;
    const box = $('selftest');
    if (box) {
      box.className = ok ? 'ok' : 'bad';
      box.textContent = out.map(o => (o.ok ? 'PASS ' : 'FAIL ') + o.name +
        (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : '')).join('\n') +
        '\nCHUNK_CITY_' + (ok ? 'OK' : 'FAILED');
    }
    return ok;
  }

  root.CHUNK_CITY = { state, build, portsFor, selftest, plan: null };
  root.CHUNK_CITY.plan = build(state.seed, state.water);
  if (canvas && !root.CHUNK_CITY_NO_UI) {
    let planRef = root.CHUNK_CITY.plan;
    plan = planRef;
    $('seed').value = String(state.seed);
    $('size').value = String(state.size);
    $('water').value = state.water;
    if (!state.cx) state.cx = 300;
    if (!state.cy) state.cy = 290;
    setToggleLabel('chunkBtn', 'Chunk-Grenzen', state.chunks);
    setToggleLabel('portBtn', 'Ports', state.ports);
    setToggleLabel('poiBtn', 'POIs', state.pois);
    setToggleLabel('blockBtn', 'Blockkanten', state.blocks);
    const rebuild = () => {
      state.seed = parseInt($('seed').value, 10) || 7;
      state.water = $('water').value;
      planRef = build(state.seed, state.water);
      plan = planRef;
      root.CHUNK_CITY.plan = planRef;
      draw();
      if (state.selftest) selftest();
    };
    if ($('rebuild')) $('rebuild').addEventListener('click', rebuild);
    if ($('water')) $('water').addEventListener('change', rebuild);
    if ($('seed')) $('seed').addEventListener('change', rebuild);
    if ($('size')) {
      $('size').addEventListener('change', () => {
        state.size = $('size').value === '50' ? 50 : 100;
        draw();
      });
    }
    const toggles = [
      ['chunkBtn', 'chunks', 'Chunk-Grenzen'],
      ['portBtn', 'ports', 'Ports'],
      ['poiBtn', 'pois', 'POIs'],
      ['blockBtn', 'blocks', 'Blockkanten']
    ];
    for (const [id, key, label] of toggles) {
      if (!$(id)) continue;
      $(id).addEventListener('click', () => {
        state[key] = !state[key];
        setToggleLabel(id, label, state[key]);
        draw();
      });
    }
    window.addEventListener('resize', draw);
    draw();
    if (state.selftest) selftest();
  }
})();
