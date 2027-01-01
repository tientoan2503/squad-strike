import { solids, thickets } from '../props.js';
import { arch, band, inArea, outline, rect, round, terrain, turned, turnedSlope } from './terrain.js';
import { EAST, NORTH, SOUTH, WEST } from './town.js';

// Thung Lũng Rồng: bases in two opposite corners, two lanes along the edges and one straight across. A river runs between the
// other two corners and passes below the bridge of the middle lane. Blue sits in the south-west, red in the north-east. The map is
// the same after half a turn, so only blue's half is written down and `turned` makes red's.
// Slantwise places are given by s = x + z, which grows down the river, and d = x - z, which grows towards red.

const BED = 0, LAND = 2.4, HIGH = 3.6, WALL = 9, Q = Math.SQRT1_2;
// Dusk in the valley: green forest, worn yellow lanes and violet shade, so that one tells at a glance where one is. t: colour on the small map.
const GRASS = { m: 'grass', c: 0x86c872, t: '#3d6b40' }, PATH = { m: 'soil', c: 0xc2b088, t: '#b7935f' }, MUD = { m: 'soil', c: 0x5e8088, t: '#2f7396' }, SLAB = { m: 'marble', c: 0xa8a4ba, t: '#858aa0' };
const RED = '#c8573a', BLUE = '#3f73c4', WYRM = 0xb05cf0, DRAKE = 0xe07a2c, MOSS = 0x7cb868, STONE = 0xaaa2bc;
const LOOKS = {
  cliff: { m: 'mudwall', c: 0x8c86a0, moss: MOSS }, wood: { m: 'mudwall', c: 0x7c7890, moss: MOSS }, river: { m: 'mudwall', c: 0x6c7694, moss: MOSS }, den: { m: 'mudwall', c: 0x786486, moss: MOSS },
  temple: { m: 'mudwall', c: 0x9c96a6, stone: STONE },
};
/** Blue's piece of ground and the one across from it. Players see these names, so they are Vietnamese; Trên and Dưới are the side of the map. */
const both = (blue, red, { o, slope, ...rest }) => [{ n: blue, o, ...(slope ? { slope } : {}), ...rest }, { n: red, o: o.map(turned), ...(slope ? { slope: turnedSlope(slope) } : {}), ...rest }];
const mine = (n, o) => both(`${n} Xanh`, `${n} Đỏ`, o);
/** Slope along s (sign 1) or d (sign -1) between two values of it. */
const along = (sign, lo, hi, from, to) => [lo, hi, Q, sign * Q, from * Q, to * Q];
const HALL = [rect(-41, 29, -29, 41)];

/** Middle of the dragon's den, a round pit open to the sky. High ground runs around it behind an old round wall with gaps, where people shoot down, drop in or climb out. */
const DEN = [10, 22];

