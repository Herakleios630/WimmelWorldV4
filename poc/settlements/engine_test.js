(function (root) {
  'use strict';

  const results = [];

  function add(name, ok, detail) {
    results.push({ name: name, ok: !!ok,
      detail: detail == null ? '' : String(detail) });
  }

  function loadEngine() {
    if (root.SETTLEMENT_ENGINE) return root.SETTLEMENT_ENGINE;
    if (typeof require !== 'function') return null;
    return require('./engine.js');
  }

  function loadChunks() {
    if (root.CHUNK_CITY) return root.CHUNK_CITY;
    if (typeof require !== 'function') return null;
    require('../chunks/chunks.js');
    return root.CHUNK_CITY;
  }

  function finish() {
    const ok = results.length > 0 && results.every(function (r) { return r.ok; });
    const lines = results.map(function (r) {
      return (r.ok ? 'PASS ' : 'FAIL ') + r.name +
        (r.detail ? ' :: ' + r.detail : '');
    });
    lines.push(ok ? 'ENGINE_TEST_OK' : 'ENGINE_TEST_FAILED');
    root.SETTLEMENT_ENGINE_TEST = { ok: ok, results: results, lines: lines };
    if (typeof document !== 'undefined') {
      const box = document.getElementById('engine-test');
      if (box) {
        box.textContent = lines.join('\n');
        box.className = ok ? 'ok' : 'bad';
      }
    }
    if (typeof console !== 'undefined' && console.log) {
      console.log(lines.join('\n'));
    }
    if (!ok && typeof process !== 'undefined' && process.exitCode != null) {
      process.exitCode = 1;
    }
    return ok;
  }

  function blocksOk(a) {
    return a.blocks.length > 0 && a.blocks.every(function (blk) {
      return blk.w >= 20 && blk.w <= 60 && blk.h >= 20 && blk.h <= 60;
    });
  }

  function roadsBad(a) {
    const seen = new Set();
    let dup = 0, par = 0;
    for (let i = 0; i < a.roads.axes.length; i++) {
      const p = a.roads.axes[i];
      const key = [p.x0, p.y0, p.x1, p.y1].join(':');
      if (seen.has(key)) dup++;
      seen.add(key);
    }
    for (let i = 0; i < a.roads.axes.length; i++) {
      for (let j = i + 1; j < a.roads.axes.length; j++) {
        const p = a.roads.axes[i], q = a.roads.axes[j];
        const pv = p.x0 === p.x1, qv = q.x0 === q.x1;
        if (pv !== qv) continue;
        if (pv && Math.abs(p.x0 - q.x0) <= 8) {
          const o = Math.min(Math.max(p.y0, p.y1), Math.max(q.y0, q.y1)) -
            Math.max(Math.min(p.y0, p.y1), Math.min(q.y0, q.y1));
          if (o > 8) par++;
        } else if (!pv && Math.abs(p.y0 - q.y0) <= 8) {
          const o = Math.min(Math.max(p.x0, p.x1), Math.max(q.x0, q.x1)) -
            Math.max(Math.min(p.x0, p.x1), Math.min(q.x0, q.x1));
          if (o > 8) par++;
        }
      }
    }
    return { dup: dup, par: par };
  }

  function frontInfo(a, E) {
    let doorBad = 0, plazaDoors = 0;
    for (let i = 0; i < a.houses.length; i++) {
      const h = a.houses[i];
      const t = a.tiles[h.door.y * a.W + h.door.x];
      if (t !== E.constants.ROAD && t !== E.constants.PLAZA) doorBad++;
      if (t === E.constants.PLAZA) plazaDoors++;
    }
    return {
      doorBad: doorBad, plazaDoors: plazaDoors,
      ok: plazaDoors > 0 && a.metrics.plazaPct >= 95 &&
        a.plots.every(function (p) { return p.front; })
    };
  }

  function checkLayout(a, E, tag) {
    add(tag + 'Blockmasse 20-60', blocksOk(a), a.blocks.length + ' Bloecke');
    const bad = roadsBad(a);
    add(tag + 'Keine doppelten Hauptstrassen', bad.dup === 0, bad.dup);
    add(tag + 'Keine parallelen Hauptstrassen', bad.par === 0, bad.par);
    const f = frontInfo(a, E);
    add(tag + 'Tueren an Strasse/Platz', f.doorBad === 0, f.doorBad + ' falsch');
    add(tag + 'Front-Priority Platz', f.ok, f.plazaDoors + ' Tueren, ' +
      a.metrics.plazaPct.toFixed(1) + ' %, ' + a.plots.length + ' Plots');
  }

  function checkSettlement(E) {
    add('Export generateSite', !!E && typeof E.generateSite === 'function');
    if (!E || typeof E.generateSite !== 'function') return;

    const site = { x: 40, y: 80, w: 600, h: 600, population: 9000 };
    const cfg = {
      seed: 7, tierKey: 'stadt', wall: true, gateCount: 4, market: true,
      bsp: { min: 20, max: 60, skip: 0.2 }, houseTarget: 400, density: 1
    };
    const a = E.generateSite(cfg, site, 7);
    const b = E.generateSite(cfg, site, 7);
    add('Determinismus Hash', !!a.contentHash && a.contentHash === b.contentHash,
      a.contentHash + ' / ' + b.contentHash);
    add('Site uebernommen', !!a.site && a.site.x === 40 &&
      a.site.population === 9000, JSON.stringify(a.site));
    add('Config normalisiert', a.config.seed === 7 &&
      a.config.tierKey === 'stadt' && a.config.wall === true &&
      a.config.gateCount === 4 && a.config.market === true &&
      a.config.bsp.min === 20 && a.config.bsp.max === 60 &&
      a.config.bsp.skip === 0.2 && a.config.houseTarget === 400 &&
      a.config.density === 1, JSON.stringify(a.config));
    add('Haeuser > 0', a.houses.length > 0, a.houses.length);
    checkLayout(a, E, '');
  }

  function checkTierConfigs(E) {
    const T = E && E.tierConfigs;
    const keys = T && T.KEYS ? T.KEYS : [];
    add('Tier-Configs 7 Tiers', keys.length === 7 &&
      keys.every(function (k) { return !!T.TIERS[k]; }), keys.join('/'));
    if (!T || keys.length !== 7) return;

    const built = [];
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const cfg = T.resolve(key);
      const site = { x: 0, y: 0, w: cfg.site.w, h: cfg.site.h,
        population: cfg.ew[1] };
      const a = E.generateSite({ tierKey: key }, site, 7);
      const b = E.generateSite({ tierKey: key }, site, 7);
      add('Tier ' + key + ' baut', !!a.contentHash &&
        a.contentHash === b.contentHash && a.houses.length > 0 &&
        a.blocks.length > 0, a.contentHash + ' / ' + a.houses.length +
        ' Haeuser / ' + a.blocks.length + ' Bloecke');
      const houseWant = Math.ceil(cfg.ew[1] / cfg.household);
      add('Tier ' + key + ' Config', a.config.tierKey === key &&
        a.config.knownTier === true && a.config.wall === cfg.wall &&
        a.config.market === cfg.market &&
        a.config.gateCount === cfg.gateCount &&
        a.config.houseTarget === houseWant &&
        a.config.pois.cathedral === cfg.pois.cathedral,
        JSON.stringify({ wall: a.config.wall, market: a.config.market,
          gateCount: a.config.gateCount, houseTarget: a.config.houseTarget,
          cathedral: a.config.pois.cathedral }));
      add('Tier ' + key + ' Mauer', a.metrics.wall === cfg.wall &&
        a.gates.length === (cfg.wall ? cfg.gateCount : 0),
        a.gates.length + ' Tore, wall=' + a.metrics.wall);
      add('Tier ' + key + ' Markt', (!!a.pois.market) === cfg.market &&
        (!!a.pois.green) === !cfg.market,
        'market=' + !!a.pois.market + ', green=' + !!a.pois.green);
      add('Tier ' + key + ' Kathedrale',
        (!!a.pois.cathedral) === (cfg.pois.cathedral > 0),
        'cathedral=' + !!a.pois.cathedral);
      add('Tier ' + key + ' EW-Kapazitaet', a.houses.length > 0 &&
        a.metrics.houseCapacity >= cfg.ew[1] / 7,
        a.metrics.houseCapacity + ' >= ' + (cfg.ew[1] / 7).toFixed(1));
      checkLayout(a, E, 'Tier ' + key + ' ');
      built.push(key);
    }
    add('Alle 7 Tiers gebaut', built.length === 7, built.join('/'));
    const weiler = T.resolve('weiler');
    add('Weiler ohne Mauer/Markt', weiler.wall === false &&
      weiler.market === false, 'wall=' + weiler.wall + ', market=' +
      weiler.market);
    const towns = ['kleinstadt', 'mittelstadt', 'grossstadt', 'metropole'];
    add('Kleinstadt+ mit Markt', towns.every(function (k) {
      return T.resolve(k).market === true;
    }), towns.join('/'));
    add('Grossstadt/Metropole Mauer/Kathedrale',
      ['grossstadt', 'metropole'].every(function (k) {
        const c = T.resolve(k);
        return c.wall === true && c.pois.cathedral > 0;
      }), 'grossstadt/metropole');
    const d = E.generateSite({ tierKey: 'unbekannt' },
      { x: 0, y: 0, w: 600, h: 600, population: 9000 }, 7);
    add('Default-Config unbekannt', d.config.knownTier === false &&
      d.config.wall === true && d.config.market === true &&
      !!d.pois.market && !d.pois.cathedral, d.config.tierName);
  }

  function checkChunks(C) {
    if (!C || typeof C.selftest !== 'function') {
      add('Chunk-POC 50/50 CHUNK_CITY_OK', false, 'nicht geladen');
      return;
    }
    let ok = false;
    try {
      ok = C.selftest();
    } catch (err) {
      add('Chunk-POC 50/50 CHUNK_CITY_OK', false, err && err.message);
      return;
    }
    const list = C.lastSelftest || [];
    const pass = list.filter(function (r) { return r.ok; }).length;
    add('Chunk-POC 50/50 CHUNK_CITY_OK',
      ok && list.length === 50 && pass === 50, pass + '/' + list.length);
  }

  checkSettlement(loadEngine());
  checkTierConfigs(loadEngine());
  checkChunks(loadChunks());

  const ok = finish();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.SETTLEMENT_ENGINE_TEST;
  }
  return ok;
})(typeof window !== 'undefined' ? window : globalThis);
