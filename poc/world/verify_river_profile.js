'use strict';

// M2: river profile along meander arc length.
// Read-only: builds terrain and derives node heights, then checks that every
// edge profile falls strictly from source to mouth with minDrop enforced.

const { buildTerrain } = require('./terrain.js');
const riverProfile = require('./river/profile.js');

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

const t0 = performance.now();
for (let c = 0; c < CASES.length; c++) {
  const res = CASES[c].res;
  const tTerrain = performance.now();
  const terrain = buildTerrain({ seed: SEED, res: res, radius: 2 });
  const terrainMs = performance.now() - tTerrain;
  check(terrain.hash === CASES[c].hash, `terrain hash ${res}`,
    terrain.hash + ' == ' + CASES[c].hash);
  check(terrain.height.length === terrain.nodes.length, `node heights ${res}`,
    terrain.height.length + ' entries');

  const nodeHeights = new Float64Array(terrain.nodes.length);
  for (let i = 0; i < nodeHeights.length; i++) {
    nodeHeights[i] = terrain.height[i] * RELIEF_METERS;
  }
  const input = {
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

  const tProfile = performance.now();
  const result = riverProfile.buildRiverProfiles(input);
  const profileMs = performance.now() - tProfile;
  const again = riverProfile.buildRiverProfiles(input);

  check(/^[0-9a-f]{8}$/.test(result.profileHash), `profile hash ${res}`,
    result.profileHash);
  check(again.profileHash === result.profileHash, `profile determinism ${res}`,
    result.profileHash + ' == ' + again.profileHash);
  check(result.edgeCount === terrain.rivers.length, `edge count ${res}`,
    result.edgeCount + ' == ' + terrain.rivers.length);
  check(result.minDrop === riverProfile.MIN_DROP_DEFAULT, `minDrop default ${res}`,
    String(result.minDrop));

  let arcOk = true;
  let monotoneOk = true;
  let dropOk = true;
  let bedOk = true;
  let badArc = '';
  let badMonotone = '';
  let badDrop = '';
  let badBed = '';
  let minDropSeen = Infinity;
  let maxDropSeen = 0;
  let minArc = Infinity;
  let maxArc = 0;
  let totalLength = 0;
  let uphill = 0;

  for (let e = 0; e < result.profiles.length; e++) {
    const profile = result.profiles[e];
    const s = profile.s;
    const h = profile.h;
    const count = profile.pointCount;
    if (!(profile.arcLength > 0)) {
      arcOk = false;
      if (!badArc) badArc = 'edge ' + e + ' length ' + profile.arcLength;
    }
    if (profile.arcLength < minArc) minArc = profile.arcLength;
    if (profile.arcLength > maxArc) maxArc = profile.arcLength;
    totalLength += profile.arcLength;
    for (let k = 1; k < count; k++) {
      if (!(s[k] >= s[k - 1])) {
        arcOk = false;
        if (!badArc) badArc = 'edge ' + e + ' s[' + k + ']';
      }
      if (!(h[k] <= h[k - 1] - EPS)) {
        monotoneOk = false;
        if (!badMonotone) {
          badMonotone = 'edge ' + e + ' k ' + k + ' '
            + fmt(h[k - 1], 6) + ' -> ' + fmt(h[k], 6);
        }
      }
    }
    const drop = h[0] - h[count - 1];
    if (drop < result.minDrop - EPS) {
      dropOk = false;
      if (!badDrop) {
        badDrop = 'edge ' + e + ' drop ' + fmt(drop, 6)
          + ' < ' + result.minDrop;
      }
    }
    if (drop < minDropSeen) minDropSeen = drop;
    if (drop > maxDropSeen) maxDropSeen = drop;
    for (let k = 0; k < count; k++) {
      if (!(profile.bedElevation[k] < profile.waterElevation[k])) {
        bedOk = false;
        if (!badBed) badBed = 'edge ' + e + ' k ' + k;
      }
    }
    uphill += profile.uphillSegments;
  }

  check(arcOk, `arc length monotone ${res}`, badArc || 'all edges');
  check(monotoneOk, `height strictly down ${res}`, badMonotone || 'all edges');
  check(dropOk, `minDrop ${result.minDrop} m ${res}`, badDrop
    || 'min ' + fmt(minDropSeen, 4) + ' m');
  check(bedOk, `bed below water ${res}`, badBed || 'all edges');
  check(result.uphillSegments === 0, `uphillSegments ${res}`,
    String(result.uphillSegments));
  check(uphill === 0, `summed uphill ${res}`, String(uphill));
  check(result.minEdgeDrop >= result.minDrop - EPS, `minEdgeDrop ${res}`,
    fmt(result.minEdgeDrop, 4) + ' m');

  console.log(`INFO  ${res}  edges=${result.edgeCount}`
    + `  points=${result.edgeCount * result.pointCount}`
    + `  length=${fmt(totalLength / 1000, 1)} km`
    + `  arc=${fmt(minArc, 0)}..${fmt(maxArc, 0)} m`
    + `  drop=${fmt(minDropSeen, 4)}..${fmt(maxDropSeen, 3)} m`
    + `  uphill=${result.uphillSegments}`
    + `  hash=${result.profileHash}`
    + `  terrain=${fmt(terrainMs, 0)} ms  profile=${fmt(profileMs, 0)} ms`);
}

const wallMs = performance.now() - t0;
console.log(`TIME  total=${fmt(wallMs, 0)} ms`);

if (fail > 0) {
  console.log(`RIVER_PROFILE_FAIL  ${fail} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('RIVER_PROFILE_OK');
}
