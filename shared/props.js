// Objects that stand on their own and can be put into any map, as often as one likes.
// props.json: name, size in metres [x, y, z], whether it is a solid thing on the floor, and the first colour of its painted parts.
// parts: what stops people and thrown things where that is not simply its whole size. Bullets and eyes meet the true shape (shapes.js):
//   boxes [x0, y0, z0, x1, y1, z1] around its foot.
//   ring: pieces of a round wall about its middle, [from, to (degrees, from x towards z), inner and outer radius, bottom, top].
//   round: these parts are round, seen from above, and as wide as deep.
// mark: metres; shown on the small map as large as this, in its colour.
// Their looks are built by art/props.py. A map lists where they stand in `objects`:
//   { id, p: [x, y, z], turn: degrees, s: [x, y, z] scale, c: '#rrggbb' }     p is the middle of its foot; all but id and p may be left out
import data from './props.json' with { type: 'json' };

/** @type {Record<string, { name: string, size: number[], solid: boolean, round?: boolean, mark?: number, parts?: number[][], ring?: number[][], color?: string }>} */
export const PROPS = data;
const Q = Math.SQRT1_2;

/** Boxes that stop people: the parts of an object, or all of it if it is solid and has none. Turned objects take the straight box around them. */
export function solids(objects) {
  const r = (v) => Math.round(v * 1e4) / 1e4;
  return objects.flatMap((o) => (PROPS[o.id].ring ? arcs(o) : boxesOf(o, r)));
}
/** A ring is made of upright wedges with a flat face inwards and outwards. quad: their corners from above. */
function arcs({ id, p, turn = 0 }) {
  return PROPS[id].ring.map(([from, to, r0, r1, y0, y1]) => {
    const [a, b] = [from, to].map((v) => ((v - turn) * Math.PI) / 180), m = (a + b) / 2, k = Math.cos((b - a) / 2), at = (x, z) => x * p[0] + z * p[2], [c, s] = [Math.cos(m), Math.sin(m)];
    const quad = [[a, r0], [a, r1], [b, r1], [b, r0]].map(([v, l]) => [p[0] + Math.cos(v) * l, p[2] + Math.sin(v) * l]), xs = quad.map((q) => q[0]), zs = quad.map((q) => q[1]);
    const cuts = [[c, s, at(c, s) + r1 * k], [-c, -s, at(-c, -s) - r0 * k], [Math.sin(a), -Math.cos(a), at(Math.sin(a), -Math.cos(a))], [-Math.sin(b), Math.cos(b), at(-Math.sin(b), Math.cos(b))]];
    return { min: [Math.min(...xs), p[1] + y0, Math.min(...zs)], max: [Math.max(...xs), p[1] + y1, Math.max(...zs)], k: '', cuts, quad, prop: id };
  });
}
function boxesOf({ id, p, turn = 0, s = [1, 1, 1] }, r) {
    const { size: [w, h, d], solid, round, parts = solid ? [[-w / 2, 0, -d / 2, w / 2, h, d / 2]] : [] } = PROPS[id], a = (turn * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
    return parts.map((b) => {
      const x = ((b[0] + b[3]) / 2) * s[0], z = ((b[2] + b[5]) / 2) * s[2], X = ((b[3] - b[0]) / 2) * s[0], Z = ((b[5] - b[2]) / 2) * s[2];
      const mx = p[0] + x * co + z * si, mz = p[2] - x * si + z * co, hx = round ? X : X * Math.abs(co) + Z * Math.abs(si), hz = round ? X : X * Math.abs(si) + Z * Math.abs(co);
      // What is round has its four corners cut off.
      const cuts = round && [[Q, Q], [Q, -Q], [-Q, Q], [-Q, -Q]].map(([a, c]) => [a, c, a * mx + c * mz + X]);
      // Only the lower parts of what stands on the floor are drawn on the small map.
      return { min: [r(mx - hx), r(p[1] + b[1] * s[1]), r(mz - hz)], max: [r(mx + hx), r(p[1] + b[4] * s[1]), r(mz + hz)], k: '', ...(cuts ? { cuts } : {}), ...(solid && b[1] < 0.5 ? { on: p[1] } : {}), prop: id };
    });
}

/** Boxes around what people can hide in: bots do not see into them from afar (server/bots.js). */
export const thickets = (objects) => objects.filter((o) => PROPS[o.id].hides).map(({ id, p, turn = 0, s = [1, 1, 1] }) => {
  const [w, h, d] = PROPS[id].size, a = (turn * Math.PI) / 180, co = Math.abs(Math.cos(a)), si = Math.abs(Math.sin(a)), x = (w * s[0] * co + d * s[2] * si) / 2, z = (w * s[0] * si + d * s[2] * co) / 2;
  return { min: [p[0] - x, p[1], p[2] - z], max: [p[0] + x, p[1] + h * s[1], p[2] + z] };
});
