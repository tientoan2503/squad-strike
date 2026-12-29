import { solids } from '../props.js';
import { carve } from './carve.js';

const PI = Math.PI;

/**
 * Turns the plan of a town into a playable map. A plan is data only; every coordinate in it is in metres from `origin`,
 * the point that ends up at 0, 0. Areas, looks, wall, tops, tints and gables are explained in carve.js. The rest:
 *   cover      [kind, x0, z0, x1, z1, height, extras]           what players hide behind; stands on the floor below its centre
 *   decks      { n, r, y, m, c, thick, rails: [[x0, z0, x1, z1]] }   floors that people also walk under
 *   sites      { n, r, y, c }                                   where the bomb goes
 *   signs      [text, x, height above the floor, z, turn, size]
 *   landmarks  [kind, x, z, options]                            tall things on the roofs
 *   greens     [kind, x, z, height, y]                          trees; without y they stand on the roof beneath them
 *   strings    [x0, z0, x1, z1, y]                              pennants across a lane
 *   shades     [x0, z0, x1, z1, y, colour]                      cloth over a lane
 *   lamps      [x, z, power, height above the floor]
 *   props      [kind, x, z, turn, options]                      other decor on the floor
 *   objects    things from the library in shared/props.js, in metres from the middle of the map
 *   spawns     { red, blue: [side to look at, [[x, z], ...]], none: [[side, [[x, z], ...]], ...] }
 */
export function town({ origin: [ox, oz], areas, cover, decks = [], sites, signs, signColor = 0x7a4a34, landmarks, greens = [], strings = [], shades = [], lamps, lampColor = 0xffeed2, props = [], spawns, half, looks, wall, tops, tints, gables, flagColors, slopes, objects = [], cap = 0xf6e4c4, ...rest }) {
  const o = ([a, b, c, d]) => [a - ox, b - oz, c - ox, d - oz];
  const { boxes, decor, floorAt, places } = carve({
    half, looks, wall, tops, tints, gables, slopes, areas: areas.map((a) => ({ ...a, r: a.r.map(o) })),
    keep: signs.map(([t, x, , z, , size]) => [x - ox, z - oz, 0.6 + size * 0.45 * t.length]),
  });
  const ground = (x, z) => floorAt(x - ox, z - oz);

  for (const [k, x0, z0, x1, z1, h, opt] of cover) {
    const [a, b, c, d] = o([x0, z0, x1, z1]), y = floorAt((a + c) / 2, (b + d) / 2);
    boxes.push({ min: [a, y, b], max: [c, y + h, d], k, on: y, ...(k === 'lowwall' ? { c: cap } : {}), ...opt });
  }
  for (const { n, r, y, m, c, thick = 0.3, rails = [] } of decks) {
    const [x0, z0, x1, z1] = o(r);
    boxes.push({ min: [x0, y - thick, z0], max: [x1, y, z1], k: 'ground', m, c, deck: 1 });
    for (const q of rails) { const [a, b, e, f] = o(q); boxes.push({ min: [a, y, b], max: [e, y + 1, f], k: 'lowwall', c: cap, on: y }); }
    places.push({ n, r: [[x0, z0, x1, z1]], y });
  }
  boxes.push(...solids(objects));

  const add = (k, x, y, z, ry, extra) => decor.push({ k, p: [x - ox, y, z - oz], ry, ...extra });
  const bombs = sites.map(({ n, r, y, c }) => {
    add('bombsite', (r[0] + r[2]) / 2, y, (r[1] + r[3]) / 2, 0, { w: r[2] - r[0], d: r[3] - r[1], c });
    return { n, r: o(r), y };
  });
  for (const [t, x, h, z, ry, s] of signs) add('sign', x, ground(x + Math.sin(ry), z + Math.cos(ry)) + h, z, ry, { t, s, c: signColor, flat: 1 });
  for (const [k, x, z, opt] of landmarks) add(k, x, wall, z, opt.ry ?? 0, opt);
  for (const [k, x, z, h, y] of greens) add(k, x, y ?? wall - 0.5, z, 0, { h });
  for (const [x0, z0, x1, z1, y] of strings) add('pennants', (x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), { len: Math.hypot(x1 - x0, z1 - z0), cs: flagColors });
  for (const [x0, z0, x1, z1, y, c] of shades) add('shade', (x0 + x1) / 2, y, (z0 + z1) / 2, 0, { w: x1 - x0, d: z1 - z0, c });
  for (const [k, x, z, ry, opt] of props) add(k, x, ground(x, z), z, ry, opt);
  const lights = lamps.map(([x, z, w, h = 2.5]) => {
    const y = ground(x, z) + h;
    add('tube', x, y, z, 0, { c: lampColor, on: 1 });
    return { p: [x - ox, y - 0.1, z - oz], c: lampColor, w };
  });

  // Pillars of blocks have a foot and a head that are wider than the shaft, and shots pass between those. Blender still gets them whole, as `models`.
  const models = rest.blocks ? shafts(boxes) : [];
  // In maps made of blocks the stones around the mouth of a covered lane and the lamps under its ceiling are as solid as they look (art/blocks.py).
  if (rest.blocks) for (const { k, p, ry = 0, w, h } of decor) {
    const co = Math.cos(ry), si = Math.sin(ry), put = (x0, y0, z0, x1, y1, z1) => {
      const q = [[x0, z0], [x1, z1]].map(([x, z]) => [p[0] + x * co + z * si, p[2] - x * si + z * co]), r = (v) => Math.round(v * 1e4) / 1e4, side = (f, i) => r(f(q[0][i], q[1][i]));
      boxes.push({ min: [side(Math.min, 0), r(p[1] + y0), side(Math.min, 1)], max: [side(Math.max, 0), r(p[1] + y1), side(Math.max, 1)], k: '' });
    };
    if (k === 'portal') {
      const e = w / 2 + 0.02;
      put(-e, 0, -0.37, 0.34 - e, h - 0.42, 0.13);
      put(e - 0.34, 0, -0.37, e, h - 0.42, 0.13);
      put(-e, h - 0.42, -0.37, e, h, 0.13);
    } else if (k === 'tube') put(-0.68, 0.08, -0.07, 0.68, 0.14, 0.07);
  }

  // Decor faces along +z when its turn is 0, a player looks along -z.
  const stand = ([side, list]) => list.map(([x, z]) => ({ x: x - ox, y: ground(x, z), z: z - oz, yaw: side + PI }));
  const red = stand(spawns.red), blue = stand(spawns.blue);
  return {
    half, boxes, models, decor, objects, lamps: lights, places, sites: bombs, ...rest,
    spawns: { red, blue, none: [...red.slice(0, 3), ...blue.slice(0, 3), ...spawns.none.flatMap(stand)] },
  };
}

/** Puts foot, shaft and head in place of every pillar and returns the pillars. */
export function shafts(boxes) {
  const models = boxes.filter((b) => b.k === 'pillar');
  for (const b of models) {
    const { min: [x0, y0, z0], max: [x1, y1, z1], on } = b, a = (x1 - x0) * 0.12, c = (z1 - z0) * 0.12;
    boxes.splice(boxes.indexOf(b), 1, { min: [x0, y0, z0], max: [x1, y0 + 0.5, z1], k: '', on }, { min: [x0 + a, y0 + 0.5, z0 + c], max: [x1 - a, y1 - 0.5, z1 - c], k: '', on }, { min: [x0, y1 - 0.5, z0], max: [x1, y1, z1], k: '' });
  }
  return models;
}

export const NORTH = PI, SOUTH = 0, EAST = PI / 2, WEST = -PI / 2;
