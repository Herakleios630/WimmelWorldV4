(function (root) {
'use strict';

const P = root.WORLD_PLANS;
const T = P.TILE;
const COLORS = {
  0: '#0b0d10', 1: '#6f8a54', 2: '#356f9e', 3: '#7b756b', 4: '#b09a72',
  5: '#c8b486', 6: '#b07a55', 7: '#8fae67', 8: '#82b45e', 9: '#9a845c',
  10: '#a8a05a', 11: '#7f9a5c', 12: '#b08a62', 13: '#8a5a3c',
  14: '#7a6a50', 15: '#7f7f7f', 16: '#a08a60', 17: '#c2ad7e'
};
const HOUSE_COLORS = {
  S: '#c08a62', M: '#b07852', L: '#9a6244', XL: '#84503a',
  W: '#8a7a5a'
};
const POI_COLORS = {
  church: '#d8d2c2', chapel: '#cfc8b8', watermill: '#8d7b5f',
  market: '#d9b44a', rathaus: '#c8b48a', guildhall: '#b8a070',
  markthalle: '#c8a05a', inn: '#b08a62', castle: '#9b8f84'
};
const HEIGHT_COLORS = ['#3f6b5a', '#5f8a55', '#9a9a62', '#b58a5c',
  '#d2c1a4'];
const CROP_COLORS = {
  Weizen: [[122, 154, 72], [214, 184, 92]],
  Gerste: [[112, 150, 76], [202, 178, 96]],
  Roggen: [[108, 144, 80], [178, 160, 102]],
  Gemüse: [[92, 140, 72], [132, 166, 86]],
  Wiese: [[104, 158, 78], [104, 158, 78]],
  Obstgarten: [[108, 150, 82], [108, 150, 82]]
};

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function mixColor(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t];
}

function rgb(c) {
  return 'rgb(' + Math.round(clamp(c[0], 0, 255)) + ',' +
    Math.round(clamp(c[1], 0, 255)) + ',' +
    Math.round(clamp(c[2], 0, 255)) + ')';
}

function cropColor(crop, ripeness) {
  const pair = CROP_COLORS[crop] || CROP_COLORS.Weizen;
  return mixColor(pair[0], pair[1], ripeness);
}

function drawTiles(ctx, plan, ox, oy, s) {
  for (let y = 0; y < plan.H; y++) {
    for (let x = 0; x < plan.W; x++) {
      ctx.fillStyle = COLORS[plan.tiles[y * plan.W + x]] || COLORS[0];
      ctx.fillRect(ox + x * s, oy + y * s, s + 0.5, s + 0.5);
    }
  }
}

function drawHeight(ctx, plan, ox, oy, s) {
  const hf = plan.height;
  ctx.save();
  ctx.globalAlpha = 0.32;
  for (let gy = 0; gy < hf.h; gy++) {
    for (let gx = 0; gx < hf.w; gx++) {
      const level = hf.levels[gy * hf.w + gx];
      ctx.fillStyle = HEIGHT_COLORS[level] || HEIGHT_COLORS[0];
      ctx.fillRect(ox + gx * hf.cell * s, oy + gy * hf.cell * s,
        hf.cell * s + 0.5, hf.cell * s + 0.5);
    }
  }
  ctx.restore();
}

function drawFenceRect(ctx, rect, ox, oy, s, gateSide, gateAt) {
  const x = ox + rect.x * s, y = oy + rect.y * s;
  const w = rect.w * s, h = rect.h * s;
  const gap = Math.max(5, s * 2.4);
  ctx.strokeStyle = 'rgba(88,68,40,0.85)';
  ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.beginPath();
  if (gateSide === 'N') {
    const gx = ox + (gateAt == null ? rect.x + rect.w / 2 : gateAt) * s;
    ctx.moveTo(x, y);
    ctx.lineTo(gx - gap / 2, y);
    ctx.moveTo(gx + gap / 2, y);
    ctx.lineTo(x + w, y);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
  }
  if (gateSide === 'S') {
    const gx = ox + (gateAt == null ? rect.x + rect.w / 2 : gateAt) * s;
    ctx.moveTo(x, y + h);
    ctx.lineTo(gx - gap / 2, y + h);
    ctx.moveTo(gx + gap / 2, y + h);
    ctx.lineTo(x + w, y + h);
  } else {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y + h);
  }
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + h);
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.stroke();
}

