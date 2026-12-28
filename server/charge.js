// The charge of the ultimate: what fills it, and the orbs that add to it.
import { AGENTS, ORB, ULT } from '../shared/config.js';
import { MAP } from '../shared/map.js';
import { spotNear } from './bots.js';
import { apart } from './space.js';

const NOBODY = { id: 0, team: 'none' };
export const charged = (p) => p.ult >= ULT.full;

/** Tells p about steps of two percent only; the scoreboard shows everyone who is ready. */
export function charge(room, p, amount) {
  const was = charged(p);
  p.ult = Math.max(0, Math.min(ULT.full, p.ult + amount));
  if (charged(p) !== was) room.pushBoard();
  if (charged(p) !== was || amount < 0 || p.ult - p.ultSent >= 2) { p.ultSent = p.ult; room.send(p, { t: 'ult', v: Math.floor(p.ult) }); }
}
export function rewarded(room, by) {
  charge(room, by, ULT.kill);
  if (AGENTS[by.agent].passive.id === 'beat') for (const m of room.allies(by)) charge(room, m, ULT.beat);
}

/** One orb at each site, for the whole match. */
export function plantOrbs(room, now) {
  for (const s of MAP.sites ?? []) grow(room, spotNear({ x: (s.r[0] + s.r[2]) / 2, y: s.y, z: (s.r[1] + s.r[3]) / 2 }), now + ORB.first);
}
function grow(room, at, when) {
  room.timers.push({ at: when, run: (now) => room.deploy(NOBODY, 'orb', at, (room.endsAt - now) / 1000, now, { held: new Map() }) });
}
export const mayTake = (room, p, now) => p.alive && !p.pilot && !charged(p) && !room.has(p, 'phase', now);
export function orb(room, e, now) {
  for (const p of room.players.values()) {
    if (!mayTake(room, p, now) || apart(p, e) > ORB.radius) { e.held.delete(p.id); continue; }
    if (!e.held.has(p.id)) e.held.set(p.id, now);
    if (now - e.held.get(p.id) < ORB.hold) continue;
    charge(room, p, ULT.orb);
    room.cast({ t: 'orb', id: p.id, p: [e.x, e.y, e.z] });
    room.drop(e);
    grow(room, { x: e.x, y: e.y, z: e.z }, now + ORB.every);
    return;
  }
}