const AREAS = [
  // Forest of blue's upper half, between top lane, river and mid
  ...both('Rừng Trên Xanh', 'Rừng Dưới Đỏ', { look: 'wood', y: LAND, ...GRASS, o: [rect(-33, -9, -27, -4), round(-25, -4, 5), band(-30, -6, -25, -18), rect(-28, -2, -23, 6)] }),
  ...both('Dốc Sông Tây', 'Dốc Sông Đông', { look: 'wood', slope: along(-1, LAND, BED, -18, -9), ...GRASS, o: [band(-34, -27, -18, -9), band(-17, -11, -18, -9)] }),
  ...both('Dốc Sông Trên', 'Dốc Sông Dưới', { look: 'wood', slope: [LAND, BED, 1, 0, -32, -26], ...GRASS, o: [rect(-32, -20, -26, -14)] }),
  // Forest of its lower half: the ledge over the dragon's den and the ways up to it
  ...both('Rừng Dưới Xanh', 'Rừng Trên Đỏ', { look: 'wood', y: LAND, ...GRASS, o: [band(6, 15, -28, -15)] }),
  ...both('Nóc Hang Rồng', 'Nóc Hang Baron', { look: 'wood', y: HIGH, ...GRASS, o: [band(22, 36, -27, -19), rect(2, 24, 8, 28), [1, 13, 19, 31, 22, 45, -25, -5], [1, 13, 19, 31, 19, 45, -20, -5]] }),
  ...both('Dốc Hang Rồng', 'Dốc Hang Baron', { look: 'wood', slope: along(1, LAND, HIGH, 15, 22), ...GRASS, o: [band(15, 22, -27, -20)] }),
  ...both('Dốc Hang Rồng', 'Dốc Hang Baron', { look: 'wood', slope: [HIGH, LAND, 0, 1, 28, 32], ...GRASS, o: [rect(2, 28, 8, 32)] }),
  ...both('Dốc Sông Giữa', 'Dốc Sông Giữa', { look: 'wood', slope: along(-1, LAND, BED, -15, -7), ...GRASS, o: [band(7, 12, -15, -7)] }),

  // Lanes; the small places beside them are full of tall grass
  ...both('Đường Trên', 'Đường Dưới', { look: 'cliff', y: LAND, ...PATH, o: [[-41, -41, -32, 10, -76, 999, -999, 999], [-41, -41, 10, -32, -76, 999, -999, 999], [-41, -41, -24, -24, -76, -57, -999, 999]] }),
  ...both('Đường Trên', 'Đường Dưới', { look: 'cliff', y: LAND, ...GRASS, o: [round(-39, -39, 3), rect(-43, -20, -41, -14), rect(-20, -43, -14, -41), rect(-1, -32, 3, -29)] }),
  ...both('Đường Giữa', 'Đường Giữa', { look: 'cliff', y: LAND, ...PATH, o: [band(-7, 7, -34, -7)] }),
  ...mine('Vành Đai', { look: 'cliff', y: LAND, ...PATH, o: [[-41, 5, -5, 10, -999, 999, -999, -27], [-10, 5, -5, 41, -999, 999, -999, -27], [-41, 5, -5, 41, -999, 999, -36, -27]] }),

  // Walls that stick out into the middle lane, now from one side, now from the other. With the great stone on the bridge they
  // leave no line from base to base, so nobody snipes out of one into the other, and the lane stays 6 to 7 m wide.
  ...mine('Vách', { look: 'temple', solid: true, o: [band(3, 9, -18, -16), band(-7, -3, -26, -24), band(-1, 8, -30, -28)] }),

  // River, from one corner to the other, winding a little
  ...both('Sông', 'Sông', { look: 'river', y: BED, ...MUD, wet: 1, o: [band(-50, -36, -6, 8), band(-38, -13, -10, 5), band(-15, 15, -7, 7), [-27, -20, -20, -14, -999, 999, -999, -8]] }),
  ...both('Đầu Sông Trên', 'Đầu Sông Dưới', { look: 'river', slope: along(1, LAND, BED, -58, -50), ...PATH, o: [band(-58, -50, -6, 8)] }),
  ...both('Hang Rồng', 'Hang Baron', { look: 'den', y: BED, ...MUD, wet: 1, o: [round(...DEN, 6)] }),

  // Bases: raised ground one can jump down from on every side
  ...mine('Nhà', { look: 'temple', edge: STONE, y: HIGH, ...SLAB, o: [[-41, 10, -10, 26, -999, 999, -999, -34], [-26, 10, -10, 41, -999, 999, -999, -34], [-41, 10, -10, 41, -999, 999, -999, -34]] }),
  ...mine('Cổng', { look: 'temple', slope: [LAND, HIGH, 0, 1, 10, 16], ...SLAB, o: [rect(-41, 10, -32, 16)] }),
  ...mine('Cổng', { look: 'temple', slope: [HIGH, LAND, 1, 0, -16, -10], ...SLAB, o: [rect(-16, 32, -10, 41)] }),
  ...mine('Cổng', { look: 'temple', slope: along(-1, HIGH, LAND, -42, -34), ...SLAB, o: [band(-6, 6, -42, -34)] }),
  // The corner where people come back to life: open on all sides but for its ruined columns, and paved in the colour of its team.
  ...mine('Bệ Hồi Sinh', { look: 'temple', y: HIGH, ...SLAB, o: HALL }).map((a, i) => ({ ...a, c: i ? 0xb8848c : 0x7484c4, t: i ? '#b0523c' : '#3f6cb8' })),
];
/** The bridge that takes the middle lane over the river: it rises to its middle, and people walk through below. */
export const BRIDGE = { s0: -6, s1: 6, d: 7, open: 5.4, gap: 1.8, floor: LAND, crown: 3.25, spring: 1.9, top: 2.8, bed: BED, ...SLAB, wall: 'mudwall', wallc: 0xa08c9c };

