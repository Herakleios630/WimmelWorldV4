(function (root) {
'use strict';

const G = root.WORLD_GEN;
const S = root.WORLD_SETTLEMENTS;
const W = G.W;
const H = G.H;
const N = G.N;
const CELL_M = G.CELL_M;
const BIOMES = [
  { name: 'Meer', color: [20, 48, 68] },
  { name: 'See', color: [40, 96, 138] },
  { name: 'Fluss/Bach', color: [64, 145, 190] },
  { name: 'Sand', color: [214, 198, 142] },
  { name: 'Gras', color: [124, 154, 84] },
  { name: 'Wald', color: [70, 108, 60] },
  { name: 'Fels', color: [138, 132, 124] },
  { name: 'Schnee', color: [238, 242, 247] },
  { name: 'Sumpf', color: [92, 108, 72] }
];
const RAMP = [
  [0, [16, 42, 60]],
  [3, [44, 86, 88]],
  [15, [94, 122, 82]],
  [70, [122, 142, 88]],
  [150, [156, 150, 100]],
  [300, [158, 134, 100]],
  [500, [140, 122, 108]],
  [700, [154, 150, 144]],
  [850, [190, 194, 192]],
  [1000, [232, 238, 244]],
  [1200, [255, 255, 255]]
];
const LIGHT = [-0.55, -0.55, 0.63];
const TIER_R = [9, 7.2, 5.8, 4.5, 3.5, 2.7];

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function rampColor(h) {
  if (h <= 0) return BIOMES[0].color;
  for (let k = 1; k < RAMP.length; k++) {
    if (h <= RAMP[k][0]) {
      const a = RAMP[k - 1], b = RAMP[k];
      const t = (h - a[0]) / (b[0] - a[0]);
      return [a[1][0] + (b[1][0] - a[1][0]) * t,
        a[1][1] + (b[1][1] - a[1][1]) * t,
        a[1][2] + (b[1][2] - a[1][2]) * t];
    }
  }
  return RAMP[RAMP.length - 1][1];
}

function shadeAt(w, i) {
  const x = i % W, y = (i / W) | 0;
  const xl = x > 0 ? i - 1 : i, xr = x < W - 1 ? i + 1 : i;
  const yu = y > 0 ? i - W : i, yd = y < H - 1 ? i + W : i;
  const dzx = (w.height[xr] - w.height[xl]) / (2 * CELL_M);
  const dzy = (w.height[yd] - w.height[yu]) / (2 * CELL_M);
  const nx = -dzx, ny = -dzy, nz = 1;
  const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
  const dot = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) * inv;
  return clamp(0.64 + 0.62 * dot, 0.30, 1.30);
}

function isCoast(w, i) {
  const x = i % W, y = (i / W) | 0;
  if (w.height[i] <= 0) return false;
  return (x > 0 && w.height[i - 1] <= 0) || (x < W - 1 && w.height[i + 1] <= 0) ||
    (y > 0 && w.height[i - W] <= 0) || (y < H - 1 && w.height[i + W] <= 0);
}

function putColor(data, p, c, k) {
  data[p] = clamp(c[0] * k, 0, 255);
  data[p + 1] = clamp(c[1] * k, 0, 255);
  data[p + 2] = clamp(c[2] * k, 0, 255);
  data[p + 3] = 255;
}

function drawWaters(ctx, w, mode) {
  const passes = mode === 'strong' ? [
    { min: G.STREAM_MIN, width: 0.7, color: 'rgba(100,176,220,0.45)' },
    { min: G.RIVER_MIN, width: 1.5, color: 'rgba(96,186,232,0.95)' },
    { min: G.RIVER_MIN * 5, width: 2.2, color: 'rgba(150,214,246,0.95)' }
  ] : mode === 'faint' ? [
    { min: G.RIVER_MIN, width: 0.7, color: 'rgba(92,158,196,0.45)' }
  ] : [
    { min: G.RIVER_MIN, width: 0.8, color: 'rgba(92,158,196,0.75)' }
  ];
  ctx.lineCap = 'round';
  for (let s = 0; s < passes.length; s++) {
    const P = passes[s];
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      if (w.acc[i] < P.min || w.lake[i]) continue;
      const d = w.down[i];
      if (d < 0) continue;
      if (w.lake[d] && w.acc[i] < G.RIVER_MIN) continue;
      ctx.moveTo(i % W, (i / W) | 0);
      ctx.lineTo(d % W, (d / W) | 0);
    }
    ctx.lineWidth = P.width;
    ctx.strokeStyle = P.color;
    ctx.stroke();
  }
  if (mode === 'strong') {
    ctx.fillStyle = 'rgba(174,226,250,0.95)';
    for (let i = 0; i < N; i++) {
      if (w.acc[i] < G.RIVER_MIN || w.lake[i]) continue;
      const d = w.down[i];
      if (d < 0 || w.height[d] > 0) continue;
      ctx.beginPath();
      ctx.arc(i % W, (i / W) | 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDot(ctx, s, color, r) {
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(' + color[0] + ',' + color[1] + ',' + color[2] + ')';
  ctx.fill();
  ctx.lineWidth = s.tier <= 2 ? 1.6 : 1;
  ctx.strokeStyle = s.tier <= 2 ? 'rgba(248,251,253,0.95)' :
    'rgba(16,22,28,0.85)';
  ctx.stroke();
  if (s.capital) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 3.5, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(248,251,253,0.95)';
    ctx.stroke();
  }
}

function label(ctx, text, x, y, color, size) {
  ctx.font = '700 ' + size + 'px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = 'rgba(8,12,16,0.88)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

function drawSites(ctx, w, sites, view) {
  if (view === 'sites') {
    for (let k = 0; k < sites.length; k++) {
      const s = sites[k];
      drawDot(ctx, s, w.nations[s.nation].color, TIER_R[s.tier]);
    }
    for (let n = 0; n < w.nations.length; n++) {
      const cap = sites.filter(function (s) {
        return s.capital && s.nation === n;
      })[0];
      if (!cap) continue;
      const c = w.nations[n].color;
      label(ctx, w.nations[n].name.toUpperCase(), cap.x, cap.y - 14,
        'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')', 14);
    }
  } else if (view === 'tiers') {
    for (let k = 0; k < sites.length; k++) {
      const s = sites[k];
      if (s.tier <= 2) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, TIER_R[s.tier] + 3.5, 0, Math.PI * 2);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(240,246,250,0.30)';
        ctx.stroke();
      }
      drawDot(ctx, s, S.TIERS[s.tier].color, TIER_R[s.tier]);
    }
    for (let k = 0; k < sites.length; k++) {
      const s = sites[k];
      if (s.tier > 1) continue;
      const c = S.TIERS[s.tier].color;
      label(ctx, '#' + s.id + ' ' + S.TIERS[s.tier].name + ' ' + s.pop,
        s.x, s.y - 14, 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')', 12);
    }
  } else {
    for (let k = 0; k < sites.length; k++) {
      const s = sites[k];
      drawDot(ctx, s, S.TIERS[s.tier].color, s.tier <= 2 ? 3.4 : 2.6);
    }
  }
}

function render(w, sites, view, canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;
  let terr = null;
  const caps = sites.filter(function (s) { return s.capital; });
  if (view === 'sites') {
    terr = new Uint8Array(N);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (w.height[i] <= 0) continue;
        let best = 0, bd = Infinity;
        for (let k = 0; k < caps.length; k++) {
          const dx = x - caps[k].x, dy = y - caps[k].y;
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = caps[k].nation; }
        }
        terr[i] = best + 1;
      }
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const h = w.height[i];
      const p = i * 4;
      if (h <= 0) {
        const shallow = (x > 0 && w.height[i - 1] > 0) ||
          (x < W - 1 && w.height[i + 1] > 0) ||
          (y > 0 && w.height[i - W] > 0) ||
          (y < H - 1 && w.height[i + W] > 0);
        putColor(data, p, shallow ? [38, 84, 106] : BIOMES[0].color, 1);
        continue;
      }
      const sh = shadeAt(w, i);
      let c, k;
      if (view === 'height') {
        c = rampColor(h);
        k = sh;
      } else if (view === 'river') {
        if (w.lake[i]) {
          c = BIOMES[1].color;
          k = 0.94 + 0.06 * sh;
        } else if (w.river[i] || w.stream[i]) {
          c = BIOMES[2].color;
          k = 0.94 + 0.06 * sh;
        } else {
          const base = rampColor(h);
          c = [base[0] * 0.58 + 74, base[1] * 0.58 + 80,
            base[2] * 0.58 + 72];
          k = 0.82 * sh;
        }
      } else if (view === 'sites') {
        c = BIOMES[w.biome[i]].color;
        if (w.lake[i] || w.river[i] || w.stream[i]) {
          k = 0.94 + 0.06 * sh;
        } else {
          const nat = w.nations[(terr[i] - 1 + 3) % 3].color;
          c = [c[0] * 0.46 + nat[0] * 0.54,
            c[1] * 0.46 + nat[1] * 0.54,
            c[2] * 0.46 + nat[2] * 0.54];
          k = 0.74 * sh;
        }
      } else {
        const base = rampColor(h);
        const gray = (base[0] + base[1] + base[2]) / 3;
        c = [base[0] * 0.34 + gray * 0.16 + 46,
          base[1] * 0.34 + gray * 0.16 + 48,
          base[2] * 0.34 + gray * 0.16 + 46];
        if (w.lake[i]) c = [38, 76, 98];
        else if (w.river[i] || w.stream[i]) c = [48, 92, 120];
        k = 0.78 * sh;
      }
      if (view !== 'tiers' && isCoast(w, i)) {
        c = [c[0] * 0.55, c[1] * 0.60, c[2] * 0.55];
        k = 1;
      }
      if (view === 'sites' && terr[i] > 0 && !w.lake[i]) {
        const right = x < W - 1 ? terr[i + 1] : terr[i];
        const down = y < H - 1 ? terr[i + W] : terr[i];
        if ((right > 0 && right !== terr[i]) ||
            (down > 0 && down !== terr[i])) {
          c = [24, 30, 36];
          k = 1;
        }
      }
      putColor(data, p, c, k);
    }
  }
  ctx.putImageData(img, 0, 0);
  if (view === 'river') drawWaters(ctx, w, 'strong');
  else if (view === 'sites') drawWaters(ctx, w, 'thin');
  else if (view === 'tiers') drawWaters(ctx, w, 'faint');
  drawSites(ctx, w, sites, view);
}

root.WORLD_SETTLEMENTS_RENDER = {
  render: render, BIOMES: BIOMES, RAMP: RAMP, TIER_R: TIER_R
};

})(typeof window !== 'undefined' ? window : globalThis);
