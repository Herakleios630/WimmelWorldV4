(function (root) {
'use strict';

const W = 1024;
const H = 1024;
const N = W * H;
const CELL_M = 71000 / W;
const MAX_H = 1200;
const LAKE_MIN = 0.5;
const EPS = 0.02;
const STREAM_MIN = 420;
const RIVER_MIN = 2300;

const TIERS = [
  { id: 0, key: 'grossstadt', name: 'Großstadt', count: 1, min: 0, score: 'urban', r: 16, keep: 'Kathedrale' },
  { id: 1, key: 'mittelstadt', name: 'Mittelstadt', count: 1, min: 140, score: 'urban', r: 13, keep: 'Burg' },
  { id: 2, key: 'kleinstadt', name: 'Kleinstadt', count: 2, min: 88, score: 'urban', r: 10, keep: 'Burg' },
  { id: 3, key: 'kirchdorf', name: 'Kirchdorf', count: 4, min: 56, score: 'mixed', r: 7, keep: 'Kirche' },
  { id: 4, key: 'dorf', name: 'Dorf', count: 4, min: 42, score: 'rural', r: 6, keep: null },
  { id: 5, key: 'bauerschaft', name: 'Bauerschaft', count: 10, min: 27, score: 'rural', r: 4, keep: null },
  { id: 6, key: 'einzelhof', name: 'Einzelhof', count: 8, min: 19, score: 'rural', r: 3, keep: null }
];

const NATIONS = [
  { name: 'Aurelmark', color: [214, 168, 74] },
  { name: 'Kronwald', color: [96, 178, 154] },
  { name: 'Seehain', color: [184, 116, 190] }
];

const PEAK_NAMES = [
  'Hochwart', 'Eisgrat', 'Falkenwand', 'Südhorn', 'Grauzahn',
  'Kleiner Riegel', 'Silberkamm', 'Nordwacht', 'Frostspitze', 'Rabenstein',
  'Weißzahn', 'Sturmeck', 'Tiefblick', 'Hochbrand', 'Krähenhorn', 'Windklamm'
];

function ellipseDist(x, y, E) {
  const dx = x - E.x, dy = y - E.y;
  const u = dx * E.c + dy * E.s;
  const v = -dx * E.s + dy * E.c;
  return Math.sqrt((u * u) / (E.rx * E.rx) + (v * v) / (E.ry * E.ry));
}

function makeMacro(seed) {
  const rnd = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  function rr(a, b) { return a + (b - a) * rnd(); }
  function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
  const cx = 0.5 + rr(-0.045, 0.045);
  const cy = 0.5 + rr(-0.045, 0.045);
  function place(x, y, rx, ry, rot) {
    return { x: x, y: y, rx: rx, ry: ry, c: Math.cos(rot), s: Math.sin(rot) };
  }
  const lobes = [place(cx, cy, rr(0.29, 0.375), rr(0.26, 0.355), rr(0, Math.PI * 2))];
  const nsat = ri(3, 7);
  const base = rr(0, Math.PI * 2);
  for (let i = 0; i < nsat; i++) {
    const ang = base + (i / nsat) * Math.PI * 2 + rr(-0.45, 0.45);
    const dist = rr(0.13, 0.29);
    const major = rr(0.085, 0.20);
    const minor = major * rr(0.42, 0.82);
    lobes.push(place(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist,
      major, minor, ang + rr(-0.35, 0.35)));
  }
  const bays = [];
  const nb = ri(2, 5);
  const boff = rr(0, Math.PI * 2);
  for (let i = 0; i < nb; i++) {
    const ang = boff + (i / nb) * Math.PI * 2 + rr(-0.5, 0.5);
    const dist = rr(0.27, 0.42);
    const B = place(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist,
      rr(0.045, 0.095), rr(0.045, 0.095), rr(0, Math.PI * 2));
    B.s = rr(0.35, 0.72);
    bays.push(B);
  }
  const ranges = [];
  const nr = ri(1, 4);
  for (let i = 0; i < nr; i++) {
    const dir = rr(0, Math.PI * 2);
    const len = rr(0.19, 0.42);
    const midx = cx + rr(-0.15, 0.15);
    const midy = cy + rr(-0.15, 0.15);
    const npts = ri(4, 6);
    const px = Math.cos(dir), py = Math.sin(dir);
    const nx = -py, ny = px;
    const curve = rr(-0.09, 0.09);
    const pts = [];
    for (let k = 0; k < npts; k++) {
      const t = k / (npts - 1) - 0.5;
      const bend = curve * Math.sin(t * Math.PI) + rr(-0.012, 0.012);
      pts.push([midx + px * len * t + nx * bend, midy + py * len * t + ny * bend]);
    }
    ranges.push({
      pts: pts, width: rr(0.060, 0.090),
      amp: i === 0 ? rr(640, 780) : rr(560, 720), seed: rr(0, 10)
    });
  }
  const names = PEAK_NAMES.slice();
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = names[i]; names[i] = names[j]; names[j] = t;
  }
  const npeaks = ri(3, 8);
  const peaks = [];
  const rcount = new Array(ranges.length).fill(0);
  const rseen = new Array(ranges.length).fill(0);
  for (let i = 0; i < npeaks; i++) rcount[i % ranges.length]++;
  for (let i = 0; i < npeaks; i++) {
    const rIdx = i % ranges.length;
    const R = ranges[rIdx];
    const k = rseen[rIdx]++;
    const tu = clamp((k + 0.5) / rcount[rIdx] + rr(-0.05, 0.05), 0.08, 0.92);
    const segf = tu * (R.pts.length - 1);
    const seg = Math.min(R.pts.length - 2, Math.floor(segf));
    const t = segf - seg;
    const a = R.pts[seg], b = R.pts[seg + 1];
    const px = a[0] + (b[0] - a[0]) * t;
    const py = a[1] + (b[1] - a[1]) * t;
    const vx = b[0] - a[0], vy = b[1] - a[1];
    const vl = Math.sqrt(vx * vx + vy * vy) || 1;
    const off = rr(-0.008, 0.008);
    peaks.push({
      x: clamp(px - vy / vl * off, 0.08, 0.92),
      y: clamp(py + vx / vl * off, 0.08, 0.92),
      name: names[i % names.length],
      r: rr(0.042, 0.058),
      amp: i === 0 ? rr(220, 320) : rr(160, 270),
      target: i === 0 ? rr(1165, 1195) : rr(920, 1150)
    });
  }
  const basins = [];
  const nbas = ri(4, 7);
  for (let i = 0; i < nbas; i++) {
    const ang = rr(0, Math.PI * 2);
    const dist = rr(0.03, 0.22);
    basins.push({
      x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist,
      r: rr(0.045, 0.085), depth: rr(70, 165)
    });
  }
  return {
    seed: seed, cx: cx, cy: cy, lobes: lobes, bays: bays,
    ranges: ranges, peaks: peaks, basins: basins,
    landTarget: rr(0.40, 0.63)
  };
}

const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function lerp(a, b, t) { return a + (b - a) * t; }

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, seed) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function makeNoise(seed) {
  const rnd = mulberry32(seed >>> 0);
  const base = new Uint8Array(256);
  const p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) base[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = base[i]; base[i] = base[j]; base[j] = t;
  }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  function fade(t) { return t * t * (3 - 2 * t); }
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const u = fade(xf), v = fade(yf);
    const a = p[p[X] + Y], b = p[p[X + 1] + Y];
    const c = p[p[X] + Y + 1], d = p[p[X + 1] + Y + 1];
    const ab = a + (b - a) * u;
    const cd = c + (d - c) * u;
    return (ab + (cd - ab) * v) / 255;
  }
  function fbm(x, y, oct) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += n2(x * f, y * f) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2.02;
    }
    return sum / norm;
  }
  function ridge(x, y, oct) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      const v = 1 - Math.abs(2 * n2(x * f, y * f) - 1);
      sum += v * v * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum / norm;
  }
  return { n2: n2, fbm: fbm, ridge: ridge };
}

