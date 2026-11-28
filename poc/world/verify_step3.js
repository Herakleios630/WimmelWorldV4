const { buildTerrain } = require('./terrain.js');

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

const SEEDS = [7, 8];
const EPS = 1e-9;
const BUILD_LIMIT_MS = 60000;
const NODE_MIN = 140000;
const NODE_MAX = 200000;
const allHashes = [];

function edgeSetOf(terrain) {
  const n = terrain.nodes.length;
  const set = new Set();
  for (let i = 0; i < terrain.edges.length; i++) {
    const a = terrain.edges[i][0];
    const b = terrain.edges[i][1];
    set.add((a < b ? a * n + b : b * n + a));
  }
  return set;
}

function hasEdge(set, n, a, b) {
  return set.has(a < b ? a * n + b : b * n + a);
}

function landPathCheck(terrain, tag) {
  const n = terrain.nodes.length;
  const land = terrain.land;
  const parent = terrain.parent;
  const state = new Uint8Array(n);
  const seed = terrain.params.seedNode;
  check(land[seed] === 0, `ozean-seed ${tag}`,
    `node=${seed} x=${terrain.nodes[seed].x.toFixed(1)} y=${terrain.nodes[seed].y.toFixed(1)}`);
  check(parent[seed] === -1, `seed-wurzel ${tag}`, `parent=${parent[seed]}`);
  let unresolved = 0;
  let cycles = 0;
  for (let start = 0; start < n; start++) {
    if (state[start] !== 0) continue;
    if (!land[start]) {
      state[start] = 1;
      continue;
    }
    const path = [];
    let cur = start;
    let result = 0;
    while (cur !== -1 && state[cur] === 0 && land[cur]) {
      state[cur] = 3;
      path.push(cur);
      cur = parent[cur];
    }
    if (cur === -1) result = 2;
    else if (!land[cur] || state[cur] === 1) result = 1;
    else if (state[cur] === 2) result = 2;
    else result = 3;
    for (let p = 0; p < path.length; p++) state[path[p]] = result;
    if (result === 2) unresolved++;
    if (result === 3) cycles++;
  }
  let reach = 0;
  let landCount = 0;
  for (let i = 0; i < n; i++) {
    if (!land[i]) continue;
    landCount++;
    if (state[i] === 1) reach++;
  }
  check(reach === landCount, `bergauf-pfad zum ozean ${tag}`,
    `${reach}/${landCount} land-nodes`);
  check(cycles === 0, `keine eltern-zyklen ${tag}`, `zyklen=${cycles}`);
  check(unresolved === 0, `alle elternpfade gueltig ${tag}`, `offen=${unresolved}`);
}

