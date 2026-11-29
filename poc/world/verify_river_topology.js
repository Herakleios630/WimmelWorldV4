'use strict';

// M3: chord-level topology cleanup before meander geometry.
// Read-only for terrain: builds the graph, runs river/topology.js twice and
// checks crossings, chord clearance, volume preservation and determinism.

const { buildTerrain } = require('./terrain.js');
const topo = require('./river/topology.js');

const SEED = 7;
const MIN_DISTANCE = topo.DEFAULT_MIN_DISTANCE;
const CASES = [
  { res: 512, hash: '90868d27' },
  { res: 1024, hash: '93d449fd' },
];
const QUANT = 1e6;

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

function q(value) {
  return Number.isFinite(value) ? Math.round(value * QUANT) : NaN;
}

function sameEdges(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) return false;
  }
  return true;
}

function sameFlow(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (q(a[i]) !== q(b[i])) return false;
  }
  return true;
}

const t0 = performance.now();
for (let c = 0; c < CASES.length; c++) {
  const res = CASES[c].res;
  const tBuild = performance.now();
  const terrain = buildTerrain({ seed: SEED, res: res, radius: 2 });
  const buildMs = performance.now() - tBuild;

  check(terrain.hash === CASES[c].hash, `terrain hash ${res}`,
    terrain.hash + ' == ' + CASES[c].hash);

  const tTopo = performance.now();
  const before = topo.detectConflicts(terrain.nodes, terrain.rivers,
    { minDistance: MIN_DISTANCE });
  const input = {
    nodes: terrain.nodes,
    rivers: terrain.rivers,
    volumes: terrain.volumes,
    order: terrain.riverOrder,
    minDistance: MIN_DISTANCE,
  };
  const result = topo.resolveTopology(input);
  const repeat = topo.resolveTopology(input);
  const topoMs = performance.now() - tTopo;

  check(before.crossings === 0, `chord crossings before ${res}`, String(before.crossings));
  check(result.crossingsBeforeGeom === 0, `crossingsBeforeGeom ${res}`,
    String(result.crossingsBeforeGeom));
  check(result.conflictsAfterTopology.proximity === 0, `chord clearance ${res}`,
    `${result.proximityAfter} pairs < ${MIN_DISTANCE}`);
  check(result.minDistanceAfter >= MIN_DISTANCE - 1e-9, `min chord distance ${res}`,
    result.minDistanceAfter.toFixed(6) + ' >= ' + MIN_DISTANCE);
  check(result.unresolved === 0, `unresolved ${res}`, String(result.unresolved));
  check(q(result.volumeSumBefore) === q(result.volumeSumAfter),
    `volume sum ${res}`,
    result.volumeSumBefore.toFixed(3) + ' == ' + result.volumeSumAfter.toFixed(3));
  check(result.edgeCount + result.removedEdges === terrain.rivers.length,
    `edge accounting ${res}`,
    `${result.edgeCount} active + ${result.removedEdges} removed`);
  check(result.affected.length === result.rerouteCount + result.mergeCount,
    `affected edges logged ${res}`, String(result.affected.length));
  check(result.topologyHash === repeat.topologyHash, `topology hash ${res}`,
    result.topologyHash + ' == ' + repeat.topologyHash);
  check(sameEdges(result.edges, repeat.edges), `edge determinism ${res}`,
    result.edges.length + ' edges');
  check(sameFlow(result.flow, repeat.flow), `flow determinism ${res}`,
    result.flow.length + ' flows');

  const sample = result.affected.slice(0, 3).map(function (a) {
    return `e${a.edge}:${a.action}${a.to ? '[' + a.from + ']->[' + a.to + ']' : ''}`;
  }).join(' ');
  console.log(`INFO  ${res}  rivers=${terrain.rivers.length}`
    + `  before cross/prox=${before.crossings}/${before.proximity}`
    + `  after cross/prox=${result.crossingsBeforeGeom}/${result.proximityAfter}`
    + `  minDist=${result.minDistanceAfter.toFixed(4)}`
    + `  reroute/merge/removed=${result.rerouteCount}/${result.mergeCount}/${result.removedEdges}`
    + `  passes=${result.passCount}  vol=${result.volumeSumAfter.toFixed(3)}`
    + `  hash=${result.topologyHash}  build=${buildMs.toFixed(0)}ms`
    + `  topo=${topoMs.toFixed(0)}ms`);
  if (sample) console.log(`INFO  ${res}  affected sample: ${sample}`);
}

const wallMs = performance.now() - t0;
console.log(`TIME  total=${wallMs.toFixed(0)} ms`);

if (fail > 0) {
  console.log(`RIVER_TOPO_FAIL  ${fail} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('RIVER_TOPO_OK');
}
