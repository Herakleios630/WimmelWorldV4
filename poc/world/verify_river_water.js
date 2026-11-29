'use strict';

// M5: water surface raster from core geometry and M2 profiles.
// Read-only: terrain, core geometry and profiles are inputs, never modified.

const { buildTerrain } = require('./terrain.js');
const riverProfile = require('./river/profile.js');
const riverWater = require('./river/water.js');

const SEED = 7;
const RELIEF_METERS = 1200;
const EPS = 1e-6;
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

function profileInput(terrain, res) {
  const nodeHeights = new Float64Array(terrain.nodes.length);
  for (let i = 0; i < nodeHeights.length; i++) {
    nodeHeights[i] = terrain.height[i] * RELIEF_METERS;
  }
  return {
    nodes: terrain.nodes,
    rivers: terrain.rivers,
    volumes: terrain.volumes,
    riverPoints: terrain.riverPoints,
    riverPointOffsets: terrain.riverPointOffsets,
    riverMeanderSegments: terrain.riverMeanderSegments,
    riverOrder: terrain.riverOrder,
    nodeHeights: nodeHeights,
    res: res,
  };
}

function confluencesConnect(water, cf) {
  const res = water.res;
  const radius = Math.ceil(cf.radiusPx) + 2;
  const nx = Math.floor(cf.x);
  const ny = Math.floor(cf.y);
  if (nx < 0 || ny < 0 || nx >= res || ny >= res) return false;
  const start = ny * res + nx;
  if (!water.waterBand[start]) return false;
  const seen = new Set();
  const queue = [start];
  seen.add(start);
  let head = 0;
  while (head < queue.length) {
    const q = queue[head++];
    const qx = q % res;
    const qy = (q / res) | 0;
    for (let oy = -1; oy <= 1; oy++) {
      const ty = qy + oy;
      if (ty < 0 || ty >= res || Math.abs(ty - cf.y) > radius) continue;
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oy === 0) continue;
        const tx = qx + ox;
        if (tx < 0 || tx >= res || Math.abs(tx - cf.x) > radius) continue;
        const t = ty * res + tx;
        if (!water.waterBand[t] || seen.has(t)) continue;
        seen.add(t);
        queue.push(t);
      }
    }
  }
  for (let a = 0; a < cf.arms.length; a++) {
    const arm = cf.arms[a];
    const ax = Math.floor(arm.x);
    const ay = Math.floor(arm.y);
    let reached = false;
    for (let oy = -1; oy <= 1 && !reached; oy++) {
      for (let ox = -1; ox <= 1 && !reached; ox++) {
        const t = (ay + oy) * res + (ax + ox);
        if (seen.has(t)) reached = true;
      }
    }
    if (!reached) return false;
  }
  return true;
}

function activeNetworkComponents(terrain, active) {
  const count = terrain.nodes.length;
  const parent = new Int32Array(count);
  const used = new Uint8Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  function find(x) {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    while (parent[x] !== r) {
      const next = parent[x];
      parent[x] = r;
      x = next;
    }
    return r;
  }
  for (let e = 0; e < terrain.rivers.length; e++) {
    if (!active[e]) continue;
    const a = terrain.rivers[e][0];
    const b = terrain.rivers[e][1];
    used[a] = 1;
    used[b] = 1;
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  }
  let components = 0;
  for (let i = 0; i < count; i++) {
    if (used[i] && find(i) === i) components++;
  }
  return components;
}

