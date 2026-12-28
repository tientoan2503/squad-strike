// Objects that stand on their own and can be put into any map, as often as one likes.
// props.json: name, size in metres [x, y, z], whether it is a solid thing on the floor, and the first colour of its painted parts.
// parts: what stops people and bullets where that is not simply its whole size, so that shots pass over a bonnet or under a roof:
//   boxes [x0, y0, z0, x1, y1, z1] around its foot.
// Their looks are built by art/props.py. A map lists where they stand in `objects`:
//   { id, p: [x, y, z], turn: degrees, s: [x, y, z] scale, c: '#rrggbb' }     p is the middle of its foot; all but id and p may be left out
import data from './props.json' with { type: 'json' };

/** @type {Record<string, { name: string, size: number[], solid: boolean, parts?: number[][], color?: string }>} */
export const PROPS = data;

/** Boxes that stop people and bullets: the parts of an object, or all of it if it is solid and has none. Turned objects take the straight box around them. */
export function solids(objects) {
  const r = (v) => Math.round(v * 1e4) / 1e4;
  return objects.flatMap(({ id, p, turn = 0, s = [1, 1, 1] }) => {
    const { size: [w, h, d], solid, parts = solid ? [[-w / 2, 0, -d / 2, w / 2, h, d / 2]] : [] } = PROPS[id], a = (turn * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
    return parts.map((b) => {
      const x = ((b[0] + b[3]) / 2) * s[0], z = ((b[2] + b[5]) / 2) * s[2], X = ((b[3] - b[0]) / 2) * s[0], Z = ((b[5] - b[2]) / 2) * s[2];
      const mx = p[0] + x * co + z * si, mz = p[2] - x * si + z * co, hx = X * Math.abs(co) + Z * Math.abs(si), hz = X * Math.abs(si) + Z * Math.abs(co);
      // Only the lower parts of what stands on the floor are drawn on the small map.
      return { min: [r(mx - hx), r(p[1] + b[1] * s[1]), r(mz - hz)], max: [r(mx + hx), r(p[1] + b[4] * s[1]), r(mz + hz)], k: '', ...(solid && b[1] < 0.5 ? { on: p[1] } : {}), prop: id };
    });
  });
}
