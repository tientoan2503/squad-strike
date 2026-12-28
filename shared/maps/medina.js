import { EAST, NORTH, SOUTH, WEST, town } from './town.js';

// Phố Xanh: a blue-washed town on a hillside. Red climbs from the lower gate, blue looks down from the kasbah; the dye
// yard (A) and the riad (B) sit on the terrace between them, with a square of steps in the middle.

const GATE = 0, STREET = 1.6, TERRACE = 3.2, GALLERY = 4.4, KASBAH = 4.8, IN = 2.9;
const COBBLE = { m: 'cobble', c: 0xe6f0ff }, PATIO = { m: 'patio', c: 0xe8e4f0 }, FAN = { m: 'fan', c: 0xeaf0fa }, SAND = { m: 'sand', c: 0xf4e8d8 }, TERRA = { m: 'terra', c: 0xffffff };
const DYE = 0xe08a2c, RIAD = 0x2f8f86, SQUARE = 0x5a56b0, RED = 0xc8452f, CROWN = 0x2f6fc0;
const BLUE = 0x6fa4e0, DEEP = 0x4f82cc, STONE = 0xf2ede2;
const wash = (tint, dado, extra) => ({ wall: 'stucco', tint, foot: null, stone: STONE, dado: 'stucco', wash: dado, tall: 1.9, crown: 'dentil', win: ['arched', 'shutters'], point: 1.25, quoin: 0, worn: 0.35, green: 0.45, cloth: 0.5, under: 'mudbrick', ...extra });
const LOOKS = {
  blue: wash(0xf2f6ff, BLUE), sky: wash(0xc8dcfa, DEEP, { win: ['shutters', 'bay'] }), white: wash(0xfffaf0, 0x8fb8ea, { crown: 'viga', win: ['arched', 'bay'] }),
  palace: { wall: 'ashlar', tint: 0xfff2e0, foot: 'rubble', stone: 0xfff2dc, dado: 'tile', crown: 'merlon', win: ['arched', 'bay'], point: 1.35, worn: 0, green: 0.3, cloth: 0.3 },
  fort: { wall: 'adobe', tint: 0xfff0e4, foot: 'rubble', stone: STONE, dado: 'tile', crown: 'merlon', win: ['arched', 'shutters'], quoin: 1, worn: 0.3, green: 0.2, cloth: 0.5 },
  inside: { wall: 'stucco', tint: 0xeef2fa, foot: null, stone: STONE, dado: 'tile', crown: 'viga', win: ['arched'], worn: 0, green: 0 },
  drain: { wall: 'rubble', tint: 0xcfd8e4, foot: null, stone: STONE, crown: 'viga', win: ['arched'], worn: 0, green: 0 },
};

const AREAS = [
  { n: 'Lower Gate', look: 'fort', r: [[40, 84, 66, 98]], y: GATE, ...SAND, trim: RED },
  { n: 'Tannery Road', look: 'fort', r: [[22, 84, 40, 91], [14, 78, 24, 91]], y: GATE, ...SAND, trim: RED },
  { n: 'Tanner Steps', look: 'white', r: [[15, 64, 22, 78]], ramp: ['z', STREET, GATE], stairs: true, ...COBBLE },
  { n: 'Lantern Street', look: 'white', r: [[12, 54, 26, 64]], y: STREET, ...COBBLE, trim: DYE },
  { n: 'Lamp Alley', look: 'sky', r: [[26, 50, 42, 56]], y: STREET, ...COBBLE, trim: SQUARE },
  { n: 'Dyer Steps', look: 'palace', r: [[13, 46, 19, 54]], ramp: ['z', TERRACE, STREET], stairs: true, ...PATIO },
  { n: 'Dye Yard', look: 'palace', r: [[6, 22, 30, 46]], y: TERRACE, ...FAN, trim: DYE },
  { n: 'Weaver Passage', look: 'inside', r: [[30, 40, 42, 45]], ramp: ['x', TERRACE, STREET], stairs: true, ...TERRA, roof: IN },

  { n: 'Gate Street', look: 'blue', r: [[49, 72, 57, 84]], y: GATE, ...COBBLE, trim: RED },
  { n: 'Broad Steps', look: 'blue', r: [[48, 58, 58, 72]], ramp: ['z', STREET, GATE], stairs: true, ...COBBLE },
  { n: 'Blue Square', look: 'blue', r: [[42, 38, 66, 58]], y: STREET, ...FAN, trim: SQUARE },
  { n: 'Kasbah Stairs', look: 'sky', r: [[61, 20, 66, 38]], ramp: ['z', KASBAH, STREET], stairs: true, ...COBBLE },

  { n: 'Potter Road', look: 'fort', r: [[66, 86, 84, 93], [80, 76, 90, 93]], y: GATE, ...SAND, trim: RED },
  { n: 'Mint Steps', look: 'white', r: [[82, 62, 89, 76]], ramp: ['z', STREET, GATE], stairs: true, ...COBBLE },
  { n: 'Mint Market', look: 'white', r: [[76, 52, 94, 62]], y: STREET, ...PATIO, trim: RIAD },
  { n: 'Mint Alley', look: 'sky', r: [[66, 50, 76, 56]], y: STREET, ...COBBLE, trim: SQUARE },
  { n: 'Riad Arch', look: 'inside', r: [[84, 44, 90, 52]], ramp: ['z', TERRACE, STREET], stairs: true, ...TERRA, roof: IN },
  { n: 'Spice Passage', look: 'inside', r: [[66, 39, 76, 44]], ramp: ['x', STREET, TERRACE], stairs: true, ...TERRA, roof: IN },
  { n: 'Riad', look: 'blue', r: [[76, 20, 100, 44]], y: TERRACE, ...PATIO, trim: RIAD },
  { n: 'Riad Gallery', look: 'blue', r: [[94, 24, 100, 38]], y: GALLERY, ...TERRA, trim: RIAD },
  { n: 'Riad Gallery', look: 'blue', r: [[94, 38, 100, 44]], ramp: ['z', GALLERY, TERRACE], stairs: true, ...TERRA },

  { n: 'Kasbah', look: 'fort', r: [[42, 4, 66, 20]], y: KASBAH, ...SAND, trim: CROWN },
  { n: 'West Rampart', look: 'fort', r: [[22, 8, 42, 14]], y: KASBAH, ...COBBLE, trim: CROWN },
  { n: 'West Rampart', look: 'fort', r: [[22, 14, 28, 22]], ramp: ['z', KASBAH, TERRACE], ...COBBLE },
  { n: 'East Rampart', look: 'fort', r: [[66, 8, 84, 14]], y: KASBAH, ...COBBLE, trim: CROWN },
  { n: 'East Rampart', look: 'fort', r: [[78, 14, 84, 20]], ramp: ['z', KASBAH, TERRACE], ...COBBLE },
];

