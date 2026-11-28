const { generate, defaultRadius } = require('./nodes.js');

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

const SEEDS = [7, 8];
const BUILD_LIMIT_MS = 60000;
const NODE_MIN = 140000;
const NODE_MAX = 200000;

function minDistanceOk(g) {
  const r = g.radius;
  const cell = r;
  const gw = Math.max(1, Math.ceil(g.res / cell));
  const gh = gw;
  const buckets = new Array(gw * gh);
  for (let i = 0; i < buckets.length; i++) buckets[i] = [];
  for (let i = 0; i < g.nodes.length; i++) {
    const p = g.nodes[i];
    const gi = Math.floor(p.y / cell) * gw + Math.floor(p.x / cell);
    buckets[gi].push(i);
  }
  const limit = r * r;
  const slack = 1e-9;
  for (let i = 0; i < g.nodes.length; i++) {
    const p = g.nodes[i];
    const gx = Math.floor(p.x / cell);
    const gy = Math.floor(p.y / cell);
    for (let yy = Math.max(0, gy - 1); yy <= Math.min(gh - 1, gy + 1); yy++) {
      for (let xx = Math.max(0, gx - 1); xx <= Math.min(gw - 1, gx + 1); xx++) {
        const list = buckets[yy * gw + xx];
        for (let k = 0; k < list.length; k++) {
          const j = list[k];
          if (j <= i) continue;
          const q = g.nodes[j];
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          if (dx * dx + dy * dy < limit - slack) return false;
        }
      }
    }
  }
  return true;
}

function orient(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(ax, ay, bx, by, px, py) {
  const eps = 1e-9;
  if (Math.abs(orient(ax, ay, bx, by, px, py)) > eps) return false;
  return px >= Math.min(ax, bx) - eps && px <= Math.max(ax, bx) + eps
    && py >= Math.min(ay, by) - eps && py <= Math.max(ay, by) + eps;
}

function intersects(a, b, c, d) {
  const d1 = orient(c.x, c.y, d.x, d.y, a.x, a.y);
  const d2 = orient(c.x, c.y, d.x, d.y, b.x, b.y);
  const d3 = orient(a.x, a.y, b.x, b.y, c.x, c.y);
  const d4 = orient(a.x, a.y, b.x, b.y, d.x, d.y);
  const eps = 1e-9;
  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps))
    && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) return true;
  if (Math.abs(d1) <= eps && onSegment(c.x, c.y, d.x, d.y, a.x, a.y)) return true;
  if (Math.abs(d2) <= eps && onSegment(c.x, c.y, d.x, d.y, b.x, b.y)) return true;
  if (Math.abs(d3) <= eps && onSegment(a.x, a.y, b.x, b.y, c.x, c.y)) return true;
  if (Math.abs(d4) <= eps && onSegment(a.x, a.y, b.x, b.y, d.x, d.y)) return true;
  return false;
}

function crossingOk(g) {
  const cell = Math.max(8, g.radius * 4);
  const gw = Math.max(1, Math.ceil(g.res / cell));
  const gh = gw;
  const cells = new Map();
  for (let ei = 0; ei < g.edges.length; ei++) {
    const e = g.edges[ei];
    const a = g.nodes[e[0]];
    const b = g.nodes[e[1]];
    const x0 = Math.max(0, Math.min(gw - 1, Math.floor(Math.min(a.x, b.x) / cell)));
    const x1 = Math.max(0, Math.min(gw - 1, Math.floor(Math.max(a.x, b.x) / cell)));
    const y0 = Math.max(0, Math.min(gh - 1, Math.floor(Math.min(a.y, b.y) / cell)));
    const y1 = Math.max(0, Math.min(gh - 1, Math.floor(Math.max(a.y, b.y) / cell)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const key = y * gw + x;
        let list = cells.get(key);
        if (!list) {
          list = [];
          cells.set(key, list);
        }
        list.push(ei);
      }
    }
  }
  for (const list of cells.values()) {
    for (let i = 0; i < list.length; i++) {
      const e1 = g.edges[list[i]];
      const a = g.nodes[e1[0]];
      const b = g.nodes[e1[1]];
      for (let j = i + 1; j < list.length; j++) {
        const e2 = g.edges[list[j]];
        if (e1[0] === e2[0] || e1[0] === e2[1] || e1[1] === e2[0] || e1[1] === e2[1]) continue;
        const c = g.nodes[e2[0]];
        const d = g.nodes[e2[1]];
        if (intersects(a, b, c, d)) return false;
      }
    }
  }
  return true;
}

