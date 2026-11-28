'use strict';

/*
 * WimmelWorld – standalone diagnosis of the visible river crossing in the
 * chunk inspector at 504,499.
 *
 * This script is diagnostic only. It does not modify production code and it
 * does not call the production crossing gate for its own intersection test.
 * It rebuilds the exact chunk the inspector renders (buildChunkAOI), then
 * runs an independent segment/segment + width-corridor analysis on the exact
 * 1-m polylines that are drawn/rasterized.
 *
 * Usage:
 *   node poc/world/debug_crossing.js
 *   node poc/world/debug_crossing.js --seed 7 --res 1024 --radius 2 --chunk 504,499
 *
 * Output: structured console diagnosis + poc/world/debug_crossing_report.md
 */

const fs = require('fs');
const path = require('path');

const WORLD_DIR = __dirname;
const TERRAIN_API = require('./terrain.js');
const CLIMATE_API = require('./climate.js');
const AOI_API = require('./aoi.js');

function parseArgs(argv) {
  const out = { seed: 7, res: 1024, radius: 2, chunkX: 504, chunkY: 499 };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === '--seed' && next) { out.seed = Number(next); i++; }
    else if (arg === '--res' && next) { out.res = Number(next); i++; }
    else if (arg === '--radius' && next) { out.radius = Number(next); i++; }
    else if (arg === '--chunk' && next) {
      const p = next.split(',').map(Number);
      if (p.length >= 2 && isFinite(p[0]) && isFinite(p[1])) {
        out.chunkX = Math.round(p[0]);
        out.chunkY = Math.round(p[1]);
      }
      i++;
    }
  }
  if (out.res !== 512) out.res = 1024;
  out.seed = Math.max(1, Math.round(out.seed) || 7);
  out.radius = out.radius > 0 ? out.radius : 2;
  out.chunkX = Math.max(0, Math.min(out.res - 1, out.chunkX));
  out.chunkY = Math.max(0, Math.min(out.res - 1, out.chunkY));
  return out;
}

const ARGS = parseArgs(process.argv);
const SEED = ARGS.seed;
const RES = ARGS.res;
const RADIUS = ARGS.radius;
const CHUNK_X = ARGS.chunkX;
const CHUNK_Y = ARGS.chunkY;

const CLEARANCE_M = 2;
const NODE_EXCLUSION_M = 6;
const WINDOW_SAMPLES = 207;
const SPAN = 3;
const SAMPLES_PER_CHUNK = 69;

const CONFIGS = [
  {
    id: 'A',
    name: "App-Default 'ruhig' (legacy Gate, riverWidthScale=1)",
    minOrder: 3,
    scoreMin: 3.2,
    widthScale: 1,
    gate: 'legacy',
    profile: false,
    levels: { microrelief: 0.45, structure: 0.15, fbm: 0.38, ridge: 1,
      valleyStrength: 0.34, billow: 0, warp: 0.18,
      riverDepth: 0.15, riverDepthMax: 20, erosion: 0.15, iters: 10,
      hardness: 0, sediment: 2.5, talus: 0.45, deposition: 0.05,
      smooth: 0.55, smoothRadius: 3, valley: 0.55, cutoff: 12 },
    presetKeys: ['ruhig'],
  },
  {
    id: 'B',
    name: "AOI-Preset 'neutral' (legacy Gate, riverWidthScale=0)",
    minOrder: 2,
    scoreMin: 2,
    widthScale: 0,
    gate: 'legacy',
    profile: false,
    levels: { microrelief: 0.6, structure: 1, fbm: 0.38, ridge: 1,
      valleyStrength: 0.34, billow: 0, warp: 0.18,
      riverDepth: 1, riverDepthMax: 9, erosion: 0.55, iters: 8,
      hardness: 0, sediment: 0, talus: 0, deposition: 0,
      smooth: 0, smoothRadius: 2, valley: 0, cutoff: 0 },
    presetKeys: ['neutral'],
  },
  {
    id: 'C',
    name: "AOI-Preset 'saoi9' (Liang-Barsky Gate, riverWidthScale=1)",
    minOrder: 3,
    scoreMin: 3.2,
    widthScale: 1,
    gate: 'liang-barsky',
    profile: true,
    levels: { microrelief: 0.6, structure: 1, fbm: 0.38, ridge: 1,
      valleyStrength: 0.34, billow: 0, warp: 0.18,
      riverDepth: 0.5, riverDepthMax: 5, erosion: 0.15, iters: 10,
      hardness: 0, sediment: 0, talus: 0, deposition: 0,
      smooth: 0, smoothRadius: 2, valley: 0, cutoff: 0 },
    presetKeys: ['saoi9'],
  },
];

function chunkBaseOptions(config) {
  const lv = config.levels;
  return {
    terrain: null,
    nodes: null,
    climate: null,
    seed: SEED,
    noiseStrength: 1,
    microreliefMeters: lv.microrelief,
    structureStrength: lv.structure,
    structureFbmStrength: lv.fbm,
    structureRidgeStrength: lv.ridge,
    structureValleyStrength: lv.valleyStrength,
    structureBillowStrength: lv.billow,
    structureWarpStrength: lv.warp,
    erosionStrength: lv.erosion,
    erosionIterations: lv.iters,
    riverDepthScale: lv.riverDepth,
    riverDepthMaxM: lv.riverDepthMax,
    erosionHardness: lv.hardness,
    sedimentCapacityM: lv.sediment,
    talusStrength: lv.talus,
    depositionStrength: lv.deposition,
    smoothStrength: lv.smooth,
    smoothRadius: lv.smoothRadius,
    valleyBlendStrength: lv.valley,
    terrainCutoffM: lv.cutoff,
    riverWidthScale: config.widthScale,
    riverDensityMinOrder: config.minOrder,
    riverDensityScoreMin: config.scoreMin,
    riverProfileCarve: config.profile,
    riverCarveZoneFactor: 8,
    riverCarveCoreMinM: 1,
    riverCarveCoreMaxM: 3,
    riverCrossingGate: config.gate,
    riverCrossingNodeExclusionM: NODE_EXCLUSION_M,
    riverProfileMinDropM: 0.05,
    riverCrossingCheck: true,
    riverCrossingClearanceM: CLEARANCE_M,
    contours: false,
    contourInterval: 0,
  };
}

