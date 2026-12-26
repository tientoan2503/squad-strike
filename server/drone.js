// Strix's owl. Its owner steers it and sees through its eyes, while their own body stands where they left it.
import { OWL } from '../shared/config.js';
import { chase } from './bots.js';
import { isVec, r2, r3 } from './room.js';
import { apart, chest, eyeOf, fits, floorAt } from './space.js';

const free = (x, y, z) => fits(x, y, z, OWL.h, OWL.r);
const head = (e) => [e.x, e.y + OWL.h / 2, e.z];

export function takeOff(room, p, s, ahead, now) {
  const [x0, y0, z0] = eyeOf(p), k = free(x0 + ahead.x, y0, z0 + ahead.z) ? 1 : 0, y = r2(y0 - 0.1);
  p.pilot = room.deploy(p, 'owl', { x: r2(x0 + ahead.x * k), y, z: r2(z0 + ahead.z * k) }, s.dur, now, { hp: OWL.hp, yaw: r3(p.yaw), pitch: 0, dart: true, top: y + OWL.high, budget: 1, movedAt: now });
}
export function land(room, p) { if (p.pilot) room.drop(p.pilot); }

/** Accepts a place the owner's machine flew the owl to, or calls it back to where it was. */
export function fly(room, p, { x, y, z, yaw, pitch }, now) {
  const e = p.pilot;
  if (!e || ![x, y, z, yaw, pitch].every(Number.isFinite)) return;
  e.budget = Math.min(2.5 * room.slack, e.budget + OWL.speed * 1.2 * Math.max(0, now - e.movedAt) / 1000);
  e.movedAt = now;
  const way = Math.hypot(x - e.x, y - e.y, z - e.z);
  if (way > e.budget || y > e.top || !free(x, y, z)) { room.send(p, { t: 'back', x: e.x, y: e.y, z: e.z }); return; }
  e.budget -= way;
  Object.assign(e, { x, y, z, yaw, pitch });
}

/** The owl carries one dart. Whoever it hits is given away again and again. */
export function dart(room, p, d, at, now) {
  const e = p.pilot, l = isVec(d) && Math.hypot(...d);
  if (!e?.dart || !l) return;
  e.dart = false;
  const o = head(e), v = d.map((c) => c / l), r = room.trace(p, o, v, room.foes(p, room.rewind(at, now))), reach = Math.min(OWL.range, r.dist), q = r.dist <= OWL.range ? r.hit : null;
  room.cast({ t: 'dart', id: p.id, a: o.map(r2), b: o.map((c, i) => r2(c + v[i] * reach)), hit: q?.id ?? 0 });
  if (!q) return;
  for (let i = 0; i < OWL.marks; i++) room.timers.push({ at: now + i * OWL.every, run: (t) => { if (q.alive) room.reveal(p, [q.id], OWL.seen, t); } });
  room.afflict(q, 'seen', OWL.marks * OWL.every, now);
}

/** What a bot does with the owl: look for the nearest enemy, mark them and come back. */
export function steer(room, p, now) {
  const e = p.pilot, foes = room.foes(p).map(([q]) => q), [q] = foes.sort((a, b) => apart(a, e) - apart(b, e));
  p.f = 0;
  if (!q || foes.some((f) => apart(f, p) < 12 && room.sees(eyeOf(p), chest(f)))) { land(room, p); return; }
  if (apart(q, e) < 26 && room.sees(head(e), chest(q))) {
    e.aimAt ??= now + 450;
    if (now < e.aimAt) return;
    dart(room, p, chest(q).map((c, i) => c - head(e)[i]), now, now);
    land(room, p);
    return;
  }
  e.aimAt = undefined;
  const [dx, dz] = chase(e, q, OWL.speed, now), y = Math.min(e.top, floorAt(e.x + dx, e.y, e.z + dz) + 1.9);
  if (!free(e.x + dx, y, e.z + dz)) { e.think = 0; return; }
  Object.assign(e, { x: e.x + dx, y, z: e.z + dz, yaw: Math.atan2(-dx, -dz) });
}
