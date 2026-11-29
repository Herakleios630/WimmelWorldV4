'use strict';

// M0 instrumentation: read-only baseline of river/water invariants.
// Does not modify production files, parameters or defaults.

const { buildTerrain } = require('./terrain.js');
const climateApi = require('./climate.js');
const aoiApi = require('./aoi.js');

const SEED = 7;
const TERRAIN_RES = 1024;
const AOI_SIZES = [512, 1024];
const AOI_COMMON = {
  seed: SEED,
  cx: 512,
  cy: 512,
  microreliefMeters: 0.6,
};
const MEANDER_MAX_LATERAL = 0.27;

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i) & 0xff;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function q(value) {
  return Number.isFinite(value) ? value.toFixed(6) : 'nan';
}

function isVisible(river) {
  return river.display === undefined || river.display !== 0;
}

function isWaterActive(river) {
  return river.perennial === 1 || (river.order || 1) >= 2;
}

function riverKey(river) {
  return river.a < river.b ? river.a + ',' + river.b : river.b + ',' + river.a;
}

function vertexCount(river) {
  return river.points && river.points.length >= 4 ? river.points.length / 2 : 2;
}

function vertex(river, k) {
  if (!river.points || river.points.length < 4) {
    return k === 0 ? [river.ax, river.ay] : [river.bx, river.by];
  }
  return [river.points[k * 2], river.points[k * 2 + 1]];
}

function polylineSegments(river) {
  const count = vertexCount(river);
  if (count < 2) return [];
  const segments = [];
  for (let k = 0; k < count - 1; k++) {
    const a = vertex(river, k);
    const b = vertex(river, k + 1);
    segments.push([a[0], a[1], b[0], b[1]]);
  }
  return segments;
}

function chordSegment(river) {
  return [river.ax, river.ay, river.bx, river.by];
}

function sharesNode(a, b) {
  return a.a === b.a || a.a === b.b || a.b === b.a || a.b === b.b;
}

function orient(ax, ay, bx, by, cx, cy) {
  const value = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  return value > 0 ? 1 : (value < 0 ? -1 : 0);
}

function onSegment(ax, ay, bx, by, px, py) {
  return px >= Math.min(ax, bx) - 1e-9 && px <= Math.max(ax, bx) + 1e-9
    && py >= Math.min(ay, by) - 1e-9 && py <= Math.max(ay, by) + 1e-9;
}

function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(ax, ay, bx, by, cx, cy)) return true;
  if (o2 === 0 && onSegment(ax, ay, bx, by, dx, dy)) return true;
  if (o3 === 0 && onSegment(cx, cy, dx, dy, ax, ay)) return true;
  if (o4 === 0 && onSegment(cx, cy, dx, dy, bx, by)) return true;
  return false;
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const qx = ax + dx * t - px;
  const qy = ay + dy * t - py;
  return Math.sqrt(qx * qx + qy * qy);
}

function segmentDistance(a, b) {
  if (segmentsIntersect(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3])) {
    return 0;
  }
  let best = pointSegmentDistance(a[0], a[1], b[0], b[1], b[2], b[3]);
  let d = pointSegmentDistance(a[2], a[3], b[0], b[1], b[2], b[3]);
  if (d < best) best = d;
  d = pointSegmentDistance(b[0], b[1], a[0], a[1], a[2], a[3]);
  if (d < best) best = d;
  d = pointSegmentDistance(b[2], b[3], a[0], a[1], a[2], a[3]);
  if (d < best) best = d;
  return best;
}

function segmentsBBox(segments, pad) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s[0] < minX) minX = s[0];
    if (s[2] < minX) minX = s[2];
    if (s[0] > maxX) maxX = s[0];
    if (s[2] > maxX) maxX = s[2];
    if (s[1] < minY) minY = s[1];
    if (s[3] < minY) minY = s[3];
    if (s[1] > maxY) maxY = s[1];
    if (s[3] > maxY) maxY = s[3];
  }
  return [minX - pad, minY - pad, maxX + pad, maxY + pad];
}

function bboxOverlap(a, b) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