function drawFields(ctx, plan, ox, oy, s) {
  for (let k = 0; k < plan.fields.length; k++) {
    const f = plan.fields[k];
    const c = cropColor(f.crop, f.ripeness);
    const x = ox + f.x * s, y = oy + f.y * s;
    const w = f.w * s, h = f.h * s;
    ctx.fillStyle = rgb(c);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(48,58,28,0.18)';
    const step = Math.max(3, s * 0.9);
    for (let yy = y + step; yy < y + h; yy += step * 1.7) {
      ctx.fillRect(x, yy, w, Math.max(1, step * 0.28));
    }
    const gateAt = f.fence.gateSide === 'N' || f.fence.gateSide === 'S' ?
      f.gate.x : f.gate.y;
    drawFenceRect(ctx, f.fence, ox, oy, s, f.fence.gateSide, gateAt);
    for (let j = 0; j < f.trees.length; j++) {
      const tr = f.trees[j];
      const tx = ox + (tr.x + 0.5) * s;
      const ty = oy + (tr.y + 0.5) * s;
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(2, s * 0.45), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56,92,42,0.95)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(32,52,26,0.8)';
      ctx.stroke();
    }
    for (let j = 0; j < plan.animals.length; j++) {
      const a = plan.animals[j];
      if (a.fieldId !== f.id) continue;
      const ax = ox + (a.x + 0.5) * s;
      const ay = oy + (a.y + 0.5) * s;
      ctx.beginPath();
      ctx.arc(ax, ay, Math.max(1.6, s * 0.3), 0, Math.PI * 2);
      ctx.fillStyle = a.kind === 'Kuh' ? '#e8dccb' :
        (a.kind === 'Schaf' ? '#f2f0e6' : '#9c8a72');
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(40,34,28,0.8)';
      ctx.stroke();
    }
    if (w > 54 && h > 26) {
      const label = f.crop;
      ctx.font = '700 ' + Math.max(9, Math.min(12, s * 0.9)) +
        'px Consolas, monospace';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(10,14,10,0.62)';
      ctx.fillRect(x + w / 2 - tw / 2 - 4, y + h - 16, tw + 8, 13);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f2f4e8';
      ctx.fillText(label, x + w / 2, y + h - 6);
      ctx.textAlign = 'left';
    }
  }
}

function drawFarmstead(ctx, plan, f, ox, oy, s) {
  const gateAt = f.fence.gateSide === 'N' || f.fence.gateSide === 'S' ?
    f.gate.x : f.gate.y;
  drawFenceRect(ctx, f.fence, ox, oy, s, f.fence.gateSide, gateAt);
  const buildings = [
    { r: f.house, color: '#c08a62' },
    { r: f.barn, color: '#8a5a3c' }
  ];
  if (f.stable) buildings.push({ r: f.stable, color: '#7a6a50' });
  for (let k = 0; k < buildings.length; k++) {
    const b = buildings[k];
    const x = ox + b.r.x * s, y = oy + b.r.y * s;
    const w = b.r.w * s, h = b.r.h * s;
    ctx.fillStyle = b.color;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(38,28,20,0.92)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.strokeStyle = 'rgba(48,34,24,0.35)';
    ctx.stroke();
  }
  ctx.fillStyle = '#2d2118';
  const doors = [f.door, f.barnDoor, f.stableDoor];
  for (let k = 0; k < doors.length; k++) {
    if (!doors[k]) continue;
    ctx.fillRect(ox + (doors[k].x + 0.35) * s,
      oy + (doors[k].y + 0.35) * s, s * 0.3, s * 0.3);
  }
  ctx.fillStyle = 'rgba(206,178,104,0.9)';
  ctx.beginPath();
  ctx.arc(ox + (f.x + f.w - 1.4) * s, oy + (f.y + 1.4) * s,
    Math.max(1.5, s * 0.3), 0, Math.PI * 2);
  ctx.fill();
}

