// The pilot on foot, seen through their own eyes: the shared arms of first person and a wrench. Only for /?try=robot.
import * as THREE from 'three';
import { holdArm } from '../src/characters/arms';
import { Light, type Probe } from '../src/characters/light';
import { Mood, armMaterial } from '../src/characters/materials';
import { Rig, skin } from '../src/characters/rig';
import { sleevesOf } from '../src/characters/sleeves';
import { makeGun } from '../src/weapons/guns';
import { WRENCH } from './robotkit.js';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), smooth = THREE.MathUtils.smoothstep;
/** The right fist round the handle: the wrench points along -z, out past the thumb. */
const FIST = { along: v(0.05, -0.93, -0.36), back: v(1, 0.05, 0), wrist: v(0.030, 0.070, 0.028) };
const OTHER = { along: v(0.35, 0.55, -0.76), back: v(-0.8, 0.45, -0.1), wrist: v(-0.02, -0.03, 0.06) };
/** Where the fist is and how the wrench is turned: x, y, z in metres, then pitch, turn and roll. t: from 0 to 1 through a blow. */
type Key = [t: number, x: number, y: number, z: number, pitch: number, turn: number, roll: number];
const REST: Key = [0, 0.19, -0.215, -0.40, 1.02, 0.28, -0.12], HIT = WRENCH.at / WRENCH.every;
const BLOWS: Key[][] = [
  // From over the right shoulder down to the left
  [REST, [HIT * 0.55, 0.31, -0.02, -0.40, 1.35, -0.75, -0.35], [HIT, 0.09, -0.10, -0.52, 0.62, 0.42, 0.35], [HIT + 0.13, -0.07, -0.20, -0.46, 0.12, 1.25, 0.8], [1, ...(REST.slice(1) as [number, number, number, number, number, number])]],
  // And back again from the left
  [REST, [HIT * 0.55, -0.06, -0.10, -0.44, 0.75, 1.35, 0.5], [HIT, 0.10, -0.11, -0.52, 0.62, 0.20, -0.2], [HIT + 0.13, 0.28, -0.15, -0.44, 0.45, -0.85, -0.6], [1, ...(REST.slice(1) as [number, number, number, number, number, number])]],
];
/** The wrench it carries is smaller than the one that was built. */
const SMALL = 0.78, E = new THREE.Euler(0, 0, 0, 'YXZ'), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();

export class Pilot {
  readonly root = new THREE.Group();
  private hold = new THREE.Group();
  private rig: Rig;
  private light = new Light();
  /** How far through a blow, 0 to 1; 1 is at rest. */
  t = 1;
  /** Which of the two blows it is. */
  blow = 1;
  private bob = 0;
  private stop = 0;
  private up = 0;
  /** Running flat out both arms are thrown behind, as seen from outside (robotwalk.ts). */
  private dash = 0;
  constructor(agent: string) {
    const arms = sleevesOf(agent)!, group = new THREE.Group();
    this.rig = new Rig(arms, group);
    const m = skin(arms.mesh, armMaterial(arms, this.light, new Mood()), this.rig);
    group.add(m);
    const wrench = makeGun('robo_wrench').group;
    wrench.scale.setScalar(SMALL);
    this.hold.add(wrench);
    this.root.add(group, this.hold);
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
    this.root.visible = false;
  }
  draw() { this.up = 0; this.t = 1; this.root.visible = true; }
  /** Begins a blow if the last one is over. */
  strike() { if (this.t < 1 || this.up < 0.8) return; this.t = 0; this.blow = 1 - this.blow; }
  /** The wrench stops for a moment in what it hit. */
  bite() { this.stop = 0.06; }

  /** Gives true in the moment the blow lands. */
  update(dt: number, probe: Probe, speed: number, sway: THREE.Vector3, flat = false, raise = 0) {
    if (!this.root.visible) return false;
    this.light.set(probe);
    this.up = Math.min(1, this.up + dt * 3);
    const was = this.t;
    if (this.stop > 0) this.stop -= dt; else this.t = Math.min(1, this.t + dt / WRENCH.every);
    this.bob += dt * speed * 2.6;
    this.dash += ((flat && this.t >= 1 ? 1 : 0) - this.dash) * (1 - Math.exp(-dt * (this.t < 1 ? 30 : 9)));
    const keys = BLOWS[this.blow], i = Math.max(1, keys.findIndex((k) => k[0] >= this.t)), a = keys[i - 1], b = keys[i], q = (this.t - a[0]) / (b[0] - a[0]);
    // Slow into the swing, fastest where it lands
    const k = i === 2 ? q * q : i === 3 ? 1 - (1 - q) ** 2 : smooth(q, 0, 1), go = Math.min(1, speed / 5), low = 1 - this.up * (2 - this.up);
    this.hold.position.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k)
      .add(v(Math.cos(this.bob) * 0.012 * go + sway.x, Math.abs(Math.sin(this.bob)) * -0.018 * go + sway.y - low * 0.4, 0));
    Q1.setFromEuler(E.set(a[4], a[5], a[6]));
    Q2.setFromEuler(E.set(b[4], b[5], b[6]));
    this.hold.quaternion.slerpQuaternions(Q1, Q2, k).slerp(Q1.setFromEuler(E.set(0.25, -2.5, 0)), this.dash);
    this.hold.position.lerp(v(0.36, -0.34 + Math.sin(this.bob * 2) * 0.01, -0.02), this.dash);
    // Up to the sky, to call the robot
    if (raise) { this.hold.position.lerp(v(0.17, 0.02, -0.46), raise); this.hold.quaternion.slerp(Q1.setFromEuler(E.set(1.35, 0.1, -0.1)), raise); }
    this.hold.updateMatrixWorld(true);
    this.arm(0, v(0.25, -0.30, 0.06), v(), this.hold.matrixWorld, FIST);
    // The other hand is up before the chest, for balance
    const guard = new THREE.Matrix4().makeTranslation(-0.21 - Math.cos(this.bob) * 0.01 * go, -0.30 + Math.abs(Math.sin(this.bob + 1.5)) * -0.015 * go - low * 0.3 - this.dash * 0.12, -0.36 + this.dash * 0.34);
    this.arm(1, v(-0.25, -0.34, 0.06), v(), guard, OTHER);
    this.rig.settle(/^(elbow|wrist)/);
    return was < HIT && this.t >= HIT;
  }
  private arm(i: number, from: THREE.Vector3, grip: THREE.Vector3, space: THREE.Matrix4, h: typeof FIST) {
    const to = grip.clone().add(h.wrist).applyMatrix4(space), gap = to.distanceTo(from) - (this.rig.len.upper + this.rig.len.fore) * 0.93;
    if (gap > 0) from.addScaledVector(to.sub(from).normalize(), gap);
    holdArm(this.rig, i, from, grip, space, v(i ? -0.7 : 0.7, -1, 0.2).normalize(), h);
    this.rig.share(i);
  }
}
