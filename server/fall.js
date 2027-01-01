// What a deep fall does to people. Their own machine moves them, so the server goes by the places it hears of: the highest one since they last stood, and where they come down.
import { PLAYER, fallHurt } from '../shared/config.js';
import { overlaps } from '../shared/map.js';
import { passive } from './room.js';

/** Something is right under their feet. A little narrower than they are, or a wall they slide down along would count. */
const stands = ({ x, y, z }) => y < 0.03 || !!overlaps(x, y - 0.05, z, 0.04, PLAYER.r - 0.03);

/** Call whenever somebody has moved. */
export function fallen(room, p, now) {
  const { y } = p, peak = p.peak ?? y, low = Math.min(p.low ?? y, y), on = stands(p);
  // Whoever is drawn along or shot forward does not fall; they start to when that is over. Falcon lands on his jets.
  if (now < (p.softUntil ?? 0) || passive(p) === 'steady') { p.peak = p.low = y; return; }
  // Going up again without having been seen on the ground: they jumped the moment they came down, or something threw them up in mid-air.
  const up = !on && y > low + 0.05, thrown = up && now < p.freeUntil;
  if (!on && !up) { p.peak = Math.max(peak, y); p.low = low; return; }
  p.peak = p.low = y;
  const dmg = thrown ? 0 : fallHurt(peak - (up ? low : y));
  if (dmg > 0) room.damage(p, p, dmg, 'fall', false, now);
}
/** Nothing they fell before counts any more: they were put somewhere, or a skill carries them until then. */
export function softly(p, until = 0) { p.peak = p.low = null; p.softUntil = until; }
