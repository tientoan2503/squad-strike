import { Vector3 } from 'three';
import { DRILL } from '../core/defs';
import type { Fx } from './fx';
import { SOUND } from './sound';

/** What each skill looks like the moment it is used. Shapes come from marks.ts and pieces.ts; the numbers here are only taste. */
type V3 = [number, number, number];
export interface Cast { at: V3; yaw: number }

/** Two tones an agent paints with: the light one and the deep one behind it. */
const INK = {
  volt: { tone: 0xffa04a, deep: 0xc23a12 }, shade: { tone: 0xb48cff, deep: 0x2a1458 }, strix: { tone: 0xc4f45e, deep: 0x2f7a34 }, falcon: { tone: 0xc8ecff, deep: 0x2f7fd0 },
  mammoth: { tone: 0xffd27a, deep: 0x8a5a24 }, relay: { tone: 0xffe468, deep: 0xb87a10 }, blaze: { tone: 0xffc23c, deep: 0xc42a12 }, mist: { tone: 0xe2f8ff, deep: 0x5aa8d8 },
  lotus: { tone: 0xa8ffe4, deep: 0x149a86 }, tempo: SOUND, white: { tone: 0xffffff, deep: 0xbcd4ff },
};
const above = ([x, y, z]: V3, h: number): V3 => [x, y + h, z];

