(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const B = HK.BANDS;
  const C = {
    wood: B.wood.start, stone: B.stone.start, metal: B.metal.start,
    facade: B.facade.start, roof: B.roof.start, glass: B.glass.start,
    foliage: B.foliage.start, earth: B.earth.start, cloth: B.cloth.start,
    shadow: B.shadow.start, beam: B.beam.start
  };
  const BUILD_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 34]);
  const PLATE_IDS = new Set([20]);
  const ALL_ROTS = [0, 90, 180, 270];
  const ALL_STYLES = ['fachwerk', 'stone', 'wood', 'mixed'];
  const STOREY_PX = 9 * 2.4;
  const WIN_W = 8;
  const WIN_H = 9;
  const WALL_SCALE = Math.hypot(16.0, 8.0);
  const cache = {};

  function data() {
    return window.HK_ROW_ISO || {};
  }

  function variantMeta(variant, rot) {
    const all = data().meta || {};
    const v = (all.variants || {})[String(variant)];
    if (!v) return null;
    return (v.views || {})[String(rot)] || null;
  }

  function sizes() {
    return Object.keys((data().meta || {}).sizes || {});
  }

  function variants() {
    return Object.keys((data().meta || {}).variants || {});
  }

  function sizeInfo(size) {
    return ((data().meta || {}).sizes || {})[String(size)] || null;
  }

  function storeysFor(size) {
    const info = sizeInfo(size);
    return info ? (info.storeys || []).map(Number) : [];
  }

  function depthsFor(size) {
    const info = sizeInfo(size);
    return info ? (info.depths || []).map(Number) : [];
  }

  function variantsFor(size) {
    const info = sizeInfo(size);
    return info ? (info.variants || []) : [];
  }

  function mixedAllowed(storeys) {
    return (storeys | 0) >= 2;
  }

  function viewIds(variant, rot) {
    const key = String(variant) + ':' + String(rot);
    if (cache[key]) return cache[key];
    const src = data().views || {};
    const group = src[String(variant)] || {};
    const b64 = group[String(rot)];
    if (!b64) throw new Error('row view missing: ' + key);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const m = variantMeta(variant, rot);
    if (!m || out.length !== m.size[0] * m.size[1]) {
      throw new Error('row view size: ' + key);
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

  function wallIndex(s, t, w, h, style, storeys, fid, wins, door) {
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
      ok: expected >= 20 && visible >= expected - 1 };
  }

  function windowRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function houseColumns(widthMeters, seed) {
    const nMin = Math.ceil(widthMeters / 1.5);
    const nMax = Math.floor(widthMeters / 1.0);
    const rng = windowRng(HK.hashString(String(seed) + '|rowcols|' +
      String(widthMeters)));
    const seedBit = Math.abs(seed | 0) % 2;
    const n = Math.max(nMin, Math.min(nMax, nMin + seedBit));
    const width = widthMeters * WALL_SCALE;
    const margins = [3, 4, 5, 6];
    let margin = margins[Math.floor(rng() * margins.length)];
    const maxMargin = Math.floor((width - n * WIN_W) / 2);
    margin = Math.max(2, Math.min(margin, maxMargin));
    const gap = n > 1 ? (width - n * WIN_W - 2 * margin) / (n - 1) : 0;
    const xs = [];
    for (let i = 0; i < n; i++) {
      xs.push(Math.round(margin + i * (WIN_W + gap)));
    }
    return { n: n, xs: xs, width: width, margin: margin,
      seedBit: seedBit };
  }

  function wallWindowsFor(fid, poly, pi, polys, depths, ids, W, H,
    seed, storeys, door, pattern) {
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const sw = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
    const sh = Math.hypot(D[0] - A[0], D[1] - A[1]);
    if (sh < STOREY_PX - 1.5) return [];
    const out = [];
    const doorRect = (fid === 1 && door)
      ? [door.x - 1, door.x + door.w + 1] : null;
    const dense = fid === 1 || fid === 2;
    for (let storey = 0; storey < storeys; storey++) {
      const rng = windowRng((seed | 0) ^
        Math.imul(fid, 0x9E3779B1) ^
        Math.imul(pi + 1, 0x85EBCA6B) ^
        Math.imul(storey + 1, 0xC2B2AE35));
      const wy = Math.round(storey * STOREY_PX + 6);
      if (wy + WIN_H > sh - 2) continue;
      const activeDoor = (fid === 1 && storey === 0) ? doorRect : null;
      let xs = [];
      if (dense) {
        xs = pattern.xs.slice();
        if (activeDoor) {
          xs = xs.filter(x =>
            !(x < activeDoor[1] && x + WIN_W > activeDoor[0]));
        }
      } else if (rng() < 0.65) {
        const slots = [28, 44, 60, 76];
        const slot = slots[Math.floor(rng() * slots.length)];
        xs.push(Math.round(slot - WIN_W / 2));
      }
      const placed = [];
      const place = rawX => {
        const wx = Math.max(2, Math.min(sw - WIN_W - 2, rawX));
        if (activeDoor && wx < activeDoor[1] &&
            wx + WIN_W > activeDoor[0]) {
          return false;
        }
        for (const cx of placed) {
          if (Math.abs(cx - wx) < WIN_W + 2) return false;
        }
        const vis = wallWindowVisible(poly, pi, fid, polys, depths, ids,
          W, H, wx, wy, WIN_W, WIN_H, sw, sh);
        if (!vis.ok) return false;
        out.push({ fid: fid, poly: pi, x: wx, y: wy, w: WIN_W,
          h: WIN_H, storey: storey, expected: vis.expected,
          visible: vis.visible });
        placed.push(wx);
        return true;
      };
      for (const rawX of xs) place(rawX);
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

  function propIndex(fid, x, y, face, pick, normal) {
    if (fid !== 34) return C.stone + 4;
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
    const sun = normal
      ? Math.max(0, normal[0] * 0.55 + normal[1] * 0.55) : 0.4;
    let v = C.stone + 3;
    const local = chimneyLocal(pick, x, y);
    if (local) {
      const s = Math.floor(local.s), t = Math.floor(local.t);
      v = (t % 3 === 0) ? C.stone + 1
        : (t % 3 === 1 ? C.stone + 4 : C.stone + 3);
      if ((s + (Math.floor(t / 3) % 2) * 3) % 7 === 0) {
        v = C.stone + 2;
      }
    }
    if (sun > 0.6) return v + 1;
    if (sun < 0.2) return v - 1;
    return v;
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
    const sizeList = sizes();
    let size = sizeList.indexOf(o.size) >= 0 ? o.size
      : (sizeList.indexOf('M') >= 0 ? 'M' : sizeList[0]);
    const rot = ALL_ROTS.indexOf(o.rot) >= 0 ? o.rot : 0;
    let style = ALL_STYLES.indexOf(o.style) >= 0 ? o.style : 'fachwerk';
    const seed = o.seed == null ? 1 : (o.seed | 0);
    let depth = o.depth == null ? null : (o.depth | 0);
    let variant = o.variant ? String(o.variant).toUpperCase() : null;
    let m = variant ? variantMeta(variant, rot) : null;
    if (!m) {
      const depthList = depthsFor(size);
      if (depth == null) {
        depth = depthList.length ? depthList[depthList.length - 1] : 0;
      }
      if (depthList.indexOf(depth) < 0) {
        depth = depthList.length ? depthList[0] : depth;
      }
      const allowed = storeysFor(size);
      let picked = o.storeys == null
        ? (allowed.length ? allowed[allowed.length - 1] : 1)
        : (o.storeys | 0);
      if (allowed.indexOf(picked) < 0) {
        picked = allowed.length ? allowed[0] : picked;
      }
      variant = size + depth + '-' + picked;
      m = variantMeta(variant, rot);
    }
    if (!m) throw new Error('no row meta for ' + variant + '/' + rot);
    size = m.size_key || size;
    depth = m.depth == null ? depth : (m.depth | 0);
    variant = m.variant || variant;
    const storeys = m.storeys | 0;
    if (style === 'mixed' && !mixedAllowed(storeys)) style = 'stone';
    const pattern = houseColumns(m.footprint[0], seed);
    const ids = viewIds(variant, rot);
    const w = m.size[0], h = m.size[1];
    const ib = new HK.IB(w, h);
    const polys = m.faces_px || {};
    const depths = m.faces_depth || {};
    const faceNormals = m.faces_normal || {};
    const door = m.door_uv ? { x: m.door_uv[0], w: m.door_uv[2],
      h: m.door_uv[3] } : null;
    const faces = {};
    const normalsArr = new Float32Array(w * h * 3);
    const emissive = new Uint8Array(w * h);
    const wallWindows = {};
    const allWindows = [];
    const storeyPixels = [];
    const storeyStone = [];
    const storeyUpper = [];
    let doorPixels = 0;
    for (const fid of [1, 2, 3, 4]) {
      const list = polys[String(fid)] || [];
      for (let pi = 0; pi < list.length; pi++) {
        const wins = wallWindowsFor(fid, list[pi], pi, polys, depths,
          ids, w, h, seed, storeys, door, pattern);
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
            v = uv ? wallIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h,
              style, storeys, fid, wins, fid === 1 ? door : null)
              : C.facade + 3;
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
            v = g ? gableIndex(g.s, g.t, g.w, g.h, style) : C.facade + 3;
          }
        } else {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          const fn = faceNormals[String(fid)];
          const normal = (fn && pick) ? fn[pick.index] : null;
          v = propIndex(fid, x, y, pick ? pick.index : -1, pick, normal);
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
        if (near) { ib.data[i] = 3; outline++; }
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
    return {
      variant: variant, size: size, depth: depth, storeys: storeys,
      rot: rot, style: style, width: w, height: h,
      ids: ids, base: base, index: ib, outline: outline,
      normals: normalsArr, emissive: emissive, windows: allWindows,
      pattern: pattern,
      storeysMeta: { pixels: storeyPixels, stone: storeyStone,
        upper: storeyUpper },
      door: {
        id: 37, fid: 1, rect: m.door_uv || null, tile: m.door_tile || null,
        dir: m.door_dir || null, pixels: doorPixels,
        visible: doorPixels > 0
      },
      metrics: {
        sprite: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        faces: faces, bands: bands,
        scene: m, hash: HK.hashBytes(ib.data),
        storeys: { pixels: storeyPixels, stone: storeyStone,
          upper: storeyUpper },
        chimney: m.chimney || null
      }
    };
  }

  HK.rowiso = {
    paint: paint, viewIds: viewIds, meta: variantMeta, sizes: sizes,
    variants: variants, sizeInfo: sizeInfo, storeysFor: storeysFor,
    depthsFor: depthsFor, variantsFor: variantsFor,
    mixedAllowed: mixedAllowed
  };
})();
