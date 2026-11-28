(function () {
  'use strict';
  const HK = window.HK = window.HK || {};
  const EP = HK.ephem = HK.ephem || {};

  function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function sunFor(t, doy) {
    const lat = 51.96 * Math.PI / 180;
    const decl = 23.44 * Math.PI / 180 *
      Math.sin(2 * Math.PI * (doy - 81) / 365);
    const H = (t - 12) * 15 * Math.PI / 180;
    const sinE = Math.sin(lat) * Math.sin(decl) +
      Math.cos(lat) * Math.cos(decl) * Math.cos(H);
    const elev = Math.asin(Math.max(-1, Math.min(1, sinE)));
    const cosAz = (Math.sin(decl) - Math.sin(lat) * Math.sin(elev)) /
      (Math.cos(lat) * Math.cos(elev) || 1e-6);
    let az = Math.acos(Math.max(-1, Math.min(1, cosAz)));
    if (H > 0) az = 2 * Math.PI - az;
    const dir = [Math.sin(az) * Math.cos(elev),
      -Math.cos(az) * Math.cos(elev), Math.sin(elev)];
    const n = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const day = elev > 0.02;
    const sunDir = [dir[0] / n, dir[1] / n, dir[2] / n];
    const moonRaw = [-sunDir[0], -sunDir[1], Math.max(0.24, -sunDir[2])];
    const mn = Math.hypot(moonRaw[0], moonRaw[1], moonRaw[2]) || 1;
    const moonDir = [moonRaw[0] / mn, moonRaw[1] / mn, moonRaw[2] / mn];
    const twi = smoothstep(-0.12, 0.18, elev);
    const tint = [
      lerp(0.62, 1.00, twi), lerp(0.72, 0.96, twi),
      lerp(1.00, 0.88, twi)
    ];
    return {
      dir: sunDir,
      intensity: (0.25 + 0.70 * Math.sin(Math.max(0, elev))) * twi,
      ambient: 0.13 + twi * (0.27 + 0.20 * Math.max(0, elev)),
      tint: tint,
      moon: {
        dir: moonDir,
        intensity: (1 - twi) * 0.17,
        tint: [0.74, 0.82, 1.0]
      },
      twi: twi, day: day, elev: elev
    };
  }

  function lightFor(sun) {
    const daySide = sun.intensity >= sun.moon.intensity;
    return {
      dir: daySide ? sun.dir : sun.moon.dir,
      intensity: daySide ? sun.intensity : sun.moon.intensity,
      tint: sun.tint, ambient: sun.ambient,
      sunDir: sun.dir, sunI: sun.intensity,
      moonDir: sun.moon.dir, moonI: sun.moon.intensity
    };
  }

  function litRGBA(base, normals, sun, opts) {
    const o = opts || {};
    const light = lightFor(sun);
    const out = new Uint8ClampedArray(base.length);
    const Ls = light.sunDir, Lm = light.moonDir;
    const tint = light.tint;
    const gamma = o.gamma == null ? 0.62 : o.gamma;
    const exposure = o.exposure == null ? 1 : o.exposure;
    for (let i = 0; i < base.length; i += 4) {
      const a = base[i + 3];
      out[i + 3] = a;
      if (!a) continue;
      const p = (i / 4) * 3;
      let nx = normals[p], ny = normals[p + 1], nz = normals[p + 2];
      if (!nx && !ny && !nz) nz = 1;
      const ndlS = Math.max(0, nx * Ls[0] + ny * Ls[1] + nz * Ls[2]);
      const ndlM = Math.max(0, nx * Lm[0] + ny * Lm[1] + nz * Lm[2]);
      const sh = Math.pow(Math.max(0.02,
        light.ambient + ndlS * light.sunI + ndlM * light.moonI),
        gamma) * exposure;
      out[i] = base[i] * sh * tint[0];
      out[i + 1] = base[i + 1] * sh * tint[1];
      out[i + 2] = base[i + 2] * sh * tint[2];
    }
    return out;
  }

  function normalRGBA(source, normals, w, h) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      if (!source[i]) continue;
      const p = i * 3, q = i * 4;
      const nx = normals[p], ny = normals[p + 1], nz = normals[p + 2];
      if (!nx && !ny && !nz) continue;
      out[q] = (nx * 0.5 + 0.5) * 255;
      out[q + 1] = (ny * 0.5 + 0.5) * 255;
      out[q + 2] = (nz * 0.5 + 0.5) * 255;
      out[q + 3] = 255;
    }
    return out;
  }

  function faceIndex(normals, count) {
    const index = new Uint16Array(count);
    const table = [];
    const seen = Object.create(null);
    for (let i = 0; i < count; i++) {
      const p = i * 3;
      let nx = normals[p], ny = normals[p + 1], nz = normals[p + 2];
      if (!nx && !ny && !nz) nz = 1;
      const key = nx + '|' + ny + '|' + nz;
      let f = seen[key];
      if (f === undefined) {
        f = table.length / 3;
        seen[key] = f;
        table.push(nx, ny, nz);
      }
      index[i] = f;
    }
    return {
      table: new Float32Array(table), index: index, count: table.length / 3
    };
  }

  function litRGBAFaces(base, faces, sun, opts) {
    const o = opts || {};
    const light = lightFor(sun);
    const tint = light.tint;
    const gamma = o.gamma == null ? 0.62 : o.gamma;
    const exposure = o.exposure == null ? 1 : o.exposure;
    const table = faces.table;
    const shades = new Float32Array(faces.count);
    for (let f = 0; f < faces.count; f++) {
      const p = f * 3;
      const nx = table[p], ny = table[p + 1], nz = table[p + 2];
      const ndlS = Math.max(0, nx * light.sunDir[0] +
        ny * light.sunDir[1] + nz * light.sunDir[2]);
      const ndlM = Math.max(0, nx * light.moonDir[0] +
        ny * light.moonDir[1] + nz * light.moonDir[2]);
      shades[f] = Math.pow(Math.max(0.02,
        light.ambient + ndlS * light.sunI + ndlM * light.moonI),
        gamma) * exposure;
    }
    const out = new Uint8ClampedArray(base.length);
    const index = faces.index;
    for (let i = 0; i < index.length; i++) {
      const q = i * 4;
      const a = base[q + 3];
      out[q + 3] = a;
      if (!a) continue;
      const sh = shades[index[i]];
      out[q] = base[q] * sh * tint[0];
      out[q + 1] = base[q + 1] * sh * tint[1];
      out[q + 2] = base[q + 2] * sh * tint[2];
    }
    return out;
  }

  EP.smoothstep = smoothstep;
  EP.lerp = lerp;
  EP.sunFor = sunFor;
  EP.lightFor = lightFor;
  EP.litRGBA = litRGBA;
  EP.normalRGBA = normalRGBA;
  EP.faceIndex = faceIndex;
  EP.litRGBAFaces = litRGBAFaces;
})();
