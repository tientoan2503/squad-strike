// The moment a skill is used. What it leaves on the field lives in field.js, what it does to people in status.js.
import { AGENTS, BLAZE, BUG, COMBO, DECOY, DISC, DRILL, DRUM, ECHO, F, GLOOM, KEG, LANCE, LOCK, MAGNET, PLAYER, PROJ, QUAKE, SEED, SHIELD, SLAM, STRIKE, THORNS, TURRET, VOLCANO, WIRE } from '../shared/config.js';
import { lineOfSight, overlaps, rayShot, rayWorld } from '../shared/map.js';
import { dir } from './bots.js';
import { passive, r2, r3 } from './room.js';
import { ahead as seenFrom, aimed, apart, behind, chest, clampX, clampZ, eyeOf, flat, floorAt, toward } from './space.js';
import { nearDrum, struck } from './combo.js';
import { land, takeOff } from './drone.js';
import { release, swoop } from './hawk.js';
import { mend, rest } from './mend.js';
import { push, tie } from './status.js';
import { softly } from './fall.js';
import { drumroll } from './ultimate.js';

/** Skills that carry their user somewhere: no use while the feet are held. */
const MOVES = ['dash', 'jet', 'grapple', 'drift'];

/** p: who, s: the skill, o and d: where from and which way they look, ahead: the same on the ground, k: how long the key was held, 0..1. Returning false means there was no room for it. */
const USE = {
  adrenaline: self, storm: self,
  bolt: launch, molotov: launch, flash: launch, thorns: launch, magnet: launch, rocket: launch, disc: launch, lance: launch, keg: launch,
  dash(room, p, { s, now }) { leap(room, p, { now }); softly(p, now + s.dur * 1000 + 100); },
  pierce: arm, feather: arm,

  gloom(room, p, { now }) { room.deploy(p, 'gloom', { x: r2(p.x), y: r2(p.y), z: r2(p.z) }, GLOOM.reach / GLOOM.speed, now, { yaw: r3(p.yaw), hit: new Set() }); },
  phase(room, p, { s, now }) { room.cleanse(p); room.give(p, 'phase', s.dur * 1000, now); p.veiled = true; },
  decoy(room, p, { s, now }) { room.deploy(p, 'decoy', room.spot(p, 0.8), s.dur, now, { hp: DECOY.hp, yaw: r3(p.yaw) }); },

  owl(room, p, { s, ahead, now }) { takeOff(room, p, s, ahead, now); },
  wire(room, p, { s, o, d, ahead, now }) {
    only(room, p, 'wire', WIRE.max - 1);
    const at = aimed(o, d, s.reach), reach = (k) => r2(Math.min(WIRE.span, rayWorld([at.x, at.y + WIRE.high, at.z], [-ahead.z * k, 0, ahead.x * k], WIRE.span)));
    room.deploy(p, 'wire', at, s.dur, now, { hp: 1, yaw: r3(p.yaw), span: [reach(-1), reach(1)] });
  },
  grapple(room, p, { s, o, d, now }) {
    const r = rayShot(o, d, s.reach + 1);
    if (r > s.reach || r < 2.5) return false;
    p.freeUntil = now + 2200;
    p.freeCap = r + 8;
    softly(p, now + (r / s.speed) * 1000 + 250);
    p.budget = r + 6;
  },

  jet(room, p, { now }) { leap(room, p, { now }); p.wing = now + WING; },
  hawk(room, p, { s, ahead, now }) { release(room, p, s, ahead, now); },
  /** Each missile picks one of the enemies whose place is known and follows them until shortly before it lands. */
  strike(room, p, { s, o, d, now }) {
    const c = aimed(o, d, s.reach), prey = room.foes(p).map(([q]) => q).filter((q) => room.under(q, 'seen', now) && flat(p, q) < s.reach).sort((a, b) => flat(a, c) - flat(b, c)).slice(0, STRIKE.count);
    for (let i = 0; i < STRIKE.count; i++) room.timers.push({ at: now + STRIKE.delay + i * STRIKE.gap - STRIKE.lock, run: (t) => {
      const q = prey.length ? prey[i % prey.length] : null, a = Math.random() * 7, r = q || !i ? 0 : Math.sqrt(Math.random()) * STRIKE.spread, to = q?.alive ? q : c;
      const x = r2(clampX(to.x + Math.cos(a) * r)), z = r2(clampZ(to.z + Math.sin(a) * r)), y = floorAt(x, 30, z);
      room.cast({ t: 'strike', by: p.id, team: p.team, x, y, z, dur: STRIKE.lock });
      // Missiles come from above, so roofs protect whoever is inside.
      room.timers.push({ at: t + STRIKE.lock, run: (t) => {
        const pos = [x, r2(y + 0.05), z];
        room.cast({ t: 'boom', id: 0, kind: 'strike', p: pos, r: STRIKE.radius });
        room.blast(p, pos, STRIKE.radius, STRIKE.dmg, 'strike', t);
      } });
    } });
  },
  shield(room, p, { s, ahead, now }) {
    room.deploy(p, 'shield', { x: r2(p.x + ahead.x * SHIELD.dist), y: r2(p.y), z: r2(p.z + ahead.z * SHIELD.dist) }, s.dur, now, { yaw: r3(p.yaw) });
  },
  slam(room, p, { s, o, d, now }) {
    const to = aimed(o, d, s.reach), l = flat(p, to), steps = room.has(p, 'bulwark', now) ? Math.max(1, Math.ceil(l / SLAM.gap)) : 1, hit = new Set();
    for (let i = 1; i <= steps; i++) {
      const k = i / steps, x = r2(p.x + (to.x - p.x) * k), z = r2(p.z + (to.z - p.z) * k), at = k === 1 ? to : { x, y: floorAt(x, o[1] + (to.y - o[1]) * k, z), z };
      const wait = SLAM.delay + (i - 1) * SLAM.run;
      room.cast({ t: 'rift', by: p.id, p: [at.x, at.y, at.z], r: SLAM.radius, dur: wait });
      room.timers.push({ at: now + wait, run: (t) => erupt(room, p, at, hit, steps > 1, t) });
    }
  },
  bulwark(room, p, { s, now }) {
    room.give(p, 'bulwark', s.dur * 1000, now);
    room.armorUp(p, s.armor, s.dur * 1000, now);
    room.cleanse(p);
  },

  turret(room, p, { s, o, d, now }) { only(room, p, 'turret'); room.deploy(p, 'turret', aimed(o, d, s.reach, s.id), s.dur, now, { hp: TURRET.hp, yaw: r3(p.yaw), next: now + 700 }); },
  bug(room, p, { s, now }) { room.deploy(p, 'bug', room.spot(p, 1), s.dur, now, { hp: BUG.hp, yaw: r3(p.yaw), path: [], think: 0 }); },
  lockdown(room, p, { s, o, d, now }) { only(room, p, 'lock'); room.deploy(p, 'lock', aimed(o, d, s.reach, s.id), s.dur, now, { hp: LOCK.hp }); },

  drill(room, p, { o, d, now }) {
    const hole = behind(o, d, DRILL.reach, DRILL.thick, DRILL.out);
    if (!hole) return false;
    const [x, y, z] = hole.at.map(r2);
    room.deploy(p, 'drill', { x, y, z }, (DRILL.delay + DRILL.count * DRILL.gap) / 1000, now, { to: hole.to, dir: hole.dir, next: now + DRILL.delay, left: DRILL.count });
  },

  cloud(room, p, { s, o, d, now }) { room.deploy(p, 'smoke', aimed(o, d, s.reach), s.dur, now); },
  drift(room, p, { s, o, d, now }) {
    const [to] = room.ents.filter((e) => (e.kind === 'smoke' || e.kind === 'blizzard') && e.by === p.id).map((e) => ({ e, ...toward(o, d, [e.x, e.y + 1.3, e.z]) }))
      .filter((c) => c.l < s.reach && c.dot > 0.9).sort((a, b) => b.dot - a.dot);
    const at = to && standing(to.e, 2.6);
    if (!at) return false;
    room.cast({ t: 'blink', id: p.id, a: [p.x, p.y, p.z].map(r2), b: at.map(r2) });
    room.place(p, at, now);
  },
  blizzard(room, p, { s, o, d, now }) { room.deploy(p, 'blizzard', aimed(o, d, s.reach), s.dur, now); },

  heal(room, p, { s, now }) { return mend(room, p, s, now); },
  ward(room, p, { s, o, d, now }) {
    const [to] = room.allies(p).filter((q) => q !== p && q.alive).map((q) => ({ q, ...toward(o, d, chest(q)) }))
      .filter((c) => c.l < s.reach && c.dot > 0.95 && lineOfSight(o, chest(c.q))).sort((a, b) => b.dot - a.dot);
    const q = to?.q ?? p;
    room.give(q, 'ward', s.dur * 1000, now);
    room.cast({ t: 'bond', id: p.id, to: q.id, a: chest(p).map(r2), b: [q.x, q.y, q.z].map(r2) });
  },
  /** Teammates already down stand up in it at once; whoever goes down later does so in ultimate.js. */
  revive(room, p, { s, o, d, now }) {
    const at = aimed(o, d, s.reach), e = room.deploy(p, 'sanctum', at, s.dur, now, { risen: new Set() });
    for (const q of room.allies(p)) {
      const to = !q.alive && standing(at, 4, 1.1, [at.x, at.y + 1.2, at.z]);
      if (!to) continue;
      e.risen.add(q.id);
      room.spawn(q, now, { x: r2(to[0]), y: to[1], z: r2(to[2]) });
      room.give(q, 'ward', COMBO.ward, now);
    }
  },

  drum(room, p, { s, o, d, now }) { only(room, p, 'drum'); room.deploy(p, 'drum', aimed(o, d, s.reach, s.id), s.dur, now, { hp: DRUM.hp, yaw: r3(p.yaw), next: now + 700 }); },
  quake(room, p, { now, k }) {
    const from = { x: p.x, y: p.y, z: p.z }, { yaw } = p, half = QUAKE.half * (nearDrum(room, p) ? COMBO.reach : 1), hit = new Set();
    const reach = QUAKE.near + (QUAKE.far - QUAKE.near) * k, steps = Math.ceil(reach / 4), long = reach / steps;
    room.cast({ t: 'quake', by: p.id, p: [p.x, p.y, p.z].map(r2), yaw: r3(yaw), half, reach: r2(reach) });
    for (let i = 0; i < steps; i++) room.timers.push({ at: now + QUAKE.delay + i * long / QUAKE.speed * 1000, run: (t) => {
      for (const [q] of room.foes(p)) {
        const { along, side } = seenFrom(from, yaw, q);
        if (hit.has(q) || along < i * long - 0.5 || along > (i + 1) * long || side > half || Math.abs(q.y - from.y) > QUAKE.tall) continue;
        hit.add(q);
        room.afflict(q, 'daze', QUAKE.stun, t);
        room.damage(q, p, QUAKE.dmg, 'quake', false, t);
      }
    } });
  },
  echo(room, p, { s, now }) {
    room.give(p, 'echo', s.dur * 1000, now);
    for (let at = 0; at < s.dur * 1000; at += ECHO.every) room.timers.push({ at: now + at, run: (t) => {
      if (!room.has(p, 'echo', t)) return;
      room.cast({ t: 'pulse', id: p.id, p: [p.x, p.y, p.z].map(r2), reach: s.radius });
      const heard = room.foes(p).filter(([q]) => apart(p, q) < s.radius && q.f & F.MOVING && !(q.f & F.CROUCH) && passive(q) !== 'silent').map(([q]) => q.id);
      if (heard.length) room.reveal(p, heard, ECHO.seen, t);
    } });
  },
  warcry(room, p, { s, now }) {
    for (const q of room.allies(p)) if (q.alive) { room.give(q, 'warcry', s.dur * 1000, now); room.armorUp(q, s.armor, s.dur * 1000, now); room.cleanse(q); }
    drumroll(room, p, now);
  },
};

