// The robot from outside, for /?try=robot: feet that stand still on the ground, a hull that turns over them, and two arms that aim.
// The model is "Le Epic Mech" by Jungle Jim (CC-BY-4.0), see art/mech.py.
import * as THREE from 'three';
import { makeGun, type Gun } from '../src/weapons/guns';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
/** The model (art/mech.py) is about a metre high; the robot is this many times larger. */
const SIZE = 3;
/** Joints of the right leg as it stands in the model. */
const HIP = v(0.165, 0.450, 0.020), KNEE = v(0.206, 0.286, 0.007), ANKLE = v(0.246, 0.075, 0.086);
const THIGH = HIP.distanceTo(KNEE), SHIN = KNEE.distanceTo(ANKLE);
/** Half the space between the feet in metres: standing, walking, and stepping to the side, where they must not meet. */
const STAND = 0.56, WALK = 0.43, ASIDE = 0.63;
/** From the ankle to the ball of the foot. The robot never stands with its knees straight: the hull hangs this much lower than in the model. */
const BALL = 0.15, SIT = 0.014;
const ELBOW = [v(-0.304, 0.583, 0.012), v(0.286, 0.600, 0.020)], UP = v(0, 1, 0), AHEAD = v(0, 0, -1), FRONT = v(0, 0, 1), X = v(), Y = v(), Z = v(), TURN = new THREE.Matrix4();
/** Puts a bone at one joint, its length towards the next, its front to fwd. */
function aim(g: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, fwd: THREE.Vector3) {
  Y.subVectors(from, to).normalize();
  X.crossVectors(fwd, Y).normalize();
  Z.crossVectors(X, Y);
  g.quaternion.setFromRotationMatrix(TURN.makeBasis(X, Y, Z));
  g.position.copy(from);
}

/** What the body needs to know of the robot. step grows by one with every footfall; pace is footfalls a second. */
export interface Moves { p: THREE.Vector3; v: THREE.Vector3; yaw: number; pitch: number; turn: number; step: number; pace: number; run: number; thud: number; lookYaw: number; lookPitch: number; /** Off the ground. */ air: boolean; /** 0 to 1: knees bent for a jump. */ squat: number; /** 0 to 1: feet planted wide apart. */ brace: number; /** Radians the guns are held up. */ tilt: number; climb: Climb | null }
/** On the way over something: k from 0 to 1, on: where the first foot is put down on top of it. */
export interface Climb { k: number; on: THREE.Vector3 }
interface Foot { side: 1 | -1; at: THREE.Vector3; from: THREE.Vector3; yaw: number; yaw0: number; k: number; roll: number; /** How far it still is from where it should be off the ground. */ off: THREE.Vector3; thigh: THREE.Group; shin: THREE.Group; foot: THREE.Group }

/** Turns the two sets of barrels of the gun, each about its own middle. */
export function turnBarrels(g: Gun, angle: number) {
  for (const [o, c, way] of [[g.mag, g.muzzle, 1], [g.bolt, g.sight, -1]] as const) {
    o.rotation.z = angle * way;
    o.position.copy(c).applyAxisAngle(FRONT, angle * way).negate().add(c);
  }
}

export class RobotBody {
  readonly root = new THREE.Group();
  readonly arms: Gun[] = [makeGun('mech_l'), makeGun('mech_r')];
  private body = makeGun('mech_body');
  readonly hull = new THREE.Group();
  private hips = new THREE.Group();
  readonly feet: Foot[];
  private lean = v();
  private dip = 0;
  private wide = STAND;
  private shift = v();
  private knee = v();
  private was: 'ground' | 'air' | 'climb' = 'ground';