// Loose things of blue's half: [id, x, z, turn, scale, colour, height if not on the floor]
const LANE = [
  ['tower', -38, -7, 0, 1, BLUE], ['rock', -33.5, 2, 90], ['boulder', -39.2, 5.4], ['bush', -42, -17, 90], ['bush', -33, -12, 90], ['rock', -36, -22, 90], ['log', -38, -28, 0],
  ['tower', -29.5, 12.5, 0, 1, BLUE],
];
const THINGS = [
  // Both outer lanes have the same things
  ...LANE, ...LANE.map(([id, x, z, turn = 0, ...rest]) => [id, -z, -x, (turn + 90) % 180, ...rest]),
  ['bush', -39.4, -39.4, 0], ['boulder', -34.4, -34.4, 0, 1.4], ['bush', -1, 30.4, 0],
  // Ruins of the hall: two columns that still stand, a broken one and two that fell. They hide all who come back to life at `west`
  // and `south` below from the lanes, and leave wide ways out along both walls and one more between the two that fell.
  ['column', -26, 30.5, 0], ['column', -36.5, 33.5, 90], ['column_stub', -25.75, 35.75, 0], ['column_fallen', -32.25, 25.25, 0], ['column_fallen', -30.5, 32, 90],
  // Base and mid
  ['nexus', -23, 23, 0, 0.7, BLUE], ['tower', -7.5, 3.5, 0, 1, BLUE], ['stump', -19.4, 12.4], ['bush', -4.4, 8.2, 0],
  // One stone for each lane at the edge of the base, and a keeper in each half of the forest
  ['inhibitor', -37.6, 19.4, 0, 1, BLUE], ['inhibitor', -19.4, 37.6, 0, 1, BLUE], ['inhibitor', -16.8, 24.2, 0, 1, BLUE],
  ['golem', -24.4, -5.9, 270, 1, '#5a9cff'], ['golem', -6.8, 14.2, 0, 1, '#ff6a3c'],
  // Woods and glade
  ['bush', -24.8, 4.6, 0], ['boulder', -22, -3], ['rock', -29.6, -6.2, 90], ['stump', -16.2, 4.8], ['bush', -20.6, 0.6, 90],
  ['oak', -6.4, 17.6], ['bush', -3, 14.6, 0], ['stump', -8, 20.6], ['bush', 1.8, 26.4, 90],
  // Den and river
  ['den_ring', ...DEN],
  ['drake', 10.4, 22, 90], ['skull', 7.6, 20.65, 0, 0.8], ['crystal', 5.96, 23.5, 0, 0.8, '#e07a2c'], ['crystal', 10.15, 26.3, 0, 0.8, '#e07a2c'],
  ['boulder', -21, -23], ['rock', -14.6, -11.4, 0], ['bush', -20.6, -14.6, 0], ['rock', -7.4, -9, 90], ['bush', -11.8, -9.4, 90],
];
/** Pines on the ground of blue's half, two or three together and no two of a size: [x, z, scale]. They stand close against the rock and leave at least 3.3 m free beside them. */
const COPSES = [
  [[-26.9, 14.2, 0.85], [-26.1, 12.5, 0.6], [-28.6, 15.7, 0.7]], [[-25.5, 8.5, 0.85], [-27.3, 9.1, 0.6], [-23.7, 9.1, 0.7]],
  [[-39.5, -14, 0.85], [-40.1, -15.8, 0.6], [-40.1, -12.2, 0.7]], [[15.5, 33.5, 0.85], [17.3, 32.9, 0.6], [13.7, 32.9, 0.7]],
];
/** Nobody gets on top of what is higher than this over its foot, nor on the rock: whoever stood up there would shoot down on all others. */
const CLIMB = 1.6;
/** What stands in red's half instead: the dragon lives on one side of the river, the worm on the other. */
const SWAP = { drake: 'baron' };
const OTHER = { [BLUE]: RED, '#e07a2c': '#8a4fc0' };
const PLAN = { half: { x: 45, z: 45 }, areas: AREAS, looks: LOOKS, wall: WALL, cap: { m: 'grass', c: 0x74b464 } };

