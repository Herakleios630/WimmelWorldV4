/* Export: single index PNG (R=index, A=0/255) and one JSON element entry. */
(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});

  function download(url, name) {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function blobDownload(text, name, type) {
    const blob = new Blob([text], { type: type || 'application/json' });
    const url = URL.createObjectURL(blob);
    download(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function safeId(comp) {
    const o = comp.opts;
    return [o.size, o.style, o.roof, 's' + o.storeys, 'f' + o.front, o.palette, 'seed' + o.seed, o.view].join('_');
  }

  function entry(comp, state, url) {
    const g = comp.geo, m = comp.metrics, o = comp.opts;
    const anchor = { x: g.footprint.x, y: g.footprint.y + g.footprint.h };
    return {
      schema: 'housekit.element/1',
      id: safeId(comp),
      view: o.view,
      size: o.size,
      style: o.style,
      roof: o.roof,
      front: o.front,
      storeys: o.storeys,
      palette: comp.palette.id,
      palette_name: comp.palette.name,
      seed: o.seed,
      tiles: { w: g.w, d: g.d, tile_px: HK.TILE, pad: HK.PAD, roof_overhang_px: HK.OVERHANG },
      geometry: {
        wall_px: m.wall_px,
        roof_px: m.roof_px,
        ridge_px: m.ridge_px,
        top: g.top,
        canvas: { w: g.iw, h: g.ih },
        footprint: g.footprint,
        wall_rect: m.wallRect,
        roof_rect: m.roofRect,
        roof_plane: m.roof_plane,
        screen_bounds: m.screen_bounds,
        sprite_top: m.sprite_top,
        eave_y: m.eave_y,
        ridge_y: m.ridge_y,
        apex_y: m.apex_y,
        sort_y: m.sort_y,
        anchor
      },
      metrics: {
        footprint_tiles: m.footprint_tiles,
        wall_px: m.wall_px,
        roof_px: m.roof_px,
        ridge_px: m.ridge_px,
        sprite_top: m.sprite_top,
        eave_y: m.eave_y,
        ridge_y: m.ridge_y,
        sort_y: m.sort_y,
        occluded_rows: m.occluded_rows,
        occluded_rows_ceil: m.occluded_rows_ceil,
        shadow_rect: m.shadow_rect,
        overhang: m.overhang
      },
      door_tile: m.door_tile,
      layers: comp.layers.map(l => ({ id: l.id, rect: l.rect })),
      index: {
        encoding: 'R=index, G=0, B=0, A=0 or 255',
        reserved: [104, 255],
        max_index: comp.maxIndex,
        hash: m.hash,
        outline_pixels: m.outline_pixels
      },
      histogram: m.index_histogram,
      shadow: {
        layer: 'separate_rgba', color: '#000000', alpha: 56 / 255,
        offset: [6, 6], rect: m.shadow_rect, roof_silhouette: false
      },
      source: { poc: 'housekit P0-P2', url: url || '' }
    };
  }

  function png(comp) {
    const g = comp.geo;
    const c = document.createElement('canvas');
    c.width = g.iw;
    c.height = g.ih;
    const ctx = c.getContext('2d');
    ctx.putImageData(new ImageData(comp.indexRGBA(), g.iw, g.ih), 0, 0);
    const url = c.toDataURL('image/png');
    download(url, 'housekit_' + safeId(comp) + '.png');
    return url;
  }

  function json(comp, state, url) {
    const data = entry(comp, state, url);
    const text = JSON.stringify(data, null, 2);
    blobDownload(text, 'housekit_' + safeId(comp) + '.json');
    return text;
  }

  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  HK.exporter = { entry, png, json, download, blobDownload, copyText, safeId };
})();
