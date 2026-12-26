// Everything that stands on the field: what it does each tick and what happens when it breaks.
import { BLIZZARD, BUG, COMBO, DECOY, DISC, DRILL, DRUM, FIRE, GLOOM, KEG, MAGNET, SMOKE, THORNS, TICK_MS, TURRET, WIRE } from '../shared/config.js';
import { nearestOn, wireEnds } from '../shared/hit.js';
import { lineOfSight, overlaps } from '../shared/map.js';
import { chase, dir } from './bots.js';
import { passive, r2 } from './room.js';
import { ahead, apart, chest, flat, floorAt } from './space.js';
import { leeched, struck, warm } from './combo.js';
import { ignite, jam, push } from './status.js';
import { orb } from './charge.js';
import { hawk } from './hawk.js';
import { lockdown, sanctum, show, volcano } from './ultimate.js';

/** Ground areas: how far they reach, what they do each quarter second, and whether the owner is hurt too. cut: damage for each metre walked. */
const ZONES = {
  fire: { r: FIRE.radius, dps: FIRE.dps, name: 'molotov', self: true, hot: true },
  thorns: { r: THORNS.radius, cut: THORNS.cut, slow: true, leech: true },
  smoke: { r: SMOKE.radius, dps: 0, slow: true, tall: 3 },
  blizzard: { r: BLIZZARD.radius, dps: BLIZZARD.dps, slow: true, freeze: true, tall: 6 },
};
const inside = (e, zone, q) => flat(q, e) <= zone.r && q.y - e.y <= (zone.tall ?? 1.3) && q.y - e.y >= -1.3;

/** Metres someone has moved in the last quarter second. */
const walked = (q) => { const from = q.hist.at(-5) ?? q.hist[0] ?? q; return Math.min(3, flat(q, from)); };
/** Machines an electric pulse destroys. */
const ELECTRIC = ['shield', 'turret', 'wire', 'bug', 'lock', 'drum', 'owl', 'hawk', 'decoy', 'magnet', 'disc'];

const STEP = { turret, bug, decoy, drum, wire, gloom, drill, orb, hawk, sanctum, volcano };
/** What happens when the time of something runs out. */
const OVER = { lock: (room, e, now) => lockdown(room, e, ELECTRIC, now), magnet: yank, disc: pulse };

export function stepEnt(room, e, now) {
  if (!room.ents.includes(e)) return; // Something earlier in this tick destroyed it.
  if (now >= e.until) {
    room.drop(e, e.kind === 'lock' ? 2 : 0);
    OVER[e.kind]?.(room, e, now);
    return;
  }
  if (ZONES[e.kind]) area(room, e, ZONES[e.kind], now);
  STEP[e.kind]?.(room, e, now);
}
/** Someone shot it to pieces, or an explosion did. */
export function broken(room, e, by, now) {
  if (e.kind === 'keg') { explode(room, e, by, KEG.radius, KEG.dmg, now); return; }
  room.drop(e, 1);
  if (e.kind === 'decoy') room.afflict(by, 'dark', DECOY.dark, now);
}

function area(room, e, zone, now) {
  if (now < (e.next ?? 0)) return;
  e.next = now + 250;
  const p = e.owner;
  // Only whoever called the storm can see through it.
  if (e.kind === 'blizzard') show(room, p, room.foes(p).filter(([q]) => inside(e, zone, q)), BLIZZARD.seen);
  if (zone.hot && p.alive && passive(p) === 'bandolier' && inside(e, zone, p)) warm(room, p, now);
  for (const q of [...room.players.values()]) {
    if (!q.alive || (q === p ? !zone.self : !room.hostile(p, q)) || (zone.hot && passive(q) === 'bandolier') || !inside(e, zone, q)) continue;
    if (zone.slow) { room.afflict(q, 'slow', 600, now); struck(room, p, q, e.kind, now); }
    if (zone.freeze) freeze(room, q, now);
    if (zone.hot && q !== p) ignite(room, q, p, zone.name, COMBO.burn, now);
    const hp = q.hp;
    room.damage(q, p, zone.cut ? Math.round(walked(q) * zone.cut) : zone.dps / 4, zone.name ?? e.kind, false, now);
    if (zone.leech) leeched(room, p, hp - q.hp, now);
  }
  if (zone.hot) for (const k of room.ents.filter((k) => k.kind === 'keg' && inside(e, zone, k))) room.hurtEnt(k, k.hp, p, now);
}
/** Too long in the snow storm without a break freezes people to the spot. */
function freeze(room, q, now) {
  const c = q.chill, on = c && now - c.last < 500 ? c.on + now - c.last : 0, solid = on >= BLIZZARD.freeze;
  q.chill = { on: solid ? 0 : on, last: now };
  if (solid) room.afflict(q, 'snare', BLIZZARD.hold, now);
}
function explode(room, e, by, radius, dmg, now) {
  const at = [e.x, e.y + 0.15, e.z];
  room.drop(e);
  room.cast({ t: 'boom', id: 0, kind: e.kind, p: at.map(r2), r: radius });
  room.blast(by, at, radius, dmg, e.kind, now);
}
function yank(room, e, now) {
  room.cast({ t: 'boom', id: 0, kind: 'yank', p: [e.x, e.y + 0.1, e.z], r: e.radius });
  for (const [q] of room.foes(e.owner)) {
    const l = flat(q, e);
    if (l > e.radius || Math.abs(q.y - e.y) > 3 || now < q.protectUntil || !lineOfSight([e.x, e.y + 0.6, e.z], chest(q))) continue;
    const v = Math.min(MAGNET.top, l * MAGNET.pull) / (l || 1);
    push(room, q, [(e.x - q.x) * v, 3.5, (e.z - q.z) * v], now);
    struck(room, e.owner, q, 'yank', now);
  }
}

