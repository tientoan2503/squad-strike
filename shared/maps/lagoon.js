import { EAST, NORTH, SOUTH, WEST, town } from './town.js';

// Thành Phố Nổi: a pale lagoon city at low tide. A dry canal splits it: red lands at the harbour in the north, blue keeps
// the arsenal in the south. Two bridges cross the canal, but one can also run along its bed below them.

const BED = 0, YARD = 0.8, CITY = 2.4, IN = 2.9;
const PAVE = { m: 'marble', c: 0xf4eee4 }, FAN = { m: 'fan', c: 0xf2f0ee }, COBBLE = { m: 'cobble', c: 0xf4f2f0 }, SLAB = { m: 'marble', c: 0xffffff }, WOOD = { m: 'plank', c: 0xd8b490 }, SAND = { m: 'sand', c: 0xe4e4d4 };
const GLASS = 0xc8452f, BOATS = 0x1f8f86, CANAL = 0x2f6fae, HARBOUR = 0xd8862c, ARSENAL = 0x3a5a9c;
const STONE = 0xfaf4e8, ROOF = 0xc06a48;
const palazzo = (extra) => ({ wall: 'stucco', painted: 1, foot: 'marble', high: 0.7, stone: STONE, crown: 'dentil', win: ['tall', 'arched', 'shutters'], point: 1.2, quoin: 1, worn: 0.5, green: 0.35, cloth: 0.5, under: 'mudbrick', ...extra });
const LOOKS = {
  tall: palazzo(), low: palazzo({ win: ['shutters', 'arched', 'shutters'] }), grand: palazzo({ win: ['tall', 'arched'], crown: 'rail' }),
  marble: { wall: 'marble', foot: 'marble', high: 0.9, stone: STONE, crown: 'rail', win: ['tall', 'arched'], point: 1.2, quoin: 0, worn: 0, green: 0.2, cloth: 0.2 },
  brick: { wall: 'mudbrick', tint: 0xe2dcdc, foot: 'marble', high: 0.8, stone: STONE, crown: 'dentil', win: ['arched', 'shutters'], quoin: 1, worn: 0, green: 0.6, cloth: 0.5 },
  inside: { wall: 'stucco', tint: 0xf4e8d4, foot: null, stone: STONE, dado: 'oldpaint', crown: 'dentil', win: ['arched'], worn: 0, green: 0 },
};

