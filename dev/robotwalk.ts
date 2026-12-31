// The pilot on its own legs, seen from outside: it runs on short quick steps, jumps, and fights with the wrench. On /dev/ and in the test map (/?try=robot).
import * as THREE from 'three';
import { holdArm, bend } from '../src/characters/arms';
import { Light, type Probe } from '../src/characters/light';
import { Rig, basis } from '../src/characters/rig';
import { AGENTS } from '../src/core/defs';
import { makeGun } from '../src/weapons/guns';
import { ZONES, strike } from './cathit.js';
import { Puffs } from './puffs';
import { dressCat, type Cat } from './robotcat';
import { WRENCH } from './robotkit.js';
import { COLOR } from './shapes';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
/** Metres to the unit of the model, how far below its zero the soles are, and so how tall it stands: less than half as tall as people. */
const SIZE = 2, SOLE = 0.056;
const people = Object.values(AGENTS).map((a) => a.speed);
/** speed: metres a second, 15 percent more than people on average. Shift adds what it adds for them (MOVE.sprint). */
export const CAT = { tall: 0.8, eye: 0.6, speed: 1.15 * people.reduce((a, b) => a + b, 0) / people.length };
/** The right fist round the handle, as in dev/pilot.ts, for a smaller hand. */
const FIST = { along: v(0.05, -0.93, -0.36), back: v(1, 0.05, 0), wrist: v(0.010, 0.026, 0.010) };
const TOOL = 0.36, HERE = new THREE.Matrix4(), HIT = WRENCH.at / WRENCH.every;
/** Where the fist is from the shoulder, and which way the wrench points; z is ahead, the right side is -x. twist: how far the chest turns; low: how far it bows. */
type Key = [t: number, at: THREE.Vector3, way: THREE.Vector3, twist: number, low: number];
const REST: Key = [0, v(-0.022, -0.050, 0.070), v(-0.25, 1, 0.12), 0, 0], END: Key = [1, REST[1], REST[2], 0, 0], RUN: Key = [0, v(-0.045, -0.062, 0.030), v(-0.35, 0.75, -0.5), 0, 0];
const BLOWS: Key[][] = [
  // From over the right shoulder down to the left
  [REST, [HIT * 0.55, v(-0.045, 0.045, 0.000), v(-0.25, 0.7, -0.8), -0.55, -0.12], [HIT, v(0.030, -0.005, 0.098), v(0.15, 0.15, 1), 0.35, 0.30], [HIT + 0.13, v(0.060, -0.055, 0.075), v(0.6, -0.7, 0.5), 0.65, 0.38], END],
  // And back again from the left
  [REST, [HIT * 0.55, v(0.075, -0.020, 0.065), v(0.9, 0.35, -0.3), 0.65, 0.05], [HIT, v(0.010, -0.020, 0.100), v(0, 0.1, 1), -0.05, 0.22], [HIT + 0.13, v(-0.060, -0.015, 0.050), v(-1, 0.15, -0.1), -0.65, 0.12], END],
];
/** t: how far through a blow, 1 at rest; blow: which of the two. */
export interface Step { v: THREE.Vector3; yaw: number; pitch: number; air: boolean; t: number; blow: number; /** 0 to 1: the wrench held up to the sky, to call the robot. */ raise?: number }

