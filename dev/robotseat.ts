// The pilot in the seat of the robot, seen from outside through its glass. Only for /?try=robot. The seat itself belongs to the hull (cockpit() in art/mech.py).
import * as THREE from 'three';
import { holdArm } from '../src/characters/arms';
import { Light, type Probe } from '../src/characters/light';
import { Rig } from '../src/characters/rig';
import { dressCat, type Cat } from './robotcat';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** In the frame of the hull: the ground this person would stand on, how large they are there, and the heads of the two levers. */
const FEET = v(0.005, 0.628, -0.040), SIZE = 0.56, LEVER = { x: 0.066, y: 0.712, z: -0.102 };
const HERE = new THREE.Matrix4();

export class Driver {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private rig: Rig;
  private light = new Light();
  private lamp = new THREE.PointLight(0xa8e0ff, 0, 1.3, 1.4);
  constructor(cat: Cat) {
    const { body } = this;
    this.rig = new Rig(cat, body);
    body.add(dressCat(cat, this.rig, this.light));
    body.position.copy(FEET);
    body.scale.setScalar(SIZE);
    body.rotation.y = Math.PI; // people are drawn facing +z
    this.lamp.position.set(0.005, 0.80, -0.115);
    this.group.add(body, this.lamp);
  }
  /** pitch, turn: where the pilot looks; jolt: how far the cabin has dropped, in metres. */
  update(seen: boolean, probe: Probe, pitch: number, turn: number, jolt: number) {
    // The lamp stays, only dark: one light less would have every material built anew
    this.body.visible = seen;
    this.lamp.intensity = seen ? 0.5 : 0;
    if (!seen) return;
    const { rig } = this, { bone: b, joints: j } = rig, lean = 0.10 - jolt * 0.5;
    this.light.set(probe);
    b.hips.position.set(0, j.waist[1], 0);
    b.torso.position.set(0, j.waist[1], 0);
    b.torso.rotation.set(lean, 0, 0);
    b.torso.updateMatrix();
    const on = (p: readonly number[]) => v(p[0], p[1] - j.waist[1], p[2]).applyMatrix4(b.torso.matrix);
    b.head.position.copy(on(j.neck));
    b.head.rotation.set(-pitch * 0.5 + 0.04, THREE.MathUtils.clamp(turn, -0.7, 0.7), 0, 'YXZ');
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, at = v(s * LEVER.x / SIZE, (LEVER.y - FEET.y) / SIZE, (FEET.z - LEVER.z) / SIZE);
      // The palm comes in from outside, the fingers go round the front
      holdArm(rig, i, on(j.shoulder[i]), at, HERE, v(s * 0.75, -1, -0.35).normalize(), { along: v(-s * 0.25, -0.25, 1).normalize(), back: v(s, 0.35, 0.2).normalize(), wrist: v(s * 0.010, 0.012, -0.030) });
      rig.share(i);
    }
    rig.settle();
  }
}