function hashF32(arr) {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rangeShape(x, y, r, nz) {
  let best = 1e9;
  for (let s = 0; s < r.pts.length - 1; s++) {
    const a = r.pts[s], b = r.pts[s + 1];
    const vx = b[0] - a[0], vy = b[1] - a[1];
    const len2 = vx * vx + vy * vy;
    const t = clamp(((x - a[0]) * vx + (y - a[1]) * vy) / len2, 0, 1);
    const dx = x - (a[0] + vx * t), dy = y - (a[1] + vy * t);
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < best) best = d;
  }
  const shape = Math.pow(Math.max(0, 1 - best / r.width), 1.25);
  const along = 0.72 + 0.46 * nz.n2(x * 3.4 + r.seed, y * 3.4 - r.seed);
  return r.amp * shape * along;
}

function nudgePeaks(orig, defs) {
  for (let p = 0; p < defs.length; p++) {
    const P = defs[p];
    const cx = Math.round(P.x * (W - 1)), cy = Math.round(P.y * (H - 1));
    let best = -1, bh = -1;
    for (let y = Math.max(0, cy - 18); y <= Math.min(H - 1, cy + 18); y++) {
      for (let x = Math.max(0, cx - 18); x <= Math.min(W - 1, cx + 18); x++) {
        const i = y * W + x;
        if (orig[i] > bh) { bh = orig[i]; best = i; }
      }
    }
    if (best < 0 || bh >= P.target) continue;
    const bx = best % W, by = (best / W) | 0;
    const delta = P.target - bh;
    const rad = 7;
    for (let dy = -rad; dy <= rad; dy++) {
      const yy = by + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -rad; dx <= rad; dx++) {
        const xx = bx + dx;
        if (xx < 0 || xx >= W) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > rad) continue;
        const i = yy * W + xx;
        const v = orig[i] + delta * (1 - d / rad);
        orig[i] = v > MAX_H ? MAX_H : v;
      }
    }
  }
}