export class Walker {
  /** Stands where its feet are, facing -z when it is not turned. */
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private rig: Rig;
  private light = new Light();
  private tool = new THREE.Group();
  private phase = 0;
  private go = 0;
  private up = 0;
  private squash = 0;
  private was = false;
  private ahead = v(0, 0, 1);
  private clock = 0;
  private puff = 0;
  /** Clouds behind its feet. In the space of whoever adds them, not of the cat: they stay where they are. */
  readonly smoke = new Puffs();
  /** The zones drawn on it; off at first. */
  private rods: THREE.Mesh[] = [];
  private zones: { part: string; bone: string; a: THREE.Vector3; b: THREE.Vector3; r: number; back: THREE.Matrix4 }[];
  constructor(cat: Cat) {
    const { body, tool } = this;
    this.rig = new Rig(cat, body);
    body.add(dressCat(cat, this.rig, this.light, true), tool);
    const wrench = makeGun('robo_wrench').group;
    wrench.scale.setScalar(TOOL);
    tool.add(wrench);
    body.scale.setScalar(SIZE);
    body.position.y = SOLE * SIZE;
    body.rotation.y = Math.PI; // people are drawn facing +z
    this.root.add(body);
    this.zones = ZONES.map((z) => ({ ...z, a: v(...z.a as [number, number, number]), b: v(...z.b as [number, number, number]), back: this.rig.skeleton.boneInverses[cat.bones.indexOf(z.bone)] }));
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
    for (const z of this.zones) {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(z.r, z.a.distanceTo(z.b), 6, 14), new THREE.MeshBasicMaterial({ color: COLOR[z.part], wireframe: true, transparent: true, opacity: 0.45, depthTest: false, toneMapped: false, fog: false }));
      m.position.copy(z.a).add(z.b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(v(0, 1, 0), z.b.clone().sub(z.a).normalize());
      m.updateMatrix();
      m.renderOrder = 10;
      // The place in the model at rest, seen from the bone
      const g = new THREE.Group();
      z.back.decompose(g.position, g.quaternion, g.scale);
      g.add(m);
      this.rig.bone[z.bone].add(g);
      m.visible = false;
      this.rods.push(m);
    }
  }
  outline(on: boolean) { for (const m of this.rods) m.visible = on; }
  /** The zones as they are now, in the world. */
  now() {
    this.root.updateMatrixWorld(true);
    return this.zones.map(({ part, bone, a, b, r, back }) => { const m = this.rig.bone[bone].matrixWorld.clone().multiply(back); return { part, a: a.clone().applyMatrix4(m).toArray(), b: b.clone().applyMatrix4(m).toArray(), r: r * SIZE }; });
  }
  /** What a shot meets first: the part and how far away. */
  hit(o: THREE.Vector3, d: THREE.Vector3, far?: number) { return strike(o.toArray(), d.toArray(), this.now(), far) as { part: string; t: number } | null; }
  /** Off, only the shadow is there: through its own eyes. */
  show(on: boolean) { this.root.traverse((m) => { if (on) m.layers.enable(0); else m.layers.disable(0); m.layers.enable(2); }); }