function drawCraft(ctx, plan, c, ox, oy, s) {
  const x = ox + c.x * s, y = oy + c.y * s;
  const w = c.w * s, h = c.h * s;
  ctx.fillStyle = '#b08a62';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(38,28,20,0.92)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.15, y + h * 0.38);
  ctx.lineTo(x + w * 0.85, y + h * 0.38);
  ctx.moveTo(x + w * 0.15, y + h * 0.72);
  ctx.lineTo(x + w * 0.85, y + h * 0.72);
  ctx.strokeStyle = 'rgba(52,38,26,0.5)';
  ctx.stroke();
  const yd = c.yard;
  ctx.fillStyle = 'rgba(90,74,50,0.55)';
  ctx.fillRect(ox + yd.x * s, oy + yd.y * s, yd.w * s, yd.h * s);
  for (let k = 0; k < c.props.length; k++) {
    const p = c.props[k];
    ctx.beginPath();
    ctx.arc(ox + (p.x + 0.5) * s, oy + (p.y + 0.5) * s,
      Math.max(1.5, s * 0.28), 0, Math.PI * 2);
    ctx.fillStyle = '#3a2c20';
    ctx.fill();
  }
  ctx.font = '700 ' + Math.max(8, Math.min(11, s * 0.8)) +
    'px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2c2418';
  ctx.fillText(c.name, x + w / 2, y + h - 5);
  ctx.textAlign = 'left';
}

function drawTownhouse(ctx, h, ox, oy, s) {
  const x = ox + h.x * s, y = oy + h.y * s;
  const w = h.w * s, hh = h.h * s;
  ctx.fillStyle = HOUSE_COLORS[h.kit] || HOUSE_COLORS.S;
  ctx.fillRect(x, y, w, hh);
  ctx.strokeStyle = 'rgba(38,28,20,0.92)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, hh - 1);
  ctx.strokeStyle = 'rgba(52,38,26,0.45)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.1, y + hh * 0.38);
  ctx.lineTo(x + w * 0.9, y + hh * 0.38);
  ctx.moveTo(x + w * 0.1, y + hh * 0.70);
  ctx.lineTo(x + w * 0.9, y + hh * 0.70);
  ctx.stroke();
  ctx.fillStyle = '#2d2118';
  let dx, dy, dw, dh;
  if (h.dir === 'S') { dx = x + w / 2 - s * 0.22; dy = y + hh - s * 0.35; dw = s * 0.44; dh = s * 0.35; }
  else if (h.dir === 'N') { dx = x + w / 2 - s * 0.22; dy = y; dw = s * 0.44; dh = s * 0.35; }
  else if (h.dir === 'W') { dx = x + w - s * 0.35; dy = y + hh / 2 - s * 0.22; dw = s * 0.35; dh = s * 0.44; }
  else { dx = x; dy = y + hh / 2 - s * 0.22; dw = s * 0.35; dh = s * 0.44; }
  ctx.fillRect(dx, dy, dw, dh);
}

