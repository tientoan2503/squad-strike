import * as THREE from 'three';
import { overlaps } from '../../shared/map.js';
import { OWL } from '../core/defs';

type V3 = [number, number, number];

/** Strix's owl as seen by whoever steers it. The server decides where it may go; this side only makes it feel light. */
export class Drone {
  p: THREE.Vector3;
  v = new THREE.Vector3();
  dart = true;
  /** How far it leans into a turn. */
  roll = 0;
  private top: number;

  /** rest: where the player was looking when they took off, to look there again afterwards. */
  constructor(readonly id: number, at: V3, readonly rest: { yaw: number; pitch: number }, readonly until: number) {
    this.p = new THREE.Vector3(...at);
    this.top = at[1] + OWL.high;
  }
  /** Where its eyes are. */
  eye() { return new THREE.Vector3(this.p.x, this.p.y + OWL.h / 2, this.p.z); }

  /** wish: which way the keys point, up included. turn: how far the view swung this frame. */
  update(dt: number, wish: THREE.Vector3, turn: number) {
    if (wish.lengthSq() > 1) wish.normalize();
    this.v.lerp(wish.multiplyScalar(OWL.speed), 1 - Math.exp(-6 * dt));
    this.roll += (Math.max(-0.35, Math.min(0.35, turn / Math.max(dt, 0.004) * 0.05)) - this.roll) * (1 - Math.exp(-5 * dt));
    for (const k of ['x', 'y', 'z'] as const) {
      const old = this.p[k];
      this.p[k] += this.v[k] * dt;
      if (this.p.y > 0.05 && this.p.y < this.top - 0.05 && !overlaps(this.p.x, this.p.y - 0.02, this.p.z, OWL.h + 0.04, OWL.r + 0.02, true)) continue;
      this.p[k] = old;
      this.v[k] = 0;
    }
  }
}
