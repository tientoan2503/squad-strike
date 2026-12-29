// Where a bullet meets a body. The same shapes decide the hit on the server and the spark on the shooter's screen.
import { F, PLAYER, WIRE } from './config.js';
import { rayBox } from './map.js';
import data from './hitbox.json' with { type: 'json' };

/** The solid parts of a body made from one set of numbers. x is the player's right, -z where they look. */
const shape = (n) => {
  const box = (name, id) => {
    const at = [n[`${id}Side`], n[`${id}Up`], -n[`${id}Out`]], half = [n[`${id}Wide`] / 2, n[`${id}Tall`] / 2, n[`${id}Deep`] / 2];
    return [name, at.map((v, i) => v - half[i]), at.map((v, i) => v + half[i])];
  };
  return {
    head: { at: [n.headSide, n.headUp, -n.headOut], r: n.headR },
    boxes: [box('chest', 'chest'), box('belly', 'belly'), box('leg', 'legL'), box('leg', 'legR')],
    arms: [box('arm', 'armL'), box('arm', 'armR')],
  };
};
/** Which set of numbers a player uses: up on their feet or in the air, crouched, or sliding. */
export const stanceOf = (f) => (f & F.SLIDE ? 'slide' : f & F.CROUCH ? 'low' : 'up');
/** The numbers of hitbox.json: `all` for everyone, `own` for the agents with zones of their own. Tuned on /dev/. */
export const HITS = data;
let built = {};
/** The zones of an agent in the state given by flags `f`. The same object comes back until the numbers change. */
export function bodyOf(agent, f) {
  const at = stanceOf(f);
  return (built[`${agent} ${at}`] ??= shape(HITS.own[agent]?.[at] ?? HITS.all[at]));
}
/** Puts other numbers into use at once. Dev tools only. */
export function useHits(next) {
  Object.assign(HITS, next);
  built = {};
}

/**
 * s: {x, y, z, yaw, f}. Returns {dist, part} or null.
 * With the gun at the left shoulder everything is the mirror image.
 * The body turns with the player, so side-on it is a narrower target. Arms only count when nothing behind them is hit.
 */
export function rayPlayer(o, d, s, agent) {
  const dx = o[0] - s.x, dy = o[1] - s.y, dz = o[2] - s.z, along = -(dx * d[0] + dy * d[1] + dz * d[2]);
  // Far from the line of fire, which is almost always.
  const px = dx + d[0] * along, pz = dz + d[2] * along;
  if (along < -2.5 || px * px + pz * pz > 6.5) return null;
  const c = Math.cos(-(s.yaw ?? 0)), n = Math.sin(-(s.yaw ?? 0)), b = bodyOf(agent, s.f);
  const O = [dx * c + dz * n, dy, -dx * n + dz * c], D = [d[0] * c + d[2] * n, d[1], -d[0] * n + d[2] * c];
  if (s.f & F.LEFT) { O[0] = -O[0]; D[0] = -D[0]; }
  let dist = raySphere(O, D, b.head.at, b.head.r), part = 'head';
  const box = ([name, min, max]) => { const t = rayBox(O, D, min, max); if (t < dist) { dist = t; part = name; } };
  b.boxes.forEach(box);
  if (dist === Infinity) b.arms.forEach(box);
  return dist === Infinity ? null : { dist, part };
}

function raySphere(o, d, c, r) {
  const m = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
  const b = m[0] * d[0] + m[1] * d[1] + m[2] * d[2];
  const q = m[0] ** 2 + m[1] ** 2 + m[2] ** 2 - r * r;
  const disc = b * b - q;
  if (disc < 0 || (q > 0 && b > 0)) return Infinity;
  return Math.max(0, -b - Math.sqrt(disc));
}

const WIRE_R = 0.06;
/** Both ends of a trip wire {x, y, z, yaw, span: [left, right]}. */
export function wireEnds(e) {
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw), at = (k) => [e.x + c * k, e.y + WIRE.high, e.z - s * k];
  return [at(-e.span[0]), at(e.span[1])];
}
/** Point of the segment ab closest to p. */
export function nearestOn(a, b, p) {
  const v = b.map((c, i) => c - a[i]), l = v[0] ** 2 + v[1] ** 2 + v[2] ** 2 || 1;
  const k = Math.max(0, Math.min(1, v.reduce((sum, c, i) => sum + c * (p[i] - a[i]), 0) / l));
  return a.map((c, i) => c + v[i] * k);
}
/** Distance along a ray to a trip wire, or Infinity. */
export function rayWire(o, d, e) {
  const [a, b] = wireEnds(e), v = b.map((c, i) => c - a[i]), w = o.map((c, i) => c - a[i]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const vv = dot(v, v), dv = dot(d, v), wv = dot(w, v), det = vv - dv * dv;
  const k = det < 1e-6 ? 0 : Math.max(0, Math.min(1, (wv - dot(d, w) * dv) / det)), on = a.map((c, i) => c + v[i] * k), t = dot(on.map((c, i) => c - o[i]), d);
  return t > 0 && Math.hypot(...on.map((c, i) => o[i] + d[i] * t - c)) < WIRE_R ? t : Infinity;
}
