// Collision against the map in play. Rooms on different maps share this module, so each selects its map first.
import { PLAYER } from './config.js';
import { MAPS, MAP_IDS } from './maps.js';
import { PROPS } from './props.js';
import { rayObject, targets } from './shapes.js';

/**
 * ramp: ['x' | 'z', height at the low end of that axis, height at the high end]. The top of such a box is a slope.
 * A slope can also run slantwise: ['d', height at `from`, height at `to`, x, z, from, to], where [x, z] is the way it runs and
 * from and to are distances along that way.
 * vault: the same six numbers without the 'd', for an underside that slopes, as below an arch.
 * cuts: [[x, z, c], ...] upright planes that cut parts off a box; only where x * px + z * pz <= c is it solid. [x, z] has length 1.
 * sky: nobody can get on top of it: for people it goes on upwards without end. Shots, grenades and drones pass above it.
 * @typedef {{min:number[], max:number[], k:string, ramp?:any[], cuts?:number[][], vault?:number[], sky?:number}} Box
 */
export let MAP = MAPS[MAP_IDS[0]];
export let HALF = MAP.half;
/** @type {Box[]} */
export let BOXES = MAP.boxes;
export let SPAWNS = MAP.spawns;
/** What bullets and eyes meet: the boxes that belong to no object, and the true shapes of the objects. Made when a map is first asked for. */
const sights = new Map();
export function sight() {
  let s = sights.get(MAP.id);
  if (!s) sights.set(MAP.id, s = { boxes: BOXES.filter((b) => !b.prop), objects: targets(MAP.objects ?? [], (id) => PROPS[id].solid || !!PROPS[id].parts) });
  return s;
}

