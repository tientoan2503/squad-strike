// Bots that shoot like people fight match after match on a clock of their own, as fast as the computer can. A process of its own, started by dev/lab.js; prints how far it is, 0 to 1, one line at a time.
// They walk, look around and use skills as the bots of the game do (server/bots.js). Only the shooting is another: recoil and spread of the real guns, in the hand of dev/hand.js.
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { dir } from '../server/bots.js';
import { Room } from '../server/room.js';
import { AGENTS, F, MOVE, PLAYER, TICK_MS, handlingOf } from '../shared/config.js';
import { DT, FIGHTS, HAND, Hand, POSES, suits } from './hand.js';
import { lineOfSight } from '../shared/map.js';
import { told, watch, write } from './monitor.js';
import { NUMBERS, TRIALS } from './trialguns.js';

/** Milliseconds until the dead come back: shorter than in the game, for more fights. */
const BACK = 1500;
/** Milliseconds the eye takes to see somebody. */
const EYE = [180, 340];
/** Somebody far away is not noticed at once: seconds it takes on average at 40 m, growing with the square of the distance. Somebody who fires is. A guess, like the shares in FIGHTS of dev/hand.js. */
const NOTICE = 4;
/** Nobody fires from further away than this many times the distance at which a gun begins to lose its force. */
const REACH = 1.5;
const die = { next: Math.random, bell: () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()) };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), any = (l) => l[Math.floor(Math.random() * l.length)];
const best = new Map();
/** The way of shooting that suits a gun there, worked out once for each. */
function habit(gun, w, at, pose) {
  const k = `${gun} ${at} ${pose}`;
  if (!best.has(k)) best.set(k, suits({ ...handlingOf(w), ...w }, FIGHTS[at].d, POSES[pose], 25));
  return best.get(k);
}

/** Gives p somebody to be and a gun for this life. Without a list of guns, the one that belongs to them. */
function dress(room, p, { agents, guns }) {
  p.next = any(agents);
  const gun = guns.length ? any(guns) : AGENTS[p.next].weapons[0], like = TRIALS[gun] ?? gun;
  p.cheat = { lab: { gun, pace: 1, foe: null } };
  p.cheat.arms = [like, AGENTS[p.next].weapons[1]];
  if (TRIALS[gun]) p.cheat.trial = { [like]: NUMBERS[gun] };
}
/** After p has walked and looked around: points the gun and fires it. */
function act(room, p, now, fire) {
  const l = p.cheat.lab, foe = room.players.get(p.brain.target), w = room.gun(p);
  if (!foe?.alive || !p.alive || room.busy(p, now) || room.special(p, now) || room.conjured(p, now)) { l.foe = l.spot = null; l.pace = 1; return; }
  const dx = foe.x - p.x, dz = foe.z - p.z, d = Math.hypot(dx, dz) || 0.1;
  // Too far for this gun: closer first.
  if (d > w.range * REACH) { l.foe = null; l.pace = 1; return; }
  if (l.spot !== foe) { l.spot = foe; l.luck = -Math.log(1 - Math.random()); }
  if (l.foe !== foe) {
    l.luck -= TICK_MS / 1000 / (NOTICE * (d / 40) ** 2);
    if (l.luck > 0 && now - foe.lastShot > 400 && now - p.hurtAt > 400) { l.pace = 1; p.f &= ~F.ADS; return; }
    const at = FIGHTS.reduce((a, f, i) => (Math.abs(f.d - d) < Math.abs(FIGHTS[a].d - d) ? i : a), 0);
    let k = Math.random(), pose = 'still';
    for (const [name, share] of Object.entries(FIGHTS[at].poses)) if ((k -= share) < 0) { pose = name; break; }
    const hand = new Hand({ ...handlingOf(w), ...w }, POSES[pose], die), warm = now - (l.until ?? 0) < 900;
    hand.aim(); hand.wx = die.bell();
    // Right after another fight the gun is still up.
    Object.assign(l, { foe, hand, pose, way: habit(l.gun, w, at, pose), t: 0, due: (EYE[0] + Math.random() * (EYE[1] - EYE[0])) / 1000 + (warm ? 0.1 : Math.max(0, hand.ready)) });
    l.pace = { hip: 1, walk: MOVE.aimed, still: 0, low: 0 }[pose] / 0.8; // the bots of the game slow down to 0.8 themselves
  }
  l.until = now;
  const { hand, way } = l, { s } = hand, move = foe.f & F.MOVING ? HAND.track : HAND.track * 0.4, rate = room.boost(p, 'rate', now);
  s.air = !!(p.f & F.AIR); s.dazed = room.under(p, 'daze', now);
  p.f = p.f & ~(F.ADS | F.CROUCH) | (s.aimed ? F.ADS : 0) | (s.crouched ? F.CROUCH : 0);
  // Not down behind something they cannot fire over.
  if (s.crouched && !lineOfSight([p.x, p.y + PLAYER.eyeCrouch, p.z], [foe.x, foe.y + 1.1, foe.z])) { s.crouched = false; p.f &= ~F.CROUCH; }
  const eye = [p.x, p.y + (s.crouched ? PLAYER.eyeCrouch : PLAYER.eye), p.z], yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(foe.y + way.high * (foe.f & F.CROUCH ? 0.72 : 1) - eye[1], d);
  // Still turning towards them.
  const facing = Math.abs(wrap(yaw - p.yaw)) < 0.25;
  for (let i = 0; i < Math.round(TICK_MS / 1000 / DT); i++) {
    if (!facing) l.due = Math.max(l.due, l.t + 0.05);
    if (facing && l.t >= l.due && p.ammo[p.w] > 0 && !p.reloadUntil && hand.sure(d, hand.wx * move, l.t, l.due)) {
      const ammo = p.ammo[p.w];
      p.cheat.told = null;
      told(p, { a: s.aimed, h: hand.grip.held });
      fire(p, eye, hand.pellets().map(([x, y]) => dir(yaw - x - hand.wx * move / d, pitch + y)), now, now);
      if (p.ammo[p.w] === ammo - 1) { hand.kick(l.t); l.due = l.t + (hand.after(l.t, l.due, way.size) - l.t) / rate; }
      if (!foe.alive || !p.alive) return;
    }
    if (p.reloadUntil) { hand.pulls = 0; l.due = Math.max(l.due, l.t + (s.aimed ? w.aim ?? 0.15 : 0)); }
    hand.step(l.t);
    l.t += DT;
  }
}

