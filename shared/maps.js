// The maps. Every solid is an axis-aligned box: the server collides with these, and Blender (art/) builds
// detailed models around the very same boxes, so what you see is what you hit.
//
// box fields: min, max, k (what it is made of or which model fills it; empty means a decor model covers it), plus options.
// decor: models nobody collides with. floors: ground covers. lamps: lights baked into the map.
// Everything is repeated by a half turn around the centre, so both teams get the same ground.

const PI = Math.PI;

function maker(half) {
  const boxes = [], decor = [], floors = [], lamps = [];
  // x, z: centre. y: bottom. w, h, d: size along x, y, z.
  const box = (x, y, z, w, h, d, k, o = {}) => { boxes.push({ min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2], k, ...o }); };
  /** A box and its copy on the other side. o2 overrides options of the copy. */
  const pair = (x, y, z, w, h, d, k, o = {}, o2 = {}) => { box(x, y, z, w, h, d, k, o); box(-x, y, -z, w, h, d, k, { ...o, turn: 1, ...o2 }); };
  const prop = (k, x, y, z, o = {}) => { decor.push({ k, p: [x, y, z], ry: 0, ...o }); };
  const props = (k, x, y, z, o = {}, o2 = {}) => { prop(k, x, y, z, o); prop(k, -x, y, -z, { ...o, ...o2, ry: (o2.ry ?? o.ry ?? 0) + PI }); };
  const floor = (x, z, w, d, k, o = {}) => { floors.push({ x, z, w, d, k, ...o }); };
  const floorsOf = (x, z, w, d, k, o = {}) => { floor(x, z, w, d, k, o); floor(-x, -z, w, d, k, o); };
  /** A light, and usually the fitting it hangs in. */
  const lamp = (x, y, z, c, w, k, o = {}) => { lamps.push({ p: [x, y, z], c, w }, { p: [-x, y, -z], c, w }); if (k) props(k, x, y, z, { c, on: 1, ...o }); };

  /** A wall along x (at z) or along z (at x) with holes [from, to, bottom, top] measured along the wall. */
  const run = (put, axis, at, from, to, h, k, holes = [], o = {}, t = 0.3, y = 0) => {
    const piece = (a, b, y0, y1) => {
      if (b - a < 0.01 || y1 - y0 < 0.01) return;
      if (axis === 'x') put((a + b) / 2, y + y0, at, b - a, y1 - y0, t, k, o); else put(at, y + y0, (a + b) / 2, t, y1 - y0, b - a, k, o);
    };
    let c = from;
    for (const [a, b, y0, y1] of [...holes].sort((p, q) => p[0] - q[0])) {
      piece(c, a, 0, h); piece(a, b, 0, y0); piece(a, b, Math.min(y1, h), h);
      if (o.trim !== 0) {
        const f = { w: b - a, h: Math.min(y1, h) - y0, t, c: o.tc, door: y0 < 0.1 ? 1 : 0, glass: o.glass };
        const place = put === pair ? props : prop;
        if (axis === 'x') place('frame', (a + b) / 2, y + y0, at, f); else place('frame', at, y + y0, (a + b) / 2, { ...f, ry: PI / 2 });
      }
      c = b;
    }
    piece(c, to, 0, h);
  };
  const walls = (axis, at, from, to, h, k, holes, o, t, y) => run(pair, axis, at, from, to, h, k, holes, o, t, y);
  /**
   * Four walls and a roof. holes: n (-z side), s (+z), w (-x), e (+x), each measured from the middle of that wall.
   * one: the room sits at the centre of the map and is its own mirror image, so holes must be symmetric.
   */
  const room = (x, z, w, d, h, k, holes, { roof = 'roof', t = 0.3, one = false, y = 0, lip = 0.25, ...o } = {}) => {
    const put = one ? box : pair, sh = (list = [], c) => list.map(([a, b, ...r]) => [a + c, b + c, ...r]);
    run(put, 'x', z - d / 2 + t / 2, x - w / 2, x + w / 2, h, k, sh(holes.n, x), o, t, y);
    run(put, 'x', z + d / 2 - t / 2, x - w / 2, x + w / 2, h, k, sh(holes.s, x), o, t, y);
    run(put, 'z', x - w / 2 + t / 2, z - d / 2 + t, z + d / 2 - t, h, k, sh(holes.w, z), o, t, y);
    run(put, 'z', x + w / 2 - t / 2, z - d / 2 + t, z + d / 2 - t, h, k, sh(holes.e, z), o, t, y);
    if (roof) put(x, y + h, z, w + lip * 2, 0.25, d + lip * 2, roof, o.rc ? { c: o.rc } : {});
  };
  const DOOR = (at = 0, w = 1.8, h = 2.4) => [at - w / 2, at + w / 2, 0, h];
  const WIN = (at = 0, w = 1.8, lo = 1.05, hi = 2.1) => [at - w / 2, at + w / 2, lo, hi];

  /** Steps climbing toward dir along the axis, the last one ending at x (or z), next to a platform of height top. */
  const steps = (axis, x, z, dir, top, width, k, o = {}, put = pair) => {
    const n = Math.round(top / 0.32), tread = 0.46;
    for (let i = 0; i < n - 1; i++) {
      const s = -(n - 1 - i - 0.5) * tread * dir, hgt = (i + 1) * (top / n);
      if (axis === 'x') put(x + s, 0, z, tread, hgt, width, k, o); else put(x, 0, z + s, width, hgt, tread, k, o);
    }
  };
  const edge = (h, k, o = {}) => {
    pair(0, 0, half.z + 0.5, half.x * 2 + 2, h, 1, k, { edge: 1, ...o });
    pair(half.x + 0.5, 0, 0, 1, h, half.z * 2, k, { edge: 1, ...o });
  };
  const spawns = (x, zs, extra = []) => {
    // yaw 0 looks toward -z; yaw increases counter-clockwise seen from above.
    const red = zs.map((z) => ({ x: -x, y: 0, z, yaw: -PI / 2 })), blue = red.map((s) => ({ x: -s.x, y: 0, z: -s.z, yaw: PI / 2 }));
    return { red, blue, none: [...red, ...blue, ...extra.flatMap(([a, b, yaw]) => [{ x: a, y: 0, z: b, yaw }, { x: -a, y: 0, z: -b, yaw: yaw + PI }])] };
  };
  return { half, boxes, decor, floors, lamps, box, pair, prop, props, floor, floorsOf, lamp, walls, room, DOOR, WIN, steps, edge, spawns };
}
/** Keeps the data, drops the building tools. */
const finish = ({ half, boxes, decor, floors, lamps }, o) => ({ half, boxes, decor, floors, lamps, ...o });

/* ---------- Kho 17: a freight yard at the end of the day ---------- */

