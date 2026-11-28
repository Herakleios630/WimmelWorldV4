/* UI: controls, URL state, views, palette editor, metrics, grids, selftest hook. */
(function () {
  'use strict';
  const HK = window.HK;
  const qs = new URLSearchParams(location.search);
  if (qs.get('selftest') === '1') {
    document.body.classList.add('selftest');
    HK.runSelftest();
    return;
  }

  const STYLE_NAMES = { wood: 'Holz', stone: 'Stein', mixed: 'Gemischt', fachwerk: 'Fachwerk' };
  const ROOF_NAMES = { gable_h: 'Sattel H', gable_v: 'Sattel V', hip: 'Walm', half_hip: 'Krüppelwalm' };
  const ROOF_SHORT = { gable_h: 'SattelH', gable_v: 'SattelV', hip: 'Walm', half_hip: 'Krueppel' };
  const VIEW_NAMES = { element: 'Element', palettegrid: 'Palettengrid', variantgrid: 'Variantengrid' };

  function pick(v, allowed, def) { return allowed.indexOf(v) >= 0 ? v : def; }
  function intParam(v, def, lo, hi) {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
  }
  function decodeOverrides(s) {
    const out = {};
    if (!s) return out;
    for (const part of s.split('~')) {
      const eq = part.indexOf('=');
      if (eq < 0) continue;
      const id = part.slice(0, eq), vals = part.slice(eq + 1).split('.');
      const band = HK.BANDS[id];
      if (!band || vals.length < band.count) continue;
      out[id] = vals.slice(0, band.count).map(h => '#' + h.replace('#', ''));
    }
    return out;
  }

  const hidden = (qs.get('hide') || '').split(',');
  const state = {
    size: pick(qs.get('size'), ['S', 'M', 'L'], 'M'),
    style: pick(qs.get('style'), ['wood', 'stone', 'mixed', 'fachwerk'], 'fachwerk'),
    front: intParam(qs.get('front'), 1, 1, 3),
    roof: pick(qs.get('roof'), ['gable_h', 'gable_v', 'hip', 'half_hip'], 'gable_h'),
    storeys: qs.get('storeys') === '1' ? 1 : 2,
    palette: HK.palettes.has(qs.get('palette')) ? qs.get('palette') : 'p01',
    seed: intParam(qs.get('seed'), 1, 0, 999999999),
    zoom: [1, 2, 3, 4, 6].indexOf(Number(qs.get('zoom'))) >= 0 ? Number(qs.get('zoom')) : 4,
    view: pick(qs.get('view'), ['element', 'palettegrid', 'variantgrid'], 'element'),
    bg: pick(qs.get('bg'), ['checker', 'grass', 'street'], 'checker'),
    dir: pick(qs.get('dir'), ['south', 'east', 'west', 'north'], 'south'),
    overlay: qs.get('overlay') === '1',
    layers: {
      wall: hidden.indexOf('wall') < 0,
      roof: hidden.indexOf('roof') < 0,
      trim: hidden.indexOf('trim') < 0,
      shadow: qs.get('shadow') !== '0',
      anchor: qs.get('anchor') === '1'
    },
    overrides: decodeOverrides(qs.get('ov'))
  };

  const $ = id => document.getElementById(id);
  const ui = {
    canvas: $('view'), wrap: $('canvasWrap'), metrics: $('metrics'), exportbar: $('exportbar'),
    jsonbox: $('jsonbox'), jsonPreview: $('jsonPreview'), status: $('status'), toast: $('toast'),
    style: $('styleSel'), front: $('frontSel'), roof: $('roofSel'), storeys: $('storeysSel'),
    palette: $('paletteSel'), seed: $('seedInput'), bg: $('bgSel'), zoom: $('zoomSel'),
    rampEditor: $('rampEditor'), tabs: $('tabs')
  };
  let currentURL = '';
  let lastComp = null;
  const bgCache = new Map();

  function currentPalette() { return HK.palettes.get(state.palette); }
  function compOpts(paletteId, seed) {
    return {
      size: state.size, style: state.style, front: state.front, roof: state.roof,
      storeys: state.storeys, palette: paletteId || state.palette,
      seed: seed == null ? state.seed : seed, view: state.dir
    };
  }
  function encodeOverrides() {
    const parts = [];
    for (const band of HK.BAND_LIST) {
      const ov = state.overrides[band.id];
      if (ov) parts.push(band.id + '=' + ov.map(h => h.replace('#', '')).join('.'));
    }
    return parts.join('~');
  }
  function updateURL() {
    const p = new URLSearchParams();
    for (const k of ['size', 'style', 'front', 'roof', 'storeys', 'palette', 'seed', 'zoom', 'view', 'bg', 'dir']) {
      p.set(k, state[k]);
    }
    const hid = ['wall', 'roof', 'trim'].filter(k => !state.layers[k]);
    if (hid.length) p.set('hide', hid.join(','));
    if (!state.layers.shadow) p.set('shadow', '0');
    if (state.layers.anchor) p.set('anchor', '1');
    if (state.overlay) p.set('overlay', '1');
    if (Object.keys(state.overrides).length) p.set('ov', encodeOverrides());
    const query = p.toString();
    try { history.replaceState(null, '', '?' + query); } catch (e) { /* file:// fallback below */ }
    currentURL = location.href.split('?')[0].split('#')[0] + '?' + query;
  }
  function toast(msg) {
    ui.toast.textContent = msg;
    ui.toast.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => ui.toast.classList.remove('show'), 2200);
  }
  function setPanels(elementMode) {
    for (const el of [ui.metrics, ui.exportbar, ui.jsonbox]) el.classList.toggle('hidden', !elementMode);
  }
  function syncControls() {
    ui.style.value = state.style;
    ui.front.value = String(state.front);
    ui.roof.value = state.roof;
    ui.storeys.value = String(state.storeys);
    ui.palette.value = state.palette;
    ui.seed.value = String(state.seed);
    ui.bg.value = state.bg;
    ui.zoom.value = String(state.zoom);
    document.querySelectorAll('[data-size]').forEach(b => b.classList.toggle('active', b.dataset.size === state.size));
    document.querySelectorAll('[data-dir]').forEach(b => b.classList.toggle('active', b.dataset.dir === state.dir));
    $('layerWall').checked = state.layers.wall;
    $('layerRoof').checked = state.layers.roof;
    $('layerTrim').checked = state.layers.trim;
    $('layerShadow').checked = state.layers.shadow;
    $('layerAnchor').checked = state.layers.anchor;
    $('layerOverlay').checked = state.overlay;
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === state.view));
  }

  function drawChecker(ctx, x, y, w, h) {
    const cs = 8;
    ctx.fillStyle = '#23272e';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#2b3038';
    const x0 = Math.floor(x / cs) * cs, y0 = Math.floor(y / cs) * cs;
    for (let yy = y0; yy < y + h; yy += cs) {
      for (let xx = x0; xx < x + w; xx += cs) {
        if (((xx / cs) + (yy / cs)) % 2 === 0) continue;
        const rx = Math.max(x, xx), ry = Math.max(y, yy);
        const rw = Math.min(cs, x + w - xx), rh = Math.min(cs, y + h - yy);
        if (rw > 0 && rh > 0) ctx.fillRect(rx, ry, rw, rh);
      }
    }
  }

  /* Grass/street backdrop: UI layer behind the sprite, never part of the index image. */
  function drawBackdrop(ctx, comp, vr, s, dx, dy) {
    const sw = comp.shadowW || comp.geo.iw, sh = comp.shadowH || comp.geo.ih;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bgCanvas(sw, sh), vr.x, vr.y, vr.w, vr.h, dx, dy, vr.w * s, vr.h * s);
    ctx.restore();
  }

  function bgCanvas(w, h) {
    const key = [state.bg, w, h, state.seed].join('|');
    if (bgCache.has(key)) return bgCache.get(key);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const themes = {
      grass: { base: '#6f8f43', tones: ['#6f8f43', '#75964a', '#68863e', '#719146'], grid: 'rgba(35,48,24,.18)', dark: '#557a32', light: '#8aa957' },
      street: { base: '#9a9384', tones: ['#9a9384', '#a29b8b', '#928b7d', '#9d9687'], grid: 'rgba(55,50,42,.16)', dark: '#7b7569', light: '#b3ac9c' }
    };
    const th = themes[state.bg] || themes.grass;
    g.fillStyle = th.base; g.fillRect(0, 0, w, h);
    for (let ty = 0; ty * 16 < h; ty++) {
      for (let tx = 0; tx * 16 < w; tx++) {
        const r = HK.mulberry32(HK.hashString('bg|' + state.bg + '|' + state.seed + '|' + tx + ',' + ty));
        g.fillStyle = th.tones[Math.floor(r() * th.tones.length)];
        g.fillRect(tx * 16, ty * 16, 16, 16);
        g.fillStyle = th.grid;
        g.fillRect(tx * 16, ty * 16, 16, 1);
        g.fillRect(tx * 16, ty * 16, 1, 16);
        if (state.bg === 'grass') {
          for (let i = 0; i < 3; i++) {
            const x = tx * 16 + 2 + Math.floor(r() * 12), y = ty * 16 + 2 + Math.floor(r() * 12);
            g.fillStyle = i === 0 ? th.light : th.dark;
            g.fillRect(x, y, 1, 3);
            if (r() < 0.5) g.fillRect(x + 1, y + 1, 2, 1);
          }
        } else if (state.bg === 'street') {
          for (let i = 0; i < 2; i++) {
            const x = tx * 16 + 2 + Math.floor(r() * 10), y = ty * 16 + 4 + Math.floor(r() * 8);
            g.fillStyle = th.dark; g.fillRect(x, y, 4, 1);
            g.fillStyle = th.light; g.fillRect(x, y + 1, 3, 1);
          }
        }
      }
    }
    bgCache.set(key, c);
    if (bgCache.size > 24) bgCache.delete(bgCache.keys().next().value);
    return c;
  }

  function toCanvas(rgba, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
    return c;
  }
  function setCanvasSize(w, h) {
    ui.canvas.width = w; ui.canvas.height = h;
    ui.canvas.style.width = w + 'px'; ui.canvas.style.height = h + 'px';
  }
  function viewRect(comp) {
    const b = comp.screenBounds, g = comp.geo;
    const sw = comp.shadowW || g.iw, sh = comp.shadowH || g.ih;
    const x0 = Math.max(0, b.x - 2), y0 = Math.max(0, b.y - 2);
    const x1 = Math.min(sw, b.x + b.w + 6), y1 = Math.min(sh, b.y + b.h + 6);
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }
  function drawHouseCell(ctx, comp, x, y, s) {
    const g = comp.geo, vr = viewRect(comp);
    const sw = comp.shadowW || g.iw, sh = comp.shadowH || g.ih;
    ctx.imageSmoothingEnabled = false;
    drawChecker(ctx, x, y, vr.w * s, vr.h * s);
    if (state.bg !== 'checker') {
      drawBackdrop(ctx, comp, vr, s, x, y);
    }
    if (state.layers.shadow) ctx.drawImage(toCanvas(comp.shadow, sw, sh), vr.x, vr.y, vr.w, vr.h, x, y, vr.w * s, vr.h * s);
    const ov = comp.palette.id === state.palette ? state.overrides : null;
    const lut = HK.buildLUT(HK.palettes.get(comp.opts.palette), ov);
    ctx.drawImage(toCanvas(comp.index.toRGBA(lut), g.iw, g.ih), x - vr.x * s, y - vr.y * s, g.iw * s, g.ih * s);
  }
  function drawAnchor(ctx, comp, s, vr) {
    const f = comp.geo.footprint;
    const ax = (f.x - vr.x) * s, ay = (f.y + f.h - vr.y) * s;
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255,210,74,.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect((f.x - vr.x) * s + 0.5, (f.y - vr.y) * s + 0.5, f.w * s - 1, f.h * s - 1);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(ax - 7, ay + 0.5); ctx.lineTo(ax + 7, ay + 0.5);
    ctx.moveTo(ax + 0.5, ay - 7); ctx.lineTo(ax + 0.5, ay + 7);
    ctx.strokeStyle = '#ffd24a';
    ctx.stroke();
    ctx.fillStyle = '#ff5d3a';
    ctx.fillRect(ax - 1, ay - 1, 3, 3);
    ctx.restore();
  }

  /* Debug overlay: footprint, hidden band, eave/ridge/sort lines, sprite bounds, tile grid. */
  function drawOverlay(ctx, comp, s, vr) {
    const g = comp.geo, f = g.footprint;
    const X = v => (v - vr.x) * s, Y = v => (v - vr.y) * s;
    ctx.save();
    // Verdecktes Band fy-H .. fy (gelb schraffiert)
    const bx = X(f.x), by = Y(f.y - g.H), bw = f.w * s, bh = g.H * s;
    ctx.fillStyle = 'rgba(255,210,74,.16)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,210,74,.55)';
    ctx.lineWidth = 1;
    for (let o = -bh; o < bw; o += 6) {
      ctx.moveTo(bx + o, by + bh);
      ctx.lineTo(bx + o + bh, by);
    }
    ctx.stroke();
    // 16-px Kachelgitter im Footprint
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(120,200,255,.28)';
    for (let tx = 0; tx <= f.w; tx += 16) {
      ctx.moveTo(X(f.x + tx) + 0.5, Y(f.y) + 0.5);
      ctx.lineTo(X(f.x + tx) + 0.5, Y(f.y + f.h) + 0.5);
    }
    for (let ty = 0; ty <= f.h; ty += 16) {
      ctx.moveTo(X(f.x) + 0.5, Y(f.y + ty) + 0.5);
      ctx.lineTo(X(f.x + f.w) + 0.5, Y(f.y + ty) + 0.5);
    }
    ctx.stroke();
    // Footprint gruen
    ctx.strokeStyle = 'rgba(90,255,140,.95)';
    ctx.lineWidth = 2;
    ctx.strokeRect(X(f.x), Y(f.y), f.w * s, f.h * s);
    // Linien
    ctx.lineWidth = 1;
    const lines = [
      ['ridge', g.ridgeY, 'rgba(120,220,255,.95)'],
      ['eave', g.eaveY, 'rgba(255,210,74,.95)'],
      ['sort', g.sortY, 'rgba(255,110,220,.95)']
    ];
    if (g.roof === 'gable_v') lines.unshift(['apex', g.apexY, 'rgba(160,255,190,.95)']);
    ctx.font = '9px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    for (const [name, yy, color] of lines) {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.moveTo(X(f.x), Y(yy) + 0.5);
      ctx.lineTo(X(f.x + f.w), Y(yy) + 0.5);
      ctx.stroke();
      const label = name + ' ' + yy;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(10,12,16,.72)';
      ctx.fillRect(X(f.x + f.w) - tw - 6, Y(yy) - 11, tw + 4, 10);
      ctx.fillStyle = color;
      ctx.fillText(label, X(f.x + f.w) - tw - 4, Y(yy) - 3);
    }
    // Sprite-Bounds
    const b = comp.screenBounds;
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.strokeRect(X(b.x) + 0.5, Y(b.y) + 0.5, b.w * s - 1, b.h * s - 1);
    ctx.setLineDash([]);
    ctx.restore();
  }

  function renderElement() {
    setPanels(true);
    const comp = lastComp = HK.compose.build(compOpts());
    const g = comp.geo, vr = viewRect(comp);
    const rect = ui.wrap.getBoundingClientRect();
    const availW = Math.max(140, rect.width - 26), availH = Math.max(140, rect.height - 26);
    const s = Math.max(1, Math.floor(Math.min(state.zoom, availW / vr.w, availH / vr.h)));
    const vis = HK.compose.visible(comp, state.layers);
    const lut = HK.buildLUT(currentPalette(), state.overrides);
    setCanvasSize(vr.w * s, vr.h * s);
    const ctx = ui.canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, ui.canvas.width, ui.canvas.height);
    const sw = comp.shadowW || g.iw, sh = comp.shadowH || g.ih;
    drawChecker(ctx, 0, 0, vr.w * s, vr.h * s);
    if (state.bg !== 'checker') {
      drawBackdrop(ctx, comp, vr, s, 0, 0);
    }
    if (state.layers.shadow) ctx.drawImage(toCanvas(comp.shadow, sw, sh), vr.x, vr.y, vr.w, vr.h, 0, 0, vr.w * s, vr.h * s);
    ctx.drawImage(toCanvas(vis.buf.toRGBA(lut), g.iw, g.ih), -vr.x * s, -vr.y * s, g.iw * s, g.ih * s);
    if (state.overlay) drawOverlay(ctx, comp, s, vr);
    if (state.layers.anchor) drawAnchor(ctx, comp, s, vr);
    const m = comp.metrics, b = m.screen_bounds, sr = m.shadow_rect || { x: 0, y: 0, w: 0, h: 0 };
    ui.status.textContent = s + '\u00d7' + (s < state.zoom ? ' (eingepasst aus ' + state.zoom + '\u00d7)' : '') +
      ' \u00b7 Ausschnitt ' + vr.w + '\u00d7' + vr.h + ' px \u00b7 Index ' + g.iw + '\u00d7' + g.ih + ' \u00b7 ' + m.hash;
    ui.metrics.innerHTML =
      '<div><b>footprint_tiles</b> ' + m.footprint_tiles.join('\u00d7') +
      ' \u00b7 <b>wall_px</b> ' + m.wall_px + ' \u00b7 <b>roof_px</b> ' + m.roof_px +
      ' \u00b7 <b>ridge_px</b> ' + m.ridge_px + ' \u00b7 <b>overhang</b> ' + m.overhang +
      ' \u00b7 <b>door_tile</b> [' + m.door_tile.join(', ') + ']</div>' +
      '<div><b>sprite_top</b> ' + m.sprite_top + ' \u00b7 <b>eave_y</b> ' + m.eave_y +
      ' \u00b7 <b>ridge_y</b> ' + m.ridge_y + ' \u00b7 <b>sort_y</b> ' + m.sort_y +
      ' \u00b7 <b>occluded_rows</b> ' + m.occluded_rows.toFixed(3) +
      ' (' + m.occluded_rows_ceil + ')</div>' +
      '<div><b>shadow_rect</b> x' + sr.x + ' y' + sr.y + ' ' + sr.w + '\u00d7' + sr.h +
      ' \u00b7 <b>screen_bounds</b> x' + b.x + ' y' + b.y + ' ' + b.w + '\u00d7' + b.h +
      ' \u00b7 <b>alpha-Verstoesse</b> ' + m.alpha_violations +
      ' \u00b7 <b>Kontur</b> ' + m.outline_pixels + ' px</div>' +
      '<div class="bands">' + HK.BAND_LIST.map(bd => { let n = 0; for (let i = bd.start; i <= bd.end; i++) n += comp.histogram[i] || 0; return HK.BAND_NAMES[bd.id] + ' ' + n; }).join(' \u00b7 ') + '</div>' +
      '<div><b>Hash</b> ' + m.hash + ' \u00b7 <b>Index max</b> ' + comp.maxIndex +
      ' \u00b7 <b>Layer</b> ' + comp.layers.map(l => l.id).join('/') + '</div>';
    ui.jsonPreview.textContent = JSON.stringify(HK.exporter.entry(comp, state, currentURL), null, 2);
  }

  function renderPaletteGrid() {
    setPanels(false);
    const pals = HK.palettes.list();
    const comps = pals.map(p => HK.compose.build(compOpts(p.id)));
    const vr0 = viewRect(comps[0]);
    const vw = vr0.w, vh = vr0.h;
    const cols = 6, rows = 2, gap = 10, labelH = 22;
    const rect = ui.wrap.getBoundingClientRect();
    const availW = Math.max(160, rect.width - 20), availH = Math.max(160, rect.height - 20);
    const s = Math.max(1, Math.floor(Math.min(state.zoom,
      (availW - (cols - 1) * gap) / (cols * vw),
      (availH - (rows - 1) * gap) / (rows * (vh + labelH)))));
    const cw = cols * vw * s + (cols - 1) * gap;
    const ch = rows * (vh * s + labelH) + (rows - 1) * gap;
    setCanvasSize(cw, ch);
    const ctx = ui.canvas.getContext('2d');
    ctx.fillStyle = '#11141a'; ctx.fillRect(0, 0, cw, ch);
    for (let i = 0; i < comps.length; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const x = col * (vw * s + gap), y = row * (vh * s + labelH + gap);
      drawHouseCell(ctx, comps[i], x, y, s);
      ctx.fillStyle = '#e6edf4';
      ctx.font = '11px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(comps[i].palette.name, x + vw * s / 2, y + vh * s + 4);
      ctx.fillStyle = '#9fb0c0';
      ctx.font = '9px ui-monospace, Consolas, monospace';
      ctx.fillText(comps[i].palette.id, x + vw * s / 2, y + vh * s + 16);
    }
    ui.status.textContent = 'Palettengrid \u00b7 12 Paletten \u00b7 Ausschnitt ' + vw + '\u00d7' + vh + ' \u00b7 Zoom ' + s + '\u00d7' + (s < state.zoom ? ' (eingepasst aus ' + state.zoom + '\u00d7)' : '');
  }

  function variantList() {
    const rng = HK.rngFor(state.seed, 'variantgrid');
    const styles = ['wood', 'stone', 'mixed', 'fachwerk'];
    const roofs = ['gable_h', 'gable_v', 'hip', 'half_hip'];
    const sizes = ['S', 'M', 'L'];
    const pals = HK.palettes.list();
    const out = [];
    for (let i = 0; i < 24; i++) {
      out.push({
        size: sizes[Math.floor(rng() * 3)],
        style: styles[Math.floor(rng() * 4)],
        roof: roofs[Math.floor(rng() * 4)],
        front: 1 + Math.floor(rng() * 3),
        storeys: rng() < 0.5 ? 1 : 2,
        palette: pals[Math.floor(rng() * 12)].id,
        seed: (state.seed * 131 + 17 + i * 7919) >>> 0
      });
    }
    return out;
  }

  function renderVariantGrid() {
    setPanels(false);
    const variants = variantList();
    const comps = variants.map(v => HK.compose.build({
      size: v.size, style: v.style, front: v.front, roof: v.roof,
      storeys: v.storeys, palette: v.palette, seed: v.seed, view: state.dir
    }));
    let maxW = 1, maxH = 1;
    for (const c of comps) {
      const vr = viewRect(c);
      maxW = Math.max(maxW, vr.w);
      maxH = Math.max(maxH, vr.h);
    }
    const cols = 8, rows = 3, gap = 8, labelH = 22;
    const rect = ui.wrap.getBoundingClientRect();
    const availW = Math.max(160, rect.width - 20), availH = Math.max(160, rect.height - 20);
    const s = Math.max(1, Math.floor(Math.min(state.zoom,
      (availW - (cols - 1) * gap) / (cols * maxW),
      (availH - (rows - 1) * gap) / (rows * (maxH + labelH)))));
    const cellW = maxW * s + gap, cellH = maxH * s + labelH + gap;
    setCanvasSize(cols * cellW - gap, rows * cellH - gap);
    const ctx = ui.canvas.getContext('2d');
    ctx.fillStyle = '#11141a'; ctx.fillRect(0, 0, ui.canvas.width, ui.canvas.height);
    for (let i = 0; i < comps.length; i++) {
      const c = comps[i], vr = viewRect(c), col = i % cols, row = Math.floor(i / cols);
      const cx = col * cellW + maxW * s / 2;
      const x = cx - vr.w * s / 2;
      const y = row * cellH;
      drawHouseCell(ctx, c, x, y, s);
      ctx.textAlign = 'center';
      ctx.font = '9px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#e6edf4';
      ctx.fillText(STYLE_NAMES[c.opts.style] + ' ' + ROOF_SHORT[c.opts.roof], cx, y + maxH * s + 4);
      ctx.fillStyle = '#9fb0c0';
      ctx.fillText(c.opts.size + ' s' + c.opts.storeys + ' f' + c.opts.front + ' ' + c.palette.id, cx, y + maxH * s + 14);
    }
    ui.status.textContent = 'Variantengrid \u00b7 24 Varianten \u00b7 Ausschnitt max ' + maxW + '\u00d7' + maxH + ' \u00b7 Zoom ' + s + '\u00d7' + (s < state.zoom ? ' (eingepasst aus ' + state.zoom + '\u00d7)' : '') + ' \u00b7 Seed ' + state.seed;
  }

  function render() {
    syncControls();
    if (state.view === 'palettegrid') renderPaletteGrid();
    else if (state.view === 'variantgrid') renderVariantGrid();
    else renderElement();
  }
  function refresh() { updateURL(); render(); }

  function buildRampEditor() {
    const pal = currentPalette();
    ui.rampEditor.innerHTML = '';
    for (const band of HK.BAND_LIST) {
      const row = document.createElement('div');
      row.className = 'bandRow';
      const lab = document.createElement('span');
      lab.textContent = HK.BAND_NAMES[band.id] + ' ' + band.start + '-' + band.end;
      row.appendChild(lab);
      const colors = state.overrides[band.id] || HK.ramp(HK.paletteBase(pal, band.id), band.count);
      for (let i = 0; i < band.count; i++) {
        const inp = document.createElement('input');
        inp.type = 'color';
        inp.value = colors[i];
        inp.dataset.band = band.id;
        inp.dataset.index = String(i);
        inp.addEventListener('input', onRampInput);
        row.appendChild(inp);
      }
      ui.rampEditor.appendChild(row);
    }
  }
  function onRampInput(ev) {
    const bandId = ev.target.dataset.band;
    const band = HK.BANDS[bandId];
    const inputs = ui.rampEditor.querySelectorAll('input[data-band="' + bandId + '"]');
    const arr = new Array(band.count);
    inputs.forEach(inp => { arr[Number(inp.dataset.index)] = inp.value; });
    state.overrides[bandId] = arr;
    refresh();
  }

  function init() {
    const sel = ui.palette;
    for (const p of HK.palettes.list()) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.id + ' \u00b7 ' + p.name;
      sel.appendChild(opt);
    }
    ui.style.addEventListener('change', () => { state.style = ui.style.value; refresh(); });
    ui.front.addEventListener('change', () => { state.front = Number(ui.front.value); refresh(); });
    ui.roof.addEventListener('change', () => { state.roof = ui.roof.value; refresh(); });
    ui.storeys.addEventListener('change', () => { state.storeys = Number(ui.storeys.value); refresh(); });
    ui.bg.addEventListener('change', () => { state.bg = ui.bg.value; refresh(); });
    ui.zoom.addEventListener('change', () => { state.zoom = Number(ui.zoom.value); refresh(); });
    ui.palette.addEventListener('change', () => {
      state.palette = ui.palette.value;
      state.overrides = {};
      buildRampEditor();
      refresh();
    });
    ui.seed.addEventListener('change', () => { state.seed = intParam(ui.seed.value, 1, 0, 999999999); refresh(); });
    $('randomSeed').addEventListener('click', () => {
      state.seed = 1 + Math.floor(Math.random() * 99999);
      refresh();
    });
    document.querySelectorAll('[data-size]').forEach(b => b.addEventListener('click', () => {
      state.size = b.dataset.size; refresh();
    }));
    document.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => {
      state.dir = b.dataset.dir; refresh();
    }));
    document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
      state.view = b.dataset.view; refresh();
    }));
    for (const key of ['wall', 'roof', 'trim', 'shadow', 'anchor']) {
      const id = 'layer' + key.charAt(0).toUpperCase() + key.slice(1);
      $(id).addEventListener('change', () => { state.layers[key] = $(id).checked; refresh(); });
    }
    $('layerOverlay').addEventListener('change', () => {
      state.overlay = $('layerOverlay').checked;
      refresh();
    });
    $('resetRamps').addEventListener('click', () => {
      state.overrides = {};
      buildRampEditor();
      refresh();
      toast('Rampen zurueckgesetzt');
    });
    $('btnPng').addEventListener('click', () => {
      if (!lastComp) refresh();
      HK.exporter.png(lastComp);
      toast('Index-PNG exportiert');
    });
    $('btnJson').addEventListener('click', () => {
      if (!lastComp) refresh();
      HK.exporter.json(lastComp, state, currentURL);
      toast('JSON-Eintrag exportiert');
    });
    $('btnLink').addEventListener('click', () => {
      updateURL();
      const ok = HK.exporter.copyText(currentURL);
      toast(ok ? 'Link kopiert' : 'Kopieren nicht erlaubt - URL steht in der Adresszeile');
    });
    let t = 0;
    window.addEventListener('resize', () => {
      clearTimeout(t);
      t = setTimeout(render, 120);
    });
    buildRampEditor();
    syncControls();
    updateURL();
    render();
  }

  init();
})();











