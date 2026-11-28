/* Housekit core: index buffers, bands, ramps, LUT, PRNG, hashes, selftest. */
(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});

  const BAND_DEFS = [
    ['outline', 1, 7], ['wood', 8, 8], ['stone', 16, 8], ['metal', 24, 8],
    ['facade', 32, 8], ['roof', 40, 8], ['straw', 48, 8], ['glass', 56, 8],
    ['foliage', 64, 8], ['earth', 72, 8], ['cloth', 80, 8], ['shadow', 88, 8],
    ['beam', 96, 8]
  ];
  const BANDS = {};
  const BAND_LIST = [];
  for (const [id, start, count] of BAND_DEFS) {
    BANDS[id] = { id, start, count, end: start + count - 1 };
    BAND_LIST.push(BANDS[id]);
  }
  HK.BANDS = BANDS;
  HK.BAND_LIST = BAND_LIST;
  HK.BAND_NAMES = {
    outline: 'Kontur', wood: 'Holz', stone: 'Stein', metal: 'Metall',
    facade: 'Putz', roof: 'Dachziegel', straw: 'Stroh', glass: 'Glas',
    foliage: 'Laub', earth: 'Erde', cloth: 'Tuch', shadow: 'Schatten', beam: 'Balken'
  };
  HK.FACTORS8 = [0.45, 0.60, 0.75, 0.88, 1.00, 1.10, 1.20, 1.32];
  HK.FACTORS7 = [0.55, 0.70, 0.85, 1.00, 1.12, 1.24, 1.36];

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  HK.clamp = clamp;

  function hexToRgb(hex) {
    const s = String(hex).replace('#', '').trim();
    const n = parseInt(s.length === 3 ? s.replace(/./g, '$&$&') : s, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(c) {
    return '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }
  HK.hexToRgb = hexToRgb;
  HK.rgbToHex = rgbToHex;

  function ramp(base, count) {
    const rgb = hexToRgb(base);
    const fs = count === 7 ? HK.FACTORS7 : HK.FACTORS8;
    const out = [];
    for (let i = 0; i < (count || 8); i++) {
      const f = fs[i] == null ? 1 : fs[i];
      out.push(rgbToHex(rgb.map(v => clamp(v * f, 0, 255))));
    }
    return out;
  }
  HK.ramp = ramp;

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i) & 255;
      h = Math.imul(h, 16777619);
      h ^= (str.charCodeAt(i) >> 8) & 255;
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function hashBytes(bytes) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  HK.hashString = hashString;
  HK.hashBytes = hashBytes;

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  HK.mulberry32 = mulberry32;
  HK.rngFor = function (seed, key) {
    return mulberry32(hashString(String(seed) + '|' + String(key)));
  };

  class IB {
    constructor(w, h) {
      this.w = w | 0;
      this.h = h | 0;
      this.data = new Uint8Array(this.w * this.h);
    }
    get(x, y) {
      x |= 0; y |= 0;
      return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? 0 : this.data[y * this.w + x];
    }
    set(x, y, v) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      this.data[y * this.w + x] = v & 255;
    }
    rect(x, y, w, h, v) {
      x |= 0; y |= 0; w |= 0; h |= 0;
      for (let yy = y; yy < y + h; yy++) {
        if (yy < 0 || yy >= this.h) continue;
        const row = yy * this.w;
        for (let xx = x; xx < x + w; xx++) {
          if (xx < 0 || xx >= this.w) continue;
          this.data[row + xx] = v & 255;
        }
      }
    }
    hline(x0, x1, y, v) {
      if (x1 < x0) { const t = x0; x0 = x1; x1 = t; }
      this.rect(x0, y, x1 - x0 + 1, 1, v);
    }
    vline(x, y0, y1, v) {
      if (y1 < y0) { const t = y0; y0 = y1; y1 = t; }
      this.rect(x, y0, 1, y1 - y0 + 1, v);
    }
    line(x0, y0, x1, y1, v, t) {
      t = t || 1;
      x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
      const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
      const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
      let err = dx + dy, guard = 0;
      const lo = Math.floor(t / 2);
      while (guard++ < 4096) {
        for (let oy = -lo; oy < t - lo; oy++) {
          for (let ox = -lo; ox < t - lo; ox++) this.set(x0 + ox, y0 + oy, v);
        }
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    }
    blit(src, dx, dy) {
      dx = dx || 0; dy = dy || 0;
      for (let y = 0; y < src.h; y++) {
        for (let x = 0; x < src.w; x++) {
          const v = src.data[y * src.w + x];
          if (v) this.set(x + dx, y + dy, v);
        }
      }
    }
    count() {
      let n = 0;
      for (let i = 0; i < this.data.length; i++) if (this.data[i]) n++;
      return n;
    }
    maxValue() {
      let m = 0;
      for (let i = 0; i < this.data.length; i++) if (this.data[i] > m) m = this.data[i];
      return m;
    }
    bounds() {
      let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          if (this.data[y * this.w + x]) {
            if (x < x0) x0 = x;
            if (y < y0) y0 = y;
            if (x > x1) x1 = x;
            if (y > y1) y1 = y;
          }
        }
      }
      return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
    histogram() {
      const hist = new Uint32Array(256);
      for (let i = 0; i < this.data.length; i++) hist[this.data[i]]++;
      return hist;
    }
    toRGBA(lut) {
      const out = new Uint8ClampedArray(this.w * this.h * 4);
      for (let i = 0; i < this.data.length; i++) {
        const v = this.data[i];
        if (!v) continue;
        const p = v * 4, q = i * 4;
        out[q] = lut[p]; out[q + 1] = lut[p + 1];
        out[q + 2] = lut[p + 2]; out[q + 3] = lut[p + 3];
      }
      return out;
    }
    toIndexRGBA() {
      const out = new Uint8ClampedArray(this.w * this.h * 4);
      for (let i = 0; i < this.data.length; i++) {
        const v = this.data[i];
        if (!v) continue;
        const q = i * 4;
        out[q] = v; out[q + 1] = 0; out[q + 2] = 0; out[q + 3] = 255;
      }
      return out;
    }
  }
  HK.IB = IB;

  function stackAndOutline(layers) {
    if (!layers.length) return { buf: new IB(1, 1), outline: 0 };
    const out = new IB(layers[0].w, layers[0].h);
    for (const l of layers) out.blit(l, 0, 0);
    const snap = out.data.slice();
    let count = 0;
    for (let y = 0; y < out.h; y++) {
      for (let x = 0; x < out.w; x++) {
        const i = y * out.w + x;
        if (snap[i]) continue;
        const up = y > 0 && snap[i - out.w] > 0;
        const down = y < out.h - 1 && snap[i + out.w] > 0;
        const left = x > 0 && snap[i - 1] > 0;
        const right = x < out.w - 1 && snap[i + 1] > 0;
        if (!(up || down || left || right)) continue;
        const light = up || left, dark = down || right;
        out.data[i] = light && dark ? 3 : light ? 4 : 1;
        count++;
      }
    }
    return { buf: out, outline: count };
  }
  HK.stackAndOutline = stackAndOutline;

  function paletteBase(palette, bandId) {
    const key = bandId === 'beam' ? 'beams' : bandId;
    return palette[key] || palette.facade || '#808080';
  }
  HK.paletteBase = paletteBase;

  function buildLUT(palette, overrides) {
    const lut = new Uint8Array(256 * 4);
    for (const band of BAND_LIST) {
      const base = paletteBase(palette, band.id);
      const ov = overrides && overrides[band.id];
      const colors = ov && ov.length ? ov : ramp(base, band.count);
      for (let i = 0; i < band.count; i++) {
        const c = hexToRgb(colors[i] || base);
        const p = (band.start + i) * 4;
        lut[p] = c[0]; lut[p + 1] = c[1]; lut[p + 2] = c[2]; lut[p + 3] = 255;
      }
    }
    return lut;
  }
  HK.buildLUT = buildLUT;

  function countAlphaViolations(rgba) {
    let n = 0;
    for (let i = 3; i < rgba.length; i += 4) {
      const a = rgba[i];
      if (a !== 0 && a !== 255) n++;
    }
    return n;
  }
  HK.countAlphaViolations = countAlphaViolations;

  function bandsUsed(hist) {
    const used = [];
    for (const band of BAND_LIST) {
      let n = 0;
      for (let i = band.start; i <= band.end; i++) n += hist[i] || 0;
      if (n > 0) used.push({ id: band.id, count: n });
    }
    return used;
  }
  HK.bandsUsed = bandsUsed;

  function unionRect(a, b) {
    if (!a) return b ? { ...b } : null;
    if (!b) return { ...a };
    const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
    const x1 = Math.max(a.x + a.w, b.x + b.w);
    const y1 = Math.max(a.y + a.h, b.y + b.h);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  HK.unionRect = unionRect;
  function clipRect(r, w, h) {
    const x0 = clamp(r.x, 0, w), y0 = clamp(r.y, 0, h);
    const x1 = clamp(r.x + r.w, 0, w), y1 = clamp(r.y + r.h, 0, h);
    return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
  }
  HK.clipRect = clipRect;

  /* Self test: needs HK.compose, called once all scripts are loaded. */
  HK.runSelftest = function () {
    const lines = [];
    const summary = {
      checks: 0, passed: 0, failed: 0, renders: 0,
      hashes: {}, paletteHashes: [], bands: 0,
      screenBounds: null, doorTile: null
    };
    const failMsgs = [];
    function add(name, ok, info) {
      summary.checks++;
      if (ok) { summary.passed++; lines.push('PASS ' + name + (info ? ' :: ' + info : '')); }
      else {
        summary.failed++;
        failMsgs.push(name + (info ? ' :: ' + info : ''));
        lines.push('FAIL ' + name + (info ? ' :: ' + info : ''));
      }
    }
    function test(name, fn) {
      try {
        const r = fn();
        add(name, r !== false && !(r && r.ok === false), r && r.info ? r.info : '');
      } catch (e) {
        add(name, false, e && e.message ? e.message : String(e));
      }
    }
    const C = HK.compose;
    if (!C) { add('compose vorhanden', false, 'HK.compose fehlt'); }
    else {
      const base = { size: 'M', style: 'fachwerk', front: 2, roof: 'gable_h', storeys: 2, palette: 'p02', seed: 2 };

      test('1. vier Ansichten nicht leer, Indizes 0-103', () => {
        const dirs = ['south', 'east', 'west', 'north'];
        const infos = [];
        for (const view of dirs) {
          const comp = C.build({ ...base, view });
          summary.renders++;
          const n = comp.index.count();
          if (!n) throw new Error(view + ' leer');
          if (comp.index.maxValue() > 103) throw new Error(view + ' Index ' + comp.index.maxValue());
          infos.push(view + ':' + n + 'px/max' + comp.index.maxValue());
        }
        return { ok: true, info: infos.join(' ') };
      });

      test('2. Alpha in Index-Layern nur 0/255', () => {
        const comp = C.build(base);
        const lut = HK.buildLUT(HK.palettes.get(base.palette));
        let bad = 0;
        for (const layer of comp.layers) bad += HK.countAlphaViolations(layer.buf.toRGBA(lut));
        if (bad) throw new Error(bad + ' Alpha-Verstoesse');
        return { ok: true, info: 'layer=' + comp.layers.length + ' violations=0' };
      });

      test('3. door_tile im Footprint und auf Sued-Kante', () => {
        const infos = [];
        for (const size of ['S', 'M', 'L']) {
          for (const front of [1, 2, 3]) {
            const comp = C.build({ ...base, size, front, view: 'south' });
            const dt = comp.metrics.door_tile;
            const [dw, dd] = HK.SIZES[size];
            if (!(dt[0] >= 0 && dt[0] < dw && dt[1] === dd - 1)) {
              throw new Error(size + '/f' + front + ' door_tile=' + dt.join(','));
            }
            const dr = comp.features.doorRect;
            if (!dr || dr.y + dr.h !== comp.geo.wallBottom) throw new Error('Tuer nicht auf Wandkante');
            const left = comp.geo.footprint.x + dt[0] * 16;
            if (dr.x < left || dr.x + dr.w > left + 16) throw new Error('Tuer ausserhalb door_tile');
            summary.doorTile = dt;
            infos.push(size + '/f' + front + '=' + dt.join('/'));
          }
        }
        return { ok: true, info: infos.slice(0, 3).join(' ') + ' ...' };
      });

      test('4. Wandband H = 18*storeys, Dachflaeche = D', () => {
        const infos = [];
        for (const size of ['S', 'M', 'L']) {
          for (const storeys of [1, 2]) {
            const comp = C.build({ ...base, size, storeys });
            const [dw, dd] = HK.SIZES[size];
            if (comp.geo.wall.h !== 18 * storeys) throw new Error(size + '/s' + storeys + ' wall.h=' + comp.geo.wall.h);
            if (comp.metrics.wall_px !== 18 * storeys) throw new Error(size + '/s' + storeys + ' wall_px');
            if (comp.metrics.roof_px !== dd * 16) throw new Error(size + '/s' + storeys + ' roof_px');
            infos.push(size + '/s' + storeys + '=' + comp.metrics.wall_px + '/' + comp.metrics.roof_px);
          }
        }
        return { ok: true, info: infos.join(' ') };
      });

      test('5. screen_bounds umfasst alle Layer-Rects', () => {
        const comp = C.build(base);
        const b = comp.screenBounds, eps = 0;
        for (const r of comp.layerRects) {
          if (r.x < b.x - eps || r.y < b.y - eps ||
              r.x + r.w > b.x + b.w + eps || r.y + r.h > b.y + b.h + eps) {
            throw new Error(JSON.stringify(r) + ' nicht in ' + JSON.stringify(b));
          }
        }
        summary.screenBounds = b;
        return { ok: true, info: 'rects=' + comp.layerRects.length + ' ' + b.w + 'x' + b.h };
      });

      test('6. zwei Laeufe gleicher Seed -> gleicher Hash', () => {
        const a = C.build({ ...base, seed: 77 });
        const b = C.build({ ...base, seed: 77 });
        summary.renders += 2;
        if (a.indexHash !== b.indexHash) throw new Error('Index-Hash ungleich');
        const la = HK.buildLUT(HK.palettes.get(base.palette));
        const ha = HK.hashBytes(a.index.toRGBA(la));
        const hb = HK.hashBytes(b.index.toRGBA(la));
        if (ha !== hb) throw new Error('RGBA-Hash ungleich');
        function pngData(comp) {
          const c = document.createElement('canvas');
          c.width = comp.geo.iw; c.height = comp.geo.ih;
          c.getContext('2d').putImageData(new ImageData(comp.indexRGBA(), c.width, c.height), 0, 0);
          return c.toDataURL('image/png');
        }
        if (pngData(a) !== pngData(b)) throw new Error('PNG-Hash ungleich');
        summary.hashes.deterministic = a.indexHash;
        return { ok: true, info: a.indexHash + '/' + ha + '/png-gleich' };
      });

      test('7. 12 Paletten unterscheidbar', () => {
        const hashes = [];
        for (const p of HK.palettes.list()) {
          const comp = C.build({ ...base, palette: p.id });
          const lut = HK.buildLUT(p);
          hashes.push(HK.hashBytes(comp.index.toRGBA(lut)));
          summary.renders++;
        }
        summary.paletteHashes = hashes;
        const uniq = new Set(hashes);
        if (uniq.size !== 12) throw new Error('nur ' + uniq.size + ' unterschiedliche Hashes');
        return { ok: true, info: 'unique=' + uniq.size };
      });

      test('8. Histogramm >= 8 Baender (Fachwerk, 2 Geschosse)', () => {
        const comp = C.build({ ...base, style: 'fachwerk', storeys: 2, view: 'south', seed: 9 });
        const used = HK.bandsUsed(comp.histogram);
        summary.bands = used.length;
        if (used.length < 8) throw new Error('nur ' + used.length + ' Baender');
        return { ok: true, info: used.map(u => u.id).join(',') };
      });

      test('9. alle 4 Bauweisen x 4 Daecher x 3 Fronten rendern', () => {
        let n = 0;
        for (const style of ['wood', 'stone', 'mixed', 'fachwerk']) {
          for (const roof of ['gable_h', 'gable_v', 'hip', 'half_hip']) {
            for (const front of [1, 2, 3]) {
              const comp = C.build({ ...base, style, roof, front, seed: 11 });
              if (!comp.index.count()) throw new Error(style + '/' + roof + '/f' + front + ' leer');
              n++;
            }
          }
        }
        summary.renders += n;
        return { ok: true, info: n + ' Kombinationen' };
      });

      test('10. eave_y == footprint.bottom - H', () => {
        let n = 0;
        for (const size of ['S', 'M', 'L']) {
          for (const storeys of [1, 2]) {
            for (const roof of ['gable_h', 'gable_v', 'hip', 'half_hip']) {
              const comp = C.build({ ...base, size, storeys, roof });
              const g = comp.geo, f = g.footprint;
              if (g.eaveY !== f.y + f.h - g.H) throw new Error(size + '/' + storeys + '/' + roof);
              if (comp.metrics.eave_y !== g.eaveY) throw new Error('metric eave_y');
              n++;
            }
          }
        }
        return { ok: true, info: n + ' Kombinationen' };
      });

      test('11. ridge_y == fy - H, sort_y == fy + D', () => {
        for (const size of ['S', 'M', 'L']) {
          const comp = C.build({ ...base, size });
          const g = comp.geo, f = g.footprint;
          if (g.ridgeY !== f.y - g.H) throw new Error(size + ' ridgeY');
          if (comp.metrics.ridge_y !== f.y - g.H) throw new Error(size + ' metric ridge_y');
          if (g.sortY !== f.y + f.h) throw new Error(size + ' sortY');
          if (comp.metrics.sort_y !== f.y + f.h) throw new Error(size + ' metric sort_y');
        }
        return { ok: true, info: 'ridge=fy-H sort=fy+D' };
      });

      test('12. sprite_top == fy - H (Giebel: apexY == eaveY - W/2)', () => {
        const infos = [];
        for (const size of ['S', 'M', 'L']) {
          const gable = C.build({ ...base, size, roof: 'gable_h' }).geo;
          if (gable.spriteTop !== gable.footprint.y - gable.H) throw new Error(size + ' gable_h sprite_top');
          const hip = C.build({ ...base, size, roof: 'hip' }).geo;
          if (hip.spriteTop !== hip.footprint.y - hip.H) throw new Error(size + ' hip sprite_top');
          const gv = C.build({ ...base, size, roof: 'gable_v' }).geo;
          if (gv.apexY !== gv.eaveY - gv.W / 2) throw new Error(size + ' apexY');
          if (gv.spriteTop !== gv.apexY) throw new Error(size + ' gable_v sprite_top');
          infos.push(size + ':' + gv.apexY);
        }
        return { ok: true, info: infos.join(' ') };
      });

      test('13. occluded_rows == H/16 (ceil als Metrik)', () => {
        const infos = [];
        for (const storeys of [1, 2]) {
          const comp = C.build({ ...base, storeys });
          const H = 18 * storeys;
          if (comp.metrics.occluded_rows !== H / 16) throw new Error('occluded_rows ' + comp.metrics.occluded_rows);
          if (comp.metrics.occluded_rows_ceil !== Math.ceil(H / 16)) throw new Error('ceil');
          infos.push('s' + storeys + '=' + comp.metrics.occluded_rows + '/' + comp.metrics.occluded_rows_ceil);
        }
        return { ok: true, info: infos.join(' ') };
      });

      test('14. shadow_rect == footprint + 6/6, Alpha 56', () => {
        for (const size of ['S', 'M', 'L']) {
          const comp = C.build({ ...base, size });
          const f = comp.geo.footprint, r = comp.metrics.shadow_rect;
          const exp = { x: f.x + 6, y: f.y + 6, w: f.w, h: f.h };
          if (!r || r.x !== exp.x || r.y !== exp.y || r.w !== exp.w || r.h !== exp.h) {
            throw new Error(size + ' ' + JSON.stringify(r) + ' != ' + JSON.stringify(exp));
          }
          const data = comp.shadow;
          let bad = 0, n = 0;
          for (let i = 3; i < data.length; i += 4) {
            if (!data[i]) continue;
            n++;
            if (data[i] !== 56) bad++;
          }
          if (bad) throw new Error(size + ' Alpha != 56: ' + bad);
          if (n !== f.w * f.h) throw new Error(size + ' shadow px ' + n);
        }
        return { ok: true, info: 'rect=W x D, alpha=56' };
      });

      test('15. Dachflaeche height == D (gable_h/hip/half_hip)', () => {
        const infos = [];
        for (const size of ['S', 'M', 'L']) {
          for (const roof of ['gable_h', 'hip', 'half_hip']) {
            const comp = C.build({ ...base, size, roof });
            const p = comp.metrics.roof_plane;
            const [dw, dd] = HK.SIZES[size];
            if (p.h !== dd * 16) throw new Error(size + '/' + roof + ' h=' + p.h);
            if (p.w !== dw * 16 + 4) throw new Error(size + '/' + roof + ' w=' + p.w);
            infos.push(size + '/' + roof);
          }
        }
        return { ok: true, info: infos.length + ' Formen' };
      });

      test('16. Dachanteil gable_h 2 Geschosse 0.60..0.80', () => {
        const infos = [];
        for (const size of ['S', 'M', 'L']) {
          const comp = C.build({ ...base, size, roof: 'gable_h', storeys: 2 });
          const roofBuf = comp.layers.find(l => l.id === 'roof').buf;
          const wallBuf = comp.layers.find(l => l.id === 'wall').buf;
          const share = roofBuf.count() / (roofBuf.count() + wallBuf.count());
          if (share < 0.60 || share > 0.80) throw new Error(size + ' share=' + share.toFixed(3));
          summary.renders++;
          infos.push(size + '=' + share.toFixed(3));
        }
        return { ok: true, info: infos.join(' ') };
      });

      test('17. Giebelhaus Spitze bei eaveY - W/2', () => {
        for (const size of ['S', 'M', 'L']) {
          const comp = C.build({ ...base, size, roof: 'gable_v' });
          const g = comp.geo;
          if (g.apexY !== g.eaveY - g.W / 2) throw new Error(size + ' apex');
          const roofBuf = comp.layers.find(l => l.id === 'roof').buf;
          const cx = Math.round(g.footprint.x + g.W / 2);
          let found = false;
          for (let dx = -1; dx <= 1 && !found; dx++) {
            if (roofBuf.get(cx + dx, g.apexY)) found = true;
          }
          if (!found) throw new Error(size + ' kein Pixel an der Spitze');
        }
        return { ok: true, info: 'S/M/L Spitze belegt' };
      });

      test('18. vier Dachformen erzeugen unterschiedliche Hashes', () => {
        const hashes = {};
        for (const roof of ['gable_h', 'gable_v', 'hip', 'half_hip']) {
          const comp = C.build({ ...base, roof, seed: 21 });
          hashes[roof] = comp.indexHash;
          summary.renders++;
        }
        const uniq = new Set(Object.values(hashes));
        if (uniq.size !== 4) throw new Error(JSON.stringify(hashes));
        return { ok: true, info: Object.keys(hashes).map(k => k + ':' + hashes[k]).join(' ') };
      });

      test('19. Canvas/Footprint-Formel, footprint_tiles, overhang', () => {
        for (const size of ['S', 'M', 'L']) {
          for (const roof of ['gable_h', 'gable_v']) {
            const comp = C.build({ ...base, size, roof });
            const g = comp.geo, f = g.footprint;
            const [dw, dd] = HK.SIZES[size];
            const topExtra = roof === 'gable_v' ? g.H + Math.max(0, g.W / 2 - g.D) : g.H;
            if (g.iw !== g.W + 8) throw new Error(size + ' iw');
            if (g.ih !== g.D + topExtra + 8) throw new Error(size + ' ih');
            if (f.x !== 4 || f.y !== 4 + topExtra || f.w !== dw * 16 || f.h !== dd * 16) throw new Error(size + ' footprint');
            const m = comp.metrics;
            if (m.footprint_tiles[0] !== dw || m.footprint_tiles[1] !== dd) throw new Error(size + ' tiles');
            if (m.overhang !== 2) throw new Error('overhang');
          }
        }
        return { ok: true, info: 'iw=W+8 ih=D+topExtra+8 overhang=2' };
      });

      test('20. Schornstein sitzt auf der Dachflaeche', () => {
        const infos = [];
        for (const roof of ['gable_h', 'hip', 'half_hip']) {
          let comp = null;
          for (let seed = 1; seed <= 20 && !comp; seed++) {
            const c = C.build({ ...base, roof, seed });
            if (c.metrics.chimney) comp = c;
          }
          if (!comp) throw new Error(roof + ' kein Schornstein in 20 Seeds');
          const ch = comp.metrics.chimney;
          if (ch.baseY < comp.geo.ridgeY || ch.baseY > comp.geo.eaveY) {
            throw new Error(roof + ' baseY ' + ch.baseY + ' ausserhalb Dachband');
          }
          infos.push(roof + ':' + ch.baseY);
        }
        let gv = null;
        for (let seed = 1; seed <= 20 && !gv; seed++) {
          const c = C.build({ ...base, roof: 'gable_v', seed });
          if (c.metrics.chimney) gv = c;
        }
        if (!gv) throw new Error('gable_v kein Schornstein');
        if (gv.metrics.chimney.baseY < gv.geo.apexY || gv.metrics.chimney.baseY > gv.geo.eaveY) {
          throw new Error('gable_v baseY');
        }
        return { ok: true, info: infos.join(' ') + ' gable_v:' + gv.metrics.chimney.baseY };
      });

      test('21. alle Layer-Pixel innerhalb ihrer Layer-Rects', () => {
        let n = 0;
        for (const size of ['S', 'M', 'L']) {
          for (const storeys of [1, 2]) {
            for (const roof of ['gable_h', 'gable_v', 'hip', 'half_hip']) {
              for (const style of ['wood', 'stone', 'mixed', 'fachwerk']) {
                const comp = C.build({ ...base, size, storeys, roof, style, view: 'south', front: 2, seed: 3 });
                for (const l of comp.layers) {
                  const bb = l.buf.bounds();
                  if (!bb) continue;
                  const r = l.rect;
                  if (bb.x < r.x || bb.y < r.y || bb.x + bb.w > r.x + r.w || bb.y + bb.h > r.y + r.h) {
                    throw new Error(size + '/' + storeys + '/' + roof + '/' + style + '/' + l.id +
                      ' ' + JSON.stringify(bb) + ' ausserhalb ' + JSON.stringify(r));
                  }
                }
                n++;
                summary.renders++;
              }
            }
          }
        }
        return { ok: true, info: n + ' Kombinationen' };
      });
    }

    lines.push('SUMMARY ' + JSON.stringify(summary));
    if (summary.failed) lines.push('SELFTEST_FAILED ' + failMsgs.join(' | '));
    else lines.push('SELFTEST_OK');
    const text = lines.join('\n');
    const pre = document.getElementById('selftest');
    if (pre) pre.textContent = text;
    HK.selftestText = text;
    HK.selftestSummary = summary;
    return text;
  };
})();