function drawTownPlots(ctx, plan, ox, oy, s) {
  if (!plan.plots || !plan.plots.length) return;
  for (let k = 0; k < plan.plots.length; k++) {
    const p = plan.plots[k];
    const x = ox + p.x * s, y = oy + p.y * s;
    const w = p.w * s, h = p.h * s;
    if (p.garden) {
      const g = p.garden;
      ctx.strokeStyle = 'rgba(180,210,130,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + g.x * s + 0.5, oy + g.y * s + 0.5,
        g.w * s - 1, g.h * s - 1);
    }
    ctx.fillStyle = HOUSE_COLORS[p.kit] || HOUSE_COLORS.S;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(38,28,20,0.92)';
    ctx.lineWidth = p.single ? 1.6 : 1;
    ctx.setLineDash(p.single ? [3, 2] : []);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(52,38,26,0.45)';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.1, y + h * 0.38);
    ctx.lineTo(x + w * 0.9, y + h * 0.38);
    ctx.moveTo(x + w * 0.1, y + h * 0.70);
    ctx.lineTo(x + w * 0.9, y + h * 0.70);
    ctx.stroke();
    ctx.fillStyle = '#2d2118';
    const d = p.dir;
    let dx, dy, dw, dh;
    if (d === 'S') { dx = x + w / 2 - s * 0.22; dy = y + h - s * 0.35; dw = s * 0.44; dh = s * 0.35; }
    else if (d === 'N') { dx = x + w / 2 - s * 0.22; dy = y; dw = s * 0.44; dh = s * 0.35; }
    else if (d === 'W') { dx = x + w - s * 0.35; dy = y + h / 2 - s * 0.22; dw = s * 0.35; dh = s * 0.44; }
    else { dx = x; dy = y + h / 2 - s * 0.22; dw = s * 0.35; dh = s * 0.44; }
    ctx.fillRect(dx, dy, dw, dh);
  }
}

function drawWall(ctx, plan, ox, oy, s) {
  if (!plan.wall) return;
  const pts = plan.wall.points;
  ctx.beginPath();
  for (let k = 0; k < pts.length; k++) {
    const x = ox + (pts[k].x + 0.5) * s;
    const y = oy + (pts[k].y + 0.5) * s;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = Math.max(1.2, s * 0.22);
  ctx.strokeStyle = 'rgba(214,218,222,0.65)';
  ctx.stroke();
  for (let k = 0; k < plan.gates.length; k++) {
    const g = plan.gates[k];
    ctx.beginPath();
    ctx.arc(ox + (g.x + 0.5) * s, oy + (g.y + 0.5) * s,
      Math.max(2, s * 0.5), 0, Math.PI * 2);
    ctx.fillStyle = '#704e2e';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(250,240,210,0.9)';
    ctx.stroke();
  }
}

function drawPoi(ctx, plan, p, ox, oy, s) {
  const x = ox + p.x * s, y = oy + p.y * s;
  const w = p.w * s, h = p.h * s;
  ctx.fillStyle = POI_COLORS[p.type] || '#b9ad98';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = p.primary ? 'rgba(246,214,120,0.95)' :
    'rgba(30,26,22,0.90)';
  ctx.lineWidth = p.primary ? 2.4 : 1.2;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (p.type === 'church' || p.type === 'chapel') {
    ctx.strokeStyle = 'rgba(58,50,42,0.9)';
    ctx.lineWidth = Math.max(1.2, s * 0.18);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + h * 0.18);
    ctx.lineTo(x + w / 2, y + h * 0.62);
    ctx.moveTo(x + w * 0.34, y + h * 0.30);
    ctx.lineTo(x + w * 0.66, y + h * 0.30);
    ctx.stroke();
  } else if (p.type === 'watermill') {
    ctx.strokeStyle = 'rgba(52,44,36,0.9)';
    ctx.lineWidth = Math.max(1.2, s * 0.16);
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.56, Math.min(w, h) * 0.22,
      0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y + h * 0.30);
    ctx.lineTo(x + w * 0.5, y + h * 0.82);
    ctx.moveTo(x + w * 0.28, y + h * 0.56);
    ctx.lineTo(x + w * 0.72, y + h * 0.56);
    ctx.stroke();
  }
  if (p.type === 'watermill' && p.door) {
    ctx.fillStyle = '#2d2118';
    ctx.fillRect(ox + (p.door.x + 0.35) * s,
      oy + (p.door.y + 0.35) * s, s * 0.3, s * 0.3);
  }
}

