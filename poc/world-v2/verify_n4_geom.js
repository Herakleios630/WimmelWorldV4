(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VERIFY_N4_GEOM = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function edgeRadii(edge, mpp, defaults) {
    const coreHalf = Math.max(edge.width / (2 * mpp), defaults.minCorePx / 2);
    const bankHalf = Math.max(edge.bankWidth / (2 * mpp), defaults.minBankPx / 2);
    const bankOuter = coreHalf + bankHalf;
    const aueOuter = bankOuter + Math.max(edge.floodplainWidth / (2 * mpp),
      defaults.minFloodplainPx);
    return {
      coreHalf: coreHalf,
      bankOuter: bankOuter,
      aueOuter: aueOuter,
      falloff: Math.max(edge.wallWidth / mpp, 1e-9),
    };
  }

  function profileRadii(profile, mpp, defaults) {
    const radii = new Array(profile.edges.length);
    for (let i = 0; i < profile.edges.length; i++) {
      radii[i] = edgeRadii(profile.edges[i], mpp, defaults);
    }
    return radii;
  }

  function polylineDistance(points, px, py) {
    let bestD2 = Infinity;
    for (let k = 0; k < points.length - 1; k++) {
      const a = points[k];
      const b = points[k + 1];
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const len2 = vx * vx + vy * vy;
      const wx = px - a.x;
      const wy = py - a.y;
      let t = len2 > 0 ? (wx * vx + wy * vy) / len2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const dx = wx - vx * t;
      const dy = wy - vy * t;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) bestD2 = d2;
    }
    return Math.sqrt(bestD2);
  }

  function weightForDistance(d, radii) {
    if (d <= radii.aueOuter) return 1;
    const t = (d - radii.aueOuter) / radii.falloff;
    if (t <= 0) return 1;
    if (t >= 1) return 0;
    return 1 - (3 * t * t - 2 * t * t * t);
  }

  function aueOverlapCheck(profile, tag, riverProfile, check) {
    const scan = riverProfile.aueOverlapScan(
      profile.edges, profile.res, profile.worldMeters, 1);
    check(scan.overlaps === 0, tag + ' aue overlaps zero', scan.overlaps);
    console.log('INFO ' + tag + ' aue overlaps=' + scan.overlaps
      + ' minClearanceM=' + (isFinite(scan.minClearanceM)
        ? scan.minClearanceM.toFixed(3) : 'Infinity')
      + ' aueRadiusM=' + scan.radiusMinM.toFixed(3) + '/' + scan.radiusMaxM.toFixed(3)
      + ' retainedEdges=' + profile.edges.length);
  }

  function aueSelfIntersectCheck(profile, tag, check) {
    const marginM = 2;
    let violations = 0;
    let slackMin = Infinity;
    let rMin = Infinity;
    let rMax = 0;
    let fpEffMin = Infinity;
    let fpEffMax = 0;
    let ratioMin = Infinity;
    let ratioMax = 0;
    let sMin = Infinity;
    let sSum = 0;
    let sCount = 0;
    let tightest = null;
    let straightest = null;
    for (const edge of profile.edges) {
      for (const p of edge.points) {
        const bankOuterHalfM = p.width / 2 + p.bankWidth / 2;
        const influenceHalfM = bankOuterHalfM + p.floodplainWidth / 2 + p.wallWidth;
        const slack = p.curvRadiusM - marginM - influenceHalfM;
        if (slack < -1e-6) violations++;
        if (slack < slackMin) slackMin = slack;
        if (p.curvRadiusM < rMin) {
          rMin = p.curvRadiusM;
          tightest = { r: p.curvRadiusM, fp: p.floodplainWidth, wall: p.wallWidth, infl: influenceHalfM };
        }
        if (p.curvRadiusM > rMax) {
          rMax = p.curvRadiusM;
          straightest = { r: p.curvRadiusM, fp: p.floodplainWidth, wall: p.wallWidth, infl: influenceHalfM };
        }
        if (p.floodplainWidth < fpEffMin) fpEffMin = p.floodplainWidth;
        if (p.floodplainWidth > fpEffMax) fpEffMax = p.floodplainWidth;
        const ratio = p.floodplainWidth / Math.max(1e-9, p.curvRadiusM);
        if (ratio < ratioMin) ratioMin = ratio;
        if (ratio > ratioMax) ratioMax = ratio;
        const scaleS = typeof p.scale === 'number' ? p.scale : 1;
        if (scaleS < sMin) sMin = scaleS;
        sSum += scaleS;
        sCount++;
      }
    }
    check(violations === 0, tag + ' aue self-intersection zero', violations
      + ' worstSlack=' + (isFinite(slackMin) ? slackMin.toFixed(3) : 'Infinity'));
    function fmt(s) {
      return s ? 'R=' + s.r.toFixed(2) + ' fpEff=' + s.fp.toFixed(2)
        + ' wall=' + s.wall.toFixed(2) + ' infl=' + s.infl.toFixed(2)
        : 'n/a';
    }
    console.log('INFO ' + tag + ' aueSelfIntersect=' + violations
      + ' slackMinM=' + (isFinite(slackMin) ? slackMin.toFixed(3) : 'Infinity')
      + ' s=' + (isFinite(sMin) ? sMin.toFixed(3) : 'n/a')
      + '/' + (sCount > 0 ? (sSum / sCount).toFixed(3) : 'n/a')
      + ' fpEff=' + fpEffMin.toFixed(2) + '/' + fpEffMax.toFixed(2)
      + ' fpEffOverR=' + (isFinite(ratioMin) ? ratioMin.toFixed(3) : 'n/a')
      + '/' + (isFinite(ratioMax) ? ratioMax.toFixed(3) : 'n/a')
      + ' Rcurv=' + rMin.toFixed(2) + '/' + rMax.toFixed(2)
      + ' retained=' + profile.edges.length
      + ' removed=' + profile.removedEdgeIds.length
      + ' tight[' + fmt(tightest) + '] straight[' + fmt(straightest) + ']');
  }

  return {
    edgeRadii: edgeRadii,
    profileRadii: profileRadii,
    polylineDistance: polylineDistance,
    weightForDistance: weightForDistance,
    aueOverlapCheck: aueOverlapCheck,
    aueSelfIntersectCheck: aueSelfIntersectCheck,
  };
});