  constructor() {
    this.root.scale.setScalar(SIZE);
    this.hull.add(this.body.group);
    this.hips.add(this.body.bolt);
    this.root.add(this.hips, this.hull);
    this.arms[0].bolt.visible = false; // the rocket that flies
    this.arms.forEach((a, i) => { a.group.position.copy(ELBOW[i]); a.group.rotation.order = 'YXZ'; this.hull.add(a.group); });
    this.hull.rotation.order = 'YXZ';
    // Each piece of a leg hangs in a group that sits at its joint and points along its bone; there it keeps the place it has in the model
    this.feet = ([-1, 1] as const).map((side) => {
      const leg = makeGun('mech_leg'), mirror = new THREE.Group(), hang = (piece: THREE.Object3D, from: THREE.Vector3, to?: THREE.Vector3) => {
        const g = new THREE.Group();
        if (to) aim(g, from, to, AHEAD); else g.position.copy(from);
        g.updateMatrix();
        piece.applyMatrix4(g.matrix.clone().invert());
        g.add(piece);
        mirror.add(g);
        return g;
      };
      const shin = hang(leg.mag, KNEE, ANKLE), foot = hang(leg.bolt, ANKLE), thigh = hang(leg.group, HIP, KNEE);
      // The left leg is the right one in a mirror
      mirror.scale.x = side;
      this.hips.add(mirror);
      foot.rotation.order = 'YXZ';
      return { side, at: v(), from: v(), yaw: 0, yaw0: 0, k: 1, roll: 0, off: v(), thigh, shin, foot };
    });
    // So large a thing keeps its full shape for longer than a gun does
    this.root.traverse((m) => { if (m instanceof THREE.LOD) m.levels[1].distance = 24; });
    // Its plates are single sheets, seen from behind too: in the barrels, under the shoulders
    this.root.traverse((m) => { if (m instanceof THREE.Mesh && m.material.normalMap) m.material.side = THREE.DoubleSide; });
    this.show(false);
  }
  /** Puts glass into the canopy. */
  glaze(glass: THREE.Material) { this.body.group.traverse((o) => { if (o instanceof THREE.Mesh && o.material.transparent) { o.material = glass; o.renderOrder = 3; } }); }
  /** From the seat only its shadow is there. */
  show(on: boolean) { this.root.traverse((m) => { if (on) m.layers.enable(0); else m.layers.disable(0); m.layers.enable(2); }); }

  /** Turns the barrels, each set about its own middle. */
  spin(angle: number) { turnBarrels(this.arms[1], angle); }
  /** Where shots leave an arm, in the world: the rocket from its pod, bullets from the upper and the lower barrels in turn. */
  mouth(i: number, low = false) { const a = this.arms[i]; return a.group.localToWorld((low ? a.sight : a.muzzle).clone()); }

  private rest(f: Foot, p: THREE.Vector3, yaw: number, out: THREE.Vector3) { return out.set(Math.cos(yaw) * f.side * this.wide, 0, -Math.sin(yaw) * f.side * this.wide).add(p); }
  /** Puts both feet down where the robot stands. */
  stand(m: Moves) { for (const f of this.feet) { this.rest(f, m.p, m.yaw, f.at); f.yaw = m.yaw; f.k = 1; f.roll = 0; } }

