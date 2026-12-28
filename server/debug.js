// Test commands for the dev server (npm run dev). The normal server never loads this file, so players cannot use them.
import { AGENTS, F, ULT, WEAPONS, nadeCount } from '../shared/config.js';
import { charge } from './charge.js';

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
      room.spawn(p, now, p.alive ? { x: p.x, y: p.y, z: p.z } : null);
      p.ultSent = -1; // changing agent halves the charge on the player's screen; make sure the next value reaches it
      room.cast({ t: 'pu', p: room.info(p) });
      break;
    case 'front':
      if (!p.alive) return;
      bots.forEach((b, i) => {
        // Fan them out to both sides of the line of sight, all looking back at the player.
        const side = Math.ceil(i / 2) * (i % 2 ? 1 : -1), at = room.spot({ ...p, yaw: p.yaw + side * 0.22 }, 7);
        if (b.alive) room.place(b, [at.x, at.y, at.z], now); else room.spawn(b, now, at);
        b.yaw = Math.atan2(b.x - p.x, b.z - p.z);
        b.pitch = 0;
        b.protectUntil = 0;
      });
      break;
    case 'kill': for (const b of bots) if (b.alive) room.kill(b, p, AGENTS[p.agent].weapons[0], false, now); break;
  }
}

/** Before every tick: keeps endless ammo and cooldowns topped up. */
export function tend(room) {
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    if (p.cheat.ammo) { p.ammo = AGENTS[p.agent].weapons.map((w) => WEAPONS[w].mag); p.nades = nadeCount(p.agent); }
    if (p.cheat.cd) { p.ready = [0, 0, 0, 0]; charge(room, p, ULT.full); }
  }
}