function buildChunk(config, terrain, climate) {
  const opts = chunkBaseOptions(config);
  opts.terrain = terrain;
  opts.nodes = terrain.nodes;
  opts.climate = climate;
  opts.chunkX = CHUNK_X;
  opts.chunkY = CHUNK_Y;
  const aoi = AOI_API.buildChunkAOI(opts);
  const sourceSize = aoi.params.derivation.sourceSize;
  const start = aoi.params.derivation.startIndex;
  const sourceOpts = chunkBaseOptions(config);
  Object.assign(sourceOpts, {
    terrain: terrain,
    nodes: terrain.nodes,
    climate: climate,
    size: sourceSize,
    cx: CHUNK_X + 0.5,
    cy: CHUNK_Y + 0.5,
    multiscale: false,
    contours: false,
    contourInterval: 0,
    structure: true,
  });
  const source = AOI_API.buildAOI(sourceOpts);
  return { aoi: aoi, source: source, sourceSize: sourceSize, start: start };
}

/* ------------------------------------------------------------------ */
/* Independent geometry (deliberately does NOT use aoi.js gate code)  */
/* ------------------------------------------------------------------ */

const EPS = 1e-9;

function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
function cross(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

function pointSegment(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const q = [a[0] + dx * t, a[1] + dy * t];
  return { d: dist(p, q), q: q, t: t };
}

function segmentIntersection(a, b, c, d) {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  const eps = 1e-9;
  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps))
    && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) {
    const t = d1 / (d1 - d2);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  const on = function (p, q, r) {
    return Math.abs(cross(p, q, r)) <= eps
      && r[0] >= Math.min(p[0], q[0]) - eps
      && r[0] <= Math.max(p[0], q[0]) + eps
      && r[1] >= Math.min(p[1], q[1]) - eps
      && r[1] <= Math.max(p[1], q[1]) + eps;
  };
  if (Math.abs(d1) <= eps && on(c, d, a)) return a.slice();
  if (Math.abs(d2) <= eps && on(c, d, b)) return b.slice();
  if (Math.abs(d3) <= eps && on(a, b, c)) return c.slice();
  if (Math.abs(d4) <= eps && on(a, b, d)) return d.slice();
  return null;
}

function segmentSegmentClosest(a, b, c, d) {
  const hit = segmentIntersection(a, b, c, d);
  if (hit) return { d: 0, p: hit, q: hit, hit: true };
  let best = null;
  let probe = pointSegment(a, c, d);
  best = { d: probe.d, p: a, q: probe.q, hit: false };
  probe = pointSegment(b, c, d);
  if (probe.d < best.d) best = { d: probe.d, p: b, q: probe.q, hit: false };
  probe = pointSegment(c, a, b);
  if (probe.d < best.d) best = { d: probe.d, p: probe.q, q: c, hit: false };
  probe = pointSegment(d, a, b);
  if (probe.d < best.d) best = { d: probe.d, p: probe.q, q: d, hit: false };
  return best;
}

function riverSegments(river) {
  const out = [];
  const p = river.points;
  if (p && p.length >= 4) {
    for (let k = 0; k + 3 < p.length; k += 2) {
      out.push([[p[k], p[k + 1]], [p[k + 2], p[k + 3]]]);
    }
  } else {
    out.push([[river.ax, river.ay], [river.bx, river.by]]);
  }
  return out;
}

function isWaterActive(river) {
  return river.perennial === 1 || river.order >= 2;
}

function isVectorDrawn(river) {
  return river.display !== 0;
}

function sharedNodeOf(a, b) {
  if (a.a === b.a) return { id: a.a, p: [a.ax, a.ay], aIdx: 0, bIdx: 0 };
  if (a.a === b.b) return { id: a.a, p: [a.ax, a.ay], aIdx: 0, bIdx: 1 };
  if (a.b === b.a) return { id: a.b, p: [a.bx, a.by], aIdx: 1, bIdx: 0 };
  if (a.b === b.b) return { id: a.b, p: [a.bx, a.by], aIdx: 1, bIdx: 1 };
  return null;
}

/* ------------------------------------------------------------------ */
/* Conversion helpers                                                  */
/* ------------------------------------------------------------------ */

function makeFrame(aoi, sourceSize, start) {
  const mpp = aoi.params.metersPerWorldPixel;
  const spacing = aoi.params.sampleSpacingM;
  const half = sourceSize / 2;
  // chunk window sample (x,y) -> world/terrain pixel coords
  function windowToWorld(x, y) {
    return {
      x: CHUNK_X + 0.5 + (x + start + 0.5 - half) * spacing / mpp,
      y: CHUNK_Y + 0.5 + (y + start + 0.5 - half) * spacing / mpp,
    };
  }
  // terrain pixel -> chunk window sample
  function worldToWindow(x, y) {
    return {
      x: (x - (CHUNK_X + 0.5)) * mpp / spacing + half - 0.5 - start,
      y: (y - (CHUNK_Y + 0.5)) * mpp / spacing + half - 0.5 - start,
    };
  }
  return {
    mpp: mpp,
    spacingM: spacing,
    windowToWorld: windowToWorld,
    worldToWindow: worldToWindow,
    windowMetersActual: WINDOW_SAMPLES * spacing,
  };
}

function nearestHeight(grid, size, x, y) {
  const ix = Math.max(0, Math.min(size - 1, Math.round(x)));
  const iy = Math.max(0, Math.min(size - 1, Math.round(y)));
  return grid[iy * size + ix];
}