function riverCheck(terrain, tag) {
  const n = terrain.nodes.length;
  const land = terrain.land;
  const downstream = terrain.downstream;
  const upstream = terrain.upstream;
  const heights = terrain.initialHeight;
  const raw = terrain.heightRaw;
  const initialRaw = terrain.initialRaw;
  const edges = edgeSetOf(terrain);
  let landNodes = 0;
  let oceanNodes = 0;
  for (let i = 0; i < n; i++) {
    if (land[i]) landNodes++;
    else oceanNodes++;
  }
  let landDownstream = 0;
  let badSource = 0;
  let missingEdge = 0;
  let slopeBad = 0;
  let mouthUpMax = 0;
  let chainBad = 0;
  let chainOk = 0;
  let inDegreeOverOne = 0;
  const inDegree = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const j = downstream[i];
    if (j === -1) continue;
    landDownstream++;
    inDegree[j]++;
    if (!land[i]) badSource++;
    if (!hasEdge(edges, n, i, j)) missingEdge++;
    if (land[j]) {
      if (heights[j] > heights[i] + EPS) slopeBad++;
    } else {
      const rise = heights[j] - heights[i];
      if (rise > mouthUpMax) mouthUpMax = rise;
    }
    let cur = i;
    let steps = 0;
    let ok = false;
    while (steps <= n) {
      const next = downstream[cur];
      if (next === -1) {
        ok = !land[cur];
        break;
      }
      cur = next;
      if (!land[cur]) {
        ok = true;
        break;
      }
      steps++;
    }
    if (ok) chainOk++;
    else chainBad++;
  }
  for (let i = 0; i < n; i++) if (inDegree[i] > 1) inDegreeOverOne++;
  check(badSource === 0, `flusspfad nur von land ${tag}`, `falsche quellen=${badSource}`);
  check(missingEdge === 0, `flusskanten im graph ${tag}`, `fehlend=${missingEdge}`);
  check(slopeBad === 0, `landfluss nur bergab ${tag}`, `verstoesse=${slopeBad}`);
  check(mouthUpMax <= 0.05, `muendungshoehe begrenzt ${tag}`,
    `max anstieg=${mouthUpMax.toFixed(4)}`);
  check(chainOk === landDownstream, `flussbaum endet im ozean ${tag}`,
    `${chainOk}/${landDownstream}`);
  check(chainBad === 0, `keine fluss-zyklen ${tag}`, `zyklen=${chainBad}`);
  check(inDegreeOverOne > 0, `zusammenfluesse vorhanden ${tag}`,
    `${inDegreeOverOne} knoten mit zufluss`);
  check(landDownstream === landNodes, `alle land-nodes im netz ${tag}`,
    `${landDownstream}/${landNodes}`);

  let mouthOk = terrain.mouths.length > 0;
  let terminal = 0;
  for (let i = 0; i < n; i++) {
    const j = downstream[i];
    if (j !== -1 && land[i] && !land[j]) terminal++;
  }
  for (let m = 0; m < terrain.mouths.length; m++) {
    const mouth = terrain.mouths[m];
    if (downstream[mouth.land] !== mouth.ocean || !land[mouth.land]
      || land[mouth.ocean] || !hasEdge(edges, n, mouth.land, mouth.ocean)) {
      mouthOk = false;
    }
  }
  check(mouthOk && terrain.mouths.length === terminal, `muendungen am ozean ${tag}`,
    `${terrain.mouths.length} muendungen, ${terminal} terminal`);

  let volumeBad = 0;
  let volumeMaxErr = 0;
  for (let i = 0; i < n; i++) {
    let sum = 1.0;
    for (let u = 0; u < upstream[i].length; u++) sum += terrain.volumes[upstream[i][u]];
    const expected = sum * (1 - terrain.params.evaporationRate);
    const err = Math.abs(expected - terrain.volumes[i]);
    if (err > volumeMaxErr) volumeMaxErr = err;
    if (err > 1e-6) volumeBad++;
  }
  check(volumeBad === 0, `volumen mit evaporation ${tag}`,
    `max fehler=${volumeMaxErr.toExponential(2)}`);

  let landEdges = 0;
  let finalMono = 0;
  let finalMaxRise = 0;
  for (let i = 0; i < n; i++) {
    const j = downstream[i];
    if (j === -1 || !land[j]) continue;
    landEdges++;
    if (raw[j] <= raw[i] + EPS) finalMono++;
    else {
      const rise = raw[j] - raw[i];
      if (rise > finalMaxRise) finalMaxRise = rise;
    }
  }
  const monoShare = landEdges ? finalMono / landEdges : 0;
  check(monoShare >= 0.90, `finalhoehe flussabwaerts ${tag}`,
    `${(monoShare * 100).toFixed(1)} % nicht steigend, max=${finalMaxRise.toFixed(4)}`);
  check(finalMaxRise <= terrain.params.maxDelta + EPS, `finaler anstieg begrenzt ${tag}`,
    `max=${finalMaxRise.toFixed(4)}`);

  let incisionOk = 0;
  let incisionStrict = 0;
  let cutSum = 0;
  for (let i = 0; i < n; i++) {
    if (!land[i]) continue;
    if (raw[i] <= initialRaw[i] + EPS) incisionOk++;
    if (raw[i] < initialRaw[i] - 1e-6) {
      incisionStrict++;
      cutSum += initialRaw[i] - raw[i];
    }
  }
  check(incisionOk === landNodes, `final roh <= ausgangshoehe ${tag}`,
    `${incisionOk}/${landNodes}`);
  check(incisionStrict / landNodes > 0.9, `flusseinschnitt sichtbar ${tag}`,
    `${incisionStrict}/${landNodes} strikt tiefer, mittlere kappung=${(cutSum / Math.max(1, incisionStrict)).toFixed(4)}`);
}

