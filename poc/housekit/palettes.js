/* 12 compact palettes; each base colour feeds a deterministic 8-step ramp. */
(function () {
  'use strict';
  const HK = (window.HK = window.HK || {});
  const KEYS = ['wood', 'stone', 'facade', 'roof', 'metal', 'glass', 'cloth', 'foliage', 'earth', 'beams', 'outline'];
  const DEFS = [
    ['p01', 'Dorf Fachwerk Ocker', '#8a5a34', '#8f8b80', '#e8dcc0', '#a8532e', '#5a5f66', '#8fb6cc', '#b8452f', '#4f7a3a', '#8a6b45', '#5f3d22', '#2a2118'],
    ['p02', 'Stadt Schiefer Blau', '#6f4a2e', '#8c8a82', '#e6dcc6', '#4d6b8a', '#4a4f58', '#9fc3d4', '#8c3b2f', '#4c7038', '#7f6344', '#4a2f1c', '#241d16'],
    ['p03', 'Burg Stein Rot', '#74472b', '#9c9487', '#d8c9a8', '#a24a2f', '#565a60', '#93b9c9', '#a33b2e', '#566f3c', '#86683f', '#56351f', '#261f18'],
    ['p04', 'Wald Holz Gruen', '#7a4f2c', '#7d786b', '#ddcfae', '#5c7a46', '#4f5450', '#88b0b0', '#a6472f', '#3f6b32', '#77603e', '#4d301b', '#211c15'],
    ['p05', 'Hafen Putz Blau', '#845a35', '#8d8b84', '#e8e3d4', '#3f6f7d', '#4b5560', '#a8cbd6', '#b04a36', '#4a713e', '#856646', '#5a3a22', '#252019'],
    ['p06', 'Markt Tuch Purpur', '#7e5230', '#90897d', '#e3d4b5', '#74405f', '#54505a', '#9db9cc', '#c9a227', '#557a3d', '#83643f', '#583720', '#251d17'],
    ['p07', 'Tal Bruchstein Teal', '#6b4a2f', '#6f7a74', '#d9d2bd', '#3f7f78', '#4b5358', '#8fc0c8', '#a74f38', '#4c753f', '#7a6547', '#4a3320', '#201d18'],
    ['p08', 'Kueste Kalk Ziegel', '#8a5a34', '#a8a294', '#f0e8d2', '#b55a39', '#5e6268', '#9cc4d6', '#b34a32', '#577c3e', '#91724a', '#614026', '#29221a'],
    ['p09', 'Weinberg Fachwerk Bordeaux', '#7b4a2c', '#8b8579', '#e7d5b2', '#7a3340', '#53525c', '#9bbecf', '#9a3f34', '#54753c', '#836440', '#4a2c1a', '#241a15'],
    ['p10', 'Nord Moos Grau', '#5f5645', '#77786f', '#c9c6b4', '#59615c', '#4b5054', '#8fb2bc', '#8f4433', '#4a6739', '#746349', '#443728', '#1f1d19'],
    ['p11', 'Sonnen Putz Ocker', '#8f6136', '#b0a48c', '#efd9a8', '#c47a3a', '#5b5d62', '#a0c7d9', '#b9533a', '#5d7f40', '#96764d', '#63411f', '#2a2116'],
    ['p12', 'Nacht Schiefer Indigo', '#5a4630', '#7a7880', '#cfc8b8', '#3c4568', '#474c58', '#87aebe', '#8c3d3a', '#49643a', '#6e5b43', '#41311f', '#1c1a18']
  ];
  const LIST = DEFS.map(d => {
    const p = { id: d[0], name: d[1] };
    for (let i = 0; i < KEYS.length; i++) p[KEYS[i]] = d[i + 2];
    return p;
  });
  const BY_ID = {};
  for (const p of LIST) BY_ID[p.id] = p;
  HK.palettes = {
    list: () => LIST,
    get: id => BY_ID[id] || LIST[0],
    keys: KEYS,
    has: id => !!BY_ID[id]
  };
})();
