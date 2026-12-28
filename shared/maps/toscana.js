import OBJECTS from './toscana_blocks.objects.json' with { type: 'json' };
import { EAST, NORTH, SOUTH, WEST, town } from './town.js';

// Toscana: a hill village between a church square and a winery. Red comes in through the west gate, blue holds the castle
// yard in the east. The church lies a storey above the fountain court, the winery a storey below it.

const WINERY = 0, TOWN = 1.6, CHURCH = 3.2, IN = 2.9;
const FAN = { m: 'fan', c: 0xfff0dc }, COBBLE = { m: 'cobble', c: 0xfff4e4 }, PATIO = { m: 'patio', c: 0xffe6d2 }, TERRA = { m: 'terra', c: 0xffffff }, GRASS = { m: 'grass', c: 0xf0ecc0 };
const GATE = 0xc8573a, WINE = 0x8a3f3a, PIAZZA = 0xe0a02c, COURT = 0x3f6f8a, CASTLE = 0x4a5f9c, OLIVE = 0x4f7d3a;
const STONE = 0xf2e2c4, ROOF = 0xc8704a;
const house = (tint, extra) => ({ wall: 'stucco', tint, foot: 'rubble', high: 0.6, stone: STONE, crown: 'eaves', roof: ROOF, win: ['shutters', 'shutters', 'tall'], quoin: 1, worn: 0.7, green: 0.5, cloth: 0.5, accent: 0x4a7048, under: 'rubble', ...extra });
const LOOKS = {
  ochre: house(0xffe2a8), rose: house(0xf8caae), cream: house(0xfff2da), amber: house(0xf8d09a, { win: ['shutters', 'arched'] }),
  stone: { wall: 'rubble', tint: 0xfff0dc, foot: 'ashlar', high: 0.5, stone: STONE, crown: 'eaves', roof: ROOF, win: ['arched', 'shutters'], quoin: 1, worn: 0, green: 0.7, cloth: 0.3, accent: 0x7a4a2c },
  cellar: { wall: 'rubble', tint: 0xe8d4bc, foot: null, stone: STONE, crown: 'eaves', win: ['arched'], worn: 0, green: 0 },
  flat: { wall: 'stucco', tint: 0xf4e2c0, foot: null, stone: STONE, dado: 'oldpaint', crown: 'eaves', win: ['arched'], worn: 0, green: 0 },
};

