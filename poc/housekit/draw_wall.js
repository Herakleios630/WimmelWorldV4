/* Wall band: four construction styles, plinth, windows, door, timber framing. */
(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const B = HK.BANDS;
  const WOOD = B.wood.start, STONE = B.stone.start, METAL = B.metal.start;
  const FACADE = B.facade.start, GLASS = B.glass.start;
  const SHADOW = B.shadow.start, BEAM = B.beam.start;
  const TILE = 16;

  function plaster(ib, x, y, w, h, rng) {
    ib.rect(x, y, w, h, FACADE + 3);
    for (let yy = y + 5; yy < y + h; yy += 6) ib.hline(x, x + w - 1, yy, FACADE + 2);
    const n = Math.max(4, Math.round((w * h) / 160));
    for (let i = 0; i < n; i++) {
      const px = x + Math.floor(rng() * Math.max(1, w - 2));
      const py = y + Math.floor(rng() * Math.max(1, h - 1));
      ib.rect(px, py, rng() < 0.6 ? 2 : 1, 1, rng() < 0.5 ? FACADE + 4 : FACADE + 2);
    }
  }

  function stone(ib, x, y, w, h, rng, quoins) {
    if (h <= 0) return;
    ib.rect(x, y, w, h, STONE + 3);
    for (let yy = y; yy < y + h; yy += 3) {
      ib.hline(x, x + w - 1, yy, STONE + 1);
      if (yy + 1 < y + h) ib.hline(x, x + w - 1, yy + 1, STONE + 4);
      const off = (Math.floor((yy - y) / 3) % 2) === 0 ? 0 : 3;
      for (let xx = x + off; xx < x + w; xx += 7) {
        ib.vline(xx, Math.min(yy + 1, y + h - 1), Math.min(yy + 2, y + h - 1), STONE + 2);
      }
    }
    const n = Math.max(2, Math.round((w * h) / 180));
    for (let i = 0; i < n; i++) {
      const px = x + 1 + Math.floor(rng() * Math.max(1, w - 3));
      const py = y + 1 + Math.floor(rng() * Math.max(1, h - 2));
      ib.set(px, py, STONE + 5);
    }
    if (quoins) {
      for (let yy = y; yy < y + h - 1; yy += 6) {
        ib.rect(x, yy, 3, 3, STONE + 6);
        ib.rect(x + w - 3, yy + 3, 3, 3, STONE + 6);
      }
    }
  }

  function planks(ib, x, y, w, h, rng) {
    if (h <= 0) return;
    ib.rect(x, y, w, h, WOOD + 3);
    let row = 0;
    for (let yy = y; yy < y + h; yy += 4, row++) {
      ib.hline(x, x + w - 1, yy, WOOD + 6);
      ib.hline(x, x + w - 1, Math.min(yy + 3, y + h - 1), WOOD + 1);
      const off = (row % 2) * 5 + 2;
      for (let xx = x + off; xx < x + w; xx += 11) {
        ib.vline(xx, Math.min(yy + 1, y + h - 1), Math.min(yy + 2, y + h - 1), WOOD + 2);
      }
      if (rng() < 0.5) ib.set(x + 4 + Math.floor(rng() * Math.max(1, w - 8)), yy + 2, WOOD + 1);
    }
  }

  function beamH(ib, x0, x1, y, t, colorStart) {
    t = t || 2;
    const c = colorStart == null ? BEAM : colorStart;
    ib.rect(x0, y, x1 - x0 + 1, t, c + 3);
    ib.hline(x0, x1, y, c + 6);
    ib.hline(x0, x1, y + t - 1, c + 1);
  }
  function beamV(ib, x, y0, y1, t, colorStart) {
    t = t || 2;
    const c = colorStart == null ? BEAM : colorStart;
    if (y1 < y0) return;
    ib.rect(x, y0, t, y1 - y0 + 1, c + 3);
    ib.vline(x, y0, y1, c + 6);
    ib.vline(x + t - 1, y0, y1, c + 1);
  }
  function brace(ib, x0, y0, x1, y1) {
    ib.line(x0, y0, x1, y1, BEAM + 2, 1);
    ib.line(x0 + 1, y0, x1 + 1, y1, BEAM + 4, 1);
  }

  /* Small window: stone reveal, three glass tones, 1-px muntin. */
  function windowAt(ib, x, y, w, h) {
    ib.rect(x - 1, y - 1, w + 2, h + 2, STONE + 1);
    ib.hline(x - 1, x + w, y - 1, STONE + 5);
    ib.rect(x, y, w, h, WOOD + 1);
    ib.rect(x + 1, y + 1, w - 2, h - 2, GLASS + 3);
    ib.hline(x + 1, x + w - 2, y + 1, GLASS + 5);
    ib.vline(x + 1, y + 1, y + h - 2, GLASS + 5);
    ib.hline(x + 1, x + w - 2, y + h - 2, GLASS + 1);
    ib.vline(x + w - 2, y + 1, y + h - 2, GLASS + 2);
    ib.vline(x + Math.floor(w / 2), y + 1, y + h - 2, WOOD + 2);
    ib.hline(x - 2, x + w + 1, y + h + 1, STONE + 5);
    ib.hline(x - 2, x + w + 1, y + h + 2, STONE + 2);
    return { x: x - 1, y: y - 1, w: w + 2, h: h + 4 };
  }

  /* Door 12 px wide, 15..16 px tall; rect bottom sits exactly on the wall edge. */
  function doorAt(ib, x, w, top, bottom, rng) {
    ib.rect(x - 2, top - 3, w + 4, 2, STONE + 4);
    ib.hline(x - 2, x + w + 1, top - 3, STONE + 6);
    ib.hline(x - 2, x + w + 1, top - 2, STONE + 1);
    ib.rect(x, top, w, bottom - top + 1, WOOD + 1);
    ib.rect(x + 1, top + 1, w - 2, bottom - top - 1, WOOD + 3);
    ib.rect(x + 1, top + 1, w - 2, 2, WOOD + 2);
    for (let i = 1; i < Math.max(2, Math.floor((w - 2) / 4)); i++) {
      ib.vline(x + 1 + i * 4, top + 3, bottom - 1, WOOD + 1);
    }
    const hy = top + Math.round((bottom - top) * 0.62);
    ib.rect(x + w - 4, hy, 1, 2, METAL + 6);
    ib.set(x + w - 3, hy + 1, METAL + 3);
    ib.rect(x - 1, bottom, w + 2, 1, STONE + 2);
    if (rng() < 0.5) ib.set(x + 3, top + 4, WOOD + 0);
    return { x: x - 2, y: top - 3, w: w + 4, h: (bottom + 1) - (top - 3) };
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function draw(ib, geo, o) {
    const f = geo.footprint, wall = geo.wall;
    const wallTop = wall.y, wallBottom = wall.y + wall.h;
    const H = wall.h, W = wall.w;
    const storeys = o.storeys, style = o.style, rng = o.rng, view = o.view;
    const plinth = 3;
    const features = { windowRects: [], doorRect: null };

    if (style === 'stone') {
      stone(ib, wall.x, wallTop, W, H - plinth, rng, true);
      stone(ib, wall.x, wallBottom - plinth, W, plinth, rng, false);
    } else if (style === 'wood') {
      planks(ib, wall.x, wallTop, W, H - plinth, rng);
      stone(ib, wall.x, wallBottom - plinth, W, plinth, rng, false);
      beamV(ib, wall.x, wallTop, wallBottom - plinth - 1, 2, WOOD);
      beamV(ib, wall.x + W - 2, wallTop, wallBottom - plinth - 1, 2, WOOD);
    } else {
      plaster(ib, wall.x, wallTop, W, H - plinth, rng);
      stone(ib, wall.x, wallBottom - plinth, W, plinth, rng, false);
      if (style === 'fachwerk') {
        beamH(ib, wall.x, wall.x + W - 1, wallTop, 2);
        beamH(ib, wall.x, wall.x + W - 1, wallBottom - plinth - 2, 2);
        beamV(ib, wall.x, wallTop, wallBottom - plinth - 1, 2);
        beamV(ib, wall.x + W - 2, wallTop, wallBottom - plinth - 1, 2);
        if (storeys === 2) {
          beamH(ib, wall.x, wall.x + W - 1, wallTop + 15, 2);
          const s1 = wall.x + Math.round(W * 0.46);
          beamV(ib, s1, wallTop + 2, wallBottom - plinth - 3, 1);
          brace(ib, wall.x + 3, wallTop + 18, wall.x + 13, wallBottom - plinth - 3);
          brace(ib, wall.x + W - 13, wallTop + 18, wall.x + W - 4, wallBottom - plinth - 3);
        } else {
          const s1 = wall.x + Math.round(W * 0.46);
          beamV(ib, s1, wallTop + 2, wallBottom - plinth - 3, 1);
          brace(ib, wall.x + 3, wallTop + 2, wall.x + 12, wallBottom - plinth - 3);
          brace(ib, wall.x + W - 12, wallTop + 2, wall.x + W - 4, wallBottom - plinth - 3);
        }
      } else {
        beamH(ib, wall.x, wall.x + W - 1, wallTop + (storeys === 2 ? 15 : 12), 1, WOOD);
        beamV(ib, wall.x, wallTop, wallBottom - plinth - 1, 2, WOOD);
        beamV(ib, wall.x + W - 2, wallTop, wallBottom - plinth - 1, 2, WOOD);
      }
    }

    const doorTileX = geo.doorTile[0];
    const doorX = f.x + doorTileX * TILE;
    const doorW = 12;
    const doorH = storeys === 2 ? 16 : 14;
    const doorBottom = wallBottom - 1;
    const doorTop = doorBottom - doorH + 1;
    let doorRect = null;
    if (view === 'south') doorRect = doorAt(ib, doorX + 2, doorW, doorTop, doorBottom, rng);

    const winW = 8, winH = 9;
    function placeWindow(x, y) {
      if (x < f.x + 2 || x + winW > f.x + f.w - 2) return;
      features.windowRects.push(windowAt(ib, x, y, winW, winH));
    }

    if (view === 'south' || view === 'north') {
      const xs = [f.x + Math.round(W * 0.16), f.x + Math.round(W * 0.70)];
      if (storeys === 2) {
        for (const x of xs) placeWindow(x, wallTop + 5);
      }
      const rowY = storeys === 2 ? wallBottom - 17 : wallTop + 3;
      const pad = doorRect && {
        x: doorRect.x - 2, y: doorRect.y, w: doorRect.w + 4, h: doorRect.h
      };
      for (const x of xs) {
        const probe = { x, y: rowY, w: winW, h: winH + 2 };
        if (pad && overlaps(pad, probe)) continue;
        placeWindow(x, rowY);
      }
    } else {
      placeWindow(f.x + Math.round((W - winW) / 2), storeys === 2 ? wallTop + 9 : wallTop + 4);
    }

    // Eave shadow at the top and 1-px ground contact at the wall bottom.
    ib.rect(wall.x, wallTop, wall.w, 2, SHADOW + 1);
    ib.hline(wall.x, wall.x + wall.w - 1, wallTop, SHADOW + 0);
    ib.hline(wall.x, wall.x + wall.w - 1, wallBottom - 1, SHADOW + 0);

    features.doorRect = doorRect;
    return features;
  }

  HK.wall = { draw };
})();
