import { hipOf } from '../../shared/config.js';
import type { Weapon } from '../core/defs';

/** speed: share of the agent's running speed. aimed: how far the eye is at the sight or the scope, 0..1. burst: shots fired in a row so far. */
export interface Stance { speed: number; crouched: boolean; air: boolean; aimed: number; burst: number; dazed?: boolean }

/** Slower than this counts as standing, so that tapping the opposite key is enough to shoot straight again. */
const STILL = 0.25;
/** What crouching takes away of the spread and of the recoil from the hip, for a gun whose `low` is 1. aimed: the share of that it still takes away with the eye at the sight, where a gun is steady already. */
const LOW = { spread: 0.3, up: 0.4, side: 0.55, aimed: 0.25 };
/** What aiming over a plain sight leaves of them. A scope has its own spread and does not steady the gun. */
const AIMED = { spread: 0.6, kick: 0.72 };
/** What pulling the mouse against a gun fired from the hip leaves of its climb. In return it pushes to the sides, as far as its own `held` says. */
const PULLED = 0.55;
/** A jump scatters shots and makes a gun kick this many times as much as running does. */
const JUMP = 1.7;

/** From what firing from the hip makes of a number to what is left of it with the eye at the sight. */
const steady = (w: Weapon, aimed: number, hip: number, left: number) => hip + ((w.sight ? left : 1) - hip) * aimed;

/** What crouching leaves of a number. */
const crouch = (w: Weapon, s: Stance, of: 'spread' | 'up' | 'side') => s.crouched ? 1 - LOW[of] * (w.low ?? 1) * (1 + (LOW.aimed - 1) * s.aimed) : 1;
/** 0: standing, 1: running. */
const moving = (s: Stance) => s.air ? JUMP : Math.min(1.2, Math.max(0, (s.speed - STILL) / (1 - STILL)));

/** Half-angle of the cone the next shot lands in, in radians. */
export function spreadOf(w: Weapon, s: Stance) {
  const first = w.spread + ((w.scope?.spread ?? w.spread) - w.spread) * s.aimed, spray = w.bloom * Math.min(1, Math.max(0, s.burst - 1) / w.climb);
  return ((first + spray) * crouch(w, s, 'spread') * steady(w, s.aimed, hipOf(w).spread, AIMED.spread) + w.run * moving(s)) * (s.dazed ? 2 : 1);
}

/** Tells whether the player pulls the mouse down against the recoil: weighs what the gun threw up of late against what the mouse took back. */
export class Grip {
  private risen = 0;
  private pulled = 0;
  /** 0: left to itself, 1: held down. */
  held = 0;
  /** A shot threw the view up by this much, in radians. */
  rise(by: number) { this.risen += by; }
  /** The mouse moved the view down by this much; up is below 0. */
  pull(by: number) { this.pulled += by; }
  step(dt: number) {
    const share = this.pulled / Math.max(0.004, this.risen), to = this.risen > 0.0005 ? Math.min(1, Math.max(0, (share - 0.2) / 0.4)) : 0, fade = Math.exp(-dt / 0.3);
    // Quick to notice, slow to forget: a hand does not pull evenly.
    this.held += (to - this.held) * (1 - Math.exp(-dt * (to > this.held ? 14 : 4)));
    this.risen *= fade;
    this.pulled *= fade;
  }
}

/** How far shot number `burst` throws the view. Over the sight the first ones climb, later ones wander to the side `sway` (1 or -1) and back; from the hip the gun keeps climbing. held: see Grip. */
export function recoilOf(w: Weapon, burst: number, s: Stance, sway: number, held = 0, random = Math.random) {
  const rnd = (a: number, b: number) => a + random() * (b - a), mix = (a: number, b: number, k: number) => a + (b - a) * k, n = burst;
  const kick = steady(w, s.aimed, hipOf(w).kick, AIMED.kick) * (1 + (w.jolt ?? 0) * moving(s)), hip = w.free ? 1 - s.aimed : 0, free = w.free ?? { up: 1, side: 1 };
  return {
    up: w.up * kick * crouch(w, s, 'up') * mix(n < w.climb ? 1 - (n / w.climb) * 0.35 : 0.16, free.up * mix(1, PULLED, held), hip),
    side: w.side * kick * crouch(w, s, 'side') * (n < w.climb * 0.5 ? rnd(-0.6, 0.6) : Math.sin((n - w.climb * 0.5) * 0.62) * sway * 1.25 + rnd(-0.35, 0.35)) * mix(1, mix(free.side, w.held ?? 1, held), hip),
  };
}
