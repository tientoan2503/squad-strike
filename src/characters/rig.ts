import * as THREE from 'three';
import type { Joints, Kit, V3 } from './kit';

const HALF = [['spine', 'hips', 'torso'], ['neck', 'torso', 'head'], ...['0', '1'].flatMap((s) => [
  ['shoulder' + s, 'torso', 'upper' + s], ['elbow' + s, 'upper' + s, 'fore' + s], ['wrist' + s, 'fore' + s, 'hand' + s], ['groin' + s, 'hips', 'thigh' + s], ['knee' + s, 'thigh' + s, 'shin' + s]])];
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), T = new THREE.Vector3(), M = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
const vec = (a: V3) => new THREE.Vector3(...a);

/** Radians a thigh takes a hanging coat along with it, and how much further it can go at the very most. */
const LIFT = 0.45, GIVE = 0.3;

/** Orientation with local +y along `y` and local +z as close to `z` as that allows. */
export function basis(y: THREE.Vector3, z: THREE.Vector3, out: THREE.Quaternion) {
  Y.copy(y).normalize();
  Z.copy(z).addScaledVector(Y, -z.dot(Y)).normalize();
  X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}

/** Bones of one character. Bones are flat: each is placed in the space of `root`, there is no parent chain. */
export class Rig {
  bone: Record<string, THREE.Bone> = {};
  skeleton: THREE.Skeleton;
  /** Lengths and offsets of the rest pose. */
  len: { upper: number; fore: number; thigh: number; shin: number };
  rest: Record<string, { p: THREE.Vector3; back: THREE.Quaternion }> = {};
  joints: Joints;
  /** How much a long coat hangs by its own weight, 0 to 1. At 0 it goes wherever the thighs go. */
  drape = 0;
  constructor(kit: Pick<Kit, 'bones' | 'joints'>, root: THREE.Object3D) {
    const j = (this.joints = kit.joints), q = new THREE.Quaternion(), dist = (a: V3, b: V3) => vec(a).distanceTo(vec(b));
    const at = (n: string, p: V3, r = q.identity()) => { this.rest[n] = { p: vec(p), back: r.clone().invert() }; };
    const limb = (n: string, a: V3, b: V3, z: THREE.Vector3) => at(n, a, basis(vec(b).sub(vec(a)), z, q));
    at('hips', j.waist);
    at('torso', j.waist);
    at('head', j.neck);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, bent = vec(j.elbow[i]).sub(vec(j.shoulder[i]).add(vec(j.wrist[i])).multiplyScalar(0.5));
      // The arm hangs almost straight: lean on where the point of the elbow is.
      bent.normalize().multiplyScalar(0.2).add(new THREE.Vector3(s * 0.3, 0, -1));
      limb('upper' + i, j.shoulder[i], j.elbow[i], bent);
      limb('fore' + i, j.elbow[i], j.wrist[i], bent);
      at('hand' + i, j.wrist[i], basis(vec(j.hand[i].along), vec(j.hand[i].palm).negate(), q));
      const front = new THREE.Vector3(s * 0.2, 0, 1);
      limb('thigh' + i, j.hip[i], j.knee[i], front);
      limb('shin' + i, j.knee[i], j.ankle[i], front);
      this.rest['tail' + i] = this.rest['thigh' + i];
      at('foot' + i, j.ankle[i], basis(new THREE.Vector3(0, 1, 0), vec(j.toe[i]).sub(vec(j.ankle[i])).setY(0), q));
    }
    const joint: Record<string, V3> = { spine: j.waist, neck: j.neck };
    for (const i of [0, 1]) Object.assign(joint, { ['shoulder' + i]: j.shoulder[i], ['elbow' + i]: j.elbow[i], ['wrist' + i]: j.wrist[i], ['groin' + i]: j.hip[i], ['knee' + i]: j.knee[i] });
    for (const n in joint) at(n, joint[n]);
    const inv: THREE.Matrix4[] = [], one = new THREE.Vector3(1, 1, 1);
    const list = kit.bones.map((n) => {
      const b = (this.bone[n] = new THREE.Bone()), r = this.rest[n];
      b.name = n;
      b.position.copy(r.p);
      b.quaternion.copy(r.back).invert();
      root.add(b);
      inv.push(new THREE.Matrix4().compose(r.p, b.quaternion, one).invert());
      return b;
    });
    this.skeleton = new THREE.Skeleton(list, inv);
    this.len = { upper: dist(j.shoulder[1], j.elbow[1]), fore: dist(j.elbow[1], j.wrist[1]), thigh: dist(j.hip[1], j.knee[1]), shin: dist(j.knee[1], j.ankle[1]) };
  }
  /** Lays a limb bone from a to b with its front turned toward `front`. */
  limb(n: string, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3) {
    const o = this.bone[n];
    basis(T.subVectors(b, a), front, o.quaternion);
    o.position.copy(a);
  }
  /** Spreads the turn of hand `i` along the arm the way a real one does, a part each for the shoulder, elbow and wrist, so that no joint is wrung. */
  share(i: number) {
    const o = this.bone['fore' + i], r = this.rest['fore' + i], h = this.rest['hand' + i];
    const rel = Q1.copy(o.quaternion).multiply(r.back).invert().multiply(Q2.copy(this.bone['hand' + i].quaternion).multiply(h.back));
    // At rest the forearm lies along its own local +y.
    Y.set(0, 1, 0).applyQuaternion(Q2.copy(r.back).invert());
    let t = 2 * Math.atan2(rel.x * Y.x + rel.y * Y.y + rel.z * Y.z, rel.w);
    // Hands turn palm up much further than palm down. Counting from there keeps the arm from flipping over near half a turn.
    const mid = i ? -Math.PI / 2 : Math.PI / 2;
    t -= 2 * Math.PI * Math.round((t - mid) / (2 * Math.PI));
    o.quaternion.multiply(Q2.setFromAxisAngle(Y.set(0, 1, 0), t * 0.6));
    this.bone['upper' + i].quaternion.multiply(Q2.setFromAxisAngle(Y, t * 0.2));
  }
  /** Places the helper bones in the middle of every bend. Call after moving the others. */
  settle(only?: RegExp) {
    for (const [h, a, b] of HALF) {
      if (only && !only.test(h)) continue;
      const A = this.bone[a], B = this.bone[b], H = this.bone[h];
      Q1.copy(A.quaternion).multiply(this.rest[a].back);
      Q2.copy(B.quaternion).multiply(this.rest[b].back);
      H.quaternion.slerpQuaternions(Q1, Q2, 0.5);
      H.position.copy(B.position);
    }
    if (!only && this.bone.tail0) for (const i of [0, 1]) this.hang(i);
  }
  /** The coat follows its thigh, but a raised knee lifts it only so far. */
  private hang(i: number) {
    const o = this.bone['tail' + i], thigh = this.bone['thigh' + i], { back } = this.rest['thigh' + i];
    o.position.copy(thigh.position);
    o.quaternion.copy(thigh.quaternion);
    if (!this.drape) return;
    // Straight down, facing the way the hips face.
    const h = Q1.copy(this.bone.hips.quaternion), l = Math.hypot(h.y, h.w) || 1, turn = Q2.copy(thigh.quaternion).multiply(back);
    h.set(0, h.y / l, 0, h.w / l);
    const far = Math.acos(Math.max(-1, Math.min(1, -Y.set(0, -1, 0).applyQuaternion(turn).y)));
    if (far <= LIFT) return;
    const kept = LIFT + GIVE * (1 - Math.exp((LIFT - far) / GIVE));
    o.quaternion.copy(h.slerp(turn, 1 + (kept / far - 1) * this.drape)).multiply(Q2.copy(back).invert());
  }
}

export function skin(g: THREE.BufferGeometry, m: THREE.Material, rig: Rig) {
  const o = new THREE.SkinnedMesh(g, m);
  o.bind(rig.skeleton, new THREE.Matrix4());
  o.boundingSphere = g.boundingSphere; // the real one would be measured vertex by vertex
  o.castShadow = false;
  o.receiveShadow = true;
  return o;
}
