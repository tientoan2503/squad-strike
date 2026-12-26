// Where a bullet meets a body. The same shapes decide the hit on the server and the spark on the shooter's screen.
import { F, PLAYER, WIRE } from './config.js';
import { rayBox } from './map.js';

/** Heights of hip, waist and shoulders above the feet, standing and crouched. */
const UP = { hip: 0.82, waist: 1.08, top: 1.44 }, LOW = { hip: 0.4, waist: 0.62, top: 0.96 };

/**
 * s: {x, y, z, yaw, f}. Returns {dist, part} or null.
 * The body turns with the player, so side-on it is a narrower target. Arms only count when nothing behind them is hit.
 */
export function rayPlayer(o, d, s) {
  const dx = o[0] - s.x, dy = o[1] - s.y, dz = o[2] - s.z, along = -(dx * d[0] + dy * d[1] + dz * d[2]);
  // Far from the line of fire, which is almost always.
  const px = dx + d[0] * along, pz = dz + d[2] * along;
  if (along < -1 || px * px + pz * pz > 4) return null;
  const c = Math.cos(-(s.yaw ?? 0)), n = Math.sin(-(s.yaw ?? 0)), low = s.f & (F.CROUCH | F.SLIDE), h = low ? LOW : UP;
  const O = [dx * c + dz * n, dy, -dx * n + dz * c], D = [d[0] * c + d[2] * n, d[1], -d[0] * n + d[2] * c];
  let dist = raySphere(O, D, [0, low ? PLAYER.eyeCrouch : PLAYER.eye, 0], PLAYER.headR), part = 'head';
  const box = (name, min, max) => { const t = rayBox(O, D, min, max); if (t < dist) { dist = t; part = name; } };
  box('chest', [-0.22, h.waist, -0.19], [0.22, h.top, 0.19]);
  box('belly', [-0.21, h.hip, -0.18], [0.21, h.waist, 0.18]);
  box('leg', [-0.22, 0, -0.24], [0.22, h.hip, 0.24]);
  if (dist === Infinity) for (const x of [-1, 1]) box('arm', x < 0 ? [-0.36, h.waist - 0.1, -0.42] : [0.22, h.waist - 0.1, -0.42], x < 0 ? [-0.22, h.top, 0.14] : [0.36, h.top, 0.14]);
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
