(function () {
  'use strict';

  const TIERS = {
    weiler: {
      name: 'Weiler', w: 48, h: 40, houses: [3, 14],
      budget: 5, wall: false, riverChance: 0.35,
      primary: ['chapel', 'green'],
      counts: { marketMain: 0, marketSide: [0, 0], worship: [1, 1],
        monastery: [0, 0], castle: [0, 0], cathedral: 0, harbor: 0,
        green: [1, 1], mill: [0, 1] }
    },
    dorf: {
      name: 'Dorf', w: 72, h: 56, houses: [12, 32],
      budget: 12, wall: false, riverChance: 0.65,
      primary: ['church', 'green', 'watermill', 'windmill'],
      counts: { marketMain: 0, marketSide: [0, 1], worship: [1, 1],
        monastery: [0, 0], castle: [0, 0], cathedral: 0, harbor: 0,
        green: [0, 1], mill: [1, 2] }
    },
    kleinstadt: {
      name: 'Kleinstadt', w: 128, h: 100, houses: [16, 64],
      budget: 26, wall: true, riverChance: 0.70,
      primary: ['market', 'castle', 'monastery'],
      counts: { marketMain: 1, marketSide: [0, 1], worship: [2, 3],
        monastery: [0, 1], castle: [0, 1], cathedral: 0, harbor: 0,
        green: [0, 1], mill: [0, 2] }
    },
    stadt: {
      name: 'Stadt', w: 176, h: 136, houses: [48, 110],
      budget: 54, wall: true, riverChance: 0.75,
      primary: ['market', 'castle', 'cathedral'],
      counts: { marketMain: 1, marketSide: [1, 2], worship: [3, 5],
        monastery: [1, 2], castle: [0, 1], cathedral: 1, harbor: 0,
        green: [0, 1], mill: [0, 2] }
    },
    grossstadt: {
      name: 'Großstadt', w: 224, h: 176, houses: [120, 260],
      budget: 86, wall: true, riverChance: 0.80,
      primary: ['market', 'cathedral', 'castle', 'harbor'],
      counts: { marketMain: 1, marketSide: [2, 4], worship: [5, 8],
        monastery: [1, 3], castle: [0, 1], cathedral: 1, harbor: 1,
        green: [0, 1], mill: [0, 2] }
    }
  };

  const CATALOG = {
    chapel: { name: 'Kapelle', cost: 1, min: 'weiler', sector: 'center',
      footprint: '3×6', dims: [3, 6], close: [5, 8], closeKind: 'plaza',
      primary: true, worship: true },
    green: { name: 'Dorfplatz', cost: 1, min: 'weiler', sector: 'center',
      footprint: '8×8', dims: [8, 8], close: [8, 8], closeKind: 'plaza',
      primary: true },
    shrine: { name: 'Schrein', cost: 1, min: 'weiler', sector: 'center',
      footprint: '2×3', dims: [2, 3], close: [4, 5], closeKind: 'close',
      primary: false, worship: true },
    church: { name: 'Pfarrkirche', cost: 2, min: 'dorf', sector: 'center',
      footprint: '5×10 + Turm 3×3', dims: [8, 10], close: [12, 14],
      closeKind: 'close', primary: true, worship: true,
      parts: [{ name: 'Schiff', w: 5, h: 10 },
        { name: 'Turm', w: 3, h: 3 }] },
    market: { name: 'Hauptmarkt', cost: 2, min: 'kleinstadt',
      sector: 'center', footprint: '20×20–30×30 + Ring', dims: [20, 20],
      close: [20, 20], closeKind: 'plaza', primary: true, market: true },
    sidemarket: { name: 'Nebenmarkt', cost: 1, min: 'dorf',
      sector: 'center', footprint: '10×10–14×14 + Stände',
      dims: [10, 10], close: [10, 10], closeKind: 'plaza',
      primary: false, market: true },
    castle: { name: 'Burg', cost: 4, min: 'kleinstadt', sector: 'corner',
      footprint: 'Keep 5×5 + Palas 8×12 + Torhaus 4×2',
      dims: [13, 14], close: [17, 18], closeKind: 'plaza',
      primary: true, parts: [{ name: 'Keep', w: 5, h: 5 },
        { name: 'Palas', w: 8, h: 12 }, { name: 'Torhaus', w: 4, h: 2 }] },
    cathedral: { name: 'Kathedrale', cost: 5, min: 'stadt',
      sector: 'big', footprint: '12×24 + 2 Türme', dims: [16, 24],
      close: [20, 34], closeKind: 'close', primary: true,
      needsBishop: true, parts: [{ name: 'Schiff', w: 12, h: 24 },
        { name: 'Turm', w: 2, h: 2 }, { name: 'Turm', w: 2, h: 2 }] },
    monastery: { name: 'Kloster', cost: 4, min: 'kleinstadt',
      sector: 'edge', footprint: '12×16 + Kreuzgang', dims: [12, 16],
      close: [12, 16], closeKind: 'close', primary: true, worship: true },
    harbor: { name: 'Hafen', cost: 3, min: 'grossstadt',
      sector: 'river', footprint: '10×6 + Steg', dims: [10, 6],
      close: [12, 8], closeKind: 'plaza', primary: true, needsWater: true },
    guildhall: { name: 'Gildenhaus', cost: 2, min: 'kleinstadt',
      sector: 'center', footprint: '6×8', dims: [6, 8], close: [8, 10],
      closeKind: 'plaza', primary: false },
    townhall: { name: 'Rathaus', cost: 2, min: 'kleinstadt',
      sector: 'center', footprint: '8×10', dims: [8, 10], close: [10, 12],
      closeKind: 'plaza', primary: false },
    inn: { name: 'Gasthaus', cost: 1, min: 'dorf', sector: 'center',
      footprint: '6×8 + Stall/Schild', dims: [6, 8], close: [8, 10],
      closeKind: 'plaza', primary: false },
    hospital: { name: 'Spital', cost: 3, min: 'stadt', sector: 'edge',
      footprint: '8×12 + Kapelle', dims: [11, 12], close: [13, 14],
      closeKind: 'close', primary: false,
      parts: [{ name: 'Spital', w: 8, h: 12 },
        { name: 'Kapelle', w: 3, h: 4 }] },
    bathhouse: { name: 'Badstube', cost: 2, min: 'stadt', sector: 'center',
      footprint: '5×7', dims: [5, 7], close: [7, 9], closeKind: 'garden',
      primary: false },
    granary: { name: 'Kornspeicher', cost: 2, min: 'dorf', sector: 'edge',
      footprint: '6×8', dims: [6, 8], close: [8, 10], closeKind: 'garden',
      primary: false },
    warehouse: { name: 'Lagerhaus', cost: 2, min: 'grossstadt',
      sector: 'river', footprint: '8×12', dims: [8, 12], close: [10, 14],
      closeKind: 'plaza', primary: false },
    watermill: { name: 'Wassermühle', cost: 2, min: 'dorf',
      sector: 'river', footprint: '4×6 + Rad', dims: [6, 6], close: [8, 8],
      closeKind: 'garden', primary: true, needsRiver: true,
      parts: [{ name: 'Mühle', w: 4, h: 6 },
        { name: 'Rad', w: 2, h: 2 }] },
    windmill: { name: 'Windmühle', cost: 2, min: 'dorf',
      sector: 'edge', footprint: '4×4', dims: [4, 4], close: [6, 6],
      closeKind: 'garden', primary: true },
    parish: { name: 'Stadtkirche', cost: 2, min: 'grossstadt',
      sector: 'center', footprint: '7×14 + Turm', dims: [10, 14],
      close: [14, 20], closeKind: 'close', primary: false, worship: true,
      parts: [{ name: 'Schiff', w: 7, h: 14 },
        { name: 'Turm', w: 3, h: 3 }] },
    marketHall: { name: 'Markthalle', cost: 2, min: 'grossstadt',
      sector: 'center', footprint: '8×12', dims: [8, 12], close: [10, 14],
      closeKind: 'plaza', primary: false },
    gatehouse: { name: 'Stadttor', cost: 1, min: 'kleinstadt',
      sector: 'edge', footprint: '4×2', dims: [4, 2], primary: false,
      infra: true },
    tower: { name: 'Mauerturm', cost: 1, min: 'stadt',
      sector: 'edge', footprint: '2×2', dims: [2, 2], primary: false,
      infra: true }
  };

  const ORDER = ['weiler', 'dorf', 'kleinstadt', 'stadt', 'grossstadt'];
  const FAITHS = ['kirche', 'tempel', 'schrein'];
  const REPEATABLE = {
    sidemarket: true, church: true, chapel: true, parish: true,
    shrine: true, monastery: true
  };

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

  const HEIGHT_CELL = 10;
  const HEIGHT_CLASSES = ['wasser', 'sumpf', 'ebene', 'huegel', 'fels'];
  const PRIMARY_WEIGHTS = {
    market: 1.15, castle: 1, cathedral: 0.85, monastery: 0.85,
    harbor: 0.55, church: 1, green: 1, watermill: 0.7, windmill: 0.7
  };

  function mix32(x) {
    let h = x >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d);
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function hashCoord(x, y, seed) {
    return mix32((x * 374761393 + y * 668265263 + seed * 69069) >>> 0);
  }

  function smooth(t) { return t * t * (3 - 2 * t); }

  function valueNoise(x, y, seed) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(x - x0), fy = smooth(y - y0);
    const a = hashCoord(x0, y0, seed);
    const b = hashCoord(x0 + 1, y0, seed);
    const c = hashCoord(x0, y0 + 1, seed);
    const d = hashCoord(x0 + 1, y0 + 1, seed);
    const top = a + (b - a) * fx;
    const bottom = c + (d - c) * fx;
    return top + (bottom - top) * fy;
  }

  function noise2(x, y, seed) {
    return valueNoise(x, y, seed) * 0.62 +
      valueNoise(x * 2.03 + 11, y * 2.03 + 7, seed ^ 0x9e3779b9) * 0.26 +
      valueNoise(x * 4.11 + 31, y * 4.11 + 19, seed ^ 0x85ebca6b) * 0.12;
  }

  function buildHeight(seed, W, H) {
    const w = Math.max(1, Math.ceil(W / HEIGHT_CELL));
    const h = Math.max(1, Math.ceil(H / HEIGHT_CELL));
    const raw = new Float32Array(w * h);
    const sx = seed * 2654435761 + 101;
    let min = Infinity, max = -Infinity;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const nx = (gx + 0.5) / w, ny = (gy + 0.5) / h;
        const n = noise2(gx / 3.1, gy / 3.1, sx);
        const ridge = Math.exp(-(((nx - 0.5) ** 2 +
          (ny - 0.46) ** 2) / 0.042)) * 0.62;
        const shoulder = Math.exp(-(((nx - 0.34) ** 2 +
          (ny - 0.32) ** 2) / 0.026)) * 0.28;
        const south = ny > 0.80 ? (ny - 0.80) / 0.20 : 0;
        const west = nx < 0.14 ? (0.14 - nx) / 0.14 : 0;
        const v = n * 0.9 + ridge + shoulder - south * 1.05 -
          west * 0.35;
        raw[gy * w + gx] = v;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    const heightLevel = new Uint8Array(w * h);
    const height = new Int16Array(w * h);
    const classes = new Array(w * h);
    const steepness = new Uint8Array(w * h);
    const buildable = new Uint8Array(w * h);
    const cliff = new Uint8Array(w * h);
    const water = new Uint8Array(w * h);
    const span = Math.max(1e-6, max - min);
    for (let i = 0; i < raw.length; i++) {
      const t = (raw[i] - min) / span;
      const level = t < 0.155 ? 0 : t < 0.34 ? 1 : t < 0.62 ? 2 :
        t < 0.92 ? 3 : 4;
      heightLevel[i] = level;
      height[i] = level * HEIGHT_CELL;
    }
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const i = gy * w + gx;
        const level = heightLevel[i];
        let steep = 0;
        for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = gx + d[0], yy = gy + d[1];
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const diff = Math.abs(level - heightLevel[yy * w + xx]);
          if (diff > steep) steep = diff;
        }
        steepness[i] = steep;
        cliff[i] = steep >= 3 ? 1 : 0;
        water[i] = level === 0 ? 1 : 0;
        classes[i] = level === 0 ? 'wasser' : level === 1 ? 'sumpf' :
          level === 2 ? 'ebene' : level === 3 ? 'huegel' : 'fels';
        buildable[i] = (level >= 1 && level <= 3 && !cliff[i]) ? 1 : 0;
      }
    }
    let maxBuildableLevel = 0, maxLevel = 0;
    for (let i = 0; i < buildable.length; i++) {
      if (heightLevel[i] > maxLevel) maxLevel = heightLevel[i];
      if (buildable[i] && heightLevel[i] > maxBuildableLevel) {
        maxBuildableLevel = heightLevel[i];
      }
    }
    return {
      w, h, cell: HEIGHT_CELL, height, heightLevel, classes,
      steepness, buildable, cliff, water, maxBuildableLevel, maxLevel,
      classNames: HEIGHT_CLASSES.slice()
    };
  }

  function heightIndexFor(field, nx, ny) {
    const gx = Math.max(0, Math.min(field.w - 1, Math.floor(nx * field.w)));
    const gy = Math.max(0, Math.min(field.h - 1, Math.floor(ny * field.h)));
    return gy * field.w + gx;
  }

  function levelAt(field, nx, ny) {
    return field.heightLevel[heightIndexFor(field, nx, ny)];
  }

  function cellAnchor(field, gx, gy, W, H) {
    return {
      x: Math.max(0.02, Math.min(0.98, ((gx + 0.5) * field.cell) / W)),
      y: Math.max(0.02, Math.min(0.98, ((gy + 0.5) * field.cell) / H)),
      gx, gy, level: field.heightLevel[gy * field.w + gx]
    };
  }

  function bestCell(field, score, used) {
    let best = -Infinity, bx = 0, by = 0;
    for (let gy = 0; gy < field.h; gy++) {
      for (let gx = 0; gx < field.w; gx++) {
        const i = gy * field.w + gx;
        if (used && used.has(i)) continue;
        const s = score(gx, gy, i);
        if (s > best) { best = s; bx = gx; by = gy; }
      }
    }
    return { gx: bx, gy: by, score: best };
  }

  function highestBuildable(field, W, H, used) {
    const core = bestCell(field, (gx, gy, i) => {
      if (!field.buildable[i]) return -1e6;
      const nx = (gx + 0.5) / field.w, ny = (gy + 0.5) / field.h;
      const d = Math.hypot(nx - 0.5, ny - 0.5);
      return field.heightLevel[i] * 100 - d * 9;
    }, used);
    return cellAnchor(field, core.gx, core.gy, W, H);
  }

  function centralHigh(field, W, H, used) {
    const core = bestCell(field, (gx, gy, i) => {
      if (!field.buildable[i]) return -1e6;
      const nx = (gx + 0.5) / field.w, ny = (gy + 0.5) / field.h;
      const d = Math.hypot((nx - 0.5) * 1.15, (ny - 0.48) * 1.0);
      return field.heightLevel[i] * 100 - d * 140;
    }, used);
    return cellAnchor(field, core.gx, core.gy, W, H);
  }

  function lowWater(field, W, H, preferSouth, used) {
    const core = bestCell(field, (gx, gy, i) => {
      const nx = (gx + 0.5) / field.w, ny = (gy + 0.5) / field.h;
      let s = 0;
      if (field.water[i] || field.classes[i] === 'sumpf') s += 20;
      else s -= 20 + field.heightLevel[i] * 4;
      s -= Math.abs(nx - 0.5) * 6;
      if (preferSouth) s += ny * 8;
      else s -= Math.abs(ny - 0.72) * 4;
      return s;
    }, used);
    return cellAnchor(field, core.gx, core.gy, W, H);
  }

  function snapBuildable(field, anchor, W, H, biasHigh) {
    const gx0 = Math.floor(anchor.x * field.w);
    const gy0 = Math.floor(anchor.y * field.h);
    let best = -Infinity, bx = gx0, by = gy0;
    for (let r = 0; r <= 3; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const gx = Math.max(0, Math.min(field.w - 1, gx0 + dx));
          const gy = Math.max(0, Math.min(field.h - 1, gy0 + dy));
          const i = gy * field.w + gx;
          if (!field.buildable[i]) continue;
          const s = (biasHigh ? field.heightLevel[i] * 10 : 0) - r * 2;
          if (s > best) { best = s; bx = gx; by = gy; }
        }
      }
      if (best > -Infinity) break;
    }
    if (best === -Infinity) {
      return cellAnchor(field,
        Math.max(0, Math.min(field.w - 1, gx0)),
        Math.max(0, Math.min(field.h - 1, gy0)), W, H);
    }
    return cellAnchor(field, bx, by, W, H);
  }

  function contourWall(seed, field, W, H) {
    const cx = field.w * 0.5 - 0.5, cy = field.h * 0.48 - 0.5;
    const maxR = Math.min(field.w, field.h) * 0.48;
    const minR = Math.min(field.w, field.h) * 0.30;
    const pts = [];
    const count = 12;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 - Math.PI / 2;
      let radius = maxR;
      for (let r = minR; r <= maxR; r += 0.5) {
        const gx = Math.round(cx + Math.cos(a) * r);
        const gy = Math.round(cy + Math.sin(a) * r);
        if (gx < 1 || gy < 1 || gx >= field.w - 1 ||
            gy >= field.h - 1) { radius = r; break; }
        const i = gy * field.w + gx;
        if (field.water[i] || field.cliff[i] ||
            field.heightLevel[i] < 2) {
          radius = Math.max(minR, r + 0.5);
          break;
        }
      }
      const jitter = (hashCoord(k, 3, seed * 97 + 11) - 0.5) * 0.035;
      const rr = radius * (1 + jitter);
      const x = 0.5 + Math.cos(a) * rr * field.cell / W;
      const y = 0.5 + Math.sin(a) * rr * field.cell / H;
      pts.push({ x: Math.max(0.06, Math.min(0.94, x)),
        y: Math.max(0.05, Math.min(0.94, y)) });
    }
    return pts;
  }

  function wallGates(field, wallPoly) {
    if (!wallPoly || !wallPoly.length) return [];
    const list = [];
    for (let i = 0; i < wallPoly.length; i++) {
      const a = wallPoly[i], b = wallPoly[(i + 1) % wallPoly.length];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const inX = 0.5 + (mx - 0.5) * 0.86;
      const inY = 0.48 + (my - 0.48) * 0.86;
      const outX = 0.5 + (mx - 0.5) * 1.12;
      const outY = 0.48 + (my - 0.48) * 1.12;
      const li = levelAt(field, inX, inY);
      const lo = levelAt(field, outX, outY);
      const ci = field.classes[heightIndexFor(field, inX, inY)];
      const co = field.classes[heightIndexFor(field, outX, outY)];
      const score = Math.abs(li - lo) * 10 + (ci !== co ? 3 : 0) +
        (co === 'wasser' ? 2 : 0) - (co === 'fels' ? 2 : 0);
      list.push({ x: mx, y: my, score, inside: li, outside: lo });
    }
    list.sort((p, q) => q.score - p.score);
    const picked = [];
    for (const p of list) {
      if (picked.length >= 3) break;
      let ok = true;
      for (const q of picked) {
        if (Math.hypot(p.x - q.x, p.y - q.y) < 0.22) {
          ok = false;
          break;
        }
      }
      if (ok) picked.push(p);
    }
    const names = ['Südtor', 'Westtor', 'Osttor'];
    picked.sort((p, q) => (q.x + q.y) - (p.x + p.y));
    return picked.map((p, i) => ({
      x: p.x, y: p.y, name: names[i] || ('Tor ' + (i + 1)),
      heightLevel: p.outside
    }));
  }

  function chooseCount(rng, range) {
    if (!range) return 0;
    if (range[0] === range[1]) return range[0];
    return range[0] + Math.floor(rng() * (range[1] - range[0] + 1));
  }

  function deriveNation(seed, options) {
    if (options && options.nation) return String(options.nation);
    const names = ['nord', 'sued', 'ost', 'west'];
    return names[Math.floor(hashCoord(seed, 9, 5) * names.length) %
      names.length];
  }

  function chooseFaith(seed, options, nation) {
    let explicit = null;
    if (options && typeof options === 'string') explicit = options;
    if (options && typeof options === 'object' && options.faith) {
      explicit = String(options.faith);
    }
    if (explicit) {
      const f = explicit.toLowerCase();
      if (FAITHS.indexOf(f) >= 0) return f;
    }
    const r = parseInt(hashString(seed + ':' + nation).slice(0, 4),
      16) / 65536;
    return r < 0.58 ? 'kirche' : r < 0.84 ? 'tempel' : 'schrein';
  }

  function tierRank(tier) { return ORDER.indexOf(tier); }

  function weighted(rng, list) {
    let total = 0;
    for (const x of list) total += x.w;
    let r = rng() * total;
    for (const x of list) {
      r -= x.w;
      if (r <= 0) return x.v;
    }
    return list[list.length - 1].v;
  }

  function pickSector(type, rng) {
    const c = CATALOG[type];
    if (c.sector === 'corner') {
      return ['nw', 'ne', 'sw', 'se'][Math.floor(rng() * 4)];
    }
    if (c.sector === 'big') return rng() < 0.5 ? 'east' : 'west';
    if (c.sector === 'river') return 'river';
    if (c.sector === 'edge') return rng() < 0.5 ? 'northEdge' : 'southEdge';
    return 'center';
  }

  function anchorFor(sector, rng) {
    const j = () => 0.12 + rng() * 0.76;
    if (sector === 'center') {
      return { x: 0.38 + rng() * 0.24, y: 0.38 + rng() * 0.24 };
    }
    if (sector === 'nw') return { x: j() * 0.42, y: j() * 0.42 };
    if (sector === 'ne') return { x: 0.58 + j() * 0.38, y: j() * 0.42 };
    if (sector === 'sw') return { x: j() * 0.42, y: 0.58 + j() * 0.38 };
    if (sector === 'se') return { x: 0.58 + j() * 0.38, y: 0.58 + j() * 0.38 };
    if (sector === 'east') {
      return { x: 0.68 + j() * 0.28, y: 0.34 + rng() * 0.3 };
    }
    if (sector === 'west') {
      return { x: 0.04 + j() * 0.28, y: 0.34 + rng() * 0.3 };
    }
    if (sector === 'river') {
      return { x: 0.35 + rng() * 0.3, y: 0.84 + rng() * 0.08 };
    }
    if (sector === 'northEdge') {
      return { x: 0.25 + rng() * 0.5, y: 0.04 + rng() * 0.12 };
    }
    return { x: 0.25 + rng() * 0.5, y: 0.84 + rng() * 0.1 };
  }

  function allowed(type, tier, river, bishopSeat) {
    const c = CATALOG[type];
    if (!c) return false;
    if (tierRank(c.min) > tierRank(tier)) return false;
    if (c.needsRiver && !river) return false;
    if (c.needsBishop && !bishopSeat) return false;
    if (c.needsWater && !river) return false;
    return true;
  }

  function placeAnchor(field, type, base, W, H, used) {
    if (type === 'castle' || type === 'cathedral') {
      return highestBuildable(field, W, H, used);
    }
    if (type === 'market' || type === 'green') {
      return centralHigh(field, W, H, used);
    }
    if (type === 'harbor' || type === 'watermill') {
      return lowWater(field, W, H, true, used);
    }
    if (type === 'monastery') {
      return snapBuildable(field, base, W, H, true);
    }
    return snapBuildable(field, base, W, H,
      type === 'church' || type === 'parish');
  }

  function poiSize(type, tierKey) {
    if (type === 'market') {
      const s = 20 + Math.max(0, tierRank(tierKey) - 2) * 5;
      return [s, s];
    }
    if (type === 'sidemarket') {
      const s = 10 + Math.max(0, tierRank(tierKey) - 2) * 2;
      return [s, s];
    }
    const c = CATALOG[type];
    return c && c.dims ? c.dims : [5, 5];
  }

  function selectPois(seed, tierKey, options) {
    const key = TIERS[tierKey] ? tierKey : 'stadt';
    const tier = TIERS[key];
    const W = tier.w, H = tier.h;
    const rng = rng32(seed * 7919 + tierRank(key) * 104729 + 17);
    const river = rng() < tier.riverChance;
    const nation = deriveNation(seed, options);
    const faith = chooseFaith(seed, options, nation);
    const bishopSeat = tierRank(key) >= tierRank('stadt') &&
      rng() < (key === 'grossstadt' ? 0.62 : 0.34);
    const field = buildHeight(seed, W, H);
    const usedCells = new Set();
    const selected = [];
    const perType = {};
    const counts = { marketMain: 0, marketSide: 0, worship: 0,
      monastery: 0, castle: 0, cathedral: 0, harbor: 0,
      green: 0, mill: 0 };
    let budget = tier.budget;

    const bump = (type) => {
      const c = CATALOG[type];
      if (type === 'market') counts.marketMain++;
      else if (type === 'sidemarket') counts.marketSide++;
      else if (type === 'monastery') counts.monastery++;
      else if (type === 'castle') counts.castle++;
      else if (type === 'cathedral') counts.cathedral++;
      else if (type === 'harbor') counts.harbor++;
      else if (type === 'green') counts.green++;
      else if (type === 'watermill' || type === 'windmill') counts.mill++;
      else if (c.worship) counts.worship++;
    };

    const make = (type, primary, sector) => {
      const c = CATALOG[type];
      const sec = sector || pickSector(type, rng);
      const base = anchorFor(sec, rng);
      const anchor = placeAnchor(field, type, base, W, H, usedCells);
      usedCells.add(anchor.gy * field.w + anchor.gx);
      const dims = poiSize(type, key);
      const w = dims[0], h = dims[1];
      const cw = c.market ? w : Math.max(w, c.close ? c.close[0] : w);
      const ch = c.market ? h : Math.max(h, c.close ? c.close[1] : h);
      return {
        type, primary: !!primary, sector: sec, cost: c.cost,
        category: c.market ? 'market' : (c.worship &&
          type !== 'monastery' ? 'worship' :
          (type === 'monastery' ? 'monastery' : type)),
        role: c.market ? (type === 'market' ? 'main' : 'side') : null,
        w, h, close: { w: cw, h: ch },
        closeKind: c.closeKind || 'plaza',
        footprint: c.footprint, parts: c.parts || null,
        anchor: { x: anchor.x, y: anchor.y },
        heightLevel: anchor.level, height: anchor.level * field.cell,
        faith: c.worship ? faith : null
      };
    };

    const primaryPool = tier.primary.filter(t =>
      allowed(t, key, river, bishopSeat) &&
      (t !== 'watermill' || river));
    if (!primaryPool.length) primaryPool.push('green');
    const primaryType = weighted(rng, primaryPool.map(t => ({
      v: t, w: PRIMARY_WEIGHTS[t] || 1
    })));
    const primary = make(primaryType, true);
    selected.push(primary);
    perType[primaryType] = 1;
    bump(primaryType);
    budget -= primary.cost;

    const maxSide = chooseCount(rng, tier.counts.marketSide);
    const maxWorship = chooseCount(rng, tier.counts.worship);
    const maxMonastery = chooseCount(rng, tier.counts.monastery);
    const wantCastle = chooseCount(rng, tier.counts.castle);
    const wantGreen = chooseCount(rng, tier.counts.green);
    const wantMill = chooseCount(rng, tier.counts.mill);
    const wantCathedral = bishopSeat && tier.counts.cathedral &&
      rng() < 0.72 ? 1 : 0;
    const wantHarbor = river && tier.counts.harbor && rng() < 0.72 ? 1 : 0;

    const canAdd = (type) => {
      const c = CATALOG[type];
      if (!allowed(type, key, river, bishopSeat)) return false;
      if (!REPEATABLE[type] && (perType[type] || 0) >= 1) return false;
      if (type === 'market' && counts.marketMain >= 1) return false;
      if (type === 'sidemarket' && counts.marketSide >= maxSide) {
        return false;
      }
      if (c.worship && type !== 'monastery' &&
          counts.worship >= maxWorship) return false;
      if (type === 'monastery' && counts.monastery >= maxMonastery) {
        return false;
      }
      if (type === 'castle' && counts.castle >= 1) return false;
      if (type === 'cathedral' && counts.cathedral >= 1) return false;
      if (type === 'harbor' && counts.harbor >= 1) return false;
      if (type === 'green' && counts.green >= 1) return false;
      return c.cost <= budget;
    };

    const add = (type, sector) => {
      if (!canAdd(type)) return false;
      const poi = make(type, false, sector);
      selected.push(poi);
      perType[type] = (perType[type] || 0) + 1;
      bump(type);
      budget -= poi.cost;
      return true;
    };

    if (tier.counts.marketMain && counts.marketMain < 1) {
      add('market', 'center');
    }
    const spread = ['ne', 'sw', 'se', 'nw', 'center'];
    for (let i = 0; i < maxSide; i++) {
      add('sidemarket', spread[(i + seed) % spread.length]);
    }
    const worshipOrder = tierRank(key) >= tierRank('grossstadt')
      ? ['parish', 'church', 'chapel', 'shrine']
      : tierRank(key) >= tierRank('kleinstadt')
        ? ['church', 'chapel', 'shrine']
        : ['chapel', 'shrine', 'church'];
    const sectors = ['center', 'nw', 'ne', 'sw', 'se', 'east', 'west'];
    let guard = 0;
    while (counts.worship < maxWorship && guard < 32) {
      const type = worshipOrder[guard % worshipOrder.length];
      add(type, sectors[(guard + seed) % sectors.length]);
      guard++;
    }
    guard = 0;
    while (counts.monastery < maxMonastery && guard < 12) {
      add('monastery', sectors[(guard + seed + 2) % sectors.length]);
      guard++;
    }
    if (wantCastle && counts.castle < 1) add('castle');
    if (wantCathedral && counts.cathedral < 1) add('cathedral');
    if (wantHarbor && counts.harbor < 1) add('harbor');
    if (wantGreen && counts.green < 1 && primary.type !== 'green') {
      add('green', 'center');
    }
    if (wantMill > 0) {
      if (!perType.watermill && river) add('watermill', 'river');
      if (!perType.windmill) add('windmill', 'edge');
      if (wantMill > 1 && !perType.watermill && river) {
        add('watermill', 'river');
      }
    }
    if (tierRank(key) >= tierRank('kleinstadt') && !perType.guildhall &&
        budget >= 2 && rng() < 0.6) {
      add('guildhall', 'center');
    }
    if (key === 'grossstadt' && !perType.marketHall && budget >= 2 &&
        rng() < 0.5) {
      add('marketHall', 'center');
    }
    if (tierRank(key) >= tierRank('dorf') && !perType.inn &&
        budget >= 1 && rng() < 0.7) {
      add('inn', 'center');
    }
    if (tierRank(key) >= tierRank('dorf') && !perType.granary &&
        budget >= 2 && rng() < 0.6) {
      add('granary', 'edge');
    }
    if (tierRank(key) >= tierRank('kleinstadt') && !perType.townhall &&
        budget >= 2 && rng() < 0.75) {
      add('townhall', 'center');
    }
    if (tierRank(key) >= tierRank('stadt') && !perType.hospital &&
        budget >= 3 && rng() < 0.5) {
      add('hospital', 'edge');
    }
    if (tierRank(key) >= tierRank('stadt') && !perType.bathhouse &&
        budget >= 2 && rng() < 0.4) {
      add('bathhouse', 'center');
    }
    if (key === 'grossstadt' && !perType.warehouse && budget >= 2 &&
        rng() < 0.6) {
      add('warehouse', 'river');
    }

    const wallPoly = tier.wall ? contourWall(seed, field, W, H) : null;
    const gates = wallPoly ? wallGates(field, wallPoly) : [];
    const polyContains = (poly, x, y) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const hit = ((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (hit) inside = !inside;
      }
      return inside;
    };
    const rectAt = (p, ax, ay) => {
      const hw = (p.close.w / W) / 2;
      const hh = (p.close.h / H) / 2;
      return { x: ax - hw, y: ay - hh, w: hw * 2, h: hh * 2 };
    };
    const insideRect = (rect) => {
      if (rect.x < 0.005 || rect.y < 0.005 ||
          rect.x + rect.w > 0.995 || rect.y + rect.h > 0.995) {
        return false;
      }
      if (!wallPoly) return true;
      const mx = 2 / W, my = 2 / H;
      const ex = { x: rect.x - mx, y: rect.y - my,
        w: rect.w + mx * 2, h: rect.h + my * 2 };
      for (let i = 0; i <= 4; i++) {
        for (let j = 0; j <= 4; j++) {
          if (!polyContains(wallPoly, ex.x + ex.w * i / 4,
              ex.y + ex.h * j / 4)) return false;
        }
      }
      return true;
    };
    const overlapsRect = (a, b) => !(a.x + a.w <= b.x ||
      b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    const waterNear = (gx, gy) => {
      let n = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = gx + dx, yy = gy + dy;
          if (xx < 0 || yy < 0 || xx >= field.w || yy >= field.h) {
            continue;
          }
          const i = yy * field.w + xx;
          if (field.water[i] || field.classes[i] === 'sumpf') n++;
        }
      }
      return n;
    };
    const cells = [];
    for (let gy = 0; gy < field.h; gy++) {
      for (let gx = 0; gx < field.w; gx++) {
        const i = gy * field.w + gx;
        if (!field.buildable[i]) continue;
        cells.push({
          x: (gx + 0.5) * field.cell / W,
          y: (gy + 0.5) * field.cell / H,
          level: field.heightLevel[i], gx, gy, water: waterNear(gx, gy)
        });
      }
    }
    const outsideTypes = { watermill: true, windmill: true };
    for (const p of selected) p.outside = !!outsideTypes[p.type];
    const typeRank = (p) => {
      if (p.type === 'castle' || p.type === 'cathedral') return 0;
      if (p.type === 'monastery') return 1;
      if (p.type === 'market' || p.type === 'sidemarket') return 2;
      if (CATALOG[p.type].worship) return 3;
      if (p.type === 'watermill' || p.type === 'windmill' ||
          p.type === 'harbor') return 5;
      return 4;
    };
    const market = selected.find(p => p.type === 'market');
    const primaryPoi = selected.find(p => p.primary);
    const order = [];
    if (market) order.push(market);
    if (primaryPoi && primaryPoi !== market) order.push(primaryPoi);
    const rest = selected.map((p, i) => ({ p, i }))
      .filter(item => item.p !== market && item.p !== primaryPoi)
      .sort((a, b) => typeRank(a.p) - typeRank(b.p) || a.i - b.i);
    for (const item of rest) order.push(item.p);
    const placedRects = [];
    for (const p of order) {
      const base = p.anchor;
      const candidates = [];
      for (const c of cells) {
        const dist = Math.hypot(c.x - base.x, c.y - base.y);
        let score = -dist * 100;
        if (p.type === 'market') {
          const d = Math.hypot((c.x - 0.5) * 1.15, c.y - 0.48);
          score = c.level * 100 - d * 140;
        } else if (p.type === 'castle' || p.type === 'cathedral') {
          const d = Math.hypot(c.x - 0.5, c.y - 0.5);
          score = c.level * 100 - d * 9;
        } else if (p.type === 'watermill') {
          score = c.water * 15 - dist * 30 - c.level * 4;
        } else if (p.type === 'windmill') {
          const edge = Math.min(c.x, 1 - c.x, c.y, 1 - c.y);
          score = -edge * 200 - dist * 10;
        } else if (p.type === 'harbor') {
          score = c.water * 15 - dist * 80 - c.level * 4;
        } else if (p.type === 'monastery') {
          score = c.level * 20 - dist * 100;
        } else {
          score = c.level * 3 - dist * 100;
        }
        candidates.push({ c, score });
      }
      candidates.sort((a, b) => b.score - a.score ||
        a.c.gy - b.c.gy || a.c.gx - b.c.gx);
      let chosen = null;
      for (const cand of candidates) {
        const rect = rectAt(p, cand.c.x, cand.c.y);
        if (p.outside) {
          if (wallPoly && insideRect(rect)) continue;
        } else if (!insideRect(rect)) {
          continue;
        }
        if (placedRects.some(q => overlapsRect(rect, q))) continue;
        chosen = { c: cand.c, rect };
        break;
      }
      if (!chosen && candidates.length) {
        chosen = { c: candidates[0].c,
          rect: rectAt(p, candidates[0].c.x, candidates[0].c.y) };
      }
      if (chosen) {
        p.anchor = { x: chosen.c.x, y: chosen.c.y };
        p.heightLevel = chosen.c.level;
        p.height = chosen.c.level * field.cell;
        placedRects.push(chosen.rect);
      }
    }
    let hs = '';
    for (let i = 0; i < field.heightLevel.length; i += 3) {
      hs += field.heightLevel[i];
    }
    const hash = hashString(JSON.stringify({
      seed, tier: key, faith, nation, bishopSeat, river,
      pois: selected.map(p => [p.type, p.anchor.x, p.anchor.y,
        p.outside, p.w, p.h]),
      counts, height: hs
    }));
    return {
      tier: key, tierName: tier.name, w: W, h: H,
      houses: tier.houses, wall: tier.wall, river, faith, nation,
      bishopSeat, primary: selected[0], pois: selected,
      counts, perType, budget, budgetLeft: budget,
      height: field.height, heightLevel: field.heightLevel,
      classes: field.classes, steepness: field.steepness,
      buildable: field.buildable, cliff: field.cliff,
      heightGrid: { w: field.w, h: field.h, cell: field.cell },
      heightField: field, maxBuildableLevel: field.maxBuildableLevel,
      maxLevel: field.maxLevel, wallPoly, gates, hash
    };
  }

  window.POI_CORE = { TIERS, CATALOG, ORDER, tierRank, selectPois,
    hashString, rng32, buildHeight, heightIndexFor, levelAt,
    contourWall, wallGates, FAITHS, REPEATABLE };
})();