const AREAS = [
  { n: 'Harbour', look: 'grand', r: [[44, 4, 70, 18]], y: CITY, ...PAVE, trim: HARBOUR },
  { n: 'Rope Walk', look: 'low', r: [[70, 7, 88, 14]], y: CITY, ...COBBLE, trim: HARBOUR },
  { n: 'Gondola Quay', look: 'tall', r: [[88, 7, 98, 41]], y: CITY, ...FAN, trim: GLASS },
  { n: 'Glass Lane', look: 'brick', r: [[89, 50, 97, 60]], y: CITY, ...COBBLE, trim: GLASS },
  { n: 'Glassworks', look: 'marble', r: [[82, 60, 106, 86]], y: CITY, ...PAVE, trim: GLASS },
  { n: 'Water Gate', look: 'marble', r: [[99, 50, 104, 60]], ramp: ['z', BED, CITY], stairs: true, ...SLAB },

  { n: 'Fishmonger Street', look: 'low', r: [[60, 18, 68, 28]], y: CITY, ...COBBLE, trim: HARBOUR },
  { n: 'Island Market', look: 'tall', r: [[44, 28, 70, 42]], y: CITY, ...FAN, trim: CANAL },
  { n: 'Market Steps', look: 'low', r: [[70, 30, 78, 35]], y: CITY, ...COBBLE, trim: CANAL },
  { n: 'Market Steps', look: 'low', r: [[73, 35, 78, 43]], ramp: ['z', CITY, BED], stairs: true, ...SLAB },
  { n: 'Canal', look: 'brick', r: [[14, 44, 44, 51], [70, 43, 86, 50], [86, 41, 104, 50]], y: BED, ...SAND, trim: CANAL },
  { n: 'Canal Basin', look: 'brick', r: [[44, 42, 70, 56]], y: BED, ...SAND, trim: CANAL },
  { n: 'Canal Steps', look: 'low', r: [[38, 51, 43, 64]], ramp: ['z', BED, CITY], stairs: true, ...SLAB },
  { n: 'Customs Square', look: 'grand', r: [[46, 56, 68, 72], [38, 64, 46, 72]], y: CITY, ...PAVE, trim: ARSENAL },
  { n: 'Mirror Hall', look: 'inside', r: [[68, 61, 82, 67]], y: CITY, ...WOOD, roof: IN, trim: GLASS },
  { n: 'Boat Shed', look: 'inside', r: [[32, 66, 38, 72]], ramp: ['x', YARD, CITY], stairs: true, ...WOOD, roof: IN },

  { n: 'Net Loft', look: 'inside', r: [[22, 6, 44, 13]], y: CITY, ...WOOD, roof: IN, trim: BOATS },
  { n: 'Net Lane', look: 'low', r: [[13, 6, 22, 28]], y: CITY, ...COBBLE, trim: BOATS },
  { n: 'Net Lane', look: 'low', r: [[14, 28, 21, 44]], ramp: ['z', CITY, BED], ...COBBLE },
  { n: 'Slipway', look: 'brick', r: [[15, 51, 22, 60]], ramp: ['z', BED, YARD], ...SLAB },
  { n: 'Boat Yard', look: 'brick', r: [[8, 60, 32, 84]], y: YARD, ...FAN, trim: BOATS },
  { n: 'Anchor Steps', look: 'tall', r: [[24, 84, 30, 91]], ramp: ['z', YARD, CITY], stairs: true, ...SLAB },
  { n: 'Anchor Lane', look: 'tall', r: [[24, 91, 46, 97]], y: CITY, ...COBBLE, trim: ARSENAL },

  { n: 'Arsenal', look: 'marble', r: [[46, 84, 70, 98]], y: CITY, ...PAVE, trim: ARSENAL },
  { n: 'Arsenal Lane', look: 'tall', r: [[47, 72, 54, 84]], y: CITY, ...COBBLE, trim: ARSENAL },
  { n: 'Lantern Lane', look: 'low', r: [[70, 88, 92, 95], [86, 86, 92, 88]], y: CITY, ...COBBLE, trim: ARSENAL },
];

