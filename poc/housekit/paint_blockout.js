/* Paint the B1 blockout face masks with the index kit (B2). */
(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const B = HK.BANDS;
  const W = 192, H = 192;
  const FACADE = B.facade.start, ROOF = B.roof.start;
  const FACE = {
    wallS: 1, wallN: 2, wallE: 3, wallW: 4,
    roofF: 5, roofB: 6, gableE: 7, gableW: 8
  };
  const cache = {};

  function viewIds(name) {
    if (cache[name]) return cache[name];
    const src = (window.HK_BLOCKOUT || {}).views || {};
    if (!src[name]) throw new Error('blockout view missing: ' + name);
    const bin = atob(src[name]);
    if (bin.length !== W * H) throw new Error('blockout view size: ' + name);
    const out = new Uint8Array(W * H);
    for (let i = 0; i < out.length; i++) out[i] = bin.charCodeAt(i);
    cache[name] = out;
    return out;
  }

  function meta() {
    return (window.HK_BLOCKOUT || {}).meta || {};
  }

  function blitMasked(dst, src, ids, maskId) {
    let n = 0;
    for (let i = 0; i < ids.length; i++) {
      if (ids[i] !== maskId) continue;
      const v = src.data[i];
      if (v) { dst.data[i] = v; n++; }
    }
    return n;
  }

  function fillRoof(ib, ids, o) {
    const minY = o.minY, maxY = o.maxY;
    const near = o.near, far = o.far, dark = o.farDark || 2;
    const span = Math.max(1, maxY - minY);
    for (let y = minY; y <= maxY; y++) {
      let l = W, r = -1;
      for (let x = 0; x < W; x++) {
        const id = ids[y * W + x];
        if (id !== near && id !== far) continue;
        if (x < l) l = x;
        if (x > r) r = x;
      }
      if (r < l) continue;
      const t = (y - minY) / span;
      for (let x = l; x <= r; x++) {
        const id = ids[y * W + x];
        if (id !== near && id !== far) continue;
        let lv = Math.round(7 - 6 * t);
        lv = Math.max(1, Math.min(7, lv));
        if (id === far) lv = Math.max(1, lv - dark);
        let v = ROOF + lv;
        if (y % 4 === 0) v = ROOF + 1;
        else if ((x + (y % 8)) % 7 === 0) v = ROOF + Math.max(1, lv - 1);
        if (x === l || x === r) v = ROOF + 0;
        if (o.verticalRidge && x === 96) v = ROOF + 7;
        ib.set(x, y, v);
      }
    }
    if (!o.verticalRidge) {
      for (let y = minY; y <= maxY; y++) {
        if (ids[y * W + 96] === near) { ib.set(96, y, ROOF + 7); break; }
      }
      for (let x = 0; x < W; x++) {
        if (ids[minY * W + x] === far) ib.set(x, minY, ROOF + 5);
      }
    }
  }

  function textureGable(ib, ids, gableId, style) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (ids[i] !== gableId) continue;
        const v = ib.data[i];
        if (v !== FACADE + 3 && v !== B.stone.start + 3) continue;
        let nv;
        if (style === 'stone') {
          nv = (y % 3 === 0) ? B.stone.start + 1
            : ((x + Math.floor(y / 3) * 3) % 7 === 0
              ? B.stone.start + 2 : B.stone.start + 3);
        } else if (style === 'wood') {
          nv = (y % 4 === 0) ? B.wood.start + 1 : B.wood.start + 3;
        } else {
          nv = (y % 6 === 0) ? FACADE + 2 : FACADE + 3;
          if ((x + y) % 23 === 0) nv = FACADE + 4;
        }
        ib.data[i] = nv;
      }
    }
  }

  function fillGaps(ib, ids) {
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (!id || ib.data[i]) continue;
      ib.data[i] = (id === FACE.roofF || id === FACE.roofB)
        ? ROOF + 3 : FACADE + 3;
    }
  }

  function paint(opts) {
    const o = opts || {};
    const view = ['south', 'east', 'north', 'west'].indexOf(o.view) >= 0
      ? o.view : 'south';
    const style = ['wood', 'stone', 'mixed', 'fachwerk'].indexOf(o.style) >= 0
      ? o.style : 'fachwerk';
    const ids = viewIds(view);
    const f = { x: 48, y: 80, w: 96, h: 96 };
    const wall = { x: 48, y: 140, w: 96, h: 36 };
    const base = new HK.IB(W, H);
    const wallBuf = new HK.IB(W, H);
    const roofBuf = new HK.IB(W, H);
    const gableBuf = new HK.IB(W, H);
    const geo = {
      footprint: f, wall: wall, D: 96, ridgeY: 44, eaveY: 140,
      apexY: 99.5, doorTile: [1, 5], storeys: 2, style: style,
      view: view, doorSide: 2
    };
    const rng = HK.rngFor(1, 'blockout:' + view + ':' + style);
    HK.wall.draw(wallBuf, geo, {
      style: style, storeys: 2, front: 1, view: view, rng: rng
    });

    let wallFace = FACE.wallS;
    let nearRoof = FACE.roofF;
    let farRoof = FACE.roofB;
    let gableFace = 0;
    if (view === 'east') { wallFace = FACE.wallE; gableFace = FACE.gableE; }
    else if (view === 'west') { wallFace = FACE.wallW; gableFace = FACE.gableW; }
    else if (view === 'north') { wallFace = FACE.wallN; nearRoof = FACE.roofB; farRoof = FACE.roofF; }

    blitMasked(base, wallBuf, ids, wallFace);
    if (view === 'south' || view === 'north') {
      fillRoof(base, ids, {
        minY: 44, maxY: 139, near: nearRoof, far: farRoof,
        farDark: 4, verticalRidge: false
      });
    } else {
      const ggeo = Object.assign({}, geo, { roofRect: null });
      HK.roof.draw(gableBuf, ggeo, { roof: 'gable_v', style: style, rng: rng });
      blitMasked(base, gableBuf, ids, gableFace);
      textureGable(base, ids, gableFace, style);
      fillRoof(base, ids, {
        minY: 3, maxY: 139, near: FACE.roofF, far: FACE.roofB,
        farDark: 2, verticalRidge: true
      });
    }
    fillGaps(base, ids);
    const stacked = HK.stackAndOutline([base]);
    const faces = {};
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (id) faces[id] = (faces[id] || 0) + 1;
    }
    let outlined = 0;
    for (let i = 0; i < stacked.buf.data.length; i++) {
      if (!base.data[i] && stacked.buf.data[i]) outlined++;
    }
    return {
      view: view, style: style, width: W, height: H,
      ids: ids, base: base, index: stacked.buf, outline: stacked.outline,
      faces: faces, outlinedOutside: outlined,
      metrics: {
        face_pixels: faces,
        wall_px: faces[wallFace] || 0,
        far_px: faces[farRoof] || 0,
        base_bounds: base.bounds(),
        index_bounds: stacked.buf.bounds(),
        index_hash: HK.hashBytes(stacked.buf.data),
        meta: meta().expected || {}
      }
    };
  }

  HK.blockout = { paint: paint, viewIds: viewIds, meta: meta };
})();