/** Holds whoever walks into it and gives them away. */
function wire(room, e, now) {
  if (now < e.at + WIRE.arm) return;
  const [a, b] = wireEnds(e);
  for (const [q] of room.foes(e.owner)) {
    // People cover up to a metre between two ticks, so the way they came counts too.
    const from = q.hist.at(-1) ?? q, caught = [0, 0.5, 1].some((k) => {
      const p = [from.x + (q.x - from.x) * k, a[1], from.z + (q.z - from.z) * k], c = nearestOn(a, b, p);
      return Math.hypot(c[0] - p[0], c[2] - p[2]) < 0.42 && q.y < a[1] && q.y > a[1] - 1.6;
    });
    if (!caught || !room.afflict(q, 'snare', WIRE.hold, now)) continue;
    room.cast({ t: 'boom', id: 0, kind: 'wire', p: [q.x, a[1], q.z].map(r2), r: 1.6 });
    room.reveal(e.owner, [q.id], WIRE.seen, now);
    room.drop(e);
    return;
  }
}
/** Darkness rolls straight on, walls or not, and gets into the eyes of everyone it passes. */
function gloom(room, e, now) {
  const from = e.far ?? 0;
  e.far = GLOOM.speed * (now - e.at) / 1000;
  for (const [q] of room.foes(e.owner)) {
    const { along, side } = ahead(e, e.yaw, q);
    if (along < from - 0.8 || along > e.far || side > GLOOM.half || Math.abs(q.y - e.y) > GLOOM.tall || e.hit.has(q)) continue;
    e.hit.add(q);
    room.afflict(q, 'dark', GLOOM.dark, now);
  }
}
/** The owner's side shoots and reloads faster near the drum. */
function drum(room, e, now) {
  if (now < e.next) return;
  e.next = now + 500;
  for (const q of room.allies(e.owner)) if (q.alive && apart(q, e) < DRUM.radius) room.give(q, 'drum', 750, now);
}
/** Fire comes out behind the wall in bursts. */
function drill(room, e, now) {
  if (now < e.next || !e.left) return;
  e.left--;
  e.next += DRILL.gap;
  room.cast({ t: 'boom', id: 0, kind: 'drill', p: e.to, r: DRILL.radius, d: e.dir });
  room.blast(e.owner, e.to, DRILL.radius, DRILL.dmg, 'drill', now);
}
/** The disc goes off: machines of the other side fall apart and people lose their skills for a while, walls or not. */
function pulse(room, e, now) {
  const p = e.owner;
  room.cast({ t: 'boom', id: 0, kind: 'disc', p: [e.x, e.y + DISC.h / 2, e.z].map(r2), r: DISC.radius });
  for (const k of [...room.ents]) if (ELECTRIC.includes(k.kind) && room.foreign(p, k) && apart(k, e) <= DISC.radius) room.drop(k, 1);
  for (const [q] of room.foes(p)) {
    if (apart(q, e) > DISC.radius) continue;
    if (room.has(q, 'adrenaline', now)) room.endBuff(q, 'adrenaline');
    jam(room, q, DISC.jam, now);
    struck(room, p, q, 'disc', now);
  }
}
function turret(room, e, now) {
  if (now < e.next) return;
  const p = e.owner, o = [e.x, e.y + 0.95, e.z];
  let foe = null, fd = TURRET.range, weak = false;
  for (const [q] of room.foes(p)) {
    // Whoever the robot found comes first, and from further away.
    const d = flat(q, e), frail = room.under(q, 'frail', now);
    if ((frail === weak ? d < fd : frail && d < COMBO.sight) && room.sees(o, chest(q), p)) { foe = q; fd = d; weak = frail; }
  }
  e.next = now + TURRET.every / (weak ? 2 : 1);
  if (!foe) return;
  const j = () => (Math.random() - 0.5) * 0.05;
  const yaw = Math.atan2(-(foe.x - e.x), -(foe.z - e.z)), pitch = Math.atan2(foe.y + 1.1 - o[1], fd);
  const r = room.trace(p, o, dir(yaw + j(), pitch + j()), room.foes(p)), v = dir(yaw, pitch);
  room.cast({ t: 'tshot', id: e.id, e: [...o.map((c, i) => r2(c + v[i] * r.dist)), r.kind] });
  if (r.ent) room.hurtEnt(r.ent, TURRET.dmg, p, now);
  if (r.hit) room.damage(r.hit, p, TURRET.dmg, 'turret', false, now);
}

/** Takes one step along the ground. Returns false when something is in the way. */
function walk(e, dx, dz, h, r) {
  const x = e.x + dx, z = e.z + dz;
  if (overlaps(x, e.y + 0.4, z, h, r)) return false;
  e.x = x;
  e.z = z;
  e.y = floorAt(x, e.y + 0.45, z);
  e.yaw = Math.atan2(-dx, -dz);
  return true;
}
/** A copy of its owner that runs straight on until something stops it. */
function decoy(room, e) {
  const k = DECOY.speed * TICK_MS / 1000;
  walk(e, -Math.sin(e.yaw) * k, -Math.cos(e.yaw) * k, DECOY.h - 0.4, DECOY.r);
}
/** The hunting robot: runs along the ground to the closest enemy it can reach. */
function bug(room, e, now) {
  const [q] = room.foes(e.owner).map(([q]) => q).sort((a, b) => flat(a, e) - flat(b, e));
  if (!q) return;
  if (apart(q, e) < BUG.trigger && now > e.at + 400) { explode(room, e, e.owner, BUG.radius, BUG.dmg, now); return; }
  const [dx, dz] = chase(e, q, BUG.speed, now);
  if ((dx || dz) && !walk(e, dx, dz, 0.3, 0.18)) e.think = 0;
}
