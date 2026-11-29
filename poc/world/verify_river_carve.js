'use strict';

// M4: carve the terrain height field along the meander geometry.
// Read-only on the production pipeline: builds terrain, derives the M2 profile,
// then carves a new height field. The terrain hash and the input grid stay
// untouched.

const { buildTerrain } = require('./terrain.js');
const riverProfile = require('./river/profile.js');
const riverCarve = require('./river/carve.js');

const SEED = 7;
const RELIEF_METERS = 1200;
const WORLD_METERS = riverCarve.TERRAIN_WORLD_METERS;
const BED_TOL_M = 0.01;
const CASES = [
  { res: 512, hash: '90868d27' },
  { res: 1024, hash: '93d449fd' },
];

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

function fmt(value, digits) {
  return Number.isFinite(value) ? value.toFixed(digits === undefined ? 3 : digits) : 'nan';
}

function sameField(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function buildProfiles(terrain) {
  const nodeHeights = new Float64Array(terrain.nodes.length);
  for (let i = 0; i < nodeHeights.length; i++) {
    nodeHeights[i] = terrain.height[i] * RELIEF_METERS;
  }
  return riverProfile.buildRiverProfiles({
    nodes: terrain.nodes,
    rivers: terrain.rivers,
    volumes: terrain.volumes,
    riverPoints: terrain.riverPoints,
    riverPointOffsets: terrain.riverPointOffsets,
    riverMeanderSegments: terrain.riverMeanderSegments,
    riverOrder: terrain.riverOrder,
    nodeHeights: nodeHeights,
    res: terrain.res,
  });
}

function carveOptions(terrain, profiles, heights) {
  return {
    heights: heights,
    res: terrain.res,
    nodes: terrain.nodes,
    geometry: {
      points: terrain.riverPoints,
      offsets: terrain.riverPointOffsets,
    },
    profiles: profiles.profiles || profiles,
    perennial: terrain.riverPerennial,
    display: terrain.riverDisplay,
    worldMpp: WORLD_METERS / terrain.res,
  };
}

function checkFalloffCurve() {
  const steps = 100;
  let prev = -1;
  let monotone = true;
  let inRange = true;
  let badAt = '';
  let first = 0;
  let last = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = riverCarve.falloffBlend(t);
    if (i === 0) first = w;
    if (i === steps) last = w;
    if (w < prev - 1e-12 || w < 0 || w > 1) {
      monotone = false;
      if (!badAt) badAt = 't=' + t + ' w=' + fmt(w, 6);
    }
    prev = w;
  }
  if (!(first === 0 && last === 1)) inRange = false;
  check(monotone && inRange, 'P2 falloff monotone',
    badAt || 'w(0)=0, w(1)=1, non-decreasing');
  check(riverCarve.falloffBlend(0.25) < 0.25,
    'P2 falloff strong near core', 'w(0.25)='
      + fmt(riverCarve.falloffBlend(0.25), 4));
}

function checkRadius() {
  const cases = [undefined, 1, 2, 3];
  const expected = [138, 69, 138, 207];
  let ok = true;
  let detail = '';
  for (let i = 0; i < cases.length; i++) {
    const res = 1024;
    const heights = new Float32Array(res * res);
    heights.fill(1000);
    const nodes = [{ x: res / 2 - 100, y: res / 2 },
      { x: res / 2 + 100, y: res / 2 }];
    const profiles = [{
      a: 0,
      b: 1,
      pointCount: 2,
      width: 20,
      depth: 5,
      bedElevation: new Float64Array([950, 950]),
      waterElevation: new Float64Array([960, 960]),
    }];
    const options = {
      heights: heights,
      res: res,
      nodes: nodes,
      profiles: profiles,
      edges: [0],
      radiusChunks: cases[i],
      worldMpp: WORLD_METERS / res,
    };
    const result = riverCarve.carveHeights(options);
    if (result.radiusMeters !== expected[i]) {
      ok = false;
      detail += ` ${cases[i]}:${result.radiusMeters}`;
    }
  }
  check(ok, 'P2 radius from chunks', detail || 'default 138 m, 1..3 -> 69/138/207 m');
}

function checkSynthetic() {
  const res = 1024;
  const cy = res / 2;
  const heights = new Float32Array(res * res);
  heights.fill(1000);
  const nodes = [{ x: 20, y: cy }, { x: res - 20, y: cy }];
  const profiles = [{
    a: 0,
    b: 1,
    pointCount: 2,
    width: 20,
    depth: 10,
    bedElevation: new Float64Array([950, 950]),
    waterElevation: new Float64Array([960, 960]),
  }];
  const options = {
    heights: heights,
    res: res,
    nodes: nodes,
    profiles: profiles,
    edges: [0],
    worldMpp: WORLD_METERS / res,
  };
  const result = riverCarve.carveHeights(options);
  const again = riverCarve.carveHeights(options);
  check(result.hash === again.hash, 'M4 synthetic determinism',
    result.hash + ' == ' + again.hash);
  check(result.radiusMeters >= 69, 'P2 synthetic radius >= 1 chunk',
    fmt(result.radiusMeters, 1) + ' m');
  const centerIdx = cy * res + (res / 2);
  const center = result.height[centerIdx];
  check(result.coreMask[centerIdx] === 1, 'M4 synthetic core cell', 'set');
  check(Math.abs(center - 950) <= BED_TOL_M, 'M4 synthetic bed = profile',
    fmt(center, 6) + ' m');
  check(result.height[10 * res + 10] === 1000, 'M4 synthetic outside untouched',
    fmt(result.height[10 * res + 10], 3) + ' m');

  let monotone = true;
  let badAt = '';
  let prev = result.height[centerIdx];
  for (let d = 1; d <= 16; d++) {
    const h = result.height[(cy + d) * res + res / 2];
    if (h < prev - 1e-4) {
      monotone = false;
      if (!badAt) badAt = 'd=' + d + ' ' + fmt(prev, 4) + ' -> ' + fmt(h, 4);
    }
    if (h > 1000 + 1e-4) {
      monotone = false;
      if (!badAt) badAt = 'd=' + d + ' above natural ' + fmt(h, 4);
    }
    prev = h;
  }
  check(monotone, 'M4 synthetic bank monotone', badAt || 'core -> rim');
  return result;
}