function riverGeometryCheck(terrain, tag) {
  const nodes = terrain.nodes;
  const rivers = terrain.rivers;
  const volumes = terrain.volumes;
  const points = terrain.riverPoints;
  const offsets = terrain.riverPointOffsets;
  const segments = terrain.riverMeanderSegments;
  const factors = terrain.riverAmplitudeFactor;
  check(!!points && !!offsets && segments >= 8, `maender-polyline vorhanden ${tag}`,
    `${points ? points.length / 2 : 0} punkte, ${segments} segmente`);
  if (!points || !offsets || !segments) return;
  const mainThreshold = terrain.params.mainRiverThreshold || 8;
  let count = 0;
  let sum = 0;
  let min = Infinity;
  let max = 0;
  let naturalSum = 0;
  let naturalCount = 0;
  let naturalMin = Infinity;
  let naturalMax = 0;
  let constrainedCount = 0;
  let constrainedMin = Infinity;
  let mainSum = 0;
  let mainCount = 0;
  let brookSum = 0;
  let brookCount = 0;
  let maxTurn = 0;
  let badRange = 0;
  let badConstrained = 0;
  let backward = 0;
  let badLayout = 0;
  let endpointBad = 0;
  let nonFinite = 0;
  let totalLength = 0;
  for (let i = 0; i < rivers.length; i++) {
    const edge = rivers[i];
    const a = nodes[edge[0]];
    const b = nodes[edge[1]];
    if (!a || !b) continue;
    const factor = factors && factors.length > i ? factors[i] : 1;
    const start = offsets[i];
    const end = offsets[i + 1];
    if (end - start !== segments - 1) badLayout++;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const chord = Math.sqrt(dx * dx + dy * dy);
    if (!(chord > 1e-9)) continue;
    let px = a.x;
    let py = a.y;
    let length = 0;
    let prevT = 0;
    let prevSx = 0;
    let prevSy = 0;
    let hasPrev = false;
    for (let j = 0; j <= segments; j++) {
      let qx;
      let qy;
      if (j === segments) {
        qx = b.x;
        qy = b.y;
      } else if (j === 0) {
        qx = a.x;
        qy = a.y;
      } else {
        qx = points[(start + j - 1) * 2];
        qy = points[(start + j - 1) * 2 + 1];
      }
      if (!isFinite(qx) || !isFinite(qy)) nonFinite++;
      const sx = qx - px;
      const sy = qy - py;
      const seg = Math.sqrt(sx * sx + sy * sy);
      length += seg;
      if (j > 0) {
        const t = ((qx - a.x) * dx + (qy - a.y) * dy) / (chord * chord);
        if (t < prevT - 1e-4 || t > 1 + 1e-4) backward++;
        prevT = t;
        if (hasPrev) {
          const pseg = Math.sqrt(prevSx * prevSx + prevSy * prevSy);
          if (pseg > 1e-9 && seg > 1e-9) {
            let dot = (prevSx * sx + prevSy * sy) / (pseg * seg);
            if (dot > 1) dot = 1;
            else if (dot < -1) dot = -1;
            const turn = Math.acos(dot) * 180 / Math.PI;
            if (turn > maxTurn) maxTurn = turn;
          }
        }
        prevSx = sx;
        prevSy = sy;
        hasPrev = true;
      }
      px = qx;
      py = qy;
    }
    const firstX = points[start * 2];
    const firstY = points[start * 2 + 1];
    const lastX = points[(end - 1) * 2];
    const lastY = points[(end - 1) * 2 + 1];
    if (firstX === undefined || lastX === undefined
      || !isFinite(firstX) || !isFinite(lastX)) endpointBad++;
    const sinuosity = length / chord;
    count++;
    sum += sinuosity;
    totalLength += length;
    if (sinuosity < min) min = sinuosity;
    if (sinuosity > max) max = sinuosity;
    if (factor > 0.999) {
      naturalSum += sinuosity;
      naturalCount++;
      if (sinuosity < naturalMin) naturalMin = sinuosity;
      if (sinuosity > naturalMax) naturalMax = sinuosity;
      if (sinuosity < 1.10 || sinuosity > 1.52) badRange++;
    } else {
      constrainedCount++;
      if (sinuosity < constrainedMin) constrainedMin = sinuosity;
      if (sinuosity < 0.999 || sinuosity > 1.52) badConstrained++;
    }
    const v = Math.max(volumes[edge[0]] || 0, volumes[edge[1]] || 0);
    if (v >= mainThreshold) {
      mainSum += sinuosity;
      mainCount++;
    } else if (v < mainThreshold * 0.4) {
      brookSum += sinuosity;
      brookCount++;
    }
  }
  const mean = count > 0 ? sum / count : 1;
  const confluences = new Array(nodes.length);
  for (let i = 0; i < rivers.length; i++) {
    const b = rivers[i][1];
    if (!confluences[b]) confluences[b] = [];
    confluences[b].push(i);
  }
  function edgeVertex(e, k) {
    if (k === 0) return [nodes[rivers[e][0]].x, nodes[rivers[e][0]].y];
    if (k === segments) return [nodes[rivers[e][1]].x, nodes[rivers[e][1]].y];
    const p = (offsets[e] + k - 1) * 2;
    return [points[p], points[p + 1]];
  }
  function approachSinuosity(e, loM, hiM) {
    const worldMpp = 71000 / terrain.res;
    const lo = loM / worldMpp;
    const hi = hiM / worldMpp;
    const xs = new Float64Array(segments + 1);
    const ys = new Float64Array(segments + 1);
    const cum = new Float64Array(segments + 1);
    for (let k = 0; k <= segments; k++) {
      const q = edgeVertex(e, k);
      xs[k] = q[0];
      ys[k] = q[1];
    }
    cum[segments] = 0;
    for (let k = segments - 1; k >= 0; k--) {
      cum[k] = cum[k + 1] + Math.sqrt((xs[k] - xs[k + 1]) * (xs[k] - xs[k + 1])
        + (ys[k] - ys[k + 1]) * (ys[k] - ys[k + 1]));
    }
    const total = cum[0];
    if (!(total > 1e-9)) return 1;
    let dHi = hi < total ? hi : total;
    let dLo = lo < dHi ? lo : dHi;
    if (dHi - dLo < 1e-9) {
      dLo = 0;
      dHi = total;
    }
    function at(d) {
      let k = 0;
      while (k < segments && cum[k + 1] > d) k++;
      const span = cum[k] - cum[k + 1];
      const t = span > 1e-12 ? (d - cum[k + 1]) / span : 0;
      return [xs[k + 1] + (xs[k] - xs[k + 1]) * t,
        ys[k + 1] + (ys[k] - ys[k + 1]) * t];
    }
    const far = at(dHi);
    const near = at(dLo);
    let length = 0;
    let px = far[0];
    let py = far[1];
    for (let k = 1; k < segments; k++) {
      if (cum[k] >= dHi - 1e-12 || cum[k] <= dLo + 1e-12) continue;
      length += Math.sqrt((xs[k] - px) * (xs[k] - px)
        + (ys[k] - py) * (ys[k] - py));
      px = xs[k];
      py = ys[k];
    }
    length += Math.sqrt((near[0] - px) * (near[0] - px)
      + (near[1] - py) * (near[1] - py));
    const chord = Math.sqrt((far[0] - near[0]) * (far[0] - near[0])
      + (far[1] - near[1]) * (far[1] - near[1]));
    return chord > 1e-9 ? length / chord : 1;
  }
  const approachValues = [];
  const nearValues = [];
  let straightZones = 0;
  for (let i = 0; i < nodes.length; i++) {
    const list = confluences[i];
    if (!list || list.length < 2) continue;
    for (let q = 0; q < list.length; q++) {
      const value = approachSinuosity(list[q], 20, 100);
      approachValues.push(value);
      if (value < 1.0) straightZones++;
      nearValues.push(approachSinuosity(list[q], 0, 80));
    }
  }
  function summarize(values) {
    if (values.length === 0) return { mean: 1, median: 1, min: 1 };
    let total = 0;
    let min = Infinity;
    for (let i = 0; i < values.length; i++) {
      total += values[i];
      if (values[i] < min) min = values[i];
    }
    const sorted = values.slice().sort(function (a, b) { return a - b; });
    const mid = sorted.length >> 1;
    const median = sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) * 0.5 : sorted[mid];
    return { mean: total / values.length, median: median, min: min };
  }
  const approach = summarize(approachValues);
  const near = summarize(nearValues);
  let constrainedStraight = 0;
  for (let i = 0; i < rivers.length; i++) {
    const factor = factors && factors.length > i ? factors[i] : 1;
    if (factor > 0.999) continue;
    const a = nodes[rivers[i][0]];
    const b = nodes[rivers[i][1]];
    const chord = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
    if (!(chord > 1e-9)) continue;
    if (terrain.riverLengths[i] / chord < 1.05) constrainedStraight++;
  }
  check(approachValues.length > 0, `konfluenz-zonen ${tag}`,
    `${approachValues.length} zonen, ${terrain.metrics.riverConfluenceZones} anwendungen`);
  check(approach.mean >= 1.08 && approach.median >= 1.08,
    `konfluenz sinuositaet ${tag}`,
    `Ø ${approach.mean.toFixed(3)} · med ${approach.median.toFixed(3)} (20-100 m)`);
  check(approach.min >= 1.0 && straightZones === 0,
    `konfluenz keine geraden ${tag}`,
    `min ${approach.min.toFixed(3)} · gerade ${straightZones}`);
  check(near.mean >= 1.08 && near.median >= 1.08,
    `konfluenz naeherung ${tag}`,
    `Ø ${near.mean.toFixed(3)} · med ${near.median.toFixed(3)} (0-80 m)`);
  check(constrainedStraight / Math.max(1, constrainedCount) <= 0.01,
    `gedaempfte nicht global gerade ${tag}`,
    `${constrainedStraight}/${constrainedCount} < 1.05`);

  check(nonFinite === 0, `maender endlich ${tag}`, `${nonFinite}`);
  check(badLayout === 0, `maender layout ${tag}`, `${badLayout}`);
  check(endpointBad === 0, `maender endpunkte exakt ${tag}`, `${endpointBad}`);
  check(backward === 0, `maender keine rueckwaertsrichtung ${tag}`, `${backward}`);
  check(badRange === 0, `maender sinuositaet bereich ${tag}`,
    `${min.toFixed(3)}..${max.toFixed(3)} (nat. ${(naturalMin === Infinity ? 1 : naturalMin).toFixed(3)}..${naturalMax.toFixed(3)})`);
  check(badConstrained === 0, `konfliktdämpfung sinuositaet ${tag}`,
    `${constrainedCount} gedämpft, min ${(constrainedMin === Infinity ? 1 : constrainedMin).toFixed(3)}`);
  check(mean >= 1.15 && mean <= 1.5, `maender sinuositaet mittel ${tag}`,
    `Ø ${mean.toFixed(3)}`);
  check(maxTurn <= 60 + 1e-6, `maender keine scharfen knicke ${tag}`,
    `max ${maxTurn.toFixed(1)}°`);
  check(mainCount > 0 && brookCount > 0, `maender volumenklassen ${tag}`,
    `haupt ${mainCount} · bach ${brookCount}`);
  if (mainCount > 0 && brookCount > 0) {
    const mainMean = mainSum / mainCount;
    const brookMean = brookSum / brookCount;
    check(mainMean > brookMean, `maender hauptfluss staerker ${tag}`,
      `${mainMean.toFixed(3)} > ${brookMean.toFixed(3)}`);
  }
  check(Math.abs(terrain.metrics.riverSinuosityMean - mean) < 1e-9,
    `maender metrik mittel ${tag}`, `${mean.toFixed(3)}`);
  check(Math.abs(terrain.metrics.riverSinuosityMin - min) < 1e-9
    && Math.abs(terrain.metrics.riverSinuosityMax - max) < 1e-9,
    `maender metrik bereich ${tag}`, `${min.toFixed(3)}..${max.toFixed(3)}`);
  check(naturalCount > 0 && Math.abs(terrain.metrics.riverSinuosityNaturalMin
    - naturalMin) < 1e-9 && Math.abs(terrain.metrics.riverSinuosityNaturalMax
    - naturalMax) < 1e-9,
    `maender metrik natuerlicher bereich ${tag}`,
    `${(naturalMin === Infinity ? 1 : naturalMin).toFixed(3)}..${naturalMax.toFixed(3)}`);
  check(terrain.metrics.riverSinuosityConstrainedCount === constrainedCount,
    `maender metrik daempfung ${tag}`, `${constrainedCount}`);
  console.log(`INFO  maender ${tag} Ø=${mean.toFixed(3)} min=${min.toFixed(3)} max=${max.toFixed(3)} nat=${(naturalMin === Infinity ? 1 : naturalMin).toFixed(3)}..${naturalMax.toFixed(3)} gedämpft=${constrainedCount} haupt=${mainCount > 0 ? (mainSum / mainCount).toFixed(3) : '-'} bach=${brookCount > 0 ? (brookSum / brookCount).toFixed(3) : '-'} knick=${maxTurn.toFixed(1)}° laenge=${Math.round(totalLength)} px`);
}

