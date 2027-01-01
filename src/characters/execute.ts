// Finishing someone off from behind: an arm around the neck, a knife from above, and letting go.
// Two figures share one clock. Both poses are functions of it, so any moment can be shown again on /dev/.
import * as THREE from 'three';
import { KILL, clock, moments, type Times } from '../../shared/execute.js';
import { TIP_AT } from '../weapons/knife';
import { reach } from './arms';
import type { Kit } from './kit';
import { basis, type Rig } from './rig';
import type { Stances } from './soldier';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = THREE.MathUtils.smoothstep;

/** On the clock of the motion, which shared/execute.js stretches part by part: the knife goes in, the victim is let go of, and the killer has the gun back in both hands. */
export const STRUCK = 0.65, FREE = 0.76, DONE = 1.2;
/** Metres between the two while they are at it, and how much further back the killer comes from. */
export const NEAR = 0.45, FROM = 0.5;
/** How far the killer still is from that place. */
export const approach = (t: number) => FROM * (1 - ease(t, 0, 0.2));

export type Role = 'killer' | 'victim';
type Stance = Stances['idle'];
/** A number at the moments given, with smooth steps between them. */
type Track = [number, number][];
function at(track: Track, t: number) {
  let i = 0;
  while (i < track.length - 1 && track[i + 1][0] <= t) i++;
  const [t0, a] = track[i], [t1, b] = track[i + 1] ?? [t0 + 1, a];
  return a + (b - a) * ease(t, t0, t1);
}

/** The numbers of the stance on the way, in the units of the sliders. */
const STANCE: Record<Role, Partial<Record<keyof Stance, Track>>> = {
  killer: {
    feet: [[0, 0.17]], stagger: [[0, -0.17]], hipBack: [[0.2, 0], [0.45, 0.06], [STRUCK, -0.02]],
    dip: [[0.15, 0.03], [0.45, 0.03], [STRUCK, 0.09], [0.9, 0.05]],
    lean: [[0.1, 0.2], [0.45, 0.04], [STRUCK, 0.26], [0.9, 0.16]],
    twist: [[0.15, 0.3], [0.45, 0.5], [STRUCK, 0.05], [0.9, 0.3]],
    headNod: [[0.2, 0.15], [0.5, 0.1], [STRUCK, 0.3]], headTurn: [[0, -0.15]], headTilt: [[0.2, 0], [0.4, -0.2]], headSide: [[0.1, 0], [0.3, 0.05]],
  },
  victim: {
    feet: [[0, 0.15]], stagger: [[0, -0.14]],
    hipBack: [[0.12, 0], [0.42, -0.1], [STRUCK, -0.06]],
    dip: [[0.12, 0.05], [0.42, 0.07], [STRUCK, 0.15], [FREE, 0.2]],
    lean: [[0.1, 0.15], [0.4, -0.22], [0.58, -0.24], [STRUCK, -0.04], [FREE, 0.02]],
    twist: [[0.1, 0.35], [0.4, 0.15], [STRUCK, 0.3]],
    headNod: [[0.12, 0.1], [0.36, -0.4], [0.58, -0.38], [0.69, 0.25]], headTurn: [[0.15, 0], [0.4, 0.25]], headTilt: [[0.15, 0], [0.4, -0.22], [STRUCK, 0.2]],
    gunDrop: [[0.12, 0.07], [0.4, 0.2]], gunOut: [[0.12, 0.3], [0.4, 0.26]], gunPitch: [[0.12, 0.1], [0.4, 0.75]], gunTurn: [[0.1, 0.1], [0.4, 0.25]], gunSide: [[0.1, 0.1], [0.4, 0.16]],
  },
};
/** How much of all this is in force: it comes in fast, and the killer goes back to normal at the end. */
const force = (role: Role, t: number) => ease(t, 0, 0.16) * (role === 'killer' ? 1 - ease(t, 0.84, DONE) : 1);