const COVER = [
  // Lower gate and the two roads
  ['tarp', 62, 94, 65.6, 97, 2.2, { c: RED }], ['crates', 41, 85, 43.4, 87.4, 1.7, { n: 4 }], ['sacks', 52, 88, 54.8, 89, 1.05], ['car', 41, 95.4, 45.6, 97.3, 1.9, { c: 0xe8dcc8 }],
  ['stand', 29, 84.3, 33, 85.3, 0.95, { c: DYE }], ['crates', 14.4, 88, 16.8, 90.4, 1.7, { n: 4 }], ['crate', 36, 89, 37.6, 90.6, 1.3], ['car', 70, 90.8, 74.6, 92.7, 1.9, { c: 0x4f86a6 }], ['crate', 80.4, 78, 82, 79.6, 1.3], ['crates', 87, 90, 89.4, 92.4, 1.7, { n: 3 }],
  // Streets
  ['well', 18, 58, 20.4, 60.4, 1.1], ['crate', 12.4, 62, 14, 63.6, 1.3], ['pots', 24, 61.8, 25.6, 63.4, 1.1], ['barrels', 33, 50.3, 35.4, 52, 1.2], ['stand', 80, 54.6, 84, 55.6, 0.95, { c: RIAD }], ['stand', 80, 58.4, 84, 59.4, 0.95, { c: DYE }], ['crates', 91, 53, 93.4, 55.4, 1.7, { n: 4 }], ['barrels', 77, 59.8, 79.2, 61.6, 1.1], ['crate', 70, 50.4, 71.6, 52, 1.3],
  // Dye yard
  ['crates', 16, 32, 18.8, 34.8, 2, { n: 4 }], ['barrels', 7, 24, 10, 26.6, 1.3], ['tarp', 24, 33, 27.4, 35.6, 2.1, { c: DYE }], ['sacks', 21, 41, 23.8, 42, 1.05], ['stand', 14, 22.4, 18.4, 23.4, 0.95, { c: SQUARE }], ['crate', 27.8, 27, 29.4, 28.6, 1.4], ['pots', 6.6, 43.8, 8.2, 45.4, 1.1], ['crate', 8, 34, 9.6, 35.6, 1.3],
  // Square and the street up to it
  ['fountain', 52, 46, 56, 50, 1.2], ['crates', 43, 46.6, 45.2, 48.8, 1.7, { n: 3 }], ['stand', 45, 38.6, 49, 39.6, 0.95, { c: SQUARE }], ['crate', 62.4, 46, 64, 47.6, 1.4], ['sacks', 45, 54.6, 47.6, 55.6, 1.05], ['pots', 63.8, 56.2, 65.4, 57.6, 1.1], ['crate', 49.4, 76, 51, 77.6, 1.4], ['crates', 54.6, 80, 56.6, 82, 1.6, { n: 2 }],
  // Riad
  ['fountain', 84.6, 29.6, 88.6, 33.6, 1.2], ['crates', 77, 30, 79.4, 32.4, 1.9, { n: 4 }], ['crate', 80, 37.4, 81.6, 39, 1.4], ['stand', 87, 20.6, 91.4, 21.6, 0.95, { c: RIAD }], ['sacks', 88.6, 39.6, 91.2, 40.6, 1.05], ['lowwall', 94, 24, 94.4, 38, 1], ['crate', 97.6, 25, 99.2, 26.6, 1.2], ['tarp', 90, 24.6, 93, 27, 2, { c: RIAD }],
  // Kasbah and ramparts
  ['tarp', 46, 4.8, 49.6, 7.2, 2.2, { c: CROWN }], ['crates', 55, 16.6, 57.4, 19, 1.7, { n: 4 }], ['well', 53, 10, 55.4, 12.4, 1.1], ['crate', 33, 8.4, 34.6, 10, 1.3], ['sacks', 72, 12.4, 74.6, 13.4, 1.05], ['pots', 42.6, 17.8, 44.2, 19.4, 1.1],
];
const PALMS = [[34, 32, 5.5], [36, 62, 5], [10, 70, 5], [30, 74, 5.5], [44, 76, 5], [64, 76, 5.5], [72, 66, 5], [96, 70, 5.5], [70, 28, 5], [46, 28, 5], [54, 28, 5.5], [16, 14, 5], [92, 12, 5.5], [3, 34, 5], [98, 50, 5]].map(([x, z, h]) => ['palm', x, z, h]);

