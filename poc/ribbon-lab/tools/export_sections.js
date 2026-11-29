"use strict";
const fs = require("fs");
const path = require("path");
const coreApi = require("../../world-v2/terrain-core.js");
const hydro = require("../../world-v2/hydrology.js");
const network = require("../../world-v2/river/network.js");
const topology = require("../../world-v2/river/topology.js");
const meander = require("../../world-v2/river/meander.js");
const profileApi = require("../../world-v2/river/profile.js");
const detail = require("../../world-v2/detail.js");

const WORLD_METERS = 71000;
const WIN = 1000;
const OUT_RES = 384;
const SEED = 7;
const OUT_DIR = path.join(__dirname, "..", "terrain");

function buildPipeline() {
  const core = coreApi.buildTerrainCore({ seed: SEED, res: 1024 });
  const hyd = hydro.makeHydrology(core, {});
  const net = network.makeRiverNetwork(hyd, {});
  const solved = topology.makeRiverTopology(net, {});
  const mean = meander.makeMeander(solved, { seed: core.seed });
  const profile = profileApi.makeRiverProfile(solved, mean, { core: core });
  return { core: core, profile: profile };
}

function windowStats(ctx) {
  const core = ctx.core;
  const res = core.res;
  const mpp = WORLD_METERS / res;
  const nWin = Math.floor(WORLD_METERS / WIN);
  const stats = new Array(nWin * nWin);
  for (let wy = 0; wy < nWin; wy++) {
    for (let wx = 0; wx < nWin; wx++) {
      const xM = wx * WIN;
      const yM = wy * WIN;
      const x0 = Math.max(0, Math.floor(xM / mpp));
      const x1 = Math.min(res - 1, Math.floor((xM + WIN - 1e-6) / mpp));
      const y0 = Math.max(0, Math.floor(yM / mpp));
      const y1 = Math.min(res - 1, Math.floor((yM + WIN - 1e-6) / mpp));
      let hmin = Infinity;
      let hmax = -Infinity;
      let sum = 0;
      let n = 0;
      let water = 0;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * res + x;
          const h = core.heightGrid[i] * 1000;
          if (h < hmin) hmin = h;
          if (h > hmax) hmax = h;
          sum += h;
          n++;
          if (core.mask[i] === 0 || core.lakeGrid[i] >= 0) water++;
        }
      }
      stats[wy * nWin + wx] = {
        wx: wx, wy: wy, xM: xM, yM: yM, n: n,
        hmin: hmin, hmax: hmax, meanH: sum / Math.max(1, n),
        relief: hmax - hmin, waterFrac: water / Math.max(1, n),
        pts: 0, mouthPts: 0, nearWaterPts: 0, riverLenM: 0,
      };
    }
  }
  const edges = ctx.profile.edges;
  const mpp2 = WORLD_METERS / core.res;
  for (let e = 0; e < edges.length; e++) {
    const pts = edges[e].points;
    let prev = null;
    for (let s = 0; s < pts.length; s++) {
      const p = pts[s];
      const xw = p.x * mpp2;
      const yw = p.y * mpp2;
      if (xw < 0 || yw < 0 || xw >= WORLD_METERS || yw >= WORLD_METERS) {
        prev = null;
        continue;
      }
      const wx = Math.min(nWin - 1, Math.floor(xw / WIN));
      const wy = Math.min(nWin - 1, Math.floor(yw / WIN));
      const st = stats[wy * nWin + wx];
      st.pts++;
      if (prev) {
        const dx = xw - prev[0];
        const dy = yw - prev[1];
        const d = Math.hypot(dx, dy);
        if (d < 200) st.riverLenM += d;
      }
      prev = [xw, yw];
      const ix = Math.max(0, Math.min(core.res - 1, Math.round(p.x)));
      const iy = Math.max(0, Math.min(core.res - 1, Math.round(p.y)));
      const ci = iy * core.res + ix;
      if (core.mask[ci] === 0) st.mouthPts++;
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = ix + dx;
          const yy = iy + dy;
          if (xx < 0 || yy < 0 || xx >= core.res || yy >= core.res) continue;
          const j = yy * core.res + xx;
          if (core.mask[j] === 0 || core.lakeGrid[j] >= 0) { near = true; break; }
        }
      }
      if (near) st.nearWaterPts++;
    }
  }
  return stats;
}

