(function () {
  'use strict';

  const root = typeof globalThis !== 'undefined' ? globalThis : this;
  const WORLD_METERS = 71000;
  const SIZE_M = 1000;
  const OVERLAP_M = 200;
  const CHUNK_SPAN = 3;
  const CHUNK_SIZE = 69;
  const CHUNK_PX = CHUNK_SPAN * CHUNK_SIZE;
  const CHUNK_X = Math.floor((SIZE_M - CHUNK_PX) / 2);
  const CHUNK_Y = Math.floor((SIZE_M - CHUNK_PX) / 2);

  const WORLD_WEIGHTS = {
    terrain: 55,
    hydrology: 8,
    network: 4,
    topology: 10,
    meander: 5,
    profile: 3,
    carve: 7,
    water: 4,
    render: 4,
  };

  const DETAIL_WEIGHTS = {
    'detail-base': 40,
    'detail-carve': 30,
    'detail-water': 15,
    chunk: 15,
  };

  const WORLD_LABELS = {
    terrain: 'Terrain',
    hydrology: 'Hydrologie',
    network: 'Flussnetz',
    topology: 'Topologie',
    meander: 'Mäander',
    profile: 'Längsprofil',
    carve: 'Einschnitt',
    water: 'Wasser',
    render: 'Render',
  };

  const DETAIL_LABELS = {
    'detail-base': 'Detail · Basis',
    'detail-carve': 'Detail · Einschnitt',
    'detail-water': 'Detail · Wasser',
    chunk: 'Chunk 3x3',
  };

  const CANCEL = { w2Canceled: true };

  function isCancel(err) {
    return err === CANCEL || (err && err.w2Canceled === true);
  }

  function params() {
    const out = {};
    try {
      const q = new URLSearchParams(root.location.search);
      out.seed = q.get('seed');
      out.res = q.get('res');
      out.selftest = q.get('selftest');
      out.aoiX = q.get('aoiX');
      out.aoiY = q.get('aoiY');
      out.view = q.get('view');
      out.mode = q.get('mode');
      out.cancelAt = q.get('cancelAt');
    } catch (e) {}
    return out;
  }

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function now() {
    return (root.performance && root.performance.now) ? root.performance.now() : 0;
  }

  function tick() {
    return new Promise(function (resolve) {
      root.setTimeout(resolve, 0);
    });
  }

  function countMask(mask) {
    if (!mask) return 0;
    let n = 0;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i]) n++;
    }
    return n;
  }

  function countBand(water) {
    if (!water) return 0;
    const band = water.waterBand || water;
    let n = 0;
    for (let i = 0; i < band.length; i++) {
      if (band[i]) n++;
    }
    return n;
  }

  function countCoverage(field, threshold) {
    if (!field) return 0;
    let n = 0;
    for (let i = 0; i < field.length; i++) {
      if (field[i] >= threshold) n++;
    }
    return n;
  }

  function materialSummary(field) {
    if (!field) return '-';
    const names = ['grass', 'dirt', 'rock', 'sand', 'mud', 'gravel', 'snow', 'water'];
    const counts = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < field.length; i++) {
      if (field[i] < counts.length) counts[field[i]]++;
    }
    const out = [];
    for (let i = 0; i < counts.length; i++) {
      if (counts[i] > 0) out.push(names[i] + '=' + counts[i]);
    }
    return out.join(' ');
  }

  function terrainPercent(step) {
    const phase = step && step.phase;
    const p = step && isFinite(step.progress) ? step.progress : 0;
    if (phase === 'erosion') return 4 + 76 * p;
    if (phase === 'lakes') return 84 + 12 * p;
    if (phase === 'rivers') return 97;
    if (phase === 'metrics') return 99;
    if (phase === 'terrain') return 2 + 2 * p;
    return 2;
  }

  function terrainLabel(step) {
    const phase = step && step.phase;
    const iteration = step && step.iteration;
    const progress = step && isFinite(step.progress) ? step.progress : 0;
    if (phase === 'erosion') {
      let total = 0;
      if (iteration && progress > 0) total = Math.round(iteration / progress);
      return 'Terrain · Erosion ' + (iteration || 0) + (total ? '/' + total : '');
    }
    if (phase === 'lakes') return 'Terrain · Seen';
    if (phase === 'rivers') return 'Terrain · Flüsse';
    if (phase === 'metrics') return 'Terrain · Metriken';
    if (phase === 'terrain' && step && step.step) return 'Terrain · ' + step.step;
    return 'Terrain · Aufbau';
  }

  function chooseWindow(water, res) {
    const mpp = WORLD_METERS / res;
    const half = SIZE_M / 2;
    const edge = 20;
    for (let p = 0; p < water.waterBand.length; p++) {
      if (!water.waterBand[p]) continue;
      const px = p % res;
      const py = (p / res) | 0;
      const wx = (px + 0.5) * mpp;
      const wy = (py + 0.5) * mpp;
      const xM = Math.round(wx - half);
      const yM = Math.round(wy - half);
      if (xM < 0 || yM < 0) continue;
      if (xM + SIZE_M + OVERLAP_M > WORLD_METERS) continue;
      if (yM + SIZE_M + OVERLAP_M > WORLD_METERS) continue;
      if (wx - xM < edge || wy - yM < edge) continue;
      if (xM + SIZE_M - wx < edge || yM + SIZE_M - wy < edge) continue;
      return { xM: xM, yM: yM, wx: wx, wy: wy };
    }
    return null;
  }

  function init() {
    const q = params();
    const seedSelect = document.getElementById('seed');
    const resSelect = document.getElementById('res');
    const buildBtn = document.getElementById('build');
    const mainCanvas = document.getElementById('map');
    const detailCanvas = document.getElementById('detail');
    const chunkCanvas = document.getElementById('chunks');
    const modeSelect = document.getElementById('mode');
    const status = document.getElementById('status');
    const info = document.getElementById('clickinfo');
    const banner = document.getElementById('banner');
    const loading = document.getElementById('loading');
    const loadingTitle = document.getElementById('loading-title');
    const loadingStatus = document.getElementById('loading-status');
    const loadingCancel = document.getElementById('loading-cancel');
    const totalBar = document.querySelector('[data-bar="total"] i');
    const totalText = document.querySelector('[data-bar="total"]').parentNode.querySelector('.pms');
    const stepLabel = document.getElementById('loading-step-label');
    const stepBar = document.querySelector('[data-bar="step"] i');
    const stepText = document.querySelector('[data-bar="step"]').parentNode.querySelector('.pms');

    let seed = parseInt(q.seed, 10);
    if (!(seed === 7 || seed === 8)) seed = 7;
    let res = parseInt(q.res, 10);
    if (!(res === 512 || res === 1024)) res = 1024;
    seedSelect.value = String(seed);
    resSelect.value = String(res);

    const selftest = q.selftest === '1';
    const cancelAt = q.cancelAt || null;
    const view = q.view;
    let mode = q.mode;
    if (mode !== 'material' && mode !== 'height' && mode !== 'water') mode = 'material';
    if (modeSelect) modeSelect.value = mode;
    if (view === 'main' || view === 'detail' || view === 'chunks') {
      document.body.dataset.view = view;
    }

    let current = null;
    let building = false;
    let detailBuilding = false;
    let canceled = false;
    let worldDone = 0;
    let detailDone = 0;
    let doneList = [];

    function showLoading(title) {
      loading.hidden = false;
      loading.dataset.loading = '1';
      loadingTitle.textContent = title || 'Welt wird geladen';
      loadingStatus.textContent = 'Initialisiere ...';
      stepLabel.textContent = 'Start';
      stepBar.style.width = '0%';
      stepText.textContent = '';
      root.__W2_LOADING_SEEN__ = true;
      document.body.dataset.loadingSeen = 'true';
    }

    function hideLoading() {
      loading.dataset.loading = '0';
      loading.hidden = true;
    }

    function throwIfCanceled() {
      if (canceled) throw CANCEL;
    }

    function setStep(label, percent, ms) {
      if (label !== null && label !== undefined) {
        stepLabel.textContent = label;
        loadingStatus.textContent = label;
      }
      const value = clamp(percent, 0, 100);
      stepBar.style.width = value.toFixed(1) + '%';
      if (ms !== undefined && ms !== null) stepText.textContent = ms + ' ms';
      else stepText.textContent = Math.round(value) + '%';
    }

    function setStatus(text) {
      status.textContent = text;
      if (loadingStatus) loadingStatus.textContent = text.split('\n')[0];
    }

    function setTotal(worldPart) {
      const part = worldPart === undefined ? worldDone : worldPart;
      const value = clamp((part + detailDone) / 2, 0, 100);
      totalBar.style.width = value.toFixed(1) + '%';
      totalText.textContent = Math.round(value) + '%';
    }

    function pushDone(name) {
      if (doneList.indexOf(name) < 0) doneList.push(name);
      document.body.dataset.phasesDone = doneList.join(',');
    }

    function resetBars() {
      worldDone = 0;
      detailDone = 0;
      doneList = [];
      document.body.dataset.phasesDone = '';
      setTotal(0);
      setStep('Start', 0);
    }

    async function worldPhase(name, fn, timings) {
      throwIfCanceled();
      setStep(WORLD_LABELS[name] || name, 0);
      await tick();
      throwIfCanceled();
      const started = now();
      const value = fn();
      const ms = Math.round(now() - started);
      timings[name] = ms;
      setStep(WORLD_LABELS[name] || name, 100, ms);
      worldDone += WORLD_WEIGHTS[name];
      setTotal(worldDone);
      pushDone(name);
      if (cancelAt === name) {
        canceled = true;
        throw CANCEL;
      }
      throwIfCanceled();
      await tick();
      return value;
    }

    function detailPhase(name, ms, timings) {
      timings[name] = ms;
      setStep(DETAIL_LABELS[name] || name, 100, ms);
      detailDone += DETAIL_WEIGHTS[name];
      setTotal(worldDone);
      pushDone(name);
    }

    function hashesOf(state) {
      return {
        terrain: state.core.hash,
        hydrology: state.hyd.hydrologyHash,
        topology: state.solved.topologyHash,
        meander: state.meander.meanderHash,
        profile: state.profile.profileHash,
        carve: state.carved.carveHash,
        water: state.water.waterHash,
      };
    }

    function updateStatus() {
      if (!current) return;
      const s = current;
      const h = s.hashes;
      const a = s.aoi;
      const timings = s.timings;
      const lines = [
        'seed=' + s.seed + ' res=' + s.res + ' mode=' + mode + ' render=' + s.render.hash,
        'terrain ' + h.terrain + '  hydrology ' + h.hydrology,
        'topology ' + h.topology + '  meander ' + h.meander + '  profile ' + h.profile,
        'carve ' + h.carve + '  water ' + h.water,
      ];
      if (a) {
        lines.push('detail ' + h.detail + '  carve ' + h.detailCarve
          + '  water ' + h.detailWater + '  layer ' + h.layer + '  aoi ' + h.aoi);
        lines.push('chunk ' + h.chunk + '  window ' + h.chunkWindow
          + '  chunks=' + s.chunk.chunks.length);
        lines.push('AOI xM=' + a.xM + ' yM=' + a.yM
          + ' center=(' + s.center.x.toFixed(0) + ', ' + s.center.y.toFixed(0) + ') m'
          + ' size=' + a.sizeM + ' m');
        lines.push('waterCells main=' + s.render.metrics.waterPixels
          + ' river=' + countBand(a.water)
          + ' layer=' + countCoverage(a.waterLayer.waterCoverage,
            a.waterLayer.waterCoverageThreshold)
          + ' lake=' + countMask(a.lakeMask)
          + ' chunk=' + countCoverage(s.chunk.waterCoverage,
            a.waterLayer.waterCoverageThreshold));
        lines.push('materials ' + materialSummary(a.waterLayer.material));
      } else {
        lines.push('detail -  chunk -');
      }
      lines.push('times world=' + timings.world + ' ms'
        + ' detail=' + (timings.detail || 0) + ' ms'
        + ' detailRender=' + (timings.detailRender || 0) + ' ms'
        + ' chunkRender=' + (timings.chunkRender || 0) + ' ms');
      setStatus(lines.join('\n'));
    }

    function paintMain() {
      if (!current || !current.render) return;
      const aoi = current.aoi ? { xM: current.aoi.xM, yM: current.aoi.yM, sizeM: SIZE_M } : null;
      root.WORLD_V2_VIEWS.paintMain(mainCanvas, current.render, aoi);
    }

    function clearCanvas(canvas) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0a0c10';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    async function buildDetail(centerX, centerY) {
      if (!current || detailBuilding) return;
      detailBuilding = true;
      canceled = false;
      showLoading('Detail wird geladen');
      const s = current;
      const xM = Math.round(clamp(centerX - SIZE_M / 2, 0, WORLD_METERS - SIZE_M));
      const yM = Math.round(clamp(centerY - SIZE_M / 2, 0, WORLD_METERS - SIZE_M));
      const timings = s.timings;
      detailDone = 0;
      setTotal(worldDone);
      clearCanvas(detailCanvas);
      clearCanvas(chunkCanvas);
      try {
        throwIfCanceled();
        setStep(DETAIL_LABELS['detail-base'], 0);
        await tick();
        throwIfCanceled();
        const started = now();
        const aoi = root.WORLD_V2_AOI.buildAoi(s.core, s.profile, {
          xM: xM,
          yM: yM,
          sizeM: SIZE_M,
          cellM: 1,
          seed: s.seed,
        });
        throwIfCanceled();
        const baseMs = Math.round(now() - started);
        aoi.lakeMask = root.WORLD_V2_VIEWS.sampleLakeMask(
          s.core.lakeGrid, s.core.res, aoi.res, xM, yM, SIZE_M
        );
        throwIfCanceled();
        s.aoi = aoi;
        s.center = { x: centerX, y: centerY };
        timings.detail = baseMs;
        detailPhase('detail-base', baseMs, timings);
        await tick();
        throwIfCanceled();
        setStep(DETAIL_LABELS['detail-carve'], 100);
        detailPhase('detail-carve', 0, timings);
        await tick();
        throwIfCanceled();
        setStep(DETAIL_LABELS['detail-water'], 100);
        detailPhase('detail-water', 0, timings);
        await tick();
        throwIfCanceled();

        setStep(DETAIL_LABELS.chunk, 0);
        await tick();
        throwIfCanceled();
        const chunkStarted = now();
        const chunk = root.WORLD_V2_CHUNK.extractChunkWindow(aoi, {
          x: CHUNK_X,
          y: CHUNK_Y,
          span: CHUNK_SPAN,
          chunk: CHUNK_SIZE,
        });
        const chunkLake = root.WORLD_V2_VIEWS.cropMask(
          aoi.lakeMask, aoi.res, CHUNK_X, CHUNK_Y, CHUNK_PX
        );
        const chunkMs = Math.round(now() - chunkStarted);
        s.chunk = chunk;
        s.chunkLake = chunkLake;
        detailPhase('chunk', chunkMs, timings);
        await tick();
        throwIfCanceled();

        const detailStarted = now();
        s.detailRender = root.WORLD_V2_VIEWS.paintDetail(detailCanvas, aoi, mode);
        timings.detailRender = Math.round(now() - detailStarted);
        const chunkRenderStarted = now();
        s.chunkRender = root.WORLD_V2_VIEWS.paintChunks(chunkCanvas, chunk, chunkLake, mode);
        timings.chunkRender = Math.round(now() - chunkRenderStarted);
        s.hashes.detail = aoi.detailHash;
        s.hashes.detailCarve = aoi.carveHash;
        s.hashes.detailWater = aoi.waterHash;
        s.hashes.layer = aoi.waterLayer.layerHash;
        s.hashes.aoi = aoi.aoiHash;
        s.hashes.chunk = chunk.chunks[Math.floor(chunk.chunks.length / 2)].hash;
        s.hashes.chunkWindow = chunk.windowHash;
        paintMain();
        updateStatus();
      } finally {
        detailBuilding = false;
        hideLoading();
      }
    }

    function finishSelftest() {
      const s = current;
      const a = s.aoi;
      root.__W2_VIEW = {
        ok: true,
        seed: s.seed,
        res: s.res,
        hashes: s.hashes,
        timings: s.timings,
        aoi: {
          xM: a.xM,
          yM: a.yM,
          centerX: s.center.x,
          centerY: s.center.y,
          sizeM: a.sizeM,
          detailHash: a.detailHash,
          aoiHash: a.aoiHash,
          chunkHash: s.hashes.chunk,
          windowHash: s.hashes.chunkWindow,
          layerHash: s.hashes.layer,
          waterCells: a.metrics.bandCells,
          waterCellsLayer: a.waterLayer.metrics.waterCells,
          chunkCount: s.chunk.chunks.length,
          mode: mode,
          lakeCells: countMask(a.lakeMask),
        },
      };
      document.body.dataset.selftest = 'W2_VIEW_OK';
      banner.style.display = 'block';
      banner.textContent = 'W2_VIEW_OK seed=' + s.seed + ' res=' + s.res
        + ' render=' + s.render.hash + ' detail=' + a.detailHash
        + ' aoi=(' + a.xM + ',' + a.yM + ')';
    }

    async function buildWorld() {
      if (building) return;
      building = true;
      canceled = false;
      buildBtn.disabled = true;
      banner.style.display = 'none';
      document.body.dataset.selftest = '';
      resetBars();
      showLoading('Welt wird geladen');
      clearCanvas(detailCanvas);
      clearCanvas(chunkCanvas);
      setStatus('Baue Welt seed=' + seed + ' res=' + res + ' ...');
      info.textContent = '';
      const timings = {};
      const worldStarted = now();
      try {
        throwIfCanceled();
        setStep('Terrain · Start', 0);
        await tick();
        throwIfCanceled();
        const terrainStarted = now();
        let lastTerrain = 0;
        const core = await root.WORLD_V2_TERRAIN.buildTerrainCoreAsync(
          { seed: seed, res: res },
          function (step) {
            if (canceled) throw CANCEL;
            const percent = terrainPercent(step);
            if (percent >= lastTerrain) {
              lastTerrain = percent;
              setStep(terrainLabel(step), percent);
              setTotal(WORLD_WEIGHTS.terrain * percent / 100);
            }
          }
        );
        throwIfCanceled();
        timings.terrain = Math.round(now() - terrainStarted);
        setStep(WORLD_LABELS.terrain, 100, timings.terrain);
        worldDone += WORLD_WEIGHTS.terrain;
        setTotal(worldDone);
        pushDone('terrain');
        if (cancelAt === 'terrain') {
          canceled = true;
          throw CANCEL;
        }
        await tick();

        const hyd = await worldPhase('hydrology', function () {
          return root.WORLD_V2_HYDRO.makeHydrology(core, {});
        }, timings);
        const net = await worldPhase('network', function () {
          return root.WORLD_V2_RIVER_NETWORK.makeRiverNetwork(hyd, {});
        }, timings);
        const solved = await worldPhase('topology', function () {
          return root.WORLD_V2_RIVER_TOPOLOGY.makeRiverTopology(net, {});
        }, timings);
        const meander = await worldPhase('meander', function () {
          return root.WORLD_V2_RIVER_MEANDER.makeMeander(solved, { seed: core.seed });
        }, timings);
        const profile = await worldPhase('profile', function () {
          return root.WORLD_V2_RIVER_PROFILE.makeRiverProfile(solved, meander, { core: core });
        }, timings);
        const carved = await worldPhase('carve', function () {
          return root.WORLD_V2_RIVER_CARVE.carveRivers(profile, core, {});
        }, timings);
        const water = await worldPhase('water', function () {
          return root.WORLD_V2_RIVER_WATER.buildRiverWater(profile, {});
        }, timings);

        const mainLakeMask = root.WORLD_V2_VIEWS.lakeMaskFromGrid(core.lakeGrid, core.res);
        const render = await worldPhase('render', function () {
          return root.WORLD_V2_RENDER.renderWorld({
            res: res,
            height: carved.height,
            water: water,
            lakeMask: mainLakeMask,
          }, { worldMeters: WORLD_METERS });
        }, timings);

        throwIfCanceled();
        current = {
          seed: seed,
          res: res,
          core: core,
          hyd: hyd,
          net: net,
          solved: solved,
          meander: meander,
          profile: profile,
          carved: carved,
          water: water,
          lakeMask: mainLakeMask,
          render: render,
          hashes: {},
          timings: timings,
          aoi: null,
          center: { x: WORLD_METERS / 2, y: WORLD_METERS / 2 },
        };
        current.hashes = hashesOf(current);

        let center = null;
        const qx = parseFloat(q.aoiX);
        const qy = parseFloat(q.aoiY);
        if (isFinite(qx) && isFinite(qy)) center = { x: qx, y: qy };
        if (!center && selftest) {
          const found = chooseWindow(water, res);
          if (found) center = { x: found.xM + SIZE_M / 2, y: found.yM + SIZE_M / 2 };
        }
        if (!center) center = { x: WORLD_METERS / 2, y: WORLD_METERS / 2 };

        current.center = center;
        paintMain();
        timings.world = Math.round(now() - worldStarted);
        updateStatus();

        throwIfCanceled();
        await buildDetail(center.x, center.y);
        throwIfCanceled();
        if (selftest) finishSelftest();
      } catch (err) {
        if (isCancel(err)) {
          setStatus('Abgebrochen');
          setStep('Abgebrochen', 0);
          banner.style.display = 'none';
          if (selftest) {
            document.body.dataset.selftest = 'W2_CANCELED';
            root.__W2_VIEW = { ok: false, canceled: true };
          }
        } else {
          const message = err && err.message ? err.message : String(err);
          setStatus('FEHLER: ' + message);
          if (selftest) {
            document.body.dataset.selftest = 'W2_VIEW_FAIL';
            banner.style.display = 'block';
            banner.textContent = 'W2_VIEW_FAIL ' + message;
            root.__W2_VIEW = { ok: false, error: message };
          }
        }
      } finally {
        building = false;
        buildBtn.disabled = false;
        hideLoading();
      }
    }

    buildBtn.addEventListener('click', function () {
      seed = parseInt(seedSelect.value, 10);
      res = parseInt(resSelect.value, 10);
      buildWorld();
    });

    if (modeSelect) {
      modeSelect.addEventListener('change', function () {
        const next = modeSelect.value;
        if (next === 'material' || next === 'height' || next === 'water') mode = next;
        if (current && current.aoi) {
          const aoi = current.aoi;
          root.WORLD_V2_VIEWS.paintDetail(detailCanvas, aoi, mode);
          if (current.chunk) {
            root.WORLD_V2_VIEWS.paintChunks(chunkCanvas, current.chunk,
              current.chunkLake, mode);
          }
        }
        updateStatus();
      });
    }

    loadingCancel.addEventListener('click', function () {
      canceled = true;
      loadingStatus.textContent = 'Abbruch angefordert ...';
      stepLabel.textContent = 'Abbruch ...';
    });

    mainCanvas.addEventListener('click', function (ev) {
      if (!current) return;
      const point = root.WORLD_V2_VIEWS.eventWorld(mainCanvas, ev, WORLD_METERS);
      buildDetail(point.worldX, point.worldY).catch(function (err) {
        if (isCancel(err)) {
          setStatus('Abgebrochen');
          return;
        }
        info.textContent = 'Detail-Fehler: ' + (err && err.message ? err.message : String(err));
      });
    });

    root.setTimeout(buildWorld, 0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
