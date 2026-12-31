import { solids } from '../props.js';
import { BRIDGE } from './rift.js';
import { arch, band, outline, rect, terrain } from './terrain.js';
import { EAST, NORTH, SOUTH } from './town.js';

// Sân Thử: a yard to try movement in, one thing of each kind. Players do not find it among the maps (`test`): /?try=sen&map=yard opens it.
//   north   walls from low to too high, all equally thick
//   south   walls from thin to thick, all equally high
//   middle  the bridge of Thung Lũng Rồng over a stretch of river, with a slope at either end to get out again
//   west, east   loose things; beside the bridge two windows, one to slip through and one too narrow
// Every number is written on the thing itself. To try another height, add it to HEIGHTS or DEPTHS and build the map again (art/maps.py).
const { floor: LAND, bed: BED, d: BANK } = BRIDGE, Q = Math.SQRT1_2, HALF = { x: 32, z: 26 }, WALL = 6;
const INK = 0x24313c, PALE = 0xd8d2c2, TOO_HIGH = 0xc8573a;
const HEIGHTS = [0.4, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.7], DEPTHS = [0.2, 0.6, 1, 1.4, 2, 3];
/** Metres of the front of a wall, and the part of a window that is open above its sill. */
const FRONT = 4, OPEN = [1.5, 1];
const THINGS = [
  ['crate', -19, -11], ['crate_low', -19, -4], ['barrel', -19, 3], ['pot', -19, 10], ['sacks', -27, -11], ['cart', -27, -4], ['log', -27, 3], ['stump', -27, 10],
  ['car', 19, -11], ['fountain', 19, -4], ['well', 19, 3], ['planter', 19, 10], ['rock', 27, -11], ['column_fallen', 27, -4], ['skull', 27, 3], ['shelf', 27, 10],
];
const GRASS = { m: 'grass', c: 0x86c872, t: '#3d6b40' }, PATH = { m: 'soil', c: 0xcabc9c, t: '#b7935f' }, MUD = { m: 'soil', c: 0x5e8088, t: '#2f7396' };
const slope = (lo, hi, from, to) => [lo, hi, Q, Q, from * Q, to * Q];
const AREAS = [
  { n: 'Sân Thử', look: 'rim', y: LAND, ...PATH, o: [rect(-31, -25, 31, 25)] },
  { n: 'Đồ Vật Tây', look: 'rim', y: LAND, ...GRASS, o: [rect(-31, -14, -16, 13)] }, { n: 'Đồ Vật Đông', look: 'rim', y: LAND, ...GRASS, o: [rect(16, -14, 31, 13)] },
  { n: 'Sông', look: 'bank', y: BED, ...MUD, wet: 1, o: [band(-12, 12, -BANK, BANK)] },
  { n: 'Dốc Lên', look: 'bank', slope: slope(LAND, BED, -20, -12), ...PATH, o: [band(-20, -12, -BANK, BANK)] }, { n: 'Dốc Lên', look: 'bank', slope: slope(BED, LAND, 12, 20), ...PATH, o: [band(12, 20, -BANK, BANK)] },
];
const LOOKS = { rim: { m: 'mudwall', c: 0xa8a290, stone: PALE }, bank: { m: 'mudwall', c: 0x8c94a0 } };
const metres = (v) => `${String(v).replace('.', ',')} m`;

