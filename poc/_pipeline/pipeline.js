(function () {
  'use strict';
  const HK = window.HK = window.HK || {};
  const Pipe = HK.Pipe = HK.Pipe || {};

  Pipe.ambient = 0.42;

  Pipe.light = function (n, sun) {
    const d = Math.max(0, n[0] * sun.dir[0] + n[1] * sun.dir[1] + n[2] * sun.dir[2]);
    return Pipe.ambient + (1 - Pipe.ambient) * d;
  };

  Pipe.lit = function (rgb, n, sun) {
    const k = Pipe.light(n, sun);
    const tint = sun.tint || [1, 1, 1];
    return [rgb[0] * k * tint[0], rgb[1] * k * tint[1], rgb[2] * k * tint[2]];
  };

  Pipe.normalRGBA = function (n) {
    return [(n[0] * 0.5 + 0.5) * 255, (n[1] * 0.5 + 0.5) * 255,
      (n[2] * 0.5 + 0.5) * 255, 255];
  };

  Pipe.snowable = function (n) {
    return n[2] > 0.38;
  };

  Pipe.snowColor = function (n, shade) {
    const k = Pipe.light(n, shade);
    return [232 * k, 240 * k, 252 * k, 255];
  };

  Pipe.blend = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t, 255];
  };

  Pipe.cache = function () {
    const m = new Map();
    return function (key, make) {
      if (!m.has(key)) m.set(key, make());
      return m.get(key);
    };
  };

  Pipe.sunAt = function (time, doy) {
    if (HK.ephem && HK.ephem.sunFor) return HK.ephem.sunFor(time, doy);
    const a = (time / 24) * Math.PI * 2 - Math.PI / 2;
    return { dir: [Math.cos(a), 0.35, Math.sin(a)], tint: [1, 1, 1], night: false };
  };

  Pipe.auditNormals = function (faces, interior) {
    const bad = [];
    for (const f of faces) {
      const n = f.normal;
      const l = Math.hypot(n[0], n[1], n[2]);
      if (Math.abs(l - 1) > 1e-4) bad.push({ fid: f.fid, why: 'len' });
      const c = f.center;
      if (c && interior) {
        const dot = (c[0] - interior[0]) * n[0] + (c[1] - interior[1]) * n[1] +
          (c[2] - interior[2]) * n[2];
        if (dot < -1e-5) bad.push({ fid: f.fid, why: 'inward' });
      }
      if (f.kind === 'floor' && n[2] < 0.95) bad.push({ fid: f.fid, why: 'floor' });
      if (f.kind === 'roof' && n[2] <= 0) bad.push({ fid: f.fid, why: 'roof' });
    }
    return bad;
  };

  Pipe.preview = function (opts) {
    const state = {
      asset: opts.assets[0], rot: 0, palette: opts.palette || null,
      time: 12, doy: 172, snow: 0, normalView: false, zoom: 1
    };
    return state;
  };

  Pipe.polyArea = function (poly) {
    let a = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    }
    return a * 0.5;
  };

  Pipe.pointInPoly = function (poly, x, y) {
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
  };

  Pipe.faceUV = function (poly, x, y) {
    const A = poly[0], B = poly[1], D = poly[3] || poly[2];
    const ax = B[0] - A[0], ay = B[1] - A[1];
    const bx = D[0] - A[0], by = D[1] - A[1];
    const det = ax * by - ay * bx;
    if (!det || !isFinite(det)) return null;
    const dx = x - A[0], dy = y - A[1];
    const u = (dx * by - dy * bx) / det;
    const v = (dy * ax - dx * ay) / det;
    if (!isFinite(u) || !isFinite(v)) return null;
    return { u: Math.min(1, Math.max(0, u)), v: Math.min(1, Math.max(0, v)),
      w: Math.hypot(ax, ay), h: Math.hypot(bx, by) };
  };

  Pipe.pickFace = function (view, fid, x, y) {
    const list = (view.faces_px || {})[String(fid)];
    if (!list || !list.length) return null;
    const depths = (view.faces_depth || {})[String(fid)] || [];
    let best = null, bestD = -Infinity;
    for (let i = 0; i < list.length; i++) {
      if (!Pipe.pointInPoly(list[i], x, y)) continue;
      const d = depths[i] == null ? 0 : depths[i];
      if (!isFinite(d)) continue;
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
  };

  Pipe.enclosedHoles = function (ids, w, h) {
    const seen = new Uint8Array(w * h);
    const stack = [];
    const seed = (i) => {
      if (!ids[i] && !seen[i]) { seen[i] = 1; stack.push(i); }
    };
    for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    while (stack.length) {
      const i = stack.pop();
      const x = i % w, y = (i / w) | 0;
      if (x > 0) seed(i - 1);
      if (x < w - 1) seed(i + 1);
      if (y > 0) seed(i - w);
      if (y < h - 1) seed(i + w);
    }
    let holes = 0;
    for (let i = 0; i < ids.length; i++) {
      if (!ids[i] && !seen[i]) holes++;
    }
    return holes;
  };

  Pipe.auditView = function (view, ids, opts) {
    const o = opts || {};
    const floorIds = o.floor || [];
    const roofIds = o.roof || [];
    const doorIds = o.door || [];
    const wallIds = o.wall || [];
    const w = view.size[0], h = view.size[1];
    const normals = view.faces_normal || {};
    const polys = view.faces_px || {};
    const out = {
      px: 0, normals_bad: 0, sliver: 0, zero_area: 0, duplicate_px: 0,
      holes: 0, faces_gap: 0, uv_missing: 0, depth_bad: 0,
      floor_px: 0, floor_bad: 0, roof_px: 0, roof_down: 0, roof_slope: 0,
      door_px: 0, door_vertical: 0, door_tilt: 0,
      wall_px: 0, inner_faces: 0
    };
    for (const fid of Object.keys(polys)) {
      const list = polys[fid], ns = normals[fid] || [];
      for (let i = 0; i < list.length; i++) {
        const poly = list[i];
        const a = Math.abs(Pipe.polyArea(poly));
        let dup = false;
        for (let x = 0; x < poly.length && !dup; x++) {
          for (let y = x + 1; y < poly.length; y++) {
            if (Math.hypot(poly[x][0] - poly[y][0],
                poly[x][1] - poly[y][1]) < 1e-9) { dup = true; break; }
          }
        }
        if (dup) out.duplicate_px++;
        if (!(a > 0)) { out.zero_area++; continue; }
        if (a < 1e-3) out.sliver++;
        const n = ns[i];
        if (!n || Math.abs(Math.hypot(n[0], n[1], n[2]) - 1) > 1e-3) {
          out.normals_bad++;
        }
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const fid = ids[y * w + x];
        if (!fid) continue;
        out.px++;
        const pick = Pipe.pickFace(view, fid, x + 0.5, y + 0.5);
        if (!pick) { out.faces_gap++; continue; }
        const n = (normals[String(fid)] || [])[pick.index];
        if (!n) { out.normals_bad++; continue; }
        if (!Pipe.faceUV(pick.poly, x + 0.5, y + 0.5)) out.uv_missing++;
        if (floorIds.indexOf(fid) >= 0) {
          out.floor_px++;
          if (n[2] < 0.95) out.floor_bad++;
        }
        if (roofIds.indexOf(fid) >= 0) {
          out.roof_px++;
          if (n[2] > 0.2) out.roof_slope++;
          if (n[2] < -0.2) out.roof_down++;
        }
        if (doorIds.indexOf(fid) >= 0) {
          out.door_px++;
          if (Math.abs(n[2]) < 0.2) out.door_vertical++;
          if (Math.abs(n[2]) >= 0.35) out.door_tilt++;
        }
        if (wallIds.indexOf(fid) >= 0) {
          out.wall_px++;
          if (Math.abs(n[2]) < 0.2 &&
              n[0] + n[1] + n[2] < -0.05) out.inner_faces++;
        }
      }
    }
    out.holes = Pipe.enclosedHoles(ids, w, h);
    for (const key of Object.keys(view.faces_depth || {})) {
      for (const d of view.faces_depth[key]) {
        if (!isFinite(d)) out.depth_bad++;
      }
    }
    return out;
  };

  Pipe.faceColor = function (id) {
    const h = (id * 0.618033988749895) % 1;
    const s = 0.55, v = 0.95;
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    let r, g, b;
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      default: r = v; g = p; b = q; break;
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  };

  Pipe.drawFaceIds = function (canvas, comp, opts) {
    const o = opts || {};
    const meta = comp.meta || (comp.metrics && comp.metrics.scene);
    if (!canvas || !meta) return false;
    const ids = comp.ids || comp.mask || null;
    if (!ids) return false;
    const w = comp.width, h = comp.height;
    const polys = meta.faces_px || {};
    const names = meta.faces || {};
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const idNum = (id) => id | 0;
    ctx.save();
    ctx.lineWidth = 1;
    for (const fid of Object.keys(polys)) {
      const c = Pipe.faceColor(idNum(fid));
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.32)';
      for (const poly of polys[fid]) {
        let sx = 0, sy = 0;
        for (const p of poly) { sx += p[0]; sy += p[1]; }
        const cx = Math.floor(sx / poly.length);
        const cy = Math.floor(sy / poly.length);
        if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
        if (ids[cy * w + cx] !== idNum(fid)) continue;
        ctx.beginPath();
        ctx.moveTo(poly[0][0] + 0.5, poly[0][1] + 0.5);
        for (let i = 1; i < poly.length; i++) {
          ctx.lineTo(poly[i][0] + 0.5, poly[i][1] + 0.5);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    const acc = {};
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const id = ids[y * w + x];
        if (!id) continue;
        const a = acc[id] || (acc[id] = { x: 0, y: 0, n: 0 });
        a.x += x; a.y += y; a.n++;
      }
    }
    ctx.font = (o.font || 7) + 'px Consolas, "Cascadia Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (const id of Object.keys(acc)) {
      const a = acc[id];
      if (a.n < (o.minPixels || 12)) continue;
      const label = id + ':' + (names[id] || '');
      const tw = ctx.measureText(label).width;
      const cx = a.x / a.n, cy = a.y / a.n;
      ctx.fillStyle = 'rgba(6,9,13,0.78)';
      ctx.fillRect(cx - tw / 2 - 2, cy - 7, tw + 4, 9);
      ctx.fillStyle = '#e8f0fa';
      ctx.fillText(label, cx - tw / 2, cy + 1);
    }
    ctx.restore();
    return true;
  };
})();