function depot() {
  const m = maker({ x: 54, z: 38 }), { box, pair, prop, props, floor, floorsOf, lamp, walls, room, DOOR, WIN, steps, edge } = m;
  const RED = 0xa8402c, BLUE = 0x2f6d92, GREEN = 0x4f7a55, YELLOW = 0xc98f2b, WHITE = 0xb9bdb8, ORANGE = 0xc05f28, warm = 0xffd9a0;
  const cont = (x, y, z, long, c, t, c2 = c, t2 = t, across = 0) => { const L = long ? 12.2 : 6.06; pair(x, y, z, across ? 2.44 : L, 2.6, across ? L : 2.44, 'cont', { c, t }, { c: c2, t: t2 }); };
  const hollow = (x, z, c, c2 = c) => {
    for (const s of [-1, 1]) pair(x, 0, z + s * 1.17, 6.06, 2.6, 0.1, '');
    pair(x, 2.48, z, 6.06, 0.12, 2.24, '');
    pair(x, 0, z, 6.06, 0.14, 2.24, '');
    props('opencont', x, 0, z, { c }, { c: c2 });
  };
  edge(5, 'conc');

  // The warehouse: two offices in opposite corners with a gallery on top, racks forming aisles
  room(0, 0, 30, 21, 6, 'brick', {
    s: [WIN(-11.5, 3, 1.15, 2.6), [-7, -3.4, 0, 3.6], WIN(2, 3, 3.6, 5), [6, 9.6, 0, 3.6], WIN(12.4, 1.8, 3.9, 5.1)],
    n: [WIN(11.5, 3, 1.15, 2.6), [3.4, 7, 0, 3.6], WIN(-2, 3, 3.6, 5), [-9.6, -6, 0, 3.6], WIN(-12.4, 1.8, 3.9, 5.1)],
    w: [[-3.6, 0, 0, 3.6], WIN(5.4, 2.4, 1.15, 2.6)], e: [[0, 3.6, 0, 3.6], WIN(-5.4, 2.4, 1.15, 2.6)],
  }, { one: true, roof: '', t: 0.4 });
  box(0, 6, 0, 11, 0.3, 21.8, 'roof'); pair(11.3, 6, 0, 8.2, 0.3, 21.8, 'roof'); pair(6.35, 6, 0, 1.7, 0.12, 21.8, 'skylight');
  floor(0, 0, 29.4, 20.4, 'slab');
  walls('x', 4.4, -14.6, -7.4, 2.8, 'plaster', [DOOR(-9.2), WIN(-12.4, 1.8)], { c: 0xb9c2b4 }, 0.2);
  walls('z', -7.3, 4.3, 10.1, 2.8, 'plaster', [WIN(6, 1.8), DOOR(8.8, 1.5)], { c: 0xb9c2b4 }, 0.2);
  pair(-10.95, 2.8, 7.2, 7.5, 0.18, 6, 'plank'); pair(-7.24, 2.98, 7.2, 0.06, 0.95, 6, 'rail'); pair(-13, 2.98, 4.24, 3.3, 0.95, 0.06, 'rail');
  steps('z', -10, 4.3, 1, 2.98, 1.7, 'stair');
  pair(-12.8, 0, 8.6, 1.6, 0.78, 1, 'desk');
  pair(-3.4, 0, -3.2, 6, 2.7, 1.1, 'rack'); pair(-2.4, 0, 6.4, 5, 2.7, 1.1, 'rack');
  box(0, 0, 0, 2.8, 1.3, 2.4, 'crates', { n: 4 });
  pair(-6.6, 0, 1.4, 1.3, 1.15, 1.3, 'crate'); pair(-13, 0, -7.6, 1.3, 1, 1.3, 'barrels');
  lamp(-3.2, 5, -7, warm, 170, 'hanglamp', { drop: 1 }); lamp(-3.2, 5, 1.6, warm, 170, 'hanglamp', { drop: 1 }); lamp(-10.8, 2.5, 7.4, warm, 45, 'tube'); lamp(-11, 5, -2, warm, 120, 'hanglamp', { drop: 1 });

  // Container maze
  cont(-37, 0, 13.4, 1, BLUE, 'HẢI VÂN', RED, 'SAO BIỂN'); cont(-26.2, 0, 13.4, 0, YELLOW, 'ĐÈO GIÓ', GREEN, 'MEKO');
  cont(-26.2, 2.6, 13.4, 0, GREEN, 'MEKO', ORANGE, 'SAO BIỂN');
  cont(-20.2, 0, 18.6, 0, RED, 'SAO BIỂN', BLUE, 'HẢI VÂN', 1);
  hollow(-29.4, 19.4, WHITE, YELLOW);
  cont(-38.6, 0, 19.4, 0, ORANGE, 'SAO BIỂN', GREEN, 'MEKO'); cont(-38.6, 2.6, 19.4, 0, WHITE, 'ĐÈO GIÓ', BLUE, 'HẢI VÂN');
  cont(-44.6, 0, 22.4, 0, GREEN, 'MEKO', RED, 'SAO BIỂN', 1);
  cont(-32.4, 0, 26.2, 1, RED, 'SAO BIỂN', BLUE, 'HẢI VÂN'); cont(-20.4, 0, 27.6, 0, BLUE, 'HẢI VÂN', ORANGE, 'SAO BIỂN');
  cont(-37.6, 0, 33.2, 0, YELLOW, 'ĐÈO GIÓ', WHITE, 'MEKO'); cont(-25.4, 0, 34, 0, GREEN, 'MEKO', YELLOW, 'ĐÈO GIÓ');
  // Crates to climb onto the containers
  pair(-20.2, 0, 22.2, 1.1, 1.8, 1.1, 'crates', { n: 2 }); pair(-20.2, 0, 23.4, 1.1, 0.9, 1.1, 'crate');
  pair(-44.6, 0, 16.4, 1.3, 1, 1.3, 'barrels'); pair(-30.6, 0, 30.4, 1.4, 1.4, 1.4, 'crate'); pair(-34.2, 0, 22.7, 1.1, 1, 1.1, 'tyres');

  // Pump house, two rooms and a yard behind
  room(-35, -0.6, 13, 9, 3.2, 'brick', { n: [DOOR(-4), WIN(3, 2.4)], s: [WIN(-3.4, 2.2), DOOR(3.6)], w: [DOOR(-2.4)], e: [WIN(1.4, 2), DOOR(-2.6)] }, { roof: 'conc' });
  floorsOf(-35, -0.6, 12.4, 8.4, 'slab');
  walls('z', -34.4, -4.8, 3.6, 3.2, 'brick', [DOOR(1.6)], {}, 0.3);
  pair(-38.6, 0, -0.2, 2.6, 1.7, 1.4, 'machine', { c: 0x3f7a72 }); pair(-30.4, 0, 2.6, 1.6, 1.05, 0.9, 'crate');
  lamp(-37.6, 2.9, -2.6, warm, 60, 'tube'); lamp(-31.6, 2.9, 0, warm, 60, 'tube');
  pair(-22.6, 0, 5.4, 0.3, 2.6, 5.4, 'conc'); pair(-20.6, 0, 8, 4.2, 2.6, 0.3, 'conc');
  pair(-24.6, 0, -4.2, 0.6, 1.1, 3.2, 'barrier'); pair(-19, 0, 0.4, 0.6, 1.1, 3.2, 'barrier');

  // Loading dock under a canopy, truck, tool shed
  pair(-34, 0, -17, 13, 1.28, 6, 'dock'); steps('x', -27.5, -18.4, -1, 1.28, 2.2, 'slab', {}); steps('z', -38.6, -14, -1, 1.28, 2.4, 'slab', {});
  for (const x of [-39.8, -34, -28.2]) pair(x, 1.28, -14.6, 0.35, 3.3, 0.35, 'column');
  pair(-34, 4.58, -17, 13.6, 0.18, 6.6, 'roof');
  pair(-35.4, 1.28, -17.8, 1.4, 1.2, 1.4, 'crate'); pair(-31.2, 1.28, -18.8, 2.6, 1.1, 1.2, 'crates', { n: 2 });
  lamp(-37, 4.4, -17, warm, 90, 'tube'); lamp(-31, 4.4, -17, warm, 90, 'tube');
  pair(-22.6, 0, -23.8, 2.5, 2.7, 2.1, ''); pair(-22.6, 0, -19.3, 2.5, 3.3, 6.4, ''); props('truck', -22.6, 0, -20.5, { c: BLUE }, { c: RED });
  room(-39.6, -30.4, 9, 7.6, 3, 'sheet', { s: [DOOR(-2.4), WIN(2, 2)], e: [DOOR(0.6)], n: [WIN(0, 2)] }, { roof: 'roof', c: 0x7d8f86, t: 0.2 });
  floorsOf(-39.6, -30.4, 8.6, 7.2, 'slab'); pair(-42.8, 0, -31.6, 1.1, 1.9, 2.6, 'rack'); pair(-38.6, 0, -32.8, 1.8, 0.85, 0.8, 'desk'); lamp(-39.6, 2.7, -30.4, warm, 60, 'tube');
  hollow(-28.6, -29, ORANGE, BLUE); cont(-28.6, 2.6, -29, 0, YELLOW, 'ĐÈO GIÓ', RED, 'HẢI VÂN'); pair(-32.4, 0, -25.4, 1.4, 1.4, 1.4, 'crate');
  pair(-20.2, 0, -34.2, 2.2, 1.2, 1.3, 'spool'); pair(-24.4, 0, -34.4, 1.1, 1, 1.1, 'tyres'); pair(-46.6, 0, -20.6, 0.6, 1.1, 3.2, 'barrier'); pair(-47, 0, 5.6, 0.6, 1.1, 3.2, 'barrier');

  // Workshop against the long wall, and the lane between it and the warehouse
  room(-4, 31, 15, 8, 3.4, 'brick', { n: [DOOR(-5), WIN(0, 3), DOOR(5)], w: [DOOR(1.4)], e: [DOOR(-1)] }, { roof: 'conc' });
  floorsOf(-4, 31, 14.4, 7.4, 'slab'); walls('z', -4.6, 27.3, 31.8, 3.4, 'brick', [], {}, 0.3);
  pair(-9, 0, 33.4, 3, 0.95, 1, 'desk'); pair(0.6, 0, 33.2, 1.3, 1, 1.3, 'barrels'); pair(-7, 0, 29.6, 1.2, 1.2, 1.2, 'crate'); lamp(-8.6, 3.1, 31, warm, 70, 'tube'); lamp(-0.6, 3.1, 31, warm, 70, 'tube');
  cont(-9.4, 0, 18, 0, ORANGE, 'SAO BIỂN', WHITE, 'MEKO'); cont(9.6, 0, 22.4, 1, BLUE, 'HẢI VÂN', RED, 'SAO BIỂN'); cont(14.6, 0, 16.2, 0, GREEN, 'MEKO', YELLOW, 'ĐÈO GIÓ', 1);
  pair(1, 0, 15.6, 3.2, 1.1, 0.6, 'barrier'); pair(-13.6, 0, 23.4, 3.2, 1.1, 0.6, 'barrier'); pair(8, 0, 26, 1.4, 1.4, 1.4, 'crate'); pair(9.3, 0, 26, 1.2, 0.8, 1.2, 'crate');
  pair(6.6, 0, 31.4, 0.3, 2.6, 6.8, 'conc'); pair(16.4, 0, 31.6, 2.6, 1.2, 1.4, 'crates', { n: 2 }); pair(2.2, 0, 22.6, 1.1, 1, 1.1, 'tyres');

  // Looks only
  for (const x of [-42, -14, 14, 42]) props('mast', x, 5, 38.5, { reach: 1 });
  for (const x of [-11, 0, 11]) props('vent', x, 6.3, x ? 4 : -6);
  for (const x of [-8, 11]) props('walllamp', x, 4, 10.72);
  props('sign', 1.4, 4.9, 10.74, { t: 'KHO 17', s: 1, c: 0xefe9da }); props('sign', -35, 2.75, 3.98, { t: 'TRẠM BƠM', s: 0.4, c: 0xefe9da }); props('sign', -4, 3, 26.94, { t: 'XƯỞNG SỬA CHỮA', s: 0.42, ry: PI, c: 0xefe9da }, { ry: PI });
  props('sign', -44, 2.7, 37.97, { t: 'BÃI A', s: 1.7, ry: PI, c: 0xefe9da, flat: 1 }, { t: 'BÃI B', ry: PI });
  for (const z of [-32, -16, 0, 16, 32]) props('buttress', 53.9, 0, z);
  for (const x of [-46, -31, -16, -1, 14, 29, 44]) props('buttress', x, 0, 37.9, { ry: PI / 2 });
  props('pipe', -14.6, 0, 10.7, { h: 6 }); props('pipe', 14.6, 0, 10.7, { h: 6 }); props('panel', 12.6, 1, 10.75);
  props('paint', -48.6, 0, 0, { w: 0.14, d: 66, c: 0xd8d6cc }); for (let i = 0; i < 6; i++) props('paint', 24 + i * 3, 0, -33.4, { w: 0.12, d: 5, c: 0xd8d6cc });
  for (let i = 0; i < 5; i++) props('paint', 6.4 + i * 0.75, 0, 12.4, { w: 0.4, d: 2.2, c: 0xd3a02b });
  for (const [x, z] of [[-17, 12.6], [-28, -10.4], [-15.8, -13], [-49, 24], [4.4, 24.8]]) props('cone', x, 0, z);
  for (const [x, z, r] of [[-17.6, 32.4, 0.3], [-46.6, 9.6, 1.1], [3, -14, 0.2]]) props('pallet', x, 0, z, { ry: r });
  for (const [x, z] of [[-20, 11], [-42, 9.4], [-30, -24], [5, 13], [-48, -12]]) props('puddle', x, 0, z, { r: 1.2 + (Math.abs(x) % 3) * 0.4 });
  props('truss', -9, 6, 0, { w: 20 }); props('truss', -3, 6, 0, { w: 20 });
  prop('yardcrane', -40, 0, -80, { ry: 0.2 }); prop('yardcrane', 32, 0, -88, { ry: -0.15 }); prop('yardcrane', 92, 0, 26, { ry: 1.5 }); prop('yardcrane', -96, 0, 34, { ry: 1.7 });
  prop('stacks', 0, 0, 0, { rx: 74, rz: 58, n: 46 });

  return finish(m, {
    id: 'depot', name: 'Kho 17', desc: 'Bãi container lúc chiều tà. Mê cung thùng hàng hai bên, nhà kho có gác lửng ở giữa.', size: 'Rộng',
    ground: 'asphalt', outside: 'ground',
    spawns: m.spawns(51, [-32, -24, -13.6, 2, 13, 30], [[-16.4, 35.4, 0], [15, 35.6, 0], [0, 24.6, 0]]),
    light: {
      sun: { dir: [-0.62, 0.46, 0.44], color: 0xffd2a0, power: 4.2 },
      sky: { horizon: [0.92, 0.70, 0.48], mid: [0.42, 0.50, 0.62], top: [0.16, 0.27, 0.46], glow: [1.0, 0.66, 0.34], clouds: 0.8, stars: 0, ambient: 0.9 },
      fog: { color: 0xd3b795, near: 60, far: 300 }, exposure: 0.94, gain: 1.9, lamp: 2.2,
    },
    shot: { from: [-19, 8.5, 34], to: [6, 0.5, -4], fov: 60 },
    stage: { at: [-45.5, 0, -7], yaw: PI * 1.75 },
  });
}

