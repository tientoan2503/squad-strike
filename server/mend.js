// Lotus keeps healing for as long as the key is held: a stream to everyone on her side whom she can see.
import { AGENTS, MEND } from '../shared/config.js';
import { apart, chest } from './space.js';

const index = (p) => AGENTS[p.agent].skills.findIndex((s) => s.id === 'heal');
/** Who near p could use some health and is in plain sight. */
export const hurting = (room, p, reach) => room.allies(p).filter((q) => q.alive && q.hp < AGENTS[q.agent].hp && apart(p, q) <= reach && (q === p || room.sees(chest(p), chest(q))));

export function mend(room, p, s, now) {
  if (!hurting(room, p, s.radius).length) return false;
  room.give(p, 'heal', s.dur * 1000, now);
  p.mending = now;
  const stream = (t) => {
    if (p.mending !== now || !room.has(p, 'heal', t)) return;
    const list = hurting(room, p, s.radius);
    if (!list.length) { rest(room, p, t); return; }
    for (const q of list) room.healUp(q, MEND.rate * MEND.every / 1000 * (q === p ? MEND.self : 1));
    room.cast({ t: 'mend', id: p.id, to: list.map((q) => q.id) });
    room.timers.push({ at: t + MEND.every, run: stream });
  };
  room.timers.push({ at: now, run: stream });
}
/** Stops early. The shorter it ran, the shorter the wait. */
export function rest(room, p, now) {
  const i = index(p), { cd, dur } = AGENTS[p.agent].skills[i], used = (now - p.mending) / (dur * 1000);
  room.endBuff(p, 'heal');
  p.ready[i] = Math.min(p.ready[i], p.mending + cd * 1000 * Math.max(MEND.least, used));
  room.send(p, { t: 'cd', cd: p.ready.map((t) => Math.max(0, t - now)) });
}