/** Trees on top of the rock, always at the same spots. */
function forest() {
  const list = [], half = PLAN.half, rock = (x, z) => !AREAS.some((a) => inArea(a, x, z)), r = (v) => Math.round(v * 100) / 100;
  let n = 7;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 2 - half.x; i < half.x - 1; i += 3.4) for (let j = 2 - half.z; j < half.z - 1; j += 3.4) for (let k = 0; k < 4; k++) {
    const x = i + (rnd() - 0.5) * 3.6, z = j + (rnd() - 0.5) * 3.6, s = r(0.75 + rnd() * 0.5), turn = Math.round(rnd() * 359);
    if (![0, 1, 2, 3, 4, 5, 6, 7].every((q) => rock(x + 1.1 * Math.cos(q * 0.785), z + 1.1 * Math.sin(q * 0.785)))) continue;
    list.push({ id: 'pine', p: [r(x), WALL - 0.1, r(z)], turn, s: [s, s, s] });
    break;
  }
  return list;
}

/** Undergrowth along the rims of the rock, ivy down its faces and ferns at its foot. Nobody can hide in it and shots fly through. */
function growth(decor, floorAt) {
  const list = [], r = (v) => Math.round(v * 100) / 100, GREENS = ['#4c9a58', '#3f8452', '#66a84e', '#3c7a68', '#8a72c0'];
  let n = 11;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, green = (rare = 0) => GREENS[Math.floor(rnd() * (4 + rare))];
  for (const d of decor) if (d.k === 'bluff' && !d.bank && d.moss) {
    const nx = Math.sin(d.ry), nz = Math.cos(d.ry), turn = Math.round((d.ry * 180) / Math.PI), k = Math.max(1, Math.round(d.w / 2.6));
    for (let i = 0; i < k; i++) {
      const t = ((i + 0.3 + rnd() * 0.4) / k - 0.5) * d.w, x = d.p[0] + t * nz, z = d.p[2] - t * nx, s = r(0.8 + rnd() * 0.5);
      if (rnd() < 0.75) list.push({ id: 'canopy', p: [r(x - nx * 0.7), WALL - 0.2, r(z - nz * 0.7)], turn: Math.round(rnd() * 359), s: [s, s, s], c: green(1) });
      if (rnd() < 0.45 && d.w > 2) list.push({ id: 'ivy', p: [r(x), r(WALL - 3.4 * s), r(z)], turn, s: [s, s, 1], c: green() });
      const fx = x + nx * 0.45, fz = z + nz * 0.45, y = floorAt(fx, fz);
      if (rnd() < 0.55 && y > 0.6) list.push({ id: 'fern', p: [r(fx), r(y), r(fz)], turn: Math.round(rnd() * 359), c: green(1) });
    }
  }
  return list;
}

