import * as THREE from 'three';
import { WEAPONS } from '../core/defs';
import { basis, type Rig } from './rig';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where the limb bent last points, and to which side its joint went. */
export const LINE = V(), SIDE = V();
const T4 = V(), T5 = V(), T6 = V();

/** Elbow or knee position for a two-bone limb. Also pulls the target in when it is out of reach. */
export function bend(a: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, out: THREE.Vector3) {
  const d = LINE.subVectors(t, a), max = (l1 + l2) * 0.999;
  let len = d.length();
  if (len > max) { d.multiplyScalar(max / len); t.copy(a).add(d); len = max; }
  d.divideScalar(len || 1);
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len || 1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  SIDE.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  return out.copy(a).addScaledVector(d, x).addScaledVector(SIDE, h);
}

/** How each hand sits on a gun, in the gun's own frame (it points along -z): fingers, back of the hand, and wrist relative to the grip. */
export const GRIP = {
  right: { along: V(0.10, -0.42, -0.9), back: V(1, 0.05, 0.05), wrist: V(0.030, 0.012, 0.075) },
  left: { along: V(0.80, 0.34, -0.50), back: V(-0.38, -0.92, -0.05), wrist: V(-0.058, -0.048, 0.036) },
  /** Left hand wrapped around the right one, for pistols. */
  cup: { along: V(0.34, 0.30, -0.89), back: V(-0.92, -0.10, -0.38), wrist: V(-0.034, -0.026, 0.050) },
};
/** The grip that hand `i` takes on a gun. */
export const gripOf = (i: number, weapon: string) => (!i ? GRIP.right : WEAPONS[weapon]?.sidearm ? GRIP.cup : GRIP.left);

const HALFWAY = { along: V(), back: V(), wrist: V() };
/** The left hand's grip while it leaves a gun: k 0 is on the gun, 1 is free. Good until the next call. */
export function leaving(weapon: string, k: number) {
  const on = gripOf(1, weapon);
  if (k <= 0 || on === GRIP.left) return on;
  for (const n of ['along', 'back', 'wrist'] as const) HALFWAY[n].lerpVectors(on[n], GRIP.left[n], Math.min(1, k));
  return HALFWAY;
}

/** Puts one arm on the gun: hand first, then elbow and shoulder follow. `space` takes the gun's frame to the rig's. */
export function holdArm(rig: Rig, i: number, shoulder: THREE.Vector3, grip: THREE.Vector3, space: THREE.Matrix4, pole: THREE.Vector3, h = i ? GRIP.left : GRIP.right) {
  const hand = rig.bone['hand' + i];
  basis(T5.copy(h.along).transformDirection(space), T6.copy(h.back).transformDirection(space), hand.quaternion);
  hand.position.copy(grip).add(h.wrist).applyMatrix4(space);
  reach(rig, i, shoulder, pole);
}
/** Bends arm `i` so that it ends at the hand, wherever that is. */
export function reach(rig: Rig, i: number, shoulder: THREE.Vector3, pole: THREE.Vector3) {
  const wrist = rig.bone['hand' + i].position;
  const el = bend(shoulder, wrist, rig.len.upper, rig.len.fore, pole, T4);
  // The point of the elbow faces away from the line between shoulder and wrist.
  const front = T5.addVectors(shoulder, wrist).multiplyScalar(-0.5).add(el).normalize().addScaledVector(pole, 0.15);
  rig.limb('upper' + i, shoulder, el, front);
  rig.limb('fore' + i, el, wrist, front);
}