/** Milliseconds after taking off during which Falcon can still lunge. */
const WING = 2500;
/** How far beside the way of a lunge smoke is still blown away. */
const WAKE = 4;

const own = (room, p, kind) => room.ents.find((e) => e.kind === kind && e.by === p.id);
/** What a second press finds still going on, if anything. */
const OUT = {
  decoy: (room, p) => { const e = own(room, p, 'decoy'); return e && !e.spent && e; },
  thorns: (room, p) => own(room, p, 'seed'),
  lance: (room, p) => room.shots.find((n) => n.kind === 'lance' && n.owner === p && !n.fell),
  owl: (room, p) => p.pilot,
  hawk: (room, p) => own(room, p, 'hawk'),
  jet: (room, p, now) => p.wing > now,
  heal: (room, p, now) => room.has(p, 'heal', now),
  phase: (room, p, now) => room.has(p, 'phase', now),
};
/** What it then does to it. */
const AGAIN = {
  decoy(room, p, e, now) {
    const at = !room.under(p, 'snare', now) && standing(e, 1);
    if (!at) return;
    const from = [p.x, p.y, p.z].map(r2);
    e.spent = true;
    [e.x, e.y, e.z] = from;
    room.place(p, at, now);
    room.cast({ t: 'blink', id: p.id, a: from, b: at.map(r2), ent: e.id });
  },
  thorns(room, p, e, now) {
    if (now < e.at + SEED.arm) return;
    room.drop(e);
    room.deploy(p, 'thorns', { x: e.x, y: e.y, z: e.z }, THORNS.dur, now);
  },
  lance(room, p, n) { room.plunge(n); },
  owl(room, p) { land(room, p); },
  hawk(room, p, e, now, o, d) { swoop(room, p, e, o, d, now); },
  jet(room, p, on, now, o, d) {
    if (room.under(p, 'snare', now)) return;
    const { reach } = AGENTS[p.agent].skills.find((s) => s.id === 'jet');
    p.wing = 0;
    p.freeUntil = now + 900;
    p.freeCap = p.budget = reach + 4;
    room.cast({ t: 'lunge', id: p.id, p: [p.x, p.y, p.z].map(r2), d: d.map(r2) });
    for (const e of room.ents.filter((e) => e.kind === 'smoke' && room.foreign(p, e))) {
      const { l, dot } = toward(o, d, [e.x, e.y + 1.3, e.z]), along = Math.max(0, Math.min(reach, l * dot));
      if (Math.hypot(...[e.x, e.y + 1.3, e.z].map((c, i) => c - o[i] - d[i] * along)) < WAKE) room.drop(e);
    }
  },
  heal(room, p, on, now) { rest(room, p, now); },
  phase(room, p) { room.endBuff(p, 'phase'); },
};
/** Uses a skill whose first use is still out there. Returns whether there was one. */
export function againSkill(room, p, s, o, d, now) {
  const it = OUT[s.id]?.(room, p, now);
  if (it) AGAIN[s.id](room, p, it, now, o, d);
  return !!it;
}

