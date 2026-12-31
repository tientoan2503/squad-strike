// Test commands for the dev server (npm run dev). The normal server never loads this file, so players cannot use them.
import { AGENTS, F, ULT, WEAPONS, nadeCount } from '../shared/config.js';
import '../dev/newcomers.js';
import { STAND } from '../dev/targets.js';
import { charge } from './charge.js';
import { execute } from './execute.js';

const MINE = ['god', 'ammo', 'cd'], ROOM = ['freeze', 'endless'];

/** m.set: switches to turn on or off. m.do: something to do once. */
export function command(room, p, m, now) {
  if (m.set && typeof m.set === 'object') {
    for (const k of MINE) if (k in m.set) p.cheat[k] = !!m.set[k];
    for (const k of ROOM) if (k in m.set) room.cheat[k] = !!m.set[k];
    if (m.set.freeze) for (const q of room.players.values()) if (q.bot) q.f &= ~(F.MOVING | F.SPRINT | F.ADS);
  }
  if (room.phase !== 'play') return;
  const bots = [...room.players.values()].filter((q) => q.bot && room.hostile(p, q));
  switch (m.do) {
    case 'heal': if (p.alive) room.healUp(p, AGENTS[p.agent].hp); break;
    case 'ult': charge(room, p, ULT.full); break;
    case 'agent':
      if (!Object.hasOwn(AGENTS, m.agent)) return;
      p.next = m.agent;
      delete p.cheat.arms;
      room.spawn(p, now, p.alive ? { x: p.x, y: p.y, z: p.z } : null);
      p.ultSent = -1; // changing agent halves the charge on the player's screen; make sure the next value reaches it
      room.cast({ t: 'pu', p: room.info(p) });
      break;
    case 'gun':
      // Another main gun in the same hands; none: their own again
      if (m.gun && !Object.hasOwn(WEAPONS, m.gun)) return;
      if (m.gun) p.cheat.arms = [m.gun, AGENTS[p.agent].weapons[1]]; else delete p.cheat.arms;
      room.spawn(p, now, p.alive ? { x: p.x, y: p.y, z: p.z } : null);
      break;
    case 'stand': {
      if (room.map !== 'yard') return;
      const at = Array.isArray(m.at) && m.at.length === 3 && m.at.every(Number.isFinite) ? m.at : STAND.at, [x, y, z] = at;
      if (p.alive) room.place(p, at, now); else room.spawn(p, now, { x, y, z });
      break;
    }
    case 'front': case 'backs':
      if (!p.alive) return;
      bots.forEach((b, i) => {
        // Fan them out to both sides of the line of sight, all looking back at the player.
        const side = Math.ceil(i / 2) * (i % 2 ? 1 : -1), at = room.spot({ ...p, yaw: p.yaw + side * (m.do === 'backs' ? 0.5 : 0.22) }, m.do === 'backs' ? 3 : 7);
        if (b.alive) room.place(b, [at.x, at.y, at.z], now); else room.spawn(b, now, at);
        // Or with their backs turned, to be finished off.
        b.yaw = Math.atan2(b.x - p.x, b.z - p.z) + (m.do === 'backs' ? Math.PI : 0);
        b.pitch = 0;
        b.protectUntil = 0;
      });
      break;
    case 'seized': {
      const b = bots[0], at = p.alive && b && room.spot({ ...p, yaw: p.yaw + Math.PI }, 1.2);
      if (!at) return;
      if (b.alive) room.place(b, [at.x, at.y, at.z], now); else room.spawn(b, now, at);
      Object.assign(b, { yaw: Math.atan2(b.x - p.x, b.z - p.z), f: 0 });
      p.protectUntil = 0;
      execute(room, b, p.id, now, now);
      break;
    }
    case 'kill': for (const b of bots) if (b.alive) room.kill(b, p, room.arms(p)[0], false, now); break;
  }
}

/** Before every tick: keeps endless ammo and cooldowns topped up. */
export function tend(room) {
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    if (p.cheat.ammo) { p.ammo = room.arms(p).map((w) => WEAPONS[w].mag); p.nades = nadeCount(p.agent); }
    if (p.cheat.cd) { p.ready = [0, 0, 0, 0]; charge(room, p, ULT.full); }
  }
}