function drawPoiLabels(ctx, plan, ox, oy, s) {
  for (let k = 0; k < plan.pois.length; k++) {
    const p = plan.pois[k];
    const w = p.w * s, h = p.h * s;
    if (w < 48 || h < 30) continue;
    const text = p.name;
    const size = Math.max(9, Math.min(12, s * 0.9));
    ctx.font = '700 ' + size + 'px Consolas, monospace';
    const tw = ctx.measureText(text).width;
    const cx = ox + (p.x + p.w / 2) * s;
    const by = oy + (p.y + p.h - 0.5) * s;
    ctx.fillStyle = 'rgba(10,13,16,0.72)';
    ctx.fillRect(cx - tw / 2 - 4, by - size - 3, tw + 8, size + 7);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef4fa';
    ctx.fillText(text, cx, by);
    ctx.textAlign = 'left';
  }
}

function drawGranary(ctx, plan, ox, oy, s) {
  const g = plan.granary;
  if (!g) return;
  const x = ox + g.x * s, y = oy + g.y * s;
  const w = g.w * s, h = g.h * s;
  ctx.fillStyle = '#a08a60';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(38,28,20,0.92)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.1, y + h * 0.42);
  ctx.lineTo(x + w * 0.9, y + h * 0.42);
  ctx.strokeStyle = 'rgba(52,38,26,0.5)';
  ctx.stroke();
  ctx.font = '700 ' + Math.max(8, Math.min(11, s * 0.8)) +
    'px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2c2418';
  ctx.fillText('Speicher', x + w / 2, y + h - 5);
  ctx.textAlign = 'left';
}

function drawWells(ctx, plan, ox, oy, s) {
  for (let k = 0; k < plan.wells.length; k++) {
    const p = plan.wells[k];
    const cx = ox + (p.x + p.w / 2) * s;
    const cy = oy + (p.y + p.h / 2) * s;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2.5, s * 0.55), 0, Math.PI * 2);
    ctx.fillStyle = '#4fa8c8';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(18,28,36,0.9)';
    ctx.stroke();
  }
}

function drawStone(ctx, plan, ox, oy, s) {
  for (let k = 0; k < plan.stonePatches.length; k++) {
    const p = plan.stonePatches[k];
    for (let j = 0; j < 5; j++) {
      const px = p.x + 0.5 + (j * 0.7) % (p.w - 1);
      const py = p.y + 0.5 + (j * 1.3) % (p.h - 1);
      ctx.beginPath();
      ctx.arc(ox + px * s, oy + py * s, Math.max(1, s * 0.18),
        0, Math.PI * 2);
      ctx.fillStyle = 'rgba(52,52,52,0.6)';
      ctx.fill();
    }
  }
}

function drawRoads(ctx, plan, ox, oy, s) {
  ctx.lineCap = 'round';
  for (let k = 0; k < plan.roads.length; k++) {
    const r = plan.roads[k];
    ctx.beginPath();
    ctx.moveTo(ox + (r.x1 + 0.5) * s, oy + (r.y1 + 0.5) * s);
    if (r.kind === 'connector') {
      ctx.lineTo(ox + (r.x2 + 0.5) * s, oy + (r.y1 + 0.5) * s);
    }
    ctx.lineTo(ox + (r.x2 + 0.5) * s, oy + (r.y2 + 0.5) * s);
    ctx.lineWidth = Math.max(1, (r.width || 2) * s * 0.16);
    if (r.bridge) {
      ctx.lineWidth = Math.max(2, s * 0.48);
      ctx.strokeStyle = 'rgba(112,78,46,0.95)';
    } else {
      ctx.strokeStyle = r.kind === 'main' ?
        'rgba(80,64,42,0.55)' : 'rgba(80,64,42,0.35)';
    }
    ctx.stroke();
  }
}