  update(m: Moves, dt: number, kicks: number[], droop: number) {
    const go = m.pace > 0.35, cycle = 2 / Math.max(m.pace, 0.5), to = v();
    // To the side the legs do not reach as far, so the feet stay down for a shorter time
    const aside = Math.abs(m.v.x * Math.cos(m.yaw) - m.v.z * Math.sin(m.yaw)) / Math.max(m.v.length(), 0.5), duty = mix(0.6, mix(0.5, 0.42, aside), m.run);
    const now = m.climb ? 'climb' : m.air ? 'air' : 'ground', fresh = now !== this.was;
    if (now === 'ground' && this.feet.some((f) => f.at.distanceTo(m.p) > 2)) this.stand(m);
    if (fresh && now === 'ground') for (const f of this.feet) { f.at.y = m.p.y; f.k = 1; }
    this.was = now;
    this.wide = mix(this.wide, mix(STAND, mix(WALK, ASIDE, aside), m.run) + 0.16 * m.brace, 1 - Math.exp(-dt * 6));
    if (now !== 'ground') this.aloft(m, dt, fresh);
    else this.feet.forEach((f, i) => {
      // Half a beat apart; a foot lands on every whole step
      const c = ((m.step + i) % 2) / 2, other = this.feet[1 - i];
      if (f.k >= 1) {
        const off = this.rest(f, m.p, m.yaw, to).distanceTo(f.at), twist = Math.abs(m.yaw - f.yaw);
        if (go ? (c > duty && c < 0.9) : (off > (m.brace >= 1 ? 0.45 : 0.09) || twist > 0.16 + 0.4 * m.brace) && other.k >= 1) { f.k = 0; f.from.copy(f.at); f.yaw0 = f.yaw; }
      }
      if (f.k < 1) {
        const time = go ? clamp((1 - duty) * cycle, 0.16, 0.6) : 0.3, last = f.k;
        f.k = Math.min(1, f.k + dt / time);
        if (go && c < duty * 0.5 && last > 0.3) f.k = 1;
        const wait = (1 - f.k) * time, lead = go ? wait + duty * cycle / 2 : wait, s = f.k * f.k * (3 - 2 * f.k);
        this.rest(f, m.p, m.yaw + m.turn * wait, to).addScaledVector(m.v, lead);
        to.y = m.p.y;
        f.at.lerpVectors(f.from, to, s);
        // Up with the knee first, then a stamp
        f.at.y = mix(f.from.y, m.p.y, s) + Math.sin(f.k ** 0.85 * Math.PI) * mix(0.09, mix(0.2, 0.12, aside), m.run);
        f.yaw = mix(f.yaw0, m.yaw + m.turn * wait, s);
      }
    });

    // The hips look halfway between the feet, the hull where it aims
    let yaw = clamp((this.feet[0].yaw + this.feet[1].yaw) / 2, m.yaw - 0.7, m.yaw + 0.7), rise = Math.sin((m.step % 1) * Math.PI), sway = Math.sin(m.step * Math.PI);
    const cos = Math.cos(m.yaw), sin = Math.sin(m.yaw), ahead = -(m.v.x * sin + m.v.z * cos), across = m.v.x * cos - m.v.z * sin, k = 1 - Math.exp(-dt * 7);
    this.lean.set(mix(this.lean.x, -ahead * 0.032, k), 0, mix(this.lean.z, -across * 0.022 + m.turn * 0.02, k));
    // The hip of the leg that reaches forward goes along with it, and the weight moves over the foot that stands
    yaw -= Math.cos(m.step * Math.PI) * 0.13 * m.run * clamp(ahead / 2, -1, 1);
    this.shift.set(cos, 0, -sin).multiplyScalar(-sway * mix(0.10, 0.04, aside) * m.run);
    this.root.position.copy(m.p).add(this.shift);
    this.body.bolt.rotation.z = sway * 0.05 * m.run;
    let y = m.thud * 0.9 - m.squat * 0.34 - m.brace * 0.16 + m.run * (0.07 * rise - 0.07), low = 0;
    // The hull comes down when a foot on the ground would be out of reach
    if (now === 'ground') for (const f of this.feet) if (f.k >= 1) {
      to.copy(f.at).sub(this.root.position).applyAxisAngle(UP, -yaw);
      const wide = Math.max(Math.abs(to.x) - HIP.x * SIZE, 0), long = Math.max(Math.abs(to.z + ANKLE.z * SIZE - HIP.z * SIZE) - 0.2, 0), reach = (THIGH + SHIN) * SIZE - 0.03;
      low = Math.min(low, Math.sqrt(Math.max(reach * reach - wide * wide - long * long, 0.1)) + ANKLE.y * SIZE - (HIP.y - SIT) * SIZE - y);
    }
    this.dip = mix(this.dip, Math.max(low, -0.3), 1 - Math.exp(-dt * (low < this.dip ? 30 : 8)));
    y += this.dip;
    this.hips.position.y = this.hull.position.y = y / SIZE - SIT;
    this.hips.rotation.y = yaw;
    this.hull.rotation.set(this.lean.x + m.thud * 0.25 - m.squat * 0.16 - (m.climb ? Math.sin(m.climb.k * Math.PI) * 0.2 : 0), m.yaw, this.lean.z + sway * 0.045 * m.run + (m.climb ? Math.sin(m.climb.k * Math.PI * 2) * 0.07 : 0));

    this.arms.forEach((a, i) => {
      const s = i ? 1 : -1, swing = sway * s * 0.05 * m.run;
      a.group.position.z = ELBOW[i].z + kicks[i] * 0.3 / SIZE;
      a.group.rotation.set(m.pitch + m.tilt - this.lean.x + 0.02 + kicks[i] * 0.16 - (i ? droop : 0) * 0.5 + swing, s * 0.05, 0);
    });
    for (const f of this.feet) this.leg(f, m, yaw, y - SIT * SIZE);
    this.root.updateMatrixWorld(true);
  }

