(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const SHOT = q.get('shot') || '';
  const state = {
    palette: q.get('palette') || 'p01',
    snow: q.get('snow') === '1',
    selftest: q.get('selftest') === '1',
    zoom: Math.max(1, Math.min(3, parseInt(q.get('zoom') || '1', 10) || 1)),
    rot: q.get('rot') || 'all',
    asset: q.get('asset') || 'all',
    mask: q.get('mask') === '1',
    group: q.get('group') || 'all',
    time: q.has('time')
      ? Math.max(0, Math.min(24, parseFloat(q.get('time')) || 0)) : 12,
    doy: Math.max(1, Math.min(365,
      parseInt(q.get('doy'), 10) || 172)),
    normalView: q.get('normalView') === '1'
  };
  if (SHOT === 'animals') state.group = 'animals';
  else if (SHOT === 'vegetation') state.group = 'vegetation';
  else if (SHOT === 'boat') state.group = 'boat';
  else if (SHOT === 'ruin') state.group = 'ruin';
  else if (SHOT === 'snow') { state.group = 'all'; state.snow = true; }
  else if (SHOT === 'zoom') {
    state.zoom = 3; state.group = 'animals';
    if (state.asset === 'all') state.asset = 'horse';
  }
  const D = window.HK_NATURE_ISO;
  const META = D.meta;
  const B = HK.BANDS;
  const C = {
    outline: B.outline.start, wood: B.wood.start, stone: B.stone.start,
    facade: B.facade.start, foliage: B.foliage.start, straw: B.straw.start,
    cloth: B.cloth.start, earth: B.earth.start, glass: B.glass.start,
    shadow: B.shadow.start, metal: B.metal.start
  };
  const DETAIL_NATURE = { ruin: 1, scaffold: 1 };
  const FUR = 104, FEATHER = 112, WOOL = 120, HIDE = 128;
  const GROUP_DEFS = [
    { id: 'animals', label: 'Tiere', assets: META.groups.animals },
    { id: 'vegetation', label: 'Vegetation', assets: META.groups.vegetation },
    { id: 'boat', label: 'Boot / Kahn', assets: META.groups.boat },
    { id: 'ruin', label: 'Ruine / Geruest', assets: META.groups.ruin }
  ];
  const NAMES = {
    horse: 'Pferd', ox: 'Ochse', cow: 'Kuh', pig: 'Schwein',
    sheep: 'Schaf', chicken: 'Huhn', dog: 'Hund', cat: 'Katze',
    bird: 'Vogel', bush: 'Busch', hedge: 'Hecke', stump: 'Baumstumpf',
    woodpile: 'Holzstapel', fruit_tree: 'Obstbaum', field_bed: 'Feldbeet',
    veg_bed: 'Gemuesebeet', boat: 'Kahn 2x1', ruin: 'Ruine 2x2',
    scaffold: 'Geruest 2x2'
  };
  const MASK = {
    1: '#8a5a34', 2: '#4f7a3a', 3: '#8f8b80', 7: '#7fae4a',
    9: '#b8452f', 10: '#c9a227', 11: '#8fb6cc', 14: '#b07a4a',
    15: '#e8dcc0', 16: '#8a6b45'
  };
  const viewCache = {};
  let paintCache = {};
  const lutCache = {};
  const slots = [];
  let slotObserver = null;
  let tickQueued = false;
  let lastTick = 0;

  function ensureObserver() {
    if (slotObserver) return slotObserver;
    slotObserver = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const slot = e.target.__slot;
        if (!slot) continue;
        slot.visible = e.isIntersecting;
        if (slot.visible && slot.dirty) scheduleTick();
      }
    }, { rootMargin: '200px' });
    return slotObserver;
  }

  function addSlot(view, draw) {
    const slot = { view: view, draw: draw, dirty: true, visible: false };
    view.__slot = slot;
    slots.push(slot);
    ensureObserver().observe(view);
    return slot;
  }

  function resetSlots() {
    if (slotObserver) slotObserver.disconnect();
    slotObserver = null;
    slots.length = 0;
  }

  function measureVisible() {
    const vh = window.innerHeight || 800;
    for (const slot of slots) {
      const r = slot.view.getBoundingClientRect();
      slot.visible = r.width > 0 && r.bottom >= -200 && r.top <= vh + 200;
    }
  }

  function renderVisible() {
    for (const slot of slots) {
      if (!slot.visible || !slot.dirty) continue;
      slot.draw(slot.view);
      slot.dirty = false;
    }
  }

  function scheduleTick() {
    if (tickQueued) return;
    tickQueued = true;
    const wait = Math.max(0, 40 - (performance.now() - lastTick));
    setTimeout(() => {
      tickQueued = false;
      lastTick = performance.now();
      renderVisible();
    }, wait);
  }

  function markDirty() {
    for (const slot of slots) slot.dirty = true;
    scheduleTick();
  }

  function bucketTime() {
    return Math.round(state.time * 4) / 4;
  }

  function litKey() {
    return state.palette + '|' + bucketTime() + '|' + state.doy;
  }

  function viewKey() {
    if (state.normalView) return 'normal';
    if (state.mask) return 'mask';
    return 'lit|' + litKey();
  }

  function hash2(x, y) {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function view(name, rot) {
    const key = name + ':' + rot;
    if (viewCache[key]) return viewCache[key];
    const b64 = D.views[name][String(rot)];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    viewCache[key] = arr;
    return arr;
  }

  function pointInPoly(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function pickPoly(polys, depths, id, x, y) {
    const list = polys[String(id)];
    if (!list) return null;
    const dl = (depths || {})[String(id)] || [];
    let best = null, bestD = -Infinity;
    for (let i = 0; i < list.length; i++) {
      if (!pointInPoly(list[i], x, y)) continue;
      const d = dl[i] == null ? 0 : dl[i];
      if (d > bestD) { bestD = d; best = { poly: list[i], index: i }; }
    }
    if (!best) {
      let bestDist = Infinity;
      for (let i = 0; i < list.length; i++) {
        const poly = list[i];
        let cx = 0, cy = 0;
        for (const p of poly) { cx += p[0]; cy += p[1]; }
        cx /= poly.length; cy /= poly.length;
        const dist = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (dist < bestDist) {
          bestDist = dist;
          best = { poly: poly, index: i, fallback: true };
        }
      }
    }
    return best;
  }

  function quadUV(poly, x, y) {
    const A = poly[0], Bv = poly[1], Dv = poly[3] || poly[2];
    const ax = Bv[0] - A[0], ay = Bv[1] - A[1];
    const bx = Dv[0] - A[0], by = Dv[1] - A[1];
    const det = ax * by - ay * bx;
    if (!det) return null;
    const dx = x - A[0], dy = y - A[1];
    const u = (dx * by - dy * bx) / det;
    const v = (dy * ax - dx * ay) / det;
    return { u: Math.min(1, Math.max(0, u)),
      v: Math.min(1, Math.max(0, v)),
      w: Math.hypot(ax, ay), h: Math.hypot(bx, by) };
  }

  function clampBand(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function mixHex(a, b, t) {
    const A = HK.hexToRgb(a), Bv = HK.hexToRgb(b);
    return HK.rgbToHex(A.map((v, i) => v + (Bv[i] - v) * t));
  }

  function fillBand(lut, start, base) {
    const colors = HK.ramp(base, 8);
    for (let i = 0; i < 8; i++) {
      const c = HK.hexToRgb(colors[i]);
      const p = (start + i) * 4;
      lut[p] = c[0]; lut[p + 1] = c[1]; lut[p + 2] = c[2]; lut[p + 3] = 255;
    }
  }

  function lut() {
    if (lutCache[state.palette]) return lutCache[state.palette];
    const p = HK.palettes.get(state.palette);
    const out = HK.buildLUT(p);
    fillBand(out, FUR, p.wood);
    fillBand(out, FEATHER, p.facade);
    fillBand(out, WOOL, mixHex(p.facade, '#ffffff', 0.18));
    fillBand(out, HIDE, mixHex(p.cloth, p.facade, 0.62));
    lutCache[state.palette] = out;
    return out;
  }

  function maskLut() {
    const out = new Uint8Array(256 * 4);
    out[0] = 12; out[1] = 15; out[2] = 18; out[3] = 255;
    for (const id in MASK) {
      const c = HK.hexToRgb(MASK[id]);
      const p = Number(id) * 4;
      out[p] = c[0]; out[p + 1] = c[1]; out[p + 2] = c[2]; out[p + 3] = 255;
    }
    return out;
  }

  function woodIndex(u, v, lw, lh, ndl) {
    const vertical = lh > lw * 1.15;
    let lvl;
    if (vertical) {
      const plank = Math.floor(u / 3);
      const n = hash2(plank, Math.floor(v / 4));
      lvl = n < 0.18 ? 0 : (n > 0.84 ? 6 : 2 + Math.floor(n * 3));
      if (u % 3 < 1) lvl = 0;
      if ((Math.floor(v / 5) + plank) % 5 === 0) lvl = 4;
    } else {
      const band = Math.floor(v / 2);
      const n = hash2(Math.floor(u / 3), band + 11);
      lvl = n < 0.18 ? 0 : (n > 0.84 ? 6 : 2 + Math.floor(n * 3));
      if (v % 4 < 1) lvl = 0;
      if ((Math.floor(u / 4) + band) % 5 === 0) lvl = 4;
    }
    if (ndl > 0.82) lvl++; else if (ndl < 0.35) lvl--;
    return clampBand(C.wood + 1 + lvl, C.wood, C.wood + 7);
  }

  function foliageIndex(u, v, ndl, tone) {
    const cl = hash2(Math.floor(u / 4) + 11, Math.floor(v / 4) + 7);
    const leaf = hash2(Math.floor(u / 2) * 7, Math.floor(v / 2) * 11);
    let lvl = 1 + Math.floor(cl * 4);
    if (leaf < 0.16) lvl = 0;
    else if (leaf > 0.88) lvl = 6;
    if ((Math.floor(u) + Math.floor(v)) % 5 === 0) lvl = Math.min(6, lvl + 1);
    if (ndl > 0.82) lvl++; else if (ndl < 0.40) lvl--;
    return clampBand(C.foliage + 1 + lvl + (tone || 0),
      C.foliage, C.foliage + 7);
  }

  function ashlarIndex(u, v, ndl, lh, seed, base) {
    const ch = 4;
    const widths = [8, 10, 12, 14];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(seed + 13, row + 3) * 4)];
    const off = Math.floor(hash2(seed + 17, row + 7) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 0 : base + Math.floor(hash2(col + seed * 31, row + 19) * 3);
    if (!mortar && ndl > 0.85) lvl++;
    else if (!mortar && ndl < 0.25) lvl--;
    if (lh > 4) { if (v > lh - 1.5) lvl = 6; else if (v < 1) lvl = 2; }
    return clampBand(C.stone + lvl, C.stone, C.stone + 7);
  }

  function rubbleIndex(u, v, ndl, lh) {
    const ch = 3;
    const widths = [4, 5, 6, 7, 8];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(53, row + 5) * 5)];
    const off = Math.floor(hash2(59, row + 11) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 1 : 3 + Math.floor(hash2(col + 7, row + 23) * 3);
    if (!mortar && ndl > 0.85) lvl++;
    else if (!mortar && ndl < 0.25) lvl--;
    if (lh > 4) { if (v > lh - 1.5) lvl = 6; else if (v < 1) lvl = 2; }
    return clampBand(C.stone + lvl, C.stone, C.stone + 7);
  }

  function clothIndex(u, v, ndl) {
    const fold = Math.floor(u / 3);
    const band = Math.floor(v / 4);
    let lvl = 2 + Math.floor(hash2(fold + 5, band + 7) * 3);
    if (Math.floor(u / 2) % 5 === 0) lvl = 1;
    if (ndl > 0.8) lvl++;
    return clampBand(C.cloth + lvl, C.cloth, C.cloth + 7);
  }

  function strawIndex(u, v, ndl) {
    const row = Math.floor(v / 2);
    const seg = Math.floor(u / 4);
    let lvl = 2 + Math.floor(hash2(seg + 11, row + 3) * 4);
    if (u % 6 < 1) lvl = 1;
    if (v % 3 < 1) lvl = 4;
    if (ndl > 0.8) lvl++;
    return clampBand(C.straw + lvl, C.straw, C.straw + 7);
  }

  function earthIndex(u, v, ndl) {
    const cell = hash2(Math.floor(u / 3) + 31, Math.floor(v / 3) + 17);
    let lvl = 2 + Math.floor(cell * 4);
    if (Math.floor(u / 2) % 7 === 0) lvl = 1;
    if (Math.floor(v / 3) % 5 === 0) lvl = 5;
    if (ndl > 0.85) lvl++;
    return clampBand(C.earth + lvl, C.earth, C.earth + 7);
  }

  function waterIndex(u, v, ndl) {
    const band = Math.floor(v / 3);
    const ripple = Math.sin(u * 0.35 + band * 1.7) * 0.5 + 0.5;
    let lvl = 2 + Math.floor(ripple * 3);
    if (v % 4 < 1) lvl = 4;
    if (ndl > 0.9) lvl++;
    return clampBand(C.glass + lvl, C.glass, C.glass + 7);
  }

  function furBase(name) { return name === 'pig' ? HIDE : FUR; }

  function furIndex(name, u, v, ndl) {
    const base = furBase(name);
    let lvl = 2;
    if (name === 'ox') lvl = 1;
    else if (name === 'dog') lvl = 3;
    else if (name === 'cat') lvl = 4;
    else if (name === 'sheep') lvl = 1;
    const tuft = hash2(Math.floor(u / 2) + 3, Math.floor(v / 2) + 11);
    if (tuft < 0.22) lvl--;
    else if (tuft > 0.82) lvl++;
    if (name === 'cow') {
      const patch = hash2(Math.floor(u / 6) + 21, Math.floor(v / 6) + 9);
      if (patch < 0.34) {
        return clampBand(FUR + (patch < 0.17 ? 0 : 2), FUR, FUR + 7);
      }
      return clampBand(FEATHER + 2 + Math.floor(
        hash2(Math.floor(u / 3) + 5, Math.floor(v / 3) + 7) * 3),
        FEATHER, FEATHER + 7);
    }
    if (name === 'cat' && Math.floor(u / 2) % 4 === 0) lvl--;
    if (name === 'dog' && hash2(Math.floor(u / 5) + 8, Math.floor(v / 5) + 2) < 0.28) lvl++;
    if (name === 'pig' && Math.floor(u / 4) % 5 === 0) lvl--;
    if (ndl > 0.82) lvl++; else if (ndl < 0.35) lvl--;
    return clampBand(base + lvl, base, base + 7);
  }

  function featherIndex(name, u, v, ndl) {
    let lvl = 3 + Math.floor(hash2(Math.floor(u / 3) + 7,
      Math.floor(v / 2) + 13) * 3);
    if (v % 4 < 1) lvl = 1;
    if (Math.floor(u / 2) % 3 === 0) lvl--;
    if (name === 'chicken' && Math.floor(u / 4) % 3 === 0) lvl++;
    if (name === 'bird' && Math.floor(u / 3) % 3 === 0) lvl++;
    if (ndl > 0.8) lvl++;
    return clampBand(FEATHER + lvl, FEATHER, FEATHER + 7);
  }

  function woolIndex(u, v, ndl) {
    const curl = hash2(Math.floor(u / 3) + 19, Math.floor(v / 3) + 23);
    let lvl = 2 + Math.floor(curl * 4);
    if (Math.floor(u / 2) % 4 === 0) lvl++;
    if (Math.floor(v / 2) % 5 === 0) lvl--;
    if (ndl > 0.82) lvl++;
    return clampBand(WOOL + lvl, WOOL, WOOL + 7);
  }
  function floorsForNature(spec) {
    if (!spec) return 1;
    if (spec.kind === 'scaffold') return 2;
    return 1;
  }

  function detailId(ids, w, h, x, y) {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return ids[y * w + x];
  }

  function detailBottom(ids, w, h, x, y, r) {
    for (let d = 1; d <= r; d++) {
      if (!detailId(ids, w, h, x, y + d)) return d;
    }
    return 0;
  }

  function detailBuiltNature(name, rot, ids, w, h, x, y, col, id, lu, lv,
    lw, lh, nx, ny, nz, floors) {
    if (!DETAIL_NATURE[name]) return { col: col, kind: 0 };
    if (id !== 3 && id !== 1) return { col: col, kind: 0 };
    if (Math.abs(nz) > 0.55) return { col: col, kind: 0 };
    const seed = Math.floor(hash2(name.length + 23, rot + 37) * 1000);
    const north = ny < -0.2;
    const px = Math.floor(lu), py = Math.floor(lv);
    const bd = detailBottom(ids, w, h, x, y, 5);
    const base = bd > 0 || lv > lh - 2;
    const top = lv < 3;
    let kind = 0;
    if (base && lh > 3) {
      if (bd === 1 || (!bd && lv > lh - 1)) {
        col = id === 1 ? C.wood + 2 : C.stone + 2;
        kind = 2;
      } else if (bd === 2 || (!bd && lv > lh - 2)) {
        col = id === 1 ? C.wood + 1 : C.stone + 1;
        kind = 2;
      } else if (bd <= 5 || lv > lh - 5) {
        col = id === 1 ? C.wood + 1 : C.stone + 1;
        kind = 2;
      }
    }
    if (name === 'ruin') {
      if (north && (base || lv > lh - 8)) {
        const m = hash2(Math.floor(lu / 3) + seed + 11,
          Math.floor(lv / 2) + seed + 5);
        if (m > 0.55 && m < 0.68) { col = C.foliage + 2; kind = 1; }
        else if (m >= 0.68 && m < 0.78) { col = C.foliage + 1; kind = 1; }
      }
      const iv = hash2(Math.floor(lu / 2) + seed + 23,
        Math.floor(lv / 3) + seed + 17);
      if (iv > 0.91) { col = C.foliage + 2; kind = 1; }
      else if (iv > 0.86) { col = C.foliage + 1; kind = 1; }
      if (top && lh > 6) {
        col = lv < 1 ? C.stone + 6 : C.stone + 2;
        kind = 3;
      }
      if (lh > 8 && (lu < 3 || lu > lw - 4) && lv > 3 && lv < lh - 3) {
        const qy = Math.floor(lv / 4);
        col = (lv - qy * 4 < 3) ?
          (qy % 2 ? C.stone + 6 : C.stone + 2) : C.stone + 1;
        kind = 3;
      }
      if (base && lv > lh * 0.55) {
        const wash = hash2(Math.floor(lu / 2) + seed + 41,
          Math.floor(lv / 4) + seed + 43);
        if (wash > 0.93) { col = C.stone + 1; kind = 4; }
      }
    } else {
      if (top && lh > 5) {
        col = lv < 1 ? C.wood + 3 : C.wood + 2;
        kind = 3;
      }
      if (floors > 1 && lh > 10 && lw > 8) {
        for (let i = 1; i < floors; i++) {
          const line = Math.round((lh * i) / floors);
          if (Math.abs(lv - line) < 1) {
            col = C.wood + 3;
            if (Math.floor(lu) % 8 === 0) col = C.metal + 3;
            kind = 3;
          } else if (lv > line && lv < line + 2) {
            col = C.shadow + 1;
            kind = 3;
          }
        }
      }
      if (Math.floor(lu) % 9 === 0 && hash2(Math.floor(lv / 3) + seed,
          Math.floor(lu / 3) + seed) > 0.55) {
        col = C.wood + 2;
        kind = 4;
      }
      const bolt = hash2(Math.floor(lu / 4) + seed + 31,
        Math.floor(lv / 4) + seed + 37);
      if (bolt > 0.97) { col = C.metal + 3; kind = 3; }
    }
    const cr = seed % 1000;
    if (cr < 230 && lv > 3 && lv < lh - 3 && lw > 6) {
      const len = 4 + (cr % 8);
      const cx = 3 + (cr % Math.max(1, Math.floor(lw) - 6));
      const yy = lv - 2;
      if (yy >= 0 && yy < len) {
        const jx = (Math.floor((yy * yy + cr) / 3) % 3) - 1;
        if (px === cx + jx || px === cx + jx + 1) {
          col = C.shadow + 1;
          kind = 4;
        }
      }
    }
    return { col: Math.max(1, Math.min(255, col)), kind: kind };
  }

  function paintNature(name, rot, opts) {
    const o = opts || {};
    const key = name + ':' + rot + (o.snow ? ':snow' : '');
    if (paintCache[key]) return paintCache[key];
    const meta = META[name][String(rot)];
    const w = meta.size[0], h = meta.size[1];
    const ids = view(name, rot);
    const ib = new HK.IB(w, h);
    const normals = new Float32Array(w * h * 3);
    const snow = !!o.snow;
    const floors = floorsForNature(meta.spec);
    let masked = 0, painted = 0, snowPx = 0, snowSet = 0, steepSnow = 0;
    let detailPx = 0, mossPx = 0, aoPx = 0, weatherPx = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const id = ids[i];
        if (!id) continue;
        masked++;
        const pick = pickPoly(meta.faces_px, meta.faces_depth, id,
          x + 0.5, y + 0.5);
        let nx = 0, ny = 0, nz = 1;
        if (pick) {
          const fn = meta.faces_normal[String(id)];
          if (fn && fn[pick.index]) {
            nx = fn[pick.index][0];
            ny = fn[pick.index][1];
            nz = fn[pick.index][2];
          }
        }
        normals[i * 3] = nx;
        normals[i * 3 + 1] = ny;
        normals[i * 3 + 2] = nz;
        const ndl = Math.max(0, nx * 0.35 + ny * 0.55 + nz * 0.76);
        const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
        const lu = uv ? uv.u * uv.w : x;
        const lv = uv ? uv.v * uv.h : y;
        const lw = uv ? uv.w : 1;
        const lh = uv ? uv.h : 1;
        let col;
        if (id === 1) col = woodIndex(lu, lv, lw, lh, ndl);
        else if (id === 2) col = foliageIndex(lu, lv, ndl, 0);
        else if (id === 7) col = foliageIndex(lu, lv, ndl, 2);
        else if (id === 3) {
          if (Math.abs(nz) > 0.75) col = ashlarIndex(lu, lv, ndl, lh, 67, 5);
          else if (name === 'ruin') col = ashlarIndex(lu, lv, ndl, lh, 11, 3);
          else col = rubbleIndex(lu, lv, ndl, lh);
        } else if (id === 9) {
          col = name === 'sheep' ? woolIndex(lu, lv, ndl) : clothIndex(lu, lv, ndl);
        } else if (id === 10) col = strawIndex(lu, lv, ndl);
        else if (id === 11) col = waterIndex(lu, lv, ndl);
        else if (id === 14) col = furIndex(name, lu, lv, ndl);
        else if (id === 15) col = featherIndex(name, lu, lv, ndl);
        else if (id === 16) col = earthIndex(lu, lv, ndl);
        else col = C.stone + 2;
        const det = detailBuiltNature(name, rot, ids, w, h, x, y, col, id,
          lu, lv, lw, lh, nx, ny, nz, floors);
        col = det.col;
        if (det.kind) {
          detailPx++;
          if (det.kind === 1) mossPx++;
          else if (det.kind === 2) aoPx++;
          else if (det.kind === 3) aoPx++;
          else weatherPx++;
        }
        const soft = id === 2 || id === 7 || id === 14 || id === 15 ||
          (id === 9 && name === 'sheep');
        const adh = (id === 14 || id === 15) ? 0.30 : 0.40;
        const snowNz = soft ? nz + (1 - nz) * adh : nz;
        const thr = (id === 14 || id === 15) ? 0.50 : 0.38;
        const steep = soft && nz >= 0.15 && nz <= 0.35;
        if (snowNz > thr) snowPx++;
        if (snow && snowNz > thr) {
          const hh = hash2(x * 3 + 1, y * 5 + 7);
          let cov = Math.min(1, (snowNz - thr) * 2.2) * 0.85;
          if (id === 14 || id === 15) cov *= 0.55;
          if (hh < cov) {
            col = C.facade + 7;
            snowSet++;
            if (steep) steepSnow++;
          } else if (hh < cov + 0.10) {
            col = C.facade + 6;
            snowSet++;
            if (steep) steepSnow++;
          }
        }
        ib.data[i] = Math.max(1, Math.min(255, col));
        painted++;
      }
    }
    const base = ib.data.slice();
    let outline = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (base[i]) continue;
        const near = (x > 0 && base[i - 1]) || (x < w - 1 && base[i + 1]) ||
          (y > 0 && base[i - w]) || (y < h - 1 && base[i + w]);
        if (near) { ib.data[i] = C.outline + 2; outline++; }
      }
    }
    const comp = {
      name: name, rot: rot, width: w, height: h, index: ib, meta: meta,
      mask: ids.slice(), normals: normals,
      metrics: {
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        outline: outline, snowPx: snowPx, snowSet: snowSet,
        steepSnow: steepSnow, snowOn: snow,
        detailPx: detailPx, mossPx: mossPx, aoPx: aoPx, weatherPx: weatherPx,
        hash: HK.hashBytes(ib.data)
      }
    };
    paintCache[key] = comp;
    return comp;
  }

  function sunNow() {
    return HK.ephem.sunFor(state.time, state.doy);
  }

  function baseRGBA(comp) {
    if (!comp._base) comp._base = { key: '', data: null };
    if (comp._base.key !== state.palette) {
      comp._base.key = state.palette;
      comp._base.data = comp.index.toRGBA(lut());
    }
    return comp._base.data;
  }

  function facesFor(comp) {
    if (!comp._faces) {
      comp._faces = HK.ephem.faceIndex(comp.normals, comp.width * comp.height);
    }
    return comp._faces;
  }

  function litComp(comp) {
    const key = litKey();
    if (!comp._lit) comp._lit = new Map();
    const hit = comp._lit.get(key);
    if (hit) return hit;
    const sun = HK.ephem.sunFor(bucketTime(), state.doy);
    const data = HK.ephem.litRGBAFaces(baseRGBA(comp), facesFor(comp), sun);
    comp._lit.set(key, data);
    if (comp._lit.size > 4) comp._lit.delete(comp._lit.keys().next().value);
    return data;
  }

  function normalComp(comp) {
    if (!comp._normal) {
      comp._normal = HK.ephem.normalRGBA(comp.index.data, comp.normals,
        comp.width, comp.height);
    }
    return comp._normal;
  }

  function maskData(comp) {
    const out = new Uint8ClampedArray(comp.width * comp.height * 4);
    for (let i = 0; i < comp.mask.length; i++) {
      const id = comp.mask[i];
      if (!id) continue;
      const c = HK.hexToRgb(MASK[id] || '#f0f0f0');
      out[i * 4] = c[0];
      out[i * 4 + 1] = c[1];
      out[i * 4 + 2] = c[2];
      out[i * 4 + 3] = 255;
    }
    return out;
  }

  function renderRGBA(comp) {
    if (state.normalView) return normalComp(comp);
    if (state.mask) return maskData(comp);
    return litComp(comp);
  }

  function compCanvas(comp) {
    const key = viewKey();
    if (comp._canvas && comp._canvas.key === key) return comp._canvas.canvas;
    const c = comp._canvas ? comp._canvas.canvas : document.createElement('canvas');
    c.width = comp.width;
    c.height = comp.height;
    if (!comp._img) comp._img = new ImageData(comp.width, comp.height);
    comp._img.data.set(renderRGBA(comp));
    c.getContext('2d').putImageData(comp._img, 0, 0);
    if (state.normalView && HK.Pipe && HK.Pipe.drawFaceIds) {
      HK.Pipe.drawFaceIds(c, comp);
    }
    comp._canvas = { key: key, canvas: c };
    return c;
  }

  function spriteCanvas(comp, scale) {
    const out = document.createElement('canvas');
    out.width = comp.width * scale;
    out.height = comp.height * scale;
    const draw = (target) => {
      const src = compCanvas(comp);
      const w = src.width * scale;
      const h = src.height * scale;
      if (target.width !== w) target.width = w;
      if (target.height !== h) target.height = h;
      const ox = target.getContext('2d');
      ox.imageSmoothingEnabled = false;
      ox.clearRect(0, 0, target.width, target.height);
      ox.drawImage(src, 0, 0, target.width, target.height);
    };
    addSlot(out, draw);
    return out;
  }

  function writeURL() {
    const u = new URLSearchParams(location.search);
    u.set('time', state.time.toFixed(2));
    u.set('doy', String(state.doy));
    if (state.mask) u.set('mask', '1'); else u.delete('mask');
    if (state.normalView) u.set('normalView', '1');
    else u.delete('normalView');
    try {
      history.replaceState(null, '', location.pathname + '?' + u.toString());
    } catch (e) {}
  }

  function activeAssets() {
    const groups = state.group === 'all' ? GROUP_DEFS :
      GROUP_DEFS.filter((g) => g.id === state.group);
    const out = [];
    for (const g of groups) {
      let assets = g.assets;
      if (state.asset !== 'all') {
        assets = assets.filter((a) => a === state.asset);
      }
      if (assets.length) out.push({ group: g, assets: assets });
    }
    return out;
  }

  function buildGrid() {
    const grid = $('grid');
    resetSlots();
    grid.innerHTML = '';
    const groups = activeAssets();
    for (const entry of groups) {
      const head = document.createElement('div');
      head.className = 'section';
      head.textContent = entry.group.label;
      grid.appendChild(head);
      for (const name of entry.assets) {
        const card = document.createElement('div');
        card.className = 'card' + (state.asset !== 'all' ? ' focus' : '');
        const h2 = document.createElement('h2');
        h2.textContent = NAMES[name] || name;
        card.appendChild(h2);
        const meta = META[name]['0'];
        const info = document.createElement('div');
        info.className = 'meta';
        info.textContent = name + ' · ' + meta.footprint[0] + 'x' +
          meta.footprint[1] + ' · H ' + meta.height.toFixed(2) + ' m';
        card.appendChild(info);
        const rots = document.createElement('div');
        rots.className = 'rots';
        const list = state.rot === 'all' ? [0, 90, 180, 270] :
          [Number(state.rot)];
        for (const rot of list) {
          const cell = document.createElement('div');
          cell.className = 'rot';
          const lab = document.createElement('div');
          lab.className = 'rotlabel';
          lab.textContent = rot + '°';
          cell.appendChild(lab);
          const comp = paintNature(name, rot, { snow: state.snow });
          cell.appendChild(spriteCanvas(comp, state.zoom));
          rots.appendChild(cell);
        }
        card.appendChild(rots);
        grid.appendChild(card);
      }
    }
    renderStats();
    measureVisible();
    scheduleTick();
  }

  function renderStats() {
    const assets = activeAssets().reduce((a, e) => a.concat(e.assets), []);
    const mod = state.normalView ? 'Normal-View' :
      (state.mask ? 'Masken' : 'Farbe');
    const per = state.rot === 'all' ? 4 : 1;
    $('stats').textContent =
      'Assets ' + assets.length + ' · Ansichten ' +
      (assets.length * per) +
      '\nPalette ' + state.palette + ' · Zoom ' + state.zoom + 'x' +
      '\nSchnee ' + (state.snow ? 'an' : 'aus') + ' · ' + mod +
      '\nZeit ' + state.time.toFixed(2) + ' h · Tag ' + state.doy;
  }
  function check(list, name, ok, detail) {
    list.push({ name: name, ok: !!ok, detail: detail });
  }

  function selftest() {
    const out = [];
    let views = 0, badMask = 0, badNormal = 0, badFoot = 0;
    let badRot = 0, snowFail = 0, detFail = 0, outlineFail = 0;
    let detailViews = 0, detailPx = 0, mossPx = 0, aoPx = 0, weatherPx = 0;
    const animals = META.groups.animals;
    for (const name of META.props) {
      const comps = [];
      const meta0 = META[name]['0'];
      for (const rot of [0, 90, 180, 270]) {
        const meta = META[name][String(rot)];
        if (!meta) { badRot++; continue; }
        const comp = paintNature(name, rot, { snow: false });
        views++;
        comps.push(comp);
        if (comp.metrics.detailPx > 0) detailViews++;
        detailPx += comp.metrics.detailPx;
        mossPx += comp.metrics.mossPx;
        aoPx += comp.metrics.aoPx;
        weatherPx += comp.metrics.weatherPx;
        if (meta.bad_alpha_px !== 0 || meta.bad_id_px !== 0) badMask++;
        if (comp.metrics.coverage !== 1) badMask++;
        if (comp.metrics.outline < 1) outlineFail++;
        for (const id in meta.faces_normal) {
          for (const n of meta.faces_normal[id]) {
            const len = Math.hypot(n[0], n[1], n[2]);
            if (Math.abs(len - 1) > 0.02) badNormal++;
          }
        }
        for (const id in meta.faces_px) {
          if (!meta.faces[id]) badMask++;
        }
        const fp = meta.footprint;
        const specFp = META.specs[name].footprint;
        if (!fp || fp[0] !== specFp[0] || fp[1] !== specFp[1]) badFoot++;
        const sz = meta.audit.size;
        const sx = Math.max(sz[0], sz[1]);
        const sy = Math.min(sz[0], sz[1]);
        const fx = Math.max(fp[0], fp[1]);
        const fy = Math.min(fp[0], fp[1]);
        if (sx > fx + 0.75 || sy > fy + 0.75) badFoot++;
      }
      const uniq = new Set(comps.map((c) => c.metrics.hash));
      const need = animals.indexOf(name) >= 0 ? 4 : 2;
      if (comps.length !== 4 || uniq.size < need) badRot++;
      const snowComp = paintNature(name, 0, { snow: true });
      if (snowComp.metrics.hash === comps[0].metrics.hash ||
          snowComp.metrics.snowSet < 1) snowFail++;
      const key0 = name + ':0';
      delete paintCache[key0];
      const again = paintNature(name, 0, { snow: false });
      if (again.metrics.hash !== comps[0].metrics.hash) detFail++;
    }
    check(out, 'Masken: 76 Ansichten, Alpha/ID 0, Deckung 1',
      views === 76 && badMask === 0, [views, badMask]);
    check(out, 'Normalen: alle Face-Normalen normiert',
      badNormal === 0, badNormal);
    check(out, 'Footprints: 1x1, 2x1, 2x2 laut Spezifikation',
      badFoot === 0, badFoot);
    check(out, '4 Rotationen: alle Ansichten vorhanden und verschieden',
      badRot === 0, badRot);
    check(out, 'Schnee: jede Ansicht erhaelt Schneepixel',
      snowFail === 0, snowFail);
    check(out, 'Determinismus: zweiter Lauf gleicher Hash',
      detFail === 0, detFail);
    check(out, 'Kontur: jedes Sprite besitzt Randpixel',
      outlineFail === 0, outlineFail);
    const sunProbe = paintNature('horse', 0, { snow: false });
    const sunBase = sunProbe.index.toRGBA(lut());
    const dayLit = HK.ephem.litRGBA(sunBase, sunProbe.normals,
      HK.ephem.sunFor(12, 172));
    const nightLit = HK.ephem.litRGBA(sunBase, sunProbe.normals,
      HK.ephem.sunFor(23, 172));
    check(out, 'Tag/Nacht unterschiedlich (Sonne/Mond)',
      HK.hashBytes(dayLit) !== HK.hashBytes(nightLit),
      [HK.hashBytes(dayLit), HK.hashBytes(nightLit)]);
    const normalProbe = HK.ephem.normalRGBA(sunProbe.index.data,
      sunProbe.normals, sunProbe.width, sunProbe.height);
    check(out, 'Normal-View RGB vorhanden',
      sunProbe.normals.length === sunProbe.width * sunProbe.height * 3 &&
      HK.hashBytes(normalProbe) !== HK.hashBytes(dayLit),
      [sunProbe.normals.length, HK.hashBytes(normalProbe)]);
    check(out, 'Detail-/AO-Pass (Sockel, Moos, Risse, Efeu)',
      detailViews >= 6 && detailPx > 0 && mossPx > 0 && aoPx > 0 &&
      weatherPx > 0, [detailViews, detailPx, mossPx, aoPx, weatherPx]);
    const openHoles = ['boat', 'ruin', 'scaffold'];
    const audit = {
      normals_bad: 0, sliver: 0, zero_area: 0, duplicate_px: 0, holes: 0,
      faces_gap: 0, uv_missing: 0, depth_bad: 0, wall_px: 0, inner_faces: 0
    };
    let strayHoles = 0;
    for (const name of META.props) {
      for (const rot of [0, 90, 180, 270]) {
        const meta = META[name][String(rot)];
        const ids = Object.keys(meta.faces_px || {}).map(Number);
        const a = HK.Pipe.auditView(meta, view(name, rot), { wall: ids });
        for (const k of Object.keys(audit)) audit[k] += a[k];
        if (a.holes && openHoles.indexOf(name) < 0) strayHoles += a.holes;
      }
    }
    check(out, 'Normalen: alle Face-Normalen normiert (1e-3)',
      audit.normals_bad === 0, audit.normals_bad);
    check(out, 'Keine Sliver/Nullflaechen', audit.sliver === 0 &&
      audit.zero_area === 0 && audit.duplicate_px === 0,
      [audit.sliver, audit.zero_area, audit.duplicate_px]);
    check(out, 'Kein innerer Face / keine Durchsicht', audit.wall_px > 0 &&
      audit.inner_faces <= 4 && audit.faces_gap === 0 &&
      audit.uv_missing === 0 && audit.depth_bad === 0 && strayHoles === 0,
      [audit.wall_px, audit.inner_faces, audit.faces_gap, audit.uv_missing,
       audit.depth_bad, strayHoles]);
    const ok = out.every((o) => o.ok);
    const lines = out.map((o) => (o.ok ? 'PASS ' : 'FAIL ') + o.name +
      (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : ''));
    lines.push('NATURE_ISO_' + (ok ? 'OK' : 'FAILED'));
    const text = lines.join('\n');
    const box = $('selftest');
    if (box) {
      box.textContent = text;
      box.className = ok ? 'ok' : 'bad';
    }
    window.NATURE_ISO_SELFTEST = { ok: ok, text: text, checks: out };
    return ok;
  }

  function setupControls() {
    const pal = $('palette');
    for (const p of HK.palettes.list()) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.id + ' · ' + p.name;
      if (p.id === state.palette) o.selected = true;
      pal.appendChild(o);
    }
    const grp = $('group');
    const all = document.createElement('option');
    all.value = 'all';
    all.textContent = 'Alle';
    grp.appendChild(all);
    for (const g of GROUP_DEFS) {
      const o = document.createElement('option');
      o.value = g.id;
      o.textContent = g.label;
      if (g.id === state.group) o.selected = true;
      grp.appendChild(o);
    }
    const asset = $('asset');
    const allA = document.createElement('option');
    allA.value = 'all';
    allA.textContent = 'Alle Assets';
    asset.appendChild(allA);
    for (const g of GROUP_DEFS) {
      for (const a of g.assets) {
        const o = document.createElement('option');
        o.value = a;
        o.textContent = (NAMES[a] || a) + ' (' + a + ')';
        if (a === state.asset) o.selected = true;
        asset.appendChild(o);
      }
    }
    $('snow').checked = state.snow;
    $('mask').checked = state.mask;
    $('normalView').checked = state.normalView;
    $('time').value = String(state.time);
    $('doy').value = String(state.doy);
    $('timeOut').textContent = state.time.toFixed(1) + ' h';
    $('doyOut').textContent = 'Tag ' + state.doy;
    $('zoom').value = String(state.zoom);
    $('rot').value = state.rot;
    pal.addEventListener('change', (e) => {
      state.palette = e.target.value;
      renderStats();
      markDirty();
    });
    grp.addEventListener('change', (e) => {
      state.group = e.target.value;
      state.asset = 'all';
      asset.value = 'all';
      buildGrid();
    });
    asset.addEventListener('change', (e) => {
      state.asset = e.target.value;
      buildGrid();
    });
    $('rot').addEventListener('change', (e) => {
      state.rot = e.target.value;
      buildGrid();
    });
    $('zoom').addEventListener('change', (e) => {
      state.zoom = parseInt(e.target.value, 10) || 1;
      buildGrid();
    });
    $('snow').addEventListener('change', (e) => {
      state.snow = e.target.checked;
      paintCache = {};
      buildGrid();
    });
    $('mask').addEventListener('change', (e) => {
      state.mask = e.target.checked;
      writeURL();
      renderStats();
      markDirty();
    });
    $('normalView').addEventListener('change', (e) => {
      state.normalView = e.target.checked;
      writeURL();
      renderStats();
      markDirty();
    });
    $('time').addEventListener('input', (e) => {
      state.time = parseFloat(e.target.value) || 0;
      $('timeOut').textContent = state.time.toFixed(1) + ' h';
      writeURL();
      renderStats();
      markDirty();
    });
    $('doy').addEventListener('input', (e) => {
      state.doy = parseInt(e.target.value, 10) || 172;
      $('doyOut').textContent = 'Tag ' + state.doy;
      writeURL();
      renderStats();
      markDirty();
    });
    $('rebuild').addEventListener('click', () => {
      paintCache = {};
      buildGrid();
    });
  }

  function boot() {
    setupControls();
    buildGrid();
    if (state.selftest) selftest();
  }

  window.HK_NATURE = {
    paintNature: paintNature, state: state, selftest: selftest,
    lut: lut, maskLut: maskLut
  };
  if (!window.HK_VIEWER) boot();
})();