function segmentDistanceCheck(ax, ay, bx, by, cx, cy, dx, dy) {
  function pointSegment(px, py, x0, y0, x1, y1) {
    const vx = x1 - x0;
    const vy = y1 - y0;
    const len = vx * vx + vy * vy;
    let t = len > 0 ? ((px - x0) * vx + (py - y0) * vy) / len : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const qx = x0 + vx * t;
    const qy = y0 + vy * t;
    return Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
  }
  function orient(x0, y0, x1, y1, x2, y2) {
    const v = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    return v > 0 ? 1 : (v < 0 ? -1 : 0);
  }
  function onSeg(x0, y0, x1, y1, px, py) {
    return px >= Math.min(x0, x1) && px <= Math.max(x0, x1)
      && py >= Math.min(y0, y1) && py <= Math.max(y0, y1);
  }
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  if ((o1 !== o2 && o3 !== o4)
    || (o1 === 0 && onSeg(ax, ay, bx, by, cx, cy))
    || (o2 === 0 && onSeg(ax, ay, bx, by, dx, dy))
    || (o3 === 0 && onSeg(cx, cy, dx, dy, ax, ay))
    || (o4 === 0 && onSeg(cx, cy, dx, dy, bx, by))) return 0;
  let best = pointSegment(ax, ay, cx, cy, dx, dy);
  let d = pointSegment(bx, by, cx, cy, dx, dy);
  if (d < best) best = d;
  d = pointSegment(cx, cy, ax, ay, bx, by);
  if (d < best) best = d;
  d = pointSegment(dx, dy, ax, ay, bx, by);
  if (d < best) best = d;
  return best;
}