/** One match. how: what dev/lab.js lets through. Returns what the monitor counted. */
export function match(how, map, began, tell = () => {}) {
  const real = Date.now;
  let now = began, last = null;
  Date.now = () => now;
  try {
    const room = new Room('LAB', how.skills ? 'tdm' : 'guns', 1, map);
    room.cheat.endless = true;
    room.enter();
    for (let i = 0; i < how.bots; i++) room.addBot();
    const { spawn, boost, regen } = room;
    room.spawn = (p, at, where) => { dress(room, p, how); spawn.call(room, p, at, where); };
    room.boost = (p, stat, at) => boost.call(room, p, stat, at) * (stat === 'speed' ? p.cheat.lab?.pace ?? 1 : 1);
    watch(room, now, (r) => { last = r; });
    const fire = room.shoot;
    // What the bots of the game would fire themselves only counts for the shots of an ultimate, and at things.
    room.shoot = (p, ...a) => { if (room.special(p, now) || room.conjured(p, now) || p.brain.target < 0) fire(p, ...a); };
    room.regen = (p, at) => { regen.call(room, p, at); act(room, p, at, (...a) => fire(...a)); };
    const killed = room.kill;
    room.kill = (q, ...a) => { killed(q, ...a); q.respawnAt = Math.min(q.respawnAt, now + BACK); };

    room.start();
    const ticks = Math.round(how.minutes * 60000 / TICK_MS);
    for (let i = 0; i < ticks; i++) {
      now += TICK_MS;
      watch(room, now);
      room.tick(now);
      if (i % 600 === 599) tell((i + 1) / ticks);
    }
    room.phase = 'end';
    watch(room, now);
    return { ...last, test: false };
  } finally { Date.now = real; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // The game and everything else on the computer come first.
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* as it is, then */ }
  const how = JSON.parse(process.argv[2]), all = how.mine.length;
  how.mine.forEach((n, i) => {
    const r = match(how, how.maps[n % how.maps.length], Date.now(), (k) => console.log((i + k) / all));
    write({ ...r, id: `${how.run.id}-${n}`, run: how.run });
  });
}