function buildHeight(seed) {
  const nz = makeNoise(seed * 2654435761 + 1013904223);
  const macro = makeMacro(seed);
  const lobes = macro.lobes;
  const bays = macro.bays;
  const ranges = macro.ranges;
  const peaks = macro.peaks;
  const basins = macro.basins;
  const cont = new Float32Array(N);
  for (let y = 0; y < H; y++) {
    const ny = y / (H - 1);
    for (let x = 0; x < W; x++) {
      const nx = x / (W - 1);
      const wx = nx + 0.095 * (nz.fbm(nx * 2.15 + 3.7, ny * 2.15 - 1.3, 3) - 0.5);
      const wy = ny + 0.095 * (nz.fbm(nx * 2.15 - 8.1, ny * 2.15 + 4.9, 3) - 0.5);
      let c = -1;
      for (let l = 0; l < lobes.length; l++) {
        const v = 1 - ellipseDist(wx, wy, lobes[l]);
        if (v > c) c = v;
      }
      c += 0.19 * (nz.fbm(wx * 4.6 + 9.1, wy * 4.6 + 2.7, 3) - 0.5);
      for (let b = 0; b < bays.length; b++) {
        const B = bays[b];
        const d = ellipseDist(wx, wy, B);
        c -= B.s * Math.exp(-d * d * 1.35);
      }
      const edge = Math.min(nx, 1 - nx, ny, 1 - ny);
      c -= Math.max(0, 0.06 - edge) * 10;
      if (edge < 0.025) c -= (0.025 - edge) * 40;
      cont[y * W + x] = c;
    }
  }
  let cmin = Infinity, cmax = -Infinity;
  for (let i = 0; i < N; i++) {
    const v = cont[i];
    if (v < cmin) cmin = v;
    if (v > cmax) cmax = v;
  }
  const BINS = 2048;
  const hist = new Uint32Array(BINS);
  const span = cmax - cmin;
  const scale = span > 1e-9 ? (BINS - 1) / span : 0;
  for (let i = 0; i < N; i++) {
    let b = Math.floor((cont[i] - cmin) * scale);
    if (b < 0) b = 0; else if (b >= BINS) b = BINS - 1;
    hist[b]++;
  }
  const want = macro.landTarget * N;
  let acc = 0, thrBin = 0;
  for (let b = BINS - 1; b >= 0; b--) {
    acc += hist[b];
    if (acc >= want) { thrBin = b; break; }
  }
  const thr = cmin + (thrBin / (BINS - 1)) * span;
  const orig = new Float32Array(N);
  const moist = new Float32Array(N);
  for (let y = 0; y < H; y++) {
    const ny = y / (H - 1);
    for (let x = 0; x < W; x++) {
      const nx = x / (W - 1);
      const i = y * W + x;
      const c = cont[i] - thr;
      let h;
      let m;
      if (c <= 0) {
        h = 0;
        m = 1;
      } else {
        const base = 2.4 + 128 * smooth01(c / 0.27) + 92 * smooth01((c - 0.27) / 0.62);
        let mount = 0;
        for (let r = 0; r < ranges.length; r++) {
          const v = rangeShape(nx, ny, ranges[r], nz);
          if (v > mount) mount = v;
        }
        mount += Math.max(0, nz.ridge(nx * 9.5 + 4.3, ny * 9.5 - 7.1, 4) - 0.46) * mount * 0.55;
        let bump = 0;
        for (let p = 0; p < peaks.length; p++) {
          const P = peaks[p];
          const dx = nx - P.x, dy = ny - P.y;
          const q = (dx * dx + dy * dy) / (P.r * P.r);
          bump += P.amp * Math.exp(-q * 1.15);
        }
        let basin = 0;
        for (let b = 0; b < basins.length; b++) {
          const B = basins[b];
          const dx = nx - B.x, dy = ny - B.y;
          const q = (dx * dx + dy * dy) / (B.r * B.r);
          basin += B.depth * Math.exp(-q * 1.25);
        }
        const hills = (nz.fbm(nx * 5.2 + 1.1, ny * 5.2 + 8.4, 4) - 0.5) * 54;
        const detail = (nz.fbm(nx * 17.5 - 2.2, ny * 17.5 + 5.8, 4) - 0.5) * (16 + mount * 0.24);
        const vmask = smooth01((mount - 80) / 260);
        const valley = 300 * vmask * (1 - nz.ridge(nx * 2.9 + 11.3, ny * 2.9 - 5.7, 3));
        h = base + mount + bump + hills + detail - basin - valley;
        if (h < 1.4) h = 1.4;
        if (h > 1150) h = 1150 + 50 * (1 - Math.exp(-(h - 1150) / 70));
        if (h > MAX_H) h = MAX_H;
        m = 0.46 + 0.5 * (nz.fbm(nx * 3.15 + 7.3, ny * 3.15 - 4.6, 4) - 0.5) +
          0.22 * (nz.fbm(nx * 8.6 - 2.4, ny * 8.6 + 5.2, 3) - 0.5);
        m -= 0.18 * smooth01((h - 280) / 820);
        m += 0.10 * smooth01((120 - h) / 120);
        m = clamp(m, 0, 1);
      }
      orig[i] = h;
      moist[i] = m;
    }
  }
  nudgePeaks(orig, peaks);
  return { orig: orig, moist: moist, hash: hashF32(orig), macro: macro };
}

function MinHeap(cap) {
  this.idx = new Int32Array(cap);
  this.key = new Float32Array(cap);
  this.size = 0;
}

MinHeap.prototype.push = function (i, k) {
  let p = this.size++;
  this.idx[p] = i;
  this.key[p] = k;
  while (p > 0) {
    const q = (p - 1) >> 1;
    if (this.key[q] <= this.key[p]) break;
    const ti = this.idx[q], tk = this.key[q];
    this.idx[q] = this.idx[p]; this.key[q] = this.key[p];
    this.idx[p] = ti; this.key[p] = tk;
    p = q;
  }
};

MinHeap.prototype.pop = function () {
  const top = this.idx[0];
  const last = --this.size;
  if (last > 0) {
    this.idx[0] = this.idx[last];
    this.key[0] = this.key[last];
    let p = 0;
    for (;;) {
      const l = p * 2 + 1, r = l + 1;
      let m = p;
      if (l < last && this.key[l] < this.key[m]) m = l;
      if (r < last && this.key[r] < this.key[m]) m = r;
      if (m === p) break;
      const ti = this.idx[m], tk = this.key[m];
      this.idx[m] = this.idx[p]; this.key[m] = this.key[p];
      this.idx[p] = ti; this.key[p] = tk;
      p = m;
    }
  }
  return top;
};

