import type { Weapon } from '../core/defs';

/** speed: share of the agent's running speed. aimed: how far the eye is at the sight or the scope, 0..1. burst: shots fired in a row so far. */
export interface Stance { speed: number; crouched: boolean; air: boolean; aimed: number; burst: number; dazed?: boolean }

/** Slower than this counts as standing, so that tapping the opposite key is enough to shoot straight again. */
const STILL = 0.25;
/** What crouching leaves of the spread and of the recoil. */
const LOW = { spread: 0.7, up: 0.6, side: 0.45 };
/** What aiming over a plain sight leaves of them. A scope has its own spread and does not steady the gun. */
const AIMED = { spread: 0.6, kick: 0.72 };
/** A jump scatters shots this many times as much as running does. */
const JUMP = 1.7;

const steady = (w: Weapon, aimed: number, left: number) => (w.sight ? 1 - (1 - left) * aimed : 1);

/** Half-angle of the cone the next shot lands in, in radians. */
export function spreadOf(w: Weapon, s: Stance) {
  const first = w.spread + ((w.scope?.spread ?? w.spread) - w.spread) * s.aimed, spray = w.bloom * Math.min(1, Math.max(0, s.burst - 1) / w.climb);
  const moving = s.air ? JUMP : Math.min(1.2, Math.max(0, (s.speed - STILL) / (1 - STILL)));
  return ((first + spray) * (s.crouched ? LOW.spread : 1) * steady(w, s.aimed, AIMED.spread) + w.run * moving) * (s.dazed ? 2 : 1);
}

/** How much of a turn of the mouse only takes back what the gun has thrown the view (both in radians): that part must not come back once the recoil settles. */
export const countered = (thrown: number, turn: number) => (thrown * turn < 0 ? Math.sign(turn) * Math.min(Math.abs(thrown), Math.abs(turn)) : 0);

/** How far shot number `burst` throws the view: the first ones climb, later ones wander to the side `sway` (1 or -1) and back. */
export function recoilOf(w: Weapon, burst: number, crouched: boolean, aimed: number, sway: number, random = Math.random) {
  const rnd = (a: number, b: number) => a + random() * (b - a), n = burst, calm = steady(w, aimed, AIMED.kick);
  return {
    up: w.up * (n < w.climb ? 1 - (n / w.climb) * 0.35 : 0.16) * (crouched ? LOW.up : 1) * calm,
    side: w.side * (n < w.climb * 0.5 ? rnd(-0.6, 0.6) : Math.sin((n - w.climb * 0.5) * 0.62) * sway * 1.25 + rnd(-0.35, 0.35)) * (crouched ? LOW.side : 1) * calm,
  };
}