function riverHydrologyCheck(terrain, tag) {
  const nodes = terrain.nodes;
  const rivers = terrain.rivers;
  const volumes = terrain.volumes;
  const downstream = terrain.downstream;
  const upstream = terrain.upstream;
  const n = nodes.length;
  const order = terrain.riverOrder;
  const perennial = terrain.riverPerennial;
  const display = terrain.riverDisplay;
  const strahler = terrain.strahler;
  const factors = terrain.riverAmplitudeFactor;
  const amplitude = terrain.riverAmplitude;
  const points = terrain.riverPoints;
  const offsets = terrain.riverPointOffsets;
  const segments = terrain.riverMeanderSegments;
  check(!!order && order.length === rivers.length
    && !!perennial && perennial.length === rivers.length
    && !!display && display.length === rivers.length,
    `hierarchie arrays ${tag}`, `${order ? order.length : 0} kanten`);
  if (!order || !perennial || !display) return;
  const indeg = new Int32Array(n);
  for (let i = 0; i < n; i++) indeg[i] = upstream[i].length;
  const queue = [];
  for (let i = 0; i < n; i++) if (indeg[i] === 0) queue.push(i);
  const recalc = new Uint8Array(n);
  let head = 0;
  while (head < queue.length) {
    const node = queue[head++];
    const children = upstream[node];
    if (children.length === 0) {
      recalc[node] = 1;
    } else {
      let max = 0;
      let count = 0;
      for (let c = 0; c < children.length; c++) {
        const value = recalc[children[c]];
        if (value > max) {
          max = value;
          count = 1;
        } else if (value === max) {
          count++;
        }
      }
      recalc[node] = count >= 2 ? max + 1 : max;
    }
    const parent = downstream[node];
    if (parent !== -1) {
      indeg[parent]--;
      if (indeg[parent] === 0) queue.push(parent);
    }
  }
  let strahlerBad = 0;
  for (let i = 0; i < n; i++) if (recalc[i] !== strahler[i]) strahlerBad++;
  check(strahlerBad === 0, `strahler-ordnung ${tag}`, `abweichungen=${strahlerBad}`);
  const hist = new Int32Array(9);
  let orderBad = 0;
  let perennialBad = 0;
  let displayBad = 0;
  let splitBad = 0;
  const visibleIn = new Int32Array(n);
  const visibleOut = new Int32Array(n);
  const hasOut = new Uint8Array(n);
  const volThreshold = terrain.params.riverPerennialVolume;
  for (let e = 0; e < rivers.length; e++) {
    const edge = rivers[e];
    hasOut[edge[0]] = 1;
    const expectedOrder = recalc[edge[0]] || 1;
    if (order[e] !== expectedOrder) orderBad++;
    hist[Math.min(8, order[e])]++;
    const v = Math.max(volumes[edge[0]] || 0, volumes[edge[1]] || 0);
    const expectedPerennial = order[e] >= 2 || v >= volThreshold ? 1 : 0;
    if (perennial[e] !== expectedPerennial) perennialBad++;
    if (display[e] !== perennial[e]) displayBad++;
    if (display[e]) {
      visibleIn[edge[1]]++;
      visibleOut[edge[0]]++;
    }
  }
  for (let i = 0; i < n; i++) {
    if (visibleOut[i] > 1) splitBad++;
    else if (hasOut[i] && visibleIn[i] >= 2 && visibleOut[i] !== 1) splitBad++;
  }
  let histBad = 0;
  const metricHist = terrain.metrics.riverOrderHistogram || [];
  for (let o = 1; o < hist.length; o++) if ((metricHist[o] || 0) !== hist[o]) histBad++;
  check(orderBad === 0, `kanten-ordnung ${tag}`, `abweichungen=${orderBad}`);
  check(perennialBad === 0, `perennial-regel ${tag}`, `abweichungen=${perennialBad}`);
  check(displayBad === 0, `display baseline ${tag}`, `abweichungen=${displayBad}`);
  check(histBad === 0, `ordnungs-histogramm ${tag}`, `${hist.slice(1).join(',')}`);
  check(splitBad === 0, `splits ${tag}`, `${splitBad}`);
  check(terrain.metrics.riverSplits === 0, `split-metrik ${tag}`,
    `${terrain.metrics.riverSplits}`);
  check(terrain.metrics.riverDisplayDensity > 0
    && terrain.metrics.riverDisplayDensity <= terrain.metrics.riverAllDensity + 1e-9,
    `sichtbare dichte ${tag}`,
    `${terrain.metrics.riverDisplayDensity.toFixed(1)} / ${terrain.metrics.riverAllDensity.toFixed(1)}`);
  check(isFinite(terrain.metrics.riverMinClearance)
    && terrain.metrics.riverMinClearance >= terrain.metrics.riverClearancePx - 1e-6,
    `mindestabstand ${tag}`,
    `${terrain.metrics.riverMinClearance.toFixed(4)} >= ${terrain.metrics.riverClearancePx.toFixed(4)}`);
  const clearance = terrain.metrics.riverClearancePx;
  const cell = Math.max(2, terrain.res / 128);
  const buckets = new Map();
  let maxAmp = 0;
  const amps = new Float64Array(rivers.length);
  for (let e = 0; e < rivers.length; e++) {
    amps[e] = amplitude ? Math.abs(amplitude[e]) : 0;
    if (amps[e] > maxAmp) maxAmp = amps[e];
  }
  for (let e = 0; e < rivers.length; e++) {
    const a = nodes[rivers[e][0]];
    const b = nodes[rivers[e][1]];
    const cx0 = Math.floor(Math.min(a.x, b.x) / cell);
    const cx1 = Math.floor(Math.max(a.x, b.x) / cell);
    const cy0 = Math.floor(Math.min(a.y, b.y) / cell);
    const cy1 = Math.floor(Math.max(a.y, b.y) / cell);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const key = cx + ',' + cy;
        let list = buckets.get(key);
        if (!list) {
          list = [];
          buckets.set(key, list);
        }
        list.push(e);
      }
    }
  }
  function sharesNode(e1, e2) {
    const x = rivers[e1];
    const y = rivers[e2];
    return x[0] === y[0] || x[0] === y[1] || x[1] === y[0] || x[1] === y[1];
  }
  function edgePoint(e, k) {
    const edge = rivers[e];
    if (k === 0) return [nodes[edge[0]].x, nodes[edge[0]].y];
    if (k === segments) return [nodes[edge[1]].x, nodes[edge[1]].y];
    const p = (offsets[e] + k - 1) * 2;
    return [points[p], points[p + 1]];
  }
  let crossings = 0;
  let measured = 0;
  let minClearance = clearance;
  for (let e = 0; e < rivers.length; e++) {
    const reach = amps[e] + maxAmp + clearance;
    const a = nodes[rivers[e][0]];
    const b = nodes[rivers[e][1]];
    const cx0 = Math.floor((Math.min(a.x, b.x) - reach) / cell);
    const cx1 = Math.floor((Math.max(a.x, b.x) + reach) / cell);
    const cy0 = Math.floor((Math.min(a.y, b.y) - reach) / cell);
    const cy1 = Math.floor((Math.max(a.y, b.y) + reach) / cell);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const list = buckets.get(cx + ',' + cy);
        if (!list) continue;
        for (let q = 0; q < list.length; q++) {
          const j = list[q];
          if (j <= e || sharesNode(e, j)) continue;
          const c = nodes[rivers[j][0]];
          const d = nodes[rivers[j][1]];
          const chordDist = segmentDistanceCheck(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
          if (chordDist >= amps[e] + amps[j] + clearance + 1e-9) continue;
          measured++;
          for (let k = 0; k < segments; k++) {
            const p0 = edgePoint(e, k);
            const p1 = edgePoint(e, k + 1);
            for (let l = 0; l < segments; l++) {
              const q0 = edgePoint(j, l);
              const q1 = edgePoint(j, l + 1);
              const dist = segmentDistanceCheck(p0[0], p0[1], p1[0], p1[1],
                q0[0], q0[1], q1[0], q1[1]);
              if (dist < minClearance) minClearance = dist;
              if (dist <= 1e-9) crossings++;
            }
          }
        }
      }
    }
  }
  check(crossings === 0, `kreuzungen ${tag}`, `${crossings} bei ${measured} paaren`);
  check(terrain.metrics.riverCrossings === crossings, `kreuzungs-metrik ${tag}`,
    `${terrain.metrics.riverCrossings} == ${crossings}`);
  check(minClearance >= clearance - 1e-6, `konflikt abstand ${tag}`,
    `${minClearance.toFixed(4)} >= ${clearance.toFixed(4)}`);
  console.log(`INFO  hydrologie ${tag} ordnung=${hist.slice(1).join('/')} sichtbar=${(terrain.metrics.riverDisplayShare * 100).toFixed(1)}% dichte=${terrain.metrics.riverDisplayDensity.toFixed(0)}/${terrain.metrics.riverPerennialDensity.toFixed(0)}/${terrain.metrics.riverAllDensity.toFixed(0)} px/1000px² kreuzungen=${crossings} splits=${splitBad} minAbstand=${minClearance.toFixed(3)}px`);
}

