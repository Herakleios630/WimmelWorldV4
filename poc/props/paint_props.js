(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const SHOT = q.get('shot') || '';
  const qbw = parseInt(q.get('bw'), 10);
  const qbl = parseInt(q.get('bl'), 10);
  const qzoom = parseInt(q.get('zoom'), 10);
  const zoomDefault = SHOT === 'towers_slits_zoom' ? 3 : (qzoom || 1);
  const state = {
    palette: q.get('palette') || 'p01',
    snow: q.get('snow') === '1',
    selftest: q.get('selftest') === '1',
    zoom: Math.max(1, Math.min(3, zoomDefault)),
    bw: [2, 4, 6].indexOf(qbw) >= 0 ? qbw : 4,
    bl: [4, 8, 12, 16].indexOf(qbl) >= 0 ? qbl : 8,
    time: q.has('time')
      ? Math.max(0, Math.min(24, parseFloat(q.get('time')) || 0)) : 12,
    doy: Math.max(1, Math.min(365,
      parseInt(q.get('doy'), 10) || 172)),
    masks: q.get('masks') === '1',
    normalView: q.get('normalView') === '1'
  };
  const D = window.HK_PROP_ISO;
  const B = HK.BANDS;
  const C = {
    outline: B.outline.start, wood: B.wood.start, stone: B.stone.start,
    metal: B.metal.start, facade: B.facade.start, foliage: B.foliage.start,
    cloth: B.cloth.start, straw: B.straw.start, water: B.glass.start,
    roof: B.roof.start, slit: B.shadow.start, earth: B.earth.start,
    shadow: B.shadow.start
  };
  const MASK = {
    1: [138, 90, 52], 2: [79, 122, 58], 3: [143, 139, 128],
    5: [214, 208, 190], 6: [47, 90, 52], 7: [127, 174, 74],
    8: [224, 212, 172], 9: [184, 69, 47], 10: [201, 162, 39],
    11: [143, 182, 204], 12: [106, 111, 120], 13: [24, 24, 32],
    14: [224, 90, 74], 15: [232, 194, 74], 16: [255, 122, 60],
    17: [138, 107, 69]
  };
  const TREE_GROUPS = [
    { label: 'Eiche', assets: ['tree_oak', 'tree_oak_b', 'tree_oak_c'] },
    { label: 'Buche', assets: ['tree_beech', 'tree_beech_b', 'tree_beech_c'] },
    { label: 'Birke', assets: ['tree_birch', 'tree_birch_b', 'tree_birch_c'] },
    { label: 'Fichte', assets: ['tree_spruce', 'tree_spruce_b', 'tree_spruce_c'] },
    { label: 'Tanne', assets: ['tree_fir', 'tree_fir_b', 'tree_fir_c'] }
  ];
  const TREES = TREE_GROUPS.reduce((a, g) => a.concat(g.assets), []);
  const CONIFERS = ['tree_spruce', 'tree_spruce_b', 'tree_spruce_c',
    'tree_fir', 'tree_fir_b', 'tree_fir_c'];
  const FENCE = ['fence', 'fence_end', 'fence_corner', 'fence_gate'];
  const LOW_WALLS = ['wall', 'wall_end', 'wall_corner', 'wall_t'];
  const CITY_WALLS = ['city_wall', 'city_wall_end', 'city_wall_corner',
    'city_wall_t'];
  const MODULES = FENCE.concat(LOW_WALLS, CITY_WALLS, ['gate']);
  const SCATTER = ['barrel', 'crate', 'sack', 'cart', 'wagon', 'well',
    'statue', 'trough', 'woodpile', 'ladder', 'bench', 'haystack'];
  const BRIDGES = ['bridge_deck', 'bridge_rail', 'bridge_rail2',
    'bridge_abutment', 'bridge_pier'];
  const TOWERS = ['tower_wall', 'tower_wall_roof', 'tower_gate',
    'tower_gate_roof'];
  const MARKET = ['market_stall_1x2', 'market_stall_2x2', 'market_table',
    'market_scale', 'market_basket', 'display_veg', 'display_fish',
    'display_bread', 'market_cross'];
  const FLAGS = ['flag_wall', 'flag_gate', 'flag_house', 'sign_hanging'];
  const FORT = ['portcullis', 'wall_stairs'];
  const STREET = ['brazier', 'lantern', 'wall_torch', 'puddle',
    'straw_patch', 'dung_patch', 'clothesline', 'flower_box'];
  const FIELD = ['sheaf', 'scarecrow', 'plough', 'harrow', 'haystack_b',
    'grain_basket', 'scythe', 'beehive'];
  const props = TREES.concat(MODULES, SCATTER, BRIDGES, TOWERS, MARKET,
    FLAGS, FORT, STREET, FIELD);
  const DETAIL_BUILT = {};
  for (const n of props) DETAIL_BUILT[n] = 1;
  for (const n of TREES) delete DETAIL_BUILT[n];
  const NAMES = {
    tree_oak: 'Eiche A', tree_oak_b: 'Eiche B', tree_oak_c: 'Eiche C',
    tree_beech: 'Buche A', tree_beech_b: 'Buche B', tree_beech_c: 'Buche C',
    tree_birch: 'Birke A', tree_birch_b: 'Birke B', tree_birch_c: 'Birke C',
    tree_spruce: 'Fichte A', tree_spruce_b: 'Fichte B',
    tree_spruce_c: 'Fichte C',
    tree_fir: 'Tanne A', tree_fir_b: 'Tanne B', tree_fir_c: 'Tanne C',
    fence: 'Zaun', fence_end: 'Zaun-Ende', fence_corner: 'Zaun-Ecke',
    fence_gate: 'Zaun-Tor', wall: 'Niedrige Mauer',
    wall_end: 'Niedrige Mauer-Ende', wall_corner: 'Niedrige Mauer-Ecke',
    wall_t: 'Niedrige Mauer-T', city_wall: 'Stadtmauer',
    city_wall_end: 'Stadtmauer-Ende',
    city_wall_corner: 'Stadtmauer-Ecke', city_wall_t: 'Stadtmauer-T',
    gate: 'Stadttor', barrel: 'Fass', crate: 'Kiste', sack: 'Sack',
    cart: 'Handkarre', wagon: 'Wagen', well: 'Brunnen',
    statue: 'Statue', trough: 'Trog', woodpile: 'Holzhaufen',
    ladder: 'Leiter', bench: 'Bank', haystack: 'Heuhaufen',
    bridge_deck: 'Brücke Deck', bridge_rail: 'Brücke Geländer',
    bridge_rail2: 'Brücke Geländer 2', bridge_abutment: 'Widerlager',
    bridge_pier: 'Brückenpfeiler', tower_wall: 'Wandturm',
    tower_wall_roof: 'Wandturm mit Dach', tower_gate: 'Tor-/Flankenturm',
    tower_gate_roof: 'Tor-/Flankenturm mit Dach',
    market_stall_1x2: 'Marktstand 1×2', market_stall_2x2: 'Marktstand 2×2',
    market_table: 'Markttisch', market_scale: 'Marktwaage',
    market_basket: 'Marktkorb', display_veg: 'Gemüseauslage',
    display_fish: 'Fischauslage', display_bread: 'Brotauslage',
    market_cross: 'Marktkreuz', flag_wall: 'Fahne Mauer',
    flag_gate: 'Banner Tor', flag_house: 'Banner Haus',
    sign_hanging: 'Hängeschild', portcullis: 'Portcullis',
    wall_stairs: 'Maueraufgang', brazier: 'Kohlebecken',
    lantern: 'Laterne', wall_torch: 'Wandfackel', puddle: 'Pfütze',
    straw_patch: 'Stroh', dung_patch: 'Dung', clothesline: 'Wäscheleine',
    flower_box: 'Blumenkasten', sheaf: 'Getreidegarbe',
    scarecrow: 'Vogelscheuche', plough: 'Pflug', harrow: 'Egge',
    haystack_b: 'Heuhaufen B', grain_basket: 'Kornkorb',
    scythe: 'Sense', beehive: 'Bienenkorb' };
  const SOCKET_PROPS = FENCE.concat(LOW_WALLS, CITY_WALLS, ['gate'],
    BRIDGES, TOWERS, ['flag_wall', 'flag_gate', 'flag_house',
      'portcullis']);
  const SOCKET_COUNTS = { fence: 2, fence_end: 1, fence_corner: 2,
    fence_gate: 2, wall: 2, wall_end: 1, wall_corner: 2, wall_t: 3,
    city_wall: 2, city_wall_end: 1, city_wall_corner: 2, city_wall_t: 3,
    gate: 2, bridge_deck: 4, bridge_rail: 4, bridge_rail2: 4,
    bridge_abutment: 2, bridge_pier: 1, tower_wall: 4,
    tower_wall_roof: 4, tower_gate: 4, tower_gate_roof: 4,
    flag_wall: 1, flag_gate: 1, flag_house: 1, portcullis: 2 };
  const EXPECT_DISTINCT = { fence: 2, fence_gate: 2, wall: 2,
    fence_end: 4, fence_corner: 4, wall_end: 4, wall_corner: 4, wall_t: 4,
    city_wall: 4, city_wall_end: 4, city_wall_corner: 4, city_wall_t: 4,
    gate: 4, barrel: 1, crate: 1, sack: 2, cart: 4, wagon: 4, well: 2,
    statue: 1, trough: 2, woodpile: 2, ladder: 2, bench: 4, haystack: 1,
    bridge_deck: 2, bridge_rail: 4, bridge_rail2: 2,
    bridge_abutment: 2, bridge_pier: 1, tower_wall: 4,
    tower_wall_roof: 4, tower_gate: 4, tower_gate_roof: 4,
    market_stall_1x2: 4, market_stall_2x2: 4, market_table: 2,
    market_scale: 2, market_basket: 2, display_veg: 4, display_fish: 4,
    display_bread: 2, market_cross: 2, flag_wall: 4, flag_gate: 4,
    flag_house: 4, sign_hanging: 4, portcullis: 2, wall_stairs: 4,
    brazier: 4, lantern: 4, wall_torch: 4, puddle: 4, straw_patch: 4,
    dung_patch: 4, clothesline: 4, flower_box: 4,
    sheaf: 4, scarecrow: 4, plough: 4, harrow: 4, haystack_b: 2,
    grain_basket: 4, scythe: 4, beehive: 4 };
  for (const name of TREES) EXPECT_DISTINCT[name] = 4;
  const ORIG_CONIFER_SIZE = {
    tree_spruce: [[72, 86], [72, 85], [72, 85], [72, 86]],
    tree_spruce_b: [[63, 85], [63, 84], [63, 84], [63, 84]],
    tree_spruce_c: [[60, 87], [60, 87], [60, 87], [60, 85]],
    tree_fir: [[90, 86], [90, 85], [90, 86], [90, 85]],
    tree_fir_b: [[83, 85], [83, 85], [83, 86], [83, 86]],
    tree_fir_c: [[86, 91], [86, 92], [86, 91], [86, 91]]
  };
  const viewCache = {};
  const paintCache = {};
  const lutCache = {};
  const slots = [];
  let slotObserver = null;
  let tickQueued = false;
  let lastTick = 0;

  function ensureObserver() {
    if (slotObserver) return slotObserver;
    slotObserver = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const slot = e.target.__slot;
        if (!slot) continue;
        slot.visible = e.isIntersecting;
        if (slot.visible && slot.dirty) scheduleTick();
      }
    }, { rootMargin: '200px' });
    return slotObserver;
  }

  function addSlot(view, draw) {
    const slot = { view: view, draw: draw, dirty: true, visible: false };
    view.__slot = slot;
    slots.push(slot);
    ensureObserver().observe(view);
    return slot;
  }

  function resetSlots() {
    if (slotObserver) slotObserver.disconnect();
    slotObserver = null;
    slots.length = 0;
  }

  function measureVisible() {
    const vh = window.innerHeight || 800;
    for (const slot of slots) {
      const r = slot.view.getBoundingClientRect();
      slot.visible = r.width > 0 && r.bottom >= -200 && r.top <= vh + 200;
    }
  }

  function renderVisible() {
    for (const slot of slots) {
      if (!slot.visible || !slot.dirty) continue;
      slot.draw(slot.view);
      slot.dirty = false;
    }
  }

  function scheduleTick() {
    if (tickQueued) return;
    tickQueued = true;
    const wait = Math.max(0, 40 - (performance.now() - lastTick));
    setTimeout(() => {
      tickQueued = false;
      lastTick = performance.now();
      renderVisible();
    }, wait);
  }

  function markDirty() {
    for (const slot of slots) slot.dirty = true;
    scheduleTick();
  }

  function bucketTime() {
    return Math.round(state.time * 4) / 4;
  }

  function litKey() {
    return state.palette + '|' + bucketTime() + '|' + state.doy;
  }

  function viewKey() {
    if (state.normalView) return 'normal';
    if (state.masks) return 'mask';
    return 'lit|' + litKey();
  }

  function dynamicCanvas(build) {
    const view = document.createElement('canvas');
    const draw = (target) => {
      const src = build();
      if (target.width !== src.width) target.width = src.width;
      if (target.height !== src.height) target.height = src.height;
      const ctx = target.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(src, 0, 0);
    };
    addSlot(view, draw);
    return view;
  }

  function hash2(x, y) {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function view(name, rot) {
    const key = name + ':' + rot;
    if (viewCache[key]) return viewCache[key];
    const b64 = D.views[name][String(rot)];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    viewCache[key] = arr;
    return arr;
  }

  function pointInPoly(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function polyHasPoint(polys, x, y, tol) {
    for (const id in polys) {
      for (const poly of polys[id]) {
        for (const v of poly) {
          if (Math.abs(v[0] - x) <= tol && Math.abs(v[1] - y) <= tol) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function topNeedleMaxNz(meta) {
    const dep = meta.faces_depth && meta.faces_depth['6'];
    const nrm = meta.faces_normal && meta.faces_normal['6'];
    if (!dep || !nrm || !dep.length) return 1;
    let maxD = -Infinity;
    for (const d of dep) if (d > maxD) maxD = d;
    let mx = -1;
    for (let i = 0; i < dep.length; i++) {
      if (dep[i] >= maxD - 0.5 && nrm[i] && nrm[i][2] > mx) mx = nrm[i][2];
    }
    return mx;
  }

  function socketOk(name, s) {
    if (name === 'gate') {
      const ax = Math.abs(Math.abs(s[0]) - 1.5) < 0.001;
      const ay = Math.abs(Math.abs(s[1]) - 1.5) < 0.001;
      const other = ax ? Math.abs(s[1]) : Math.abs(s[0]);
      return (ax || ay) && other < 0.001;
    }
    if (name === 'bridge_pier') {
      return Math.abs(s[0]) < 0.001 && Math.abs(s[1]) < 0.001;
    }
    if (name.indexOf('tower_') === 0) {
      const r = name.indexOf('tower_gate') === 0 ? 1.5 : 1.0;
      const ax = Math.abs(Math.abs(s[0]) - r) < 0.001;
      const ay = Math.abs(Math.abs(s[1]) - r) < 0.001;
      const other = ax ? Math.abs(s[1]) : Math.abs(s[0]);
      return (ax || ay) && other < 0.001;
    }
    if (name.indexOf('bridge_') === 0) {
      const ax = Math.abs(Math.abs(s[0]) - 1.0) < 0.001;
      const ay = Math.abs(Math.abs(s[1]) - 1.0) < 0.001;
      return (ax && Math.abs(s[1]) < 0.001) ||
        (ay && Math.abs(s[0]) < 0.001);
    }
    if (name === 'portcullis') {
      const ax = Math.abs(Math.abs(s[0]) - 1.0) < 0.001 &&
        Math.abs(s[1]) < 0.001;
      const ay = Math.abs(Math.abs(s[1]) - 1.0) < 0.001 &&
        Math.abs(s[0]) < 0.001;
      return ax || ay;
    }
    if (name.indexOf('flag_') === 0) {
      const ax = Math.abs(Math.abs(s[0]) - 0.5) < 0.001 &&
        Math.abs(s[1]) < 0.001;
      const ay = Math.abs(Math.abs(s[1]) - 0.5) < 0.001 &&
        Math.abs(s[0]) < 0.001;
      return ax || ay;
    }
    return Math.abs(Math.abs(s[0]) - 0.5) <= 0.001 ||
      Math.abs(Math.abs(s[1]) - 0.5) <= 0.001;
  }

  function badSocketGeom(name, comp) {
    const meta = comp.meta;
    const socks = meta.sockets || [];
    const verts = meta.socket_vertices_px || [];
    if (name === 'bridge_pier') {
      const sp = meta.socket_points || [];
      return sp.length === 1 &&
        Math.abs(sp[0][2] - 0.55) < 0.001 ? 0 : 1;
    }
    if (!socks.length) return SOCKET_PROPS.indexOf(name) >= 0 ? 1 : 0;
    if (socks.length !== SOCKET_COUNTS[name]) return 1;
    for (const s of socks) {
      if (!socketOk(name, s)) return 1;
    }
    if (!verts.length) return 1;
    let missing = 0;
    for (const p of verts) {
      if (!polyHasPoint(meta.faces_px, p[0], p[1], 0.02)) missing++;
    }
    return missing;
  }

  function pickPoly(polys, depths, id, x, y) {
    const list = polys[String(id)];
    if (!list) return null;
    const dl = (depths || {})[String(id)] || [];
    let best = null, bestD = -Infinity;
    for (let i = 0; i < list.length; i++) {
      if (!pointInPoly(list[i], x, y)) continue;
      const d = dl[i] == null ? 0 : dl[i];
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
  }

  function quadUV(poly, x, y) {
    const A = poly[0], B = poly[1], D = poly[3] || poly[2];
    const ax = B[0] - A[0], ay = B[1] - A[1];
    const bx = D[0] - A[0], by = D[1] - A[1];
    const det = ax * by - ay * bx;
    if (!det) return null;
    const dx = x - A[0], dy = y - A[1];
    const u = (dx * by - dy * bx) / det;
    const v = (dy * ax - dx * ay) / det;
    return { u: Math.min(1, Math.max(0, u)),
      v: Math.min(1, Math.max(0, v)),
      w: Math.hypot(ax, ay), h: Math.hypot(bx, by) };
  }
  function baseFor(id, x, y, n) {
    const h = hash2(x, y);
    if (id === 1) return C.wood + 1 + Math.floor(h * 4);
    if (id === 2) return C.foliage + 1 + Math.floor(h * 5);
    if (id === 3) return C.stone + 1 + Math.floor(h * 4);
    if (id === 8) return C.stone + 4 + Math.floor(h * 3);
    if (id === 14) return C.cloth + 2 + Math.floor(h * 3);
    if (id === 15) return C.foliage + 2 + Math.floor(h * 3);
    if (id === 16) return C.straw + 4 + Math.floor(h * 3);
    if (id === 17) return C.earth + 1 + Math.floor(h * 3);
    return C.metal + 2;
  }

  function clampBand(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function woodIndex(u, v, w, h, ndl, tree) {
    const vertical = h > w * 1.15;
    let lvl;
    if (tree) {
      const col = Math.floor(u * 1.2);
      const row = Math.floor(v / 3);
      const n = hash2(col + 3, row + 7);
      lvl = n < 0.22 ? 0 : (n > 0.86 ? 5 : 2 + Math.floor(hash2(col, row) * 3));
      if (Math.floor(u * 1.5) % 3 === 0) lvl = 1;
    } else if (vertical) {
      const plank = Math.floor(u / 3);
      const n = hash2(plank, Math.floor(v / 4));
      lvl = n < 0.18 ? 0 : (n > 0.84 ? 6 : 2 + Math.floor(n * 3));
      if (u % 3 < 1) lvl = 0;
      if ((Math.floor(v / 5) + plank) % 5 === 0) lvl = 4;
    } else {
      const band = Math.floor(v / 2);
      const n = hash2(Math.floor(u / 3), band + 11);
      lvl = n < 0.18 ? 0 : (n > 0.84 ? 6 : 2 + Math.floor(n * 3));
      if (v % 4 < 1) lvl = 0;
      if ((Math.floor(u / 4) + band) % 5 === 0) lvl = 4;
    }
    if (ndl > 0.82) lvl++; else if (ndl < 0.35) lvl--;
    return clampBand(C.wood + 1 + lvl, C.wood, C.wood + 7);
  }

  function stoneEdge(lvl, v, lh) {
    if (lh > 4) {
      if (v > lh - 1.5) return 6;
      if (v < 1) return 2;
    }
    return lvl;
  }

  function ashlarIndex(u, v, ndl, lh, seed, base) {
    const ch = 4;
    const widths = [8, 10, 12, 14];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(seed + 13, row + 3) * 4)];
    const off = Math.floor(hash2(seed + 17, row + 7) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 0 :
      base + Math.floor(hash2(col + seed * 31, row + 19) * 3);
    if (!mortar && ndl > 0.85) lvl++;
    else if (!mortar && ndl < 0.25) lvl--;
    lvl = stoneEdge(lvl, v, lh);
    return clampBand(C.stone + lvl, C.stone, C.stone + 7);
  }

  function rubbleIndex(u, v, ndl, lh) {
    const ch = 3;
    const widths = [4, 5, 6, 7, 8];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(53, row + 5) * 5)];
    const off = Math.floor(hash2(59, row + 11) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 1 :
      3 + Math.floor(hash2(col + 7, row + 23) * 3);
    if (!mortar && ndl > 0.85) lvl++;
    else if (!mortar && ndl < 0.25) lvl--;
    lvl = stoneEdge(lvl, v, lh);
    return clampBand(C.stone + lvl, C.stone, C.stone + 7);
  }

  function smallStoneIndex(u, v, ndl, lh) {
    const ch = 3, sw = 4;
    const row = Math.floor(v / ch);
    const xs = u + (row % 2) * 2;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl = mortar ? 1 :
      3 + Math.floor(hash2(col + 37, row + 41) * 3);
    if (!mortar && ndl > 0.85) lvl++;
    lvl = stoneEdge(lvl, v, lh);
    return clampBand(C.stone + lvl, C.stone, C.stone + 7);
  }

  function pillarStoneIndex(u, v, ndl, lh) {
    const ch = 5;
    const row = Math.floor(v / ch);
    let lvl = 3 + Math.floor(hash2(row + 47, 5) * 2);
    if (v - row * ch < 1) lvl = 1;
    if (ndl > 0.85) lvl++;
    lvl = stoneEdge(lvl, v, lh);
    return clampBand(C.stone + lvl, C.stone, C.stone + 7);
  }

  function slabIndex(u, v, ndl, lighter) {
    const ch = 5;
    const widths = [10, 12, 14, 16];
    const row = Math.floor(v / ch);
    const sw = widths[Math.floor(hash2(67, row + 3) * 4)];
    const off = Math.floor(hash2(71, row + 9) * sw);
    const xs = u + off;
    const col = Math.floor(xs / sw);
    const mortar = (v - row * ch < 1) || (xs - col * sw < 1);
    let lvl;
    if (mortar) lvl = lighter ? 3 : 2;
    else lvl = (lighter ? 5 : 4) +
      Math.floor(hash2(col + 13, row + 29) * 2);
    if (ndl > 0.9) lvl++;
    return clampBand(C.stone + lvl, C.stone + (lighter ? 2 : 1),
      C.stone + 7);
  }

  function walkIndex(u, v, ndl) {
    return slabIndex(u, v, ndl, true);
  }

  function clothIndex(u, v, ndl) {
    const fold = Math.floor(u / 3);
    const band = Math.floor(v / 4);
    let lvl = 2 + Math.floor(hash2(fold + 5, band + 7) * 3);
    if (Math.floor(u / 2) % 5 === 0) lvl = 1;
    if (ndl > 0.8) lvl++;
    return clampBand(C.cloth + lvl, C.cloth, C.cloth + 7);
  }

  function strawIndex(u, v, ndl) {
    const row = Math.floor(v / 2);
    const seg = Math.floor(u / 4);
    let lvl = 2 + Math.floor(hash2(seg + 11, row + 3) * 4);
    if (u % 6 < 1) lvl = 1;
    if (v % 3 < 1) lvl = 4;
    if (ndl > 0.8) lvl++;
    return clampBand(C.straw + lvl, C.straw, C.straw + 7);
  }

  function waterIndex(u, v, ndl) {
    const band = Math.floor(v / 3);
    const ripple = Math.sin(u * 0.35 + band * 1.7) * 0.5 + 0.5;
    let lvl = 2 + Math.floor(ripple * 3);
    if (v % 4 < 1) lvl = 4;
    if (ndl > 0.9) lvl++;
    return clampBand(C.water + lvl, C.water, C.water + 7);
  }

  function roofIndex(u, v, ndl) {
    const row = Math.floor(v / 3);
    const seg = Math.floor(u / 6);
    let lvl = 2 + Math.floor(hash2(seg + 9, row + 5) * 3);
    if (v - row * 3 < 1) lvl = 1;
    if (u - seg * 6 < 1) lvl = 2;
    if (ndl > 0.55) lvl++;
    return clampBand(C.roof + lvl, C.roof, C.roof + 7);
  }

  function slitIndex(u, v, ndl, lw, lh) {
    let lvl = (u < 1 || v < 1 || u > lw - 1 || v > lh - 1) ? 2 : 0;
    if (ndl > 0.55) lvl = Math.min(3, lvl + 1);
    return clampBand(C.slit + lvl, C.slit, C.slit + 3);
  }

  function foliageIndex(u, v, ndl, tone) {
    const cl = hash2(Math.floor(u / 4) + 11, Math.floor(v / 4) + 7);
    const leaf = hash2(Math.floor(u / 2) * 7, Math.floor(v / 2) * 11);
    let lvl = 1 + Math.floor(cl * 4);
    if (leaf < 0.16) lvl = 0;
    else if (leaf > 0.88) lvl = 6;
    if ((Math.floor(u) + Math.floor(v)) % 5 === 0) lvl = Math.min(6, lvl + 1);
    if (ndl > 0.82) lvl++; else if (ndl < 0.40) lvl--;
    return clampBand(C.foliage + 1 + lvl + (tone || 0),
      C.foliage, C.foliage + 7);
  }

  function earthIndex(u, v, ndl) {
    const cl = Math.floor(u / 3);
    const row = Math.floor(v / 3);
    let lvl = 1 + Math.floor(hash2(cl + 23, row + 31) * 3);
    if ((Math.floor(u / 2) + row) % 7 === 0) lvl = 3;
    if (ndl > 0.85) lvl++;
    return clampBand(C.earth + lvl, C.earth, C.earth + 7);
  }

  function flagIndex(u, v, ndl, name) {
    const stripe = Math.floor(u / 7) % 2;
    let lvl = stripe ? 2 : 4;
    if (name === 'flag_gate') lvl = stripe ? 3 : 5;
    if (v % 6 < 1) lvl = 1;
    if (ndl > 0.85) lvl++;
    return clampBand(C.cloth + lvl, C.cloth, C.cloth + 7);
  }

  function produceIndex(u, v, ndl, name) {
    let base = C.foliage;
    let lvl;
    if (name === 'display_fish') {
      base = C.metal;
      lvl = 2 + Math.floor(hash2(Math.floor(u / 3),
        Math.floor(v / 2) + 5) * 3);
      if (v % 2 < 1) lvl = 4;
    } else if (name === 'display_bread') {
      base = C.straw;
      lvl = 3 + Math.floor(hash2(Math.floor(u / 2),
        Math.floor(v / 3) + 9) * 3);
      if (v % 4 < 1) lvl = 5;
    } else if (name === 'flower_box') {
      base = C.cloth;
      lvl = 3 + Math.floor(hash2(Math.floor(u / 2),
        Math.floor(v / 2) + 3) * 4);
    } else {
      lvl = 2 + Math.floor(hash2(Math.floor(u / 2),
        Math.floor(v / 2) + 7) * 4);
      if (hash2(Math.floor(u / 4) + 3, Math.floor(v / 4) + 11) > 0.86) {
        base = C.cloth;
      }
    }
    if (ndl > 0.85) lvl++;
    return clampBand(base + lvl, base, base + 7);
  }

  function emberIndex(u, v, ndl) {
    const n = hash2(Math.floor(u / 2), Math.floor(v / 2));
    if (n > 0.7) {
      return clampBand(C.straw + 6 + Math.floor(n * 2),
        C.straw + 5, C.straw + 7);
    }
    let lvl = 5 + Math.floor(n * 2);
    if (ndl > 0.7) lvl++;
    return clampBand(C.cloth + lvl, C.cloth + 3, C.cloth + 7);
  }

  function birchIndex(u, v, ndl) {
    const row = Math.floor(v / 2);
    const col = Math.floor(u / 2);
    const n = hash2(col + 17, row + 5);
    let c;
    if (n < 0.16 || (Math.floor(v / 3) % 4 === 0 && n < 0.42)) {
      c = C.wood + 1 + Math.floor(hash2(col, row + 3) * 2);
    } else {
      c = C.facade + 4 + Math.floor(hash2(col + 2, row + 9) * 3);
    }
    if (ndl > 0.80) c = Math.min(C.facade + 7, c + 1);
    return c;
  }
  function floorsForProps(spec) {
    if (!spec) return 1;
    if (spec.slits && spec.slits.floors) return spec.slits.floors;
    const body = spec.body || spec.height || 0;
    return Math.max(1, Math.min(4, Math.round(body / 4.2)));
  }

  function detailId(ids, w, h, x, y) {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return ids[y * w + x];
  }

  function detailBottom(ids, w, h, x, y, r) {
    for (let d = 1; d <= r; d++) {
      if (!detailId(ids, w, h, x, y + d)) return d;
    }
    return 0;
  }

  function detailAbove(ids, w, h, x, y, r, target) {
    for (let d = 1; d <= r; d++) {
      if (detailId(ids, w, h, x, y - d) === target) return d;
    }
    return 0;
  }

  function detailBuilt(name, rot, ids, w, h, x, y, col, id, lu, lv, lw, lh,
    nx, ny, nz, floors) {
    if (!DETAIL_BUILT[name]) return { col: col, kind: 0 };
    const seed = Math.floor(hash2(name.length + 19, rot + 31) * 1000);
    const north = ny < -0.2;
    const px = Math.floor(lu), py = Math.floor(lv);
    if (id === 12) {
      if (nz > 0.18) {
        if (py < lh * 0.22 && Math.abs(px - lw / 2) < 2) {
          return { col: C.roof + 1, kind: 4 };
        }
        const soot = hash2(Math.floor(lu / 3) + seed + 7,
          Math.floor(lv / 3) + seed + 3);
        if (soot > 0.945) return { col: C.roof + 1, kind: 4 };
        if (soot < 0.035) return { col: C.roof + 4, kind: 4 };
      }
      return { col: col, kind: 0 };
    }
    if (id !== 3 && id !== 1 && id !== 8) return { col: col, kind: 0 };
    if (Math.abs(nz) > 0.55) return { col: col, kind: 0 };
    const bd = detailBottom(ids, w, h, x, y, 5);
    const base = bd > 0 || lv > lh - 2;
    const roofAbove = detailAbove(ids, w, h, x, y, 4, 12);
    const walkAbove = detailAbove(ids, w, h, x, y, 3, 8);
    const top = lv < 3 || roofAbove > 0 || walkAbove > 0;
    let kind = 0;
    if (base && lh > 4) {
      if (bd === 1 || (!bd && lv > lh - 1)) {
        col = id === 1 ? C.wood + 2 : C.stone + 2;
        kind = 2;
      } else if (bd === 2 || (!bd && lv > lh - 2)) {
        col = id === 1 ? C.wood + 1 : C.stone + 1;
        kind = 2;
      } else if (bd <= 5 || lv > lh - 5) {
        col = id === 1 ? C.wood + 1 : C.stone + 1;
        kind = 2;
      }
    }
    if (north && (base || lv > lh - 7) && id === 3) {
      const m = hash2(Math.floor(lu / 3) + seed + 11,
        Math.floor(lv / 2) + seed + 5);
      if (m > 0.58 && m < 0.69) { col = C.foliage + 1; kind = 1; }
      else if (m >= 0.69 && m < 0.77) { col = C.water + 1; kind = 1; }
    }
    if (base && id === 3 && (CITY_WALLS.indexOf(name) >= 0 ||
        TOWERS.indexOf(name) >= 0 || name === 'gate' ||
        LOW_WALLS.indexOf(name) >= 0)) {
      const iv = hash2(Math.floor(lu / 2) + seed + 23,
        Math.floor(lv / 3) + seed + 17);
      if (iv > 0.94) { col = C.foliage + 2; kind = 1; }
      else if (iv > 0.90) { col = C.foliage + 1; kind = 1; }
    }
    if (top && lh > 9) {
      if (roofAbove > 0 || walkAbove > 0) { col = C.shadow + 1; kind = 3; }
      else if (lv < 1) { col = C.stone + 6; kind = 3; }
      else { col = C.stone + 2; kind = 3; }
    }
    if (id === 3 && lh > 10 && (lu < 3 || lu > lw - 4) &&
        lv > 3 && lv < lh - 3) {
      const qy = Math.floor(lv / 5);
      col = (lv - qy * 5 < 4) ?
        (qy % 2 ? C.stone + 6 : C.stone + 2) : C.stone + 1;
      kind = 3;
    }
    if (floors > 1 && lh > 14 && lw > 10 && lv > 4 && lv < lh - 4) {
      for (let i = 1; i < floors; i++) {
        const line = Math.round((lh * i) / floors);
        if (Math.abs(lv - line) < 1) {
          col = id === 3 ? C.stone + 6 : C.wood + 3;
          if (Math.floor(lu) % 12 === 0) col = C.metal + 3;
          kind = 3;
        } else if (lv > line && lv < line + 2) {
          col = C.shadow + 1;
          kind = 3;
        }
      }
    }
    if (top && roofAbove > 1 && lh > 10) {
      if (Math.floor(lu) % 8 === 0 && lv < 5) {
        col = C.stone + 2;
        kind = 3;
      }
    }
    const cr = seed % 1000;
    if (cr < 220 && lv > 4 && lv < lh - 4 && lw > 7) {
      const len = 4 + (cr % 8);
      const cx = 3 + (cr % Math.max(1, Math.floor(lw) - 6));
      const yy = lv - 3;
      if (yy >= 0 && yy < len) {
        const jx = (Math.floor((yy * yy + cr) / 3) % 3) - 1;
        if (px === cx + jx || px === cx + jx + 1) {
          col = C.shadow + 1;
          kind = 4;
        }
      }
    }
    if (id === 3 && (detailId(ids, w, h, x, y - 1) === 13 ||
        detailId(ids, w, h, x, y - 2) === 13)) {
      col = hash2(px + seed, py + seed) > 0.70 ? C.stone + 1 : C.shadow + 2;
      kind = 4;
    }
    if (id === 3 && lw > 16 && lh > 16) {
      const anchor = hash2(Math.floor(lu / 6) + seed + 31,
        Math.floor(lv / 6) + seed + 37);
      if (anchor > 0.975) { col = C.metal + 3; kind = 3; }
    }
    return { col: Math.max(1, Math.min(255, col)), kind: kind };
  }

  function paintProp(name, rot, opts) {
    const o = opts || {};
    const snow = !!o.snow;
    const ckey = name + ':' + rot + ':' + (snow ? 1 : 0);
    if (paintCache[ckey]) return paintCache[ckey];
    const meta = D.meta[name][String(rot)];
    const w = meta.size[0], h = meta.size[1];
    const ids = view(name, rot);
    const ib = new HK.IB(w, h);
    const normals = new Float32Array(w * h * 3);
    const faces = {};
    const floors = floorsForProps(meta.spec);
    let masked = 0, painted = 0, snowPx = 0, snowSet = 0, steepSnow = 0;
    let detailPx = 0, mossPx = 0, aoPx = 0, weatherPx = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const id = ids[i];
        if (!id) continue;
        masked++;
        faces[id] = (faces[id] || 0) + 1;
        const pick = pickPoly(meta.faces_px, meta.faces_depth, id, x + 0.5,
          y + 0.5);
        let nx = 0, ny = 0, nz = 1;
        if (pick) {
          const fn = meta.faces_normal[String(id)];
          if (fn && fn[pick.index]) {
            nx = fn[pick.index][0]; ny = fn[pick.index][1];
            nz = fn[pick.index][2];
          }
        }
        normals[i * 3] = nx;
        normals[i * 3 + 1] = ny;
        normals[i * 3 + 2] = nz;
        const ndl = Math.max(0, nx * 0.35 + ny * 0.55 + nz * 0.76);
        const bid = id;
        const uv = pick ? quadUV(pick.poly, x + 0.5, y + 0.5) : null;
        const lu = uv ? uv.u * uv.w : x;
        const lv = uv ? uv.v * uv.h : y;
        const lw = uv ? uv.w : 1;
        const lh = uv ? uv.h : 1;
        const isTrunk = TREES.indexOf(name) >= 0 && bid === 1;
        let col;
        if (bid === 1) col = woodIndex(lu, lv, lw, lh, ndl, isTrunk);
        else if (bid === 2) col = foliageIndex(lu, lv, ndl, 0);
        else if (bid === 3) {
          if (Math.abs(nz) > 0.75) {
            col = slabIndex(lu, lv, ndl, false);
          } else if (LOW_WALLS.indexOf(name) >= 0) {
            col = rubbleIndex(lu, lv, ndl, lh);
          } else if (Math.min(lw, lh) < 6) {
            col = smallStoneIndex(lu, lv, ndl, lh);
          } else if (name === 'gate' && lw < 10) {
            col = pillarStoneIndex(lu, lv, ndl, lh);
          } else if (name === 'gate') {
            col = ashlarIndex(lu, lv, ndl, lh, 29, 3);
          } else {
            col = ashlarIndex(lu, lv, ndl, lh, 11, 3);
          }
        } else if (bid === 8) col = walkIndex(lu, lv, ndl);
        else if (bid === 9) col = clothIndex(lu, lv, ndl);
        else if (bid === 10) col = strawIndex(lu, lv, ndl);
        else if (bid === 11) col = waterIndex(lu, lv, ndl);
        else if (bid === 12) col = roofIndex(lu, lv, ndl);
        else if (bid === 13) col = slitIndex(lu, lv, ndl, lw, lh);
        else if (bid === 5) col = birchIndex(lu, lv, ndl);
        else if (bid === 6) col = foliageIndex(lu, lv, ndl, -2);
        else if (bid === 7) col = foliageIndex(lu, lv, ndl, 2);
        else if (bid === 14) col = flagIndex(lu, lv, ndl, name);
        else if (bid === 15) col = produceIndex(lu, lv, ndl, name);
        else if (bid === 16) col = emberIndex(lu, lv, ndl);
        else if (bid === 17) col = earthIndex(lu, lv, ndl);
        else col = C.metal + 2 + (hash2(x, y) > 0.8 ? 3 : 0);
        const det = detailBuilt(name, rot, ids, w, h, x, y, col, bid, lu,
          lv, lw, lh, nx, ny, nz, floors);
        col = det.col;
        if (det.kind) {
          detailPx++;
          if (det.kind === 1) mossPx++;
          else if (det.kind === 2) aoPx++;
          else if (det.kind === 3) aoPx++;
          else weatherPx++;
        }
        const leafSnow = bid === 2 || bid === 6 || bid === 7;
        const snowNz = leafSnow ? nz + (1 - nz) * 0.40 : nz;
        const steep = leafSnow && nz >= 0.15 && nz <= 0.35;
        if (snowNz > 0.38) snowPx++;
        if (snow && snowNz > 0.38) {
          const hh = hash2(x * 3 + 1, y * 5 + 7);
          const amt = o.snowAmt == null ? 0.85 : o.snowAmt;
          let cov = Math.min(1, (nz - 0.30) * 2.4) * amt;
          if (leafSnow) {
            cov = Math.max(cov,
              (0.10 + Math.max(0, snowNz - 0.38) * 0.30) * amt);
          }
          if (bid === 2) cov *= (y < h * 0.45 ? 0.55 : 0.0);
          if (hh < cov) {
            col = C.facade + 7; snowSet++;
            if (steep) steepSnow++;
          } else if (hh < cov + 0.10) {
            col = C.facade + 6; snowSet++;
            if (steep) steepSnow++;
          }
        }
        ib.data[i] = Math.max(1, Math.min(255, col));
        painted++;
      }
    }
    const base = ib.data.slice();
    let outline = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (base[i]) continue;
        const near = (x > 0 && base[i - 1]) || (x < w - 1 && base[i + 1]) ||
          (y > 0 && base[i - w]) || (y < h - 1 && base[i + w]);
        if (near) { ib.data[i] = C.outline + 2; outline++; }
      }
    }
    const comp = {
      name: name, rot: rot, width: w, height: h, index: ib,
      mask: ids.slice(), normals: normals, meta: meta,
      metrics: {
        masked: masked, painted: painted,
        coverage: masked ? painted / masked : 0,
        outline: outline, faces: faces, snowPx: snowPx, snowSet: snowSet,
        steepSnow: steepSnow,
        detailPx: detailPx, mossPx: mossPx, aoPx: aoPx, weatherPx: weatherPx,
        snowOn: snow,
        hash: HK.hashBytes(ib.data)
      }
    };
    paintCache[ckey] = comp;
    return comp;
  }

  function lut() {
    if (!lutCache[state.palette]) {
      lutCache[state.palette] = HK.buildLUT(HK.palettes.get(state.palette));
    }
    return lutCache[state.palette];
  }

  function baseRGBA(comp) {
    if (!comp._base) comp._base = { key: '', data: null };
    if (comp._base.key !== state.palette) {
      comp._base.key = state.palette;
      comp._base.data = comp.index.toRGBA(lut());
    }
    return comp._base.data;
  }

  function facesFor(comp) {
    if (!comp._faces) {
      comp._faces = HK.ephem.faceIndex(comp.normals, comp.width * comp.height);
    }
    return comp._faces;
  }

  function sunNow() {
    return HK.ephem.sunFor(state.time, state.doy);
  }

  function litComp(comp) {
    const key = litKey();
    if (!comp._lit) comp._lit = new Map();
    const hit = comp._lit.get(key);
    if (hit) return hit;
    const sun = HK.ephem.sunFor(bucketTime(), state.doy);
    const data = HK.ephem.litRGBAFaces(baseRGBA(comp), facesFor(comp), sun);
    comp._lit.set(key, data);
    if (comp._lit.size > 4) comp._lit.delete(comp._lit.keys().next().value);
    return data;
  }

  function normalComp(comp) {
    if (!comp._normal) {
      comp._normal = HK.ephem.normalRGBA(comp.index.data, comp.normals,
        comp.width, comp.height);
    }
    return comp._normal;
  }

  function maskData(comp) {
    const out = new Uint8ClampedArray(comp.width * comp.height * 4);
    for (let i = 0; i < comp.mask.length; i++) {
      const id = comp.mask[i];
      if (!id) continue;
      const c = MASK[id] || [240, 240, 240];
      out[i * 4] = c[0];
      out[i * 4 + 1] = c[1];
      out[i * 4 + 2] = c[2];
      out[i * 4 + 3] = 255;
    }
    return out;
  }

  function renderRGBA(comp) {
    if (state.normalView) return normalComp(comp);
    if (state.masks) return maskData(comp);
    return litComp(comp);
  }

  function spriteCanvas(comp, maxW) {
    const scale = Math.max(1, Math.floor(maxW / comp.width));
    const out = document.createElement('canvas');
    out.width = comp.width * scale;
    out.height = comp.height * scale;
    const draw = (target) => {
      const src = compCanvas(comp);
      const w = src.width * scale;
      const h = src.height * scale;
      if (target.width !== w) target.width = w;
      if (target.height !== h) target.height = h;
      const ox = target.getContext('2d');
      ox.imageSmoothingEnabled = false;
      ox.clearRect(0, 0, target.width, target.height);
      ox.drawImage(src, 0, 0, target.width, target.height);
    };
    addSlot(out, draw);
    return out;
  }

  function compCanvas(comp) {
    const key = viewKey();
    if (comp._canvas && comp._canvas.key === key) return comp._canvas.canvas;
    const c = comp._canvas ? comp._canvas.canvas : document.createElement('canvas');
    c.width = comp.width;
    c.height = comp.height;
    if (!comp._img) comp._img = new ImageData(comp.width, comp.height);
    comp._img.data.set(renderRGBA(comp));
    c.getContext('2d').putImageData(comp._img, 0, 0);
    if (state.normalView && HK.Pipe && HK.Pipe.drawFaceIds) {
      HK.Pipe.drawFaceIds(c, comp);
    }
    comp._canvas = { key: key, canvas: c };
    return c;
  }

  function writeURL() {
    const u = new URLSearchParams(location.search);
    u.set('time', state.time.toFixed(2));
    u.set('doy', String(state.doy));
    if (state.masks) u.set('masks', '1'); else u.delete('masks');
    if (state.normalView) u.set('normalView', '1');
    else u.delete('normalView');
    try {
      history.replaceState(null, '', location.pathname + '?' + u.toString());
    } catch (e) {}
  }

  function bridgeLayout(width, length) {
    const cols = width / 2;
    const rows = length / 2;
    const cells = [];
    const abutments = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let asset, rot;
        if (width === 2) {
          asset = 'bridge_rail2'; rot = 0;
        } else if (i === 0) {
          asset = 'bridge_rail'; rot = 0;
        } else if (i === cols - 1) {
          asset = 'bridge_rail'; rot = 180;
        } else {
          asset = 'bridge_deck'; rot = 0;
        }
        cells.push({ j: j, i: i, asset: asset, rot: rot });
        if (j === 0 || j === rows - 1) abutments.push({ j: j, i: i });
      }
    }
    const stations = [];
    for (let m = 4; m < length; m += 4) stations.push(m);
    const piers = [];
    for (const m of stations) {
      for (let i = 0; i < cols; i++) piers.push({ m: m, i: i });
    }
    return { width: width, length: length, cols: cols, rows: rows,
      cells: cells, abutments: abutments, stations: stations, piers: piers };
  }

  function bridgeCanvas(width, length, scale) {
    const lay = bridgeLayout(width, length);
    const cache = {};
    const get = (asset, rot) => {
      const key = asset + '|' + rot;
      if (!cache[key]) {
        const comp = paintProp(asset, rot, { snow: state.snow });
        cache[key] = { c: compCanvas(comp), m: comp.meta };
      }
      return cache[key];
    };
    const places = [];
    const put = (asset, rot, cx, cy) => {
      const s = get(asset, rot);
      const m = s.m;
      places.push({ c: s.c, w: m.size[0], h: m.size[1],
        x: 16 * (cx - cy) + m.u0,
        y: 8 * (cx + cy) - (m.v0 + m.size[1]) });
    };
    for (const a of lay.abutments) {
      const x = (a.j - (lay.rows - 1) / 2) * 2;
      const y = (a.i - (lay.cols - 1) / 2) * 2;
      put('bridge_abutment', 0, x, y);
    }
    for (const p of lay.piers) {
      const x = -length / 2 + p.m;
      const y = (p.i - (lay.cols - 1) / 2) * 2;
      put('bridge_pier', 0, x, y);
    }
    const cells = lay.cells.map((c) => ({
      c: c,
      x: (c.j - (lay.rows - 1) / 2) * 2,
      y: (c.i - (lay.cols - 1) / 2) * 2
    })).sort((a, b) => (a.x + a.y) - (b.x + b.y));
    for (const p of cells) put(p.c.asset, p.c.rot, p.x, p.y);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of places) {
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h);
    }
    const pad = 24;
    const out = document.createElement('canvas');
    out.width = (x1 - x0 + pad * 2) * scale;
    out.height = (y1 - y0 + pad * 2) * scale;
    const cx = out.getContext('2d');
    cx.imageSmoothingEnabled = false;
    const L = lut();
    const S = sunNow();
    const water = {};
    const waterCol = (k) => {
      if (water[k]) return water[k];
      const b = new Uint8ClampedArray([L[k * 4], L[k * 4 + 1],
        L[k * 4 + 2], 255]);
      const o = HK.ephem.litRGBA(b, new Float32Array([0, 0, 1]), S);
      water[k] = 'rgb(' + o[0] + ',' + o[1] + ',' + o[2] + ')';
      return water[k];
    };
    for (let y = 0; y < out.height; y += 3 * scale) {
      const band = Math.floor(y / (3 * scale));
      const lvl = 2 + (hash2(band + 5, 7) > 0.5 ? 1 : 0);
      const k = C.water + lvl;
      cx.fillStyle = waterCol(k);
      cx.fillRect(0, y, out.width, 3 * scale);
    }
    for (const p of places) {
      cx.drawImage(p.c, (p.x - x0 + pad) * scale,
        (p.y - y0 + pad) * scale, p.w * scale, p.h * scale);
    }
    return out;
  }

  function composerCard(width, length, scale) {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.gridColumn = '1/-1';
    const lay = bridgeLayout(width, length);
    card.innerHTML = '<h2>Brücken-Composer</h2>' +
      '<div class="meta">' + width + ' × ' + length + ' m · ' +
      lay.cols + '×' + lay.rows + ' Felder · ' +
      lay.stations.length + ' Pfeilerstationen</div>';
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:6px;align-items:center;' +
      'margin:4px 0';
    const ws = document.createElement('select');
    const ls = document.createElement('select');
    ws.style.width = 'auto';
    ls.style.width = 'auto';
    for (const v of [2, 4, 6]) {
      const o = document.createElement('option');
      o.value = String(v); o.textContent = v + ' m breit';
      if (v === width) o.selected = true;
      ws.appendChild(o);
    }
    for (const v of [4, 8, 12, 16]) {
      const o = document.createElement('option');
      o.value = String(v); o.textContent = v + ' m lang';
      if (v === length) o.selected = true;
      ls.appendChild(o);
    }
    ws.addEventListener('change', () => {
      state.bw = parseInt(ws.value, 10); buildGrid();
    });
    ls.addEventListener('change', () => {
      state.bl = parseInt(ls.value, 10); buildGrid();
    });
    bar.appendChild(ws); bar.appendChild(ls);
    card.appendChild(bar);
    const c = dynamicCanvas(() => bridgeCanvas(width, length, scale));
    c.className = 'chaincanvas';
    card.appendChild(c);
    return card;
  }

  function isoDrawOrder(items) {
    return items.slice().sort((a, b) =>
      (a.depth - b.depth) ||
      ((a.z || 0) - (b.z || 0)) ||
      ((a.screenY || 0) - (b.screenY || 0)));
  }

  function compositionItems(items) {
    return items.map((it) => ({
      asset: it.asset, rot: it.rot, x: it.x, y: it.y,
      depth: it.x + it.y, z: it.z || 0, screenY: 8 * (it.x + it.y)
    }));
  }

  function compositionPieces(items) {
    const cache = {};
    const pieces = [];
    for (const it of compositionItems(items)) {
      const key = it.asset + '|' + it.rot;
      if (!cache[key]) {
        cache[key] = paintProp(it.asset, it.rot, { snow: state.snow });
      }
      const comp = cache[key];
      const m = comp.meta;
      pieces.push({ asset: it.asset, c: compCanvas(comp),
        w: m.size[0], h: m.size[1],
        x: 16 * (it.x - it.y) + m.u0,
        y: 8 * (it.x + it.y) - (m.v0 + m.size[1]),
        depth: it.depth, z: it.z, screenY: it.screenY });
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pieces) {
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h);
    }
    return { pieces: pieces, x0: x0, y0: y0, x1: x1, y1: y1, pad: 8 };
  }

  function compositionCanvasFromPieces(cp, scale, filter) {
    const sorted = isoDrawOrder(cp.pieces);
    const out = document.createElement('canvas');
    out.width = (cp.x1 - cp.x0 + cp.pad * 2) * scale;
    out.height = (cp.y1 - cp.y0 + cp.pad * 2) * scale;
    const cx = out.getContext('2d');
    cx.imageSmoothingEnabled = false;
    for (const p of sorted) {
      if (filter && !filter(p)) continue;
      cx.drawImage(p.c, (p.x - cp.x0 + cp.pad) * scale,
        (p.y - cp.y0 + cp.pad) * scale, p.w * scale, p.h * scale);
    }
    return out;
  }

  function compositionCanvas(items, scale) {
    return compositionCanvasFromPieces(compositionPieces(items), scale, null);
  }

  function towerCompositionItems(name) {
    const spec = D.meta[name]['0'].spec;
    const half = spec.footprint[0] / 2;
    return { tower: name, half: half, items: [
      { asset: 'city_wall', rot: 0, x: -half - 0.5, y: 0 },
      { asset: 'city_wall', rot: 0, x: half + 0.5, y: 0 },
      { asset: name, rot: 0, x: 0, y: 0 }
    ] };
  }

  function towerOrderLayout(name, variant) {
    const base = towerCompositionItems(name);
    const y = variant === 'front' ? base.half + 0.5 : -base.half - 0.5;
    const n = base.half === 1.0 ? 2 : 3;
    const xs = [];
    for (let i = 0; i < n; i++) xs.push(-base.half + 0.5 + i);
    const items = xs.map((x) => ({ asset: 'city_wall', rot: 0,
      x: x, y: y }));
    items.push({ asset: name, rot: 0, x: 0, y: 0 });
    return { tower: name, half: base.half, variant: variant,
      wallY: y, wallXs: xs, items: items };
  }

  function towerCompositionCanvas(name, scale) {
    return compositionCanvas(towerCompositionItems(name).items, scale);
  }

  function towerCompositionCard(names, scale) {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.gridColumn = '1/-1';
    card.innerHTML = '<h2>Stadtmauer + Turm + Stadtmauer</h2>' +
      '<div class="meta">isoDrawOrder: Footprint x+y, dann z/screen-y · ' +
      'Mauer 4,8 m · Turm 7,2/8,4 m</div>';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;align-items:flex-start;' +
      'flex-wrap:wrap';
    for (const name of names) {
      const item = document.createElement('div');
      const label = document.createElement('div');
      label.className = 'rotlabel';
      label.textContent = NAMES[name];
      item.appendChild(label);
      const c = dynamicCanvas(() => towerCompositionCanvas(name, scale));
      c.className = 'chaincanvas';
      item.appendChild(c);
      row.appendChild(item);
    }
    card.appendChild(row);
    return card;
  }

  function towerOrderCard(variant, scale) {
    const lay = towerOrderLayout('tower_gate_roof', variant);
    const card = document.createElement('div');
    card.className = 'card';
    card.style.gridColumn = '1/-1';
    card.innerHTML = '<h2>Tiefenordnung · ' +
      (variant === 'front' ? 'Turm hinter Frontmauer' :
        'Turm vor Mauer') + '</h2>' +
      '<div class="meta">isoDrawOrder: Footprint x+y, dann z/screen-y · ' +
      NAMES[lay.tower] + '</div>';
    const c = dynamicCanvas(() => compositionCanvas(lay.items, scale));
    c.className = 'chaincanvas';
    c.style.width = 'auto';
    c.style.maxWidth = '100%';
    card.appendChild(c);
    return card;
  }

  function towerOrderPairCard(scale) {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.gridColumn = '1/-1';
    card.innerHTML = '<h2>Tiefenordnung · Front / Back</h2>' +
      '<div class="meta">isoDrawOrder: Footprint x+y aufsteigend, ' +
      'tie-break z/screen-y · nicht nach Asset-Typ</div>';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;align-items:flex-start;' +
      'flex-wrap:wrap';
    for (const variant of ['front', 'back']) {
      const lay = towerOrderLayout('tower_gate_roof', variant);
      const item = document.createElement('div');
      const label = document.createElement('div');
      label.className = 'rotlabel';
      label.textContent = variant === 'front' ?
        'Turm hinter Frontmauer' : 'Turm vor Mauer';
      item.appendChild(label);
      const c = dynamicCanvas(() => compositionCanvas(lay.items, scale));
      c.className = 'chaincanvas';
      c.style.width = 'auto';
      c.style.maxWidth = '100%';
      item.appendChild(c);
      row.appendChild(item);
    }
    card.appendChild(row);
    return card;
  }

  function towerOrderProbe(variant) {
    const lay = towerOrderLayout('tower_gate_roof', variant);
    const cp = compositionPieces(lay.items);
    const all = compositionCanvasFromPieces(cp, 1, null);
    const walls = compositionCanvasFromPieces(cp, 1,
      (p) => p.asset === 'city_wall');
    const tower = compositionCanvasFromPieces(cp, 1,
      (p) => p.asset === lay.tower);
    const ad = all.getContext('2d').getImageData(0, 0, all.width,
      all.height).data;
    const wd = walls.getContext('2d').getImageData(0, 0, walls.width,
      walls.height).data;
    const td = tower.getContext('2d').getImageData(0, 0, tower.width,
      tower.height).data;
    const tp = cp.pieces.find((p) => p.asset === lay.tower);
    if (!tp) return { ok: false, found: false, variant: variant };
    const tx = tp.x - cp.x0 + cp.pad;
    const ty = tp.y - cp.y0 + cp.pad;
    for (const wp of cp.pieces.filter((p) => p.asset === 'city_wall')) {
      const wx = wp.x - cp.x0 + cp.pad;
      const wy = wp.y - cp.y0 + cp.pad;
      const ix0 = Math.max(wx, tx);
      const iy0 = Math.max(wy, ty);
      const ix1 = Math.min(wx + wp.w, tx + tp.w);
      const iy1 = Math.min(wy + wp.h, ty + tp.h);
      for (let y = iy0; y < iy1; y++) {
        for (let x = ix0; x < ix1; x++) {
          const i = (y * all.width + x) * 4;
          if (wd[i + 3] === 0 || td[i + 3] === 0) continue;
          if (wd[i] === td[i] && wd[i + 1] === td[i + 1] &&
              wd[i + 2] === td[i + 2]) continue;
          const exp = variant === 'front' ? wd : td;
          const ok = ad[i] === exp[i] && ad[i + 1] === exp[i + 1] &&
            ad[i + 2] === exp[i + 2] && ad[i + 3] === exp[i + 3];
          return { ok: ok, found: true, variant: variant, x: x, y: y,
            expected: [exp[i], exp[i + 1], exp[i + 2], exp[i + 3]],
            actual: [ad[i], ad[i + 1], ad[i + 2], ad[i + 3]] };
        }
      }
    }
    return { ok: false, found: false, variant: variant };
  }

  function chainCanvas(name, rot, axis, count) {
    const comp = paintProp(name, rot, { snow: state.snow });
    const m = comp.meta;
    const w = m.size[0], h = m.size[1];
    const sprite = compCanvas(comp);
    const ox = m.u0, oy = -(m.v0 + h);
    const places = [];
    for (let k = 0; k < count; k++) {
      const gx = axis === 'x' ? k : 0;
      const gy = axis === 'y' ? k : 0;
      places.push([16 * (gx - gy) + ox, 8 * (gx + gy) + oy]);
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [sx, sy] of places) {
      x0 = Math.min(x0, sx); y0 = Math.min(y0, sy);
      x1 = Math.max(x1, sx + w); y1 = Math.max(y1, sy + h);
    }
    const pad = 2;
    const out = document.createElement('canvas');
    out.width = x1 - x0 + pad * 2;
    out.height = y1 - y0 + pad * 2;
    const cx = out.getContext('2d');
    cx.imageSmoothingEnabled = false;
    for (const [sx, sy] of places) {
      cx.drawImage(sprite, sx - x0 + pad, sy - y0 + pad);
    }
    return out;
  }

  function updateStats() {
    $('stats').textContent =
      props.length + ' Assets × 4 Rotationen\n' +
      'Bäume: 5 Arten × 3 Varianten = 15\n' +
      'Zäune: 4 · Mauern: 4 · Stadtmauer: 4 · Tor: 1\n' +
      'Scatter: 12 · Brücken: 5 · Composer 2/4/6 × 4/8/12/16\n' +
      'Türme: 4 · 2×2/3×3 · offen/Dach · Sockets ±1,0/±1,5\n' +
      'Markt: 9 · Fahnen/Schild: 4 · Wehr: 2 · Straße: 8\n' +
      'Feld/Ernte: 8 · Garbe/Scheuche/Gerät/Korb/Sense\n' +
      'Neue IDs: 14 Fahne · 15 Auslage · 16 Glut · 17 Erde\n' +
      'Ketten: Zaun/Mauer/Stadtmauer, je X- und Y-Achse\n' +
      'Pipeline: Low-Poly → ID → faces/normal → Painter\n' +
      'Zoom: ' + state.zoom + '× · Schnee: ' +
      (state.snow ? 'an' : 'aus') + ' · Palette ' + state.palette +
      '\nZeit: ' + state.time.toFixed(2) + ' h · Tag ' + state.doy +
      ' · ' + (state.normalView ? 'Normal-View' :
        (state.masks ? 'Masken' : 'Farbe'));
  }

  function buildGrid() {
    const grid = $('grid');
    resetSlots();
    grid.innerHTML = '';
    const section = (title) => {
      const d = document.createElement('div');
      d.className = 'section';
      d.textContent = title;
      grid.appendChild(d);
    };
    const cardFor = (name) => {
      const card = document.createElement('div');
      card.className = 'card' + (state.zoom > 1 ? ' zoom' : '');
      const comp0 = paintProp(name, 0, { snow: state.snow });
      card.innerHTML = '<h2>' + NAMES[name] + ' · ' + name +
        '</h2><div class="meta">' + comp0.width + '×' + comp0.height +
        ' · ' + (comp0.metrics.coverage * 100).toFixed(0) +
        ' % · hash ' + comp0.metrics.hash + '</div>';
      const holder = document.createElement('div');
      holder.className = 'rots';
      for (const rot of [0, 90, 180, 270]) {
        const comp = paintProp(name, rot, { snow: state.snow });
        const wrap = document.createElement('div');
        const label = document.createElement('div');
        label.className = 'rotlabel';
        label.textContent = rot + '°';
        wrap.appendChild(label);
        wrap.appendChild(spriteCanvas(comp, 120 * state.zoom));
        holder.appendChild(wrap);
      }
      card.appendChild(holder);
      grid.appendChild(card);
    };
    const shotCard = (name, rots, maxW) => {
      const card = document.createElement('div');
      card.className = 'card';
      const comp0 = paintProp(name, rots[0], { snow: state.snow });
      card.innerHTML = '<h2>' + NAMES[name] + ' · ' + name +
        '</h2><div class="meta">' + comp0.width + '×' + comp0.height +
        ' · ' + (comp0.metrics.coverage * 100).toFixed(0) +
        ' % · hash ' + comp0.metrics.hash + '</div>';
      const holder = document.createElement('div');
      holder.className = 'rots';
      holder.style.gridTemplateColumns = '1fr';
      for (const rot of rots) {
        const comp = paintProp(name, rot, { snow: state.snow });
        const wrap = document.createElement('div');
        const label = document.createElement('div');
        label.className = 'rotlabel';
        label.textContent = rot + '°';
        wrap.appendChild(label);
        wrap.appendChild(spriteCanvas(comp, maxW));
        holder.appendChild(wrap);
      }
      card.appendChild(holder);
      return card;
    };
    const focusShot = SHOT !== '';
    if (!focusShot) {
      for (const group of TREE_GROUPS) {
        section(group.label + ' · A/B/C');
        for (const name of group.assets) cardFor(name);
      }
    }
    const chainCard = (name, axis) => {
      const card = document.createElement('div');
      card.className = 'card chain';
      const title = NAMES[name] + '-Kette · ' + axis.toUpperCase() +
        ' · 6 Module';
      card.innerHTML = '<h2>' + title + '</h2>' +
        '<div class="meta">Socket-Fugen bei x/y = ±0,5</div>';
      const c = dynamicCanvas(() =>
        chainCanvas(name, axis === 'x' ? 0 : 90, axis, 6));
      c.className = 'chaincanvas';
      card.appendChild(c);
      grid.appendChild(card);
    };
    if (SHOT === 'citywall_zoom') {
      section('Detail 3× · Stadtmauer / Tor / Niedrige Mauer');
      const row = document.createElement('div');
      row.style.cssText = 'grid-column:1/-1;display:flex;gap:6px;' +
        'align-items:flex-start;flex-wrap:wrap';
      row.appendChild(shotCard('city_wall', [0], 360));
      row.appendChild(shotCard('gate', [0, 90], 360));
      row.appendChild(shotCard('wall', [0, 90], 360));
      grid.appendChild(row);
    } else if (SHOT === 'scatter') {
      section('Scatter · Kleinteile');
      for (const name of SCATTER) cardFor(name);
    } else if (SHOT === 'bridge') {
      section('Brücken-Composer · ' + state.bw + ' × ' + state.bl + ' m');
      grid.appendChild(composerCard(state.bw, state.bl, 2));
    } else if (SHOT === 'bridge_zoom') {
      section('Brücken-Detail 3×');
      const row = document.createElement('div');
      row.style.cssText = 'grid-column:1/-1;display:flex;gap:6px;' +
        'align-items:flex-start;flex-wrap:wrap';
      for (const name of BRIDGES) {
        row.appendChild(shotCard(name, [0], 240));
      }
      grid.appendChild(row);
      grid.appendChild(composerCard(6, 12, 2));
    } else if (SHOT === 'towers_slits') {
      section('Schiessscharten · 4 Türme');
      for (const name of TOWERS) cardFor(name);
    } else if (SHOT === 'towers_slits_zoom') {
      section('Schiessscharten · Detail 3×');
      const row = document.createElement('div');
      row.style.cssText = 'grid-column:1/-1;display:flex;gap:6px;' +
        'align-items:flex-start;flex-wrap:wrap';
      for (const name of TOWERS) {
        const maxW = (name.indexOf('tower_wall') === 0 ? 100 : 110) *
          state.zoom;
        row.appendChild(shotCard(name, [0, 90], maxW));
      }
      grid.appendChild(row);
    } else if (SHOT === 'towers_order_front') {
      section('Tiefenordnung · Turm hinter Frontmauer');
      grid.appendChild(towerOrderCard('front', 3));
    } else if (SHOT === 'towers_order_back') {
      section('Tiefenordnung · Turm vor Mauer');
      grid.appendChild(towerOrderCard('back', 3));
    } else if (SHOT === 'towers_order_zoom') {
      section('Tiefenordnung · Zoom 3×');
      grid.appendChild(towerOrderPairCard(3));
    } else if (SHOT === 'towers') {
      section('Türme');
      for (const name of TOWERS) cardFor(name);
      grid.appendChild(towerCompositionCard(TOWERS, 1));
    } else if (SHOT === 'towers_roof') {
      section('Türme · Dächer');
      for (const name of ['tower_wall_roof', 'tower_gate_roof']) {
        cardFor(name);
      }
      grid.appendChild(towerCompositionCard(['tower_wall_roof',
        'tower_gate_roof'], 1));
    } else if (SHOT === 'towers_zoom') {
      section('Türme · Detail 3×');
      const row = document.createElement('div');
      row.style.cssText = 'grid-column:1/-1;display:flex;gap:6px;' +
        'align-items:flex-start;flex-wrap:wrap';
      for (const name of TOWERS) row.appendChild(shotCard(name, [0], 240));
      grid.appendChild(row);
      grid.appendChild(towerCompositionCard(['tower_gate',
        'tower_gate_roof'], 2));
    } else if (SHOT === 'market') {
      section('Markt · Stände, Auslagen, Kreuz');
      for (const name of MARKET) cardFor(name);
    } else if (SHOT === 'market_zoom') {
      section('Markt · Detail 2×');
      const row = document.createElement('div');
      row.style.cssText = 'grid-column:1/-1;display:flex;gap:6px;' +
        'align-items:flex-start;flex-wrap:wrap';
      for (const name of ['market_stall_1x2', 'market_stall_2x2',
        'display_veg', 'display_fish', 'display_bread']) {
        row.appendChild(shotCard(name, [0, 90], 110 * state.zoom));
      }
      grid.appendChild(row);
    } else if (SHOT === 'flags') {
      section('Fahnen · Banner · Hängeschild');
      for (const name of FLAGS) cardFor(name);
      section('Wehr · Portcullis · Maueraufgang');
      for (const name of FORT) cardFor(name);
    } else if (SHOT === 'street') {
      section('Straße · Kleinkram');
      for (const name of STREET) cardFor(name);
    } else if (SHOT === 'field') {
      section('Feld/Ernte · Garbe, Scheuche, Gerät');
      for (const name of FIELD) cardFor(name);
      section('Feldrand · bestehende Zaunmodule + Feldkarren');
      chainCard('fence', 'x');
      grid.appendChild(shotCard('cart', [0, 90], 120));
    } else if (SHOT === 'field_zoom') {
      section('Feld/Ernte · Detail 3×');
      const row = document.createElement('div');
      row.style.cssText = 'grid-column:1/-1;display:flex;gap:6px;' +
        'align-items:flex-start;flex-wrap:wrap';
      for (const name of FIELD) {
        row.appendChild(shotCard(name, [0, 90], 90 * state.zoom));
      }
      grid.appendChild(row);
    } else {
      const groups = SHOT === 'citywall'
        ? [['Stadtmauer', CITY_WALLS, 'city_wall'],
          ['Tor', ['gate'], null]]
        : SHOT === 'lowwall'
          ? [['Niedrige Mauer', LOW_WALLS, 'wall']]
          : [['Zäune', FENCE, 'fence'],
            ['Niedrige Mauer', LOW_WALLS, 'wall'],
            ['Stadtmauer', CITY_WALLS, 'city_wall'],
            ['Tor', ['gate'], null]];
      for (const [title, assets, chain] of groups) {
        section(title);
        for (const name of assets) cardFor(name);
        if (chain) {
          chainCard(chain, 'x');
          chainCard(chain, 'y');
        }
      }
      if (!SHOT) {
        section('Scatter · Kleinteile');
        for (const name of SCATTER) cardFor(name);
        section('Brücken · Module');
        for (const name of BRIDGES) cardFor(name);
        grid.appendChild(composerCard(state.bw, state.bl, 2));
        section('Türme');
        for (const name of TOWERS) cardFor(name);
        grid.appendChild(towerCompositionCard(TOWERS, 1));
        section('Tiefenordnung');
        grid.appendChild(towerOrderPairCard(2));
        section('Markt · Stände, Auslagen, Kreuz');
        for (const name of MARKET) cardFor(name);
        section('Fahnen · Banner · Schild');
        for (const name of FLAGS) cardFor(name);
        section('Wehr · Portcullis · Maueraufgang');
        for (const name of FORT) cardFor(name);
        section('Straße · Kleinkram');
        for (const name of STREET) cardFor(name);
        section('Feld/Ernte · Garbe, Scheuche, Gerät');
        for (const name of FIELD) cardFor(name);
      }
    }
    updateStats();
    measureVisible();
    scheduleTick();
  }

  function check(list, name, ok, detail) {
    list.push({ name: name, ok: !!ok, detail: detail });
  }

  function selftest() {
    const out = [];
    const rots = [0, 90, 180, 270];
    const expectedViews = props.length * rots.length;
    let total = 0, badViews = 0, badSizes = 0, badCoverage = 0;
    let badNormals = 0, snowDiff = 0, detFail = 0, badRot = 0, badSocks = 0;
    let badSteep = 0, badCap = 0, capNz = 0;
    let badLowWall = 0, badWalk = 0, badMerlon = 0, badGate = 0;
    let badGateSock = 0, badBridgeSock = 0, badComposer = 0;
    let badTower = 0, badTowerSock = 0, badSlits = 0;
    let badMarket = 0, badFlag = 0, badPort = 0, badNewIds = 0;
    let badField = 0, badFieldIds = 0, badFieldRot = 0;
    let detailViews = 0, detailPx = 0, mossPx = 0, aoPx = 0, weatherPx = 0;
    const MERLON_NEED = { city_wall: 2, city_wall_end: 1,
      city_wall_corner: 3, city_wall_t: 4, gate: 4 };
    const TOWER_EXPECT = {
      tower_wall: { fp: [2, 2], body: 7.2, merlons: 16, roof: 0,
        socket: 1.0, walkway: 7.35, slits: 2, floors: 3 },
      tower_wall_roof: { fp: [2, 2], body: 7.2, merlons: 0, roof: 2.6,
        socket: 1.0, walkway: 7.35, slits: 2, floors: 3 },
      tower_gate: { fp: [3, 3], body: 8.4, merlons: 24, roof: 0,
        socket: 1.5, walkway: 8.55, slits: 3, floors: 3 },
      tower_gate_roof: { fp: [3, 3], body: 8.4, merlons: 0, roof: 3.0,
        socket: 1.5, walkway: 8.55, slits: 3, floors: 3 }
    };
    for (const name of props) {
      const hashes = [];
      for (const rot of rots) {
        if (!D.meta[name] || !D.meta[name][String(rot)] ||
            !D.views[name] || !D.views[name][String(rot)]) {
          badViews++;
          continue;
        }
        const comp = paintProp(name, rot, { snow: false });
        total++;
        if (Math.abs(comp.metrics.coverage - 1) > 0.001) badCoverage++;
        if (comp.metrics.detailPx > 0) detailViews++;
        detailPx += comp.metrics.detailPx;
        mossPx += comp.metrics.mossPx;
        aoPx += comp.metrics.aoPx;
        weatherPx += comp.metrics.weatherPx;
        if (!comp.meta.faces_normal || !comp.meta.faces_px) badNormals++;
        const mw = comp.meta.size[0], mh = comp.meta.size[1];
        const rawLen = atob(D.views[name][String(rot)]).length;
        if (comp.width !== mw || comp.height !== mh ||
            rawLen !== mw * mh || mw <= 0 || mh <= 0) badSizes++;
        const compS = paintProp(name, rot, { snow: true });
        if (compS.metrics.hash !== comp.metrics.hash) snowDiff++;
        delete paintCache[name + ':' + rot + ':0'];
        const compD = paintProp(name, rot, { snow: false });
        if (compD.metrics.hash !== comp.metrics.hash) detFail++;
        hashes.push(comp.metrics.hash);
        badSocks += badSocketGeom(name, comp);
        const aud = comp.meta.audit || {};
        const audSize = aud.size || [0, 0, 0];
        if (LOW_WALLS.indexOf(name) >= 0) {
          if (Math.abs(audSize[2] - 1.27) > 0.001) badLowWall++;
          if (name === 'wall' || name === 'wall_end') {
            const th = Math.min(audSize[0], audSize[1]);
            if (Math.abs(th - 0.35) > 0.001) badLowWall++;
          }
        }
        if (CITY_WALLS.indexOf(name) >= 0 || name === 'gate') {
          if (Math.abs(aud.walkway_z - 4.8) > 0.001) badWalk++;
        }
        const needMerlons = MERLON_NEED[name];
        if (needMerlons != null && aud.merlons !== needMerlons) badMerlon++;
        if (name === 'gate') {
          const xy = [audSize[0], audSize[1]].sort((p, v) => p - v);
          const spec = comp.meta.spec || {};
          if (Math.abs(xy[0] - 2) > 0.001 ||
              Math.abs(xy[1] - 3) > 0.001 ||
              Math.abs(audSize[2] - 5.2) > 0.001 ||
              Math.abs(spec.arch_w - 2) > 0.001 ||
              Math.abs(spec.arch_h - 3.2) > 0.001) badGate++;
          const sp = comp.meta.socket_points || [];
          if (sp.length !== 2) badGateSock++;
          else {
            for (const p of sp) {
              const ax = Math.abs(Math.abs(p[0]) - 1.5);
              const ay = Math.abs(Math.abs(p[1]) - 1.5);
              if (Math.min(ax, ay) > 0.001 ||
                  Math.abs(p[2] - 4.8) > 0.001) badGateSock++;
            }
          }
        }
        const te = TOWER_EXPECT[name];
        if (te) {
          const spec = comp.meta.spec || {};
          const aud2 = comp.meta.audit || {};
          if (!spec.footprint || spec.footprint[0] !== te.fp[0] ||
              spec.footprint[1] !== te.fp[1] ||
              Math.abs(spec.body - te.body) > 0.001 ||
              spec.merlons !== te.merlons ||
              Math.abs(spec.roof - te.roof) > 0.001 ||
              Math.abs(spec.socket - te.socket) > 0.001) badTower++;
          if (aud2.merlons !== te.merlons ||
              Math.abs(aud2.walkway_z - te.walkway) > 0.001) badTower++;
          const hasRoof = !!(comp.meta.faces_px &&
            comp.meta.faces_px['12']);
          const hasSlit = !!(comp.meta.faces_px &&
            comp.meta.faces_px['13']);
          const hasDoor = !!(comp.meta.faces_px &&
            comp.meta.faces_px['1']);
          if (hasRoof !== (te.roof > 0) || !hasSlit || !hasDoor) {
            badTower++;
          }
          const slitPx = comp.metrics.faces[13] || 0;
          const slitFaces = (comp.meta.faces_px['13'] || []).length;
          if (!spec.slits || spec.slits.floors !== te.floors ||
              spec.slits.per_side !== te.slits ||
              slitPx < 200 || slitFaces < 150) {
            badSlits++;
          }
        }
        if (TREES.indexOf(name) >= 0 && compS.metrics.steepSnow < 1) {
          badSteep++;
        }
        if (CONIFERS.indexOf(name) >= 0) {
          const orig = ORIG_CONIFER_SIZE[name];
          const si = rots.indexOf(rot);
          if (!orig || comp.meta.size[0] !== orig[si][0] ||
              comp.meta.size[1] !== orig[si][1]) badCap++;
          const tnz = topNeedleMaxNz(comp.meta);
          if (tnz >= 0.38) badCap++;
          if (tnz > capNz) capNz = tnz;
        }
      }
      const need = EXPECT_DISTINCT[name] || rots.length;
      if (new Set(hashes).size < need) badRot++;
    }
    check(out, expectedViews + ' Ansichten (' + props.length + ' × 4)',
      total === expectedViews && badViews === 0,
      [total, expectedViews, badViews, badSizes]);
    check(out, 'Maskendeckung 100 %', badCoverage === 0, badCoverage);
    check(out, 'Normalen/Polygone vorhanden', badNormals === 0, badNormals);
    const snowProbe = paintProp('tree_oak', 0, { snow: false });
    const snowProbe2 = paintProp('tree_oak', 0, { snow: true });
    check(out, 'Schnee veraendert alle Sprites', snowDiff === expectedViews,
      [snowDiff, expectedViews, snowProbe.metrics.hash,
       snowProbe2.metrics.hash]);
    const a = paintProp('tree_oak', 0, { snow: false });
    delete paintCache['tree_oak:0:0'];
    const b = paintProp('tree_oak', 0, { snow: false });
    check(out, 'Painter-Hash deterministisch', detFail === 0 &&
      a.metrics.hash === b.metrics.hash, [detFail, a.metrics.hash]);
    check(out, 'Rotationen unterscheidbar', badRot === 0, badRot);
    check(out, 'Socket-Geometrie (Module ±0,5, Tor ±1,5, Brücke ±1,0, ' +
      'Turm ±1,0/±1,5, Fahne, Portcullis)', badSocks === 0, badSocks);
    check(out, 'Niedrige Mauer 1,15 + 0,12 m / 0,35 m',
      badLowWall === 0, badLowWall);
    check(out, 'Stadtmauer Wehrgang 4,8 m', badWalk === 0, badWalk);
    check(out, '2 Zinnen/Modul (Stadtmauer)', badMerlon === 0, badMerlon);
    check(out, 'Tor 3x2 m, H 5,2 m, Bogen 2,0x3,2 m',
      badGate === 0, badGate);
    check(out, 'Tor-Sockets 4,8 m', badGateSock === 0, badGateSock);
    check(out, 'Steile Nadel-/Laubflaechen (nz 0.15-0.35) mit Schnee',
      badSteep === 0, badSteep);
    check(out, 'Keine Kappe/Plattform (Original-Kegelspitze)', badCap === 0,
      [badCap, Math.round(capNz * 1000) / 1000]);
    const badForms = [];
    for (const group of TREE_GROUPS) {
      const hs = group.assets.map((n) =>
        paintProp(n, 0, { snow: false }).metrics.hash);
      if (new Set(hs).size !== group.assets.length) badForms.push(group.label);
    }
    check(out, 'Formvielfalt A/B/C je Art (Rot 0)', badForms.length === 0,
      badForms);
    const atBridgeEdge = (p) =>
      (Math.abs(Math.abs(p[0]) - 1) < 0.001 &&
        Math.abs(p[1]) < 0.001) ||
      (Math.abs(Math.abs(p[1]) - 1) < 0.001 && Math.abs(p[0]) < 0.001);
    for (const name of BRIDGES) {
      for (const rot of rots) {
        const m = D.meta[name] && D.meta[name][String(rot)];
        if (!m) { badBridgeSock++; continue; }
        const sp = m.socket_points || [];
        if (name === 'bridge_pier') {
          if (sp.length !== 1 || Math.abs(sp[0][2] - 0.55) > 0.001) {
            badBridgeSock++;
          }
        } else if (name === 'bridge_abutment') {
          if (sp.length !== 2 || !sp.every((p) =>
            atBridgeEdge(p) && Math.abs(p[2] - 0.7) < 0.001)) {
            badBridgeSock++;
          }
        } else if (sp.length !== 4 || !sp.every((p) =>
          atBridgeEdge(p) && Math.abs(p[2] - 0.7) < 0.001)) {
          badBridgeSock++;
        }
      }
    }
    for (const [bw, bl] of [[2, 4], [4, 8], [6, 12], [6, 16]]) {
      const a = bridgeLayout(bw, bl);
      const b = bridgeLayout(bw, bl);
      if (JSON.stringify(a) !== JSON.stringify(b)) badComposer++;
      if (a.cols * 2 !== bw || a.rows * 2 !== bl) badComposer++;
      if (a.cells.length !== a.cols * a.rows) badComposer++;
      for (let j = 0; j < a.rows; j++) {
        const row = a.cells.filter((c) => c.j === j);
        if (row.length !== a.cols) badComposer++;
        for (const c of row) {
          if (bw === 2) {
            if (c.asset !== 'bridge_rail2') badComposer++;
          } else if (c.i === 0) {
            if (c.asset !== 'bridge_rail' || c.rot !== 0) badComposer++;
          } else if (c.i === a.cols - 1) {
            if (c.asset !== 'bridge_rail' || c.rot !== 180) badComposer++;
          } else if (c.asset !== 'bridge_deck') {
            badComposer++;
          }
        }
      }
      if (a.abutments.length !== 2 * a.cols) badComposer++;
      for (const j of [0, a.rows - 1]) {
        for (let i = 0; i < a.cols; i++) {
          if (!a.abutments.some((x) => x.j === j && x.i === i)) {
            badComposer++;
          }
        }
      }
      const wantStations = Math.max(0, bl / 4 - 1);
      if (a.stations.length !== wantStations) badComposer++;
      if (a.piers.length !== wantStations * a.cols) badComposer++;
      for (const p of a.piers) {
        if (a.stations.indexOf(p.m) < 0) badComposer++;
        if (p.i < 0 || p.i >= a.cols) badComposer++;
      }
    }
    const towerEdge = (p, r) =>
      (Math.abs(Math.abs(p[0]) - r) < 0.001 &&
        Math.abs(p[1]) < 0.001) ||
      (Math.abs(Math.abs(p[1]) - r) < 0.001 && Math.abs(p[0]) < 0.001);
    for (const name of TOWERS) {
      const r = name.indexOf('tower_gate') === 0 ? 1.5 : 1.0;
      for (const rot of rots) {
        const m = D.meta[name] && D.meta[name][String(rot)];
        if (!m) { badTowerSock++; continue; }
        const sp = m.socket_points || [];
        if (sp.length !== 4 || !sp.every((p) =>
          towerEdge(p, r) && Math.abs(p[2] - 4.8) < 0.001)) {
          badTowerSock++;
        }
      }
    }
    const FP_EXPECT = { market_stall_1x2: [1, 2], market_stall_2x2: [2, 2],
      market_table: [1, 1], market_scale: [1, 1], market_basket: [1, 1],
      display_veg: [1, 1], display_fish: [1, 1], display_bread: [1, 1],
      market_cross: [1, 1], brazier: [1, 1], lantern: [1, 1],
      wall_torch: [1, 1], puddle: [1, 1], straw_patch: [1, 1],
      dung_patch: [1, 1], clothesline: [1, 2], flower_box: [1, 1] };
    const FP_FIELD = { sheaf: [1, 1], scarecrow: [1, 1], plough: [1, 2],
      harrow: [1, 2], haystack_b: [1, 1], grain_basket: [1, 1],
      scythe: [1, 1], beehive: [1, 1] };
    const FIELD_IDS = { sheaf: [1, 9, 10], scarecrow: [1, 9, 10],
      plough: [1, 4], harrow: [1, 4, 9], haystack_b: [1, 10],
      grain_basket: [1, 10], scythe: [1, 4, 9], beehive: [1, 10] };
    const edgeSocket = (p) =>
      (Math.abs(Math.abs(p[0]) - 0.5) < 0.001 &&
        Math.abs(p[1]) < 0.001) ||
      (Math.abs(Math.abs(p[1]) - 0.5) < 0.001 && Math.abs(p[0]) < 0.001);
    const portSocket = (p) =>
      (Math.abs(Math.abs(p[0]) - 1.0) < 0.001 &&
        Math.abs(p[1]) < 0.001) ||
      (Math.abs(Math.abs(p[1]) - 1.0) < 0.001 &&
        Math.abs(p[0]) < 0.001);
    for (const name of MARKET.concat(STREET)) {
      const m = D.meta[name] && D.meta[name]['0'];
      if (!m) { badMarket++; continue; }
      const spec = m.spec || {};
      const fp = FP_EXPECT[name];
      if (!fp || !spec.footprint || spec.footprint[0] !== fp[0] ||
          spec.footprint[1] !== fp[1]) badMarket++;
    }
    for (const name of FIELD) {
      const m = D.meta[name] && D.meta[name]['0'];
      if (!m) { badField++; continue; }
      const spec = m.spec || {};
      const fp = FP_FIELD[name];
      if (!fp || !spec.footprint || spec.footprint[0] !== fp[0] ||
          spec.footprint[1] !== fp[1]) badField++;
      const faces = m.faces_px || {};
      for (const id of FIELD_IDS[name]) {
        if (id !== 1 && !faces[String(id)]) badFieldIds++;
      }
      if (!faces['1']) badFieldIds++;
      for (const rot of rots) {
        if (!D.meta[name] || !D.meta[name][String(rot)] ||
            !D.views[name] || !D.views[name][String(rot)]) badFieldRot++;
        const c0 = paintProp(name, rot, { snow: false });
        const cs = paintProp(name, rot, { snow: true });
        if (c0.metrics.hash === cs.metrics.hash) badFieldRot++;
      }
      delete paintCache[name + ':0:0'];
      const fd0 = paintProp(name, 0, { snow: false });
      delete paintCache[name + ':0:0'];
      const fd1 = paintProp(name, 0, { snow: false });
      if (fd0.metrics.hash !== fd1.metrics.hash) badFieldRot++;
    }
    for (const name of FLAGS) {
      if (name === 'sign_hanging') continue;
      for (const rot of rots) {
        const m = D.meta[name] && D.meta[name][String(rot)];
        if (!m) { badFlag++; continue; }
        const fp = m.faces_px || {};
        const sp = m.socket_points || [];
        const aud = m.audit || {};
        if (!fp['1'] || !fp['14'] || sp.length !== 1 ||
            !edgeSocket(sp[0]) || aud.size[2] < 2.4) badFlag++;
      }
    }
    for (const rot of rots) {
      const m = D.meta.portcullis && D.meta.portcullis[String(rot)];
      if (!m) { badPort++; continue; }
      const fp = m.faces_px || {};
      const sp = m.socket_points || [];
      const aud = m.audit || {};
      const spec = m.spec || {};
      if (!fp['4'] || !fp['1'] || (fp['4'] || []).length < 20 ||
          Math.abs(Math.max(aud.size[0], aud.size[1]) - 2.0) > 0.01 ||
          Math.abs(aud.size[2] - 2.55) > 0.01 ||
          sp.length !== 2 || !sp.every(portSocket) ||
          !spec.footprint || spec.footprint[0] !== 2 ||
          spec.footprint[1] !== 1) badPort++;
    }
    const idProbe = [
      ['flag_wall', 14], ['flag_gate', 14], ['flag_house', 14],
      ['display_veg', 15], ['display_fish', 15], ['display_bread', 15],
      ['brazier', 16], ['lantern', 16], ['wall_torch', 16],
      ['dung_patch', 17], ['flower_box', 17]
    ];
    for (const [name, id] of idProbe) {
      const m = D.meta[name] && D.meta[name]['0'];
      if (!m || !m.faces_px || !m.faces_px[String(id)]) badNewIds++;
    }
    check(out, 'Markt/Strasse 17 Assets vorhanden / Footprints',
      MARKET.length === 9 && STREET.length === 8 && badMarket === 0,
      [MARKET.length, STREET.length, badMarket]);
    check(out, 'Fahnen-Pole (ID1) + Banner (ID14) je Rotation',
      badFlag === 0, badFlag);
    check(out, 'Portcullis 2x1, Gitter ID4, Sockets ±1,0',
      badPort === 0, badPort);
    check(out, 'Neue IDs 14 Fahne / 15 Auslage / 16 Glut / 17 Erde',
      badNewIds === 0, badNewIds);
    check(out, 'Feld/Ernte 8 Assets vorhanden / Footprints',
      FIELD.length === 8 && badField === 0, [FIELD.length, badField]);
    check(out, 'Feld/Ernte Materialien Holz/Metall/Stoff/Heu',
      badFieldIds === 0, badFieldIds);
    check(out, 'Feld/Ernte 4 Rotationen, Schnee, Determinismus',
      badFieldRot === 0, badFieldRot);
    check(out, 'Scatter 12 + Brücken 5 vorhanden',
      SCATTER.length === 12 && BRIDGES.length === 5 &&
      SCATTER.concat(BRIDGES).every((n) => D.meta[n] && D.meta[n]['0']),
      [SCATTER.length, BRIDGES.length]);
    check(out, 'Brücken-Segmente Sockets ±1,0 / Pfeiler 0,55',
      badBridgeSock === 0, badBridgeSock);
    check(out, 'Composer 2x4, 4x8, 6x12, 6x16',
      badComposer === 0, badComposer);
    check(out, 'Türme vorhanden / Masse / Zinnen / Dach / Schlitze',
      TOWERS.length === 4 && TOWERS.every((n) => D.meta[n] && D.meta[n]['0']) &&
      badTower === 0, [TOWERS.length, badTower]);
    check(out, 'Turm-Sockets ±1,0/±1,5 auf 4,8 m',
      badTowerSock === 0, badTowerSock);
    check(out, 'Schiessscharten ID13 je Rotation sichtbar',
      badSlits === 0, badSlits);
    const frontOrder = isoDrawOrder(compositionItems(
      towerOrderLayout('tower_gate_roof', 'front').items));
    const backOrder = isoDrawOrder(compositionItems(
      towerOrderLayout('tower_gate_roof', 'back').items));
    const towerFront = frontOrder.findIndex((it) =>
      it.asset === 'tower_gate_roof');
    const wallFront = frontOrder.findIndex((it) =>
      it.asset === 'city_wall');
    const towerBack = backOrder.findIndex((it) =>
      it.asset === 'tower_gate_roof');
    let wallBack = -1;
    for (let i = 0; i < backOrder.length; i++) {
      if (backOrder[i].asset === 'city_wall') wallBack = i;
    }
    const orderOk = towerFront >= 0 && wallFront > towerFront &&
      towerBack >= 0 && wallBack < towerBack;
    const probeFront = towerOrderProbe('front');
    const probeBack = towerOrderProbe('back');
    check(out, 'Turm/Mauer Draw-Order (Frontmauer nach Turm)', orderOk,
      [frontOrder.map((it) => it.asset),
        backOrder.map((it) => it.asset)]);
    check(out, 'Turm/Mauer Pixelprobe Front/Back',
      probeFront.ok && probeBack.ok, [probeFront, probeBack]);
    const sunProbe = paintProp('tree_oak', 0, { snow: false });
    const sunBase = sunProbe.index.toRGBA(lut());
    const dayLit = HK.ephem.litRGBA(sunBase, sunProbe.normals,
      HK.ephem.sunFor(12, 172));
    const nightLit = HK.ephem.litRGBA(sunBase, sunProbe.normals,
      HK.ephem.sunFor(23, 172));
    check(out, 'Tag/Nacht unterschiedlich (Sonne/Mond)',
      HK.hashBytes(dayLit) !== HK.hashBytes(nightLit),
      [HK.hashBytes(dayLit), HK.hashBytes(nightLit)]);
    const normalProbe = HK.ephem.normalRGBA(sunProbe.index.data,
      sunProbe.normals, sunProbe.width, sunProbe.height);
    check(out, 'Normal-View RGB vorhanden',
      sunProbe.normals.length === sunProbe.width * sunProbe.height * 3 &&
      HK.hashBytes(normalProbe) !== HK.hashBytes(dayLit),
      [sunProbe.normals.length, HK.hashBytes(normalProbe)]);
    check(out, 'Detail-/AO-Pass (Sockel, Gesims, Moos, Risse)',
      detailViews >= 80 && detailPx > 0 && mossPx > 0 && aoPx > 0 &&
      weatherPx > 0, [detailViews, detailPx, mossPx, aoPx, weatherPx]);
    const openWall = ['well', 'tower_wall', 'tower_wall_roof',
      'tower_gate', 'tower_gate_roof'];
    const openHoles = ['well', 'ladder', 'bridge_rail', 'bridge_rail2',
      'market_stall_1x2', 'market_stall_2x2', 'market_table',
      'market_scale', 'portcullis', 'straw_patch', 'clothesline',
      'plough', 'harrow', 'scythe', 'scarecrow'];
    const audit = {
      normals_bad: 0, sliver: 0, zero_area: 0, duplicate_px: 0, holes: 0,
      faces_gap: 0, uv_missing: 0, depth_bad: 0, roof_px: 0, roof_down: 0,
      roof_slope: 0, wall_px: 0, inner_faces: 0
    };
    let strayHoles = 0;
    for (const name of props) {
      const wall = openWall.indexOf(name) >= 0 ? [] : [3];
      for (const rot of rots) {
        const a = HK.Pipe.auditView(D.meta[name][String(rot)],
          view(name, rot), { roof: [12, 14], wall: wall });
        for (const k of Object.keys(audit)) audit[k] += a[k];
        if (a.holes && openHoles.indexOf(name) < 0) strayHoles += a.holes;
      }
    }
    check(out, 'Normalen normiert (alle Assets)', audit.normals_bad === 0,
      audit.normals_bad);
    check(out, 'Keine Sliver/Nullflaechen', audit.sliver === 0 &&
      audit.zero_area === 0 && audit.duplicate_px === 0,
      [audit.sliver, audit.zero_area, audit.duplicate_px]);
    check(out, 'Dach up (Turm/Awning)', audit.roof_px > 0 &&
      audit.roof_down === 0 && audit.roof_slope > 0,
      [audit.roof_px, audit.roof_down, audit.roof_slope]);
    const pyr = D.meta.tower_wall_roof['0'].faces_normal['12'] || [];
    const pyrGate = D.meta.tower_gate_roof['0'].faces_normal['12'] || [];
    const pyrNz = Math.abs(pyr[0] ? pyr[0][2] : 0);
    const pyrGateNz = Math.abs(pyrGate[0] ? pyrGate[0][2] : 0);
    const pyrOk = pyr.length === 4 && pyrGate.length === 4 &&
      pyr.every((n) => Math.abs(Math.hypot(n[0], n[1], n[2]) - 1) < 1e-4 &&
        Math.abs(Math.abs(n[2]) - pyrNz) < 1e-6) &&
      pyrGate.every((n) => Math.abs(Math.hypot(n[0], n[1], n[2]) - 1) < 1e-4 &&
        Math.abs(Math.abs(n[2]) - pyrGateNz) < 1e-6) &&
      Math.abs(pyrNz - 0.9013) < 1e-3 &&
      Math.abs(pyrGateNz - 0.8638) < 1e-3;
    check(out, 'Turm-Pyramiden-Normale aus Geometrie', pyrOk,
      [pyrNz, pyrGateNz]);
    check(out, 'Kein innerer Face / keine Durchsicht', audit.wall_px > 0 &&
      audit.inner_faces === 0 && audit.faces_gap === 0 &&
      audit.uv_missing === 0 && audit.depth_bad === 0 && strayHoles === 0,
      [audit.wall_px, audit.inner_faces, audit.faces_gap, audit.uv_missing,
       audit.depth_bad, strayHoles]);
    const ok = out.every((o) => o.ok);
    const box = $('selftest');
    box.className = ok ? 'ok' : 'bad';
    box.textContent = out.map((o) =>
      (o.ok ? 'PASS ' : 'FAIL ') + o.name +
      (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : '')).join('\n') +
      '\nPROPS_PREVIEW_' + (ok ? 'OK' : 'FAILED');
    return ok;
  }

  function init() {
    const sel = $('palette');
    for (const p of HK.palettes.list()) {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = p.id + ' ' + p.name;
      if (p.id === state.palette) o.selected = true;
      sel.appendChild(o);
    }
    $('snow').checked = state.snow;
    $('masks').checked = state.masks;
    $('normalView').checked = state.normalView;
    $('time').value = String(state.time);
    $('doy').value = String(state.doy);
    $('timeOut').textContent = state.time.toFixed(1) + ' h';
    $('doyOut').textContent = 'Tag ' + state.doy;
    const zoom = $('zoom');
    if (zoom) {
      zoom.value = String(state.zoom);
      zoom.addEventListener('change', () => {
        state.zoom = Math.max(1, Math.min(3, parseInt(zoom.value, 10) || 1));
        buildGrid();
      });
    }
    sel.addEventListener('change', () => {
      state.palette = sel.value;
      updateStats();
      markDirty();
    });
    $('snow').addEventListener('change', () => {
      state.snow = $('snow').checked; buildGrid();
    });
    $('masks').addEventListener('change', () => {
      state.masks = $('masks').checked;
      writeURL();
      updateStats();
      markDirty();
    });
    $('normalView').addEventListener('change', () => {
      state.normalView = $('normalView').checked;
      writeURL();
      updateStats();
      markDirty();
    });
    $('time').addEventListener('input', () => {
      state.time = parseFloat($('time').value) || 0;
      $('timeOut').textContent = state.time.toFixed(1) + ' h';
      writeURL();
      updateStats();
      markDirty();
    });
    $('doy').addEventListener('input', () => {
      state.doy = parseInt($('doy').value, 10) || 172;
      $('doyOut').textContent = 'Tag ' + state.doy;
      writeURL();
      updateStats();
      markDirty();
    });
    $('rebuild').addEventListener('click', buildGrid);
    buildGrid();
    if (state.selftest) selftest();
  }

  window.HK_PROPS = { paintProp: paintProp, state: state, selftest: selftest };
  if (!window.HK_VIEWER) init();
})();