/* ---------- Phố Chợ: market streets between tube houses ---------- */

function market() {
  const m = maker({ x: 52, z: 38 }), { box, pair, prop, props, floor, floorsOf, lamp, walls, room, DOOR, WIN, steps, edge } = m;
  const OCHRE = 0xe0b050, CREAM = 0xe8dcc0, TEAL = 0x7fb0a8, ROSE = 0xd89a86, SKY = 0x9fbfd0, MINT = 0xb4cba0, warm = 0xffd9a0;
  edge(8, 'plaster', { c: 0xd9c9a0 });
  const house = (x, z, w, d, h, c, t, c2 = c, face = 0) => pair(x, 0, z, w, h, d, 'house', { c, t, face }, { c: c2 });
  /** Ground floor you can enter, with storeys above that you cannot. */
  const shop = (x, z, w, d, holes, c, up, t, c2, t2, fl = 'check') => {
    room(x, z, w, d, 3.2, 'plaster', holes, { roof: 'ceiling', c, t: 0.3, lip: 0 });
    pair(x, 3.45, z, w, up, d, 'upper', { c, t, face: z > 0 ? 0 : 1 }, { c: c2, t: t2 });
    floorsOf(x, z, w - 0.5, d - 0.5, fl);
    lamp(x - w / 4, 2.95, z, warm, 65, 'tube'); lamp(x + w / 4, 2.95, z, warm, 65, 'tube');
  };

  // South side of the main street, west to east: tailor row, noodle house, alley, arcade, alley, bookshop row
  house(-42, 13.4, 5, 11, 9.2, TEAL, 'TẠP HOÁ', ROSE); house(-37, 13.4, 5, 11, 11, CREAM, 'MAY ĐO', OCHRE);
  shop(-27, 13.4, 12, 11, { n: [DOOR(-3.4, 2.2), WIN(1.8, 3.4, 0.95, 2.3)], s: [DOOR(3.8), WIN(-2, 2)], w: [DOOR(2.4)], e: [DOOR(-1.6), WIN(2.6, 1.6)] }, OCHRE, 5, 'PHỞ GÁNH', SKY, 'BÚN CHẢ');
  walls('x', 14.4, -32.7, -25.4, 3.2, 'plaster', [DOOR(-31.2, 1.5)], { c: 0xcdb98a }, 0.2);
  pair(-28.4, 0, 16.4, 3.4, 1.05, 0.9, 'counter'); pair(-24, 0, 11, 1.1, 0.76, 1.1, 'table'); pair(-29, 0, 10.6, 1.1, 0.76, 1.1, 'table'); pair(-23.2, 0, 16.6, 1.2, 1.6, 0.8, 'fridge');
  shop(-9.4, 14.2, 14, 9.4, { n: [DOOR(-4.2, 2.4), WIN(0.4, 3, 0.95, 2.3), DOOR(4.6, 2.2)], s: [DOOR(0, 2)], w: [DOOR(-2.4)], e: [WIN(-1.4, 2), DOOR(2.6)] }, ROSE, 4.6, 'TIỆM VẢI', MINT, 'HIỆU THUỐC');
  walls('z', -9.6, 9.8, 14.6, 3.2, 'plaster', [DOOR(13.2, 1.5)], { c: 0xc9a08e }, 0.2);
  pair(-13.2, 0, 16.8, 3, 1.05, 0.9, 'counter'); pair(-5.6, 0, 15.2, 0.9, 1.9, 3, 'shelf'); pair(-12.2, 0, 11.6, 1.3, 0.9, 1.3, 'baskets');
  // Arcade under the opera house
  for (const x of [4.4, 8.4, 12.4, 16.4]) pair(x, 0, 9.8, 0.6, 3.4, 0.6, 'pillar', { c: CREAM });
  pair(10.4, 3.4, 13.6, 13, 0.3, 8.4, 'ceiling', { c: 0xcfc6b2 }); pair(10.4, 3.7, 13.6, 12.6, 5.6, 8, 'upper', { c: CREAM, t: 'RẠP SAO MAI', big: 1 }, { c: OCHRE });
  pair(10.4, 0, 15.8, 13, 3.4, 4, 'shopfront', { c: CREAM });
  house(23, 13.4, 5, 11, 8.6, SKY, 'CÀ PHÊ', MINT); house(28, 13.4, 5, 11, 10.4, OCHRE, 'HIỆU SÁCH', TEAL);
  house(38.4, 14.4, 6, 9, 9, MINT, 'SỬA XE', SKY);

  // Square with an old banyan
  box(0, 0, 0, 5, 0.62, 5, 'planter'); box(0, 0.62, 0, 1.5, 4.4, 1.5, ''); prop('banyan', 0, 0.6, 0);
  pair(-9.5, 0, 3.4, 2.8, 0.95, 1.5, 'stall', { c: 0xb8432f, f: 0 }, { c: 0x2f7f8c }); pair(-15.6, 0, -3.4, 2.8, 0.95, 1.5, 'stall', { c: 0x3f8a57, f: 1 }, { c: 0xd9972e });
  pair(-24, 0, 3.6, 2.8, 0.95, 1.5, 'stall', { c: 0xd9972e, f: 2 }, { c: 0xb8432f }); pair(-32.6, 0, 1.4, 2.8, 0.95, 1.5, 'stall', { c: 0x6a4f9a, f: 1 }, { c: 0x3f8a57 });
  pair(-5.4, 0, -6, 1.9, 1.05, 0.8, 'bikes', { c: 0xb8432f }, { c: 0x2f6d92 }); pair(-22.6, 0, -5.6, 4.6, 2, 1.9, 'van', { c: 0xdcdcd2 }, { c: 0x4f7a55 });
  pair(-38.4, 0, 4, 1.2, 1.15, 1.2, 'baskets'); pair(-28.4, 0, -2, 0.6, 1.1, 2.6, 'barrier'); pair(-40.6, 0, -4.6, 1.4, 1.4, 1.4, 'crate'); pair(-18.4, 0, 11, 1.3, 1.1, 1.3, 'crate'); pair(-19, 0, 17, 1.9, 1.05, 0.8, 'bikes', { c: 0x3f8a57 });

  // Back lanes: courtyard homes, terrace, brickyard, shrine
  pair(-34.6, 0, 27.4, 9, 3.2, 6, 'terrace', { c: 0xd8b878 }); steps('x', -30.1, 28.8, -1, 3.2, 2.2, 'slab');
  pair(-34.6, 3.2, 24.5, 9, 1, 0.25, 'plaster', { c: 0xd8b878 }); pair(-39, 3.2, 27.4, 0.25, 1, 6, 'plaster', { c: 0xd8b878 });
  room(-20.6, 29.2, 8, 7, 2.9, 'plaster', { n: [DOOR(-1.8), WIN(2, 1.6)], w: [DOOR(1.6)], e: [DOOR(-1.6)], s: [WIN(0, 1.6)] }, { c: 0xc7d2b0, roof: 'tileroof', lip: 0.35 });
  floorsOf(-20.6, 29.2, 7.4, 6.4, 'check'); pair(-21.4, 0, 31.2, 2, 0.6, 1.2, 'bed'); lamp(-20.6, 2.6, 29.2, warm, 50, 'tube');
  pair(-12.8, 0, 24.2, 0.3, 2.4, 4.4, 'ruin'); pair(-10.6, 0, 26.3, 4.1, 2.4, 0.3, 'ruin'); pair(-12.8, 0, 33.6, 0.3, 2.4, 5, 'ruin');
  pair(-7, 0, 30, 2.4, 1.2, 1.2, 'bricks'); pair(-4.6, 0, 23.4, 2.4, 1.2, 1.2, 'bricks'); pair(1.6, 0, 27.4, 2.4, 2.5, 2.4, 'kiosk', { c: 0x2f7f8c, t: 'NƯỚC MÍA' });
  room(12, 28.8, 9, 7.6, 3, 'plaster', { n: [DOOR(2.4, 2), WIN(-2, 2)], w: [DOOR(-1.4)], e: [DOOR(1.8), WIN(-1.6, 1.6)] }, { c: 0xd8a27c, roof: 'tileroof', lip: 0.35 });
  floorsOf(12, 28.8, 8.4, 7, 'plank'); walls('x', 29.6, 9.6, 14.2, 3, 'plaster', [DOOR(11, 1.4)], { c: 0xc58e69 }, 0.2); pair(14.8, 0, 31, 0.9, 1.9, 2.2, 'shelf'); lamp(12, 2.7, 27, warm, 50, 'tube');
  pair(21.4, 0, 25.4, 0.3, 2.6, 6, 'plaster', { c: 0xd9c9a0 }); pair(24, 0, 28.6, 5.4, 2.6, 0.3, 'plaster', { c: 0xd9c9a0 }); pair(24.4, 0, 24.4, 1.5, 1.7, 1.5, 'watertank'); pair(20.4, 0, 33.8, 1.9, 1.05, 0.8, 'bikes', { c: 0xd9972e });
  pair(33.4, 0, 25.6, 2.4, 1.2, 1.2, 'bricks'); pair(37.4, 0, 31, 6, 3, 5, 'terrace', { c: 0xb9cdb0 }); steps('z', 38.6, 28.5, 1, 3, 2, 'slab'); pair(29.4, 0, 33.4, 1.4, 1.4, 1.4, 'crate');
  pair(-45, 0, 24, 0.6, 1.1, 3, 'barrier'); pair(-45, 0, -14, 0.6, 1.1, 3, 'barrier'); pair(-44.6, 0, 32.4, 1.2, 1.15, 1.2, 'baskets'); pair(46, 0, 6, 2.4, 1.2, 1.2, 'bricks'); pair(33.4, 0, 9.6, 0.3, 2.4, 3.4, 'plaster', { c: 0xd9c9a0 });

  // Looks only
  for (const [x, z] of [[-19.6, 7.2], [2.4, 7.2], [20, 7.2], [-39.6, 7.2]]) props('pole', x, 0, z);
  props('wires', 0, 0, 0, { pts: [[-39.6, 7.2], [-19.6, 7.2], [2.4, 7.2], [20, 7.2], [39.6, -7.2]] });
  for (const [x, z, w, c] of [[-27, 7.9, 9, 0xb8432f], [-9.4, 9.5, 11, 0x2f7f8c], [10.4, 9.3, 10, 0xd9972e]]) props('awning', x, 3, z, { w, c });
  props('lanterns', -13, 6.2, 0, { len: 17 }); props('lanterns', 13.6, 6.6, 0, { len: 17 }); props('lanterns', -30, 6.8, 0, { len: 17 });
  props('laundry', -18, 5.4, 13.4, { len: 3.6 }); props('laundry', 18.4, 5.8, 13, { len: 3.4 }); props('laundry', -26.4, 3, 24, { len: 3.4, ry: PI / 2 });
  for (const [x, z, v] of [[-34.2, 8.6, 0], [21, 7.4, 1], [-1.8, 8.8, 2], [26, 7.4, 0], [-16.4, 20.4, 1], [31, 20, 2], [-51, 12, 1], [-51, -24, 0], [6.8, 24.6, 2], [-25.4, 26.2, 1]]) props('potplant', x, 0, z, { v });
  for (const [x, z] of [[-29, 6.4], [-23.4, 6.2], [-25, 5]]) props('stools', x, 0, z);
  for (const x of [-39, -23.4, -7.8, 7.8, 23.4, 39]) props('facade', x, 0, 38, { w: 15.6, ry: PI, v: Math.round((x + 39) / 15.6) });
  for (const z of [-30.4, -15.2, 0, 15.2, 30.4]) props('facade', 52, 0, z, { w: 15.2, ry: -PI / 2, v: Math.round((z + 30.4) / 15.2) + 6 });
  props('manhole', -13, 0, 0.4); props('manhole', 30, 0, 1); props('kerb', -33.4, 0, 7.6, { w: 22 }); props('kerb', -9.4, 0, 8.8, { w: 14 }); props('kerb', 25.5, 0, 7.6, { w: 10 });
  prop('rooftops', 0, 0, 0, { rx: 72, rz: 58, n: 60 });

  return finish(m, {
    id: 'market', name: 'Phố Chợ', desc: 'Phố nhà ống giữa trưa. Quán xá thông nhau, ngõ sau nhiều khúc ngoặt, hợp đánh gần và đột kích.', size: 'Vừa',
    ground: 'paver', outside: 'slab',
    spawns: m.spawns(49, [-32, -21, -9.4, 4, 17, 29], [[-26.6, 21.6, 0], [6, 21, 0], [31.4, 22, 0]]),
    light: {
      sun: { dir: [0.42, 0.74, 0.52], color: 0xfff0d8, power: 4.6 },
      sky: { horizon: [0.74, 0.82, 0.88], mid: [0.34, 0.55, 0.80], top: [0.12, 0.30, 0.62], glow: [1.0, 0.88, 0.68], clouds: 0.95, stars: 0, ambient: 0.95 },
      fog: { color: 0xc8d6dc, near: 65, far: 320 }, exposure: 0.86, gain: 1.9, lamp: 3.6,
    },
    shot: { from: [-33, 5.6, -7], to: [4, 1.6, 4], fov: 60 },
    stage: { at: [19.5, 0, 0.5], yaw: PI / 2 },
  });
}