/** Where a hand is: the point its fist closes around, the way its fingers point, and the back of it. */
interface Grab { p: THREE.Vector3; along: THREE.Vector3; back: THREE.Vector3 }
const grab = (): Grab => ({ p: V(), along: V(), back: V() });
/** With a knife held point down out of the bottom of the fist. */
const knifed = (g: Grab, along: THREE.Vector3, blade: THREE.Vector3) => { g.along.copy(along).addScaledVector(blade, -along.dot(blade)).normalize(); g.back.crossVectors(blade, g.along); return g; };
/** The gun hanging in front of the killer: its grip from the waist, the last number from the front of the chest; where the muzzle and the top point. */
export const HUNG: Record<'at' | 'muzzle' | 'top', [number, number, number]> = { at: [-0.1, 0.17, 0.045], muzzle: [0.5, -0.85, 0.12], top: [0.85, 0.5, 0] };
const chests = new WeakMap<Kit, number>();
/** How far the front of the chest is from the waist joint, with whatever is strapped to it. */
function chestOf(kit: Kit) {
  let z = chests.get(kit);
  if (z === undefined) {
    const p = kit.far.attributes.position, { waist, shoulder } = kit.joints, all: number[] = [];
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.13 && p.getY(i) > waist[1] && p.getY(i) < shoulder[0][1] - 0.1) all.push(p.getZ(i) - waist[2]);
    all.sort((a, b) => a - b);
    chests.set(kit, (z = Math.min(0.24, all[Math.floor(all.length * 0.95)] ?? 0.15)));
  }
  return z;
}
/** Which way the elbows of the killer point, in the killer's own frame: the right one at the hip, raised and striking, and the left one around the neck. */
export const ELBOW: Record<'draw' | 'high' | 'down' | 'choke', [number, number, number]> = { draw: [-1, -0.35, -0.35], high: [-0.9, -0.4, 0.55], down: [-1, -0.7, 0.25], choke: [0.5, -0.35, 0.6] };
/** The knife held up, in the killer's own frame, and how far the fist is from the shoulder. */
export const RAISED: Record<'along' | 'blade' | 'at', [number, number, number]> = { along: [-0.4, 0.9, 0.2], blade: [-0.2, -0.45, 0.88], at: [-0.09, 0.31, 0.17] };
/** The strike, in the frame of the victim's chest: the way the fingers point and the way the blade goes. */
export const STAB: Record<'along' | 'blade', [number, number, number]> = { along: [-0.4, -0.5, 1], blade: [0.25, -1, -0.15] };
/** Wrist to the middle of the fist. */
const FIST = 0.075, PALM = 0.03;

const UNDER = basis(V(-0.8, 0.34, 0.5), V(0.38, -0.92, 0.05), new THREE.Quaternion());
const A = V(), B = V(), P = V(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), G1 = grab(), G2 = grab();

/** Something that has a body made of bones. */
export interface Partner { rigging(): { rig: Rig; body: THREE.Object3D } | null }

export class Act {
  /** Seconds since it began. */
  t = 0;
  constructor(readonly role: Role, private other: Partner, private times: Times) {}
  /** 0..1: how far it has been broken off. */
  gone = 0;
  private broken = false;
  /** Breaks off: whatever is left of it fades away. */
  cancel() { this.broken = true; }
  step(dt: number) { this.t += dt; if (this.broken) this.gone = Math.min(1, this.gone + dt / 0.2); }
  /** The moment of the motion that belongs to. */
  private get now() { return clock(this.t, this.times); }
  get over() { return this.gone >= 1 || (this.role === 'killer' && this.t >= moments(this.times).done); }
  /** Where in it the killer is, for the hit zones. */
  get crossing() { return this.role === 'killer' ? { kill: true, k: Math.min(1, this.now / KILL), rest: this.gone } : null; }
  get armed() { return this.gone < 0.5 && this.role === 'killer' && this.now > 0.21 && this.now < 0.93; }
  /** How much of the usual pose is left. */
  get usual() { return 1 - force(this.role, this.now) * (1 - this.gone); }

