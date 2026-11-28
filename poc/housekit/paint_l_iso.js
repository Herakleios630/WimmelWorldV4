/* ISO L-house painter: face-local index patterns for walls, roofs, gables,
   shop front and courtyard props. Reads window.HK_L_ISO (raw masks + polygons). */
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
  const HOUSE_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8,
    30, 31, 32, 33, 34, 35, 36, 37]);
  const cache = {};

  function meta(rot) {
    const all = (window.HK_L_ISO || {}).meta || {};
    return all[String(rot)] || null;
  }

  function viewIds(rot) {
    if (cache[rot]) return cache[rot];
    const src = (window.HK_L_ISO || {}).views || {};
    const b64 = src[String(rot)];
    if (!b64) throw new Error('L view missing: ' + rot);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const m = meta(rot);
    if (!m || out.length !== m.size[0] * m.size[1]) {
      throw new Error('L view size: ' + rot);
    }
    cache[rot] = out;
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

  function bboxUV(poly, x, y) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of poly) {
      x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]);
      x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
    }
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    const u = (x - x0) / w, v = (y - y0) / h;
    return { s: u * w, t: (1 - v) * h, w: w, h: h };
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
    const A = poly[0], B = poly[1], C = poly[2];
    const det = (B[1] - C[1]) * (A[0] - C[0]) +
      (C[0] - B[0]) * (A[1] - C[1]);
    if (!det) return null;
    const l1 = ((B[1] - C[1]) * (x - C[0]) +
      (C[0] - B[0]) * (y - C[1])) / det;
    const l2 = ((C[1] - A[1]) * (x - C[0]) +
      (A[0] - C[0]) * (y - C[1])) / det;
    const l3 = 1 - l1 - l2;
    if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) return null;
    const baseLen = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const area2 = Math.abs((B[0] - A[0]) * (C[1] - A[1]) -
      (B[1] - A[1]) * (C[0] - A[0]));
    const height = area2 / Math.max(1, baseLen);
    const along = (l1 + l2) > 1e-6 ? l2 / (l1 + l2) : 0.5;
    return {
      s: along * baseLen,
      t: l3 * height,
      w: baseLen,
      h: height
    };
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

  function wallIndex(s, t, w, h, style, gable, fid, wins) {
    const px = Math.floor(s), py = Math.floor(t);
    let v;
    if (style === 'stone') {
      v = stonePattern(px, py, w, h);
    } else if (style === 'wood') {
      v = woodPattern(px, py, w, h);
    } else if (style === 'fachwerk') {
      v = fachwerkPattern(px, py, w, h, gable);
      if (py > h - 2) v = C.stone + 2;
    } else if (style === 'mixed') {
      if (gable) {
        v = fachwerkPattern(px, py, w, h, true);
      } else if (h > 30) {
        v = (py < h / 2)
          ? stonePattern(px, py, w, h)
          : fachwerkPattern(px, py, w, h, false);
        if (Math.abs(py - h / 2) < 1) v = C.beam + 3;
      } else {
        v = stonePattern(px, py, w, h);
      }
    } else {
      v = C.facade + 3;
    }
    if (wins) {
      for (const win of wins) {
        const wv = windowIndex(px, py, win.x, win.y, win.w, win.h);
        if (wv >= 0) { v = wv; break; }
      }
    }
    if (fid === 3 && h > 30) {
      const dw = 14;
      const dx = Math.round((w - dw) / 2);
      const dv = doorIndex(px, py, dx, dw, 16);
      if (dv >= 0) v = dv;
    }
    return v;
  }

  function wallWindowVisible(poly, pi, fid, polys, depths, ids, W, H,
    wx, wy, ww, wh, sw, sh) {
    const A = poly[0], B = poly[1], D = poly[3] || poly[2];
    const corner = (sx, sy) => {
      const u = sx / sw, v = sy / sh;
      return [A[0] + u * (B[0] - A[0]) + v * (D[0] - A[0]),
        A[1] + u * (B[1] - A[1]) + v * (D[1] - A[1])];
    };
    const pts = [corner(wx, wy), corner(wx + ww, wy),
      corner(wx, wy + wh), corner(wx + ww, wy + wh)];
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const pt of pts) {
      x0 = Math.min(x0, pt[0]); x1 = Math.max(x1, pt[0]);
      y0 = Math.min(y0, pt[1]); y1 = Math.max(y1, pt[1]);
    }
    x0 = Math.max(0, Math.floor(x0) - 1); x1 = Math.min(W - 1, Math.ceil(x1) + 1);
    y0 = Math.max(0, Math.floor(y0) - 1); y1 = Math.min(H - 1, Math.ceil(y1) + 1);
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

  function wallWindowsFor(fid, poly, pi, polys, depths, ids, W, H, seed) {
    const A = poly[0], B = poly[1], D = poly[3] || poly[2];
    const sw = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const sh = Math.hypot(D[0] - A[0], D[1] - A[1]);
    if (sh <= 30) return [];
    const out = [];
    const wide = sw >= 90;
    const rows = [
      { y: Math.round(sh * 0.69), name: 'upper',
        max: wide ? 3 : 2 },
      { y: Math.round(sh * 0.24), name: 'lower',
        max: wide ? 2 : 1 }
    ];
    const slots = [0.18, 0.38, 0.58, 0.78];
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
      let want = row.name === 'lower'
        ? (wide ? 1 + (rng() < 0.65 ? 1 : 0) : 1)
        : (wide ? 2 + (rng() < 0.45 ? 1 : 0)
          : 1 + (rng() < 0.50 ? 1 : 0));
      want = Math.min(want, row.max);
      const chosen = [];
      for (const c of cand) {
        if (chosen.length >= want) break;
        const ww = 8, wh = 9;
        const jitter = (rng() - 0.5) * 0.05;
        const wx = Math.round(sw * (c.f + jitter));
        if (wx < 2 || wx + ww > sw - 2) continue;
        if (row.y < 2 || row.y + wh > sh - 2) continue;
        let tooClose = false;
        for (const cx of chosen) {
          if (Math.abs(cx - wx) < 10) { tooClose = true; break; }
        }
        if (tooClose) continue;
        if (fid === 3 && row.name === 'lower') {
          const dx = Math.round((sw - 14) / 2);
          if (wx < dx + 14 && wx + ww > dx) continue;
        }
        const vis = wallWindowVisible(poly, pi, fid, polys, depths, ids,
          W, H, wx, row.y, ww, wh, sw, sh);
        if (vis.ok) {
          out.push({ fid: fid, poly: pi, x: wx, y: row.y, w: ww, h: wh,
            row: row.name, expected: vis.expected, visible: vis.visible });
          chosen.push(wx);
        }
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
    let v = materialFill(px, py, w, h, style);
    if (t < 3) v = C.beam + 3;
    const half = w / 2;
    const left = half * (t / Math.max(1, h));
    const right = w - left;
    if (Math.abs(s - left) < 1.4 || Math.abs(s - right) < 1.4) v = C.beam + 2;
    if (Math.abs(s - half) < 1) v = C.beam + 2;
    if (Math.abs(t - h * 0.45) < 1.2) v = C.beam + 3;
    return v;
  }

  function propIndex(fid, x, y, face, pick) {
    const shade = face === 1 ? 2 : (face === 0 ? -2 : 0);
    let local = null;
    if (pick && pick.poly && (fid === 33 || fid === 34 || fid === 36)) {
      const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
      if (uv) local = { s: uv.u * uv.w, t: uv.v * uv.h, w: uv.w, h: uv.h };
    }
    switch (fid) {
      case 30: {
        if (pick && pick.poly) {
          const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
          if (uv) {
            const s = uv.u * uv.w, t = uv.v * uv.h;
            if (s < 1 || s > uv.w - 2 || t < 1 || t > uv.h - 2) {
              return C.stone + 1;
            }
            const fx = s / Math.max(1, uv.w), fy = t / Math.max(1, uv.h);
            if (Math.abs(fx - 0.5) < 0.04 || Math.abs(fy - 0.5) < 0.06) {
              return C.wood + 2;
            }
            return C.glass + (fy < 0.25 ? 5 : 3);
          }
        }
        return C.glass + 3;
      }
      case 31:
        return C.cloth + (((x + y) >> 2) % 2 ? 5 : 3) + (face === 1 ? 1 : 0);
      case 32:
        return C.cloth + 5 + (face === 1 ? 1 : 0);
      case 33: {
        if (local) {
          if (face === 1) {
            const cx = local.w * 0.5, cy = local.h * 0.5;
            const d = Math.hypot(local.s - cx, local.t - cy);
            const r = Math.min(local.w, local.h);
            if (d < r * 0.18) return C.roof + 7;
            if (d < r * 0.34) return C.roof + 5;
            return C.shadow + 1;
          }
          const s = Math.floor(local.s), t = Math.floor(local.t);
          let v = (t % 3 === 0) ? C.stone + 1
            : (t % 3 === 1 ? C.stone + 4 : C.stone + 3);
          if ((s + (Math.floor(t / 3) % 2) * 3) % 7 === 0) v = C.stone + 2;
          v += shade;
          if ((face === 3 || face === 4) &&
              local.s > local.w * 0.3 && local.s < local.w * 0.7 &&
              local.t > local.h * 0.25 && local.t < local.h * 0.7) {
            v = C.roof + (face === 3 ? 6 : 5);
          }
          return v;
        }
        return C.stone + 2 + shade;
      }
      case 34: {
        if (local) {
          if (face === 1) return C.metal + 2;
          const t = Math.floor(local.t);
          return (t % 3 === 0 ? C.stone + 1 : C.stone + 3) + shade;
        }
        return C.stone + 4 + shade;
      }
      case 35:
        return C.metal + (face === 1 ? 5 : 3) + (face === 0 ? -2 : 0);
      case 36: {
        if (local && face === 1) {
          const q = (Math.floor(local.s / 3) + Math.floor(local.t / 3)) % 2;
          return C.wood + (q ? 5 : 3);
        }
        if (local) {
          const t = Math.floor(local.t);
          return C.wood + ((t % 4 === 0) ? 1 : 3) + shade;
        }
        return C.wood + 3 + shade;
      }
      case 37: {
        if (pick && pick.poly) {
          const uv = quadUV(pick.poly, x + 0.5, y + 0.5);
          if (uv) {
            const s = uv.u * uv.w, t = uv.v * uv.h;
            if (s < 1 || s > uv.w - 2) return C.stone + 1;
            let v = C.wood + 3;
            if (Math.floor(s) % 3 === 0) v = C.wood + 1;
            if (s > uv.w * 0.7 && t > uv.h * 0.4 && t < uv.h * 0.6) {
              v = C.metal + 5;
            }
            return v;
          }
        }
        return C.wood + 1;
      }
      default:
        return C.facade + 3;
    }
  }

  function groundIndex(fid, x, y) {
    const n = (x * 37 + y * 73) % 13;
    if (fid === 21) return C.earth + (n < 4 ? 4 : 3);
    return C.foliage + (n < 3 ? 4 : (n > 10 ? 1 : 2));
  }

  function paint(opts) {
    const o = opts || {};
    const rot = [0, 90, 180, 270].indexOf(o.rot) >= 0 ? o.rot : 0;
    const style = ['fachwerk', 'stone', 'wood', 'mixed'].indexOf(o.style) >= 0
      ? o.style : 'fachwerk';
    const seed = o.seed == null ? 1 : (o.seed | 0);
    const m = meta(rot);
    const ids = viewIds(rot);
    if (!m) throw new Error('no L meta for ' + rot);
    const w = m.size[0], h = m.size[1];
    const ib = new HK.IB(w, h);
    const polys = m.faces_px || {};
    const depths = m.faces_depth || {};
    const faces = {};
    const normalsArr = new Float32Array(w * h * 3);
    const emissive = new Uint8Array(w * h);
    const faceNormals = m.faces_normal || {};
    const wallWindows = {};
    const allWindows = [];
    for (const fid of [1, 2, 3, 4]) {
      const list = polys[String(fid)] || [];
      for (let pi = 0; pi < list.length; pi++) {
        const wins = wallWindowsFor(fid, list[pi], pi, polys, depths,
          ids, w, h, seed);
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
        let v;
        let pick = null;
        if (fid === 20 || fid === 21) {
          v = groundIndex(fid, x, y);
        } else if (fid >= 1 && fid <= 8) {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          if (fid <= 4) {
            const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
            const wins = pick ? wallWindows[fid + ':' + pick.index] : null;
            v = uv ? wallIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h,
              style, false, fid, wins) : C.facade + 3;
          } else if (fid <= 6) {
            const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
            v = uv ? roofIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h,
              fid === 6, fid === 5) : C.roof + 3;
          } else {
            const g = pick && triangleUV(pick.poly, x + 0.5, y + 0.5);
            v = g ? gableIndex(g.s, g.t, g.w, g.h, style) : C.facade + 3;
          }
        } else {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          v = propIndex(fid, x, y, pick ? pick.index : -1, pick);
        }
        ib.data[i] = v;
        let nx = 0.0, ny = 0.0, nz = 1.0;
        const fn = faceNormals[String(fid)];
        if (fid !== 20 && fid !== 21 && fn && pick && fn[pick.index]) {
          nx = fn[pick.index][0];
          ny = fn[pick.index][1];
          nz = fn[pick.index][2];
        }
        normalsArr[i * 3] = nx;
        normalsArr[i * 3 + 1] = ny;
        normalsArr[i * 3 + 2] = nz;
        if (v >= C.glass && v < C.glass + 8) {
          emissive[i] = 1;
        } else if (fid === 33 && v >= C.roof && v < C.roof + 8) {
          emissive[i] = 2;
        }
      }
    }
    const base = ib.data.slice();
    let outline = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (HOUSE_IDS.has(ids[i])) continue;
        if (ids[i] !== 20 && ids[i] !== 21 && ids[i] !== 0) continue;
        const near = (x > 0 && HOUSE_IDS.has(ids[i - 1])) ||
          (x < w - 1 && HOUSE_IDS.has(ids[i + 1])) ||
          (y > 0 && HOUSE_IDS.has(ids[i - w])) ||
          (y < h - 1 && HOUSE_IDS.has(ids[i + w]));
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
        if (!HOUSE_IDS.has(ids[y * w + x])) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    const bands = HK.bandsUsed(ib.histogram()).length;
    return {
      rot: rot, style: style, width: w, height: h,
      ids: ids, base: base, index: ib, outline: outline,
      normals: normalsArr, emissive: emissive, windows: allWindows,
      metrics: {
        sprite: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        faces: faces, bands: bands,
        scene: m, hash: HK.hashBytes(ib.data)
      }
    };
  }

  HK.liso = { paint: paint, viewIds: viewIds, meta: meta };
})();



