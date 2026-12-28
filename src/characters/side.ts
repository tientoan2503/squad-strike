// Taking the gun over to the other shoulder. One script for the first-person arms and for the figures.
import * as THREE from 'three';
import type { Hand } from '../weapons/reload';

/** Seconds from one shoulder to the other. */
export const CHANGE = 0.5;
const V = () => new THREE.Vector3(), ease = THREE.MathUtils.smoothstep;
const ALONG = ['along', 'back', 'wrist'] as const, OTHER = V();
const make = (): Hand => ({ at: V(), way: { along: V(), back: V(), wrist: V(), lift: 0 }, off: 0 });

/** Which shoulder the gun is at. Everything held on the left is the mirror image of the same thing on the right; on the way over the gun passes in front of the chest. */
export class Side {
  /** The shoulder it is at or on its way to: 1 right, -1 left. */
  to = 1;
  /** How far on the way, 0..1. */
  t = 1;
  private fresh = true;
  private pair = [make(), make()];
  /** busy: the hands are needed for something else, so a change waits. */
  step(dt: number, left: boolean, busy = false) {
    const want = left ? -1 : 1;
    if (this.fresh) { this.to = want; this.fresh = false; }
    if (this.t >= 1 && want !== this.to && !busy) { this.to = want; this.t = 0; }
    this.t = Math.min(1, this.t + dt / CHANGE);
  }
  get moving() { return this.t < 1; }
  /** From 1 on the right to -1 on the left: what every sideways number is multiplied by. */
  get k() { return this.to * (2 * ease(this.t, 0.12, 0.88) - 1); }
  /** Whether the gun is drawn mirrored yet, -1, or not, 1. It turns over halfway, right in front of the chest. */
  get flip() { return this.t < 0.5 ? -this.to : this.to; }
  /** 0 at either shoulder, 1 halfway. */
  get arc() { return Math.sin(this.t * Math.PI) ** 2; }
  /** What arm `i` does: 0 it is at the trigger, 1 it supports the gun. */
  role(i: number) { return this.flip > 0 ? i : 1 - i; }
  /** How far the arm in a role is on its way to or from the other one. The hand at the trigger leaves first and the other takes its place once it holds the front, so the gun is never let go of. */
  crossing(role: number) {
    const left = (r: number) => (r ? ease(this.t, 0.4, 0.9) : ease(this.t, 0.08, 0.6));
    return this.t >= 1 ? 0 : this.t < 0.5 ? left(role) : 1 - left(1 - role);
  }
  /** Turns what the hands do on the gun, by role, into what they do while they change places. Good until the next call. */
  cross(hands: Hand[]) {
    if (!this.moving) return hands;
    for (const r of [0, 1]) {
      const k = this.crossing(r), a = hands[r], b = hands[1 - r], o = this.pair[r], out = Math.sin(k * Math.PI);
      o.at.copy(a.at).lerp(mirrored(b.at), k);
      // Around the gun, not through it.
      o.at.x += (r ? -0.05 : 0.05) * out;
      o.at.y -= 0.035 * out;
      for (const n of ALONG) o.way[n].copy(a.way[n]).lerp(mirrored(b.way[n]), k);
      o.way.lift = THREE.MathUtils.lerp(a.way.lift ?? 0, b.way.lift ?? 0, k);
      o.off = Math.max(a.off, out);
    }
    return this.pair;
  }
}
const mirrored = (v: THREE.Vector3) => OTHER.set(-v.x, v.y, v.z);
