import * as THREE from 'three';
import { BLIZZARD, DISC, DRILL, DRUM, F, FIRE, FOE, LOCK, OWN, SANCTUM, SEED, SMOKE, THORNS, WIRE } from '../core/defs';
import type { Fx } from './fx';
import type { Ent } from './things';
import { inkOf } from './sound';
import { inkAt } from './waves';

/** What each thing on the field does from one frame to the next. */
type V3 = [number, number, number];
export interface Frame {
  dt: number; t: number; eye: THREE.Vector3; fx: Fx;
  /** Something that can be heard happens. */
  onBeat: (kind: string, at: { x: number; y: number; z: number }) => void;
  /** Where everybody tied to a lance stands. */
  tied: () => V3[];
  shine: (e: Ent) => void;
}
type Live = (e: Ent, f: Frame, age: number, left: number) => void;

/** Seconds between two strokes of the drum. */
const BEAT = 1;
const uniforms = (o: THREE.Object3D) => ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
const inOut = (age: number, left: number) => Math.min(1, age * 3) * Math.min(1, Math.max(0.01, left * 1.5));
const open = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
/** Runs `act` once every `gap` seconds. */
function every(e: Ent, age: number, gap: number, act: () => void) { if (age > e.beat) { e.beat = age + gap; act(); } }
const side = (e: Ent, own: number) => (e.hostile ? FOE : own), shadow = (e: Ent, own: number) => (e.hostile ? 0x7a1410 : own);
/** A spot at random on the round area around something. */
function within(e: Ent, r: number) { const a = Math.random() * 7, d = Math.sqrt(Math.random()) * r; return { a, x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d }; }
/** Follows the places the server sends without jumping. Returns how far it was off. */
function glide(e: Ent, dt: number) {
  const o = e.obj.position, k = 1 - Math.exp(-16 * dt), moved = Math.hypot(e.x - o.x, e.z - o.z);
  o.lerp(new THREE.Vector3(e.x, e.y, e.z), k);
  e.obj.rotation.y += Math.atan2(Math.sin(e.yaw - e.obj.rotation.y), Math.cos(e.yaw - e.obj.rotation.y)) * k;
  return moved;
}