const AREAS = [
  { n: 'Red Gate', look: 'ochre', r: [[4, 36, 20, 56], [2, 42, 4, 50]], y: TOWN, ...FAN, trim: GATE },
  { n: 'Olive Steps', look: 'stone', r: [[9, 26, 15, 36]], ramp: ['z', CHURCH, TOWN], stairs: true, ...COBBLE },
  { n: 'Olive Terrace', look: 'stone', r: [[6, 10, 34, 26]], y: CHURCH, ...GRASS, trim: OLIVE },
  { n: 'Chapel Lane', look: 'rose', r: [[34, 10, 44, 16], [39, 16, 46, 22], [46, 17, 54, 22]], y: CHURCH, ...COBBLE, trim: PIAZZA },
  { n: 'Sacristy', look: 'cellar', r: [[44, 8, 54, 14]], y: CHURCH, ...TERRA, roof: IN },
  { n: 'Piazza', look: 'cream', r: [[54, 6, 80, 28]], y: CHURCH, ...PATIO, trim: PIAZZA },
  { n: 'Gallery', look: 'amber', r: [[62, 28, 70, 36]], y: CHURCH, ...PATIO, trim: PIAZZA },
  { n: 'Tower Lane', look: 'stone', r: [[80, 13, 98, 20]], y: CHURCH, ...COBBLE, trim: CASTLE },
  { n: 'Tower Lane', look: 'stone', r: [[92, 20, 98, 32]], ramp: ['z', CHURCH, TOWN], ...COBBLE },

  { n: 'West Street', look: 'amber', r: [[20, 42, 36, 49]], y: TOWN, ...COBBLE, trim: GATE },
  { n: 'Loggia', look: 'cellar', r: [[36, 39, 48, 53]], y: TOWN, ...TERRA, roof: 3.2 },
  { n: 'Fountain Court', look: 'cream', r: [[48, 36, 66, 54]], y: TOWN, ...FAN, trim: COURT },
  { n: 'Bell Stairs', look: 'rose', r: [[55, 28, 60, 36]], ramp: ['z', CHURCH, TOWN], stairs: true, ...COBBLE },
  { n: 'East Street', look: 'rose', r: [[66, 38, 78, 44], [72, 44, 78, 51], [78, 45, 90, 51]], y: TOWN, ...COBBLE, trim: COURT },
  { n: 'Castle Yard', look: 'stone', r: [[90, 32, 104, 54]], y: TOWN, ...FAN, trim: CASTLE },

  { n: 'Cellar Stairs', look: 'cellar', r: [[50, 54, 54, 62]], ramp: ['z', TOWN, WINERY], stairs: true, ...TERRA, roof: IN },
  { n: 'Cellar', look: 'cellar', r: [[34, 62, 58, 67]], y: WINERY, ...TERRA, roof: 3 },
  { n: 'Press Steps', look: 'amber', r: [[73, 51, 78, 64]], ramp: ['z', TOWN, WINERY], stairs: true, ...COBBLE },
  { n: 'Wash Steps', look: 'stone', r: [[9, 56, 15, 66]], ramp: ['z', TOWN, WINERY], stairs: true, ...COBBLE },
  { n: 'Washhouse', look: 'rose', r: [[4, 66, 26, 82]], y: WINERY, ...COBBLE, trim: COURT },
  { n: 'Vine Alley', look: 'stone', r: [[26, 64, 34, 70], [26, 74, 42, 80]], y: WINERY, ...COBBLE, trim: OLIVE },
  { n: 'Barrel Store', look: 'cellar', r: [[42, 72, 58, 82]], y: WINERY, ...TERRA, roof: 3.2 },
  { n: 'Winery', look: 'ochre', r: [[58, 64, 84, 86]], y: WINERY, ...PATIO, trim: WINE },
  { n: 'Mill Lane', look: 'cream', r: [[92, 54, 98, 66]], ramp: ['z', TOWN, WINERY], ...COBBLE },
  { n: 'Mill Lane', look: 'cream', r: [[84, 66, 98, 73]], y: WINERY, ...COBBLE, trim: CASTLE },
];

