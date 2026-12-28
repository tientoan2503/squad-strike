// Objects that stand on their own and can be put into any map, as often as one likes.
// props.json: name, size in metres [x, y, z], whether people and bullets are stopped by it, and the first colour of its painted parts.
// Their looks are built by art/props.py. A map lists where they stand in `objects`:
//   { id, p: [x, y, z], turn: degrees, s: [x, y, z] scale, c: '#rrggbb' }     p is the middle of its foot; all but id and p may be left out
import data from './props.json' with { type: 'json' };

/** @type {Record<string, { name: string, size: number[], solid: boolean, color?: string }>} */
export const PROPS = data;

/** Boxes that stop people and bullets, one per solid object. Turned objects take the straight box around them. */
export function solids(objects) {
  return objects.filter((o) => PROPS[o.id].solid).map(({ id, p, turn = 0, s = [1, 1, 1] }) => {
    const [w, h, d] = PROPS[id].size.map((v, i) => v * s[i]), a = (turn * Math.PI) / 180, co = Math.abs(Math.cos(a)), si = Math.abs(Math.sin(a));
    const r = (v) => Math.round(v * 1e4) / 1e4, x = (w * co + d * si) / 2, z = (w * si + d * co) / 2;
    return { min: [r(p[0] - x), p[1], r(p[2] - z)], max: [r(p[0] + x), r(p[1] + h), r(p[2] + z)], k: '', on: p[1], prop: id };
  });
}
