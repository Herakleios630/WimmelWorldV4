/* Blockout preview: paint B1 masks, palette LUT, debug overlays, selftest. */
(function () {
  'use strict';
  const HK = window.HK;
  const W = 192, H = 192;
  const FACE_COLOURS = {
    0: [0, 0, 0], 1: [217, 201, 163], 2: [138, 127, 106],
    3: [183, 169, 138], 4: [111, 103, 87], 5: [200, 85, 46],
    6: [142, 58, 32], 7: [224, 210, 176], 8: [184, 168, 132],
    9: [68, 68, 68], 10: [255, 0, 255]
  };
  const state = {
    bview: 'south', style: 'fachwerk', palette: 'p01', zoom: 4,
    masks: false, onlyMask: false, geo: false, grid: false, plan: false
  };

  function qs() { return new URLSearchParams(location.search); }

  function readState() {
    const q = qs();
    for (const key of ['bview', 'style', 'palette']) {
      if (q.get(key)) state[key] = q.get(key);
    }
    if (q.get('zoom')) state.zoom = parseInt(q.get('zoom'), 10) || 4;
    for (const key of ['masks', 'onlyMask', 'geo', 'grid', 'plan']) {
      state[key] = q.get(key) === '1';
    }
  }

  function writeState() {
    const q = new URLSearchParams();
    q.set('bview', state.bview);
    q.set('style', state.style);
    q.set('palette', state.palette);
    q.set('zoom', String(state.zoom));
    if (state.masks) q.set('masks', '1');
    if (state.onlyMask) q.set('onlyMask', '1');
    if (state.geo) q.set('geo', '1');
    if (state.grid) q.set('grid', '1');
    if (state.plan) q.set('plan', '1');
    if (qs().get('selftest') === '1') q.set('selftest', '1');
    history.replaceState(null, '', location.pathname + '?' + q.toString());
  }

  function maskRGBA(ids) {
    const out = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < ids.length; i++) {
      const c = FACE_COLOURS[ids[i]] || FACE_COLOURS[0];
      const q = i * 4;
      out[q] = c[0]; out[q + 1] = c[1]; out[q + 2] = c[2];
      out[q + 3] = ids[i] ? 255 : 0;
    }
    return out;
  }

  function offscreen(rgba) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').putImageData(new ImageData(rgba, W, H), 0, 0);
    return c;
  }

  let current = null;

  function paint() {
    current = HK.blockout.paint({ view: state.bview, style: state.style });
    const pal = HK.palettes.get(state.palette);
    const lut = HK.buildLUT(pal);
    const rgba = current.index.toRGBA(lut);
    const ctx = document.getElementById('view').getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.putImageData(new ImageData(rgba, W, H), 0, 0);
    if (state.masks || state.onlyMask) {
      const mask = offscreen(maskRGBA(current.ids));
      if (state.onlyMask) {
        ctx.clearRect(0, 0, W, H);
        ctx.putImageData(
          new ImageData(maskRGBA(current.ids), W, H), 0, 0);
      } else {
        ctx.globalAlpha = 0.45;
        ctx.drawImage(mask, 0, 0);
        ctx.globalAlpha = 1;
      }
    }
    if (state.geo) drawGeo(ctx);
    if (state.plan) drawPlan(ctx);
    if (state.grid) drawGrid(ctx);
    document.getElementById('view').style.width = (W * state.zoom) + 'px';
    document.getElementById('view').style.height = (H * state.zoom) + 'px';
    showMetrics(pal, lut);
  }

  function drawGeo(ctx) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.strokeStyle = 'rgba(120,200,120,.95)';
    ctx.strokeRect(48.5, 80.5, 95, 95);
    ctx.strokeStyle = 'rgba(230,200,90,.95)';
    ctx.strokeRect(46.5, 44.5, 99, 35);
    ctx.setLineDash([]);
    const lines = [
      [51.5, 'rgba(255,120,80,.95)'], [44, 'rgba(255,120,80,.6)'],
      [80, 'rgba(120,200,120,.7)'], [140, 'rgba(255,255,255,.8)'],
      [176, 'rgba(120,160,255,.9)']
    ];
    for (const [y, col] of lines) {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(44, y + 0.5);
      ctx.lineTo(147, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlan(ctx) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(120,220,140,1)';
    ctx.strokeRect(48.5, 80.5, 95, 95);
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = 'rgba(120,180,255,1)';
    ctx.strokeRect(48.5, 44.5, 95, 95);
    ctx.setLineDash([1, 3]);
    ctx.strokeStyle = 'rgba(120,180,255,.55)';
    ctx.strokeRect(46.5, 44.5, 99, 95);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,120,80,1)';
    ctx.beginPath();
    if (state.bview === 'south' || state.bview === 'north') {
      ctx.moveTo(46, 51.5); ctx.lineTo(146, 51.5);
    } else {
      ctx.moveTo(96.5, 3.5); ctx.lineTo(96.5, 99.5);
    }
    ctx.stroke();
    if (state.bview === 'south' || state.bview === 'north') {
      ctx.strokeStyle = 'rgba(255,120,80,.55)';
      ctx.setLineDash([1, 2]);
      ctx.beginPath();
      ctx.moveTo(46, 44.5); ctx.lineTo(146, 44.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,120,80,1)';
      ctx.fillRect(94, 2, 5, 3);
      ctx.fillRect(94, 98, 5, 3);
    }
    ctx.restore();
  }

  function drawGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 1;
    for (let x = 48; x <= 144; x += 16) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, 80); ctx.lineTo(x + 0.5, 176);
      ctx.stroke();
    }
    for (let y = 80; y <= 176; y += 16) {
      ctx.beginPath(); ctx.moveTo(48, y + 0.5); ctx.lineTo(144, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function coverage(comp) {
    let mask = 0, painted = 0, outside = 0;
    for (let i = 0; i < comp.ids.length; i++) {
      if (comp.ids[i]) {
        mask++;
        if (comp.base.data[i]) painted++;
      } else if (comp.base.data[i]) {
        outside++;
      }
    }
    return { mask, painted, outside, pct: mask ? painted / mask : 0 };
  }

  function showMetrics(pal, lut) {
    const m = current.metrics;
    const c = coverage(current);
    const rg = current.index.toRGBA(lut);
    const lines = [
      'view        ' + current.view + ' / ' + current.style,
      'palette     ' + pal.id + ' ' + pal.name,
      'base bounds ' + JSON.stringify(m.base_bounds),
      'index bounds' + JSON.stringify(m.index_bounds),
      'faces       ' + JSON.stringify(m.face_pixels),
      'wall px     ' + m.wall_px + '   far px ' + m.far_px,
      'coverage    ' + (c.pct * 100).toFixed(2) + ' % (' +
        c.painted + '/' + c.mask + ')  outside ' + c.outside,
      'outline     ' + current.outline + ' px (outside ' +
        current.outlinedOutside + ')',
      'index hash  ' + m.index_hash.toString(16).padStart(8, '0'),
      'rgba hash   ' + HK.hashBytes(rg),
      'plan        ground 48,80 96×96 · roof 48,44 96×96 · Δ 36 px',
      'expected    wall 36 · far 7 · sprite 100×132 (S/N)'
    ];
    document.getElementById('metrics').textContent = lines.join('\n');
  }

  function download(name, dataUrl) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function exportPng(indexMode) {
    const ctx = document.getElementById('view').getContext('2d');
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const cx = c.getContext('2d');
    if (indexMode) {
      cx.putImageData(new ImageData(
        new Uint8ClampedArray(current.index.toIndexRGBA()), W, H), 0, 0);
    } else {
      cx.drawImage(document.getElementById('view'), 0, 0);
    }
    const tag = 'blockout_' + current.view + '_' + current.style + '_' +
      state.palette + (indexMode ? '_index' : '') + '.png';
    download(tag, c.toDataURL('image/png'));
  }

  function exportJson() {
    const m = current.metrics;
    const c = coverage(current);
    const payload = {
      version: 'v4-b2/1', view: current.view, style: current.style,
      palette: state.palette, width: W, height: H,
      base_bounds: m.base_bounds, index_bounds: m.index_bounds,
      face_pixels: m.face_pixels, wall_px: m.wall_px, far_px: m.far_px,
      coverage: c, outline: current.outline,
      index_hash: m.index_hash, blockout_meta: HK.blockout.meta()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)],
      { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    download('blockout_' + current.view + '.json', url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function rgbaHash(comp, paletteId) {
    const lut = HK.buildLUT(HK.palettes.get(paletteId));
    return HK.hashBytes(comp.index.toRGBA(lut));
  }

  function selftest() {
    const out = [];
    let failed = 0;
    function check(name, ok, detail) {
      if (!ok) failed++;
      out.push((ok ? 'PASS ' : 'FAIL ') + name +
        (detail == null ? '' : ' :: ' + JSON.stringify(detail)));
    }
    const names = ['south', 'east', 'north', 'west'];
    check('1. vier Ansichten 192x192', names.every(n => {
      try { return HK.blockout.viewIds(n).length === W * H; }
      catch (e) { return false; }
    }), names.map(n => HK.blockout.viewIds(n).length));
    const s = HK.blockout.paint({ view: 'south', style: 'fachwerk' });
    const e = HK.blockout.paint({ view: 'east', style: 'fachwerk' });
    check('2. Sued-Bounds 100x132',
      JSON.stringify(s.metrics.base_bounds) ===
      JSON.stringify({ x: 46, y: 44, w: 100, h: 132 }),
      s.metrics.base_bounds);
    check('3. Sued-Wand 3456 px', s.metrics.wall_px === 3456,
      s.metrics.wall_px);
    check('4. Sued-Fernschraege 700 px', s.metrics.far_px === 700,
      s.metrics.far_px);
    check('5. Ost-Bounds 96x174',
      JSON.stringify(e.metrics.base_bounds) ===
      JSON.stringify({ x: 48, y: 2, w: 96, h: 174 }),
      e.metrics.base_bounds);
    check('6. Ost-Giebel vorhanden', (e.faces[7] || 0) > 0, e.faces[7] || 0);
    const covs = names.map(n => {
      const c = HK.blockout.paint({ view: n, style: 'fachwerk' });
      return coverage(c);
    });
    check('7. Deckung 100 % in allen Ansichten',
      covs.every(c => c.pct === 1 && c.outside === 0),
      covs.map(c => [c.painted, c.mask, c.outside]));
    const again = HK.blockout.paint({ view: 'south', style: 'fachwerk' });
    check('8. Determinismus (Index-Hash)',
      again.metrics.index_hash === s.metrics.index_hash,
      s.metrics.index_hash);
    check('9. Palettenwirken (p01 != p02)',
      rgbaHash(s, 'p01') !== rgbaHash(s, 'p02'),
      { p01: rgbaHash(s, 'p01'), p02: rgbaHash(s, 'p02') });
    const bands = HK.bandsUsed(s.index.histogram()).length;
    check('10. >= 5 Baender (Fachwerk)', bands >= 5, bands);
    check('11. Kontur nur ausserhalb',
      s.outlinedOutside === s.outline && s.outline > 0,
      { outline: s.outline, outside: s.outlinedOutside });
    const hashes = names.map(n =>
      HK.blockout.paint({ view: n, style: 'fachwerk' })
        .metrics.index_hash);
    check('12. vier Ansichten unterscheidbar',
      new Set(hashes).size === 4, hashes);
    out.push(failed ? 'BLOCKOUT_PREVIEW_FAILED ' + failed : 'BLOCKOUT_PREVIEW_OK');
    const pre = document.getElementById('selftest');
    pre.textContent = out.join('\n');
    pre.className = failed ? 'bad' : 'ok';
    return { failed, text: out.join('\n') };
  }

  function bind() {
    const pal = document.getElementById('palette');
    for (const p of HK.palettes.list()) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.id + ' · ' + p.name;
      pal.appendChild(o);
    }
    const set = (id, value) => { document.getElementById(id).value = value; };
    set('bview', state.bview);
    set('style', state.style);
    set('palette', state.palette);
    set('zoom', String(state.zoom));
    document.getElementById('masks').checked = state.masks;
    document.getElementById('onlyMask').checked = state.onlyMask;
    document.getElementById('geo').checked = state.geo;
    document.getElementById('grid').checked = state.grid;
    document.getElementById('plan').checked = state.plan;

    document.getElementById('bview').onchange = ev => {
      state.bview = ev.target.value; writeState(); paint();
    };
    document.getElementById('style').onchange = ev => {
      state.style = ev.target.value; writeState(); paint();
    };
    document.getElementById('palette').onchange = ev => {
      state.palette = ev.target.value; writeState(); paint();
    };
    document.getElementById('zoom').onchange = ev => {
      state.zoom = parseInt(ev.target.value, 10) || 4;
      writeState(); paint();
    };
    for (const key of ['masks', 'onlyMask', 'geo', 'grid', 'plan']) {
      document.getElementById(key).onchange = ev => {
        state[key] = ev.target.checked; writeState(); paint();
      };
    }
    document.getElementById('copy').onclick = () => {
      navigator.clipboard.writeText(location.href);
    };
    document.getElementById('png').onclick = () => exportPng(false);
    document.getElementById('idx').onclick = () => exportPng(true);
    document.getElementById('json').onclick = exportJson;
  }

  function main() {
    readState();
    bind();
    paint();
    if (qs().get('selftest') === '1') {
      selftest();
    } else {
      document.getElementById('selftest').textContent =
        'Selbsttest: ?selftest=1 anhängen.';
    }
  }

  main();
})();