export const medina = () => town({
  id: 'medina', name: 'Phố Xanh', desc: 'Phố bậc thang quét vôi xanh trên sườn đồi. Đội đỏ leo từ cổng dưới lên, đội xanh nhìn xuống từ thành cổ; Quảng trường Xanh nối Xưởng nhuộm (A) với Nhà vườn (B).', size: 'Vừa',
  origin: [53, 51], half: { x: 54, z: 52 }, looks: LOOKS, wall: 9.2, tops: [0, 1, 0.4, 1.7, 0.7], tints: [0xf2f6ff, 0xd4e4fc, 0xfffaf0, 0xb8d2f6, 0xf6eee0],
  areas: AREAS, cover: COVER, cap: 0xf4f0e6, signColor: 0x35589a,
  signs: [['A', 10, 3, 22, SOUTH, 2], ['B', 88, 3, 20, SOUTH, 2], ['A', 12, 3, 59, EAST, 1.2], ['B', 90, 3, 84, WEST, 1.2], ['MINT', 79, 3.2, 62, NORTH, 0.6]],
  sites: [{ n: 'A', r: [12, 28, 23, 39], y: TERRACE, c: DYE }, { n: 'B', r: [81, 26, 92, 37], y: TERRACE, c: RIAD }],
  landmarks: [['minaret', 34, 20, { c: DYE }], ['dome', 72, 32, { c: RIAD }], ['tank', 30, 96, { c: RED }], ['flagpole', 54, 1.5, { c: CROWN }]],
  greens: PALMS,
  strings: [[42, 42, 66, 52, 8], [49, 74, 57, 80, 7], [6, 30, 30, 26, 9.6], [76, 26, 100, 34, 9.8], [76, 54, 94, 60, 7.8], [40, 88, 66, 92, 7.2]],
  shades: [[26.4, 50.4, 32, 55.6, 7.6, DYE], [66.4, 50.4, 75.6, 55.6, 7.6, RIAD], [15.4, 68, 21.6, 73, 7.6, SQUARE]],
  lamps: [[36, 42.5, 90, 3], [71, 41.5, 80, 3], [87, 48, 80, 3]],
  spawns: {
    red: [NORTH, [[48, 93], [52, 95], [56, 95], [46, 90], [59, 90], [58, 93]]],
    blue: [SOUTH, [[45, 10], [46, 15], [50, 13.5], [59, 13.5], [63, 11], [60, 7]]],
    none: [[NORTH, [[19, 80], [85, 80], [10, 42]]], [SOUTH, [[98, 30], [25, 11], [54, 40]]], [EAST, [[30, 53], [68, 11]]], [WEST, [[92, 58], [74, 53]]]],
  },
  ground: 'cobble', outside: 'sand',
  light: {
    sun: { dir: [0.5, 0.66, -0.5], color: 0xffe2bc, power: 4.1 },
    sky: { horizon: [0.92, 0.84, 0.76], mid: [0.40, 0.58, 0.80], top: [0.14, 0.32, 0.64], glow: [1, 0.76, 0.54], clouds: 0.4, stars: 0, ambient: 0.85 },
    fog: { color: 0xd4d8e0, near: 70, far: 340 }, exposure: 0.84, gain: 1.8, lamp: 1.1,
  },
  shot: { from: [11, 7.6, 5.5], to: [-6, 2.4, -8], fov: 66 },
  stage: { at: [7.5, STREET, 1], yaw: WEST },
});
