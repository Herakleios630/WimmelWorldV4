(function () {
  'use strict';

  const N = 80;
  const STREET = 1, GRASS = 2, STONE = 3, GARDEN = 4, PATH = 5, HOUSE = 6;
  const XB = [{ x: 2, w: 24 }, { x: 28, w: 24 }, { x: 54, w: 24 }];
  const YB = [{ y: 2, h: 24 }, { y: 28, h: 24 }, { y: 54, h: 24 }];
  const $ = (id) => document.getElementById(id);
  const canvas = $('view');
  const ctx = canvas.getContext('2d');
  const q = new URLSearchParams(location.search);

  const state = {
    seed: q.get('seed') != null ? (parseInt(q.get('seed'), 10) || 7) : 7,
    view: q.get('view') === 'top' ? 'top' : 'iso',
    doors: q.get('doors') !== '0',
    plots: q.get('plots') !== '0',
    grid: q.get('grid') === '1',
    selftest: q.get('selftest') === '1'
  };

  function hashString(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function rng32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildCity(seed) {
    const t0 = performance.now();
    const tiles = new Uint8Array(N * N).fill(STREET);
    const blocks = [];
    const houses = [];
    const doors = [];
    const trees = [];
    const occupancy = new Uint8Array(N * N);
    const rng = rng32(seed * 7919 + 13);

    for (const xb of XB) {
      for (const yb of YB) {
        blocks.push({ x: xb.x, y: yb.y, w: xb.w, h: yb.h });
      }
    }
    for (const b of blocks) {
      for (let y = b.y; y < b.y + b.h; y++) {
        for (let x = b.x; x < b.x + b.w; x++) tiles[y * N + x] = GARDEN;
      }
    }

    const plaza = blocks[4];
    for (let y = plaza.y; y < plaza.y + plaza.h; y++) {
      for (let x = plaza.x; x < plaza.x + plaza.w; x++) tiles[y * N + x] = STONE;
    }

    const houseBlocks = blocks.filter((b) => b !== plaza);
    let overlaps = 0, covered = 0, frontage = 0;
    let rowHouses = 0, gardenHouses = 0, lHouses = 0;

    const setPath = (x, y) => {
      if (x < 0 || y < 0 || x >= N || y >= N) return false;
      tiles[y * N + x] = PATH;
      return true;
    };

    for (const b of houseBlocks) {
      const style = rng() < 0.55 ? 'row' : 'garden';
      const twoRows = rng() < (style === 'row' ? 0.35 : 0.55);
      const dirs = twoRows ? [-1, 1] : [rng() < 0.5 ? -1 : 1];
      for (const dir of dirs) {
        const margin = rng() < 0.5 ? 1 : 0;
        const setback = style === 'row' ? 0 : 1 + Math.floor(rng() * 2);
        const availEnd = b.x + b.w - margin;
        let x = b.x + margin;
        while (x + 4 <= availEnd) {
          let w = style === 'row'
            ? 4 + Math.floor(rng() * 3)
            : 5 + Math.floor(rng() * 2);
          if (x + w > availEnd) w = availEnd - x;
          if (w < 3) break;
          const gap = style === 'row' ? (rng() < 0.18 ? 1 : 0) : 1;
          if (x + w > availEnd) break;
          const isL = style === 'garden' && w === 6 && rng() < 0.28;
          const type = style === 'row' ? 'row' : (isL ? 'L' : 'garden');
          const y0 = dir < 0
            ? b.y + setback
            : b.y + b.h - setback - 6;
          const frontY = dir < 0 ? y0 : y0 + 5;
          const doorX = x + Math.floor(w / 2);
          const pathTiles = [];
          if (dir < 0) {
            for (let py = b.y; py < y0; py++) pathTiles.push({ x: doorX, y: py });
          } else {
            for (let py = frontY + 1; py < b.y + b.h; py++) {
              pathTiles.push({ x: doorX, y: py });
            }
          }
          for (const pt of pathTiles) setPath(pt.x, pt.y);
          const door = {
            x: doorX, y: frontY, dir: [0, dir], path: pathTiles,
            street: { x: doorX, y: dir < 0 ? b.y - 1 : b.y + b.h }
          };
          doors.push(door);
          const cells = [];
          if (type === 'L') {
            for (let ly = 0; ly < 6; ly++) {
              for (let lx = 0; lx < 6; lx++) {
                const court = lx >= 3 && (dir < 0 ? ly >= 3 : ly < 3);
                if (court) continue;
                const frontWing = dir < 0 ? ly < 3 : ly >= 3;
                cells.push({ x: x + lx, y: y0 + ly, h: frontWing ? 4.8 : 2.4 });
              }
            }
          } else {
            for (let ly = 0; ly < 6; ly++) {
              for (let lx = 0; lx < w; lx++) {
                cells.push({ x: x + lx, y: y0 + ly, h: 4.8 });
              }
            }
          }
          for (const c of cells) {
            if (occupancy[c.y * N + c.x]) overlaps++;
            occupancy[c.y * N + c.x] = 1;
            tiles[c.y * N + c.x] = HOUSE;
          }
          houses.push({
            id: houses.length, type: type, x: x, y: y0, w: w, h: 6,
            front: { x: x, y: frontY, w: w, dir: [0, dir] },
            door: door, cells: cells
          });
          if (type === 'row') rowHouses++;
          else if (type === 'L') lHouses++;
          else gardenHouses++;
          covered += w;
          x += w + gap;
        }
        frontage += b.w;
      }

      let treeTries = 0, treesAdded = 0;
      const wantTrees = 2 + Math.floor(rng() * 2);
      while (treesAdded < wantTrees && treeTries < 80) {
        treeTries++;
        const tx = b.x + 1 + Math.floor(rng() * (b.w - 2));
        const ty = b.y + 1 + Math.floor(rng() * (b.h - 2));
        if (tiles[ty * N + tx] !== GARDEN) continue;
        if (occupancy[ty * N + tx]) continue;
        trees.push({ x: tx, y: ty });
        treesAdded++;
      }
    }

    let streetTiles = 0, gardenTiles = 0, blockTiles = 0;
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] === STREET) streetTiles++;
      if (tiles[i] === GARDEN) gardenTiles++;
    }
    for (const b of blocks) blockTiles += b.w * b.h;
    let invalidDoors = 0;
    const badDoors = [];
    for (const d of doors) {
      const streetOk = d.street.x >= 0 && d.street.y >= 0 &&
        d.street.x < N && d.street.y < N &&
        tiles[d.street.y * N + d.street.x] === STREET;
      let pathOk = true;
      for (const pt of d.path) {
        if (pt.x < 0 || pt.y < 0 || pt.x >= N || pt.y >= N ||
            tiles[pt.y * N + pt.x] !== PATH) pathOk = false;
      }
      const p0 = d.path.length ? d.path[0] : null;
      const p1 = d.path.length ? d.path[d.path.length - 1] : null;
      const near = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
      const doorAdj = !d.path.length
        ? near({ x: d.x, y: d.y }, d.street)
        : (near(p0, { x: d.x, y: d.y }) || near(p1, { x: d.x, y: d.y }));
      const streetAdj = !d.path.length
        ? near({ x: d.x, y: d.y }, d.street)
        : (near(p0, d.street) || near(p1, d.street));
      const adjacent = doorAdj && streetAdj;
      if (!streetOk || !pathOk || !adjacent) { invalidDoors++; badDoors.push({
        x: d.x, y: d.y, dir: d.dir, street: d.street, path: d.path,
        streetOk: streetOk, pathOk: pathOk, adjacent: adjacent
      }); }
    }
    const hash = hashString(JSON.stringify({
      b: blocks, h: houses.map((h) => [h.type, h.x, h.y, h.door]),
      t: trees, p: plaza, m: Array.from(tiles)
    }));
    return {
      tiles: tiles, blocks: blocks, houses: houses, doors: doors,
      trees: trees, plaza: plaza,
      kpis: {
        houses: houses.length, rowHouses: rowHouses,
        gardenHouses: gardenHouses, lHouses: lHouses,
        streetTiles: streetTiles, frontStreetPerHouse: 6,
        frontCoverage: covered / Math.max(1, frontage),
        gardenFraction: gardenTiles / Math.max(1, blockTiles),
        overlaps: overlaps, invalidDoors: invalidDoors, badDoors: badDoors,
        buildMs: performance.now() - t0, hash: hash
      },
      data: { seed: seed, tiles: Array.from(tiles), blocks: blocks,
        houses: houses, doors: doors, trees: trees, plaza: plaza }
    };
  }

  let city = buildCity(state.seed);

  function resize() {
    const w = canvas.clientWidth || 900;
    const h = canvas.clientHeight || 700;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawTop() {
    const w = canvas.width, h = canvas.height;
    const scale = Math.min(w, h) / (N + 2);
    const ox = (w - scale * N) / 2;
    const oy = (h - scale * N) / 2;
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, w, h);
    const colors = {
      [STREET]: '#4b5158', [GRASS]: '#2f5a2e',
      [STONE]: '#7b8088', [GARDEN]: '#3f6b3f', [PATH]: '#9a7a4a',
      [HOUSE]: '#5a4a3a'
    };
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        ctx.fillStyle = colors[city.tiles[y * N + x]] || '#101216';
        ctx.fillRect(ox + x * scale, oy + y * scale, scale + 0.2, scale + 0.2);
      }
    }
    if (state.grid) {
      ctx.strokeStyle = 'rgba(255,255,255,.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= N; i += 4) {
        ctx.beginPath();
        ctx.moveTo(ox + i * scale, oy);
        ctx.lineTo(ox + i * scale, oy + N * scale);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ox, oy + i * scale);
        ctx.lineTo(ox + N * scale, oy + i * scale);
        ctx.stroke();
      }
    }
    for (const tree of city.trees) {
      ctx.fillStyle = '#204d22';
      ctx.beginPath();
      ctx.arc(ox + (tree.x + 0.5) * scale, oy + (tree.y + 0.5) * scale,
        Math.max(2, scale * 0.65), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const house of city.houses) {
      const col = house.type === 'L' ? '#d39a55'
        : (house.type === 'row' ? '#c27a3f' : '#c8965a');
      for (const c of house.cells) {
        ctx.fillStyle = c.h > 3 ? col : '#a98050';
        ctx.fillRect(ox + c.x * scale, oy + c.y * scale,
          scale + 0.2, scale + 0.2);
      }
    }
    if (state.doors) {
      ctx.fillStyle = '#ffd76a';
      for (const d of city.doors) {
        ctx.fillRect(ox + (d.x + 0.15) * scale, oy + (d.y + 0.05) * scale,
          scale * 0.7, scale * 0.55);
      }
    }
    const pcx = ox + (city.plaza.x + city.plaza.w / 2) * scale;
    const pcy = oy + (city.plaza.y + city.plaza.h / 2) * scale;
    ctx.fillStyle = '#3c6d8c';
    ctx.beginPath();
    ctx.arc(pcx, pcy, scale * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function iso(x, y, z, scale, cx, cy) {
    return [cx + (x - y) * scale,
      cy + ((x + y) - N) * scale * 0.5 - z * scale * 0.55];
  }

  function poly(pts, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawIso() {
    const w = canvas.width, h = canvas.height;
    const scale = Math.min(w / (N * 2.1), (h - 40) / (N * 0.86));
    const cx = w * 0.5, cy = h * 0.5;
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, w, h);
    const colors = {
      [STREET]: '#4b5158', [GRASS]: '#2f5a2e',
      [STONE]: '#7b8088', [GARDEN]: '#3f6b3f', [PATH]: '#9a7a4a',
      [HOUSE]: '#5a4a3a'
    };
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const t = city.tiles[y * N + x];
        const a = iso(x, y, 0, scale, cx, cy);
        const b = iso(x + 1, y, 0, scale, cx, cy);
        const c = iso(x + 1, y + 1, 0, scale, cx, cy);
        const d = iso(x, y + 1, 0, scale, cx, cy);
        poly([a, b, c, d], colors[t] || '#101216',
          state.grid ? 'rgba(0,0,0,.16)' : null);
      }
    }
    if (state.grid) {
      ctx.strokeStyle = 'rgba(255,255,255,.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= N; i += 4) {
        const a = iso(i, 0, 0, scale, cx, cy);
        const b = iso(i, N, 0, scale, cx, cy);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        const c = iso(0, i, 0, scale, cx, cy);
        const d = iso(N, i, 0, scale, cx, cy);
        ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
        ctx.stroke();
      }
    }
    if (state.plots) {
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (city.tiles[y * N + x] !== GARDEN) continue;
          const a = iso(x, y, 0.05, scale, cx, cy);
          const b = iso(x + 1, y, 0.05, scale, cx, cy);
          const c = iso(x + 1, y + 1, 0.05, scale, cx, cy);
          const d = iso(x, y + 1, 0.05, scale, cx, cy);
          poly([a, b, c, d], 'rgba(130,210,110,.25)', null);
        }
      }
    }
    for (const tree of city.trees) {
      const top = iso(tree.x + 0.5, tree.y + 0.5, 2.0, scale, cx, cy);
      const base = iso(tree.x + 0.5, tree.y + 0.5, 0.0, scale, cx, cy);
      ctx.strokeStyle = '#5a3a20';
      ctx.lineWidth = Math.max(1, scale * 0.18);
      ctx.beginPath(); ctx.moveTo(base[0], base[1]);
      ctx.lineTo(top[0], top[1]); ctx.stroke();
      ctx.fillStyle = '#2f6b2e';
      ctx.beginPath();
      ctx.arc(top[0], top[1], Math.max(2, scale * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
    const cells = [];
    for (const house of city.houses) {
      for (const c of house.cells) cells.push({ c: c, house: house });
    }
    cells.sort((a, b) =>
      (a.c.x + a.c.y) - (b.c.x + b.c.y) || a.c.h - b.c.h);
    const occ = new Uint8Array(N * N);
    for (const h of city.houses) for (const c of h.cells) occ[c.y * N + c.x] = c.h;
    for (const item of cells) {
      const c = item.c, house = item.house;
      const base = house.type === 'L' ? '#d39a55'
        : (house.type === 'row' ? '#c27a3f' : '#c8965a');
      const side = house.type === 'L' ? '#9b6a35'
        : (house.type === 'row' ? '#8e5729' : '#956c3c');
      const top = house.type === 'L' ? '#e3ad67'
        : (house.type === 'row' ? '#d18a4a' : '#d9a667');
      const z = c.h;
      const a = iso(c.x, c.y, z, scale, cx, cy);
      const b = iso(c.x + 1, c.y, z, scale, cx, cy);
      const cc = iso(c.x + 1, c.y + 1, z, scale, cx, cy);
      const d = iso(c.x, c.y + 1, z, scale, cx, cy);
      const b0 = iso(c.x + 1, c.y, 0, scale, cx, cy);
      const c0 = iso(c.x + 1, c.y + 1, 0, scale, cx, cy);
      const d0 = iso(c.x, c.y + 1, 0, scale, cx, cy);
      const south = c.y + 1 < N ? occ[(c.y + 1) * N + c.x] : 0;
      if (south < z) poly([d, cc, c0, d0], side, null);
      const east = c.x + 1 < N ? occ[c.y * N + c.x + 1] : 0;
      if (east < z) poly([b, cc, c0, b0], side, null);
      poly([a, b, cc, d], top, null);
    }
    if (state.doors) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = Math.max(2, scale * 0.4);
      for (const d of city.doors) {
        const a = iso(d.x + 0.15, d.y + (d.dir[1] > 0 ? 1 : 0), 0.05,
          scale, cx, cy);
        const b = iso(d.x + 0.85, d.y + (d.dir[1] > 0 ? 1 : 0), 0.05,
          scale, cx, cy);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
    }
    const p = city.plaza;
    const wx = iso(p.x + p.w / 2, p.y + p.h / 2, 0.2, scale, cx, cy);
    ctx.fillStyle = '#3c6d8c';
    ctx.beginPath();
    ctx.arc(wx[0], wx[1], Math.max(3, scale * 1.2), 0, Math.PI * 2);
    ctx.fill();
  }

  function render() {
    resize();
    if (state.view === 'top') drawTop(); else drawIso();
    const k = city.kpis;
    $('hud').textContent =
      'seed        ' + state.seed + '\n' +
      'houses      ' + k.houses + '  ·  Reihe ' + k.rowHouses +
      '  ·  Garten ' + k.gardenHouses + '  ·  L ' + k.lHouses + '\n' +
      'front cover ' + (k.frontCoverage * 100).toFixed(1) + ' %\n' +
      'Garten      ' + (k.gardenFraction * 100).toFixed(1) + ' % der Blockfläche\n' +
      'Türen       ' + (k.invalidDoors ? k.invalidDoors + ' ungültig' : 'alle an Straße') + '\n' +
      'overlaps    ' + k.overlaps + '\n' +
      'build       ' + k.buildMs.toFixed(2) + ' ms  ·  hash ' + k.hash;
    $('legend').textContent =
      'Straße · Garten · Pfad · Platz\nReihe · Gartenhaus · L-Haus\n' +
      'gelb: door_tile → Pfad/Straße\nISO: schematische Blöcke';
  }

  function rebuild() {
    state.seed = parseInt($('seed').value, 10) || 7;
    city = buildCity(state.seed);
    render();
    if (state.selftest) selftest();
  }

  function check(list, name, ok, detail) {
    list.push({ name: name, ok: !!ok, detail: detail });
  }

  function selftest() {
    const out = [];
    const a = buildCity(state.seed);
    const b = buildCity(state.seed);
    check(out, 'Determinismus', a.kpis.hash === b.kpis.hash, a.kpis.hash);
    check(out, '30–60 Häuser', a.kpis.houses >= 30 && a.kpis.houses <= 60,
      a.kpis.houses);
    check(out, 'Reihenhäuser vorhanden', a.kpis.rowHouses > 0,
      a.kpis.rowHouses);
    check(out, 'Gartenhäuser vorhanden', a.kpis.gardenHouses > 0,
      a.kpis.gardenHouses);
    check(out, 'L-Häuser vorhanden', a.kpis.lHouses > 0, a.kpis.lHouses);
    check(out, 'Keine Überlappungen', a.kpis.overlaps === 0, a.kpis.overlaps);
    check(out, 'Türen an Pfad/Straße', a.kpis.invalidDoors === 0,
      [a.kpis.invalidDoors, a.kpis.badDoors]);
    check(out, 'Gartenanteil >= 20 %', a.kpis.gardenFraction >= 0.20,
      a.kpis.gardenFraction);
    check(out, 'Build < 100 ms', a.kpis.buildMs < 100, a.kpis.buildMs);
    const ok = out.every((o) => o.ok);
    const box = $('selftest');
    box.className = ok ? 'ok' : 'bad';
    box.textContent = out.map((o) =>
      (o.ok ? 'PASS ' : 'FAIL ') + o.name +
      (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : '')).join('\n') +
      '\nCITY_PREVIEW_' + (ok ? 'OK' : 'FAILED');
    return ok;
  }

  $('seed').value = String(state.seed);
  $('rebuild').addEventListener('click', rebuild);
  $('isoBtn').addEventListener('click', () => { state.view = 'iso'; render(); });
  $('topBtn').addEventListener('click', () => { state.view = 'top'; render(); });
  $('doorsBtn').addEventListener('click', () => {
    state.doors = !state.doors;
    $('doorsBtn').textContent = state.doors ? 'Türen an' : 'Türen aus';
    render();
  });
  $('plotsBtn').addEventListener('click', () => {
    state.plots = !state.plots;
    $('plotsBtn').textContent = state.plots ? 'Gärten an' : 'Gärten aus';
    render();
  });
  $('gridBtn').addEventListener('click', () => {
    state.grid = !state.grid;
    $('gridBtn').textContent = state.grid ? 'Raster an' : 'Raster aus';
    render();
  });
  $('jsonBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(city.data, null, 2)],
      { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'city_' + state.seed + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  window.addEventListener('resize', render);

  render();
  if (state.selftest) selftest();
})();