const COVER = [
  // Harbour and the lanes out of it
  ['fountain', 55, 8, 59, 12, 1.2], ['tarp', 45, 14.6, 48.6, 17, 2.2, { c: HARBOUR }], ['crates', 67, 4.6, 69.4, 7, 1.7, { n: 4 }], ['stand', 76, 7.3, 80, 8.3, 0.95, { c: HARBOUR }], ['crate', 83, 12, 84.6, 13.6, 1.3],
  ['barrels', 95.4, 19, 97.4, 21.6, 1.2], ['crates', 88.4, 26, 90.8, 28.4, 1.8, { n: 4 }], ['sacks', 93.6, 34, 96.2, 35, 1.05], ['crates', 30, 6.4, 32.4, 8.4, 1.5, { n: 2 }], ['shelf', 37, 12.1, 40, 12.8, 1.9], ['crate', 13.4, 15, 15, 16.6, 1.3], ['barrels', 19.4, 21, 21.6, 23.4, 1.2],
  // Island market and the canal
  ['stand', 60.3, 21, 61.3, 25, 0.95, { c: CANAL }], ['stand', 47, 33, 51, 34, 0.95, { c: CANAL }], ['stand', 62, 34, 66, 35, 0.95, { c: HARBOUR }], ['crates', 44.6, 37.6, 47, 40, 1.7, { n: 4 }], ['planter', 55, 32, 59, 35.6, 1.1], ['lowwall', 44, 41.6, 54, 42, 1], ['lowwall', 60, 41.6, 66, 42, 1], ['crate', 71, 30.4, 72.4, 31.8, 1.2],
  ['tarp', 47, 47, 50.4, 49.4, 2, { c: CANAL }], ['crates', 63, 50, 65.4, 52.4, 1.7, { n: 4 }], ['crate', 56, 48, 57.6, 49.6, 1.4], ['crates', 30, 44.4, 32.4, 46.6, 1.6, { n: 3 }], ['sacks', 24, 48.8, 26.6, 49.8, 1.05], ['crate', 80, 47.6, 81.8, 49.4, 1.5], ['crates', 101, 41.4, 103.4, 43.6, 1.7, { n: 3 }],
  // Customs square
  ['lowwall', 46, 56, 54, 56.4, 1], ['lowwall', 60, 56, 68, 56.4, 1], ['planter', 54.8, 62.6, 58.8, 66.4, 1.1], ['crates', 47, 58.4, 49.4, 60.8, 1.7, { n: 4 }], ['crate', 65.6, 69.6, 67.2, 71.2, 1.4], ['pots', 44, 64.4, 45.6, 66, 1.1], ['sacks', 63, 63.4, 64, 66, 1.05], ['shelf', 72, 66.1, 75, 66.8, 1.9],
  // Glassworks
  ['crates', 92, 71, 94.8, 73.8, 2, { n: 4 }], ['tarp', 83, 77, 86.4, 79.4, 2.1, { c: GLASS }], ['crate', 102.6, 68, 104.2, 69.6, 1.4], ['stand', 95, 84.4, 99, 85.4, 0.95, { c: GLASS }], ['sacks', 86, 69.4, 87, 72, 1.05], ['barrels', 103, 81.6, 105.4, 84.4, 1.3], ['crate', 90, 61, 91.6, 62.6, 1.3], ['pots', 99, 77.4, 100.6, 79, 1.1],
  // Boat yard
  ['tarp', 18, 70, 22, 72.6, 2.2, { c: BOATS }], ['crates', 28.8, 60.8, 31.2, 63.2, 1.8, { n: 4 }], ['crate', 10, 64, 11.8, 65.8, 1.4], ['barrels', 9, 79, 12, 82, 1.3], ['sacks', 19, 80, 21.6, 81, 1.05], ['crate', 28, 75, 29.6, 76.6, 1.4], ['crates', 9, 71, 11, 73.4, 1.6, { n: 2 }],
  // Arsenal
  ['tarp', 47, 85, 50.6, 87.4, 2.2, { c: ARSENAL }], ['well', 56.6, 89.6, 59, 92, 1.1], ['crates', 67, 95, 69.4, 97.4, 1.7, { n: 4 }], ['crate', 36, 94.8, 37.6, 96.4, 1.3], ['crate', 78, 88.4, 79.6, 90, 1.3], ['crate', 47.4, 76, 49, 77.6, 1.3],
];
const TREES = [[36, 22, 6], [57, 21, 6], [74, 24, 6], [80, 22, 6], [82, 38, 6.5], [30, 36, 6.5], [30, 57, 6], [74, 55, 6.5], [84, 55, 6], [74, 76, 6], [66, 79, 6], [38, 80, 6.5], [8, 40, 6], [104, 28, 6], [10, 92, 6], [100, 92, 6.5], [110, 70, 6]].map(([x, z, h], i) => [i % 3 ? 'tree' : 'cypress', x, z, i % 3 ? h : h + 2.5]);

