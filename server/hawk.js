// Falcon's hawk. It flies to wherever its owner looks while they go on running and shooting, and dives when called.
import { HAWK, TICK_MS } from '../shared/config.js';
import { rayWorld } from '../shared/map.js';
import { dir } from './bots.js';
import { r2, r3 } from './room.js';
import { aimed, apart, chest, eyeOf, fits, flat, floorAt } from './space.js';

const STEP = TICK_MS / 1000;
/** How close to the called spot an enemy has to be for the hawk to pick them instead. */
const PREY = 7;
const head = (e) => [e.x, e.y + HAWK.h / 2, e.z];
const free = (x, y, z) => fits(x, y, z, HAWK.h, HAWK.r);

export function release(room, p, s, ahead, now) {
  const [x, y, z] = eyeOf(p), k = free(x + ahead.x, y, z + ahead.z) ? 1 : 0;
  room.deploy(p, 'hawk', { x: r2(x + ahead.x * k), y: r2(y), z: r2(z + ahead.z * k) }, s.dur, now, { hp: HAWK.hp, yaw: r3(p.yaw), next: now });
}
/** Sends it down on the spot its owner looks at, or on an enemy found close by. */
export function swoop(room, p, e, o, d, now) {
  if (e.prey || e.dive) return;
  const at = aimed(o, d, HAWK.reach), near = (q) => flat(q, at);
  e.prey = room.foes(p).map(([q]) => q).filter((q) => near(q) < PREY && room.under(q, 'seen', now)).sort((a, b) => near(a) - near(b))[0];
  e.dive = at;
  e.until = now + 1500;
  room.cast({ t: 'swoop', id: e.id });
}

/** Moves it as far as it gets this tick towards a point; around corners by keeping whichever way is still free. */
function glide(e, [x, y, z], speed, ghost = false) {
  const v = [x - e.x, y - e.y, z - e.z], l = Math.hypot(...v), k = Math.min(1, speed * STEP / (l || 1)), [dx, dy, dz] = v.map((c) => c * k);
  if (Math.hypot(dx, dz) > 0.05) e.yaw = Math.atan2(-dx, -dz);
  for (const [mx, my, mz] of [[dx, dy, dz], [0, speed * STEP * 0.7, 0], [dx, 0, 0], [0, 0, dz], [0, dy, 0]]) {
    if (!ghost && !free(e.x + mx, e.y + my, e.z + mz)) continue;
    Object.assign(e, { x: e.x + mx, y: e.y + my, z: e.z + mz });
    break;
  }
  return l;
}
export function hawk(room, e, now) {
  const p = e.owner;
  if (!p.alive) { room.drop(e, 1); return; }
  if (e.dive) {
    if (e.prey?.alive) e.dive = { x: e.prey.x, y: e.prey.y, z: e.prey.z };
    // The spot was in plain sight of the owner, so nothing solid counts on the way down.
    if (glide(e, [e.dive.x, e.dive.y + 0.4, e.dive.z], HAWK.dive, true) > HAWK.dive * STEP) return;
    const at = [e.dive.x, e.dive.y + 0.1, e.dive.z].map(r2);
    room.drop(e);
    room.cast({ t: 'boom', id: 0, kind: 'swoop', p: at, r: HAWK.radius });
    room.blast(p, at, HAWK.radius, HAWK.dmg, 'swoop', now);
    room.reveal(p, room.foes(p).filter(([q]) => flat(q, e.dive) < HAWK.radius).map(([q]) => q.id), HAWK.caught, now);
    return;
  }
  const o = eyeOf(p), d = dir(p.yaw, p.pitch), l = Math.max(2, Math.min(HAWK.reach, rayWorld(o, d, HAWK.reach) - 0.6)), to = o.map((c, i) => c + d[i] * l);
  glide(e, [to[0], Math.min(14, Math.max(to[1], floorAt(...to) + HAWK.high)), to[2]], HAWK.speed);
  if (now < e.next) return;
  e.next = now + HAWK.every;
  const ids = room.foes(p).filter(([q]) => apart(q, e) < HAWK.sight && room.sees(head(e), chest(q))).map(([q]) => q.id);
  if (ids.length) room.reveal(p, ids, HAWK.seen, now);
}
