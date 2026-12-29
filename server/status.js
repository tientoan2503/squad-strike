// What skills do to people: throwing them about, handicaps, and the marks explosions leave.
import { AFTERMATH, AGENTS, ARC, BURN, COMBO, LANCE, PLAYER, PROJ, TICK_MS, spare } from '../shared/config.js';
import { lineOfSight, overlaps } from '../shared/map.js';
import { r2 } from './room.js';
import { spark, struck } from './combo.js';
import { rest } from './mend.js';
import { chest, clampX, clampZ, flat, floorAt } from './space.js';

export function push(room, q, v, now) {
  if (q.exe || room.has(q, 'bulwark', now) || room.has(q, 'phase', now)) return;
  q.freeUntil = now + 1100;
  q.freeCap = 12;
  q.budget = Math.max(q.budget, 7);
  if (v[1] > 4) q.fx.loft = now + COMBO.loft;
  if (q.brain) { q.brain.vy = v[1]; carry(room, q, v, now); }
  room.send(q, { t: 'push', v: v.map(r2) });
}
/** People fly on their own machine. Bots have none, so the server moves them. */
function carry(room, q, v, now) {
  for (let i = 1; i <= 8; i++) room.timers.push({ at: now + i * TICK_MS, run: () => {
    const x = clampX(q.x + v[0] * TICK_MS / 1000), z = clampZ(q.z + v[2] * TICK_MS / 1000);
    if (!q.alive || q.exe || overlaps(x, q.y + 0.3, z, PLAYER.h - 0.3)) return;
    Object.assign(q, { x, z, y: Math.max(q.y, floorAt(x, q.y + 0.4, z)) });
  } });
}
/** Ties someone to a spot: they can move around it but not get away. */
export function tie(room, q, at, now) { if (room.afflict(q, 'bound', LANCE.hold, now)) q.tied = { x: at.x, z: at.z }; }
/** How far beyond the end of their chain a place is, 0 for anyone free. */
export const strain = (room, q, x, z, now) => (room.under(q, 'bound', now) ? Math.max(0, Math.hypot(x - q.tied.x, z - q.tied.z) - PROJ.lance.radius) : 0);

export function jam(room, q, dur, now) {
  if (q.pilot) room.drop(q.pilot, 1);
  if (room.has(q, 'heal', now)) rest(room, q, now);
  q.ready = q.ready.map((t, i) => Math.max(t, now + dur + spare(AGENTS[q.agent].skills[i])));
  room.send(q, { t: 'jam', cd: q.ready.map((t) => t - now), dur });
}

/** What an explosion leaves behind on an enemy who survived it. */
export function aftermath(room, q, by, at, kind, now) {
  const a = AFTERMATH[kind];
  if (!a || now < q.protectUntil || room.has(q, 'bulwark', now)) return;
  for (const k of ['slow', 'frail']) if (a[k]) room.afflict(q, k, a[k], now);
  if (a.burn) ignite(room, q, by, kind, a.burn, now);
  if (a.push) { const dx = q.x - at[0], dz = q.z - at[2], h = Math.hypot(dx, dz) || 1; push(room, q, [dx / h * a.push, a.lift, dz / h * a.push], now); }
  struck(room, by, q, kind, now);
}
export function ignite(room, q, by, kind, dur, now) { if (room.afflict(q, 'burn', dur, now)) q.burn = { by, kind, next: now + BURN.every }; }
export function smoulder(room, q, now) {
  if (room.under(q, 'burn', now)) spark(room, q, now);
  if (!(q.fx.burn >= q.burn?.next) || now < q.burn.next) return;
  q.burn.next += BURN.every;
  room.damage(q, q.burn.by, BURN.dps * BURN.every / 1000, q.burn.kind, false, now);
}

/** Lightning leaps from someone Volt just hit to the closest enemies around them. */
export function arc(room, by, q, dmg, now) {
  const near = room.foes(by).map(([f]) => f).filter((f) => f !== q && flat(f, q) < ARC.reach && lineOfSight(chest(q), chest(f)));
  for (const f of near.sort((a, b) => flat(a, q) - flat(b, q)).slice(0, ARC.max)) {
    room.cast({ t: 'arc', a: chest(q).map(r2), b: chest(f).map(r2) });
    room.damage(f, by, Math.round(dmg * ARC.share), 'storm', false, now);
  }
}