const pillar = (x, z) => ['pillar', x, z, x + 1, z + 1, 3.2];
const COVER = [
  // West gate, terrace and the way to the church
  ['car', 14.4, 51.6, 19, 53.5, 1.9, { c: 0x6f97a8 }], ['crates', 17.6, 37, 19.6, 39, 1.6, { n: 3 }], ['sacks', 13, 44.4, 15.4, 45.4, 1.05],
  ['planter', 17, 16, 21, 20, 1.1], ['stand', 25, 11, 29.4, 12, 0.95, { c: OLIVE }], ['crates', 28.6, 22.6, 31, 25, 1.7, { n: 4 }], ['barrels', 7, 11, 9, 13.4, 1.1], ['crate', 34.4, 14.4, 35.8, 15.8, 1.3], ['pots', 44.4, 20.4, 45.8, 21.8, 1.1], ['shelf', 47, 8.1, 50, 8.8, 1.9],
  // Church square
  ['well', 65.6, 14.6, 68.2, 17.2, 1.1], ['crates', 73.4, 9, 75.8, 11.4, 1.9, { n: 4 }], ['tarp', 58, 23, 61.6, 25.4, 2.1, { c: PIAZZA }], ['stand', 60.6, 8.4, 65, 9.4, 0.95, { c: GATE }], ['crate', 71, 20.4, 72.6, 22, 1.4], ['sacks', 76.6, 18, 77.6, 20.6, 1.05], ['pots', 78.2, 25.8, 79.6, 27.2, 1.1],
  ['lowwall', 62, 35.7, 66, 36, 1], ['crate', 68.2, 29, 69.6, 30.4, 1.2], ['crates', 86, 13.2, 88.4, 15.2, 1.6, { n: 2 }], ['barrels', 96, 18.2, 97.8, 19.8, 1.1],
  // Middle
  ['stand', 26, 42.2, 30, 43.2, 0.95, { c: PIAZZA }], ['crate', 31, 47.2, 32.6, 48.8, 1.3], pillar(39.5, 42.5), pillar(39.5, 48.5), pillar(44, 42.5), pillar(44, 48.5), ['barrels', 36.4, 50.4, 38.4, 52.6, 1.2],
  ['fountain', 55, 43, 59, 47, 1.2], ['crates', 48.4, 37, 50.6, 39, 1.7, { n: 3 }], ['crate', 63.8, 51.6, 65.6, 53.4, 1.4], ['sacks', 60.4, 38.6, 62.8, 39.6, 1.05], ['pots', 57.6, 52, 59.2, 53.6, 1.1],
  ['crate', 70, 42.2, 71.6, 43.8, 1.3], ['crates', 76, 38.4, 77.8, 40.6, 1.6, { n: 2 }], ['stand', 81, 45.2, 85, 46.2, 0.95, { c: COURT }],
  // Castle yard
  ['tarp', 101, 44, 103.6, 48, 2.2, { c: CASTLE }], ['well', 95.6, 41.6, 98, 44, 1.1], ['crates', 91, 36, 93, 38, 1.6, { n: 3 }], ['crate', 90.6, 51.8, 92, 53.2, 1.2],
  // Washhouse, alleys and cellar
  ['fountain', 12, 71, 16, 75, 1.2], ['crates', 22.6, 78.6, 25, 81, 1.8, { n: 4 }], ['stand', 5, 68, 6, 72, 0.95, { c: COURT }], ['crate', 24, 71, 25.6, 72.6, 1.3], ['crate', 32.2, 68.2, 33.6, 69.6, 1.3], ['barrels', 34.4, 74.2, 36.4, 76.2, 1.2],
  ['barrels', 41, 62.3, 44, 64, 1.2], ['crates', 48, 65, 49.8, 66.8, 1.4, { n: 2 }], ['barrels', 46, 72.4, 50, 74.4, 1.3], ['barrels', 50, 79.4, 54, 81.4, 1.3], ['shelf', 43, 81.1, 46, 81.8, 1.9],
  // Winery
  ['tarp', 69.6, 73, 73.6, 75.8, 2.1, { c: WINE }], ['barrels', 62, 78.6, 65, 81.4, 1.3], ['crates', 79.4, 77.4, 81.8, 79.8, 1.9, { n: 4 }], ['stand', 66, 65.4, 70.4, 66.4, 0.95, { c: WINE }], ['crate', 60, 69.6, 61.6, 71.2, 1.4], ['sacks', 74, 82.6, 76.4, 83.6, 1.05], ['crate', 80.8, 66, 82.4, 67.6, 1.3], ['car', 87, 70.6, 91.6, 72.5, 1.9, { c: 0xb8452f }],
];

const CYPRESS = [[27, 33, 8.5], [31, 5, 8], [49, 26, 7.5], [84, 27, 9], [75, 33, 8], [86, 8, 8.5], [28, 56, 9], [43, 57, 8], [62, 59, 8], [85, 58, 8.5], [68, 90, 8.5], [33, 86, 9], [100.5, 26, 8.5], [101, 60, 8], [2.5, 30, 9], [2, 61, 8.5], [92, 79, 9], [50, 88, 8]].map(([x, z, h]) => ['cypress', x, z, h]);