export function yard() {
  const { boxes, decor, places } = terrain({ half: HALF, areas: AREAS, looks: LOOKS, wall: WALL, cap: { m: 'grass', c: 0x74b464 } });
  boxes.push(...arch(BRIDGE));
  const deck = band(BRIDGE.s0, BRIDGE.s1, -BANK, BANK);
  // Its place is as high as its middle: bots look for ground no higher than the highest place.
  places.push({ n: 'Cầu', r: [[-6.5, -6.5, 6.5, 6.5]], o: [deck], shape: [outline(deck, HALF)], y: BRIDGE.crown - 0.05, t: BRIDGE.t });

  const block = (x0, z0, x1, z1, y0, y1, o = {}) => boxes.push({ min: [x0, LAND + y0, z0], max: [x1, LAND + y1, z1], k: 'lowwall', c: PALE, on: LAND, ...o });
  /** Writes on a face that looks north or south. */
  const label = (t, x, y, z, ry, s = 0.55) => decor.push({ k: 'sign', p: [x, LAND + y, z + Math.cos(ry) * 0.03], ry, t, s, c: INK, flat: 1 });
  const row = (n, i) => ((i + 0.5) / n - 0.5) * 60;
  HEIGHTS.forEach((h, i) => { const x = row(HEIGHTS.length, i), z = -20; block(x - FRONT / 2, z - 0.4, x + FRONT / 2, z, 0, h, h > 1.5 ? { c: TOO_HIGH } : {}); label(`CAO ${metres(h)}`, x, h / 2, z, 0, Math.min(0.55, h * 0.5)); });
  DEPTHS.forEach((d, i) => { const x = row(DEPTHS.length, i), z = 18; block(x - FRONT / 2, z, x + FRONT / 2, z + d, 0, 1); label(`DÀY ${metres(d)}`, x, 0.5, z, Math.PI); });
  OPEN.forEach((open, i) => {
    const s = i ? 1 : -1, x = 10 * s, z = -10 * s, sill = 1, a = x - FRONT / 2, b = x + FRONT / 2;
    block(a, z - 0.2, b, z + 0.2, 0, sill);
    for (const e of [a - 0.4, b]) block(e, z - 0.2, e + 0.4, z + 0.2, 0, sill + open);
    boxes.push({ min: [a - 0.4, LAND + sill + open, z - 0.2], max: [b + 0.4, LAND + sill + open + 0.3, z + 0.2], k: 'ground', m: 'marble', c: i ? TOO_HIGH : PALE, deck: 1 });
    label(`KHE ${metres(open)}`, x, sill / 2, z + 0.2 * s, i ? 0 : Math.PI);
  });
  const objects = THINGS.map(([id, x, z]) => ({ id, p: [x, LAND, z] }));
  boxes.push(...solids(objects));
  for (const b of boxes) if (b.rock) b.sky = 1;

  const stand = (side, list) => list.map(([x, z]) => ({ x, y: LAND, z, yaw: side + Math.PI })), line = [1.5, 3.5, 5.5, 7.5, 9.5, 11.5];
  const blue = stand(NORTH, line.map((x) => [x, -14.5])), red = stand(SOUTH, line.map((x) => [-x, 13]));
  return {
    id: 'yard', name: 'Sân Thử', desc: 'Sân để thử di chuyển: tường đủ độ cao và độ dày, cầu, sông và đồ vật rời.', size: 'Nhỏ', test: true,
    half: HALF, boxes, decor, objects, lamps: [], places, sites: [], blocks: true, slopes: true,
    water: { r: [-14, -14, 14, 14], y: 0.42 },
    spawns: { red, blue, none: [...red, ...blue] },
    ground: 'soil', groundc: 0xc2b088, outside: 'grass', outsidec: 0x74b464,
    light: {
      sun: { dir: [0.45, 0.7, 0.55], color: 0xfff0da, power: 4 },
      sky: { horizon: [0.90, 0.90, 0.86], mid: [0.38, 0.64, 0.82], top: [0.10, 0.36, 0.66], glow: [1, 0.86, 0.66], clouds: 0.6, stars: 0, ambient: 0.9 },
      fog: { color: 0xd2dfe4, near: 75, far: 360 }, exposure: 0.82, gain: 1.8, lamp: 1.1,
    },
    shot: { from: [15, 12, 23], to: [-4, 2, -8], fov: 66 },
    stage: { at: [-14, LAND, 14], yaw: EAST },
  };
}
