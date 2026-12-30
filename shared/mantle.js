// Going over low, thin things. What is thicker stops people as ever. Looks at the map in front of somebody and works out a way that is free all along.
import { MANTLE, PLAYER } from './config.js';
import { clear, overlaps, topAt } from './map.js';

const GAP = 0.02, STRIDE = 0.08;
/** What somebody on the way over keeps free around them. They tuck in, so it is the height of a crouch. */
const free = (x, y, z) => !overlaps(x, y, z, PLAYER.hCrouch);

/** Height somebody at x, z would come down to from y. */
function floorUnder(x, y, z) {
  let low = y;
  while (low > 0 && free(x, low, z)) low -= 0.1;
  const on = low > 0 ? overlaps(x, low, z, PLAYER.hCrouch) : null;
  return on ? topAt(on, x, z, PLAYER.r) : 0;
}

/**
 * The way over what stands in front of p {x,y,z} to the ground behind it, or null. dir: where they push, {x, z} of length 1.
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
  if (!hit || hit.sky || hit.ramp || hit.vault) return null;
  const [ex, ez] = at(edge);
  if (!free(ex, p.y + GAP, ez) && !free(ex, knee, ez)) return null;
  // Head on: whoever only brushes along a side means to go on along it.
  // Which face of it they meet, and how head-on: whoever only brushes along a side means to go on along it.
  const past = (x, z) => clear(hit, ex + x * STRIDE * 2, ez + z * STRIDE * 2, PLAYER.r);
  const i = past(0, dir.z) ? 0 : past(dir.x, 0) ? 2 : Math.abs(dir.x) > Math.abs(dir.z) ? 0 : 2, side = hit.cuts ? 1 : Math.abs(i ? dir.z : dir.x);
  if (side < MANTLE.square) return null;
  // Cutting across a corner does not make a thick thing thin.
  const thick = (b) => !b.cuts && b.max[i] - b.min[i] > MANTLE.deep;
  if (thick(hit)) return null;
  // Boxes stand on each other; the highest one in the first steps counts.
  let top = p.y;
  for (let d = edge + STRIDE; d < edge + 0.4; d += STRIDE) {
    const [x, z] = at(d);
    for (let b, n = 0; n < 6 && (b = overlaps(x, Math.max(top, p.y) + GAP, z, PLAYER.hCrouch)); n++) {
      if (b.sky || b.ramp || b.vault || thick(b)) return null;
      top = topAt(b, x, z, PLAYER.r);
      if (top - p.y > MANTLE.max) return null;
    }
  }
  if (top - p.y <= MANTLE.min) return null;
  const y = top + GAP;
  for (let h = p.y + GAP; h < y; h += 0.1) if (!free(ex, Math.max(h, p.y + GAP), ez)) return null;
  if (!free(ex, y, ez)) return null;
  // On across the top, up to where nothing is underneath any more. Going slantwise it is further across the same thing.
  for (let d = edge + STRIDE; d <= edge + MANTLE.deep / side + 2 * PLAYER.r; d += STRIDE) {
    const [x, z] = at(d);
    if (!free(x, y, z)) return null;
    // Behind it there has to be room to stand up, all the way down, and ground not far below.
    if (!free(x, top - 0.12, z) || overlaps(x, y, z, PLAYER.h)) continue;
    const floor = floorUnder(x, top - 0.12, z);
    return p.y - floor > MANTLE.drop || overlaps(x, floor + GAP, z, PLAYER.h) ? null : way(p, dir, edge, d, y);
  }
  return null;
}

/** The plan itself, if it really is free at every moment: a slanting corner can stick out between two of the places looked at. */
function way(p, dir, edge, far, top) {
  const m = { x: p.x, y: p.y, z: p.z, dx: dir.x, dz: dir.z, edge, far, top, time: 0.16 + (top - p.y) * 0.17 + (far - edge) / MANTLE.speed + edge * 0.08 };
  for (let i = 1; i <= 16; i++) { const q = mantleAt(m, (m.time * i) / 16); if (!free(q.x, q.y + GAP / 2, q.z)) return null; }
  return m;
}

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
