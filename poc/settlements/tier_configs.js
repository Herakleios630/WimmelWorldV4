(function (root) {
'use strict';

const HOUSEHOLD = 6;
const AREA_PER_POP = 45;
const ASPECT = 1.08;

function siteFor(ew) {
  let area = Math.max(16000, ew * AREA_PER_POP);
  let w = Math.ceil(Math.sqrt(area * ASPECT));
  let h = Math.ceil(Math.sqrt(area / ASPECT));
  w = Math.max(96, w);
  h = Math.max(88, h);
  return { w: w, h: h, area: w * h, edge: Math.round(Math.sqrt(w * h)) };
}

function make(key, name, ew, data) {
  const out = JSON.parse(JSON.stringify(data));
  out.key = key;
  out.name = name;
  out.ew = ew;
  out.household = data.household != null ? data.household : HOUSEHOLD;
  out.site = siteFor(ew[1]);
  out.siteMin = siteFor(ew[0]);
  out.houseTarget = Math.ceil(ew[1] / out.household);
  out.houseTargetMin = Math.ceil(ew[0] / out.household);
  return out;
}

const TIERS = {
  weiler: make('weiler', 'Weiler', [60, 320], {
    household: 5,
    wall: false, market: false, gateCount: 0,
    pois: { chapel: 1, church: 0, cathedral: 0, castle: 0, townHall: 0,
      guild: 0, marketHall: 0, hospital: 0, monastery: 0 },
    farms: [1, 2], fields: [2, 4], workshops: [0, 1],
    bsp: { min: 20, max: 60, skip: 0.2 }, lane: { main: 3, gasse: 2 },
    density: 0.6, heights: { min: 0, max: 4 }
  }),
  dorf: make('dorf', 'Dorf', [330, 900], {
    wall: false, market: false, gateCount: 0,
    pois: { chapel: 0, church: 1, cathedral: 0, castle: 0, townHall: 0,
      guild: 0, marketHall: 0, hospital: 0, monastery: 0 },
    farms: [2, 4], fields: [4, 8], workshops: [1, 2],
    bsp: { min: 20, max: 60, skip: 0.2 }, lane: { main: 3, gasse: 2 },
    density: 0.7, heights: { min: 0, max: 4 }
  }),
  kirchdorf: make('kirchdorf', 'Kirchdorf', [950, 2500], {
    wall: false, market: false, gateCount: 0,
    pois: { chapel: 0, church: 2, cathedral: 0, castle: 0, townHall: 1,
      guild: 0, marketHall: 0, hospital: 0, monastery: 0 },
    farms: [3, 5], fields: [4, 8], workshops: [2, 3],
    bsp: { min: 20, max: 60, skip: 0.2 }, lane: { main: 4, gasse: 3 },
    density: 0.8, heights: { min: 0, max: 4 }
  }),
  kleinstadt: make('kleinstadt', 'Kleinstadt', [2600, 7300], {
    wall: true, market: true, gateCount: 4,
    pois: { chapel: 0, church: 1, cathedral: 0, castle: 1, townHall: 1,
      guild: 1, marketHall: 1, hospital: 0, monastery: 0 },
    farms: [4, 8], fields: [6, 10], workshops: [4, 6],
    bsp: { min: 20, max: 60, skip: 0.2 }, lane: { main: 7, gasse: 4 },
    density: 0.9, heights: { min: 0, max: 4 }
  }),
  mittelstadt: make('mittelstadt', 'Mittelstadt', [7500, 15500], {
    wall: true, market: true, gateCount: 4,
    pois: { chapel: 0, church: 2, cathedral: 1, castle: 1, townHall: 1,
      guild: 1, marketHall: 1, hospital: 1, monastery: 1 },
    farms: [6, 10], fields: [6, 10], workshops: [8, 12],
    bsp: { min: 20, max: 60, skip: 0.2 }, lane: { main: 7, gasse: 4 },
    density: 1, heights: { min: 0, max: 4 }
  }),
  grossstadt: make('grossstadt', 'Grossstadt', [16000, 31000], {
    wall: true, market: true, gateCount: 4,
    pois: { chapel: 0, church: 2, cathedral: 1, castle: 1, townHall: 1,
      guild: 2, marketHall: 2, hospital: 2, monastery: 2 },
    farms: [8, 12], fields: [8, 14], workshops: [14, 20],
    bsp: { min: 20, max: 60, skip: 0.2 }, lane: { main: 7, gasse: 4 },
    density: 1.1, heights: { min: 0, max: 4 }
  }),
  metropole: make('metropole', 'Metropole', [32000, 64000], {
    wall: true, market: true, gateCount: 4,
    pois: { chapel: 0, church: 3, cathedral: 1, castle: 1, townHall: 1,
      guild: 3, marketHall: 3, hospital: 3, monastery: 3 },
    farms: [10, 16], fields: [10, 18], workshops: [20, 30],
    bsp: { min: 20, max: 60, skip: 0.2 }, lane: { main: 7, gasse: 4 },
    density: 1.2, heights: { min: 0, max: 4 }
  })
};

const DEFAULT_TIER = make('stadt', 'Stadt', [9000, 9000], {
  wall: true, market: true, gateCount: 4,
  pois: { chapel: 0, church: 1, cathedral: 0, castle: 0, townHall: 1,
    guild: 1, marketHall: 1, hospital: 0, monastery: 0 },
  farms: [2, 4], fields: [4, 8], workshops: [2, 4],
  bsp: { min: 20, max: 60, skip: 0.2 }, lane: { main: 7, gasse: 4 },
  density: 1, heights: { min: 0, max: 4 }
});

const KEYS = ['weiler', 'dorf', 'kirchdorf', 'kleinstadt', 'mittelstadt',
  'grossstadt', 'metropole'];

function resolve(key) {
  return Object.prototype.hasOwnProperty.call(TIERS, key)
    ? TIERS[key] : DEFAULT_TIER;
}

root.SETTLEMENT_TIER_CONFIGS = {
  TIERS: TIERS, DEFAULT_TIER: DEFAULT_TIER, KEYS: KEYS,
  HOUSEHOLD: HOUSEHOLD, AREA_PER_POP: AREA_PER_POP,
  siteFor: siteFor, resolve: resolve
};
if (typeof module !== 'undefined' && module.exports) {
  module.exports = root.SETTLEMENT_TIER_CONFIGS;
}

})(typeof window !== 'undefined' ? window : globalThis);
