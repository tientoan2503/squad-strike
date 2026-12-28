// Collision against the map in play. Rooms on different maps share this module, so each selects its map first.
import { PLAYER } from './config.js';
import { MAPS, MAP_IDS } from './maps.js';

/**
 * ramp: ['x' | 'z', height at the low end of that axis, height at the high end]. The top of such a box is a slope.
 * @typedef {{min:number[], max:number[], k:string, ramp?:[string, number, number]}} Box
 */
export let MAP = MAPS[MAP_IDS[0]];
export let HALF = MAP.half;
/** @type {Box[]} */
export let BOXES = MAP.boxes;
export let SPAWNS = MAP.spawns;
/** Walls raised during a match. They stop people and bullets like any other box. @type {Box[]} */
export let SOLIDS = [];

/** Selects the map and the raised walls that every function below works with. */
export function useMap(id, solids = SOLIDS) {
  SOLIDS = solids;
  if (MAP.id === id || !Object.hasOwn(MAPS, id)) return;
  MAP = MAPS[id];
  ({ half: HALF, boxes: BOXES, spawns: SPAWNS } = MAP);
}

/** Distance along a normalised ray to a box, or Infinity. Returns 0 when starting inside. */
export function rayBox(o, d, min, max) {
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < min[i] || o[i] > max[i]) return Infinity;
      continue;
    }
    let a = (min[i] - o[i]) / d[i], b = (max[i] - o[i]) / d[i];
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return Infinity;
  }
  return t0;
}

/** Height of a slope at a point. */
function slopeAt({ min, max, ramp: [axis, lo, hi] }, at) {
  const i = axis === 'x' ? 0 : 2;
  return lo + (hi - lo) * Math.min(1, Math.max(0, (at - min[i]) / (max[i] - min[i])));
}
/** Top of a box under someone r wide. On a slope their uphill edge counts, so they glide on and off it without a jolt. */
export function topAt(b, x, z, r = 0) {
  if (!b.ramp) return b.max[1];
  return slopeAt(b, (b.ramp[0] === 'x' ? x : z) + (b.ramp[2] > b.ramp[1] ? r : -r));
}

/** Like rayBox, for any box of the map. */
export function raySolid(o, d, b) {
  if (!b.ramp) return rayBox(o, d, b.min, b.max);
  // The part of the box below the slope: one more plane to clip against.
  const [axis, lo, hi] = b.ramp, i = axis === 'x' ? 0 : 2, k = (hi - lo) / (b.max[i] - b.min[i]);
  const above = o[1] - (lo + k * (o[i] - b.min[i])), rise = d[1] - k * d[i], t = rayBox(o, d, b.min, b.max);
  if (t === Infinity) return t;
  if (above + rise * t <= 0) return t;
  if (rise > -1e-9) return Infinity;
  const s = -above / rise, p = [0, 1, 2].map((j) => o[j] + d[j] * s);
  return p.every((v, j) => v >= b.min[j] - 1e-6 && v <= b.max[j] + 1e-6) ? s : Infinity;
}

/** Nearest world hit along a normalised ray, including the ground plane. */
export function rayWorld(o, d, maxDist = 300) {
  let best = maxDist;
  if (d[1] < -1e-9) best = Math.min(best, Math.max(0, -o[1] / d[1]));
  for (const b of BOXES) best = Math.min(best, raySolid(o, d, b));
  for (const b of SOLIDS) best = Math.min(best, rayBox(o, d, b.min, b.max));
  return best;
}

export function lineOfSight(a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len < 1e-6) return true;
  return rayWorld(a, d.map((v) => v / len), len) >= len - 1e-3;
}

export function overlaps(x, y, z, h, r = PLAYER.r) {
  for (const list of [BOXES, SOLIDS]) {
    for (const b of list) {
      if (x + r > b.min[0] && x - r < b.max[0] && z + r > b.min[2] && z - r < b.max[2]
        && y + h > b.min[1] && y < b.max[1] && (!b.ramp || y < topAt(b, x, z, r))) return b;
    }
  }
  return null;
}

const STEP = 0.45;
const EPS = 1e-4;

/** The slope someone stands on, if any. */
function slopeUnder(p, r) {
  for (const b of BOXES) {
    if (b.ramp && p.x + r > b.min[0] && p.x - r < b.max[0] && p.z + r > b.min[2] && p.z - r < b.max[2] && Math.abs(p.y - topAt(b, p.x, p.z, r)) < 0.01) return b;
  }
  return null;
}

/**
 * Moves a player box through the world and resolves collisions axis by axis.
 * Mutates p {x,y,z} and v {x,y,z}; returns whether the player stands on something.
 */
export function moveBody(p, v, dt, h) {
  // Substeps keep a long frame from tunnelling through thin walls.
  const dist = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt;
  const steps = Math.max(1, Math.ceil(dist / 0.2));
  let grounded = false;
  for (let i = 0; i < steps; i++) grounded = subMove(p, v, dt / steps, h);
  return grounded;
}

