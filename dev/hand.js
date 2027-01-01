// A hand like that of a person, and how long it takes with a gun. Used for the score on paper (dev/balance.mjs) and by the bots that test guns (dev/labmatch.mjs).
import { AGENTS, falloff, partDamage } from '../shared/config.js';
import { Grip, recoilOf, spreadOf } from '../src/weapons/gunplay.ts';

/** How people fight, guessed until real matches have been counted. d: metres, share: of all duels. poses: how often each of POSES at that distance. */
export const FIGHTS = [
  { d: 4, share: 0.2, poses: { hip: 0.5, walk: 0.3, still: 0.2 } },
  { d: 9, share: 0.25, poses: { hip: 0.3, walk: 0.4, still: 0.3 } },
  { d: 18, share: 0.3, poses: { hip: 0.05, walk: 0.35, still: 0.45, low: 0.15 } },
  { d: 32, share: 0.17, poses: { walk: 0.2, still: 0.5, low: 0.3 } },
  { d: 50, share: 0.08, poses: { walk: 0.1, still: 0.45, low: 0.45 } },
];
/** hip: running without aiming. walk: aiming on the move. still: aiming. low: aiming, crouched. */
export const POSES = { hip: { aimed: 0, speed: 1 }, walk: { aimed: 1, speed: 0.6 }, still: { aimed: 1, speed: 0 }, low: { aimed: 1, speed: 0, crouched: true } };
/** A practised hand. late: seconds until it answers what it sees. off: how wrong it guesses the climb of its gun. k, learn: how hard it corrects. shake: radians a second. first: how far off the first shot is, in radians. track: metres it is off somebody who moves. click: seconds between two pulls of the trigger. wait: how long it holds a slow shot back at most, until the sight is on the body. start: seconds until it pulls against the recoil. strain: how much of that pull turns into shaking, so that a gun that climbs hard is harder to hold. */
export const HAND = { late: 0.2, off: 0.2, k: 3.5, learn: 2, shake: 0.026, first: 0.012, track: 0.11, click: 0.15, wait: 0.7, start: 0.1, strain: 0.35 };
/** Seconds. glass: until a scope has settled. turn: from one enemy to the next. draw: share of the fights that begin with the gun not in hand. quiet: what not being heard is worth. */
export const COST = { glass: 0.28, turn: 0.45, draw: 0.25, quiet: 0.06 };
/** Share of the fights with a second enemy, where the magazine and the reload count; they begin with half a magazine to a full one. */
const SECOND = 0.3, LONGEST = 15; export const DT = 1 / 60;
const TEST = 60, RUNS = 500, VIEW = 74;
/** Shots to a burst, and where the shooter aims: metres above the ground. Everybody picks what suits the gun. */
const BURSTS = [Infinity, 6, 3, 1], AIMS = [1.25, 1.55];
/** Half widths and heights of a body. */
const BODY = [['head', 0.11, 1.5, 1.75], ['chest', 0.22, 1.15, 1.5], ['belly', 0.2, 0.85, 1.15], ['upper', 0.34, 0.95, 1.45], ['thigh', 0.19, 0.45, 0.85], ['shin', 0.19, 0, 0.45]];
const HPS = Object.values(AGENTS).map((a) => a.hp);

/** The same dice for every gun, so that what differs is the gun. */
export function dice(seed) {
  const next = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, bell: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) };
}

/** So many steps of DT until the hand answers. */
const BACK = Math.round(HAND.late / DT);