/** Selects the map that every function below works with. */
export function useMap(id) {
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

/** Whether someone r wide at x, z is over or beside no part of the box. */
export function clear(b, x, z, r = 0) {
  if (x + r <= b.min[0] || x - r >= b.max[0] || z + r <= b.min[2] || z - r >= b.max[2]) return true;
  if (b.cuts) for (const [a, c, d] of b.cuts) if (a * x + c * z - r * (Math.abs(a) + Math.abs(c)) >= d) return true;
  return false;
}
/** Height of a slope at a point. */
function slopeAt({ min, max, ramp: [axis, lo, hi] }, at) {
  const i = axis === 'x' ? 0 : 2;
  return lo + (hi - lo) * Math.min(1, Math.max(0, (at - min[i]) / (max[i] - min[i])));
}
/** Top of a box under someone r wide. On a slope their uphill edge counts, so they glide on and off it without a jolt. */
export function topAt(b, x, z, r = 0) {
  if (!b.ramp) return b.max[1];
  if (b.ramp[0] === 'd') {
    const [, lo, hi, a, c, from, to] = b.ramp, w = r * (Math.abs(a) + Math.abs(c));
    return lo + (hi - lo) * Math.min(1, Math.max(0, (a * x + c * z + (hi > lo ? w : -w) - from) / (to - from)));
  }
  return slopeAt(b, (b.ramp[0] === 'x' ? x : z) + (b.ramp[2] > b.ramp[1] ? r : -r));
}

/** Underside of a box over someone r wide: under an arch its lowest point above them. */
export function bottomAt(b, x, z, r = 0) {
  if (!b.vault) return b.min[1];
  const [lo, hi, a, c, from, to] = b.vault, w = r * (Math.abs(a) + Math.abs(c));
  return lo + (hi - lo) * Math.min(1, Math.max(0, (a * x + c * z + (hi > lo ? -w : w) - from) / (to - from)));
}

/** Like rayBox, for any box of the map. */
export function raySolid(o, d, b) {
  if (b.cuts || b.ramp?.[0] === 'd') return rayCut(o, d, b);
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

/** A box that planes cut parts off. */
function rayCut(o, d, b) {
  let t0 = 0, t1 = Infinity;
  // Distance outside a plane, and how fast it grows along the ray.
  const clip = (out, rate) => {
    if (Math.abs(rate) < 1e-9) return out <= 0;
    const t = -out / rate;
    if (rate < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
    return t0 <= t1;
  };
  for (let i = 0; i < 3; i++) if (!clip(b.min[i] - o[i], -d[i]) || !clip(o[i] - b.max[i], d[i])) return Infinity;
  if (b.cuts) for (const [a, c, e] of b.cuts) if (!clip(a * o[0] + c * o[2] - e, a * d[0] + c * d[2])) return Infinity;
  if (b.ramp) {
    const at = (x, z) => (b.ramp[0] === 'd' ? b.ramp[3] * x + b.ramp[4] * z : b.ramp[0] === 'x' ? x : z), [, lo, hi] = b.ramp;
    const from = b.ramp[5] ?? b.min[b.ramp[0] === 'x' ? 0 : 2], to = b.ramp[6] ?? b.max[b.ramp[0] === 'x' ? 0 : 2], k = (hi - lo) / (to - from);
    if (!clip(o[1] - lo - k * (at(o[0], o[2]) - from), d[1] - k * at(d[0], d[2]))) return Infinity;
  }
  if (b.vault) {
    const [lo, hi, a, c, from, to] = b.vault, k = (hi - lo) / (to - from);
    if (!clip(lo + k * (a * o[0] + c * o[2] - from) - o[1], k * (a * d[0] + c * d[2]) - d[1])) return Infinity;
  }
  return t0;
}

/** Nearest thing a bullet meets along a normalised ray. Like rayWorld, but objects are as round as they look. */
export function rayShot(o, d, maxDist = 300) {
  const { boxes, objects } = sight();
  let best = maxDist;
  if (d[1] < -1e-9) best = Math.min(best, Math.max(0, -o[1] / d[1]));
  for (const b of boxes) best = Math.min(best, raySolid(o, d, b));
  for (const b of objects) best = rayObject(o, d, b, best);
  return best;
}

/** Nearest place along a normalised ray where people and gadgets are stopped, including the ground plane. */
export function rayWorld(o, d, maxDist = 300) {
  let best = maxDist;
  if (d[1] < -1e-9) best = Math.min(best, Math.max(0, -o[1] / d[1]));
  for (const b of BOXES) best = Math.min(best, raySolid(o, d, b));
  return best;
}

export function lineOfSight(a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len < 1e-6) return true;
  return rayShot(a, d.map((v) => v / len), len) >= len - 1e-3;
}

/** The box that something r wide and h high is in, or null. flies: it may pass above what people cannot get onto. */
export function overlaps(x, y, z, h, r = PLAYER.r, flies = false) {
  for (const b of BOXES) {
    if (!clear(b, x, z, r)
      && y + h > b.min[1] && (y < b.max[1] || (b.sky && !flies)) && (!b.ramp || y < topAt(b, x, z, r)) && (!b.vault || y + h > bottomAt(b, x, z, r))) return b;
  }
  return null;
}

const STEP = 0.45;
const EPS = 1e-4;

/** The slope someone stands on, if any. */
function slopeUnder(p, r) {
  for (const b of BOXES) {
    if (b.ramp && !clear(b, p.x, p.z, r) && Math.abs(p.y - topAt(b, p.x, p.z, r)) < 0.01) return b;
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
  // Landing in one substep stops the fall, so the next ones no longer touch the ground: any of them counts.
  for (let i = 0; i < steps; i++) grounded = subMove(p, v, dt / steps, h) || grounded;
  return grounded;
}

function subMove(p, v, dt, h) {
  const r = PLAYER.r, slope = v.y <= 0.01 ? slopeUnder(p, r) : null, along = [];
  for (const [axis, i] of [['x', 0], ['z', 2]]) {
    if (!v[axis]) continue;
    const old = p[axis];
    p[axis] += v[axis] * dt;
    const hit = overlaps(p.x, p.y, p.z, h);
    if (!hit) continue;
    let top = hit.sky ? Infinity : topAt(hit, p.x, p.z, r);
    // Where two slopes meet, the higher one counts.
    for (let n = 0, b; n < 2 && top - p.y <= STEP && (b = overlaps(p.x, top + EPS, p.z, h)) && topAt(b, p.x, p.z, r) > top; n++) top = topAt(b, p.x, p.z, r);
    if ((v.y <= 0.01 || hit.ramp) && top - p.y <= STEP && !overlaps(p.x, top + EPS, p.z, h)) {
      p.y = top + EPS;
      continue;
    }
    // Someone in the air under an arch slides down along it.
    const low = hit.vault ? bottomAt(hit, p.x, p.z, r) - h - EPS : p.y;
    if (low < p.y && p.y - low < STEP && !overlaps(p.x, low, p.z, h)) { p.y = low; v.y = Math.min(v.y, 0); continue; }
    if (hit.cuts && pushOut(p, hit, h, r, Math.abs(v[axis] * dt), along)) continue;
    const snapped = v[axis] > 0 ? hit.min[i] - r - EPS : hit.max[i] + r + EPS;
    // Never let the snap push the player further than where they came from.
    p[axis] = v[axis] > 0 ? Math.max(old, Math.min(p[axis], snapped)) : Math.min(old, Math.max(p[axis], snapped));
    if (overlaps(p.x, p.y, p.z, h)) p[axis] = old;
    v[axis] = 0;
  }
  // What drives someone into a slanting wall is lost, the rest carries them along it.
  for (const [a, c] of along) { const into = a * v.x + c * v.z; if (into < 0) { v.x -= a * into; v.z -= c * into; } }
  // The jump jet can clear the outer wall, so the yard also has an invisible boundary.
  p.x = Math.max(r - HALF.x, Math.min(HALF.x - r, p.x));
  p.z = Math.max(r - HALF.z, Math.min(HALF.z - r, p.z));
  // Walking down a slope follows it instead of falling after it.
  if (slope) {
    // The next slope takes over where this one ends, even if it is steeper.
    let next = -1;
    for (const b of BOXES) {
      if (!b.ramp || clear(b, p.x, p.z, r)) continue;
      const t = topAt(b, p.x, p.z, r);
      if (t > next && t < p.y + EPS && p.y - t < 0.3) next = t;
    }
    const top = (next < 0 ? topAt(slope, p.x, p.z, r) : next) + EPS;
    if (p.y > top && !overlaps(p.x, top, p.z, h)) p.y = top;
  }
  // In a very short frame the fall is smaller than the gap kept to the floor: somebody standing would count as in the air, and land again in the next one.
  p.y += v.y < 0 ? Math.min(v.y * dt, -2 * EPS) : v.y * dt;
  let grounded = false;
  const hit = overlaps(p.x, p.y, p.z, h);
  if (hit) {
    if (v.y <= 0 || (hit.ramp && !hit.vault)) { p.y = topAt(hit, p.x, p.z, r) + EPS; grounded = true; } else { p.y = bottomAt(hit, p.x, p.z, r) - h - EPS; }
    v.y = 0;
  }
  if (p.y <= 0) { p.y = 0; if (v.y <= 0) { v.y = 0; grounded = true; } }
  return grounded;
}

/** Shifts someone who walked `far` into a slanting face straight out of it, so that they slide along. Notes the face in `along`. */
function pushOut(p, b, h, r, far, along) {
  let face = null, deep = Infinity;
  for (const cut of b.cuts) {
    const d = cut[2] - (cut[0] * p.x + cut[1] * p.z) + r * (Math.abs(cut[0]) + Math.abs(cut[1]));
    if (d < deep) { deep = d; face = cut; }
  }
  if (deep > far + 0.01) return false;
  const x = p.x + face[0] * (deep + EPS), z = p.z + face[1] * (deep + EPS);
  if (overlaps(x, p.y, z, h)) return false;
  p.x = x; p.z = z;
  along.push(face);
  return true;
}

/** Advances a projectile {p:[3], v:[3]} by one fixed step and reports whether it touched anything. Same code on server and client, so both see the same bounce. */
export const NADE_DT = 1 / 60;
export function stepNade(n, grav = 18, lively = false) {
  const r = 0.08;
  let touched = false;
  n.v[1] -= grav * NADE_DT;
  for (let i = 0; i < 3; i++) {
    const old = n.p[i];
    n.p[i] += n.v[i] * NADE_DT;
    const [x, y, z] = n.p;
    let hit = y - r < 0;
    for (const b of BOXES) {
      if (hit) break;
      hit = y + r > b.min[1] && y - r < b.max[1] && !clear(b, x, z, r) && y - r < topAt(b, x, z) && (!b.vault || y + r > bottomAt(b, x, z));
    }
    if (!hit) continue;
    touched = true;
    n.p[i] = old;
    // What comes down on the ground stays about there; off a wall it flies on.
    const keep = lively ? 1 : i === 1 && n.v[1] < 0 ? 0.15 : 0.75;
    n.v[i] *= lively ? -1 : -0.4;
    for (let j = 0; j < 3; j++) if (j !== i) n.v[j] *= keep;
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