function statsAt(ctx, xM, yM) {
  const core = ctx.core;
  const res = core.res;
  const mpp = WORLD_METERS / res;
  const x0 = Math.max(0, Math.floor(xM / mpp));
  const x1 = Math.min(res - 1, Math.floor((xM + WIN - 1e-6) / mpp));
  const y0 = Math.max(0, Math.floor(yM / mpp));
  const y1 = Math.min(res - 1, Math.floor((yM + WIN - 1e-6) / mpp));
  let hmin = Infinity;
  let hmax = -Infinity;
  let sum = 0;
  let n = 0;
  let water = 0;
  let sea = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * res + x;
      const h = core.heightGrid[i] * 1000;
      if (h < hmin) hmin = h;
      if (h > hmax) hmax = h;
      sum += h;
      n++;
      if (core.mask[i] === 0) sea++;
      if (core.mask[i] === 0 || core.lakeGrid[i] >= 0) water++;
    }
  }
  return {
    xM: xM, yM: yM, n: n,
    hmin: hmin, hmax: hmax, meanH: sum / Math.max(1, n),
    relief: hmax - hmin, waterFrac: water / Math.max(1, n), seaFrac: sea / Math.max(1, n),
    pts: 1, mouthPts: 0, nearWaterPts: 0, riverLenM: 0, mouth: false,
  };
}

function waterNear(core, px, py, r) {
  const ix = Math.max(0, Math.min(core.res - 1, Math.round(px)));
  const iy = Math.max(0, Math.min(core.res - 1, Math.round(py)));
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = ix + dx;
      const y = iy + dy;
      if (x < 0 || y < 0 || x >= core.res || y >= core.res) continue;
      const i = y * core.res + x;
      if (core.mask[i] === 0) return true;
    }
  }
  return false;
}

function pointCandidates(ctx) {
  const core = ctx.core;
  const mpp = WORLD_METERS / core.res;
  const out = [];
  const seen = Object.create(null);
  for (let e = 0; e < ctx.profile.edges.length; e++) {
    const edge = ctx.profile.edges[e];
    const pts = edge.points;
    for (let s = 0; s < pts.length; s += 12) {
      const p = pts[s];
      if (edge.order < 1) continue;
      let xM = Math.round((p.x * mpp - WIN / 2) / 250) * 250;
      let yM = Math.round((p.y * mpp - WIN / 2) / 250) * 250;
      xM = Math.max(WIN, Math.min(WORLD_METERS - 2 * WIN, xM));
      yM = Math.max(WIN, Math.min(WORLD_METERS - 2 * WIN, yM));
      const key = xM + ":" + yM;
      if (seen[key]) continue;
      seen[key] = 1;
      const st = statsAt(ctx, xM, yM);
      const cix = Math.max(0, Math.min(core.res - 1, Math.round(p.x)));
      const ciy = Math.max(0, Math.min(core.res - 1, Math.round(p.y)));
      st.valleyDepth = st.meanH - core.heightGrid[ciy * core.res + cix] * 1000;
      st.order = edge.order;
      st.mouth = waterNear(core, p.x, p.y, 3);
      st.centerX = p.x * mpp;
      st.centerY = p.y * mpp;
      out.push(st);
    }
  }
  return out;
}

function riverStats(ctx, st) {
  const core = ctx.core;
  const mpp = WORLD_METERS / core.res;
  let pts = 0;
  let mouth = 0;
  let near = 0;
  let len = 0;
  for (let e = 0; e < ctx.profile.edges.length; e++) {
    const edge = ctx.profile.edges[e];
    let prev = null;
    for (let s = 0; s < edge.points.length; s++) {
      const p = edge.points[s];
      const x = p.x * mpp - st.xM;
      const y = p.y * mpp - st.yM;
      if (x < 0 || y < 0 || x > WIN || y > WIN) {
        prev = null;
        continue;
      }
      pts++;
      if (prev) {
        const d = Math.hypot(x - prev[0], y - prev[1]);
        if (d < 200) len += d;
      }
      prev = [x, y];
      const ix = Math.max(0, Math.min(core.res - 1, Math.round(p.x)));
      const iy = Math.max(0, Math.min(core.res - 1, Math.round(p.y)));
      if (core.mask[iy * core.res + ix] === 0) mouth++;
      let isNear = false;
      for (let dy = -2; dy <= 2 && !isNear; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = ix + dx;
          const yy = iy + dy;
          if (xx < 0 || yy < 0 || xx >= core.res || yy >= core.res) continue;
          const j = yy * core.res + xx;
          if (core.mask[j] === 0 || core.lakeGrid[j] >= 0) { isNear = true; break; }
        }
      }
      if (isNear) near++;
    }
  }
  st.pts = pts;
  st.mouthPts = mouth;
  st.nearWaterPts = near;
  st.riverLenM = len;
  return st;
}

function top(stats, filter, score, count) {
  const arr = stats.filter(filter);
  arr.sort(function (a, b) { return score(b) - score(a); });
  return arr.slice(0, count);
}

