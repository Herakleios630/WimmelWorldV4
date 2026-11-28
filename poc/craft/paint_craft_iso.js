(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const B = HK.BANDS;
  const C = {
    wood: B.wood.start, stone: B.stone.start, metal: B.metal.start,
    facade: B.facade.start, roof: B.roof.start, glass: B.glass.start,
    foliage: B.foliage.start, earth: B.earth.start, cloth: B.cloth.start,
    straw: B.straw.start, shadow: B.shadow.start, beam: B.beam.start,
    outline: B.outline.start
  };
  const ALL_ROTS = [0, 90, 180, 270];
  const SHELLS = ['fachwerk', 'stone', 'wood', 'mixed'];
  const HOUSE_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 20, 21,
    30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45,
    46, 53, 55]);
  const SHELL_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8,
    30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45,
    46, 53, 55]);
  const GLYPHS = {
    smithy: ['...#...', '..##...', '.####..', '..#....', '.#.#...'],
    bakery: ['.......', '.#####.', '#######', '#######', '.#####.'],
    weaving: ['.......', '..###..', '.#####.', '#######', '..###..'],
    brewery: ['.#.#.#.', '#######', '.#####.', '#######', '.#.#.#.'],
    cooper: ['.#.#.#.', '#######', '#.###.#', '#######', '.#.#.#.'],
    carpentry: ['.......', '.#####.', '..###..', '...#...', '..#....'],
    tannery: ['.#...#.', '#######', '.#####.', '.#####.', '.#...#.'],
    pottery: ['..###..', '.#####.', '#######', '.#####.', '..###..'],
    butcher: ['..###..', '.####..', '.####..', '..#....', '.##....'],
    apothecary: ['...#...', '.#####.', '...#...', '.#####.', '...#...']
  };
  const SIGN_FIELD = {
    smithy: C.metal + 4,
    bakery: C.cloth + 5,
    weaving: C.cloth + 2,
    brewery: C.wood + 2,
    cooper: C.wood + 4,
    carpentry: C.wood + 3,
    tannery: C.earth + 4,
    pottery: C.stone + 5,
    butcher: C.cloth + 1,
    apothecary: C.glass + 2
  };
  const FACE_COLOURS = {
    0: [0, 0, 0], 1: [222, 208, 176], 2: [190, 178, 152],
    3: [208, 194, 164], 4: [172, 160, 136], 5: [200, 85, 46],
    6: [142, 58, 32], 7: [228, 214, 182], 8: [188, 172, 140],
    20: [74, 96, 62], 21: [128, 106, 72], 30: [120, 170, 200],
    31: [190, 60, 50], 32: [220, 176, 70], 33: [90, 84, 78],
    34: [130, 126, 118], 35: [80, 84, 92], 36: [120, 88, 52],
    37: [92, 62, 38], 38: [150, 100, 55], 39: [110, 80, 50],
    40: [90, 80, 60], 41: [30, 30, 34], 42: [170, 120, 70],
    43: [180, 70, 60], 44: [140, 145, 150], 45: [210, 190, 110],
    46: [120, 82, 45], 53: [255, 140, 30], 55: [60, 120, 170]
  };
  const VIEW = [0.5533, 0.5533, 0.6227];
  const SCR_R = [0.7071, -0.7071, 0];
  const SCR_U = [-0.4423, -0.4423, 0.7863];
  const FIRE_STOPS = [
    [64, 8, 4], [96, 14, 5], [136, 26, 7], [180, 46, 10],
    [220, 78, 17], [246, 120, 30], [255, 168, 58], [255, 210, 110],
    [255, 240, 180], [255, 252, 228]
  ];
  const PUFF = [
    [0, 0, 1, 1, 1, 0, 0],
    [0, 1, 2, 2, 1, 1, 0],
    [1, 2, 2, 3, 2, 1, 1],
    [1, 2, 3, 3, 2, 2, 1],
    [0, 1, 2, 2, 2, 1, 0],
    [0, 0, 1, 1, 1, 0, 0],
    [0, 0, 0, 1, 0, 0, 0]
  ];
  const FX_FIRE = new Set(['smithy', 'bakery', 'pottery']);
  const FX_SPARKS = new Set(['smithy']);
  const FX_STEAM = new Set(['brewery']);
  const SMOKE_CYCLE = 3.6;
  const cache = {};

  function data() {
    return window.HK_CRAFT_ISO || {};
  }

  function meta() {
    return data().meta || {};
  }

  function trades() {
    return (meta().trade_order || []).slice();
  }

  function tradeInfo(trade) {
    return (meta().trades || {})[String(trade)] || null;
  }

  function tradeMeta(trade, rot) {
    const t = (meta().views || {})[String(trade)];
    if (!t) return null;
    return t[String(rot)] || null;
  }

  function paletteFor(trade) {
    const t = tradeInfo(trade);
    return (t && t.palette) || 'p01';
  }

  function fxFor(trade) {
    return {
      fire: FX_FIRE.has(trade),
      sparks: FX_SPARKS.has(trade),
      embers: FX_FIRE.has(trade),
      smoke: true,
      steam: FX_STEAM.has(trade)
    };
  }

  function resolveFx(trade, override) {
    const fx = fxFor(trade);
    if (!override) return fx;
    for (const key in fx) {
      if (override[key] != null) fx[key] = !!override[key];
    }
    return fx;
  }

  function viewIds(trade, rot) {
    const key = trade + ':' + rot;
    if (cache[key]) return cache[key];
    const group = (data().views || {})[String(trade)] || {};
    const b64 = group[String(rot)];
    if (!b64) throw new Error('craft view missing: ' + key);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const m = tradeMeta(trade, rot);
    if (!m || out.length !== m.size[0] * m.size[1]) {
      throw new Error('craft view size: ' + key);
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
    const uc = Math.min(1, Math.max(0, u));
    const vc = Math.min(1, Math.max(0, v));
    const w = Math.hypot(ax, ay);
    const h = Math.hypot(bx, by);
    return { u: uc, v: vc, s: uc * w, t: vc * h, w: w, h: h };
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
    return { u: along, v: l3, s: along * baseLen, t: l3 * height,
      w: baseLen, h: height };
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

  function wallIndex(s, t, w, h, style, fid, wins) {
    const px = Math.floor(s), py = Math.floor(t);
    let v;
    if (style === 'stone') {
      v = stonePattern(px, py, w, h);
    } else if (style === 'wood') {
      v = woodPattern(px, py, w, h);
    } else if (style === 'fachwerk') {
      v = fachwerkPattern(px, py, w, h, false);
      if (py > h - 2) v = C.stone + 2;
    } else if (style === 'mixed') {
      if (h > 30) {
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
    return v;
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
    if (Math.abs(s - left) < 1.4 || Math.abs(s - right) < 1.4) {
      v = C.beam + 2;
    }
    if (Math.abs(s - half) < 1) v = C.beam + 2;
    if (Math.abs(t - h * 0.45) < 1.2) v = C.beam + 3;
    return v;
  }

  function groundIndex(fid, x, y) {
    const n = (x * 37 + y * 73) % 13;
    if (fid === 21) return C.earth + (n < 4 ? 4 : 3);
    return C.foliage + (n < 3 ? 4 : (n > 10 ? 1 : 2));
  }

  function clothPattern(px, py, w, h) {
    let v = C.cloth + 3;
    if (py % 4 === 0) v = C.cloth + 2;
    else if (py % 4 === 3) v = C.cloth + 5;
    if (px % 6 === 0) v = C.cloth + 1;
    if (px < 1 || px > w - 2) v = C.cloth + 5;
    return v;
  }

  function metalPattern(px, py, w, h) {
    let v = C.metal + 3;
    if (py % 3 === 0) v = C.metal + 5;
    else if (py % 3 === 2) v = C.metal + 1;
    if (px % 7 === 0) v = C.metal + 4;
    if (px < 1 || px > w - 2) v = C.metal + 6;
    return v;
  }

  function fireIndex(px, py) {
    const n = (px * 7 + py * 13) % 9;
    if (n < 3) return C.roof + 7;
    if (n < 5) return C.roof + 6;
    if (n < 7) return C.roof + 5;
    return C.metal + 5;
  }

  function waterIndex(px, py) {
    let v = C.glass + 2;
    if (py % 3 === 0) v = C.glass + 4;
    if ((px + py * 2) % 11 === 0) v = C.glass + 5;
    return v;
  }

  function earthIndex(px, py) {
    let v = C.earth + 3;
    if (py % 3 === 0) v = C.earth + 1;
    if ((px * 7 + py * 13) % 17 === 0) v = C.earth + 5;
    return v;
  }

  function strawIndex(px, py) {
    let v = C.straw + 3;
    if (py % 2 === 0) v = C.straw + 4;
    if ((px * 5 + py * 7) % 11 === 0) v = C.straw + 2;
    if (px % 9 === 0) v = C.straw + 5;
    return v;
  }

  function foliageIndex(px, py) {
    let v = C.foliage + 3;
    if (py % 3 === 0) v = C.foliage + 2;
    if ((px * 5 + py * 11) % 13 === 0) v = C.foliage + 5;
    if (px < 1 || px > 9) v = C.foliage + 1;
    return v;
  }

  function signIndex(trade, uv) {
    if (!uv) return C.facade + 4;
    const u = uv.u, v = uv.v;
    if (u < 0.06 || u > 0.94 || v < 0.12 || v > 0.88) {
      return SIGN_FIELD[trade] == null ? C.wood + 1 : SIGN_FIELD[trade];
    }
    const field = C.facade + 4;
    const glyph = GLYPHS[trade] || GLYPHS.smithy;
    const gu = Math.floor((u - 0.08) / 0.84 * 7);
    const gv = Math.floor((1 - v - 0.12) / 0.74 * 5);
    const ink = C.outline + 1;
    if (gv >= 0 && gv < glyph.length && gu >= 0 && gu < 7 &&
        glyph[gv].charAt(gu) === '#') {
      return ink;
    }
    return field;
  }

  function propIndex(fid, uv, x, y, face, trade) {
    const px = uv ? Math.floor(uv.s) : x;
    const py = uv ? Math.floor(uv.t) : y;
    const w = uv ? uv.w : 8;
    const h = uv ? uv.h : 8;
    const shade = face === 1 ? 1 : (face === 0 ? -1 : 0);
    switch (fid) {
      case 30: {
        if (uv) {
          const s = uv.s, t = uv.t;
          if (s < 1 || s > uv.w - 2 || t < 1 || t > uv.h - 2) {
            return C.stone + 1;
          }
          const fx = s / Math.max(1, uv.w), fy = t / Math.max(1, uv.h);
          if (Math.abs(fx - 0.5) < 0.04 || Math.abs(fy - 0.5) < 0.06) {
            return C.wood + 2;
          }
          return C.glass + (fy < 0.25 ? 5 : 3);
        }
        return C.glass + 3;
      }
      case 31:
        return C.cloth + (((px + py) >> 2) % 2 ? 5 : 3) + shade;
      case 32:
        return signIndex(trade, uv);
      case 33: {
        let v = stonePattern(px, py, w, h) + shade;
        if (py < 2) v = C.stone + 2;
        return v;
      }
      case 34: {
        if (face === 1) return C.metal + 2;
        let v = (py % 3 === 0) ? C.stone + 1
          : (py % 3 === 1 ? C.stone + 4 : C.stone + 3);
        if ((px + (Math.floor(py / 3) % 2) * 3) % 7 === 0) v = C.stone + 2;
        return v + shade;
      }
      case 35:
        return metalPattern(px, py, w, h);
      case 36: {
        if (face === 1) {
          const q = (Math.floor(px / 3) + Math.floor(py / 3)) % 2;
          return C.wood + (q ? 5 : 3);
        }
        return woodPattern(px, py, w, h);
      }
      case 37: {
        if (uv) {
          const s = uv.s, t = uv.t;
          if (s < 1 || s > uv.w - 2) return C.stone + 1;
          let v = C.wood + 3;
          if (Math.floor(s) % 3 === 0) v = C.wood + 1;
          if (s > uv.w * 0.7 && t > uv.h * 0.4 && t < uv.h * 0.6) {
            v = C.metal + 5;
          }
          return v;
        }
        return C.wood + 1;
      }
      case 38:
        return woodPattern(px, py, w, h);
      case 39:
        return woodPattern(px, py, w, h);
      case 40: {
        const v = (py < 2 || px < 2 || px > w - 3)
          ? C.stone + 3 : earthIndex(px, py);
        return v + shade;
      }
      case 41: {
        const n = (px * 11 + py * 7) % 7;
        return n < 2 ? C.shadow + 3 : (n < 5 ? C.shadow + 2 : C.shadow + 1);
      }
      case 42:
        return earthIndex(px, py) + shade;
      case 43:
        if (trade === 'brewery' || trade === 'apothecary') {
          return foliageIndex(px, py);
        }
        return clothPattern(px, py, w, h);
      case 44:
        return metalPattern(px, py, w, h);
      case 45:
        return strawIndex(px, py);
      case 46: {
        let v = woodPattern(px, py, w, h);
        if (face === 1) v = C.wood + 5;
        return v;
      }
      case 53:
        return fireIndex(px, py);
      case 55:
        return waterIndex(px, py);
      default:
        return C.facade + 3;
    }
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

  function wallWindowsFor(fid, poly, pi, polys, depths, ids, W, H, seed) {
    const A = poly[0], Bv = poly[1], D = poly[3] || poly[2];
    const sw = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
    const sh = Math.hypot(D[0] - A[0], D[1] - A[1]);
    if (sh <= 30) return [];
    const out = [];
    const wide = sw >= 90;
    const rows = [
      { y: Math.round(sh * 0.69), name: 'upper', max: wide ? 3 : 2 },
      { y: Math.round(sh * 0.24), name: 'lower', max: wide ? 2 : 1 }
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
    const tint = [lerp(0.62, 1.00, twi), lerp(0.72, 0.96, twi),
      lerp(1.00, 0.88, twi)];
    return {
      dir: sunDir,
      intensity: (0.25 + 0.70 * Math.sin(Math.max(0, elev))) * twi,
      ambient: 0.13 + twi * (0.27 + 0.20 * Math.max(0, elev)),
      tint: tint,
      moon: { dir: moonDir, intensity: (1 - twi) * 0.17,
        tint: [0.74, 0.82, 1.0] },
      twi: twi, day: elev > 0.02, elev: elev
    };
  }

  function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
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

  function n2hash(ix, iy) {
    let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function noise2(x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = n2hash(x0, y0), b = n2hash(x0 + 1, y0);
    const c = n2hash(x0, y0 + 1), d = n2hash(x0 + 1, y0 + 1);
    const top = a + (b - a) * sx;
    const bot = c + (d - c) * sx;
    return top + (bot - top) * sy;
  }

  function snowHeight(px, py) {
    return noise2(px * 0.12, py * 0.12) * 0.70 +
      noise2(px * 0.31 + 7.3, py * 0.31 + 3.1) * 0.30;
  }

  function glintK(px, py, face, lx, ly) {
    if (face < 0.62) return 0;
    const cr = noise2(px * 1.55 + lx * 29.0 + 5.1,
      py * 1.55 + ly * 29.0 + 9.7);
    if (cr <= 0.82) return 0;
    return Math.min(1, (cr - 0.82) * 4.2 + face * 0.12);
  }

  function fireCol(k) {
    const n = FIRE_STOPS.length - 1;
    return FIRE_STOPS[Math.max(0, Math.min(n, Math.round(k * n)))];
  }

  function bboxIndices(list, w) {
    if (!list.length) return null;
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const i of list) {
      const x = i % w, y = (i / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return { x0: x0, y0: y0, x1: x1, y1: y1,
      w: x1 - x0 + 1, h: y1 - y0 + 1, n: list.length,
      cx: (x0 + x1) * 0.5, cy: (y0 + y1) * 0.5 };
  }

  function clusterPixels(list, w, radius) {
    if (!list.length) return [];
    const has = new Set(list);
    const seen = new Set();
    const groups = [];
    for (const start of list) {
      if (seen.has(start)) continue;
      const stack = [start];
      const cells = [];
      seen.add(start);
      while (stack.length) {
        const i = stack.pop();
        cells.push(i);
        const x = i % w, y = (i / w) | 0;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0) continue;
            const ni = ny * w + nx;
            if (has.has(ni) && !seen.has(ni)) {
              seen.add(ni);
              stack.push(ni);
            }
          }
        }
      }
      groups.push(bboxIndices(cells, w));
    }
    return groups.sort((a, b) => a.cx - b.cx);
  }

  function fireCoalLevel(px, py, box, ph) {
    const nx = (px - box.cx) / Math.max(3, box.w * 0.5);
    const ny = (py - box.cy) / Math.max(3, box.h * 0.5);
    const radial = Math.max(0, 1 - Math.hypot(nx, ny));
    const n1 = noise2(px * 0.62 + ph * 2.9, py * 0.62 - ph * 4.1);
    const n2 = noise2(px * 1.31 - ph * 4.3 + 7.0, py * 1.31 + ph * 2.1);
    const flick = 0.5 + 0.5 * Math.sin(ph * 8.0 + px * 0.9 + py * 0.55);
    return Math.max(0, Math.min(1,
      0.12 + 0.32 * radial + 0.34 * n1 + 0.14 * n2 + 0.12 * flick));
  }

  function drawFlames(out, comp, box, ph, sparks, gain) {
    const w = comp.width, h = comp.height;
    const g = gain == null ? 1 : gain;
    const put = (x, y, kf) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const idx = y * w + x;
      if (!comp.index.data[idx]) return;
      const col = fireCol(Math.max(0, Math.min(1, kf)));
      const q = idx * 4;
      out[q] = col[0] * g;
      out[q + 1] = col[1] * g;
      out[q + 2] = col[2] * g;
      out[q + 3] = 255;
    };
    for (let k = 0; k < 4; k++) {
      const off = (k - 1.5) * 2.6;
      const hgt = 4 + Math.floor(4.4 *
        (0.5 + 0.5 * noise2(ph * 1.9 + k * 3.7, k * 2.1 + 1.3)));
      for (let yy = 0; yy < hgt; yy++) {
        const sway = Math.sin(ph * 4.6 + k * 1.9 + yy * 0.7) *
          (0.7 + yy * 0.12);
        const x = Math.round(box.cx + off + sway);
        const y = box.y0 - 1 - yy;
        const n = noise2(x * 1.9 + ph * 5.1, y * 1.9 - ph * 2.7);
        put(x, y, 0.94 - 0.46 * (yy / hgt) + (n - 0.5) * 0.18);
      }
    }
    if (sparks) {
      for (let s = 0; s < 4; s++) {
        const life = (ph * 0.55 + s * 0.29) % 1;
        if (life > 0.86) continue;
        const x = Math.round(box.cx + Math.sin(ph * 1.7 + s * 2.4) *
          (2 + 7 * life) + (s - 1.5) * 1.5);
        const y = Math.round(box.y0 - 6 - life * 18);
        put(x, y, 0.86 * (1 - life) + 0.08);
      }
      for (let s = 0; s < 7; s++) {
        const life = (ph * 0.85 + s * 0.173) % 1;
        if (life > 0.9) continue;
        const sway = Math.sin(ph * 3.1 + s * 1.7) * (1.2 + life * 4.0);
        const x = Math.round(box.cx + (s - 3) * 1.15 + sway);
        const y = Math.round(box.y0 - 2 - life * (9 + (s % 3) * 3));
        const n = noise2(x * 2.3 + ph * 7.1, y * 2.3 - ph * 3.3);
        if (n < 0.32) continue;
        put(x, y, 0.96 * (1 - life) + 0.10);
      }
    }
  }

  function puffColour(lx, ly, light) {
    const r2 = Math.min(1, lx * lx + ly * ly);
    const pnz = Math.sqrt(Math.max(0.12, 1 - r2));
    let nx = SCR_R[0] * lx + SCR_U[0] * ly + VIEW[0] * pnz;
    let ny = SCR_R[1] * lx + SCR_U[1] * ly + VIEW[1] * pnz;
    let nz = SCR_R[2] * lx + SCR_U[2] * ly + VIEW[2] * pnz;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const ndl = Math.max(0, nx * light.dir[0] + ny * light.dir[1] +
      nz * light.dir[2]);
    const sh = 0.16 + Math.min(1.25, ndl * light.intensity * 1.10);
    const q = c => Math.round(Math.max(0, Math.min(255, c)) / 6) * 6;
    return [
      q(216 * sh * light.tint[0]),
      q(222 * sh * light.tint[1]),
      q(232 * sh * light.tint[2])
    ];
  }

  function vatAnchor(comp) {
    const w = comp.width;
    let x0 = 1e9, y0 = 1e9, x1 = -1, n = 0;
    for (let i = 0; i < comp.ids.length; i++) {
      if (comp.ids[i] !== 39) continue;
      const x = i % w, y = (i / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      n++;
    }
    if (n < 8) return null;
    return { x: (x0 + x1) * 0.5, y: y0 - 1, kind: 'steam', id: 90 };
  }

  function smokeAnchors(comp, fx) {
    const list = ((comp.metrics.scene || {}).smoke_px || []);
    const out = [];
    for (let i = 0; i < list.length; i++) {
      out.push({ x: list[i][0], y: list[i][1], kind: 'chimney', id: i });
    }
    if (fx && fx.steam) {
      const v = vatAnchor(comp);
      if (v) out.push(v);
    }
    return out;
  }

  function smokePuffs(comp, opts) {
    const o = opts || {};
    const fx = o.fx ? resolveFx(comp.trade, o.fx)
      : (comp.fx || fxFor(comp.trade));
    if (!fx.smoke) return [];
    const anchors = smokeAnchors(comp, fx);
    if (!anchors.length) return [];
    const phase = o.phase == null ? 0 : o.phase;
    const seed = o.seed == null ? 1 : (o.seed | 0);
    const puffs = [];
    for (let ai = 0; ai < anchors.length; ai++) {
      const a = anchors[ai];
      const steam = a.kind === 'steam';
      const n = steam ? 8 : 12;
      for (let k = 0; k < n; k++) {
        const h1 = n2hash(Math.imul(seed, 97) + ai * 31 + 7, k * 13 + 3);
        const h2 = n2hash(Math.imul(seed, 53) + ai * 17 + 11, k * 29 + 5);
        let t = ((phase / SMOKE_CYCLE) + (k + h1 * 0.55) / n) % 1;
        if (t < 0) t += 1;
        const alpha = 0.58 * (1 - t) * Math.min(1, t * 7);
        if (alpha <= 0.002) continue;
        const rise = steam ? 14 : 20;
        const drift = (steam ? -0.35 : 0.90) + (h2 - 0.5) * 0.7;
        const x = a.x + drift * rise * t * 0.9 + (h1 - 0.5) * 2.2;
        const y = a.y - 2 - rise * t;
        const size = (steam ? 4 : 6) + Math.floor(t * 3) +
          (h2 < 0.45 ? 0 : 1);
        puffs.push({ x: x, y: y, size: size, life: t, alpha: alpha,
          steam: steam, anchor: ai });
      }
    }
    return puffs;
  }

  function smokeRGBA(comp, opts) {
    const o = opts || {};
    const w = comp.width, h = comp.height;
    const out = new Uint8ClampedArray(w * h * 4);
    const puffs = smokePuffs(comp, o);
    if (!puffs.length) return out;
    const time = o.time == null ? 12 : o.time;
    const doy = o.doy == null ? 172 : o.doy;
    const light = lightFor(sunFor(time, doy));
    for (let pi = 0; pi < puffs.length; pi++) {
      const p = puffs[pi];
      const sc = p.size > 6 ? 2 : 1;
      const baseX = Math.round(p.x) - 3 * sc;
      const baseY = Math.round(p.y) - 3 * sc;
      for (let yy = 0; yy < 7; yy++) {
        for (let xx = 0; xx < 7; xx++) {
          const v = PUFF[yy][xx];
          if (!v) continue;
          const x = baseX + xx * sc, y = baseY + yy * sc;
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const c = puffColour((xx - 3) / 3.1, (yy - 3) / 3.1, light);
          const a = Math.max(0, Math.min(1, p.alpha * (0.55 + v * 0.15)));
          if (a <= 0) continue;
          const i = (y * w + x) * 4;
          const da = out[i + 3] / 255;
          const na = a + da * (1 - a);
          if (na <= 0) continue;
          out[i] = (c[0] * a + out[i] * da * (1 - a)) / na;
          out[i + 1] = (c[1] * a + out[i + 1] * da * (1 - a)) / na;
          out[i + 2] = (c[2] * a + out[i + 2] * da * (1 - a)) / na;
          out[i + 3] = na * 255;
        }
      }
    }
    return out;
  }

  function windowFactor(t, doy) {
    const elev = sunFor(t, doy).elev;
    const dark = 1 - smoothstep(-0.03, 0.14, elev);
    const awake = t >= 5.8 && t < 21.8;
    if (!awake) return 0.0;
    return smoothstep(0.35, 0.75, dark);
  }

  function lightRGBA(comp, lut, opts) {
    const o = opts || {};
    const time = o.time == null ? 12 : o.time;
    const doy = o.doy == null ? 172 : o.doy;
    const snow = !!o.snow;
    const ph = o.phase || 0;
    const fx = o.fx ? resolveFx(comp.trade, o.fx)
      : (comp.fx || fxFor(comp.trade));
    const w = comp.width, h = comp.height;
    const out = new Uint8ClampedArray(w * h * 4);
    const sun = sunFor(time, doy);
    const light = lightFor(sun);
    const tw = sun.twi;
    const Ls = light.sunDir, Lm = light.moonDir;
    const useSun = light.sunI >= light.moonI;
    const glintDir = useSun ? Ls : Lm;
    const glintI = useSun ? light.sunI : light.moonI;
    const snowTint = [lerp(0.72, 0.99, tw), lerp(0.82, 1.00, tw),
      lerp(1.08, 1.03, tw)];
    const win = windowFactor(time, doy);
    const winF = win > 0 ? win * (0.94 + 0.06 * Math.sin(ph * 1.7)) : 0.0;
    const glintPower = Math.min(1, glintI / 0.85);
    const firePx = [], winPx = [];
    for (let i = 0; i < comp.emissive.length; i++) {
      const e = comp.emissive[i];
      if (e === 2) { if (fx.fire) firePx.push(i); }
      else if (e === 1) winPx.push(i);
    }
    const fireBox = bboxIndices(firePx, w);
    const windowBoxes = clusterPixels(winPx, w, 3).filter(b => b.n >= 4);
    const fireFlick = 0.78 + 0.22 * noise2(ph * 2.6 + 1.3, 3.7);
    const fireLift = 1 - tw;
    const fireGain = 0.90 + 0.16 * fireLift;
    const glows = [];
    if (fireBox) {
      glows.push({ cx: fireBox.cx, cy: fireBox.cy, r: 26,
        p: (0.30 + 0.36 * fireLift) * fireFlick, c: [255, 120, 40] });
    }
    if (winF > 0) {
      for (const b of windowBoxes) {
        const wf = 0.88 + 0.12 * Math.sin(ph * 1.6 + b.cx * 0.21);
        glows.push({ cx: b.cx, cy: b.cy, r: 15,
          p: 0.17 * winF * wf, c: [255, 152, 72] });
      }
    }
    for (let i = 0; i < w * h; i++) {
      const v = comp.index.data[i];
      if (!v) continue;
      const px = i % w, py = (i / w) | 0;
      const em = comp.emissive[i];
      const q = i * 4;
      if (em === 2 && fx.fire) {
        const col = fireCol(fireCoalLevel(px, py, fireBox, ph));
        out[q] = col[0] * fireGain;
        out[q + 1] = col[1] * fireGain;
        out[q + 2] = col[2] * fireGain;
        out[q + 3] = 255;
        continue;
      }
      const p = v * 4;
      const nx = comp.normals[i * 3];
      const ny = comp.normals[i * 3 + 1];
      const nz = comp.normals[i * 3 + 2];
      const ndlS = Math.max(0, nx * Ls[0] + ny * Ls[1] + nz * Ls[2]);
      const ndlM = Math.max(0, nx * Lm[0] + ny * Lm[1] + nz * Lm[2]);
      const sh = light.ambient + ndlS * light.sunI + ndlM * light.moonI;
      let r = lut[p] * sh * light.tint[0];
      let g = lut[p + 1] * sh * light.tint[1];
      let b = lut[p + 2] * sh * light.tint[2];
      if (em === 1 && winF > 0) {
        const cf = winF * (0.92 + 0.08 *
          Math.sin(ph * 1.8 + px * 0.13 + py * 0.09));
        r += 236 * cf; g += 156 * cf; b += 66 * cf;
      }
      const fid = comp.ids[i];
      const noSnow = fid === 53 || fid === 30 || fid === 32 || fid === 55;
      if (snow && !noSnow) {
        const hgt = snowHeight(px, py);
        const dhx = (snowHeight(px + 2, py) - snowHeight(px - 2, py)) * 0.5;
        const dhy = (snowHeight(px, py + 2) - snowHeight(px, py - 2)) * 0.5;
        let snx = nx - dhx * 7.0;
        let sny = ny - dhy * 7.0;
        const snl = Math.hypot(snx, sny, nz) || 1;
        snx /= snl; sny /= snl;
        const snz = nz / snl;
        const amt = Math.max(0, Math.min(1,
          (nz - 0.04) / 0.42 + (hgt - 0.5) * 0.12));
        if (amt > 0) {
          const shade = (0.30 + 0.08 * Math.min(1, sh / 0.45)) * (1 - tw) +
            (0.90 + 0.10 * Math.min(1, sh / 1.45)) * tw;
          const step = hgt < 0.34 ? -5 : (hgt > 0.70 ? 5 : 0);
          const albedo = 232 + step;
          const sr = albedo * shade * snowTint[0];
          const sg = albedo * shade * snowTint[1];
          const sb = albedo * shade * snowTint[2];
          r = r * (1 - amt) + sr * amt;
          g = g * (1 - amt) + sg * amt;
          b = b * (1 - amt) + sb * amt;
          const face = Math.max(0, snx * glintDir[0] + sny * glintDir[1] +
            snz * glintDir[2]);
          const gk = glintK(px, py, face, glintDir[0], glintDir[1]);
          if (gk > 0 && glintPower > 0.02) {
            const k = Math.min(1, gk * (0.55 + glintPower * 0.90) *
              (0.30 + 0.70 * tw));
            const gc = [lerp(176, 253, tw), lerp(207, 254, tw),
              lerp(255, 255, tw)];
            r += (gc[0] - r) * k;
            g += (gc[1] - g) * k;
            b += (gc[2] - b) * k;
          }
        }
      }
      if (glows.length && em === 0) {
        let gr = 0, gg = 0, gb = 0, gmod = 0;
        for (let gi = 0; gi < glows.length; gi++) {
          const gd = glows[gi];
          const dx = px - gd.cx, dy = py - gd.cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= gd.r * gd.r) continue;
          if (!gmod) {
            gmod = 0.62 + 0.72 * noise2(px * 0.21 + 2.2, py * 0.21 - 1.7);
          }
          let f = 1 - Math.sqrt(d2) / gd.r;
          f = Math.round(f * f * gmod * 8) / 8;
          gr += gd.c[0] * gd.p * f;
          gg += gd.c[1] * gd.p * f;
          gb += gd.c[2] * gd.p * f;
        }
        r += gr; g += gg; b += gb;
      }
      out[q] = r; out[q + 1] = g; out[q + 2] = b; out[q + 3] = 255;
    }
    if (fireBox) drawFlames(out, comp, fireBox, ph, fx.sparks, fireGain);
    return out;
  }

  function normalRGBA(comp) {
    const w = comp.width, h = comp.height;
    const out = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      if (!comp.index.data[i]) continue;
      const q = i * 4;
      out[q] = (comp.normals[i * 3] * 0.5 + 0.5) * 255;
      out[q + 1] = (comp.normals[i * 3 + 1] * 0.5 + 0.5) * 255;
      out[q + 2] = (comp.normals[i * 3 + 2] * 0.5 + 0.5) * 255;
      out[q + 3] = 255;
    }
    return out;
  }

  function maskRGBA(comp) {
    const w = comp.width, h = comp.height;
    const out = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const c = FACE_COLOURS[comp.ids[i]] || FACE_COLOURS[0];
      const q = i * 4;
      out[q] = c[0]; out[q + 1] = c[1]; out[q + 2] = c[2];
      out[q + 3] = comp.ids[i] ? 255 : 0;
    }
    return out;
  }

  function paint(opts) {
    const o = opts || {};
    const list = trades();
    const trade = list.indexOf(o.trade) >= 0 ? o.trade : list[0];
    const rot = ALL_ROTS.indexOf(o.rot) >= 0 ? o.rot : 0;
    const style = SHELLS.indexOf(o.style) >= 0 ? o.style : 'fachwerk';
    const seed = o.seed == null ? 1 : (o.seed | 0);
    const fx = resolveFx(trade, o.fx);
    const m = tradeMeta(trade, rot);
    if (!m) throw new Error('no craft meta for ' + trade + '/' + rot);
    const ids = viewIds(trade, rot);
    const w = m.size[0], h = m.size[1];
    const ib = new HK.IB(w, h);
    const polys = m.faces_px || {};
    const depths = m.faces_depth || {};
    const faceNormals = m.faces_normal || {};
    const wallWindows = {};
    const allWindows = [];
    for (const fid of [1, 2, 3, 4]) {
      const list2 = polys[String(fid)] || [];
      for (let pi = 0; pi < list2.length; pi++) {
        const wins = wallWindowsFor(fid, list2[pi], pi, polys, depths,
          ids, w, h, seed);
        if (wins.length) {
          wallWindows[fid + ':' + pi] = wins;
          allWindows.push.apply(allWindows, wins);
        }
      }
    }
    const faces = {};
    const normalsArr = new Float32Array(w * h * 3);
    const emissive = new Uint8Array(w * h);
    const signHash = { h: 2166136261 >>> 0, n: 0 };
    const court = m.courtyard_px || null;
    const cbox = court ? { x0: court.x0 - 8, x1: court.x1 + 8,
      y0: court.y0 - 8, y1: court.y1 + 8 } : null;
    let groundPx = 0, propPx = 0, shellPx = 0, doorPx = 0, signPx = 0;
    let windowPx = 0, firePx = 0;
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
          if (fid === 21) groundPx++;
        } else if (fid >= 1 && fid <= 8) {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          if (fid <= 4) {
            const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
            const wins = pick ? wallWindows[fid + ':' + pick.index] : null;
            v = uv ? wallIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h,
              style, fid, wins) : C.facade + 3;
            if (v >= C.glass && v < C.glass + 8) windowPx++;
          } else if (fid <= 6) {
            const uv = pick && quadUV(pick.poly, x + 0.5, y + 0.5);
            v = uv ? roofIndex(uv.u * uv.w, uv.v * uv.h, uv.w, uv.h,
              fid === 6, fid === 5) : C.roof + 3;
          } else {
            const g = pick && triangleUV(pick.poly, x + 0.5, y + 0.5);
            v = g ? gableIndex(g.s, g.t, g.w, g.h, style) : C.facade + 3;
          }
          shellPx++;
        } else {
          pick = pickPoly(polys, depths, fid, x + 0.5, y + 0.5);
          const uv = pick ? (pick.poly.length === 3
            ? triangleUV(pick.poly, x + 0.5, y + 0.5)
            : quadUV(pick.poly, x + 0.5, y + 0.5)) : null;
          const face = pick ? pick.index : -1;
          v = propIndex(fid, uv, x, y, face, trade);
          if (fid === 32) {
            signPx++;
            signHash.h = Math.imul(signHash.h ^ v, 16777619) >>> 0;
            signHash.n++;
          }
          if (fid === 37) doorPx++;
          if (fid === 30) windowPx++;
          if (fid === 53 && fx.fire) firePx++;
          if (cbox && x >= cbox.x0 && x <= cbox.x1 &&
              y >= cbox.y0 && y <= cbox.y1 &&
              (fid >= 33 && fid <= 46 || fid === 53 || fid === 55)) {
            propPx++;
          }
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
        if (v >= C.glass && v < C.glass + 8) emissive[i] = 1;
        else if (fid === 53 && fx.fire) emissive[i] = 2;
      }
    }
    const base = ib.data.slice();
    let outline = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (ids[i] !== 0 && ids[i] !== 20 && ids[i] !== 21) continue;
        const near = (x > 0 && SHELL_IDS.has(ids[i - 1])) ||
          (x < w - 1 && SHELL_IDS.has(ids[i + 1])) ||
          (y > 0 && SHELL_IDS.has(ids[i - w])) ||
          (y < h - 1 && SHELL_IDS.has(ids[i + w]));
        if (near) { ib.data[i] = C.outline + 1; outline++; }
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
      trade: trade, style: style, rot: rot, width: w, height: h,
      ids: ids, base: base, index: ib, outline: outline,
      normals: normalsArr, emissive: emissive, windows: allWindows,
      fx: fx,
      metrics: {
        sprite: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        faces: faces, bands: bands,
        scene: m, hash: HK.hashBytes(ib.data),
        courtyard: {
          ground: groundPx, props: propPx, free: groundPx + propPx > 0
            ? groundPx / (groundPx + propPx) : 0
        },
        door: { pixels: doorPx },
        sign: { pixels: signPx, hash: signHash.h, samples: signHash.n },
        shell: { pixels: shellPx },
        windowPixels: windowPx,
        firePixels: firePx,
        effects: {
          fire: fx.fire, sparks: fx.sparks, smoke: fx.smoke,
          steam: fx.steam,
          smokeAnchors: (m.smoke_px || []).length + (fx.steam ? 1 : 0)
        }
      }
    };
  }

  HK.craftiso = {
    paint: paint,
    lightRGBA: lightRGBA,
    normalRGBA: normalRGBA,
    maskRGBA: maskRGBA,
    trades: trades,
    tradeInfo: tradeInfo,
    tradeMeta: tradeMeta,
    viewIds: viewIds,
    paletteFor: paletteFor,
    fxFor: fxFor,
    resolveFx: resolveFx,
    smokePuffs: smokePuffs,
    smokeRGBA: smokeRGBA,
    puffColour: puffColour,
    fireCol: fireCol,
    fireCoalLevel: fireCoalLevel,
    bboxIndices: bboxIndices,
    sunFor: sunFor,
    lightFor: lightFor,
    windowFactor: windowFactor,
    shells: SHELLS,
    rots: ALL_ROTS,
    glyphs: GLYPHS
  };
})();