const LIVE: Record<string, Live> = {
  shield(e, { dt, t }, age, left) {
    const u = uniforms(e.obj.children[0]);
    u.t.value = t;
    u.hit.value *= Math.exp(-8 * dt);
    u.k.value = Math.min(1, age * 4) * (left < 1.5 ? 0.55 + 0.45 * Math.sin(t * 26) : 1);
  },
  wire(e, { t }, age) {
    const line = (e.obj.getObjectByName('line') as THREE.Mesh).material as THREE.MeshBasicMaterial, set = age * 1000 > WIRE.arm;
    // Enemies only get a thread that catches the light now and then.
    line.opacity = !set ? (Math.sin(t * 40) > 0 ? 0.9 : 0.15) : e.hostile ? 0.45 + 0.5 * Math.max(0, Math.sin(t * 1.7 + e.id)) ** 12 : 0.95;
  },
  gloom(e, { t, fx }, age, left) {
    const [x, z] = inkAt(e, age), front = e.obj.children[0];
    e.obj.position.set(x, e.y, z);
    for (const c of front.children) { const u = uniforms(c); u.t.value = t; u.k.value = Math.min(1, age * 9) * Math.min(1, Math.max(0, left * 6)); }
    every(e, age, 0.07, () => {
      fx.marks.lay('ink', [x, e.y, z], { tone: 0xb48cff, deep: 0x1a0a3a, r: 2.7, dur: 0.9, alpha: 0.85 });
      fx.pieces.throw('petal', [x, e.y + 1.3, z], { n: 4, tone: 0x4a2a90, size: 0.5, life: 0.7, out: 2.6, up: 1.6, grav: 1, drag: 2, from: 1.6 });
    });
  },
  lock(e, { t, fx, onBeat }, age) {
    const l = e.obj.getObjectByName('lamp')!, hurry = 1 + age * 1.6;
    l.position.y = 1.18 + Math.sin(t * 3) * 0.04;
    l.scale.setScalar(0.85 + 0.35 * Math.abs(Math.sin(age * hurry * 3)));
    every(e, age, Math.max(0.16, 0.7 - age * 0.16), () => { onBeat('lock', e); fx.marks.lay('trace', [e.x, e.y, e.z], { tone: side(e, OWN), deep: 0x8a5a10, r: LOCK.radius * Math.min(1, 0.35 + age * 0.2), dur: 0.8, alpha: 0.7 }); });
  },
  drum(e, { t, fx, onBeat }, age, left) {
    every(e, age, BEAT, () => {
      const at: V3 = [e.x, e.y, e.z], ink = inkOf(e.hostile);
      onBeat('drum', e);
      fx.rings.open(at, { ...ink, from: 0.5, to: DRUM.radius * 0.96, tall: 1.5, dur: 0.85 });
      fx.sweeps.run({ at: [e.x, e.y + 0.4, e.z], reach: DRUM.radius + 1.5, speed: 10, tone: ink.tone, trail: 2.4 });
    });
    const u = uniforms(e.obj.getObjectByName('face')!), since = age - (e.beat - BEAT), jolt = Math.exp(-since * 9) * Math.cos(since * 24);
    u.t.value = t;
    u.since.value = since;
    u.k.value = open(age * 2) * Math.min(1, left * 3);
    e.obj.children[0].scale.set(1 + jolt * 0.1, 1 - jolt * 0.2, 1 + jolt * 0.1);
  },
  decoy(e, { dt, onBeat, shine }, age) {
    const run = glide(e, dt) > 0.05;
    shine(e);
    e.copy!.update(dt, { vx: 0, vz: run ? 5.4 : 0, pitch: 0, flags: run ? F.MOVING : 0 });
    if (run) every(e, age, 0.36, () => onBeat('decoy', e));
  },
  bug(e, { dt, t, onBeat, shine }, age) {
    if (glide(e, dt) > 0.02) for (let i = 0; i < 6; i++) { const l = e.obj.getObjectByName(`leg${i}`)!; l.rotation.y = Math.sin(t * 28 + i * 2.1) * 0.5; l.position.y = 0.22 + Math.max(0, Math.cos(t * 28 + i * 2.1)) * 0.05; }
    shine(e);
    every(e, age, 0.16, () => onBeat('bug', e));
  },
  owl(e, { dt, t, onBeat, shine }, age) {
    const flap = Math.sin(t * 15) * 0.6;
    glide(e, dt);
    shine(e);
    e.obj.getObjectByName('left')!.rotation.z = flap;
    e.obj.getObjectByName('right')!.rotation.z = -flap;
    every(e, age, 0.42, () => onBeat('owl', e));
  },
  /** Beats its wings while it is steered, folds them for the dive. */
  hawk(e, { dt, t, fx, onBeat, shine }, age) {
    const flap = e.dive ? 1.15 : Math.sin(t * 13) * 0.5 + 0.08, y = e.obj.position.y;
    glide(e, dt);
    shine(e);
    const sink = (e.obj.position.y - y) / Math.max(dt, 0.001);
    e.obj.rotation.x = Math.max(-1.1, Math.min(0.5, sink * 0.05));
    e.obj.getObjectByName('left')!.rotation.set(0, e.dive ? 0.75 : 0, -flap);
    e.obj.getObjectByName('right')!.rotation.set(0, e.dive ? -0.75 : 0, flap);
    const { x, z } = e.obj.position;
    if (e.dive) { fx.marks.lay('wind', [x, e.obj.position.y, z], { tone: side(e, 0xc8ecff), deep: shadow(e, 0x2f7fd0), r: 0.9, dur: 0.3, face: true, glow: 1.5 }); return; }
    if (Math.random() < dt * 24) fx.spark({ x, y: e.obj.position.y, z, max: 0.45, size: 0.08, r: 0.7, g: 1.5, b: 2.4, a: 0.8, add: 1 });
    every(e, age, 0.55, () => onBeat('owl', e));
  },
  sanctum(e, { dt, t, fx }, age, left) {
    const u = uniforms(e.obj.getObjectByName('bloom')!), k = open(age * 1.6);
    u.open.value = 0.2 + 1.1 * k;
    u.a.value = Math.min(1, left * 1.5) * 0.7;
    e.obj.children[0].rotation.y = t * 0.12;
    if (Math.random() < dt * 26) { const p = within(e, SANCTUM.radius * 0.95); fx.pieces.throw('petal', [p.x, e.y + 0.2, p.z], { n: 1, tone: Math.random() < 0.5 ? 0xffd9ea : 0x9fffe0, size: 0.26, life: 1.8, out: 0.4, up: 1.7, grav: -0.2, drag: 0.4, spin: 3, glow: 1.3 }); }
    every(e, age, 1, () => { fx.marks.lay('petal', [e.x, e.y, e.z], { tone: side(e, 0xa8ffe4), deep: shadow(e, 0x149a86), r: SANCTUM.radius, dur: 1.3, alpha: 0.5 }); fx.light([e.x, e.y + 1.2, e.z], 0x7fffd8, 16, 2); });
  },
  volcano(e, { dt, fx, onBeat }, age, left) {
    const up = open(age * 3.4) * Math.min(1, left * 2.5);
    e.obj.scale.set(0.7 + 0.3 * up, Math.max(0.01, up), 0.7 + 0.3 * up);
    const top = e.y + 1.6 * up;
    for (let i = 0; i < 70 * dt; i++) fx.spark({ x: e.x + (Math.random() - 0.5) * 0.6, y: top, z: e.z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 4, vy: 5 + Math.random() * 6, vz: (Math.random() - 0.5) * 4, grav: 12, max: 1.1, size: 0.09, r: 3.2, g: 1.1, b: 0.2, add: 1 });
    if (Math.random() < dt * 10) fx.spark({ x: e.x, y: top + 0.4, z: e.z, vy: 2.2, max: 1.8, size: 1.2, grow: 1.4, r: 0.12, g: 0.1, b: 0.1, a: 0.4 });
    every(e, age, 0.26, () => { onBeat('drill', e); fx.light([e.x, top + 0.5, e.z], 0xff6a1c, 20, 4); fx.marks.lay('flame', [e.x, top + 0.5, e.z], { tone: 0xffc23c, deep: 0xc42a12, r: 0.9, dur: 0.32, face: true, glow: 1.8 }); });
  },
  keg(e, { dt, fx }) {
    if (Math.random() < dt * 20) fx.spark({ x: e.x + 0.05, y: e.y + 1.06, z: e.z, vx: Math.random() - 0.5, vy: 0.8 + Math.random(), vz: Math.random() - 0.5, max: 0.35, size: 0.045, r: 3, g: 1.4, b: 0.3, add: 1 });
  },
  magnet(e, { fx }, age) {
    e.obj.rotation.y = age * 9;
    every(e, age, 0.12, () => fx.pieces.throw('hex', [e.x, e.y + 0.5, e.z], { n: 3, tone: 0xd8a350, size: 0.2, life: 0.35, out: -11, up: 0.4, from: 4.4, grav: 0 }));
  },
  smoke(e, { t }, age, left) {
    const u = e.obj.children[0].userData.u;
    u.t.value = t;
    u.k.value = Math.min(1, age * 1.8);
    u.a.value = Math.min(1, Math.max(0, left));
    e.obj.children[0].children[0].scale.set(SMOKE.radius * 0.84, 2.3, SMOKE.radius * 0.84).multiplyScalar(Math.min(1, age * 1.8));
  },
  /** The bit eats into the wall; sparks fly back out of the hole, and the way out starts to glow. */
  drill(e, { dt, t, fx, onBeat }, age) {
    const [x, y, z] = e.dir!, out = e.to!, face: V3 = [out[0] - x * DRILL.out * 0.85, out[1], out[2] - z * DRILL.out * 0.85], heat = Math.min(1, age * 1000 / DRILL.delay);
    e.obj.getObjectByName('bit')!.rotation.z = t * 40;
    e.obj.position.set(e.x + (Math.random() - 0.5) * 0.015, e.y + (Math.random() - 0.5) * 0.015, e.z);
    if (heat < 1) for (let i = 0; i < 70 * dt; i++) fx.spark({ x: e.x, y: e.y, z: e.z, vx: -x * 5 + (Math.random() - 0.5) * 5, vy: -y * 5 + Math.random() * 3, vz: -z * 5 + (Math.random() - 0.5) * 5, max: 0.45, size: 0.06, grav: 9, r: 3, g: 1.6, b: 0.4, add: 1 });
    if (Math.random() < dt * 30 * heat) fx.spark({ x: face[0], y: face[1] + (Math.random() - 0.5) * 0.5, z: face[2], vx: x * 1.5, vy: Math.random(), vz: z * 1.5, max: 0.6, size: 0.1, r: 3, g: 1, b: 0.2, add: 1 });
    every(e, age, 0.2, () => {
      fx.light(face, 0xff6a1c, 6 + 22 * heat, 5);
      fx.marks.lay('flame', face, { tone: 0xffb040, deep: 0xa8240c, r: 0.35 + 0.6 * heat, dur: 0.42, face: true, glow: 1.3 + heat });
      if (heat < 1) onBeat('drill', e);
    });
  },
  disc(e, { t, fx, onBeat }, age) {
    const k = Math.min(1, age * 1000 / DISC.wind), at: V3 = [e.x, e.y + DISC.h / 2, e.z];
    e.obj.getObjectByName('core')!.scale.setScalar(0.8 + 0.5 * k + 0.35 * Math.sin(t * (18 + 40 * k)));
    e.obj.getObjectByName('ring')!.scale.setScalar(1 + k * 1.1);
    every(e, age, 0.3 - 0.17 * k, () => {
      fx.marks.lay('shell', at, { tone: side(e, 0xffe468), deep: shadow(e, 0xb87a10), r: DISC.radius * (0.35 + 0.65 * k), dur: 0.45, alpha: 0.35 });
      fx.light(at, 0xffd050, 10 + 24 * k, 9);
      onBeat('disc', e);
    });
  },
  /** Whoever did not sow it only finds it from close by. */
  seed(e, { t, eye }, age) {
    const near = Math.hypot(eye.x - e.x, eye.y - e.y - 1, eye.z - e.z);
    e.obj.visible = !e.hostile || near < SEED.near;
    e.obj.children[0].scale.setScalar(open(age * 4) * (1 + 0.06 * Math.sin(t * 4)));
  },
  thorns(e, { fx }, age, left) {
    const v = e.obj.getObjectByName('vines')!, k = open(age * 2.4) * Math.min(1, Math.max(0.01, left * 2.5));
    v.scale.set(k, k * (0.85 + 0.15 * Math.min(1, age)), k);
    v.rotation.y = (1 - k) * 0.7;
    every(e, age, 0.5, () => { const p = within(e, THORNS.radius * 0.85); fx.pieces.throw('petal', [p.x, e.y + 0.5, p.z], { n: 2, tone: 0xe06a98, size: 0.17, life: 1.2, out: 0.6, up: 1, grav: 1, drag: 1.5 }); });
  },
  lance(e, { tied, eye }, age) {
    const people = age > 0.08 ? tied() : [];
    // It may come down right in front of somebody's eyes.
    e.obj.children[0].visible = Math.hypot(eye.x - e.x, eye.z - e.z) > 1.3;
    e.obj.children[0].scale.setScalar(open(age * 9));
    for (let i = 0; i < 5; i++) {
      const c = e.obj.getObjectByName(`chain${i}`)!, p = people[i], l = p ? Math.hypot(p[0] - e.x, p[2] - e.z) : 0;
      c.visible = !!p && l < 7;
      if (!c.visible) continue;
      const from = new THREE.Vector3(0, 1.15, 0), to = new THREE.Vector3(p[0] - e.x, p[1] + 0.35 - e.y, p[2] - e.z);
      c.position.copy(from);
      c.lookAt(to.clone().add(e.obj.position));
      c.scale.set(1, 1, from.distanceTo(to) * open((age - 0.08) * 7));
    }
  },
  /** The dome turns, ribbons of snow race around its middle low over the ground. */
  blizzard(e, { dt, t, fx }, age, left) {
    const dome = uniforms(e.obj.getObjectByName('dome')!);
    dome.t.value = t;
    dome.k.value = inOut(age * 0.6, left);
    for (let i = 0; i < 3; i++) { const u = uniforms(e.obj.getObjectByName(`drift${i}`)!); u.t.value = t; u.k.value = inOut(age, left); }
    for (let i = 0; i < 90 * dt; i++) {
      const { a, x, z } = within(e, BLIZZARD.radius);
      fx.spark({ x, y: e.y + 0.1 + Math.random() * 0.8, z, vx: -Math.sin(a) * 9 - Math.cos(a) * 2, vy: 0.4, vz: Math.cos(a) * 9 - Math.sin(a) * 2, max: 0.55, size: 0.05 + Math.random() * 0.05, r: 1.5, g: 1.8, b: 2.1, a: 0.9, add: 0.4 });
    }
    if (Math.random() < dt * 9) { const { a, x, z } = within(e, BLIZZARD.radius * 0.9); fx.pieces.throw('shard', [x, e.y + 0.4, z], { n: 1, tone: 0xe2f6ff, size: 0.2, life: 0.8, out: 8, up: 0.6, grav: 0.6, drag: 0.6, yaw: a + Math.PI / 2, spread: 0.2 }); }
  },
  /** Turns faster and pulls its splinters in while somebody takes it. */
  orb(e, { dt, t, eye, fx }, age) {
    const k = e.taken ?? 0, stone = e.obj.getObjectByName('stone')!, splinters = e.obj.getObjectByName('splinters')!, y = 1.15 + Math.sin(t * 1.8) * 0.07;
    stone.position.y = splinters.position.y = y;
    stone.rotation.y += dt * (0.8 + k * 9);
    splinters.rotation.y -= dt * (1.2 + k * 14);
    splinters.scale.setScalar(1 - k * 0.55);
    e.obj.scale.setScalar(open(age * 2.5));
    every(e, age, k ? 0.05 : 0.22, () => {
      const { x, z } = within(e, 1.5), pull = k ? 2.2 : 0;
      fx.spark({ x, y: e.y + 0.1, z, vx: (eye.x - x) * pull * 0.4, vy: 1.1 + k, vz: (eye.z - z) * pull * 0.4, max: 0.9, size: 0.055, r: 2.6, g: 1.7, b: 0.35, add: 1 });
    });
  },
  fire(e, { dt, t, fx }, age, left) {
    const u = uniforms(e.obj.getObjectByName('flames')!);
    u.t.value = t;
    u.k.value = inOut(age, left);
    for (let i = 0; i < 14 * dt || Math.random() < (14 * dt) % 1; i++) {
      const { x, z } = within(e, FIRE.radius);
      fx.spark({ x, y: e.y + 0.6, z, vx: Math.random() - 0.5, vy: 1.6 + Math.random() * 1.6, max: 0.9, size: 0.06, r: 3, g: 1.2, b: 0.2, add: 1 });
    }
    if (Math.random() < dt * 9) fx.spark({ x: e.x, y: e.y + 1, z: e.z, vy: 1.5, max: 1.5, size: 0.9, grow: 1, r: 0.1, g: 0.1, b: 0.1, a: 0.35 });
    if (Math.random() < dt * 14) fx.light([e.x, e.y + 0.8, e.z], 0xff7a28, 22, 5);
  },
};

export function live(e: Ent, f: Frame, now: number) {
  const age = (now - e.born) / 1000, left = (e.until - now) / 1000, patch = e.obj.getObjectByName('patch'), range = e.obj.getObjectByName('range');
  if (patch) { const u = uniforms(patch); u.t.value = f.t; u.k.value = inOut(age, left); }
  if (range) { const u = uniforms(range); u.t.value = f.t; u.k.value = open(age * 3); }
  LIVE[e.kind]?.(e, f, age, left);
}
