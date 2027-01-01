// The shooting range in the test map: nine boards, each further away than the last, in the lane behind the northern walls. Shared by dev/range.ts, server/debug.js and the test.
import { falloff, partDamage } from '../shared/config.js';

/** Where one stands to shoot: the middle of the lane at its western end, looking east. */
export const STAND = { at: [-29.5, 2.4, -22.7], yaw: -Math.PI / 2 };
/** Metres to each board, and how far it stands to the right of the middle, so that none hides another. */
const PLACES = [[5, 1.8], [10, -1.8], [15, 1.8], [20, -1.8], [25, 1.8], [30, -1.5], [40, 1.4], [50, -1], [60, 0.3]];
/** Half the width of a board, how high its middle is above the ground, and how thick it is. Nine rings of 5 cm: 9 points in the middle, 1 at the rim. */
export const BOARD = { r: 0.45, high: 1.5, thick: 0.06, rings: 9 };
/** The health the panel counts shots against. */
export const TOUGH = 150;

export const BOARDS = PLACES.map(([far, side], i) => ({ n: i + 1, far, x: STAND.at[0] + far, y: STAND.at[1] + BOARD.high, z: STAND.at[2] + side }));
/** What bullets and people meet: the board itself and its post. */
export const solidsOf = (b) => [
  { min: [b.x, b.y - BOARD.r, b.z - BOARD.r], max: [b.x + BOARD.thick, b.y + BOARD.r, b.z + BOARD.r], k: 'wood' },
  { min: [b.x + 0.01, STAND.at[1], b.z - 0.04], max: [b.x + 0.05, b.y - BOARD.r, b.z + 0.04], k: 'wood' },
];

/** The dark room around the lane: its inside, from and to. The boards and the line fit in, and the walls of Sân Thử stand right behind it. */
export const ROOM = { x: [-30.9, 30.95], y: [STAND.at[1], STAND.at[1] + 4], z: [-24.97, -20.43] };
/** Its four walls and its ceiling, for bullets and people. */
export const sidesOf = ({ x, y, z } = ROOM, t = 0.3) => [
  { min: [x[0] - t, y[0], z[0] - t], max: [x[1] + t, y[1], z[0]], k: 'lowwall' }, { min: [x[0] - t, y[0], z[1]], max: [x[1] + t, y[1], z[1] + t], k: 'lowwall' },
  { min: [x[0] - t, y[0], z[0]], max: [x[0], y[1], z[1]], k: 'lowwall' }, { min: [x[1], y[0], z[0]], max: [x[1] + t, y[1], z[1]], k: 'lowwall' },
  { min: [x[0] - t, y[1], z[0] - t], max: [x[1] + t, y[1] + t, z[1] + t], k: 'lowwall' },
];

/** Points for a hit this far (metres) to the side of and above the middle; the corners outside the rings give none. */
export const points = (u, w) => Math.max(0, BOARD.rings - Math.floor((Math.hypot(u, w) / BOARD.r) * BOARD.rings + 1e-9));

/** Which board a bullet from o along d (normalised) lands on, given that something solid stops it after `wall` metres. u: to the right, w: up, as the shooter sees it. */
export function landing(o, d, wall) {
  if (d[0] <= 1e-6) return null;
  for (const b of BOARDS) {
    const t = (b.x - o[0]) / d[0];
    if (t <= 0 || t > wall + 0.02) continue;
    const u = o[2] + d[2] * t - b.z, w = o[1] + d[1] * t - b.y;
    if (Math.abs(u) <= BOARD.r && Math.abs(w) <= BOARD.r) return { n: b.n, far: t, u, w, points: points(u, w) };
  }
  return null;
}

/** What one bullet does at that distance, and how many shots (every pellet landing) and seconds it takes to bring somebody down. */
export function harm(gun, far) {
  const k = falloff(gun, far), body = partDamage(gun, 'chest') * k, head = partDamage(gun, 'head') * k;
  const need = (dmg) => { const shots = Math.ceil(TOUGH / Math.max(1, Math.round(dmg * gun.pellets))); return { shots, secs: ((shots - 1) * 60) / gun.rpm }; };
  return { body, head, bodyKill: need(body), headKill: need(head) };
}

/** Across the cone of a gun (half-angle in radians) at that distance, in metres. */
export const across = (cone, far) => 2 * Math.tan(cone) * far;
/** Across a group of hits: the largest distance between any two. */
export function group(hits) {
  let most = 0;
  for (let i = 0; i < hits.length; i++) for (let j = 0; j < i; j++) most = Math.max(most, Math.hypot(hits[i].u - hits[j].u, hits[i].w - hits[j].w));
  return most;
}