const t0 = performance.now();
checkFalloffCurve();
checkRadius();
const synthetic = checkSynthetic();
console.log(`INFO  synthetic  cells=${synthetic.carvedCells}`
  + `  core=${synthetic.coreCells}  radius=${fmt(synthetic.radiusMeters, 1)} m`
  + `  hash=${synthetic.hash}`);

for (let c = 0; c < CASES.length; c++) {
  const res = CASES[c].res;
  const tTerrain = performance.now();
  const terrain = buildTerrain({ seed: SEED, res: res, radius: 2 });
  const terrainMs = performance.now() - tTerrain;
  check(terrain.hash === CASES[c].hash, `terrain hash ${res}`,
    terrain.hash + ' == ' + CASES[c].hash);

  const profiles = buildProfiles(terrain);
  const grid = new Float32Array(res * res);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = terrain.heightGrid[i] * RELIEF_METERS;
  }
  const gridCopy = Float32Array.from(grid);
  const options = carveOptions(terrain, profiles, grid);

  const tCarve = performance.now();
  const carved = riverCarve.carveHeights(options);
  const carveMs = performance.now() - tCarve;
  const again = riverCarve.carveHeights(options);

  check(sameField(grid, gridCopy), `input grid unchanged ${res}`, 'byte-identical');
  check(terrain.hash === CASES[c].hash, `terrain hash after carve ${res}`,
    terrain.hash);
  check(carved.height.length === res * res, `height length ${res}`,
    String(carved.height.length));
  check(carved.hash === again.hash, `carve determinism ${res}`,
    carved.hash + ' == ' + again.hash);
  check(carved.selectedEdges > 0, `selected edges ${res}`,
    String(carved.selectedEdges));
  check(carved.radiusMeters >= 69 && carved.radiusMeters <= 207,
    `P2 radius range ${res}`, fmt(carved.radiusMeters, 1) + ' m / '
      + carved.radiusChunks + ' chunk(s)');
  check(carved.reachCells > 0, `P2 reach cells ${res}`,
    fmt(carved.reachCells, 3));
  check(carved.carvedCells > 0, `corridor cells ${res}`,
    String(carved.carvedCells));
  check(carved.cutCells > 0, `cut cells ${res}`, String(carved.cutCells));

  let finite = true;
  let aboveSource = 0;
  let belowTarget = 0;
  let outsideChanged = 0;
  let coreCut = 0;
  let coreBelow = 0;
  let coreMaxErr = 0;
  let maxRise = 0;
  let maxDrop = 0;
  for (let i = 0; i < carved.height.length; i++) {
    const value = carved.height[i];
    if (!Number.isFinite(value) || !Number.isFinite(carved.envelope[i])
      && !(carved.envelope[i] === Infinity)) {
      finite = false;
    }
    const floor = carved.envelope[i];
    const source = grid[i];
    if (!(floor < Infinity)) {
      if (value !== source) outsideChanged++;
      continue;
    }
    const rise = value - source;
    if (rise > 1e-4) {
      aboveSource++;
      if (rise > maxRise) maxRise = rise;
    }
    const target = Math.min(source, floor);
    if (value < target - BED_TOL_M) {
      belowTarget++;
    }
    if (carved.coreMask[i]) {
      if (source > floor + BED_TOL_M) {
        coreCut++;
        const err = Math.abs(value - floor);
        if (err > coreMaxErr) coreMaxErr = err;
      } else {
        coreBelow++;
      }
    }
    const drop = source - value;
    if (drop > maxDrop) maxDrop = drop;
  }

  check(finite, `finite heights ${res}`, 'no NaN/Inf');
  check(outsideChanged === 0, `outside corridor unchanged ${res}`,
    String(outsideChanged));
  check(aboveSource === 0, `never raised ${res}`,
    'maxRise=' + fmt(maxRise, 6) + ' m');
  check(belowTarget === 0, `never below min(source,bed) ${res}`,
    String(belowTarget));
  check(coreCut > 0, `core cut cells ${res}`, String(coreCut));
  check(coreMaxErr <= BED_TOL_M, `bed follows profile ${res}`,
    'maxErr=' + fmt(coreMaxErr, 6) + ' m');
  check(carved.coreCells === coreCut + coreBelow, `core accounting ${res}`,
    String(carved.coreCells));

  console.log(`INFO  ${res}  edges=${carved.selectedEdges + '/' + carved.totalEdges}`
    + `  corridors=${carved.carvedCells}`
    + `  core=${carved.coreCells}`
    + `  cut=${carved.cutCells}`
    + `  bedErr=${fmt(coreMaxErr, 6)} m`
    + `  maxCut=${fmt(maxDrop, 2)} m`
    + `  hash=${carved.hash}`
    + `  terrain=${fmt(terrainMs, 0)} ms  carve=${fmt(carveMs, 0)} ms`);
}

const wallMs = performance.now() - t0;
console.log(`TIME  total=${fmt(wallMs, 0)} ms`);

if (fail > 0) {
  console.log(`RIVER_CARVE_FAIL  ${fail} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('RIVER_CARVE_OK');
}