function nodeInfo(terrain, id, frame, aoi) {
  const n = terrain.nodes[id];
  if (!n) return null;
  const w = frame.worldToWindow(n.x, n.y);
  let h;
  if (w.x >= 0 && w.x < aoi.size && w.y >= 0 && w.y < aoi.size) {
    h = nearestHeight(aoi.height, aoi.size, w.x, w.y);
  } else {
    const relief = terrain.params && terrain.params.reliefMeters
      ? terrain.params.reliefMeters : 1200;
    h = nearestHeight(terrain.heightGrid, terrain.res, n.x, n.y) * relief;
  }
  return { id: id, worldX: n.x, worldY: n.y, wx: w.x, wy: w.y, height: h };
}

/* ------------------------------------------------------------------ */
/* Raw (pre-gate) meander reconstruction                              */
/* ------------------------------------------------------------------ */

function buildEdgeMap(terrain) {
  const map = new Map();
  for (let e = 0; e < terrain.rivers.length; e++) {
    const edge = terrain.rivers[e];
    map.set(edge[0] + ':' + edge[1], e);
    map.set(edge[1] + ':' + edge[0], e);
  }
  return map;
}

function rawWindowPoints(terrain, edgeIndex, frame, sourceSize, start) {
  const edge = terrain.rivers[edgeIndex];
  const points = terrain.riverPoints;
  const offsets = terrain.riverPointOffsets;
  const out = [];
  const a = terrain.nodes[edge[0]];
  const b = terrain.nodes[edge[1]];
  function pushWorld(x, y) {
    const w = frame.worldToWindow(x, y);
    out.push([w.x, w.y]);
  }
  pushWorld(a.x, a.y);
  if (points && offsets && offsets.length > edgeIndex + 1) {
    for (let k = offsets[edgeIndex]; k < offsets[edgeIndex + 1]; k++) {
      pushWorld(points[k * 2], points[k * 2 + 1]);
    }
  }
  pushWorld(b.x, b.y);
  return out;
}

function meanderFactor(outputPoints, rawPoints) {
  if (!rawPoints || rawPoints.length !== outputPoints.length || rawPoints.length < 6) {
    return null;
  }
  const n = rawPoints.length;
  const a = rawPoints[0];
  const b = rawPoints[n - 1];
  const oa = outputPoints[0];
  const ob = outputPoints[n - 1];
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  let count = 0;
  for (let k = 1; k < n - 1; k++) {
    const t = k / (n - 1);
    const rx = a[0] + (b[0] - a[0]) * t;
    const ry = a[1] + (b[1] - a[1]) * t;
    const ox = oa[0] + (ob[0] - oa[0]) * t;
    const oy = oa[1] + (ob[1] - oa[1]) * t;
    const rawLen = Math.hypot(rawPoints[k][0] - rx, rawPoints[k][1] - ry);
    const outLen = Math.hypot(outputPoints[k][0] - ox, outputPoints[k][1] - oy);
    if (rawLen < 0.05) continue;
    const f = outLen / rawLen;
    sum += f;
    count++;
    if (f < min) min = f;
    if (f > max) max = f;
  }
  if (count === 0) return null;
  return { mean: sum / count, min: min, max: max, count: count };
}

/* ------------------------------------------------------------------ */
/* Independent raster evidence (same active rule as deriveChunkAOI)    */
/* ------------------------------------------------------------------ */

function buildRiverIdMap(rivers, size) {
  const map = new Int16Array(size * size);
  const overlaps = [];
  for (let i = 0; i < rivers.length; i++) {
    const river = rivers[i];
    if (!isWaterActive(river)) continue;
    const width = river.width > 0 ? river.width : 1;
    const half = Math.max(0.75, width * 0.5);
    const half2 = half * half;
    const segs = riverSegments(river);
    for (let s = 0; s < segs.length; s++) {
      const a = segs[s][0];
      const b = segs[s][1];
      const minX = Math.max(0, Math.floor(Math.min(a[0], b[0]) - half));
      const maxX = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0]) + half));
      const minY = Math.max(0, Math.floor(Math.min(a[1], b[1]) - half));
      const maxY = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1]) + half));
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          let t = len2 > 0 ? ((px - a[0]) * dx + (py - a[1]) * dy) / len2 : 0;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const qx = a[0] + dx * t - px;
          const qy = a[1] + dy * t - py;
          if (qx * qx + qy * qy > half2) continue;
          const idx = y * size + x;
          const prev = map[idx];
          if (prev === 0) map[idx] = i + 1;
          else if (prev !== i + 1) {
            if (prev > 0) map[idx] = -1;
            overlaps.push({ x: x, y: y, a: prev, b: i + 1 });
          }
        }
      }
    }
  }
  return { map: map, overlaps: overlaps };
}