  update(dt: number, probe: Probe, s: Step) {
    const { rig, tool } = this, { bone: b, joints: j, len } = rig, k = 1 - Math.exp(-dt * 12), speed = Math.hypot(s.v.x, s.v.z);
    this.light.set(probe);
    this.root.rotation.y = s.yaw;
    this.clock += dt;
    this.go = mix(this.go, Math.min(1, speed / 2.2), k);
    this.up = mix(this.up, s.air ? 1 : 0, 1 - Math.exp(-dt * 18));
    // It comes down soft
    if (this.was && !s.air) this.squash = 1;
    this.was = s.air;
    const { go, up } = this, f = -(s.v.x * Math.sin(s.yaw) + s.v.z * Math.cos(s.yaw)), side = s.v.x * Math.cos(s.yaw) - s.v.z * Math.sin(s.yaw);
    // So small a runner takes many steps
    if (speed > 0.15) { this.phase += dt * Math.PI * 2 * clamp(speed / 1.05, 1.5, 5.6); this.ahead.lerp(v(-side, 0, f).normalize(), k); }
    const hop = Math.abs(Math.sin(this.phase + 0.5)), breath = Math.sin(this.clock * 2.4) * (1 - go), forth = f / Math.max(speed, 0.5);

    // The blow
    const keys = BLOWS[s.blow], i = s.t >= 1 ? keys.length - 1 : Math.max(1, keys.findIndex((q) => q[0] >= s.t)), a = keys[i - 1], c = keys[i], q = clamp((s.t - a[0]) / (c[0] - a[0]), 0, 1), e = i === 2 ? q * q : i === 3 ? 1 - (1 - q) ** 2 : smooth(q, 0, 1);
    const free = s.t >= 1 ? go * (1 - up) : 0, at = a[1].clone().lerp(c[1], e).lerp(RUN[1], free), way = a[2].clone().normalize().lerp(c[2].clone().normalize(), e).lerp(RUN[2], free * 0.8).normalize(), twist = mix(a[3], c[3], e), low = mix(a[4], c[4], e);

    // Flat out it darts along bent low, both arms thrown out behind it
    const dash = smooth(f, 2.6, 4.6) * (1 - up) * (s.t < 1 ? 0.25 : 1), shake = Math.sin(this.phase * 2) * dash;
    this.trail(dt, s, dash, speed);
    this.squash = Math.max(0, this.squash - dt * 5);

    // Hips and chest
    const sink = 0.007 + 0.004 * breath * 0.3 + go * (0.012 - 0.016 * hop) * (1 - up) + 0.022 * Math.sin(this.squash * Math.PI) + 0.010 * Math.max(0, low), roll = Math.sin(this.phase) * 0.10 * go * (1 - up);
    b.hips.position.set(0, j.waist[1] - sink, 0);
    b.hips.rotation.set(0.10 * go * forth + 0.30 * dash, twist * 0.35 + Math.cos(this.phase) * 0.16 * go, roll, 'YXZ');
    b.torso.position.copy(b.hips.position);
    b.torso.rotation.set(0.03 + 0.26 * go * forth + low - up * 0.12 + 0.62 * dash, twist - Math.cos(this.phase) * 0.12 * go, -roll * 0.6 + side * -0.02, 'YXZ');
    b.torso.updateMatrix();
    b.hips.updateMatrix();
    const on = (p: readonly number[]) => v(p[0], p[1] - j.waist[1], p[2]).applyMatrix4(b.torso.matrix);
    b.head.position.copy(on(j.neck));
    // The face stays on what it looks at
    b.head.rotation.set(-0.45 * (s.raise ?? 0) - s.pitch * 0.6 + 0.02 * breath + 0.12 * dash + 0.03 * shake, twist * 0.15, roll * 0.3, 'YXZ');

    // Legs
    for (const n of [0, 1]) {
      const hip = v(j.hip[n][0], j.hip[n][1] - j.waist[1], j.hip[n][2]).applyMatrix4(b.hips.matrix), x = n ? 1 : -1, u = (((this.phase / (Math.PI * 2) + n / 2) % 1) + 1) % 1, DOWN = 0.40;
      let far: number, lift = 0, heel = 0;
      if (u < DOWN) { far = 1 - (2 * u) / DOWN; heel = 0.5 * smooth(u / DOWN, 0.6, 1); } else {
        const w = (u - DOWN) / (1 - DOWN), h = Math.sin(w * Math.PI);
        far = -Math.cos(w * Math.PI);
        lift = 0.034 * h * (1 - 0.3 * w);
        heel = mix(1.0, -0.25, smooth(w, 0.1, 0.8));
      }
      const foot = v(j.ankle[n][0] * 1.08, j.ankle[n][1], j.ankle[n][2]).addScaledVector(this.ahead, far * (0.047 + 0.016 * dash) * go).add(v(0, lift * go, 0));
      // Off the ground it draws them up, one a little more
      foot.lerp(v(x * 0.040, j.ankle[n][1] + (n ? 0.034 : 0.020), n ? 0.026 : -0.022), up);
      // In a blow the left foot goes ahead
      const brace = s.t < 1 ? Math.sin(Math.min(1, s.t * 1.4) * Math.PI) * (1 - go) : 0;
      foot.z += (n ? 0.022 : -0.020) * brace;
      foot.x += x * 0.006 * brace;
      heel = mix(heel * go * Math.max(0.3, forth), 0.55, up);
      const pole = v(x * 0.28, 0, 1), knee = bend(hip, foot, len.thigh, len.shin, pole, v());
      rig.limb('thigh' + n, hip, knee, pole);
      rig.limb('shin' + n, knee, foot, pole);
      const toe = v(x * 0.14, -Math.sin(heel), Math.cos(heel));
      basis(v(0, Math.cos(heel), Math.sin(heel)), toe, b['foot' + n].quaternion);
      b['foot' + n].position.copy(foot);
    }

    // The right hand has the wrench
    const right = on(j.shoulder[0]), left = on(j.shoulder[1]), bounce = Math.sin(this.phase * 2) * 0.006 * go;
    const turn = b.torso.quaternion;
    tool.position.copy(at).applyQuaternion(turn).add(right).add(v(0, bounce + 0.002 * breath, Math.sin(this.phase) * 0.012 * free));
    way.applyQuaternion(turn);
    const raise = s.raise ?? 0;
    if (raise) { tool.position.lerp(v(-0.012, 0.085, 0.030).add(right), raise); way.lerp(v(-0.10, 1, 0.12).normalize(), raise).normalize(); }
    tool.position.lerp(v(-0.040, 0.004 + 0.006 * shake, -0.088).add(right), dash);
    way.lerp(v(-0.30, 0.10 + 0.10 * shake, -1).normalize(), dash).normalize();
    // Its own -z along the way; its x to the right of whoever holds it
    const z = way.clone().negate(), y = v(0, 1, 0).addScaledVector(v(0, 0, -1), Math.abs(way.y)).normalize(), x = v().crossVectors(y, z).normalize();
    tool.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y.crossVectors(z, x), z));
    tool.updateMatrix();
    const reach = (from: THREE.Vector3, to: THREE.Vector3) => { const gap = to.distanceTo(from) - (len.upper + len.fore) * 0.97; return gap > 0 ? from.clone().sub(to).normalize().multiplyScalar(gap) : v(); };
    const pull = reach(right, FIST.wrist.clone().applyMatrix4(tool.matrix));
    tool.position.add(pull);
    tool.updateMatrix();
    holdArm(rig, 0, right, v(), tool.matrix, v(-0.9, -0.8, -0.35).applyQuaternion(turn).lerp(v(-0.8, 0.6, 0), dash).normalize(), FIST);
    // The left one swings with the steps, and is out for balance in a blow or a jump
    const out = Math.max(up, s.t < 1 ? Math.sin(s.t * Math.PI) : 0), swing = Math.sin(this.phase) * go * (1 - out);
    const hand = v(0.030, -0.082, 0.026 - swing * 0.050 + go * 0.010).lerp(v(0.080, -0.030, 0.030), out).applyQuaternion(turn).lerp(v(0.040, 0.006 - 0.006 * shake, -0.092), dash).add(left);
    holdArm(rig, 1, left, hand, HERE, v(0.8, -0.5, -0.8).lerp(v(0.8, 0.6, 0), dash).normalize(), { along: v(-0.15, mix(-1, -0.1, out), 0.45 + 0.4 * out).applyQuaternion(turn).normalize().lerp(v(0.25, 0.10, -1), dash).normalize(), back: v(1, 0.1 + out * 0.6, 0.1).applyQuaternion(turn).normalize().lerp(v(0.4, 1, 0.2), dash).normalize(), wrist: v() });
    rig.share(0);
    rig.share(1);
    rig.settle();
  }
  /** Clouds from under its feet while it runs, and a ring of them where it lands. */
  private trail(dt: number, s: Step, dash: number, speed: number) {
    const { smoke, root } = this, at = (x: number, z: number) => v(x, 0.05, z).applyAxisAngle(v(0, 1, 0), s.yaw).add(root.position);
    if (this.squash === 1) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, d = v(Math.sin(a), 0, Math.cos(a)); smoke.pop(at(0, 0).addScaledVector(d, 0.12), d.multiplyScalar(1.4), 0.055); }
    if (s.air || dash < 0.2) { this.puff = 0; return; }
    if ((this.puff -= dt) > 0) return;
    this.puff = 0.035;
    const side = Math.sin(this.phase) > 0 ? 1 : -1;
    smoke.pop(at(side * 0.08, 0.16), s.v.clone().multiplyScalar(0.62).setY(0.25), (0.062 + 0.03 * Math.min(1, speed / 7)) * dash);
  }
}
