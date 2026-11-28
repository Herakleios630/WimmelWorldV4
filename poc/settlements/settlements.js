(function (root) {
'use strict';

const TIERS = [
  { id: 0, key: 'grossstadt', name: 'Großstadt', short: 'G', color: [246, 214, 120],
    pop: [16000, 31000], quota: 1, marketMain: 1,
    primary: ['market', 'cathedral', 'castle', 'harbor'],
    range: { marketSide: [2, 4], worship: [5, 8], monastery: [1, 3],
      castle: [0, 1], cathedral: [1, 1], harbor: [0, 1] } },
  { id: 1, key: 'mittelstadt', name: 'Mittelstadt', short: 'M', color: [240, 164, 74],
    pop: [7500, 15500], quota: 1, marketMain: 1,
    primary: ['market', 'castle', 'cathedral'],
    range: { marketSide: [1, 2], worship: [3, 5], monastery: [1, 2],
      castle: [0, 1], cathedral: [1, 1], harbor: [0, 0] } },
  { id: 2, key: 'kleinstadt', name: 'Kleinstadt', short: 'K', color: [224, 106, 68],
    pop: [2600, 7300], quota: 2, marketMain: 1,
    primary: ['market', 'castle', 'monastery'],
    range: { marketSide: [0, 1], worship: [2, 3], monastery: [0, 1],
      castle: [0, 1], cathedral: [0, 0], harbor: [0, 0] } },
  { id: 3, key: 'kirchdorf', name: 'Kirchdorf', short: 'KD', color: [201, 106, 156],
    pop: [950, 2500], quota: 4, marketMain: 0,
    primary: ['church', 'green', 'watermill', 'windmill'],
    range: { marketSide: [0, 1], worship: [1, 2], monastery: [0, 0],
      castle: [0, 0], cathedral: [0, 0], harbor: [0, 0] } },
  { id: 4, key: 'dorf', name: 'Dorf', short: 'D', color: [111, 146, 200],
    pop: [330, 900], quota: 4, marketMain: 0,
    primary: ['church', 'green', 'watermill', 'windmill'],
    range: { marketSide: [0, 1], worship: [1, 1], monastery: [0, 0],
      castle: [0, 0], cathedral: [0, 0], harbor: [0, 0] } },
  { id: 5, key: 'weiler', name: 'Weiler', short: 'W', color: [138, 154, 122],
    pop: [60, 320], quota: 18, marketMain: 0,
    primary: ['chapel', 'green'],
    range: { marketSide: [0, 0], worship: [1, 1], monastery: [0, 0],
      castle: [0, 0], cathedral: [0, 0], harbor: [0, 0] } }
];

const PRIMARY_LABEL = {
  market: 'Hauptmarkt', castle: 'Burg', cathedral: 'Kathedrale',
  monastery: 'Kloster', harbor: 'Hafen', church: 'Pfarrkirche',
  green: 'Dorfplatz', chapel: 'Kapelle', watermill: 'Wassermühle',
  windmill: 'Windmühle'
};

const PRIMARY_W = {
  market: 1.15, castle: 1, cathedral: 0.85, monastery: 0.85,
  harbor: 0.75, church: 0.9, green: 0.85, chapel: 0.9,
  watermill: 0.55, windmill: 0.45
};

const NATION_POP = [1, 0.98, 1.02];
const NATION_BIAS = [
  { castle: 1.18, market: 1.06 },
  { monastery: 1.22, church: 1.12 },
  { harbor: 1.35, market: 1.10, watermill: 1.12 }
];

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function hash2(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) +
    Math.imul(seed, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function mulberry32(a) {
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRange(rng, range) {
  return range[0] + Math.floor(rng() * (range[1] - range[0] + 1));
}

function siteFeatures(world, x, y, i, h) {
  let acc = 0;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= world.W || yy >= world.H) continue;
      const a = world.acc[yy * world.W + xx];
      if (a > acc) acc = a;
    }
  }
  const river = clamp(acc / 16000, 0, 1);
  const coast = 1 - clamp(world.dSea[i] / 20, 0, 1);
  const flat = 1 - clamp(world.slope[i] / 0.22, 0, 1);
  const low = 1 - clamp(h / 480, 0, 1);
  const jitter = hash2(x, y, world.seed * 131 + 19);
  const score = 0.40 * river + 0.22 * coast + 0.18 * flat +
    0.17 * low + 0.03 * jitter;
  return {
    acc: acc, river: river, coast: coast, flat: flat, low: low,
    jitter: jitter, score: score,
    harborOk: river >= 0.45 || coast >= 0.45,
    riverOk: river >= 0.35
  };
}

function populationFor(tier, nation, indexInTier) {
  const q = tier.quota;
  const within = q > 1 ? (q - 1 - indexInTier) / (q - 1) : 1;
  const base = tier.pop[0] + (tier.pop[1] - tier.pop[0]) *
    (0.12 + 0.88 * within);
  return Math.round(base * NATION_POP[nation]);
}

const HOUSEHOLD = 6;
const AREA_PER_POP = 45;

function siteDims(pop, tier) {
  const area = Math.max(16000, pop * AREA_PER_POP);
  const aspect = 1.08;
  let w = Math.ceil(Math.sqrt(area * aspect));
  let h = Math.ceil(Math.sqrt(area / aspect));
  w = Math.max(96, w);
  h = Math.max(88, h);
  return { w: w, h: h, area: w * h,
    edge: Math.round(Math.sqrt(w * h)) };
}

function householdsFor(pop) {
  return Math.ceil(pop / HOUSEHOLD);
}

function choosePoi(world, site, tier, nation) {
  const rng = mulberry32(world.seed * 7919 + site.id * 104729 +
    nation * 1543 + 17);
  const pool = tier.primary.filter(function (type) {
    if (type === 'harbor') return site.feat.harborOk;
    if (type === 'watermill') return site.feat.riverOk;
    return true;
  });
  const weights = pool.map(function (type) {
    return { type: type, weight: (PRIMARY_W[type] || 1) *
      (NATION_BIAS[nation][type] || 1) };
  });
  let total = 0;
  for (let k = 0; k < weights.length; k++) total += weights[k].weight;
  let r = rng() * total;
  let primary = weights.length ? weights[weights.length - 1].type : 'green';
  for (let k = 0; k < weights.length; k++) {
    r -= weights[k].weight;
    if (r <= 0) { primary = weights[k].type; break; }
  }
  site.primary = primary;
  site.primaryName = PRIMARY_LABEL[primary];
  const c = {};
  c.marketMain = tier.marketMain;
  c.marketSide = pickRange(rng, tier.range.marketSide);
  c.worship = pickRange(rng, tier.range.worship);
  c.monastery = pickRange(rng, tier.range.monastery);
  c.castle = pickRange(rng, tier.range.castle);
  c.cathedral = tier.range.cathedral[0];
  c.harbor = tier.id === 0 && site.feat.harborOk ? 1 : 0;
  c.green = primary === 'green' ? 1 : 0;
  c.mill = primary === 'watermill' || primary === 'windmill' ? 1 : 0;
  if (primary === 'castle' && c.castle < 1) c.castle = 1;
  if (primary === 'monastery' && c.monastery < 1) c.monastery = 1;
  if (primary === 'cathedral' && c.cathedral < 1) c.cathedral = 1;
  if (primary === 'harbor' && c.harbor < 1) c.harbor = 1;
  if ((primary === 'church' || primary === 'chapel') && c.worship < 1) {
    c.worship = 1;
  }
  site.counts = c;
}

function build(world) {
  const sites = [];
  for (let k = 0; k < world.sites.length; k++) {
    const source = world.sites[k];
    sites.push({
      id: source.id, nation: source.nation, x: source.x, y: source.y,
      i: source.i, height: source.h,
      feat: siteFeatures(world, source.x, source.y, source.i, source.h),
      tier: -1, rank: -1, pop: 0, primary: '', primaryName: '',
      counts: null, capital: false
    });
  }
  for (let n = 0; n < world.nations.length; n++) {
    const list = sites.filter(function (s) { return s.nation === n; });
    list.sort(function (a, b) {
      return (b.feat.score - a.feat.score) || (a.id - b.id);
    });
    let pos = 0;
    for (let t = 0; t < TIERS.length; t++) {
      for (let j = 0; j < TIERS[t].quota; j++) {
        const site = list[pos++];
        site.rank = pos - 1;
        site.tier = t;
        site.capital = t === 0;
        site.pop = populationFor(TIERS[t], n, j);
        const dims = siteDims(site.pop, t);
        site.siteW = dims.w;
        site.siteH = dims.h;
        site.siteArea = dims.area;
        site.siteEdge = dims.edge;
        site.households = householdsFor(site.pop);
        choosePoi(world, site, TIERS[t], n);
      }
    }
  }
  return {
    seed: world.seed, sites: sites, nations: world.nations,
    hash: hashSites(sites)
  };
}

function hashSites(sites) {
  let h = 2166136261;
  function mix(text) {
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  }
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    mix([s.id, s.nation, s.tier, s.rank, s.pop, s.primary,
      s.counts.marketMain, s.counts.marketSide, s.counts.worship,
      s.counts.monastery, s.counts.castle, s.counts.cathedral,
      s.counts.harbor, s.height.toFixed(2), s.feat.river.toFixed(5),
      s.feat.coast.toFixed(5), s.feat.flat.toFixed(5),
      s.feat.low.toFixed(5), s.feat.score.toFixed(6)].join('|'));
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function selfTest(world, data) {
  const out = [];
  let ok = true;
  function add(name, pass, detail) {
    if (!pass) ok = false;
    out.push((pass ? 'PASS ' : 'FAIL ') + name +
      (detail ? ' · ' + detail : ''));
  }
  const sites = data.sites;
  add('90 Siedlungen', sites.length === 90, sites.length + ' Sites');

  const nc = [0, 0, 0];
  for (let k = 0; k < sites.length; k++) nc[sites[k].nation]++;
  add('3 Nationen · 30/30/30',
    world.nations.length === 3 && nc.every(function (n) { return n === 30; }),
    nc.join('/'));

  const tc = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < sites.length; k++) tc[sites[k].tier]++;
  const want = [3, 3, 6, 12, 12, 54];
  add('Tier-Verteilung 3/3/6/12/12/54',
    tc.every(function (n, i) { return n === want[i]; }), tc.join('/'));

  let quotaBad = 0;
  for (let n = 0; n < 3; n++) {
    const c = [0, 0, 0, 0, 0, 0];
    for (let k = 0; k < sites.length; k++) {
      if (sites[k].nation === n) c[sites[k].tier]++;
    }
    for (let t = 0; t < TIERS.length; t++) {
      if (c[t] !== TIERS[t].quota) quotaBad++;
    }
  }
  add('Tierquote je Nation', quotaBad === 0, quotaBad + ' falsch');

  const expected = [];
  for (let t = 0; t < TIERS.length; t++) {
    for (let q = 0; q < TIERS[t].quota; q++) expected.push(t);
  }
  let rankBad = 0;
  for (let n = 0; n < 3; n++) {
    const arr = sites.filter(function (s) { return s.nation === n; });
    arr.sort(function (a, b) { return a.rank - b.rank; });
    for (let k = 0; k < arr.length; k++) {
      if (arr[k].rank !== k) rankBad++;
      if (arr[k].tier !== expected[k]) rankBad++;
      if (k > 0 && arr[k - 1].feat.score < arr[k].feat.score - 1e-12) {
        rankBad++;
      }
    }
  }
  add('Tier aus Score-Rang', rankBad === 0, rankBad + ' falsch');

  let popBad = 0;
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    const tier = TIERS[s.tier];
    const factor = NATION_POP[s.nation];
    if (s.pop < tier.pop[0] * factor * 0.99 ||
        s.pop > tier.pop[1] * factor * 1.01 + 1) popBad++;
  }
  add('Einwohner im Tierband', popBad === 0, popBad + ' falsch');

  let areaBad = 0, capacityBad = 0, minArea = Infinity, maxArea = 0;
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    if (!(s.siteArea >= Math.max(16000, s.pop * AREA_PER_POP)) ||
        s.siteW * s.siteH !== s.siteArea) areaBad++;
    if (s.households !== Math.ceil(s.pop / HOUSEHOLD)) capacityBad++;
    if (s.siteArea < minArea) minArea = s.siteArea;
    if (s.siteArea > maxArea) maxArea = s.siteArea;
  }
  add('Site-Fläche aus EW', areaBad === 0, areaBad + ' falsch');
  add('Haushalte aus EW', capacityBad === 0,
    (minArea / 10000).toFixed(1) + '–' + (maxArea / 10000).toFixed(1) + ' ha');

  let marketBad = 0;
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    const wantMain = s.tier <= 2 ? 1 : 0;
    if (s.counts.marketMain !== wantMain) marketBad++;
  }
  add('Hauptmarkt ab Kleinstadt', marketBad === 0, marketBad + ' falsch');

  const keys = ['marketSide', 'worship', 'monastery', 'castle',
    'cathedral', 'harbor'];
  let rangeBad = 0;
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    const tier = TIERS[s.tier];
    for (let j = 0; j < keys.length; j++) {
      const r = tier.range[keys[j]];
      if (s.counts[keys[j]] < r[0] || s.counts[keys[j]] > r[1]) rangeBad++;
    }
    if (s.counts.cathedral > 0 && s.tier > 1) rangeBad++;
    if (s.counts.harbor > 0 && !s.feat.harborOk) rangeBad++;
  }
  add('POI-Anzahlen im Tierrahmen', rangeBad === 0, rangeBad + ' falsch');

  let primaryBad = 0;
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    const tier = TIERS[s.tier];
    if (tier.primary.indexOf(s.primary) < 0) primaryBad++;
    if (s.primary === 'harbor' && !s.feat.harborOk) primaryBad++;
    if (s.primary === 'watermill' && !s.feat.riverOk) primaryBad++;
    if (!s.primaryName) primaryBad++;
  }
  add('Primär-Identität gültig', primaryBad === 0, primaryBad + ' falsch');

  let primeBad = 0;
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k], c = s.counts;
    let count = 0;
    if (s.primary === 'market') count = c.marketMain;
    else if (s.primary === 'castle') count = c.castle;
    else if (s.primary === 'monastery') count = c.monastery;
    else if (s.primary === 'cathedral') count = c.cathedral;
    else if (s.primary === 'harbor') count = c.harbor;
    else if (s.primary === 'church' || s.primary === 'chapel') {
      count = c.worship;
    } else if (s.primary === 'green') count = c.green;
    else if (s.primary === 'watermill' || s.primary === 'windmill') {
      count = c.mill;
    }
    if (count < 1) primeBad++;
  }
  add('Primär-POI vorhanden', primeBad === 0, primeBad + ' falsch');

  let geoBad = 0, featureBad = 0, riverSites = 0, coastSites = 0;
  let minH = Infinity, maxH = -Infinity;
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    if (s.height <= 0 || s.height > 480) geoBad++;
    if (s.feat.river < 0 || s.feat.river > 1 ||
        s.feat.coast < 0 || s.feat.coast > 1 ||
        s.feat.flat < 0 || s.feat.flat > 1 ||
        s.feat.low < 0 || s.feat.low > 1) geoBad++;
    if (s.feat.river >= 0.6) riverSites++;
    if (s.feat.coast >= 0.5) coastSites++;
    if (s.height < minH) minH = s.height;
    if (s.height > maxH) maxH = s.height;
    const f = siteFeatures(world, s.x, s.y, s.i, s.height);
    if (Math.abs(f.river - s.feat.river) > 1e-12 ||
        Math.abs(f.coast - s.feat.coast) > 1e-12 ||
        Math.abs(f.flat - s.feat.flat) > 1e-12 ||
        Math.abs(f.low - s.feat.low) > 1e-12 ||
        Math.abs(f.score - s.feat.score) > 1e-12) featureBad++;
  }
  add('Höhen-/Fluss-/Küstenlage', geoBad === 0, geoBad + ' falsch');
  add('Score aus Weltdaten', featureBad === 0, featureBad + ' falsch');
  add('Fluss- und Küstensites', riverSites >= 3 && coastSites >= 3,
    riverSites + ' Fluss · ' + coastSites + ' Küste');
  add('Höhenspanne', minH < 50 && maxH > 150,
    minH.toFixed(0) + '–' + maxH.toFixed(0) + ' m');

  let posBad = 0;
  const seen = {};
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    if (s.x < 0 || s.x >= world.W || s.y < 0 || s.y >= world.H) posBad++;
    if (seen[s.id]) posBad++;
    seen[s.id] = 1;
  }
  add('Site-Liste vollständig', posBad === 0, posBad + ' falsch');

  const again = build(world);
  add('Determinismus', again.hash === data.hash,
    data.hash + ' / ' + again.hash);

  return { ok: ok, lines: out, hash: data.hash };
}

root.WORLD_SETTLEMENTS = {
  TIERS: TIERS, PRIMARY_LABEL: PRIMARY_LABEL, NATION_POP: NATION_POP,
  NATION_BIAS: NATION_BIAS, build: build, selfTest: selfTest,
  siteFeatures: siteFeatures, hashSites: hashSites,
  siteDims: siteDims, householdsFor: householdsFor, HOUSEHOLD: HOUSEHOLD,
  AREA_PER_POP: AREA_PER_POP
};

})(typeof window !== 'undefined' ? window : globalThis);
