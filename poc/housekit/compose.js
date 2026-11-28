/* Compose: geometry, views, layers, anchors, bounds, shadow, metrics. */
(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const B = HK.BANDS;
  const STONE = B.stone.start, METAL = B.metal.start, WOOD = B.wood.start;
  const CLOTH = B.cloth.start, GLASS = B.glass.start, SHADOW = B.shadow.start;
  const TILE = 16;
  const PAD = 4;
  const OVERHANG = 2;
  const SIZES = { S: [4, 4], M: [5, 5], L: [6, 6] };
  HK.SIZES = SIZES;
  HK.PAD = PAD;
  HK.TILE = TILE;
  HK.OVERHANG = OVERHANG;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* Chimney stands on the roof surface: t = 0 at the eave, 1 at the ridge. */
  function drawChimney(ib, geo, rng) {
    const f = geo.footprint;
    const w = 7;
    let baseY, off;
    if (geo.roof === 'gable_v') {
      baseY = Math.round(geo.apexY + 3);
      off = (rng() < 0.5 ? -1 : 1) * (4 + Math.round(rng() * 4));
    } else {
      const t = 0.42 + 0.36 * rng();
      baseY = Math.round(geo.eaveY - t * geo.D);
      off = (rng() < 0.5 ? -1 : 1) * Math.round(geo.W * (0.10 + 0.14 * rng()));
    }
    const h = 12 + Math.floor(rng() * 5);
    // Keep the cap inside the canvas: cap top = baseY - h - 3 >= PAD.
    baseY = Math.max(baseY, geo.PAD + h + 3);
    const cx = Math.round(f.x + f.w / 2 + off);
    const x = cx - 3;
    const top = baseY - h;
    ib.rect(x - 1, top - 1, w + 2, h + 1, 1);
    ib.rect(x, top, w, h, STONE + 3);
    for (let y = top; y < baseY; y += 4) {
      ib.hline(x, x + w - 1, y, STONE + 1);
      if (y + 1 < baseY) ib.hline(x, x + w - 1, y + 1, STONE + 5);
      const joint = x + ((((y - top) / 4) | 0) % 2 === 0 ? 2 : 5);
      ib.vline(joint, y + 1, Math.min(y + 3, baseY - 1), STONE + 2);
    }
    ib.vline(x, top, baseY - 1, STONE + 6);
    ib.vline(x + w - 1, top, baseY - 1, STONE + 1);
    // 2-px contact shadow on the roof line; body is clipped at that line.
    ib.rect(x, Math.max(top, baseY - 2), w, Math.min(2, baseY - top), SHADOW + 1);
    ib.rect(x - 2, top - 3, w + 4, 3, METAL + 1);
    ib.hline(x - 2, x + w + 1, top - 3, METAL + 6);
    ib.rect(x - 1, top - 1, w + 2, 1, METAL + 3);
    geo.chimney = { x, y: top - 3, w, h: h + 5, baseY };
    return { x: x - 2, y: top - 3, w: w + 4, h: baseY - (top - 3) };
  }

  function drawAwning(ib, geo, doorRect, rng) {
    const f = geo.footprint, wall = geo.wall;
    const w = 22, h = 5;
    let x = doorRect.x + Math.round(doorRect.w / 2) - Math.floor(w / 2);
    x = clamp(x, f.x + 1, f.x + f.w - w - 1);
    const y = clamp(doorRect.y - 7, wall.y + 2, wall.y + wall.h - h - 2);
    ib.rect(x + 2, y - 1, 2, 5, METAL + 2);
    ib.rect(x + w - 4, y - 1, 2, 5, METAL + 2);
    for (let row = 0; row < h - 1; row++) {
      for (let col = 0; col < w; col++) {
        const stripe = Math.floor(col / 4) % 2 === 0;
        ib.set(x + col, y + row, stripe ? CLOTH + 5 : CLOTH + 2);
      }
    }
    for (let col = 0; col < w; col += 4) {
      ib.rect(x + col, y + h - 1, 2, 1, CLOTH + 3);
      ib.rect(x + col + 2, y + h - 1, 2, 1, CLOTH + 1);
    }
    ib.hline(x, x + w - 1, y, CLOTH + 6);
    ib.rect(x - 1, y - 1, w + 2, 1, METAL + 0);
    if (rng() < 0.6) ib.set(x + 3, y + 2, CLOTH + 6);
    return { x: x - 1, y: y - 1, w: w + 2, h: h + 2 };
  }

  function drawSign(ib, geo, doorRect, rng) {
    const f = geo.footprint, wall = geo.wall;
    const w = 8, h = 10;
    let x = doorRect.x - w - 2;
    if (x < f.x + 1) x = Math.min(f.x + f.w - w - 1, doorRect.x + doorRect.w + 2);
    x = clamp(x, f.x + 1, f.x + f.w - w - 1);
    const y = clamp(doorRect.y + 2, wall.y + 4, wall.y + wall.h - h - 4);
    ib.rect(x + 2, y - 2, 1, 2, METAL + 1);
    ib.rect(x + w - 3, y - 2, 1, 2, METAL + 1);
    ib.hline(x + 1, x + w - 2, y - 3, METAL + 3);
    ib.rect(x, y, w, h, WOOD + 1);
    ib.rect(x + 1, y + 1, w - 2, h - 2, WOOD + 3);
    ib.hline(x + 1, x + w - 2, y + 1, WOOD + 5);
    ib.rect(x + 2, y + 4, w - 4, 2, CLOTH + 4);
    ib.rect(x + 2, y + 7, Math.max(1, Math.round((w - 4) * 0.6)), 2, CLOTH + 2);
    ib.set(x + w - 2, y + 2, METAL + 5);
    if (rng() < 0.7) ib.set(x + 3, y + 3, CLOTH + 6);
    return { x, y: y - 3, w, h: h + 3 };
  }

  function build(opts) {
    const o = opts || {};
    const size = SIZES[o.size] ? o.size : 'M';
    const [w, d] = SIZES[size];
    const storeys = o.storeys === 1 ? 1 : 2;
    const view = ['south', 'east', 'west', 'north'].includes(o.view) ? o.view : 'south';
    const style = ['wood', 'stone', 'mixed', 'fachwerk'].includes(o.style) ? o.style : 'fachwerk';
    const roof = ['gable_h', 'gable_v', 'hip', 'half_hip'].includes(o.roof) ? o.roof : 'gable_h';
    const front = o.front === 2 || o.front === 3 ? o.front : 1;

    const W = w * TILE, D = d * TILE, H = 18 * storeys, R = D / 2;
    const topExtra = roof === 'gable_v' ? H + Math.max(0, W / 2 - D) : H;
    const iw = W + 2 * PAD, ih = D + topExtra + 2 * PAD;
    const footprint = { x: PAD, y: PAD + topExtra, w: W, h: D };
    const eaveY = footprint.y + D - H;
    const ridgeY = footprint.y - H;
    const apexY = eaveY - W / 2;
    const wall = { x: footprint.x, y: eaveY, w: W, h: H };
    const sortY = footprint.y + D;
    const spriteTop = roof === 'gable_v' ? apexY : ridgeY;
    const doorTileX = front === 1 ? 1 : front === 3 ? Math.max(0, w - 2) : Math.floor(w / 2);
    const palette = HK.palettes.get(o.palette);
    const seed = (o.seed == null ? 1 : o.seed) | 0;
    const roofRect = roof === 'gable_v'
      ? { x: footprint.x - OVERHANG, y: apexY, w: W + 4, h: eaveY + 2 - apexY }
      : { x: footprint.x - OVERHANG, y: ridgeY, w: W + 4, h: D + 2 };

    const geo = {
      w, d, W, D, H, R, TILE, PAD, top: topExtra, topExtra, iw, ih,
      footprint, wall, wallTop: wall.y, wallBottom: wall.y + wall.h,
      eaveY, ridgeY, apexY, sortY, spriteTop,
      occludedRows: H / TILE, occludedRowsCeil: Math.ceil(H / TILE),
      view, storeys, style, roof, front, roofRect,
      chimney: null,
      doorTile: [doorTileX, d - 1]
    };

    const wallBuf = new HK.IB(iw, ih);
    const roofBuf = new HK.IB(iw, ih);
    const trimBuf = new HK.IB(iw, ih);
    const wallRng = HK.rngFor(seed, ['wall', size, style, front, storeys, view].join(','));
    const roofRng = HK.rngFor(seed, ['roof', size, roof, storeys, view].join(','));
    const trimRng = HK.rngFor(seed, ['trim', size, style, front, roof, storeys, view].join(','));

    const features = HK.wall.draw(wallBuf, geo, { style, storeys, front, view, rng: wallRng });
    const roofOut = HK.roof.draw(roofBuf, geo, { roof, view, style, rng: roofRng });

    const trims = [];
    let chimneyRect = null;
    if (trimRng() > 0.22) chimneyRect = drawChimney(trimBuf, geo, trimRng);
    if (view === 'south' && features.doorRect) {
      if (front === 2) trims.push(drawAwning(trimBuf, geo, features.doorRect, trimRng));
      if (front === 3) trims.push(drawSign(trimBuf, geo, features.doorRect, trimRng));
    }

    const wallRect = { x: wall.x, y: wall.y, w: wall.w, h: wall.h };
    const roofLayerRect = roofOut.rect;
    const trimBounds = trimBuf.bounds();
    const layerRects = [wallRect, roofLayerRect];
    if (trimBounds) layerRects.push(trimBounds);

    const layers = [{ id: 'wall', rect: wallRect, buf: wallBuf }];
    layers.push({ id: 'roof', rect: roofLayerRect, buf: roofBuf });
    if (trimBounds) layers.push({ id: 'trim', rect: trimBounds, buf: trimBuf });

    let bounds = null;
    for (const r of layerRects) bounds = HK.unionRect(bounds, r);
    if (!bounds) bounds = { x: 0, y: 0, w: iw, h: ih };
    bounds = HK.clipRect({ x: bounds.x - 1, y: bounds.y - 1, w: bounds.w + 2, h: bounds.h + 2 }, iw, ih);

    const stacked = HK.stackAndOutline(layers.map(l => l.buf));
    const index = stacked.buf;

    // Cast shadow: footprint rectangle +6/+6, alpha 56. No roof silhouette.
    const sw = iw + 8, sh = ih + 8;
    const shadow = new Uint8ClampedArray(sw * sh * 4);
    for (let y = 0; y < footprint.h; y++) {
      for (let x = 0; x < footprint.w; x++) {
        const tx = footprint.x + x + 6, ty = footprint.y + y + 6;
        if (tx >= sw || ty >= sh) continue;
        const q = (ty * sw + tx) * 4;
        shadow[q] = 0; shadow[q + 1] = 0; shadow[q + 2] = 0; shadow[q + 3] = 56;
      }
    }

    const histogram = index.histogram();
    const bands = HK.bandsUsed(histogram);
    const bandCounts = {};
    for (const band of HK.BAND_LIST) {
      let n = 0;
      for (let i = band.start; i <= band.end; i++) n += histogram[i];
      bandCounts[band.id] = n;
    }
    const alphaViolations = 0;
    const indexHash = (HK.hashString(HK.hashBytes(index.data) + '|' + iw + 'x' + ih + '|' + view) >>> 0).toString(16).padStart(8, '0');

    const ridgePx = roof === 'gable_h' ? W
      : roof === 'hip' ? Math.max(0, W - D)
        : roof === 'half_hip' ? Math.max(0, W - D / 2) : 0;
    const shadowRect = shadowBounds(shadow, sw, sh);
    const roofPlane = roofOut.plane;

    const metrics = {
      size, style, roof, front, storeys, view, seed, palette: palette.id,
      footprint_tiles: [w, d],
      wall_px: H, roof_px: D, ridge_px: ridgePx,
      sprite_top: spriteTop, eave_y: eaveY, ridge_y: ridgeY, apex_y: apexY, sort_y: sortY,
      occluded_rows: H / TILE, occluded_rows_ceil: Math.ceil(H / TILE),
      overhang: OVERHANG,
      shadow_rect: shadowRect,
      roof_plane: roofPlane,
      chimney: geo.chimney || null,
      door_tile: [doorTileX, d - 1],
      screen_bounds: bounds,
      index_histogram: bandCounts,
      bands_used: bands,
      alpha_violations: alphaViolations,
      hash: indexHash,
      outline_pixels: stacked.outline,
      canvas: { w: iw, h: ih },
      footprint, wallRect, roofRect: roofLayerRect
    };

    const comp = {
      opts: { size, style, roof, front, storeys, view, palette: palette.id, seed },
      geo, layers, layerRects, index, shadow, shadowW: sw, shadowH: sh, indexHash, metrics,
      features, histogram, bands, screenBounds: bounds, palette,
      maxIndex: index.maxValue(),
      renderRGBA(paletteObj, overrides) {
        const lut = HK.buildLUT(paletteObj || palette, overrides);
        return index.toRGBA(lut);
      },
      indexRGBA() { return index.toIndexRGBA(); }
    };
    return comp;
  }

  function shadowBounds(rgba, w, h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (rgba[(y * w + x) * 4 + 3]) {
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  function visible(comp, enabled) {
    const bufs = comp.layers.filter(l => !enabled || enabled[l.id] !== false).map(l => l.buf);
    return HK.stackAndOutline(bufs);
  }

  HK.compose = { build, visible };
})();
