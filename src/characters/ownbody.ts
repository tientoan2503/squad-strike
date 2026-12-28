import * as THREE from 'three';
import { F } from '../core/defs';
import type { Probe } from './light';
import { Soldier, posesOf, type Pose } from './soldier';

/** The neck stays at least this far below the eyes, or a tall agent would look into its own collar. */
const GAP = 0.12;
const NECK = new THREE.Vector3(), FORE = new THREE.Vector3();

/** The player's own chest, belly and legs, seen when looking down or sliding. The figure others see, without head and arms, hung from the player's eyes by the neck. */
export class OwnBody {
  root = new THREE.Group();
  private s: Soldier | null = null;
  private slid = 0;
  /** What to wear; the same agent again costs nothing. */
  wear(agent: string) {
    if (this.s?.agent === agent) return;
    this.s?.dispose();
    this.root.add((this.s = new Soldier(agent, 0, { self: true })).root);
  }
  /** The figure itself, for the clocks of the dev tools. */
  get soldier() { return this.s; }
  /** far: use the light mesh. */
  look(l: Probe, far: boolean, cloaked: boolean) {
    this.s?.setLight(l);
    this.s?.lod(far ? 99 : 0);
    this.s?.setCloak(cloaked ? 2 : 0);
  }
  /** eye: where the player looks from. feet: height of the ground under them. pitch: how far they look up. */
  update(dt: number, eye: THREE.Vector3, feet: number, yaw: number, pitch: number, pose: Omit<Pose, 'pitch'>) {
    const { s } = this;
    if (!s) return;
    // The chest does not follow the look: it would swing up into the picture.
    s.update(dt, { ...pose, pitch: 0 });
    this.settle(dt, eye, feet, yaw, pitch, !!(pose.flags & F.SLIDE));
  }
  /** Hangs the figure from the eyes. */
  settle(dt: number, eye: THREE.Vector3, feet: number, yaw: number, pitch: number, slide: boolean) {
    const s = this.s!, { fpBody: a, fpBodySlide: b } = posesOf(s.agent);
    this.slid += ((slide ? 1 : 0) - this.slid) * (1 - Math.exp(-12 * dt));
    const k = this.slid, of = (n: keyof typeof a) => a[n] + (b[n] - a[n]) * k;
    // Looking ahead there is nothing to see, so nothing is drawn.
    this.root.visible = pitch < -0.1 || k > 0.01;
    const neck = s.neck(NECK), size = Math.min(1, (eye.y - feet - GAP) / neck.y), { root } = s;
    root.scale.setScalar(size);
    root.rotation.set(of('bodyLean'), yaw, 0, 'YXZ');
    neck.multiplyScalar(size);
    const tall = neck.y;
    neck.applyQuaternion(root.quaternion);
    FORE.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(of('bodyOut'));
    root.position.set(eye.x + FORE.x - neck.x, feet + of('bodyUp') + tall - neck.y, eye.z + FORE.z - neck.z);
  }
}
