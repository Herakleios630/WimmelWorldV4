/* Roof layer: top-down roof plane (gable_h, hip, half_hip) and gable end (gable_v). */
(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const B = HK.BANDS;
  const ROOF = B.roof.start, BEAM = B.beam.start, FACADE = B.facade.start;
  const GLASS = B.glass.start, STONE = B.stone.start, SHADOW = B.shadow.start;

  const clamp = HK.clamp;

  /* Ramp: ridge roof+7 -> eave roof+1 (7..1), fuge is roof+2. */
  function shade(t) { return clamp(Math.round(7 - 6 * t), 1, 7); }

  /* Tiled roof plane in bird's-eye view. Rows are 3 px (ridge), 4 px (middle),
     5 px (eave); 1 px highlight, 1 px fuge. */
  function plane(ib, geo, form) {
    const f = geo.footprint, W = f.w, D = geo.D;
    const x0 = f.x - HK.OVERHANG;
    const x1 = x0 + (W + 4) - 1;
    const yTop = geo.ridgeY, yBot = geo.eaveY;
    const cx = f.x + W / 2;
    let ridgeLen;
    if (form === 'hip') ridgeLen = Math.max(0, W - D);
    else if (form === 'half_hip') ridgeLen = Math.max(0, W - D / 2);
    else ridgeLen = W + 4;
    let topL, topR;
    if (form === 'gable_h') {
      topL = x0; topR = x1;
    } else {
      const rl = Math.max(ridgeLen, 3);
      topL = cx - Math.floor(rl / 2);
      topR = topL + rl - 1;
    }
    const rows = Math.max(4, Math.round(D / 4));
    let y = yTop;
    for (let r = 0; r < rows; r++) {
      const hh = r === 0 ? 3 : (r === rows - 1 ? 5 : 4);
      for (let k = 0; k < hh; k++) {
        const yy = y + k;
        if (yy >= yBot) break;
        const t = (yy - yTop) / D;
        const l = Math.round(topL + (x0 - topL) * t);
        const rr = Math.round(topR + (x1 - topR) * t);
        if (rr < l) continue;
        const lv = shade(t);
        let v;
        if (r === 0) v = k < 2 ? ROOF + 0 : ROOF + 7;
        else if (k === 0) v = ROOF + Math.min(7, lv + 1);
        else if (k === hh - 1) v = ROOF + 2;
        else v = ROOF + lv;
        ib.hline(l, rr, yy, v);
        if (r > 0 && k > 0 && k < hh - 1) {
          const off = (r % 2) * 3;
          for (let xx = l + 3 + off; xx <= rr - 3; xx += 6) {
            ib.set(xx, yy, ROOF + Math.max(1, lv - 1));
          }
        }
        // 3-px dark roof edge left/right (vertical for gable, hip line for hip forms)
        if (rr - l >= 3) {
          ib.hline(l, l + 2, yy, ROOF + 0);
          ib.hline(rr - 2, rr, yy, ROOF + 0);
          ib.set(l + 3, yy, ROOF + 3);
          ib.set(rr - 3, yy, ROOF + 3);
        }
      }
      y += hh;
    }
    // 2-px eave shadow on the wall below.
    ib.rect(x0, yBot, W + 4, 1, SHADOW + 2);
    ib.rect(x0, yBot + 1, W + 4, 1, SHADOW + 1);
  }

  function gableEnd(ib, geo) {
    const f = geo.footprint;
    const cx = f.x + f.w / 2;
    const baseY = geo.eaveY, apexY = geo.apexY;
    const span = Math.max(1, baseY - apexY);
    const skin = geo.style === 'stone' ? STONE : FACADE;
    for (let y = apexY; y < baseY; y++) {
      const t = (y - apexY) / span;
      const hw = Math.round((f.w / 2) * t);
      const l = Math.round(cx - hw), r = Math.round(cx + hw);
      if (r < l) continue;
      const strip = Math.min(4, Math.max(1, r - l + 1));
      ib.hline(l, r, y, skin + 3);
      ib.hline(l, l + strip - 1, y, ROOF + 0);
      ib.hline(Math.max(l, r - strip + 1), r, y, ROOF + 0);
      if (r - l > strip * 2) {
        ib.hline(l + strip, r - strip, y, skin + 3);
        if ((y - apexY) % 6 === 3) ib.hline(l + strip, r - strip, y, skin + 2);
        ib.set(l + strip, y, BEAM + 2);
        ib.set(r - strip, y, BEAM + 2);
      }
    }
    // Gable beam frame, king post and attic window.
    ib.hline(f.x + 1, f.x + f.w - 2, baseY - 2, BEAM + 3);
    ib.hline(f.x + 2, f.x + f.w - 3, baseY - 1, BEAM + 1);
    const wy = apexY + Math.round(span * 0.62);
    const ww = Math.min(9, Math.max(5, Math.round(f.w * 0.16)));
    if (baseY - apexY > 22) {
      ib.vline(Math.round(cx), apexY + 6, baseY - 3, BEAM + 3);
      const wx = Math.round(cx - ww / 2);
      ib.rect(wx - 1, wy - 1, ww + 2, 9, STONE + 1);
      ib.rect(wx, wy, ww, 7, GLASS + 3);
      ib.rect(wx, wy, Math.max(1, ww - 2), 1, GLASS + 5);
      ib.vline(wx + Math.floor(ww / 2), wy, wy + 6, BEAM + 4);
    }
    // Ridge cap at the apex.
    ib.rect(Math.round(cx) - 2, apexY, 5, 1, ROOF + 7);
    ib.rect(Math.round(cx) - 3, apexY + 1, 7, 2, ROOF + 0);
    // Eave shadow at the gable base.
    ib.hline(f.x, f.x + f.w - 1, baseY, SHADOW + 2);
  }

  function draw(ib, geo, o) {
    if (o.roof === 'gable_v') {
      gableEnd(ib, geo);
      return {
        rect: geo.roofRect,
        plane: { x: geo.footprint.x, y: geo.apexY, w: geo.footprint.w, h: geo.eaveY - geo.apexY }
      };
    }
    plane(ib, geo, o.roof);
    return {
      rect: geo.roofRect,
      plane: { x: geo.footprint.x - HK.OVERHANG, y: geo.ridgeY, w: geo.footprint.w + 4, h: geo.D }
    };
  }

  HK.roof = { draw };
})();
