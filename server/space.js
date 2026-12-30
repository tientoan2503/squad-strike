import { aimed, clampX, clampZ, floorAt } from '../shared/aim.js';
import { PLAYER } from '../shared/config.js';
import { overlaps, rayWorld } from '../shared/map.js';
import { r2 } from './room.js';

export { aimed, clampX, clampZ, floorAt };
export const eyeOf = (q) => [q.x, q.y + PLAYER.eye, q.z];
export const chest = (q) => [q.x, q.y + 1.1, q.z];
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Where a hole bored level through the wall at d comes out: {at, to, dir}. null without a wall, or when it is thicker than `thick`. out: how far beyond it `to` lies. */
export function behind(o, d, reach, thick, out) {
  const l = rayWorld(o, d, reach), h = Math.hypot(d[0], d[2]);
  if (l >= reach || h < 0.3) return null;
  const at = o.map((c, i) => c + d[i] * l), v = [d[0] / h, 0, d[2] / h], y = Math.max(0.5, at[1]);
  const solid = (r, low, high) => overlaps(at[0] + v[0] * r, y + low, at[2] + v[2] * r, high - low, 0.08);
  // A floor or a ceiling is solid on one side only.
  if (!solid(0.2, 0.05, 0.25) || !solid(0.2, -0.25, -0.05)) return null;
  for (let r = 0.4; r <= thick; r += 0.2) {
    if (solid(r, -0.2, 0.2) || solid(r + 0.5, -0.2, 0.2)) continue;
    const x = at[0] + v[0] * r, z = at[2] + v[2] * r, k = Math.max(0, Math.min(out, rayWorld([x, y, z], v, out + 0.4) - 0.4)), to = [x + v[0] * k, y, z + v[2] * k];
    if (clampX(to[0]) !== to[0] || clampZ(to[2]) !== to[2]) return null;
    const floor = floorAt(...to);
    return { at, to: [r2(to[0]), r2(Math.max(floor + 0.6, Math.min(floor + 1.4, y))), r2(to[2])], dir: v.map(r2) };
  }
  return null;
}
/** Distance to a point, and how closely the direction d points at it: 1 is dead centre. */
export function toward(o, d, p) {
  const v = p.map((c, i) => c - o[i]), l = Math.hypot(...v) || 1;
  return { l, dot: (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l };
}
/** Where q stands as seen from c, looking along yaw: how far ahead and how far to the side. */
export function ahead(c, yaw, q) {
  const x = q.x - c.x, z = q.z - c.z, s = Math.sin(yaw), k = Math.cos(yaw);
  return { along: -x * s - z * k, side: Math.abs(x * k - z * s) };
}
/** Whether something r wide and h high can be in the air there. */
export const fits = (x, y, z, h, r) => y > 0 && clampX(x, 0.4) === x && clampZ(z, 0.4) === z && !overlaps(x, y, z, h, r, true);
