// How the skills of one kit feed each other: what one of them leaves behind, another makes use of.
import { AGENTS, COMBO, DRUM, F, VEIL, WEAPONS } from '../shared/config.js';
import { apart } from './space.js';
import { surge } from './ultimate.js';

/** Takes milliseconds off the wait for some skills of p; Infinity makes them ready at once. */
function sooner(room, p, ids, ms, now) {
  const cut = AGENTS[p.agent].skills.flatMap((s, i) => (ids.includes(s.id) && p.ready[i] > now ? [i] : []));
  if (!cut.length) return;
  for (const i of cut) p.ready[i] = Math.max(now, p.ready[i] - ms);
  room.send(p, { t: 'cd', cd: p.ready.map((t) => Math.max(0, t - now)), ...(ms === Infinity && { hot: cut }) });
}

const charge = (room, by, q, now) => room.afflict(q, 'charged', COMBO.charged, now);
const chill = (room, by, q, now) => room.afflict(q, 'cold', COMBO.cold, now);
const LEAVES = {
  bolt: charge, flash: charge, storm: charge,
  yank: (room, by, q, now) => room.afflict(q, 'reel', COMBO.reel, now),
  disc: (room, by, q, now) => sooner(room, by, ['bug'], Infinity, now),
  smoke: chill, blizzard: chill,
};
/** A skill of `by` reached an enemy. */
export function struck(room, by, q, id, now) { LEAVES[id]?.(room, by, q, now); }

const REWARD = {
  loi: (q, by, room, now) => room.under(q, 'charged', now) && ['adrenaline'],
  bong: (q, by, room, now) => room.under(q, 'dark', now) && ['dash'],
  cuvo: (q, by, room, now) => (room.under(q, 'seen', now) || room.under(q, 'snare', now)) && ['grapple'],
  ung: (q, by, room, now) => (by.f & F.AIR || room.has(by, 'feather', now)) && ['jet'],
};
/** `by` is about to be credited with a kill; q still has whatever they suffered from. */
export function felled(room, by, q, now) {
  const ids = REWARD[by.agent]?.(q, by, room, now);
  if (ids) sooner(room, by, ids, Infinity, now);
  if (room.has(by, 'feather', now)) room.load(by, 'feather');
  surge(room, by, now);
}

/** What using one skill does for the others. */
const NEXT = {
  pierce: (room, p, now) => sooner(room, p, ['owl'], Infinity, now),
  storm: (room, p, now) => sooner(room, p, ['adrenaline'], Infinity, now),
  feather: (room, p, now) => sooner(room, p, ['jet'], Infinity, now),
  jet: (room, p, now, s) => room.has(p, 'feather', now) && sooner(room, p, ['jet'], s.cd * 1000 - COMBO.wing, now),
  bulwark: (room, p, now) => sooner(room, p, ['slam'], Infinity, now),
  slam: (room, p, now, s) => room.has(p, 'bulwark', now) && sooner(room, p, ['slam'], s.cd * 1000 - COMBO.pound, now),
};
export function used(room, p, s, now) { NEXT[s.id]?.(room, p, now, s); }

/** Bullets that hit someone full of electricity let it jump to people nearby. */
export const conducts = (room, p, q, now) => room.has(p, 'storm', now) || (p.agent === 'loi' && room.under(q, 'charged', now));
/** Falcon's bullets and blades hurt people more while they are off their feet, and so does the first shot of a Shade who has just come back. */
export const exposed = (room, by, q, wid, now) => (!WEAPONS[wid] ? 1 : (by.agent === 'ung' && room.under(q, 'loft', now) ? COMBO.sky : 1) * (room.has(by, 'edge', now) ? VEIL.edge : 1));
/** Bullets caught by Mammoth's shield. */
export function guarded(room, p, dmg, now) { sooner(room, p, ['slam'], dmg * COMBO.guard, now); }
/** Health the thorns took. */
export function leeched(room, p, amount, now) { sooner(room, p, ['heal'], amount * COMBO.leech, now); }

export const nearDrum = (room, p) => room.ents.some((e) => e.kind === 'drum' && e.by === p.id && apart(p, e) < DRUM.radius);
/** Someone on fire who runs past a keg sets it off. */
export function spark(room, q, now) {
  for (const k of room.ents.filter((k) => k.kind === 'keg' && apart(k, q) < COMBO.spark)) room.hurtEnt(k, k.hp, q.burn.by, now);
}
/** Blaze draws strength from flames. */
export function warm(room, p, now) {
  if (now < (p.warmAt ?? 0) || p.hp >= AGENTS[p.agent].hp) return;
  p.warmAt = now + 240;
  room.healUp(p, COMBO.warm / 4);
}
