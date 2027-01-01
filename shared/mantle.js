// Going over low things, and onto those that are too thick to get across at once. Looks at the map in front of somebody and works out a way that is free all along.
import { MANTLE, PLAYER } from './config.js';
import { HALF, clear, overlaps, topAt } from './map.js';

const GAP = 0.02, STRIDE = 0.08;
/** What somebody on the way over keeps free around them. They tuck in, so it is the height of a crouch. */
const free = (x, y, z) => !overlaps(x, y, z, PLAYER.hCrouch);

/** What somebody at x, z would come down on from y, and how high that is. */
function floorUnder(x, y, z) {
  let low = y;
  while (low > 0 && free(x, low, z)) low -= 0.1;
  const on = low > 0 ? overlaps(x, low, z, PLAYER.hCrouch) : null;
  return { on, y: on ? topAt(on, x, z, PLAYER.r) : 0 };
}

/** How head-on somebody at x, z meets a box: 1 is straight, 0 is along it. Only the face they stand outside of counts. */
function headOn(b, x, z, dir) {
  if (!b.cuts) {
    // Whether they get past it by going on along one axis only tells which face it is, also right at a corner.
    const past = (u, w) => clear(b, x + u * STRIDE * 2, z + w * STRIDE * 2, PLAYER.r);
    const wide = past(0, dir.z) || (!past(dir.x, 0) && Math.abs(dir.x) > Math.abs(dir.z));
    return Math.abs(wide ? dir.x : dir.z);
  }
  let most = -Infinity, face = 0;
  // At the end of a slanting piece the box around it is met as early as its face: the face goes first.
  for (const [u, w, c, late = 0] of [...b.cuts, [1, 0, b.max[0], 0.05], [-1, 0, -b.min[0], 0.05], [0, 1, b.max[2], 0.05], [0, -1, -b.min[2], 0.05]]) {
    const out = u * x + w * z - c - PLAYER.r * (Math.abs(u) + Math.abs(w)) - late;
    if (out > most) { most = out; face = -(u * dir.x + w * dir.z); }
  }
  return face;
}

/**
 * The way over what stands in front of p {x,y,z}, or null. dir: where they push, {x, z} of length 1. Only its height decides:
 * over something thin they come down behind it, however far down that is, and on something thick they end up standing on top.
 * edge: how far away they touch it; far: how far they go in all; top: height on the way; all in metres. time: seconds.
 * @returns {{x:number, y:number, z:number, dx:number, dz:number, edge:number, far:number, top:number, time:number} | null}
 */
export function findMantle(p, dir) {
  const at = (d) => [p.x + dir.x * d, p.z + dir.z * d];
  // What can be walked up needs no hands.
  const knee = p.y + MANTLE.min;
  if (!free(p.x, p.y + GAP, p.z)) return null;
  let edge = 0, hit = null;
  for (let d = STRIDE; d <= MANTLE.reach && !hit; d += STRIDE) {
    const [x, z] = at(d);
    hit = overlaps(x, knee, z, PLAYER.hCrouch - MANTLE.min);
    if (!hit) edge = d;
  }
  if (!hit || hit.sky) return null;
  const [ex, ez] = at(edge);
  // A slope they are on already is walked up.
  if (hit.ramp && !clear(hit, ex, ez, PLAYER.r)) return null;
  if (!free(ex, p.y + GAP, ez) && !free(ex, knee, ez)) return null;
  // Whoever only brushes along a side means to go on along it.
  const side = headOn(hit, ex, ez, dir);
  if (side < MANTLE.square) return null;
  let top = p.y;
  /** Raises the way above b. Returns whether that is still low enough. */
  const above = (b, x, z) => { if (b.sky) return false; top = Math.max(top, topAt(b, x, z, PLAYER.r)); return top - p.y <= MANTLE.max; };
  // Boxes stand on each other; the highest one in the first steps counts.
  for (let d = edge + STRIDE; d < edge + 0.4; d += STRIDE) {
    const [x, z] = at(d);
    for (let b, n = 0; n < 6 && (b = overlaps(x, top + GAP, z, PLAYER.hCrouch)); n++) if (!above(b, x, z)) return null;
  }
  if (top - p.y <= MANTLE.min) return null;
  // On across the top, up to where nothing is underneath any more. Going slantwise it is further across the same thing.
  let on = null;
  for (let d = edge + STRIDE; d <= edge + MANTLE.deep / side + 2 * PLAYER.r; d += STRIDE) {
    const [x, z] = at(d), b = overlaps(x, top + GAP, z, PLAYER.hCrouch);
    // Something higher further in is for the next jump, unless it is the same slope that goes on rising.
    if (b && !(b.ramp && above(b, x, z) && free(x, top + GAP, z))) break;
    const room = !overlaps(x, top + GAP, z, PLAYER.h);
    const under = floorUnder(x, top - 0.12, z);
    // A top that slopes down the way they go, like that of a railing, is not behind it yet.
    if (!free(x, top - 0.12, z) || (under.on?.ramp && top - under.y < MANTLE.min)) { if (room && d - edge >= ON.least && (!on || d - edge <= ON.far)) on = { d, y: top + GAP }; continue; }
    // Behind it there has to be room to stand up, all the way down.
    if (!room) continue;
    if (overlaps(x, under.y + GAP, z, PLAYER.h)) break;
    const over = way(p, dir, edge, d, top + GAP);
    if (over) return over;
    break;
  }
  return on && way(p, dir, edge, on.d, on.y);
}
/** Metres that somebody who stays on top comes in from the edge: at least, and with room enough. */
const ON = { least: 0.3, far: 0.75 };

