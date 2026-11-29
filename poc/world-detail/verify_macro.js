'use strict';

const fs = require('fs');
const path = require('path');
const macro = require('./src/macro.js');
const terrainApi = require('../world/terrain.js');

const SEEDS = [7, 8];
const RESOLUTIONS = [512, 1024];
const FIELDS = [
  'heightGrid', 'surfaceGrid', 'lakeGrid', 'lakeLevels',
  'mask', 'land', 'nodes', 'rivers',
];

function fail(message) {
  throw new Error('FAIL ' + message);
}

function equalValue(a, b, where, depth) {
  if (a === b) return;
  if (depth > 12) fail(where + ': nesting too deep');
  if (typeof a === 'number' && typeof b === 'number') {
    if (a !== a && b !== b) return;
    if (a === b) return;
    fail(where + ': ' + a + ' != ' + b);
  }
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b)) {
      fail(where + ': typed array mismatch');
    }
    if (a.constructor !== b.constructor) {
      fail(where + ': type ' + a.constructor.name + ' != '
        + b.constructor.name);
    }
    if (a.length !== b.length) {
      fail(where + ': length ' + a.length + ' != ' + b.length);
    }
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      const y = b[i];
      if (x === y || (x !== x && y !== y)) continue;
      fail(where + '[' + i + ']: ' + x + ' != ' + y);
    }
    return;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) {
      fail(where + ': array mismatch');
    }
    if (a.length !== b.length) {
      fail(where + ': length ' + a.length + ' != ' + b.length);
    }
    for (let i = 0; i < a.length; i++) {
      equalValue(a[i], b[i], where + '[' + i + ']', depth + 1);
    }
    return;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    if (ka.length !== kb.length) {
      fail(where + ': key count ' + ka.length + ' != ' + kb.length);
    }
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) {
        fail(where + ': key ' + ka[i] + ' != ' + kb[i]);
      }
      equalValue(a[ka[i]], b[kb[i]], where + '.' + ka[i], depth + 1);
    }
    return;
  }
  fail(where + ': ' + String(a) + ' != ' + String(b));
}

function snapshotTree(dir) {
  const result = [];
  if (!fs.existsSync(dir)) return result;
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) {
        const stat = fs.statSync(full);
        result.push(full + ':' + stat.size + ':' + stat.mtimeMs);
      }
    }
  }
  result.sort();
  return result;
}

function compareTree(before, after, label) {
  if (before.length !== after.length) {
    fail(label + ': file count ' + before.length + ' != ' + after.length);
  }
  for (let i = 0; i < before.length; i++) {
    if (before[i] !== after[i]) fail(label + ': changed ' + before[i]);
  }
}

function main() {
  const root = path.join(__dirname, '..');
  const guarded = ['world', 'world-v2', 'ribbon-lab']
    .map(function (name) { return path.join(root, name); });
  const before = guarded.map(snapshotTree);

  if (macro.RELIEF_M !== terrainApi.riverSystemReliefMeters) {
    fail('RELIEF_M ' + macro.RELIEF_M + ' != terrain '
      + terrainApi.riverSystemReliefMeters);
  }
  console.log('RELIEF_M=' + macro.RELIEF_M
    + ' (poc/world/terrain.js riverSystemReliefMeters)');

  for (let s = 0; s < SEEDS.length; s++) {
    for (let r = 0; r < RESOLUTIONS.length; r++) {
      const seed = SEEDS[s];
      const res = RESOLUTIONS[r];
      const direct = terrainApi.buildTerrain({ seed: seed, res: res });
      const out = macro.buildMacro(seed, res);
      const again = macro.buildMacro(seed, res);
      const label = 'seed=' + seed + ' res=' + res;

      if (out.res !== res || out.seed !== seed) {
        fail(label + ': res/seed mismatch');
      }
      if (out.hash !== direct.hash) {
        fail(label + ': buildMacro hash ' + out.hash
          + ' != terrain hash ' + direct.hash);
      }
      if (out.terrainHash !== direct.hash) {
        fail(label + ': terrainHash ' + out.terrainHash
          + ' != terrain hash ' + direct.hash);
      }
      for (let f = 0; f < FIELDS.length; f++) {
        const field = FIELDS[f];
        equalValue(out[field], direct[field], label + '.' + field, 0);
      }
      if (out.reliefM !== macro.RELIEF_M) {
        fail(label + ': reliefM ' + out.reliefM + ' != RELIEF_M '
          + macro.RELIEF_M);
      }
      if (out.hash !== again.hash) {
        fail(label + ': non-deterministic hash ' + out.hash
          + ' != ' + again.hash);
      }
      console.log(label + ' hash=' + out.hash
        + ' fields=' + FIELDS.length + '/' + FIELDS.length
        + ' reliefM=' + out.reliefM + ' ok');
    }
  }

  const after = guarded.map(snapshotTree);
  for (let i = 0; i < guarded.length; i++) {
    compareTree(before[i], after[i], guarded[i]);
  }
  console.log('poc/world, poc/world-v2, poc/ribbon-lab unchanged');
  console.log('MACRO_OK');
}

try {
  main();
} catch (error) {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
}