// Independent pairwise segment intersection with the width corridor.
// Pairs sharing a graph node are skipped (confluences are not crossings).
function measureCrossings(rivers, mode) {
  const entries = [];
  for (let i = 0; i < rivers.length; i++) {
    const river = rivers[i];
    if (!isVisible(river) || !((river.width || 0) > 0)) continue;
    const segments = mode === 'before' ? [chordSegment(river)] : polylineSegments(river);
    const pad = (river.width || 0) * 0.5;
    entries.push({
      river: river,
      segments: segments,
      bbox: segmentsBBox(segments, pad),
      width: river.width || 0,
    });
  }
  let count = 0;
  for (let i = 0; i < entries.length; i++) {
    const a = entries[i];
    for (let j = i + 1; j < entries.length; j++) {
      const b = entries[j];
      if (sharesNode(a.river, b.river)) continue;
      if (!bboxOverlap(a.bbox, b.bbox)) continue;
      const corridor = (a.width + b.width) * 0.5;
      for (let m = 0; m < a.segments.length; m++) {
        const sa = a.segments[m];
        for (let n = 0; n < b.segments.length; n++) {
          const sb = b.segments[n];
          if (segmentsIntersect(sa[0], sa[1], sa[2], sa[3],
            sb[0], sb[1], sb[2], sb[3])) {
            count++;
          } else if (corridor > 0 && segmentDistance(sa, sb) <= corridor + 1e-9) {
            count++;
          }
        }
      }
    }
  }
  return count;
}

function measureUphill(aoi) {
  const size = aoi.size;
  const height = aoi.height;
  const water = aoi.water;
  let uphill = 0;
  let sections = 0;
  let maxRise = 0;
  for (let i = 0; i < aoi.rivers.length; i++) {
    const river = aoi.rivers[i];
    if (!isVisible(river) || !((river.width || 0) > 0)) continue;
    const count = vertexCount(river);
    let prev = null;
    for (let k = 0; k < count; k++) {
      const p = vertex(river, k);
      const x = p[0];
      const y = p[1];
      if (!(x >= 0 && y >= 0 && x <= size - 1 && y <= size - 1)) {
        prev = null;
        continue;
      }
      const cellX = Math.round(x);
      const cellY = Math.round(y);
      const idx = cellY * size + cellX;
      if (water[idx]) {
        prev = null;
        continue;
      }
      const value = height[idx];
      if (prev !== null) {
        sections++;
        const rise = value - prev;
        if (rise > 0) {
          uphill++;
          if (rise > maxRise) maxRise = rise;
        }
      }
      prev = value;
    }
  }
  return { uphill: uphill, sections: sections, maxRise: maxRise };
}

function polylineLength(river) {
  const count = vertexCount(river);
  let length = 0;
  let prev = vertex(river, 0);
  for (let k = 1; k < count; k++) {
    const p = vertex(river, k);
    const dx = p[0] - prev[0];
    const dy = p[1] - prev[1];
    length += Math.sqrt(dx * dx + dy * dy);
    prev = p;
  }
  return length;
}

function riverSinuosity(river) {
  const dx = river.bx - river.ax;
  const dy = river.by - river.ay;
  const chord = Math.sqrt(dx * dx + dy * dy);
  return chord > 1e-9 ? polylineLength(river) / chord : 1;
}

function stats(values) {
  if (values.length === 0) {
    return { count: 0, mean: 0, min: 0, max: 0, median: 0 };
  }
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const sorted = values.slice().sort(function (a, b) { return a - b; });
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) * 0.5 : sorted[mid];
  return { count: values.length, mean: sum / values.length, min: min, max: max, median: median };
}

function measureSinuosityGroups(rivers) {
  const active = [];
  const inactive = [];
  for (let i = 0; i < rivers.length; i++) {
    const river = rivers[i];
    if (!((river.width || 0) > 0)) continue;
    const value = riverSinuosity(river);
    if (isWaterActive(river)) active.push(value);
    else inactive.push(value);
  }
  return { active: stats(active), inactive: stats(inactive) };
}

function measureAmplitude(rivers, factorByKey) {
  const values = [];
  let missing = 0;
  for (let i = 0; i < rivers.length; i++) {
    const river = rivers[i];
    if (!isVisible(river) || !((river.width || 0) > 0)) continue;
    const key = riverKey(river);
    if (!factorByKey.has(key)) {
      missing++;
      continue;
    }
    values.push(factorByKey.get(key));
  }
  const result = stats(values);
  let straight = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] < 0.5) straight++;
  }
  result.straightShare = values.length > 0 ? straight / values.length : 0;
  result.missing = missing;
  return result;
}

// Bed corridor follows v1 waterBedHalf metrics: core radius in AOI samples.
function bedCoreRadius(width) {
  const w = width > 0 ? width : 1;
  return Math.max(0.75, w * 0.5) + 1;
}

