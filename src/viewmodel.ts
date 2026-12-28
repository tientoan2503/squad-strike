import * as THREE from 'three';
import { AGENTS, WEAPONS } from './defs';
import { flash } from './textures';
import { Light, Mood, Rig, bodyMaterial, kitOf, own, relight, skin, whenKit, type Kit } from './agentmesh';
import type { Gun } from './guns';
import { handle, lean, onBolt as carried, turnBolt } from './reload';
import { cloakAlly, gripOf, leaving, holdArm, makeGun, posesOf, type Probe, type Stances } from './soldier';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Sunlight on the arms when nothing shades the player. */
const SUN = 2.2;

/** Where the magazines are, before the camera: below the left edge of the picture. */
const BELT = v(-0.2, -0.46, -0.3);

type Hold = Stances['fpIdle'];
/** What the left hand can throw: the four skills in order, and a grenade. Each has numbers of its own in pose.json. */
export const CASTS = ['fpQ', 'fpE', 'fpC', 'fpX', 'fpG'] as const;
export type Cast = (typeof CASTS)[number];
const HAND = { along: v(), back: v(), wrist: v() }, SPIN = new THREE.Euler(), INV = new THREE.Quaternion();

export interface ViewState { ads: number; sprint: number; speed: number; ground: boolean; lookX: number; lookY: number; vy: number; slide: number }

/** The player's own gun and arms, drawn in a separate scene on top of the world. */
export class ViewModel {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(56, 1, 0.01, 10);
  private guns: Record<string, Gun> = {};
  private rig: Rig | null = null;
  private arms = new THREE.Group();
  private armMat: THREE.Material | null = null;
  private mood = new Mood();
  private agent = '';
  private cur = '';
  private next = '';
  private swap = 1;
  private hold = new THREE.Group();
  private kick = 0;
  private kickR = 0;
  private bob = 0;
  private sway = v();
  private r = { t: 0, d: 0 };
  private b = { t: 0, d: 0 };
  /** The throw under way and how much of it is left: 1 at the start, 0.5 with the hand furthest out, 0 when done. */
  cast: Cast = 'fpG';
  act = 0;
  private fl: THREE.Sprite;
  private flT = 0;
  private flash = new THREE.PointLight(0xffb060, 0, 3);
  private dip = 0;
  private slid = 0;
  private wasGround = true;
  visible = true;
  private skins = new Map<THREE.Mesh, THREE.Material>();
  private light = new Light();
  private made = new Map<THREE.Material, THREE.Material>();
  private sun = new THREE.DirectionalLight(0xffe6c6, SUN);

