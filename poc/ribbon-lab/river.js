"use strict";
function smoother5(t) {
  if (t < 0) t = 0;
  if (t > 1) t = 1;
  return t * t * t * (t * (t * 6 - 15) + 10);
}
function clamp01(t) {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}
function mixN(a, b, t) {
  return a + (b - a) * t;
}
function softClamp(x, lo, hi, k) {
  if (hi <= lo) return lo;
  const t1 = (x - lo) / k;
  const y = lo + (t1 > 20 ? x - lo : k * Math.log1p(Math.exp(t1)));
  const t2 = (hi - y) / k;
  return hi - (t2 > 20 ? hi - y : k * Math.log1p(Math.exp(t2)));
}
function smoothArr(a) {
  const n = a.length;
  const b = new Float32Array(n);
  const w = [1, 3, 6, 8, 6, 3, 1];
  for (let i = 0; i < n; i++) {
    let s = 0;
    let t = 0;
    for (let d = -3; d <= 3; d++) {
      const j = Math.max(0, Math.min(n - 1, i + d));
      s += a[j] * w[d + 3];
      t += w[d + 3];
    }
    b[i] = s / t;
  }
  return b;
}
function catmull(pts, sub) {
  if (pts.length < 3) return pts.map((p) => p.slice());
  const p = [pts[0], ...pts, pts[pts.length - 1]];
  const out = [];
  for (let i = 0; i + 3 < p.length; i++) {
    const a = p[i];
    const b = p[i + 1];
    const c = p[i + 2];
    const d = p[i + 3];
    for (let j = 0; j < sub; j++) {
      const t = j / sub;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * b[0] + (-a[0] + c[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (-a[0] + 3 * b[0] - 3 * c[0] + d[0]) * t3),
        0.5 * (2 * b[1] + (-a[1] + c[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (-a[1] + 3 * b[1] - 3 * c[1] + d[1]) * t3)
      ]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
function resample(poly, step) {
  const cs = [0];
  for (let i = 1; i < poly.length; i++) {
    cs.push(cs[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
  }
  const L = cs[cs.length - 1];
  const count = Math.max(1, Math.floor(L / step));
  const out = [];
  let seg = 0;
  for (let k = 0; k <= count; k++) {
    const target = Math.min(L, k * step);
    while (seg < poly.length - 2 && cs[seg + 1] < target) seg++;
    const d = cs[seg + 1] - cs[seg];
    const t = d > 1e-9 ? (target - cs[seg]) / d : 0;
    out.push({
      x: poly[seg][0] + (poly[seg + 1][0] - poly[seg][0]) * t,
      y: poly[seg][1] + (poly[seg + 1][1] - poly[seg][1]) * t,
      s: target
    });
  }
  return out;
}
function finalize(samples) {
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - 1)];
    const b = samples[Math.min(n - 1, i + 1)];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    const q = samples[i];
    q.tx = tx / l;
    q.ty = ty / l;
    q.nx = -q.ty;
    q.ny = q.tx;
    q.ang = Math.atan2(ty, tx);
  }
  const w = 8;
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - w)];
    const b = samples[Math.min(n - 1, i + w)];
    let da = b.ang - a.ang;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    const ds = Math.max(1e-6, b.s - a.s);
    const curv = Math.abs(da) / ds;
    samples[i].R = curv > 1e-6 ? 1 / curv : 1e9;
  }
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) r[i] = Math.min(samples[i].R, 5000);
  const rs = smoothArr(smoothArr(r));
  for (let i = 0; i < n; i++) samples[i].R = rs[i];
  return samples;
}
function depthAt(u, q) {
  if (u <= q.hw) return q.depth;
  return q.depth * (1 - smoother5((u - q.hw) / Math.max(1e-6, q.bankEnd - q.hw)));
}
function lateralW(u, q) {
  if (u <= q.aueEnd) return 1;
  if (u >= q.aueEnd + q.f) return 0;
  return 1 - smoother5((u - q.aueEnd) / Math.max(1e-6, q.f));
}
function targetAt(u, q, b, px, py, side) {
  if (u <= q.bankEnd) {
    const bed = q.W - depthAt(u, q);
    const cut0 = b < bed ? b : bed;
    const cut = b + (cut0 - b) * q.srcFade;
    const prox = 1 - smoother5(clamp01((b - (q.W + S.aueOffset)) / Math.max(0.5, q.CmaxAue)));
    const tb = smoother5((u - q.hw) / Math.max(1e-6, q.bankEnd - q.hw));
    return cut + (b - cut) * (1 - prox) * tb;
  }
  const flat = q.W + S.aueOffset - S.aueSlope / 100 * (u - q.bankEnd);
  const dW = b - (q.W + S.aueOffset);
  const prox = 1 - smoother5(clamp01(dW / Math.max(0.5, q.CmaxAue)));
  const Ta = b + (softClamp(flat, b - q.CmaxAue, b + q.Fmax, 1.5) - b) * prox;
  if (u <= q.aueEnd) return Ta;
  const e = side >= 0 ? q.edgeP : q.edgeN;
  const Bext = e.b + q.gx * (px - e.x) + q.gy * (py - e.y);
  const flatE = q.W + S.aueOffset - S.aueSlope / 100 * (q.aueEnd - q.bankEnd);
  const dWe = b - (q.W + S.aueOffset);
  const proxE = 1 - smoother5(clamp01(dWe / Math.max(0.5, q.CmaxAue)));
  const Tedge = b + (softClamp(flatE, b - q.CmaxAue, b + q.Fmax, 1.5) - b) * proxE;
  let T = Tedge + (Bext - Tedge) * smoother5((u - q.aueEnd) / Math.max(1e-6, q.f));
  return softClamp(T, b - q.CmaxAue, b + q.Fmax, 1.5);
}
function openTargetAt(u, q, b) {
  const flat = q.W + S.aueOffset;
  const prox = 1 - smoother5(clamp01((b - flat) / Math.max(0.5, q.CmaxAue)));
  return b + (softClamp(flat, b - q.CmaxAue, b + q.Fmax, 1.5) - b) * prox;
}
function terrainFeatures(q) {
  const span = 120;
  const step = 2;
  const hc = baseAt(q.x, q.y);
  let cs = 0;
  let hL = hc;
  let hR = hc;
  let breakL = span;
  let breakR = span;
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    let prev = hc;
    let brk = span;
    for (let d = step; d <= span; d += step) {
      const h = baseAt(q.x + q.nx * d * sgn, q.y + q.ny * d * sgn);
      const rise = Math.abs(h - hc) / d;
      if (rise > cs) cs = rise;
      const slope = Math.abs(h - prev) / step;
      if (d === span) {
        if (sgn < 0) hL = h;
        else hR = h;
      }
      if (brk === span && (h - hc > S.vfRise || slope > S.vfBreak)) brk = d;
      prev = h;
    }
    if (sgn < 0) breakL = brk;
    else breakR = brk;
  }
  const talW = Math.min(breakL, breakR);
  const conc = 2 * hc - hL - hR;
  const vf = smoother5(clamp01((cs - 0.04) / 0.12));
  return { cs, talW, conc, vf, hc };
}
function buildRiver(control, scale) {
  const samples = finalize(resample(catmull(control, 10), STEP));
  const n = samples.length;
  const hw0 = S.cw * scale * S.scale / 2;
  const csA = new Float32Array(n);
  const talA = new Float32Array(n);
  const concA = new Float32Array(n);
  const vfA = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const f = terrainFeatures(samples[i]);
    csA[i] = f.cs;
    talA[i] = f.talW;
    concA[i] = f.conc;
    vfA[i] = f.vf;
    samples[i].cs = f.cs;
    samples[i].talW = f.talW;
    samples[i].conc = f.conc;
  }
  const vf = smoothArr(smoothArr(vfA));
  const aRaw = new Float32Array(n);
  const bankRaw = new Float32Array(n);
  const depRaw = new Float32Array(n);
  const cMaxRaw = new Float32Array(n);
  const fMaxRaw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = vf[i];
    const gate = Math.max(S.wmin, Math.min(S.wmax, talA[i] / Math.max(1, S.T0)));
    aRaw[i] = S.a0 / (1 + S.lam * csA[i]) * gate * (1 + 0.01 * Math.max(0, concA[i]));
    bankRaw[i] = mixN(12, 3, v);
    depRaw[i] = mixN(1.1, 2.0, v);
    cMaxRaw[i] = mixN(3.5, 1.25, v);
    fMaxRaw[i] = mixN(0.65, 0.2, v);
  }
  const aS = smoothArr(smoothArr(aRaw));
  const bankS = smoothArr(smoothArr(bankRaw));
  const depS = smoothArr(smoothArr(depRaw));
  const cMaxS = smoothArr(smoothArr(cMaxRaw));
  const fMaxS = smoothArr(smoothArr(fMaxRaw));
  const rawW = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const q = samples[i];
    const probe = Math.max(1.5, bankS[i]);
    const hp = baseAt(q.x + q.nx * probe, q.y + q.ny * probe);
    const hn = baseAt(q.x - q.nx * probe, q.y - q.ny * probe);
    rawW[i] = Math.min(hp, hn) - S.freeboard;
  }
  const W = new Float32Array(n);
  W[0] = rawW[0];
  for (let i = 1; i < n; i++) {
    const ds = Math.max(1e-6, samples[i].s - samples[i - 1].s);
    W[i] = Math.min(W[i - 1] - S.minDrop * ds, rawW[i]);
  }
  const Ws = smoothArr(smoothArr(W));
  const sEnd = samples[n - 1].s;
  const endLen = Math.max(10, Math.min(S.sourceTaper, 0.2 * sEnd));
  for (let i = 0; i < n; i++) {
    const q = samples[i];
    const st = Math.min(1, q.s / Math.max(1, S.sourceTaper));
    const se = Math.min(1, (sEnd - q.s) / endLen);
    const sf = smoother5(st) * smoother5(se);
    q.srcFade = sf;
    q.W = Ws[i];
    q.vf = vf[i];
    q.cs = csA[i];
    q.base = baseAt(q.x, q.y);
    q.depth = depS[i] * sf;
    const cutC = Math.max(0, q.base - (q.W - q.depth));
    q.hw = hw0 * sf;
    q.bank = Math.max(0.5, bankS[i] * sf, cutC / 2.2);
    q.a = Math.max(1, aS[i]) * sf;
    q.CmaxAue = cMaxS[i];
    q.Fmax = fMaxS[i];
    q.bankEnd = q.hw + q.bank;
    q.aueEnd = q.bankEnd + q.a;
    q.f = Math.max(32, 1.5 * Math.max(1, aS[i])) * sf;
    q.wallEnd = q.aueEnd + q.f;
    q.fillEnd = q.wallEnd;
    q.gx = (baseAt(q.x + 4, q.y) - baseAt(q.x - 4, q.y)) / 8;
    q.gy = (baseAt(q.x, q.y + 4) - baseAt(q.x, q.y - 4)) / 8;
    const ep = q.aueEnd;
    const ex = q.x + q.nx * ep;
    const ey = q.y + q.ny * ep;
    const nx2 = q.x - q.nx * ep;
    const ny2 = q.y - q.ny * ep;
    q.edgeP = { x: ex, y: ey, b: baseAt(ex, ey) };
    q.edgeN = { x: nx2, y: ny2, b: baseAt(nx2, ny2) };
    q.openAmt = 0;
    q.openSide = 0;
  }
  let maxW = 0;
  for (let i = 0; i < n; i++) {
    const we = samples[i].wallEnd + Math.max(1, samples[i].bank);
    if (we > maxW) maxW = we;
  }
  const stride = 1;
  const near = new Int32Array(GRID * GRID).fill(-1);
  const d2 = new Float32Array(GRID * GRID).fill(Infinity);
  const radius = maxW + stride * STEP + CELL;
  const r2 = radius * radius;
  for (let i = 0; i < samples.length; i += stride) {
    const q = samples[i];
    const x0 = Math.max(0, Math.floor((q.x - radius) / CELL - 0.5));
    const x1 = Math.min(GRID - 1, Math.ceil((q.x + radius) / CELL - 0.5));
    const y0 = Math.max(0, Math.floor((q.y - radius) / CELL - 0.5));
    const y1 = Math.min(GRID - 1, Math.ceil((q.y + radius) / CELL - 0.5));
    for (let gy = y0; gy <= y1; gy++) {
      const py = (gy + 0.5) * CELL;
      const dy = py - q.y;
      const row = gy * GRID;
      for (let gx = x0; gx <= x1; gx++) {
        const px = (gx + 0.5) * CELL;
        const dx = px - q.x;
        const dd = dx * dx + dy * dy;
        if (dd <= r2 && dd < d2[row + gx]) {
          d2[row + gx] = dd;
          near[row + gx] = i;
        }
      }
    }
  }
  return { samples, near, d2, stride, maxW };
}