const CASTS: Record<string, (fx: Fx, c: Cast) => void> = {
  adrenaline(fx, { at }) {
    fx.marks.lay('bolt', at, { ...INK.volt, r: 1.8, dur: 0.6 });
    fx.pieces.throw('bolt', above(at, 0.6), { n: 8, tone: 0xffb45a, size: 0.32, life: 0.6, out: 1.6, up: 3.4, grav: 2, from: 0.5, spin: 3, glow: 1.4 });
  },
  storm(fx, { at }) {
    fx.marks.lay('bolt', at, { ...INK.volt, r: 4.5, dur: 1, glow: 1.6 });
    fx.marks.lay('bolt', above(at, 1.3), { ...INK.volt, r: 2.2, dur: 0.5, face: true, glow: 1.8 });
    fx.marks.lay('veil', at, { ...INK.volt, r: 1, h: 3, dur: 0.9 });
    fx.pieces.throw('bolt', above(at, 1), { n: 20, tone: 0xffb45a, size: 0.5, life: 0.9, out: 5, up: 5, grav: 7, glow: 1.6 });
    fx.light(above(at, 1.4), 0xff8a30, 50, 5);
  },
  dash(fx, { at, yaw }) {
    fx.marks.lay('ink', above(at, 1), { ...INK.shade, r: 1.1, dur: 0.45, face: true });
    fx.pieces.throw('petal', above(at, 1), { n: 12, tone: 0x4a2a90, size: 0.4, life: 0.5, out: 5, up: 0.8, grav: 0, drag: 4, yaw: yaw + Math.PI, spread: 0.5 });
  },
  gloom(fx, { at, yaw }) {
    fx.marks.lay('ink', above(at, 1.2), { ...INK.shade, r: 1.8, dur: 0.6, face: true });
    fx.pieces.throw('petal', above(at, 1.1), { n: 16, tone: 0x3a1c80, size: 0.46, life: 0.7, out: 9, up: 1.4, grav: 0, drag: 2.4, yaw, spread: 0.6 });
  },
  phase(fx, { at }) {
    fx.marks.lay('ink', at, { ...INK.shade, r: 3, dur: 1 });
    fx.marks.lay('ink', above(at, 1.1), { ...INK.shade, r: 1.9, dur: 0.8, face: true });
    fx.marks.lay('veil', at, { ...INK.shade, r: 0.7, h: 2.6, dur: 0.8 });
    fx.pieces.throw('petal', above(at, 0.4), { n: 24, tone: 0x3a1c80, size: 0.5, life: 0.9, out: 1.6, up: 4, grav: 1, drag: 1.4, from: 1 });
  },
  owl(fx, { at }) {
    fx.pieces.throw('feather', above(at, 1.4), { n: 12, tone: 0xb4d878, size: 0.32, life: 1.1, out: 2.4, up: 3, grav: 2.4, drag: 1.4, spin: 4 });
  },
  pierce(fx, { at }) {
    fx.marks.lay('scope', at, { ...INK.strix, r: 4, dur: 1, glow: 1.5 });
    fx.marks.lay('scope', above(at, 1.5), { ...INK.strix, r: 2, dur: 0.9, face: true, glow: 1.5 });
    fx.pieces.throw('shard', above(at, 1.2), { n: 12, tone: 0xc8ee78, size: 0.36, life: 0.7, out: 6, up: 2, grav: 2, glow: 1.3 });
  },
  jet(fx, { at }) {
    fx.marks.lay('wind', at, { ...INK.falcon, r: 3.4, dur: 0.8, glow: 1.3 });
    fx.marks.lay('veil', at, { ...INK.falcon, r: 0.8, h: 4.6, dur: 0.6 });
    fx.dust(at, 10, 5);
    fx.pieces.throw('feather', above(at, 0.8), { n: 14, tone: 0x9fd4ff, size: 0.42, life: 1.3, out: 2.8, up: 5, grav: 2.4, drag: 2, spin: 4 });
  },
  hawk(fx, { at }) {
    fx.marks.lay('wind', above(at, 1.5), { ...INK.falcon, r: 1.1, dur: 0.5, face: true, glow: 1.4 });
    fx.pieces.throw('feather', above(at, 1.4), { n: 10, tone: 0xbfe4ff, size: 0.34, life: 1.1, out: 2.6, up: 3, grav: 2.4, drag: 1.4, spin: 4 });
  },
  feather(fx, { at }) {
    fx.marks.lay('wind', above(at, 1.3), { ...INK.falcon, r: 1.7, dur: 0.6, face: true, glow: 1.5 });
    fx.marks.lay('wind', at, { ...INK.falcon, r: 2.6, dur: 0.8 });
    fx.pieces.throw('feather', above(at, 1.3), { n: 20, tone: 0x9fd4ff, size: 0.5, life: 1.2, out: 3.4, up: 3, grav: 2, drag: 1.6 });
  },
  /** He stamps; the rocks come up where he looked. */
  slam(fx, { at, yaw }) {
    fx.marks.lay('crack', at, { tone: 0xffa038, deep: 0x1c130c, r: 1.8, dur: 0.9, glow: 1.6 });
    for (let i = 1; i < 5; i++) fx.dust([at[0] - Math.sin(yaw) * i * 1.3, at[1], at[2] - Math.cos(yaw) * i * 1.3], 4, 1.6);
  },
  bulwark(fx, { at }) {
    fx.marks.lay('plate', at, { ...INK.mammoth, r: 3, dur: 1 });
    fx.marks.lay('plate', above(at, 1.1), { ...INK.mammoth, r: 1.6, dur: 0.8, face: true });
    fx.pieces.throw('hex', above(at, 0.4), { n: 16, tone: 0xd8a350, size: 0.42, life: 1, out: 1.2, up: 4.6, grav: 5, from: 1.1, spin: 3 });
    fx.light(above(at, 1.4), 0xffb850, 36, 5);
  },
  decoy(fx, { at }) {
    fx.marks.lay('ink', at, { ...INK.shade, r: 1.8, dur: 0.6 });
    fx.pieces.throw('petal', above(at, 0.9), { n: 12, tone: 0x5a34b0, size: 0.36, life: 0.6, out: 2.6, up: 2, grav: 1, drag: 2 });
  },
  revive(fx, { at }) {
    fx.pieces.throw('petal', above(at, 1), { n: 16, tone: 0xffd9ea, size: 0.28, life: 1.4, out: 2.4, up: 3.4, grav: 1.2, drag: 1, from: 0.6, spin: 3 });
    fx.light(above(at, 1.5), 0x7fffd8, 40, 3);
  },
  rocket(fx, { at, yaw }) {
    const back: V3 = [at[0] + Math.sin(yaw) * 0.9, at[1] + 1.4, at[2] + Math.cos(yaw) * 0.9];
    fx.marks.lay('flame', back, { ...INK.blaze, r: 1.2, dur: 0.35, face: true, glow: 1.6 });
    fx.smoke(back, 10, 0.8, 0.3);
    fx.light(back, 0xff8a30, 40, 9);
  },
  quake(fx, { at }) {
    fx.rings.open(at, { ...SOUND, from: 0.6, to: 2.6, tall: 0.9, dur: 0.6 });
  },
  warcry(fx, { at }) {
    fx.rings.open(at, { ...SOUND, from: 0.8, to: 9, tall: 2.6, dur: 1.1 });
    fx.sweeps.run({ at: above(at, 0.8), reach: 26, speed: 24, tone: SOUND.tone, trail: 6, glow: 1.8 });
    fx.pieces.throw('chip', above(at, 1), { n: 22, tone: 0xff7ab4, size: 0.22, life: 1, out: 5, up: 5, grav: 7, glow: 1.3 });
    fx.light(above(at, 1.4), 0xff6aa8, 40, 4);
  },
};
/** Draws the use of a skill. Skills that only throw or build something have nothing here: what they make is the effect. */
export function cast(fx: Fx, skill: string, c: Cast) { CASTS[skill]?.(fx, c); }

