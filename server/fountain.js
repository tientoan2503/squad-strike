// The hall where a team comes back to life burns its enemies, so nobody can wait for them there.
import { MAP } from '../shared/map.js';

/** Damage of one beat and milliseconds between two: enough to drive anyone out, slow enough to leave if one strays in. */
export const HEAT = { dmg: 25, every: 400 };

/** Whether a place is inside the hall of the other team. In a free-for-all nobody has one. */
export function forbidden(room, p, x = p.x, z = p.z) {
  if (room.mode === 'ffa') return false;
  return !!MAP.fountains?.some(({ team, r }) => team !== p.team && x > r[0] && x < r[2] && z > r[1] && z < r[3]);
}
export function scald(room, p, now) {
  if (!forbidden(room, p) || now < (p.scaldAt ?? 0)) return;
  p.scaldAt = now + HEAT.every;
  room.damage(p, p, HEAT.dmg, 'fountain', false, now);
}