  stance(st: Stance) {
    const now = this.now, k = 1 - this.usual, set = STANCE[this.role];
    for (const n in set) { const key = n as keyof Stance; st[key] += (at(set[key]!, now) - st[key]) * k; }
  }

  /** Lowers the gun until it hangs across the chest, grip by the right hand and muzzle down to the left, and brings it up again. */
  hang(rig: Rig, kit: Kit, gun: THREE.Object3D) {
    if (this.role !== 'killer') return;
    const { now } = this, k = ease(now, 0, 0.17) * (1 - ease(now, 0.97, DONE)) * (1 - this.gone);
    if (!k) return;
    const { torso } = rig.bone, [x, y] = HUNG.at;
    // The gun points along its own -z, and lies on its side.
    A.set(...HUNG.muzzle).normalize().negate();
    B.set(...HUNG.top).addScaledVector(A, -A.dot(B.set(...HUNG.top))).normalize();
    Q.setFromRotationMatrix(M.makeBasis(P.crossVectors(B, A), B, A)).premultiply(torso.quaternion);
    P.set(x, y, chestOf(kit) + HUNG.at[2]).applyQuaternion(torso.quaternion).add(torso.position);
    gun.position.lerp(P, k);
    gun.quaternion.slerp(Q, k);
  }

  /** Takes the hands off the gun. Call when they are on it and the trunk is in place. */
  arms(rig: Rig, body: THREE.Object3D, knife: THREE.Object3D | null, shoulder: (i: number, out: THREE.Vector3) => THREE.Vector3) {
    const t = this.now;
    if (this.role === 'victim') {
      // The left hand claws at the arm around the neck; at the end it comes loose.
      const { torso } = rig.bone, n = rig.joints.neck, w = rig.joints.waist, g = G1;
      g.p.set(0.04, n[1] - w[1] - 0.05, n[2] - w[2] + 0.19).applyQuaternion(torso.quaternion).add(torso.position);
      g.along.set(-0.6, 0.75, -0.25).normalize().applyQuaternion(torso.quaternion);
      g.back.set(0.25, 0.3, 0.9).applyQuaternion(torso.quaternion);
      this.hand(rig, 1, g, ease(t, 0.16, 0.36), shoulder(1, A), P.set(0.7, -0.8, 0.2).normalize());
      return;
    }
    const mate = this.other.rigging();
    if (!mate) return;
    mate.body.updateWorldMatrix(true, false);
    body.updateWorldMatrix(true, false);
    // From the frame of the other body into this one.
    M.copy(body.matrixWorld).invert().multiply(mate.body.matrixWorld);
    const { torso } = mate.rig.bone, j = mate.rig.joints, facing = Q.setFromRotationMatrix(M).multiply(torso.quaternion).clone();
    const on = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(x - j.waist[0], y - j.waist[1], z - j.waist[2]).applyQuaternion(torso.quaternion).add(torso.position).applyMatrix4(M);
    const toward = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(x, y, z).normalize().applyQuaternion(facing);

    /* The left arm goes over the shoulder and across the throat. */
    const g = G1;
    on(-0.1, j.neck[1] - 0.03, j.neck[2] + 0.15, g.p);
    toward(-1, -0.05, -0.35, g.along);
    toward(-0.35, 0.15, 1, g.back);
    this.hand(rig, 1, g, ease(t, 0.05, 0.26) * (1 - ease(t, FREE - 0.02, 1.08)), shoulder(1, A), P.set(...ELBOW.choke).normalize());

    /* The right one draws the knife at the hip, raises it and brings it down where neck and shoulder meet. */
    const s = rig.joints.shoulder[0], hip = G1, high = G2;
    const own = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(x, y, z);
    knifed(hip, own(0, -0.75, 0.65, A), own(-0.1, -0.6, -0.75, B).normalize());
    const sheath = [s[0] - 0.06, rig.bone.hips.position.y + 0.02, 0.1] as const;
    hip.p.set(...sheath);
    knifed(high, own(...RAISED.along, A), own(...RAISED.blade, B).normalize());
    shoulder(0, high.p).add(A.set(...RAISED.at));
    this.mix(hip, high, ease(t, 0.24, 0.45));
    const down = ease(t, 0.53, STRUCK);
    // In up to the guard, then out the way it came.
    const deep = TIP_AT - 0.13 * ease(t, STRUCK - 0.04, STRUCK) * (1 - ease(t, FREE - 0.04, FREE + 0.06)) + 0.1 * ease(t, FREE, FREE + 0.12);
    toward(...STAB.blade, B);
    knifed(high, toward(...STAB.along, A), B);
    on(j.neck[0] + (j.shoulder[0][0] - j.neck[0]) * 0.42, j.shoulder[0][1] + 0.05, j.neck[2] + 0.02, high.p).addScaledVector(B, -deep);
    this.mix(hip, high, down);
    // Pulled out, it goes back into its sheath.
    knifed(high, own(0, -0.75, 0.65, A), own(-0.1, -0.6, -0.75, B).normalize());
    high.p.set(...sheath);
    this.mix(hip, high, ease(t, FREE + 0.02, 0.92));
    // The hand stays on the grip until the gun hangs, and is on it again before it comes up.
    const k = ease(t, 0.12, 0.23) * (1 - ease(t, 0.91, 1));
    this.hand(rig, 0, hip, k, shoulder(0, A), P.set(...ELBOW.draw).lerp(B.set(...ELBOW.high), ease(t, 0.24, 0.45)).lerp(B.set(...ELBOW.down), down).lerp(B.set(...ELBOW.draw), ease(t, FREE + 0.02, 0.92)).normalize());
    if (!knife) return;
    // It stays in the fist, also while that is on its way.
    const h = rig.bone.hand0, along = A.set(0, 1, 0).applyQuaternion(h.quaternion), back = B.set(0, 0, 1).applyQuaternion(h.quaternion);
    knife.position.copy(h.position).addScaledVector(along, FIST).addScaledVector(back, -PALM);
    const blade = P.crossVectors(along, back);
    knife.quaternion.setFromRotationMatrix(M.makeBasis(back.clone(), along.clone(), blade.clone().negate()));
  }