/** Mist turns to vapour in one place and takes shape in another. */
export function drift(fx: Fx, a: V3, b: V3) {
  for (const p of [a, b]) {
    fx.marks.lay('crystal', p, { ...INK.mist, r: 2, dur: 0.8 });
    fx.pieces.throw('shard', above(p, 0.6), { n: 14, tone: 0xcdeeff, size: 0.28, life: 0.8, out: 2.6, up: 3, grav: 3, drag: 1.6 });
    fx.smoke(p, 10, 0.7, 0.8);
  }
}
/** Tempo's call runs out over the ground and the walls, as far as she can hear. */
export function pulse(fx: Fx, p: V3, reach: number) { fx.sweeps.run({ at: above(p, 1), reach, speed: 30, tone: SOUND.tone, trail: 5 }); }
/** What comes back to her: bars leap up around somebody who moves. */
export function heard(fx: Fx, p: V3) {
  fx.rings.open(p, { ...SOUND, from: 0.45, to: 1.3, tall: 1.9, dur: 0.85 });
  fx.rings.open(p, { ...SOUND, from: 0.9, to: 2.4, tall: 0.6, dur: 0.85 });
}
/** War drums lift one member of the team: arrows climb around them. */
export function rally(fx: Fx, p: V3) {
  fx.marks.lay('march', p, { ...INK.tempo, r: 0.75, h: 2.7, dur: 1.3, glow: 1.5 });
  fx.pieces.throw('chip', above(p, 0.3), { n: 10, tone: 0xff9ac8, size: 0.16, life: 0.9, out: 0.8, up: 4.5, grav: 4, from: 0.6, glow: 1.4 });
}
/** Health on its way from Lotus to somebody: two strands wound around each other, laid again four times a second for as long as she keeps the key down. */
export function mend(fx: Fx, a: V3, b: V3) {
  const from = above(a, 1.05), to = above(b, 1.1), along = to.map((c, i) => c - from[i]) as V3, h = Math.hypot(...along);
  if (h > 0.5) for (const seed of [0, 1]) fx.marks.lay('stream', from, { tone: seed ? 0xffd0e6 : 0x8affdc, deep: seed ? 0xe0709c : 0x1fae90, r: 0.055, h, along, seed, dur: 0.5, glow: 1.6 });
  fx.marks.lay('petal', to, { ...INK.lotus, r: 0.85, dur: 0.6, face: true, alpha: 0.7 });
  fx.pieces.throw('petal', above(b, 0.4), { n: 4, tone: 0x9fffe0, size: 0.24, life: 0.8, out: 0.4, up: 2, grav: -0.4, from: 0.5 });
}
/** The owl's dart and what it leaves in somebody. */
export function dart(fx: Fx, a: V3, b: V3, hit: boolean) {
  fx.tracer(new Vector3(...a), b, 0xc4f45e);
  fx.marks.lay('scope', b, { ...INK.strix, r: hit ? 1.7 : 0.6, dur: hit ? 0.9 : 0.4, face: true, glow: 1.7 });
  fx.pieces.throw('shard', b, { n: hit ? 12 : 5, tone: 0xc8ee78, size: 0.2, life: 0.6, out: 3, up: 2, grav: 8, glow: 1.4 });
}
/** Falcon shoots forward on the wind. */
export function lunge(fx: Fx, p: V3, d: V3) {
  const from = above(p, 1);
  for (const [r, h, dur] of [[1.9, 7, 0.5], [1.1, 9, 0.42]]) fx.marks.lay('gale', from, { ...INK.falcon, r, h, dur, along: d, glow: 1.4 });
  fx.marks.lay('wind', from, { ...INK.falcon, r: 1.6, dur: 0.4, face: true, glow: 1.4 });
  fx.pieces.throw('feather', from, { n: 14, tone: 0xbfe4ff, size: 0.4, life: 0.9, out: 5, up: 1.6, grav: 1.5, drag: 2, spin: 8 });
}
/** One beat of the war drums. n: which of the three; each is larger than the one before. */
export function beat(fx: Fx, p: V3, r: number, n: number) {
  for (const k of [1, 0.72]) fx.rings.open(p, { ...SOUND, from: 0.8, to: r * k, tall: 1.6 + n * 0.8, dur: 0.75 + n * 0.12 });
  fx.sweeps.run({ at: above(p, 0.8), reach: r, speed: 34, tone: SOUND.tone, trail: 5 + n * 2, glow: 1.6 + n * 0.3 });
  fx.pieces.throw('chip', above(p, 0.6), { n: 14 + n * 8, tone: 0xff7ab4, size: 0.2, life: 0.9, out: 6 + n * 3, up: 4, grav: 8, glow: 1.4 });
  fx.light(above(p, 1.2), 0xff6aa8, 36 + n * 24, 6);
}
/** The ground cracks where rocks are about to break out. */
export function tremble(fx: Fx, p: V3, r: number, dur: number) {
  fx.marks.lay('crack', p, { tone: 0xffa038, deep: 0x1c130c, r: r * 0.8, dur, glow: 1.8 });
  fx.dust(p, 8, 2.4);
}
/** Somebody comes back to life in the middle of a lotus. */
export function reborn(fx: Fx, p: V3) {
  fx.growths.grow('lotus', p, 1.9, 2.6);
  fx.marks.lay('veil', p, { ...INK.lotus, r: 0.95, h: 5, dur: 1.6 });
  fx.pieces.throw('petal', above(p, 0.4), { n: 22, tone: 0xffd9ea, size: 0.3, life: 1.8, out: 0.9, up: 5, grav: 1, drag: 1, from: 1, spin: 3 });
}
/** Thorns shoot up out of the ground where the seed lay. */
export function sprawl(fx: Fx, p: V3, r: number) {
  fx.marks.lay('crack', p, { tone: 0xff8ab8, deep: 0x10180f, r, dur: 1.2, glow: 1.3 });
  fx.pieces.throw('shard', above(p, 0.1), { n: 26, tone: 0x35583e, size: 0.6, life: 0.7, out: r * 1.1, up: 3.6, grav: 11, from: 0.8 });
  fx.pieces.throw('petal', above(p, 0.3), { n: 18, tone: 0xe06a98, size: 0.26, life: 1.2, out: r * 0.8, up: 3.4, grav: 3, drag: 1.4 });
}
/** Shade steps back into the light. */
export function appear(fx: Fx, p: V3) {
  fx.marks.lay('ink', above(p, 1), { ...INK.shade, r: 1.8, dur: 0.6, face: true });
  fx.pieces.throw('petal', above(p, 0.9), { n: 18, tone: 0x5a34b0, size: 0.42, life: 0.7, out: 4, up: 2.4, grav: 1, drag: 2 });
}
/** Shade and her copy trade places. */
export function swap(fx: Fx, a: V3, b: V3) {
  for (const p of [a, b]) {
    fx.marks.lay('ink', above(p, 1), { ...INK.shade, r: 1.5, dur: 0.5, face: true });
    fx.pieces.throw('petal', above(p, 1), { n: 12, tone: 0x5a34b0, size: 0.36, life: 0.6, out: 2.4, up: 1.6, grav: 1, drag: 2 });
  }
}
/** Shade's copy comes apart. shot: somebody fell for it. */
export function vanish(fx: Fx, p: V3, shot: boolean) {
  fx.marks.lay('ink', above(p, 1.1), { ...INK.shade, r: shot ? 2.4 : 1.2, dur: shot ? 0.9 : 0.5, face: true });
  fx.pieces.throw('petal', above(p, 1), { n: shot ? 26 : 10, tone: 0x5a34b0, size: 0.44, life: 0.8, out: shot ? 5 : 2, up: 2.4, grav: 1, drag: 2 });
}
/** Petals drift from Lotus to whoever she guards and open around them. */
export function bond(fx: Fx, a: V3, b: V3) {
  const to = above(b, 1.1), l = Math.hypot(to[0] - a[0], to[1] - a[1], to[2] - a[2]);
  for (let d = 1.2; d < l; d += 0.7) {
    const at = a.map((v, i) => v + (to[i] - v) * (d / l)) as V3;
    fx.pieces.throw('petal', at, { n: 1, tone: d % 1.4 < 0.7 ? 0xffd9ea : 0x9fffe0, size: 0.34, life: 0.5 + d * 0.03, out: 0.3, up: 0.3, grav: 0 });
  }
  fx.marks.lay('petal', b, { ...INK.lotus, r: 2.4, dur: 1, glow: 1.3 });
  fx.marks.lay('petal', to, { ...INK.lotus, r: 1.1, dur: 0.8, face: true });
  fx.pieces.throw('petal', above(b, 0.8), { n: 16, tone: 0xffd9ea, size: 0.32, life: 0.9, out: 1.4, up: 2.6, grav: 1, from: 0.6 });
}
/** The lotus opens and keeps somebody standing. */
export function saved(fx: Fx, p: V3) {
  fx.marks.lay('petal', p, { ...INK.lotus, r: 3, dur: 1.2, glow: 1.6 });
  fx.marks.lay('petal', above(p, 1.1), { ...INK.lotus, r: 1.5, dur: 0.8, face: true, glow: 1.6 });
  fx.pieces.throw('petal', above(p, 0.9), { n: 24, tone: 0xffd9ea, size: 0.4, life: 1.2, out: 4, up: 4, grav: 4, drag: 1 });
  fx.light(above(p, 1.2), 0x7fffd8, 40, 5);
}
/** A crooked bolt between two people. */
export function arc(fx: Fx, a: V3, b: V3) {
  let from = new Vector3(...a);
  for (let i = 1; i <= 5; i++) {
    const k = i / 5, j = i < 5 ? 0.34 : 0, to: V3 = [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * k + (Math.random() - 0.5) * j * 2) as V3;
    fx.tracer(from, to, 0xffa850);
    fx.pieces.throw('bolt', to, { n: 2, tone: 0xffb45a, size: 0.5, life: 0.3, out: 0.6, up: 0.4, grav: 0, glow: 2 });
    from = new Vector3(...to);
  }
  fx.marks.lay('bolt', b, { ...INK.volt, r: 0.9, dur: 0.3, face: true, glow: 2 });
}

