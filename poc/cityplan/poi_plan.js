(function () {
  'use strict';

  const CORE = window.POI_CORE;
  const TIERS = CORE.TIERS;
  const CATALOG = CORE.CATALOG;
  const ORDER = CORE.ORDER;
  const tierRank = CORE.tierRank;
  const selectPois = CORE.selectPois;
  const q = new URLSearchParams(location.search);
  const $ = (id) => document.getElementById(id);
  const canvas = $('preview');
  const ctx = canvas.getContext('2d');
  const state = {
    seed: q.get('seed') != null ? (parseInt(q.get('seed'), 10) || 7) : 7,
    tier: TIERS[q.get('tier')] ? q.get('tier') : 'stadt',
    height: q.get('height') === '1' || q.get('debug') === '1',
    selftest: q.get('selftest') === '1'
  };

  const H_COLORS = ['#2d5c82', '#57705a', '#648f4c', '#9a8f52', '#8f8478'];
  const H_NAMES = ['Wasser', 'Sumpf', 'Ebene', 'Hügel', 'Fels'];

  function resize() {
    const w = canvas.clientWidth || 900;
    const h = canvas.clientHeight || 620;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function fit(plan) {
    const pad = 34;
    const s = Math.min((canvas.width - pad * 2) / plan.w,
      (canvas.height - pad * 2) / plan.h);
    return { s, ox: (canvas.width - plan.w * s) / 2,
      oy: (canvas.height - plan.h * s) / 2 };
  }

  function drawHeight(plan, view) {
    const f = plan.heightField;
    const cell = f.cell * view.s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.ox, view.oy, plan.w * view.s, plan.h * view.s);
    ctx.clip();
    for (let gy = 0; gy < f.h; gy++) {
      for (let gx = 0; gx < f.w; gx++) {
        const i = gy * f.w + gx;
        const level = f.heightLevel[i];
        ctx.fillStyle = H_COLORS[level];
        ctx.globalAlpha = 0.86;
        ctx.fillRect(view.ox + gx * cell, view.oy + gy * cell,
          cell + 0.4, cell + 0.4);
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(20,26,20,.35)';
    for (let gy = 0; gy < f.h; gy++) {
      for (let gx = 0; gx < f.w; gx++) {
        const i = gy * f.w + gx;
        if (gx + 1 < f.w && f.heightLevel[i] !==
            f.heightLevel[i + 1]) {
          const x = view.ox + (gx + 1) * cell;
          ctx.beginPath();
          ctx.moveTo(x, view.oy + gy * cell);
          ctx.lineTo(x, view.oy + (gy + 1) * cell);
          ctx.stroke();
        }
        if (gy + 1 < f.h && f.heightLevel[i] !==
            f.heightLevel[i + f.w]) {
          const y = view.oy + (gy + 1) * cell;
          ctx.beginPath();
          ctx.moveTo(view.ox + gx * cell, y);
          ctx.lineTo(view.ox + (gx + 1) * cell, y);
          ctx.stroke();
        }
      }
    }
    for (let gy = 0; gy < f.h; gy++) {
      for (let gx = 0; gx < f.w; gx++) {
        const i = gy * f.w + gx;
        if (!f.cliff[i]) continue;
        ctx.strokeStyle = 'rgba(255,120,90,.55)';
        ctx.beginPath();
        ctx.arc(view.ox + (gx + 0.5) * cell,
          view.oy + (gy + 0.5) * cell, cell * 0.18, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    const lx = view.ox + 8;
    let ly = view.oy + 8;
    ctx.fillStyle = 'rgba(11,13,16,.72)';
    ctx.fillRect(lx - 4, ly - 4, 128, 82);
    ctx.font = '11px Consolas, monospace';
    for (let level = 0; level < 5; level++) {
      ctx.fillStyle = H_COLORS[level];
      ctx.fillRect(lx, ly, 14, 11);
      ctx.strokeStyle = 'rgba(0,0,0,.5)';
      ctx.strokeRect(lx, ly, 14, 11);
      ctx.fillStyle = '#e8f0f8';
      ctx.fillText(level + ' ' + H_NAMES[level], lx + 20, ly + 9);
      ly += 15;
    }
  }

  function drawWall(plan, view) {
    if (!plan.wallPoly) return;
    const pts = plan.wallPoly.map(p => ({
      x: view.ox + p.x * plan.w * view.s,
      y: view.oy + p.y * plan.h * view.s
    }));
    ctx.strokeStyle = state.height ? '#e8d8b0' : '#8f8a80';
    ctx.lineWidth = Math.max(3, view.s * 0.65);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (!i) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = state.height ? 'rgba(90,130,90,.08)' :
      'rgba(80,120,80,.22)';
    ctx.fill();
    ctx.fillStyle = '#f0d89a';
    ctx.font = '10px Consolas, monospace';
    for (const g of plan.gates) {
      const x = view.ox + g.x * plan.w * view.s;
      const y = view.oy + g.y * plan.h * view.s;
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillText(g.name, x + 7, y + 3);
    }
  }

  function draw(showHeight) {
    resize();
    const plan = selectPois(state.seed, state.tier);
    const view = fit(plan);
    const w = canvas.width, h = canvas.height;
    const s = view.s, ox = view.ox, oy = view.oy;
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#395a33';
    ctx.fillRect(ox, oy, plan.w * s, plan.h * s);
    if (showHeight) drawHeight(plan, view);
    if (!showHeight && plan.river) {
      ctx.fillStyle = '#2d5c82';
      const ry = oy + plan.h * 0.93 * s;
      ctx.fillRect(ox, ry, plan.w * s, plan.h * 0.07 * s);
    }
    drawWall(plan, view);
    if (!showHeight) {
      const sectors = [
        ['center', 0.28, 0.28, 0.44, 0.44],
        ['nw', 0.08, 0.06, 0.36, 0.34],
        ['ne', 0.56, 0.06, 0.36, 0.34],
        ['sw', 0.08, 0.56, 0.36, 0.34],
        ['se', 0.56, 0.56, 0.36, 0.34]
      ];
      ctx.strokeStyle = 'rgba(230,230,220,.08)';
      ctx.lineWidth = 1;
      for (const sct of sectors) {
        ctx.strokeRect(ox + sct[1] * plan.w * s,
          oy + sct[2] * plan.h * s, sct[3] * plan.w * s,
          sct[4] * plan.h * s);
      }
    }
    const markers = [];
    for (let i = 0; i < plan.pois.length; i++) {
      const poi = plan.pois[i];
      const x = ox + poi.anchor.x * plan.w * s;
      const y = oy + poi.anchor.y * plan.h * s;
      const rw = poi.close.w * s;
      const rh = poi.close.h * s;
      const rx = x - rw / 2, ry = y - rh / 2;
      const tint = poi.closeKind === 'close' ?
        'rgba(123,111,134,.14)' : poi.closeKind === 'garden' ?
          'rgba(108,154,82,.14)' : 'rgba(178,161,124,.14)';
      const edge = poi.closeKind === 'close' ? '#7b6f86' :
        poi.closeKind === 'garden' ? '#6c9a52' : '#b2a17c';
      ctx.fillStyle = tint;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);
      const bw = poi.w * s, bh = poi.h * s;
      const bx = x - bw / 2, by = y - bh / 2;
      ctx.fillStyle = 'rgba(240,226,196,.2)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = poi.primary ? '#ffd76a' : '#e9e2cf';
      ctx.lineWidth = poi.primary ? 2 : 1;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = poi.primary ? '#ffd76a' : '#e9e2cf';
      ctx.beginPath();
      ctx.arc(x, y, poi.primary ? s * 0.9 : s * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1a1812';
      ctx.lineWidth = 2;
      ctx.stroke();
      markers.push({ poi, x, y });
    }
    ctx.font = '11px Consolas, monospace';
    const placed = [];
    if (showHeight) {
      placed.push({ x: ox + 4, y: oy + 4, w: 132, h: 88 });
    }
    for (const m of markers) {
      const text = CATALOG[m.poi.type].name + ' h' + m.poi.heightLevel;
      const tw = ctx.measureText(text).width;
      const candidates = [
        { x: m.x + s * 0.9, y: m.y + 4 },
        { x: m.x - tw - s * 0.9, y: m.y + 4 },
        { x: m.x + s * 0.9, y: m.y - 10 },
        { x: m.x - tw - s * 0.9, y: m.y - 10 },
        { x: m.x - tw / 2, y: m.y - s * 1.2 },
        { x: m.x - tw / 2, y: m.y + s * 1.2 + 10 },
        { x: m.x + s * 0.9, y: m.y + 20 },
        { x: m.x - tw - s * 0.9, y: m.y + 20 }
      ];
      let pick = null;
      for (const c of candidates) {
        const tx = Math.max(ox + 2,
          Math.min(ox + plan.w * s - tw - 2, c.x));
        const ty = Math.max(oy + 12,
          Math.min(oy + plan.h * s - 2, c.y));
        const rect = { x: tx - 3, y: ty - 10, w: tw + 6, h: 13 };
        const hit = placed.some(q => !(rect.x + rect.w < q.x ||
          q.x + q.w < rect.x || rect.y + rect.h < q.y ||
          q.y + q.h < rect.y));
        if (!hit) { pick = { tx, ty, rect }; break; }
      }
      if (!pick) {
        const tx = Math.max(ox + 2,
          Math.min(ox + plan.w * s - tw - 2, m.x + s * 0.9));
        const ty = Math.max(oy + 12,
          Math.min(oy + plan.h * s - 2, m.y + 4));
        pick = { tx, ty,
          rect: { x: tx - 3, y: ty - 10, w: tw + 6, h: 13 } };
      }
      placed.push(pick.rect);
      ctx.fillStyle = 'rgba(11,13,16,.78)';
      ctx.fillRect(pick.rect.x, pick.rect.y, pick.rect.w, pick.rect.h);
      ctx.strokeStyle = 'rgba(240,226,196,.3)';
      ctx.lineWidth = 1;
      ctx.strokeRect(pick.rect.x, pick.rect.y, pick.rect.w,
        pick.rect.h);
      ctx.fillStyle = m.poi.primary ? '#ffd76a' : '#f0e2c4';
      ctx.fillText(text, pick.tx, pick.ty);
    }
    ctx.fillStyle = '#dce6f2';
    ctx.font = '13px Consolas, monospace';
    ctx.fillText(plan.tierName + '  ·  Seed ' + state.seed +
      '  ·  ' + plan.houses[0] + '–' + plan.houses[1] + ' Häuser' +
      '  ·  ' + plan.pois.length + ' POIs' +
      (plan.river ? '  ·  Fluss' : '') +
      (showHeight ? '  ·  Höhen-Debug' : ''), ox, oy - 10);
    drawTable(plan);
    return plan;
  }

  function drawTable(plan) {
    const rows = plan.pois.map((p) => {
      const extra = (p.close.w > p.w || p.close.h > p.h) ?
        ' +' + p.close.w + '×' + p.close.h : '';
      const size = p.w + '×' + p.h + extra;
      return (p.primary ? '★ ' : '  ') +
        CATALOG[p.type].name.padEnd(14) + size.padEnd(21) +
        p.sector.padEnd(10) + 'h' + p.heightLevel;
    });
    $('listbody').textContent = rows.join('\n') +
      '\n\nPrimär: ' + CATALOG[plan.primary.type].name +
      '\nMärkte: Haupt ' + plan.counts.marketMain + ' + Neben ' +
      plan.counts.marketSide +
      '\nKult: ' + plan.counts.worship + ' (' + plan.faith + ')' +
      '\nKlöster: ' + plan.counts.monastery +
      '\nBurg/Kathedrale: ' + plan.counts.castle + '/' +
      plan.counts.cathedral +
      '\nHafen: ' + plan.counts.harbor +
      '\nBudget übrig: ' + plan.budgetLeft;
    $('stats').textContent =
      'Tier: ' + plan.tierName + '\n' +
      'Karte: ' + plan.w + '×' + plan.h + '  ·  Häuser ' +
      plan.houses[0] + '–' + plan.houses[1] + '\n' +
      'Mauer: ' + (plan.wall ? 'ja' : 'nein') + '  ·  Fluss: ' +
      (plan.river ? 'ja' : 'nein') + '\n' +
      'Glaube: ' + plan.faith + '  ·  Bischofssitz: ' +
      (plan.bishopSeat ? 'ja' : 'nein') + '\n' +
      'POIs: ' + plan.pois.length + '  ·  Primär ' +
      CATALOG[plan.primary.type].name + '\n' +
      'Höhe: max ' + plan.heightGrid.cell + '-m-Raster, bebaubar h' +
      plan.maxBuildableLevel + '\n' +
      'Footprint: Kit + Close/Platz reserviert\n' +
      'Hash: ' + plan.hash;
  }

  function check(list, name, ok, detail) {
    list.push({ name: name, ok: !!ok, detail: detail });
  }

  function sameHeight(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a.heightLevel[i] !== b.heightLevel[i]) return false;
    }
    return true;
  }

  function polyContains(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const hit = ((yi > y) !== (yj > y)) &&
        (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }

  function selftest() {
    const out = [];
    let det = true, primaryBad = 0, marketBad = 0, countBad = 0;
    let dupBad = 0, faithBad = 0, heightDetBad = 0, heightExpBad = 0;
    let castleBad = 0, marketPosBad = 0, waterBad = 0;
    let closeBad = 0, sizeBad = 0;
    let insideBad = 0, outsideBad = 0, overlapBad = 0, pmBad = 0;
    const alts = {};
    const limit = 80;
    const kit = CORE.CATALOG;
    const kitBad = !(kit.chapel.dims[0] === 3 && kit.chapel.dims[1] === 6 &&
      kit.church.dims[0] === 8 && kit.church.dims[1] === 10 &&
      kit.market.footprint.indexOf('20×20–30×30') >= 0 &&
      kit.sidemarket.footprint.indexOf('10×10–14×14') >= 0 &&
      kit.castle.footprint.indexOf('Keep 5×5') >= 0 &&
      kit.castle.dims[0] === 13 && kit.castle.dims[1] === 14 &&
      kit.cathedral.footprint.indexOf('12×24') >= 0 &&
      kit.cathedral.dims[0] === 16 && kit.cathedral.dims[1] === 24 &&
      kit.monastery.dims[0] === 12 && kit.monastery.dims[1] === 16 &&
      kit.guildhall.dims[0] === 6 && kit.guildhall.dims[1] === 8 &&
      kit.marketHall.dims[0] === 8 && kit.marketHall.dims[1] === 12 &&
      kit.townhall.dims[0] === 8 && kit.townhall.dims[1] === 10 &&
      kit.inn.dims[0] === 6 && kit.inn.dims[1] === 8 &&
      kit.hospital.dims[0] === 11 && kit.hospital.dims[1] === 12 &&
      kit.bathhouse.dims[0] === 5 && kit.bathhouse.dims[1] === 7 &&
      kit.granary.dims[0] === 6 && kit.granary.dims[1] === 8 &&
      kit.warehouse.dims[0] === 8 && kit.warehouse.dims[1] === 12 &&
      kit.watermill.dims[0] === 6 && kit.watermill.dims[1] === 6 &&
      kit.windmill.dims[0] === 4 && kit.windmill.dims[1] === 4);
    for (const tier of ORDER) {
      alts[tier] = {};
      const lim = TIERS[tier].counts;
      for (let seed = 1; seed <= limit; seed++) {
        const a = selectPois(seed, tier);
        const b = selectPois(seed, tier);
        if (a.hash !== b.hash) det = false;
        if (a.pois.filter(p => p.primary).length !== 1) primaryBad++;
        if (lim.marketMain && a.counts.marketMain !== 1) marketBad++;
        if (a.counts.marketSide < lim.marketSide[0] ||
            a.counts.marketSide > lim.marketSide[1] ||
            a.counts.worship < lim.worship[0] ||
            a.counts.worship > lim.worship[1] ||
            a.counts.monastery < lim.monastery[0] ||
            a.counts.monastery > lim.monastery[1] ||
            a.counts.castle > lim.castle[1] ||
            a.counts.cathedral > lim.cathedral ||
            a.counts.harbor > lim.harbor) {
          countBad++;
        }
        const seen = {};
        const rects = [];
        for (const p of a.pois) {
          seen[p.type] = (seen[p.type] || 0) + 1;
          if (seen[p.type] > 1 && !CORE.REPEATABLE[p.type]) dupBad++;
          if (CATALOG[p.type].worship && p.faith !== a.faith) faithBad++;
          if (!p.close || p.close.w < p.w || p.close.h < p.h ||
              ['plaza', 'close', 'garden'].indexOf(p.closeKind) < 0) {
            closeBad++;
          }
          if (p.type === 'market' &&
              (p.w < 20 || p.w > 30 || p.w !== p.h)) sizeBad++;
          if (p.type === 'sidemarket' &&
              (p.w < 10 || p.w > 14 || p.w !== p.h)) sizeBad++;
          const hw = (p.close.w / a.w) / 2;
          const hh = (p.close.h / a.h) / 2;
          const r = { x: p.anchor.x - hw, y: p.anchor.y - hh,
            w: hw * 2, h: hh * 2 };
          rects.push({ p, r });
          if ((p.type === 'watermill' || p.type === 'windmill') !==
              !!p.outside) {
            outsideBad++;
          }
          if (!p.outside && a.wallPoly) {
            let ok = true;
            for (let i = 0; i <= 4 && ok; i++) {
              for (let j = 0; j <= 4; j++) {
                if (!polyContains(a.wallPoly, r.x + r.w * i / 4,
                    r.y + r.h * j / 4)) {
                  ok = false;
                  break;
                }
              }
            }
            if (!ok) insideBad++;
          }
        }
        for (let i = 0; i < rects.length; i++) {
          for (let j = 0; j < i; j++) {
            const p = rects[i].r, q = rects[j].r;
            if (!(p.x + p.w <= q.x || q.x + q.w <= p.x ||
                p.y + p.h <= q.y || q.y + q.h <= p.y)) {
              overlapBad++;
              const types = [rects[i].p.type, rects[j].p.type];
              if (types.indexOf('market') >= 0 &&
                  (rects[i].p.primary || rects[j].p.primary)) {
                pmBad++;
              }
            }
          }
        }
        if (TIERS[tier].primary.indexOf(a.primary.type) < 0) primaryBad++;
        if (a.primary.type === 'cathedral' && !a.bishopSeat) primaryBad++;
        if (a.primary.type === 'harbor' && !a.river) primaryBad++;
        alts[tier][a.primary.type] = true;
        const hb = CORE.buildHeight(seed, TIERS[tier].w,
          TIERS[tier].h);
        if (!sameHeight(a, hb)) heightDetBad++;
        if (!a.height || !a.heightLevel || !a.classes ||
            a.height.length !== a.heightGrid.w * a.heightGrid.h ||
            a.classes.length !== a.height.length) heightExpBad++;
        for (const p of a.pois) {
          if ((p.type === 'castle' || p.type === 'cathedral') &&
              p.heightLevel !== a.maxBuildableLevel) castleBad++;
        }
        const m = a.pois.find(p => p.type === 'market');
        if (m) {
          const dx = (m.anchor.x - 0.5) / 0.5;
          const dy = (m.anchor.y - 0.48) / 0.5;
          if (Math.hypot(dx, dy) > 0.62 || m.heightLevel < 1) {
            marketPosBad++;
          }
        }
        for (let i = 0; i < a.heightLevel.length; i++) {
          if (a.classes[i] === 'wasser' && a.heightLevel[i] !== 0) {
            waterBad++;
          }
        }
      }
    }
    const altReq = [
      ['weiler', ['chapel', 'green']],
      ['dorf', ['church', 'green', 'watermill', 'windmill']],
      ['kleinstadt', ['market', 'castle', 'monastery']],
      ['stadt', ['market', 'castle', 'cathedral']],
      ['grossstadt', ['market', 'castle', 'cathedral', 'harbor']]
    ];
    let altBad = 0;
    for (const req of altReq) {
      for (const type of req[1]) {
        if (!alts[req[0]][type]) altBad++;
      }
    }
    check(out, 'Determinismus (5 Tiers × 80 Seeds)', det, null);
    check(out, 'Genau ein Primär-POI', primaryBad === 0, primaryBad);
    check(out, 'Markt ab Kleinstadt vorhanden', marketBad === 0,
      marketBad);
    check(out, 'POI-Anzahlen in Spannen', countBad === 0, countBad);
    check(out, 'Duplikate nur erlaubt', dupBad === 0, dupBad);
    check(out, 'Glaube konsistent', faithBad === 0, faithBad);
    check(out, 'Kit-Footprints', !kitBad, null);
    check(out, 'Close/Platz reserviert', closeBad === 0, closeBad);
    check(out, 'Alle POIs in der Wand', insideBad === 0, insideBad);
    check(out, 'Außen-Ausnahmen markiert', outsideBad === 0, outsideBad);
    check(out, 'Reserven überlappungsfrei', overlapBad === 0, overlapBad);
    check(out, 'Primär/Markt getrennt', pmBad === 0, pmBad);
    check(out, 'Marktgrößen 20–30 / 10–14', sizeBad === 0, sizeBad);
    check(out, 'Primär-Alternativen', altBad === 0, altBad);
    check(out, 'Height deterministisch', heightDetBad === 0,
      heightDetBad);
    check(out, 'Height exponiert', heightExpBad === 0, heightExpBad);
    check(out, 'Burg/Kathedrale max. bebaubar', castleBad === 0,
      castleBad);
    check(out, 'Markt zentral-hoch', marketPosBad === 0, marketPosBad);
    check(out, 'Wasser niedrig', waterBad === 0, waterBad);
    const ok = out.every(o => o.ok);
    const box = $('selftest');
    box.className = ok ? 'ok' : 'bad';
    box.textContent = out.map(o => (o.ok ? 'PASS ' : 'FAIL ') + o.name +
      (o.detail != null ? ' :: ' + JSON.stringify(o.detail) : '')).join('\n') +
      '\nPOI_PLAN_' + (ok ? 'OK' : 'FAILED');
    window.POI_PLAN.lastSelftest = out;
    return ok;
  }

  const sel = $('tier');
  for (const key of ORDER) {
    const o = document.createElement('option');
    o.value = key;
    o.textContent = TIERS[key].name;
    if (key === state.tier) o.selected = true;
    sel.appendChild(o);
  }
  $('seed').value = String(state.seed);
  if (state.height) $('heightBtn').textContent = 'Höhen-Debug an';
  $('rebuild').addEventListener('click', () => {
    state.seed = parseInt($('seed').value, 10) || 7;
    state.tier = sel.value;
    draw(state.height);
    if (state.selftest) selftest();
  });
  sel.addEventListener('change', () => {
    state.tier = sel.value;
    draw(state.height);
    if (state.selftest) selftest();
  });
  $('heightBtn').addEventListener('click', () => {
    state.height = !state.height;
    $('heightBtn').textContent = state.height ? 'Höhen-Debug an' :
      'Höhen-Debug aus';
    draw(state.height);
  });
  window.addEventListener('resize', () => draw(state.height));
  window.POI_PLAN = { state, selectPois, TIERS, CATALOG, selftest,
    lastSelftest: null };
  draw(state.height);
  if (state.selftest) selftest();
})();
