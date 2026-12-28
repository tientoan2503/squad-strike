// What ultimates go on doing after the key was pressed. How they are charged is in charge.js.
import { AGENTS, BEATS, COMBO, DRUM, LOCK, PROJ, SANCTUM, SURGE, VEIL, VOLCANO, XRAY } from '../shared/config.js';
import { lineOfSight } from '../shared/map.js';
import { between } from '../shared/aim.js';
import { r2 } from './room.js';
import { clampX, clampZ, chest, flat, floorAt } from './space.js';
import { push } from './status.js';

const spot = (p) => [p.x, p.y, p.z].map(r2);

/** Every tick, for everybody alive. */
export function reign(room, p, now) {
  if (p.veiled && !room.has(p, 'phase', now)) emerge(room, p, now);
  if (room.has(p, 'pierce', now) && now >= (p.lookAt ?? 0)) {
    p.lookAt = now + XRAY.every;
    show(room, p, room.foes(p).filter(([q]) => flat(p, q) < XRAY.reach), XRAY.seen);
  }
}
/** Lets one player alone see somebody through walls. */
export function show(room, p, foes, dur) { if (foes.length) room.send(p, { t: 'mark', ids: foes.map(([q]) => q.id), dur }); }

/** Shade steps out of the shadows: they burst, and her first shot is a heavy one. */
function emerge(room, p, now) {
  p.veiled = false;
  room.cast({ t: 'boom', id: 0, kind: 'veil', p: spot(p), r: VEIL.radius });
  room.give(p, 'edge', VEIL.hold, now);
  for (const [q] of room.foes(p)) if (flat(p, q) < VEIL.radius && lineOfSight(chest(p), chest(q))) room.afflict(q, 'dark', VEIL.dark, now);
}

/** A kill keeps the lightning going. */
export function surge(room, p, now) {
  if (room.has(p, 'storm', now)) room.give(p, 'storm', Math.min(SURGE.most, p.buffs.storm - now + SURGE.kill), now);
}

/** Three beats through walls, each stronger than the last. */
export function drumroll(room, p, now) {
  BEATS.list.forEach(([radius, daze, force], n) => room.timers.push({ at: now + 100 + n * BEATS.every, run: (t) => {
    if (!p.alive) return;
    room.cast({ t: 'beat', id: p.id, p: spot(p), r: radius, n });
    for (const [q] of room.foes(p)) {
      const l = flat(p, q);
      if (l > radius || Math.abs(q.y - p.y) > DRUM.radius) continue;
      room.afflict(q, 'daze', daze, t);
      push(room, q, [(q.x - p.x) / (l || 1) * force, 3, (q.z - p.z) / (l || 1) * force], t);
    }
  } }));
}

/** The blossom heals everyone of its side. */
export function sanctum(room, e, now) {
  if (now < (e.next ?? 0)) return;
  e.next = now + 500;
  for (const q of room.allies(e.owner)) if (q.alive && flat(q, e) < SANCTUM.radius && q.hp < AGENTS[q.agent].hp) room.healUp(q, SANCTUM.heal / 2);
}
/** Whether a blossom lifts up somebody who was about to go down in it. It does so once for each. */
export function risen(room, q, now) {
  const e = room.ents.find((e) => e.kind === 'sanctum' && !e.risen.has(q.id) && flat(q, e) < SANCTUM.radius && Math.abs(q.y - e.y) < 4 && room.allies(e.owner).includes(q));
  if (!e) return false;
  e.risen.add(q.id);
  q.hp = AGENTS[q.agent].hp;
  q.protectUntil = now + SANCTUM.protect;
  room.cleanse(q);
  room.give(q, 'ward', COMBO.ward, now);
  room.cast({ t: 'risen', id: q.id, p: spot(q) });
  return true;
}

/** Hurls burning rocks around itself, every other one at an enemy close by. */
export function volcano(room, e, now) {
  if (now < e.next) return;
  e.next += VOLCANO.every;
  const near = e.n++ % 2 ? room.foes(e.owner).map(([q]) => q).filter((q) => flat(q, e) < VOLCANO.hunt) : [], q = near[Math.floor(Math.random() * near.length)];
  const a = Math.random() * 7, r = q ? Math.random() * 1.6 : VOLCANO.near + Math.random() * (VOLCANO.far - VOLCANO.near), c = q ?? e;
  const x = clampX(c.x + Math.cos(a) * r), z = clampZ(c.z + Math.sin(a) * r), from = [e.x, e.y + 1.6, e.z];
  room.launch(e.owner, 'ember', from, null, now, { v: between(from, [x, floorAt(x, e.y + 3, z), z], 0.9 + Math.random() * 0.5, PROJ.ember.grav), fuse: PROJ.ember.fuse });
}

/** Iron falls on everything in the zone: guns, skills, feet and machines. */
export function lockdown(room, e, machines, now) {
  for (const [q] of room.foes(e.owner)) {
    if (flat(q, e) >= LOCK.radius) continue;
    room.afflict(q, 'lock', LOCK.dur * 1000, now);
    room.afflict(q, 'slow', LOCK.dur * 1000, now);
  }
  for (const k of [...room.ents]) if (machines.includes(k.kind) && room.foreign(e.owner, k) && flat(k, e) < LOCK.radius) room.drop(k, 1);
}