function buildHydrology(orig) {
  const filled = new Float32Array(N);
  const down = new Int32Array(N);
  const visited = new Uint8Array(N);
  const order = new Int32Array(N);
  down.fill(-1);
  let norder = 0;
  const heap = new MinHeap(N + 16);
  for (let i = 0; i < N; i++) {
    if (orig[i] <= 0) {
      visited[i] = 1;
      filled[i] = 0;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (orig[i] > 0) continue;
      let coast = false;
      if (x > 0 && orig[i - 1] > 0) coast = true;
      if (x < W - 1 && orig[i + 1] > 0) coast = true;
      if (y > 0 && orig[i - W] > 0) coast = true;
      if (y < H - 1 && orig[i + W] > 0) coast = true;
      if (coast) heap.push(i, 0);
    }
  }
  for (let x = 0; x < W; x++) {
    const a = x, b = (H - 1) * W + x;
    if (orig[a] > 0 && !visited[a]) { visited[a] = 1; filled[a] = orig[a]; heap.push(a, orig[a]); }
    if (orig[b] > 0 && !visited[b]) { visited[b] = 1; filled[b] = orig[b]; heap.push(b, orig[b]); }
  }
  for (let y = 0; y < H; y++) {
    const a = y * W, b = y * W + W - 1;
    if (orig[a] > 0 && !visited[a]) { visited[a] = 1; filled[a] = orig[a]; heap.push(a, orig[a]); }
    if (orig[b] > 0 && !visited[b]) { visited[b] = 1; filled[b] = orig[b]; heap.push(b, orig[b]); }
  }
  while (heap.size > 0) {
    const u = heap.pop();
    if (orig[u] > 0) {
      const ux = u % W, uy = (u / W) | 0;
      let best = -1, bestH = Infinity;
      for (let k = 0; k < 8; k++) {
        const nx = ux + DX[k], ny = uy + DY[k];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const v = ny * W + nx;
        if (!visited[v]) continue;
        const f = filled[v];
        if (f < bestH - 0.000001 || (Math.abs(f - bestH) <= 0.000001 && (best < 0 || v < best))) {
          bestH = f;
          best = v;
        }
      }
      down[u] = best;
      order[norder++] = u;
    }
    const ux = u % W, uy = (u / W) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = ux + DX[k], ny = uy + DY[k];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const v = ny * W + nx;
      if (visited[v]) continue;
      visited[v] = 1;
      const fv = orig[v] > filled[u] + EPS ? orig[v] : filled[u] + EPS;
      filled[v] = fv;
      heap.push(v, fv);
    }
  }
  const lake = new Uint8Array(N);
  let lakeCells = 0, maxDepth = 0, minFill = Infinity;
  for (let i = 0; i < N; i++) {
    if (orig[i] <= 0) continue;
    const d = filled[i] - orig[i];
    if (d > LAKE_MIN) {
      lake[i] = 1;
      lakeCells++;
      if (d > maxDepth) maxDepth = d;
      if (filled[i] < minFill) minFill = filled[i];
    }
  }
  const seen = new Uint8Array(N);
  const stack = new Int32Array(N);
  let lakeComp = 0, lakeNoOutlet = 0, lakeOutlets = 0;
  for (let i = 0; i < N; i++) {
    if (!lake[i] || seen[i]) continue;
    lakeComp++;
    let sp = 0, outlets = 0;
    stack[sp++] = i;
    seen[i] = 1;
    while (sp > 0) {
      const u = stack[--sp];
      const d = down[u];
      if (d < 0 || !lake[d]) outlets++;
      const ux = u % W, uy = (u / W) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = ux + DX[k], ny = uy + DY[k];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const v = ny * W + nx;
        if (lake[v] && !seen[v]) {
          seen[v] = 1;
          stack[sp++] = v;
        }
      }
    }
    lakeOutlets += outlets;
    if (outlets === 0) lakeNoOutlet++;
  }
  const acc = new Float32Array(N);
  for (let i = 0; i < N; i++) if (orig[i] > 0) acc[i] = 1;
  for (let k = norder - 1; k >= 0; k--) {
    const u = order[k];
    const d = down[u];
    if (d >= 0) acc[d] += acc[u];
  }
  const river = new Uint8Array(N);
  const stream = new Uint8Array(N);
  let riverCells = 0, streamCells = 0, maxAcc = 0, highWater = 0;
  for (let i = 0; i < N; i++) {
    if (orig[i] <= 0 || lake[i]) continue;
    const a = acc[i];
    if (a > maxAcc) maxAcc = a;
    const streamMin = orig[i] > 500 ? 60 : STREAM_MIN;
    if (a >= RIVER_MIN) {
      river[i] = 1;
      riverCells++;
      if (orig[i] > 500) highWater++;
    } else if (a >= streamMin) {
      stream[i] = 1;
      streamCells++;
      if (orig[i] > 500) highWater++;
    }
  }
  const upRiver = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    if (!river[i]) continue;
    const d = down[i];
    if (d >= 0) upRiver[d]++;
  }
  let confluences = 0;
  for (let i = 0; i < N; i++) if (upRiver[i] >= 2) confluences++;
  const basin = new Uint8Array(N);
  for (let k = 0; k < norder; k++) {
    const u = order[k];
    const d = down[u];
    if (d >= 0 && orig[d] > 0) {
      basin[u] = basin[d];
    } else {
      const ux = u % W, uy = (u / W) | 0;
      const ang = Math.atan2(uy - H * 0.5, ux - W * 0.5);
      basin[u] = 1 + (((Math.floor((ang + Math.PI) / (Math.PI * 2) * 8) % 8) + 8) % 8);
    }
  }
  const dSea = new Uint16Array(N);
  dSea.fill(65535);
  const queue = new Int32Array(N);
  let head = 0, tail = 0;
  for (let i = 0; i < N; i++) {
    if (orig[i] <= 0) { dSea[i] = 0; queue[tail++] = i; }
  }
  while (head < tail) {
    const u = queue[head++];
    const nd = dSea[u] + 1;
    const ux = u % W, uy = (u / W) | 0;
    if (ux > 0 && dSea[u - 1] > nd) { dSea[u - 1] = nd; queue[tail++] = u - 1; }
    if (ux < W - 1 && dSea[u + 1] > nd) { dSea[u + 1] = nd; queue[tail++] = u + 1; }
    if (uy > 0 && dSea[u - W] > nd) { dSea[u - W] = nd; queue[tail++] = u - W; }
    if (uy < H - 1 && dSea[u + W] > nd) { dSea[u + W] = nd; queue[tail++] = u + W; }
  }
  const slope = new Float32Array(N);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (orig[i] <= 0) continue;
      const h = orig[i];
      let s = 0;
      if (x > 0) s = Math.max(s, Math.abs(h - orig[i - 1]));
      if (x < W - 1) s = Math.max(s, Math.abs(h - orig[i + 1]));
      if (y > 0) s = Math.max(s, Math.abs(h - orig[i - W]));
      if (y < H - 1) s = Math.max(s, Math.abs(h - orig[i + W]));
      slope[i] = s / CELL_M;
    }
  }
  const adjLake = new Uint8Array(N);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (lake[i]) continue;
      let near = 0;
      for (let k = 0; k < 8; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        if (lake[ny * W + nx]) { near = 1; break; }
      }
      adjLake[i] = near;
    }
  }
  const dWater = new Uint16Array(N);
  dWater.fill(65535);
  head = 0;
  tail = 0;
  for (let i = 0; i < N; i++) {
    if (orig[i] <= 0 || lake[i] || river[i] || stream[i]) {
      dWater[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const u = queue[head++];
    const nd = dWater[u] + 1;
    const ux = u % W, uy = (u / W) | 0;
    if (ux > 0 && dWater[u - 1] > nd) { dWater[u - 1] = nd; queue[tail++] = u - 1; }
    if (ux < W - 1 && dWater[u + 1] > nd) { dWater[u + 1] = nd; queue[tail++] = u + 1; }
    if (uy > 0 && dWater[u - W] > nd) { dWater[u - W] = nd; queue[tail++] = u - W; }
    if (uy < H - 1 && dWater[u + W] > nd) { dWater[u + W] = nd; queue[tail++] = u + W; }
  }
  return {
    filled: filled, down: down, order: order, norder: norder,
    lake: lake, lakeComp: lakeComp, lakeCells: lakeCells,
    lakeNoOutlet: lakeNoOutlet, lakeOutlets: lakeOutlets,
    lakeMaxDepth: maxDepth, lakeMinFill: minFill,
    acc: acc, river: river, stream: stream,
    riverCells: riverCells, streamCells: streamCells,
    maxAcc: maxAcc, highWater: highWater, confluences: confluences,
    basin: basin, dSea: dSea, dWater: dWater, slope: slope, adjLake: adjLake
  };
}

function buildBiomes(orig, moist, hyd) {
  const biome = new Uint8Array(N);
  const counts = new Uint32Array(9);
  for (let i = 0; i < N; i++) {
    const h = orig[i];
    let b;
    if (h <= 0) b = 0;
    else if (hyd.lake[i]) b = 1;
    else if (hyd.river[i] || hyd.stream[i]) b = 2;
    else if (h < 90 && (hyd.dSea[i] <= 2 || hyd.adjLake[i])) b = 3;
    else if (h >= 900) b = 7;
    else if (hyd.slope[i] > 0.55 || h >= 700) b = 6;
    else if (h < 100 && hyd.slope[i] < 0.10 && moist[i] > 0.55 && hyd.dWater[i] <= 8) b = 8;
    else if (h < 700 && hyd.slope[i] < 0.50 && moist[i] > 0.50) b = 5;
    else b = 4;
    biome[i] = b;
    counts[b]++;
  }
  return { biome: biome, counts: counts };
}

function snapPeaks(orig, defs) {
  const out = [];
  for (let p = 0; p < defs.length; p++) {
    const P = defs[p];
    const cx = Math.round(P.x * (W - 1)), cy = Math.round(P.y * (H - 1));
    let best = -1, bh = -1;
    for (let y = Math.max(0, cy - 18); y <= Math.min(H - 1, cy + 18); y++) {
      for (let x = Math.max(0, cx - 18); x <= Math.min(W - 1, cx + 18); x++) {
        const i = y * W + x;
        if (orig[i] > bh) { bh = orig[i]; best = i; }
      }
    }
    out.push({
      name: P.name, defX: cx, defY: cy, x: best % W, y: (best / W) | 0,
      i: best, h: orig[best]
    });
  }
  return out;
}

function buildWorld(seed) {
  const hgt = buildHeight(seed);
  const hyd = buildHydrology(hgt.orig);
  const bio = buildBiomes(hgt.orig, hgt.moist, hyd);
  const peaks = snapPeaks(hgt.orig, hgt.macro.peaks);
  const sites = buildSites(seed, hgt.macro, hgt.orig, hgt.moist, hyd, bio.biome);
  return {
    seed: seed, W: W, H: H, N: N, cellM: CELL_M, maxH: MAX_H,
    height: hgt.orig, moisture: hgt.moist, hash: hgt.hash,
    filled: hyd.filled, down: hyd.down, order: hyd.order, norder: hyd.norder,
    lake: hyd.lake, acc: hyd.acc, river: hyd.river, stream: hyd.stream,
    basin: hyd.basin, dSea: hyd.dSea, dWater: hyd.dWater, slope: hyd.slope,
    adjLake: hyd.adjLake,
    biome: bio.biome, biomeCounts: bio.counts, peaks: peaks,
    sites: sites.sites, nations: sites.nations, capitals: sites.capitals,
    hydStats: {
      lakeComp: hyd.lakeComp, lakeCells: hyd.lakeCells,
      lakeNoOutlet: hyd.lakeNoOutlet, lakeOutlets: hyd.lakeOutlets,
      lakeMaxDepth: hyd.lakeMaxDepth, lakeMinFill: hyd.lakeMinFill,
      riverCells: hyd.riverCells, streamCells: hyd.streamCells,
      maxAcc: hyd.maxAcc, highWater: hyd.highWater,
      confluences: hyd.confluences
    }
  };
}

function buildTierAlloc(seed) {
  const alloc = TIERS.map(function (t) { return [t.count, t.count, t.count]; });
  const rnd = mulberry32((seed * 40503 + 17) >>> 0);
  const swaps = 6 + Math.floor(rnd() * 6);
  for (let it = 0; it < swaps; it++) {
    const t1 = 1 + Math.floor(rnd() * (TIERS.length - 1));
    const t2 = 1 + Math.floor(rnd() * (TIERS.length - 1));
    if (t2 === t1) continue;
    const n1 = Math.floor(rnd() * 3);
    const n2 = Math.floor(rnd() * 3);
    if (n2 === n1) continue;
    if (alloc[t1][n1] <= 0 || alloc[t2][n2] <= 0) continue;
    alloc[t1][n1]--; alloc[t1][n2]++;
    alloc[t2][n2]--; alloc[t2][n1]++;
  }
  return alloc;
}

function buildSites(seed, macro, orig, moist, hyd, biome) {
  function siteOk(i) {
    const b = biome[i];
    return orig[i] > 2.4 && orig[i] <= 480 && !hyd.lake[i] &&
      hyd.slope[i] <= 0.30 && (b === 3 || b === 4 || b === 5);
  }
  function keepOk(i) {
    const b = biome[i];
    return orig[i] > 2.4 && orig[i] <= 780 && !hyd.lake[i] &&
      hyd.slope[i] <= 0.35 && (b === 3 || b === 4 || b === 5);
  }
  function dist2(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y;
    return dx * dx + dy * dy;
  }
  const cands = [];
  for (let gy = 2; gy < H - 2; gy += 5) {
    for (let gx = 2; gx < W - 2; gx += 5) {
      const jx = Math.floor(hash2(gx, gy, seed * 31 + 7) * 5);
      const jy = Math.floor(hash2(gx + 17, gy + 29, seed * 53 + 11) * 5);
      const x = gx + jx, y = gy + jy;
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      const i = y * W + x;
      if (!siteOk(i)) continue;
      let nearAcc = 0;
      for (let dy = -3; dy <= 3; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -3; dx <= 3; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= W) continue;
          const a = hyd.acc[yy * W + xx];
          if (a > nearAcc) nearAcc = a;
        }
      }
      const h = orig[i], sl = hyd.slope[i];
      const river = clamp(nearAcc / 16000, 0, 1);
      const coast = 1 - clamp(hyd.dSea[i] / 20, 0, 1);
      const flat = 1 - clamp(sl / 0.22, 0, 1);
      const low = clamp((260 - h) / 260, 0, 1);
      const soil = clamp((moist[i] - 0.20) / 0.80, 0, 1);
      const jit = hash2(x, y, seed * 131 + 19) - 0.5;
      cands.push({
        id: cands.length, x: x, y: y, i: i, h: h, nation: 0,
        urban: 2.1 * river + 1.5 * coast + 1.6 * flat + 0.8 * low + 0.6 * jit,
        mixed: 1.1 * flat + 1.15 * river + 0.45 * coast + 0.4 * soil + 0.3 * low + 0.5 * jit,
        rural: 1.6 * flat + 0.65 * river + 0.55 * soil + 0.35 * low + 0.7 * jit
      });
    }
  }
  const byUrban = cands.slice().sort((a, b) => (b.urban - a.urban) || (a.i - b.i));
  const byMixed = cands.slice().sort((a, b) => (b.mixed - a.mixed) || (a.i - b.i));
  const byRural = cands.slice().sort((a, b) => (b.rural - a.rural) || (a.i - b.i));
  const caps = [null, null, null];
  const off = hash2(seed, 911, seed * 7 + 3) * Math.PI * 2;
  const cxw = macro.cx * (W - 1), cyw = macro.cy * (H - 1);
  for (let k = 0; k < byUrban.length; k++) {
    const c = byUrban[k];
    let a = Math.atan2(c.y - cyw, c.x - cxw) - off;
    a %= Math.PI * 2;
    if (a < 0) a += Math.PI * 2;
    const s = Math.floor(a / (Math.PI * 2) * 3);
    if (s >= 0 && s < 3 && caps[s] === null) {
      let ok = true;
      for (let q = 0; q < 3; q++) {
        if (caps[q] && dist2(c, caps[q]) < 160 * 160) { ok = false; break; }
      }
      if (ok) caps[s] = c;
    }
    if (caps[0] && caps[1] && caps[2]) break;
  }
  for (let s = 0; s < 3; s++) {
    if (caps[s]) continue;
    for (let k = 0; k < byUrban.length; k++) {
      if (caps.indexOf(byUrban[k]) >= 0) continue;
      caps[s] = byUrban[k];
      break;
    }
  }
  for (let c = 0; c < cands.length; c++) {
    const C = cands[c];
    let best = 0, bd = dist2(C, caps[0]);
    for (let n = 1; n < 3; n++) {
      const d = dist2(C, caps[n]);
      if (d < bd) { bd = d; best = n; }
    }
    C.nation = best;
  }
  const placed = [];
  const used = new Uint8Array(cands.length);
  function addSite(c, n, t) {
    const r = t.r;
    let hi = c.i, hx = c.x, hy = c.y, hh = c.h;
    for (let dy = -r; dy <= r; dy++) {
      const yy = c.y + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const xx = c.x + dx;
        if (xx < 0 || xx >= W) continue;
        const j = yy * W + xx;
        if (orig[j] <= hh || !keepOk(j)) continue;
        hh = orig[j]; hi = j; hx = xx; hy = yy;
      }
    }
    placed.push({
      id: placed.length, tier: t.id, tierKey: t.key, tierName: t.name,
      nation: n, x: c.x, y: c.y, i: c.i, h: c.h,
      highX: hx, highY: hy, highI: hi, highH: hh, keep: t.keep,
      urban: c.urban, mixed: c.mixed, rural: c.rural
    });
  }
  function place(n, t, list, target) {
    let count = 0;
    const relax = [1, 0.85, 0.7, 0.55, 0.4, 0.28, 0.16];
    for (let r = 0; r < relax.length && count < target; r++) {
      const md = t.min * relax[r];
      for (let k = 0; k < list.length && count < target; k++) {
        const c = list[k];
        if (used[c.id] || c.nation !== n) continue;
        let ok = true;
        if (md > 0) {
          for (let p = 0; p < placed.length; p++) {
            if (dist2(c, placed[p]) < md * md) { ok = false; break; }
          }
        }
        if (!ok) continue;
        used[c.id] = 1;
        addSite(c, n, t);
        count++;
      }
    }
    for (let k = 0; k < list.length && count < target; k++) {
      const c = list[k];
      if (used[c.id] || c.nation !== n) continue;
      used[c.id] = 1;
      addSite(c, n, t);
      count++;
    }
  }
  const alloc = buildTierAlloc(seed);
  for (let t = 0; t < TIERS.length; t++) {
    for (let n = 0; n < 3; n++) {
      if (t === 0) {
        used[caps[n].id] = 1;
        addSite(caps[n], n, TIERS[0]);
      } else {
        const list = TIERS[t].score === 'urban' ? byUrban :
          TIERS[t].score === 'mixed' ? byMixed : byRural;
        place(n, TIERS[t], list, alloc[t][n]);
      }
    }
  }
  const capitals = [];
  for (let n = 0; n < 3; n++) {
    for (let s = 0; s < placed.length; s++) {
      if (placed[s].nation === n && placed[s].tier === 0) {
        capitals[n] = placed[s].id;
        break;
      }
    }
  }
  return { sites: placed, nations: NATIONS, capitals: capitals };
}