function directionOk(g) {
  const bins = 12;
  const hist = new Array(bins).fill(0);
  const tol = Math.sin(Math.PI / 180);
  let axis = 0;
  let exact = 0;
  for (let i = 0; i < g.edges.length; i++) {
    const a = g.nodes[g.edges[i][0]];
    const b = g.nodes[g.edges[i][1]];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) continue;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax === 0 || ay === 0) exact++;
    if (Math.min(ax, ay) <= len * tol) axis++;
    let ang = Math.atan2(dy, dx);
    if (ang < 0) ang += Math.PI;
    if (ang >= Math.PI) ang -= Math.PI;
    hist[Math.min(bins - 1, Math.floor(ang / (Math.PI / bins)))]++;
  }
  const axisShare = axis / g.edges.length;
  const exactShare = exact / g.edges.length;
  let maxBin = 0;
  for (let i = 0; i < bins; i++) maxBin = Math.max(maxBin, hist[i] / g.edges.length);
  return { axisShare: axisShare, exactShare: exactShare, maxBin: maxBin };
}

function circumcircle(g, tri) {
  const a = g.nodes[tri[0]];
  const b = g.nodes[tri[1]];
  const c = g.nodes[tri[2]];
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const ux = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const uy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  const dx = a.x - ux;
  const dy = a.y - uy;
  return { ux: ux, uy: uy, r2: dx * dx + dy * dy };
}

function delaunayOk(g) {
  const cell = 8;
  const gw = Math.max(1, Math.ceil(g.res / cell));
  const gh = gw;
  const buckets = new Array(gw * gh);
  for (let i = 0; i < buckets.length; i++) buckets[i] = [];
  for (let i = 0; i < g.nodes.length; i++) {
    const p = g.nodes[i];
    const gi = Math.floor(p.y / cell) * gw + Math.floor(p.x / cell);
    buckets[gi].push(i);
  }
  let tested = 0;
  let skipped = 0;
  let bad = 0;
  const step = 97;
  for (let ti = 0; ti < g.triangles.length; ti += step) {
    const tri = g.triangles[ti];
    const c = circumcircle(g, tri);
    if (!c) {
      skipped++;
      continue;
    }
    const rad = Math.sqrt(c.r2);
    const x0 = Math.max(0, Math.floor((c.ux - rad) / cell));
    const x1 = Math.min(gw - 1, Math.floor((c.ux + rad) / cell));
    const y0 = Math.max(0, Math.floor((c.uy - rad) / cell));
    const y1 = Math.min(gh - 1, Math.floor((c.uy + rad) / cell));
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4096) {
      skipped++;
      continue;
    }
    let inside = 0;
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const list = buckets[yy * gw + xx];
        for (let k = 0; k < list.length; k++) {
          const j = list[k];
          if (j === tri[0] || j === tri[1] || j === tri[2]) continue;
          const q = g.nodes[j];
          const dx = q.x - c.ux;
          const dy = q.y - c.uy;
          if (dx * dx + dy * dy < c.r2 - 1e-9) inside++;
        }
      }
    }
    tested++;
    if (inside > 0) bad++;
  }
  return { tested: tested, skipped: skipped, bad: bad };
}

check(defaultRadius(512) === 1, 'default-radius 512', String(defaultRadius(512)));
check(defaultRadius(1024) === 2, 'default-radius 1024', String(defaultRadius(1024)));

