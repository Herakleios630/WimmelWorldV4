(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const D = window.HK_CASTLE_ISO;
  const B = HK.BANDS;
  const C = {
    outline: B.outline.start, wood: B.wood.start, stone: B.stone.start,
    metal: B.metal.start, walk: B.stone.start, cloth: B.cloth.start,
    water: B.glass.start, slate: B.metal.start, slit: B.shadow.start,
    window: B.shadow.start, facade: B.facade.start, foliage: B.foliage.start,
    shadow: B.shadow.start
  };
  const DETAIL_CASTLE = {
    keep: 1, keep_roof: 1, palas: 1, gatehouse: 1, chapel: 1, well_court: 1
  };
  const ASSETS = D.meta.assets.slice();
  const ROTS = [0, 90, 180, 270];
  const NAMES = {
    keep: 'Keep · offen', keep_roof: 'Keep · Dach',
    palas: 'Palas / Halle', gatehouse: 'Burgtorhaus',
    chapel: 'Burgkapelle', well_court: 'Hofbrunnen',
    flag: 'Fahne', flag_long: 'Banner'
  };
  const MASK = {
    1: [190, 130, 70], 3: [156, 156, 150], 4: [80, 208, 208],
    8: [224, 212, 172], 9: [220, 76, 76], 11: [70, 140, 230],
    13: [24, 24, 40], 14: [248, 220, 88], 15: [96, 120, 160]
  };
  const qzoom = parseInt(q.get('zoom'), 10);
  const qrot = parseInt(q.get('rot'), 10);
  const state = {
    asset: ASSETS.indexOf(q.get('asset')) >= 0 ? q.get('asset') : 'keep',
    rot: ROTS.indexOf(qrot) >= 0 ? qrot : 0,
    palette: HK.palettes.has(q.get('palette')) ? q.get('palette') : 'p03',
    snow: q.get('snow') === '1',
    zoom: Math.max(1, Math.min(3, qzoom || 1)),
    masks: q.get('masks') === '1',
    selftest: q.get('selftest') === '1',
    shot: q.get('shot') || '',
    time: q.has('time')
      ? Math.max(0, Math.min(24, parseFloat(q.get('time')) || 0)) : 12,
    doy: Math.max(1, Math.min(365,
      parseInt(q.get('doy'), 10) || 172)),
    normalView: q.get('normalView') === '1'
  };
  const viewCache = {};
  const pickCache = {};
  const paintCache = {};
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

  function viewKey(mask) {
    if (state.normalView) return 'normal';
    if (mask || state.masks) return 'mask';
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

  function pickIndex(name, rot) {
    const key = name + ':' + rot;
    if (pickCache[key]) return pickCache[key];
    const meta = D.meta[name][String(rot)];
    const out = {};
    for (const id in meta.faces_px) {
      const dl = (meta.faces_depth && meta.faces_depth[id]) || [];
      out[id] = meta.faces_px[id].map((poly, i) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const p of poly) {
          if (p[0] < x0) x0 = p[0];
          if (p[0] > x1) x1 = p[0];
          if (p[1] < y0) y0 = p[1];
          if (p[1] > y1) y1 = p[1];
        }
        return { poly: poly, index: i, x0: x0, y0: y0, x1: x1, y1: y1,
          d: dl[i] == null ? 0 : dl[i] };
      });
    }
    pickCache[key] = out;
    return out;
  }

  function pickPoly(name, rot, id, x, y) {
    const list = pickIndex(name, rot)[String(id)];
    if (!list) return null;
    let best = null, bestD = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (x < f.x0 || x > f.x1 || y < f.y0 || y > f.y1) continue;
      if (!pointInPoly(f.poly, x, y)) continue;
      if (f.d > bestD) { bestD = f.d; best = f; }
    }
    return best;
  }

  function quadUV(poly, x, y) {
    const A = poly[0], B2 = poly[1], D2 = poly[3] || poly[2];
    const ax = B2[0] - A[0], ay = B2[1] - A[1];
    const bx = D2[0] - A[0], by = D2[1] - A[1];
    const det = ax * by - ay * bx;
    if (!det) return null;
    const dx = x - A[0], dy = y - A[1];
    const u = (dx * by - dy * bx) / det;
    const v = (dy * ax - dx * ay) / det;
    return { u: Math.min(1, Math.max(0, u)), v: Math.min(1, Math.max(0, v)),
      w: Math.hypot(ax, ay), h: Math.hypot(bx, by) };
  }

  function clampBand(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function stoneEdge(lvl, v, lh) {
    if (lh > 4) {
      if (v > lh - 1.5) return 6;
      if (v < 1) return 2;
    }
    return lvl;
  }

  function ashlarIndex(u, v, ndl, lh, seed) {
    const ch = 4;
    const widths = [8, 10, 12, 14];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(seed + 13, row + 3) * 4)];
    const off = Math.floor(hash2(seed + 17, row + 7) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 0 : 3 + Math.floor(hash2(col + seed * 31, row + 19) * 3);
    if (!mortar && ndl > 0.85) lvl++;
    else if (!mortar && ndl < 0.25) lvl--;
    lvl = stoneEdge(lvl, v, lh);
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
    lvl = stoneEdge(lvl, v, lh);
    return clampBand(C.stone + lvl, C.stone, C.stone + 7);
  }

  function smallStone(u, v, ndl, lh) {
    const ch = 3, sw = 4;
    const row = Math.floor(v / ch);
    const xs = u + (row % 2) * 2;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 1 : 3 + Math.floor(hash2(col + 37, row + 41) * 3);
    if (!mortar && ndl > 0.85) lvl++;
    lvl = stoneEdge(lvl, v, lh);
    return clampBand(C.stone + lvl, C.stone, C.stone + 7);
  }

  function slabIndex(u, v, ndl) {
    const ch = 5;
    const widths = [10, 12, 14, 16];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(67, row + 3) * 4)];
    const off = Math.floor(hash2(71, row + 9) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 3 : 5 + Math.floor(hash2(col + 13, row + 29) * 2);
    if (ndl > 0.9) lvl++;
    return clampBand(C.stone + lvl, C.stone + 2, C.stone + 7);
  }

  function slateIndex(u, v, ndl) {
    const ch = 4;
    const widths = [6, 7, 8, 9, 10];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(83, row + 3) * 5)];
    const off = Math.floor(hash2(89, row + 11) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const edge = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = edge ? 1 : 2 + Math.floor(hash2(col + 17, row + 31) * 4);
    if (!edge && ndl > 0.7) lvl++;
    if (row % 3 === 0 && !edge) lvl++;
    return clampBand(C.slate + lvl, C.slate + 1, C.slate + 7);
  }

  function woodIndex(u, v, ndl, lw) {
    const vertical = lw < 12;
    const plank = Math.floor((vertical ? u : v) / 3);
    const n = hash2(plank + 5, Math.floor((vertical ? v : u) / 4) + 11);
    let lvl = n < 0.18 ? 0 : (n > 0.84 ? 6 : 2 + Math.floor(n * 3));
    if ((vertical ? u : v) % 3 < 1) lvl = 0;
    if (ndl > 0.82) lvl++;
    else if (ndl < 0.35) lvl--;
    return clampBand(C.wood + 1 + lvl, C.wood, C.wood + 7);
  }

  function clothIndex(u, v, ndl) {
    const fold = Math.floor(u / 3);
    const band = Math.floor(v / 4);
    let lvl = 2 + Math.floor(hash2(fold + 5, band + 7) * 3);
    if (Math.floor(u / 2) % 5 === 0) lvl = 1;
    if ((band + fold) % 6 === 0) lvl = 5;
    if (ndl > 0.8) lvl++;
    return clampBand(C.cloth + lvl, C.cloth, C.cloth + 7);
  }

  function waterIndex(u, v, ndl) {
    const band = Math.floor(v / 3);
    const ripple = Math.sin(u * 0.35 + band * 1.7) * 0.5 + 0.5;
    let lvl = 2 + Math.floor(ripple * 3);
    if (v % 4 < 1) lvl = 4;
    if (ndl > 0.9) lvl++;
    return clampBand(C.water + lvl, C.water, C.water + 7);
  }

  function slitIndex(u, v, ndl, lw, lh) {
    const edge = u < 1 || v < 1 || u > lw - 1 || v > lh - 1;
    if (edge) return C.stone + 5;
    let lvl = ndl > 0.55 ? 1 : 0;
    return clampBand(C.outline + 1 + lvl, C.outline + 1, C.outline + 3);
  }

  function windowIndex(u, v, ndl, lw, lh) {
    if (v < 1) return C.stone + 5;
    if (v > lh - 2) return C.stone + 7;
    const edge = u < 1 || u > lw - 1;
    if (edge) return C.stone + 6;
    if (u < 2 || u > lw - 3 || v < 2) return C.stone + 4;
    const cx = Math.abs(u - lw / 2) < 1;
    const cy = Math.abs(v - lh / 2) < 1;
    if (cx || cy) return C.stone + 3;
    let lvl = ndl > 0.55 ? 1 : 0;
    if (hash2(Math.floor(u), Math.floor(v)) > 0.86) lvl++;
    return clampBand(C.outline + 1 + lvl, C.outline + 1, C.outline + 3);
  }

  function metalIndex(u, v, ndl) {
    let lvl = 2 + Math.floor(hash2(Math.floor(u / 2), Math.floor(v / 2)) * 3);
    if (ndl > 0.7) lvl++;
    return clampBand(C.metal + lvl, C.metal, C.metal + 7);
  }

  function floorsForCastle(spec) {
    const body = spec && (spec.body || spec.height) || 0;
    return Math.max(1, Math.min(4, Math.round(body / 4.2)));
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

  function detailRoofAbove(ids, w, h, x, y, r) {
    for (let d = 1; d <= r; d++) {
      if (detailId(ids, w, h, x, y - d) === 15) return d;
    }
    return 0;
  }

  function detailWall(name, rot, ids, w, h, x, y, col, id, lu, lv, lw, lh,
    nx, ny, nz, floors) {
    if (!DETAIL_CASTLE[name]) return { col: col, kind: 0 };
    const seed = Math.floor(hash2(name.length + 17, rot + 29) * 1000);
    const north = ny < -0.2;
    const px = Math.floor(lu), py = Math.floor(lv);
    if (id === 15) {
      if (nz > 0.18) {
        if (name === 'keep_roof' && py < lh * 0.34 &&
            Math.abs(px - lw / 2) < 3) {
          return { col: C.slate + 1, kind: 4 };
        }
        const soot = hash2(Math.floor(lu / 3) + seed + 7,
          Math.floor(lv / 3) + seed + 3);
        if (soot > 0.945) return { col: C.slate + 1, kind: 4 };
        if (soot < 0.035) return { col: C.slate + 4, kind: 4 };
      }
      return { col: col, kind: 0 };
    }
    if (id !== 3 && id !== 1 && id !== 8) return { col: col, kind: 0 };
    const bd = detailBottom(ids, w, h, x, y, 5);
    const base = bd > 0 || lv > lh - 2;
    const roofAbove = detailRoofAbove(ids, w, h, x, y, 4);
    const top = lv < 3 || roofAbove > 0;
    let kind = 0;
    if (base && lh > 5) {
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
    if (north && (base || lv > lh - 7) && id !== 1) {
      const m = hash2(Math.floor(lu / 3) + seed + 11,
        Math.floor(lv / 2) + seed + 5);
      if (m > 0.56 && m < 0.68) { col = C.water + 2; kind = 1; }
      else if (m >= 0.68 && m < 0.77) { col = C.water + 1; kind = 1; }
    }
    if (base && (name === 'keep' || name === 'palas' ||
        name === 'gatehouse' || name === 'chapel')) {
      const iv = hash2(Math.floor(lu / 2) + seed + 23,
        Math.floor(lv / 3) + seed + 17);
      if (iv > 0.93) { col = C.foliage + 2; kind = 1; }
      else if (iv > 0.89) { col = C.foliage + 1; kind = 1; }
    }
    if (top && lh > 12) {
      if (roofAbove > 0) { col = C.shadow + 1; kind = 3; }
      else if (lv < 1) { col = C.stone + 6; kind = 3; }
      else { col = C.stone + 2; kind = 3; }
    }
    if (id === 3 && lh > 12 && (lu < 3 || lu > lw - 4) &&
        lv > 3 && lv < lh - 3) {
      const qy = Math.floor(lv / 5);
      col = (lv - qy * 5 < 4) ?
        (qy % 2 ? C.stone + 6 : C.stone + 2) : C.stone + 1;
      kind = 3;
    }
    if (floors > 1 && lh > 18 && lw > 14 && lv > 5 && lv < lh - 5) {
      for (let i = 1; i < floors; i++) {
        const line = Math.round((lh * i) / floors);
        if (Math.abs(lv - line) < 1) {
          col = id === 3 ? C.stone + 6 : C.wood + 3;
          if (Math.floor(lu) % 12 === 0) col = C.metal + 3;
          kind = 3;
        } else if (lv > line && lv < line + 2) {
          col = C.shadow + 1;
          kind = 3;
        }
      }
    }
    if (top && roofAbove > 1 && lh > 14) {
      if (Math.floor(lu) % 8 === 0 && lv < 6) {
        col = C.stone + 2;
        kind = 3;
      }
    }
    const cr = seed % 1000;
    if (cr < 240 && lv > 4 && lv < lh - 4 && lw > 8) {
      const len = 4 + (cr % 9);
      const cx = 3 + (cr % Math.max(1, Math.floor(lw) - 6));
      const yy = lv - 3;
      if (yy >= 0 && yy < len) {
        const jx = (Math.floor((yy * yy + cr) / 3) % 3) - 1;
        if (px === cx + jx || px === cx + jx + 1) {
          col = C.shadow + 1;
          kind = 4;
        }
      }
    }
    if (id !== 1 && (detailId(ids, w, h, x, y - 1) === 14 ||
        detailId(ids, w, h, x, y - 2) === 14)) {
      col = hash2(px + seed, py + seed) > 0.72 ? C.stone + 1 : C.shadow + 2;
      kind = 4;
    }
    if (id === 3 && lw > 18 && lh > 18) {
      const anchor = hash2(Math.floor(lu / 6) + seed + 31,
        Math.floor(lv / 6) + seed + 37);
      if (anchor > 0.975) { col = C.metal + 3; kind = 3; }
    }
    return { col: Math.max(1, Math.min(255, col)), kind: kind };
  }

  function paintProp(name, rot, opts) {
    const o = opts || {};
    const snow = !!o.snow;
    const ckey = name + ':' + rot + ':' + (snow ? 1 : 0);
    if (paintCache[ckey]) return paintCache[ckey];
    const meta = D.meta[name][String(rot)];
    const w = meta.size[0], h = meta.size[1];
    const ids = view(name, rot);
    const ib = new HK.IB(w, h);
    const normals = new Float32Array(w * h * 3);
    const faces = {};
    const floors = floorsForCastle(meta.spec);
    let masked = 0, painted = 0, snowPx = 0, snowSet = 0;
    let detailPx = 0, mossPx = 0, aoPx = 0, weatherPx = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const id = ids[i];
        if (!id) continue;
        masked++;
        faces[id] = (faces[id] || 0) + 1;
        const pick = pickPoly(name, rot, id, x + 0.5, y + 0.5);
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
        if (id === 1) {
          col = woodIndex(lu, lv, ndl, lw);
        } else if (id === 3) {
          if (Math.abs(nz) > 0.75) {
            col = slabIndex(lu, lv, ndl);
          } else if (name === 'chapel' || name === 'well_court') {
            col = rubbleIndex(lu, lv, ndl, lh);
          } else if (Math.min(lw, lh) < 12) {
            col = smallStone(lu, lv, ndl, lh);
          } else {
            col = ashlarIndex(lu, lv, ndl, lh,
              name === 'palas' ? 23 : (name === 'gatehouse' ? 29 : 11));
          }
        } else if (id === 4) {
          col = metalIndex(lu, lv, ndl);
        } else if (id === 8) {
          col = slabIndex(lu, lv, ndl);
        } else if (id === 9) {
          col = clothIndex(lu, lv, ndl);
        } else if (id === 11) {
          col = waterIndex(lu, lv, ndl);
        } else if (id === 13) {
          col = slitIndex(lu, lv, ndl, lw, lh);
        } else if (id === 14) {
          col = windowIndex(lu, lv, ndl, lw, lh);
        } else if (id === 15) {
          col = slateIndex(lu, lv, ndl);
        } else {
          col = C.metal + 2;
        }
        const det = detailWall(name, rot, ids, w, h, x, y, col, id, lu, lv,
          lw, lh, nx, ny, nz, floors);
        col = det.col;
        if (det.kind) {
          detailPx++;
          if (det.kind === 1) mossPx++;
          else if (det.kind === 2) aoPx++;
          else if (det.kind === 3) aoPx++;
          else weatherPx++;
        }
        if (nz > 0.38) snowPx++;
        if (snow && nz > 0.38 && id !== 13 && id !== 14) {
          const hh = hash2(x * 3 + 1, y * 5 + 7);
          const cov = Math.min(1, (nz - 0.30) * 2.4) * 0.9;
          if (hh < cov) {
            col = C.facade + 7;
            snowSet++;
          } else if (hh < cov + 0.10) {
            col = C.facade + 6;
            snowSet++;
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
      name: name, rot: rot, width: w, height: h, index: ib, mask: ids.slice(),
      normals: normals, meta: meta, metrics: {
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        outline: outline, faces: faces, snowPx: snowPx, snowSet: snowSet,
        detailPx: detailPx, mossPx: mossPx, aoPx: aoPx, weatherPx: weatherPx,
        snowOn: snow, hash: HK.hashBytes(ib.data)
      }
    };
    paintCache[ckey] = comp;
    return comp;
  }

  function lut() {
    if (!lutCache[state.palette]) {
      lutCache[state.palette] = HK.buildLUT(HK.palettes.get(state.palette));
    }
    return lutCache[state.palette];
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

  function maskData(comp) {
    const out = new Uint8ClampedArray(comp.width * comp.height * 4);
    for (let i = 0; i < comp.mask.length; i++) {
      const id = comp.mask[i];
      if (!id) continue;
      const c = MASK[id] || [240, 240, 240];
      out[i * 4] = c[0];
      out[i * 4 + 1] = c[1];
      out[i * 4 + 2] = c[2];
      out[i * 4 + 3] = 255;
    }
    return out;
  }

  function sunNow() {
    return HK.ephem.sunFor(state.time, state.doy);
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

  function renderRGBA(comp, mask) {
    if (state.normalView) return normalComp(comp);
    if (mask || state.masks) return maskData(comp);
    return litComp(comp);
  }

  function compCanvas(comp, mask) {
    const key = viewKey(mask);
    if (comp._canvas && comp._canvas.key === key) return comp._canvas.canvas;
    const c = comp._canvas ? comp._canvas.canvas : document.createElement('canvas');
    c.width = comp.width;
    c.height = comp.height;
    if (!comp._img) comp._img = new ImageData(comp.width, comp.height);
    comp._img.data.set(renderRGBA(comp, mask));
    c.getContext('2d').putImageData(comp._img, 0, 0);
    if (state.normalView && HK.Pipe && HK.Pipe.drawFaceIds) {
      HK.Pipe.drawFaceIds(c, comp);
    }
    comp._canvas = { key: key, canvas: c };
    return c;
  }

  function writeURL() {
    const u = new URLSearchParams(location.search);
    u.set('time', state.time.toFixed(2));
    u.set('doy', String(state.doy));
    if (state.masks) u.set('masks', '1'); else u.delete('masks');
    if (state.normalView) u.set('normalView', '1');
    else u.delete('normalView');
    try {
      history.replaceState(null, '', location.pathname + '?' + u.toString());
    } catch (e) {}
  }

  function spriteCanvas(comp, maxW, mask, maxH) {
    let scale = Math.max(1, Math.floor(maxW / comp.width));
    if (maxH) scale = Math.max(1, Math.min(scale,
      Math.floor(maxH / comp.height)));
    const out = document.createElement('canvas');
    out.width = comp.width * scale;
    out.height = comp.height * scale;
    const draw = (target) => {
      const src = compCanvas(comp, mask);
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

  function cardFor(name, rots, maxW, mask) {
    const card = document.createElement('div');
    card.className = 'card' + (state.zoom > 1 ? ' zoom' : '');
    const comp0 = paintProp(name, rots[0], { snow: state.snow });
    card.innerHTML = '<h2>' + NAMES[name] + ' · ' + name +
      '</h2><div class="meta">' + comp0.width + '×' + comp0.height +
      ' · ' + (comp0.metrics.coverage * 100).toFixed(0) +
      ' % · hash ' + comp0.metrics.hash + '</div>';
    const holder = document.createElement('div');
    holder.className = 'rots';
    holder.style.gridTemplateColumns = 'repeat(' + rots.length + ',1fr)';
    for (const rot of rots) {
      const comp = paintProp(name, rot, { snow: state.snow });
      const wrap = document.createElement('div');
      const label = document.createElement('div');
      label.className = 'rotlabel';
      label.textContent = rot + '°';
      wrap.appendChild(label);
      wrap.appendChild(spriteCanvas(comp, maxW, mask));
      holder.appendChild(wrap);
    }
    card.appendChild(holder);
    return card;
  }

  function heroCard() {
    const card = document.createElement('div');
    card.className = 'card hero';
    card.style.gridColumn = '1/-1';
    const name = state.asset;
    const comp = paintProp(name, state.rot, { snow: state.snow });
    const spec = comp.meta.spec;
    card.innerHTML = '<h2>' + NAMES[name] + ' · ' + name +
      '</h2><div class="meta">' + comp.width + '×' + comp.height +
      ' px · ' + spec.footprint[0] + '×' + spec.footprint[1] +
      ' m · ' + spec.height + ' m · hash ' + comp.metrics.hash +
      ' · ' + (comp.metrics.coverage * 100).toFixed(0) + ' % · ' +
      (state.snow ? 'Schnee' : 'Sommer') +
      (state.masks ? ' · Maske' : '') + '</div>';
    const holder = document.createElement('div');
    holder.className = 'heroimg';
    holder.appendChild(spriteCanvas(comp, 900 * state.zoom, state.masks,
      720 * state.zoom));
    card.appendChild(holder);
    const strip = document.createElement('div');
    strip.className = 'rots';
    for (const rot of ROTS) {
      const r = paintProp(name, rot, { snow: state.snow });
      const wrap = document.createElement('div');
      const label = document.createElement('div');
      label.className = 'rotlabel' + (rot === state.rot ? ' active' : '');
      label.textContent = rot + '°';
      wrap.appendChild(label);
      wrap.appendChild(spriteCanvas(r, 150 * state.zoom, state.masks));
      wrap.addEventListener('click', () => {
        state.rot = rot;
        buildGrid();
      });
      strip.appendChild(wrap);
    }
    card.appendChild(strip);
    return card;
  }

  function section(title) {
    const d = document.createElement('div');
    d.className = 'section';
    d.textContent = title;
    return d;
  }

  function updateStats() {
    const lines = [];
    lines.push(ASSETS.length + ' Bauwerke × 4 Rotationen');
    lines.push('Keep 5×5 · Palas 8×12 · Torhaus 4×2 · Kapelle 3×4');
    lines.push('Hofbrunnen 2×2 · Fahnen 1×1 · Mauer-Anschluss 4,8 m');
    lines.push('IDs: 1 Holz · 3 Stein · 4 Metall · 8 Wehrgang · 9 Tuch');
    lines.push('11 Wasser · 13 Schlitz · 14 Fenster · 15 Schiefer');
    lines.push('Zoom ' + state.zoom + '× · Schnee ' +
      (state.snow ? 'an' : 'aus') + ' · Palette ' + state.palette +
      (state.masks ? ' · Masken' : '') +
      (state.normalView ? ' · Normal-View' : ''));
    lines.push('Zeit ' + state.time.toFixed(2) + ' h · Tag ' + state.doy);
    $('stats').textContent = lines.join('\n');
  }

  function buildGrid() {
    const grid = $('grid');
    resetSlots();
    grid.innerHTML = '';
    if (state.shot && ASSETS.indexOf(state.shot) >= 0) {
      state.asset = state.shot;
      grid.appendChild(section('Detail · ' + NAMES[state.asset]));
      grid.appendChild(heroCard());
    } else if (state.shot === 'snow') {
      state.snow = true;
      grid.appendChild(section('Schnee · Keep / Palas / Torhaus / Kapelle'));
      for (const name of ['keep_roof', 'palas', 'gatehouse', 'chapel']) {
        grid.appendChild(cardFor(name, [state.rot], 300, state.masks));
      }
    } else if (state.shot === 'masks') {
      state.masks = true;
      grid.appendChild(section('ID-Masken · 4 Rotationen'));
      grid.appendChild(cardFor(state.asset, ROTS, 220, true));
    } else if (state.shot === 'overview') {
      grid.appendChild(section('Burgteile · Übersicht'));
      for (const name of ASSETS) {
        grid.appendChild(cardFor(name, [0], 260, state.masks));
      }
    } else {
      grid.appendChild(section('Bauwerk · Rotation · Palette · Schnee · Zoom'));
      grid.appendChild(heroCard());
      grid.appendChild(section('Alle Burgteile · 4 Rotationen'));
      for (const name of ASSETS) {
        grid.appendChild(cardFor(name, ROTS, 120 * state.zoom, state.masks));
      }
    }
    updateStats();
    measureVisible();
    scheduleTick();
  }

  function near(a, b, e) {
    return Math.abs(a - b) <= (e == null ? 0.011 : e);
  }

  function polyHasPoint(polys, x, y, tol) {
    for (const id in polys) {
      for (const poly of polys[id]) {
        for (const v of poly) {
          if (Math.abs(v[0] - x) <= tol && Math.abs(v[1] - y) <= tol) {
            return true;
          }
        }
      }
    }
    return false;
  }

  const SOCKET_COUNT = { keep: 4, keep_roof: 4, palas: 4, gatehouse: 2,
    chapel: 4 };

  function socketBad(name, meta, rot) {
    if (!SOCKET_COUNT[name]) return 0;
    const spec = meta.spec;
    const pts = meta.socket_points || [];
    const verts = meta.socket_vertices_px || [];
    const swap = rot === 90 || rot === 270;
    const hx = swap ? spec.socket_half[1] : spec.socket_half[0];
    const hy = swap ? spec.socket_half[0] : spec.socket_half[1];
    if (pts.length !== SOCKET_COUNT[name] || !verts.length) return 1;
    let bad = 0;
    for (const p of pts) {
      const ax = Math.abs(Math.abs(p[0]) - hx) < 0.011 &&
        Math.abs(p[1]) < 0.011;
      const ay = Math.abs(Math.abs(p[1]) - hy) < 0.011 &&
        Math.abs(p[0]) < 0.011;
      if (!(ax || ay) || Math.abs(p[2] - 4.8) > 0.011) bad++;
    }
    for (const p of verts) {
      if (!polyHasPoint(meta.faces_px, p[0], p[1], 0.03)) bad++;
    }
    return bad;
  }

  function footprintOk(size, fp, rot) {
    const swap = rot === 90 || rot === 270;
    return near(size[0], swap ? fp[1] : fp[0]) &&
      near(size[1], swap ? fp[0] : fp[1]);
  }

  function check(list, name, ok, detail) {
    list.push({ name: name, ok: !!ok, detail: detail });
  }

  function selftest() {
    const out = [];
    const expect = ASSETS.length * ROTS.length;
    let total = 0, badViews = 0, badSizes = 0, badCoverage = 0;
    let badNormals = 0, badFoot = 0, badHeight = 0, badSock = 0;
    let badSnow = 0, badDet = 0, badMask = 0;
    let detailViews = 0, detailPx = 0, mossPx = 0, aoPx = 0, weatherPx = 0;
    let gateVisible = false;
    const badRot = [];
    const specWrong = [];
    const hashes = {};
    for (const name of ASSETS) {
      const hs = [];
      for (const rot of ROTS) {
        const m = D.meta[name] && D.meta[name][String(rot)];
        const b64 = D.views[name] && D.views[name][String(rot)];
        if (!m || !b64) { badViews++; continue; }
        const rawLen = atob(b64).length;
        if (rawLen !== m.size[0] * m.size[1] || m.size[0] <= 0 ||
            m.size[1] <= 0) badSizes++;
        const comp = paintProp(name, rot, { snow: false });
        total++;
        if (Math.abs(comp.metrics.coverage - 1) > 0.001) badCoverage++;
        if (comp.metrics.detailPx > 0) detailViews++;
        detailPx += comp.metrics.detailPx;
        mossPx += comp.metrics.mossPx;
        aoPx += comp.metrics.aoPx;
        weatherPx += comp.metrics.weatherPx;
        if (!m.faces_normal || !m.faces_px) badNormals++;
        if (comp.width !== m.size[0] || comp.height !== m.size[1]) {
          badSizes++;
        }
        if (name === 'gatehouse' && comp.metrics.faces[1] &&
            comp.metrics.faces[4]) gateVisible = true;
        const compS = paintProp(name, rot, { snow: true });
        if (compS.metrics.hash === comp.metrics.hash ||
            compS.metrics.snowSet < 1) badSnow++;
        delete paintCache[name + ':' + rot + ':0'];
        const compD = paintProp(name, rot, { snow: false });
        if (compD.metrics.hash !== comp.metrics.hash) badDet++;
        hs.push(comp.metrics.hash);
        const aud = m.audit || {};
        const spec = m.spec || {};
        const size = aud.size || [0, 0, 0];
        if (!footprintOk(size, spec.footprint, rot)) badFoot++;
        if (!near(size[2], spec.height, 0.6)) badHeight++;
        badSock += socketBad(name, m, rot);
        if (comp.mask.length !== comp.width * comp.height) badMask++;
        for (let i = 0; i < comp.mask.length; i++) {
          const id = comp.mask[i];
          if (id && !MASK[id]) { badMask++; break; }
        }
        if (rot === 0) {
          const f = comp.metrics.faces;
          const bad = [];
          if (name === 'keep') {
            if (spec.roof !== 0 || !near(aud.walkway_z, 12.2) ||
                !f[8] || !f[14] || !f[3] || spec.merlons !== 20) bad.push('keep');
          }
          if (name === 'keep_roof') {
            if (!(spec.roof > 0) || !(aud.roof_z > 14) ||
                !f[15] || f[8] || !f[14]) bad.push('roof');
          }
          if (name === 'palas') {
            if (spec.footprint[0] !== 8 || spec.footprint[1] !== 12 ||
                !(aud.roof_z > 12) || !f[15] || !f[14]) bad.push('palas');
          }
          if (name === 'gatehouse') {
            if (spec.footprint[0] !== 4 || spec.footprint[1] !== 2 ||
                !m.faces_px['1'] || !m.faces_px['4'] ||
                !spec.drawbridge || !spec.portcullis ||
                !near(spec.arch_w, 2) || !near(spec.arch_h, 3.2) ||
                !near(spec.height, 7.95)) {
              bad.push('gate' + JSON.stringify([m.faces_px['1'].length,
                m.faces_px['4'].length, spec.arch_w, spec.arch_h,
                spec.height]));
            }
          }
          if (name === 'chapel') {
            if (spec.footprint[0] !== 3 || spec.footprint[1] !== 4 ||
                !f[15] || !f[14] || !(spec.height <= 10.2)) {
              bad.push('chapel');
            }
          }
          if (name === 'well_court') {
            if (spec.footprint[0] !== 2 || spec.footprint[1] !== 2 ||
                !f[11] || !f[15] || !f[3]) bad.push('well');
          }
          if (name === 'flag' || name === 'flag_long') {
            if (spec.footprint[0] !== 1 || spec.footprint[1] !== 1 ||
                !f[9] || !(spec.height > 6) || !f[1]) bad.push('flag');
          }
          if (bad.length) specWrong.push(name + ':' + bad.join(','));
        }
      }
      hashes[name] = hs;
      if (new Set(hs).size < ROTS.length) badRot.push(name);
    }
    check(out, expect + ' Ansichten (' + ASSETS.length + ' × 4)',
      total === expect && badViews === 0, [total, expect, badViews]);
    check(out, 'Masken 100 %, Rohgroessen stimmen',
      badCoverage === 0 && badMask === 0 && badSizes === 0,
      [badCoverage, badMask, badSizes]);
    check(out, 'Normalen/Polygone vorhanden', badNormals === 0, badNormals);
    check(out, 'Footprints exakt (audit == spec)',
      badFoot === 0, badFoot);
    check(out, 'Bauhoehen 12-15 m / Tor / Kapelle / Brunnen',
      badHeight === 0, badHeight);
    check(out, 'Mauer-Anschluss 4,8 m Seiten-Sockets',
      D.meta.walls && D.meta.walls.attach_height === 4.8 && badSock === 0,
      [D.meta.walls && D.meta.walls.attach_height, badSock]);
    check(out, 'Keep offen / Keep mit Schieferdach',
      specWrong.filter((s) => s.indexOf('keep') === 0 ||
        s.indexOf('roof') === 0).length === 0, specWrong);
    check(out, 'Palas/Halle 8x12 mit Dach und Fenstern',
      specWrong.filter((s) => s.indexOf('palas') === 0).length === 0,
      specWrong);
    check(out, 'Torhaus 4x2 mit Zugbruecke/Portcullis',
      specWrong.filter((s) => s.indexOf('gate') === 0).length === 0,
      specWrong);
    check(out, 'Zugbruecke/Portcullis in mind. 1 Rotation sichtbar',
      gateVisible, gateVisible);
    check(out, 'Kapelle / Brunnen / Fahnen',
      specWrong.filter((s) => s.indexOf('chapel') === 0 ||
        s.indexOf('well') === 0 || s.indexOf('flag') === 0).length === 0,
      specWrong);
    check(out, '4 Rotationen unterscheidbar', badRot.length === 0, badRot);
    check(out, 'Schnee veraendert alle Sprites', badSnow === 0, badSnow);
    check(out, 'Painter-Hash deterministisch', badDet === 0, badDet);
    const idBad = [];
    for (const n of ASSETS) {
      const f = paintProp(n, n === 'gatehouse' ? 90 : 0,
        { snow: false }).metrics.faces;
      let ok = false;
      if (n === 'gatehouse') ok = !!(f[3] && f[4] && f[1]);
      else if (n === 'flag' || n === 'flag_long') ok = !!(f[1] && f[9]);
      else if (n === 'well_court') ok = !!(f[3] && f[11] && f[15]);
      else ok = !!(f[3] && f[15]);
      if (!ok) idBad.push(n + ':' + JSON.stringify(f));
    }
    check(out, 'Schiefer/Stein/Metall/Fenster IDs vorhanden',
      idBad.length === 0, idBad);
    const sunProbe = paintProp('keep', 0, { snow: false });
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
    check(out, 'Detail-/AO-Pass (Sockel, Gesims, Moos, Risse)',
      detailViews >= 16 && detailPx > 0 && mossPx > 0 && aoPx > 0 &&
      weatherPx > 0, [detailViews, detailPx, mossPx, aoPx, weatherPx]);
    const openWall = ['keep', 'gatehouse'];
    const openHoles = ['well_court'];
    const audit = {
      normals_bad: 0, sliver: 0, zero_area: 0, duplicate_px: 0, holes: 0,
      faces_gap: 0, uv_missing: 0, depth_bad: 0, roof_px: 0, roof_down: 0,
      roof_slope: 0, door_px: 0, door_vertical: 0, wall_px: 0, inner_faces: 0
    };
    let strayHoles = 0;
    for (const name of ASSETS) {
      const wall = openWall.indexOf(name) >= 0 ? [] : [3];
      for (const rot of ROTS) {
        const a = HK.Pipe.auditView(D.meta[name][String(rot)],
          view(name, rot), { roof: [15], door: [1], wall: wall });
        for (const k of Object.keys(audit)) audit[k] += a[k];
        if (a.holes && openHoles.indexOf(name) < 0) strayHoles += a.holes;
      }
    }
    check(out, 'Normalen normiert (alle Assets)', audit.normals_bad === 0,
      audit.normals_bad);
    check(out, 'Keine Sliver/Nullflaechen', audit.sliver === 0 &&
      audit.zero_area === 0 && audit.duplicate_px === 0,
      [audit.sliver, audit.zero_area, audit.duplicate_px]);
    check(out, 'Dach up (Schiefer)', audit.roof_px > 0 &&
      audit.roof_down === 0 && audit.roof_slope > 0,
      [audit.roof_px, audit.roof_down, audit.roof_slope]);
    const nzSet = (name) => {
      const out = [];
      for (const rot of ROTS) {
        for (const n of (D.meta[name][String(rot)].faces_normal['15'] || [])) {
          out.push(Math.abs(n[2]));
        }
      }
      return out;
    };
    const nearV = (arr, v) => arr.some((x) => Math.abs(x - v) < 2e-3);
    const keepNz = nzSet('keep_roof');
    const chapelNz = nzSet('chapel');
    const palasNz = nzSet('palas');
    check(out, 'Pyramiden-/Giebel-Normale aus Geometrie',
      nearV(keepNz, 0.6931) && !nearV(keepNz, 0.7071) &&
      nearV(chapelNz, 0.6) && nearV(chapelNz, 0.3714) &&
      nearV(palasNz, 0.7071),
      [Array.from(new Set(keepNz.filter((x) => x > 0.05 && x < 0.95)))
        .map((x) => Math.round(x * 1e4) / 1e4),
       Array.from(new Set(chapelNz.filter((x) => x > 0.05 && x < 0.95)))
        .map((x) => Math.round(x * 1e4) / 1e4)]);
    check(out, 'Tuer/Portal separat/vertikal', audit.door_px > 0 &&
      audit.door_vertical > 0, [audit.door_px, audit.door_vertical]);
    check(out, 'Kein innerer Face / keine Durchsicht', audit.wall_px > 0 &&
      audit.inner_faces === 0 && audit.faces_gap === 0 &&
      audit.uv_missing === 0 && audit.depth_bad === 0 && strayHoles === 0,
      [audit.wall_px, audit.inner_faces, audit.faces_gap, audit.uv_missing,
       audit.depth_bad, strayHoles]);
    const ok = out.every((o) => o.ok);
    const box = $('selftest');
    box.className = ok ? 'ok' : 'bad';
    box.textContent = out.map((o) =>
      (o.ok ? 'PASS ' : 'FAIL ') + o.name +
      (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : '')).join('\n') +
      '\nCASTLE_ISO_' + (ok ? 'OK' : 'FAILED');
    return ok;
  }

  function init() {
    if (state.shot) document.body.classList.add('shot');
    if (state.shot === 'gatehouse' && !q.get('rot')) state.rot = 90;
    const assetSel = $('asset');
    for (const name of ASSETS) {
      const o = document.createElement('option');
      o.value = name;
      o.textContent = NAMES[name];
      if (name === state.asset) o.selected = true;
      assetSel.appendChild(o);
    }
    const rotSel = $('rotation');
    for (const rot of ROTS) {
      const o = document.createElement('option');
      o.value = String(rot);
      o.textContent = rot + '°';
      if (rot === state.rot) o.selected = true;
      rotSel.appendChild(o);
    }
    const palSel = $('palette');
    for (const p of HK.palettes.list()) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.id + ' ' + p.name;
      if (p.id === state.palette) o.selected = true;
      palSel.appendChild(o);
    }
    $('snow').checked = state.snow;
    $('masks').checked = state.masks;
    $('normalView').checked = state.normalView;
    $('time').value = String(state.time);
    $('doy').value = String(state.doy);
    $('timeOut').textContent = state.time.toFixed(1) + ' h';
    $('doyOut').textContent = 'Tag ' + state.doy;
    $('zoom').value = String(state.zoom);
    assetSel.addEventListener('change', () => {
      state.asset = assetSel.value; buildGrid();
    });
    rotSel.addEventListener('change', () => {
      state.rot = parseInt(rotSel.value, 10) || 0; buildGrid();
    });
    palSel.addEventListener('change', () => {
      state.palette = palSel.value;
      updateStats();
      markDirty();
    });
    $('snow').addEventListener('change', () => {
      state.snow = $('snow').checked; buildGrid();
    });
    $('masks').addEventListener('change', () => {
      state.masks = $('masks').checked;
      writeURL();
      buildGrid();
    });
    $('normalView').addEventListener('change', () => {
      state.normalView = $('normalView').checked;
      writeURL();
      buildGrid();
    });
    $('time').addEventListener('input', () => {
      state.time = parseFloat($('time').value) || 0;
      $('timeOut').textContent = state.time.toFixed(1) + ' h';
      writeURL();
      updateStats();
      markDirty();
    });
    $('doy').addEventListener('input', () => {
      state.doy = parseInt($('doy').value, 10) || 172;
      $('doyOut').textContent = 'Tag ' + state.doy;
      writeURL();
      updateStats();
      markDirty();
    });
    $('zoom').addEventListener('change', () => {
      state.zoom = Math.max(1, Math.min(3, parseInt($('zoom').value, 10) || 1));
      buildGrid();
    });
    $('rebuild').addEventListener('click', buildGrid);
    buildGrid();
    if (state.selftest) selftest();
  }

  window.HK_CASTLE = {
    paintProp: paintProp, state: state, selftest: selftest,
    renderNow: renderVisible, markDirty: markDirty
  };
  if (!window.HK_VIEWER) init();
})();