/** Ice comes out of the ground at the start of a snow storm. */
export function raise(fx: Fx, p: V3, r: number) {
  fx.marks.lay('crystal', p, { ...INK.mist, r, dur: 1.1 });
  fx.pieces.throw('shard', above(p, 0.3), { n: 20, tone: 0xb4e4ff, size: 0.42, life: 0.9, out: r * 0.9, up: 5, grav: 11, from: 1 });
}

const BURSTS: Record<string, (fx: Fx, p: V3, r: number) => void> = {
  flash(fx, p) {
    fx.marks.lay('bolt', p, { ...INK.white, r: 3.2, dur: 0.4, face: true, glow: 3 });
    fx.pieces.throw('bolt', p, { n: 14, tone: 0xfff2d0, size: 0.4, life: 0.5, out: 9, up: 4, grav: 6, glow: 2 });
    fx.light(p, 0xffffff, 200, 9);
  },
  wire(fx, p, r) {
    fx.light(p, 0xb8f060, 30, 8);
    fx.marks.lay('scope', [p[0], p[1] - 0.35, p[2]], { ...INK.strix, r: r * 1.3, dur: 1, glow: 1.6 });
    fx.marks.lay('scope', above(p, 0.6), { ...INK.strix, r: r * 0.8, dur: 0.7, face: true, glow: 1.7 });
    fx.pieces.throw('shard', p, { n: 12, tone: 0xb4e860, size: 0.26, life: 0.6, out: 3.4, up: 3, grav: 9, glow: 1.4 });
  },
  molotov(fx, p) { fx.marks.lay('flame', above(p, 0.6), { ...INK.blaze, r: 2, dur: 0.5, face: true, glow: 1.5 }); },
  magnet(fx, p) {
    fx.marks.lay('plate', p, { ...INK.mammoth, r: 1.6, dur: 0.6 });
    fx.dust(p, 6, 2);
  },
  yank(fx, p, r) {
    fx.marks.lay('plate', p, { ...INK.mammoth, r, dur: 0.6, glow: 1.4 });
    fx.marks.lay('plate', above(p, 0.9), { ...INK.mammoth, r: 1.5, dur: 0.5, face: true, glow: 1.6 });
    fx.pieces.throw('hex', above(p, 0.6), { n: 30, tone: 0xd8a350, size: 0.34, life: 0.42, out: -17, up: 1, grav: 0, from: r });
    fx.dust(p, 12, 3);
  },
  /** Shade's shadows fly apart around her. */
  veil(fx, p, r) {
    fx.marks.lay('ink', p, { ...INK.shade, r, dur: 1 });
    fx.marks.lay('ink', above(p, 1.2), { ...INK.shade, r: r * 0.4, dur: 0.6, face: true });
    fx.marks.lay('shell', above(p, 1), { ...INK.shade, r: r * 0.8, dur: 0.6 });
    fx.pieces.throw('petal', above(p, 1), { n: 40, tone: 0x3a1c80, size: 0.6, life: 0.9, out: r * 1.5, up: 3, grav: 1, drag: 2 });
  },
  keg(fx, p) { fx.dust(p, 8, 2.6); },
  thorns(fx, p) { fx.pieces.throw('shard', above(p, 0.1), { n: 7, tone: 0x35583e, size: 0.18, life: 0.5, out: 1.6, up: 2, grav: 8 }); },
  /** The lance bites into the ground; what splinters off stays low, the chains do the rest. */
  lance(fx, p, r) {
    fx.light(above(p, 0.8), 0x9adcff, 46, 6);
    fx.marks.lay('crystal', p, { ...INK.mist, r, dur: 1.3, glow: 1.4 });
    fx.pieces.throw('shard', above(p, 0.2), { n: 26, tone: 0xb4e4ff, size: 0.44, life: 0.8, out: 5, up: 5, grav: 12, from: 0.4, glow: 1.2 });
    fx.dust(p, 6, 2);
  },
  /** The disc lets go: a ball of current that opens in every direction at once. */
  disc(fx, p, r) {
    fx.light(p, 0xffd050, 90, 6);
    fx.marks.lay('shell', p, { ...INK.relay, r, dur: 0.75, glow: 1.9 });
    fx.marks.lay('shell', p, { ...INK.white, r: r * 0.45, dur: 0.35, glow: 1.8 });
    fx.marks.lay('trace', p, { ...INK.relay, r: 2.4, dur: 0.5, face: true, glow: 1.9 });
    fx.pieces.throw('chip', p, { n: 26, tone: 0xffd84a, size: 0.15, life: 0.6, out: 12, up: 3, grav: 3, glow: 1.7 });
  },
};

