// Finishing someone off by hand, from behind or while they are stunned. Both are held in place for as long as it takes; shared/execute.js has the times.
import { F, PLAYER, SHIELD } from '../shared/config.js';
import { EXECUTE, moments, timesOf, wayTo, within } from '../shared/execute.js';
import { lineOfSight, moveBody, overlaps, rayShield } from '../shared/map.js';
import { r2, r3 } from './room.js';
import { rest } from './mend.js';
import { chest } from './space.js';

const STUNS = ['daze', 'snare'], HELD = ['daze', 'snare', 'bound'];
const at = (q) => [q.x, q.y, q.z].map(r3);

/** Why p cannot do it to anyone right now, or ''. */
const unfit = (room, p, now) => (room.busy(p, now) || HELD.some((k) => room.under(p, k, now)) || p.f & (F.SLIDE | F.AIR) ? 'self' : '');
/** Why nobody can do it to q right now, or ''. */
function spared(room, q, now) {
  if (now < q.protectUntil) return 'fresh';
  if (q.exe || now < (q.exeSafe ?? 0)) return 'safe';
  if (['phase', 'bulwark'].some((id) => room.has(q, id, now))) return 'strong';
  return q.f & F.AIR ? 'air' : '';
}
/** Neither walls nor an enemy shield between them. */
function clear(room, p, q) {
  const o = chest(p), to = chest(q), d = to.map((v, i) => v - o[i]), l = Math.hypot(...d) || 1, way = d.map((v) => v / l);
  return lineOfSight(o, to) && !room.ents.some((e) => e.kind === 'shield' && room.foreign(p, e) && rayShield(o, way, e, SHIELD) < l);
}
/** Where the killer ends up behind q, walking there from where they stand, or null when there is no room. */
function place(p, q, yaw) {
  if (overlaps(q.x, q.y + 0.02, q.z, PLAYER.h) || overlaps(p.x, p.y + 0.02, p.z, PLAYER.h)) return null;
  const to = { x: q.x + Math.sin(yaw) * EXECUTE.apart, z: q.z + Math.cos(yaw) * EXECUTE.apart }, b = { x: p.x, y: p.y, z: p.z };
  moveBody(b, { x: to.x - p.x, y: -1, z: to.z - p.z }, 1, PLAYER.h);
  return Math.hypot(b.x - to.x, b.z - to.z) < 0.15 && Math.abs(b.y - q.y) <= EXECUTE.tall ? b : null;
}

/** id: who to do it to, or the negative id of a decoy. seen: the moment the player was looking at. */
export function execute(room, p, id, seen, now) {
  if (room.phase !== 'play' || !p.alive || p.exe) return;
  const no = (why) => room.send(p, { t: 'exeno', why });
  const why = unfit(room, p, now);
  if (why) { no(why); return; }
  if (id < 0) {
    // A copy falls for it like the real one would, and takes its revenge.
    const e = room.ents.find((e) => e.id === -id && e.kind === 'decoy' && room.foreign(p, e));
    if (e && within(p, e, false) && clear(room, p, e)) room.hurtEnt(e, e.hp, p, now); else no('far');
    return;
  }
  const q = room.players.get(id);
  if (!q?.alive || !room.hostile(p, q)) { no('far'); return; }
  const stunned = STUNS.some((k) => room.under(q, k, now)), then = room.poseAt(q, Math.max(now - EXECUTE.late, room.rewind(seen, now)));
  // What the player saw counts, but nobody is dragged back from where they have got to since.
  if (!within(p, then, stunned) || Math.hypot(q.x - p.x, q.z - p.z) > EXECUTE.reach + 1 || Math.abs(q.y - p.y) > EXECUTE.tall || !clear(room, p, q)) { no('far'); return; }
  const kept = spared(room, q, now);
  if (kept) { no(kept); return; }
  const yaw = Math.hypot(q.x - p.x, q.z - p.z) < 0.2 ? p.yaw : wayTo(p, q), spot = place(p, q, yaw);
  if (!spot) { no('room'); return; }

  const tm = timesOf(p.agent), { struck, view } = moments(tm), was = { from: at(p), ky: r3(p.yaw), vy: r3(q.yaw) };
  if (q.pilot) room.drop(q.pilot, 1);
  if (room.has(q, 'heal', now)) rest(room, q, now);
  // What they suffered from at the start still counts when the knife goes in.
  for (const k in q.fx) if (k !== 'burn' && k !== 'bound' && q.fx[k] > now) q.fx[k] = Math.max(q.fx[k], now + struck * 1000 + 200);
  room.place(p, [spot.x, spot.y, spot.z], now);
  room.place(q, [q.x, q.y, q.z], now);
  const exe = { killer: p, victim: q, at: now, times: tm };
  for (const s of [p, q]) Object.assign(s, { exe, yaw, pitch: 0, f: s.f & F.LEFT, reloadUntil: 0, protectUntil: 0 });
  room.cast({ t: 'exe', k: p.id, v: q.id, at: at(q), stand: at(p), yaw: r3(yaw), ...was, tm });
  room.timers.push({ at: now + struck * 1000, run: (t) => strike(room, exe, t) });
  // A little early, or the first steps of a player whose clock runs ahead would be refused.
  room.timers.push({ at: now + view * 1000 - 60, run: () => { if (p.exe === exe) p.exe = null; } });
}

function strike(room, exe, now) {
  const { killer: p, victim: q } = exe;
  if (q.exe !== exe || p.exe !== exe) return;
  room.cast({ t: 'exehit', v: q.id, p: [q.x, q.y + 1.45, q.z].map(r2) });
  room.damage(q, p, Math.ceil(q.hp + q.armor), 'execute', false, now);
  // A ward, a blossom: they got away with it.
  if (q.alive) { stop(room, q); return; }
  if (p.alive) room.armorUp(p, EXECUTE.armor, EXECUTE.armorFor, now);
}

/** Ends it early for both: one of them died, left or was moved away. */
export function stop(room, s) {
  const { exe } = s;
  if (!exe) return;
  const { killer, victim } = exe;
  // Once it is done the killer still has a knife to put away.
  if (!victim.alive) { s.exe = null; return; }
  for (const x of [killer, victim]) if (x.exe === exe) x.exe = null;
  victim.exeSafe = room.now + EXECUTE.safe;
  room.cast({ t: 'exeend', k: killer.id, v: victim.id });
}
