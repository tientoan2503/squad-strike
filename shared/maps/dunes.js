import { EAST, NORTH, SOUTH, WEST, town } from './town.js';

// Đồi Cát: a caravan town on both banks of a dry riverbed. Red camps in the north-east, blue holds the old fort in the
// west. The bazaar leads to the granary (A), the palm road to the cistern (B); a bridge crosses the riverbed between them.

const BED = 0, TOWN = 1.4, HIGH = 2.8, IN = 2.8;
const SAND = { m: 'sand', c: 0xffe8c4 }, COBBLE = { m: 'cobble', c: 0xffffff }, FAN = { m: 'fan', c: 0xffffff }, PATIO = { m: 'patio', c: 0xffffff }, TERRA = { m: 'terra', c: 0xffffff };
const CAMP = 0xc2502f, BAZAAR = 0x2f7fae, GRANARY = 0xe0a02c, RIVER = 0x8a5a3a, POTTER = 0xb8702c, CISTERN = 0x1f8f7c, FORT = 0x2f5fae;
const STONE = 0xf6e6c8;
const LOOKS = {
  old: { wall: 'adobe', foot: 'rubble', stone: STONE, dado: null, crown: 'viga', win: ['shutters', 'arched'], quoin: 1, worn: 0.2, green: 0.15, cloth: 0.6, door: 0x7a4a2c },
  bazaar: { wall: 'stucco', tint: 0xfdf0dc, foot: 'rubble', stone: STONE, dado: 'tile', crown: 'dentil', win: ['shutters', 'shutters', 'bay'], quoin: 1, worn: 0.8, green: 0.35, cloth: 0.5 },
  palace: { wall: 'ashlar', foot: 'rubble', stone: 0xfff0d2, dado: 'tile', crown: 'merlon', win: ['arched', 'bay'], point: 1.3, worn: 0, green: 0.3, cloth: 0.3 },
  garden: { wall: 'stucco', tint: 0xfaf4e8, foot: 'rubble', stone: STONE, dado: 'tile', crown: 'dentil', win: ['arched', 'shutters'], quoin: 1, worn: 0.6, green: 0.7, cloth: 0.5 },
  fort: { wall: 'ashlar', tint: 0xf2e6d8, foot: 'rubble', stone: STONE, dado: 'tile', crown: 'merlon', win: ['arched'], quoin: 0, worn: 0, green: 0.15, cloth: 0.3 },
  cellar: { wall: 'mudbrick', tint: 0xe4dcd8, foot: 'rubble', stone: 0xe8d4b0, dado: null, crown: 'viga', win: ['arched'], worn: 0, green: 0 },
};
const AREAS = [
  { n: 'Caravan Camp', look: 'old', r: [[96, 4, 116, 24]], y: HIGH, ...SAND, trim: CAMP },
  { n: 'Bazaar Road', look: 'bazaar', r: [[78, 8, 96, 15], [72, 8, 80, 22], [58, 16, 74, 23], [42, 14, 60, 21]], y: HIGH, ...SAND, trim: BAZAAR },
  { n: 'Silk Hall', look: 'cellar', r: [[42, 26, 62, 31], [58, 23, 62, 26]], y: HIGH, ...TERRA, roof: IN, trim: BAZAAR },
  { n: 'Granary', look: 'palace', r: [[18, 8, 42, 32]], y: HIGH, ...PATIO, trim: GRANARY },

  { n: 'Camel Ramp', look: 'old', r: [[100, 24, 108, 36]], ramp: ['z', HIGH, TOWN], ...SAND },
  { n: 'East Market', look: 'bazaar', r: [[88, 36, 112, 50]], y: TOWN, ...SAND, trim: CAMP },
  { n: 'Riverbed', look: 'old', r: [[78, 40, 88, 48]], ramp: ['x', BED, TOWN], ...SAND },
  { n: 'Riverbed', look: 'old', r: [[44, 38, 78, 50]], y: BED, ...SAND, trim: RIVER },
  { n: 'Riverbed', look: 'old', r: [[34, 41, 44, 48]], ramp: ['x', TOWN, BED], ...SAND },
  { n: 'Fig Court', look: 'garden', r: [[26, 40, 34, 56]], y: TOWN, ...PATIO, trim: FORT },
  { n: 'Bridge', look: 'bazaar', r: [[58, 31, 62, 38]], y: HIGH, ...PATIO, trim: POTTER },
  { n: 'Potter Terrace', look: 'garden', r: [[52, 50, 70, 60]], y: HIGH, ...PATIO, trim: POTTER },
  { n: 'Kiln Steps', look: 'old', r: [[62, 60, 68, 70]], ramp: ['z', HIGH, TOWN], stairs: true, ...PATIO },
  { n: 'Kiln Lane', look: 'old', r: [[60, 70, 70, 80]], y: TOWN, ...COBBLE, trim: POTTER },

  { n: 'Culvert', look: 'cellar', r: [[46, 50, 50, 62]], y: BED, ...COBBLE, roof: 2.9 },
  { n: 'Culvert', look: 'cellar', r: [[46, 62, 50, 72]], ramp: ['z', BED, TOWN], stairs: true, ...COBBLE, roof: IN },
  { n: 'Tannery', look: 'cellar', r: [[44, 72, 54, 78], [54, 73, 60, 77]], y: TOWN, ...TERRA, roof: IN, trim: RIVER },

  { n: 'Fort Road', look: 'fort', r: [[16, 32, 24, 46]], ramp: ['z', HIGH, TOWN], ...COBBLE },
  { n: 'Fort Road', look: 'fort', r: [[14, 46, 26, 58]], y: TOWN, ...COBBLE, trim: FORT },
  { n: 'Old Fort', look: 'fort', r: [[8, 58, 28, 80]], y: TOWN, ...FAN, trim: FORT },
  { n: 'Cistern Lane', look: 'garden', r: [[28, 72, 42, 79], [36, 79, 44, 88], [44, 82, 60, 89]], y: TOWN, ...COBBLE, trim: CISTERN },
  { n: 'Cistern', look: 'palace', r: [[60, 80, 84, 102]], y: TOWN, ...PATIO, trim: CISTERN },
  { n: 'Well Yard', look: 'garden', r: [[88, 72, 108, 88], [84, 78, 88, 85]], y: TOWN, ...SAND, trim: CISTERN },
  { n: 'Palm Road', look: 'old', r: [[98, 50, 106, 72]], y: TOWN, ...SAND, trim: CAMP },
];