  private mix(a: Grab, b: Grab, k: number) {
    a.p.lerp(b.p, k);
    // Turned as a whole, so that fingers and back stay square.
    const from = basis(a.along, a.back, Q), to = basis(b.along, b.back, new THREE.Quaternion());
    from.slerp(to, k);
    a.along.set(0, 1, 0).applyQuaternion(from);
    a.back.set(0, 0, 1).applyQuaternion(from);
  }
  /** Moves hand i a share of the way to a grab. */
  private hand(rig: Rig, i: number, g: Grab, k: number, from: THREE.Vector3, pole: THREE.Vector3) {
    k *= 1 - this.gone;
    if (k <= 0) return;
    const h = rig.bone['hand' + i], q = basis(g.along, g.back, new THREE.Quaternion());
    B.set(0, 0, 1).applyQuaternion(q);
    const wrist = g.p.clone().addScaledVector(g.along, -FIST).addScaledVector(B, PALM);
    h.position.lerp(wrist, k);
    // The left hand turns by way of how it lies under a long gun: straight from around a pistol it is half a turn, which could go either way.
    if (i) h.quaternion.slerp(UNDER, Math.min(1, k * 2)).slerp(q, Math.max(0, k * 2 - 1)); else h.quaternion.slerp(q, k);
    // The elbow comes from where it is with both hands on the gun.
    reach(rig, i, from.clone(), new THREE.Vector3(i ? 0.67 : -0.67, -1, -0.25).normalize().lerp(pole, k).normalize());
  }
}