  constructor(env: THREE.Texture | null) {
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.75;
    this.sun.position.set(-1.2, 2, 1.4);
    this.scene.add(this.sun, this.hold, this.flash, this.arms);
    this.fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: flash(), blending: THREE.AdditiveBlending, depthTest: false, color: new THREE.Color(2.2, 1.8, 1.4) }));
    this.fl.visible = false;
    this.scene.add(this.fl);
  }

  /** Light at the player's position; `sun` dims the sunlight in the shade. */
  setLight(l: Probe) { this.light.set(l); this.sun.intensity = SUN * l.sun; }

  setAgent(id: string) {
    this.cloak(false);
    if (id !== this.agent) {
      this.agent = id;
      this.undress();
      const kit = kitOf(id);
      if (kit) this.dress(kit); else whenKit(id).then((k) => { if (this.agent === id && !this.rig) this.dress(k); }, () => {});
      for (const g of Object.values(this.guns)) g.group.removeFromParent();
      this.guns = Object.fromEntries(AGENTS[id].weapons.map((w) => [w, makeGun(w)]));
      for (const g of Object.values(this.guns)) relight(g.group, this.light, this.made);
      this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = o.receiveShadow = false; o.frustumCulled = false; } });
    }
    this.cur = '';
    this.setWeapon(AGENTS[id].weapons[0]);
    this.r.d = 0;
  }
  private undress() {
    this.arms.clear();
    this.armMat?.dispose();
    this.rig?.skeleton.dispose();
    this.rig = this.armMat = null;
  }
  private dress(kit: Kit) {
    const glassy = this.skins.size > 0;
    this.cloak(false);
    this.rig = new Rig(kit, this.arms);
    this.mood.u.team.value.setHex(AGENTS[kit.id].color);
    const m = skin(kit.arms, (this.armMat = bodyMaterial(kit, this.light, this.mood)), this.rig);
    m.frustumCulled = m.receiveShadow = false;
    this.arms.add(m);
    this.cloak(glassy);
  }
  setWeapon(id: string) { this.next = id; this.swap = this.cur ? 0 : 0.5; this.r.d = this.b.d = 0; if (!this.cur) this.mount(); }
  private mount() {
    const glassy = this.skins.size > 0;
    this.cloak(false);
    if (this.cur) this.guns[this.cur].group.removeFromParent();
    this.cur = this.next;
    this.hold.add(this.guns[this.cur].group);
    this.cloak(glassy);
  }
  /** False while the gun is being raised. */
  get ready() { return this.swap >= 0.86; }

  fire() {
    const w = WEAPONS[this.cur];
    this.kick = Math.min(1.6, this.kick + 0.55 + w.up * 14);
    this.kickR = (Math.random() - 0.5) * 2;
    this.fl.visible = true;
    this.flT = 0.04;
    this.fl.material.rotation = Math.random() * 6;
    this.flash.intensity = 1.2;
  }
  reload(ms: number) { this.r = { t: 0, d: ms / 1000 }; this.b.d = 0; }
  /** Works the bolt: the right hand leaves the grip, turns the handle up, pulls it back, pushes it home and returns. */
  bolt(ms: number) { this.b = { t: 0, d: ms / 1000 }; }
  cancelReload() { this.r.d = 0; }
  /** Turns the gun and arms glassy while the player is cloaked. */
  cloak(on: boolean) {
    if (on === this.skins.size > 0) return;
    if (on) this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { this.skins.set(o, o.material as THREE.Material); o.material = own(cloakAlly, this.light, this.made); } });
    else { for (const [m, mat] of this.skins) m.material = mat; this.skins.clear(); }
  }
  /** Quick left-hand motion for throwing or activating something. */
  gesture(cast: Cast = 'fpG') { this.cast = cast; this.act = 1; }

  update(dt: number, s: ViewState) {
    const g = this.guns[this.cur];
    if (!g) return;
    const k = (r: number) => 1 - Math.exp(-r * dt);
    if (this.swap < 1) {
      this.swap = Math.min(1, this.swap + dt * 3.2);
      if (this.swap >= 0.5 && this.cur !== this.next) this.mount();
    }
    const down = Math.sin(Math.min(1, this.swap) * Math.PI) ** 0.8 * (this.swap < 1 ? 1 : 0);
    this.kick *= Math.exp(-13 * dt);
    const poses = posesOf(this.agent), c = poses[this.cast];
    this.act = Math.max(0, this.act - dt / c.castTime);
    const act = Math.sin(this.act * Math.PI);
    if (s.ground && !this.wasGround) this.dip = Math.min(1, -s.vy * 0.12 + 0.25);
    this.wasGround = s.ground;
    this.dip *= Math.exp(-7 * dt);
    this.bob += dt * (s.ground ? s.speed * 1.55 : 0);
    this.sway.lerp(v(THREE.MathUtils.clamp(-s.lookX * 0.9, -0.05, 0.05), THREE.MathUtils.clamp(s.lookY * 0.9, -0.05, 0.05), 0), k(10));

    const a = s.ads * s.ads * (3 - 2 * s.ads), hip = 1 - a, amp = Math.min(1, s.speed / 6) * (hip * 0.9 + 0.1) * (s.ground ? 1 : 0.2);
    const pistol = this.cur === 'pistol';
    // How the gun is held: numbers from pose.json, in metres and radians, the same way for every long gun.
    this.slid += (s.slide - this.slid) * k(12);
    const { fpIdle, fpAds, fpSprint, fpSlide } = poses, w = {} as Hold, mix = (x: number, y: number, t: number) => x + (y - x) * t;
    for (const n of Object.keys(fpIdle) as (keyof Hold)[]) w[n] = mix(mix(fpIdle[n], fpSprint[n], s.sprint), fpSlide[n], this.slid);
    for (const n of ['viewElbowRight', 'viewElbowLeft', 'viewShoulder', 'viewBob'] as const) w[n] = mix(w[n], fpAds[n], a);
    if (this.r.d) { this.r.t += dt; if (this.r.t >= this.r.d) this.r.d = 0; }
    const rl = lean(this.cur, this.r.d ? this.r.t / this.r.d : 1), rk = rl.busy;

    if (this.b.d) { this.b.t += dt; if (this.b.t >= this.b.d) this.b.d = 0; }
    const bt = this.b.d ? this.b.t / this.b.d : 0, ramp = (from: number, to: number) => THREE.MathUtils.smoothstep(bt, from, to);
    const onBolt = this.b.d ? ramp(0.06, 0.24) - ramp(0.8, 0.97) : 0, lifted = this.b.d ? ramp(0.24, 0.34) - ramp(0.68, 0.78) : 0, pulled = this.b.d ? ramp(0.34, 0.48) - ramp(0.52, 0.68) : 0;

    const pos = v(w.viewSide - (pistol ? 0.025 : 0), -w.viewDrop + (pistol ? 0.035 : 0), -w.viewOut - (pistol ? 0.01 : 0)).multiplyScalar(hip)
      .add(v(-g.sight.x, -g.sight.y, -fpAds.viewOut - (pistol ? 0.17 : 0) - g.sight.z).multiplyScalar(a));
    pos.x += Math.cos(this.bob) * 0.011 * amp * w.viewBob + this.sway.x * 0.5 * hip;
    pos.y += -Math.abs(Math.sin(this.bob)) * 0.013 * amp * w.viewBob + this.sway.y * 0.4 * hip - down * 0.3 - this.dip * 0.05 + rl.high * (pistol ? 0.075 : 0.1) + rl.hit * 0.014;
    pos.z += this.kick * (0.03 + a * -0.008) - rk * 0.03 + rl.back * 0.012 - rl.shut * 0.01;
    pos.y -= onBolt * 0.012;
    pos.z += pulled * 0.016;
    pos.y -= c.castGunDrop * act;
    this.hold.position.copy(pos);
    this.hold.rotation.set(
      this.kick * (0.045 * hip + 0.008) + this.sway.y * 1.1 * hip - (w.viewPitch < 0 ? w.viewPitch * (1 - rk) : w.viewPitch) * hip - down * 0.7 + rl.up + rl.hit * 0.05 - rl.shut * 0.03 + onBolt * 0.05 + pulled * 0.03 - c.castGunPitch * act,
      this.sway.x * 1.3 * hip + w.viewTurn * hip - rk * 0.12 + c.castGunTurn * act,
      this.sway.x * -1.6 * hip + this.kickR * this.kick * 0.03 * hip + w.viewRoll * hip + rl.roll + onBolt * 0.2 + lifted * 0.05 + c.castGunRoll * act,
      'YXZ',
    );
    this.hold.updateMatrixWorld(true);
    const hands = handle(this.cur, g, this.r.t, this.r.d, this.hold.worldToLocal(BELT.clone()), [gripOf(0, this.cur), gripOf(1, this.cur)]);
    const grabbed = v(0.066, 0.048, 0.03);
    if (!this.r.d) {
      g.bolt.position.z = this.cur === 'shotgun' ? Math.max(0, this.kick - 0.15) * 0.07 : Math.min(0.06, this.kick * 0.028);
      if (this.b.d) { turnBolt(g, lifted * 0.95, pulled * 0.085); carried(grabbed, lifted * 0.95, pulled * 0.085); }
    }

    // Sprinting with one hand on the gun, the left one comes up at the edge of the picture with every other step.
    const loose = fpSprint.oneHand * THREE.MathUtils.smoothstep(s.sprint, 0.1, 1) * hip * (1 - this.slid) * (1 - rk) * (1 - act) * (1 - onBolt), swing = Math.cos(this.bob) * fpSprint.armSwing;

    /* Arms reach from below the camera to the grips. */
    if (this.rig) {
      for (const i of [0, 1]) {
        const side = i ? -1 : 1, grip = hands[i].at.clone();
        if (i) {
          if (act > 0) grip.lerp(this.hold.worldToLocal(v(c.castSide, c.castUp, -c.castOut)), act * c.castReach);
        } else if (onBolt > 0) grip.lerp(grabbed.add(v(-0.004, -0.018, 0.012)), onBolt);
        // Guns are held further out than an arm is long; the shoulder is out of sight, so it follows.
        let way = i && act > 0 && !this.r.d ? leaving(this.cur, act * 1.5) : hands[i].way;
        if (i && act > 0) {
          SPIN.set(c.castPitch * act, c.castTurn * act, c.castRoll * act, 'YXZ');
          for (const n of ['along', 'back', 'wrist'] as const) HAND[n].copy(way[n]).applyEuler(SPIN);
          way = HAND;
        }
        if (i && loose > 0.001) {
          const e = 0.55 + swing * 0.45, back = INV.copy(this.hold.quaternion).invert();
          const free = { along: v(0.12, Math.sin(e), -Math.cos(e)), back: v(-1, 0.1, 0), wrist: v() };
          for (const n of ['along', 'back', 'wrist'] as const) HAND[n].copy(way[n]).lerp(free[n].applyQuaternion(back), loose);
          grip.lerp(this.hold.worldToLocal(v(-0.2 - fpSprint.armOut * 0.3, -0.27 + fpSprint.armUp + swing * 0.09, -0.36 - swing * 0.1)), loose);
          way = HAND;
        }
        const from = v(side * 0.24, -w.viewShoulder, i ? -0.06 : 0.06), to = grip.clone().add(way.wrist).applyMatrix4(this.hold.matrixWorld), reach = (this.rig.len.upper + this.rig.len.fore) * 0.93;
        const gap = to.distanceTo(from) - reach;
        if (gap > 0) from.addScaledVector(to.sub(from).normalize(), gap);
        holdArm(this.rig, i, from, grip, this.hold.matrixWorld, v(side * (i ? mix(w.viewElbowLeft, c.castElbow, act) : w.viewElbowRight), -1, 0.2).normalize().lerp(v(side, -0.35, 0.2), this.r.d ? hands[i].way.lift ?? 0 : 0).normalize(), way);
        this.rig.share(i);
      }
      this.rig.settle(/^(elbow|wrist)/);
    }

    this.flT -= dt;
    if (this.flT <= 0) this.fl.visible = false;
    this.flash.intensity *= Math.exp(-30 * dt);
    const mz = g.group.localToWorld(g.muzzle.clone());
    this.fl.position.copy(mz);
    this.flash.position.copy(mz);
    this.fl.scale.setScalar(this.cur === 'shotgun' || this.cur === 'sniper' ? 0.42 : 0.24);
  }

  /** Muzzle position in world space, corrected for the two cameras having different fields of view. */
  muzzleWorld(cam: THREE.PerspectiveCamera) {
    const g = this.guns[this.cur], p = g.group.localToWorld(g.muzzle.clone()), z = -p.z;
    const ndc = p.project(this.camera), t = Math.tan((cam.fov * Math.PI) / 360);
    return cam.localToWorld(v(ndc.x * t * cam.aspect * z, ndc.y * t * z, -z));
  }
}