function fmt(list) {
  return list.map(function (s) {
    return "xM=" + s.xM + " yM=" + s.yM + " relief=" + s.relief.toFixed(1)
      + " meanH=" + s.meanH.toFixed(1) + " water=" + (s.waterFrac * 100).toFixed(1)
      + "% pts=" + s.pts + " len=" + s.riverLenM.toFixed(0)
      + " mouth=" + s.mouthPts + " near=" + s.nearWaterPts;
  }).join("\n");
}

function nearestEdge(profile, core, xM, yM) {
  const mpp = WORLD_METERS / core.res;
  let best = null;
  let bestD = Infinity;
  for (let e = 0; e < profile.edges.length; e++) {
    const pts = profile.edges[e].points;
    for (let s = 0; s < pts.length; s++) {
      const xw = pts[s].x * mpp - xM;
      const yw = pts[s].y * mpp - yM;
      const dx = xw < 0 ? -xw : xw > WIN ? xw - WIN : 0;
      const dy = yw < 0 ? -yw : yw > WIN ? yw - WIN : 0;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = e; }
    }
  }
  return { edge: profile.edges[best], dist: Math.sqrt(bestD) };
}

function riverLineFor(profile, core, xM, yM) {
  const mpp = WORLD_METERS / core.res;
  const lines = [];
  for (let e = 0; e < profile.edges.length; e++) {
    const edge = profile.edges[e];
    const pts = [];
    for (let s = 0; s < edge.points.length; s++) {
      const p = edge.points[s];
      const x = p.x * mpp - xM;
      const y = p.y * mpp - yM;
      if (x < -40 || x > WIN + 40 || y < -40 || y > WIN + 40) continue;
      pts.push([
        Math.round(Math.max(0, Math.min(WIN, x)) * 1000) / 1000,
        Math.round(Math.max(0, Math.min(WIN, y)) * 1000) / 1000,
        Math.round(p.waterElevation * 1000) / 1000,
      ]);
    }
    if (pts.length >= 2) {
      lines.push({
        edgeId: edge.id,
        order: edge.order,
        width: Math.round(edge.width * 100) / 100,
        depth: Math.round(edge.depth * 100) / 100,
        floodplainWidth: Math.round(edge.floodplainWidth * 100) / 100,
        points: pts,
      });
    }
  }
  if (lines.length) return { lines: lines, note: "profile edges inside window" };
  const near = nearestEdge(profile, core, xM, yM);
  const pts = near.edge.points.map(function (p) {
    return [
      Math.round((p.x * mpp - xM) * 1000) / 1000,
      Math.round((p.y * mpp - yM) * 1000) / 1000,
      Math.round(p.waterElevation * 1000) / 1000,
    ];
  });
  return {
    lines: [{
      edgeId: near.edge.id,
      order: near.edge.order,
      width: Math.round(near.edge.width * 100) / 100,
      depth: Math.round(near.edge.depth * 100) / 100,
      floodplainWidth: Math.round(near.edge.floodplainWidth * 100) / 100,
      points: pts,
      fallback: true,
    }],
    note: "no edge inside window; nearest edge at " + near.dist.toFixed(0) + " m",
  };
}

function sampleWater(core, xM, yM, cellM, res) {
  const mpp = WORLD_METERS / core.res;
  const mask = new Uint8Array(res * res);
  const levels = new Float32Array(res * res);
  let waterCells = 0;
  let lakeCells = 0;
  let seaCells = 0;
  for (let gy = 0; gy < res; gy++) {
    const worldY = yM + (gy + 0.5) * cellM;
    const cy = Math.max(0, Math.min(core.res - 1, Math.round(worldY / mpp)));
    for (let gx = 0; gx < res; gx++) {
      const worldX = xM + (gx + 0.5) * cellM;
      const cx = Math.max(0, Math.min(core.res - 1, Math.round(worldX / mpp)));
      const ci = cy * core.res + cx;
      const p = gy * res + gx;
      const lakeId = core.lakeGrid[ci];
      if (lakeId >= 0) {
        mask[p] = 1;
        levels[p] = core.lakeLevels[lakeId];
        waterCells++;
        lakeCells++;
      } else if (core.mask[ci] === 0) {
        mask[p] = 1;
        levels[p] = 0;
        waterCells++;
        seaCells++;
      }
    }
  }
  return { mask: mask, levels: levels, waterCells: waterCells, lakeCells: lakeCells, seaCells: seaCells };
}