/** Puts the shots of an ultimate in the hands. */
function arm(room, p, { s, now }) { room.give(p, s.id, s.dur * 1000, now); room.load(p, s.id); }
function self(room, p, { s, now }) { room.give(p, s.id, s.dur * 1000, now); }
function launch(room, p, { s, o, d, now }) { room.launch(p, s.id, o, d, now); }
function leap(room, p, { now }) {
  p.freeUntil = now + 700;
  p.freeCap = 12;
  p.budget = Math.max(p.budget, 8);
}
/** Rocks break out of the ground and throw everyone on it into the air. rift: the great one, which nothing that stands in its way survives. */
function erupt(room, p, at, hit, rift, now) {
  const pos = [at.x, at.y, at.z], c = [at.x, at.y + 0.8, at.z];
  room.cast({ t: 'boom', id: 0, kind: 'slam', p: pos, r: SLAM.radius });
  for (const [q] of room.foes(p)) {
    const l = flat(q, at);
    if (hit.has(q) || l > SLAM.radius || Math.abs(q.y - at.y) > SLAM.tall || !lineOfSight(c, chest(q))) continue;
    hit.add(q);
    const reeling = room.under(q, 'reel', now);
    room.damage(q, p, SLAM.dmg * (reeling ? COMBO.slam : 1), 'slam', false, now);
    if (!q.alive) continue;
    if (reeling) room.afflict(q, 'daze', COMBO.stun, now);
    push(room, q, [(q.x - at.x) / (l || 1) * 1.5, 8, (q.z - at.z) / (l || 1) * 1.5], now);
  }
  if (rift) for (const e of [...room.ents]) if (room.foreign(p, e) && ('hp' in e || e.kind === 'shield') && flat(e, at) < SLAM.radius && Math.abs(e.y - at.y) < SLAM.tall) room.drop(e, 1);
}
/** Takes away older ones of the same kind, so that at most `keep` stay beside the new one. */
function only(room, p, kind, keep = 0) {
  const old = room.ents.filter((e) => e.kind === kind && e.by === p.id);
  for (const e of old.slice(0, Math.max(0, old.length - keep))) room.drop(e);
}
/** Free ground for one person around a point, spiralling outwards. eye: they must be in sight of it. */
function standing(c, reach, from = 0, eye = null) {
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4, r = from + (reach - from) * (i / 20), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, y = floorAt(x, c.y + 0.3, z);
    if (clampX(x) !== x || clampZ(z) !== z || overlaps(x, y + 0.02, z, PLAYER.h) || (eye && !lineOfSight(eye, [x, y + 1, z]))) continue;
    return [x, y, z];
  }
  return null;
}