/* ---------- Lò Thép: a steel mill at night ---------- */

function mill() {
  const m = maker({ x: 52, z: 37 }), { box, pair, prop, props, floor, floorsOf, lamp, walls, room, DOOR, WIN, steps, edge } = m;
  const S = { c: 0x5d6d78 }, warm = 0xffc27a, cold = 0xcfe0ff, hot = 0xff7a28;
  edge(5.5, 'conc');

  // The hall
  room(0, 0, 62, 30, 9.4, 'sheet', {
    s: [WIN(-27, 3.6, 5.2, 7.8), [-23, -18, 0, 4], WIN(-11, 4, 1.2, 2.6), WIN(0, 20, 5.6, 7.8), [6.4, 9.4, 0, 3], WIN(15, 4, 1.2, 2.6), [21, 26, 0, 4]],
    n: [WIN(27, 3.6, 5.2, 7.8), [18, 23, 0, 4], WIN(11, 4, 1.2, 2.6), WIN(0, 20, 5.6, 7.8), [-9.4, -6.4, 0, 3], WIN(-15, 4, 1.2, 2.6), [-26, -21, 0, 4]],
    w: [[-3.4, 4.2, 0, 5], [-11, -8, 0, 3]], e: [[-4.2, 3.4, 0, 5], [8, 11, 0, 3]],
  }, { one: true, roof: '', ...S });
  pair(0, 9.4, 9.4, 63, 0.25, 12, 'roof'); box(0, 9.4, 0, 63, 0.12, 6.8, 'skylight');
  floor(0, 0, 61.4, 29.4, 'slab', { dark: 1 });

  // Furnace, casting lines, machines
  box(0, 0, 0, 5.4, 6.4, 5.4, 'furnace');
  pair(-8.6, 0, 0, 6.4, 1.05, 1.9, 'roller', { hot: 1 }); pair(-16.6, 0, 0, 5.6, 1.05, 1.9, 'roller');
  pair(-26.6, 0, -4.4, 1.7, 1.7, 1.7, 'coil'); pair(-24.6, 0, -4.4, 1.7, 1.7, 1.7, 'coil'); pair(-25.6, 0, 5.4, 1.7, 1.7, 1.7, 'coil');
  pair(-11, 0, 6.2, 4, 2.6, 1.7, 'machine', { c: 0x3f7a72 }); pair(-20, 0, -5.4, 1.7, 2.6, 4, 'machine', { c: 0xb0702a }); pair(-4.4, 0, -7, 1.3, 1, 1.3, 'barrels', { c: 0x3b5f8a }); pair(-4.6, 0, 6.6, 1.4, 1.4, 1.4, 'crate');
  for (const x of [-22, -11, 11, 22]) pair(x, 0, 9.4, 0.5, 9.4, 0.5, 'column');
  // Control rooms under the walkways
  room(-26.7, 11.7, 8, 6, 2.88, 'panel', { n: [DOOR(-2.6, 1.6), WIN(1.4, 3)], e: [DOOR(-1, 1.6)] }, { roof: '', t: 0.2, c: 0x8f9a98 });
  pair(-27.4, 0, 13, 3, 1, 0.8, 'console'); lamp(-26.7, 2.7, 11.6, warm, 45, 'tube');
  room(10, 12.2, 11, 5, 2.88, 'panel', { n: [DOOR(-3.4, 1.6), WIN(1.6, 3)], w: [DOOR(-0.4, 1.6)], e: [DOOR(0.4, 1.6)] }, { roof: '', t: 0.2, c: 0x8f9a98 });
  pair(12.6, 0, 13.6, 3, 1.9, 0.9, 'locker'); lamp(10, 2.7, 12, warm, 45, 'tube');
  // Walkways: along both long walls and across the line
  pair(0, 2.88, 12.2, 61.2, 0.14, 5, 'catwalk'); pair(-11.6, 2.88, 0, 2.2, 0.14, 19.4, 'catwalk');
  for (const [a, b] of [[-30.4, -16.5], [-14.5, -12.7], [-10.5, 10.5], [12.7, 16.5], [18.5, 30.4]]) pair((a + b) / 2, 3.02, 9.73, b - a, 1, 0.06, 'rail');
  for (const s of [-1, 1]) pair(-11.6 + s * 1.07, 3.02, 0, 0.06, 1, 19.4, 'rail');
  steps('x', -16.4, 8.1, 1, 3.02, 1.9, 'stair'); pair(-15.5, 0, 8.4, 1.8, 3.02, 2.5, 'stairtop'); steps('x', 18.4, 8.1, -1, 3.02, 1.9, 'stair'); pair(17.5, 0, 8.4, 1.8, 3.02, 2.5, 'stairtop');

  // Rail yard
  pair(-8, 0, 24.5, 9.6, 2.9, 2.9, 'wagon', { c: 0x7a3d2a }); pair(-19.4, 0, 24.5, 6.6, 2.9, 2.9, 'wagon', { c: 0x4c5a60, tank: 1 }); pair(8, 0, 24.5, 9.6, 2.9, 2.9, 'wagon', { c: 0x46604e });
  room(-31, 26.6, 10, 9, 3.2, 'brick', { n: [DOOR(2.6), WIN(-2, 2)], e: [DOOR(1.4), WIN(-2.2, 1.6)], w: [DOOR(-1.6)] }, { roof: 'conc' });
  floorsOf(-31, 26.6, 9.4, 8.4, 'slab'); walls('x', 27.4, -35.8, -30.8, 3.2, 'brick', [], {}, 0.3); pair(-28, 0, 29.4, 2, 1, 1, 'desk'); pair(-34.4, 0, 24, 1.1, 1.9, 1.8, 'locker'); lamp(-31, 2.9, 26.6, warm, 60, 'tube');
  pair(19.4, 0, 21, 3.6, 5.4, 3.6, 'silo'); pair(24.4, 0, 21, 3.6, 5.4, 3.6, 'silo'); pair(20, 0, 31, 6, 1.2, 1.5, 'beams'); pair(28.6, 0, 27.6, 1.5, 1.2, 6, 'beams');
  pair(37, 0, 19.4, 2.44, 2.6, 6.06, 'cont', { c: 0x2f6d92, t: 'LÒ THÉP' }, { c: 0xa8402c }); pair(36.8, 0, 29.4, 6.06, 2.6, 2.44, 'cont', { c: 0x4f7a55, t: 'LÒ THÉP' }, { c: 0xc98f2b });
  pair(0, 0, 30.6, 3.2, 1.1, 0.6, 'barrier'); pair(-13, 0, 32.4, 1.4, 1.4, 1.4, 'crate'); pair(-14.4, 0, 32.4, 1.2, 0.8, 1.2, 'crate'); pair(10.4, 0, 33, 1.1, 1, 1.1, 'tyres'); pair(-2, 0, 18.6, 3.2, 1.1, 0.6, 'barrier'); pair(13.6, 0, 18.4, 1.3, 1, 1.3, 'barrels');
  pair(-24.4, 0, 30.6, 0.3, 2.6, 7, 'conc'); pair(-25.4, 0, 19.6, 0.6, 1.1, 3, 'barrier');

  // In front of the gates
  room(-41, 9.4, 6, 7, 3, 'panel', { n: [WIN(0, 2.6)], e: [DOOR(-1.6), WIN(1.6, 2)], s: [DOOR(0)] }, { roof: 'roof', c: 0xb98a3a, t: 0.2 });
  floorsOf(-41, 9.4, 5.6, 6.6, 'check'); pair(-42.8, 0, 9, 1, 0.8, 2.6, 'desk'); lamp(-41, 2.7, 9.4, warm, 50, 'tube');
  pair(-39.4, 0, -2, 0.6, 1.1, 3.4, 'barrier'); pair(-39, 0, -11, 6.06, 2.6, 2.44, 'cont', { c: 0x4f7a55, t: 'LÒ THÉP' }, { c: 0x2f6d92 }); pair(-41.4, 0, -16, 2.44, 2.6, 6.06, 'cont', { c: 0xa8402c, t: 'LÒ THÉP' });
  pair(-39, 0, -13, 1.1, 0.9, 1.1, 'crate'); pair(-39, 0, -14.2, 1.1, 1.8, 1.1, 'crates', { n: 2 }); pair(-46, 0, 20, 0.6, 1.1, 3.2, 'barrier'); pair(-46.6, 0, -4, 1.7, 1.7, 1.7, 'coil'); pair(-44, 0, 27.6, 6.6, 1.2, 1.5, 'beams');
  pair(-39.4, 0, 32.4, 1.4, 1.4, 1.4, 'crate'); pair(-34.4, 0, 5, 1.3, 1, 1.3, 'barrels', { c: 0xa8402c });

  // Lights
  lamp(-26, 9.8, 35.6, cold, 900); lamp(0, 9.8, 35.6, cold, 900); lamp(26, 9.8, 35.6, cold, 900); lamp(-50, 9, 0, cold, 700);
  for (const x of [-20.5, 23.5]) lamp(x, 4.6, 16.2, warm, 170); lamp(-32.4, 5.6, 0.4, warm, 260); lamp(-32.2, 3.7, -9.5, warm, 120);
  for (const [x, z] of [[-6, -7], [-6, 7.6], [-17, 4.6], [-25.6, 0], [-17, -7.4]]) lamp(x, 7, z, warm, 260, 'hanglamp', { drop: 2.2 });
  for (const x of [-24, -6, 12]) lamp(x, 6.6, 13.6, warm, 90);
  for (const x of [-25, -14, -2, 10, 22]) lamp(x, 3.5, 13.8, x % 2 ? cold : warm, 55);
  lamp(-3.6, 1.8, 0, hot, 420); lamp(0, 2.2, 3.7, hot, 380); lamp(-8.6, 1.9, 0, hot, 160);

  // Looks only
  for (const x of [-26, 0, 26]) props('mast', x, 5.5, 37.5, { reach: 1.4, on: 1 });
  props('mast', -52.5, 5.5, 0, { reach: 1.4, on: 1, ry: PI / 2 });
  for (const x of [-20.5, 23.5]) props('walllamp', x, 4.7, 15.16, { on: 1 }); props('walllamp', -31.16, 5.6, 0.4, { ry: -PI / 2, on: 1 }); props('walllamp', -31.16, 3.7, -9.5, { ry: -PI / 2, on: 1 });
  for (const x of [-22, -11, 0, 11, 22]) prop('bigtruss', x, 9.4, 0, { w: 29 });
  props('bridgecrane', -18, 7.6, 0, { w: 19 }); props('duct', -28, 8.2, 11, { len: 56 });
  props('chimney', -40, 0, 46); props('chimney', -31, 0, 50, { h: 34 }); props('rails', 0, 0, 24.5, { len: 102 }); props('piperack', 0, 0, 36.2, { len: 74 });
  props('sign', -31.2, 7.4, 0.4, { t: 'LÒ THÉP SỐ 3', s: 1.25, ry: -PI / 2, c: 0xffb060, neon: 1 }); props('sign', -40, 3, 36.97, { t: 'KHU C', s: 1.6, ry: PI, c: 0xd8d6cc, flat: 1 }, { t: 'KHU D', ry: PI });
  props('sign', -31, 2.8, 22.06, { t: 'NHÀ ĐIỀU HÀNH', s: 0.36, ry: PI, c: 0xefe9da }, { ry: PI });
  for (const z of [-30, -15, 0, 15, 30]) props('buttress', 51.9, 0, z);
  for (const [x, z] of [[-34, 2.4], [-34, -5], [4, 17.4], [-16, 18]]) props('cone', x, 0, z);
  props('paint', -32.8, 0, 0.4, { w: 0.3, d: 8, c: 0xd3a02b }); props('paint', -22.4, 0, 0, { w: 0.14, d: 17, c: 0xd3a02b });
  for (const [x, z] of [[-45, 14], [-36, -6], [-22, 20], [4, 28], [32, 24]]) props('puddle', x, 0, z, { r: 1.6 });
  prop('plant', 0, 0, 0, { rx: 78, rz: 62, n: 32 });

  return finish(m, {
    id: 'mill', name: 'Lò Thép', desc: 'Nhà máy luyện thép ban đêm. Lối đi trên cao chạy dọc xưởng, phòng điều khiển phía dưới, sân ray hai bên.', size: 'Rộng',
    ground: 'slab', outside: 'ground',
    spawns: m.spawns(49, [-31, -20, -8, 3, 14, 24], [[-4, 34.4, 0], [-20.4, 34.4, 0], [15.4, 28.6, 0]]),
    light: {
      sun: { dir: [-0.5, 0.62, 0.42], color: 0x9dbcff, power: 0.8 },
      sky: { horizon: [0.16, 0.12, 0.12], mid: [0.045, 0.06, 0.105], top: [0.012, 0.02, 0.05], glow: [0.35, 0.45, 0.7], clouds: 0.25, stars: 1, ambient: 1.7 },
      fog: { color: 0x1b2230, near: 45, far: 260 }, exposure: 1.18, gain: 3.2, lamp: 2.1,
    },
    shot: { from: [-27, 5, 9], to: [2, 2.4, -2], fov: 66 },
    stage: { at: [-4.5, 0, -30], yaw: PI * 1.5 },
  });
}

