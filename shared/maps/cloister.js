import { EAST, NORTH, SOUTH, WEST, town } from './town.js';

// Tu Viện Mây: a mountain monastery built around a cloister. Red climbs from the pilgrim gate in the east, blue lives in
// the abbot's court in the west. The covered walk rings an inner garden and has a door towards every other part.

const VALLEY = 0, CLOISTER = 1.6, SUMMIT = 3.2, IN = 2.9;
const SLAB = { m: 'marble', c: 0xd8d6d0 }, COBBLE = { m: 'cobble', c: 0xe4e6ea }, PATIO = { m: 'patio', c: 0xf0dcc8 }, FLAGS = { m: 'fan', c: 0xe0e0dc }, GRASS = { m: 'grass', c: 0xd8e0b8 }, WOOD = { m: 'plank', c: 0xc08a60 };
const BELL = 0xc23b2a, PRAYER = 0x2f7f9c, GARDEN = 0xe0a02c, PILGRIM = 0x8a3a2c, ABBOT = 0x3a5a9c;
const STONE = 0xe4e0d4, SLATE = 0x7c8894, GOLD = 0xd8a040;
const temple = (extra) => ({ wall: 'stucco', painted: 1, foot: 'marble', footc: 0xc8c6c0, high: 1.1, stone: STONE, crown: 'eaves', roof: SLATE, frieze: 0x8a3428, win: ['lattice', 'lattice', 'bay'], point: 1.0, quoin: 0, worn: 0.15, green: 0.2, cloth: 0.15, under: 'rubble', ...extra });
const LOOKS = {
  temple: temple(), gold: temple({ roof: GOLD }), red: temple({ painted: 0, tint: 0xc27e6a, frieze: 0xe0a848, stone: 0xf0e4c8 }),
  fort: { wall: 'rubble', tint: 0xe4e4e4, foot: 'marble', footc: 0xc8c6c0, high: 0.8, stone: STONE, crown: 'eaves', roof: SLATE, win: ['lattice'], quoin: 1, worn: 0, green: 0.5, cloth: 0.1 },
  inside: { wall: 'plank', tint: 0xd8a47c, foot: null, stone: STONE, crown: 'eaves', win: ['lattice'], worn: 0, green: 0 },
  walk: { wall: 'stucco', tint: 0xfaf0dc, foot: 'marble', footc: 0xc8c6c0, high: 0.8, stone: STONE, crown: 'eaves', win: ['lattice'], worn: 0, green: 0 },
  drain: { wall: 'rubble', tint: 0xd0d4d8, foot: null, stone: STONE, crown: 'eaves', win: ['lattice'], worn: 0, green: 0 },
};

const ring = { y: CLOISTER, ...SLAB, look: 'walk', roof: 3.2, trim: GARDEN };
const AREAS = [
  { n: 'Pilgrim Gate', look: 'fort', r: [[98, 38, 114, 60]], y: VALLEY, ...SLAB, trim: PILGRIM },
  { n: 'Pine Steps', look: 'fort', r: [[102, 24, 108, 38]], ramp: ['z', CLOISTER, VALLEY], stairs: true, ...COBBLE },
  { n: 'Pine Walk', look: 'temple', r: [[78, 10, 110, 24]], y: CLOISTER, ...GRASS, trim: BELL },
  { n: 'Shrine Steps', look: 'red', r: [[66, 12, 78, 18]], ramp: ['x', SUMMIT, CLOISTER], stairs: true, ...SLAB },
  { n: 'Bell Court', look: 'gold', r: [[34, 4, 66, 24]], y: SUMMIT, ...SLAB, trim: BELL },
  { n: 'Library', look: 'inside', r: [[72, 30, 84, 35], [78, 24, 84, 30]], y: CLOISTER, ...WOOD, roof: IN, trim: BELL },
  { n: 'Choir Steps', look: 'red', r: [[50, 24, 56, 30]], ramp: ['z', SUMMIT, CLOISTER], stairs: true, ...SLAB },

  { n: 'North Walk', ...ring, r: [[36, 30, 72, 36]] },
  { n: 'South Walk', ...ring, r: [[36, 60, 72, 66]] },
  { n: 'West Walk', ...ring, r: [[36, 36, 42, 60]] },
  { n: 'East Walk', ...ring, r: [[66, 36, 72, 60]] },
  // The garden reaches the walk through three arches on each side.
  { n: 'Inner Garden', look: 'red', r: [[44, 38, 64, 58], ...[46, 52, 58].flatMap((x) => [[x, 36, x + 4, 38], [x, 58, x + 4, 60]]), ...[40, 46, 52].flatMap((z) => [[42, z, 44, z + 4], [64, z, 66, z + 4]])], y: CLOISTER, ...GRASS, trim: GARDEN },

  { n: 'Gate Terrace', look: 'gold', r: [[72, 44, 84, 54]], y: CLOISTER, ...SLAB, trim: PILGRIM },
  { n: 'Gate Stairs', look: 'gold', r: [[84, 45, 98, 53]], ramp: ['x', CLOISTER, VALLEY], stairs: true, ...SLAB },
  { n: 'Quarry Road', look: 'fort', r: [[103, 60, 110, 82], [80, 74, 103, 82]], y: VALLEY, ...COBBLE, trim: PILGRIM },
  { n: 'Quarry Steps', look: 'temple', r: [[62, 74, 80, 81]], ramp: ['x', CLOISTER, VALLEY], stairs: true, ...COBBLE },
  { n: 'Grotto', look: 'drain', r: [[72, 84, 86, 90], [80, 82, 86, 84]], y: VALLEY, ...COBBLE, roof: 3 },
  { n: 'Grotto', look: 'drain', r: [[62, 84, 72, 90]], ramp: ['x', CLOISTER, VALLEY], stairs: true, ...COBBLE, roof: IN },
  { n: 'Prayer Court', look: 'temple', r: [[34, 74, 62, 94]], y: CLOISTER, ...FLAGS, trim: PRAYER },
  { n: 'Crypt', look: 'drain', r: [[46, 66, 52, 74]], y: CLOISTER, ...COBBLE, roof: IN },

  { n: 'Abbot Court', look: 'temple', r: [[14, 38, 30, 60]], y: SUMMIT, ...PATIO, trim: ABBOT },
  { n: 'Abbot Steps', look: 'red', r: [[30, 45, 36, 53]], ramp: ['x', SUMMIT, CLOISTER], stairs: true, ...SLAB },
  { n: 'Scriptorium Lane', look: 'red', r: [[20, 8, 28, 38], [28, 8, 34, 16]], y: SUMMIT, ...COBBLE, trim: ABBOT },
  { n: 'Cloud Steps', look: 'fort', r: [[20, 60, 28, 74]], ramp: ['z', SUMMIT, CLOISTER], stairs: true, ...COBBLE },
  { n: 'Cloud Lane', look: 'fort', r: [[20, 74, 34, 82]], y: CLOISTER, ...COBBLE, trim: PRAYER },
];

