"use strict";
const hc = document.createElement("canvas");
hc.width = GRID;
hc.height = GRID;
const hctx = hc.getContext("2d");
const img = hctx.createImageData(GRID, GRID);
const ctx = $("c").getContext("2d");
const octx = $("ov").getContext("2d");
function dispColor(v, scale) {
  const t = Math.max(0, Math.min(1, Math.abs(v) / scale));
  if (v < 0) return [240 - 40 * t, 240 - 210 * t, 240 - 210 * t];
  return [240 - 210 * t, 240 - 70 * t, 240 - 180 * t];
}
function blurGrid(src, sigma) {
  const r = Math.max(1, Math.ceil(sigma * 2.5));
  const n = r * 2 + 1;
  const k = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const d = i - r;
    const v = Math.exp(-(d * d) / (2 * sigma * sigma));
    k[i] = v;
    sum += v;
  }
  for (let i = 0; i < n; i++) k[i] /= sum;
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < GRID; y++) {
    const row = y * GRID;
    for (let x = 0; x < GRID; x++) {
      let acc = 0;
      for (let i = 0; i < n; i++) {
        let xx = x + i - r;
        if (xx < 0) xx = 0;
        else if (xx > GRID - 1) xx = GRID - 1;
        acc += src[row + xx] * k[i];
      }
      tmp[row + x] = acc;
    }
  }
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      let acc = 0;
      for (let i = 0; i < n; i++) {
        let yy = y + i - r;
        if (yy < 0) yy = 0;
        else if (yy > GRID - 1) yy = GRID - 1;
        acc += tmp[yy * GRID + x] * k[i];
      }
      out[y * GRID + x] = acc;
    }
  }
  return out;
}
function profileAt(q, d) {
  const side = d >= 0 ? 1 : -1;
  const u = Math.abs(d);
  const px = q.x + q.nx * d;
  const py = q.y + q.ny * d;
  const b = baseAt(px, py);
  const T = targetAt(u, q, b, px, py, side);
  const w = lateralW(u, q);
  return { b, h: b + (T - b) * w, w };
}
function drawDisplacement(data) {
  const d = data.delta;
  let maxAbs = 0;
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const scale = Math.max(0.5, Math.min(4, maxAbs));
  const px4 = img.data;
  for (let i = 0; i < d.length; i++) {
    const c = dispColor(d[i], scale);
    const o = i * 4;
    px4[o] = c[0];
    px4[o + 1] = c[1];
    px4[o + 2] = c[2];
    px4[o + 3] = 255;
  }
  hctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(hc, 0, 0, PX, PX);
  ctx.imageSmoothingEnabled = true;
  ctx.strokeStyle = "rgba(10,15,20,0.25)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  const gstep = 4 * PX / GRID;
  for (let p = 0; p <= PX + 0.1; p += gstep) {
    ctx.moveTo(p, 0);
    ctx.lineTo(p, PX);
    ctx.moveTo(0, p);
    ctx.lineTo(PX, p);
  }
  ctx.stroke();
  const lx = 16;
  const ly = 16;
  const lw = 262;
  const barX = lx + 12;
  const barY = ly + 34;
  const barW = lw - 24;
  const barH = 12;
  ctx.fillStyle = "rgba(8,12,16,0.84)";
  ctx.fillRect(lx, ly, lw, 80);
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1;
  ctx.strokeRect(lx, ly, lw, 80);
  ctx.fillStyle = "#e4edf5";
  ctx.font = "12px Segoe UI, sans-serif";
  ctx.fillText("Displacement Delta [m]", barX, ly + 20);
  for (let i = 0; i < barW; i++) {
    const t = i / (barW - 1);
    const c = dispColor(-scale + 2 * scale * t, scale);
    ctx.fillStyle = "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
    ctx.fillRect(barX + i, barY, 1, barH);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.strokeRect(barX, barY, barW, barH);
  ctx.fillStyle = "#cfdae5";
  ctx.font = "11px Segoe UI, sans-serif";
  ctx.fillText(data.minD.toFixed(2), barX, barY + 27);
  ctx.fillText("0", barX + barW / 2 - 3, barY + 27);
  ctx.fillText(data.maxD.toFixed(2), barX + barW - 30, barY + 27);
  ctx.fillStyle = "#ff9a8a";
  ctx.fillText("Cut / Rot", barX, barY + 43);
  ctx.fillStyle = "#8fe0a8";
  ctx.fillText("Fill / Gruen", barX + barW - 66, barY + 43);
  ctx.fillStyle = "#9fb2c3";
  ctx.fillText("Gitter 4 Zellen", barX, ly + 72);
}
function drawSection(data) {
  const r = data.rivers[0];
  if (!r || r.samples.length < 4) return;
  const smp = r.samples;
  const lo = Math.floor(smp.length * 0.15);
  const hi = Math.max(lo + 1, Math.floor(smp.length * 0.9));
  let iM = lo;
  let iP = lo;
  for (let i = lo; i <= hi; i++) {
    if (smp[i].vf > smp[iM].vf) iM = i;
    if (smp[i].vf < smp[iP].vf) iP = i;
  }
  if (iP === iM) iP = Math.min(hi, iM + Math.max(2, Math.floor(smp.length * 0.2)));
  const picks = [smp[iM], smp[iP]];
  ctx.fillStyle = "#12181e";
  ctx.fillRect(0, 0, PX, PX);
  const pw = PX / 2;
  const top = 54;
  const bot = 46;
  const sideM = 34;
  for (let s = 0; s < 2; s++) {
    const q = picks[s];
    const R = Math.max(q.aueEnd + q.f, q.bankEnd * 2, 40) * 1.05;
    const steps = 200;
    const xs = [];
    let yMin = q.W - q.depth - 2;
    let yMax = -Infinity;
    for (let i = 0; i <= steps; i++) {
      const d = -R + (2 * R * i) / steps;
      const p = profileAt(q, d);
      xs.push([d, p.b, p.h]);
      if (p.b < yMin) yMin = p.b;
      if (p.h < yMin) yMin = p.h;
      if (p.b > yMax) yMax = p.b;
      if (p.h > yMax) yMax = p.h;
    }
    yMin -= 0.4;
    yMax += 0.4;
    const x0 = s * pw;
    const xOf = (d) => x0 + sideM + ((d + R) / (2 * R)) * (pw - 2 * sideM);
    const yOf = (v) => PX - bot - ((v - yMin) / (yMax - yMin)) * (PX - bot - top);
    ctx.fillStyle = s ? "#141b22" : "#12181e";
    ctx.fillRect(x0, 0, pw, PX);
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.strokeRect(x0 + 1, 1, pw - 2, PX - 2);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0 + sideM, yOf(q.W));
    ctx.lineTo(x0 + pw - sideM, yOf(q.W));
    ctx.stroke();
    ctx.fillStyle = "#7fc4e8";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText("W " + q.W.toFixed(1) + " m", x0 + sideM + 4, yOf(q.W) - 5);
    const curve = (key, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const p = xs[i];
        if (i) ctx.lineTo(xOf(p[0]), yOf(p[1 + key]));
        else ctx.moveTo(xOf(p[0]), yOf(p[1 + key]));
      }
      ctx.stroke();
    };
    curve(0, "#8b97a3", 1.5);
    curve(1, "#62c8ff", 2.4);
    const vf = q.vf;
    const kind = vf >= 0.5 ? "Gebirge" : "Ebene";
    ctx.fillStyle = "#e4edf5";
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.fillText(kind + "  s=" + q.s.toFixed(0) + " m  vf=" + vf.toFixed(2), x0 + sideM, 22);
    ctx.fillStyle = "#9fb2c3";
    ctx.fillText("a=" + q.a.toFixed(1) + " m  bank=" + q.bank.toFixed(1) + "  f=" + q.f.toFixed(0) + " m  Cmax=" + q.CmaxAue.toFixed(2), x0 + sideM, 38);
    const marks = [["Bank", q.bankEnd], ["Aue", q.aueEnd]];
    for (let i = 0; i < marks.length; i++) {
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const x = xOf(marks[i][1] * sgn);
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, PX - bot);
        ctx.stroke();
      }
      ctx.fillStyle = "#9fb2c3";
      ctx.font = "10px Segoe UI, sans-serif";
      ctx.fillText(marks[i][0], xOf(marks[i][1]) + 3, PX - bot + 14);
    }
    ctx.fillStyle = "#8b97a3";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.fillText("Basis", x0 + sideM, PX - 16);
    ctx.fillStyle = "#62c8ff";
    ctx.fillText("h = Basis + Delta", x0 + sideM + 42, PX - 16);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pw, 0);
  ctx.lineTo(pw, PX);
  ctx.stroke();
}
function drawMesh(data) {
  ctx.save();
  ctx.fillStyle = "rgba(135,150,165,0.24)";
  ctx.strokeStyle = "rgba(235,245,255,0.42)";
  ctx.lineWidth = 0.6;
  for (let r = 0; r < data.rivers.length; r++) {
    const smp = data.rivers[r].samples;
    const step = 4;
    const off = (q) => [-q.wallEnd, -q.aueEnd, -q.bankEnd, 0, q.bankEnd, q.aueEnd, q.wallEnd];
    for (let i = 0; i + step < smp.length; i += step) {
      const q0 = smp[i];
      const q1 = smp[i + step];
      const us0 = off(q0);
      const us1 = off(q1);
      for (let j = 0; j < us0.length - 1; j++) {
        const a = [q0.x + q0.nx * us0[j], q0.y + q0.ny * us0[j], profileAt(q0, us0[j]).h];
        const b = [q0.x + q0.nx * us0[j + 1], q0.y + q0.ny * us0[j + 1], profileAt(q0, us0[j + 1]).h];
        const c = [q1.x + q1.nx * us1[j], q1.y + q1.ny * us1[j], profileAt(q1, us1[j]).h];
        const d2 = [q1.x + q1.nx * us1[j + 1], q1.y + q1.ny * us1[j + 1], profileAt(q1, us1[j + 1]).h];
        ctx.beginPath();
        ctx.moveTo(a[0] * K, a[1] * K);
        ctx.lineTo(b[0] * K, b[1] * K);
        ctx.lineTo(d2[0] * K, d2[1] * K);
        ctx.lineTo(c[0] * K, c[1] * K);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo((q0.x - q0.nx * q0.wallEnd) * K, (q0.y - q0.ny * q0.wallEnd) * K);
      ctx.lineTo((q1.x - q1.nx * q1.wallEnd) * K, (q1.y - q1.ny * q1.wallEnd) * K);
      ctx.moveTo((q0.x + q0.nx * q0.wallEnd) * K, (q0.y + q0.ny * q0.wallEnd) * K);
      ctx.lineTo((q1.x + q1.nx * q1.wallEnd) * K, (q1.y + q1.ny * q1.wallEnd) * K);
      ctx.stroke();
    }
  }
  ctx.restore();
}
function drawScalar(data) {
  const arr = S.view === "weight" ? data.weight : S.view === "gradient" ? data.gmag : data.lap;
  let maxv = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] > maxv) maxv = arr[i];
  }
  const scale = Math.max(1e-6, maxv);
  const px4 = img.data;
  for (let i = 0; i < arr.length; i++) {
    const v = S.view === "weight" ? Math.max(0, Math.min(1, arr[i])) : arr[i] / scale;
    const g = Math.round(255 * Math.max(0, Math.min(1, v)));
    const o = i * 4;
    px4[o] = g;
    px4[o + 1] = g;
    px4[o + 2] = g;
    px4[o + 3] = 255;
  }
  hctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(hc, 0, 0, PX, PX);
}
function drawView(data) {
  if (S.view === "displacement") {
    drawDisplacement(data);
    return;
  }
  if (S.view === "weight" || S.view === "gradient" || S.view === "laplacian") {
    drawScalar(data);
    return;
  }
  if (S.view === "section") {
    drawSection(data);
    return;
  }
  const d = data.delta;
  const hgt = data.hgt;
  const zone = data.zone;
  const px4 = img.data;
  if (S.view === "delta") {
    let maxAbs = 0;
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = Math.max(0.75, maxAbs);
    for (let i = 0; i < d.length; i++) {
      let gv = 128 + 127 * d[i] / scale;
      if (S.baseShade) {
        const gx = i % GRID;
        const gy = Math.floor(i / GRID);
        const px = (gx + 0.5) * CELL;
        const py = (gy + 0.5) * CELL;
        const bx = (baseAt(px + CELL, py) - baseAt(px - CELL, py)) / (2 * CELL);
        const by = (baseAt(px, py + CELL) - baseAt(px, py - CELL)) / (2 * CELL);
        let nx = -bx * 12;
        let ny = -by * 12;
        let nz = 1;
        const inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        const dot = nx * -0.48 + ny * -0.52 + nz * 0.705;
        const shade = Math.max(0, Math.min(1, 0.5 + 0.5 * dot));
        gv += (shade - 0.5) * 18;
      }
      const g = Math.max(0, Math.min(255, Math.round(gv)));
      const o = i * 4;
      px4[o] = g;
      px4[o + 1] = g;
      px4[o + 2] = g;
      px4[o + 3] = 255;
    }
  } else if (S.view === "height") {
    const shadeSrc = TERRAIN.active ? blurGrid(hgt, 6) : hgt;
    const water = TERRAIN.waterMask ? blurGrid(new Float32Array(TERRAIN.waterMask), 12) : null;
    let hlo = Infinity;
    let hhi = -Infinity;
    for (let i = 0; i < shadeSrc.length; i++) {
      if (shadeSrc[i] < hlo) hlo = shadeSrc[i];
      if (shadeSrc[i] > hhi) hhi = shadeSrc[i];
    }
    const hspan = hhi - hlo > 1e-6 ? hhi - hlo : 1;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const i = y * GRID + x;
        const hl = shadeSrc[x > 0 ? i - 1 : i];
        const hr = shadeSrc[x < GRID - 1 ? i + 1 : i];
        const hu = shadeSrc[y > 0 ? i - GRID : i];
        const hd = shadeSrc[y < GRID - 1 ? i + GRID : i];
        let nx = -(hr - hl) / (2 * CELL) * 8;
        let ny = -(hd - hu) / (2 * CELL) * 8;
        let nz = 1;
        const inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        const dot = nx * -0.48 + ny * -0.52 + nz * 0.705;
        const o = i * 4;
        const e = (shadeSrc[i] - hlo) / hspan;
        const g = Math.max(0, Math.min(255, Math.round(35 + 145 * (0.6 * Math.max(0, dot) + 0.4 * e))));
        const wv = water ? Math.max(0, Math.min(1, water[i] * 1.6)) : 0;
        if (wv > 0) {
          const ws = 0.55 + 0.45 * Math.max(0, dot);
          const wr = 18 + 26 * ws;
          const wg = 60 + 58 * ws;
          const wb = 105 + 78 * ws;
          px4[o] = Math.round(g * (1 - wv) + wr * wv);
          px4[o + 1] = Math.round(g * (1 - wv) + wg * wv);
          px4[o + 2] = Math.round(g * (1 - wv) + wb * wv);
        } else {
          px4[o] = g;
          px4[o + 1] = g;
          px4[o + 2] = g;
        }
        px4[o + 3] = 255;
      }
    }
  } else {
    const cols = [[38, 92, 132], [186, 164, 96], [96, 138, 84], [146, 112, 82]];
    for (let i = 0; i < zone.length; i++) {
      const z = zone[i];
      const o = i * 4;
      if (z === 255) {
        px4[o] = 66;
        px4[o + 1] = 70;
        px4[o + 2] = 75;
      } else {
        px4[o] = cols[z][0];
        px4[o + 1] = cols[z][1];
        px4[o + 2] = cols[z][2];
      }
      px4[o + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(hc, 0, 0, PX, PX);
  if (S.render === "mesh" && S.view === "height") drawMesh(data);
}
function drawOverlay(rivers, data) {
  if (TERRAIN.active && TERRAIN.grid
    && (S.view === "height" || S.view === "delta" || S.view === "grid")) {
    ctx.strokeStyle = "rgba(62,132,196,0.95)";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let r = 0; r < rivers.length; r++) {
      const smp = rivers[r].samples;
      if (smp.length < 2) continue;
      let hw = 0;
      for (let i = 0; i < smp.length; i++) hw += smp[i].hw;
      hw /= smp.length;
      ctx.lineWidth = Math.max(2, 2 * hw * K);
      ctx.beginPath();
      for (let i = 0; i < smp.length; i++) {
        const q = smp[i];
        if (i) ctx.lineTo(q.x * K, q.y * K);
        else ctx.moveTo(q.x * K, q.y * K);
      }
      ctx.stroke();
    }
  }
  if (S.centerline) {
    ctx.strokeStyle = "#ff6257";
    ctx.lineWidth = 1;
    for (let r = 0; r < rivers.length; r++) {
      const smp = rivers[r].samples;
      ctx.beginPath();
      for (let i = 0; i < smp.length; i++) {
        const q = smp[i];
        if (i) ctx.lineTo(q.x * K, q.y * K);
        else ctx.moveTo(q.x * K, q.y * K);
      }
      ctx.stroke();
    }
  }
  if (!S.debug) return;
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let r = 0; r < rivers.length; r++) {
    const smp = rivers[r].samples;
    for (let i = 0; i < smp.length; i += 25) {
      const q = smp[i];
      ctx.moveTo((q.x - q.nx * 10) * K, (q.y - q.ny * 10) * K);
      ctx.lineTo((q.x + q.nx * 10) * K, (q.y + q.ny * 10) * K);
    }
  }
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,75,75,0.75)";
  ctx.lineWidth = 0.8;
  for (let r = 0; r < rivers.length; r++) {
    const smp = rivers[r].samples;
    for (let side = -1; side <= 1; side += 2) {
      for (let edge = 0; edge < 2; edge++) {
        ctx.beginPath();
        for (let i = 0; i < smp.length; i++) {
          const q = smp[i];
          const we = edge ? q.wallEnd : q.aueEnd;
          const sx = (q.x + q.nx * we * side) * K;
          const sy = (q.y + q.ny * we * side) * K;
          if (i) ctx.lineTo(sx, sy);
          else ctx.moveTo(sx, sy);
        }
        ctx.stroke();
      }
    }
  }
  const cols = ["#ff4b4b", "#ffd23f", "#111111"];
  for (let k = 0; k < data.prio.order.length && k < 3; k++) {
    const o = data.prio.order[k];
    ctx.fillStyle = cols[k];
    ctx.beginPath();
    ctx.arc(o.fx * K, o.fy * K, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
function render() {
  readControls();
  const t0 = performance.now();
  const data = computeGrid();
  drawView(data);
  drawOverlay(data.rivers, data);
  const ms = performance.now() - t0;
  const tstr = S.shot ? "Zeit (shot)" : "Zeit " + ms.toFixed(0) + " ms";
  const names = ["A", "B", "C", "D"];
  const top = data.prio.order.length ? data.prio.order[0] : null;
  const next = data.prio.order[1];
  let dom = "Dominanz: -";
  if (top) {
    const cmp = next ? (Math.abs(top.size - next.size) <= 1e-9 ? " = " : " > ") : "";
    dom = "Dominanz: " + (names[top.i] || String(top.i + 1)) +
      " (Kanal " + top.size.toFixed(1) + (next ? cmp + next.size.toFixed(1) : "") + " m" +
      (data.prio.equal ? ", Gleichstand " + data.prio.reason : "") + ")";
  }
  const st = data.stats;
  $("dominance").textContent = dom +
    " - W " + st.W.toFixed(2) + " m - a " + st.a.toFixed(1) + " m - vf " + st.vf.toFixed(2) +
    " - f " + st.f.toFixed(1) + " m - CmaxAue " + st.cmax.toFixed(2) +
    " - Bettfehler " + st.bedErr.toFixed(3) + " m - AueCut " + data.aueCut.toFixed(2) +
    " / maxFill " + data.maxFill.toFixed(2) +
    " - a(Ge/Be) " + st.aM.toFixed(0) + "/" + st.aP.toFixed(0) + " m" +
    " - vf " + st.vfM.toFixed(2) + "/" + st.vfP.toFixed(2);
  $("metrics").textContent = tstr +
    " - maxCut " + data.maxCut.toFixed(2) + " m - maxFill " + data.maxFill.toFixed(2) +
    " m - maxGrad " + data.grad.toFixed(3) + " m/m - maxKnick " + data.knick.toFixed(3) +
    " m - AueCut " + data.aueCut.toFixed(2) + " m - Aue/W " + st.fpMed.toFixed(1) +
    " [" + st.fpP10.toFixed(1) + "-" + st.fpP90.toFixed(1) + "]" +
    " - Levee " + st.maxLevee.toFixed(2) + " m - Backswamp " + st.maxSwamp.toFixed(2) + " m" +
    " - Rand " + data.edgeD.toFixed(3) + " m - hash " + data.stats.hash +
    " - Grid " + GRID + "x" + GRID + " - " + S.view;
  document.title = $("metrics").textContent;
}