/** The hand of somebody who fires w at somebody d metres away. x and y: how far off it is, in radians. r: see dice. All times in seconds. */
export class Hand {
  grip = new Grip(); tx = 0; ty = 0; sx = 0; sy = 0; seen = []; last = -9; began = 0;
  constructor(w, pose, r) {
    const s = { crouched: false, air: false, ...pose, burst: 0 };
    Object.assign(this, { w, s, r, sway: r.next() < 0.5 ? 1 : -1 });
    // A narrower view slows the mouse down by as much, and the shaking of the hand with it.
    this.zoom = s.aimed ? Math.tan((w.scope?.fov ?? w.sight ?? VIEW) * Math.PI / 360) / Math.tan(VIEW * Math.PI / 360) : 1;
    this.gap = Math.max(60 / w.rpm, w.auto ? 0 : HAND.click, w.bolt ? w.bolt / 1000 + (s.aimed ? w.aim : 0) : 0);
    this.guess = recoilOf(w, 2, s, 1, 1, () => 0.5).up / this.gap * (1 + r.bell() * HAND.off);
  }
  /** Seconds from seeing somebody to the first shot, on top of what the eye takes. */
  get ready() { const { w, s } = this; return COST.draw * w.draw + (s.aimed ? w.aim + (w.scope ? COST.glass : 0) : 0) - (w.quiet ? COST.quiet : 0); }
  /** Points at somebody new. */
  aim() { const { r } = this, soft = Math.sqrt(this.zoom); this.pulls = 0; this.x = r.bell() * HAND.first * soft; this.y = r.bell() * HAND.first * soft; this.tx = this.ty = this.ix = this.iy = 0; this.seen.length = 0; }
  /** Whether the sight is where it belongs; a gun that fires slowly is not fired before. off: metres to the side, because they move. due: when the shot could have gone. */
  sure(d, off, t, due) { return this.gap < 0.5 || t > due + HAND.wait || Math.hypot(this.x * d + off, this.y * d) < 0.1 + (this.w.pellets > 1 ? this.w.spread * d : 0); }
  /** How far each pellet of the next shot goes astray, in radians. */
  pellets() { const { w, r, x, y } = this, cone = spreadOf(w, this.s); return Array.from({ length: w.pellets }, () => { const a = r.next() * 7, o = Math.sqrt(r.next()) * cone; return [x + Math.cos(a) * o, y + Math.sin(a) * o]; }); }
  /** After a shot at the time t. */
  kick(t) {
    const { w, s, r, grip } = this;
    if (!this.pulls) this.began = t;
    this.last = t; s.burst++;
    const k = recoilOf(w, w.auto ? this.pulls : 0, s, this.sway, grip.held, r.next);
    this.pulls++; this.tx += k.side; this.ty += k.up; grip.rise(k.up);
  }
  /** When the next shot goes, after one that was due at `next`. size: shots to a burst. */
  after(t, next, size) {
    const { w, gap } = this;
    if (this.pulls >= size && w.auto) { this.pulls = 0; return t + gap + 0.22; }
    return !w.auto && size < 6 ? t + gap + (size === 3 ? 0.1 : 0.25) : Math.max(next, t - DT) + gap;
  }
  /** DT goes by. */
  step(t) {
    const { s, r, gap, seen, grip } = this, calm = Math.exp(-DT / 0.1), kick = Math.sqrt(1 - calm * calm);
    // As in src/match/match.ts: the kick comes over a few frames, and the spread of a burst goes once the trigger is let go.
    const come = 1 - Math.exp(-30 * DT); this.x += this.tx * come; this.y += this.ty * come; this.tx -= this.tx * come; this.ty -= this.ty * come;
    if (t > this.last + gap + 0.04) s.burst = Math.max(0, s.burst - DT * 16);
    seen.push([this.x, this.y]);
    if (seen.length > BACK + 1) seen.shift();
    const [ex, ey] = seen.length > BACK ? seen[0] : [0, 0], pull = t - this.last < gap + 0.04 && t - this.began > HAND.start ? this.guess : 0, shake = Math.hypot(HAND.shake * this.zoom, pull * HAND.strain);
    this.sx = this.sx * calm + r.bell() * kick * shake; this.sy = this.sy * calm + r.bell() * kick * shake; this.wx = this.wx * 0.95 + r.bell() * 0.312;
    this.ix += ex * HAND.k * HAND.learn * DT; this.iy += ey * HAND.k * HAND.learn * DT;
    const vy = -(pull + ey * HAND.k + this.iy) + this.sy;
    this.x += (-(ex * HAND.k + this.ix) + this.sx) * DT; this.y += vy * DT; grip.pull(-vy * DT); grip.step(DT);
  }
}

/** Seconds until everybody in the way is down. */
function fight(w, d, pose, size, high, seed) {
  const r = dice(seed), hand = new Hand(w, pose, r);
  let t = hand.ready, foes = r.next() < SECOND ? 2 : 1, hp = HPS[Math.floor(r.next() * HPS.length)], ammo = Math.ceil(w.mag * (0.5 + r.next() * 0.5)), next = t;
  hand.aim(); hand.wx = r.bell();
  for (; t < LONGEST; t += DT) {
    if (t >= next && (ammo <= 0 || hand.sure(d, hand.wx * HAND.track, t, next))) {
      if (ammo <= 0) { ammo = w.mag; next = t + w.reload + (hand.s.aimed ? w.aim : 0); hand.pulls = 0; continue; }
      const hit = new Map();
      for (const [x, y] of hand.pellets()) {
        const px = x * d + hand.wx * HAND.track, py = y * d + high, part = BODY.find(([, wide, from, to]) => Math.abs(px) <= wide && py >= from && py <= to)?.[0];
        if (part) hit.set(part, (hit.get(part) ?? 0) + 1);
      }
      for (const [part, n] of hit) hp -= Math.round(partDamage(w, part) * falloff(w, d) * n);
      ammo--; hand.kick(t);
      if (hp <= 0) {
        if (!--foes) return t;
        hp = HPS[Math.floor(r.next() * HPS.length)]; next = t + COST.turn; hand.aim();
      } else next = hand.after(t, next, size);
    }
    hand.step(t);
  }
  return LONGEST;
}
/** The way of shooting that suits this gun best there: shots to a burst, and how high to aim. */
export function suits(w, d, pose, runs = TEST) {
  let best = null;
  for (const size of BURSTS) for (const high of AIMS) {
    let sum = 0; for (let i = 0; i < runs; i++) sum += fight(w, d, pose, size, high, 9000 + i);
    if (!best || sum < best.sum) best = { sum, size, high };
  }
  return best;
}
/** How long it takes in RUNS fights, shot that way. Sorted. */
export function times(w, d, pose) {
  const best = suits(w, d, pose);
  // Whoever walks slower is easier to hit, which comes to much the same as taking longer.
  return Array.from({ length: RUNS }, (_, i) => fight(w, d, pose, best.size, best.high, i) / Math.sqrt(w.walk)).sort((a, b) => a - b);
}