/** The plan itself, if it really is free at every moment and inside the map: a slanting corner can stick out between two of the places looked at. */
function way(p, dir, edge, far, top) {
  const m = { x: p.x, y: p.y, z: p.z, dx: dir.x, dz: dir.z, edge, far, top, time: 0.16 + (top - p.y) * 0.17 + (far - edge) / MANTLE.speed + edge * 0.08 };
  for (let i = 1; i <= 24; i++) {
    const q = mantleAt(m, (m.time * i) / 24);
    if (Math.abs(q.x) > HALF.x - PLAYER.r || Math.abs(q.z) > HALF.z - PLAYER.r || !free(q.x, q.y + GAP / 2, q.z)) return null;
  }
  return m;
}

/**
 * What somebody who has just begun to go over something is going over. Only that they do is sent; the map says the rest.
 * The server works it out for the hit zones and everybody's machine for the picture, so it has to be the same for both.
 */
export function wayAhead({ x, y, z, yaw }) {
  for (const turn of [0, Math.PI / 4, -Math.PI / 4, 0.2, -0.2]) { const m = findMantle({ x, y, z }, { x: -Math.sin(yaw + turn), z: -Math.cos(yaw + turn) }); if (m) return m; }
  return { x, y, z, dx: -Math.sin(yaw), dz: -Math.cos(yaw), edge: 0.1, far: 1.6, top: y + 1, time: 0.65 };
}
/** Metres: up to the first only the poses for low things count, from the second only those for high ones. */
export const LOW = 0.55, HIGH = 0.8;
/** 0 for a low thing, 1 for a high one. */
export const highness = (rise) => ease((rise - LOW) / (HIGH - LOW));
/** Seconds it takes to get out of the pose behind the thing, while falling. */
export const AFTER = 0.26;
/** Where in the motion somebody is after t seconds: high as in highness, k: share of the way, rest: how far they are out of the pose again. Null before and after it. */
export const crossing = (m, t) => (t < 0 || t > m.time + AFTER ? null : { high: highness(m.top - m.y), k: Math.min(1, t / m.time), rest: ease((t - m.time) / AFTER) });

/** Share of the time that goes into getting up. */
const UP = 0.5;
const ease = (k) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
/** Where somebody is after t seconds of a way from findMantle: first up beside the thing, then across. */
export function mantleAt(m, t) {
  const k = Math.min(1, t / m.time), rise = ease(k / UP), on = Math.max(0, (k - UP) / (1 - UP));
  // Starts gently and leaves at full speed.
  const d = m.edge * ease(k / (UP * 0.7)) + (m.far - m.edge) * (on * (0.5 + 0.5 * on));
  return { x: m.x + m.dx * d, y: m.y + (m.top - m.y) * rise, z: m.z + m.dz * d };
}