function subMove(p, v, dt, h) {
  const r = PLAYER.r, slope = v.y <= 0.01 ? slopeUnder(p, r) : null;
  for (const [axis, i] of [['x', 0], ['z', 2]]) {
    if (!v[axis]) continue;
    const old = p[axis];
    p[axis] += v[axis] * dt;
    const hit = overlaps(p.x, p.y, p.z, h);
    if (!hit) continue;
    const top = topAt(hit, p.x, p.z, r);
    if ((v.y <= 0.01 || hit.ramp) && top - p.y <= STEP && !overlaps(p.x, top + EPS, p.z, h)) {
      p.y = top + EPS;
      continue;
    }
    const snapped = v[axis] > 0 ? hit.min[i] - r - EPS : hit.max[i] + r + EPS;
    // Never let the snap push the player further than where they came from.
    p[axis] = v[axis] > 0 ? Math.max(old, Math.min(p[axis], snapped)) : Math.min(old, Math.max(p[axis], snapped));
    if (overlaps(p.x, p.y, p.z, h)) p[axis] = old;
    v[axis] = 0;
  }
  // The jump jet can clear the outer wall, so the yard also has an invisible boundary.
  p.x = Math.max(r - HALF.x, Math.min(HALF.x - r, p.x));
  p.z = Math.max(r - HALF.z, Math.min(HALF.z - r, p.z));
  // Walking down a slope follows it instead of falling after it.
  if (slope) {
    const top = topAt(slope, p.x, p.z, r) + EPS;
    if (p.y > top && !overlaps(p.x, top, p.z, h)) p.y = top;
  }
  p.y += v.y * dt;
  let grounded = false;
  const hit = overlaps(p.x, p.y, p.z, h);
  if (hit) {
    if (v.y <= 0 || hit.ramp) { p.y = topAt(hit, p.x, p.z, r) + EPS; grounded = true; } else { p.y = hit.min[1] - h - EPS; }
    v.y = 0;
  }
  if (p.y <= 0) { p.y = 0; if (v.y <= 0) { v.y = 0; grounded = true; } }
  return grounded;
}

/** Advances a projectile {p:[3], v:[3]} by one fixed step and reports whether it touched anything. Same code on server and client, so both see the same bounce. */
export const NADE_DT = 1 / 60;
export function stepNade(n, grav = 18) {
  const r = 0.08;
  let touched = false;
  n.v[1] -= grav * NADE_DT;
  for (let i = 0; i < 3; i++) {
    const old = n.p[i];
    n.p[i] += n.v[i] * NADE_DT;
    const [x, y, z] = n.p;
    let hit = y - r < 0;
    for (const list of [BOXES, SOLIDS]) {
      for (const b of list) {
        if (hit) break;
        hit = x + r > b.min[0] && x - r < b.max[0] && y + r > b.min[1] && y - r < topAt(b, x, z) && z + r > b.min[2] && z - r < b.max[2];
      }
    }
    if (!hit) continue;
    touched = true;
    n.p[i] = old;
    n.v[i] *= -0.4;
    for (let j = 0; j < 3; j++) if (j !== i) n.v[j] *= 0.75;
  }
  return touched;
}

/** Distance along a ray to an energy shield {x,y,z,yaw}, or Infinity. */
export function rayShield(o, d, s, size) {
  const c = Math.cos(-s.yaw), n = Math.sin(-s.yaw);
  const rx = o[0] - s.x, rz = o[2] - s.z;
  const lo = [rx * c + rz * n, o[1] - s.y, -rx * n + rz * c];
  const ld = [d[0] * c + d[2] * n, d[1], -d[0] * n + d[2] * c];
  return rayBox(lo, ld, [-size.w / 2, 0, -size.t / 2], [size.w / 2, size.h, size.t / 2]);
}

/** Where a raised wall stands: in front of the player, turned to the nearest of the two axes. */
export function wallBox(x, y, z, yaw, size) {
  const across = Math.abs(Math.sin(yaw)) > Math.abs(Math.cos(yaw)); // looking along x, so the wall runs along z
  const w = (across ? size.t : size.w) / 2, d = (across ? size.w : size.t) / 2;
  return { min: [x - w, y, z - d], max: [x + w, y + size.h, z + d], k: 'wall' };
}
/** End of a blink or the anchor of a grapple: as far along the view as there is room to stand. */
export function landing(o, d, reach, feet) {
  const far = Math.min(reach, rayWorld(o, d, reach) - 0.45);
  for (let r = far; r > 1; r -= 0.35) {
    const x = o[0] + d[0] * r, z = o[2] + d[2] * r, y0 = Math.max(0, o[1] + d[1] * r);
    if (Math.abs(x) > HALF.x - PLAYER.r || Math.abs(z) > HALF.z - PLAYER.r) continue;
    const y = Math.max(0, y0 + 0.1 - rayWorld([x, y0 + 0.1, z], [0, -1, 0], 30)) + EPS;
    if (y > feet + 6 || overlaps(x, y, z, PLAYER.h)) continue;
    return [x, y, z];
  }
  return null;
}
