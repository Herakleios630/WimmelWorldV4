(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const B = HK.BANDS;
  const C = {
    wood: B.wood.start, stone: B.stone.start, metal: B.metal.start,
    facade: B.facade.start, roof: B.roof.start, glass: B.glass.start,
    foliage: B.foliage.start, earth: B.earth.start, cloth: B.cloth.start,
    shadow: B.shadow.start, beam: B.beam.start, straw: B.straw.start
  };
  const BUILD_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 34, 37, 40, 41]);
  const PLATE_IDS = new Set([20]);
  const ALL_ROTS = [0, 90, 180, 270];
  const ALL_STYLES = ['fachwerk', 'stone', 'wood', 'mixed'];
  const STOREY_PX = 9 * 2.4;
  const WIN_W = 8;
  const WIN_H = 9;
  const SMALL_W = 6;
  const SMALL_H = 7;
  const WALL_SCALE = Math.hypot(16.0, 8.0);
  const cache = {};

  function data() {
    return window.HK_FARM_ISO || {};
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

  function kinds() {
    const out = {};
    for (const a of assets()) {
      const info = assetInfo(a);
      if (info) out[a] = info.kind;
    }
    return out;
  }

  function mixedAllowed(storeys) {
    return (storeys | 0) >= 2;
  }

  function viewIds(asset, rot) {
    const key = String(asset) + ':' + String(rot);
    if (cache[key]) return cache[key];
    const src = data().views || {};
    const group = src[String(asset)] || {};
    const b64 = group[String(rot)];
    if (!b64) throw new Error('farm view missing: ' + key);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const m = assetMeta(asset, rot);
    if (!m || out.length !== m.size[0] * m.size[1]) {
      throw new Error('farm view size: ' + key);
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
    if (px < 3 || px > w - 4) {
      v = (Math.floor(py / 6) % 2) ? C.stone + 6 : C.stone + 2;
    }
    if (py > h - 4) v = C.stone + 2;
    if ((px * 13 + py * 29) % 41 === 0) v = C.stone + 5;
    return v;
  }

  function woodPattern(px, py, w, h) {
    let v = C.wood + 3;
    if (py % 4 === 0) v = C.wood + 6;
    else if (py % 4 === 3) v = C.wood + 1;
    if (px % 11 === 0) v = C.wood + 2;
    if (px < 2 || px > w - 3) v = C.wood + 5;
    if (py > h - 4) v = C.stone + 2;
    return v;
  }

  function fachwerkPattern(px, py, w, h, noTop) {
    let v = C.facade + 3;
    if (py % 6 === 0) v = C.facade + 2;
    if (py < 2 || (!noTop && py > h - 3)) v = C.beam + 3;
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

  function timberPattern(px, py, w, h) {
    let v = woodPattern(px, py, w, h);
    if (py < 4) v = stonePattern(px, py, w, h);
    if (px < 2 || px > w - 3) v = C.beam + 3;
    if (py > h - 3) v = C.beam + 3;
    return v;
  }

  function windowIndex(px, py, wx, wy, ww, wh) {
    if (px < wx - 1 || px > wx + ww || py < wy - 1 || py > wy + wh) {
      return -1;
    }
    let v = C.stone + 1;
    if (px > wx && px < wx + ww && py > wy && py < wy + wh) {
      v = C.wood + 1;
      if (px > wx + 1 && px < wx + ww - 1 &&
          py > wy + 1 && py < wy + wh - 1) {
        v = C.glass + 3;
        if (px === wx + 1 || py === wy + 1) v = C.glass + 5;
        if (px === wx + Math.floor(ww / 2)) v = C.wood + 2;
      }
    }
    if (py === wy + wh + 1) v = C.stone + 5;
    return v;
  }

  function doorIndex(px, py, dx, dw, dh) {
    if (px < dx - 1 || px > dx + dw || py > dh + 1) return -1;
    let v = C.stone + 1;
    if (px > dx && px < dx + dw && py <= dh) {
      v = C.wood + 3;
      if (px % 3 === 0) v = C.wood + 1;
      if (px === dx + dw - 3 && py > dh * 0.4 && py < dh * 0.6) {
        v = C.metal + 5;
      }
    }
    if (py === dh + 1) v = C.stone + 5;
    if (py === 0) v = C.stone + 2;
    return v;
  }

  function bandStone(v) {
    return v >= C.stone && v < C.stone + 8;
  }

  function bandUpper(v) {
    return (v >= C.beam && v < C.beam + 8) ||
      (v >= C.facade && v < C.facade + 8);
  }

  function houseWallIndex(s, t, w, h, style, storeys, fid, wins, door) {
    const px = Math.floor(s), py = Math.floor(t);
    const storey = Math.max(0, Math.min(storeys - 1,
      Math.floor(py / STOREY_PX)));
    let v;
    if (style === 'stone') {
      v = stonePattern(px, py, w, h);
    } else if (style === 'wood') {
      v = woodPattern(px, py, w, h);
    } else if (style === 'fachwerk') {
      v = fachwerkPattern(px, py, w, h, false);
      if (py > h - 2) v = C.stone + 2;
    } else if (style === 'mixed') {
      if (storeys < 2) {
        v = stonePattern(px, py, w, h);
      } else if (storey === 0) {
        v = stonePattern(px, py, w, h);
      } else {
        v = fachwerkPattern(px, py, w, h, false);
        if (Math.abs(t - storey * STOREY_PX) < 1.2) v = C.beam + 3;
      }
      if (py > h - 2) v = C.stone + 2;
    } else {
      v = C.facade + 3;
    }
    if (wins) {
      for (const win of wins) {
        const wv = windowIndex(px, py, win.x, win.y, win.w, win.h);
        if (wv >= 0) { v = wv; break; }
      }
    }
    if (fid === 1 && door) {
      const dv = doorIndex(px, py, door.x, door.w, door.h);
      if (dv >= 0) v = dv;
    }
    return v;
  }

  function timberWallIndex(s, t, w, h, wins) {
    const px = Math.floor(s), py = Math.floor(t);
    let v = timberPattern(px, py, w, h);
    if (wins) {
      for (const win of wins) {
        const wv = windowIndex(px, py, win.x, win.y, win.w, win.h);
        if (wv >= 0) { v = wv; break; }
      }
    }
    return v;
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
      ok: expected >= 12 && visible >= expected - 1 };
  }

  function windowRng(seed, key) {
    return HK.mulberry32(HK.hashString(String(seed) + '|' + String(key)));
  }

  function houseColumns(fid, sw, seed, asset) {
    const rng = windowRng(seed, asset + '|housecols|' + fid);
    if (fid === 1) {
      const jit = (rng() - 0.5) * 2.4;
      const base = [0.05, 0.205, 0.68, 0.835];
      return base.map(f => Math.round(sw * f + jit + (rng() - 0.5) * 1.6));
    }
    if (fid === 2) {
      const n = 4;
      const margin = 4 + Math.floor(rng() * 4);
      const gap = (sw - 2 * margin - n * WIN_W) / (n - 1);
      const xs = [];
      for (let i = 0; i < n; i++) {
        xs.push(Math.round(margin + i * (WIN_W + gap)));
      }
      return xs;
    }
    const jit = (rng() - 0.5) * 4.0;
    return [0.30, 0.64].map(f => Math.round(sw * f + jit));
  }

  function smallColumns(asset, fid, sw, seed) {
    const rng = windowRng(seed, asset + '|smallcols|' + fid);
    const frac = fid === 1 ? 0.10 : (asset === 'barn' ? 0.28 : 0.30);
    return [Math.round(sw * (frac + (rng() - 0.5) * 0.02))];
  }

  function windowPlan(asset, kind, fid, sw, seed) {
    if (kind === 'house') {
      return { w: WIN_W, h: WIN_H, xs: houseColumns(fid, sw, seed, asset) };
    }
    return { w: SMALL_W, h: SMALL_H,
      xs: smallColumns(asset, fid, sw, seed) };
  }

  function windowY(kind, storey) {
    if (kind === 'house') return Math.round(storey * STOREY_PX + 6);
    return kind === 'barn' ? 12 : 10;
  }

  function faceHasWindow(asset, kind, fid) {
    if (kind === 'house') return true;
    if (asset === 'barn') return fid === 1 || fid === 3;
    if (asset === 'shed') return fid === 3;
    return false;
  }

  function wallWindowsFor(asset, kind, fid, poly, pi, polys, depths, ids,
    W, H, seed, storeys, door, barnDoor) {
    if (!faceHasWindow(asset, kind, fid)) return [];
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const sw = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
    const sh = Math.hypot(D[0] - A[0], D[1] - A[1]);
    if (sh < 16) return [];
    const plan = windowPlan(asset, kind, fid, sw, seed);
    const out = [];
    const doorRect = (kind === 'house' && fid === 1 && door)
      ? [door.x - 1, door.x + door.w + 1] : null;
    const barnRect = (fid === 1 && barnDoor)
      ? [barnDoor[0] - 1, barnDoor[0] + barnDoor[2] + 1] : null;
    for (let storey = 0; storey < storeys; storey++) {
      const wy = windowY(kind, storey);
      if (wy + plan.h > sh - 1) continue;
      const activeDoor = (fid === 1 && storey === 0) ? doorRect : null;
      let xs = plan.xs.slice();
      if (activeDoor) {
        xs = xs.filter(x =>
          !(x < activeDoor[1] && x + plan.w > activeDoor[0]));
      }
      if (barnRect && kind !== 'house') {
        xs = xs.filter(x =>
          !(x < barnRect[1] && x + plan.w > barnRect[0]));
      }
      const placed = [];
      for (const rawX of xs) {
        const wx = Math.max(2, Math.min(sw - plan.w - 2, rawX));
        if (activeDoor && wx < activeDoor[1] &&
            wx + plan.w > activeDoor[0]) continue;
        if (barnRect && kind !== 'house' && wx < barnRect[1] &&
            wx + plan.w > barnRect[0]) continue;
        let close = false;
        for (const cx of placed) {
          if (Math.abs(cx - wx) < plan.w + 2) { close = true; break; }
        }
        if (close) continue;
        const vis = wallWindowVisible(poly, pi, fid, polys, depths, ids,
          W, H, wx, wy, plan.w, plan.h, sw, sh);
        if (!vis.ok) continue;
        out.push({ fid: fid, poly: pi, x: wx, y: wy, w: plan.w,
          h: plan.h, storey: storey, expected: vis.expected,
          visible: vis.visible });
        placed.push(wx);
      }
    }
    return out;
  }

  function roofIndex(s, t, w, h, far, ridgeAtZero) {
    const tR = ridgeAtZero ? t : h - t;
    let lv = Math.round(7 - 6 * (tR / h));
    lv = Math.max(1, Math.min(7, lv));
    if (far) lv = Math.max(1, lv - 2);
    const px = Math.floor(s), py = Math.floor(tR);
    let v = C.roof + lv;
    if (py % 4 === 0) v = C.roof + 0;
    else if (py % 4 === 1) v = C.roof + 6;
    else if ((px + (Math.floor(py / 4) % 2) * 3) % 6 === 0) {
      v = C.roof + Math.max(1, lv - 2);
    }
    if (tR < 1.5) v = C.roof + 7;
    if (tR > h - 2) v = C.roof + 1;
    if (px < 2 || px > w - 3) v = C.roof + 0;
    return v;
  }

  function materialFill(px, py, w, h, style) {
    if (style === 'stone') return stonePattern(px, py, w, h);
    if (style === 'wood') return woodPattern(px, py, w, h);
    let v = C.facade + 3;
    if (py % 6 === 0) v = C.facade + 2;
    if ((px * 11 + py * 17) % 43 === 0) v = C.facade + 4;
    return v;
  }

  function gableIndex(s, t, w, h, style) {
    const px = Math.floor(s), py = Math.floor(t);
    const use = style === 'mixed' ? 'fachwerk' : style;
    let v = materialFill(px, py, w, h, use);
    if (t < 3) v = C.beam + 3;
    const half = w / 2;
    const left = half * (t / Math.max(1, h));
    const right = w - left;
    if (Math.abs(s - left) < 1.4 || Math.abs(s - right) < 1.4) {
      v = C.beam + 2;
    }
    if (Math.abs(s - half) < 1) v = C.beam + 2;
    if (Math.abs(t - h * 0.45) < 1.2) v = C.beam + 3;
    return v;
  }

  function chimneyLocal(pick, x, y) {
    if (!pick || !pick.poly) return null;
    const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
    if (!uv) return null;
    return { s: uv.u * uv.w, t: uv.v * uv.h, w: uv.w, h: uv.h };
  }

  function chimneyIndex(x, y, pick, normal) {
    const nz = normal ? normal[2] : 0;
    if (nz > 0.5) {
      const local = chimneyLocal(pick, x, y);
      if (local) {
        const fx = local.s / Math.max(1, local.w);
        const fy = local.t / Math.max(1, local.h);
        if (Math.hypot(fx - 0.5, fy - 0.5) < 0.18) return C.shadow + 1;
      }
      return C.metal + 2;
    }
    const local = chimneyLocal(pick, x, y);
    let v = C.stone + 3;
    if (local) {
      const s = Math.floor(local.s), t = Math.floor(local.t);
      v = (t % 3 === 0) ? C.stone + 1
        : (t % 3 === 1 ? C.stone + 4 : C.stone + 3);
      if ((s + (Math.floor(t / 3) % 2) * 3) % 7 === 0) {
        v = C.stone + 2;
      }
    }
    const sun = normal
      ? Math.max(0, normal[0] * 0.55 + normal[1] * 0.55) : 0.4;
    if (sun > 0.6) return v + 1;
    if (sun < 0.2) return v - 1;
    return v;
  }

  function barnDoorIndex(pick, x, y) {
    if (!pick || !pick.poly) return C.wood + 1;
    const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
    if (!uv) return C.wood + 1;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    let v = (Math.floor(s / 4) % 2 === 0) ? C.wood + 3 : C.wood + 1;
    const d1 = Math.abs((s - w * 0.12) - (t - h * 0.88));
    const d2 = Math.abs(((w - s) - w * 0.12) - (t - h * 0.88));
    if (d1 < 1.2 || d2 < 1.2) v = C.beam + 1;
    if (s < 2 || s > w - 3) v = C.beam + 2;
    if (t > h - 3) v = C.beam + 2;
    if (t < 1) v = C.stone + 2;
    if (t > h * 0.22 && t < h * 0.30 && s < w * 0.18) v = C.metal + 3;
    if (t > h * 0.70 && t < h * 0.78 && s < w * 0.18) v = C.metal + 3;
    return v;
  }

  function hayIndex(pick, x, y) {
    if (!pick || !pick.poly) return C.straw + 3;
    const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
    if (!uv) return C.straw + 3;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    const w = Math.max(1, uv.w), h = Math.max(1, uv.h);
    if (s < 1 || s > w - 2 || t < 1 || t > h - 2) return C.wood + 1;
    let v = C.straw + 3;
    if ((Math.floor(s / 2) + Math.floor(t / 2)) % 3 === 0) v = C.straw + 5;
    if ((Math.floor(s) * 7 + Math.floor(t) * 13) % 11 === 0) {
      v = C.straw + 6;
    }
    if (t > h * 0.70) v = C.straw + 4;
    return v;
  }

  function doorPropIndex(pick, x, y) {
    if (!pick || !pick.poly) return C.wood + 1;
    const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
    if (!uv) return C.wood + 1;
    const s = uv.u * uv.w, t = uv.v * uv.h;
    if (s < 1 || s > uv.w - 2) return C.stone + 1;
    let v = C.wood + 3;
    if (Math.floor(s) % 3 === 0) v = C.wood + 1;
    if (s > uv.w * 0.70 && t > uv.h * 0.40 && t < uv.h * 0.60) {
      v = C.metal + 5;
    }
    return v;
  }

  function propIndex(fid, x, y, pick, normal) {
    if (fid === 34) return chimneyIndex(x, y, pick, normal);
    if (fid === 40) return barnDoorIndex(pick, x, y);
    if (fid === 41) return hayIndex(pick, x, y);
    if (fid === 37) return doorPropIndex(pick, x, y);
    return C.facade + 3;
  }

  function plateIndex(x, y) {
    let v = C.stone + 3;
    const r = Math.floor(y / 3);
    if (y % 3 === 0) v = C.stone + 1;
    else if (y % 3 === 1) v = C.stone + 4;
    if ((x + (r % 2) * 3) % 7 === 0) v = C.stone + 2;
    if ((x * 13 + y * 29) % 41 === 0) v = C.stone + 5;
    return v;
  }

  function paint(opts) {
    const o = opts || {};
    const list = assets();
    let asset = o.asset ? String(o.asset).toLowerCase() : list[0];
    if (!assetInfo(asset)) asset = list[0];
    const info = assetInfo(asset);
    const kind = info.kind;
    const rot = ALL_ROTS.indexOf(o.rot) >= 0 ? o.rot : 0;
    let style = ALL_STYLES.indexOf(o.style) >= 0 ? o.style
      : (kind === 'house' ? 'fachwerk' : 'wood');
    if (kind !== 'house') style = 'wood';
    if (style === 'mixed' && !mixedAllowed(info.storeys)) style = 'stone';
    const seed = o.seed == null ? 1 : (o.seed | 0);
    const m = assetMeta(asset, rot);
    if (!m) throw new Error('no farm meta for ' + asset + '/' + rot);
    const storeys = m.storeys | 0;
    const ids = viewIds(asset, rot);
    const w = m.size[0], h = m.size[1];
    const ib = new HK.IB(w, h);
    const polys = m.faces_px || {};
    const depths = m.faces_depth || {};
    const faceNormals = m.faces_normal || {};
    const door = m.door_uv ? { x: m.door_uv[0], w: m.door_uv[2],
      h: m.door_uv[3] } : null;
    const barnDoor = m.barn_door_uv || null;
    const faces = {};
    const normalsArr = new Float32Array(w * h * 3);
    const emissive = new Uint8Array(w * h);
    const wallWindows = {};
    const allWindows = [];
    const storeyPixels = [];
    const storeyStone = [];
    const storeyUpper = [];
    let doorPixels = 0;
    let barnPixels = 0;
    let hayPixels = 0;
    for (const fid of [1, 2, 3, 4]) {
      const listF = polys[String(fid)] || [];
      for (let pi = 0; pi < listF.length; pi++) {
        const wins = wallWindowsFor(asset, kind, fid, listF[pi], pi, polys,
          depths, ids, w, h, seed, storeys, door, barnDoor);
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
          v = plateIndex(x, y);
        } else if (fid >= 1 && fid <= 8) {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
          if (fid <= 4) {
            const wins = pick ? wallWindows[fid + ':' + pick.index] : null;
            if (kind === 'house') {
              v = uv ? houseWallIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h,
                style, storeys, fid, wins, fid === 1 ? door : null)
                : C.facade + 3;
            } else {
              v = uv ? timberWallIndex(uv.u * uv.w, uv.v * uv.h,
                uv.w, uv.h, wins) : C.wood + 3;
            }
            if (uv) {
              const st = Math.max(0, Math.min(storeys - 1,
                Math.floor((uv.v * uv.h) / STOREY_PX)));
              storeyPixels[st] = (storeyPixels[st] || 0) + 1;
              if (bandStone(v)) {
                storeyStone[st] = (storeyStone[st] || 0) + 1;
              } else if (bandUpper(v)) {
                storeyUpper[st] = (storeyUpper[st] || 0) + 1;
              }
              if (fid === 1 && door) {
                const s = uv.u * uv.w, t = uv.v * uv.h;
                if (s >= door.x - 1 && s <= door.x + door.w + 1 &&
                    t <= door.h + 1) {
                  doorPixels++;
                }
              }
            }
          } else if (fid <= 6) {
            v = uv ? roofIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h,
              fid === 6, false) : C.roof + 3;
          } else {
            const g = pick ? triangleUV(pick.poly, x + 0.5, y + 0.5) : null;
            const gstyle = kind === 'house' ? style : 'wood';
            v = g ? gableIndex(g.s, g.t, g.w, g.h, gstyle) : C.facade + 3;
          }
        } else {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          const fn = faceNormals[String(fid)];
          const normal = (fn && pick) ? fn[pick.index] : null;
          v = propIndex(fid, x, y, pick, normal);
          if (fid === 40) barnPixels++;
          if (fid === 41) hayPixels++;
        }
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
        if (v >= C.glass && v < C.glass + 8) emissive[i] = 1;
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
          ib.data[i] = 3; outline++;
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
    const bands = HK.bandsUsed(ib.histogram()).length;
    const frontPlan = kind === 'house'
      ? windowPlan(asset, kind, 1, m.footprint[0] * WALL_SCALE, seed)
      : null;
    return {
      asset: asset, kind: kind, footprint: m.footprint,
      storeys: storeys, rot: rot, style: style, width: w, height: h,
      ids: ids, base: base, index: ib, outline: outline,
      normals: normalsArr, emissive: emissive, windows: allWindows,
      pattern: frontPlan ? { n: frontPlan.xs.length, xs: frontPlan.xs,
        width: m.footprint[0] * WALL_SCALE, w: frontPlan.w,
        h: frontPlan.h, seedBit: Math.abs(seed) % 2 } : null,
      door: {
        id: kind === 'house' ? 37 : 40, fid: 1,
        rect: m.door_uv || m.barn_door_uv || null,
        tile: m.door_tile || m.barn_door_tile || null,
        dir: m.door_dir || null,
        pixels: kind === 'house' ? doorPixels : barnPixels,
        visible: (kind === 'house' ? doorPixels : barnPixels) > 0
      },
      barnDoor: { pixels: barnPixels, visible: barnPixels > 0 },
      hay: { pixels: hayPixels, visible: hayPixels > 0 },
      storeysMeta: { pixels: storeyPixels, stone: storeyStone,
        upper: storeyUpper },
      metrics: {
        sprite: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        faces: faces, bands: bands,
        scene: m, hash: HK.hashBytes(ib.data),
        storeys: { pixels: storeyPixels, stone: storeyStone,
          upper: storeyUpper },
        chimney: m.chimney || null,
        barnDoor: { pixels: barnPixels },
        hay: { pixels: hayPixels }
      }
    };
  }

  HK.farmiso = {
    paint: paint, viewIds: viewIds, meta: assetMeta, info: assetInfo,
    assets: assets, kinds: kinds, mixedAllowed: mixedAllowed
  };
})();
