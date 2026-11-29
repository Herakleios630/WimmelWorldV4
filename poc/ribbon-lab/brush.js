"use strict";
function readControls() {
  S.view = $("view").value;
  S.kernel = $("kernel").value;
  S.xa = +$("xa").value;
  S.xc = +$("xc").value;
  S.cw = +$("cw").value;
  S.bank = +$("bank").value;
  S.aue = +$("aue").value;
  S.wall = +$("wall").value;
  S.margin = +$("margin").value;
  S.water = +$("water").value;
  S.tiefe = +$("tiefe").value;
  S.bankH = +$("bankh").value;
  S.aueSlope = +$("aueslope").value;
  S.slope = +$("slope").value;
  S.roughness = +$("rough").value;
  S.wavelength = +$("wavelength").value;
  S.falloff = +$("falloff").value;
  S.sourceTaper = +$("sourcetaper").value;
  S.asym = $("asym").checked;
  S.uphill = +$("uphill").value;
  S.downhill = +$("downhill").value;
  S.scale = +$("scale").value;
  S.influence = +$("influence").value;
  S.aueFactor = +$("auefactor").value;
  S.cMax = +$("cmax").value;
  S.fMax = +$("fmax").value;
  S.aueOffset = +$("aueoffset").value;
  S.sMax = +$("smax").value;
  S.render = $("render").value;
  TERRAIN.scale = +$("terrainscale").value;
  S.shrink = $("shrink").checked;
  S.perZone = $("perzone").checked;
  S.curvX = $("curvx").checked;
  S.centerline = $("centerline").checked;
  S.debug = $("debug").checked;
  S.baseShade = $("baseshade").checked;
  S.sizeB = +$("sizeb").value;
  const keys = ["xa", "xc", "cw", "sizeb", "bank", "aue", "auefactor", "cmax", "fmax", "aueoffset", "wall", "smax", "margin", "falloff", "sourcetaper", "scale", "influence", "water", "tiefe", "bankh", "aueslope", "rough", "wavelength", "uphill", "downhill", "terrainscale", "slope"];
  for (let i = 0; i < keys.length; i++) $(keys[i] + "_v").textContent = $(keys[i]).value;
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
}
function applyPreset(name) {
  const raw = PRESETS[name];
  if (!raw) return;
  $("sizeb").value = name === "confluence" ? "0.65" : "1";
  $("slope").value = name === "slope" ? "8" : "0";
  if (name === "terrain") {
    generateTerrain();
    TERRAIN.active = true;
    $("slope").value = "0";
  } else {
    TERRAIN.active = false;
  }
  if (Array.isArray(raw[0][0])) {
    S.polylines = raw.map((river) => river.map((p) => p.slice()));
  } else {
    S.polylines = [raw.map((p) => p.slice())];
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
}
function loadTerrainBin(url, metaUrl, done) {
  const metaP = metaUrl ? fetch(metaUrl).then((r) => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null);
  metaP.then((meta) => fetch(url).then((r) => {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.arrayBuffer();
  }).then((buf) => {
    applyFloatBuffer(buf);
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
  if (pts.length >= 2) S.polylines = [pts.map((p) => p.slice())];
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
    S.polylines = [draft.map((p) => p.slice())];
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
if (params.has("hscale")) $("terrainscale").value = params.get("hscale");
const numKeys = ["xa", "xc", "cw", "bank", "aue", "auefactor", "cmax", "fmax", "aueoffset", "wall", "smax", "margin", "slope", "falloff", "sourcetaper", "uphill", "downhill", "terrainscale", "scale", "influence"];
for (let i = 0; i < numKeys.length; i++) {
  if (params.has(numKeys[i])) $(numKeys[i]).value = params.get(numKeys[i]);
}
const selKeys = ["view", "render", "kernel"];
for (let i = 0; i < selKeys.length; i++) {
  if (params.has(selKeys[i])) $(selKeys[i]).value = params.get(selKeys[i]);
}
const chkKeys = ["shrink", "perzone", "curvx", "centerline", "debug", "baseshade", "asym"];
for (let i = 0; i < chkKeys.length; i++) {
  if (params.has(chkKeys[i])) $(chkKeys[i]).checked = params.get(chkKeys[i]) === "1";
}
applyPreset(PRESETS[params.get("preset")] ? params.get("preset") : "bend");
readControls();
render();
const terrainBin = params.get("terrainBin");
const terrainMeta = params.get("terrainMeta");
const terrainUrl = params.get("terrain");
if (terrainBin) {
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