// Things to hide behind: [kind, x0, z0, x1, z1, height, options]
const COVER = [
  // Camp and bazaar
  ['tarp', 111, 8, 115, 11, 2.2, { c: CAMP }], ['car', 109.6, 20.6, 114.4, 22.5, 1.9, { c: 0x4f86a6 }], ['crates', 97, 18, 99.4, 20.4, 1.7, { n: 4 }], ['sacks', 97, 10.6, 98, 13, 1.05],
  ['stand', 84, 8.2, 89, 9.2, 0.95, { c: BAZAAR }], ['pots', 79, 8.4, 80.6, 10, 1.1], ['crates', 72.4, 19.4, 74.4, 21.6, 1.6, { n: 3 }], ['stand', 64, 21.8, 69, 22.8, 0.95, { c: CAMP }], ['barrels', 58.4, 14.4 + 2, 60.4, 18.6, 1.1], ['crate', 50, 19.4, 51.5, 20.9, 1.3], ['stand', 46, 14.2, 49, 15.2, 0.95, { c: GRANARY }],
  ['shelf', 48, 26.1, 52, 26.8, 1.9], ['crates', 53, 29, 55, 30.8, 1.4, { n: 2 }],
  // Granary
  ['crates', 27, 16.6, 30, 19.6, 2, { n: 4 }], ['sacks', 33.6, 11, 36.4, 12, 1.05], ['tarp', 19, 13, 21, 17, 2.1, { c: GRANARY }], ['crate', 37.4, 21.6, 39, 23.2, 1.4], ['sacks', 32, 26.6, 34.6, 27.6, 1.05], ['pots', 40, 8.6, 41.6, 10.2, 1.1], ['crates', 18.4, 27.6, 20.4, 29.8, 1.6, { n: 2 }], ['crate', 24.6, 24.2, 26.2, 25.8, 1.3],
  // East market and riverbed
  ['stand', 92, 41, 96, 42, 0.95, { c: CAMP }], ['stand', 92, 45, 96, 46, 0.95, { c: BAZAAR }], ['crates', 109, 37, 111.4, 39.4, 1.8, { n: 4 }], ['car', 106.6, 46.8, 111.4, 48.7, 1.9, { c: 0xc9b26a }], ['crate', 88.4, 36.4, 90, 38, 1.3],
  ['crates', 72, 38.4, 74.6, 40.8, 1.9, { n: 4 }], ['crate', 68, 47.8, 70, 49.8, 1.5], ['sacks', 63.6, 43, 64.6, 45.8, 1.05], ['tarp', 52, 43.4, 55, 45.6, 2, { c: RIVER }], ['crate', 47, 38.4, 48.6, 40, 1.3], ['pots', 76, 48, 77.6, 49.6, 1.1],
  ['planter', 28.4, 45.4, 31.4, 48.4, 1.1], ['crate', 32.2, 54.2, 33.8, 55.8, 1.3],
  // Terrace and the ways down
  ['lowwall', 52, 50, 58, 50.4, 1], ['lowwall', 62, 50, 70, 50.4, 1], ['stand', 53, 57.6, 57, 58.6, 0.95, { c: POTTER }], ['pots', 67.8, 52, 69.4, 53.6, 1.2], ['crate', 60, 55, 61.4, 56.4, 1.2],
  ['crates', 60.4, 70.4, 62.4, 72.4, 1.5, { n: 2 }], ['pots', 68.2, 77.8, 69.8, 79.4, 1.1], ['barrels', 44.4, 75.8, 46.4, 77.8, 1.2], ['shelf', 51, 72.1, 53.6, 72.8, 1.9],
  // Fort and cistern lane
  ['tarp', 9, 61, 11, 65, 2.2, { c: FORT }], ['crates', 25.4, 59, 27.6, 61.2, 1.7, { n: 4 }], ['well', 17, 68, 19.4, 70.4, 1.1], ['crate', 14.4, 52, 16, 53.6, 1.3], ['car', 10, 77, 14.8, 78.9, 1.9, { c: 0xdcdcd2 }],
  ['crate', 33, 72.4, 34.6, 74, 1.3], ['barrels', 42, 79.4, 43.8, 81.6, 1.2], ['stand', 50, 82.2, 54, 83.2, 0.95, { c: CISTERN }],
  // Cistern, well yard, palm road
  ['fountain', 70, 89, 74, 93, 1.2], ['crates', 79.6, 82, 82, 84.4, 1.9, { n: 4 }], ['tarp', 61, 96, 64, 99, 2.1, { c: CISTERN }], ['crate', 63.4, 84, 65, 85.6, 1.4], ['sacks', 77.6, 90, 78.6, 93, 1.05], ['crate', 71, 98.6, 72.8, 100.4, 1.4], ['pots', 81.8, 99.8, 83.4, 101.4, 1.1],
  ['well', 97, 78.6, 99.6, 81.2, 1.1], ['crates', 105.4, 85, 107.6, 87.4, 1.7, { n: 4 }], ['sacks', 90, 75, 92.4, 76, 1.05], ['crate', 90, 86, 91.6, 87.6, 1.3], ['crate', 98.4, 60, 100, 61.6, 1.3], ['barrels', 103.8, 66, 105.6, 68.2, 1.2],
];