export function rift() {
  const { boxes, decor, floorAt, places } = terrain(PLAN), pair = (f) => [f((x, z) => [x, z]), f((x, z) => [-x, -z], true)];
  boxes.push(...arch(BRIDGE));
  places.push({ n: 'Cầu Giữa', r: [[-6.5, -6.5, 6.5, 6.5]], o: [band(-6, 6, -7, 7)], shape: [outline(band(-6, 6, -7, 7), PLAN.half)], y: LAND, t: SLAB.t });
  const objects = THINGS.flatMap(([id, x, z, turn = 0, s = 1, c, y]) => pair((at, far) => {
    const [a, b] = at(x, z), t = (turn + (far ? 180 : 0)) % 360, colour = far ? OTHER[c] ?? c : c;
    return { id: far ? SWAP[id] ?? id : id, p: [a, y ?? floorAt(a, b), b], ...(t ? { turn: t } : {}), ...(s !== 1 ? { s: [s, s, s] } : {}), ...(colour ? { c: colour } : {}) };
  }));
  objects.push(...COPSES.flat().flatMap(([x, z, s], i) => pair((at, far) => { const [a, b] = at(x, z); return { id: 'pine', p: [a, floorAt(a, b), b], turn: (i * 77 + (far ? 180 : 0)) % 360, s: [s, s, s] }; })));
  objects.push({ id: 'boulder', p: [0, BRIDGE.crown - 0.06, 0], s: [1.15, 1.6, 1.15] });
  boxes.push(...objects.flatMap((o) => solids([o]).map((b) => (b.max[1] - (b.quad ? HIGH : o.p[1]) > CLIMB ? { ...b, sky: 1 } : b))));
  for (const b of boxes) if (b.rock) b.sky = 1;

  // Lamps under the bridge, so that nobody hides in the dark, and a letter on the wall of each den
  const under = BRIDGE.top - 0.2, lamps = [[-1.9, under, -1.9], [1.9, under, 1.9]].map((p) => {
    decor.push({ k: 'tube', p, ry: 0, c: 0xc0acff, on: 1 });
    boxes.push({ min: [p[0] - 0.68, p[1] + 0.08, p[2] - 0.07], max: [p[0] + 0.68, p[1] + 0.14, p[2] + 0.07], k: '' });
    return { p: [p[0], p[1] - 0.1, p[2]], c: 0xc0acff, w: 110 };
  });
  const sites = [['A', -1, WYRM], ['B', 1, DRAKE]].map(([n, s, c]) => {
    const r = s > 0 ? [7, 18, 13, 24] : [-13, -24, -7, -18];
    decor.push({ k: 'bombsite', p: [DEN[0] * s, BED, DEN[1] * s], ry: 0, w: 6, d: 6, c });
    decor.push({ k: 'sign', p: [(DEN[0] - 5.4 * Q) * s, 2.1, (DEN[1] + 5.4 * Q) * s], ry: s > 0 ? 0.75 * Math.PI : -0.25 * Math.PI, t: n, s: 1.6, c: 0xd8cfe0, flat: 1 });
    return { n, r, y: BED };
  });
  const stand = (side, list) => list.map(([x, z]) => ({ x, y: floorAt(x, z), z, yaw: side + Math.PI })), flip = (list) => list.map(([x, z]) => [-x, -z]);
  // Six spots behind the ruins that nobody sees from outside the base; half of the team faces each open side.
  const west = [[-37, 35], [-33.5, 33], [-34, 35]], south = [[-32, 31], [-32, 33], [-32, 35]];
  const blue = [...stand(EAST, west), ...stand(NORTH, south)], red = [...stand(WEST, flip(west)), ...stand(SOUTH, flip(south))];
  const free = [[SOUTH, [[-37, -20], [-8, 25]]], [NORTH, [[-24.6, 2], [-10.5, 12.5]]], [EAST, [[-29, -36], [4, 34.4]]]];
  const back = { [SOUTH]: NORTH, [NORTH]: SOUTH, [EAST]: WEST };
  return {
    id: 'rift', name: 'Thung Lũng Rồng', desc: 'Hai nhà ở hai góc, ba đường đánh nhau. Sông lội qua được, chảy dưới cây cầu giữa map; hang Rồng và hang Baron là hai hố tròn sát mép nước, quanh miệng hố có vòng tàn tích để nấp bắn xuống.', size: 'Vừa',
    half: PLAN.half, boxes, decor, objects: [...objects, ...forest(), ...growth(decor, floorAt)], bushes: thickets(objects), lamps, places, sites, blocks: true, slopes: true, even: true,
    /** Enemies who walk into a base's hall are burnt by it (server/fountain.js). */
    fountains: HALL.flatMap((o) => [{ team: 'blue', r: o.slice(0, 4) }, { team: 'red', r: turned(o).slice(0, 4) }]),
    /** Where the three lanes are halfway between the bases; bots spread over them (server/bots.js). */
    lanes: [{ x: -34, y: LAND, z: -31 }, { x: 1.5, y: LAND, z: -2.5 }, { x: 34, y: LAND, z: 31 }],
    /** One sheet at the height of the water: all ground below it is wet, all ground above hides it. */
    water: { r: [-41, -41, 41, 41], y: 0.42 },
    spawns: { red, blue, none: [...red.slice(0, 3), ...blue.slice(0, 3), ...free.flatMap(([side, list]) => [...stand(side, list), ...stand(back[side], flip(list))])] },
    ground: 'soil', groundc: 0xc2b088, outside: 'grass', outsidec: 0x74b464,
    light: {
      sun: { dir: [0.42, 0.74, 0.36], color: 0xffe6cc, power: 4.2 },
      sky: { horizon: [0.44, 0.38, 0.62], mid: [0.23, 0.24, 0.46], top: [0.06, 0.07, 0.20], glow: [0.6, 0.5, 1], clouds: 0.5, stars: 1, ambient: 1.35 },
      fog: { color: 0x544c7c, near: 60, far: 300 }, exposure: 1.02, gain: 2.3, lamp: 1.1,
    },
    shot: { from: [15, 5.4, 11], to: [-4, 1.4, -2], fov: 66 },
    stage: { at: [-18.5, HIGH, 27.5], yaw: SOUTH },
  };
}