const COVER = [
  // Pilgrim gate and the pine walk
  ['stupa', 105, 47, 108.2, 50.2, 3], ['crates', 111, 39, 113.4, 41.4, 1.7, { n: 4 }], ['tarp', 110.4, 56, 113.6, 58.6, 2.1, { c: PILGRIM }], ['sacks', 99, 41, 101.4, 42, 1.05], ['crate', 99, 56.4, 100.6, 58, 1.3],
  ['planter', 92, 15, 96, 19, 1.1], ['crates', 107, 11, 109.4, 13.4, 1.7, { n: 4 }], ['stand', 84, 10.4, 88, 11.4, 0.95, { c: BELL }], ['crate', 87, 21.4, 88.6, 23, 1.4], ['barrels', 98.4, 21.4, 100.6, 23.4, 1.1], ['shelf', 74, 34.1, 77, 34.8, 1.9],
  // Bell court
  ['bell', 45, 12.6, 47.4, 15, 2.4], ['crates', 55, 7.4, 57.6, 10, 1.9, { n: 4 }], ['tarp', 57, 19, 60.4, 21.6, 2.1, { c: BELL }], ['crate', 38, 19, 39.8, 20.8, 1.4], ['sacks', 50, 19.6, 52.8, 20.6, 1.05], ['stand', 40, 4.6, 44.4, 5.6, 0.95, { c: GARDEN }], ['crate', 62.6, 5, 64.4, 6.8, 1.4], ['pots', 64, 21.8, 65.6, 23.4, 1.1],
  // Cloister
  ['stupa', 52.4, 46.4, 55.6, 49.6, 3], ['planter', 46, 40, 49, 43, 1.1], ['planter', 59, 53, 62, 56, 1.1], ['pots', 60, 39, 61.6, 40.6, 1.1], ['pots', 46, 55, 47.6, 56.6, 1.1],
  ['crate', 36.4, 30.4, 38, 32, 1.3], ['shelf', 60, 30.1, 63, 30.8, 1.9], ['crates', 69.6, 63.6, 71.8, 65.8, 1.6, { n: 3 }], ['shelf', 40, 65.1, 43, 65.8, 1.9], ['crate', 70.2, 38, 71.8, 39.6, 1.3], ['barrels', 36.3, 57, 38.2, 59, 1.1],
  // Gate terrace, quarry, grotto
  ['crates', 74, 44.4, 76.2, 46.6, 1.6, { n: 3 }], ['sacks', 80, 51.6, 82.6, 52.6, 1.05], ['car', 104, 73, 105.9, 77.6, 1.9, { c: 0x6f8f5a }], ['crates', 90, 74.4, 92.4, 76.6, 1.8, { n: 4 }], ['crate', 98, 80, 99.6, 81.6, 1.3], ['crate', 107.8, 64, 109.4, 65.6, 1.3], ['barrels', 76, 84.3, 78.4, 86, 1.2],
  // Prayer court
  ['stupa', 45.4, 82.4, 48.6, 85.6, 3], ['crates', 55.6, 78, 58, 80.4, 1.9, { n: 4 }], ['tarp', 36, 86, 38.6, 89.6, 2.1, { c: PRAYER }], ['crate', 52.6, 89.4, 54.4, 91.2, 1.4], ['sacks', 40, 78, 42.6, 79, 1.05], ['crate', 58.6, 91, 60.4, 92.8, 1.4], ['bell', 36, 75, 38.4, 77.4, 2.4],
  // Abbot's side
  ['fountain', 19, 47, 23, 51, 1.2], ['tarp', 15, 55.6, 18.4, 58.2, 2.1, { c: ABBOT }], ['crates', 15, 39, 17.4, 41.4, 1.7, { n: 4 }], ['crate', 26, 26, 27.6, 27.6, 1.3], ['pots', 20.4, 9, 22, 10.6, 1.1], ['crate', 21, 79.8, 22.6, 81.4, 1.3],
];
const PINES = [[72, 22, 8], [90, 28, 8.5], [96, 31, 8], [92, 60, 8.5], [78, 60, 7.5], [90, 88, 9], [100, 90, 8.5], [66, 97, 8.5], [28, 90, 8.5], [14, 68, 9], [12, 30, 9], [31, 24, 8], [44, 27, 7], [62, 27, 7], [42, 70, 7], [58, 70, 7.5], [32, 66, 8], [90, 6, 8.5]].map(([x, z, h]) => ['pine', x, z, h]);

