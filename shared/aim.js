// Where things thrown or called down end up. The same code draws the preview and decides the throw, so what is shown is what happens.
import { BLIZZARD, DISC, DRUM, FIRE, KEG, LOCK, PROJ, SANCTUM, SLAM, SMOKE, STRIKE, THORNS, WIRE } from './config.js';
import { HALF, NADE_DT, overlaps, rayWorld, stepNade } from './map.js';

const cm = (v) => Math.round(v * 100) / 100;
export const clampX = (v, m = 1) => Math.max(m - HALF.x, Math.min(HALF.x - m, v));
export const clampZ = (v, m = 1) => Math.max(m - HALF.z, Math.min(HALF.z - m, v));
/** Height of the ground (or whatever stands on it) below a point. */
export const floorAt = (x, y, z) => cm(Math.max(0, y + 0.1 - rayWorld([x, y + 0.1, z], [0, -1, 0], 40)));

/** How far around the point it was aimed at each skill works. */
export const SPAN = {
  nade: PROJ.nade.radius, bolt: PROJ.bolt.radius, magnet: PROJ.magnet.radius, rocket: PROJ.rocket.radius, lance: PROJ.lance.radius, flash: 0.6, molotov: FIRE.radius, thorns: THORNS.radius,
  keg: KEG.radius, disc: DISC.radius, strike: STRIKE.radius, slam: SLAM.radius, cloud: SMOKE.radius, blizzard: BLIZZARD.radius, revive: SANCTUM.radius, drum: DRUM.radius, lockdown: LOCK.radius, wire: WIRE.span, turret: 0.7,
};
/** Room a machine needs to stand: how wide to each side and how high. */
const BULK = { turret: [0.35, 1.1], drum: [0.4, 0.9], lockdown: [0.45, 1.3] };

const spot = (o, d, l) => { const x = clampX(o[0] + d[0] * l), z = clampZ(o[2] + d[2] * l), y = Math.max(0.1, o[1] + d[1] * l); return { x: cm(x), y: floorAt(x, y, z), z: cm(z) }; };
/** Spot on the ground somebody looks at, at most `reach` metres away. A skill that puts up a machine takes the closest one it fits on. */
export function aimed(o, d, reach, id = '') {
  let l = Math.min(reach, rayWorld(o, d, reach) - 0.3), at = spot(o, d, l);
  const [r, h] = BULK[id] ?? [];
  while (r && l > 0.6 && overlaps(at.x, at.y + 0.05, at.z, h, r)) at = spot(o, d, l -= 0.3);
  return at;
}

/** Speed with which something falling at `grav` gets from one point to another in `time` seconds. */
export const between = (from, to, time, grav) => to.map((c, i) => (c - from[i]) / time + (i === 1 ? grav * (time + NADE_DT) / 2 : 0));

/** Horizontal speed of a throw to the thrower's own feet, and which share of the full speed is left for it at the end of the reach. */
const NEAR = 11, FAR = 0.79;
/** Seconds a throw without an impact fuse still lies there after it came down. */
const REST = 0.7;
/**
 * How to throw something so that it comes down on the very point somebody looks at: {v, fuse}.
 * Looking further than the arm reaches, or into the sky, throws with full strength; the higher the look, the steeper.
 */
export function toss(kind, o, d) {
  const c = PROJ[kind], { near = NEAR } = c, l = Math.hypot(...d) || 1, way = d.map((k) => k / l);
  if (!c.reach) return { v: way.map((k, i) => k * c.speed + (i === 1 ? c.up ?? 0 : 0)), fuse: c.fuse };
  // What goes off in the air needs no ground to aim at.
  const hit = rayWorld(o, way, 200), far = c.bursts ? Math.min(hit, c.reach) : hit, to = way.map((k, i) => o[i] + k * far), flat = Math.hypot(way[0], way[2]) * far;
  if (far >= 200 || flat > c.reach + 0.01) {
    const h = Math.hypot(way[0], way[2]) || 1, steep = Math.min(1.45, 0.66 + 0.6 * Math.max(0, Math.asin(way[1]))), s = Math.cos(steep) * c.speed / h;
    return { v: [way[0] * s, Math.sin(steep) * c.speed, way[2] * s], fuse: c.fuse };
  }
  if (c.bursts && way[1] < 0.1) to[1] += c.bursts;
  const time = Math.max(0.12, flat / (near + (c.speed * FAR - near) * flat / c.reach));
  return { v: between(o, to, time, c.grav), fuse: c.impact ? c.fuse : c.bursts ? time : time + REST };
}

/** The whole way of a throw: points along it, and the places where it goes off, of which something that bounces has several. */
export function flight(kind, o, d) {
  const c = PROJ[kind], { v, fuse } = toss(kind, o, d), n = { p: [...o], v: [...v] }, path = [[...o]], stops = [];
  let left = c.bounces ?? 0, steps = Math.round(fuse / NADE_DT), falling = false;
  for (let i = 1; i <= steps; i++) {
    const touched = stepNade(n, c.grav, !!c.bounces);
    if (i % 2 === 0) path.push([...n.p]);
    if (c.falls && !falling && (touched || i === steps)) { falling = true; n.v = [0, -c.falls, 0]; steps = i + 90; continue; }
    if (touched && c.impact) { stops.push([...n.p]); path.push([...n.p]); if (left-- <= 0) return { path, stops }; }
  }
  path.push([...n.p]);
  return { path, stops: [...stops, n.p] };
}
