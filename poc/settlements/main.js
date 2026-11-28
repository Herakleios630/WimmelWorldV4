(function () {
'use strict';

const G = window.WORLD_GEN;
const S = window.WORLD_SETTLEMENTS;
const R = window.WORLD_SETTLEMENTS_RENDER;
const $ = function (id) { return document.getElementById(id); };
const q = new URLSearchParams(location.search);
const SHOT = q.get('shot') === '1';
const VIEWS = ['height', 'river', 'sites', 'tiers'];
const TITLES = {
  height: 'S1a · Höhe und Siedlungsverteilung',
  river: 'S1a · Fluss- und Küstenlage',
  sites: 'S1a · 3 Nationen und 90 Siedlungen',
  tiers: 'S1a · Siedlungstiers und Einwohner'
};
let world = null;
let model = null;
let view = VIEWS.indexOf(q.get('view')) >= 0 ? q.get('view') : 'sites';
let worldMs = 0;
let modelMs = 0;
let testOk = false;

function seedFromInput() {
  const v = parseInt($('seed').value, 10);
  return isFinite(v) ? Math.max(1, Math.min(999999, Math.round(v))) : 7;
}

function writeURL() {
  const u = new URLSearchParams();
  u.set('seed', String(world ? world.seed : seedFromInput()));
  u.set('view', view);
  if (SHOT) u.set('shot', '1');
  try { history.replaceState(null, '', location.pathname + '?' + u.toString()); }
  catch (e) {}
}

function chip(color, label, count) {
  const s = document.createElement('span');
  s.className = 'chip';
  const sw = document.createElement('span');
  sw.className = 'sw';
  sw.style.background = 'rgb(' + color[0] + ',' + color[1] + ',' + color[2] + ')';
  s.appendChild(sw);
  s.appendChild(document.createTextNode(label + (count == null ? '' : ' ' + count)));
  return s;
}

function note(text) {
  const s = document.createElement('span');
  s.className = 'note';
  s.textContent = text;
  return s;
}

function counts() {
  const tc = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < model.sites.length; k++) tc[model.sites[k].tier]++;
  return tc;
}

function renderLegend() {
  const el = $('legend');
  el.innerHTML = '';
  if (!world || !model) return;
  const tc = counts();
  if (view === 'height') {
    const bar = document.createElement('span');
    bar.className = 'bar';
    const stops = R.RAMP.map(function (s) {
      return 'rgb(' + s[1][0] + ',' + s[1][1] + ',' + s[1][2] + ') ' +
        (s[0] / 1200 * 100).toFixed(1) + '%';
    });
    bar.style.background = 'linear-gradient(90deg,' + stops.join(',') + ')';
    el.appendChild(bar);
    for (let t = 0; t < S.TIERS.length; t++) {
      el.appendChild(chip(S.TIERS[t].color, S.TIERS[t].name, tc[t]));
    }
    el.appendChild(note('0 m Meer · 150 m Ebene · 500 m Berg · 900 m Schneegrenze · 1200 m Gipfel · Punktfarbe/-größe = Tier'));
  } else if (view === 'river') {
    el.appendChild(chip(R.BIOMES[0].color, 'Meer'));
    el.appendChild(chip(R.BIOMES[1].color, 'See'));
    el.appendChild(chip(R.BIOMES[2].color, 'Fluss/Bach'));
    for (let t = 0; t < S.TIERS.length; t++) {
      el.appendChild(chip(S.TIERS[t].color, S.TIERS[t].name, tc[t]));
    }
    el.appendChild(note('helle Punkte = Mündungen · Punktfarbe/-größe = Tier'));
  } else if (view === 'sites') {
    const nc = [0, 0, 0];
    for (let k = 0; k < model.sites.length; k++) nc[model.sites[k].nation]++;
    for (let n = 0; n < world.nations.length; n++) {
      el.appendChild(chip(world.nations[n].color, world.nations[n].name, nc[n]));
    }
    el.appendChild(note('Punktgröße = Tier · dünne Linien = Flüsse · dunkle Linien = Nationsgrenzen'));
  } else {
    for (let t = 0; t < S.TIERS.length; t++) {
      el.appendChild(chip(S.TIERS[t].color, S.TIERS[t].name, tc[t]));
    }
    el.appendChild(note('Punktfarbe/-größe = Tier · Hauptmarkt garantiert ab Kleinstadt'));
  }
}

function renderStats() {
  const tc = counts();
  let mainMarkets = 0, sideMarkets = 0, harbors = 0, sum = 0;
  let sumArea = 0, sumHouses = 0;
  let maxPop = 0, minH = Infinity, maxH = -Infinity;
  for (let k = 0; k < model.sites.length; k++) {
    const s = model.sites[k];
    if (s.counts.marketMain) mainMarkets++;
    sideMarkets += s.counts.marketSide;
    if (s.counts.harbor) harbors++;
    sum += s.pop;
    sumArea += s.siteArea;
    sumHouses += s.households;
    if (s.pop > maxPop) maxPop = s.pop;
    if (s.height < minH) minH = s.height;
    if (s.height > maxH) maxH = s.height;
  }
  const avg = Math.round(sum / model.sites.length);
  $('stats').textContent = [
    'Seed ' + world.seed + ' · 1024² · ' + world.cellM.toFixed(1) + ' m/Zelle',
    'Welt ' + worldMs.toFixed(0) + ' ms · Modell ' + modelMs.toFixed(0) + ' ms',
    '90 Sites · 3 Nationen · 6 Tiers',
    'Tiers ' + tc.join(' / '),
    'Hauptmärkte ' + mainMarkets + ' · Nebenmärkte ' + sideMarkets +
      ' · Häfen ' + harbors,
    'Einwohner ' + sum.toLocaleString('de-DE') + ' · Ø ' +
      avg.toLocaleString('de-DE') + ' · max ' + maxPop.toLocaleString('de-DE'),
    'Fläche ' + (sumArea / 1000000).toFixed(1) + ' km² · Häuser ' +
      sumHouses.toLocaleString('de-DE') + ' · Haushalt 6 EW',
    'Höhe ' + minH.toFixed(0) + '–' + maxH.toFixed(0) + ' m',
    'Hash ' + model.hash
  ].join('\n');
}

function renderTable() {
  const rows = model.sites.slice().sort(function (a, b) {
    return (a.nation - b.nation) || (a.tier - b.tier) || (a.rank - b.rank);
  });
  const html = [];
  for (let k = 0; k < rows.length; k++) {
    const s = rows[k];
    const t = S.TIERS[s.tier];
    const color = 'rgb(' + t.color[0] + ',' + t.color[1] + ',' + t.color[2] + ')';
    html.push('<tr>' +
      '<td>' + s.id + '</td>' +
      '<td>' + world.nations[s.nation].name + '</td>' +
      '<td><span class="dot" style="background:' + color + '"></span>' +
        t.name + '</td>' +
      '<td>' + s.pop.toLocaleString('de-DE') + '</td>' +
      '<td>' + (s.siteArea / 10000).toFixed(1) + '</td>' +
      '<td>' + s.siteEdge + '</td>' +
      '<td>' + s.households + '</td>' +
      '<td>' + (s.feat.score * 100).toFixed(0) + '</td>' +
      '<td>' + s.height.toFixed(0) + '</td>' +
      '<td>' + (s.feat.river * 100).toFixed(0) + '%</td>' +
      '<td>' + (s.feat.coast * 100).toFixed(0) + '%</td>' +
      '<td>' + s.primaryName + '</td>' +
      '<td>' + s.counts.marketMain + '</td>' +
      '<td>' + s.counts.marketSide + '</td>' +
      '<td>' + s.counts.worship + '</td>' +
      '<td>' + s.counts.monastery + '</td>' +
      '<td>' + s.counts.castle + '</td>' +
      '<td>' + s.counts.cathedral + '</td>' +
      '<td>' + s.counts.harbor + '</td>' +
      '</tr>');
  }
  $('sites-body').innerHTML = html.join('');
}

function canvasCheck() {
  const cv = $('view');
  const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0, sum = 0, sum2 = 0, alpha = 0;
  for (let i = 0; i < data.length; i += 4 * 97) {
    const v = data[i] + data[i + 1] + data[i + 2];
    sum += v;
    sum2 += v * v;
    if (data[i + 3] > 0) alpha++;
    n++;
  }
  const mean = sum / n;
  const variance = sum2 / n - mean * mean;
  return variance > 400 && alpha > n * 0.9;
}

function runTests() {
  const res = S.selfTest(world, model);
  const lines = res.lines.slice();
  let planOk = true;
  if (window.WORLD_PLANS) {
    const pres = window.WORLD_PLANS.selfTest(world, model);
    lines.push.apply(lines, pres.lines);
    planOk = pres.ok;
  }
  const cvOk = canvasCheck();
  lines.push((cvOk ? 'PASS ' : 'FAIL ') + 'Canvas 2D sichtbar und variiert');
  testOk = res.ok && planOk && cvOk;
  $('badge').textContent = testOk ? 'SETTLEMENTS_OK' : 'SETTLEMENTS_FAILED';
  $('badge').className = testOk ? 'ok' : 'bad';
  $('stamp').textContent = testOk ? 'SETTLEMENTS_OK' : 'SETTLEMENTS_FAILED';
  $('stamp').className = testOk ? '' : 'bad';
  $('tests').textContent = lines.join('\n');
  window.SETTLEMENTS_OK = testOk;
  window.TIER_SETTLEMENTS_OK = planOk;
  window.SETTLEMENTS_SELFTEST = lines.join('\n');
}

function draw() {
  R.render(world, model.sites, view, $('view'));
  $('title').textContent = TITLES[view] + ' · Seed ' + world.seed;
  $('meta').textContent = '90 Sites · 3 Nationen · 6 Tiers · 71×71 km';
  const buttons = document.querySelectorAll('button[data-view]');
  for (let i = 0; i < buttons.length; i++) {
    buttons[i].classList.toggle('on',
      buttons[i].getAttribute('data-view') === view);
  }
  renderStats();
  renderLegend();
  renderTable();
  if ($('planlink')) $('planlink').href = 'plan.html?seed=' + world.seed;
  writeURL();
}

function build() {
  const seed = seedFromInput();
  const t0 = performance.now();
  world = G.buildWorld(seed);
  const t1 = performance.now();
  model = S.build(world);
  const t2 = performance.now();
  worldMs = t1 - t0;
  modelMs = t2 - t1;
  window.SETTLEMENTS = { seed: seed, world: world, model: model };
  $('seed').value = String(seed);
  draw();
  runTests();
}

function setView(v) {
  if (VIEWS.indexOf(v) < 0) return;
  view = v;
  draw();
}

function init() {
  if (SHOT) document.body.classList.add('shot');
  if (q.has('seed')) $('seed').value = q.get('seed');
  $('regen').addEventListener('click', build);
  $('seed').addEventListener('change', build);
  const buttons = document.querySelectorAll('button[data-view]');
  for (let i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener('click', function () {
      setView(this.getAttribute('data-view'));
    });
  }
  setTimeout(build, 20);
}

init();

})();
