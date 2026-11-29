"use strict";
function setVal(id, v) {
  const el = $(id);
  if (el) el.value = v;
}
function readControls() {
  S.view = $("view").value;
  S.kernel = $("kernel").value;
  S.xa = +$("xa").value;
  S.xc = +$("xc").value;
  S.cw = +$("cw").value;
  S.sizeB = +$("sizeb").value;
  S.aueOffset = +$("aueoffset").value;
  S.aueSlope = +$("aueslope").value;
  S.roughness = +$("rough").value;
  S.wavelength = +$("wavelength").value;
  S.sourceTaper = +$("sourcetaper").value;
  S.scale = +$("scale").value;
  S.a0 = +$("a0").value;
  S.lam = +$("lam").value;
  S.T0 = +$("t0").value;
  S.wmin = +$("wmin").value;
  S.wmax = +$("wmax").value;
  S.freeboard = +$("freeboard").value;
  S.minDrop = +$("mindrop").value;
  S.slope = +$("slope").value;
  S.render = $("render").value;
  TERRAIN.scale = +$("terrainscale").value;
  S.perZone = $("perzone").checked;
  S.curvX = $("curvx").checked;
  S.centerline = $("centerline").checked;
  S.debug = $("debug").checked;
  S.baseShade = $("baseshade").checked;
  const keys = ["xa", "xc", "cw", "sizeb", "aueoffset", "aueslope", "rough", "wavelength", "sourcetaper", "scale", "a0", "lam", "t0", "wmin", "wmax", "freeboard", "mindrop", "terrainscale", "slope"];
  for (let i = 0; i < keys.length; i++) {
    const out = $(keys[i] + "_v");
    if (out) out.textContent = $(keys[i]).value;
  }
}
let timer = 0;
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(render, 80);
}
function generateTerrain() {
  if (!TERRAIN.grid) TERRAIN.grid = new Float32Array(GRID * GRID);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const wx = (x + 0.5) * CELL;
      const wy = (y + 0.5) * CELL;
      const n1 = vnoise(wx / 220 + 11.2, wy / 220 + 7.4);
      const n2 = vnoise(wx / 95 + 3.7, wy / 95 + 19.1);
      const n3 = vnoise(wx / 45 + 5.5, wy / 45 + 2.2);
      let v = 0.5 + (n1 - 0.5) * 0.75 + (n2 - 0.5) * 0.18 + (n3 - 0.5) * 0.05;
      v = Math.max(0, Math.min(1, v));
      TERRAIN.grid[y * GRID + x] = v;
    }
  }
  TERRAIN.active = true;
  TERRAIN.raw = false;
  TERRAIN.meta = null;
  TERRAIN.sizeM = WORLD;
  TERRAIN.waterMask = null;
}
function generateAdaptiveTerrain(kind) {
  if (!TERRAIN.grid) TERRAIN.grid = new Float32Array(GRID * GRID);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const wx = (x + 0.5) * CELL;
      const wy = (y + 0.5) * CELL;
      const m = kind === "mountain" ? 1 : kind === "plain" ? 0 : 1 - smoother5(clamp01((wx - 240) / 420));
      const trend = 0.6 - 0.0003 * wx - (kind === "plain" ? 0.08 : 0);
      const n1 = vnoise(wx / 260 + 11.2, wy / 260 + 7.4);
      const n2 = vnoise(wx / 72 + 3.7, wy / 72 + 19.1);
      const n3 = vnoise(wx / 26 + 5.5, wy / 26 + 2.2);
      let v = trend + (n1 - 0.5) * 0.05 + m * ((n2 - 0.5) * 0.36 + (n3 - 0.5) * 0.14);
      v = Math.max(0, Math.min(1, v));
      TERRAIN.grid[y * GRID + x] = v;
    }
  }
  TERRAIN.active = true;
  TERRAIN.raw = false;
  TERRAIN.meta = null;
  TERRAIN.sizeM = WORLD;
  TERRAIN.waterMask = null;
}
function applyPreset(name) {
  const mixed = name === "mountain" || name === "plain";
  const raw = mixed ? PRESETS.adaptive : PRESETS[name];
  if (!raw) return;
  setVal("sizeb", name === "confluence" ? "0.65" : "1");
  setVal("slope", name === "slope" ? "8" : "0");
  if (name === "plain") {
    generateAdaptiveTerrain("plain");
    setVal("a0", "160");
    setVal("lam", "8");
    setVal("t0", "110");
    setVal("wmin", "0.5");
    setVal("wmax", "1.6");
  } else if (name === "mountain") {
    generateAdaptiveTerrain("mountain");
    setVal("a0", "30");
    setVal("lam", "14");
    setVal("t0", "50");
    setVal("wmin", "0.15");
    setVal("wmax", "0.9");
  } else {
    if (name === "adaptive" || name === "terrain") {
      if (name === "adaptive") generateAdaptiveTerrain("adaptive");
      else generateTerrain();
      setVal("slope", "0");
    } else {
      TERRAIN.active = false;
    }
    setVal("a0", "120");
    setVal("lam", "10");
    setVal("t0", "90");
    setVal("wmin", "0.35");
    setVal("wmax", "1.6");
  }
  if (Array.isArray(raw[0][0])) {
    S.polylines = raw.map((river, i) => asEdge(river, i));
  } else {
    S.polylines = [asEdge(raw, 0)];
  }
}
let draft = null;
function drawPreview() {
  octx.clearRect(0, 0, PX, PX);
  if (!draft || draft.length < 2) return;
  octx.strokeStyle = "#ff6b5e";
  octx.lineWidth = 2;
  octx.beginPath();
  for (let i = 0; i < draft.length; i++) {
    const p = draft[i];
    if (i) octx.lineTo(p[0] * K, p[1] * K);
    else octx.moveTo(p[0] * K, p[1] * K);
  }
  octx.stroke();
}
function toWorld(e) {
  const r = $("ov").getBoundingClientRect();
  return [(e.clientX - r.left) * WORLD / r.width, (e.clientY - r.top) * WORLD / r.height];
}
function savePng() {
  $("c").toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ribbon_" + S.view + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}
function setTerrainMsg(text) {
  const el = $("terrainmsg");
  if (el) el.textContent = text;
}
function applyTerrainPixels(data) {
  if (!TERRAIN.grid) TERRAIN.grid = new Float32Array(GRID * GRID);
  for (let i = 0; i < GRID * GRID; i++) {
    const o = i * 4;
    TERRAIN.grid[i] = (data[o] * 0.2126 + data[o + 1] * 0.7152 + data[o + 2] * 0.0722) / 255;
  }
  TERRAIN.active = true;
  TERRAIN.raw = false;
  TERRAIN.scale = +$("terrainscale").value;
  TERRAIN.meta = null;
  TERRAIN.sizeM = WORLD;
  TERRAIN.waterMask = null;
}
function sampleTerrainImage(img) {
  const c = document.createElement("canvas");
  c.width = GRID;
  c.height = GRID;
  const cx = c.getContext("2d");
  cx.drawImage(img, 0, 0, GRID, GRID);
  applyTerrainPixels(cx.getImageData(0, 0, GRID, GRID).data);
}
function applyFloatBuffer(buffer) {
  const n = GRID * GRID;
  if (!buffer || buffer.byteLength < n * 4) throw new Error("f32 too short");
  const dv = new DataView(buffer);
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = dv.getFloat32(i * 4, true);
  TERRAIN.grid = g;
  TERRAIN.active = true;
  TERRAIN.raw = true;
  TERRAIN.meta = null;
  TERRAIN.sizeM = WORLD;
  TERRAIN.waterMask = null;
}
const SECTION_UI = {
  mountain: { a0: 30, lam: 14, t0: 50, wmin: 0.15, wmax: 0.9, scale: 0.5 },
  plain: { a0: 160, lam: 8, t0: 110, wmin: 0.5, wmax: 1.6, scale: 0.5 },
  delta: { a0: 180, lam: 6, t0: 140, wmin: 0.6, wmax: 1.8, scale: 0.5 }
};
function applySectionMeta(meta) {
  TERRAIN.meta = meta || null;
  TERRAIN.sizeM = meta && meta.sizeM > 0 ? meta.sizeM : WORLD;
  TERRAIN.waterLevel = meta && typeof meta.waterLevel === "number" ? meta.waterLevel : 0;
  const relief = meta && isFinite(meta.max - meta.min) ? Math.max(5, meta.max - meta.min) : 80;
  TERRAIN.scale = Math.min(500, Math.max(5, Math.round(relief)));
  setVal("terrainscale", TERRAIN.scale);
  TERRAIN.waterMask = null;
  if (meta && meta.waterMask) {
    const src = typeof meta.waterMask === "string" ? meta.waterMask : meta.waterMask.data;
    if (src) {
      const raw = atob(src);
      if (raw.length === GRID * GRID) {
        const mask = new Uint8Array(GRID * GRID);
        for (let i = 0; i < mask.length; i++) mask[i] = raw.charCodeAt(i) ? 1 : 0;
        TERRAIN.waterMask = mask;
      }
    }
  }
}
function riverLineFromMeta(meta) {
  const scale = WORLD / (meta && meta.sizeM > 0 ? meta.sizeM : WORLD);
  const out = [];
  const edges = meta && Array.isArray(meta.riverLine) ? meta.riverLine : [];
  for (let e = 0; e < edges.length; e++) {
    const edge = Array.isArray(edges[e]) ? { points: edges[e] } : edges[e];
    const src = edge && Array.isArray(edge.points) ? edge.points : null;
    if (!src) continue;
    const pts = [];
    for (let i = 0; i < src.length; i++) {
      if (!Array.isArray(src[i]) || src[i].length < 2) continue;
      const z = src[i].length > 2 && isFinite(src[i][2]) ? +src[i][2] : null;
      pts.push([src[i][0] * scale, src[i][1] * scale, z]);
    }
    if (pts.length < 2) continue;
    const width = edge.width > 0 ? +edge.width : 0;
    const depth = edge.depth > 0 ? +edge.depth : 0;
    const fp = edge.floodplainWidth > 0 ? +edge.floodplainWidth : null;
    out.push({
      edgeId: edge.edgeId || ("edge-" + e),
      width: width,
      depth: depth,
      order: edge.order > 0 ? +edge.order : 2,
      floodplainWidth: fp,
      points: pts,
    });
  }
  return out;
}
function applySectionPreset(name) {
  const p = SECTION_UI[name];
  if (!p) return;
  setVal("a0", p.a0);
  setVal("lam", p.lam);
  setVal("t0", p.t0);
  setVal("wmin", p.wmin);
  setVal("wmax", p.wmax);
  setVal("scale", p.scale);
}
function applySection(name) {
  if (!SECTION_UI[name]) return;
  const base = "terrain/w2_sec_" + name;
  setTerrainMsg("Sektion " + name + " laedt ...");
  fetch(base + ".json").then((r) => {
    if (!r.ok) throw new Error("HTTP " + r.status + " " + base + ".json");
    return r.json();
  }).then((meta) => fetch(base + ".f32").then((r) => {
    if (!r.ok) throw new Error("HTTP " + r.status + " " + base + ".f32");
    return r.arrayBuffer();
  }).then((buf) => {
    applyFloatBuffer(buf);
    applySectionMeta(meta);
    applySectionPreset(name);
    const lines = riverLineFromMeta(meta);
    $("view").value = params.has("view") ? params.get("view") : "height";
    readControls();
    if (lines.length) {
      S.polylines = lines;
      render();
      setTerrainMsg("Sektion " + name + ": xM " + meta.xM + ", yM " + meta.yM
        + ", " + meta.riverLine.length + " RiverLine-Kanten, "
        + (TERRAIN.waterMask ? meta.waterCells + " Wasserzellen" : "kein Wasser"));
    } else {
      autoValley();
      setTerrainMsg("Sektion " + name + ": keine RiverLine - Auto-Tal");
    }
  })).catch((err) => {
    S.polylines = [];
    generateTerrain();
    setTerrainMsg("Sektion-Fehler: " + err.message + " - HTTP-Server noetig: python -m http.server 8768 --directory poc");
    readControls();
    render();
  });
}
function loadTerrainBin(url, metaUrl, done) {
  const metaP = metaUrl ? fetch(metaUrl).then((r) => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null);
  metaP.then((meta) => fetch(url).then((r) => {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.arrayBuffer();
  }).then((buf) => {
    applyFloatBuffer(buf);
    applySectionMeta(meta);
    const mn = meta && typeof meta.min === "number" ? meta.min.toFixed(1) : "?";
    const mx = meta && typeof meta.max === "number" ? meta.max.toFixed(1) : "?";
    setTerrainMsg("Float-Terrain: " + url + " (" + mn + "-" + mx + " m)");
    if (done) done();
  })).catch(() => {
    generateTerrain();
    setTerrainMsg("Float-Terrain-Fehler: " + url + " - Fallback");
    if (done) done();
  });
}
function fillDepressions(g) {
  const n = GRID * GRID;
  const filled = new Float32Array(n);
  const seen = new Uint8Array(n);
  const heapH = new Float32Array(n);
  const heapI = new Int32Array(n);
  let size = 0;
  const push = (h, i) => {
    let k = size++;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapH[p] <= h) break;
      heapH[k] = heapH[p];
      heapI[k] = heapI[p];
      k = p;
    }
    heapH[k] = h;
    heapI[k] = i;
  };
  const pop = () => {
    const h = heapH[0];
    const i = heapI[0];
    size--;
    const lh = heapH[size];
    const li = heapI[size];
    let k = 0;
    while (true) {
      let c = 2 * k + 1;
      if (c >= size) break;
      if (c + 1 < size && heapH[c + 1] < heapH[c]) c++;
      if (heapH[c] >= lh) break;
      heapH[k] = heapH[c];
      heapI[k] = heapI[c];
      k = c;
    }
    heapH[k] = lh;
    heapI[k] = li;
    return [h, i];
  };
  for (let x = 0; x < GRID; x++) {
    for (const y of [0, GRID - 1]) {
      const i = y * GRID + x;
      if (!seen[i]) {
        seen[i] = 1;
        filled[i] = g[i];
        push(g[i], i);
      }
    }
  }
  for (let y = 1; y < GRID - 1; y++) {
    for (const x of [0, GRID - 1]) {
      const i = y * GRID + x;
      if (!seen[i]) {
        seen[i] = 1;
        filled[i] = g[i];
        push(g[i], i);
      }
    }
  }
  while (size > 0) {
    const [h, i] = pop();
    const x = i % GRID;
    const y = (i - x) / GRID;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= GRID || yy >= GRID) continue;
        const j = yy * GRID + xx;
        if (seen[j]) continue;
        seen[j] = 1;
        const nh = Math.max(g[j], h + 1e-4);
        filled[j] = nh;
        push(nh, j);
      }
    }
  }
  return filled;
}
function autoValley() {
  if (!TERRAIN.active || !TERRAIN.grid) generateTerrain();
  const g = TERRAIN.grid;
  const filled = fillDepressions(g);
  let best = -Infinity;
  let bx = Math.floor(GRID / 2);
  let by = Math.floor(GRID / 2);
  for (let y = Math.floor(GRID * 0.2); y < Math.floor(GRID * 0.8); y++) {
    for (let x = Math.floor(GRID * 0.25); x < Math.floor(GRID * 0.75); x++) {
      const v = g[y * GRID + x];
      if (v > best) {
        best = v;
        bx = x;
        by = y;
      }
    }
  }
  const pts = [];
  let x = bx;
  let y = by;
  let px = (x + 0.5) * CELL;
  let py = (y + 0.5) * CELL;
  pts.push([px, py]);
  for (let step = 0; step < GRID * 4; step++) {
    let nx = x;
    let ny = y;
    let nv = filled[y * GRID + x];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= GRID || yy >= GRID) continue;
        const v = filled[yy * GRID + xx];
        if (v < nv) {
          nv = v;
          nx = xx;
          ny = yy;
        }
      }
    }
    if (nv >= filled[y * GRID + x]) break;
    x = nx;
    y = ny;
    const wx = (x + 0.5) * CELL;
    const wy = (y + 0.5) * CELL;
    if (Math.hypot(wx - px, wy - py) >= 10) {
      pts.push([wx, wy]);
      px = wx;
      py = wy;
    }
    if (x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1) {
      const last = pts[pts.length - 1];
      if (Math.abs(last[0] - wx) + Math.abs(last[1] - wy) > 1e-6) pts.push([wx, wy]);
      break;
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i + 1 < pts.length; i++) {
      pts[i] = [(pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4];
    }
  }
  if (pts.length >= 2) S.polylines = [asEdge(pts, 0)];
  const prev = $("terrainmsg") ? $("terrainmsg").textContent : "";
  setTerrainMsg((prev ? prev + " - " : "") + "Auto-Tal: " + pts.length + " Stuetzpunkte");
  readControls();
  render();
}
function loadTerrainUrl(url, done) {
  const img = new Image();
  img.onload = () => {
    sampleTerrainImage(img);
    setTerrainMsg("Terrain: " + url);
    if (done) done();
  };
  img.onerror = () => {
    generateTerrain();
    setTerrainMsg("Terrain-Fehler: " + url + " - Fallback-Terrain");
    if (done) done();
  };
  img.src = url;
}
function loadTerrainFile(file) {
  if (!file) return;
  if (file.name.toLowerCase().endsWith(".f32")) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        applyFloatBuffer(fr.result);
        setTerrainMsg("Float-Terrain: " + file.name);
      } catch (e) {
        generateTerrain();
        setTerrainMsg("Float-Fehler: " + file.name + " - Fallback");
      }
      render();
    };
    fr.onerror = () => {
      generateTerrain();
      setTerrainMsg("Float-Fehler: " + file.name + " - Fallback");
      render();
    };
    fr.readAsArrayBuffer(file);
    return;
  }
  const img = new Image();
  img.onload = () => {
    sampleTerrainImage(img);
    setTerrainMsg("Terrain: " + file.name);
    render();
  };
  img.onerror = () => {
    generateTerrain();
    setTerrainMsg("Terrain-Fehler: " + file.name + " - Fallback");
    render();
  };
  img.src = URL.createObjectURL(file);
}
$("ov").addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  draft = [toWorld(e)];
  drawPreview();
});
$("ov").addEventListener("mousemove", (e) => {
  if (!draft) return;
  const p = toWorld(e);
  const last = draft[draft.length - 1];
  if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 5) return;
  draft.push(p);
  drawPreview();
});
window.addEventListener("mouseup", () => {
  if (!draft) return;
  if (draft.length >= 2) {
    S.polylines = [asEdge(draft, 0)];
    draft = null;
    drawPreview();
    render();
  } else {
    draft = null;
    drawPreview();
  }
});
document.querySelectorAll("#panel input, #panel select").forEach((node) => {
  node.addEventListener("input", () => {
    readControls();
    schedule();
  });
});
document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyPreset(btn.dataset.preset);
    render();
  });
});
document.querySelectorAll("[data-section]").forEach((btn) => {
  btn.addEventListener("click", () => {
    applySection(btn.dataset.section);
  });
});
$("terrainfile").addEventListener("change", (e) => {
  loadTerrainFile(e.target.files[0]);
});
$("autovalley").addEventListener("click", autoValley);
$("renderBtn").addEventListener("click", render);
$("png").addEventListener("click", savePng);
$("clear").addEventListener("click", () => {
  S.polylines = [];
  render();
});
S.shot = params.get("shot") === "1";
if (S.shot) {
  document.body.style.background = "#000";
  document.body.style.margin = "0";
  const app = $("app");
  if (app) {
    app.style.padding = "0";
    app.style.gap = "0";
  }
  const panel = $("panel");
  if (panel) panel.style.display = "none";
  const metrics = $("metrics");
  if (metrics) metrics.style.display = "none";
  const stage = $("stage");
  if (stage) stage.style.border = "none";
}
if (params.has("hscale")) $("terrainscale").value = params.get("hscale");
const numKeys = ["xa", "xc", "cw", "sizeb", "aueoffset", "aueslope", "rough", "wavelength", "sourcetaper", "scale", "a0", "lam", "t0", "wmin", "wmax", "freeboard", "mindrop", "slope", "terrainscale"];
for (let i = 0; i < numKeys.length; i++) {
  if (params.has(numKeys[i])) $(numKeys[i]).value = params.get(numKeys[i]);
}
const selKeys = ["view", "render", "kernel"];
for (let i = 0; i < selKeys.length; i++) {
  if (params.has(selKeys[i])) $(selKeys[i]).value = params.get(selKeys[i]);
}
const chkKeys = ["perzone", "curvx", "centerline", "debug", "baseshade"];
for (let i = 0; i < chkKeys.length; i++) {
  if (params.has(chkKeys[i])) $(chkKeys[i]).checked = params.get(chkKeys[i]) === "1";
}
const sectionName = params.get("section");
const sectionKey = sectionName && SECTION_UI[sectionName] ? sectionName : null;
const presetName = params.get("preset");
if (!sectionKey) {
  applyPreset(PRESETS[presetName] ? presetName : presetName === "mountain" || presetName === "plain" ? presetName : "bend");
}
readControls();
if (!sectionKey) render();
const terrainBin = params.get("terrainBin");
const terrainMeta = params.get("terrainMeta");
const terrainUrl = params.get("terrain");
if (sectionKey) {
  applySection(sectionKey);
} else if (terrainBin) {
  loadTerrainBin(terrainBin, terrainMeta, () => {
    if (params.get("river") === "auto") autoValley();
    else {
      readControls();
      render();
    }
  });
} else if (terrainUrl) {
  loadTerrainUrl(terrainUrl, () => {
    if (params.get("river") === "auto") autoValley();
    else {
      readControls();
      render();
    }
  });
} else if (params.get("river") === "auto") {
  autoValley();
}