for (const res of [512, 1024]) {
  const radius = res === 512 ? 1 : 2;
  const hashes = [];
  for (const seed of SEEDS) {
    const t0 = performance.now();
    const a = generate(seed, res);
    const ms = performance.now() - t0;
    const b = seed === 7 ? generate(seed, res) : null;
    const n = a.nodes.length;
    const e = a.edges.length;
    const t = a.triangles.length;
    const tag = `${res}/${seed}`;
    console.log(`INFO  ${tag}  nodes=${n} edges=${e} triangles=${t} radius=${a.radius} hash=${a.hash} build=${ms.toFixed(0)} ms`);

    if (b) {
      check(a.hash === b.hash && n === b.nodes.length && e === b.edges.length,
        `determinismus ${tag}`, `hash=${a.hash}`);
    }
    check(/^[0-9a-f]{8}$/.test(a.hash), `hash-format ${tag}`, a.hash);
    check(a.hash.length === 8, `hash-laenge ${tag}`, a.hash);
    check(Math.abs(a.radius - radius) < 1e-9, `radius ${tag}`, String(a.radius));
    check(n >= NODE_MIN && n <= NODE_MAX, `node-zahl ${tag}`, `${n} (${NODE_MIN}..${NODE_MAX})`);
    check(ms <= BUILD_LIMIT_MS, `build-zeit ${tag}`,
      `${ms.toFixed(0)} ms <= ${BUILD_LIMIT_MS} ms`);

    const density = n * radius * radius / (res * res);
    check(density > 0.45 && density < 0.85, `poisson-dichte ${tag}`,
      `${density.toFixed(3)} knots/r^2`);
    check(minDistanceOk(a), `poisson-mindestabstand ${tag}`,
      `${n} knots mit 3x3 grid-sweep`);

    const used = new Uint8Array(n);
    let triValid = true;
    for (let i = 0; i < t; i++) {
      const tri = a.triangles[i];
      if (tri[0] === tri[1] || tri[1] === tri[2] || tri[0] === tri[2]
        || tri[0] < 0 || tri[1] < 0 || tri[2] < 0
        || tri[0] >= n || tri[1] >= n || tri[2] >= n) {
        triValid = false;
        break;
      }
      used[tri[0]] = 1;
      used[tri[1]] = 1;
      used[tri[2]] = 1;
    }
    let allUsed = triValid;
    for (let i = 0; i < n && allUsed; i++) if (!used[i]) allUsed = false;
    check(allUsed, `alle nodes in triangulation ${tag}`, `${n} nodes`);
    let valid = true;
    const seen = new Set();
    for (let i = 0; i < e; i++) {
      const p = a.edges[i];
      if (p[0] < 0 || p[1] >= n || p[0] >= p[1]) {
        valid = false;
        break;
      }
      const key = p[0] * n + p[1];
      if (seen.has(key)) {
        valid = false;
        break;
      }
      seen.add(key);
    }
    check(valid, `kanten gueltig/eindeutig ${tag}`, `${e} kanten`);
    check(t > 0 && e === n + t - 1, `euler ${tag}`, `n=${n} e=${e} t=${t}`);
    const tRatio = t / n;
    const eRatio = e / n;
    check(tRatio > 1.9 && tRatio < 2.02, `dreiecks-plausibilitaet ${tag}`, `${tRatio.toFixed(3)} n`);
    check(eRatio > 2.9 && eRatio < 3.02, `kanten-plausibilitaet ${tag}`, `${eRatio.toFixed(3)} n`);
    check(crossingOk(a), `keine kantenkreuzung ${tag}`, `${e} kanten`);
    const dir = directionOk(a);
    check(dir.axisShare < 0.06 && dir.maxBin < 0.25, `kein H/V-artefakt ${tag}`,
      `achse=${(dir.axisShare * 100).toFixed(2)} % exakt=${(dir.exactShare * 100).toFixed(3)} % maxbin=${(dir.maxBin * 100).toFixed(1)} %`);
    const delaunay = delaunayOk(a);
    check(delaunay.bad === 0, `delaunay leere umkreise ${tag}`,
      `${delaunay.tested} dreiecke getestet, ${delaunay.skipped} uebersprungen, ${delaunay.bad} verletzt`);
    hashes.push(a.hash);
  }
  check(new Set(hashes).size === hashes.length, `seed-varianten ${res}`, hashes.join(' '));
  check(hashes[0] !== hashes[1], `seed 7 != seed 8 ${res}`, hashes[0] + ' != ' + hashes[1]);
}

console.log(fail === 0 ? 'STEP2_OK' : 'STEP2_FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
