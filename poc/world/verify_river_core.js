'use strict';

// M6b: river/core.js writes full meander amplitude. Conflict handling is owned
// by river/topology.js (M3), so core no longer tapers or damps amplitudes.
// A/B: 512 and 1024, seed 7, topology-cleaned edge set (production path).
// M1/M6a baseline values were measured on the same topology edge set with the
// old confluence taper + conflict damping still present.

const { buildTerrain } = require('./terrain.js');
const riverCore = require('./river/core.js');
const riverTopo = require('./river/topology.js');

const SEED = 7;
const BASELINE = {
  512: {
    terrainHash: '90868d27',
    geometryHash: '602818d9',
    sinuosityMean: 1.248283,
    effectiveAmplitude: 0.643117,
    straightShare: 0.592614,
  },
  1024: {
    terrainHash: '93d449fd',
    geometryHash: '2c7d871c',
    sinuosityMean: 1.232465,
    effectiveAmplitude: 0.634947,
    straightShare: 0.592353,
  },
};
const RESOLUTIONS = [512, 1024];
const EPS = 1e-9;

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

function measure(core, nodes, edges, volume) {
  let effectiveSum = 0;
  let effectiveCount = 0;
  let straight = 0;
  let sampled = 0;
  for (let e = 0; e < core.edgeCount; e++) {
    const edge = edges[e];
    const a = nodes[edge[0]];
    const b = nodes[edge[1]];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const chord = Math.sqrt(dx * dx + dy * dy);
    if (!(chord > EPS)) continue;
    const v = Math.max(volume[edge[0]] || 0, volume[edge[1]] || 0);
    const target = riverCore.meanderTargetSinuosity(v);
    const expected = Math.abs(riverCore.meanderAmplitudeRatio(target) * chord);
    if (!(expected > EPS)) continue;
    const ratio = Math.abs(core.amplitude[e]) / expected;
    effectiveSum += ratio;
    effectiveCount++;
    sampled++;
    if (ratio < 0.5) straight++;
  }
  return {
    effectiveAmplitude: sampled > 0 ? effectiveSum / sampled : 0,
    straightShare: sampled > 0 ? straight / sampled : 0,
    sampled: sampled,
  };
}

function pointsEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

const t0 = performance.now();
for (let c = 0; c < RESOLUTIONS.length; c++) {
  const res = RESOLUTIONS[c];
  const base = BASELINE[res];
  const tBuild = performance.now();
  const terrain = buildTerrain({ seed: SEED, res: res, radius: 2 });
  const buildMs = performance.now() - tBuild;

  check(terrain.hash === base.terrainHash, `terrain hash ${res}`,
    terrain.hash + ' == ' + base.terrainHash);

  const topology = riverTopo.resolveTopology({
    nodes: terrain.nodes,
    rivers: terrain.rivers,
    volumes: terrain.volumes,
    order: terrain.riverOrder || null,
    minDistance: undefined,
  });

  const tCore = performance.now();
  const core = riverCore.buildRiverGeometry(
    terrain.nodes, topology.edges, terrain.volumes,
    SEED, res, terrain.landscape.mainRiverThreshold);
  const repeat = riverCore.buildRiverGeometry(
    terrain.nodes, topology.edges, terrain.volumes,
    SEED, res, terrain.landscape.mainRiverThreshold);
  const coreMs = performance.now() - tCore;

  check(core.edgeCount === topology.edges.length, `edgeCount ${res}`,
    core.edgeCount + ' == ' + topology.edges.length);
  check(core.segments === riverCore.MEANDER_SEGMENTS, `segments ${res}`,
    core.segments + ' == ' + riverCore.MEANDER_SEGMENTS);

  const deterministic = core.geometryHash === repeat.geometryHash
    && pointsEqual(core.points, repeat.points);
  check(deterministic, `determinism ${res}`,
    core.geometryHash + ' == ' + repeat.geometryHash);

  const metrics = measure(core, terrain.nodes, topology.edges, terrain.volumes);

  check(core.geometryHash !== base.geometryHash, `geometry differs from M6a ${res}`,
    core.geometryHash + ' != ' + base.geometryHash);

  check(core.sinuosityMean >= base.sinuosityMean - EPS, `sinuosity ${res}`,
    core.sinuosityMean.toFixed(6) + ' >= ' + base.sinuosityMean.toFixed(6)
    + ' (+' + (core.sinuosityMean - base.sinuosityMean).toFixed(6) + ')');

  check(metrics.effectiveAmplitude >= 0.95, `effective amplitude ${res}`,
    metrics.effectiveAmplitude.toFixed(6) + ' >= 0.950000'
    + ' (M6a ' + base.effectiveAmplitude.toFixed(6) + ')');

  check(metrics.straightShare <= 0.01
    && metrics.straightShare < base.straightShare - 0.5, `straightShare ${res}`,
    metrics.straightShare.toFixed(6) + ' <= 0.010000'
    + ' (M6a ' + base.straightShare.toFixed(6) + ')');

  console.log(`INFO  ${res}  edges=${core.edgeCount}`
    + `  sinuosity=${core.sinuosityMean.toFixed(6)}`
    + `  effective=${metrics.effectiveAmplitude.toFixed(6)}`
    + `  straight=${metrics.straightShare.toFixed(6)}`
    + `  geometry=${core.geometryHash}`
    + `  terrainBuild=${buildMs.toFixed(0)} ms  core=${coreMs.toFixed(0)} ms`);
}

const wallMs = performance.now() - t0;
console.log(`TIME  total=${wallMs.toFixed(0)} ms`);

if (fail > 0) {
  console.log(`RIVER_CORE_FAIL  ${fail} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('RIVER_CORE_V2_OK');
}