/* ---------- Cố Đô: an old citadel at sunrise ---------- */

function citadel() {
  const m = maker({ x: 52, z: 38 }), { box, pair, prop, props, floor, floorsOf, lamp, walls, room, DOOR, WIN, steps, edge } = m;
  const LAC = 0xa63a2a, warm = 0xffcf9c;
  const post = (x, y, z, h) => pair(x, y, z, 0.5, h, 0.5, 'post', { c: LAC });
  edge(5.2, 'stone', { cap: 1 });

  // Throne hall on a terrace: rows of lacquered posts, a walled sanctum with four doors
  box(0, 0, 0, 30, 1.28, 20, 'terrace2');
  for (const x of [-10, 0, 10]) steps('z', x, -10, 1, 1.28, 3.4, 'stone', {}, pair);
  steps('x', -15, 0, 1, 1.28, 4, 'stone');
  for (const [a, b] of [[-15, -11.7], [-8.3, -1.7]]) { pair((a + b) / 2, 1.28, -9.85, b - a, 0.8, 0.3, 'balustrade'); pair(-(a + b) / 2, 1.28, -9.85, b - a, 0.8, 0.3, 'balustrade'); }
  for (const [a, b] of [[-9.7, -2], [2, 9.7]]) pair(-14.85, 1.28, (a + b) / 2, 0.3, 0.8, b - a, 'balustrade');
  for (const x of [-12, -7.2, -2.4, 2.4, 7.2, 12]) for (const z of [-7.4]) post(x, 1.28, z, 4.2);
  for (const z of [-2.6, 2.6]) post(-12, 1.28, z, 4.2);
  room(0, 0, 15, 8.4, 4.2, 'plaster', { n: [DOOR(-4.2, 2), DOOR(4.2, 2)], s: [DOOR(-4.2, 2), DOOR(4.2, 2)], w: [DOOR(0, 2)], e: [DOOR(0, 2)] }, { one: true, roof: '', y: 1.28, c: 0xd9705a, tc: 0x7e2c1e });
  pair(0, 1.28, 1.2, 4, 3, 0.3, 'plaster', { c: 0xd8a05a, trim: 0 }); box(0, 1.28, 0, 1.6, 1.3, 1.6, 'altar');
  box(0, 5.48, 0, 27, 0.3, 17, 'plank'); prop('hallroof', 0, 5.78, 0, { w: 31, d: 21, h: 5.4 });
  floor(0, 0, 27, 17, 'tilefloor', { y: 1.28 });
  lamp(-5, 4.6, 0, warm, 90, 'lantern'); lamp(-3, 4.6, -2.6, warm, 60); lamp(-9.8, 4.6, -5.8, warm, 70, 'lantern'); lamp(0, 4.6, -5.8, warm, 70, 'lantern'); lamp(9.8, 4.6, -5.8, warm, 70, 'lantern');

  // Gatehouses: a tunnel through thick stone, stairs to the top
  for (const z of [-5.4, 5.4]) pair(-34, 0, z, 9, 4.2, 6.8, 'stone', { cap: 1 });
  pair(-34, 3.2, 0, 9, 1, 4, 'stone'); steps('z', -36.4, -8.8, 1, 4.2, 2.2, 'stone');
  pair(-31.6, 4.2, 0, 0.3, 0.9, 17.6, 'balustrade'); pair(-34.4, 4.2, 8.65, 5, 0.9, 0.3, 'balustrade'); pair(-38.35, 4.2, 1.7, 0.3, 0.9, 14, 'balustrade');
  for (const x of [-37, -33]) for (const z of [-2.6, 2.6]) post(x, 4.2, z, 2.8);
  prop('pavroof', -35, 7, 0, { w: 6.4, d: 8, h: 2.6 }); prop('pavroof', 35, 7, 0, { w: 6.4, d: 8, h: 2.6 });
  lamp(-34, 2.9, 0, warm, 60, 'lantern');

  // Long galleries along the sides with shrines set into them
  for (let x = -26; x <= 26; x += 4) post(x, 0, 24, 3);
  walls('x', 28.4, -27, 27, 3, 'plaster', [DOOR(-22), WIN(-15, 2.4), DOOR(-6, 2), WIN(1, 2.4), DOOR(9, 2), WIN(17, 2.4), DOOR(23)], { c: 0xd9b46a, tc: 0x6e2418 });
  pair(0, 3, 26.2, 55, 0.25, 5.2, 'tileroof', { ridge: 1 }); floorsOf(0, 26.2, 54, 4.4, 'tilefloor');
  walls('z', -10.4, 24.2, 28.2, 3, 'plaster', [DOOR(26, 1.8)], { c: 0xd9b46a, tc: 0x6e2418 }, 0.25); walls('z', 13, 24.2, 28.2, 3, 'plaster', [DOOR(26, 1.8)], { c: 0xd9b46a, tc: 0x6e2418 }, 0.25);
  for (const x of [-18, 5]) lamp(x, 2.6, 26, warm, 45, 'lantern');
  // Behind the galleries: gardens cut up by low walls
  pair(-14, 0, 33, 0.4, 2.2, 8.4, 'stone', { cap: 1 }); pair(3, 0, 34.6, 0.4, 2.2, 6.8, 'stone', { cap: 1 }); pair(18, 0, 32, 0.4, 2.2, 6.4, 'stone', { cap: 1 });
  pair(-21, 0, 33.4, 3, 1.5, 2.4, 'rock'); pair(-6, 0, 33.6, 2.2, 1.3, 2.6, 'rock'); pair(10.6, 0, 33, 3.4, 0.5, 3.4, 'pond'); pair(23.6, 0, 34, 2.4, 1.6, 2, 'rock');

  // Courtyard: bronze urns, lotus ponds, stele pavilions, broken walls
  for (const x of [-24, -18, 18, 24]) pair(x, 0, 13.4, 1.4, 1.6, 1.4, 'urn');
  pair(-6, 0, 17.4, 8, 0.5, 4.4, 'pond'); pair(8.4, 0, 16.4, 0.5, 1.25, 4.6, 'stonelow'); pair(11.6, 0, 18.5, 6.4, 1.25, 0.5, 'stonelow');
  pair(-22, 0, -4.4, 0.5, 2.3, 6, 'ruinstone'); pair(-24.6, 0, -7.2, 5, 2.3, 0.5, 'ruinstone'); pair(-25, 0, 4.6, 3.4, 1.2, 0.6, 'stonelow'); pair(-20.4, 0, 6.6, 1.2, 1.9, 0.7, 'stele');
  pair(-22.4, 0, 19.6, 0.5, 2.3, 4.4, 'ruinstone'); pair(-14.6, 0, 20.6, 1.2, 1.9, 0.7, 'stele'); pair(17, 0, 21.2, 1.3, 1.3, 1.3, 'rock');
  // Corner compounds
  room(-41.4, 24.6, 10, 8.4, 3, 'stone', { n: [DOOR(-2.4, 1.8), WIN(2, 1.6)], e: [DOOR(1.8)], s: [DOOR(2.6)] }, { roof: 'tileroof', lip: 0.4, t: 0.4 });
  floorsOf(-41.4, 24.6, 9.2, 7.6, 'tilefloor'); walls('x', 25.2, -46, -41.6, 3, 'plaster', [], { c: 0xc9a35c }, 0.25); pair(-39, 0, 26.6, 1.8, 1, 0.9, 'altar'); lamp(-41.4, 2.6, 23.4, warm, 50, 'lantern');
  room(-40.6, -24, 11, 9, 3, 'plaster', { s: [DOOR(-3), WIN(1.6, 2)], e: [DOOR(-1.8), WIN(2, 1.6)], n: [DOOR(2.6)] }, { roof: 'tileroof', lip: 0.4, c: 0xd9b46a, tc: 0x6e2418 });
  floorsOf(-40.6, -24, 10.4, 8.4, 'plank'); walls('z', -40.4, -28.2, -22.6, 3, 'plaster', [DOOR(-24.4, 1.6)], { c: 0xc9a35c, tc: 0x6e2418 }, 0.25); pair(-44, 0, -26, 2.2, 0.6, 1.3, 'bed'); pair(-36.8, 0, -26.8, 1, 1.9, 2, 'shelf'); lamp(-43, 2.6, -24, warm, 45, 'lantern'); lamp(-37.6, 2.6, -24, warm, 45, 'lantern');
  pair(-33.4, 0, 16.6, 5, 2.3, 0.5, 'ruinstone'); pair(-30.6, 0, 19, 0.5, 2.3, 4.6, 'ruinstone'); pair(-45, 0, 14, 0.6, 1.25, 3.4, 'stonelow'); pair(-45, 0, -13.6, 0.6, 1.25, 3.4, 'stonelow'); pair(-31, 0, -15.6, 3.4, 1.25, 0.6, 'stonelow'); pair(-34, 0, 32.6, 2.6, 1.6, 2.2, 'rock'); pair(-31.4, 0, -33.6, 2.2, 1.4, 2.6, 'rock'); pair(-45.6, 0, 33.4, 1.4, 1.3, 1.4, 'rock');

  // Looks only
  for (const [x, z, s] of [[-24.6, 34.8, 1], [-10, 35, 1.1], [6.4, 35.4, 0.9], [28, 34.6, 1.1], [-50, 19, 1], [-49.6, -34.6, 1.2]]) props('bamboo', x, 0, z, { s });
  for (const [x, z, s] of [[-28.6, 33.4, 1], [15.6, 35, 0.85], [-49.6, 8.6, 0.9]]) props('tree', x, 0, z, { s });
  for (const [x, z] of [[-27.6, 11.4], [-27.6, -11.4], [-16.4, 11.6], [-49, 3.6], [-49, -3.6]]) props('stonelamp', x, 0, z);
  for (const x of [-20.8, 20.8]) props('flag', x, 0, 11.2, { c: 0xb83a2a }); props('sign', -29.42, 3.7, 0, { t: 'NGỌ QUAN', s: 0.62, ry: PI / 2, c: 0xe8b84a }); props('sign', 0, 4.9, -8.76, { t: 'ĐIỆN THÁI AN', s: 0.6, ry: PI, c: 0xe8b84a }, { ry: PI });
  for (const [x, z, w, d] of [[-34, 33, 22, 9], [18, 33.4, 34, 8], [-26, 17, 14, 8], [-48.6, 22, 6, 20], [-20, -16, 18, 7]]) floorsOf(x, z, w, d, 'grass', { ragged: 1 });
  prop('hills', 0, 0, 0, { rx: 80, rz: 64, n: 90 });

  return finish(m, {
    id: 'citadel', name: 'Cố Đô', desc: 'Hoàng thành cũ lúc bình minh. Chính điện trên cao, hành lang dài hai bên, vườn sau tường thấp và cổng thành leo lên được.', size: 'Rộng',
    ground: 'oldstone', outside: 'grass',
    spawns: m.spawns(49, [-33, -18, -8, 6, 16, 30], [[-2, 21.6, 0], [-18, 31.4, 0], [28, 21, 0]]),
    light: {
      sun: { dir: [0.66, 0.36, 0.5], color: 0xffc48a, power: 4.4 },
      sky: { horizon: [0.98, 0.74, 0.56], mid: [0.55, 0.60, 0.72], top: [0.22, 0.34, 0.56], glow: [1.0, 0.7, 0.42], clouds: 0.7, stars: 0, ambient: 0.95 },
      fog: { color: 0xe0c0a4, near: 45, far: 230 }, exposure: 0.92, gain: 2.1, lamp: 3.4,
    },
    shot: { from: [-28, 6.4, -14], to: [0, 3, 0], fov: 58 },
    stage: { at: [1.5, 0, 18.5], yaw: PI * 0.375 },
  });
}