/** Explosions. The grenade everyone carries stays plain; every other blast is drawn in the motif of whoever sent it. */
const BLASTS: Record<string, (fx: Fx, p: V3, r: number) => void> = {
  nade(fx, p, r) {
    fx.light(above(p, 0.6), 0xffd8a0, 50, 8);
    fx.marks.lay('flame', above(p, 1), { tone: 0xfff0d0, deep: 0x7a6a58, r: r * 0.42, dur: 0.4, face: true, glow: 1.5 });
    fx.smoke(p, 22, r / 5, 0.24);
    fx.dust(p, 16, 5);
    fx.pieces.throw('chip', above(p, 0.2), { n: 20, tone: 0x4a4540, size: 0.18, life: 0.9, out: 11, up: 9, grav: 16 });
  },
  bolt(fx, p, r) {
    fx.light(above(p, 0.6), 0xff8a30, 70, 7);
    fx.marks.lay('bolt', above(p, 0.9), { ...INK.volt, r: r * 0.75, dur: 0.5, face: true, glow: 2.2 });
    fx.marks.lay('bolt', above(p, 0.9), { ...INK.white, r: r * 0.36, dur: 0.28, face: true, glow: 2.4 });
    fx.marks.lay('bolt', p, { ...INK.volt, r, dur: 0.9, glow: 1.7 });
    fx.pieces.throw('bolt', above(p, 0.5), { n: 20, tone: 0xffb45a, size: 0.42, life: 0.7, out: 9, up: 6, grav: 10, glow: 1.8 });
  },
  keg(fx, p, r) {
    fx.light(above(p, 0.6), 0xff9a40, 70, 7);
    fx.marks.lay('flame', above(p, 1.1), { ...INK.blaze, r: r * 0.66, dur: 0.6, face: true, glow: 1.7 });
    fx.marks.lay('flame', p, { tone: 0xff7a24, deep: 0x4a1410, r, dur: 0.7, alpha: 0.85 });
    fx.smoke(p, 18, r / 5, 0.12);
    fx.pieces.throw('shard', above(p, 0.4), { n: 18, tone: 0x8e4a2c, size: 0.5, life: 1.1, out: 9, up: 8, grav: 15 });
    fx.pieces.throw('chip', above(p, 0.2), { n: 26, tone: 0xff8a20, size: 0.15, life: 1.1, out: 9, up: 9, grav: 12, glow: 2.2 });
  },
  rocket(fx, p, r) {
    fx.light(above(p, 1.4), 0xffa040, 160, 4);
    fx.marks.lay('flame', above(p, 2.6), { ...INK.blaze, r: r * 0.72, dur: 0.85, face: true, glow: 1.9 });
    fx.marks.lay('flame', above(p, 1.8), { tone: 0xfff2c8, deep: 0xff9a2c, r: r * 0.4, dur: 0.45, face: true, glow: 2.2 });
    fx.marks.lay('flame', p, { tone: 0xff7a24, deep: 0x4a1410, r: r * 1.1, dur: 1.1 });
    fx.marks.lay('veil', p, { ...INK.blaze, r: r * 0.5, h: 6.5, dur: 0.8, glow: 1.5 });
    fx.smoke(p, 34, r / 4.4, 0.1);
    fx.dust(p, 26, 9);
    fx.pieces.throw('shard', above(p, 0.5), { n: 26, tone: 0x5a2a1a, size: 0.62, life: 1.5, out: 13, up: 13, grav: 16 });
    fx.pieces.throw('chip', above(p, 0.4), { n: 44, tone: 0xff8a20, size: 0.2, life: 1.5, out: 14, up: 13, grav: 13, glow: 2.4 });
  },
  /** Slabs of stone break out of the ground. */
  slam(fx, p, r) {
    fx.marks.lay('crack', p, { tone: 0xffa038, deep: 0x1c130c, r: r * 1.15, dur: 2.2, glow: 2 });
    fx.growths.grow('rocks', p, r / 4.4, 1.2);
    fx.pieces.throw('chip', above(p, 0.2), { n: 24, tone: 0x9a8566, size: 0.3, life: 0.9, out: 5, up: 7.5, grav: 15, from: 2 });
    fx.dust(p, 16, 5.5);
    fx.light(above(p, 0.5), 0xff9a30, 34, 6);
  },
  /** The hawk comes down like a hammer of wind. */
  swoop(fx, p, r) {
    fx.light(above(p, 1), 0x9fd4ff, 50, 8);
    fx.marks.lay('wind', p, { ...INK.falcon, r: r * 1.1, dur: 0.8, glow: 1.5 });
    fx.marks.lay('veil', p, { ...INK.falcon, r: 1.2, h: 5, dur: 0.45, glow: 1.5 });
    fx.marks.lay('wind', above(p, 1), { ...INK.falcon, r: r * 0.55, dur: 0.45, face: true, glow: 1.5 });
    fx.dust(p, 16, 7);
    fx.pieces.throw('feather', above(p, 0.5), { n: 26, tone: 0xbfe4ff, size: 0.44, life: 1.2, out: 7, up: 6, grav: 6, drag: 1.8, spin: 6 });
  },
  ember(fx, p, r) {
    fx.light(above(p, 0.6), 0xff8a30, 22, 8);
    fx.marks.lay('flame', above(p, 0.7), { ...INK.blaze, r: r * 0.62, dur: 0.45, face: true, glow: 1.7 });
    fx.marks.lay('flame', p, { tone: 0xff7a24, deep: 0x4a1410, r, dur: 0.8, alpha: 0.85 });
    fx.pieces.throw('chip', above(p, 0.3), { n: 14, tone: 0xff8a20, size: 0.16, life: 0.9, out: 7, up: 6, grav: 13, glow: 2.2 });
    fx.pieces.throw('shard', above(p, 0.3), { n: 6, tone: 0x3a2a24, size: 0.34, life: 0.9, out: 6, up: 6, grav: 15 });
  },
  strike(fx, p, r) {
    fx.light(above(p, 1), 0x9fd4ff, 46, 8);
    fx.marks.lay('veil', p, { ...INK.falcon, r: 0.9, h: 8, dur: 0.5, glow: 1.6 });
    fx.marks.lay('wind', above(p, 1), { ...INK.falcon, r: r * 0.7, dur: 0.5, face: true, glow: 1.5 });
    fx.marks.lay('wind', p, { ...INK.falcon, r, dur: 0.7, glow: 1.4 });
    fx.dust(p, 14, 7);
    fx.pieces.throw('feather', above(p, 0.4), { n: 12, tone: 0xbfe4ff, size: 0.46, life: 1.2, out: 7, up: 7, grav: 6, drag: 1.8 });
  },
  bug(fx, p, r) {
    fx.light(above(p, 0.6), 0xffd050, 50, 7);
    fx.marks.lay('trace', p, { ...INK.relay, r: r * 1.3, dur: 1.1, glow: 1.7 });
    fx.marks.lay('trace', above(p, 0.8), { ...INK.relay, r: r * 0.6, dur: 0.45, face: true, glow: 1.9 });
    fx.pieces.throw('hex', above(p, 0.3), { n: 9, tone: 0x5a6168, size: 0.26, life: 1, out: 6, up: 7, grav: 15 });
    fx.pieces.throw('chip', above(p, 0.3), { n: 18, tone: 0xffd84a, size: 0.14, life: 0.8, out: 8, up: 6, grav: 12, glow: 1.7 });
  },
};

