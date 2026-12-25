// Where a bullet meets a body. The same shapes decide the hit on the server and the spark on the shooter's screen.
import { F, PLAYER } from './config.js';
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