  /** Off the ground the legs hang below the hull; on the way over something the left foot steps on it and the right one is drawn after. */
  private aloft(m: Moves, dt: number, fresh: boolean) {
    const to = v(), smooth = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }, cos = Math.cos(m.yaw), sin = Math.sin(m.yaw);
    for (const f of this.feet) {
      if (fresh) f.from.copy(f.at);
      this.rest(f, m.p, m.yaw, to);
      if (!m.climb) {
        // One leg a little before the other
        const s = f.side * 0.16;
        to.x -= sin * s; to.z -= cos * s;
        to.y += 0.1 + (f.side > 0 ? 0.1 : 0);
      } else if (f.side < 0) {
        const { k, on } = m.climb, step = v(cos * f.side * this.wide * 0.6, 0, -sin * f.side * this.wide * 0.6).add(on);
        if (k < 0.8) { const s = k / 0.4, go = smooth(s * 1.15 - 0.15); to.lerpVectors(f.from, step, go * go).setY(mix(f.from.y, on.y, smooth(s * 1.5)) + Math.sin(clamp(s, 0, 1) * Math.PI) * 0.22); } else { const s = smooth((k - 0.8) / 0.2); to.lerpVectors(step, to.clone(), s); to.y += Math.sin(s * Math.PI) * 0.12; }
      } else {
        const { k, on } = m.climb, s = smooth((k - 0.36) / 0.5), top = on.y + 0.3 * Math.sin(clamp((k - 0.4) / 0.6, 0, 1) * Math.PI);
        to.lerpVectors(f.from, to.clone(), s).setY(mix(mix(f.from.y, top, smooth((k - 0.34) / 0.22)), m.p.y, smooth((k - 0.8) / 0.2)));
      }
      if (fresh) f.off.subVectors(f.at, to); else f.off.multiplyScalar(Math.exp(-dt * 11));
      f.at.copy(to).add(f.off);
      f.yaw = f.yaw0 = m.yaw + (f.yaw - m.yaw) * Math.exp(-dt * 9);
      f.k = 1;
    }
  }

  private leg(f: Foot, m: Moves, yaw: number, y: number) {
    // The foot as the hips see it, in the size of the model and as if every leg were the right one
    const at = f.at.clone().sub(this.root.position).applyAxisAngle(UP, -yaw), turn = (f.yaw - yaw) * f.side;
    at.y -= y;
    at.divideScalar(SIZE);
    at.x *= f.side;
    // Left behind, the heel comes up over the ball of the foot; in the air it drops again, toes up before it lands
    const behind = (at.z * Math.cos(turn) + (at.x - HIP.x) * Math.sin(turn)) * SIZE, want = this.was !== 'ground' ? (m.climb ? (f.side < 0 && m.climb.k > 0.3 && m.climb.k < 0.78 ? 0 : -0.35) : -0.3) : f.k >= 1 ? -clamp((behind - 0.25) * 1.3, 0, 0.45) : f.k < 0.45 ? -0.42 * m.run * (1 - f.k / 0.45) : 0.22 * m.run * Math.sin((f.k - 0.45) / 0.55 * Math.PI);
    f.roll = mix(f.roll, want, 0.45);
    const h = ANKLE.y, lift = v(0, h, ANKLE.z);
    if (f.roll < 0) lift.set(0, h * Math.cos(f.roll) - BALL * Math.sin(f.roll), ANKLE.z - BALL + h * Math.sin(f.roll) + BALL * Math.cos(f.roll));
    const ankle = at.add(lift.applyAxisAngle(UP, turn)), d = v().subVectors(ankle, HIP), long = clamp(d.length(), 0.2, THIGH + SHIN - 0.002);
    d.normalize();
    ankle.copy(HIP).addScaledVector(d, long);
    f.foot.position.copy(ankle);
    f.foot.rotation.set(f.roll, turn, 0);
    // The knee goes forward, as far as both bones need
    const fwd = v(-Math.sin(turn * 0.6), 0, -Math.cos(turn * 0.6)), side = v().crossVectors(d, fwd).normalize();
    const bend = Math.acos(clamp((THIGH * THIGH + long * long - SHIN * SHIN) / (2 * THIGH * long), -1, 1));
    this.knee.copy(d).applyAxisAngle(side, bend).multiplyScalar(THIGH).add(HIP);
    aim(f.thigh, HIP, this.knee, fwd);
    aim(f.shin, this.knee, ankle, fwd);
  }
}
