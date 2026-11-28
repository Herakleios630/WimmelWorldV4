(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_NODES = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BASE_RES = 1024;
  const BASE_RADIUS = 2;
  const K = 30;
  const COLLINEAR_EPS = 1e-9;
  const ORIENT_EPS = 1e-9;
  const INCIRCLE_EPS = 1e-6;
  const HINT_CELLS = 64;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mixSeed(seed, res, radius) {
    let h = seed >>> 0;
    h = Math.imul(h ^ (res >>> 0), 0x9e3779b1) >>> 0;
    h = Math.imul(h ^ (Math.round(radius * 1000) >>> 0), 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  }

  function defaultRadius(res) {
    return BASE_RADIUS * res / BASE_RES;
  }

  function resolveRadius(radius, res) {
    const r = Number(radius);
    if (isFinite(r) && r > 0) return r;
    return defaultRadius(res);
  }

  function poisson(seed, res, radius) {
    const rng = mulberry32(mixSeed(seed, res, radius));
    const cell = radius / Math.SQRT2;
    const gw = Math.max(1, Math.ceil(res / cell));
    const gh = gw;
    const grid = new Int32Array(gw * gh).fill(-1);
    const nodes = [];
    const active = [];

    function add(x, y) {
      const id = nodes.length;
      nodes.push({ x: x, y: y });
      active.push(id);
      grid[Math.floor(y / cell) * gw + Math.floor(x / cell)] = id;
    }

    function free(x, y) {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      const x0 = Math.max(0, gx - 2);
      const x1 = Math.min(gw - 1, gx + 2);
      const y0 = Math.max(0, gy - 2);
      const y1 = Math.min(gh - 1, gy + 2);
      for (let yy = y0; yy <= y1; yy++) {
        const row = yy * gw;
        for (let xx = x0; xx <= x1; xx++) {
          const id = grid[row + xx];
          if (id < 0) continue;
          const dx = nodes[id].x - x;
          const dy = nodes[id].y - y;
          if (dx * dx + dy * dy < radius * radius) return false;
        }
      }
      return true;
    }

    add(rng() * res, rng() * res);
    while (active.length) {
      const ai = Math.floor(rng() * active.length);
      const p = nodes[active[ai]];
      let found = false;
      for (let k = 0; k < K; k++) {
        const angle = rng() * Math.PI * 2;
        const dist = radius * (1 + rng());
        const x = p.x + Math.cos(angle) * dist;
        const y = p.y + Math.sin(angle) * dist;
        if (x < 0 || y < 0 || x >= res || y >= res) continue;
        if (!free(x, y)) continue;
        add(x, y);
        found = true;
        break;
      }
      if (!found) {
        active[ai] = active[active.length - 1];
        active.pop();
      }
    }
    return nodes;
  }

  function* triangulateGen(nodes, res) {
    const n = nodes.length;
    const total = n + 3;
    const xs = new Float64Array(total);
    const ys = new Float64Array(total);
    for (let i = 0; i < n; i++) {
      xs[i] = nodes[i].x;
      ys[i] = nodes[i].y;
    }
    const mid = res / 2;
    xs[n] = mid - 20 * res;
    ys[n] = mid - res;
    xs[n + 1] = mid;
    ys[n + 1] = mid + 20 * res;
    xs[n + 2] = mid + 20 * res;
    ys[n + 2] = mid - res;

    let cap = Math.max(1024, n * 3 + 8);
    let va = new Int32Array(cap);
    let vb = new Int32Array(cap);
    let vc = new Int32Array(cap);
    let na = new Int32Array(cap);
    let nb = new Int32Array(cap);
    let nc = new Int32Array(cap);
    let nextFree = new Int32Array(cap);
    let mark = new Int32Array(cap);
    let triCount = 0;
    let freeHead = -1;
    let stamp = 0;
    let badQueue = new Int32Array(4096);
    let newTri = new Int32Array(4096);
    let newA = new Int32Array(4096);
    let newB = new Int32Array(4096);
    let newOld = new Int32Array(4096);
    let newBad = new Int32Array(4096);
    const byStart = new Int32Array(total).fill(-1);
    const byEnd = new Int32Array(total).fill(-1);
    const touchedStart = new Int32Array(4096);
    const touchedEnd = new Int32Array(4096);
    const hint = new Int32Array(HINT_CELLS * HINT_CELLS).fill(-1);
    const hintScale = HINT_CELLS / res;
    let walkTri = -1;

    function grow(min) {
      let next = cap;
      while (next < min) next *= 2;
      const nva = new Int32Array(next);
      const nvb = new Int32Array(next);
      const nvc = new Int32Array(next);
      const nna = new Int32Array(next);
      const nnb = new Int32Array(next);
      const nnc = new Int32Array(next);
      const nnf = new Int32Array(next);
      const nmk = new Int32Array(next);
      nva.set(va.subarray(0, triCount));
      nvb.set(vb.subarray(0, triCount));
      nvc.set(vc.subarray(0, triCount));
      nna.set(na.subarray(0, triCount));
      nnb.set(nb.subarray(0, triCount));
      nnc.set(nc.subarray(0, triCount));
      nnf.set(nextFree.subarray(0, triCount));
      nmk.set(mark.subarray(0, triCount));
      va = nva;
      vb = nvb;
      vc = nvc;
      na = nna;
      nb = nnb;
      nc = nnc;
      nextFree = nnf;
      mark = nmk;
      cap = next;
    }

    function allocTri(a, b, c) {
      let t;
      if (freeHead >= 0) {
        t = freeHead;
        freeHead = nextFree[t];
      } else {
        if (triCount >= cap) grow(triCount + 1);
        t = triCount++;
      }
      va[t] = a;
      vb[t] = b;
      vc[t] = c;
      na[t] = -1;
      nb[t] = -1;
      nc[t] = -1;
      return t;
    }

    function orient(ax, ay, bx, by, cx, cy) {
      return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    }

    function inCircle(t, px, py) {
      const a = va[t];
      const b = vb[t];
      const c = vc[t];
      const ax = xs[a] - px;
      const ay = ys[a] - py;
      const bx = xs[b] - px;
      const by = ys[b] - py;
      const cx = xs[c] - px;
      const cy = ys[c] - py;
      const det = (ax * ax + ay * ay) * (bx * cy - by * cx)
        - (bx * bx + by * by) * (ax * cy - ay * cx)
        + (cx * cx + cy * cy) * (ax * by - ay * bx);
      return det > INCIRCLE_EPS;
    }

    function pushBad(t) {
      if (badQueue.length <= 0) badQueue = new Int32Array(4096);
      let q = badQueue;
      if (badQueueLength >= q.length) {
        q = new Int32Array(q.length * 2);
        q.set(badQueue);
        badQueue = q;
      }
      badQueue[badQueueLength++] = t;
    }

    function recordBoundary(a, b, bad, old) {
      if (boundaryCount >= newTri.length) {
        const next = newTri.length * 2;
        const nt = new Int32Array(next);
        const na2 = new Int32Array(next);
        const nb2 = new Int32Array(next);
        const no = new Int32Array(next);
        const nbad = new Int32Array(next);
        nt.set(newTri);
        na2.set(newA);
        nb2.set(newB);
        no.set(newOld);
        nbad.set(newBad);
        newTri = nt;
        newA = na2;
        newB = nb2;
        newOld = no;
        newBad = nbad;
      }
      newA[boundaryCount] = a;
      newB[boundaryCount] = b;
      newOld[boundaryCount] = old;
      newBad[boundaryCount] = bad;
      boundaryCount++;
    }

    let badQueueLength = 0;
    let boundaryCount = 0;

    function locate(px, py) {
      const hx = Math.min(HINT_CELLS - 1, Math.max(0, Math.floor(px * hintScale)));
      const hy = Math.min(HINT_CELLS - 1, Math.max(0, Math.floor(py * hintScale)));
      let t = hint[hy * HINT_CELLS + hx];
      if (t < 0 || va[t] < 0) t = walkTri;
      if (t < 0 || va[t] < 0) {
        for (let i = triCount - 1; i >= 0; i--) {
          if (va[i] >= 0) {
            t = i;
            break;
          }
        }
      }
      let limit = 20000;
      while (t >= 0 && limit-- > 0) {
        const a = va[t];
        const b = vb[t];
        const c = vc[t];
        const o0 = orient(xs[a], ys[a], xs[b], ys[b], px, py);
        const o1 = orient(xs[b], ys[b], xs[c], ys[c], px, py);
        const o2 = orient(xs[c], ys[c], xs[a], ys[a], px, py);
        if (o0 >= -ORIENT_EPS && o1 >= -ORIENT_EPS && o2 >= -ORIENT_EPS) return t;
        let next;
        if (o0 < 0) next = nc[t];
        else if (o1 < 0) next = na[t];
        else next = nb[t];
        if (next < 0) break;
        t = next;
      }
      for (let i = 0; i < triCount; i++) {
        if (va[i] < 0) continue;
        const a = va[i];
        const b = vb[i];
        const c = vc[i];
        const o0 = orient(xs[a], ys[a], xs[b], ys[b], px, py);
        const o1 = orient(xs[b], ys[b], xs[c], ys[c], px, py);
        const o2 = orient(xs[c], ys[c], xs[a], ys[a], px, py);
        if (o0 >= -ORIENT_EPS && o1 >= -ORIENT_EPS && o2 >= -ORIENT_EPS) return i;
      }
      return -1;
    }

    function replaceNeighbor(oldTri, from, to) {
      if (oldTri < 0) return;
      if (na[oldTri] === from) na[oldTri] = to;
      else if (nb[oldTri] === from) nb[oldTri] = to;
      else if (nc[oldTri] === from) nc[oldTri] = to;
    }

    walkTri = allocTri(n, n + 2, n + 1);

    for (let p = 0; p < n; p++) {
      if ((p & 4095) === 0) yield { phase: 'delaunay', progress: p / n };
      const px = xs[p];
      const py = ys[p];
      const start = locate(px, py);
      if (start < 0) continue;
      stamp++;
      if (stamp === 0x7fffffff) {
        mark.fill(0);
        stamp = 1;
      }
      badQueueLength = 0;
      boundaryCount = 0;
      mark[start] = stamp;
      pushBad(start);
      let qh = 0;
      while (qh < badQueueLength) {
        const t = badQueue[qh++];
        let next = nc[t];
        if (next >= 0 && mark[next] !== stamp && inCircle(next, px, py)) {
          mark[next] = stamp;
          pushBad(next);
        }
        next = na[t];
        if (next >= 0 && mark[next] !== stamp && inCircle(next, px, py)) {
          mark[next] = stamp;
          pushBad(next);
        }
        next = nb[t];
        if (next >= 0 && mark[next] !== stamp && inCircle(next, px, py)) {
          mark[next] = stamp;
          pushBad(next);
        }
      }
      for (let qi = 0; qi < badQueueLength; qi++) {
        const t = badQueue[qi];
        const a = va[t];
        const b = vb[t];
        const c = vc[t];
        let old = nc[t];
        if (old < 0 || mark[old] !== stamp) recordBoundary(a, b, t, old);
        old = na[t];
        if (old < 0 || mark[old] !== stamp) recordBoundary(b, c, t, old);
        old = nb[t];
        if (old < 0 || mark[old] !== stamp) recordBoundary(c, a, t, old);
      }
      let startTouch = 0;
      let endTouch = 0;
      for (let bi = 0; bi < boundaryCount; bi++) {
        const t = allocTri(newA[bi], newB[bi], p);
        newTri[bi] = t;
        const a = newA[bi];
        const b = newB[bi];
        byStart[a] = t;
        byEnd[b] = t;
        if (startTouch >= touchedStart.length) {
          const growTs = new Int32Array(touchedStart.length * 2);
          growTs.set(touchedStart);
          touchedStart = growTs;
        }
        if (endTouch >= touchedEnd.length) {
          const growTe = new Int32Array(touchedEnd.length * 2);
          growTe.set(touchedEnd);
          touchedEnd = growTe;
        }
        touchedStart[startTouch++] = a;
        touchedEnd[endTouch++] = b;
      }
      for (let bi = 0; bi < boundaryCount; bi++) {
        const t = newTri[bi];
        const a = newA[bi];
        const b = newB[bi];
        const old = newOld[bi];
        nc[t] = old;
        na[t] = byStart[b];
        nb[t] = byEnd[a];
        replaceNeighbor(old, newBad[bi], t);
      }
      for (let i = 0; i < startTouch; i++) byStart[touchedStart[i]] = -1;
      for (let i = 0; i < endTouch; i++) byEnd[touchedEnd[i]] = -1;
      for (let qi = 0; qi < badQueueLength; qi++) {
        const t = badQueue[qi];
        va[t] = -1;
        nextFree[t] = freeHead;
        freeHead = t;
      }
      if (boundaryCount > 0) {
        walkTri = newTri[0];
        hint[hyIndex(py) * HINT_CELLS + hxIndex(px)] = walkTri;
      }
    }

    function hxIndex(x) {
      const v = Math.floor(x * hintScale);
      return v < 0 ? 0 : (v >= HINT_CELLS ? HINT_CELLS - 1 : v);
    }

    function hyIndex(y) {
      const v = Math.floor(y * hintScale);
      return v < 0 ? 0 : (v >= HINT_CELLS ? HINT_CELLS - 1 : v);
    }

    const edgeSet = new Set();
    const triangles = [];
    function pushEdge(a, b) {
      if (a > b) {
        const t = a;
        a = b;
        b = t;
      }
      edgeSet.add(a * n + b);
    }
    for (let ti = 0; ti < triCount; ti++) {
      const oa = va[ti];
      if (oa < 0) continue;
      const ob = vb[ti];
      const oc = vc[ti];
      if (oa >= n || ob >= n || oc >= n) continue;
      let a = oa;
      let b = ob;
      let c = oc;
      let v;
      if (a > b) { v = a; a = b; b = v; }
      if (b > c) { v = b; b = c; c = v; }
      if (a > b) { v = a; a = b; b = v; }
      triangles.push([a, b, c]);
      pushEdge(oa, ob);
      pushEdge(ob, oc);
      pushEdge(oa, oc);
    }
    triangles.sort(function (p, q) {
      return p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
    });
    const keys = [];
    edgeSet.forEach(function (key) { keys.push(key); });
    keys.sort(function (a, b) { return a - b; });
    const edges = keys.map(function (key) {
      const a = Math.floor(key / n);
      return [a, key - a * n];
    });
    return { triangles: triangles, edges: edges };
  }

  function hashResult(seed, res, radius, nodes, edges) {
    let h = 0x811c9dc5 >>> 0;
    function mix(v) {
      h ^= (v >>> 0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    mix(seed);
    mix(res);
    mix(Math.round(radius * 1000));
    mix(nodes.length);
    mix(edges.length);
    for (let i = 0; i < nodes.length; i++) {
      mix(Math.round(nodes[i].x * 1000));
      mix(Math.round(nodes[i].y * 1000));
    }
    for (let i = 0; i < edges.length; i++) {
      mix(edges[i][0]);
      mix(edges[i][1]);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function* generateGen(seed, res, radius) {
    const size = Math.round(Number(res)) > 0 ? Math.round(Number(res)) : BASE_RES;
    const s = (Number(seed) >>> 0) || 1;
    const r = resolveRadius(radius, size);
    yield { phase: 'nodes', progress: 0 };
    const tNodes = performance.now();
    const nodes = poisson(s, size, r);
    const nodeMs = performance.now() - tNodes;
    yield { phase: 'delaunay', progress: 0 };
    const tDelaunay = performance.now();
    const t = yield* triangulateGen(nodes, size);
    const delaunayMs = performance.now() - tDelaunay;
    const hash = hashResult(s, size, r, nodes, t.edges);
    return {
      nodes: nodes,
      edges: t.edges,
      triangles: t.triangles,
      radius: r,
      seed: s,
      res: size,
      hash: hash,
      nodeMs: nodeMs,
      delaunayMs: delaunayMs,
      buildMs: nodeMs + delaunayMs,
    };
  }

  function generate(seed, res, radius) {
    const gen = generateGen(seed, res, radius);
    let step = gen.next();
    while (!step.done) step = gen.next();
    return step.value;
  }

  async function generateAsync(seed, res, radius, onProgress) {
    const gen = generateGen(seed, res, radius);
    let step = gen.next();
    while (!step.done) {
      if (onProgress) onProgress(step.value);
      await new Promise(function (resolve) { setTimeout(resolve, 0); });
      step = gen.next();
    }
    return step.value;
  }

  return { generate: generate, generateAsync: generateAsync, defaultRadius: defaultRadius };
});