function measureEmptyBeds(aoi) {
  const size = aoi.size;
  const total = size * size;
  const water = aoi.waterBand || aoi.water;
  const bed = new Uint8Array(total);
  for (let i = 0; i < aoi.rivers.length; i++) {
    const river = aoi.rivers[i];
    if (!isVisible(river) || !((river.width || 0) > 0)) continue;
    const core = bedCoreRadius(river.width);
    const segments = polylineSegments(river);
    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const minX = Math.max(0, Math.floor(Math.min(seg[0], seg[2]) - core));
      const maxX = Math.min(size - 1, Math.ceil(Math.max(seg[0], seg[2]) + core));
      const minY = Math.max(0, Math.floor(Math.min(seg[1], seg[3]) - core));
      const maxY = Math.min(size - 1, Math.ceil(Math.max(seg[1], seg[3]) + core));
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          const idx = y * size + x;
          if (bed[idx]) continue;
          if (pointSegmentDistance(px, py, seg[0], seg[1], seg[2], seg[3]) <= core) {
            bed[idx] = 1;
          }
        }
      }
    }
  }
  let bedCells = 0;
  let emptyBeds = 0;
  for (let i = 0; i < total; i++) {
    if (!bed[i]) continue;
    bedCells++;
    if (!water[i]) emptyBeds++;
  }
  return {
    bedCells: bedCells,
    emptyBeds: emptyBeds,
    emptyBedShare: bedCells > 0 ? emptyBeds / bedCells : 0,
    emptyBedShareOfAoi: total > 0 ? emptyBeds / total : 0,
  };
}

function buildFactorMap(terrain) {
  const map = new Map();
  if (!terrain.riverAmplitudeFactor) return map;
  for (let i = 0; i < terrain.rivers.length; i++) {
    const edge = terrain.rivers[i];
    const key = edge[0] < edge[1] ? edge[0] + ',' + edge[1] : edge[1] + ',' + edge[0];
    if (!map.has(key)) map.set(key, terrain.riverAmplitudeFactor[i]);
  }
  return map;
}

function measure(aoi, factorByKey) {
  const visible = aoi.rivers.filter(function (river) {
    return isVisible(river) && (river.width || 0) > 0;
  });
  const uphill = measureUphill(aoi);
  const crossingsBefore = measureCrossings(aoi.rivers, 'before');
  const crossingsAfter = measureCrossings(aoi.rivers, 'after');
  const sinuosity = measureSinuosityGroups(aoi.rivers);
  const amplitude = measureAmplitude(aoi.rivers, factorByKey);
  const beds = measureEmptyBeds(aoi);
  return {
    size: aoi.size,
    aoiHash: aoi.hash,
    rivers: aoi.rivers.length,
    visibleRivers: visible.length,
    uphill: uphill.uphill,
    sections: uphill.sections,
    maxRise: uphill.maxRise,
    crossingsBefore: crossingsBefore,
    crossingsAfter: crossingsAfter,
    sinuosity: sinuosity,
    amplitude: amplitude,
    beds: beds,
    buildMs: aoi.buildMs,
  };
}

function invariantHash(m) {
  const parts = [
    'v1',
    m.size,
    m.aoiHash,
    m.rivers,
    m.visibleRivers,
    m.uphill,
    m.sections,
    q(m.maxRise),
    m.crossingsBefore,
    m.crossingsAfter,
    m.sinuosity.active.count,
    q(m.sinuosity.active.mean),
    q(m.sinuosity.active.min),
    q(m.sinuosity.active.max),
    m.sinuosity.inactive.count,
    q(m.sinuosity.inactive.mean),
    q(m.sinuosity.inactive.min),
    q(m.sinuosity.inactive.max),
    m.amplitude.count,
    q(m.amplitude.min),
    q(m.amplitude.mean),
    q(m.amplitude.median),
    q(m.amplitude.straightShare),
    q(m.amplitude.missing),
    m.beds.bedCells,
    m.beds.emptyBeds,
    q(m.beds.emptyBedShare),
    q(m.beds.emptyBedShareOfAoi),
  ];
  return fnv1a(parts.join('|'));
}

const t0 = performance.now();
const terrain = buildTerrain({ seed: SEED, res: TERRAIN_RES, radius: 2 });
const terrainMs = performance.now() - t0;
check(/^[0-9a-f]{8}$/.test(terrain.hash), 'terrain hash', terrain.hash);