function exportSection(name, ctx, sel) {
  const core = ctx.core;
  const mpp = WORLD_METERS / core.res;
  const cellM = WIN / OUT_RES;
  const heights = new Float32Array(OUT_RES * OUT_RES);
  let min = Infinity;
  let max = -Infinity;
  for (let gy = 0; gy < OUT_RES; gy++) {
    const worldY = sel.yM + (gy + 0.5) * cellM;
    const sy = Math.max(0, Math.min(core.res - 1, worldY / mpp));
    for (let gx = 0; gx < OUT_RES; gx++) {
      const worldX = sel.xM + (gx + 0.5) * cellM;
      const sx = Math.max(0, Math.min(core.res - 1, worldX / mpp));
      let v = detail.sampleMonotone(core.heightGrid, core.res, sx, sy) * 1000;
      if (!isFinite(v)) v = 0;
      heights[gy * OUT_RES + gx] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  const water = sampleWater(core, sel.xM, sel.yM, cellM, OUT_RES);
  const river = riverLineFor(ctx.profile, core, sel.xM, sel.yM);
  const f32 = Buffer.from(heights.buffer, heights.byteOffset, heights.byteLength);
  const meta = {
    name: name,
    width: OUT_RES,
    height: OUT_RES,
    unit: "m",
    min: Math.round(min * 1000) / 1000,
    max: Math.round(max * 1000) / 1000,
    xM: sel.xM,
    yM: sel.yM,
    sizeM: WIN,
    cellM: Math.round(cellM * 10000) / 10000,
    source: "poc/world-v2 seed=7 res=1024 base heightGrid sampleMonotone (not carve)",
    selection: {
      relief: Math.round(sel.relief * 100) / 100,
      meanH: Math.round(sel.meanH * 100) / 100,
      waterFrac: Math.round(sel.waterFrac * 10000) / 10000,
      riverPoints: sel.pts,
      riverLengthM: Math.round(sel.riverLenM),
      mouthPoints: sel.mouthPts,
      nearWaterPoints: sel.nearWaterPts,
      why: sel.why,
    },
    riverLine: river.lines,
    riverLineNote: river.note,
    waterMask: {
      encoding: "base64",
      width: OUT_RES,
      height: OUT_RES,
      data: Buffer.from(water.mask).toString("base64"),
    },
    waterLevel: 0,
    lakeLevels: Array.from(core.lakeLevels, function (v) { return Math.round(v * 1000) / 1000; }),
    waterCells: water.waterCells,
    lakeCells: water.lakeCells,
    seaCells: water.seaCells,
  };
  fs.writeFileSync(path.join(OUT_DIR, "w2_sec_" + name + ".f32"), f32);
  fs.writeFileSync(path.join(OUT_DIR, "w2_sec_" + name + ".json"), JSON.stringify(meta));
  return { name: name, min: min, max: max, water: water, river: river };
}

function main() {
  const started = Date.now();
  const ctx = buildPipeline();
  const core = ctx.core;
  console.log("core " + core.res + " seed " + core.seed + " hash " + core.hash + "; "
    + (Date.now() - started) + " ms; profile edges " + ctx.profile.edges.length);
  const cands = pointCandidates(ctx);
  console.log("point-centered candidates: " + cands.length);
  const mountain = top(cands, function (s) {
    return s.order >= 1 && s.waterFrac < 0.10 && s.valleyDepth > 6;
  }, function (s) {
    return s.relief + s.valleyDepth * 2;
  }, 6);
  const plain = top(cands, function (s) {
    return s.order >= 1 && s.waterFrac < 0.03;
  }, function (s) {
    return -s.relief - s.meanH * 0.02;
  }, 6);
  const delta = top(cands, function (s) {
    return s.order >= 1 && s.mouth && s.seaFrac >= 0.10 && s.seaFrac <= 0.50;
  }, function (s) {
    return 100 - Math.abs(s.seaFrac - 0.30) * 400 - s.relief * 0.15;
  }, 8);
  riverStats(ctx, mountain[0]);
  riverStats(ctx, plain[0]);
  riverStats(ctx, delta[0]);
  console.log("MOUNTAIN top:\n" + fmt(mountain));
  console.log("PLAIN top:\n" + fmt(plain));
  console.log("DELTA top:\n" + fmt(delta));
  if (!mountain.length || !plain.length || !delta.length) {
    throw new Error("window selection failed: mountain=" + mountain.length
      + " plain=" + plain.length + " delta=" + delta.length);
  }
  mountain[0].why = "highest relief with v2 river in window";
  plain[0].why = "lowest relief with v2 river and land all around";
  delta[0].why = "river reaches sea/lake in window";
  const out = [
    exportSection("mountain", ctx, mountain[0]),
    exportSection("plain", ctx, plain[0]),
    exportSection("delta", ctx, delta[0]),
  ];
  for (let i = 0; i < out.length; i++) {
    const o = out[i];
    console.log(o.name + ": min " + o.min.toFixed(1) + " max " + o.max.toFixed(1)
      + " water " + o.water.waterCells + " riverEdges " + o.river.lines.length
      + " (" + o.river.note + ")");
  }
  console.log("done " + (Date.now() - started) + " ms");
}

main();
