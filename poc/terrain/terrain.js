(function () {
  'use strict';

  const MAP = 64;
  const DETAIL = 128;
  const TEX = DETAIL + 2;
  const HEIGHT = DETAIL;
  const HTEX = HEIGHT + 2;
  const WATER_LEVEL = 0.28;
  const LEVEL_EDGES = [0.28, 0.42, 0.58, 0.74];
  const FIELD_IDS = [7, 8, 9, 10, 11, 12, 13];
  const CROP_NAMES = ['Weizen', 'Gerste', 'Roggen', 'Gemuese'];
  const SEASONS = [
    { name: 'Fruehling', doy: 95, winter: 0 },
    { name: 'Sommer', doy: 172, winter: 0 },
    { name: 'Ernte', doy: 225, winter: 0 },
    { name: 'Winter', doy: 335, winter: 1 }
  ];
  const $ = (id) => document.getElementById(id);
  const canvas = $('gl');
  const overlay = $('overlay');
  const octx = overlay.getContext('2d');
  const q = new URLSearchParams(location.search);

  const state = {
    winter: q.get('winter') != null ? Math.max(0, Math.min(1,
      parseFloat(q.get('winter')) || 0)) : 0,
    zoom: q.get('zoom') != null ? Math.max(0.4, Math.min(4,
      parseFloat(q.get('zoom')) || 0.8)) : 0.8,
    seed: q.get('seed') != null ? (parseInt(q.get('seed'), 10) || 7) : 7,
    time: q.get('time') != null ? Math.max(0, Math.min(24,
      parseFloat(q.get('time')) || 0)) : 12,
    doy: q.get('doy') != null ? Math.max(1, Math.min(365,
      parseInt(q.get('doy'), 10) || 172)) : 172,
    wear: q.get('wear') !== '0',
    walking: q.get('walk') !== '0',
    ids: q.get('ids') === '1',
    relief: q.get('relief') !== '0',
    heightDebug: q.get('height') === '1',
    cx: q.get('cx') != null ? Math.max(0, Math.min(64,
      parseFloat(q.get('cx')) || 32)) : 32,
    cy: q.get('cy') != null ? Math.max(0, Math.min(64,
      parseFloat(q.get('cy')) || 32)) : 32,
    still: q.get('still') === '1',
    selftest: q.get('selftest') === '1',
    season: q.get('season') != null ? Math.max(0, Math.min(3,
      parseInt(q.get('season'), 10) || 0)) : -1
  };
  if (state.season >= 0) {
    state.doy = SEASONS[state.season].doy;
    state.winter = SEASONS[state.season].winter;
  }

  const materials = {
    1: { name: 'Gras', color: '#5a8a3a' },
    2: { name: 'Erde/Weg', color: '#8a6a42' },
    3: { name: 'Stein', color: '#8b8b8f' },
    4: { name: 'Wasser', color: '#2b568c' },
    5: { name: 'Waldboden', color: '#3d5a2a' },
    6: { name: 'Sand', color: '#b8a06a' },
    7: { name: 'Pflugacker', color: '#6b4a2a' },
    8: { name: 'Bestellt', color: '#8a6a3f' },
    9: { name: 'Wachsend', color: '#4f9a3a' },
    10: { name: 'Reif', color: '#d9b543' },
    11: { name: 'Abgeerntet', color: '#cbb98a' },
    12: { name: 'Wiese', color: '#79b85a' },
    13: { name: 'Weide', color: '#5f9a6a' }
  };

  function hashBytes(arr) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < arr.length; i++) {
      h ^= arr[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function hash2(x, y) {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function noise2(x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0), b = hash2(x0 + 1, y0);
    const c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
    const top = a + (b - a) * sx;
    const bot = c + (d - c) * sx;
    return top + (bot - top) * sy;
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

  function buildBaseMap(seed) {
    const ids = new Uint8Array(MAP * MAP);
    const wear = new Uint8Array(MAP * MAP);
    const put = (x, y, id) => {
      x = Math.floor(x); y = Math.floor(y);
      if (x < 0 || y < 0 || x >= MAP || y >= MAP) return;
      ids[y * MAP + x] = id;
    };
    const addWear = (x, y, v) => {
      x = Math.floor(x); y = Math.floor(y);
      if (x < 0 || y < 0 || x >= MAP || y >= MAP) return;
      const i = y * MAP + x;
      wear[i] = Math.max(wear[i], v);
    };
    const line = (x0, y0, x1, y1, width, id, wv) => {
      const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
      for (let s = 0; s <= steps; s++) {
        const t = steps ? s / steps : 0;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        for (let oy = -width; oy <= width; oy++) {
          for (let ox = -width; ox <= width; ox++) {
            if (ox * ox + oy * oy > width * width + 0.2) continue;
            put(x + ox, y + oy, id);
            if (wv) addWear(x + ox, y + oy, wv);
          }
        }
      }
    };

    const rng = rng32(seed * 7919 + 17);
    for (let y = 0; y < MAP; y++) {
      for (let x = 0; x < MAP; x++) {
        let id = 1;
        const f = noise2(x * 0.075 + seed * 0.31, y * 0.075 - seed * 0.17) *
          0.65 + noise2(x * 0.29 + 4.2, y * 0.29 + 7.7) * 0.35;
        if (f > 0.63) id = 5;
        ids[y * MAP + x] = id;
      }
    }

    for (let y = 0; y < MAP; y++) {
      const xc = 16 + Math.sin(y * 0.17 + seed * 0.11) * 4.0;
      for (let x = 0; x < MAP; x++) {
        const d = Math.abs(x - xc);
        if (d < 1.7) ids[y * MAP + x] = 4;
        else if (d < 2.8 && ids[y * MAP + x] !== 5) ids[y * MAP + x] = 6;
      }
    }

    for (let y = 30; y <= 31; y++) {
      for (let x = 0; x < MAP; x++) {
        const i = y * MAP + x;
        if (ids[i] === 4) put(x, y, 3);
        else put(x, y, 2);
        addWear(x, y, 95);
      }
    }
    for (let x = 36; x <= 37; x++) {
      for (let y = 0; y < MAP; y++) {
        const i = y * MAP + x;
        if (ids[i] === 4) put(x, y, 3);
        else put(x, y, 2);
        addWear(x, y, 95);
      }
    }

    for (let y = 0; y < MAP; y++) {
      for (let x = 0; x < MAP; x++) {
        const d = Math.hypot(x - 36.5, y - 30.5);
        if (d < 5.5) {
          put(x, y, 3);
          addWear(x, y, 120);
        }
      }
    }

    line(12, 48, 36, 31, 1.15, 2, 70);
    line(54, 14, 37, 30, 1.15, 2, 70);
    line(54, 49, 37, 31, 1.15, 2, 70);
    line(9, 20, 36, 30, 0.9, 2, 45);
    line(18, 14, 28, 24, 0.8, 1, 38);
    line(28, 24, 40, 22, 0.8, 1, 38);
    line(40, 22, 47, 35, 0.8, 1, 38);
    line(47, 35, 40, 44, 0.8, 1, 38);

    const counts = {};
    for (let i = 0; i < ids.length; i++) {
      counts[ids[i]] = (counts[ids[i]] || 0) + 1;
    }
    return { ids, wear, counts, seed: seed, hash: hashBytes(ids) };
  }

  function buildBaseDetail(seed) {
    const detail = new Uint8Array(DETAIL * DETAIL);
    const segs = [
      [12, 48, 36, 31], [54, 14, 37, 30],
      [54, 49, 37, 31], [9, 20, 36, 30]
    ];
    const distSeg = (px, py, x0, y0, x1, y1) => {
      const vx = x1 - x0, vy = y1 - y0;
      const wx = px - x0, wy = py - y0;
      const t = Math.max(0, Math.min(1,
        (wx * vx + wy * vy) / (vx * vx + vy * vy)));
      return Math.hypot(px - (x0 + vx * t), py - (y0 + vy * t));
    };
    for (let j = 0; j < DETAIL; j++) {
      for (let i = 0; i < DETAIL; i++) {
        const x = i * 0.5 + 0.25;
        const y = j * 0.5 + 0.25;
        let id = 1;
        const f = noise2(x * 0.055 + seed * 0.31, y * 0.055 - seed * 0.17) *
          0.72 + noise2(x * 0.17 + 4.2, y * 0.17 + 7.7) * 0.28;
        if (f > 0.64) id = 5;
        const xc = 16 + Math.sin(y * 0.17 + seed * 0.11) * 4.0;
        const d = Math.abs(x - xc);
        if (d < 1.55) id = 4;
        else if (d < 2.6 && id !== 5) id = 6;
        if ((y >= 30 && y < 32) || (x >= 36 && x < 38)) {
          id = id === 4 ? 3 : 2;
        }
        if (Math.hypot(x - 36.5, y - 30.5) < 5.5) id = 3;
        for (const s of segs) {
          if (id !== 4 && distSeg(x, y, s[0], s[1], s[2], s[3]) < 0.70) {
            id = 2;
          }
        }
        detail[j * DETAIL + i] = id;
      }
    }
    const counts = {};
    for (let i = 0; i < detail.length; i++) {
      counts[detail[i]] = (counts[detail[i]] || 0) + 1;
    }
    return { ids: detail, counts: counts, hash: hashBytes(detail) };
  }

  function recount(ids, target) {
    const counts = {};
    for (let i = 0; i < ids.length; i++) {
      counts[ids[i]] = (counts[ids[i]] || 0) + 1;
    }
    target.counts = counts;
    target.hash = hashBytes(ids);
    return counts;
  }

  function fieldStageFor(doy, phase) {
    const d = ((doy - 1 + phase) % 365 + 365) % 365 + 1;
    if (d < 45) return 11;
    if (d < 72) return 7;
    if (d < 98) return 8;
    if (d < 160) return 9;
    if (d < 214) return 10;
    if (d < 268) return 11;
    if (d < 320) return 7;
    return 11;
  }

  function buildFields(seed, doy, baseMap, height, detailBase) {
    const rng = rng32(seed * 104729 + 911);
    const parcels = [];
    const dbg = { tried: 0, overlap: 0, accepted: 0, reasons: {} };
    const cellDryMap = (x, y) => {
      if (x < 1 || y < 1 || x >= MAP - 1 || y >= MAP - 1) return false;
      const id = baseMap.ids[y * MAP + x];
      if (id !== 1 && id !== 5 && id !== 6) return false;
      const k = Math.min(HEIGHT - 1, y * 2 + 1) * HEIGHT +
        Math.min(HEIGHT - 1, x * 2 + 1);
      return height.level[k] > 0 && height.classes[k] !== 4;
    };
    const cellDryDetail = (cx, cy) => {
      const hi = Math.max(0, Math.min(HEIGHT - 1, Math.floor(cx * 2)));
      const hj = Math.max(0, Math.min(HEIGHT - 1, Math.floor(cy * 2)));
      const cur = detailBase.ids[hj * DETAIL + hi];
      if (cur !== 1 && cur !== 5 && cur !== 6 && cur < 7) return false;
      const k = hj * HEIGHT + hi;
      return height.level[k] > 0 && height.classes[k] !== 4;
    };
    const scan = (x, y, w, h) => {
      let open = 0;
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) {
          if (cellDryMap(xx, yy)) open++;
        }
      }
      return open;
    };
    const overlaps = (x, y, w, h) => parcels.some((p) =>
      x < p.x + p.w + 1 && x + w + 1 > p.x &&
      y < p.y + p.h + 1 && y + h + 1 > p.y);
    const candidates = [];
    for (let gy = 2; gy <= MAP - 9; gy += 4) {
      for (let gx = 2; gx <= MAP - 9; gx += 4) {
        const w = gx + 12 <= MAP - 1 && rng() < 0.35 ? 12 : 8;
        const h = gy + 12 <= MAP - 1 && rng() < 0.35 ? 12 : 8;
        if (gx + w > MAP - 1 || gy + h > MAP - 1) continue;
        const open = scan(gx, gy, w, h);
        candidates.push({
          x: gx, y: gy, w: w, h: h, open: open,
          score: open / (w * h), tie: rng()
        });
      }
    }
    candidates.sort((a, b) => b.score - a.score || a.tie - b.tie);
    let fieldCount = 0;
    for (const c of candidates) {
      if (parcels.length >= 7) break;
      dbg.tried++;
      if (c.score < 0.80) {
        dbg.reasons.low = (dbg.reasons.low || 0) + 1;
        continue;
      }
      if (overlaps(c.x, c.y, c.w, c.h)) { dbg.overlap++; continue; }
      dbg.accepted++;
      let type = 'field';
      if (parcels.length === 5) type = 'meadow';
      else if (parcels.length >= 6) type = 'pasture';
      const crop = type === 'field' ? fieldCount % 4 : 0;
      const phase = ((fieldCount * 17) % 61) - 30;
      const dir = rng() < 0.5 ?
        (c.w >= c.h ? 0 : 2) : (rng() < 0.5 ? 1 : 3);
      const stage = type === 'field' ? fieldStageFor(doy, phase) :
        (type === 'meadow' ? 12 : 13);
      parcels.push({
        x: c.x, y: c.y, w: c.w, h: c.h, crop: crop, dir: dir,
        phase: phase, stage: stage, type: type, open: c.open
      });
      if (type === 'field') fieldCount++;
    }
    const info = new Uint8Array(DETAIL * DETAIL);
    const mapIds = new Uint8Array(MAP * MAP);
    const setMap = (x, y, id) => {
      if (!cellDryMap(x, y)) return;
      baseMap.ids[y * MAP + x] = id;
    };
    const setDetail = (i, cx, cy, id, meta) => {
      if (!cellDryDetail(cx, cy)) return;
      detailBase.ids[i] = id;
      info[i] = meta;
    };
    for (const p of parcels) {
      const meta = p.crop + p.dir * 4;
      for (let y = p.y; y < p.y + p.h; y++) {
        for (let x = p.x; x < p.x + p.w; x++) {
          const inner = x >= p.x + 1 && x < p.x + p.w - 1 &&
            y >= p.y + 1 && y < p.y + p.h - 1;
          setMap(x, y, inner ? p.stage : 2);
          if (inner) mapIds[y * MAP + x] = p.stage;
        }
      }
      for (let j = 0; j < DETAIL; j++) {
        const cy = j * 0.5 + 0.25;
        if (cy < p.y - 0.5 || cy >= p.y + p.h + 0.5) continue;
        for (let i = 0; i < DETAIL; i++) {
          const cx = i * 0.5 + 0.25;
          if (cx < p.x - 0.5 || cx >= p.x + p.w + 0.5) continue;
          const inner = cx >= p.x + 1 && cx < p.x + p.w - 1 &&
            cy >= p.y + 1 && cy < p.y + p.h - 1;
          const margin = cx >= p.x - 0.5 && cx < p.x + p.w + 0.5 &&
            cy >= p.y - 0.5 && cy < p.y + p.h + 0.5;
          if (inner) setDetail(j * DETAIL + i, cx, cy, p.stage, meta);
          else if (margin) setDetail(j * DETAIL + i, cx, cy, 2, 0);
        }
      }
    }
    return {
      parcels: parcels, info: info, mapIds: mapIds, dbg: dbg,
      crops: parcels.filter((p) => p.type === 'field').map((p) => p.crop)
    };
  }

  function buildWorld(seed, doy) {
    const height = buildHeight(seed);
    const map = buildBaseMap(seed);
    const detail = buildBaseDetail(seed);
    const fields = buildFields(seed, doy, map, height, detail);
    recount(map.ids, map);
    recount(detail.ids, detail);
    return { map: map, detail: detail, height: height, fields: fields };
  }

  function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function sunFor(t, doy) {
    const lat = 51.96 * Math.PI / 180;
    const decl = 23.44 * Math.PI / 180 *
      Math.sin(2 * Math.PI * (doy - 81) / 365);
    const H = (t - 12) * 15 * Math.PI / 180;
    const sinE = Math.sin(lat) * Math.sin(decl) +
      Math.cos(lat) * Math.cos(decl) * Math.cos(H);
    const elev = Math.asin(Math.max(-1, Math.min(1, sinE)));
    const cosAz = (Math.sin(decl) - Math.sin(lat) * Math.sin(elev)) /
      (Math.cos(lat) * Math.cos(elev) || 1e-6);
    let az = Math.acos(Math.max(-1, Math.min(1, cosAz)));
    if (H > 0) az = 2 * Math.PI - az;
    const dir = [Math.sin(az) * Math.cos(elev),
      -Math.cos(az) * Math.cos(elev), Math.sin(elev)];
    const n = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const sunDir = [dir[0] / n, dir[1] / n, dir[2] / n];
    const moonRaw = [-sunDir[0], -sunDir[1], Math.max(0.24, -sunDir[2])];
    const mn = Math.hypot(moonRaw[0], moonRaw[1], moonRaw[2]) || 1;
    const moonDir = [moonRaw[0] / mn, moonRaw[1] / mn, moonRaw[2] / mn];
    const twi = smoothstep(-0.12, 0.18, elev);
    const tint = [
      lerp(0.62, 1.00, twi), lerp(0.72, 0.96, twi),
      lerp(1.00, 0.88, twi)
    ];
    return {
      dir: sunDir,
      intensity: (0.25 + 0.70 * Math.sin(Math.max(0, elev))) * twi,
      ambient: 0.13 + twi * (0.27 + 0.20 * Math.max(0, elev)),
      tint: tint,
      moon: {
        dir: moonDir,
        intensity: (1 - twi) * 0.17,
        tint: [0.74, 0.82, 1.0]
      },
      twi: twi, day: elev > 0.02, elev: elev
    };
  }

  function lightFor(sun) {
    const daySide = sun.intensity >= sun.moon.intensity;
    return {
      dir: daySide ? sun.dir : sun.moon.dir,
      intensity: daySide ? sun.intensity : sun.moon.intensity,
      tint: sun.tint, ambient: sun.ambient,
      sunDir: sun.dir, sunI: sun.intensity,
      moonDir: sun.moon.dir, moonI: sun.moon.intensity
    };
  }

  function buildHeight(seed) {
    const n = HEIGHT * HEIGHT;
    const height = new Float32Array(n);
    const moisture = new Float32Array(n);
    const slope = new Float32Array(n);
    const level = new Uint8Array(n);
    const classes = new Uint8Array(n);
    const flags = new Uint8Array(n);
    const walkable = new Uint8Array(n);
    const buildable = new Uint8Array(n);
    const sx = seed * 0.31, sy = seed * 0.17;
    for (let j = 0; j < HEIGHT; j++) {
      for (let i = 0; i < HEIGHT; i++) {
        const x = i * 0.5 + 0.25;
        const y = j * 0.5 + 0.25;
        const cont = noise2(x * 0.038 + sx, y * 0.038 - sy) * 0.62 +
          noise2(x * 0.082 + 4.2 + seed * 0.11,
            y * 0.082 + 7.7 - seed * 0.07) * 0.27 +
          noise2(x * 0.19 + 9.1, y * 0.19 + 2.3) * 0.11;
        const ridgeN = noise2(x * 0.09 + 31.7 + seed * 0.5,
          y * 0.09 - 11.3 - seed * 0.4);
        const ridge = smoothstep(0.50, 0.62, ridgeN);
        const h = Math.max(0, Math.min(1, cont * 0.92 + ridge * 0.10 + 0.02));
        const m = noise2(x * 0.05 + 21.3 + seed * 0.23,
          y * 0.05 + 11.9 - seed * 0.09) * 0.68 +
          noise2(x * 0.13 + 3.3, y * 0.13 + 8.1) * 0.32;
        height[j * HEIGHT + i] = h;
        moisture[j * HEIGHT + i] = m;
      }
    }
    const counts = {
      classes: [0, 0, 0, 0, 0], levels: [0, 0, 0, 0, 0],
      water: 0, swamp: 0, cliff: 0, walkable: 0, buildable: 0
    };
    for (let j = 0; j < HEIGHT; j++) {
      for (let i = 0; i < HEIGHT; i++) {
        const k = j * HEIGHT + i;
        const iL = j * HEIGHT + Math.max(0, i - 1);
        const iR = j * HEIGHT + Math.min(HEIGHT - 1, i + 1);
        const iU = Math.max(0, j - 1) * HEIGHT + i;
        const iD = Math.min(HEIGHT - 1, j + 1) * HEIGHT + i;
        const gx = (height[iR] - height[iL]) * 0.5;
        const gy = (height[iD] - height[iU]) * 0.5;
        const sl = Math.hypot(gx, gy);
        const h = height[k];
        let lv = 0;
        if (h >= LEVEL_EDGES[3]) lv = 4;
        else if (h >= LEVEL_EDGES[2]) lv = 3;
        else if (h >= LEVEL_EDGES[1]) lv = 2;
        else if (h >= LEVEL_EDGES[0]) lv = 1;
        let c = 2;
        if (lv === 0) c = 0;
        else if (lv === 1) c = moisture[k] > 0.56 ? 1 : 2;
        else if (lv === 3) c = 3;
        else if (lv === 4) c = 4;
        const steep = sl > 0.030 && c !== 0;
        if (steep) c = 4;
        let f = 0;
        if (c !== 0 && c !== 4) f |= 1;
        if ((c === 2 || c === 3) && sl < 0.022) f |= 2;
        if (c === 0) f |= 4;
        if (c === 1) f |= 8;
        if (c === 4) f |= 16;
        slope[k] = sl;
        level[k] = lv;
        classes[k] = c;
        flags[k] = f;
        walkable[k] = f & 1 ? 1 : 0;
        buildable[k] = f & 2 ? 1 : 0;
        counts.classes[c] = (counts.classes[c] || 0) + 1;
        counts.levels[lv] = (counts.levels[lv] || 0) + 1;
        if (c === 0) counts.water++;
        if (c === 1) counts.swamp++;
        if (steep) counts.cliff++;
        if (walkable[k]) counts.walkable++;
        if (buildable[k]) counts.buildable++;
      }
    }
    const raw = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      raw[i] = Math.round(height[i] * 255);
      raw[n + i] = level[i];
      raw[2 * n + i] = classes[i];
    }
    return {
      height: height, moisture: moisture, slope: slope,
      level: level, classes: classes, flags: flags,
      walkable: walkable, buildable: buildable,
      counts: counts, hash: hashBytes(raw),
      seed: seed, size: HEIGHT, waterLevel: WATER_LEVEL
    };
  }

  let world = buildWorld(state.seed, state.doy);
  let map = world.map;
  let detail = world.detail;
  let height = world.height;
  let fields = world.fields;
  const heightAt = (x, y) => {
    const i = Math.max(0, Math.min(HEIGHT - 1, Math.floor(x * 2)));
    const j = Math.max(0, Math.min(HEIGHT - 1, Math.floor(y * 2)));
    const k = j * HEIGHT + i;
    return {
      height: height.height[k], level: height.level[k],
      class: height.classes[k], moisture: height.moisture[k],
      slope: height.slope[k],
      walkable: !!(height.flags[k] & 1),
      buildable: !!(height.flags[k] & 2)
    };
  };
  let wear = map.wear.slice();
  let wearDirty = true;
  let simTime = 0;
  let last = performance.now();

  const agentDefs = [
    { path: [[3, 30.5], [61, 30.5]], speed: 1.15, phase: 0.12 },
    { path: [[36.5, 3], [36.5, 61]], speed: 0.95, phase: 0.55 },
    { path: [[12, 48], [36, 31], [54, 14], [54, 49]], speed: 1.05, phase: 0.33 },
    { path: [[18, 14], [28, 24], [40, 22], [47, 35], [40, 44]], speed: 1.0, phase: 0.18 }
  ];
  const agents = agentDefs.map((d) => {
    const segs = [];
    let total = 0;
    for (let i = 0; i < d.path.length - 1; i++) {
      const a = d.path[i], b = d.path[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segs.push({ a, b, len, start: total });
      total += len;
    }
    return { def: d, segs, total, pos: null, tile: null };
  });

  function prewarmAgents(seconds) {
    for (let t = 0; t < seconds; t += 0.1) {
      simTime = t;
      stepAgents(0.1);
    }
    simTime = 0;
    for (const a of agents) { a.pos = null; a.tile = null; }
    wearDirty = true;
  }

  function agentPosition(agent, time) {
    const d = agent.def;
    let dist = (time * d.speed + d.phase * agent.total) % agent.total;
    for (const s of agent.segs) {
      if (dist <= s.len) {
        const t = s.len ? dist / s.len : 0;
        return [s.a[0] + (s.b[0] - s.a[0]) * t,
          s.a[1] + (s.b[1] - s.a[1]) * t];
      }
      dist -= s.len;
    }
    return agent.def.path[0];
  }

  function stampWearAt(x, y, amount) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= MAP || y >= MAP) return false;
    const i = y * MAP + x;
    if (wear[i] >= 255) return false;
    wear[i] = Math.min(255, wear[i] + amount);
    wearDirty = true;
    return true;
  }

  function stepAgents(dt) {
    let changed = false;
    for (const a of agents) {
      const pos = agentPosition(a, simTime);
      const tx = Math.floor(pos[0]), ty = Math.floor(pos[1]);
      if (!a.tile || a.tile[0] !== tx || a.tile[1] !== ty) {
        a.tile = [tx, ty];
        if (stampWearAt(tx, ty, 30)) changed = true;
      }
      a.pos = pos;
    }
    return changed;
  }

  prewarmAgents(180);

  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    premultipliedAlpha: false, preserveDrawingBuffer: true
  });
  if (!gl) {
    $('selftest').className = 'bad';
    $('selftest').textContent = 'WebGL2 nicht verfuegbar.';
    return;
  }

  const vs = `#version 300 es
  in vec2 aPos;
  void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const fs = `#version 300 es
  precision highp float;
  uniform vec2 uRes;
  uniform vec2 uCam;
  uniform float uZoom;
  uniform float uTime;
  uniform float uWinter;
  uniform float uSeed;
  uniform float uWearOn;
  uniform float uIdsDebug;
  uniform float uReliefOn;
  uniform float uHeightDebug;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform float uSunI;
  uniform float uMoonI;
  uniform float uAmbient;
  uniform vec3 uTint;
  uniform float uExposure;
  uniform float uTwi;
  uniform sampler2D uIds;
  uniform sampler2D uWear;
  uniform sampler2D uHeight;
  uniform sampler2D uField;
  out vec4 outColor;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float idAt(vec2 c) {
    vec2 uv = (c + 1.5) / 130.0;
    return floor(texture(uIds, uv).r * 255.0 + 0.5);
  }
  float fieldAt(vec2 c) {
    vec2 uv = (c + 1.5) / 130.0;
    return floor(texture(uField, uv).r * 255.0 + 0.5);
  }
  float wearAt(vec2 w) {
    return texture(uWear, (w + 0.5) / 64.0).r;
  }
  vec3 dbgColor(float id) {
    if (id < 1.5) return vec3(0.22, 0.70, 0.28);
    if (id < 2.5) return vec3(0.62, 0.45, 0.24);
    if (id < 3.5) return vec3(0.62, 0.62, 0.66);
    if (id < 4.5) return vec3(0.16, 0.38, 0.76);
    if (id < 5.5) return vec3(0.12, 0.34, 0.16);
    if (id < 6.5) return vec3(0.82, 0.72, 0.45);
    if (id < 7.5) return vec3(0.42, 0.29, 0.16);
    if (id < 8.5) return vec3(0.69, 0.53, 0.31);
    if (id < 9.5) return vec3(0.31, 0.60, 0.23);
    if (id < 10.5) return vec3(0.85, 0.71, 0.26);
    if (id < 11.5) return vec3(0.80, 0.73, 0.54);
    if (id < 12.5) return vec3(0.47, 0.72, 0.35);
    return vec3(0.37, 0.60, 0.42);
  }
  vec2 fieldAxis(float dir) {
    if (dir < 0.5) return vec2(1.0, 0.0);
    if (dir < 1.5) return vec2(0.7071, 0.7071);
    if (dir < 2.5) return vec2(0.0, 1.0);
    return vec2(0.7071, -0.7071);
  }
  vec3 fieldColor(float id, vec2 w, float info, float grain, float broad) {
    float crop = mod(info, 4.0);
    float dir = floor(info / 4.0 + 0.5);
    vec2 along = fieldAxis(dir);
    vec2 across = vec2(-along.y, along.x);
    float phase = hash21(vec2(crop * 7.0 + 3.0, dir * 5.0 + 11.0));
    float rp = fract(dot(w, across) * 2.0 + phase * 0.37);
    float row = 1.0 - smoothstep(0.10, 0.24, abs(rp - 0.5));
    float gap = 1.0 - row;
    float clump = vnoise(w * 0.9 + crop * 5.0);
    vec3 soil = mix(vec3(0.27, 0.18, 0.11), vec3(0.54, 0.39, 0.23),
      0.30 + 0.55 * grain + 0.15 * broad);
    if (id < 7.5) {
      vec3 col = mix(soil * 0.58, soil * 1.08, row);
      return mix(col, soil * 0.55, gap * 0.20);
    }
    if (id < 8.5) {
      vec3 col = mix(soil * 0.66, soil * 1.00, row);
      float seedy = smoothstep(0.72, 0.97,
        hash21(floor(w * 24.0) + crop * 9.0));
      col = mix(col, vec3(0.32, 0.50, 0.19), seedy * row * 0.85);
      return mix(col, soil * 0.58, gap * 0.28);
    }
    if (id < 9.5) {
      vec3 g0 = mix(vec3(0.17, 0.34, 0.12), vec3(0.25, 0.45, 0.15),
        crop / 3.0);
      vec3 g1 = mix(vec3(0.44, 0.66, 0.22), vec3(0.57, 0.72, 0.26),
        crop / 3.0);
      vec3 col = mix(g0, g1, clamp(clump * 0.60 + grain * 0.40, 0.0, 1.0));
      col = mix(col, vec3(0.23, 0.18, 0.11), gap * 0.50);
      return mix(col, vec3(0.62, 0.82, 0.30), row * 0.36);
    }
    if (id < 10.5) {
      vec3 gold = vec3(0.78, 0.61, 0.22);
      if (crop > 0.5) gold = vec3(0.80, 0.73, 0.38);
      if (crop > 1.5) gold = vec3(0.66, 0.50, 0.24);
      if (crop > 2.5) gold = vec3(0.61, 0.66, 0.25);
      vec3 col = mix(gold * 0.55, gold * 1.28, row);
      return mix(col, vec3(0.40, 0.30, 0.15), gap * 0.25);
    }
    if (id < 11.5) {
      vec3 col = mix(vec3(0.55, 0.46, 0.27), vec3(0.75, 0.65, 0.41),
        clamp(grain * 0.6 + broad * 0.4, 0.0, 1.0));
      col = mix(col * 0.70, col * 1.05, row);
      col = mix(col, vec3(0.43, 0.34, 0.21), gap * 0.22);
      float cut = smoothstep(0.80, 0.97,
        hash21(floor(w * 30.0) + crop * 5.0));
      return mix(col, vec3(0.88, 0.80, 0.57), cut * row * 0.55);
    }
    if (id < 12.5) {
      vec3 col = mix(vec3(0.27, 0.47, 0.18), vec3(0.50, 0.70, 0.30), broad);
      float fl = smoothstep(0.90, 0.99, hash21(floor(w * 18.0) + uSeed));
      col = mix(col, vec3(0.91, 0.84, 0.38), fl * 0.45);
      return mix(col, vec3(0.20, 0.35, 0.12), (1.0 - grain) * 0.16);
    }
    vec3 col = mix(vec3(0.23, 0.41, 0.15), vec3(0.44, 0.60, 0.24), broad);
    float bite = vnoise(w * 1.8 + uSeed * 2.0);
    col = mix(col, vec3(0.34, 0.44, 0.19),
      smoothstep(0.55, 0.80, bite) * 0.26);
    return col * (0.92 + 0.12 * grain);
  }
  vec3 matColor(float id, vec2 w, float grain, float broad) {
    float lv = floor(clamp(grain * 0.35 + broad * 0.65, 0.0, 1.0) * 5.0) / 5.0;
    if (id < 1.5) {
      return mix(vec3(0.20, 0.36, 0.15), vec3(0.46, 0.66, 0.29), lv);
    }
    if (id < 2.5) {
      return mix(vec3(0.32, 0.23, 0.14), vec3(0.63, 0.47, 0.28), lv);
    }
    if (id < 3.5) {
      float blk = hash21(floor(w * 3.0) + uSeed * 0.37);
      float sl = floor((lv * 0.7 + blk * 0.3) * 5.0) / 5.0;
      return mix(vec3(0.35, 0.36, 0.38), vec3(0.67, 0.68, 0.70), sl);
    }
    if (id < 4.5) {
      float wave = vnoise(w * 1.15 + vec2(uTime * 0.18, -uTime * 0.11));
      float wl = floor(wave * 4.0) / 4.0;
      return mix(vec3(0.12, 0.27, 0.49), vec3(0.25, 0.47, 0.72), wl);
    }
    if (id < 5.5) {
      return mix(vec3(0.13, 0.25, 0.12), vec3(0.30, 0.45, 0.20), lv);
    }
    return mix(vec3(0.52, 0.45, 0.30), vec3(0.78, 0.68, 0.45), lv);
  }
  void main() {
    vec2 screen = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 d = screen - uRes * 0.5;
    float sx = d.x / (16.0 * uZoom);
    float sy = d.y / (8.0 * uZoom);
    vec2 rel = vec2((sx - sy) * 0.5, (-sx - sy) * 0.5);
    vec2 world = uCam + rel;
    if (world.x < -0.5 || world.y < -0.5 ||
        world.x > 63.5 || world.y > 63.5) {
      outColor = vec4(0.035, 0.045, 0.06, 1.0);
      return;
    }
    vec2 warp = (vec2(vnoise(world * 0.85 + uSeed * 1.7),
      vnoise(world * 0.85 + 19.1 - uSeed * 1.3)) - 0.5) * 0.14;
    warp += (vec2(vnoise(world * 0.22 + 4.3),
      vnoise(world * 0.22 + 31.7)) - 0.5) * 0.22;
    vec2 wp = world + warp;
    vec2 hcell = wp * 2.0;
    ivec2 hbase = clamp(ivec2(floor(hcell)) + ivec2(1),
      ivec2(1), ivec2(128));
    vec4 hsample = texelFetch(uHeight, hbase, 0);
    float hC = hsample.r;
    float hMoist = hsample.g;
    float hLevel = floor(hsample.b * 4.0 + 0.5);
    float hFlags = floor(hsample.a * 255.0 + 0.5);
    bool hWater = mod(floor(hFlags / 4.0), 2.0) > 0.5;
    bool hSwamp = mod(floor(hFlags / 8.0), 2.0) > 0.5;
    vec2 dp = wp * 2.0;
    vec2 base = floor(dp);
    vec2 f = fract(dp);
    float w00 = (1.0 - f.x) * (1.0 - f.y);
    float w10 = f.x * (1.0 - f.y);
    float w01 = (1.0 - f.x) * f.y;
    float w11 = f.x * f.y;
    float i00 = idAt(base);
    float i10 = idAt(base + vec2(1.0, 0.0));
    float i01 = idAt(base + vec2(0.0, 1.0));
    float i11 = idAt(base + vec2(1.0, 1.0));
    float id = i00, mw = w00, sw = max(max(w10, w01), w11);
    if (w10 > mw) { id = i10; sw = max(max(mw, w01), w11); mw = w10; }
    if (w01 > mw) { id = i01; sw = max(max(w00, w10), w11); mw = w01; }
    if (w11 > mw) { id = i11; sw = max(max(w00, w10), w01); mw = w11; }

    float grain = hash21(floor(world * 16.0) + vec2(uSeed * 7.0, uSeed * 3.0));
    float broad = vnoise(world * 0.55 + uSeed * 2.1);
    vec3 color = id > 6.5 ?
      fieldColor(id, world, fieldAt(base), grain, broad) :
      matColor(id, world, grain, broad);
    float edge = 1.0 - smoothstep(0.0, 0.10, mw - sw);
    color *= 1.0 - 0.10 * edge;

    vec3 nrm = vec3(0.0, 0.0, 1.0);
    float dx = 0.0, dy = 0.0;
    if (uReliefOn > 0.5) {
      float hL = texelFetch(uHeight, hbase + ivec2(-1, 0), 0).r;
      float hR = texelFetch(uHeight, hbase + ivec2(1, 0), 0).r;
      float hU = texelFetch(uHeight, hbase + ivec2(0, -1), 0).r;
      float hD = texelFetch(uHeight, hbase + ivec2(0, 1), 0).r;
      dx = (hR - hL) * 9.0;
      dy = (hD - hU) * 9.0;
      nrm = normalize(vec3(-dx, -dy, 1.0));
    }
    float diff = max(dot(nrm, uSunDir), 0.0);
    float diffM = max(dot(nrm, uMoonDir), 0.0);
    vec3 lightMul = uTint * (uAmbient + diff * uSunI + diffM * uMoonI) *
      uExposure;

    if (uReliefOn > 0.5) {
      float steep = clamp(length(vec2(dx, dy)) * 2.0, 0.0, 1.0);
      steep = max(steep, smoothstep(3.4, 4.0, hLevel) * 0.40);
      vec3 rockCol = mix(vec3(0.26, 0.24, 0.22), vec3(0.50, 0.48, 0.44),
        clamp(diff, 0.0, 1.0));
      color = mix(color, rockCol * (0.65 + 0.35 * diff), steep * 0.80);
      float rim = steep * smoothstep(0.68, 1.0, diff) * (0.35 + uSunI) *
        uTwi;
      color += vec3(0.14, 0.12, 0.10) * rim;
      float natural = (id < 1.5 || id > 3.5) ? 1.0 : 0.0;
      if (hWater) {
        if (natural > 0.5) {
          float wave = vnoise(world * 1.15 + vec2(uTime * 0.18, -uTime * 0.11));
          float wl = floor(wave * 4.0) / 4.0;
          color = mix(vec3(0.10, 0.24, 0.45),
            vec3(0.22, 0.44, 0.70), wl);
        }
      } else if (hSwamp) {
        if (id < 1.5 || id > 4.5) {
          color = mix(color, vec3(0.16, 0.24, 0.14), 0.22 + 0.25 * hMoist);
        }
      }
      float cl = 0.0;
      cl = max(cl, 1.0 - smoothstep(0.0, 0.010, abs(hC - 0.28)));
      cl = max(cl, 1.0 - smoothstep(0.0, 0.010, abs(hC - 0.42)));
      cl = max(cl, 1.0 - smoothstep(0.0, 0.010, abs(hC - 0.58)));
      cl = max(cl, 1.0 - smoothstep(0.0, 0.010, abs(hC - 0.74)));
      color *= 1.0 - 0.12 * cl;
    }

    float wear = wearAt(world) * uWearOn;
    if (id > 3.5 && id < 4.5) wear = 0.0;
    color = mix(color, vec3(0.42, 0.33, 0.21), clamp(wear * 0.55, 0.0, 1.0));
    float suit = (id > 3.5 && id < 4.5) ? 0.0 :
      (id > 5.5 && id < 6.5 ? 0.55 : 1.0);
    float sn = vnoise(world * 0.62 + uSeed * 3.1);
    float drift = vnoise(world * 0.16 + 9.0);
    float snowAlt = mix(1.0, 0.6 + 0.4 * clamp(hLevel / 4.0, 0.0, 1.0),
      uReliefOn);
    float cov = uWinter * suit * (1.0 - wear * 0.90) * snowAlt;
    cov = clamp(cov, 0.0, 1.0);
    vec3 snowCol = vec3(0.91, 0.94, 0.99);
    snowCol += (sn - 0.5) * 0.028;
    snowCol += (drift - 0.5) * 0.018;
    snowCol += (hash21(floor(world * 16.0)) - 0.5) * 0.012;
    vec3 tramp = mix(vec3(0.61, 0.64, 0.71), vec3(0.47, 0.43, 0.37), 0.35);
    snowCol = mix(snowCol, tramp, clamp(wear * 0.82, 0.0, 1.0));
    color = mix(color, snowCol, cov);
    color *= lightMul;
    if (uHeightDebug > 0.5) {
      vec3 hcol;
      if (hLevel < 0.5) hcol = vec3(0.10, 0.24, 0.55);
      else if (hLevel < 1.5) hcol = vec3(0.22, 0.52, 0.46);
      else if (hLevel < 2.5) hcol = vec3(0.42, 0.64, 0.32);
      else if (hLevel < 3.5) hcol = vec3(0.64, 0.56, 0.30);
      else hcol = vec3(0.84, 0.84, 0.88);
      hcol *= 0.70 + 0.30 * hC;
      float hcl = 0.0;
      hcl = max(hcl, 1.0 - smoothstep(0.0, 0.008, abs(hC - 0.28)));
      hcl = max(hcl, 1.0 - smoothstep(0.0, 0.008, abs(hC - 0.42)));
      hcl = max(hcl, 1.0 - smoothstep(0.0, 0.008, abs(hC - 0.58)));
      hcl = max(hcl, 1.0 - smoothstep(0.0, 0.008, abs(hC - 0.74)));
      hcol *= 1.0 - 0.22 * hcl;
      color = hcol;
    }
    if (uIdsDebug > 0.5) color = dbgColor(id);
    outColor = vec4(floor(color * 28.0 + 0.5) / 28.0, 1.0);
  }`;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      throw new Error('Shader: ' + log);
    }
    return sh;
  }

  let program;
  try {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('Link: ' + gl.getProgramInfoLog(p));
    }
    program = p;
  } catch (err) {
    $('selftest').className = 'bad';
    $('selftest').textContent = String(err);
    return;
  }

  gl.useProgram(program);
  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uni = {};
  for (const name of ['uRes', 'uCam', 'uZoom', 'uTime', 'uWinter',
    'uSeed', 'uWearOn', 'uIdsDebug', 'uReliefOn', 'uHeightDebug',
    'uSunDir', 'uMoonDir', 'uSunI', 'uMoonI', 'uAmbient', 'uTint',
    'uExposure', 'uTwi', 'uIds', 'uWear', 'uHeight', 'uField']) {
    uni[name] = gl.getUniformLocation(program, name);
  }

  function makeTex(data, w, h, internal, format) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format,
      gl.UNSIGNED_BYTE, data);
    return t;
  }

  function idTexData() {
    const out = new Uint8Array(TEX * TEX);
    for (let y = -1; y <= DETAIL; y++) {
      for (let x = -1; x <= DETAIL; x++) {
        const cx = Math.max(0, Math.min(DETAIL - 1, x));
        const cy = Math.max(0, Math.min(DETAIL - 1, y));
        out[(y + 1) * TEX + (x + 1)] = detail.ids[cy * DETAIL + cx];
      }
    }
    return out;
  }

  function fieldTexData() {
    const out = new Uint8Array(TEX * TEX);
    for (let y = -1; y <= DETAIL; y++) {
      for (let x = -1; x <= DETAIL; x++) {
        const cx = Math.max(0, Math.min(DETAIL - 1, x));
        const cy = Math.max(0, Math.min(DETAIL - 1, y));
        out[(y + 1) * TEX + (x + 1)] = fields.info[cy * DETAIL + cx];
      }
    }
    return out;
  }

  function heightTexData() {
    const out = new Uint8Array(HTEX * HTEX * 4);
    for (let y = -1; y <= HEIGHT; y++) {
      for (let x = -1; x <= HEIGHT; x++) {
        const cx = Math.max(0, Math.min(HEIGHT - 1, x));
        const cy = Math.max(0, Math.min(HEIGHT - 1, y));
        const si = cy * HEIGHT + cx;
        const di = ((y + 1) * HTEX + (x + 1)) * 4;
        out[di] = Math.round(height.height[si] * 255);
        out[di + 1] = Math.round(height.moisture[si] * 255);
        out[di + 2] = Math.round(height.level[si] / 4 * 255);
        out[di + 3] = height.flags[si];
      }
    }
    return out;
  }

  const idTexture = makeTex(idTexData(), TEX, TEX, gl.R8, gl.RED);
  const fieldTexture = makeTex(fieldTexData(), TEX, TEX, gl.R8, gl.RED);
  const wearTexture = makeTex(wear, MAP, MAP, gl.R8, gl.RED);
  const heightTexture = makeTex(heightTexData(), HTEX, HTEX,
    gl.RGBA8, gl.RGBA);

  function uploadHeight() {
    gl.bindTexture(gl.TEXTURE_2D, heightTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HTEX, HTEX, gl.RGBA,
      gl.UNSIGNED_BYTE, heightTexData());
  }

  function uploadWear() {
    gl.bindTexture(gl.TEXTURE_2D, wearTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAP, MAP, gl.RED,
      gl.UNSIGNED_BYTE, wear);
    wearDirty = false;
  }

  function uploadIds() {
    gl.bindTexture(gl.TEXTURE_2D, idTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX, TEX, gl.RED,
      gl.UNSIGNED_BYTE, idTexData());
  }

  function uploadField() {
    gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX, TEX, gl.RED,
      gl.UNSIGNED_BYTE, fieldTexData());
  }

  function resize() {
    const w = canvas.clientWidth || 1280;
    const h = canvas.clientHeight || 800;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      overlay.width = w;
      overlay.height = h;
    }
  }

  function toScreen(x, y) {
    const w = canvas.width, h = canvas.height;
    const xr = x - state.cx, yr = y - state.cy;
    return [w * 0.5 + (xr - yr) * 16 * state.zoom,
      h * 0.5 - (xr + yr) * 8 * state.zoom];
  }

  let frameMs = 0, frameCount = 0, lastHud = -1000;
  function render(now) {
    resize();
    if (state.walking) {
      const dt = Math.min(0.05, (now - last) / 1000);
      simTime += dt;
      if (stepAgents(dt)) wearDirty = true;
    }
    last = now;
    if (wearDirty) uploadWear();

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.uniform2f(uni.uRes, canvas.width, canvas.height);
    gl.uniform2f(uni.uCam, state.cx, state.cy);
    gl.uniform1f(uni.uZoom, state.zoom);
    gl.uniform1f(uni.uTime, state.still ? 0 : simTime);
    gl.uniform1f(uni.uWinter, state.winter);
    gl.uniform1f(uni.uSeed, state.seed);
    gl.uniform1f(uni.uWearOn, state.wear ? 1 : 0);
    gl.uniform1f(uni.uIdsDebug, state.ids ? 1 : 0);
    gl.uniform1f(uni.uReliefOn, state.relief ? 1 : 0);
    gl.uniform1f(uni.uHeightDebug, state.heightDebug ? 1 : 0);
    const sun = sunFor(state.time, state.doy);
    const light = lightFor(sun);
    const exposure = 0.72 + 1.25 * (1 - sun.twi);
    gl.uniform3f(uni.uSunDir, light.sunDir[0], light.sunDir[1],
      light.sunDir[2]);
    gl.uniform3f(uni.uMoonDir, light.moonDir[0], light.moonDir[1],
      light.moonDir[2]);
    gl.uniform1f(uni.uSunI, light.sunI);
    gl.uniform1f(uni.uMoonI, light.moonI);
    gl.uniform1f(uni.uAmbient, light.ambient);
    gl.uniform3f(uni.uTint, light.tint[0], light.tint[1], light.tint[2]);
    gl.uniform1f(uni.uExposure, exposure);
    gl.uniform1f(uni.uTwi, sun.twi);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, idTexture);
    gl.uniform1i(uni.uIds, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, wearTexture);
    gl.uniform1i(uni.uWear, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, heightTexture);
    gl.uniform1i(uni.uHeight, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
    gl.uniform1i(uni.uField, 3);
    const t0 = performance.now();
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    frameMs = frameMs * 0.9 + (performance.now() - t0) * 0.1;
    frameCount++;

    octx.clearRect(0, 0, overlay.width, overlay.height);
    if (!state.ids && !state.still) {
      for (const a of agents) {
        if (!a.pos) continue;
        const s = toScreen(a.pos[0], a.pos[1]);
        octx.fillStyle = 'rgba(245,190,110,.85)';
        octx.beginPath();
        octx.arc(s[0], s[1], 2.5, 0, Math.PI * 2);
        octx.fill();
      }
    }

    if (now - lastHud > 250) {
      lastHud = now;
      const wc = wear.reduce((n, v) => n + (v > 80 ? 1 : 0), 0);
      const fc = {};
      for (const fid of FIELD_IDS) fc[fid] = detail.counts[fid] || 0;
      const cropSet = [...new Set(fields.crops)].sort()
        .map((c) => CROP_NAMES[c]).join('/');
      $('hud').textContent =
        'map        ' + MAP + '×' + MAP + '  ·  1 Tile = 1 m\n' +
        'seed       ' + state.seed + '   hash ' + detail.hash + '\n' +
        'height     128×128  hash ' + height.hash +
        '  Wasser ' + height.counts.water +
        '  Klippen ' + height.counts.cliff + '\n' +
        'sonne      ' + state.time.toFixed(2) + ' h · Tag ' + state.doy +
        ' · ' + (sun.twi > 0.9 ? 'Tag' :
          (sun.twi < 0.1 ? 'Nacht' : 'Dämmerung')) +
        ' · elev ' + (sun.elev * 180 / Math.PI).toFixed(1) + '°\n' +
        'feld       Pflug ' + fc[7] + ' · Best ' + fc[8] +
        ' · Wachs ' + fc[9] + ' · Reif ' + fc[10] +
        ' · Stoppel ' + fc[11] + '\n' +
        'wiese/weide ' + fc[12] + '/' + fc[13] +
        '  ·  Parzellen ' + fields.parcels.length +
        '  ·  Früchte ' + cropSet + '\n' +
        'render     ' + frameMs.toFixed(2) + ' ms  ·  ' +
        (1000 / Math.max(1, frameMs)).toFixed(0) + ' fps\n' +
        'wear       ' + wc + ' Kacheln über Schwelle\n' +
        'agents     ' + agents.length + '  ·  t ' + simTime.toFixed(1) + ' s';
      $('legend').textContent =
        'Gras · Erde/Weg · Stein\nWasser · Waldboden · Sand\n' +
        'Acker 7-11 · Wiese 12 · Weide 13\n' +
        'Relief flach · Höhe 128×128\nSchnee: rechts oben ziehen';
    }
    if (!state.still) requestAnimationFrame(render);
    else if (!render.done) { render.done = true; }
  }

  function seasonIndexForDoy(doy) {
    if (doy < 130) return 0;
    if (doy < 200) return 1;
    if (doy < 290) return 2;
    return 3;
  }

  function rebuildWorld(keepWear) {
    const keep = keepWear && world && world.map.seed === state.seed;
    const oldWear = keep ? wear : null;
    world = buildWorld(state.seed, state.doy);
    map = world.map;
    detail = world.detail;
    height = world.height;
    fields = world.fields;
    wear = oldWear && oldWear.length === MAP * MAP ?
      new Uint8Array(oldWear) : map.wear.slice();
    uploadIds();
    uploadField();
    uploadHeight();
    uploadWear();
  }

  function applySeason() {
    const idx = Math.max(0, Math.min(3, parseInt($('season').value, 10) || 0));
    state.season = idx;
    state.doy = SEASONS[idx].doy;
    state.winter = SEASONS[idx].winter;
    $('doy').value = String(state.doy);
    $('winter').value = String(Math.round(state.winter * 100));
    $('seasonVal').textContent = SEASONS[idx].name;
    applyParams();
    applySun();
  }

  function applyParams() {
    state.winter = Math.max(0, Math.min(1,
      parseInt($('winter').value, 10) / 100));
    state.zoom = parseInt($('zoom').value, 10) / 10;
    state.seed = parseInt($('seed').value, 10) || 7;
    $('winterVal').textContent = Math.round(state.winter * 100) + ' %';
    $('zoomVal').textContent = state.zoom.toFixed(1) + '×';
  }

  function applySun() {
    $('sunTime').value = String(Math.round(state.time * 10));
    $('doy').value = String(state.doy);
    $('timeVal').textContent = state.time.toFixed(2) + ' h';
    $('doyVal').textContent = 'Tag ' + state.doy;
  }

  $('winter').value = String(Math.round(state.winter * 100));
  $('zoom').value = String(Math.round(state.zoom * 10));
  $('seed').value = String(state.seed);
  state.season = state.season >= 0 ? state.season : seasonIndexForDoy(state.doy);
  $('season').value = String(state.season);
  $('seasonVal').textContent = SEASONS[state.season].name;
  applyParams();
  applySun();
  $('winter').addEventListener('input', () => { applyParams(); });
  $('zoom').addEventListener('input', () => { applyParams(); });
  $('season').addEventListener('input', () => {
    applySeason();
    rebuildWorld(true);
    if (state.still) render(performance.now());
  });
  $('seed').addEventListener('change', () => { applyParams(); });
  $('sunTime').addEventListener('input', () => {
    state.time = parseInt($('sunTime').value, 10) / 10;
    applySun();
    if (state.still) render(performance.now());
  });
  $('doy').addEventListener('input', () => {
    state.doy = parseInt($('doy').value, 10) || 172;
    const sidx = seasonIndexForDoy(state.doy);
    $('season').value = String(sidx);
    $('seasonVal').textContent = SEASONS[sidx].name;
    applySun();
    rebuildWorld(true);
    if (state.still) render(performance.now());
  });
  $('rebuild').addEventListener('click', () => {
    rebuildWorld();
    if (state.still) render(performance.now());
  });
  $('wearBtn').addEventListener('click', () => {
    state.wear = !state.wear;
    $('wearBtn').textContent = state.wear ? 'Wear an' : 'Wear aus';
  });
  $('walkBtn').addEventListener('click', () => {
    state.walking = !state.walking;
    $('walkBtn').textContent = state.walking ? 'Laufen an' : 'Laufen aus';
    last = performance.now();
    if (!state.still) requestAnimationFrame(render);
  });
  $('idsBtn').addEventListener('click', () => {
    state.ids = !state.ids;
    $('idsBtn').textContent = state.ids ? 'Feld-IDs an' : 'Feld-IDs';
  });
  $('reliefBtn').textContent = state.relief ? 'Relief an' : 'Relief aus';
  $('reliefBtn').addEventListener('click', () => {
    state.relief = !state.relief;
    $('reliefBtn').textContent = state.relief ? 'Relief an' : 'Relief aus';
    if (state.still) render(performance.now());
  });
  $('heightBtn').textContent = state.heightDebug ? 'Height-Debug an' :
    'Height-Debug';
  $('heightBtn').addEventListener('click', () => {
    state.heightDebug = !state.heightDebug;
    $('heightBtn').textContent = state.heightDebug ? 'Height-Debug an' :
      'Height-Debug';
    if (state.still) render(performance.now());
  });
  $('stillBtn').addEventListener('click', () => {
    state.still = !state.still;
    if (!state.still) requestAnimationFrame(render);
    else render(performance.now());
  });
  $('saveWear').addEventListener('click', () => {
    localStorage.setItem('v4-terrain-wear', JSON.stringify({
      seed: state.seed, wear: Array.from(wear)
    }));
    $('hud').textContent = 'Wear im localStorage gespeichert.';
  });
  $('loadWear').addEventListener('click', () => {
    try {
      const raw = JSON.parse(localStorage.getItem('v4-terrain-wear') || 'null');
      if (!raw || !raw.wear || raw.wear.length !== MAP * MAP) throw new Error();
      wear = Uint8Array.from(raw.wear);
      wearDirty = true;
      $('hud').textContent = 'Wear geladen.';
    } catch (e) {
      $('hud').textContent = 'Kein gespeicherter Wear-Stand.';
    }
  });
  $('shotBtn').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = 'terrain_' + state.seed + '.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  });

  function check(list, name, ok, detail) {
    list.push({ name: name, ok: !!ok, detail: detail });
  }

  function selftest() {
    const out = [];
    check(out, 'WebGL2 vorhanden', !!gl, gl && gl.getParameter(gl.VERSION));
    check(out, 'Programm gelinkt', !!program, null);
    check(out, 'ID-Textur 130x130', idTexture && TEX === 130, TEX);
    check(out, 'Wear-Textur 64x64', wearTexture && MAP === 64, MAP);
    check(out, 'Materialien vorhanden',
      Object.keys(detail.counts).length >= 4, detail.counts);
    const baseWear = wear.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
    check(out, 'Basis-Wear vorhanden', baseWear > 50, baseWear);
    const a = buildBaseMap(state.seed), b = buildBaseMap(state.seed);
    const da = buildBaseDetail(state.seed), db = buildBaseDetail(state.seed);
    check(out, 'Map deterministisch',
      hashBytes(da.ids) === hashBytes(db.ids) &&
      hashBytes(a.wear) === hashBytes(b.wear),
      [hashBytes(da.ids), hashBytes(a.wear)]);
    const probe = new Uint8Array(a.wear);
    const before = probe[30 * MAP + 3];
    const clone = { wear: probe };
    const old = wear;
    wear = probe;
    stampWearAt(3, 30, 20);
    const after = probe[30 * MAP + 3];
    wear = old;
    check(out, 'Wear-Stempel wirkt', after > before, [before, after]);
    check(out, 'Height-Textur 130x130', heightTexture && HTEX === 130, HTEX);
    const ha = buildHeight(state.seed), hb = buildHeight(state.seed);
    check(out, 'Height deterministisch', ha.hash === hb.hash, ha.hash);
    check(out, 'Height Level 0-4',
      ha.counts.levels.every((v) => v > 0), ha.counts.levels);
    check(out, 'Height Wasser', ha.counts.water > 20, ha.counts.water);
    check(out, 'Height Klippen', ha.counts.cliff > 5, ha.counts.cliff);
    check(out, 'Height begehbar/baubar',
      ha.counts.walkable > 100 && ha.counts.buildable > 100,
      [ha.counts.walkable, ha.counts.buildable]);
    const fw = buildWorld(state.seed, state.doy);
    const fw2 = buildWorld(state.seed, state.doy);
    check(out, 'Feld-Map deterministisch',
      fw.map.hash === fw2.map.hash && fw.detail.hash === fw2.detail.hash,
      [fw.map.hash, fw.detail.hash]);
    const parcels = fw.fields.parcels;
    const fieldParcels = parcels.filter((p) => p.type === 'field');
    const crops = [...new Set(fieldParcels.map((p) => p.crop))].sort();
    check(out, 'Feldparzellen gross',
      parcels.length >= 5 && parcels.every((p) => p.w * p.h >= 64),
      [parcels.length, parcels.map((p) => p.w + 'x' + p.h)]);
    check(out, 'Feld-Fruchtvarianten', crops.length >= 3, crops);
    check(out, 'Feld-Typen',
      parcels.filter((p) => p.type === 'meadow').length > 0 &&
      parcels.filter((p) => p.type === 'pasture').length > 0,
      parcels.map((p) => p.type + ':' + p.stage));
    const stageIds = new Set();
    for (const d of [95, 172, 225, 335]) {
      const w = buildWorld(state.seed, d);
      for (const p of w.fields.parcels) {
        if (p.type === 'field') stageIds.add(p.stage);
      }
    }
    check(out, 'Feld-Reifegrade',
      [7, 8, 9, 10, 11].every((id) => stageIds.has(id)),
      [...stageIds].sort());
    let fieldCells = 0, overlap = 0;
    for (let y = 0; y < MAP; y++) {
      for (let x = 0; x < MAP; x++) {
        if (fw.map.ids[y * MAP + x] < 7) continue;
        fieldCells++;
        const hk = Math.min(HEIGHT - 1, y * 2 + 1) * HEIGHT +
          Math.min(HEIGHT - 1, x * 2 + 1);
        if (fw.height.level[hk] === 0 || fw.height.classes[hk] === 4) {
          overlap++;
        }
      }
    }
    check(out, 'Felder nicht auf Wasser/Stein',
      fieldCells > 100 && overlap === 0, [fieldCells, overlap]);
    check(out, 'Wiese/Weide vorhanden',
      (fw.detail.counts[12] || 0) > 0 && (fw.detail.counts[13] || 0) > 0,
      [fw.detail.counts[12] || 0, fw.detail.counts[13] || 0]);
    check(out, 'Sonnen-Uniforms gesetzt',
      !!uni.uSunDir && !!uni.uMoonDir && !!uni.uTint && !!uni.uTwi, null);
    const sNoon = sunFor(12, 172), sNight = sunFor(0, 172);
    const sMorn = sunFor(6, 172), sEve = sunFor(18, 172);
    const lNoon = lightFor(sNoon), lNight = lightFor(sNight);
    const flatLight = (L) => L.ambient +
      Math.max(0, L.sunDir[2]) * L.sunI +
      Math.max(0, L.moonDir[2]) * L.moonI;
    const dMorn = sMorn.dir[0] * 0.8 + sMorn.dir[2] * 0.6;
    const dEve = sEve.dir[0] * 0.8 + sEve.dir[2] * 0.6;
    check(out, 'Sonnenstand kippt Relief', dMorn > dEve + 0.5,
      [+dMorn.toFixed(2), +dEve.toFixed(2)]);
    check(out, 'Tag/Nacht unterscheidbar',
      sNoon.elev > 0.5 && sNight.elev < -0.05 &&
      sNight.moon.intensity > 0.1 && sNight.moon.dir[2] > 0.2 &&
      flatLight(lNoon) > flatLight(lNight) * 2,
      [+sNoon.elev.toFixed(2), +sNight.elev.toFixed(2),
        +flatLight(lNoon).toFixed(2), +flatLight(lNight).toFixed(2)]);
    const sA = sunFor(12, 172), sB = sunFor(12, 172);
    check(out, 'Sonne deterministisch',
      sA.dir[0] === sB.dir[0] && sA.intensity === sB.intensity &&
      sA.ambient === sB.ambient, sA.dir.map((v) => +v.toFixed(3)));
    const st0 = performance.now();
    for (let i = 0; i < 2000; i++) lightFor(sunFor(i % 24, 172));
    const sunMs = performance.now() - st0;
    check(out, 'Sonnenberechnung schnell', sunMs < 50, +sunMs.toFixed(2));
    const ok = out.every((o) => o.ok);
    const box = $('selftest');
    box.className = ok ? 'ok' : 'bad';
    box.textContent = out.map((o) =>
      (o.ok ? 'PASS ' : 'FAIL ') + o.name +
      (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : '')).join('\n') +
      '\nTERRAIN_PREVIEW_' + (ok ? 'OK' : 'FAILED');
    return ok;
  }

  function start() {
    resize();
    if (state.selftest) {
      selftest();
      state.still = true;
    }
    if (state.still) {
      render(performance.now());
    } else {
      requestAnimationFrame(render);
    }
  }

  const api = {
    state: state, map: () => map, wear: () => wear,
    fields: () => fields, fieldStage: fieldStageFor,
    agents: agents, selftest: selftest, heightAt: heightAt,
    debug: () => height, sunFor: sunFor, lightFor: lightFor,
    sun: () => sunFor(state.time, state.doy)
  };
  const heightField = (key) => ({
    get: () => height[key], enumerable: true
  });
  Object.defineProperty(api, 'height', heightField('height'));
  Object.defineProperty(api, 'heightLevel', heightField('level'));
  Object.defineProperty(api, 'heightClass', heightField('classes'));
  Object.defineProperty(api, 'classes', heightField('classes'));
  Object.defineProperty(api, 'moisture', heightField('moisture'));
  Object.defineProperty(api, 'slope', heightField('slope'));
  Object.defineProperty(api, 'walkable', heightField('walkable'));
  Object.defineProperty(api, 'buildable', heightField('buildable'));
  window.TERRAIN = api;
  start();
})();