function drawPorts(ctx, plan, ox, oy, s) {
  for (let k = 0; k < plan.ports.length; k++) {
    const p = plan.ports[k];
    const cx = ox + (p.x + 1.5) * s;
    const cy = oy + (p.y + 1.5) * s;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2.5, s * 0.55), 0, Math.PI * 2);
    ctx.fillStyle = p.kind === 'mill' ? '#4fa8c8' : '#704e2e';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(248,238,210,0.9)';
    ctx.stroke();
  }
}

function label(ctx, text, x, y, color, size) {
  ctx.font = '700 ' + size + 'px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(8,12,16,0.82)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

function render(plan, canvas, opts) {
  const cw = canvas.width, ch = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(0, 0, cw, ch);
  const pad = 22;
  const s = Math.min((cw - 2 * pad) / plan.W, (ch - 2 * pad) / plan.H);
  const ox = Math.round((cw - plan.W * s) / 2);
  const oy = Math.round((ch - plan.H * s) / 2);
  drawTiles(ctx, plan, ox, oy, s);
  if (opts && opts.overlay) drawHeight(ctx, plan, ox, oy, s);
  drawFields(ctx, plan, ox, oy, s);
  for (let k = 0; k < plan.farmsteads.length; k++) {
    drawFarmstead(ctx, plan, plan.farmsteads[k], ox, oy, s);
  }
  drawStone(ctx, plan, ox, oy, s);
  drawRoads(ctx, plan, ox, oy, s);
  if (!plan.wall) drawPorts(ctx, plan, ox, oy, s);
  drawTownPlots(ctx, plan, ox, oy, s);
  for (let k = 0; k < plan.townhouses.length; k++) {
    drawTownhouse(ctx, plan.townhouses[k], ox, oy, s);
  }
  for (let k = 0; k < plan.crafts.length; k++) {
    drawCraft(ctx, plan, plan.crafts[k], ox, oy, s);
  }
  drawGranary(ctx, plan, ox, oy, s);
  for (let k = 0; k < plan.pois.length; k++) {
    drawPoi(ctx, plan, plan.pois[k], ox, oy, s);
  }
  drawWells(ctx, plan, ox, oy, s);
  drawWall(ctx, plan, ox, oy, s);
  drawPoiLabels(ctx, plan, ox, oy, s);
  if (plan.green) {
    const g = plan.green;
    label(ctx, 'Dorfplatz', ox + (g.x + g.w / 2) * s,
      oy + (g.y + 1.2) * s, '#dff0c0', Math.max(10, s * 0.9));
  }
  if (plan.churchSquare) {
    const c = plan.churchSquare;
    label(ctx, 'Kirchenplatz', ox + (c.x + c.w / 2) * s,
      oy + (c.y + c.h - 1.2) * s, '#f4e4b8', Math.max(10, s * 0.9));
  }
  if (plan.river && plan.river.present) {
    const r = plan.river.rect;
    if (r && r.w * s > 80) {
      label(ctx, plan.river.kind === 'river' ? 'Fluss' : 'Küste',
        ox + (r.x + r.w / 2) * s, oy + (r.y + r.h / 2) * s,
        '#cfe9ff', Math.max(10, s * 0.9));
    }
  }
  label(ctx, plan.farms + ' Höfe · ' + plan.fields.length + ' Felder',
    cw - 90, ch - 12, '#e8d39a', 11);
}

root.WORLD_PLAN_RENDER = { render: render, COLORS: COLORS,
  HOUSE_COLORS: HOUSE_COLORS, POI_COLORS: POI_COLORS,
  HEIGHT_COLORS: HEIGHT_COLORS, CROP_COLORS: CROP_COLORS };

})(typeof window !== 'undefined' ? window : globalThis);