function selfTest(world) {
  const out = [];
  let ok = true;
  function add(name, pass, detail) {
    if (!pass) ok = false;
    out.push((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
  }
  const h = world.height;
  let minH = Infinity, maxH = -Infinity, land = 0, landSum = 0;
  for (let i = 0; i < N; i++) {
    const v = h[i];
    if (v > 0) {
      land++;
      landSum += v;
      if (v < minH) minH = v;
    }
    if (v > maxH) maxH = v;
  }
  const landFrac = land / N;
  add('Höhe 0..1200', maxH >= 1000 && maxH <= MAX_H + 0.001 && minH >= 1,
    'min ' + minH.toFixed(1) + ' max ' + maxH.toFixed(1));
  add('Landfläche', landFrac > 0.35 && landFrac < 0.80, (landFrac * 100).toFixed(1) + '%');
  add('Mittlere Landhöhe plausibel', landSum / land > 80 && landSum / land < 500,
    (landSum / land).toFixed(0) + ' m');
  const again = buildHeight(world.seed);
  add('Höhe deterministisch', again.hash === world.hash, world.hash.toString(16));
  let badDown = 0, badUp = 0, riverUp = 0, badFill = 0;
  for (let i = 0; i < N; i++) {
    if (h[i] <= 0) continue;
    if (world.filled[i] < h[i] - 0.001) badFill++;
    const d = world.down[i];
    if (d < 0) { badDown++; continue; }
    if (world.filled[d] > world.filled[i] + 0.0001) badUp++;
    if (world.river[i] && world.filled[d] >= world.filled[i] - 0.000001) riverUp++;
  }
  add('Jede Landzelle hat Fließrichtung', badDown === 0, badDown + ' ohne');
  add('Kein Wasser bergauf', badUp === 0 && badFill === 0, badUp + ' auf / ' + badFill + ' unter');
  add('Höhe entlang Fluss fallend', riverUp === 0, riverUp + ' Verstöße');
  add('Seen gefüllt', world.hydStats.lakeCells > 0 && world.hydStats.lakeMaxDepth > 1,
    world.hydStats.lakeComp + ' Seen / ' + world.hydStats.lakeCells + ' Zellen');
  add('Jeder See hat Auslauf', world.hydStats.lakeNoOutlet === 0,
    world.hydStats.lakeOutlets + ' Ausläufe');
  const terminal = new Int32Array(N);
  terminal.fill(-1);
  for (let i = 0; i < N; i++) if (h[i] <= 0) terminal[i] = i;
  for (let k = 0; k < world.norder; k++) {
    const u = world.order[k];
    const d = world.down[u];
    if (d < 0) terminal[u] = u;
    else if (h[d] <= 0) terminal[u] = d;
    else terminal[u] = terminal[d] >= 0 ? terminal[d] : u;
  }
  let riverBad = 0, landBad = 0;
  for (let i = 0; i < N; i++) {
    if (h[i] <= 0) continue;
    if (terminal[i] < 0 || h[terminal[i]] > 0) landBad++;
    if (world.river[i] && (terminal[i] < 0 || h[terminal[i]] > 0)) riverBad++;
  }
  add('Jeder Fluss endet in See/Meer', riverBad === 0 && landBad === 0,
    landBad + ' Land / ' + riverBad + ' Fluss');
  const basins = new Uint8Array(9);
  let noBasin = 0;
  for (let i = 0; i < N; i++) {
    if (h[i] <= 0) continue;
    if (world.basin[i] === 0) noBasin++;
    basins[world.basin[i]] = 1;
  }
  let basinCount = 0;
  for (let b = 1; b < 9; b++) basinCount += basins[b];
  add('Wasserscheiden', basinCount >= 2 && noBasin === 0, basinCount + ' Becken');
  add('Flussnetz', world.hydStats.riverCells > 200 && world.hydStats.streamCells > 0,
    world.hydStats.riverCells + ' Fluss / ' + world.hydStats.streamCells + ' Bach');
  add('Zusammenflüsse', world.hydStats.confluences > 0,
    world.hydStats.confluences + ' Knoten');
  add('Bäche aus den Bergen', world.hydStats.highWater > 0,
    world.hydStats.highWater + ' Zellen > 500 m');
  const nationCount = [0, 0, 0];
  const tierCount = [0, 0, 0, 0, 0, 0, 0];
  let badSite = 0, badHigh = 0;
  for (let s = 0; s < world.sites.length; s++) {
    const S = world.sites[s];
    nationCount[S.nation]++;
    tierCount[S.tier]++;
    if (h[S.i] <= 0 || world.lake[S.i] || h[S.i] > 480) badSite++;
    const b = world.biome[S.highI];
    if (h[S.highI] + 0.001 < S.h || world.lake[S.highI] ||
        world.slope[S.highI] > 0.36 || (b !== 3 && b !== 4 && b !== 5)) badHigh++;
  }
  add('3 Nationen', world.nations.length === 3, world.nations.map((n) => n.name).join(', '));
  add('~90 Siedlungen', world.sites.length === 90 && nationCount.every((n) => n === 30),
    world.sites.length + ' / ' + nationCount.join('+'));
  const tierWant = TIERS.map((t) => t.count);
  add('Tier-Verteilung', tierCount.every((n, i) => n === tierWant[i] * 3),
    tierCount.join('/'));
  add('Siedlungen bebaubar', badSite === 0, badSite + ' ungültig');
  add('Höchste bebaubare Burg-/Kathedralzelle', badHigh === 0, badHigh + ' ungültig');
  let peakMax = 0, peakBad = 0;
  for (let p = 0; p < world.peaks.length; p++) {
    const P = world.peaks[p];
    if (P.h > peakMax) peakMax = P.h;
    if (P.h < 900) peakBad++;
  }
  add('Gipfel markiert', world.peaks.length >= 3 && world.peaks.length <= 8 &&
    peakBad === 0 && peakMax >= 1150,
    peakMax.toFixed(0) + ' m / ' + world.peaks.length);
  let waterBad = 0, sandBad = 0, snowBad = 0, swampBad = 0, rockBad = 0, forestBad = 0;
  const wantBiome = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < N; i++) {
    const b = world.biome[i], v = h[i];
    wantBiome[b]++;
    if (b === 0 && v > 0) waterBad++;
    if (b === 1 && !world.lake[i]) waterBad++;
    if (b === 2 && !(world.river[i] || world.stream[i])) waterBad++;
    if (v <= 0 && b !== 0) waterBad++;
    if (world.lake[i] && b !== 1) waterBad++;
    if ((world.river[i] || world.stream[i]) && b !== 2) waterBad++;
    if (b === 3 && !(v < 90 && (world.dSea[i] <= 2 || world.adjLake[i]))) sandBad++;
    if (b === 7 && v < 900) snowBad++;
    if (b === 8 && !(v < 100 && world.slope[i] < 0.10 &&
      world.moisture[i] > 0.55 && world.dWater[i] <= 8)) swampBad++;
    if (b === 6 && !(world.slope[i] > 0.55 || v >= 700)) rockBad++;
    if (b === 5 && !(v < 700 && world.slope[i] < 0.50 && world.moisture[i] > 0.50)) forestBad++;
  }
  let biomeMissing = 0;
  for (let b = 0; b < 9; b++) if (wantBiome[b] === 0) biomeMissing++;
  add('Biome vorhanden', biomeMissing === 0,
    wantBiome.slice(0, 9).join('/'));
  add('Wasser nur aus Hydrologie', waterBad === 0, waterBad + ' falsch');
  add('Sand am Wasser', sandBad === 0, sandBad + ' falsch');
  add('Schnee nur hoch', snowBad === 0, snowBad + ' falsch');
  add('Sumpf tief und feucht', swampBad === 0, swampBad + ' falsch');
  add('Fels steil oder hoch', rockBad === 0, rockBad + ' falsch');
  add('Wald feucht und nicht hoch', forestBad === 0, forestBad + ' falsch');
  const maxAcc = world.hydStats.maxAcc;
  add('Akkumulation', maxAcc > 5000, maxAcc.toFixed(0) + ' Zellen');
  return { ok: ok, lines: out };
}

root.WORLD_GEN = {
  W: W, H: H, N: N, CELL_M: CELL_M, MAX_H: MAX_H,
  TIERS: TIERS, NATIONS: NATIONS, PEAK_NAMES: PEAK_NAMES,
  STREAM_MIN: STREAM_MIN, RIVER_MIN: RIVER_MIN,
  makeMacro: makeMacro, ellipseDist: ellipseDist,
  buildHeight: buildHeight, buildHydrology: buildHydrology,
  buildBiomes: buildBiomes, buildSites: buildSites, buildWorld: buildWorld,
  selfTest: selfTest, hashF32: hashF32, makeNoise: makeNoise,
  clamp: clamp, smooth01: smooth01
};

})(typeof window !== 'undefined' ? window : globalThis);
