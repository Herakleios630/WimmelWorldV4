(function (root, factory) {
  const hydro = (typeof module === 'object' && module.exports)
    ? require('../hydrology.js')
    : root.WORLD_V2_HYDRO;
  const api = factory(hydro);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WORLD_V2_RIVER_PROFILE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hydro) {
  'use strict';

  if (!hydro || typeof hydro.hashString !== 'function' || typeof hydro.hex8 !== 'function') {
    throw new Error('river/profile: hydrology module required (WORLD_V2_HYDRO)');
  }

  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;

  const DEFAULTS = {
    minDrop: 0.05,
    worldMeters: 71000,
    verticalScaleMeters: 1000,
    floodplainMinMeters: 69,
    floodplainMaxMeters: 207,
    floodplainFactorMin: 5,
    floodplainFactorMax: 10,
    depthMin: 0.2,
    depthMax: 4,
    pruneAueOverlaps: false,
    bankHeightMin: 0.25,
    bankHeightMax: 0.75,
    bankFactorMin: 1,
    bankFactorMax: 3,
    gradeMin: 0.01,
    gradeMax: 0.03,
    wallWidthMinMeters: 8,
    wallWidthShare: 0.5,
    slopeRef: 0.02,
    slopeMin: 0.002,
    slopeExponent: 0.5,
    slopeFactorMin: 0.65,
    slopeFactorMax: 1.55,
  };

  function clamp01(value) {
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hashNumber(hash, value, scale) {
    hash ^= Math.round(value * scale) & 0xffffffff;
    hash = Math.imul(hash, FNV_PRIME);
    return hash >>> 0;
  }

  function clampUnit(value) {
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
  }

  function segmentDistanceSq(ax, ay, bx, by, cx, cy, dx, dy) {
    const d1x = bx - ax;
    const d1y = by - ay;
    const d2x = dx - cx;
    const d2y = dy - cy;
    const rx = ax - cx;
    const ry = ay - cy;
    const a = d1x * d1x + d1y * d1y;
    const e = d2x * d2x + d2y * d2y;
    const f = d2x * rx + d2y * ry;
    let s = 0;
    let t = 0;
    if (a <= 1e-12 && e <= 1e-12) {
      s = 0;
      t = 0;
    } else if (a <= 1e-12) {
      s = 0;
      t = clampUnit(f / e);
    } else {
      const c = d1x * rx + d1y * ry;
      if (e <= 1e-12) {
        t = 0;
        s = clampUnit(-c / a);
      } else {
        const b = d1x * d2x + d1y * d2y;
        const denom = a * e - b * b;
        s = denom !== 0 ? clampUnit((b * f - c * e) / denom) : 0;
        t = (b * s + f) / e;
        if (t < 0) {
          t = 0;
          s = clampUnit(-c / a);
        } else if (t > 1) {
          t = 1;
          s = clampUnit((b - c) / a);
        }
      }
    }
    const px = ax + d1x * s;
    const py = ay + d1y * s;
    const qx = cx + d2x * t;
    const qy = cy + d2y * t;
    const ex = px - qx;
    const ey = py - qy;
    return ex * ex + ey * ey;
  }

  function edgesAdjacent(a, b) {
    return a.from === b.from || a.from === b.to || a.to === b.from || a.to === b.to;
  }

  function circumRadiusM(ax, ay, bx, by, cx, cy, mpp) {
    const abx = bx - ax;
    const aby = by - ay;
    const acx = cx - ax;
    const acy = cy - ay;
    const bcx = cx - bx;
    const bcy = cy - by;
    const la = Math.hypot(abx, aby);
    const lb = Math.hypot(bcx, bcy);
    const lc = Math.hypot(acx, acy);
    const cross = Math.abs(abx * acy - aby * acx);
    if (!(cross > 1e-9) || !(la > 1e-9) || !(lb > 1e-9) || !(lc > 1e-9)) return 10000;
    const rM = (la * lb * lc) / (2 * cross) * mpp;
    if (!(rM >= 1)) return 1;
    if (rM > 10000) return 10000;
    return rM;
  }

  function edgeAueOuterM(edge) {
    return edge.width / 2 + edge.bankWidth / 2 + edge.floodplainWidth / 2;
  }

  function insertEdgeBox(grid, gw, cellPx, edge, padPx, edgeIndex) {
    const p = edge.points;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < p.length; i++) {
      if (p[i].x < x0) x0 = p[i].x;
      if (p[i].x > x1) x1 = p[i].x;
      if (p[i].y < y0) y0 = p[i].y;
      if (p[i].y > y1) y1 = p[i].y;
    }
    let cx0 = Math.floor((x0 - padPx) / cellPx);
    let cx1 = Math.floor((x1 + padPx) / cellPx);
    let cy0 = Math.floor((y0 - padPx) / cellPx);
    let cy1 = Math.floor((y1 + padPx) / cellPx);
    if (cx1 < 0 || cy1 < 0 || cx0 >= gw || cy0 >= gw) return;
    if (cx0 < 0) cx0 = 0;
    if (cy0 < 0) cy0 = 0;
    if (cx1 >= gw) cx1 = gw - 1;
    if (cy1 >= gw) cy1 = gw - 1;
    for (let cy = cy0; cy <= cy1; cy++) {
      const row = cy * gw;
      for (let cx = cx0; cx <= cx1; cx++) {
        const index = row + cx;
        let list = grid[index];
        if (!list) {
          list = [];
          grid[index] = list;
        }
        list.push(edgeIndex);
      }
    }
  }

  function polylineMinDistanceSq(a, b) {
    let best = Infinity;
    for (let i = 0; i < a.length - 1; i++) {
      const ax = a[i].x;
      const ay = a[i].y;
      const bx = a[i + 1].x;
      const by = a[i + 1].y;
      for (let j = 0; j < b.length - 1; j++) {
        const d2 = segmentDistanceSq(ax, ay, bx, by,
          b[j].x, b[j].y, b[j + 1].x, b[j + 1].y);
        if (d2 < best) {
          best = d2;
          if (best === 0) return 0;
        }
      }
    }
    return best;
  }

  function aueOverlapScan(edges, res, worldMeters, marginM) {
    const mpp = worldMeters / res;
    const radii = new Float64Array(edges.length);
    let radiusMin = Infinity;
    let radiusMax = 0;
    for (let i = 0; i < edges.length; i++) {
      const r = edgeAueOuterM(edges[i]);
      radii[i] = r;
      if (r < radiusMin) radiusMin = r;
      if (r > radiusMax) radiusMax = r;
    }
    const cellPx = Math.max(2, (2 * radiusMax + marginM) / mpp);
    const gw = Math.ceil(res / cellPx) + 2;
    const padPx = marginM / (2 * mpp);
    const grid = new Array(gw * gw);
    for (let i = 0; i < edges.length; i++) {
      insertEdgeBox(grid, gw, cellPx, edges[i], radii[i] / mpp + padPx, i);
    }
    const tested = new Set();
    let overlaps = 0;
    let minClearanceM = Infinity;
    for (let i = 0; i < edges.length; i++) {
      const points = edges[i].points;
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let s = 0; s < points.length; s++) {
        if (points[s].x < x0) x0 = points[s].x;
        if (points[s].x > x1) x1 = points[s].x;
        if (points[s].y < y0) y0 = points[s].y;
        if (points[s].y > y1) y1 = points[s].y;
      }
      const pad = radii[i] / mpp + padPx;
      const cx0 = Math.max(0, Math.floor((x0 - pad) / cellPx));
      const cx1 = Math.min(gw - 1, Math.floor((x1 + pad) / cellPx));
      const cy0 = Math.max(0, Math.floor((y0 - pad) / cellPx));
      const cy1 = Math.min(gw - 1, Math.floor((y1 + pad) / cellPx));
      for (let cy = cy0; cy <= cy1; cy++) {
        const row = cy * gw;
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = grid[row + cx];
          if (!list) continue;
          for (let t = 0; t < list.length; t++) {
            const j = list[t];
            if (j <= i) continue;
            const key = i * edges.length + j;
            if (tested.has(key)) continue;
            tested.add(key);
            if (edgesAdjacent(edges[i], edges[j])) continue;
            const d2 = polylineMinDistanceSq(points, edges[j].points);
            const clearance = Math.sqrt(d2) * mpp - (radii[i] + radii[j]);
            if (clearance < minClearanceM) minClearanceM = clearance;
            if (clearance < marginM) overlaps++;
          }
        }
      }
    }
    return {
      overlaps: overlaps,
      minClearanceM: minClearanceM,
      radiusMinM: radiusMin,
      radiusMaxM: radiusMax,
    };
  }

  function edgeShape(norm, slope, opts) {
    const base = lerp(opts.floodplainMinMeters, opts.floodplainMaxMeters, norm);
    const factor = lerp(opts.floodplainFactorMax, opts.floodplainFactorMin, norm);
    const slopeFactor = Math.min(opts.slopeFactorMax, Math.max(opts.slopeFactorMin,
      Math.pow(opts.slopeRef / Math.max(slope, opts.slopeMin), opts.slopeExponent)));
    const floodplainWidth = Math.min(opts.floodplainMaxMeters, Math.max(opts.floodplainMinMeters,
      base * slopeFactor));
    const width = floodplainWidth / factor;
    return {
      width: width,
      depth: norm < 1 / 3
        ? lerp(0.2, 1, norm * 3)
        : norm < 2 / 3
          ? lerp(1, 2, (norm - 1 / 3) * 3)
          : lerp(2, 4, (norm - 2 / 3) * 3),
      bankHeight: lerp(opts.bankHeightMin, opts.bankHeightMax, norm),
      bankWidth: width * lerp(opts.bankFactorMin, opts.bankFactorMax, norm),
      floodplainWidth: floodplainWidth,
      floodplainGrade: lerp(opts.gradeMax, opts.gradeMin, norm),
      wallWidth: Math.max(opts.wallWidthMinMeters, floodplainWidth * opts.wallWidthShare),
      slopeFactor: slopeFactor,
    };
  }

  function resolveLakeSource(options, topology) {
    const opts = options || {};
    const core = opts.core || null;
    const lakeGrid = core && core.lakeGrid ? core.lakeGrid : opts.lakeGrid;
    const lakeLevels = core && core.lakeLevels ? core.lakeLevels : opts.lakeLevels;
    if (!lakeGrid || !lakeLevels) return { enabled: false };
    const res = topology.res;
    if (!isFinite(res) || res <= 0) {
      throw new Error('river/profile: res missing for lakes');
    }
    if (lakeGrid.length !== res * res) {
      throw new Error('river/profile: lakeGrid size mismatch');
    }
    return { enabled: true, grid: lakeGrid, levels: lakeLevels, res: res };
  }

  function nodeLake(node, source, verticalScaleMeters) {
    if (!source.enabled) return null;
    const x = Math.round(node.x);
    const y = Math.round(node.y);
    if (x < 0 || y < 0 || x >= source.res || y >= source.res) return null;
    const id = source.grid[y * source.res + x];
    if (!(id >= 0)) return null;
    const level = source.levels[id];
    if (!isFinite(level)) {
      throw new Error('river/profile: lake level missing for ' + node.id);
    }
    return { id: id, level: level * verticalScaleMeters };
  }

  function maxSpread(levels) {
    if (levels.length < 2) return 0;
    let min = levels[0];
    let max = levels[0];
    for (let i = 1; i < levels.length; i++) {
      if (levels[i] < min) min = levels[i];
      if (levels[i] > max) max = levels[i];
    }
    return max - min;
  }

  function makeRiverProfile(topology, meander, options) {
    if (!topology || !Array.isArray(topology.nodes) || !Array.isArray(topology.edges)) {
      throw new Error('river/profile: topology result required');
    }
    if (!meander || !Array.isArray(meander.edges)) {
      throw new Error('river/profile: meander result required');
    }
    const opts = Object.assign({}, DEFAULTS, options || {});
    if (!isFinite(opts.verticalScaleMeters) || opts.verticalScaleMeters <= 0) {
      throw new Error('river/profile: verticalScaleMeters invalid');
    }
    const metersPerPixel = opts.worldMeters / topology.res;
    const started = Date.now();
    const nodeById = new Map();
    for (let i = 0; i < topology.nodes.length; i++) nodeById.set(topology.nodes[i].id, topology.nodes[i]);

    const lakeSource = resolveLakeSource(options, topology);
    const nodeInfoById = new Map();
    let lakeNodes = 0;
    for (let i = 0; i < topology.nodes.length; i++) {
      const node = topology.nodes[i];
      const lake = nodeLake(node, lakeSource, opts.verticalScaleMeters);
      nodeInfoById.set(node.id, { lake: lake, levels: [] });
      if (lake) lakeNodes++;
    }

    let orderMax = 1;
    let volumeMax = 0;
    for (let i = 0; i < meander.edges.length; i++) {
      const edge = meander.edges[i];
      if (edge.order > orderMax) orderMax = edge.order;
      if (edge.volume > volumeMax) volumeMax = edge.volume;
    }
    const orderSpan = Math.max(1, orderMax - 1);
    const logVolumeMax = Math.log1p(Math.max(0, volumeMax));

    let edges = [];
    let pointCount = 0;
    let uphill = 0;
    let dropMin = Infinity;
    let dropMax = -Infinity;
    let floodplainMin = Infinity;
    let floodplainMax = 0;
    let widthMin = Infinity;
    let widthMax = 0;
    let depthMin = Infinity;
    let depthMax = 0;
    let gradeMin = Infinity;
    let gradeMax = 0;
    let slopeMinSeen = Infinity;
    let slopeMaxSeen = 0;
    let factorMinActual = Infinity;
    let factorMaxActual = 0;
    let liftedCount = 0;
    let lakeEdgesDropped = 0;
    let submergedEdges = 0;
    const excludedEdgeIds = [];

    for (let e = 0; e < meander.edges.length; e++) {
      const source = meander.edges[e];
      const fromNode = nodeById.get(source.from);
      const toNode = nodeById.get(source.to);
      if (!fromNode || !toNode) {
        throw new Error('river/profile: edge endpoint missing for ' + source.id);
      }
      const fromInfo = nodeInfoById.get(source.from);
      const toInfo = nodeInfoById.get(source.to);
      if (!fromInfo || !toInfo) {
        throw new Error('river/profile: edge node info missing for ' + source.id);
      }
      if (fromInfo.lake && toInfo.lake) {
        submergedEdges++;
        excludedEdgeIds.push(source.id);
        continue;
      }
      const orderFrac = clamp01((source.order - 1) / orderSpan);
      const volumeFrac = logVolumeMax > 0
        ? clamp01(Math.log1p(Math.max(0, source.volume)) / logVolumeMax)
        : 0;
      const norm = clamp01(0.6 * orderFrac + 0.4 * volumeFrac);

      const raw = source.points;
      if (!Array.isArray(raw) || raw.length < 2) {
        throw new Error('river/profile: polyline missing for ' + source.id);
      }
      const arcs = new Array(raw.length);
      let length = 0;
      arcs[0] = 0;
      for (let s = 1; s < raw.length; s++) {
        length += Math.hypot(raw[s].x - raw[s - 1].x, raw[s].y - raw[s - 1].y);
        arcs[s] = length;
      }

      const lakeEdge = !!(fromInfo.lake || toInfo.lake);
      const hTo = toInfo.lake
        ? toInfo.lake.level
        : toNode.height * opts.verticalScaleMeters;
      let hFrom = fromInfo.lake
        ? fromInfo.lake.level
        : fromNode.height * opts.verticalScaleMeters;
      if (!isFinite(hFrom) || !isFinite(hTo)) {
        throw new Error('river/profile: node height missing for ' + source.id);
      }
      let liftedHere = false;
      if (lakeEdge) {
        if (hFrom < hTo + opts.minDrop) {
          lakeEdgesDropped++;
          excludedEdgeIds.push(source.id);
          continue;
        }
      } else {
        const floor = hTo + opts.minDrop;
        if (hFrom < floor) {
          hFrom = floor;
          liftedHere = true;
          liftedCount++;
        }
      }
      fromInfo.levels.push(hFrom);
      toInfo.levels.push(hTo);
      const drop = hFrom - hTo;
      const slope = drop / Math.max(1e-9, length * metersPerPixel);
      const shape = edgeShape(norm, slope, opts);
      if (drop < dropMin) dropMin = drop;
      if (drop > dropMax) dropMax = drop;
      if (slope < slopeMinSeen) slopeMinSeen = slope;
      if (slope > slopeMaxSeen) slopeMaxSeen = slope;
      if (shape.slopeFactor < factorMinActual) factorMinActual = shape.slopeFactor;
      if (shape.slopeFactor > factorMaxActual) factorMaxActual = shape.slopeFactor;
      if (shape.width < widthMin) widthMin = shape.width;
      if (shape.width > widthMax) widthMax = shape.width;
      if (shape.depth < depthMin) depthMin = shape.depth;
      if (shape.depth > depthMax) depthMax = shape.depth;
      if (shape.floodplainGrade < gradeMin) gradeMin = shape.floodplainGrade;
      if (shape.floodplainGrade > gradeMax) gradeMax = shape.floodplainGrade;

      const points = new Array(raw.length);
      const curvMarginM = 2;
      const channelHalf = shape.width / 2;
      const bankHalfBase = shape.bankWidth / 2;
      const floodplainBase = shape.floodplainWidth;
      const wallBase = 0.5 * floodplainBase;
      const tBase = channelHalf + bankHalfBase + floodplainBase / 2 + wallBase;
      const tSpan = Math.max(1e-9, tBase - channelHalf);
      let bankEffEdge = 0;
      let fpEffEdge = 0;
      let wallEffEdge = 0;
      for (let s = 0; s < raw.length; s++) {
        const t = length > 0 ? arcs[s] / length : (s === 0 ? 0 : 1);
        const h = hFrom + (hTo - hFrom) * t;
        if (s > 0 && h > points[s - 1].h + 1e-12) uphill++;
        let ra = s - 1;
        let rb = s;
        let rc = s + 1;
        if (s === 0) {
          ra = 0;
          rb = 1;
          rc = 2;
        } else if (s === raw.length - 1) {
          ra = raw.length - 3;
          rb = raw.length - 2;
          rc = raw.length - 1;
        }
        const rCurvM = (ra >= 0 && rc < raw.length)
          ? circumRadiusM(raw[ra].x, raw[ra].y, raw[rb].x, raw[rb].y,
            raw[rc].x, raw[rc].y, metersPerPixel)
          : 10000;
        const tMax = Math.max(channelHalf, rCurvM - curvMarginM);
        let scaleS = (tMax - channelHalf) / tSpan;
        if (scaleS < 0) scaleS = 0;
        else if (scaleS > 1) scaleS = 1;
        const bankEffM = shape.bankWidth * scaleS;
        const fpEffM = floodplainBase * scaleS;
        const wallEffM = wallBase * scaleS;
        if (bankEffM > bankEffEdge) bankEffEdge = bankEffM;
        if (fpEffM > fpEffEdge) fpEffEdge = fpEffM;
        if (wallEffM > wallEffEdge) wallEffEdge = wallEffM;
        points[s] = {
          x: raw[s].x,
          y: raw[s].y,
          arc: arcs[s],
          h: h,
          waterElevation: h,
          bedElevation: h - shape.depth,
          width: shape.width,
          depth: shape.depth,
          bankHeight: shape.bankHeight,
          bankWidth: bankEffM,
          floodplainWidth: fpEffM,
          floodplainGrade: shape.floodplainGrade,
          wallWidth: wallEffM,
          curvRadiusM: rCurvM,
          scale: scaleS,
          order: source.order,
          volume: source.volume,
        };
      }
      pointCount += points.length;
      if (fpEffEdge < floodplainMin) floodplainMin = fpEffEdge;
      if (fpEffEdge > floodplainMax) floodplainMax = fpEffEdge;
      edges.push({
        id: source.id,
        from: source.from,
        to: source.to,
        order: source.order,
        volume: source.volume,
        length: length,
        width: shape.width,
        depth: shape.depth,
        bankHeight: shape.bankHeight,
        bankWidth: bankEffEdge,
        floodplainWidth: fpEffEdge,
        floodplainGrade: shape.floodplainGrade,
        wallWidth: wallEffEdge,
        drop: drop,
        lifted: liftedHere,
        points: points,
      });
    }

    const builtCount = edges.length;
    const mpp = metersPerPixel;
    const aueOuterM = new Float64Array(builtCount);
    let aueRadiusMinM = Infinity;
    let aueRadiusMaxM = 0;
    for (let i = 0; i < builtCount; i++) {
      const edge = edges[i];
      const radiusM = edgeAueOuterM(edge);
      aueOuterM[i] = radiusM;
      if (radiusM < aueRadiusMinM) aueRadiusMinM = radiusM;
      if (radiusM > aueRadiusMaxM) aueRadiusMaxM = radiusM;
    }

    const marginM = 1;
    const cellPx = Math.max(2, (2 * aueRadiusMaxM + marginM) / mpp);
    const gw = Math.ceil(topology.res / cellPx) + 2;
    const marginPadPx = marginM / (2 * mpp);
    const aueOverlapPairsBefore = opts.pruneAueOverlaps
      ? aueOverlapScan(edges, topology.res, opts.worldMeters, marginM).overlaps
      : 0;

    const priority = new Array(builtCount);
    for (let i = 0; i < builtCount; i++) priority[i] = i;
    priority.sort(function (a, b) {
      const ea = edges[a];
      const eb = edges[b];
      if (ea.order !== eb.order) return eb.order - ea.order;
      if (ea.volume !== eb.volume) return eb.volume - ea.volume;
      return ea.id < eb.id ? -1 : (ea.id > eb.id ? 1 : 0);
    });

    const childrenByNode = new Map();
    for (let i = 0; i < builtCount; i++) {
      const to = edges[i].to;
      let list = childrenByNode.get(to);
      if (!list) {
        list = [];
        childrenByNode.set(to, list);
      }
      list.push(i);
    }

    const removed = new Uint8Array(builtCount);
    const accepted = new Uint8Array(builtCount);
    const seenStamp = new Int32Array(builtCount);
    const bestDist = new Float64Array(builtCount);
    const acceptedGrid = new Array(gw * gw);
    const touched = [];
    let stamp = 0;
    let auePrunedSubtrees = 0;
    let aueMinClearanceM = Infinity;

    function removeUpstreamSubtree(root) {
      const stack = [root];
      while (stack.length > 0) {
        const index = stack.pop();
        if (removed[index]) continue;
        removed[index] = 1;
        if (accepted[index]) accepted[index] = 0;
        const kids = childrenByNode.get(edges[index].from);
        if (kids) {
          for (let h = 0; h < kids.length; h++) {
            if (!removed[kids[h]]) stack.push(kids[h]);
          }
        }
      }
    }

    for (let q = 0; opts.pruneAueOverlaps && q < builtCount; q++) {
      const i = priority[q];
      if (removed[i]) continue;
      stamp++;
      touched.length = 0;
      const edge = edges[i];
      const points = edge.points;
      const ri = aueOuterM[i];
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let s = 0; s < points.length; s++) {
        if (points[s].x < x0) x0 = points[s].x;
        if (points[s].x > x1) x1 = points[s].x;
        if (points[s].y < y0) y0 = points[s].y;
        if (points[s].y > y1) y1 = points[s].y;
      }
      const pad = ri / mpp + marginPadPx;
      const cx0 = Math.max(0, Math.floor((x0 - pad) / cellPx));
      const cx1 = Math.min(gw - 1, Math.floor((x1 + pad) / cellPx));
      const cy0 = Math.max(0, Math.floor((y0 - pad) / cellPx));
      const cy1 = Math.min(gw - 1, Math.floor((y1 + pad) / cellPx));
      for (let cy = cy0; cy <= cy1; cy++) {
        const row = cy * gw;
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = acceptedGrid[row + cx];
          if (!list) continue;
          for (let t = 0; t < list.length; t++) {
            const j = list[t];
            if (j === i || !accepted[j]) continue;
            const other = edges[j];
            if (edgesAdjacent(edge, other)) continue;
            if (seenStamp[j] !== stamp) {
              seenStamp[j] = stamp;
              touched.push(j);
            }
          }
        }
      }
      for (let t = 0; t < touched.length; t++) {
        const j = touched[t];
        bestDist[j] = polylineMinDistanceSq(points, edges[j].points);
      }
      let conflict = false;
      for (let t = 0; t < touched.length; t++) {
        const j = touched[t];
        const clearance = Math.sqrt(bestDist[j]) * mpp - (ri + aueOuterM[j]);
        if (clearance < marginM) {
          conflict = true;
          break;
        }
      }
      if (conflict) {
        removeUpstreamSubtree(i);
        auePrunedSubtrees++;
      } else {
        accepted[i] = 1;
        for (let t = 0; t < touched.length; t++) {
          const j = touched[t];
          const clearance = Math.sqrt(bestDist[j]) * mpp - (ri + aueOuterM[j]);
          if (clearance < aueMinClearanceM) aueMinClearanceM = clearance;
        }
        insertEdgeBox(acceptedGrid, gw, cellPx, edge, ri / mpp + marginPadPx, i);
      }
    }

    const removedEdgeIds = [];
    const retained = [];
    for (let i = 0; i < builtCount; i++) {
      if (removed[i]) removedEdgeIds.push(edges[i].id);
      else retained.push(edges[i]);
    }
    const auePrunedEdges = removedEdgeIds.length;
    edges = retained;
    pointCount = 0;
    for (let i = 0; i < edges.length; i++) pointCount += edges[i].points.length;

    let lakeNodeSpreadMaxM = 0;
    let landNodeSpreadMaxM = 0;
    nodeInfoById.forEach(function (info) {
      const spread = maxSpread(info.levels);
      if (info.lake) {
        if (spread > lakeNodeSpreadMaxM) lakeNodeSpreadMaxM = spread;
      } else if (spread > landNodeSpreadMaxM) {
        landNodeSpreadMaxM = spread;
      }
    });

    let hash = hydro.hashString(FNV_OFFSET,
      'n4p:' + String(meander.meanderHash || meander.topologyHash || ''));
    hash = hashNumber(hash, opts.minDrop, 1e6);
    hash = hashNumber(hash, opts.verticalScaleMeters, 1);
    hash = hashNumber(hash, edges.length, 1);
    hash = hashNumber(hash, lakeNodes, 1);
    hash = hashNumber(hash, lakeEdgesDropped, 1);
    hash = hashNumber(hash, submergedEdges, 1);
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      hash = hydro.hashString(hash, edge.id);
      hash = hashNumber(hash, edge.width, 1e6);
      hash = hashNumber(hash, edge.depth, 1e6);
      hash = hashNumber(hash, edge.bankHeight, 1e6);
      hash = hashNumber(hash, edge.bankWidth, 1e6);
      hash = hashNumber(hash, edge.floodplainWidth, 1e6);
      hash = hashNumber(hash, edge.floodplainGrade, 1e9);
      hash = hashNumber(hash, edge.wallWidth, 1e6);
      hash = hashNumber(hash, edge.drop, 1e6);
      for (let s = 0; s < edge.points.length; s++) {
        hash = hashNumber(hash, edge.points[s].arc, 1e6);
        hash = hashNumber(hash, edge.points[s].h, 1e6);
        hash = hashNumber(hash, edge.points[s].floodplainWidth, 1e6);
        hash = hashNumber(hash, edge.points[s].wallWidth, 1e6);
      }
    }

    return {
      res: topology.res,
      topologyHash: topology.topologyHash || topology.hash,
      meanderHash: meander.meanderHash,
      profileHash: hydro.hex8(hash),
      verticalScaleMeters: opts.verticalScaleMeters,
      worldMeters: opts.worldMeters,
      edgeIds: edges.map(function (edge) { return edge.id; }),
      excludedEdgeIds: excludedEdgeIds,
      removedEdgeIds: removedEdgeIds,
      edges: edges,
      metrics: {
        edgeCount: edges.length,
        retainedEdges: edges.length,
        auePrunedEdges: auePrunedEdges,
        auePrunedSubtrees: auePrunedSubtrees,
        aueOverlapPairsBefore: aueOverlapPairsBefore,
        aueMinClearanceM: aueMinClearanceM,
        aueRadiusMinM: aueRadiusMinM,
        aueRadiusMaxM: aueRadiusMaxM,
        excludedEdgeCount: excludedEdgeIds.length,
        pointCount: pointCount,
        minDrop: opts.minDrop,
        dropMin: dropMin,
        dropMax: dropMax,
        uphill: uphill,
        liftedEdges: liftedCount,
        lakeNodes: lakeNodes,
        lakeEdgesDropped: lakeEdgesDropped,
        submergedEdges: submergedEdges,
        lakeNodeSpreadMaxM: lakeNodeSpreadMaxM,
        landNodeSpreadMaxM: landNodeSpreadMaxM,
        widthMin: widthMin,
        widthMax: widthMax,
        depthMin: depthMin,
        depthMax: depthMax,
        bankHeightMin: opts.bankHeightMin,
        bankHeightMax: opts.bankHeightMax,
        floodplainMin: floodplainMin,
        floodplainMax: floodplainMax,
        floodplainSlopeMin: slopeMinSeen,
        floodplainSlopeMax: slopeMaxSeen,
        slopeFactorMinActual: factorMinActual,
        slopeFactorMaxActual: factorMaxActual,
        floodplainGradeMin: gradeMin,
        floodplainGradeMax: gradeMax,
        orderMax: orderMax,
        volumeMax: volumeMax,
        verticalScaleMeters: opts.verticalScaleMeters,
        worldMeters: opts.worldMeters,
        buildMs: Date.now() - started,
      },
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    makeRiverProfile: makeRiverProfile,
    edgeAueOuterM: edgeAueOuterM,
    edgesAdjacent: edgesAdjacent,
    segmentDistanceSq: segmentDistanceSq,
    polylineMinDistanceSq: polylineMinDistanceSq,
    aueOverlapScan: aueOverlapScan,
  };
});