export const lagoon = () => town({
  id: 'lagoon', name: 'Thành Phố Nổi', desc: 'Thành phố trên phá nước lúc triều rút. Con kênh cạn chia đôi thành phố: đi cầu ở trên hoặc chạy dưới lòng kênh để vào Xưởng thủy tinh (A) và Xưởng thuyền (B).', size: 'Rộng',
  origin: [57, 51], half: { x: 55, z: 52 }, looks: LOOKS, wall: 8.4, tops: [0, 1.4, 0.6, 2.2, 1], tints: [0xf6c8b4, 0xfdeccc, 0xc8dfe6, 0xf6d8a0, 0xd4e8d6, 0xf0b8a0, 0xfaf4ea], gables: [undefined, ROOF, undefined, 0xb05c3e],
  areas: AREAS, cover: COVER, cap: STONE, signColor: 0x3a5a8c,
  signs: [['A', 102, 3, 86, NORTH, 2.2], ['B', 8, 3, 76, EAST, 2.2], ['A', 98, 3, 30, WEST, 1.2], ['B', 13, 3, 20, EAST, 1.2], ['MERCATO', 49, 3.4, 28, SOUTH, 0.7]],
  decks: [
    { n: 'Grand Bridge', r: [54, 42, 60, 56], y: CITY, ...SLAB, rails: [[54, 42, 54.4, 56], [59.6, 42, 60, 56]] },
    { n: 'Quay Bridge', r: [89, 41, 97, 50], y: CITY, ...SLAB, rails: [[89, 41, 89.4, 50], [96.6, 41, 97, 50]] },
  ],
  sites: [{ n: 'A', r: [88, 67, 100, 78], y: CITY, c: GLASS }, { n: 'B', r: [14, 66, 26, 77], y: YARD, c: BOATS }],
  landmarks: [['campanile', 79, 72, { c: GLASS }], ['dome', 36, 36, { c: 0x6fae9c }], ['clocktower', 51, 23, { c: HARBOUR }], ['turret', 18, 88, { c: BOATS }], ['flagpole', 60, 78, { c: ARSENAL }]],
  greens: TREES,
  strings: [[44, 34, 70, 30, 8], [88, 18, 98, 22, 8], [46, 60, 68, 68, 8], [82, 66, 106, 74, 8.2], [8, 66, 32, 72, 7.4], [14, 46, 24, 50, 6.8], [46, 88, 70, 94, 8.2]],
  flagColors: [0xc8402f, 0xf6f0e4, 0x2f6fae, 0xe0a83a],
  shades: [[60.4, 19, 67.6, 24, 7.6, HARBOUR], [47.4, 78, 53.6, 82, 7.6, CANAL], [13.4, 9, 21.6, 13, 7.6, BOATS]],
  lamps: [[27, 9.5, 80], [38, 9.5, 80], [72, 64, 80], [79, 64, 70], [35, 69, 60, 3]], lampColor: 0xffe2b0,
  spawns: {
    red: [SOUTH, [[50, 8], [50, 12], [53, 12], [62, 12], [64, 8], [64, 12]]],
    blue: [NORTH, [[49, 94], [52, 90], [53, 95], [62, 95], [64, 90], [66, 92]]],
    none: [[SOUTH, [[18, 10], [93, 12], [57, 30]]], [NORTH, [[12, 76], [104, 76], [42, 70]]], [WEST, [[98, 46], [78, 92]]], [EAST, [[20, 47], [28, 94]]]],
  },
  ground: 'cobble', outside: 'cobble',
  light: {
    sun: { dir: [0.45, 0.7, 0.55], color: 0xfff0da, power: 4 },
    sky: { horizon: [0.90, 0.90, 0.86], mid: [0.38, 0.64, 0.82], top: [0.10, 0.36, 0.66], glow: [1, 0.86, 0.66], clouds: 0.6, stars: 0, ambient: 0.9 },
    fog: { color: 0xd2dfe4, near: 75, far: 360 }, exposure: 0.82, gain: 1.8, lamp: 1.1,
  },
  shot: { from: [6.5, 8, 16], to: [-3, 1.6, -6], fov: 66 },
  stage: { at: [8, CITY, 11], yaw: WEST },
});
