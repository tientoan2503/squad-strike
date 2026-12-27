// Where a bullet meets a body. The same shapes decide the hit on the server and the spark on the shooter's screen.
import { F, PLAYER } from './config.js';
import { rayBox } from './map.js';

/** The solid parts of a body, from hip, waist and shoulder height above the feet. x is the player's right, -z where they look. */
const shape = (eye, hip, waist, top) => ({
  head: { at: [0, eye, 0], r: PLAYER.headR },
  boxes: [
    ['chest', [-0.22, waist, -0.19], [0.22, top, 0.19]],
    ['belly', [-0.21, hip, -0.18], [0.21, waist, 0.18]],
    ['leg', [-0.22, 0, -0.24], [0.22, hip, 0.24]],
  ],
  arms: [
    ['arm', [-0.36, waist - 0.1, -0.42], [-0.22, top, 0.14]],
    ['arm', [0.22, waist - 0.1, -0.42], [0.36, top, 0.14]],
  ],
});
/** Standing and crouched. Also drawn by the dev tools. */
export const BODY = { up: shape(PLAYER.eye, 0.82, 1.08, 1.44), low: shape(PLAYER.eyeCrouch, 0.4, 0.62, 0.96) };

/**
 * s: {x, y, z, yaw, f}. Returns {dist, part} or null.
 * The body turns with the player, so side-on it is a narrower target. Arms only count when nothing behind them is hit.
 */
export function rayPlayer(o, d, s) {
  const dx = o[0] - s.x, dy = o[1] - s.y, dz = o[2] - s.z, along = -(dx * d[0] + dy * d[1] + dz * d[2]);
  // Far from the line of fire, which is almost always.
  const px = dx + d[0] * along, pz = dz + d[2] * along;
  if (along < -1 || px * px + pz * pz > 4) return null;
  const c = Math.cos(-(s.yaw ?? 0)), n = Math.sin(-(s.yaw ?? 0)), b = s.f & (F.CROUCH | F.SLIDE) ? BODY.low : BODY.up;
  const O = [dx * c + dz * n, dy, -dx * n + dz * c], D = [d[0] * c + d[2] * n, d[1], -d[0] * n + d[2] * c];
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