export const cloister = () => town({
  id: 'cloister', name: 'Tu Viện Mây', desc: 'Tu viện trên núi quanh một khu vườn có hành lang mái vòm. Từ hành lang rẽ được tới Sân chuông (A), Sân cầu nguyện (B) và cả hai căn cứ.', size: 'Rộng',
  origin: [64, 49], half: { x: 56, z: 52 }, looks: LOOKS, wall: 7.8, tops: [0, 1, 0.4, 1.8, 0.8], tints: [0xfff8ec, 0xfff0d8, 0xc27e6a, 0xf8f2e8, 0xf2dcb0], gables: [SLATE, 0x6f7c8c, GOLD, SLATE, 0x8a5a48],
  areas: AREAS, cover: COVER, cap: 0xd8d4c8, signColor: 0x7a2c20,
  signs: [['A', 49, 3, 4, SOUTH, 2], ['B', 48, 3, 94, NORTH, 2], ['A', 78, 3, 21, EAST, 1.2], ['B', 110, 3, 70, WEST, 1.2]],
  sites: [{ n: 'A', r: [41, 9, 52, 19], y: SUMMIT, c: BELL }, { n: 'B', r: [41, 79, 53, 89], y: CLOISTER, c: PRAYER }],
  landmarks: [['pagoda', 90, 36, { c: BELL }], ['pagoda', 26, 88, { c: PRAYER }], ['shrine', 88, 66, { c: GARDEN }], ['flagpole', 11, 49, { c: ABBOT }], ['turret', 96, 89, { c: PILGRIM }]],
  greens: PINES,
  strings: [[44, 42, 64, 54, 7], [44, 54, 64, 42, 7.2], [34, 8, 66, 20, 9], [34, 78, 62, 90, 7.6], [98, 42, 114, 54, 6.6], [14, 44, 30, 56, 8.6], [80, 14, 100, 22, 7.2], [84, 76, 100, 81, 6]],
  flagColors: [0x3a6fc0, 0xf4f0e4, 0xc8402f, 0x3f8f4a, 0xe8b83a],
  lamps: [[81, 28, 70], [76, 32.5, 70], [42, 33, 150, 2.8], [66, 33, 150, 2.8], [42, 63, 150, 2.8], [66, 63, 150, 2.8], [39, 48, 150, 2.8], [69, 48, 150, 2.8], [49, 70, 70], [67, 87, 70, 3], [79, 87, 90, 2.7]], lampColor: 0xffdca8,
  spawns: {
    red: [WEST, [[102, 46], [102, 48.5], [102, 51], [106, 43], [106, 53], [110, 46]]],
    blue: [EAST, [[23, 39.5], [20, 41], [24, 44], [24, 55], [23, 58.5], [20, 57]]],
    none: [[WEST, [[106, 18], [80, 48], [64, 9], [84, 78], [57, 63]]], [EAST, [[37, 70 + 21], [22, 34]]], [SOUTH, [[54, 40]]], [NORTH, [[24, 78]]]],
  },
  props: [['hills', 64, 49, 0, { near: 78, far: 118, high: 40, c: 0x64727c, snow: 0xf4f7fa }]],
  ground: 'cobble', outside: 'grass',
  light: {
    sun: { dir: [-0.42, 0.62, 0.58], color: 0xffe8c8, power: 4 },
    sky: { horizon: [0.86, 0.88, 0.88], mid: [0.34, 0.58, 0.80], top: [0.08, 0.28, 0.58], glow: [1, 0.82, 0.6], clouds: 0.7, stars: 0, ambient: 0.9 },
    fog: { color: 0xc4d2dc, near: 70, far: 330 }, exposure: 0.84, gain: 1.8, lamp: 1.1,
  },
  shot: { from: [-1.5, 6.6, 8.2], to: [-10.5, 2.2, -9], fov: 70 },
  stage: { at: [-6, CLOISTER, 5], yaw: NORTH },
});