// Palms beside the open places, pennants across the lanes, cloth over the narrow ones.
const PALMS = [[90, 4, 5.5], [66, 12, 5], [50, 9, 5], [12, 20, 5.5], [30, 4, 5], [94, 29, 5], [84, 30, 5.5], [70, 33, 5], [39, 36, 5], [83, 54, 5.5], [92, 60, 5], [110, 60, 5.5], [76, 72, 5], [40, 60, 5.5], [34, 64, 5], [10, 40, 5], [22, 86, 5.5], [52, 95, 5], [94, 94, 5.5]].map(([x, z, h]) => ['palm', x, z, h]);
const PENNANTS = [[80, 8, 88, 15, 9], [58, 23, 68, 16, 9], [18, 24, 42, 18, 9.4], [88, 44, 112, 40, 7.6], [66, 38, 72, 50, 7.2], [98, 58, 106, 62, 7.6], [60, 86, 84, 94, 7.6], [8, 66, 28, 72, 7.6]];
const CLOTHS = [[42.6, 14.4, 47, 20.6, 8.6, GRANARY], [36.5, 80, 43.5, 85, 7.2, CISTERN], [62.4, 62, 67.6, 67, 8.4, POTTER]];

export const dunes = () => town({
  id: 'dunes', name: 'Đồi Cát', desc: 'Thị trấn lữ hành bên lòng suối cạn. Phố chợ dẫn vào Kho thóc (A), đường cọ dẫn vào Bể nước (B); cây cầu nối hai bên và nhìn xuống lòng suối.', size: 'Rộng',
  origin: [60, 53], half: { x: 62, z: 54 }, looks: LOOKS, wall: 7.2, tops: [0, 0.9, 1.8, 0.4, 1.3], tints: [0xffffff, 0xfff4e2, 0xffe6cc, 0xf6eee4, 0xfbe0c4],
  areas: AREAS, cover: COVER,
  signs: [['A', 30, 2.8, 8, SOUTH, 2.2], ['B', 72, 2.9, 102, NORTH, 2.2], ['A', 72, 2.8, 12, EAST, 1.1], ['B', 108, 3, 78, WEST, 1.2], ['BAZAAR', 87, 3, 8, SOUTH, 0.7]],
  // Blue and red run along the riverbed underneath.
  decks: [{ n: 'Bridge', r: [58, 38, 62, 50], y: HIGH, ...PATIO, rails: [[58, 38, 58.4, 50], [61.6, 38, 62, 50]] }],
  sites: [{ n: 'A', r: [24, 13, 34, 23], y: HIGH, c: GRANARY }, { n: 'B', r: [66, 86, 78, 96], y: TOWN, c: CISTERN }],
  // One tall thing per corner, so everyone knows which way they face.
  landmarks: [['minaret', 45, 10.5, { c: GRANARY }], ['dome', 90, 97, { c: CISTERN }], ['tank', 91, 28, { c: CAMP }], ['flagpole', 32, 84, { c: FORT }]],
  greens: PALMS, strings: PENNANTS, shades: CLOTHS,
  lamps: [[46, 28.5, 80], [56, 28.5, 80], [48, 55, 80, 2.4], [48, 66, 60], [48, 75, 80], [57, 75, 60]],
  spawns: {
    red: [WEST, [[106, 8], [106, 12], [106, 16], [102, 10], [102, 14], [110, 14]]],
    blue: [EAST, [[20, 59.5], [17, 59.5], [22, 63], [22, 74], [24, 77], [14, 72]]],
    none: [[WEST, [[104, 40], [80, 98], [66, 53], [102, 84]]], [SOUTH, [[23, 11], [75, 14], [30, 42]]], [EAST, [[46, 46], [46, 85]]], [NORTH, [[64, 78], [20, 55]]]],
  },
  ground: 'sand', outside: 'sand',
  light: {
    sun: { dir: [-0.5, 0.72, 0.42], color: 0xffe0b0, power: 4.2 },
    sky: { horizon: [0.88, 0.80, 0.66], mid: [0.36, 0.56, 0.72], top: [0.12, 0.33, 0.58], glow: [0.95, 0.72, 0.44], clouds: 0.5, stars: 0, ambient: 0.8 },
    fog: { color: 0xd9ccb2, near: 70, far: 340 }, exposure: 0.84, gain: 1.8, lamp: 1.1,
  },
  shot: { from: [17, 7.2, -4], to: [-6, 1.6, -10], fov: 64 },
  stage: { at: [36, TOWN, -9], yaw: WEST },
});