const t0 = performance.now();
for (let c = 0; c < CASES.length; c++) {
  const res = CASES[c].res;
  const terrain = buildTerrain({ seed: SEED, res: res, radius: 2 });
  check(terrain.hash === CASES[c].hash, `terrain hash ${res}`,
    terrain.hash + ' == ' + CASES[c].hash);

  const profileResult = riverProfile.buildRiverProfiles(profileInput(terrain, res));
  const fullInput = {
    res: res,
    nodes: terrain.nodes,
    rivers: terrain.rivers,
    volumes: terrain.volumes,
    riverPoints: terrain.riverPoints,
    riverPointOffsets: terrain.riverPointOffsets,
    riverMeanderSegments: terrain.riverMeanderSegments,
    profiles: profileResult.profiles,
    nodeHeights: profileResult.nodeHeights,
    active: terrain.riverDisplay,
    geometryHash: terrain.riverGeometryHash,
    profileHash: profileResult.profileHash,
  };

  const tWater = performance.now();
  const water = riverWater.buildRiverWater(fullInput);
  const waterMs = performance.now() - tWater;
  const again = riverWater.buildRiverWater(fullInput);

  check(/^[0-9a-f]{8}$/.test(water.waterHash), `water hash ${res}`,
    water.waterHash);
  check(again.waterHash === water.waterHash, `water determinism ${res}`,
    water.waterHash + ' == ' + again.waterHash);
  check(water.geometryHash === terrain.riverGeometryHash, `geometry input ${res}`,
    String(water.geometryHash));
  check(water.profileHash === profileResult.profileHash, `profile input ${res}`,
    String(water.profileHash));
  check(water.waterBand.length === res * res, `field size ${res}`,
    String(water.waterBand.length));
  check(water.bandCells > 0, `band cells ${res}`, String(water.bandCells));

  let covBad = 0;
  let bandMismatch = 0;
  let surfaceBad = 0;
  let wetOnBand = 0;
  let partialCov = 0;
  let surfaceMin = Infinity;
  let surfaceMax = -Infinity;
  for (let p = 0; p < res * res; p++) {
    const cov = water.waterCoverage[p];
    if (!(cov >= 0 && cov <= 1)) covBad++;
    const band = cov >= riverWater.COVERAGE_THRESHOLD ? 1 : 0;
    if (band !== water.waterBand[p]) bandMismatch++;
    if (cov > 0 && cov < 1) partialCov++;
    if (water.waterBand[p]) {
      const s = water.waterSurface[p];
      if (!Number.isFinite(s) || s < -0.5) surfaceBad++;
      else {
        if (s < surfaceMin) surfaceMin = s;
        if (s > surfaceMax) surfaceMax = s;
      }
      if (water.waterWet[p] !== 0) wetOnBand++;
    }
  }
  check(covBad === 0, `coverage range ${res}`, String(covBad) + ' invalid');
  check(bandMismatch === 0, `band from coverage ${res}`, String(bandMismatch));
  check(partialCov > 0, `coverage aa ${res}`,
    String(partialCov) + ' partial px');
  check(surfaceBad === 0, `surface finite ${res}`, String(surfaceBad));
  check(wetOnBand === 0, `wet only off water ${res}`, String(wetOnBand));

  let maxStep = 0;
  let maxResidual = 0;
  let sectionPixels = 0;
  for (let e = 0; e < water.edgeInfo.length; e++) {
    const info = water.edgeInfo[e];
    if (!info) continue;
    if (info.stepMax > maxStep) maxStep = info.stepMax;
  }
  for (let p = 0; p < res * res; p++) {
    if (!water.waterBand[p] || water.waterEdge[p] < 0) continue;
    const info = water.edgeInfo[water.waterEdge[p]];
    const index = water.waterSection[p];
    if (!info || index < 0) continue;
    const expected = info.count <= 1 ? info.hStart
      : info.hStart + (info.hEnd - info.hStart) * (index / (info.count - 1));
    const residual = Math.abs(water.waterSurface[p] - expected);
    if (residual > maxResidual) maxResidual = residual;
    sectionPixels++;
  }
  const varianceBound = maxResidual * maxResidual;
  check(maxStep <= 0.1 + EPS, `section step <= 0.1 m ${res}`,
    fmt(maxStep, 6) + ' m');
  check(maxResidual <= 1e-3, `section surface constant ${res}`,
    fmt(maxResidual, 6) + ' m residual, ' + String(sectionPixels) + ' px');
  check(varianceBound <= 1e-6, `section variance ~0 ${res}`,
    fmt(varianceBound, 12) + ' m^2');

  const netComponents = activeNetworkComponents(terrain, terrain.riverDisplay);
  check(water.bandIsolatedCells === 0, `band 8er isolated ${res}`,
    String(water.bandIsolatedCells));
  check(water.bandComponents >= 1 && water.bandComponents <= netComponents,
    `band 8er connectivity ${res}`,
    water.bandComponents + ' band <= ' + netComponents + ' network');
  check(water.waterBandMinWidthPx >= 1.8 && water.waterBandMinWidthPx <= 3.5,
    `band min width 2-3 px ${res}`, fmt(water.waterBandMinWidthPx, 2) + ' px');
  check(water.shoreCells > 0 && water.shallowCells <= water.bandCells,
    `shore shallow fields ${res}`,
    water.shoreCells + ' shore, ' + water.shallowCells + ' shallow');

  let cfChecked = 0;
  let cfConnectFail = 0;
  let cfLevelFail = 0;
  let cfFlatFail = 0;
  let maxLevelDiff = 0;
  for (let i = 0; i < water.confluences.length; i++) {
    const cf = water.confluences[i];
    if (cf.levelDiffM > maxLevelDiff) maxLevelDiff = cf.levelDiffM;
    if (cf.levelDiffM > 0.01) cfLevelFail++;
    if (cf.poolMax - cf.poolMin > EPS) cfFlatFail++;
    if (!confluencesConnect(water, cf)) cfConnectFail++;
    cfChecked++;
  }
  check(cfChecked > 0, `confluence zones ${res}`, String(cfChecked));
  check(cfLevelFail === 0, `confluence shared level ${res}`,
    String(cfLevelFail) + ' bad, max ' + fmt(maxLevelDiff, 6) + ' m');
  check(cfFlatFail === 0, `confluence flat pool ${res}`,
    String(cfFlatFail) + ' bad');
  check(cfConnectFail === 0, `confluence union 8er ${res}`,
    String(cfConnectFail) + ' disconnected');

  if (res === 512) {
    const maskActive = new Uint8Array(terrain.riverDisplay);
    let disabled = 0;
    for (let e = 0; e < maskActive.length; e++) {
      if (maskActive[e] && (e % 5 === 0)) {
        maskActive[e] = 0;
        disabled++;
      }
    }
    if (disabled === 0) {
      for (let e = 0; e < maskActive.length; e++) {
        if (maskActive[e]) {
          maskActive[e] = 0;
          disabled = 1;
          break;
        }
      }
    }
    const masked = riverWater.buildRiverWater(Object.assign({}, fullInput, {
      active: maskActive,
    }));
    check(masked.geometryHash === terrain.riverGeometryHash,
      'mask geometry unchanged', String(masked.geometryHash));
    check(masked.profileHash === profileResult.profileHash,
      'mask profiles unchanged', String(masked.profileHash));
    check(masked.activeEdges === water.activeEdges - disabled,
      'mask active count', masked.activeEdges + ' == '
      + water.activeEdges + ' - ' + disabled);
    check(masked.coverageSum <= water.coverageSum + 1e-6,
      'mask removes water', fmt(masked.coverageSum - water.coverageSum, 3));
    check(masked.wetCells > 0, 'mask inactive wetness',
      String(masked.wetCells) + ' wet cells');

    let inactiveBand = 0;
    let retained = 0;
    let retainedBad = 0;
    let disabledWet = 0;
    for (let p = 0; p < res * res; p++) {
      const me = masked.waterEdge[p];
      if (masked.waterBand[p] && me >= 0 && !maskActive[me]) inactiveBand++;
      if (masked.waterWet[p] > 0) {
        const we = masked.waterWetEdge[p];
        if (we >= 0 && !maskActive[we]) disabledWet++;
      }
      const fe = water.waterEdge[p];
      if (water.waterBand[p] && fe >= 0 && maskActive[fe]) {
        retained++;
        if (masked.waterBand[p] !== 1) retainedBad++;
        if (Math.abs(masked.waterCoverage[p] - water.waterCoverage[p]) > 1e-6) {
          retainedBad++;
        }
        if (Math.abs(masked.waterSurface[p] - water.waterSurface[p]) > 1e-6) {
          retainedBad++;
        }
      }
    }
    check(inactiveBand === 0, 'mask no inactive water', String(inactiveBand));
    check(retained > 0 && retainedBad === 0, 'mask retained surface',
      retained + ' px, ' + retainedBad + ' bad');
    check(disabledWet > 0, 'mask inactive only wet', String(disabledWet));

    let naturalWet = 0;
    for (let p = 0; p < res * res; p++) {
      if (!water.waterBand[p] && water.waterWet[p] > 0
        && water.waterWetEdge[p] >= 0) {
        naturalWet++;
      }
    }
    check(naturalWet > 0, 'display 0 only wet', String(naturalWet));
    console.log(`MASK  512  disabled=${disabled}`
      + `  wet=${masked.wetCells}  retained=${retained}`
      + `  deltaCov=${fmt(masked.coverageSum - water.coverageSum, 2)}`);
  }

  console.log(`INFO  ${res}  active=${water.activeEdges}/${terrain.rivers.length}`
    + `  band=${water.bandCells}  cov=${fmt(water.coverageMean, 3)}`
    + `  wet=${water.wetCells}  shore=${water.shoreCells}`
    + `  shallow=${water.shallowCells}  minW=${fmt(water.waterBandMinWidthPx, 2)} px`
    + `  comp=${water.bandComponents}/${netComponents}`
    + `  isolated=${water.bandIsolatedCells}`
    + `  cf=${water.confluences.length}  pool=${water.poolCells}`
    + `  level=${fmt(maxLevelDiff, 6)} m`
    + `  step=${fmt(maxStep, 4)} m  resid=${fmt(maxResidual, 6)} m`
    + `  surface=${fmt(surfaceMin, 2)}..${fmt(surfaceMax, 2)} m`
    + `  hash=${water.waterHash}  water=${fmt(waterMs, 0)} ms`);
}

const wallMs = performance.now() - t0;
console.log(`TIME  total=${fmt(wallMs, 0)} ms`);

if (fail > 0) {
  console.log(`RIVER_WATER_FAIL  ${fail} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('RIVER_WATER_OK');
}
