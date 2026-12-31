// Jumping, going over things and falling, for the robot of /?try=robot: numbers and rules without a picture.
import { FALL, MOVE, fallHurt } from '../shared/config.js';
import { BOXES, bottomAt, overlaps, rayShot, topAt } from '../shared/map.js';
import { findMantle, mantleAt } from '../shared/mantle.js';

/**
 * Metres, seconds. jump: how high it gets, a person gets 1.2; wind: how long it bends its knees before; rest: how long it stands after coming down;
 * over: the highest thing it gets over, a person gets over 1.5; slower: how much longer that takes it than a person; fall: how much harder every metre of a fall hurts it than a person;
 * hurts: falls from this height on hurt it, a person gets away with 3; safe: the metres of such a fall that do not count.
 */
export const LEAP = { jump: 0.85, wind: 0.16, rest: 0.4, over: 1.2, slower: 1.7, fall: 1.5, hurts: 2.5, safe: 2 };
/** Bracing its feet. in, out: seconds until it stands firm, and until it can walk again; turn: how fast it still turns, of its usual speed. */
export const BRACE = { in: 0.35, out: 0.5, turn: 0.5 };

export const leapSpeed = Math.sqrt(2 * MOVE.grav * LEAP.jump);
/** What a fall does to a person is in the game itself. */
export { FALL, fallHurt };
/** What it does to the robot. */
export const robotHurt = (drop) => (drop < LEAP.hurts - 0.01 ? 0 : Math.round((drop - LEAP.safe) * FALL.per * LEAP.fall));

/** The way over what stands before the robot, as shared/mantle.js finds it for a person: but only over lower things, with room for all its height, and slower. */
export function robotWay(p, dir, tall) {
  const m = findMantle(p, dir);
  if (!m || m.top - p.y > LEAP.over + 0.03) return null;
  for (let i = 1; i <= 24; i++) { const q = mantleAt(m, (m.time * i) / 24); if (overlaps(q.x, q.y + 0.01, q.z, tall)) return null; }
  return { ...m, time: m.time * LEAP.slower };
}

/**
 * What of the robot is wider than its feet, as round posts: x to its right, z behind it, radius, and from which height to which above the ground.
 * Measured on the model (art/mech.py). The arms begin above LEAP.over, so that it still walks up to whatever it can climb.
 */
export const POSTS = [
  [0, 0, 0.62, 0.5, 1.22], [0, 0, 0.88, 1.22, 2.7],
  [-1.08, 0.05, 0.3, 1.22, 1.9], [-1.08, -0.45, 0.3, 1.22, 1.9], [-1.08, -0.95, 0.3, 1.22, 1.9],
  [1.2, 0, 0.42, 1.22, 1.9], [1.12, -0.5, 0.42, 1.22, 1.9],
].map(([x, z, r, from, to]) => ({ x, z, r, from, to }));

/** The way out of a box for a post: how deep it is in, and which way out is shortest. Null when it is not in it. */
function out(b, x, z, r) {
  const { min, max } = b, nx = Math.max(min[0], Math.min(max[0], x)), nz = Math.max(min[2], Math.min(max[2], z)), d = Math.hypot(x - nx, z - nz);
  if (d >= r) return null;
  let best = d > 1e-6 ? { deep: r - d, x: (x - nx) / d, z: (z - nz) / d } : null;
  if (!best) for (const [deep, ax, az] of [[x - min[0], -1, 0], [max[0] - x, 1, 0], [z - min[2], 0, -1], [max[2] - z, 0, 1]]) if (!best || deep + r < best.deep) best = { deep: deep + r, x: ax, z: az };
  for (const [a, c, e] of b.cuts ?? []) {
    const l = Math.hypot(a, c), deep = r - (a * x + c * z - e) / l;
    if (deep <= 0) return null;
    if (deep < best.deep) best = { deep, x: a / l, z: c / l };
  }
  return best;
}
/** The post that is deepest in something, or null. */
function worst(p, yaw) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  let most = null;
  for (const b of BOXES) {
    if (b.min[0] > p.x + 2 || b.max[0] < p.x - 2 || b.min[2] > p.z + 2 || b.max[2] < p.z - 2) continue;
    for (const q of POSTS) {
      const x = p.x + q.x * cos + q.z * sin, z = p.z - q.x * sin + q.z * cos;
      if (p.y + q.to <= bottomAt(b, x, z) || (!b.sky && p.y + q.from >= topAt(b, x, z))) continue;
      const o = out(b, x, z, q.r);
      if (o && (!most || o.deep > most.deep)) most = o;
    }
  }
  return most;
}
/** How far the arms and shoulders are in a wall. */
export const stuck = (p, yaw) => worst(p, yaw)?.deep ?? 0;
/** Where a robot called to p can come down from `high` metres up: there, or on the nearest open spot with the same floor and nothing in between; null if there is none. */
export function dropSpot(p, yaw, tall, high, most = 2.5) {
  for (let r = 0; r <= most; r += 0.5) for (let i = 0; i < (r ? 12 : 1); i++) {
    const dx = Math.sin(i / 12 * Math.PI * 2), dz = Math.cos(i / 12 * Math.PI * 2), at = { x: p.x + dx * r, y: p.y + 0.02, z: p.z + dz * r };
    if (r && rayShot([p.x, p.y + 0.4, p.z], [dx, 0, dz], r + 0.4) < r + 0.39) continue;
    if (Math.abs(rayShot([at.x, p.y + 0.5, at.z], [0, -1, 0], 3) - 0.5) > 0.3) continue;
    if (!overlaps(at.x, at.y, at.z, high + tall) && stuck(at, yaw) < 0.02) return { x: at.x, y: p.y, z: at.z };
  }
  return null;
}
/**
 * Keeps arms, shoulders and guns out of the walls once the feet have moved from `was` to `p` and the robot has turned from was.yaw to yaw: it is moved aside, along the wall.
 * Where there is no room for that it stays as it was. Changes p and v; returns the yaw it has in the end.
 */
export function squeeze(p, v, yaw, was, tall) {
  const at = { ...p };
  let o = null;
  for (let i = 0; i < 10 && (o = worst(at, yaw)) && o.deep > 1e-3; i++) {
    at.x += o.x * (o.deep + 1e-3); at.z += o.z * (o.deep + 1e-3);
    const into = v.x * o.x + v.z * o.z;
    if (into < 0) { v.x -= o.x * into; v.z -= o.z * into; }
  }
  const left = stuck(at, yaw);
  // Already caught somewhere, it may still go wherever that gets better
  if (!overlaps(at.x, at.y, at.z, tall) && left <= Math.max(0.01, stuck(was, was.yaw) - 1e-4)) { p.x = at.x; p.z = at.z; return yaw; }
  if (stuck(p, yaw) <= stuck(was, was.yaw)) return yaw;
  p.x = was.x; p.z = was.z; v.x = v.z = 0;
  return was.yaw;
}
