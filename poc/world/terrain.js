(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_TERRAIN = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const BASE_RES = 512;
  const COASTAL_DROPOFF_PX = 80;
  const BLUR_SIGMA = 5;
  const GRADIENT_SIGMA = 1;
  const MOUNTAIN_THRESHOLD = 0.40;
  const MAX_DELTA = 0.05;
  const RIVER_DOWNCUTTING = 1.3;
  const DIRECTIONAL_INERTIA = 0.4;
  const DEFAULT_WATER_LEVEL = 1.0;
  const EVAPORATION_RATE = 0.2;
  const MEANDER_MIN_SINUOSITY = 1.15;
  const MEANDER_MAX_SINUOSITY = 1.5;
  const MEANDER_VOLUME_LOW = 1.4;
  const MEANDER_VOLUME_SPAN = 30;
  const MEANDER_MAX_LATERAL = 0.27;
  const MEANDER_SEGMENTS = 16;
  const MEANDER_END_BLEND = 0.15;
  const MEANDER_TABLE_STEPS = 64;
  const MEANDER_TABLE_SAMPLES = 96;
  const MEANDER_MAX_TURN_DEG = 60;
  const RIVER_PERENNIAL_ORDER = 2;
  const RIVER_PERENNIAL_VOLUME = 8;
  const RIVER_DISPLAY_ORDER_ALWAYS = 3;
  const RIVER_DENSITY_GAIN = 1.6;
  const RIVER_DENSITY_MOISTURE_REF = 0.45;
  const RIVER_DENSITY_SCORE_MIN = 2.0;
  const RIVER_CLEARANCE_PX = 0.35;
  const RIVER_CLEARANCE_BASE_RES = 512;
  const RIVER_CONFLICT_ITERATIONS = 6;
  const CONFLUENCE_ZONE_SEGMENTS = 2;
  const CONFLUENCE_FLOOR_MIN = 0.30;
  const CONFLUENCE_FLOOR_MAX = 0.35;
  const CONFLUENCE_CONFLICT_FACTOR = 0.6;
  const CONFLUENCE_CONFLICT_FLOOR = 0.08;
  const TERRAIN_WORLD_METERS = 71000;
  const FBM_BASE_FREQ = 2;
  const FBM_OCTAVES = 6;
  const FBM_LACUNARITY = 2;
  const FBM_PERSISTENCE = 0.5;
  const SEED_SALT = 0x5f356495;
  const INF = 1e12;
  const LANDSCAPE_KEYS = [
    'kSp', 'm', 'n', 'kDiff', 'kCap', 'accMin', 'volumeScale', 'dt',
    'iterations', 'maxValleyDepth', 'lakeMinArea', 'lakeMinDepth',
    'mountainShare', 'mainRiverThreshold', 'slopeScale', 'slopeTarget',
    'damCount', 'damHeight',
  ];
  const LANDSCAPE_DEFAULTS = {
    kSp: 0.008,
    m: 0.5,
    n: 1.0,
    kDiff: 0.05,
    kCap: 0.012,
    accMin: 400,
    volumeScale: 100,
    dt: 1.0,
    iterations: 20,
    maxValleyDepth: 0.20,
    lakeMinArea: 48,
    lakeMinDepth: 1e-6,
    mountainShare: 0.5,
    mainRiverThreshold: 8,
    slopeScale: 8,
    slopeTarget: 0.25,
    damCount: 10,
    damHeight: 0.022,
  };
  const LANDSCAPE_PRESETS = {
    dandrino: {
      kSp: 0,
      iterations: 0,
      lakeMinArea: 0,
      damCount: 0,
      mountainShare: 0.5,
      maxValleyDepth: 0.20,
      kDiff: 0.05,
      kCap: 0.012,
      mainRiverThreshold: 8,
    },
    spielbar: {
      kSp: 0.004,
      iterations: 16,
      kDiff: 0.08,
      kCap: 0.020,
      maxValleyDepth: 0.12,
      lakeMinArea: 24,
      damCount: 16,
      damHeight: 0.018,
      mountainShare: 0.2,
      mainRiverThreshold: 6,
    },
    gebirge: {
      kSp: 0.012,
      iterations: 24,
      kDiff: 0.035,
      kCap: 0.008,
      maxValleyDepth: 0.28,
      lakeMinArea: 64,
      damCount: 6,
      damHeight: 0.024,
      mountainShare: 0.85,
      mainRiverThreshold: 10,
    },
    realistisch: {
      kSp: 0.008,
      iterations: 20,
      kDiff: 0.05,
      kCap: 0.012,
      maxValleyDepth: 0.20,
      lakeMinArea: 48,
      damCount: 10,
      damHeight: 0.022,
      mountainShare: 0.5,
      mainRiverThreshold: 8,
    },
  };
  const LANDSCAPE_RANGES = {
    kSp: [0, 0.2],
    m: [0.1, 1.5],
    n: [0.25, 2],
    kDiff: [0, 0.5],
    kCap: [0, 0.2],
    accMin: [0.1, 100000],
    volumeScale: [0.01, 10000],
    dt: [0.01, 2],
    iterations: [0, 100],
    maxValleyDepth: [0, 0.8],
    lakeMinArea: [0, 1000000],
    lakeMinDepth: [0, 0.1],
    mountainShare: [0, 1],
    mainRiverThreshold: [0, 100000],
    slopeScale: [0.1, 100],
    slopeTarget: [0, 1],
    damCount: [0, 100],
    damHeight: [0, 0.2],
  };

  const isNode = typeof module === 'object' && module.exports;
  const continentApi = isNode
    ? require('./continent.js')
    : (root.WORLD_CONTINENT || root.ContinentStep1);
  const nodesApi = isNode ? require('./nodes.js') : root.WORLD_NODES;
  const riverCoreApi = isNode
    ? require('./river/core.js') : root.WORLD_RIVER_CORE;
  const riverTopoApi = isNode
    ? require('./river/topology.js') : root.WORLD_RIVER_TOPO;
  const riverProfileApi = isNode
    ? require('./river/profile.js') : root.WORLD_RIVER_PROFILE;
  const riverCarveApi = isNode
    ? require('./river/carve.js') : root.WORLD_RIVER_CARVE;
  const riverWaterApi = isNode
    ? require('./river/water.js') : root.WORLD_RIVER_WATER;
  const RIVER_SYSTEM_RELIEF_M = 1200;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mixSeed(seed, res) {
    let h = (seed >>> 0) ^ SEED_SALT;
    h = Math.imul(h ^ (res >>> 0), 0x9e3779b1) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function grad(h, x, y) {
    switch (h & 7) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      case 3: return -x - y;
      case 4: return x;
      case 5: return -x;
      case 6: return y;
      default: return -y;
    }
  }

  function makeNoise(seed) {
    const rnd = mulberry32(seed >>> 0);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    return function (x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const u = fade(xf);
      const v = fade(yf);
      const x0 = xi & 255;
      const y0 = yi & 255;
      const aa = perm[perm[x0] + y0];
      const ab = perm[perm[x0] + y0 + 1];
      const ba = perm[perm[x0 + 1] + y0];
      const bb = perm[perm[x0 + 1] + y0 + 1];
      const x1 = mix(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
      const x2 = mix(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
      return mix(x1, x2, v);
    };
  }

  function mountainField(seed, res) {
    const noise = makeNoise(mixSeed(seed, res));
    const total = res * res;
    const out = new Float32Array(total);
    const inv = 1 / res;
    let lo = Infinity;
    let hi = -Infinity;
    let i = 0;
    for (let y = 0; y < res; y++) {
      const v = (y + 0.5) * inv;
      for (let x = 0; x < res; x++) {
        const u = (x + 0.5) * inv;
        let amp = 1;
        let freq = FBM_BASE_FREQ;
        let sum = 0;
        let norm = 0;
        for (let o = 0; o < FBM_OCTAVES; o++) {
          sum += amp * noise(u * freq + 37.1, v * freq + 61.7);
          norm += amp;
          amp *= FBM_PERSISTENCE;
          freq *= FBM_LACUNARITY;
        }
        const value = sum / norm;
        out[i++] = value;
        if (value < lo) lo = value;
        if (value > hi) hi = value;
      }
    }
    const span = hi - lo || 1;
    for (let k = 0; k < total; k++) out[k] = (out[k] - lo) / span;
    return out;
  }

  function removeLakes(mask, res) {
    const total = res * res;
    const reach = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    for (let x = 0; x < res; x++) {
      const top = x;
      const bottom = (res - 1) * res + x;
      if (!mask[top] && !reach[top]) { reach[top] = 1; queue[tail++] = top; }
      if (!mask[bottom] && !reach[bottom]) { reach[bottom] = 1; queue[tail++] = bottom; }
      const left = x * res;
      const right = x * res + res - 1;
      if (!mask[left] && !reach[left]) { reach[left] = 1; queue[tail++] = left; }
      if (!mask[right] && !reach[right]) { reach[right] = 1; queue[tail++] = right; }
    }
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % res;
      if (x > 0 && !mask[idx - 1] && !reach[idx - 1]) {
        reach[idx - 1] = 1;
        queue[tail++] = idx - 1;
      }
      if (x + 1 < res && !mask[idx + 1] && !reach[idx + 1]) {
        reach[idx + 1] = 1;
        queue[tail++] = idx + 1;
      }
      if (idx >= res && !mask[idx - res] && !reach[idx - res]) {
        reach[idx - res] = 1;
        queue[tail++] = idx - res;
      }
      if (idx + res < total && !mask[idx + res] && !reach[idx + res]) {
        reach[idx + res] = 1;
        queue[tail++] = idx + res;
      }
    }
    const out = new Uint8Array(total);
    for (let i = 0; i < total; i++) out[i] = mask[i] || !reach[i] ? 255 : 0;
    return out;
  }

  function edt1d(fin, out, n, d, v, z) {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((fin[q] + q * q) - (fin[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = ((fin[q] + q * q) - (fin[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const dq = q - v[k];
      out[q] = dq * dq + fin[v[k]];
    }
  }

  function distanceToWater(mask, res) {
    const total = res * res;
    const f = new Float64Array(total);
    for (let i = 0; i < total; i++) f[i] = mask[i] ? INF : 0;
    const d = new Float64Array(res + 1);
    const v = new Int32Array(res + 1);
    const z = new Float64Array(res + 2);
    const src = new Float64Array(res);
    const dst = new Float64Array(res);
    for (let x = 0; x < res; x++) {
      for (let y = 0; y < res; y++) src[y] = f[y * res + x];
      edt1d(src, dst, res, d, v, z);
      for (let y = 0; y < res; y++) f[y * res + x] = dst[y];
    }
    for (let y = 0; y < res; y++) {
      const row = y * res;
      for (let x = 0; x < res; x++) src[x] = f[row + x];
      edt1d(src, dst, res, d, v, z);
      for (let x = 0; x < res; x++) f[row + x] = dst[x];
    }
    const out = new Float32Array(total);
    for (let i = 0; i < total; i++) out[i] = Math.sqrt(f[i]);
    return out;
  }

  function gaussianKernel(sigma) {
    const radius = Math.max(1, Math.ceil(sigma * 3));
    const size = radius * 2 + 1;
    const kernel = new Float64Array(size);
    let sum = 0;
    const denom = 2 * sigma * sigma;
    for (let i = 0; i < size; i++) {
      const x = i - radius;
      const value = Math.exp(-(x * x) / denom);
      kernel[i] = value;
      sum += value;
    }
    for (let i = 0; i < size; i++) kernel[i] /= sum;
    return { kernel: kernel, radius: radius };
  }

  function derivativeKernel(sigma) {
    const radius = Math.max(1, Math.ceil(sigma * 3));
    const size = radius * 2 + 1;
    const kernel = new Float64Array(size);
    const denom = 2 * sigma * sigma;
    const sigma2 = sigma * sigma;
    for (let i = 0; i < size; i++) {
      const x = i - radius;
      kernel[i] = (-x / sigma2) * Math.exp(-(x * x) / denom);
    }
    return { kernel: kernel, radius: radius };
  }

  function blurField(src, res, sigma) {
    const g = gaussianKernel(sigma);
    const kernel = g.kernel;
    const radius = g.radius;
    const size = radius * 2 + 1;
    const horizontal = new Int32Array(res * size);
    for (let x = 0; x < res; x++) {
      for (let t = 0; t < size; t++) {
        let xx = x + t - radius;
        if (xx < 0) xx = 0;
        else if (xx >= res) xx = res - 1;
        horizontal[x * size + t] = xx;
      }
    }
    const vertical = new Int32Array(res * size);
    for (let y = 0; y < res; y++) {
      for (let t = 0; t < size; t++) {
        let yy = y + t - radius;
        if (yy < 0) yy = 0;
        else if (yy >= res) yy = res - 1;
        vertical[y * size + t] = yy * res;
      }
    }
    const tmp = new Float32Array(src.length);
    for (let y = 0; y < res; y++) {
      const row = y * res;
      for (let x = 0; x < res; x++) {
        const base = x * size;
        let sum = 0;
        for (let t = 0; t < size; t++) sum += src[row + horizontal[base + t]] * kernel[t];
        tmp[row + x] = sum;
      }
    }
    const out = new Float32Array(src.length);
    for (let y = 0; y < res; y++) {
      const base = y * size;
      for (let x = 0; x < res; x++) {
        let sum = 0;
        for (let t = 0; t < size; t++) sum += tmp[vertical[base + t] + x] * kernel[t];
        out[y * res + x] = sum;
      }
    }
    return out;
  }

  function convolveHorizontal(src, res, kernel, radius) {
    const size = radius * 2 + 1;
    const index = new Int32Array(res * size);
    for (let x = 0; x < res; x++) {
      for (let t = 0; t < size; t++) {
        let xx = x + t - radius;
        if (xx < 0) xx = 0;
        else if (xx >= res) xx = res - 1;
        index[x * size + t] = xx;
      }
    }
    const out = new Float32Array(src.length);
    for (let y = 0; y < res; y++) {
      const row = y * res;
      for (let x = 0; x < res; x++) {
        const base = x * size;
        let sum = 0;
        for (let t = 0; t < size; t++) sum += src[row + index[base + t]] * kernel[t];
        out[row + x] = sum;
      }
    }
    return out;
  }

  function convolveVertical(src, res, kernel, radius) {
    const size = radius * 2 + 1;
    const index = new Int32Array(res * size);
    for (let y = 0; y < res; y++) {
      for (let t = 0; t < size; t++) {
        let yy = y + t - radius;
        if (yy < 0) yy = 0;
        else if (yy >= res) yy = res - 1;
        index[y * size + t] = yy * res;
      }
    }
    const out = new Float32Array(src.length);
    for (let y = 0; y < res; y++) {
      const base = y * size;
      for (let x = 0; x < res; x++) {
        let sum = 0;
        for (let t = 0; t < size; t++) sum += src[index[base + t] + x] * kernel[t];
        out[y * res + x] = sum;
      }
    }
    return out;
  }

  function gradientMagnitude(src, res, sigma) {
    const g = gaussianKernel(sigma);
    const dg = derivativeKernel(sigma);
    const gx = convolveHorizontal(convolveVertical(src, res, g.kernel, g.radius),
      res, dg.kernel, dg.radius);
    const gy = convolveVertical(convolveHorizontal(src, res, g.kernel, g.radius),
      res, dg.kernel, dg.radius);
    const out = new Float32Array(src.length);
    for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(gx[i] * gx[i] + gy[i] * gy[i]);
    return out;
  }

  function normalizeField(field) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < field.length; i++) {
      if (field[i] < lo) lo = field[i];
      if (field[i] > hi) hi = field[i];
    }
    const span = hi - lo;
    if (!(span > 0) || !isFinite(span)) {
      for (let i = 0; i < field.length; i++) field[i] = 0;
      return { min: lo, max: hi };
    }
    for (let i = 0; i < field.length; i++) field[i] = (field[i] - lo) / span;
    return { min: lo, max: hi };
  }

  function buildAdjacency(nodeCount, edges) {
    const adj = new Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) adj[i] = [];
    for (let i = 0; i < edges.length; i++) {
      const a = edges[i][0];
      const b = edges[i][1];
      adj[a].push(b);
      adj[b].push(a);
    }
    return adj;
  }

  function MinHeap(compare) {
    this.items = [];
    this.compare = compare;
  }

  MinHeap.prototype.push = function (item) {
    const items = this.items;
    items.push(item);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.compare(items[i], items[parent]) >= 0) break;
      const t = items[i];
      items[i] = items[parent];
      items[parent] = t;
      i = parent;
    }
  };

  MinHeap.prototype.pop = function () {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      const n = items.length;
      while (true) {
        const l = i * 2 + 1;
        const r = l + 1;
        let best = i;
        if (l < n && this.compare(items[l], items[best]) < 0) best = l;
        if (r < n && this.compare(items[r], items[best]) < 0) best = r;
        if (best === i) break;
        const t = items[i];
        items[i] = items[best];
        items[best] = t;
        i = best;
      }
    }
    return top;
  };

  MinHeap.prototype.size = function () {
    return this.items.length;
  };

  function dijkstra(nodeCount, adj, seed, deltaFn) {
    const dist = new Float64Array(nodeCount);
    dist.fill(Infinity);
    const done = new Uint8Array(nodeCount);
    const parent = new Int32Array(nodeCount);
    parent.fill(-1);
    const heap = new MinHeap(function (a, b) {
      return a.d - b.d || a.i - b.i;
    });
    dist[seed] = 0;
    heap.push({ d: 0, i: seed });
    while (heap.size() > 0) {
      const entry = heap.pop();
      const node = entry.i;
      if (done[node]) continue;
      done[node] = 1;
      const neighbors = adj[node];
      for (let k = 0; k < neighbors.length; k++) {
        const next = neighbors[k];
        if (done[next]) continue;
        const nd = entry.d + deltaFn(node, next);
        if (nd < dist[next]) {
          dist[next] = nd;
          parent[next] = node;
          heap.push({ d: nd, i: next });
        }
      }
    }
    return { dist: dist, parent: parent };
  }

  function riverNetwork(nodes, adj, heights, land, inertia, baseWater, evaporation) {
    const nodeCount = nodes.length;
    const downstream = new Int32Array(nodeCount);
    downstream.fill(-1);
    const heap = new MinHeap(function (a, b) {
      return a.p - b.p || a.s - b.s || a.t - b.t || a.seq - b.seq;
    });
    let seq = 0;
    function unit(src, dst) {
      const dx = nodes[dst].x - nodes[src].x;
      const dy = nodes[dst].y - nodes[src].y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      return { x: dx / len, y: dy / len };
    }
    for (let i = 0; i < nodeCount; i++) {
      if (land[i]) continue;
      const neighbors = adj[i];
      for (let n = 0; n < neighbors.length; n++) {
        const j = neighbors[n];
        if (!land[j]) continue;
        const dir = unit(i, j);
        heap.push({ p: -1, s: i, t: j, dx: dir.x, dy: dir.y, seq: seq++ });
      }
    }
    while (heap.size() > 0) {
      const edge = heap.pop();
      const target = edge.t;
      if (downstream[target] !== -1) continue;
      downstream[target] = edge.s;
      const neighbors = adj[target];
      for (let n = 0; n < neighbors.length; n++) {
        const k = neighbors[n];
        if (heights[k] < heights[target] || downstream[k] !== -1 || !land[k]) continue;
        const dir = unit(target, k);
        const priority = -(edge.dx * dir.x + edge.dy * dir.y);
        const wx = (1 - inertia) * dir.x + inertia * edge.dx;
        const wy = (1 - inertia) * dir.y + inertia * edge.dy;
        heap.push({ p: priority, s: target, t: k, dx: wx, dy: wy, seq: seq++ });
      }
    }
    const upstream = new Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) upstream[i] = [];
    for (let i = 0; i < nodeCount; i++) {
      const j = downstream[i];
      if (j !== -1) upstream[j].push(i);
    }
    const volume = new Float64Array(nodeCount);
    const state = new Uint8Array(nodeCount);
    const order = [];
    for (let start = 0; start < nodeCount; start++) {
      if (state[start] !== 0) continue;
      const stack = [start];
      while (stack.length > 0) {
        const node = stack.pop();
        if (state[node] === 0) {
          state[node] = 1;
          stack.push(node);
          const children = upstream[node];
          for (let c = 0; c < children.length; c++) {
            if (state[children[c]] === 0) stack.push(children[c]);
          }
        } else if (state[node] === 1) {
          state[node] = 2;
          order.push(node);
        }
      }
    }
    for (let o = 0; o < order.length; o++) {
      const node = order[o];
      let total = baseWater;
      const children = upstream[node];
      for (let c = 0; c < children.length; c++) total += volume[children[c]];
      volume[node] = total * (1 - evaporation);
    }
    const mouths = [];
    const rivers = [];
    for (let i = 0; i < nodeCount; i++) {
      const j = downstream[i];
      if (j === -1) continue;
      rivers.push([i, j]);
      if (land[i] && !land[j]) mouths.push({ land: i, ocean: j });
    }
    return {
      downstream: downstream,
      upstream: upstream,
      volume: volume,
      rivers: rivers,
      mouths: mouths,
      order: order,
    };
  }

  function meanderSmoothstep(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
  }

  function meanderWindow(u) {
    return meanderSmoothstep(u / MEANDER_END_BLEND)
      * meanderSmoothstep((1 - u) / MEANDER_END_BLEND);
  }

  function meanderOffsetRatio(u) {
    return meanderWindow(u) * Math.sin(2 * Math.PI * u);
  }

  function meanderSinuosityOf(aOverL) {
    let px = 0;
    let py = 0;
    let length = 0;
    for (let i = 1; i <= MEANDER_SEGMENTS; i++) {
      const u = i / MEANDER_SEGMENTS;
      const x = u;
      const y = aOverL * meanderOffsetRatio(u);
      const dx = x - px;
      const dy = y - py;
      length += Math.sqrt(dx * dx + dy * dy);
      px = x;
      py = y;
    }
    return length;
  }

  function makeMeanderLut() {
    const sinuosity = new Float64Array(MEANDER_TABLE_STEPS + 1);
    const ratio = new Float64Array(MEANDER_TABLE_STEPS + 1);
    for (let i = 0; i <= MEANDER_TABLE_STEPS; i++) {
      ratio[i] = MEANDER_MAX_LATERAL * i / MEANDER_TABLE_STEPS;
      sinuosity[i] = meanderSinuosityOf(ratio[i]);
    }
    return { sinuosity: sinuosity, ratio: ratio };
  }

  const MEANDER_LUT = makeMeanderLut();

  function meanderAmplitudeRatio(target) {
    const s = MEANDER_LUT.sinuosity;
    const r = MEANDER_LUT.ratio;
    const last = s.length - 1;
    if (!(target > s[0])) return 0;
    if (target >= s[last]) return r[last];
    let lo = 0;
    let hi = last;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (s[mid] <= target) lo = mid;
      else hi = mid;
    }
    const span = s[hi] - s[lo];
    const t = span > 0 ? (target - s[lo]) / span : 0;
    return r[lo] + (r[hi] - r[lo]) * t;
  }

  function meanderTargetSinuosity(volume) {
    let f = (volume - MEANDER_VOLUME_LOW) / MEANDER_VOLUME_SPAN;
    if (f < 0) f = 0;
    else if (f > 1) f = 1;
    f = Math.sqrt(f);
    return MEANDER_MIN_SINUOSITY
      + (MEANDER_MAX_SINUOSITY - MEANDER_MIN_SINUOSITY) * f;
  }

  function meanderEdgeHash(seed, res, a, b) {
    let h = (seed >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (res >>> 0), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ ((a + 1) >>> 0), 0xc2b2ae35) >>> 0;
    h = Math.imul(h ^ ((b + 1) >>> 0), 0x27d4eb2f) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x2545f491) >>> 0;
    h ^= h >>> 13;
    return h >>> 0;
  }

  function computeRiverHierarchy(network, volume, perennialVolume) {
    const nodeCount = network.downstream.length;
    const edgeCount = network.rivers.length;
    const strahler = new Uint8Array(nodeCount);
    const topo = network.order;
    for (let i = 0; i < topo.length; i++) {
      const node = topo[i];
      const children = network.upstream[node];
      if (children.length === 0) {
        strahler[node] = 1;
        continue;
      }
      let max = 0;
      let count = 0;
      for (let c = 0; c < children.length; c++) {
        const value = strahler[children[c]];
        if (value > max) {
          max = value;
          count = 1;
        } else if (value === max) {
          count++;
        }
      }
      strahler[node] = count >= 2 ? max + 1 : max;
    }
    const outEdge = new Int32Array(nodeCount);
    outEdge.fill(-1);
    const riverOrder = new Uint8Array(edgeCount);
    const perennial = new Uint8Array(edgeCount);
    const display = new Uint8Array(edgeCount);
    const hist = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let orderMax = 0;
    for (let e = 0; e < edgeCount; e++) {
      const edge = network.rivers[e];
      const a = edge[0];
      const b = edge[1];
      if (outEdge[a] === -1) outEdge[a] = e;
      let order = strahler[a];
      if (order < 1) order = 1;
      riverOrder[e] = order;
      if (order > orderMax) orderMax = order;
      hist[Math.min(hist.length - 1, order)]++;
      const v = Math.max(volume[a] || 0, volume[b] || 0);
      const isPerennial = order >= RIVER_PERENNIAL_ORDER || v >= perennialVolume;
      perennial[e] = isPerennial ? 1 : 0;
      display[e] = isPerennial ? 1 : 0;
    }
    const topoEdges = new Int32Array(edgeCount);
    let topoWrite = 0;
    for (let i = 0; i < topo.length; i++) {
      const e = outEdge[topo[i]];
      if (e >= 0) topoEdges[topoWrite++] = e;
    }
    const visibleIn = new Uint16Array(nodeCount);
    for (let i = 0; i < topoWrite; i++) {
      const e = topoEdges[i];
      const edge = network.rivers[e];
      const a = edge[0];
      const b = edge[1];
      if (visibleIn[a] >= 2 && !display[e]) display[e] = 1;
      if (display[e]) {
        if (visibleIn[b] < 65535) visibleIn[b]++;
      }
    }
    let perennialCount = 0;
    let displayCount = 0;
    for (let e = 0; e < edgeCount; e++) {
      if (perennial[e]) perennialCount++;
      if (display[e]) displayCount++;
    }
    return {
      strahler: strahler,
      riverOrder: riverOrder,
      perennial: perennial,
      display: display,
      outEdge: outEdge,
      topoEdges: topoEdges,
      topoEdgeCount: topoWrite,
      orderHistogram: hist,
      orderMax: orderMax,
      perennialCount: perennialCount,
      displayCount: displayCount,
    };
  }

  function countVisibleSplits(rivers, display, nodeCount) {
    const visibleIn = new Uint16Array(nodeCount);
    const visibleOut = new Uint16Array(nodeCount);
    const hasOut = new Uint8Array(nodeCount);
    for (let e = 0; e < rivers.length; e++) {
      hasOut[rivers[e][0]] = 1;
      if (!display[e]) continue;
      const edge = rivers[e];
      if (visibleIn[edge[1]] < 65535) visibleIn[edge[1]]++;
      if (visibleOut[edge[0]] < 65535) visibleOut[edge[0]]++;
    }
    let splits = 0;
    for (let i = 0; i < nodeCount; i++) {
      if (visibleOut[i] > 1) splits++;
      else if (hasOut[i] && visibleIn[i] >= 2 && visibleOut[i] !== 1) splits++;
    }
    return splits;
  }

  function pointSegmentDistance(px, py, ax, ay, bx, by) {
    const vx = bx - ax;
    const vy = by - ay;
    const len = vx * vx + vy * vy;
    let t = len > 0 ? ((px - ax) * vx + (py - ay) * vy) / len : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const qx = ax + vx * t;
    const qy = ay + vy * t;
    return Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
  }

  function segmentOrientation(ax, ay, bx, by, cx, cy) {
    const value = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    return value > 0 ? 1 : (value < 0 ? -1 : 0);
  }

  function pointOnSegment(ax, ay, bx, by, px, py) {
    return px >= Math.min(ax, bx) && px <= Math.max(ax, bx)
      && py >= Math.min(ay, by) && py <= Math.max(ay, by);
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const o1 = segmentOrientation(ax, ay, bx, by, cx, cy);
    const o2 = segmentOrientation(ax, ay, bx, by, dx, dy);
    const o3 = segmentOrientation(cx, cy, dx, dy, ax, ay);
    const o4 = segmentOrientation(cx, cy, dx, dy, bx, by);
    if (o1 !== o2 && o3 !== o4) return true;
    if (o1 === 0 && pointOnSegment(ax, ay, bx, by, cx, cy)) return true;
    if (o2 === 0 && pointOnSegment(ax, ay, bx, by, dx, dy)) return true;
    if (o3 === 0 && pointOnSegment(cx, cy, dx, dy, ax, ay)) return true;
    if (o4 === 0 && pointOnSegment(cx, cy, dx, dy, bx, by)) return true;
    return false;
  }

  function segmentDistance(ax, ay, bx, by, cx, cy, dx, dy) {
    if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
    let best = pointSegmentDistance(ax, ay, cx, cy, dx, dy);
    let d = pointSegmentDistance(bx, by, cx, cy, dx, dy);
    if (d < best) best = d;
    d = pointSegmentDistance(cx, cy, ax, ay, bx, by);
    if (d < best) best = d;
    d = pointSegmentDistance(dx, dy, ax, ay, bx, by);
    if (d < best) best = d;
    return best;
  }

  function writeMeanderEdge(points, e, a, b, dx, dy, chord, amplitude, envelope) {
    const interior = MEANDER_SEGMENTS - 1;
    const write = e * interior;
    if (!(chord > 1e-9)) {
      for (let k = 0; k < interior; k++) {
        points[(write + k) * 2] = a.x;
        points[(write + k) * 2 + 1] = a.y;
      }
      return;
    }
    const nx = -dy / chord;
    const ny = dx / chord;
    const base = e * interior;
    for (let k = 1; k < MEANDER_SEGMENTS; k++) {
      const u = k / MEANDER_SEGMENTS;
      const factor = envelope ? envelope[base + k - 1] : 1;
      const off = amplitude * meanderOffsetRatio(u) * factor;
      points[(write + k - 1) * 2] = a.x + dx * u + nx * off;
      points[(write + k - 1) * 2 + 1] = a.y + dy * u + ny * off;
    }
  }

  function measureMeanderEdge(points, e, a, b, chord) {
    const interior = MEANDER_SEGMENTS - 1;
    const write = e * interior;
    let px = a.x;
    let py = a.y;
    let pdx = 0;
    let pdy = 0;
    let hasPrev = false;
    let length = 0;
    let maxTurn = 0;
    for (let k = 1; k <= MEANDER_SEGMENTS; k++) {
      let cx;
      let cy;
      if (k === MEANDER_SEGMENTS) {
        cx = b.x;
        cy = b.y;
      } else {
        cx = points[(write + k - 1) * 2];
        cy = points[(write + k - 1) * 2 + 1];
      }
      const sx = cx - px;
      const sy = cy - py;
      const seg = Math.sqrt(sx * sx + sy * sy);
      length += seg;
      if (hasPrev && seg > 1e-9) {
        const pseg = Math.sqrt(pdx * pdx + pdy * pdy);
        if (pseg > 1e-9) {
          let dot = (pdx * sx + pdy * sy) / (pseg * seg);
          if (dot > 1) dot = 1;
          else if (dot < -1) dot = -1;
          const turn = Math.acos(dot) * 180 / Math.PI;
          if (turn > maxTurn) maxTurn = turn;
        }
      }
      pdx = sx;
      pdy = sy;
      hasPrev = true;
      px = cx;
      py = cy;
    }
    return { length: length, maxTurn: maxTurn };
  }

  function buildRiverGeometry(nodes, rivers, volume, seed, res, mainThreshold, hierarchy) {
    const edgeCount = rivers.length;
    const interior = MEANDER_SEGMENTS - 1;
    const points = new Float32Array(edgeCount * interior * 2);
    const offsets = new Int32Array(edgeCount + 1);
    const baseAmplitude = new Float32Array(edgeCount);
    const amplitudeFactor = new Float32Array(edgeCount);
    const amplitude = new Float32Array(edgeCount);
    const envelope = new Float32Array(edgeCount * interior);
    envelope.fill(1);
    const chordLength = new Float64Array(edgeCount);
    const threshold = mainThreshold > 0 ? mainThreshold : 8;
    const order = hierarchy ? hierarchy.riverOrder : null;
    const perennial = hierarchy ? hierarchy.perennial : null;
    const display = hierarchy ? hierarchy.display : null;
    const clearance = RIVER_CLEARANCE_PX * res / RIVER_CLEARANCE_BASE_RES;
    const cell = Math.max(2, res / 128);
    for (let e = 0; e <= edgeCount; e++) offsets[e] = e * interior;
    for (let e = 0; e < edgeCount; e++) {
      amplitudeFactor[e] = 1;
      const edge = rivers[e];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const chord = Math.sqrt(dx * dx + dy * dy);
      chordLength[e] = chord;
      if (chord > 1e-9) {
        const v = Math.max(volume[edge[0]] || 0, volume[edge[1]] || 0);
        const target = meanderTargetSinuosity(v);
        const side = (meanderEdgeHash(seed, res, edge[0], edge[1]) & 1) ? 1 : -1;
        baseAmplitude[e] = meanderAmplitudeRatio(target) * chord * side;
      }
    }
    const buckets = new Map();
    function bucketKey(cx, cy) {
      return cx + ',' + cy;
    }
    function insertEdge(bucket, e) {
      const edge = rivers[e];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      const cx0 = Math.floor(x0 / cell);
      const cx1 = Math.floor(x1 / cell);
      const cy0 = Math.floor(y0 / cell);
      const cy1 = Math.floor(y1 / cell);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const key = bucketKey(cx, cy);
          let list = bucket.get(key);
          if (!list) {
            list = [];
            bucket.set(key, list);
          }
          list.push(e);
        }
      }
    }
    function edgesShareNode(e1, e2) {
      const x = rivers[e1];
      const y = rivers[e2];
      return x[0] === y[0] || x[0] === y[1] || x[1] === y[0] || x[1] === y[1];
    }
    function eachNearbyChord(e, reach, visit) {
      const edge = rivers[e];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      const x0 = Math.min(a.x, b.x) - reach;
      const x1 = Math.max(a.x, b.x) + reach;
      const y0 = Math.min(a.y, b.y) - reach;
      const y1 = Math.max(a.y, b.y) + reach;
      const cx0 = Math.floor(x0 / cell);
      const cx1 = Math.floor(x1 / cell);
      const cy0 = Math.floor(y0 / cell);
      const cy1 = Math.floor(y1 / cell);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const list = buckets.get(bucketKey(cx, cy));
          if (!list) continue;
          for (let n = 0; n < list.length; n++) {
            const j = list[n];
            if (j <= e || edgesShareNode(e, j)) continue;
            visit(j);
          }
        }
      }
    }
    for (let e = 0; e < edgeCount; e++) insertEdge(buckets, e);
    const capAmplitude = new Float32Array(edgeCount);
    for (let e = 0; e < edgeCount; e++) capAmplitude[e] = Math.abs(baseAmplitude[e]);
    for (let e = 0; e < edgeCount; e++) {
      const amp = Math.abs(baseAmplitude[e]);
      if (!(amp > 0)) continue;
      const reach = 2 * amp + clearance;
      const edge = rivers[e];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      eachNearbyChord(e, reach, function (j) {
        const other = rivers[j];
        const c = nodes[other[0]];
        const d = nodes[other[1]];
        const dist = segmentDistance(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
        if (dist < reach) {
          const cap = (dist - clearance) / 2;
          if (cap < capAmplitude[e]) capAmplitude[e] = cap;
          if (cap < capAmplitude[j]) capAmplitude[j] = cap;
        }
      });
    }
    let maxAmplitude = 0;
    for (let e = 0; e < edgeCount; e++) {
      const amp = Math.abs(baseAmplitude[e]);
      if (amp > 0) {
        const factor = capAmplitude[e] > 0 ? capAmplitude[e] / amp : 0;
        amplitudeFactor[e] = factor > 1 ? 1 : factor;
        amplitude[e] = baseAmplitude[e] * amplitudeFactor[e];
        if (Math.abs(amplitude[e]) > maxAmplitude) maxAmplitude = Math.abs(amplitude[e]);
      }
      writeMeanderEdge(points, e, nodes[rivers[e][0]], nodes[rivers[e][1]],
        nodes[rivers[e][1]].x - nodes[rivers[e][0]].x,
        nodes[rivers[e][1]].y - nodes[rivers[e][0]].y,
        chordLength[e], amplitude[e], envelope);
    }
    function rewriteEdge(e) {
      const edge = rivers[e];
      writeMeanderEdge(points, e, nodes[edge[0]], nodes[edge[1]],
        nodes[edge[1]].x - nodes[edge[0]].x,
        nodes[edge[1]].y - nodes[edge[0]].y,
        chordLength[e], amplitude[e], envelope);
    }
    function taperZone(e, pointStart, pointEnd, floor, towardStart) {
      const base = e * interior;
      let lo = pointStart;
      let hi = pointEnd;
      if (lo < 0) lo = 0;
      if (hi > interior - 1) hi = interior - 1;
      const count = hi - lo + 1;
      if (count <= 0 || !(floor < 1)) return false;
      let touched = false;
      for (let p = lo; p <= hi; p++) {
        const order = towardStart ? (hi - p) : (p - lo);
        const t = (order + 1) / count;
        const target = 1 - (1 - floor) * meanderSmoothstep(t);
        if (target < envelope[base + p] - 1e-9) {
          envelope[base + p] = target;
          touched = true;
        }
      }
      return touched;
    }
    const envScratch = new Float32Array(interior);
    function smoothEnvelope(e, passes) {
      const base = e * interior;
      for (let pass = 0; pass < passes; pass++) {
        for (let k = 0; k < interior; k++) {
          const left = k > 0 ? envelope[base + k - 1] : envelope[base + k];
          const right = k < interior - 1 ? envelope[base + k + 1] : envelope[base + k];
          envScratch[k] = (left + 2 * envelope[base + k] + right) * 0.25;
        }
        for (let k = 0; k < interior; k++) envelope[base + k] = envScratch[k];
      }
    }
    const inEdges = new Array(nodes.length);
    const outEdgeOf = new Int32Array(nodes.length);
    outEdgeOf.fill(-1);
    for (let e = 0; e < edgeCount; e++) {
      const a = rivers[e][0];
      const b = rivers[e][1];
      let list = inEdges[b];
      if (!list) {
        list = [];
        inEdges[b] = list;
      }
      list.push(e);
      outEdgeOf[a] = e;
    }
    const zoneStart = interior - CONFLUENCE_ZONE_SEGMENTS;
    let confluenceZones = 0;
    for (let n = 0; n < nodes.length; n++) {
      const list = inEdges[n];
      if (!list || list.length < 2) continue;
      const bn = nodes[n];
      const dirs = new Array(list.length);
      let mx = 0;
      let my = 0;
      for (let q = 0; q < list.length; q++) {
        const a = nodes[rivers[list[q]][0]];
        const dx = bn.x - a.x;
        const dy = bn.y - a.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (!(len > 1e-9)) continue;
        const ux = dx / len;
        const uy = dy / len;
        dirs[q] = [ux, uy];
        const w = Math.max(1e-6, volume[rivers[list[q]][0]] || 0);
        mx += ux * w;
        my += uy * w;
      }
      let nodeFloor = 1;
      const mlen = Math.sqrt(mx * mx + my * my);
      if (mlen > 1e-9) {
        mx /= mlen;
        my /= mlen;
      }
      for (let q = 0; q < list.length; q++) {
        const d = dirs[q];
        if (!d) continue;
        let align = 1;
        if (mlen > 1e-9) {
          align = d[0] * mx + d[1] * my;
          if (align > 1) align = 1;
          else if (align < -1) align = -1;
        }
        const deviation = Math.acos(align);
        const span = deviation / (Math.PI * 0.5);
        const floor = CONFLUENCE_FLOOR_MIN
          + (CONFLUENCE_FLOOR_MAX - CONFLUENCE_FLOOR_MIN)
          * (span > 1 ? 1 : span);
        const e = list[q];
        taperZone(e, zoneStart, interior - 1, floor, false);
        if (floor < nodeFloor) nodeFloor = floor;
      }
      const oe = outEdgeOf[n];
      if (oe >= 0) {
        taperZone(oe, 0, CONFLUENCE_ZONE_SEGMENTS - 1, nodeFloor, true);
      }
      confluenceZones += list.length + (oe >= 0 ? 1 : 0);
    }
    for (let e = 0; e < edgeCount; e++) {
      smoothEnvelope(e, 1);
      let minEnv = 1;
      const base = e * interior;
      for (let k = 0; k < interior; k++) {
        if (envelope[base + k] < minEnv) minEnv = envelope[base + k];
      }
      if (minEnv < amplitudeFactor[e]) amplitudeFactor[e] = minEnv;
      rewriteEdge(e);
    }
    function polylinePair(e, j, segmentFlags) {
      const ea = rivers[e];
      const eb = rivers[j];
      const a0 = nodes[ea[0]];
      const b0 = nodes[ea[1]];
      const a1 = nodes[eb[0]];
      const b1 = nodes[eb[1]];
      let minDist = Infinity;
      let crossing = 0;
      const eps = 1e-9;
      for (let k = 0; k < MEANDER_SEGMENTS; k++) {
        let ax;
        let ay;
        let bx;
        let by;
        if (k === 0) {
          ax = a0.x;
          ay = a0.y;
        } else {
          const p = e * interior + k - 1;
          ax = points[p * 2];
          ay = points[p * 2 + 1];
        }
        if (k === MEANDER_SEGMENTS - 1) {
          bx = b0.x;
          by = b0.y;
        } else {
          const p = e * interior + k;
          bx = points[p * 2];
          by = points[p * 2 + 1];
        }
        for (let l = 0; l < MEANDER_SEGMENTS; l++) {
          let cx;
          let cy;
          let dx;
          let dy;
          if (l === 0) {
            cx = a1.x;
            cy = a1.y;
          } else {
            const p = j * interior + l - 1;
            cx = points[p * 2];
            cy = points[p * 2 + 1];
          }
          if (l === MEANDER_SEGMENTS - 1) {
            dx = b1.x;
            dy = b1.y;
          } else {
            const p = j * interior + l;
            dx = points[p * 2];
            dy = points[p * 2 + 1];
          }
          const dist = segmentDistance(ax, ay, bx, by, cx, cy, dx, dy);
          if (dist < minDist) minDist = dist;
          if (dist <= 1e-9) crossing = 1;
          if (segmentFlags && dist <= clearance - eps) {
            let pa = k - 1;
            if (pa < 0) pa = 0;
            else if (pa > interior - 1) pa = interior - 1;
            let pb = k;
            if (pb > interior - 1) pb = interior - 1;
            segmentFlags[e * interior + pa] = 1;
            segmentFlags[e * interior + pb] = 1;
            let qa = l - 1;
            if (qa < 0) qa = 0;
            else if (qa > interior - 1) qa = interior - 1;
            let qb = l;
            if (qb > interior - 1) qb = interior - 1;
            segmentFlags[j * interior + qa] = 1;
            segmentFlags[j * interior + qb] = 1;
          }
        }
      }
      return { minDist: minDist, crossing: crossing };
    }
    function evaluateConflicts() {
      let crossings = 0;
      let minClearance = clearance;
      let measured = 0;
      let candidates = 0;
      const offenders = new Uint8Array(edgeCount);
      const segmentFlags = new Uint8Array(edgeCount * interior);
      const eps = 1e-9;
      for (let e = 0; e < edgeCount; e++) {
        const amp = Math.abs(amplitude[e]);
        const reach = amp + maxAmplitude + clearance;
        if (!(reach > 0)) continue;
        eachNearbyChord(e, reach, function (j) {
          const d = segmentDistance(
            nodes[rivers[e][0]].x, nodes[rivers[e][0]].y,
            nodes[rivers[e][1]].x, nodes[rivers[e][1]].y,
            nodes[rivers[j][0]].x, nodes[rivers[j][0]].y,
            nodes[rivers[j][1]].x, nodes[rivers[j][1]].y);
          if (d >= amp + Math.abs(amplitude[j]) + clearance + eps) return;
          candidates++;
          const pair = polylinePair(e, j, segmentFlags);
          measured++;
          if (pair.minDist < minClearance) minClearance = pair.minDist;
          if (pair.crossing || pair.minDist < clearance - eps) {
            crossings += pair.crossing;
            offenders[e] = 1;
            offenders[j] = 1;
          }
        });
      }
      return {
        crossings: crossings,
        minClearance: measured > 0 ? minClearance : clearance,
        offenders: offenders,
        segmentFlags: segmentFlags,
        candidates: candidates,
        measured: measured,
      };
    }
    let conflict = evaluateConflicts();
    let conflictIterations = 0;
    while ((conflict.crossings > 0 || conflict.minClearance < clearance - 1e-9)
      && conflictIterations < RIVER_CONFLICT_ITERATIONS) {
      let changed = 0;
      const floorNow = conflictIterations >= 2 ? 0 : CONFLUENCE_CONFLICT_FLOOR;
      for (let e = 0; e < edgeCount; e++) {
        if (!conflict.offenders[e]) continue;
        const base = e * interior;
        let touched = false;
        for (let k = 0; k < interior; k++) {
          if (!conflict.segmentFlags[base + k]) continue;
          const cur = envelope[base + k];
          const next = cur > floorNow ? Math.max(floorNow, cur * CONFLUENCE_CONFLICT_FACTOR) : 0;
          if (next < cur - 1e-9) {
            envelope[base + k] = next;
            if (next < amplitudeFactor[e]) amplitudeFactor[e] = next;
            touched = true;
          }
        }
        if (touched) {
          smoothEnvelope(e, 2);
          rewriteEdge(e);
          changed++;
        }
      }
      conflictIterations++;
      if (changed === 0) break;
      maxAmplitude = 0;
      for (let e = 0; e < edgeCount; e++) {
        if (Math.abs(amplitude[e]) > maxAmplitude) maxAmplitude = Math.abs(amplitude[e]);
      }
      conflict = evaluateConflicts();
    }
    function polylinePoint(e, j) {
      if (j === 0) {
        const a = nodes[rivers[e][0]];
        return [a.x, a.y];
      }
      if (j === MEANDER_SEGMENTS) {
        const b = nodes[rivers[e][1]];
        return [b.x, b.y];
      }
      const p = e * interior + j - 1;
      return [points[p * 2], points[p * 2 + 1]];
    }
    function approachSinuosity(e, loPx, hiPx) {
      const n = MEANDER_SEGMENTS;
      const xs = new Float64Array(n + 1);
      const ys = new Float64Array(n + 1);
      const cum = new Float64Array(n + 1);
      for (let j = 0; j <= n; j++) {
        const p = polylinePoint(e, j);
        xs[j] = p[0];
        ys[j] = p[1];
      }
      cum[n] = 0;
      for (let j = n - 1; j >= 0; j--) {
        const dx = xs[j] - xs[j + 1];
        const dy = ys[j] - ys[j + 1];
        cum[j] = cum[j + 1] + Math.sqrt(dx * dx + dy * dy);
      }
      const total = cum[0];
      if (!(total > 1e-9)) return 1;
      let dHi = hiPx < total ? hiPx : total;
      let dLo = loPx < dHi ? loPx : dHi;
      if (dHi - dLo < 1e-9) {
        dLo = 0;
        dHi = total;
      }
      function at(d) {
        let j = 0;
        while (j < n && cum[j + 1] > d) j++;
        const span = cum[j] - cum[j + 1];
        const t = span > 1e-12 ? (d - cum[j + 1]) / span : 0;
        return [xs[j + 1] + (xs[j] - xs[j + 1]) * t,
          ys[j + 1] + (ys[j] - ys[j + 1]) * t];
      }
      const far = at(dHi);
      const near = at(dLo);
      let length = 0;
      let px = far[0];
      let py = far[1];
      for (let j = 1; j < n; j++) {
        if (cum[j] >= dHi - 1e-12 || cum[j] <= dLo + 1e-12) continue;
        length += Math.sqrt((xs[j] - px) * (xs[j] - px)
          + (ys[j] - py) * (ys[j] - py));
        px = xs[j];
        py = ys[j];
      }
      length += Math.sqrt((near[0] - px) * (near[0] - px)
        + (near[1] - py) * (near[1] - py));
      const chord = Math.sqrt((far[0] - near[0]) * (far[0] - near[0])
        + (far[1] - near[1]) * (far[1] - near[1]));
      return chord > 1e-9 ? length / chord : 1;
    }
    const worldMpp = TERRAIN_WORLD_METERS / res;
    const approachVals = [];
    const nearVals = [];
    let zoneStraight = 0;
    for (let n = 0; n < nodes.length; n++) {
      const list = inEdges[n];
      if (!list || list.length < 2) continue;
      for (let q = 0; q < list.length; q++) {
        const e = list[q];
        const s = approachSinuosity(e, 20 / worldMpp, 100 / worldMpp);
        approachVals.push(s);
        if (s < 1.0) zoneStraight++;
        nearVals.push(approachSinuosity(e, 0, 80 / worldMpp));
      }
    }
    function summarize(values) {
      if (values.length === 0) {
        return { mean: 1, median: 1, min: 1, below: 0 };
      }
      let sum = 0;
      let min = Infinity;
      let below = 0;
      for (let i = 0; i < values.length; i++) {
        const v = values[i];
        sum += v;
        if (v < min) min = v;
        if (v < 1.08) below++;
      }
      const sorted = values.slice().sort(function (a, b) { return a - b; });
      const mid = sorted.length >> 1;
      const median = sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) * 0.5 : sorted[mid];
      return { mean: sum / values.length, median: median, min: min, below: below };
    }
    const approachStats = summarize(approachVals);
    const nearStats = summarize(nearVals);
    let sinuositySum = 0;
    let sinuosityMin = Infinity;
    let sinuosityMax = 0;
    let naturalSum = 0;
    let naturalCount = 0;
    let naturalMin = Infinity;
    let naturalMax = 0;
    let constrainedSum = 0;
    let constrainedCount = 0;
    let constrainedMin = Infinity;
    let mainSum = 0;
    let mainCount = 0;
    let brookSum = 0;
    let brookCount = 0;
    let maxTurnDeg = 0;
    let totalLength = 0;
    const lengths = new Float32Array(edgeCount);
    for (let e = 0; e < edgeCount; e++) {
      const edge = rivers[e];
      const a = nodes[edge[0]];
      const b = nodes[edge[1]];
      const chord = chordLength[e];
      const measuredEdge = measureMeanderEdge(points, e, a, b, chord);
      const length = measuredEdge.length;
      lengths[e] = length;
      if (measuredEdge.maxTurn > maxTurnDeg) maxTurnDeg = measuredEdge.maxTurn;
      const sinuosity = chord > 1e-9 ? length / chord : 1;
      sinuositySum += sinuosity;
      if (sinuosity < sinuosityMin) sinuosityMin = sinuosity;
      if (sinuosity > sinuosityMax) sinuosityMax = sinuosity;
      totalLength += length;
      if (amplitudeFactor[e] > 0.999) {
        naturalSum += sinuosity;
        naturalCount++;
        if (sinuosity < naturalMin) naturalMin = sinuosity;
        if (sinuosity > naturalMax) naturalMax = sinuosity;
      } else {
        constrainedSum += sinuosity;
        constrainedCount++;
        if (sinuosity < constrainedMin) constrainedMin = sinuosity;
      }
      const v = Math.max(volume[edge[0]] || 0, volume[edge[1]] || 0);
      if (v >= threshold) {
        mainSum += sinuosity;
        mainCount++;
      } else if (v < threshold * 0.4) {
        brookSum += sinuosity;
        brookCount++;
      }
    }
    let geometryHash = 0x811c9dc5 >>> 0;
    for (let i = 0; i < edgeCount * interior * 2; i++) {
      geometryHash ^= (Math.round(points[i] * 1000) >>> 0);
      geometryHash = Math.imul(geometryHash, 0x01000193) >>> 0;
    }
    let visibleLength = 0;
    let perennialLength = 0;
    let order1Visible = 0;
    for (let e = 0; e < edgeCount; e++) {
      if (display && display[e]) {
        visibleLength += lengths[e];
        if (order && order[e] === 1) order1Visible++;
      }
      if (perennial && perennial[e]) perennialLength += lengths[e];
    }
    return {
      points: points,
      offsets: offsets,
      segments: MEANDER_SEGMENTS,
      geometryHash: geometryHash.toString(16).padStart(8, '0'),
      sinuosityMean: edgeCount > 0 ? sinuositySum / edgeCount : 1,
      sinuosityMin: edgeCount > 0 ? sinuosityMin : 1,
      sinuosityMax: edgeCount > 0 ? sinuosityMax : 1,
      sinuosityNaturalMin: naturalCount > 0 ? naturalMin : 1,
      sinuosityNaturalMax: naturalCount > 0 ? naturalMax : 1,
      sinuosityNaturalMean: naturalCount > 0 ? naturalSum / naturalCount : 1,
      sinuosityConstrainedMin: constrainedCount > 0 ? constrainedMin : 1,
      sinuosityConstrainedMean: constrainedCount > 0 ? constrainedSum / constrainedCount : 1,
      sinuosityConstrainedCount: constrainedCount,
      sinuosityMainMean: mainCount > 0 ? mainSum / mainCount : 1,
      sinuosityBrookMean: brookCount > 0 ? brookSum / brookCount : 1,
      sinuosityMainCount: mainCount,
      sinuosityBrookCount: brookCount,
      maxTurnDeg: maxTurnDeg,
      totalLength: totalLength,
      visibleLength: visibleLength,
      perennialLength: perennialLength,
      order1Visible: order1Visible,
      lengths: lengths,
      amplitude: amplitude,
      amplitudeFactor: amplitudeFactor,
      envelope: envelope,
      confluenceZones: confluenceZones,
      confluenceApproachCount: approachVals.length,
      confluenceApproachMean: approachStats.mean,
      confluenceApproachMedian: approachStats.median,
      confluenceApproachMin: approachStats.min,
      confluenceApproachBelow108: approachStats.below,
      confluenceNearMean: nearStats.mean,
      confluenceNearMedian: nearStats.median,
      confluenceNearBelow108: nearStats.below,
      confluenceStraightCount: zoneStraight,
      clearance: clearance,
      crossings: conflict.crossings,
      minClearance: conflict.minClearance,
      conflictCandidates: conflict.candidates,
      conflictIterations: conflictIterations,
      edgeCount: edgeCount,
    };
  }

  function finalHeights(nodeCount, adj, seed, deltas, volume, upstream) {
    const deltaFn = function (src, dst) {
      const children = upstream[src];
      let isUpstream = false;
      for (let c = 0; c < children.length; c++) {
        if (children[c] === dst) {
          isUpstream = true;
          break;
        }
      }
      const v = isUpstream ? volume[dst] : 0;
      const downcut = 1 / (1 + Math.pow(v, RIVER_DOWNCUTTING));
      const value = deltas[dst] * downcut;
      return value < MAX_DELTA ? value : MAX_DELTA;
    };
    return dijkstra(nodeCount, adj, seed, deltaFn);
  }

  function renderTriangles(nodes, triangles, values, res) {
    const grid = new Float32Array(res * res);
    const eps = -1e-6;
    for (let t = 0; t < triangles.length; t++) {
      const tri = triangles[t];
      const ia = tri[0];
      const ib = tri[1];
      const ic = tri[2];
      const ax = nodes[ia].x;
      const ay = nodes[ia].y;
      const bx = nodes[ib].x;
      const by = nodes[ib].y;
      const cx = nodes[ic].x;
      const cy = nodes[ic].y;
      const denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(denom) < 1e-12) continue;
      const va = values[ia];
      const vb = values[ib];
      const vc = values[ic];
      let x0 = Math.floor(Math.min(ax, bx, cx));
      let x1 = Math.ceil(Math.max(ax, bx, cx));
      let y0 = Math.floor(Math.min(ay, by, cy));
      let y1 = Math.ceil(Math.max(ay, by, cy));
      if (x0 < 0) x0 = 0;
      if (y0 < 0) y0 = 0;
      if (x1 > res - 1) x1 = res - 1;
      if (y1 > res - 1) y1 = res - 1;
      for (let py = y0; py <= y1; py++) {
        const row = py * res;
        for (let px = x0; px <= x1; px++) {
          const w1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / denom;
          if (w1 < eps) continue;
          const w2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / denom;
          if (w2 < eps) continue;
          const w3 = 1 - w1 - w2;
          if (w3 < eps) continue;
          grid[row + px] = w1 * va + w2 * vb + w3 * vc;
        }
      }
    }
    return grid;
  }

  function normalizeLandscape(input) {
    const src = input || {};
    const out = {};
    for (let k = 0; k < LANDSCAPE_KEYS.length; k++) {
      const key = LANDSCAPE_KEYS[k];
      let value = src[key];
      if (value === undefined || value === null || value === '') {
        value = LANDSCAPE_DEFAULTS[key];
      }
      value = Number(value);
      if (!isFinite(value)) value = LANDSCAPE_DEFAULTS[key];
      const range = LANDSCAPE_RANGES[key];
      if (value < range[0]) value = range[0];
      if (value > range[1]) value = range[1];
      out[key] = value;
    }
    out.iterations = Math.round(out.iterations);
    out.damCount = Math.round(out.damCount);
    return out;
  }

  function landscapeKey(input) {
    const opts = normalizeLandscape(input);
    const parts = [];
    for (let k = 0; k < LANDSCAPE_KEYS.length; k++) {
      const key = LANDSCAPE_KEYS[k];
      parts.push(key + '=' + opts[key].toFixed(6));
    }
    return parts.join(';');
  }

  function mountainThresholdFor(landscape) {
    const t = 0.55 - 0.30 * landscape.mountainShare;
    if (t < 0.20) return 0.20;
    if (t > 0.60) return 0.60;
    return t;
  }

  function effectiveSlopeScale(landscape, res) {
    return landscape.slopeScale * res / 1024;
  }

  function effectiveLakeMinArea(landscape, res) {
    if (!(landscape.lakeMinArea > 0)) return 0;
    return landscape.lakeMinArea * res * res / (1024 * 1024);
  }

  function spanOf(values, land) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < values.length; i++) {
      if (land[i]) {
        const v = values[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    const span = hi - lo;
    return span > 0 && isFinite(span) ? span : 1;
  }

  function nodeDistance(nodes, a, b) {
    const dx = nodes[b].x - nodes[a].x;
    const dy = nodes[b].y - nodes[a].y;
    return Math.sqrt(dx * dx + dy * dy) || 1;
  }

  function selectDams(nodes, adj, land, downstream, initialRaw, h, volume, span, radius, landscape) {
    if (landscape.damCount <= 0) return new Int32Array(0);
    const candidates = [];
    const threshold = Math.max(1, landscape.accMin / landscape.volumeScale);
    for (let i = 0; i < nodes.length; i++) {
      if (!land[i]) continue;
      const j = downstream[i];
      if (j === -1 || !land[j]) continue;
      if (volume[i] < threshold) continue;
      let ups = 0;
      let maxUp = -Infinity;
      const neighbors = adj[i];
      for (let k = 0; k < neighbors.length; k++) {
        const nb = neighbors[k];
        if (land[nb] && downstream[nb] === i) {
          ups++;
          if (h[nb] > maxUp) maxUp = h[nb];
        }
      }
      if (ups === 0 || !isFinite(maxUp)) continue;
      const dist = nodeDistance(nodes, i, j);
      const dN = dist / radius || 1;
      const slope = Math.max(0, (h[i] - h[j]) / (span * dN));
      const score = volume[i] * (1 + 0.5 * ups) / (1 + 100 * slope);
      candidates.push({ i: i, score: score, maxUp: maxUp });
    }
    candidates.sort(function (a, b) {
      return b.score - a.score || a.i - b.i;
    });
    const chosen = [];
    const spacing = 48 * radius / 2;
    const spacing2 = spacing * spacing;
    for (let c = 0; c < candidates.length; c++) {
      if (chosen.length >= landscape.damCount) break;
      const cand = candidates[c];
      let ok = true;
      for (let s = 0; s < chosen.length; s++) {
        const dx = nodes[cand.i].x - nodes[chosen[s]].x;
        const dy = nodes[cand.i].y - nodes[chosen[s]].y;
        if (dx * dx + dy * dy < spacing2) {
          ok = false;
          break;
        }
      }
      if (ok) chosen.push(cand.i);
    }
    const out = new Int32Array(chosen.length);
    for (let c = 0; c < chosen.length; c++) {
      const i = chosen[c];
      const cand = candidates.find(function (item) { return item.i === i; });
      let target = cand.maxUp + landscape.damHeight * span;
      if (target > initialRaw[i]) target = initialRaw[i];
      if (target > h[i]) h[i] = target;
      out[c] = i;
    }
    return out;
  }

  function* erodeLandscapeGen(nodes, adj, land, baseRaw, initialRaw, rivers, radius, landscape) {
    const nodeCount = nodes.length;
    const downstream = rivers.downstream;
    const order = rivers.order;
    const volume = rivers.volume;
    const h = Float64Array.from(baseRaw);
    const span = spanOf(baseRaw, land);
    const capDepth = landscape.maxValleyDepth * span;
    const floor = new Float64Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      if (!land[i]) continue;
      const f = baseRaw[i] - capDepth;
      floor[i] = f > 0 ? f : 0;
    }
    const sediment = new Float64Array(nodeCount);
    const slope = new Float64Array(nodeCount);
    let maxWeight = 0;
    for (let i = 0; i < nodeCount; i++) {
      if (!land[i]) continue;
      let weightSum = 0;
      const neighbors = adj[i];
      for (let k = 0; k < neighbors.length; k++) {
        const nb = neighbors[k];
        if (!land[nb]) continue;
        const dN = nodeDistance(nodes, i, nb) / radius || 1;
        weightSum += 1 / (dN * dN);
      }
      if (weightSum > maxWeight) maxWeight = weightSum;
    }
    const diffCoef = maxWeight > 0
      ? Math.min(landscape.kDiff * landscape.dt, 0.45 / maxWeight)
      : 0;
    const next = new Float64Array(nodeCount);
    for (let iter = 0; iter < landscape.iterations; iter++) {
      for (let i = 0; i < nodeCount; i++) {
        slope[i] = 0;
        sediment[i] = 0;
        if (!land[i]) continue;
        const j = downstream[i];
        if (j === -1) continue;
        const dN = nodeDistance(nodes, i, j) / radius || 1;
        let s = (h[i] - h[j]) / (span * dN);
        if (!(s > 0)) s = 0;
        slope[i] = s;
        const acc = volume[i] * landscape.volumeScale;
        if (acc < landscape.accMin) continue;
        const aeff = Math.pow(acc / landscape.accMin, landscape.m);
        let e = landscape.kSp * landscape.dt * aeff * Math.pow(s, landscape.n) * span;
        if (!(e > 0)) continue;
        const maxCut = h[i] - floor[i];
        if (!(maxCut > 0)) continue;
        if (e > maxCut) e = maxCut;
        h[i] -= e;
        sediment[i] = e;
      }
      for (let o = 0; o < order.length; o++) {
        const i = order[o];
        if (i < 0 || i >= nodeCount || !land[i]) continue;
        const j = downstream[i];
        if (j === -1) {
          sediment[i] = 0;
          continue;
        }
        const acc = Math.max(volume[i] * landscape.volumeScale, 1);
        const aeff = Math.pow(acc / landscape.accMin, landscape.m);
        const capacity = landscape.kCap * landscape.dt * aeff
          * Math.pow(slope[i], landscape.n) * span;
        const supply = sediment[i];
        if (supply > capacity) {
          let deposit = supply - capacity;
          const headroom = initialRaw[i] - h[i];
          if (deposit > headroom) deposit = headroom > 0 ? headroom : 0;
          h[i] += deposit;
          sediment[i] = supply - deposit;
        }
        if (land[j]) sediment[j] += sediment[i];
        sediment[i] = 0;
      }
      if (diffCoef > 0) {
        next.set(h);
        for (let i = 0; i < nodeCount; i++) {
          if (!land[i]) continue;
          let laplacian = 0;
          const neighbors = adj[i];
          for (let k = 0; k < neighbors.length; k++) {
            const nb = neighbors[k];
            if (!land[nb]) continue;
            const dN = nodeDistance(nodes, i, nb) / radius || 1;
            laplacian += (h[nb] - h[i]) / (dN * dN);
          }
          let value = h[i] + diffCoef * laplacian;
          if (value < floor[i]) value = floor[i];
          if (value > initialRaw[i]) value = initialRaw[i];
          if (!isFinite(value)) value = floor[i];
          next[i] = value;
        }
        h.set(next);
      }
      for (let i = 0; i < nodeCount; i++) {
        if (!land[i]) continue;
        if (h[i] < floor[i]) h[i] = floor[i];
        if (h[i] > initialRaw[i]) h[i] = initialRaw[i];
        if (!isFinite(h[i])) h[i] = floor[i];
      }
      yield { phase: 'erosion', step: 'iter', iteration: iter + 1, progress: (iter + 1) / landscape.iterations };
    }
    const dams = selectDams(nodes, adj, land, downstream, initialRaw, h, volume, span, radius, landscape);
    const damFlag = new Uint8Array(nodeCount);
    for (let d = 0; d < dams.length; d++) damFlag[dams[d]] = 1;
    for (let i = 0; i < nodeCount; i++) {
      if (!land[i]) continue;
      if (h[i] < 0) h[i] = 0;
      if (h[i] > initialRaw[i]) h[i] = initialRaw[i];
    }
    const riseLimit = MAX_DELTA * 0.90;
    for (let o = order.length - 1; o >= 0; o--) {
      const i = order[o];
      if (i < 0 || i >= nodeCount || !land[i]) continue;
      const j = downstream[i];
      if (j === -1 || !land[j]) continue;
      if (h[j] - h[i] > riseLimit) h[i] = h[j] - riseLimit;
    }
    const monoThreshold = 0.002 * span;
    for (let o = order.length - 1; o >= 0; o--) {
      const i = order[o];
      if (i < 0 || i >= nodeCount || !land[i]) continue;
      const j = downstream[i];
      if (j === -1 || !land[j] || damFlag[j]) continue;
      const rise = h[j] - h[i];
      if (rise > 0 && rise <= monoThreshold) h[i] = h[j];
    }
    for (let i = 0; i < nodeCount; i++) {
      if (!land[i]) continue;
      if (h[i] < 0) h[i] = 0;
      if (h[i] > initialRaw[i]) h[i] = initialRaw[i];
    }
    let maxDepth = 0;
    for (let i = 0; i < nodeCount; i++) {
      if (!land[i]) continue;
      const depth = baseRaw[i] - h[i];
      if (depth > maxDepth) maxDepth = depth;
    }
    return {
      raw: h,
      span: span,
      maxDepth: maxDepth,
      dams: dams,
      damFlag: damFlag,
    };
  }

  function IndexHeap(capacity, keys) {
    this.items = new Int32Array(capacity);
    this.size = 0;
    this.keys = keys;
  }

  IndexHeap.prototype.less = function (a, b) {
    const ka = this.keys[a];
    const kb = this.keys[b];
    return ka < kb || (ka === kb && a < b);
  };

  IndexHeap.prototype.push = function (item) {
    const items = this.items;
    const keys = this.keys;
    let i = this.size++;
    items[i] = item;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const a = items[i];
      const b = items[parent];
      const ka = keys[a];
      const kb = keys[b];
      if (ka > kb || (ka === kb && a >= b)) break;
      items[i] = b;
      items[parent] = a;
      i = parent;
    }
  };

  IndexHeap.prototype.pop = function () {
    const items = this.items;
    const keys = this.keys;
    const top = items[0];
    const last = items[--this.size];
    if (this.size > 0) {
      items[0] = last;
      let i = 0;
      while (true) {
        const l = i * 2 + 1;
        const r = l + 1;
        let best = i;
        if (l < this.size) {
          const a = items[l];
          const b = items[best];
          const ka = keys[a];
          const kb = keys[b];
          if (ka < kb || (ka === kb && a < b)) best = l;
        }
        if (r < this.size) {
          const a = items[r];
          const b = items[best];
          const ka = keys[a];
          const kb = keys[b];
          if (ka < kb || (ka === kb && a < b)) best = r;
        }
        if (best === i) break;
        const t = items[i];
        items[i] = items[best];
        items[best] = t;
        i = best;
      }
    }
    return top;
  };

  function* detectLakesGen(height, mask, res, landscape) {
    const total = res * res;
    const minArea = effectiveLakeMinArea(landscape, res);
    const empty = {
      lakeMask: new Uint8Array(total),
      lakeGrid: new Int32Array(total).fill(-1),
      lakeLevels: new Float32Array(0),
      lakeSpills: new Float32Array(0),
      lakeAreas: new Int32Array(0),
      lakes: [],
    };
    if (!(minArea > 0) || !(landscape.lakeMinDepth >= 0)) return empty;
    const filled = new Float64Array(total);
    filled.fill(INF);
    const seen = new Uint8Array(total);
    const heap = new IndexHeap(total, filled);
    for (let i = 0; i < total; i++) {
      if (!mask[i]) {
        seen[i] = 1;
        filled[i] = height[i];
        continue;
      }
      const x = i % res;
      const border = x === 0 || i < res || i >= total - res || x === res - 1;
      const nearWater = (x > 0 && !mask[i - 1]) || (x + 1 < res && !mask[i + 1])
        || (i >= res && !mask[i - res]) || (i + res < total && !mask[i + res]);
      if (border || nearWater) {
        seen[i] = 1;
        filled[i] = height[i];
        heap.push(i);
      }
    }
    let processed = 0;
    while (heap.size > 0) {
      const i = heap.pop();
      const x = i % res;
      const level = filled[i];
      const visit = function (j) {
        if (seen[j] || !mask[j]) return;
        seen[j] = 1;
        filled[j] = height[j] > level ? height[j] : level;
        heap.push(j);
      };
      if (x > 0) visit(i - 1);
      if (x + 1 < res) visit(i + 1);
      if (i >= res) visit(i - res);
      if (i + res < total) visit(i + res);
      processed++;
      if ((processed & 65535) === 0) {
        yield { phase: 'lakes', step: 'flood', progress: processed / total };
      }
    }
    for (let i = 0; i < total; i++) {
      if (!mask[i] || seen[i]) continue;
      seen[i] = 1;
      filled[i] = height[i];
      heap.push(i);
      while (heap.size > 0) {
        const j = heap.pop();
        const x = j % res;
        const level = filled[j];
        const visit = function (k) {
          if (seen[k] || !mask[k]) return;
          seen[k] = 1;
          filled[k] = height[k] > level ? height[k] : level;
          heap.push(k);
        };
        if (x > 0) visit(j - 1);
        if (x + 1 < res) visit(j + 1);
        if (j >= res) visit(j - res);
        if (j + res < total) visit(j + res);
      }
    }
    const water = new Uint8Array(total);
    let wetCount = 0;
    for (let i = 0; i < total; i++) {
      if (!mask[i]) continue;
      const depth = filled[i] - height[i];
      if (depth > landscape.lakeMinDepth) {
        water[i] = 1;
        wetCount++;
      }
    }
    if (wetCount === 0) return empty;
    const comp = new Int32Array(total).fill(-1);
    const queue = new Int32Array(total);
    const areas = [];
    const levels = [];
    const spills = [];
    const depths = [];
    for (let start = 0; start < total; start++) {
      if (!water[start] || comp[start] !== -1) continue;
      const id = areas.length;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      comp[start] = id;
      let area = 0;
      let level = -Infinity;
      let maxDepth = 0;
      while (head < tail) {
        const i = queue[head++];
        area++;
        if (filled[i] > level) level = filled[i];
        const depth = filled[i] - height[i];
        if (depth > maxDepth) maxDepth = depth;
        const x = i % res;
        if (x > 0 && water[i - 1] && comp[i - 1] === -1) {
          comp[i - 1] = id;
          queue[tail++] = i - 1;
        }
        if (x + 1 < res && water[i + 1] && comp[i + 1] === -1) {
          comp[i + 1] = id;
          queue[tail++] = i + 1;
        }
        if (i >= res && water[i - res] && comp[i - res] === -1) {
          comp[i - res] = id;
          queue[tail++] = i - res;
        }
        if (i + res < total && water[i + res] && comp[i + res] === -1) {
          comp[i + res] = id;
          queue[tail++] = i + res;
        }
      }
      let rim = INF;
      for (let q = 0; q < tail; q++) {
        const i = queue[q];
        const x = i % res;
        if (x > 0 && !water[i - 1] && height[i - 1] < rim) rim = height[i - 1];
        if (x + 1 < res && !water[i + 1] && height[i + 1] < rim) rim = height[i + 1];
        if (i >= res && !water[i - res] && height[i - res] < rim) rim = height[i - res];
        if (i + res < total && !water[i + res] && height[i + res] < rim) rim = height[i + res];
      }
      if (!isFinite(rim)) rim = level;
      areas.push(area);
      levels.push(level);
      spills.push(rim);
      depths.push(maxDepth);
    }
    const keepFlag = new Uint8Array(areas.length);
    const newIds = new Int32Array(areas.length).fill(-1);
    const keptLevels = [];
    const keptSpills = [];
    const keptAreas = [];
    const lakes = [];
    for (let id = 0; id < areas.length; id++) {
      if (areas[id] < minArea) continue;
      if (depths[id] < landscape.lakeMinDepth) continue;
      keepFlag[id] = 1;
      newIds[id] = lakes.length;
      keptLevels.push(levels[id]);
      keptSpills.push(spills[id]);
      keptAreas.push(areas[id]);
      lakes.push({
        id: newIds[id],
        area: areas[id],
        level: levels[id],
        spill: spills[id],
        maxDepth: depths[id],
      });
    }
    const lakeMask = new Uint8Array(total);
    const lakeGrid = new Int32Array(total).fill(-1);
    for (let i = 0; i < total; i++) {
      const id = comp[i];
      if (id < 0 || !keepFlag[id]) continue;
      lakeMask[i] = 255;
      lakeGrid[i] = newIds[id];
    }
    return {
      lakeMask: lakeMask,
      lakeGrid: lakeGrid,
      lakeLevels: new Float32Array(keptLevels),
      lakeSpills: new Float32Array(keptSpills),
      lakeAreas: new Int32Array(keptAreas),
      lakes: lakes,
    };
  }

  function computeLandscapeMetrics(res, mask, heightGrid, land, heightRaw, baseRaw,
    initialRaw, downstream, volume, landscape, lakeResult) {
    const total = res * res;
    const slopeScale = effectiveSlopeScale(landscape, res);
    const lakeMask = lakeResult.lakeMask;
    let landPixels = 0;
    let dryPixels = 0;
    let flatPixels = 0;
    let heightSum = 0;
    const slopes = [];
    for (let y = 1; y < res - 1; y++) {
      const row = y * res;
      for (let x = 1; x < res - 1; x++) {
        const i = row + x;
        if (!mask[i]) continue;
        landPixels++;
        heightSum += heightGrid[i];
        if (lakeMask[i]) continue;
        dryPixels++;
        const gx = (heightGrid[i + 1] - heightGrid[i - 1]) * 0.5;
        const gy = (heightGrid[i + res] - heightGrid[i - res]) * 0.5;
        const pct = Math.sqrt(gx * gx + gy * gy) * slopeScale * 100;
        slopes.push(pct);
        if (pct < 5) flatPixels++;
      }
    }
    slopes.sort(function (a, b) { return a - b; });
    const p99 = slopes.length > 0
      ? slopes[Math.min(slopes.length - 1, Math.floor(slopes.length * 0.99))]
      : 0;
    let landNodes = 0;
    let mainNodes = 0;
    let depthMax = 0;
    let nan = 0;
    const span = spanOf(baseRaw, land);
    for (let i = 0; i < land.length; i++) {
      if (!land[i]) continue;
      landNodes++;
      if (volume[i] >= landscape.mainRiverThreshold) mainNodes++;
      const depth = baseRaw[i] - heightRaw[i];
      if (depth > depthMax) depthMax = depth;
      if (!isFinite(heightRaw[i])) nan++;
    }
    let riverEdges = 0;
    let riverMono = 0;
    let riverMaxRise = 0;
    for (let i = 0; i < land.length; i++) {
      const j = downstream[i];
      if (j === -1 || !land[i] || !land[j]) continue;
      riverEdges++;
      const rise = heightRaw[i] - heightRaw[j];
      if (rise >= 0) riverMono++;
      else if (-rise > riverMaxRise) riverMaxRise = -rise;
    }
    let flatShare = dryPixels > 0 ? flatPixels / dryPixels : 0;
    let lakeArea = 0;
    for (let i = 0; i < lakeResult.lakeAreas.length; i++) lakeArea += lakeResult.lakeAreas[i];
    return {
      flatShare: flatShare,
      flatThresholdPct: 5,
      slopeScale: slopeScale,
      landPixels: landPixels,
      dryPixels: dryPixels,
      p99SlopePct: p99,
      meanSlopePct: slopes.length > 0
        ? slopes.reduce(function (a, b) { return a + b; }, 0) / slopes.length
        : 0,
      hypsometricIntegral: landPixels > 0 ? heightSum / landPixels : 0,
      lakeCount: lakeResult.lakes.length,
      lakeAreaPixels: lakeArea,
      lakeAreaShare: landPixels > 0 ? lakeArea / landPixels : 0,
      valleyDepthPct: span > 0 ? depthMax / span * 100 : 0,
      valleyDepthCapPct: landscape.maxValleyDepth * 100,
      mainRiverShare: landNodes > 0 ? mainNodes / landNodes : 0,
      landNodes: landNodes,
      riverMonoShare: riverEdges > 0 ? riverMono / riverEdges : 1,
      riverMaxRiseRaw: riverMaxRise,
      nan: nan,
    };
  }

  function hashTerrain(seed, res, radius, nodeHash, height, downstream, volume, grid,
    paramSig, lakeResult) {
    let h = 0x811c9dc5 >>> 0;
    function add(v) {
      h ^= (v >>> 0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    add(seed);
    add(res);
    add(Math.round(radius * 1000));
    for (let i = 0; i < nodeHash.length; i++) add(nodeHash.charCodeAt(i));
    for (let i = 0; i < paramSig.length; i++) add(paramSig.charCodeAt(i));
    add(height.length);
    for (let i = 0; i < height.length; i++) {
      add(Math.round(height[i] * 100000));
      add(downstream[i] + 1);
      add(Math.round(volume[i] * 1000));
    }
    for (let i = 0; i < grid.length; i += 97) add(Math.round(grid[i] * 100000));
    add(lakeResult.lakes.length);
    for (let i = 0; i < lakeResult.lakes.length; i++) {
      const lake = lakeResult.lakes[i];
      add(lake.area);
      add(Math.round(lake.level * 100000));
      add(Math.round(lake.spill * 100000));
    }
    for (let i = 0; i < lakeResult.lakeGrid.length; i += 97) add(lakeResult.lakeGrid[i] + 2);
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function applyRiverDrainage(terrain, climate, nodes, options) {
    if (!terrain || !terrain.rivers || !terrain.riverOrder || !terrain.metrics) return null;
    const displayOptions = options || {};
    const minOrder = Math.max(1, Math.min(8, Math.round(
      Number(displayOptions.minOrder) || RIVER_PERENNIAL_ORDER)));
    const scoreMin = displayOptions.scoreMin === undefined
      ? RIVER_DENSITY_SCORE_MIN : Math.max(0, Number(displayOptions.scoreMin));
    const densityGain = displayOptions.gain === undefined
      ? RIVER_DENSITY_GAIN : Math.max(0, Number(displayOptions.gain));
    const alwaysOrder = minOrder >= RIVER_DISPLAY_ORDER_ALWAYS
      ? Math.max(RIVER_DISPLAY_ORDER_ALWAYS + 1, minOrder)
      : RIVER_DISPLAY_ORDER_ALWAYS;
    const signature = (climate && climate.hash ? String(climate.hash) : 'none')
      + '|d' + minOrder + '|s' + scoreMin.toFixed(3) + '|g' + densityGain.toFixed(3);
    if (terrain.riverDrainageSignature === signature && terrain.metrics.riverDrainageApplied) {
      return terrain.metrics;
    }
    const edgeCount = terrain.rivers.length;
    if (!terrain.riverDisplay || terrain.riverDisplay.length !== edgeCount) {
      terrain.riverDisplay = new Uint8Array(edgeCount);
    }
    const display = terrain.riverDisplay;
    const order = terrain.riverOrder;
    const perennial = terrain.riverPerennial || order;
    const moisture = climate && climate.moisture && climate.moisture.length > 0
      ? climate.moisture : null;
    const moistureRes = climate && climate.res ? climate.res : terrain.res;
    const nodeCount = nodes && nodes.length > 0 ? nodes.length : (function () {
      let max = 0;
      for (let e = 0; e < edgeCount; e++) {
        const edge = terrain.rivers[e];
        if (edge[0] > max) max = edge[0];
        if (edge[1] > max) max = edge[1];
      }
      return max + 1;
    })();
    function sampleMoisture(node) {
      if (!moisture || !nodes || !nodes[node]) return 0.5;
      const x = Math.min(moistureRes - 1, Math.max(0, Math.floor(nodes[node].x)));
      const y = Math.min(moistureRes - 1, Math.max(0, Math.floor(nodes[node].y)));
      return moisture[y * moistureRes + x];
    }
    let moistureSum = 0;
    let moistureCount = 0;
    let moistureMin = Infinity;
    let moistureMax = -Infinity;
    for (let e = 0; e < edgeCount; e++) {
      const edge = terrain.rivers[e];
      const m = (sampleMoisture(edge[0]) + sampleMoisture(edge[1])) * 0.5;
      moistureSum += m;
      moistureCount++;
      if (m < moistureMin) moistureMin = m;
      if (m > moistureMax) moistureMax = m;
      let visible = 0;
      if (perennial[e] && order[e] >= minOrder) {
        if (order[e] >= alwaysOrder) {
          visible = 1;
        } else {
          const score = order[e] + densityGain * (m - RIVER_DENSITY_MOISTURE_REF);
          visible = score >= scoreMin ? 1 : 0;
        }
      }
      display[e] = visible;
    }
    const topo = terrain.riverTopoEdges;
    const visibleIn = new Uint16Array(nodeCount);
    if (topo && topo.length > 0) {
      for (let i = 0; i < topo.length; i++) {
        const e = topo[i];
        const edge = terrain.rivers[e];
        if (visibleIn[edge[0]] >= 2 && !display[e]) display[e] = 1;
        if (display[e] && visibleIn[edge[1]] < 65535) visibleIn[edge[1]]++;
      }
    } else {
      for (let pass = 0; pass < 8; pass++) {
        let changed = 0;
        visibleIn.fill(0);
        for (let e = 0; e < edgeCount; e++) {
          if (display[e] && visibleIn[terrain.rivers[e][1]] < 65535) {
            visibleIn[terrain.rivers[e][1]]++;
          }
        }
        for (let e = 0; e < edgeCount; e++) {
          const edge = terrain.rivers[e];
          if (visibleIn[edge[0]] >= 2 && !display[e]) {
            display[e] = 1;
            changed = 1;
          }
        }
        if (!changed) break;
      }
    }
    const lengths = terrain.riverLengths;
    let visibleLength = 0;
    let visibleCount = 0;
    let order1Visible = 0;
    for (let e = 0; e < edgeCount; e++) {
      if (!display[e]) continue;
      visibleCount++;
      if (lengths) visibleLength += lengths[e];
      if (order[e] === 1) order1Visible++;
    }
    const landPixels = terrain.metrics.landPixels || 0;
    terrain.metrics.riverDisplayEdges = visibleCount;
    terrain.metrics.riverDisplayShare = visibleCount / Math.max(1, edgeCount);
    terrain.metrics.riverDisplayLength = visibleLength;
    terrain.metrics.riverDisplayDensity = landPixels > 0 ? visibleLength / landPixels * 1000 : 0;
    terrain.metrics.riverOrder1Visible = order1Visible;
    terrain.metrics.riverSplits = countVisibleSplits(terrain.rivers, display, nodeCount);
    terrain.metrics.riverDrainageMoistureMin = moistureCount > 0 ? moistureMin : 0;
    terrain.metrics.riverDrainageMoistureMax = moistureCount > 0 ? moistureMax : 0;
    terrain.metrics.riverDrainageMoistureMean = moistureCount > 0 ? moistureSum / moistureCount : 0;
    terrain.metrics.riverDisplayMinOrder = minOrder;
    terrain.metrics.riverDisplayScoreMin = scoreMin;
    terrain.metrics.riverDisplayDensityGain = densityGain;
    terrain.metrics.riverDrainageApplied = moisture ? 1 : 0;
    terrain.riverDrainageSignature = signature;
    return terrain.metrics;
  }

  function* buildTerrainGen(options) {
    const t0 = performance.now();
    const timings = {
      maskMs: 0, fieldsMs: 0, heightMs: 0, riversMs: 0, meanderMs: 0,
      renderMs: 0, erosionMs: 0, lakesMs: 0, metricsMs: 0,
    };
    const opts = options || {};
    const seed = ((Number(opts.seed) >>> 0) || 1);
    const res = Number(opts.res) === 512 ? 512 : 1024;
    const scale = res / BASE_RES;
    const coastalPx = COASTAL_DROPOFF_PX * scale;
    const blurSigma = BLUR_SIGMA * scale;
    const gradientSigma = GRADIENT_SIGMA * scale;
    const landscape = normalizeLandscape(opts.landscape || opts);
    const paramSig = landscapeKey(landscape);
    const mountainThreshold = mountainThresholdFor(landscape);
    const radius = opts.radius === undefined || opts.radius === null || opts.radius === ''
      ? undefined
      : opts.radius;

    yield { phase: 'terrain', step: 'mask', progress: 0 };
    const tMask = performance.now();
    const sourceMask = opts.mask && opts.mask.length === res * res
      ? opts.mask
      : continentApi.generate(seed, res).mask;
    const mask = removeLakes(sourceMask, res);
    timings.maskMs = performance.now() - tMask;
    yield { phase: 'terrain', step: 'graph', progress: 0 };
    const graph = opts.graph || nodesApi.generate(seed, res, radius);
    const nodes = graph.nodes;
    const nodeCount = nodes.length;
    const land = new Uint8Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const x = Math.min(res - 1, Math.max(0, Math.floor(nodes[i].x)));
      const y = Math.min(res - 1, Math.max(0, Math.floor(nodes[i].y)));
      land[i] = mask[y * res + x] ? 1 : 0;
    }

    yield { phase: 'terrain', step: 'fields', progress: 0 };
    const tFields = performance.now();
    const dist = distanceToWater(mask, res);
    const dropoff = new Float32Array(res * res);
    for (let i = 0; i < dropoff.length; i++) {
      if (mask[i]) dropoff[i] = Math.tanh(dist[i] / coastalPx);
    }

    const mountains = mountainField(seed, res);
    const shaped = new Float32Array(res * res);
    for (let i = 0; i < shaped.length; i++) {
      const v = mountains[i] - mountainThreshold;
      shaped[i] = v > 0 ? v : 0;
    }
    const shapedBlur = blurField(shaped, res, blurSigma);
    const initialField = new Float32Array(res * res);
    for (let i = 0; i < initialField.length; i++) {
      initialField[i] = (shapedBlur[i] + 0.1) * dropoff[i];
    }
    const deltaField = gradientMagnitude(initialField, res, gradientSigma);
    normalizeField(deltaField);

    const nodeDeltas = new Float64Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const x = Math.min(res - 1, Math.max(0, Math.floor(nodes[i].x)));
      const y = Math.min(res - 1, Math.max(0, Math.floor(nodes[i].y)));
      nodeDeltas[i] = deltaField[y * res + x];
    }
    timings.fieldsMs = performance.now() - tFields;

    yield { phase: 'terrain', step: 'heights', progress: 0 };
    const tHeight = performance.now();
    const adj = buildAdjacency(nodeCount, graph.edges);
    let seedNode = -1;
    let best = Infinity;
    for (let i = 0; i < nodeCount; i++) {
      if (land[i]) continue;
      const s = nodes[i].x + nodes[i].y;
      if (s < best) {
        best = s;
        seedNode = i;
      }
    }
    if (seedNode < 0) {
      for (let i = 0; i < nodeCount; i++) {
        const s = nodes[i].x + nodes[i].y;
        if (s < best) {
          best = s;
          seedNode = i;
        }
      }
    }

    const initial = dijkstra(nodeCount, adj, seedNode, function (src, dst) {
      return nodeDeltas[dst];
    });
    const initialHeight = initial.dist;
    const initialRaw = initial.dist.slice();
    normalizeField(initialHeight);
    const initialGrid = renderTriangles(nodes, graph.triangles, initialHeight, res);
    timings.heightMs = performance.now() - tHeight;

    yield { phase: 'rivers', progress: 0 };
    const tRivers = performance.now();
    const rivers = riverNetwork(nodes, adj, initialHeight, land,
      DIRECTIONAL_INERTIA, DEFAULT_WATER_LEVEL, EVAPORATION_RATE);
    timings.riversMs = performance.now() - tRivers;
    const hierarchy = computeRiverHierarchy(rivers, rivers.volume, RIVER_PERENNIAL_VOLUME);
    const tMeander = performance.now();
    const riverGeometry = buildRiverGeometry(nodes, rivers.rivers, rivers.volume,
      seed, res, landscape.mainRiverThreshold, hierarchy);
    timings.meanderMs = performance.now() - tMeander;

    yield { phase: 'terrain', step: 'render', progress: 0 };
    const tRender = performance.now();
    const final = finalHeights(nodeCount, adj, seedNode, nodeDeltas,
      rivers.volume, rivers.upstream);
    const baseHeightRaw = final.dist.slice();
    const baseHeight = Float64Array.from(final.dist);
    const baseNorm = normalizeField(baseHeight);
    const baseNormSpan = baseNorm.max - baseNorm.min || 1;
    let heightRaw = final.dist.slice();
    let height = final.dist;
    normalizeField(height);
    let heightGrid = renderTriangles(nodes, graph.triangles, height, res);
    timings.renderMs = performance.now() - tRender;

    let erosionInfo = null;
    if (landscape.iterations > 0) {
      const tErosion = performance.now();
      erosionInfo = yield* erodeLandscapeGen(nodes, adj, land, baseHeightRaw,
        initialRaw, rivers, graph.radius, landscape);
      heightRaw = erosionInfo.raw;
      height = Float64Array.from(heightRaw);
      for (let i = 0; i < height.length; i++) {
        let value = (height[i] - baseNorm.min) / baseNormSpan;
        if (value < 0) value = 0;
        if (value > 1) value = 1;
        height[i] = value;
      }
      heightGrid = renderTriangles(nodes, graph.triangles, height, res);
      timings.erosionMs = performance.now() - tErosion;
    }

    yield { phase: 'lakes', step: 'start', progress: 0 };
    const tLakes = performance.now();
    const lakeResult = yield* detectLakesGen(heightGrid, mask, res, landscape);
    timings.lakesMs = performance.now() - tLakes;

    yield { phase: 'metrics', progress: 0 };
    const tMetrics = performance.now();
    const metrics = computeLandscapeMetrics(res, mask, heightGrid, land, heightRaw,
      baseHeightRaw, initialRaw, rivers.downstream, rivers.volume, landscape, lakeResult);
    metrics.riverSinuosityMean = riverGeometry.sinuosityMean;
    metrics.riverSinuosityMin = riverGeometry.sinuosityMin;
    metrics.riverSinuosityMax = riverGeometry.sinuosityMax;
    metrics.riverSinuosityMainMean = riverGeometry.sinuosityMainMean;
    metrics.riverSinuosityBrookMean = riverGeometry.sinuosityBrookMean;
    metrics.riverSinuosityMainCount = riverGeometry.sinuosityMainCount;
    metrics.riverSinuosityBrookCount = riverGeometry.sinuosityBrookCount;
    metrics.riverMaxTurnDeg = riverGeometry.maxTurnDeg;
    metrics.riverMeanderSegments = riverGeometry.segments;
    metrics.riverMeanderPoints = riverGeometry.offsets[riverGeometry.edgeCount];
    metrics.riverGeometryHash = riverGeometry.geometryHash;
    metrics.riverSinuosityNaturalMin = riverGeometry.sinuosityNaturalMin;
    metrics.riverSinuosityNaturalMax = riverGeometry.sinuosityNaturalMax;
    metrics.riverSinuosityNaturalMean = riverGeometry.sinuosityNaturalMean;
    metrics.riverSinuosityConstrainedMin = riverGeometry.sinuosityConstrainedMin;
    metrics.riverSinuosityConstrainedMean = riverGeometry.sinuosityConstrainedMean;
    metrics.riverSinuosityConstrainedCount = riverGeometry.sinuosityConstrainedCount;
    metrics.riverConfluenceZones = riverGeometry.confluenceZones;
    metrics.riverConfluenceApproachCount = riverGeometry.confluenceApproachCount;
    metrics.riverConfluenceApproachMean = riverGeometry.confluenceApproachMean;
    metrics.riverConfluenceApproachMedian = riverGeometry.confluenceApproachMedian;
    metrics.riverConfluenceApproachMin = riverGeometry.confluenceApproachMin;
    metrics.riverConfluenceApproachBelow108 = riverGeometry.confluenceApproachBelow108;
    metrics.riverConfluenceNearMean = riverGeometry.confluenceNearMean;
    metrics.riverConfluenceNearMedian = riverGeometry.confluenceNearMedian;
    metrics.riverConfluenceNearBelow108 = riverGeometry.confluenceNearBelow108;
    metrics.riverConfluenceStraightCount = riverGeometry.confluenceStraightCount;
    metrics.riverOrderHistogram = hierarchy.orderHistogram.slice();
    metrics.riverOrderMax = hierarchy.orderMax;
    metrics.riverPerennialOrder = RIVER_PERENNIAL_ORDER;
    metrics.riverPerennialVolume = RIVER_PERENNIAL_VOLUME;
    metrics.riverPerennialEdges = hierarchy.perennialCount;
    metrics.riverPerennialShare = hierarchy.perennialCount / Math.max(1, hierarchy.riverOrder.length);
    metrics.riverDisplayEdges = hierarchy.displayCount;
    metrics.riverDisplayShare = hierarchy.displayCount / Math.max(1, hierarchy.riverOrder.length);
    metrics.riverAllLength = riverGeometry.totalLength;
    metrics.riverPerennialLength = riverGeometry.perennialLength;
    metrics.riverDisplayLength = riverGeometry.visibleLength;
    metrics.riverAllDensity = metrics.landPixels > 0
      ? riverGeometry.totalLength / metrics.landPixels * 1000 : 0;
    metrics.riverPerennialDensity = metrics.landPixels > 0
      ? riverGeometry.perennialLength / metrics.landPixels * 1000 : 0;
    metrics.riverDisplayDensity = metrics.landPixels > 0
      ? riverGeometry.visibleLength / metrics.landPixels * 1000 : 0;
    metrics.riverCrossings = riverGeometry.crossings;
    metrics.riverMinClearance = riverGeometry.minClearance;
    metrics.riverClearancePx = riverGeometry.clearance;
    metrics.riverConflictCandidates = riverGeometry.conflictCandidates;
    metrics.riverConflictIterations = riverGeometry.conflictIterations;
    metrics.riverSplits = countVisibleSplits(rivers.rivers, hierarchy.display, nodeCount);
    metrics.riverOrder1Visible = 0;
    metrics.riverDrainageApplied = 0;
    const surfaceGrid = new Float32Array(heightGrid.length);
    surfaceGrid.set(heightGrid);
    for (let i = 0; i < surfaceGrid.length; i++) {
      const id = lakeResult.lakeGrid[i];
      if (id >= 0) surfaceGrid[i] = lakeResult.lakeLevels[id];
    }
    timings.metricsMs = performance.now() - tMetrics;

    const hash = hashTerrain(seed, res, graph.radius, graph.hash, height,
      rivers.downstream, rivers.volume, heightGrid, paramSig, lakeResult);
    const params = {
      seed: seed,
      res: res,
      radius: graph.radius,
      resolutionScale: scale,
      coastalDropoffPx: coastalPx,
      blurSigma: blurSigma,
      gradientSigma: gradientSigma,
      mountainThreshold: mountainThreshold,
      maxDelta: MAX_DELTA,
      riverDowncuttingConstant: RIVER_DOWNCUTTING,
      directionalInertia: DIRECTIONAL_INERTIA,
      defaultWaterLevel: DEFAULT_WATER_LEVEL,
      evaporationRate: EVAPORATION_RATE,
      fbmBaseFreq: FBM_BASE_FREQ,
      fbmOctaves: FBM_OCTAVES,
      fbmLacunarity: FBM_LACUNARITY,
      fbmPersistence: FBM_PERSISTENCE,
      seedNode: seedNode,
      kSp: landscape.kSp,
      m: landscape.m,
      n: landscape.n,
      kDiff: landscape.kDiff,
      kCap: landscape.kCap,
      accMin: landscape.accMin,
      volumeScale: landscape.volumeScale,
      dt: landscape.dt,
      iterations: landscape.iterations,
      maxValleyDepth: landscape.maxValleyDepth,
      lakeMinArea: landscape.lakeMinArea,
      lakeMinDepth: landscape.lakeMinDepth,
      lakeMinAreaPx: effectiveLakeMinArea(landscape, res),
      mountainShare: landscape.mountainShare,
      mainRiverThreshold: landscape.mainRiverThreshold,
      slopeScale: landscape.slopeScale,
      slopeScaleEffective: effectiveSlopeScale(landscape, res),
      slopeTarget: landscape.slopeTarget,
      damCount: landscape.damCount,
      damHeight: landscape.damHeight,
      meanderMinSinuosity: MEANDER_MIN_SINUOSITY,
      meanderMaxSinuosity: MEANDER_MAX_SINUOSITY,
      meanderVolumeLow: MEANDER_VOLUME_LOW,
      meanderVolumeSpan: MEANDER_VOLUME_SPAN,
      meanderMaxLateral: MEANDER_MAX_LATERAL,
      meanderSegments: MEANDER_SEGMENTS,
      meanderEndBlend: MEANDER_END_BLEND,
      riverPerennialOrder: RIVER_PERENNIAL_ORDER,
      riverPerennialVolume: RIVER_PERENNIAL_VOLUME,
      riverDisplayOrderAlways: RIVER_DISPLAY_ORDER_ALWAYS,
      riverDensityGain: RIVER_DENSITY_GAIN,
      riverDensityMoistureRef: RIVER_DENSITY_MOISTURE_REF,
      riverDensityScoreMin: RIVER_DENSITY_SCORE_MIN,
      riverClearancePx: RIVER_CLEARANCE_PX * res / RIVER_CLEARANCE_BASE_RES,
      riverClearanceBaseRes: RIVER_CLEARANCE_BASE_RES,
      landscapeSignature: paramSig,
    };
    return {
      seed: seed,
      res: res,
      radius: graph.radius,
      mask: mask,
      land: land,
      nodes: nodes,
      edges: graph.edges,
      triangles: graph.triangles,
      initialHeight: initialHeight,
      initialRaw: initialRaw,
      initialGrid: initialGrid,
      baseHeight: baseHeight,
      baseHeightRaw: baseHeightRaw,
      height: height,
      heightRaw: heightRaw,
      heightGrid: heightGrid,
      surfaceGrid: surfaceGrid,
      deltas: nodeDeltas,
      parent: initial.parent,
      downstream: rivers.downstream,
      upstream: rivers.upstream,
      volumes: rivers.volume,
      rivers: rivers.rivers,
      riverPoints: riverGeometry.points,
      riverPointOffsets: riverGeometry.offsets,
      riverMeanderSegments: riverGeometry.segments,
      riverLengths: riverGeometry.lengths,
      riverAmplitude: riverGeometry.amplitude,
      riverAmplitudeFactor: riverGeometry.amplitudeFactor,
      riverGeometryHash: riverGeometry.geometryHash,
      riverGeometry: riverGeometry,
      strahler: hierarchy.strahler,
      riverOrder: hierarchy.riverOrder,
      riverPerennial: hierarchy.perennial,
      riverDisplay: hierarchy.display,
      riverTopoEdges: hierarchy.topoEdges,
      riverPerennialCount: hierarchy.perennialCount,
      mouths: rivers.mouths,
      lakeMask: lakeResult.lakeMask,
      lakeGrid: lakeResult.lakeGrid,
      lakeLevels: lakeResult.lakeLevels,
      lakeSpills: lakeResult.lakeSpills,
      lakeAreas: lakeResult.lakeAreas,
      lakes: lakeResult.lakes,
      dams: erosionInfo ? erosionInfo.dams : new Int32Array(0),
      landscape: landscape,
      paramSignature: paramSig,
      metrics: metrics,
      params: params,
      hash: hash,
      timings: timings,
      buildMs: performance.now() - t0,
    };
  }

  function riverSystemHash(text) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i) & 0xff;
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  // Global v2 river model: core -> topology -> profile -> carve -> water.
  // Built once per terrain/res/relief and cached on `terrain.riverSystem`.
  // Never mutates terrain input arrays.
  function buildRiverSystem(terrain, options) {
    if (!terrain || !terrain.nodes || !terrain.rivers) return null;
    const opts = options || {};
    const relief = opts.reliefMeters > 0 ? opts.reliefMeters
      : RIVER_SYSTEM_RELIEF_M;
    const key = terrain.seed + ':' + terrain.res + ':' + relief + ':'
      + (terrain.paramSignature || '') + ':' + (terrain.hash || '');
    if (terrain.riverSystem && terrain.riverSystemKey === key) {
      return terrain.riverSystem;
    }
    if (!riverCoreApi || !riverTopoApi || !riverProfileApi
      || !riverCarveApi || !riverWaterApi) return null;

    const topology = riverTopoApi.resolveTopology({
      nodes: terrain.nodes,
      rivers: terrain.rivers,
      volumes: terrain.volumes,
      order: terrain.riverOrder || null,
      minDistance: opts.minDistance,
    });
    const edges = topology.edges;
    const flow = topology.flow;
    const sourceEdge = topology.sourceEdge;
    const edgeCount = edges.length;
    const order = new Uint8Array(edgeCount);
    const perennial = new Uint8Array(edgeCount);
    const display = new Uint8Array(edgeCount);
    const waterActive = new Uint8Array(edgeCount);
    for (let e = 0; e < edgeCount; e++) {
      const src = sourceEdge[e];
      order[e] = terrain.riverOrder ? terrain.riverOrder[src] || 1 : 1;
      perennial[e] = terrain.riverPerennial ? terrain.riverPerennial[src] : 0;
      display[e] = terrain.riverDisplay ? terrain.riverDisplay[src] : 0;
      waterActive[e] = perennial[e] || display[e] ? 1 : 0;
    }

    const res = terrain.res;
    const geometry = riverCoreApi.buildRiverGeometry(terrain.nodes, edges,
      terrain.volumes, terrain.seed, res,
      terrain.landscape ? terrain.landscape.mainRiverThreshold : 8);

    const nodeHeights = new Float64Array(terrain.nodes.length);
    for (let i = 0; i < nodeHeights.length; i++) {
      nodeHeights[i] = terrain.height[i] * relief;
    }
    const profile = riverProfileApi.buildRiverProfiles({
      nodes: terrain.nodes,
      rivers: edges,
      volumes: terrain.volumes,
      riverPoints: geometry.points,
      riverPointOffsets: geometry.offsets,
      riverMeanderSegments: geometry.segments,
      riverOrder: order,
      nodeHeights: nodeHeights,
      res: res,
    });
    const sourceHeights = new Float32Array(res * res);
    for (let i = 0; i < sourceHeights.length; i++) {
      sourceHeights[i] = terrain.heightGrid[i] * relief;
    }
    const carve = riverCarveApi.carveHeights({
      heights: sourceHeights,
      res: res,
      nodes: terrain.nodes,
      geometry: { points: geometry.points, offsets: geometry.offsets },
      profiles: profile.profiles,
      perennial: perennial,
      display: display,
      worldMpp: TERRAIN_WORLD_METERS / res,
    });
    const water = riverWaterApi.buildRiverWater({
      res: res,
      nodes: terrain.nodes,
      rivers: edges,
      profileResult: profile,
      riverPoints: geometry.points,
      riverPointOffsets: geometry.offsets,
      nodeHeights: profile.nodeHeights,
      active: waterActive,
      worldMpp: TERRAIN_WORLD_METERS / res,
    });
    const system = {
      pipeline: 'v2',
      reliefMeters: relief,
      key: key,
      nodes: terrain.nodes,
      edges: edges,
      sourceEdge: sourceEdge,
      flow: flow,
      order: order,
      perennial: perennial,
      display: display,
      waterActive: waterActive,
      geometry: geometry,
      profile: profile,
      carve: carve,
      water: water,
      topology: topology,
      topologyHash: topology.topologyHash,
      geometryHash: geometry.geometryHash,
      profileHash: profile.profileHash,
      carveHash: carve.hash,
      waterHash: water.waterHash,
      hash: riverSystemHash(topology.topologyHash + ':' + geometry.geometryHash
        + ':' + profile.profileHash + ':' + carve.hash + ':' + water.waterHash),
    };
    terrain.riverSystem = system;
    terrain.riverSystemKey = key;
    return system;
  }

  function ensureRiverSystem(terrain, options) {
    if (terrain && terrain.riverSystem) {
      const relief = options && options.reliefMeters > 0
        ? options.reliefMeters : RIVER_SYSTEM_RELIEF_M;
      const key = terrain.seed + ':' + terrain.res + ':' + relief + ':'
        + (terrain.paramSignature || '') + ':' + (terrain.hash || '');
      if (terrain.riverSystemKey === key) return terrain.riverSystem;
    }
    return buildRiverSystem(terrain, options);
  }

  function buildTerrain(options) {
    const gen = buildTerrainGen(options);
    let step = gen.next();
    while (!step.done) step = gen.next();
    return step.value;
  }

  async function buildTerrainAsync(options, onProgress) {
    const gen = buildTerrainGen(options);
    let step = gen.next();
    while (!step.done) {
      if (onProgress) onProgress(step.value);
      await new Promise(function (resolve) { setTimeout(resolve, 0); });
      step = gen.next();
    }
    return step.value;
  }

  return {
    buildTerrain: buildTerrain,
    buildTerrainAsync: buildTerrainAsync,
    landscapeDefaults: LANDSCAPE_DEFAULTS,
    landscapePresets: LANDSCAPE_PRESETS,
    landscapeOptions: normalizeLandscape,
    landscapeKey: landscapeKey,
    mountainThresholdFor: mountainThresholdFor,
    applyRiverDrainage: applyRiverDrainage,
    buildRiverSystem: buildRiverSystem,
    ensureRiverSystem: ensureRiverSystem,
    riverSystemReliefMeters: RIVER_SYSTEM_RELIEF_M,
  };
});