/** Runs a skill. Returns false when there was no room for it. */
export function startSkill(room, p, s, o, d, k, now) {
  if (MOVES.includes(s.id) && room.under(p, 'snare', now)) return false;
  return USE[s.id](room, p, { s, o, d, k, now, ahead: { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) } }) !== false;
}

/** A projectile reached its end at `at`. */
export function landed(room, n, at, now) {
  const p = n.owner, c = PROJ[n.kind], ground = { x: at[0], y: floorAt(at[0], at[1] + 0.1, at[2]), z: at[2] };
  switch (n.kind) {
    case 'molotov': room.deploy(p, 'fire', ground, 6, now); return;
    case 'thorns':
      only(room, p, 'seed');
      room.deploy(p, 'seed', ground, 60, now, { hp: SEED.hp });
      return;
    case 'disc': room.deploy(p, 'disc', { x: at[0], y: r2(at[1] - DISC.h / 2), z: at[2] }, DISC.wind / 1000, now, { hp: DISC.hp }); return;
    case 'lance':
      room.deploy(p, 'lance', ground, LANCE.hold / 1000, now);
      for (const [q] of room.foes(p)) {
        if (flat(q, ground) > c.radius || Math.abs(q.y - ground.y) > LANCE.tall || !lineOfSight([ground.x, ground.y + 0.8, ground.z], chest(q))) continue;
        tie(room, q, ground, now);
        if (room.under(q, 'cold', now)) room.afflict(q, 'snare', COMBO.freeze, now);
        room.damage(q, p, LANCE.dmg, 'lance', false, now);
      }
      return;
    case 'keg': only(room, p, 'keg', KEG.max - 1); room.deploy(p, 'keg', ground, KEG.dur, now, { hp: KEG.hp, yaw: r3(p.yaw) }); return;
    case 'magnet': room.deploy(p, 'magnet', ground, MAGNET.delay, now, { radius: c.radius }); return;
    case 'flash':
      for (const q of room.players.values()) {
        if (!q.alive || (q !== p && !room.hostile(p, q))) continue;
        const { l, dot } = toward(eyeOf(q), dir(q.yaw, q.pitch), at);
        if (l > c.radius || !room.sees(at, eyeOf(q))) continue;
        if (q !== p && dot > -0.2) struck(room, p, q, 'flash', now);
        room.afflict(q, 'blind', Math.round((dot > 0.4 ? 2250 : dot > -0.2 ? 1100 : 300) * (l < 16 ? 1 : 0.7) * (q === p ? 0.5 : 1)), now);
      }
      return;
    case 'rocket':
      room.blast(p, n.p, c.radius, c.dmg, 'rocket', now);
      for (let i = 0; i < BLAZE.patches; i++) {
        const a = i * Math.PI * 2 / BLAZE.patches, x = clampX(at[0] + Math.cos(a) * BLAZE.out), z = clampZ(at[2] + Math.sin(a) * BLAZE.out);
        if (!lineOfSight([at[0], at[1] + 0.4, at[2]], [x, at[1] + 0.4, z])) continue;
        room.deploy(p, 'fire', { x: r2(x), y: floorAt(x, at[1] + 0.4, z), z: r2(z) }, 6, now);
      }
      room.deploy(p, 'volcano', ground, VOLCANO.dur, now, { next: now + 400, n: 0 });
      return;
    default: room.blast(p, n.p, c.radius, c.dmg, n.kind, now);
  }
}