const tClimate = performance.now();
const climate = climateApi.buildClimate({ terrain: terrain, seed: SEED, res: TERRAIN_RES });
const climateMs = performance.now() - tClimate;
check(/^[0-9a-f]{8}$/.test(climate.hash), 'climate hash', climate.hash);

const factorByKey = buildFactorMap(terrain);
const results = [];
let determinismOk = true;

for (let i = 0; i < AOI_SIZES.length; i++) {
  const size = AOI_SIZES[i];
  const options = Object.assign({}, AOI_COMMON, {
    terrain: terrain,
    nodes: terrain.nodes,
    climate: climate,
    size: size,
  });
  const aoi = aoiApi.buildAOI(options);
  const measured = measure(aoi, factorByKey);
  measured.hash = invariantHash(measured);
  results.push(measured);

  check(/^[0-9a-f]{8}$/.test(aoi.hash), `aoi hash ${size}`, aoi.hash);
  check(Number.isFinite(measured.uphill) && measured.uphill >= 0,
    `uphill ${size}`, String(measured.uphill));
  check(Number.isFinite(measured.crossingsBefore) && measured.crossingsBefore >= 0,
    `crossings before ${size}`, String(measured.crossingsBefore));
  check(Number.isFinite(measured.crossingsAfter) && measured.crossingsAfter >= 0,
    `crossings after ${size}`, String(measured.crossingsAfter));
  check(measured.beds.bedCells > 0, `bed cells ${size}`, String(measured.beds.bedCells));
  check(measured.amplitude.missing === 0, `amplitude map ${size}`,
    `${measured.amplitude.missing} ohne terrain-Kante`);

  if (size === 512) {
    const again = aoiApi.buildAOI(options);
    determinismOk = again.hash === aoi.hash;
    check(determinismOk, 'determinismus aoi 512', `${aoi.hash} == ${again.hash}`);
  }
}

const wallMs = performance.now() - t0;

function fmt(value, digits) {
  return Number.isFinite(value) ? value.toFixed(digits === undefined ? 3 : digits) : 'nan';
}

console.log('');
console.log('M0 RIVER INVARIANTS  seed=7  terrain=' + TERRAIN_RES
  + '  radius=2  aoi=default  center=512,512');
console.log('size | visible/total | uphill | crossBefore/After | sinu active mean/min/max (n)'
  + ' | sinu inactive mean/min/max (n) | straight<50% | emptyBeds/bedCells (share)'
  + ' | ampFactor min/mean/median | buildMs');
for (let i = 0; i < results.length; i++) {
  const m = results[i];
  const a = m.sinuosity.active;
  const n = m.sinuosity.inactive;
  console.log([
    m.size,
    m.visibleRivers + '/' + m.rivers,
    m.uphill + ' (' + m.sections + ' sec, max ' + fmt(m.maxRise, 4) + ' m)',
    m.crossingsBefore + '/' + m.crossingsAfter,
    fmt(a.mean) + '/' + fmt(a.min) + '/' + fmt(a.max) + ' (' + a.count + ')',
    fmt(n.mean) + '/' + fmt(n.min) + '/' + fmt(n.max) + ' (' + n.count + ')',
    fmt(m.amplitude.straightShare * 100, 1) + '%',
    m.beds.emptyBeds + '/' + m.beds.bedCells + ' (' + fmt(m.beds.emptyBedShare * 100, 1) + '%)',
    fmt(m.amplitude.min, 3) + '/' + fmt(m.amplitude.mean, 3) + '/' + fmt(m.amplitude.median, 3),
    fmt(m.buildMs, 0),
  ].join(' | '));
}
console.log('');
for (let i = 0; i < results.length; i++) {
  const m = results[i];
  console.log(`HASH  ${m.size}  invariants=${m.hash}  aoi=${m.aoiHash}`);
}
console.log(`HASH  terrain=${terrain.hash}  climate=${climate.hash}`);
console.log(`TIME  terrain=${fmt(terrainMs, 0)} ms  climate=${fmt(climateMs, 0)} ms`
  + `  total=${fmt(wallMs, 0)} ms  determinism512=${determinismOk}`);
console.log('NOTE  crossings before = node-edge chords, after = drawn meander polylines;'
  + ' corridor = (w1+w2)/2; shared-node pairs skipped.');
console.log('NOTE  sinuosity groups use riverWaterActive; amplitude/straight/emptyBeds use'
  + ' visible rivers (display!=0, width>0).');

if (fail > 0) {
  console.log(`RIVER_INVARIANTS_FAIL  ${fail} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('RIVER_INVARIANTS_OK');
}