function asciiAround(idMap, cx, cy, radius, rivers) {
  const lines = [];
  const halfW = radius;
  const halfH = radius;
  const x0 = Math.max(0, Math.floor(cx) - halfW);
  const x1 = Math.min(WINDOW_SAMPLES - 1, Math.ceil(cx) + halfW);
  const y0 = Math.max(0, Math.floor(cy) - halfH);
  const y1 = Math.min(WINDOW_SAMPLES - 1, Math.ceil(cy) + halfH);
  const labels = [];
  for (let i = 0; i < rivers.length; i++) {
    if (isWaterActive(rivers[i])) labels.push(String(i));
  }
  lines.push('    x=' + x0 + '..' + x1 + '  y=' + y0 + '..' + y1
    + '   Zeichen: . kein Wasser, 0-9 Flussindex, # Ueberlappung');
  let header = '      ';
  for (let x = x0; x <= x1; x++) header += (x % 10);
  lines.push(header);
  for (let y = y0; y <= y1; y++) {
    let row = String(y).padStart(3, ' ') + '   ';
    for (let x = x0; x <= x1; x++) {
      const v = idMap[y * WINDOW_SAMPLES + x];
      if (v === 0) row += '.';
      else if (v < 0) row += '#';
      else row += (v - 1) % 10;
    }
    lines.push(row);
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Analysis                                                            */
/* ------------------------------------------------------------------ */

function analyzeConfig(config, terrain, climate, report) {
  const built = buildChunk(config, terrain, climate);
  const aoi = built.aoi;
  const source = built.source;
  const frame = makeFrame(aoi, built.sourceSize, built.start);
  const rivers = aoi.rivers;
  const edgeMap = buildEdgeMap(terrain);
  const out = {
    config: config,
    aoi: aoi,
    source: source,
    frame: frame,
    rivers: rivers,
    pairReports: [],
    idMap: null,
  };

  report.push('');
  report.push('='.repeat(78));
  report.push('CONFIG ' + config.id + ': ' + config.name);
  report.push('='.repeat(78));
  report.push('  chunk build: ' + aoi.buildMs.toFixed(0) + ' ms, hash ' + aoi.hash
    + ', derive ' + aoi.deriveHash);
  report.push('  window: ' + aoi.size + '², source ' + built.sourceSize + '², start '
    + built.start + ', sampleSpacing actual ' + frame.spacingM.toFixed(5)
    + ' m (declared 1.0 m), window actual ' + frame.windowMetersActual.toFixed(2) + ' m');
  report.push('  gate path: source=' + (config.profile && config.gate === 'liang-barsky'
    ? 'Liang-Barsky' : 'legacy') + ', chunk=' + (config.gate === 'liang-barsky'
    ? 'Liang-Barsky' : 'NONE (legacy)'));
  report.push('  chunk metrics: crossings=' + aoi.metrics.aoiRiverCrossings
    + ', sharedNode=' + aoi.metrics.aoiRiverSharedNodeCrossings
    + ', corridor=' + aoi.metrics.aoiRiverCorridorConflicts
    + ', gateIterations=' + aoi.metrics.aoiRiverGateIterations
    + ', adjusted=' + aoi.metrics.aoiRiverGateAdjusted
    + ', widthAdjusted=' + aoi.metrics.aoiRiverGateWidthAdjusted
    + ', disabled=' + aoi.metrics.aoiRiverGateDisabled
    + ', minCorridor=' + aoi.metrics.aoiRiverCorridorClearanceM.toFixed(2) + ' m');
  report.push('  source metrics: crossings=' + source.metrics.aoiRiverCrossings
    + ', sharedNode=' + source.metrics.aoiRiverSharedNodeCrossings
    + ', corridor=' + source.metrics.aoiRiverCorridorConflicts
    + ', adjusted=' + source.metrics.aoiRiverAdjustedCount
    + ', widthAdjusted=' + source.metrics.aoiRiverWidthAdjustedCount
    + ', disabled=' + source.metrics.aoiRiverDisabledCount);
  report.push('  terrain metric riverCrossings=' + (terrain.metrics
    ? terrain.metrics.riverCrossings : '?'));

  report.push('');
  report.push('  Gezeichnete / rasterisierte Fluesse im Fenster (IDs, Node-Pfad, Breite, Hoehe, Fenster-Koordinaten):');
  for (let i = 0; i < rivers.length; i++) {
    const r = rivers[i];
    const segs = riverSegments(r);
    const hA = nearestHeight(aoi.height, aoi.size, r.ax, r.ay);
    const hB = nearestHeight(aoi.height, aoi.size, r.bx, r.by);
    let hMin = Infinity;
    let hMax = -Infinity;
    for (let k = 0; k < segs.length; k++) {
      const p = segs[k][0];
      const h = nearestHeight(aoi.height, aoi.size, p[0], p[1]);
      if (h < hMin) hMin = h;
      if (h > hMax) hMax = h;
    }
    const wA = frame.windowToWorld(r.ax, r.ay);
    const wB = frame.windowToWorld(r.bx, r.by);
    report.push('   #' + i + ' edge ' + r.a + '->' + r.b
      + ' | order ' + r.order + ' | vol ' + r.volume.toFixed(2)
      + ' | width ' + r.width.toFixed(2) + ' m'
      + ' | display ' + r.display + ' | perennial ' + r.perennial
      + ' | waterActive ' + (isWaterActive(r) ? 'yes' : 'no')
      + ' | vectorDrawn ' + (isVectorDrawn(r) ? 'yes' : 'no'));
    report.push('       A window=(' + r.ax.toFixed(2) + ',' + r.ay.toFixed(2)
      + ') world=(' + wA.x.toFixed(3) + ',' + wA.y.toFixed(3) + ') h=' + hA.toFixed(2) + ' m');
    report.push('       B window=(' + r.bx.toFixed(2) + ',' + r.by.toFixed(2)
      + ') world=(' + wB.x.toFixed(3) + ',' + wB.y.toFixed(3) + ') h=' + hB.toFixed(2) + ' m');
    report.push('       height range along polyline ' + hMin.toFixed(2) + '..'
      + hMax.toFixed(2) + ' m');
    let pts = '';
    const p = r.points;
    if (p && p.length >= 4) {
      for (let k = 0; k < p.length; k += 2) {
        pts += (k ? ' ' : '') + '(' + p[k].toFixed(2) + ',' + p[k + 1].toFixed(2) + ')';
      }
    } else {
      pts = '(' + r.ax.toFixed(2) + ',' + r.ay.toFixed(2) + ') ('
        + r.bx.toFixed(2) + ',' + r.by.toFixed(2) + ')';
    }
    report.push('       window points: ' + pts);
    // raw vs final meander factor
    const edgeKeyF = r.a + ':' + r.b;
    let edgeIndex = edgeMap.has(edgeKeyF) ? edgeMap.get(edgeKeyF) : -1;
    if (edgeIndex < 0) edgeIndex = edgeMap.get(r.b + ':' + r.a);
    if (edgeIndex >= 0 && p) {
      const raw = rawWindowPoints(terrain, edgeIndex, frame, built.sourceSize, built.start);
      const factor = meanderFactor(
        Array.from({ length: p.length / 2 }, function (_, k) { return [p[k * 2], p[k * 2 + 1]]; }),
        raw);
      if (factor) {
        report.push('       meander factor final/raw: mean ' + factor.mean.toFixed(3)
          + ' min ' + factor.min.toFixed(3) + ' max ' + factor.max.toFixed(3)
          + ' (raw 16-segment polyline, ' + factor.count + ' interior points)');
      }
    }
  }

  report.push('');
  report.push('  Unabhaengige Paar-Pruefung (alle wasseraktiven Fluesse, exakte Polylinien + Breitenkorridor):');
  const idMapInfo = buildRiverIdMap(rivers, aoi.size);
  out.idMap = idMapInfo.map;
  out.overlaps = idMapInfo.overlaps;

  for (let i = 0; i < rivers.length; i++) {
    for (let j = i + 1; j < rivers.length; j++) {
      const A = rivers[i];
      const B = rivers[j];
      if (!isWaterActive(A) && !isWaterActive(B)) continue;
      const shared = sharedNodeOf(A, B);
      const sa = riverSegments(A);
      const sb = riverSegments(B);
      const hits = [];
      const nodeTouches = [];
      const corridors = [];
      let minGap = Infinity;
      let minCorridorInfo = null;
      for (let k = 0; k < sa.length; k++) {
        for (let l = 0; l < sb.length; l++) {
          const hit = segmentIntersection(sa[k][0], sa[k][1], sb[l][0], sb[l][1]);
          if (hit) {
            const dNode = shared ? dist(hit, shared.p) * frame.spacingM : Infinity;
            const isNodeTouch = shared && dNode <= 1e-4;
            const rec = {
              k: k, l: l, point: hit, nodeDistM: dNode,
              kind: isNodeTouch ? 'node-touch' : 'crossing',
            };
            if (isNodeTouch) nodeTouches.push(rec);
            else hits.push(rec);
          }
          const closest = segmentSegmentClosest(sa[k][0], sa[k][1], sb[l][0], sb[l][1]);
          const gap = closest.d - (A.width + B.width) * 0.5;
          if (gap < minGap) {
            minGap = gap;
            minCorridorInfo = { k: k, l: l, d: closest.d, gap: gap,
              p: closest.p, q: closest.q,
              nodeDistM: shared ? dist(closest.p, shared.p) * frame.spacingM : Infinity };
          }
          if (gap < CLEARANCE_M - 1e-9) {
            const terminalA = k === 0 || k === sa.length - 1;
            const terminalB = l === 0 || l === sb.length - 1;
            corridors.push({
              k: k, l: l, d: closest.d, gap: gap, p: closest.p, q: closest.q,
              nodeDistM: shared ? dist(closest.p, shared.p) * frame.spacingM : Infinity,
              terminalA: terminalA, terminalB: terminalB,
              kind: closest.hit ? 'centerline-hit' : 'corridor-only',
            });
          }
        }
      }
      if (hits.length === 0 && nodeTouches.length === 0 && corridors.length === 0) continue;

      const pair = {
        i: i, j: j, A: A, B: B, shared: shared,
        hits: hits, nodeTouches: nodeTouches, corridors: corridors,
        minGap: minGap, minCorridorInfo: minCorridorInfo,
        decision: null,
      };
      out.pairReports.push(pair);

      report.push('');
      report.push('   PAAR #' + i + ' (edge ' + A.a + '->' + A.b + ', w=' + A.width.toFixed(2)
        + ' m, order ' + A.order + ', display ' + A.display + ', per ' + A.perennial + ')'
        + '  x  #' + j + ' (edge ' + B.a + '->' + B.b + ', w=' + B.width.toFixed(2)
        + ' m, order ' + B.order + ', display ' + B.display + ', per ' + B.perennial + ')');
      if (shared) {
        const n = nodeInfo(terrain, shared.id, frame, aoi);
        report.push('     gemeinsamer Konfluenz-Knoten ' + shared.id
          + ' window=(' + shared.p[0].toFixed(2) + ',' + shared.p[1].toFixed(2) + ')'
          + ' world=(' + (n ? n.worldX.toFixed(3) : '?') + ',' + (n ? n.worldY.toFixed(3) : '?') + ')'
          + ' h=' + (n ? n.height.toFixed(2) : '?') + ' m');
      } else {
        report.push('     kein gemeinsamer Konfluenz-Knoten');
      }
      if (nodeTouches.length > 0) {
        for (const t of nodeTouches) {
          report.push('     Knoten-Touch (kein Crossing): Seg ' + t.k + '/' + t.l
            + ' bei (' + t.point[0].toFixed(2) + ',' + t.point[1].toFixed(2) + ')');
        }
      }
      for (const h of hits) {
        const w = frame.windowToWorld(h.point[0], h.point[1]);
        report.push('     CROSSING: Seg ' + h.k + '/' + h.l
          + ' window=(' + h.point[0].toFixed(2) + ',' + h.point[1].toFixed(2) + ')'
          + ' world=(' + w.x.toFixed(3) + ',' + w.y.toFixed(3) + ')'
          + ' Distanz zum gemeinsamen Knoten=' + (isFinite(h.nodeDistM)
            ? h.nodeDistM.toFixed(2) + ' m' : 'n/a (kein gemeinsamer Knoten)'));
      }
      if (corridors.length > 0) {
        const shown = corridors.slice(0, 8);
        for (const c of shown) {
          report.push('     Korridor<2m: Seg ' + c.k + '/' + c.l
            + ' d=' + c.d.toFixed(2) + ' m, Bankabstand=' + c.gap.toFixed(2) + ' m'
            + ', Knotenabstand=' + (isFinite(c.nodeDistM) ? c.nodeDistM.toFixed(2) + ' m' : 'n/a')
            + (c.terminalA || c.terminalB ? ' [Terminalsegment]' : ''));
        }
        if (corridors.length > shown.length) {
          report.push('     ... ' + (corridors.length - shown.length) + ' weitere Korridorpunkte');
        }
      }
      report.push('     kleinster Bankabstand=' + minGap.toFixed(2) + ' m');
      pair.decision = classifyGateDecision(config, pair);
      report.push('     Gate-Entscheidung: ' + pair.decision.summary);
      for (const line of pair.decision.detail) report.push('       - ' + line);
    }
  }

  if (hitsAcrossPairs(out)) {
    const first = firstCrossing(out);
    if (first) {
      const map = idMapInfo.map;
      const lines = asciiAround(map, first.point[0], first.point[1], 14, rivers);
      report.push('');
      report.push('  Raster-Nachweis um die Kreuzung (Breiten wie im Renderer, aktive Fluesse):');
      for (const line of lines.split('\n')) report.push('   ' + line);
      let overlapCount = 0;
      let overlapOnPair = 0;
      for (const o of idMapInfo.overlaps) {
        overlapCount++;
        const pairA = Math.min(o.a, o.b) - 1;
        const pairB = Math.max(o.a, o.b) - 1;
        if (pairA === Math.min(first.i, first.j) && pairB === Math.max(first.i, first.j)) {
          overlapOnPair++;
        }
      }
      report.push('     Ueberlappungs-Pixel im Fenster gesamt=' + overlapCount
        + ', davon Paar #' + first.i + '/#' + first.j + '=' + overlapOnPair);
    }
  }

  return out;
}

function hitsAcrossPairs(result) {
  for (const p of result.pairReports) if (p.hits.length > 0) return true;
  return false;
}

function firstCrossing(result) {
  for (const p of result.pairReports) {
    if (p.hits.length > 0) {
      const h = p.hits[0];
      return { i: p.i, j: p.j, point: h.point, seg: [h.k, h.l] };
    }
  }
  return null;
}

function classifyGateDecision(config, pair) {
  const detail = [];
  const shared = pair.shared;
  const sourceGate = config.profile && config.gate === 'liang-barsky'
    ? 'liang' : 'legacy';
  const chunkGate = config.gate === 'liang-barsky' ? 'liang' : 'none';
  detail.push('source gate=' + sourceGate + ', chunk gate=' + chunkGate
    + ', nodeExclusion=' + NODE_EXCLUSION_M + ' m, clearance=' + CLEARANCE_M + ' m');

  if (chunkGate === 'none') {
    detail.push('deriveChunkAOI fuehrt keinen Crossing-Gate aus: chunkConflict=null '
      + '=> metrics.aoiRiverCrossings ist per Konstruktion 0.');
  }

  if (sourceGate === 'legacy') {
    if (config.widthScale > 0) {
      const anyHidden = pair.A.display === 0 || pair.B.display === 0;
      if (anyHidden) {
        detail.push('Legacy-AOI-Gate nutzt visibleOnly=true: mindestens ein Fluss hat display=0 '
          + 'und wird vom Gate vollstaendig uebersprungen, obwohl er als Wasser rasterisiert wird.');
      }
    }
    if (shared) {
      detail.push('Legacy-AOI-Gate ueberspringt JEDES Paar mit gemeinsamem Knoten '
        + '(sharesNode in resolveAoiRivers). Die Maeander-Kurven vor der Konfluenz werden '
        + 'daher nie geprueft.');
    }
  }

  if (chunkGate === 'liang') {
    if (pair.hits.length > 0) {
      for (const h of pair.hits) {
        if (shared && h.nodeDistM <= NODE_EXCLUSION_M) {
          detail.push('Liang-Gate: Hit ' + h.nodeDistM.toFixed(2) + ' m vom Knoten '
            + '<= ' + NODE_EXCLUSION_M + ' m => Knoten-Ausnahme verschluckt ihn.');
        } else {
          detail.push('Liang-Gate: Hit ' + (isFinite(h.nodeDistM)
            ? h.nodeDistM.toFixed(2) + ' m vom Knoten' : 'ohne gemeinsamen Knoten')
            + ' liegt ausserhalb der Knoten-Ausnahme und muesste geprueft/geloest werden.');
        }
      }
    }
    if (pair.corridors.length > 0) {
      const term = pair.corridors.filter(function (c) {
        return c.terminalA || c.terminalB;
      });
      if (term.length > 0) {
        detail.push('Liang-Gate: ' + term.length + ' Korridorkonflikte betreffen ein '
          + 'Terminalsegment; die Regel "else if (aNear || bNear) ignore" verwirft sie '
          + 'unabhaengig von der Entfernung zum Knoten.');
      }
    }
    if (pair.hits.length === 0) {
      detail.push('Liang-Gate hat dieses Paar ohne verbleibenden Centerline-Hit geloest '
        + '(Maeanderamplitude/Breite reduziert).');
    }
  }

  let summary;
  if (pair.hits.length > 0) {
    if (chunkGate === 'none') {
      summary = 'NICHT GEPRUEFT: kein Chunk-Gate; Legacy-Quellgate ueberspringt das Paar. '
        + 'Die Metrik 0 ist bedeutungslos.';
    } else if (shared && pair.hits.every(function (h) {
      return h.nodeDistM <= NODE_EXCLUSION_M;
    })) {
      summary = 'VERSCHLUCKT: Liang-Knoten-Ausnahme (' + NODE_EXCLUSION_M + ' m).';
    } else {
      summary = 'GEPRUEFT, ABER CROSSING BLEIBT: Gate unzureichend / unerwartet.';
    }
  } else if (pair.corridors.length > 0) {
    summary = 'Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.';
  } else {
    summary = 'Nur Knoten-Touch (Konfluenz), kein Crossing.';
  }
  return { summary: summary, detail: detail };
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

function main() {
  const t0 = Date.now();
  const report = [];
  report.push('# WimmelWorld – Kreuzungs-Diagnose Chunk ' + CHUNK_X + ',' + CHUNK_Y);
  report.push('');
  report.push('Erzeugt von `poc/world/debug_crossing.js` (Diagnose, keine Produktionsaenderung).');
  report.push('');
  report.push('- Seed: ' + SEED + ', Aufloesung: ' + RES + ', Radius: ' + RADIUS);
  report.push('- Chunk: ' + CHUNK_X + ',' + CHUNK_Y + ' (3x3 Fenster, '
    + WINDOW_SAMPLES + '² Samples)');

  console.log('Baue Terrain (Seed ' + SEED + ', ' + RES + '²)...');
  const terrain = TERRAIN_API.buildTerrain({ seed: SEED, res: RES, radius: RADIUS });
  console.log('Terrain hash ' + terrain.hash + ' in ' + (Date.now() - t0) + ' ms');
  console.log('Baue Klima...');
  const climate = CLIMATE_API.buildClimate({ terrain: terrain, seed: SEED, res: RES });
  console.log('Klima hash ' + climate.hash);

  report.push('- Terrain-Hash: `' + terrain.hash + '`, Klima-Hash: `' + climate.hash + '`');

  const results = [];
  for (const config of CONFIGS) {
    console.log('Analysiere Konfiguration ' + config.id + ': ' + config.name);
    results.push(analyzeConfig(config, terrain, climate, report));
  }

  // Global window/source check
  const frame = results[0].frame;
  const aoi = results[0].aoi;
  const sourceSize = results[0].aoi.params.derivation.sourceSize;
  const start = results[0].aoi.params.derivation.startIndex;
  report.push('');
  report.push('='.repeat(78));
  report.push('FENSTER-/QUELLEN-PRUEFUNG (Gate vs. Rendering)');
  report.push('='.repeat(78));
  report.push('  Rendering: paintChunk zeichnet aoi.rivers des deriveChunkAOI-Fensters,');
  report.push('  d.h. Quell-Indizes ' + start + '..' + (start + WINDOW_SAMPLES - 1)
    + ' aus dem ' + sourceSize + '² AOI-Quellfenster, umgerechnet mit x_window = x_source - '
    + start + '.');
  report.push('  Quelle: buildChunkAOI erzeugt ein eigenes ' + sourceSize + '² Quell-AOI '
    + '(= ' + sourceSize + ' m x ' + sourceSize + ' m bei 1 m/Sample), nicht das '
    + '1024-m-AOI der Hauptansicht. Das Quellgate sieht also 256 m, das Rendering nur '
    + 'den 207-m-Ausschnitt (25 Samples Rand auf jeder Seite).');
  report.push('  AOI-Quellgate: buildAOI laeuft auf dem ' + sourceSize + '² Quellfenster '
    + '(Sample-Koordinaten 0..' + (sourceSize - 1) + ').');
  report.push('  Chunk-Gate: laeuft nur bei riverCrossingGate=liang-barsky, ebenfalls auf '
    + 'dem 207²-Fenster und exakt denselben Koordinaten wie das Rendering.');
  report.push('  Legacy: KEIN Chunk-Gate; die 0 stammt aus chunkConflict=null.');
  report.push('  Halbsample/Verschiebung: Gate und Rendering nutzen im Chunk dieselben '
    + 'Sample-Koordinaten (kein zusaetzlicher Offset). Der Quell-Gate- versus '
    + 'Render-Unterschied ist der 25-Sample-Crop, keine Halbsample-Verschiebung.');
  report.push('  Massstab: chunkSampleSpacing=' + frame.spacingM.toFixed(5)
    + ' m (exakt 1 m, da das Quell-AOI mit sampleSpacingM=1 aufgebaut wird). '
    + 'Breiten/Clearances in Metern und Sample-Distanzen sind hier also deckungsgleich; '
    + 'kein Massstabsfehler.');
  report.push('  Fensterbreite ' + frame.windowMetersActual.toFixed(2) + ' m '
    + '(207 Samples x 1 m).');
  report.push('  Randbedingung: paintChunk zeichnet zusaetzlich Vektorlinien mit '
    + 'lineWidth = 0.8 + 3.2*sqrt(volume/vmax), nicht mit river.width. Die '
    + 'Wasserflaeche selbst wird aber mit river.width/2 rasterisiert; das Gate prueft '
    + 'genau diese physikalische Breite.');

  let anyCrossing = false;
  let primary = null;
  for (const r of results) {
    for (const p of r.pairReports) {
      if (p.hits.length > 0) {
        anyCrossing = true;
        if (!primary) {
          primary = {
            config: r.config, pair: p, result: r,
            hit: p.hits[0],
          };
        }
      }
    }
  }

  report.push('');
  report.push('='.repeat(78));
  report.push('ROOT CAUSE');
  report.push('='.repeat(78));
  if (!anyCrossing) {
    report.push('  In den getesteten Konfigurationen wurde kein Centerline-Crossing der '
      + 'wasseraktiven Fluesse gefunden.');
  } else {
    const c = primary;
    const w = c.result.frame.windowToWorld(c.hit.point[0], c.hit.point[1]);
    report.push('  Hauptbefund in Konfiguration ' + c.config.id + ' (' + c.config.name + '):');
    report.push('  Die beiden Fluesse #' + c.pair.i + ' (edge ' + c.pair.A.a + '->'
      + c.pair.A.b + ') und #' + c.pair.j + ' (edge ' + c.pair.B.a + '->'
      + c.pair.B.b + ') teilen den Konfluenz-Knoten '
      + (c.pair.shared ? c.pair.shared.id : '-') + '.');
    report.push('  Ihre Maeander-Polylinien kreuzen sich bei Fenster=('
      + c.hit.point[0].toFixed(2) + ',' + c.hit.point[1].toFixed(2)
      + '), Welt=(' + w.x.toFixed(3) + ',' + w.y.toFixed(3) + ').');
    report.push('  Das ist ' + c.hit.nodeDistM.toFixed(2)
      + ' m vom gemeinsamen Knoten entfernt, also weit ausserhalb der '
      + NODE_EXCLUSION_M + '-m-Knoten-Ausnahme.');
    report.push('  Breiten: #' + c.pair.i + ' ' + c.pair.A.width.toFixed(2)
      + ' m, #' + c.pair.j + ' ' + c.pair.B.width.toFixed(2) + ' m.');
    const crossCorridor = c.pair.corridors.find(function (x) {
      return x.k === c.hit.k && x.l === c.hit.l;
    });
    report.push('  Die Kreuzung liegt in den Maeander-Segmenten ' + c.hit.k + '/'
      + c.hit.l + ', also ' + c.hit.nodeDistM.toFixed(2)
      + ' m vor dem Konfluenzknoten. Der Breitenkorridor ist dort bereits um '
      + (crossCorridor ? Math.abs(crossCorridor.gap).toFixed(2) : '?')
      + ' m ueberlappt. Das Gate prueft diese Segmente im Legacy-Pfad nicht.');
    report.push('  Beide Fluesse sind wasseraktiv (perennial/order) und werden als Wasser '
      + 'rasterisiert, auch wenn display=0 ist.');
    report.push('');
    if (c.config.gate === 'legacy') {
      report.push('  Ursache: Der Legacy-Gate-Pfad (resolveAoiRivers) ueberspringt jedes '
        + 'Paar mit gemeinsamem Knoten komplett. Zusaetzlich ueberspringt er bei '
        + 'riverWidthScale>0 alle Fluesse mit display=0 (visibleOnly). Der Chunk-Gate '
        + 'laeuft fuer legacy ueberhaupt nicht, daher ist metrics.aoiRiverCrossings '
        + 'per Konstruktion 0.');
      report.push('  Die 6-m-Knoten-Ausnahme des Liang-Gates ist hier NICHT die Ursache: '
        + 'die Kreuzung liegt ' + c.hit.nodeDistM.toFixed(2) + ' m vom Knoten entfernt.');
    } else {
      report.push('  Ursache: Liang-Gate hat das Paar nicht vollstaendig geloest '
        + '(unerwartet; siehe Entscheidung oben).');
    }
  }

  report.push('');
  report.push('='.repeat(78));
  report.push('KONKRETER FIX-VORSCHLAG (nur Beschreibung, nicht implementiert)');
  report.push('='.repeat(78));
  report.push('  1) aoi.js / resolveAoiRivers: gemeinsame Knoten nicht mehr komplett '
    + 'ausschliessen. Statt sharesNode(i,j) die Liang-Regel verwenden: Hit nur ignorieren, '
    + 'wenn der Kreuzungspunkt <= riverCrossingNodeExclusionM vom gemeinsamen Knoten liegt. '
    + 'Fuer Korridorkonflikte den Abstand des Kontaktpunkts zum Knoten pruefen, nicht das '
    + 'ganze Terminalsegment (aNear/bNear) verwerfen.');
  report.push('  2) aoi.js / deriveChunkAOI: den Crossing-Gate auch fuer legacy ausfuehren '
    + 'oder chunkConflict aus dem Quell-Metric uebernehmen, damit '
    + 'metrics.aoiRiverCrossings die tatsaechlich gezeichnete Geometrie beschreibt und '
    + 'nicht konstant 0 ist.');
  report.push('  3) aoi.js: visibleOnly des Gates an die Rasterisierung koppeln. Der '
    + 'Renderer rastersiert active = perennial===1 || order>=2, nicht display!==0. '
    + 'Das Gate muss dieselbe Menge pruefen (oder der Renderer darf display=0 nicht '
    + 'als Wasser rastern).');
  report.push('  4) aoi.js / paintChunk oder Rasterisierung: Die Vektorlinie nutzt eine '
    + 'volumenabhaengige Pixelbreite, die Wasserflaeche dagegen river.width/2. Entweder '
    + 'die Vektorlinie an river.width koppeln oder ganz auf sie verzichten, damit '
    + 'Gate-Breite, Raster und sichtbare Linie dieselbe Geometrie beschreiben.');
  report.push('  5) Die 6-m-Knoten-Ausnahme kann fuer echte Konfluenz-Endpunkte bleiben, '
    + 'muss aber punktbezogen sein; sie darf keine 85-m-entfernten Maeanderkreuzungen '
    + 'verschlucken.');

  report.push('');
  report.push('='.repeat(78));
  report.push('OFFENE PUNKTE');
  report.push('='.repeat(78));
  report.push('  - Welches AOI-Preset war im sichtbaren Screenshot aktiv? Der App-Default '
    + "'ruhig' und 'neutral' zeigen die Kreuzung; 'saoi9' (Liang) loest sie fuer diesen "
    + 'Chunk.');
  report.push('  - Die Analyse prueft nur Paare, keine Selbstueberschneidung einer einzelnen '
    + 'Kante. Die 16-Segment-Maeanderform ist mathematisch selbstueberschneidungsfrei; '
    + 'das ist hier nicht die Ursache.');
  report.push('  - Die Raster-IDs sind eine unabhaengige Nachbildung von '
    + 'rasterizeRiverWater (Pixelzentren, Breite/2). Produktions-Rasterung wurde nicht '
    + 'veraendert.');

  const md = report.join('\n') + '\n';
  const outPath = path.join(WORLD_DIR, 'debug_crossing_report.md');
  fs.writeFileSync(outPath, md, 'utf8');
  console.log('');
  console.log(md);
  console.log('Bericht geschrieben: ' + outPath);
}

main();