/** One burst of a drill: fire shoots out of the wall along d and spreads as it leaves the hole. */
function jet(fx: Fx, p: V3, d: V3, r: number) {
  const at = (k: number, h = 0): V3 => [p[0] + d[0] * k, p[1] + d[1] * k + h, p[2] + d[2] * k], yaw = Math.atan2(-d[0], -d[2]), hole = at(-DRILL.out + 0.1);
  fx.light(p, 0xff8a30, 90, 6);
  for (const [w, h, dur, tone, deep] of [[1.75, 5.6, 0.5, 0xff8a24, 0xa3260c], [1.2, 4.8, 0.46, 0xffb040, 0xe0481a], [0.62, 3.7, 0.4, 0xfff0b8, 0xffa030]]) fx.marks.lay('jet', hole, { tone, deep, r: w * r / 3.6, h: h * r / 3.6, dur, along: d, glow: 1.8 });
  fx.marks.lay('flame', hole, { ...INK.blaze, r: 0.8, dur: 0.3, face: true, glow: 1.9 });
  fx.pieces.throw('chip', at(-1.2), { n: 26, tone: 0xff8a20, size: 0.16, life: 0.8, out: 15, up: 2.6, grav: 7, yaw, spread: 0.45, glow: 2.3 });
  fx.pieces.throw('shard', at(-1.3), { n: 9, tone: 0x5a4a40, size: 0.42, life: 0.9, out: 11, up: 3, grav: 12, yaw, spread: 0.4 });
  fx.smoke(at(2.6, 0.8), 7, r / 6, 0.5);
}
/** Something thrown came down or went off. d: the way a jet of fire points. */
export function burst(fx: Fx, kind: string, p: V3, r: number, eye: Parameters<Fx['jolt']>[2], d?: V3) {
  if (kind === 'drill' && d) { jet(fx, p, d, r); fx.jolt(p, r, eye); return; }
  if (BURSTS[kind] && !(BLASTS[kind] && r)) { BURSTS[kind](fx, p, r); return; }
  (BLASTS[kind] ?? BLASTS.nade)(fx, p, r);
  fx.jolt(p, r, eye);
}
/** Mist's clouds settle on a bed of frost. */
export function settle(fx: Fx, p: V3) {
  fx.marks.lay('crystal', p, { ...INK.mist, r: 4.2, dur: 1 });
  fx.pieces.throw('shard', above(p, 0.5), { n: 8, tone: 0xcdeeff, size: 0.26, life: 0.9, out: 3, up: 3, grav: 6 });
}
/** An orb breaks up at `p` and flows into whoever took it, who stands at `to`. */
export function taken(fx: Fx, p: V3, to: V3 | null) {
  const from = above(p, 1.15), gold = { tone: 0xffd45a, deep: 0xc06a10 };
  fx.light(from, 0xffc040, 40, 8);
  fx.pieces.throw('shard', from, { n: 16, tone: 0xffd45a, size: 0.24, life: 0.8, out: 3.4, up: 3, grav: 7, glow: 1.6 });
  if (!to) return;
  const end = above(to, 1.1), along = end.map((c, i) => c - from[i]) as V3;
  for (const seed of [0, 1, 2]) fx.marks.lay('stream', from, { ...gold, r: 0.05, h: Math.hypot(...along), along, seed, dur: 0.55, glow: 1.8 });
  fx.marks.lay('veil', to, { ...gold, r: 0.75, h: 2.6, dur: 0.8 });
}
/** What others can see of a state somebody is in: flames, a weak spot, the lotus that guards them. */
export const AURAS: Record<string, (fx: Fx, p: V3, dt: number) => void> = {
  charged(fx, p, dt) {
    if (Math.random() < dt * 7) fx.marks.lay('bolt', above(p, 0.6 + Math.random() * 0.8), { ...INK.volt, r: 0.6, dur: 0.22, face: true, glow: 2 });
  },
  cold(fx, p, dt) {
    if (Math.random() < dt * 22) fx.pieces.throw('shard', above(p, 0.2 + Math.random() * 1.3), { n: 1, tone: 0xcdeeff, size: 0.16, life: 0.8, out: 0.3, up: -0.3, grav: 0.6, from: 0.35, glow: 1.2 });
  },
  reel(fx, p, dt) {
    if (Math.random() < dt * 24) fx.pieces.throw('hex', above(p, 1.85), { n: 1, tone: 0xffcf6a, size: 0.17, life: 0.5, out: 0.6, up: 0.2, grav: 0, from: 0.3, spin: 6, glow: 1.4 });
  },
  burn(fx, p, dt) {
    if (Math.random() < dt * 34) fx.pieces.throw('petal', above(p, 0.2 + Math.random() * 1.2), { n: 1, tone: Math.random() < 0.5 ? 0xff7a18 : 0xffc23c, size: 0.26, life: 0.6, out: 0.5, up: 1.8, grav: -1.5, from: 0.3, glow: 2.2 });
  },
  frail(fx, p, dt) {
    if (Math.random() < dt * 5) fx.marks.lay('trace', above(p, 1.1), { ...INK.relay, r: 0.75, dur: 0.4, face: true, glow: 1.8 });
  },
  bound(fx, p, dt) {
    if (Math.random() < dt * 14) fx.pieces.throw('shard', above(p, 0.35), { n: 1, tone: 0xb8ecff, size: 0.2, life: 0.6, out: 0.4, up: 0.8, grav: 2, from: 0.4, glow: 1.3 });
  },
  /** Whoever steers the owl stands behind a small screen. */
  away(fx, p, dt) {
    if (Math.random() < dt * 6) fx.marks.lay('scope', above(p, 1.75), { ...INK.strix, r: 0.42, dur: 0.4, face: true, glow: 1.5 });
  },
  ward(fx, p, dt) {
    if (Math.random() < dt * 26) fx.pieces.throw('petal', above(p, 0.3 + Math.random() * 1.2), { n: 1, tone: Math.random() < 0.5 ? 0xffd9ea : 0x9fffe0, size: 0.32, life: 0.9, out: 0.4, up: 0.9, grav: 0, from: 0.7, glow: 1.4 });
  },
};
