(function () {
  'use strict';
  const HK = window.HK = window.HK || {};
  const P = HK.farmstead = HK.farmstead || {};
  const B = HK.BANDS;
  const C = {
    outline: B.outline.start, wood: B.wood.start, stone: B.stone.start,
    metal: B.metal.start, facade: B.facade.start, roof: B.roof.start,
    straw: B.straw.start, glass: B.glass.start, foliage: B.foliage.start,
    earth: B.earth.start, cloth: B.cloth.start, shadow: B.shadow.start,
    beam: B.beam.start
  };
  const BUILDING = new Set([1, 2, 3, 4, 5, 6, 7, 8, 13]);
  const ROTS = [0, 90, 180, 270];
  const COURT_ROT = { farm_L: 0, farm_U: 180 };
  const cache = {};

  function barnLike(role) {
    return role === 'barn' || role === 'stall';
  }

  function nowMs() {
    return typeof performance !== 'undefined' && performance.now
      ? performance.now() : 0;
  }

  function assets() {
    return (window.HK_FARMSTEAD_ISO || {}).assets || {};
  }

  function assetData(asset) {
    return assets()[asset] || null;
  }

  function meta(asset, rot) {
    const a = assetData(asset);
    return a ? (a.meta[String(rot)] || null) : null;
  }

  function viewIds(asset, rot) {
    const key = asset + ':' + rot;
    if (cache[key]) return cache[key];
    const a = assetData(asset);
    if (!a) throw new Error('farmstead asset missing: ' + asset);
    const b64 = a.views[String(rot)];
    if (!b64) throw new Error('farmstead view missing: ' + asset + '/' + rot);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const m = meta(asset, rot);
    if (!m || out.length !== m.size[0] * m.size[1]) {
      throw new Error('farmstead view size: ' + asset + '/' + rot);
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
    return { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)),
      w: Math.hypot(ax, ay), h: Math.hypot(bx, by) };
  }

  function bboxUV(poly, x, y) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of poly) {
      x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]);
      x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
    }
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    return { s: x - x0, t: y - y0, w: w, h: h,
      u: (x - x0) / w, v: (y - y0) / h };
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
      w: baseLen, h: height, u: along, v: l3 };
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
    if ((px * 7 + py * 17) % 37 === 0) v = C.wood + 4;
    return v;
  }

  function fachwerkPattern(px, py, w, h, gable) {
    let v = C.facade + 3;
    if (py % 6 === 0) v = C.facade + 2;
    if (py < 2 || (!gable && py > h - 3)) v = C.beam + 3;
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

  function windowIndex(px, py, wx, wy, ww, wh, straw) {
    if (px < wx - 1 || px > wx + ww || py < wy - 1 || py > wy + wh) {
      return -1;
    }
    let v = C.stone + 1;
    if (px > wx && px < wx + ww && py > wy && py < wy + wh) {
      v = C.beam + 3;
      if (px > wx + 1 && px < wx + ww - 1 &&
          py > wy + 1 && py < wy + wh - 1) {
        if (straw) {
          v = C.straw + 4;
          if (py % 2 === 0) v = C.straw + 2;
        } else {
          v = C.glass + 3;
          if (px === wx + 1 || py === wy + 1) v = C.glass + 5;
        }
        if (px === wx + Math.floor(ww / 2)) v = C.beam + 2;
      }
    }
    if (py === wy + wh + 1) v = C.stone + 5;
    return v;
  }

  function wallIndex(s, t, w, h, style, role, wins) {
    const px = Math.floor(s), py = Math.floor(t);
    let v;
    if (barnLike(role)) {
      v = woodPattern(px, py, w, h);
    } else if (style === 'stone') {
      v = stonePattern(px, py, w, h);
    } else if (style === 'wood') {
      v = woodPattern(px, py, w, h);
    } else if (style === 'mixed') {
      v = py > h * 0.55 ? fachwerkPattern(px, py, w, h, false)
        : stonePattern(px, py, w, h);
      if (Math.abs(py - h * 0.55) < 1) v = C.beam + 3;
    } else {
      v = fachwerkPattern(px, py, w, h, false);
    }
    if (py < 3) v = stonePattern(px, py, w, h);
    if (py > h - 3) v = C.shadow + 3;
    if (wins) {
      for (const win of wins) {
        const wv = windowIndex(px, py, win.x, win.y, win.w, win.h,
          win.straw);
        if (wv >= 0) { v = wv; break; }
      }
    }
    return v;
  }

  function gableIndex(s, t, w, h, style, role) {
    const px = Math.floor(s), py = Math.floor(t);
    let v = barnLike(role) ? woodPattern(px, py, w, h)
      : (style === 'stone' ? stonePattern(px, py, w, h)
        : (style === 'wood' ? woodPattern(px, py, w, h)
          : fachwerkPattern(px, py, w, h, true)));
    if (t < 2) v = C.beam + 3;
    const left = w * 0.5 * (t / Math.max(1, h));
    const right = w - left;
    if (Math.abs(s - left) < 1.4 || Math.abs(s - right) < 1.4) {
      v = C.beam + 2;
    }
    if (Math.abs(s - w / 2) < 1 && t < h * 0.55) v = C.beam + 2;
    if (t > h * 0.42 && t < h * 0.72 &&
        Math.abs(s - w / 2) < 4) {
      if (role === 'house') {
        v = C.glass + 3;
        if (t > h * 0.45 && t < h * 0.69 &&
            Math.abs(s - w / 2) < 3) v = C.glass + 4;
        if (Math.abs(s - w / 2) < 1) v = C.beam + 2;
      } else {
        v = C.shadow + 2;
      }
    }
    if (t > h * 0.8) v = C.shadow + 2;
    return v;
  }

  function strandHash(n, seed) {
    let h = Math.imul(n + 1, 374761393) ^
      Math.imul(seed + 1, 668265263) ^
      Math.imul(31, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function roofIndex(s, t, w, h, role) {
    const seed = barnLike(role) ? 7 : 3;
    const wob = Math.sin(t * 0.11 + s * 0.43 + seed * 0.07);
    const sx = Math.floor(s + wob * 0.35);
    const hh = strandHash(sx, seed);
    const lvl = 3 + (((hh >>> 3) + (barnLike(role) ? 1 : 0)) % 3);
    let v = C.roof + lvl;
    const phase = (hh >>> 7) % 4;
    const layerPos = t + phase * 0.45 + wob * 0.35;
    const layer = Math.floor(layerPos / 3.6);
    if ((layerPos - layer * 3.6) < 0.9) {
      v = C.roof + Math.max(1, lvl - 1);
    }
    if (t < 1.2) v = C.roof + Math.max(1, lvl - 1);
    if ((hh >>> 4) % 11 === 0) v = C.straw + 5;
    if (t > h - 3) {
      const eh = strandHash(Math.floor(s), seed + 5);
      v = C.roof + 2 + ((eh >>> 4) % 3);
      if (t > h - 1) v = C.roof + ((eh >>> 2) % 2);
    }
    if (t < 2.5) v = C.beam + 2;
    if (s < 2.5 || s > w - 3) v = C.beam + 3;
    if ((s < 1 || s > w - 2) && t < h - 2) v = C.beam + 1;
    return v;
  }

  function doorIndex(u, v, w, h, gate) {
    const px = Math.floor(u * w), py = Math.floor((1 - v) * h);
    if (px < 1 || px > w - 2) return C.beam + 3;
    if (py < 1 || py > h - 2) return C.beam + 2;
    let val = C.wood + 3;
    if (px % 4 === 0) val = C.wood + 1;
    else if (px % 4 === 2) val = C.wood + 5;
    if (gate) {
      const diag1 = Math.abs((px / w) - (py / h));
      const diag2 = Math.abs((px / w) - (1 - py / h));
      if (diag1 < 0.06 || diag2 < 0.06) val = C.wood + 6;
      if (px > w * 0.72 && px < w * 0.8 &&
          (py > h * 0.35 && py < h * 0.42 ||
           py > h * 0.58 && py < h * 0.65)) val = C.metal + 5;
      if (py > h - 4) val = C.shadow + 2;
    } else {
      if (py > h - 3) val = C.stone + 2;
      if (px > w * 0.68 && px < w * 0.78 &&
          py > h * 0.42 && py < h * 0.56) val = C.metal + 5;
    }
    if (py > h * 0.92) val = C.shadow + 3;
    return val;
  }

  function hayIndex(u, v, w, h) {
    const px = Math.floor(u * w), py = Math.floor(v * h);
    let val = C.straw + (3 + ((px * 7 + py * 5) % 3));
    if (py % 4 === 0) val = C.straw + 1;
    if (py % 4 === 2) val = C.straw + 5;
    if (px % 9 === 0) val = C.wood + 2;
    if (py > h * 0.85) val = C.shadow + 3;
    return val;
  }

  function chimneyIndex(u, v, w, h) {
    const px = Math.floor(u * w), py = Math.floor(v * h);
    let val = stonePattern(px, py, w, h);
    if (py > h * 0.82) val = C.shadow + 2;
    if (py < 2) val = C.stone + 5;
    return val;
  }

  function noise2(x, y, seed) {
    let h = Math.imul(x + 1, 374761393) ^
      Math.imul(y + 1, 668265263) ^
      Math.imul(seed + 1, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function groundIndex(fid, x, y, w, h, ids) {
    if (fid === 21) {
      const n = noise2(x, y, 2) % 23;
      let val = C.earth + (3 + (n % 3));
      if (n === 0 || n === 7) val = C.straw + 2;
      if (n === 4) val = C.straw + 4;
      if (n === 11) val = C.earth + 1;
      if (n === 17) val = C.earth + 5;
      const edge = (x > 0 && ids[y * w + x - 1] === 20) ||
        (x < w - 1 && ids[y * w + x + 1] === 20) ||
        (y > 0 && ids[(y - 1) * w + x] === 20) ||
        (y < h - 1 && ids[(y + 1) * w + x] === 20);
      if (edge) val = C.earth + 1;
      return val;
    }
    const n = noise2(x, y, 1) % 29;
    if (n < 5) return C.foliage + 4;
    if (n === 5 || n === 9) return C.foliage + 1;
    if (n === 13) return C.earth + 3;
    if (n === 21) return C.earth + 4;
    if (n === 27) return C.foliage + 5;
    return C.foliage + (n % 2 ? 2 : 3);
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
      ok: expected >= 16 && visible >= expected - 1 };
  }

  function wallWindowsFor(fid, poly, pi, role, polys, depths, ids, W, H,
    seed) {
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const sw = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
    const sh = Math.hypot(D[0] - A[0], D[1] - A[1]);
    if (sh < 24) return [];
    const out = [];
    const rows = sh > 38
      ? [{ y: Math.round(sh * 0.7), max: 2, name: 'upper' },
        { y: Math.round(sh * 0.24), max: 2, name: 'lower' }]
      : [{ y: Math.round(sh * 0.38), max: 2, name: 'single' }];
    const slots = [0.18, 0.38, 0.58, 0.78];
    const ww = barnLike(role) ? 6 : 7;
    const wh = barnLike(role) ? 7 : 8;
    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      const rng = windowRng((seed | 0) ^
        Math.imul(fid, 0x9E3779B1) ^
        Math.imul(pi + 1, 0x85EBCA6B) ^
        Math.imul(ri + 1, 0xC2B2AE35));
      const cand = slots.map((f, i) => ({ f: f, i: i }));
      for (let i = cand.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = cand[i]; cand[i] = cand[j]; cand[j] = tmp;
      }
      const want = row.name === 'lower' ? 1 : (barnLike(role) ? 1 : 2);
      const chosen = [];
      for (const c of cand) {
        if (chosen.length >= want) break;
        const wx = Math.round(sw * c.f);
        if (wx < 2 || wx + ww > sw - 2) continue;
        if (row.y < 2 || row.y + wh > sh - 2) continue;
        let near = false;
        for (const cx of chosen) {
          if (Math.abs(cx - wx) < ww + 4) { near = true; break; }
        }
        if (near) continue;
        const vis = wallWindowVisible(poly, pi, fid, polys, depths, ids,
          W, H, wx, row.y, ww, wh, sw, sh);
        if (vis.ok) {
          out.push({ fid: fid, poly: pi, x: wx, y: row.y,
            w: ww, h: wh, row: row.name, straw: rng() < 0.42,
            expected: vis.expected, visible: vis.visible });
          chosen.push(wx);
        }
      }
    }
    return out;
  }

  function lutFor(paletteId) {
    const pal = HK.palettes.get(paletteId || 'p01');
    return HK.buildLUT(pal, {
      roof: HK.ramp('#b8894a', 8),
      straw: HK.ramp('#c9a05a', 8)
    });
  }

  function paint(opts) {
    const o = opts || {};
    const asset = o.asset || 'farm_L';
    const rot = ROTS.indexOf(o.rot) >= 0 ? o.rot : 0;
    const style = ['fachwerk', 'stone', 'wood', 'mixed']
      .indexOf(o.style) >= 0 ? o.style : 'fachwerk';
    const seed = o.seed == null ? 1 : (o.seed | 0);
    const t0 = nowMs();
    const m = meta(asset, rot);
    if (!m) throw new Error('no farmstead meta: ' + asset + '/' + rot);
    const ids = viewIds(asset, rot);
    const w = m.size[0], h = m.size[1];
    const ib = new HK.IB(w, h);
    const polys = m.faces_px || {};
    const depths = m.faces_depth || {};
    const roles = m.faces_role || {};
    const faceNormals = m.faces_normal || {};
    const wallWindows = {};
    const allWindows = [];
    for (const fid of [1]) {
      const list = polys[String(fid)] || [];
      for (let pi = 0; pi < list.length; pi++) {
        const role = (roles[String(fid)] || [])[pi] || 'house';
        const wins = wallWindowsFor(fid, list[pi], pi, role,
          polys, depths, ids, w, h, seed);
        if (wins.length) {
          wallWindows[fid + ':' + pi] = wins;
          allWindows.push.apply(allWindows, wins);
        }
      }
    }
    if (allWindows.length && !allWindows.some(w => w.straw)) {
      allWindows[allWindows.length - 1].straw = true;
    }
    const strawWindows = allWindows.filter(w => w.straw).length;
    const normals = new Float32Array(w * h * 3);
    const emissive = new Uint8Array(w * h);
    const faces = {};
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const fid = ids[i];
        if (!fid) continue;
        faces[fid] = (faces[fid] || 0) + 1;
        let v;
        let pick = null;
        if (fid === 20 || fid === 21) {
          v = groundIndex(fid, x, y, w, h, ids);
        } else if (fid === 1) {
          pick = pickPoly(polys, depths, 1, x + 0.5, y + 0.5);
          const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
          const role = pick ? ((roles['1'] || [])[pick.index] || 'house')
            : 'house';
          const wins = pick ? wallWindows['1:' + pick.index] : null;
          v = uv ? wallIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h,
            style, role, wins) : C.facade + 3;
        } else if (fid === 2) {
          pick = pickPoly(polys, depths, 2, x + 0.5, y + 0.5);
          const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
          const role = pick ? ((roles['2'] || [])[pick.index] || 'house')
            : 'house';
          v = uv ? roofIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h, role)
            : C.roof + 3;
        } else if (fid === 3) {
          pick = pickPoly(polys, depths, 3, x + 0.5, y + 0.5);
          const g = pick && triangleUV(pick.poly, x + 0.5, y + 0.5);
          const role = pick ? ((roles['3'] || [])[pick.index] || 'house')
            : 'house';
          v = g ? gableIndex(g.s, g.t, g.w, g.h, style, role)
            : C.facade + 3;
        } else if (fid === 4 || fid === 5 || fid === 8) {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
          v = uv ? doorIndex(uv.u, uv.v, uv.w, uv.h, fid === 5)
            : C.wood + 3;
        } else if (fid === 6) {
          pick = pickPoly(polys, depths, 6, x + 0.5, y + 0.5);
          const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
          v = uv ? hayIndex(uv.u, uv.v, uv.w, uv.h) : C.straw + 3;
        } else if (fid === 7) {
          pick = pickPoly(polys, depths, 7, x + 0.5, y + 0.5);
          const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
          v = uv ? chimneyIndex(uv.u, uv.v, uv.w, uv.h) : C.stone + 3;
        } else if (fid === 13) {
          pick = pickPoly(polys, depths, 13, x + 0.5, y + 0.5);
          const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
          v = uv ? (uv.v > 0.78 ? C.straw + 2 : C.shadow + 2)
            : C.shadow + 2;
        } else {
          v = C.facade + 3;
        }
        ib.data[i] = v;
        let nx = 0.0, ny = 0.0, nz = 1.0;
        const fn = faceNormals[String(fid)];
        if (fid !== 20 && fid !== 21 && fn && pick && fn[pick.index]) {
          nx = fn[pick.index][0];
          ny = fn[pick.index][1];
          nz = fn[pick.index][2];
        }
        normals[i * 3] = nx;
        normals[i * 3 + 1] = ny;
        normals[i * 3 + 2] = nz;
        if (v >= C.glass && v < C.glass + 8) emissive[i] = 1;
      }
    }
    const base = ib.data.slice();
    let outline = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (BUILDING.has(ids[i])) continue;
        const near = (x > 0 && BUILDING.has(ids[i - 1])) ||
          (x < w - 1 && BUILDING.has(ids[i + 1])) ||
          (y > 0 && BUILDING.has(ids[i - w])) ||
          (y < h - 1 && BUILDING.has(ids[i + w]));
        if (near) {
          ib.data[i] = C.outline + 3;
          normals[i * 3] = 0.0;
          normals[i * 3 + 1] = 0.0;
          normals[i * 3 + 2] = 0.0;
          outline++;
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
        if (!BUILDING.has(ids[y * w + x])) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    const faceIndex = HK.ephem && HK.ephem.faceIndex
      ? HK.ephem.faceIndex(normals, w * h) : null;
    const t1 = nowMs();
    return {
      asset: asset, rot: rot, style: style, seed: seed,
      width: w, height: h, ids: ids, base: base, index: ib,
      outline: outline, normals: normals, faces: faceIndex,
      emissive: emissive, windows: allWindows,
      metrics: {
        sprite: x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1,
          h: y1 - y0 + 1 },
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        faces: faces, bands: HK.bandsUsed(ib.histogram()).length,
        windows: allWindows.length, strawWindows: strawWindows,
        outline: outline,
        scene: m, hash: HK.hashBytes(ib.data),
        paint_ms: Math.round(t1 - t0)
      }
    };
  }

  function litRGBA(result, opts) {
    const o = opts || {};
    const sun = HK.Pipe.sunAt(o.time == null ? 12 : o.time,
      o.doy == null ? 172 : o.doy);
    const lut = o.lut || lutFor(o.palette || 'p01');
    const w = result.width, h = result.height;
    const out = new Uint8ClampedArray(w * h * 4);
    const faces = result.faces;
    const shades = faces ? new Array(faces.count) : null;
    if (faces) {
      for (let f = 0; f < faces.count; f++) {
        const p = f * 3;
        const n = [faces.table[p], faces.table[p + 1], faces.table[p + 2]];
        shades[f] = HK.Pipe.lit([1, 1, 1], n, sun);
      }
    }
    const twi = sun.twi == null ? 1 : sun.twi;
    const night = 0.4 + 0.6 * twi;
    for (let i = 0; i < w * h; i++) {
      const v = result.index.data[i];
      if (!v) continue;
      const q = i * 4, p = v * 4;
      const shade = shades && faces ? shades[faces.index[i]] : [1, 1, 1];
      let r = lut[p] * shade[0], g = lut[p + 1] * shade[1];
      let b = lut[p + 2] * shade[2];
      if (!result.base[i]) {
        r = lut[p] * 0.42; g = lut[p + 1] * 0.42; b = lut[p + 2] * 0.42;
      } else {
        r *= night; g *= night; b *= night;
        if (result.emissive[i] && night < 0.8) {
          const glow = (0.8 - night) * 0.9;
          r = r + (255 - r) * glow * 0.55;
          g = g + (206 - g) * glow * 0.45;
          b = b + (120 - b) * glow * 0.25;
        }
      }
      out[q] = r; out[q + 1] = g; out[q + 2] = b; out[q + 3] = 255;
    }
    return out;
  }

  function normalRGBA(result) {
    const w = result.width, h = result.height;
    const out = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      if (!result.index.data[i]) continue;
      const n = [result.normals[i * 3], result.normals[i * 3 + 1],
        result.normals[i * 3 + 2]];
      if (!n[0] && !n[1] && !n[2]) n[2] = 1;
      const c = HK.Pipe.normalRGBA(n);
      const q = i * 4;
      out[q] = c[0]; out[q + 1] = c[1]; out[q + 2] = c[2]; out[q + 3] = 255;
    }
    return out;
  }

  function snowRGBA(result, amount, opts) {
    const o = opts || {};
    const a = Math.max(0, Math.min(1, amount == null ? 1 : amount));
    const sun = HK.Pipe.sunAt(o.time == null ? 12 : o.time,
      o.doy == null ? 172 : o.doy);
    const out = litRGBA(result, o);
    let count = 0;
    for (let i = 0; i < result.width * result.height; i++) {
      if (!result.base[i]) continue;
      const n = [result.normals[i * 3], result.normals[i * 3 + 1],
        result.normals[i * 3 + 2]];
      if (!HK.Pipe.snowable(n)) continue;
      const x = i % result.width, y = Math.floor(i / result.width);
      const patch = 0.55 + 0.45 * (((x * 13 + y * 29 + 7) % 17) / 17);
      const t = a * patch;
      if (t <= 0.05) continue;
      const sn = HK.Pipe.snowColor(n, sun);
      const q = i * 4;
      const mix = HK.Pipe.blend([out[q], out[q + 1], out[q + 2], out[q + 3]],
        sn, t);
      out[q] = mix[0]; out[q + 1] = mix[1];
      out[q + 2] = mix[2]; out[q + 3] = 255;
      count++;
    }
    return { rgba: out, count: count };
  }

  function maskRGBA(result) {
    const colors = {
      0: [0, 0, 0, 0], 1: [220, 200, 170, 255], 2: [184, 137, 74, 255],
      3: [230, 210, 180, 255], 4: [80, 46, 28, 255],
      5: [104, 64, 38, 255], 6: [230, 190, 80, 255],
      7: [128, 128, 128, 255], 8: [88, 52, 32, 255],
      13: [38, 30, 24, 255],
      20: [70, 100, 56, 255], 21: [122, 96, 64, 255]
    };
    const out = new Uint8ClampedArray(result.width * result.height * 4);
    for (let i = 0; i < result.ids.length; i++) {
      const c = colors[result.ids[i]] || [255, 0, 255, 255];
      const q = i * 4;
      out[q] = c[0]; out[q + 1] = c[1]; out[q + 2] = c[2]; out[q + 3] = c[3];
    }
    return out;
  }

  function lumRGBA(result, opts) {
    const lut = (opts && opts.lut) || lutFor((opts && opts.palette) || 'p01');
    const out = new Uint8ClampedArray(result.width * result.height * 4);
    for (let i = 0; i < result.index.data.length; i++) {
      const v = result.index.data[i];
      if (!v) continue;
      const q = i * 4, p = v * 4;
      out[q] = lut[p]; out[q + 1] = lut[p + 1];
      out[q + 2] = lut[p + 2]; out[q + 3] = 255;
    }
    return out;
  }

  function audit(asset) {
    const a = assetData(asset);
    const bad = [];
    let count = 0;
    for (const rot of ROTS) {
      const m = a && a.meta[String(rot)];
      if (!m || !m.audit) continue;
      for (const g of m.audit) {
        count += g.faces.length;
        const r = HK.Pipe.auditNormals(g.faces, g.interior);
        for (const item of r) bad.push({ rot: rot, group: g.name, item: item });
      }
    }
    return { bad: bad, count: count };
  }

  function noHoles(ids, w, h) {
    const seen = new Uint8Array(w * h);
    const stack = [];
    for (let x = 0; x < w; x++) {
      stack.push(x, (h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      stack.push(y * w, y * w + w - 1);
    }
    while (stack.length) {
      const i = stack.pop();
      if (i < 0 || i >= w * h || seen[i] || ids[i]) continue;
      seen[i] = 1;
      const x = i % w;
      if (x > 0) stack.push(i - 1);
      if (x < w - 1) stack.push(i + 1);
      if (i >= w) stack.push(i - w);
      if (i < w * (h - 1)) stack.push(i + w);
    }
    let holes = 0;
    for (let i = 0; i < w * h; i++) if (!ids[i] && !seen[i]) holes++;
    return holes;
  }

  function counts(ids) {
    const c = {};
    for (let i = 0; i < ids.length; i++) c[ids[i]] = (c[ids[i]] || 0) + 1;
    return c;
  }

  function bboxOf(ids, target) {
    const w = ids.__w, h = ids.__h;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = ids[y * w + x];
        if (target.indexOf(v) < 0) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1,
      h: y1 - y0 + 1 };
  }

  function rgbHash(rgba) {
    const bytes = new Uint8Array(rgba.length);
    for (let i = 0; i < rgba.length; i++) bytes[i] = rgba[i];
    return HK.hashBytes(bytes);
  }

  function selftest(assetOpt) {
    const asset = assetOpt || 'farm_L';
    const lines = [];
    const fail = [];
    let checks = 0, passed = 0;
    function add(name, ok, info) {
      checks++;
      if (ok) { passed++; lines.push('PASS ' + name + (info ? ' :: ' + info : '')); }
      else {
        fail.push(name + (info ? ' :: ' + info : ''));
        lines.push('FAIL ' + name + (info ? ' :: ' + info : ''));
      }
    }
    function test(name, fn) {
      try {
        const r = fn();
        add(name, r !== false && !(r && r.ok === false),
          r && r.info ? r.info : '');
      } catch (e) {
        add(name, false, e && e.message ? e.message : String(e));
      }
    }
    const a = assetData(asset);
    if (!a) {
      lines.push('FAIL farmstead data :: ' + asset);
      lines.push('FARMSTEAD_ISO_FAILED');
      return lines.join('\n');
    }
    const rots = ROTS;
    test('1. vier Rotationen + Maskengroesse', () => {
      const infos = [];
      for (const rot of rots) {
        const m = meta(asset, rot);
        const ids = viewIds(asset, rot);
        if (!m) throw new Error('meta ' + rot);
        if (ids.length !== m.size[0] * m.size[1]) throw new Error('size ' + rot);
        if (m.bad_alpha_px !== 0) throw new Error('alpha ' + rot);
        if (m.bad_id_px !== 0) throw new Error('id ' + rot);
        infos.push(rot + ':' + m.size.join('x'));
      }
      return { ok: true, info: infos.join(' ') };
    });
    test('2. Masken 100% Deckung, keine Loecher', () => {
      const infos = [];
      for (const rot of rots) {
        const m = meta(asset, rot);
        const ids = viewIds(asset, rot);
        const holes = noHoles(ids, m.size[0], m.size[1]);
        if (holes) throw new Error(rot + ' holes=' + holes);
        const c = counts(ids);
        let unknown = 0, n = 0;
        for (const k in c) {
          if (+k && !(String(k) in m.faces)) unknown += c[k];
          if (+k) n += c[k];
        }
        if (unknown) throw new Error(rot + ' unknown=' + unknown);
        if (!n) throw new Error(rot + ' empty');
        infos.push(rot + ':' + n + 'px holes=0');
      }
      return { ok: true, info: infos.join(' ') };
    });
    test('3. Normale (auditNormals) alle aussen, Boden/Dach up', () => {
      const r = audit(asset);
      if (r.bad.length) throw new Error(JSON.stringify(r.bad.slice(0, 4)));
      return { ok: true, info: 'faces=' + r.count + ' bad=0' };
    });
    test('4. Footprint + Sprite im Frame', () => {
      const infos = [];
      const root = assetData(asset).meta;
      const pw = root.parcel[0], ph = root.parcel[1];
      for (const rot of rots) {
        const m = meta(asset, rot);
        if (m.footprint[0] !== pw || m.footprint[1] !== ph) throw new Error('footprint ' + rot);
        if (m.parcel[0] !== pw || m.parcel[1] !== ph) throw new Error('parcel ' + rot);
        const p = paint({ asset: asset, rot: rot, style: 'fachwerk', seed: 1 });
        if (!p.metrics.sprite) throw new Error('sprite ' + rot);
        const s = p.metrics.sprite;
        if (s.x < 0 || s.y < 0 || s.x + s.w > p.width || s.y + s.h > p.height) {
          throw new Error('sprite bounds ' + rot);
        }
        infos.push(rot + ':' + s.w + 'x' + s.h);
      }
      return { ok: true, info: pw + 'x' + ph + ' ' + infos.join(' ') };
    });
    test('5. Daecher + Giebel: Neigung gekoppelt', () => {
      const infos = [];
      for (const rot of rots) {
        const m = meta(asset, rot);
        const run = m.run || { house: 2.0, barn: 2.0 };
        const wings = ['house', 'barn'];
        if (m.rise.stall != null) wings.push('stall');
        for (const wing of wings) {
          const deg = Math.atan(m.rise[wing] / run[wing]) * 180 / Math.PI;
          if (Math.abs(deg - m.pitch[wing]) > 0.01) {
            throw new Error(wing + ' pitch ' + deg);
          }
          if (Math.abs(m.ridge[wing] - (m.eave[wing] + m.rise[wing])) > 1e-6) {
            throw new Error(wing + ' ridge');
          }
        }
        if (Math.abs(m.pitch.house - 56) > 0.01) throw new Error('house 56');
        if (Math.abs(m.pitch.barn - 50) > 0.01) throw new Error('barn 50');
        if (m.pitch.stall != null && Math.abs(m.pitch.stall - 50) > 0.01) {
          throw new Error('stall 50');
        }
        for (const g of m.audit) {
          if (wings.indexOf(g.name) < 0) continue;
          const want = m.pitch[g.name] * Math.PI / 180;
          for (const f of g.faces) {
            if (f.fid !== 2) continue;
            const n = f.normal;
            const slope = Math.hypot(n[0], n[1]);
            if (Math.abs(slope - Math.sin(want)) > 0.02 ||
                Math.abs(n[2] - Math.cos(want)) > 0.02) {
              throw new Error(g.name + ' roof normal ' + n.join(','));
            }
          }
        }
        const ids = viewIds(asset, rot);
        const c = counts(ids);
        if (!c[2] || !c[3]) throw new Error('roof/gable ' + rot);
        infos.push(rot + ':roof=' + c[2] + ' gable=' + c[3]);
      }
      return { ok: true, info: infos.join(' ') };
    });
    test('6. Dach deckt Wandkopf, keine Durchsicht', () => {
      for (const rot of rots) {
        const m = meta(asset, rot);
        const ids = viewIds(asset, rot);
        const w = m.size[0], h = m.size[1];
        for (let x = 0; x < w; x++) {
          let top = -1;
          for (let y = 0; y < h; y++) {
            if (ids[y * w + x] === 1) { top = y; break; }
          }
          if (top < 0) continue;
          const above = top > 0 ? ids[(top - 1) * w + x] : 0;
          if (above === 0 || above === 20 || above === 21) {
            throw new Error(rot + ' wall head x=' + x + ' y=' + top);
          }
        }
      }
      return { ok: true, info: 'wall tops covered' };
    });
    test('7. Heu im Scheunengiebel unter Dach', () => {
      const m = meta(asset, 0);
      if (!m.hay.inside_gable) throw new Error('not inside gable');
      if (!(m.hay.z1 > m.hay.z0)) throw new Error('hay z range');
      if (!(m.hay.z1 < m.hay.roof_z_min)) throw new Error('hay not under roof');
      const ids = viewIds(asset, 0);
      const c = counts(ids);
      if (!c[6]) throw new Error('hay pixels');
      const hp = m.markers.hay;
      if (ids[Math.round(hp[1]) * m.size[0] + Math.round(hp[0])] !== 6) {
        throw new Error('hay marker not hay');
      }
      if (asset === 'farm_L') {
        if (!(m.hay.z0 > m.hay.gate_z1)) throw new Error('hay not above gate');
        const gate = m.markers.barn_gate;
        if (!(hp[1] < gate[1])) throw new Error('hay not above gate on screen');
      } else {
        if (!(m.hay.z0 > m.eave.barn)) throw new Error('hay below barn eave');
        if (!m.markers.barn_gate) throw new Error('gate marker');
      }
      return { ok: true, info: 'z ' + m.hay.z0 + '-' + m.hay.z1 +
        ' < roof ' + m.hay.roof_z_min.toFixed(2) };
    });
    test('8. Tueren distinct, kein Overlap, Hofseite', () => {
      const idList = asset === 'farm_U' ? [4, 5, 8] : [4, 5];
      const seen = {};
      for (const rot of rots) {
        const m = meta(asset, rot);
        const ids = viewIds(asset, rot);
        const w = m.size[0];
        ids.__w = w; ids.__h = m.size[1];
        const boxes = {};
        for (const id of idList) {
          const b = bboxOf(ids, [id]);
          if (b) { boxes[id] = b; seen[id] = (seen[id] || 0) + 1; }
        }
        const keys = Object.keys(boxes);
        for (let i = 0; i < keys.length; i++) {
          for (let j = i + 1; j < keys.length; j++) {
            const a = boxes[keys[i]], b = boxes[keys[j]];
            const overlap = !(a.x + a.w <= b.x || b.x + b.w <= a.x ||
              a.y + a.h <= b.y || b.y + b.h <= a.y);
            if (overlap) {
              throw new Error('door bbox overlap ' + rot + ' ' +
                keys[i] + '/' + keys[j]);
            }
          }
        }
      }
      for (const id of idList) {
        if (!seen[id]) throw new Error('door rotation missing ' + id);
      }
      if (asset === 'farm_U') {
        const root = assetData(asset).meta;
        const court = root.courtyard;
        const cx = court[0], cy = court[1];
        const cw = court[2], ch = court[3];
        const doors = root.doors;
        for (const name of Object.keys(doors)) {
          const d = doors[name];
          const lo = Math.min(d.lo, d.hi);
          const hi = Math.max(d.lo, d.hi);
          if (d.axis === 'x') {
            const edge = Math.abs(d.at - cx) < 0.02 ||
              Math.abs(d.at - (cx + cw)) < 0.02;
            if (!edge) throw new Error(name + ' x not on court edge');
            if (lo < cy - 0.02 || hi > cy + ch + 0.02) {
              throw new Error(name + ' not in court y');
            }
          } else {
            const edge = Math.abs(d.at - cy) < 0.02 ||
              Math.abs(d.at - (cy + ch)) < 0.02;
            if (!edge) throw new Error(name + ' y not on court edge');
            if (lo < cx - 0.02 || hi > cx + cw + 0.02) {
              throw new Error(name + ' not in court x');
            }
          }
        }
        return { ok: true, info: 'doors=3 ' +
          idList.map(i => i + ':' + (seen[i] || 0)).join(' ') };
      }
      const m = meta(asset, 0);
      const cy = m.markers.courtyard[2];
      for (const key of ['house_door', 'barn_gate']) {
        const p = m.markers[key];
        const su = 1, sv = 1;
        const dx = cy[0] - p[0], dy = cy[1] - p[1];
        if (su * dx + sv * dy <= 0) throw new Error(key + ' faces away');
      }
      return { ok: true, info: 'rot4=' + seen[4] + ' rot5=' + seen[5] };
    });
    test('9. Hof frei (nur Erde/Hof)', () => {
      const root = assetData(asset).meta;
      const rooms = root.rooms || {};
      const court = root.courtyard || [];
      const side = root.side_courtyard || [];
      function area(a, b) {
        const x0 = Math.max(a[0], b[0]);
        const y0 = Math.max(a[1], b[1]);
        const x1 = Math.min(a[0] + a[2], b[0] + b[2]);
        const y1 = Math.min(a[1] + a[3], b[1] + b[3]);
        return Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
      }
      for (const name in rooms) {
        const r = rooms[name];
        if (area(r, court) > 0.001) throw new Error(name + ' in Hof');
        if (area(r, side) > 0.001) throw new Error(name + ' in Seitenhof');
      }
      const infos = [];
      for (const rot of rots) {
        const m = meta(asset, rot);
        const ids = viewIds(asset, rot);
        const c = counts(ids);
        if (!c[21]) throw new Error('kein Hof ' + rot);
        infos.push(rot + ':' + c[21] + 'px');
      }
      const courtRot = COURT_ROT[asset] == null ? 0 : COURT_ROT[asset];
      const m = meta(asset, courtRot);
      const ids = viewIds(asset, courtRot);
      const w = m.size[0];
      for (const p of m.markers.courtyard) {
        const v = ids[Math.round(p[1]) * w + Math.round(p[0])];
        if (v !== 21) throw new Error('courtyard ' + courtRot + ' id=' + v + ' at ' + p);
      }
      return { ok: true, info: infos.join(' ') + ' frei=6/6' };
    });
    test('10. 4 Rotationen unterschiedlich + nicht leer', () => {
      const hashes = {};
      for (const rot of rots) {
        const p = paint({ asset: asset, rot: rot, style: 'fachwerk', seed: 1 });
        if (!p.metrics.sprite) throw new Error('empty ' + rot);
        hashes[rot] = p.metrics.hash;
      }
      const uniq = new Set(Object.values(hashes));
      if (uniq.size !== 4) throw new Error(JSON.stringify(hashes));
      return { ok: true, info: Object.keys(hashes).map(k => k + ':' + hashes[k]).join(' ') };
    });
    test('11. Schnee nur auf up-Flaechen', () => {
      const p = paint({ asset: asset, rot: 0, style: 'fachwerk', seed: 1 });
      const s = snowRGBA(p, 1, { time: 12, doy: 355, palette: 'p01' });
      if (!s.count) throw new Error('kein Schnee');
      let wrong = 0;
      for (let i = 0; i < p.width * p.height; i++) {
        if (!p.base[i]) continue;
        const q = i * 4;
        const snowed = s.rgba[q] > 180 && s.rgba[q + 1] > 190 &&
          s.rgba[q + 2] > 200;
        const nz = p.normals[i * 3 + 2];
        if (snowed && !HK.Pipe.snowable([p.normals[i * 3],
          p.normals[i * 3 + 1], nz])) wrong++;
      }
      if (wrong) throw new Error('snow on walls ' + wrong);
      return { ok: true, info: 'snow_px=' + s.count };
    });
    test('12. Normal-View sauber', () => {
      const p = paint({ asset: asset, rot: 0, style: 'fachwerk', seed: 1 });
      const n = normalRGBA(p);
      let bad = 0, count = 0;
      for (let i = 0; i < p.width * p.height; i++) {
        if (!p.base[i]) continue;
        const q = i * 4;
        if (!n[q + 3]) { bad++; continue; }
        count++;
        if (n[q] === 128 && n[q + 1] === 128 && n[q + 2] === 128) bad++;
      }
      if (!count || bad) throw new Error('normal bad=' + bad);
      return { ok: true, info: 'normal_px=' + count };
    });
    test('13. Determinismus Seed/Hash', () => {
      const a1 = paint({ asset: asset, rot: 0, style: 'fachwerk', seed: 77 });
      const a2 = paint({ asset: asset, rot: 0, style: 'fachwerk', seed: 77 });
      const b1 = paint({ asset: asset, rot: 90, style: 'stone', seed: 77 });
      const b2 = paint({ asset: asset, rot: 90, style: 'stone', seed: 77 });
      if (a1.metrics.hash !== a2.metrics.hash) throw new Error('index hash');
      if (b1.metrics.hash !== b2.metrics.hash) throw new Error('index hash 2');
      const lut = lutFor('p01');
      if (rgbHash(litRGBA(a1, { lut: lut })) !==
          rgbHash(litRGBA(a2, { lut: lut }))) throw new Error('lit hash');
      return { ok: true, info: a1.metrics.hash + '/' + b1.metrics.hash };
    });
    test('14. Palette + Seed Varianten', () => {
      const p = paint({ asset: asset, rot: 0, style: 'fachwerk', seed: 4 });
      const h1 = rgbHash(litRGBA(p, { lut: lutFor('p01') }));
      const h2 = rgbHash(litRGBA(p, { lut: lutFor('p05') }));
      if (h1 === h2) throw new Error('palette identical');
      const q = paint({ asset: asset, rot: 0, style: 'fachwerk', seed: 5 });
      if (p.metrics.hash === q.metrics.hash) throw new Error('seed identical');
      return { ok: true, info: 'p01/p05 + seed 4/5' };
    });
    test('15. Masken-Deckung 100%', () => {
      for (const rot of rots) {
        const p = paint({ asset: asset, rot: rot, style: 'fachwerk', seed: 1 });
        if (p.metrics.coverage < 0.999) {
          throw new Error('coverage ' + rot + ' ' + p.metrics.coverage);
        }
        for (let i = 0; i < p.ids.length; i++) {
          if (p.ids[i] && p.ids[i] !== 0 && !p.base[i]) {
            throw new Error('unpainted id ' + p.ids[i] + ' ' + rot);
          }
        }
      }
      return { ok: true, info: 'coverage=1.0' };
    });
    test('16. Performance', () => {
      const t0 = nowMs();
      for (const rot of rots) {
        paint({ asset: asset, rot: rot, style: 'fachwerk', seed: 1 });
      }
      const ms = Math.round(nowMs() - t0);
      return { ok: ms < 8000, info: '4 rot paint ' + ms + 'ms' };
    });
    test('17. Fenster schmal, dunkel/Stroh', () => {
      const p = paint({ asset: asset, rot: 0, style: 'fachwerk', seed: 1 });
      if (!p.metrics.windows) throw new Error('keine Fenster');
      if (!p.metrics.strawWindows) throw new Error('kein Strohfenster');
      for (const w of p.windows) {
        if (w.w > 8 || w.h > 9) {
          throw new Error('Fenster zu breit ' + w.w + 'x' + w.h);
        }
      }
      return { ok: true, info: 'windows=' + p.metrics.windows +
        ' straw=' + p.metrics.strawWindows };
    });
    if (asset === 'farm_U') {
      test('18. U-Footprint 10x10, Hof 4x5, Raeume im Parcel', () => {
        const root = assetData(asset).meta;
        if (root.parcel[0] !== 10 || root.parcel[1] !== 10) {
          throw new Error('parcel ' + root.parcel.join('x'));
        }
        if (root.footprint[0] !== 10 || root.footprint[1] !== 10) {
          throw new Error('footprint ' + root.footprint.join('x'));
        }
        const court = root.courtyard;
        if (court[2] !== 4 || court[3] !== 5) {
          throw new Error('courtyard ' + court[2] + 'x' + court[3]);
        }
        const rooms = root.rooms || {};
        if (!rooms.house || !rooms.barn || !rooms.stall) {
          throw new Error('rooms incomplete');
        }
        function area(a, b) {
          const x0 = Math.max(a[0], b[0]);
          const y0 = Math.max(a[1], b[1]);
          const x1 = Math.min(a[0] + a[2], b[0] + b[2]);
          const y1 = Math.min(a[1] + a[3], b[1] + b[3]);
          return Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
        }
        for (const name in rooms) {
          const r = rooms[name];
          if (r[0] < 0 || r[1] < 0 || r[0] + r[2] > 10 ||
              r[1] + r[3] > 10) {
            throw new Error(name + ' outside parcel');
          }
          if (area(r, court) > 0.001) throw new Error(name + ' in Hof');
        }
        return { ok: true, info: 'parcel 10x10 hof 4x5 rooms=3' };
      });
      test('19. U-Fluegel Haus/Scheune/Stall, drei Tueren', () => {
        const root = assetData(asset).meta;
        for (const wing of ['house', 'barn', 'stall']) {
          if (!(root.rise[wing] > 0)) throw new Error(wing + ' rise');
          if (!(root.ridge[wing] > root.eave[wing])) {
            throw new Error(wing + ' ridge');
          }
          if (!(root.run[wing] > 0)) throw new Error(wing + ' run');
        }
        const m = meta(asset, 0);
        const groups = {};
        for (const g of m.audit) groups[g.name] = g;
        for (const wing of ['house', 'barn', 'stall']) {
          const g = groups[wing];
          if (!g) throw new Error('wing missing ' + wing);
          const fids = new Set(g.faces.map(f => f.fid));
          for (const fid of [1, 2, 3]) {
            if (!fids.has(fid)) throw new Error(wing + ' fid ' + fid);
          }
        }
        let door8 = 0;
        for (const rot of rots) {
          const c = counts(viewIds(asset, rot));
          door8 += c[8] || 0;
        }
        if (!door8) throw new Error('kein Stalltor');
        return { ok: true, info: 'wings=3 doors=4/5/8' };
      });
      test('20. Dach an beiden Ecken (Kehle), keine Luecke', () => {
        const rot = COURT_ROT.farm_U;
        const m = meta(asset, rot);
        const ids = viewIds(asset, rot);
        const w = m.size[0], h = m.size[1];
        const out = {};
        for (const key of ['valley_nw', 'valley_ne']) {
          const p = m.markers[key];
          if (!p) throw new Error(key + ' marker');
          const v = ids[Math.round(p[1]) * w + Math.round(p[0])];
          if (v !== 2 && v !== 3) throw new Error(key + ' id=' + v);
          out[key] = v;
        }
        const holes = noHoles(ids, w, h);
        if (holes) throw new Error('holes=' + holes);
        const c = counts(ids);
        if (!c[2] || !c[3]) throw new Error('roof/gable');
        return { ok: true, info: 'NW=' + out.valley_nw +
          ' NE=' + out.valley_ne + ' holes=0' };
      });
    }
    lines.push('SUMMARY ' + JSON.stringify({
      checks: checks, passed: passed, failed: fail.length,
      asset: asset, rotations: rots.length
    }));
    lines.push(fail.length ? 'FARMSTEAD_ISO_FAILED ' + fail.join(' | ')
      : 'FARMSTEAD_ISO_OK');
    return lines.join('\n');
  }

  P.paint = paint;
  P.meta = meta;
  P.viewIds = viewIds;
  P.assets = assets;
  P.lutFor = lutFor;
  P.litRGBA = litRGBA;
  P.normalRGBA = normalRGBA;
  P.snowRGBA = snowRGBA;
  P.maskRGBA = maskRGBA;
  P.lumRGBA = lumRGBA;
  P.audit = audit;
  P.selftest = selftest;
})();