const PLAN = {
  id: 'toscana', name: 'Toscana', desc: 'Làng đồi nước Ý quanh sân đài phun nước. Quảng trường nhà thờ (A) ở trên cao, xưởng rượu (B) ở dưới thấp; giữ sân giữa là tới được cả hai.', size: 'Vừa',
  origin: [53, 46], half: { x: 54, z: 46 }, looks: LOOKS, wall: 8.4, tops: [0, 1.2, 0.5, 2, 0.8], tints: [0xffe2b0, 0xffd0a8, 0xfff0d8, 0xf6c488, 0xf8dcc0], gables: [ROOF, 0xbc6442, 0xd6845c],
  areas: AREAS, cover: COVER,
  signs: [['A', 70, 3, 6, SOUTH, 2], ['B', 72, 3, 86, NORTH, 2], ['A', 34, 3, 19, WEST, 1.2], ['VINO', 50, 4.4, 72, NORTH, 0.6], ['B', 26, 3, 73, WEST, 1]],
  sites: [{ n: 'A', r: [62, 11, 72, 21], y: CHURCH, c: PIAZZA }, { n: 'B', r: [66, 70, 77, 80], y: WINERY, c: WINE }],
  landmarks: [['campanile', 84, 9.5, { c: PIAZZA }], ['dome', 66, 59, { c: 0xc8785a }], ['turret', 101, 28, { c: CASTLE }], ['flagpole', 24, 37, { c: GATE }]],
  greens: CYPRESS,
  strings: [[20, 46, 36, 44, 7.6], [48, 40, 66, 50, 7.8], [54, 24, 80, 18, 9.6], [58, 68, 84, 74, 6.6], [84, 68, 98, 71, 6.6], [6, 76, 26, 70, 6.6]],
  flagColors: [0x3f7d4a, 0xf4ecd8, 0xc8402f],
  shades: [[73.4, 54, 77.6, 60, 7.4, PIAZZA], [26.4, 74.4, 34, 79.6, 6.6, OLIVE]],
  lamps: [[49, 11, 80], [42, 46, 110, 2.8], [46.5, 40.5, 60, 2.8], [52, 58, 60, 3], [39, 64.5, 80], [54, 64.5, 80], [47, 77, 100, 2.8], [54, 77, 100, 2.8]], lampColor: 0xffd9a0,
  spawns: {
    red: [EAST, [[6, 41], [6, 45], [6, 49], [10, 43], [10, 47], [10, 51]]],
    blue: [WEST, [[99, 36], [95, 35], [102, 38], [99, 50], [95, 49], [102, 52]]],
    none: [[SOUTH, [[12, 14], [76, 8], [53, 40]]], [NORTH, [[62, 84], [8, 80]]], [EAST, [[22, 45], [37, 65], [75, 48]]], [WEST, [[90, 16], [95, 69]]]],
  },
  ground: 'cobble', outside: 'grass',
  light: {
    sun: { dir: [0.62, 0.62, 0.40], color: 0xffdcae, power: 4.3 },
    sky: { horizon: [0.95, 0.80, 0.60], mid: [0.42, 0.58, 0.74], top: [0.16, 0.34, 0.60], glow: [1, 0.68, 0.38], clouds: 0.45, stars: 0, ambient: 0.8 },
    fog: { color: 0xe4cfae, near: 60, far: 320 }, exposure: 0.86, gain: 1.8, lamp: 1.1,
  },
  shot: { from: [11, 7.4, 6.5], to: [-2, 2.2, -8], fov: 66 },
  stage: { at: [8.5, TOWN, 3.5], yaw: NORTH },
};

export const toscana = () => town(PLAN);

/**
 * The same village built from plain blocks: windows, doors and stones are pictures on flat walls (art/blocks.py).
 * Stairs look like stairs but are walked as smooth slopes. Crates, carts, balconies and all other things that can stand
 * anywhere are objects of their own (shared/props.js); toscana_blocks.objects.json says where they are.
 */
export const toscanaBlocks = () => town({
  ...PLAN, id: 'toscana_blocks', name: 'Toscana khối', desc: 'Bản thử: cùng mặt bằng với Toscana nhưng dựng bằng khối phẳng, đồ vật là vật rời, đi cầu thang êm như dốc.',
  blocks: true, slopes: true, objects: OBJECTS, greens: [], strings: [], shades: [],
  cover: COVER.filter(([k]) => k === 'lowwall' || k === 'pillar'),
  landmarks: PLAN.landmarks.filter(([k]) => k !== 'flagpole'),
});