/* ---------- Trạm 9: a research station, mostly indoors ---------- */

function lab() {
  const m = maker({ x: 50, z: 36 }), { box, pair, prop, props, floor, floorsOf, lamp, walls, room, DOOR, WIN, steps, edge } = m;
  const W = { c: 0xc6ced0, tc: 0x2f7d86 }, cool = 0xdcefff, teal = 0x6fe8e0, amber = 0xffb766;
  const H = 3.4;
  /** Partition with bulletproof glass wherever a hole starts above the floor. */
  const part = (axis, at, a, b, holes) => walls(axis, at, a, b, H, 'panel', holes, { ...W, glass: 1 }, 0.25);
  const pane = (x, y, z, w, h, d) => pair(x, y, z, w, h, d, 'glass');
  edge(6, 'conc', { c: 0x9aa3a6 });

  // Core: a tall round-the-clock reactor hall with a walkway ring
  box(0, 0, 0, 4.6, 7.4, 4.6, 'reactor'); box(0, 0, 0, 7.4, 0.6, 7.4, 'plinth');
  room(0, 0, 24, 22, 8.6, 'panel', { n: [DOOR(-7.6, 2.4, 2.6), DOOR(0, 2.8, 2.6), DOOR(7.6, 2.4, 2.6)], s: [DOOR(-7.6, 2.4, 2.6), DOOR(0, 2.8, 2.6), DOOR(7.6, 2.4, 2.6)], w: [DOOR(-5.6, 2.4, 2.6), DOOR(5.6, 2.4, 2.6)], e: [DOOR(-5.6, 2.4, 2.6), DOOR(5.6, 2.4, 2.6)] }, { one: true, roof: 'roof', ...W });
  pair(0, 3.2, 9.5, 23.4, 0.16, 2.4, 'catwalk'); pair(-10.5, 3.2, 0, 2.4, 0.16, 16.6, 'catwalk');
  pair(1.05, 3.36, 8.33, 16.5, 1, 0.06, 'rail'); pair(-9.33, 3.36, 0, 0.06, 1, 16.6, 'rail');
  steps('z', -8.2, 6.9, 1, 3.36, 1.8, 'stair'); pair(-8.2, 0, 7.6, 1.8, 3.36, 1.4, 'stairtop');
  pair(-6.4, 0, -4.4, 2.6, 1.05, 0.9, 'console'); pair(4.4, 0, -6.8, 1.4, 1.3, 1.4, 'crate'); floor(0, 0, 23.4, 21.4, 'plate', { c: 0x8c979b });

  // Two wings of labs: corridors ring the core, rooms hang off them
  const X = 42, Z = 27;
  walls('x', Z, -X, X, H, 'panel', [DOOR(-36, 2.4, 2.6), WIN(-29, 5, 1, 2.4), DOOR(-20.4, 2, 2.6), WIN(-11, 5, 1, 2.4), DOOR(0, 3, 2.6), WIN(10, 5, 1, 2.4), DOOR(20, 2, 2.6), WIN(29, 5, 1, 2.4), DOOR(36.6, 2.4, 2.6)], { ...W, glass: 1 }, 0.4);
  walls('z', -X, -Z, Z, H, 'panel', [DOOR(-21, 2.4, 2.6), DOOR(-9, 2.4, 2.6), WIN(0, 6, 1, 2.4), DOOR(9, 2.4, 2.6), DOOR(21, 2.4, 2.6)], { ...W, glass: 1 }, 0.4);
  part('x', 15.4, -X, 12.4, [DOOR(-38.4, 1.8), DOOR(-29.6, 1.8), WIN(-23, 3), DOOR(-15.6, 1.8), WIN(-8, 3), DOOR(-2.4, 1.8), DOOR(8.4, 1.8)]); part('x', 15.4, 16, X, [DOOR(19.8, 1.8), WIN(26, 3), DOOR(32.6, 1.8), DOOR(38.8, 1.8)]);
  part('z', -34, 15.4, Z, [DOOR(19, 1.8)]); part('z', -25, 15.4, Z, [DOOR(23.8, 1.8)]); part('z', -12, 15.4, Z, [DOOR(18.4, 1.8), WIN(23.4, 2.4)]); part('z', 4, 15.4, Z, [DOOR(24, 1.8)]); part('z', 16, 15.4, Z, [WIN(19, 2.4), DOOR(24, 1.8)]); part('z', 24.6, 15.4, Z, [DOOR(18.4, 1.8)]); part('z', 34.6, 15.4, Z, [DOOR(23, 1.8)]);
  part('z', -28.4, -11.4, 11.4, [DOOR(-8, 1.8), WIN(-3, 3), DOOR(2.6, 1.8), DOOR(8.6, 1.8)]); part('x', -11.4, -X, -16, [DOOR(-38.6, 1.8), DOOR(-31, 1.8), DOOR(-20, 1.8)]); part('x', 11.4, -X, -16, [DOOR(-37, 1.8), WIN(-33, 2.4), DOOR(-24.6, 1.8)]);
  part('x', 0.4, -X, -28.4, [DOOR(-32.6, 1.8)]); part('z', -16, -11.4, 11.4, [DOOR(-7.6, 2), WIN(-1, 4), DOOR(6.8, 2)]); part('x', -2.6, -28.4, -16, [DOOR(-22, 1.8)]);
  // Roof over everything but the core, with skylights along the corridors
  pair(0, H, 19.3, X * 2 + 0.8, 0.25, 16.2, 'roof'); pair(-27.2, H, 0, 30.2, 0.25, 22.4, 'roof');
  floor(0, 0, X * 2, Z * 2, 'check', { c: 0xb9c2c4 });

  // What is in the rooms
  for (const [x, z] of [[-31.6, 24.4], [-28.4, 24.4]]) pair(x, 0, z, 1.5, 2.6, 1.5, 'tank'); pair(-30, 0, 18.4, 3.2, 0.95, 1, 'desk');
  pair(-38.6, 0, 22.6, 1.1, 2.2, 5, 'server'); pair(-36.2, 0, 24.4, 1, 1.1, 1, 'crate'); pair(-21.6, 0, 24.6, 3.6, 0.95, 1, 'desk'); pair(-16.4, 0, 21, 1.1, 1.9, 3.4, 'locker'); pair(-19.6, 0, 19, 2.6, 1.05, 0.9, 'console');
  pair(-6.4, 0, 21.4, 1.1, 2.2, 4.6, 'server'); pair(-2.6, 0, 21.4, 1.1, 2.2, 4.6, 'server'); pair(0.8, 0, 19, 1.3, 1.1, 1.3, 'crate'); pair(8, 0, 22.4, 1.5, 2.6, 1.5, 'tank'); pair(12.2, 0, 22.4, 1.5, 2.6, 1.5, 'tank'); pair(10, 0, 18.6, 3, 0.95, 1, 'desk');
  pair(20, 0, 21, 3.6, 0.76, 1.2, 'table'); pair(29.4, 0, 21.4, 2, 0.6, 1.2, 'bed'); pair(32.6, 0, 24.8, 1.6, 1.9, 0.8, 'locker'); pair(29, 0, 25.4, 2, 0.6, 1.2, 'bed'); pair(38, 0, 21, 1.4, 1.4, 1.4, 'crate'); pair(39.4, 0, 21, 1.2, 0.8, 1.2, 'crate');
  pair(-38.6, 0, 6, 3.4, 0.95, 1.2, 'desk'); pair(-32.4, 0, 8.6, 1.1, 1.9, 2.4, 'locker'); pair(-36, 0, -6.4, 2.8, 1.3, 2.8, 'crates', { n: 4 }); pair(-31.4, 0, -4, 1.3, 1, 1.3, 'barrels', { c: 0x3b8f96 }); pair(-22.4, 0, 5, 2.6, 1.05, 0.9, 'console'); pair(-19.6, 0, -8, 1.5, 2.6, 1.5, 'tank'); pair(-25.4, 0, -7.6, 1.6, 1.2, 1.2, 'crate');
  pair(-13.9, 0, 13.4, 1.2, 1.1, 1.2, 'crate'); pair(-20, 0, 13.4, 0.6, 1.1, 2.2, 'barrier'); pair(6, 0, 13.4, 2.2, 1.1, 0.6, 'barrier');

  // Outside: landing pad, generators, storage
  pair(-46, 0, -15, 2.44, 2.6, 6.06, 'cont', { c: 0x2f7d86, t: 'TRẠM 9' }, { c: 0xc98f2b }); pair(-46, 0, 14.6, 0.6, 1.1, 3.2, 'barrier'); pair(-45.6, 0, 1, 2, 1.7, 3.4, 'machine', { c: 0x9aa3a6 }); pair(-45.8, 0, 26, 1.4, 1.4, 1.4, 'crate');
  pair(-30, 0, 31.4, 6.06, 2.6, 2.44, 'cont', { c: 0xb9bdb8, t: 'TRẠM 9' }); pair(-24, 0, 33, 1.3, 1, 1.3, 'barrels', { c: 0x3b8f96 }); pair(-13, 0, 31.4, 3.4, 1.7, 2, 'machine', { c: 0x9aa3a6 }); pair(-6, 0, 33, 0.3, 2.4, 5.4, 'conc'); pair(6, 0, 31, 3.2, 1.1, 0.6, 'barrier'); pair(15, 0, 32.4, 6.06, 2.6, 2.44, 'cont', { c: 0x2f7d86, t: 'TRẠM 9' }, { c: 0xb9bdb8 }); pair(26, 0, 31, 0.6, 1.1, 3, 'barrier'); pair(33, 0, 32.6, 2.4, 1.2, 1.2, 'crates', { n: 2 }); pair(39, 0, 30.6, 0.3, 2.4, 6, 'conc');

  // Lights
  for (const [x, z] of [[-30, 21], [-38, 19], [-18.6, 21], [-8.6, 18], [-4.4, 25], [10, 21], [20.4, 21], [29.6, 21], [38.4, 24], [-37.6, 5.6], [-31, 3], [-36, -5.6], [-31, -8], [-22, 4], [-22, -7]]) lamp(x, 3.2, z, cool, 60, 'panellight');
  for (const x of [-39, -27, -15, -3, 9, 21, 33]) lamp(x, 3.2, 13.4, x % 2 ? cool : teal, 48, 'panellight', { long: 1 });
  for (const [x, z] of [[-14, 3], [-14, -8]]) lamp(x, 3.2, z, cool, 48, 'panellight');
  for (const x of [-7, 7]) lamp(x, 8.2, 6.6, cool, 170, 'panellight', { long: 1 }); lamp(-3.4, 3, 0, teal, 170); lamp(0, 3, 3.4, teal, 170); lamp(-10.6, 3, 5.4, amber, 40, 'panellight'); lamp(4, 3, 9.6, amber, 40, 'panellight');
  for (const x of [-36, 0, 20]) lamp(x, 3.1, 27.7, cool, 90, 'walllamp', { ry: 0 }); lamp(-42.7, 3.1, 9, cool, 90, 'walllamp', { ry: -PI / 2 }); lamp(-42.7, 3.1, -21, cool, 90, 'walllamp', { ry: -PI / 2 });

  // Looks only
  for (const [x, z] of [[-31.6, 24.4], [-28.4, 24.4], [8, 22.4], [12.2, 22.4], [-19.6, -8]]) props('tanklight', x, 0, z, { c: teal });
  props('sign', -20.4, 2.9, 27.22, { t: 'TRẠM 9', s: 0.7, c: 0xe8f4f4 }); props('sign', 0, 5.6, 10.68, { t: 'LÕI PHẢN ỨNG', s: 0.7, ry: PI, c: 0x6fe8e0, neon: 1 }, { ry: PI });
  for (const [x, z, t, r] of [[-38.4, 15.26, 'MÁY CHỦ', PI], [-29.6, 15.26, 'SINH HỌC', PI], [-15.6, 15.26, 'VẬT LIỆU', PI], [8.4, 15.26, 'MẪU VẬT', PI], [19.8, 15.26, 'NHÀ ĂN', PI], [32.6, 15.26, 'Y TẾ', PI]]) props('sign', x, 2.95, z, { t, s: 0.26, ry: r, c: 0x24555c, flat: 1 }, { ry: r });
  props('pipes', -13, 3.1, 13.4, { len: 52 }); props('stripe', 0, 1.3, 11.02, { len: 23, c: 0x2f7d86 }); props('vent', -20, 3.65, 20); props('vent', 14, 3.65, 21); props('vent', -26, 3.65, 4); props('dish', -36, 3.65, 6); props('mast', -20, 6, 36.5, { reach: 1.4, on: 1 }); props('mast', 24, 6, 36.5, { reach: 1.4, on: 1 }); lamp(-20, 10.3, 34.6, cool, 600); lamp(24, 10.3, 34.6, cool, 600); lamp(-48, 9, 4, cool, 500);
  for (const [x, z] of [[-48.4, -28], [-20, 34.8], [2, 34.6], [44, 33.6]]) props('pine', x, 0, z, { s: 1 }); prop('peaks', 0, 0, 0, { rx: 86, rz: 70, n: 80 });

  return finish(m, {
    id: 'lab', name: 'Trạm 9', desc: 'Trạm nghiên cứu trên núi lúc chạng vạng. Hành lang và phòng thí nghiệm nối nhau quanh lõi phản ứng, gần như không có góc bắn xa.', size: 'Vừa',
    ground: 'conc', outside: 'ground',
    spawns: m.spawns(47.6, [-31, -22, -9, 5, 18, 31], [[-18, 30, 0], [0, 30, 0], [20, 30, 0]]),
    light: {
      sun: { dir: [-0.55, 0.42, -0.5], color: 0xaebfff, power: 1.7 },
      sky: { horizon: [0.52, 0.44, 0.56], mid: [0.20, 0.25, 0.42], top: [0.06, 0.09, 0.20], glow: [0.9, 0.6, 0.6], clouds: 0.5, stars: 0.5, ambient: 1.25 },
      fog: { color: 0x6f7690, near: 45, far: 250 }, exposure: 1.02, gain: 2.8, lamp: 3.4,
    },
    shot: { from: [-10.6, 5, 7.4], to: [2, 2.6, -3], fov: 70 },
    stage: { at: [-1, 0, 7.2], yaw: PI / 2 },
  });
}

export const MAPS = Object.fromEntries([depot(), market(), mill(), citadel(), lab()].map((m) => [m.id, m]));
export const MAP_IDS = Object.keys(MAPS);