function gridCheck(terrain, tag) {
  const grid = terrain.heightGrid;
  const mask = terrain.mask;
  let nan = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i];
    if (!isFinite(v)) nan++;
    if (mask[i]) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  check(nan === 0, `hoehenfeld ohne NaN ${tag}`, `${grid.length} pixel`);
  check(lo >= -1e-6 && hi <= 1 + 1e-6, `hoehenbereich ${tag}`,
    `${lo.toFixed(4)}..${hi.toFixed(4)}`);
  check(hi - lo > 0.5, `hoehen-relief ${tag}`, `spanne=${(hi - lo).toFixed(3)}`);
}

const summary = [];

for (const res of [512, 1024]) {
  const radius = res === 512 ? 1 : 2;
  const t0 = performance.now();
  const first = buildTerrain({ seed: 7, res: res, radius: radius });
  const firstMs = performance.now() - t0;
  const t1 = performance.now();
  const again = buildTerrain({ seed: 7, res: res, radius: radius });
  const againMs = performance.now() - t1;
  const tm = first.timings;
  console.log(`INFO  ${res}  build=${firstMs.toFixed(0)}/${againMs.toFixed(0)} ms nodes=${first.nodes.length} rivers=${first.rivers.length} mouths=${first.mouths.length} hash=${first.hash}`);
  console.log(`INFO  ${res}  timings mask=${tm.maskMs.toFixed(0)} fields=${tm.fieldsMs.toFixed(0)} heights=${tm.heightMs.toFixed(0)} rivers=${tm.riversMs.toFixed(0)} render=${tm.renderMs.toFixed(0)} ms`);
  check(firstMs <= BUILD_LIMIT_MS, `build-zeit ${res}`,
    `${firstMs.toFixed(0)} ms <= ${BUILD_LIMIT_MS} ms`);
  check(first.nodes.length >= NODE_MIN && first.nodes.length <= NODE_MAX,
    `node-zahl ${res}`, `${first.nodes.length} (${NODE_MIN}..${NODE_MAX})`);
  check(first.hash === again.hash, `determinismus hash ${res}`, first.hash);
  let heightSame = first.height.length === again.height.length;
  if (heightSame) {
    for (let i = 0; i < first.height.length; i++) {
      if (first.height[i] !== again.height[i]) {
        heightSame = false;
        break;
      }
    }
  }
  check(heightSame, `determinismus hoehen ${res}`, `${first.height.length} nodes`);
  let gridSame = true;
  for (let i = 0; i < first.heightGrid.length; i++) {
    if (first.heightGrid[i] !== again.heightGrid[i]) {
      gridSame = false;
      break;
    }
  }
  check(gridSame, `determinismus grid ${res}`, `${first.heightGrid.length} pixel`);
  let pointsSame = first.riverPoints && again.riverPoints
    && first.riverPoints.length === again.riverPoints.length;
  if (pointsSame) {
    for (let i = 0; i < first.riverPoints.length; i++) {
      if (first.riverPoints[i] !== again.riverPoints[i]) {
        pointsSame = false;
        break;
      }
    }
  }
  check(pointsSame, `determinismus maender ${res}`,
    `${first.riverPoints ? first.riverPoints.length / 2 : 0} punkte`);
  let offsetsSame = first.riverPointOffsets && again.riverPointOffsets
    && first.riverPointOffsets.length === again.riverPointOffsets.length;
  if (offsetsSame) {
    for (let i = 0; i < first.riverPointOffsets.length; i++) {
      if (first.riverPointOffsets[i] !== again.riverPointOffsets[i]) {
        offsetsSame = false;
        break;
      }
    }
  }
  check(offsetsSame, `determinismus maender-offsets ${res}`,
    `${first.riverPointOffsets ? first.riverPointOffsets.length : 0} offsets`);
  let hierarchySame = true;
  const hierarchyKeys = ['riverOrder', 'riverPerennial', 'riverDisplay',
    'riverAmplitudeFactor', 'strahler'];
  for (let k = 0; k < hierarchyKeys.length; k++) {
    const a = first[hierarchyKeys[k]];
    const b = again[hierarchyKeys[k]];
    if (!a || !b || a.length !== b.length) {
      hierarchySame = false;
      break;
    }
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        hierarchySame = false;
        break;
      }
    }
    if (!hierarchySame) break;
  }
  check(hierarchySame, `determinismus hierarchie ${res}`,
    hierarchyKeys.join(', '));
  check(first.metrics.riverSinuosityMean === again.metrics.riverSinuosityMean
    && first.metrics.riverMaxTurnDeg === again.metrics.riverMaxTurnDeg,
    `determinismus maender-metriken ${res}`,
    `${first.metrics.riverSinuosityMean.toFixed(3)}`);
  check(/^[0-9a-f]{8}$/.test(first.metrics.riverGeometryHash || '')
    && first.metrics.riverGeometryHash === again.metrics.riverGeometryHash,
    `determinismus maender-hash ${res}`, `${first.metrics.riverGeometryHash}`);
  check(/^[0-9a-f]{8}$/.test(first.hash), `hash-format ${res}`, first.hash);

  const builds = new Map();
  builds.set(7, first);
  for (const seed of SEEDS) {
    if (seed === 7) continue;
    builds.set(seed, buildTerrain({ seed: seed, res: res, radius: radius }));
  }
  const hashes = [];
  for (const seed of SEEDS) {
    const terrain = builds.get(seed);
    const tag = `${res}/${seed}`;
    console.log(`INFO  ${tag}  nodes=${terrain.nodes.length} land=${terrain.land.reduce((s, v) => s + v, 0)} rivers=${terrain.rivers.length} mouths=${terrain.mouths.length} hash=${terrain.hash} build=${terrain.buildMs.toFixed(0)} ms`);
    check(terrain.hash === terrain.hash && /^[0-9a-f]{8}$/.test(terrain.hash),
      `hash ${tag}`, terrain.hash);
    landPathCheck(terrain, tag);
    riverCheck(terrain, tag);
    riverGeometryCheck(terrain, tag);
    riverHydrologyCheck(terrain, tag);
    gridCheck(terrain, tag);
    hashes.push(terrain.hash);
    allHashes.push(terrain.hash);
    summary.push({
      res: res,
      seed: seed,
      nodes: terrain.nodes.length,
      rivers: terrain.rivers.length,
      mouths: terrain.mouths.length,
      hash: terrain.hash,
      ms: terrain.buildMs,
    });
  }
  check(new Set(hashes).size === hashes.length, `seed-varianten ${res}`, hashes.join(' '));
  check(builds.get(7).hash !== builds.get(8).hash, `seed 7 != 8 ${res}`,
    builds.get(7).hash + ' != ' + builds.get(8).hash);
}

check(new Set(allHashes).size === allHashes.length, 'res/seed-kombinationen eindeutig',
  `${allHashes.length} hashes`);

console.log('INFO  summary');
for (let i = 0; i < summary.length; i++) {
  const s = summary[i];
  console.log(`INFO  ${s.res}/${s.seed} nodes=${s.nodes} rivers=${s.rivers} mouths=${s.mouths} hash=${s.hash} build=${s.ms.toFixed(0)} ms`);
}

console.log(fail === 0 ? 'STEP3_OK' : 'STEP3_FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);


