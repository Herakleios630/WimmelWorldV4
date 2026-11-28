(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const B = HK.BANDS;
  const C = {
    outline: B.outline.start, wood: B.wood.start, stone: B.stone.start,
    metal: B.metal.start, facade: B.facade.start, roof: B.roof.start,
    straw: B.straw.start, glass: B.glass.start, beam: B.beam.start,
    earth: B.earth.start, shadow: B.shadow.start
  };
  const THATCH_BASE = {
    fresh: '#d8b46a',
    aged: '#967b58',
    old: '#574d45'
  };
  const THATCH_IDS = ['fresh', 'aged', 'old'];
  const THATCH_DEFAULT = 'fresh';
  const THATCH_RAMPS = {};
  for (const id of THATCH_IDS) {
    THATCH_RAMPS[id] = HK.ramp(THATCH_BASE[id], 8);
  }
  const HAY = HK.ramp('#d7a23a', 8);
  const ALL_ROTS = [0, 90, 180, 270];
  const DWELLINGS = {
    hut: true, farmhouse_s: true, farmhouse_l: true, longhouse: true,
    farm_L: true, farm_U: true
  };
  const WIN_W = 12;
  const WIN_H = 8;
  const STOREY_PX = 9 * 2.4;
  const WALL_SCALE = Math.hypot(16.0, 8.0);
  const BUILD_IDS = new Set([1, 3, 4, 20, 37, 40, 41, 43]);
  const PLATE_IDS = new Set([20]);
  const cache = {};

  function data() {
    return window.HK_FARM2_ISO || {};
  }

  function assetInfo(asset) {
    const all = (data().meta || {}).assets || {};
    return all[String(asset)] || null;
  }

  function assetMeta(asset, rot) {
    const info = assetInfo(asset);
    if (!info) return null;
    return (info.views || {})[String(rot)] || null;
  }

  function assets() {
    return Object.keys((data().meta || {}).assets || {});
  }

  function viewIds(asset, rot) {
    const key = String(asset) + ':' + String(rot);
    if (cache[key]) return cache[key];
    const src = data().views || {};
    const group = src[String(asset)] || {};
    const b64 = group[String(rot)];
    if (!b64) throw new Error('farm2 view missing: ' + key);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const m = assetMeta(asset, rot);
    if (!m || out.length !== m.size[0] * m.size[1]) {
      throw new Error('farm2 view size: ' + key);
    }
    cache[key] = out;
    return out;
  }

  function quadUV(poly, x, y) {
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const ax = Bv[0] - A[0], ay = Bv[1] - A[1];
    const bx = D[0] - A[0], by = D[1] - A[1];
    const det = ax * by - ay * bx;
    if (!det) return null;
    const dx = x - A[0], dy = y - A[1];
    const u = (dx * by - dy * bx) / det;
    const v = (dy * ax - dx * ay) / det;
    if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) return null;
    return { u: Math.min(1, Math.max(0, u)), v: Math.min(1, Math.max(0, v)),
      w: Math.hypot(ax, ay), h: Math.hypot(bx, by) };
  }

  function pointInPoly(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function pickPoly(polys, depths, fid, x, y) {
    const list = polys[String(fid)];
    if (!list) return null;
    const dl = (depths || {})[String(fid)] || [];
    let best = null, bestD = -Infinity;
    for (let i = 0; i < list.length; i++) {
      if (!pointInPoly(list[i], x, y)) continue;
      const d = dl[i] == null ? 0 : dl[i];
      if (d > bestD) { bestD = d; best = { poly: list[i], index: i }; }
    }
    if (!best && list.length) {
      let bestDist = Infinity;
      for (let i = 0; i < list.length; i++) {
        const poly = list[i];
        let cx = 0, cy = 0;
        for (const p of poly) { cx += p[0]; cy += p[1]; }
        cx /= poly.length; cy /= poly.length;
        const dist = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (dist < bestDist) { bestDist = dist; best = { poly: poly, index: i }; }
      }
    }
    return best;
  }

  function triangleUV(poly, x, y) {
    const A = poly[0], Bv = poly[1], Cv = poly[2];
    const det = (Bv[1] - Cv[1]) * (A[0] - Cv[0]) +
      (Cv[0] - Bv[0]) * (A[1] - Cv[1]);
    if (!det) return null;
    const l1 = ((Bv[1] - Cv[1]) * (x - Cv[0]) +
      (Cv[0] - Bv[0]) * (y - Cv[1])) / det;
    const l2 = ((Cv[1] - A[1]) * (x - Cv[0]) +
      (A[0] - Cv[0]) * (y - Cv[1])) / det;
    const l3 = 1 - l1 - l2;
    if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) return null;
    const baseLen = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
    const area2 = Math.abs((Bv[0] - A[0]) * (Cv[1] - A[1]) -
      (Bv[1] - A[1]) * (Cv[0] - A[0]));
    const height = area2 / Math.max(1, baseLen);
    const along = (l1 + l2) > 1e-6 ? l2 / (l1 + l2) : 0.5;
    return { s: along * baseLen, t: l3 * height,
      w: baseLen, h: height };
  }

  function stonePattern(px, py, w, h) {
    let v = C.stone + 3;
    const r = Math.floor(py / 3);
    if (py % 3 === 0) v = C.stone + 1;
    else if (py % 3 === 1) v = C.stone + 4;
    if ((px + (r % 2) * 3) % 7 === 0) v = C.stone + 2;
    if (px < 2 || px > w - 3) {
      v = (Math.floor(py / 5) % 2) ? C.stone + 6 : C.stone + 2;
    }
    if (py > h - 3) v = C.stone + 2;
    if ((px * 13 + py * 29) % 41 === 0) v = C.stone + 5;
    return v;
  }

  function woodPattern(px, py, w, h) {
    let v = C.wood + 3;
    if (py % 4 === 0) v = C.wood + 6;
    else if (py % 4 === 3) v = C.wood + 1;
    if (px % 11 === 0) v = C.wood + 2;
    if (px < 1 || px > w - 2) v = C.beam + 3;
    if (py > h - 3) v = C.beam + 2;
    return v;
  }

  function timberPattern(px, py, w, h) {
    let v = woodPattern(px, py, w, h);
    if (py < 3) v = C.stone + 2;
    if (px < 2 || px > w - 3) v = C.beam + 3;
    if (py % 9 === 0) v = C.beam + 2;
    return v;
  }

  function fachwerkPattern(px, py, w, h) {
    let v = C.facade + 3;
    if (py % 6 === 0) v = C.facade + 2;
    if (py < 2 || py > h - 3) v = C.beam + 3;
    if (Math.abs(py - h / 2) < 1.5) v = C.beam + 3;
    if (px < 2 || px > w - 3) v = C.beam + 3;
    if (Math.abs(px - w / 2) < 1) v = C.beam + 2;
    if (py > h / 2 &&
        Math.abs((px - w * 0.18) - (py - h * 0.85)) < 1.2) {
      v = C.beam + 2;
    }
    if (py > h / 2 &&
        Math.abs(((w - px) - w * 0.18) - (py - h * 0.85)) < 1.2) {
      v = C.beam + 2;
    }
    return v;
  }

  function windowIndex(px, py, wx, wy, ww, wh, winter) {
    if (px < wx - 1 || px > wx + ww || py < wy - 1 || py > wy + wh) {
      return -1;
    }
    if (py === wy + wh + 1) return C.stone + 5;
    const frame = px === wx || px === wx + ww - 1 ||
      py === wy || py === wy + wh - 1;
    if (frame) return C.wood + 2;
    const h = (px * 17 + py * 29 + wx * 13 + wy * 7) & 255;
    if (!winter) {
      let v = C.earth + 0;
      if (px === wx + Math.floor(ww / 2)) v = C.wood + 1;
      if (py === wy + Math.floor(wh / 2) && (h & 1) === 0) v = C.wood + 0;
      if (h % 7 === 0) v = C.earth + 1;
      return v;
    }
    let v = C.straw + 3;
    if (h % 4 === 0) v = C.straw + 5;
    if (h % 9 === 0) v = C.beam + 1;
    if ((px === wx + 1 || px === wx + ww - 2) && (h & 2)) {
      v = C.straw + 4;
    }
    if ((py === wy + 1 || py === wy + wh - 2) && h % 3 === 0) {
      v = C.straw + 6;
    }
    return v;
  }

  function strandHash(n, variant, seed) {
    let h = Math.imul(n + 1, 374761393) ^
      Math.imul(variant + 1, 668265263) ^
      Math.imul(seed + 1, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function reedIndex(s, t, w, h, role, variant, seed) {
    const vi = variant === 'fresh' ? 0 : (variant === 'aged' ? 1 : 2);
    if (role.indexOf('ridge') === 0) {
      const seg = parseInt(role.slice(-1), 10);
      const lv = [2, 3, 4, 3, 2][isNaN(seg) ? 2 : seg] || 3;
      const hh = strandHash(Math.floor(s), vi, seed);
      let v = C.roof + lv;
      if ((hh >>> 4) % 5 === 0) v = C.roof + Math.max(1, lv - 1);
      if (t < 1) v = C.roof + Math.max(1, lv - 1);
      return v;
    }
    const eave = role.indexOf('eave') === 0;
    const wob = Math.sin(t * 0.11 + s * 0.43 + vi * 1.7 + seed * 0.07);
    const sx = Math.floor(s + wob * 0.35);
    const hh = strandHash(sx, vi, seed);
    const lvl = 3 + (((hh >>> 3) + vi * 2) % 3);
    let v = C.roof + lvl;
    const phase = (hh >>> 7) % 4;
    const layerPos = t + phase * 0.45 + wob * 0.35;
    const layer = Math.floor(layerPos / 3.6);
    if ((layerPos - layer * 3.6) < 0.9) {
      v = C.roof + Math.max(1, lvl - 1);
    }
    if (t < 0.8) v = C.roof + Math.max(1, lvl - 1);
    if (eave) {
      const eh = strandHash(Math.floor(s), vi, seed);
      v = C.roof + 2 + ((eh >>> 4) % 3);
      const fray = 1 + ((eh >>> 6) % 2);
      if (t > h - fray) v = C.roof + ((eh >>> 2) % 2);
      if (t < 0.8) v = C.roof + Math.max(1, 2 + ((eh >>> 3) % 2));
    }
    return v;
  }

  function hayIndex(pick, x, y) {
    if (!pick || !pick.poly) return C.straw + 3;
    const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
    if (!uv) return C.straw + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    if (s < 1 || s > w - 2 || t < 1 || t > h - 2) return C.beam + 2;
    let v = C.straw + 3;
    if ((Math.floor(s / 2) + Math.floor(t / 2)) % 3 === 0) v = C.straw + 5;
    if ((Math.floor(s) * 7 + Math.floor(t) * 13) % 11 === 0) {
      v = C.straw + 6;
    }
    if (t > h * 0.65) v = C.straw + 4;
    return v;
  }

  function doorIndex(pick, x, y) {
    if (!pick || !pick.poly) return C.wood + 1;
    const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
    if (!uv) return C.wood + 1;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    if (s < 1 || s > w - 2 || t < 1 || t > h - 2) return C.stone + 1;
    let v = C.wood + 3;
    if (Math.floor(s / 3) % 2 === 0) v = C.wood + 1;
    if (Math.abs(s - w / 2) < 0.6) v = C.beam + 2;
    if (t > h - 2) v = C.beam + 3;
    if (s > w * 0.72 && t > h * 0.42 && t < h * 0.58) {
      v = C.metal + 5;
    }
    return v;
  }

  function gateIndex(pick, x, y) {
    if (!pick || !pick.poly) return C.wood + 1;
    const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
    if (!uv) return C.wood + 1;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    let v = (Math.floor(s / 4) % 2 === 0) ? C.wood + 3 : C.wood + 1;
    const d1 = Math.abs((s - w * 0.12) - (t - h * 0.88));
    const d2 = Math.abs(((w - s) - w * 0.12) - (t - h * 0.88));
    if (d1 < 1.4 || d2 < 1.4) v = C.beam + 1;
    if (s < 2 || s > w - 3) v = C.beam + 2;
    if (t > h - 3) v = C.beam + 2;
    if (t < 1) v = C.stone + 2;
    if (t > h * 0.20 && t < h * 0.28 && s < w * 0.16) v = C.metal + 3;
    if (t > h * 0.68 && t < h * 0.76 && s < w * 0.16) v = C.metal + 3;
    return v;
  }

  function metalIndex(s, t, w, h) {
    let v = C.metal + 3;
    if (t < 1 || t > h - 2) v = C.metal + 5;
    if (Math.floor(s / 3) % 2 === 0) v = C.metal + 2;
    if (s < 1 || s > w - 2) v = C.metal + 1;
    return v;
  }

  function groundIndex(s, t, w, h) {
    const px = Math.floor(s), py = Math.floor(t);
    let v = C.earth + 3;
    if ((px * 7 + py * 11) % 17 === 0) v = C.earth + 5;
    if ((px + py * 3) % 13 === 0) v = C.earth + 1;
    if (px < 2 || py < 2 || px > w - 3 || py > h - 3) v = C.stone + 1;
    return v;
  }

  function gableBaseIndex(kind, s, t, w, h) {
    const px = Math.floor(s), py = Math.floor(t);
    let v;
    if (kind === 'farmhouse') v = fachwerkPattern(px, py, w, h);
    else if (kind === 'barn') v = timberPattern(px, py, w, h);
    else v = woodPattern(px, py, w, h);
    if (py < 1 || py > h - 2) v = C.beam + 3;
    return v;
  }

  function gableIndex(s, t, w, h, kind) {
    const px = Math.floor(s), py = Math.floor(t);
    let v;
    if (kind === 'farmhouse') v = fachwerkPattern(px, py, w, h);
    else if (kind === 'barn') v = timberPattern(px, py, w, h);
    else v = woodPattern(px, py, w, h);
    if (t < 2) v = C.beam + 3;
    const half = w / 2;
    const left = half * (t / Math.max(1, h));
    const right = w - left;
    if (Math.abs(s - left) < 1.4 || Math.abs(s - right) < 1.4) {
      v = C.beam + 2;
    }
    if (Math.abs(s - half) < 1) v = C.beam + 3;
    return v;
  }

  function familyOf(role) {
    if (role === 'wall_south_lo' || role === 'wall_south_up' ||
        role === 'wall_north_lo' || role === 'wall_north_up') {
      return 'fb';
    }
    return 'side';
  }

  function storeyOf(kind, role) {
    if (kind === 'hut') return role.indexOf('_up') >= 0 ? 0 : -1;
    if (kind === 'farmhouse') return role.indexOf('_lo') >= 0 ? 0 : 1;
    return -1;
  }

  function windowPlan(kind, family, sw, seed, asset) {
    const rng = HK.mulberry32(HK.hashString(
      String(seed) + '|' + asset + '|win|' + family));
    if (kind === 'hut') {
      if (family === 'fb') {
        const j = Math.round((rng() - 0.5) * 2);
        return [Math.round(sw * 0.5 - WIN_W * 0.5 + j)];
      }
      return [Math.round(sw * 0.5 - WIN_W * 0.5 + (rng() - 0.5) * 8)];
    }
    if (kind === 'farmhouse') {
      if (family === 'fb') {
        const j = Math.round((rng() - 0.5) * 2);
        return [Math.round(sw * 0.30 - WIN_W * 0.5 + j),
                Math.round(sw * 0.70 - WIN_W * 0.5 - j)];
      }
      return [Math.round(sw * 0.5 - WIN_W * 0.5 + (rng() - 0.5) * 8)];
    }
    return [];
  }

  function windowY(kind) {
    return 6;
  }

  function overlaps(x, w, rect) {
    return rect && x < rect.x + rect.w + 1 && x + w > rect.x - 1;
  }

  function wallWindowVisible(poly, pi, fid, polys, depths, ids, W, H,
    wx, wy, ww, wh, sw, sh) {
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const corner = (sx, sy) => {
      const u = sx / sw, v = sy / sh;
      return [A[0] + u * (Bv[0] - A[0]) + v * (D[0] - A[0]),
        A[1] + u * (Bv[1] - A[1]) + v * (D[1] - A[1])];
    };
    const pts = [corner(wx, wy), corner(wx + ww, wy),
      corner(wx, wy + wh), corner(wx + ww, wy + wh)];
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const pt of pts) {
      x0 = Math.min(x0, pt[0]); x1 = Math.max(x1, pt[0]);
      y0 = Math.min(y0, pt[1]); y1 = Math.max(y1, pt[1]);
    }
    x0 = Math.max(0, Math.floor(x0) - 1);
    x1 = Math.min(W - 1, Math.ceil(x1) + 1);
    y0 = Math.max(0, Math.floor(y0) - 1);
    y1 = Math.min(H - 1, Math.ceil(y1) + 1);
    let expected = 0, visible = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const uv = quadUV(poly, x + 0.5, y + 0.5);
        if (!uv) continue;
        const s = uv.u * sw, t = uv.v * sh;
        if (s < wx - 0.01 || s > wx + ww + 0.01 ||
            t < wy - 0.01 || t > wy + wh + 0.01) continue;
        expected++;
        if (ids[y * W + x] !== fid) continue;
        const pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
        if (pick && pick.index === pi) visible++;
      }
    }
    return { expected: expected, visible: visible,
      ok: expected >= 10 && visible >= expected - 1 };
  }

  function wallWindowsFor(asset, kind, fid, poly, pi, roles, polys, depths,
    ids, W, H, seed, doorRect, gateRect, winter) {
    if (!DWELLINGS[asset]) return [];
    const role = (roles[String(fid)] || [])[pi];
    if (!role || role.indexOf('wall_') !== 0) return [];
    const storey = storeyOf(kind, role);
    if (storey < 0) return [];
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const sw = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
    const sh = Math.hypot(D[0] - A[0], D[1] - A[1]);
    if (sh < 12) return [];
    const wy = windowY(kind);
    if (wy + WIN_H > sh - 1) return [];
    const family = familyOf(role);
    const fb = family === 'fb';
    const plan = windowPlan(kind, family, sw, seed, asset);
    const margin = fb ? 0.8 * WALL_SCALE : 2;
    const placed = [];
    const out = [];
    for (const rawX of plan) {
      let wx = Math.max(Math.ceil(margin),
        Math.min(Math.floor(sw - WIN_W - margin), rawX));
      if (fb && doorRect &&
          wx < doorRect.x + doorRect.w && wx + WIN_W > doorRect.x) {
        const lx = doorRect.x - WIN_W;
        const rx = doorRect.x + doorRect.w;
        const lOk = lx >= margin && lx + WIN_W <= sw - margin;
        const rOk = rx >= margin && rx + WIN_W <= sw - margin;
        if (lOk && (!rOk || Math.abs(lx - wx) <= Math.abs(rx - wx))) {
          wx = lx;
        } else if (rOk) {
          wx = rx;
        }
      }
      let close = false;
      for (const cx of placed) {
        if (Math.abs(cx - wx) < WIN_W + 2) { close = true; break; }
      }
      if (close) continue;
      const vis = wallWindowVisible(poly, pi, fid, polys, depths, ids,
        W, H, wx, wy, WIN_W, WIN_H, sw, sh);
      if (!vis.ok) continue;
      out.push({ fid: fid, role: role, poly: pi, x: wx, y: wy,
        w: WIN_W, h: WIN_H, storey: storey, family: family,
        style: winter ? 'straw' : 'dark',
        expected: vis.expected, visible: vis.visible });
      placed.push(wx);
    }
    return out;
  }

  function wallIndex(asset, kind, fid, role, s, t, w, h, wins, winter) {
    const px = Math.floor(s), py = Math.floor(t);
    let v;
    if (fid === 3) {
      v = stonePattern(px, py, w, h);
    } else if (kind === 'farmhouse' && role.indexOf('_up') >= 0) {
      v = fachwerkPattern(px, py, w, h);
    } else if (kind === 'barn') {
      v = timberPattern(px, py, w, h);
    } else if (kind === 'stable') {
      v = woodPattern(px, py, w, h);
    } else {
      v = woodPattern(px, py, w, h);
    }
    if (wins) {
      for (const win of wins) {
        const wv = windowIndex(px, py, win.x, win.y, win.w, win.h, winter);
        if (wv >= 0) { v = wv; break; }
      }
    }
    return v;
  }

  function chimneyIndex(pick, x, y) {
    const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.stone + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    let v = stonePattern(Math.floor(s), Math.floor(t), uv.w, uv.h);
    if (t > uv.h - 2) v = C.metal + 1;
    return v;
  }

  function postIndex(pick, x, y) {
    const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.wood + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    let v = woodPattern(Math.floor(s), Math.floor(t), uv.w, uv.h);
    if (s < 1 || s > uv.w - 2) v = C.beam + 3;
    if ((Math.floor(s) + Math.floor(t)) % 9 === 0) v = C.wood + 5;
    return v;
  }

  function beamIndex(pick, x, y) {
    const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
    if (!uv) return C.beam + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    let v = C.beam + 3;
    if (t % 4 === 0) v = C.beam + 1;
    if (s < 1 || s > uv.w - 2) v = C.wood + 2;
    return v;
  }

  function propIndex(fid, role, x, y, pick, thatch, seed) {
    if (fid === 43) {
      const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
      if (!uv) return C.roof + 3;
      return reedIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h, role,
        thatch, seed);
    }
    if (fid === 37) return doorIndex(pick, x, y);
    if (fid === 40) return gateIndex(pick, x, y);
    if (fid === 41) return hayIndex(pick, x, y);
    if (fid === 4) {
      const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
      if (!uv) return C.metal + 3;
      return metalIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h);
    }
    if (fid === 3 && role === 'chimney') return chimneyIndex(pick, x, y);
    if (fid === 1 && role === 'post') return postIndex(pick, x, y);
    if (fid === 1 && role === 'beam') return beamIndex(pick, x, y);
    return C.facade + 3;
  }

  function paint(opts) {
    const o = opts || {};
    const list = assets();
    let asset = o.asset ? String(o.asset) : list[0];
    if (!assetInfo(asset)) asset = list[0];
    const info = assetInfo(asset);
    const kind = info.type || info.kind;
    const rot = ALL_ROTS.indexOf(o.rot) >= 0 ? o.rot : 0;
    const seed = o.seed == null ? 1 : (o.seed | 0);
    const winter = !!(o.snow || o.winter);
    const metaThatch = (data().meta || {}).thatch || {};
    const variants = metaThatch.variants || THATCH_IDS;
    let thatch = o.thatch ? String(o.thatch).toLowerCase()
      : (metaThatch.default || THATCH_DEFAULT);
    if (variants.indexOf(thatch) < 0) thatch = variants[0] || THATCH_DEFAULT;
    const m = assetMeta(asset, rot);
    if (!m) throw new Error('no farm2 meta for ' + asset + '/' + rot);
    const storeys = m.storeys | 0;
    const ids = viewIds(asset, rot);
    const w = m.size[0], h = m.size[1];
    const ib = new HK.IB(w, h);
    const polys = m.faces_px || {};
    const depths = m.faces_depth || {};
    const roles = m.faces_role || {};
    const faceNormals = m.faces_normal || {};
    const doorRect = m.door_uv
      ? { x: m.door_uv[0], w: m.door_uv[2], h: m.door_uv[3] } : null;
    const gateRect = m.barn_door_uv
      ? { x: m.barn_door_uv[0], w: m.barn_door_uv[2], h: m.barn_door_uv[3] }
      : null;
    const faces = {};
    const normalsArr = new Float32Array(w * h * 3);
    const emissive = new Uint8Array(w * h);
    const wallWindows = {};
    const allWindows = [];
    let doorPixels = 0;
    let gatePixels = 0;
    let hayPixels = 0;
    let reedPixels = 0;
    let glassPixels = 0;
    for (const fid of [1, 3]) {
      const listF = polys[String(fid)] || [];
      for (let pi = 0; pi < listF.length; pi++) {
        const wins = wallWindowsFor(asset, kind, fid, listF[pi], pi,
          roles, polys, depths, ids, w, h, seed, doorRect, gateRect,
          winter);
        if (wins.length) {
          wallWindows[fid + ':' + pi] = wins;
          allWindows.push.apply(allWindows, wins);
        }
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const fid = ids[i];
        if (!fid) continue;
        faces[fid] = (faces[fid] || 0) + 1;
        let v = C.facade + 3;
        let pick = null;
        if (fid === 20) {
          v = groundIndex(x, y, w, h);
        } else {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          const role = pick ? ((roles[String(fid)] || [])[pick.index] || '')
            : '';
          if (fid === 43 || fid === 37 || fid === 40 || fid === 41 ||
              fid === 4 || (fid === 3 && role === 'chimney') ||
              (fid === 1 && (role === 'post' || role === 'beam'))) {
            v = propIndex(fid, role, x, y, pick, thatch, seed);
          } else if (fid === 1 || fid === 3) {
            const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
            if (uv) {
              const s = uv.u * uv.w, t = uv.v * uv.h;
              if (role.indexOf('barge') === 0) {
                v = beamIndex(pick, x, y);
              } else if (role.indexOf('barn_gable_base_') === 0 ||
                  role.indexOf('stable_gable_base_') === 0) {
                const wk = role.indexOf('barn_') === 0 ? 'barn' : 'stable';
                v = gableBaseIndex(wk, s, t, uv.w, uv.h);
              } else if (role.indexOf('barn_gable_') === 0 ||
                  role.indexOf('stable_gable_') === 0) {
                const wk = role.indexOf('barn_') === 0 ? 'barn' : 'stable';
                v = gableIndex(s, t, uv.w, uv.h, wk);
              } else if (role.indexOf('barn_wall_') === 0 ||
                  role.indexOf('stable_wall_') === 0) {
                const wk = role.indexOf('barn_') === 0 ? 'barn' : 'stable';
                const baseRole = role.replace(/^(barn|stable)_/, '');
                v = wallIndex(asset, wk, fid, baseRole, s, t, uv.w, uv.h,
                  null, winter);
              } else if (role.indexOf('gable_base_') === 0) {
                v = gableBaseIndex(kind, s, t, uv.w, uv.h);
              } else if (role.indexOf('gable_') === 0) {
                v = gableIndex(s, t, uv.w, uv.h, kind);
              } else if (role.indexOf('wall_') === 0) {
                const key = pick ? wallWindows[fid + ':' + pick.index] : null;
                v = wallIndex(asset, kind, fid, role, s, t, uv.w, uv.h,
                  key, winter);
                if (key) {
                  for (const win of key) {
                    if (s > win.x && s < win.x + win.w - 1 &&
                        t > win.y && t < win.y + win.h - 1) {
                      emissive[i] = winter ? 2 : 1;
                      break;
                    }
                  }
                }
              } else {
                v = fid === 3 ? C.stone + 3 : C.wood + 3;
              }
            }
          }
        }
        if (fid === 37) doorPixels++;
        if (fid === 40) gatePixels++;
        if (fid === 41) hayPixels++;
        if (fid === 43) reedPixels++;
        ib.data[i] = v;
        let nx = 0.0, ny = 0.0, nz = 1.0;
        const fn = faceNormals[String(fid)];
        if (fid !== 20 && fn && pick && fn[pick.index]) {
          nx = fn[pick.index][0];
          ny = fn[pick.index][1];
          nz = fn[pick.index][2];
        }
        normalsArr[i * 3] = nx;
        normalsArr[i * 3 + 1] = ny;
        normalsArr[i * 3 + 2] = nz;
        if (v >= C.glass && v < C.glass + 8) glassPixels++;
      }
    }
    const base = ib.data.slice();
    let outline = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (ids[i] !== 0 && !PLATE_IDS.has(ids[i])) continue;
        const near = (x > 0 && BUILD_IDS.has(ids[i - 1])) ||
          (x < w - 1 && BUILD_IDS.has(ids[i + 1])) ||
          (y > 0 && BUILD_IDS.has(ids[i - w])) ||
          (y < h - 1 && BUILD_IDS.has(ids[i + w]));
        if (near) {
          ib.data[i] = C.outline + 2;
          outline++;
          normalsArr[i * 3] = 0.0;
          normalsArr[i * 3 + 1] = 0.0;
          normalsArr[i * 3 + 2] = 1.0;
        }
      }
    }
    let masked = 0, painted = 0;
    for (let i = 0; i < ids.length; i++) {
      if (ids[i]) { masked++; if (base[i]) painted++; }
    }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!BUILD_IDS.has(ids[y * w + x])) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    const dwelling = !!DWELLINGS[asset];
    const frontN = dwelling
      ? windowPlan(kind, 'fb', m.footprint[0] * WALL_SCALE, seed, asset).length
      : 0;
    const sideN = dwelling
      ? windowPlan(kind, 'side', m.footprint[1] * WALL_SCALE, seed, asset).length
      : 0;
    const bands = HK.bandsUsed(ib.histogram()).length;
    return {
      asset: asset, kind: kind, footprint: m.footprint,
      storeys: storeys, rot: rot, thatch: thatch, winter: winter,
      width: w, height: h,
      ids: ids, base: base, index: ib, outline: outline,
      normals: normalsArr, emissive: emissive, windows: allWindows,
      pattern: { w: WIN_W, h: WIN_H, front: frontN, back: frontN,
        east: sideN, west: sideN, style: winter ? 'straw' : 'dark' },
      door: {
        id: 37, fid: 1, rect: m.door_uv || null,
        tile: m.door_tile || null, dir: m.door_dir || null,
        pixels: doorPixels, visible: doorPixels > 0
      },
      barnDoor: { pixels: gatePixels, visible: gatePixels > 0 },
      hay: { pixels: hayPixels, visible: hayPixels > 0 },
      reed: { pixels: reedPixels, visible: reedPixels > 0 },
      smoke: {
        enabled: dwelling,
        anchor: (dwelling && m.chimney && m.chimney.anchor_px)
          ? m.chimney.anchor_px : null
      },
      metrics: {
        sprite: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        faces: faces, bands: bands, scene: m, thatch: thatch,
        winter: winter, glass: glassPixels,
        hash: HK.hashBytes(ib.data),
        chimney: m.chimney || null,
        barnDoor: { pixels: gatePixels },
        hay: { pixels: hayPixels },
        reed: { pixels: reedPixels }
      }
    };
  }

  HK.farm2iso = {
    paint: paint, viewIds: viewIds, meta: assetMeta, info: assetInfo,
    assets: assets, hayRamp: HAY,
    thatch: { variants: THATCH_IDS, default: THATCH_DEFAULT },
    thatchRamp: id => THATCH_RAMPS[id] || THATCH_RAMPS[THATCH_DEFAULT],
    dwellings: Object.keys(DWELLINGS), win: [WIN_W, WIN_H],
    snow: { nz: 0.38, tilt: 0.35, threshold: 0.20 }
  };
})();
