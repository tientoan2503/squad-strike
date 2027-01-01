import * as THREE from 'three';
import { AGENTS, CONJURED, WEAPONS, handlingOf } from '../core/defs';
import { flash } from '../effects/textures';
import { cadence } from '../characters/gait';
import { GRIP, gripOf, holdArm, leaving } from '../characters/arms';
import { sleevesOf, whenSleeves, type Sleeves } from '../characters/sleeves';
import { Light, own, relight, type Probe } from '../characters/light';
import { Mood, armMaterial } from '../characters/materials';
import { Rig, basis, skin } from '../characters/rig';
import { Side } from '../characters/side';
import { cloakAlly, posesOf, type Stances } from '../characters/soldier';
import { blend } from '../characters/vault';
import { Casings } from './casings';
import { handling } from './handling';
import { makeGun, type Gun } from './guns';
import { handle, lean, onBolt as carried, turnBolt } from './reload';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Sunlight on the arms when nothing shades the player. */
const SUN = 2.2;

/** Where the magazines are, before the camera: below the left edge of the picture. */
const BELT = v(-0.2, -0.46, -0.3);

type Hold = Stances['fpIdle'];
/** What the left hand can throw: the four skills in order, and a grenade. Each has numbers of its own in pose.json. */
export const CASTS = ['fpC', 'fpQ', 'fpE', 'fpX', 'fpG'] as const;
export type Cast = (typeof CASTS)[number];
const HAND = { along: v(), back: v(), wrist: v() }, SPIN = new THREE.Euler(), FROM = new THREE.Quaternion(), FLAT = new THREE.Quaternion(), THUMB = new THREE.Quaternion(), INV = new THREE.Matrix4();

export interface ViewState { ads: number; sprint: number; speed: number; ground: boolean; lookX: number; lookY: number; vy: number; slide: number; stowed?: boolean; /** The gun belongs at the left shoulder. */ left?: boolean; /** Where the player's own legs are in their steps, see Soldier.steps. Without it the gun counts steps of its own, just as quick. */ steps?: number; /** Soldier.heading: -1 going backwards. */ heading?: number; /** Going over something: how far the free hand lies on it, where, and which way is ahead and up, all as this camera sees it; busy: how far the gun makes room; out: how far it is turned away; level: how far it is turned up again, as it does not nod with the head; high: 0 for a low thing, 1 for a high one. */ vault?: { k: number; busy: number; out: number; level: number; high: number; at: THREE.Vector3; ahead: THREE.Vector3; up: THREE.Vector3 } }

/** Radians a second of the steps the gun rocks with. */
export const stepping = (speed: number) => (speed > 0.2 ? cadence(speed, 1) : 0);
/** The fire at the muzzle in the first person: how far ahead of the barrel it and its light are, in metres, and what is left of its size, its brightness and its light on the gun when aiming. */
const FIRE = { color: 0xffb060, ahead: 0.03, lightAhead: 0.12, aimedSize: 0.9, aimedGlow: 0.6, aimedLight: 0.4 };

/** How much of a change of guns is over when the new one may fire and aim, 0..1. */
const UP = 0.86;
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
  /** Which shoulder the gun is at. */
  side = new Side();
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
  /** How much larger or smaller than usual the flash of this shot is. */
  private puff = 1;
  private flash = new THREE.PointLight(FIRE.color, 0, 3);
  private dip = 0;
  private slid = 0;
  private wasGround = true;
  visible = true;
  private skins = new Map<THREE.Mesh, THREE.Material>();
  private light = new Light();
  private made = new Map<THREE.Material, THREE.Material>();
  private sun = new THREE.DirectionalLight(0xffe6c6, SUN);
  private casings = new Casings();

  constructor(env: THREE.Texture | null) {
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.75;
    this.sun.position.set(-1.2, 2, 1.4);
    const { shadow } = this.sun;
    Object.assign(shadow.camera, { left: -0.75, right: 0.75, top: 0.75, bottom: -0.75, near: 0.5, far: 5 });
    shadow.camera.updateProjectionMatrix();
    shadow.mapSize.set(1024, 1024);
    shadow.bias = -0.0015;
    shadow.normalBias = 0.004;
    this.sun.target.position.set(0.05, -0.15, -0.5);
    this.scene.add(this.sun, this.sun.target, this.hold, this.flash, this.arms, this.casings.group);
    this.fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: flash(), blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(2.2, 1.8, 1.4) }));
    this.fl.visible = false;
    this.scene.add(this.fl);
  }

  /** Lets the gun and arms throw shadows on each other. */
  setShadows(on: boolean) { this.sun.castShadow = on; }

  /** Light at the player's position; `sun` dims the sunlight in the shade. */
  setLight(l: Probe) { this.light.set(l); this.sun.intensity = SUN * l.sun; }

  setAgent(id: string) {
    this.cloak(false);
    if (id !== this.agent) {
      this.agent = id;
      this.undress();
      const arms = sleevesOf(id);
      if (arms) this.dress(arms); else whenSleeves(id).then((a) => { if (this.agent === id && !this.rig) this.dress(a); }, () => {});
      for (const g of Object.values(this.guns)) g.group.removeFromParent();
      this.guns = Object.fromEntries([...AGENTS[id].weapons, ...AGENTS[id].skills.flatMap((s) => CONJURED[s.id as keyof typeof CONJURED] ?? [])].map((w) => [w, makeGun(w)]));
      for (const g of Object.values(this.guns)) relight(g.group, this.light, this.made);
      this.scene.traverse((o) => { if (!(o instanceof THREE.Mesh) || o.parent === this.casings.group) return; o.receiveShadow = true; o.castShadow = !o.material.transparent; o.frustumCulled = false; });
    }
    this.cur = '';
    this.setWeapon(AGENTS[id].weapons[0]);
    this.r.d = 0;
  }
  /** Puts on the arms the agent has now, after they were changed on a page of /dev/. */
  redress() { const arms = sleevesOf(this.agent); if (arms) { this.undress(); this.dress(arms); } }
  private undress() {
    this.arms.clear();
    this.armMat?.dispose();
    this.rig?.skeleton.dispose();
    this.rig = this.armMat = null;
  }
  private dress(arms: Sleeves) {
    const glassy = this.skins.size > 0;
    this.cloak(false);
    this.rig = new Rig(arms, this.arms);
    const m = skin(arms.mesh, (this.armMat = armMaterial(arms, this.light, this.mood)), this.rig);
    m.frustumCulled = false;
    m.castShadow = true;
    this.arms.add(m);
    this.cloak(glassy);
  }
  get held() { return this.next; }
  setWeapon(id: string) { this.next = id; this.swap = this.cur ? 0 : 0.5; this.r.d = this.b.d = 0; if (!this.cur) this.mount(); }
  private mount() {
    const glassy = this.skins.size > 0;
    this.cloak(false);
    if (this.cur) this.guns[this.cur].group.removeFromParent();
    this.cur = this.next;
    this.hold.add(this.guns[this.cur].group);
    this.cloak(glassy);
  }
  /** Brings the gun up from below, as after changing guns. */
  raise() { this.swap = 0.5; }
  /** False while the gun is being raised or changes shoulders. */
  get ready() { return this.swap >= UP && !this.side.moving; }

  fire() {
    const w = WEAPONS[this.cur], { flash } = handling(this.cur);
    this.kick = Math.min(1.6, this.kick + 0.55 + w.up * 14);
    this.kickR = (Math.random() - 0.5) * 2;
    this.kick = handling(this.cur).thrown ? 1.5 : this.kick;
    this.fl.visible = flash > 0;
    this.flT = 0.034;
    this.fl.material.rotation = Math.random() * 6;
    this.puff = 0.75 + Math.random() * 0.5;
    this.casings.eject(this.cur, this.guns[this.cur].group);
    this.flash.intensity = flash ? 1.2 : 0;
  }
  /** Shows as many of a fan of blades as are left: one in the hand, the rest beside it. */
  count(n: number) {
    const g = this.guns.blade;
    if (!g) return;
    g.bolt.visible = n > 0;
    g.mag.children.forEach((b, i) => { b.visible = i < n - 1; });
  }
  reload(ms: number) { this.r = { t: 0, d: ms / 1000 }; this.b.d = 0; }
  /** Works the bolt: the right hand leaves the grip, turns the handle up, pulls it back, pushes it home and returns. */
  bolt(ms: number) { this.b = { t: 0, d: ms / 1000 }; }
  cancelReload() { this.r.d = 0; }
  /** Turns the gun and arms glassy while the player is cloaked. */
  cloak(on: boolean) {
    if (on === this.skins.size > 0) return;
    if (on) this.scene.traverse((o) => { if (o instanceof THREE.Mesh && o.parent !== this.casings.group) { this.skins.set(o, o.material as THREE.Material); o.material = own(cloakAlly, this.light, this.made); } });
    else { for (const [m, mat] of this.skins) m.material = mat; this.skins.clear(); }
  }
  /** Calls `draw` with every look the hands can take, so none has to be prepared in the middle of a fight. */
  prepare(draw: () => void) {
    const glassy = this.skins.size > 0;
    this.casings.show(true);
    this.fl.visible = true;
    for (const on of [!glassy, glassy]) { this.cloak(on); draw(); }
    this.casings.show(false);
    this.fl.visible = this.flT > 0;
  }
  /** Quick left-hand motion for throwing or activating something. */
  gesture(cast: Cast = 'fpG') { this.cast = cast; this.act = 1; }
  /** How far the gun is out of the way of a hand on an obstacle, 0..1. */
  private aside = 0;
  /** How far the gun is turned away from the player then, 0..1. */
  private away = 0;
  /** How high that obstacle is, see ViewState. */
  private high = 0;
  /** How far the gun is lowered to make room for a skill, 0..1. */
  private stowed = 0;

  update(dt: number, s: ViewState) {
    const g = this.guns[this.cur];
    if (!g) return;
    const k = (r: number) => 1 - Math.exp(-r * dt);
    if (this.swap < 1) {
      this.swap = Math.min(1, this.swap + dt * UP / handlingOf(WEAPONS[this.next]).draw);
      if (this.swap >= 0.5 && this.cur !== this.next) this.mount();
    }
    const sd = this.side;
    sd.step(dt, !!s.left, this.r.d > 0 || this.b.d > 0 || this.act > 0 || this.swap < 1);
    // All numbers are meant for the right shoulder: h turns what points sideways around, and from halfway on the gun and what the hands do on it are mirrored.
    const h = sd.k, flip = sd.flip, arc = sd.arc, there = (x: number, y: number, z: number) => v(x * flip, y, z);
    this.stowed += ((s.stowed ? 1 : 0) - this.stowed) * k(14);
    const down = Math.sin(Math.min(1, this.swap) * Math.PI) ** 0.8 * (this.swap < 1 ? 1 : 0) + this.stowed * 0.42;
    this.kick *= Math.exp(-13 * dt);
    const poses = posesOf(this.agent), c = poses[this.cast];
    this.act = Math.max(0, this.act - dt / c.castTime);
    const act = Math.sin(this.act * Math.PI);
    if (s.ground && !this.wasGround) this.dip = Math.min(1, -s.vy * 0.12 + 0.25);
    this.wasGround = s.ground;
    this.dip *= Math.exp(-7 * dt);
    if (s.steps === undefined) this.bob += dt * (s.ground ? stepping(s.speed) : 0); else this.bob = s.steps;
    this.sway.lerp(v(THREE.MathUtils.clamp(-s.lookX * 0.9, -0.05, 0.05), THREE.MathUtils.clamp(s.lookY * 0.9, -0.05, 0.05), 0), k(10));

    const a = s.ads * s.ads * (3 - 2 * s.ads), hip = 1 - a, amp = Math.min(1, s.speed / 6) * (hip * 0.9 + 0.1) * (s.ground ? 1 : 0.2);
    const how = handling(this.cur), pistol = !!WEAPONS[this.cur].sidearm;
    // How the gun is held: numbers from pose.json, in metres and radians, the same way for every long gun.
    this.slid += (s.slide - this.slid) * k(12);
    const { fpIdle, fpAds, fpSprint, fpSlide } = poses, w = {} as Hold, mix = (x: number, y: number, t: number) => x + (y - x) * t;
    for (const n of Object.keys(fpIdle) as (keyof Hold)[]) w[n] = mix(mix(fpIdle[n], fpSprint[n], s.sprint), fpSlide[n], this.slid);
    for (const n of ['viewElbowRight', 'viewElbowLeft', 'viewShoulder', 'viewBob'] as const) w[n] = mix(w[n], fpAds[n], a);
    if (this.r.d) { this.r.t += dt; if (this.r.t >= this.r.d) this.r.d = 0; }
    const rl = lean(this.cur, this.r.d ? this.r.t / this.r.d : 1), rk = rl.busy;
    // Reloading with the sight at the eye, the gun stays level and only turns a little, about the sight, so that the aim is not lost.
    rl.high *= hip;
    rl.out *= hip;
    rl.up *= hip;
    rl.roll *= 1 - a * 0.55;
    const turned = rl.roll * a;

    if (this.b.d) { this.b.t += dt; if (this.b.t >= this.b.d) this.b.d = 0; }
    const bt = this.b.d ? this.b.t / this.b.d : 0, ramp = (from: number, to: number) => THREE.MathUtils.smoothstep(bt, from, to);
    const onBolt = this.b.d ? ramp(0.06, 0.24) - ramp(0.8, 0.97) : 0, lifted = this.b.d ? ramp(0.24, 0.34) - ramp(0.68, 0.78) : 0, pulled = this.b.d ? ramp(0.34, 0.48) - ramp(0.52, 0.68) : 0;

    const pos = v(w.viewSide - (pistol ? 0.03 : 0), -w.viewDrop + (pistol ? 0.045 : 0), -w.viewOut + (pistol ? 0.02 : 0)).multiplyScalar(hip)
      .add(v(-g.sight.x, -g.sight.y, -fpAds.viewOut - (pistol ? 0.17 : 0) - g.sight.z).multiplyScalar(a));
    pos.y += -(Math.sin(this.bob) ** 2) * 0.016 * amp * w.viewBob + this.sway.y * 0.4 * hip - down * 0.3 - this.dip * 0.05 + rl.high * (pistol ? 0.075 : 0.1) + rl.hit * 0.014 * (1 - a * 0.7);
    pos.y += rl.out * 0.3;
    pos.x -= rl.out * 0.25;
    pos.z += this.kick * (0.03 + a * -0.008) - rk * 0.03 - rl.out + rl.back * 0.012 - rl.shut * 0.01;
    if (how.thrown) { pos.z -= this.kick * 0.19; pos.y += this.kick * 0.035; pos.x -= this.kick * 0.05; }
    pos.x += Math.sin(turned) * g.sight.y + (1 - Math.cos(turned)) * g.sight.x;
    pos.y += (1 - Math.cos(turned)) * g.sight.y - Math.sin(turned) * g.sight.x;
    pos.x = pos.x * h + Math.cos(this.bob) * (s.heading ?? 1) * 0.011 * amp * w.viewBob + this.sway.x * 0.5 * hip;
    pos.y -= 0.08 * arc;
    pos.z -= 0.09 * arc;
    pos.y -= onBolt * 0.012;
    pos.z += pulled * 0.016;
    pos.y -= c.castGunDrop * act;
    // Over an obstacle the gun tips up and aside, in one hand.
    this.aside += ((s.vault?.busy ?? 0) - this.aside) * k(16);
    this.away += ((s.vault?.out ?? 0) - this.away) * k(22);
    this.high = s.vault?.high ?? this.high;
    const room = this.aside, over = blend(poses.fpVaultLow, poses.fpVaultHigh, this.high);
    pos.y -= over.overViewDrop * room;
    pos.x += over.overViewSide * room * h;
    pos.z += over.overViewBack * room;
    this.hold.position.copy(pos);
    this.hold.rotation.set(
      (how.thrown ? this.kick * -0.55 : this.kick * (0.045 * hip + 0.008)) + this.sway.y * 1.1 * hip - (w.viewPitch < 0 ? w.viewPitch * (1 - rk) : w.viewPitch) * hip - down * 0.7 + rl.up + (rl.hit * 0.05 - rl.shut * 0.03) * (1 - a * 0.8) + onBolt * 0.05 + pulled * 0.03 - c.castGunPitch * act + 0.5 * arc + over.overViewPitch * this.away + (s.vault?.level ?? 0),
      this.sway.x * 1.3 * hip + (w.viewTurn * hip - rk * 0.12 * hip + c.castGunTurn * act - over.overViewTurn * this.away) * h,
      this.sway.x * -1.6 * hip + this.kickR * this.kick * 0.03 * hip + (w.viewRoll * hip + rl.roll + onBolt * 0.2 + lifted * 0.05 + c.castGunRoll * act - over.overViewRoll * this.away) * h,
      'YXZ',
    );
    this.hold.scale.x = flip;
    this.hold.updateMatrixWorld(true);
    const hands = sd.cross(handle(this.cur, g, this.r.t, this.r.d, this.hold.worldToLocal(there(BELT.x, BELT.y, BELT.z)), [gripOf(0, this.cur), how.thrown ? GRIP.left : gripOf(1, this.cur)]));
    const grabbed = v(0.066, 0.048, 0.03);
    if (!this.r.d) {
      g.bolt.position.z = this.cur === 'shotgun' ? Math.max(0, this.kick - 0.15) * 0.07 : Math.min(how.travel, this.kick * 0.028);
      if (this.b.d) { turnBolt(g, lifted * 0.95, pulled * 0.085); carried(grabbed, lifted * 0.95, pulled * 0.085); }
    }

    // Sprinting with one hand on the gun, the other one comes up at the edge of the picture with every other step.
    const loose = fpSprint.oneHand * THREE.MathUtils.smoothstep(s.sprint, 0.1, 1) * hip * (1 - this.slid) * (1 - rk) * (1 - act) * (1 - onBolt) * (1 - arc), swing = Math.cos(this.bob) * fpSprint.armSwing;

    /* Arms reach from below the camera to the grips. */
    if (this.rig) {
      // i: 0 at the trigger, 1 in front. On the right shoulder those are the right and the left arm.
      for (const i of [0, 1]) {
        const arm = sd.role(i), side = arm ? -1 : 1, grip = hands[i].at.clone(), cross = sd.crossing(i), front = i ? 1 - cross : cross;
        if (i) {
          if (act > 0) grip.lerp(this.hold.worldToLocal(there(c.castSide, c.castUp, -c.castOut)), act * c.castReach);
        } else if (onBolt > 0) grip.lerp(grabbed.add(v(-0.004, -0.018, 0.012)), onBolt);
        // Guns are held further out than an arm is long; the shoulder is out of sight, so it follows.
        let way = i && act > 0 && !this.r.d && !how.thrown ? leaving(this.cur, act * 1.5) : hands[i].way;
        if (i && act > 0) {
          SPIN.set(c.castPitch * act, c.castTurn * act, c.castRoll * act, 'YXZ');
          for (const n of ['along', 'back', 'wrist'] as const) HAND[n].copy(way[n]).applyEuler(SPIN);
          way = HAND;
        }
        if (i && loose > 0.001) {
          const e = 0.55 + swing * 0.45, back = INV.copy(this.hold.matrixWorld).invert();
          const free = { along: there(0.12, Math.sin(e), -Math.cos(e)), back: there(-1, 0.1, 0), wrist: v() };
          for (const n of ['along', 'back', 'wrist'] as const) HAND[n].copy(way[n]).lerp(free[n].transformDirection(back), loose);
          grip.lerp(this.hold.worldToLocal(there(-0.2 - fpSprint.armOut * 0.3, -0.27 + fpSprint.armUp + swing * 0.09, -0.36 - swing * 0.1)), loose);
          way = HAND;
        }
        if (i && s.vault && s.vault.k > 0) {
          const { k: on, at, ahead, up } = s.vault, back = INV.copy(this.hold.matrixWorld).invert(), wrist = at.clone().addScaledVector(up, 0.045).addScaledVector(ahead, -0.07);
          // Turned as a whole: fingers and back of the hand on their own would pass through each other.
          // From palm up under the gun to palm down is close to half a turn, which could go either way round: it goes with the thumb up.
          basis(v(0, 0.15, -1).transformDirection(back), v(side, 0.1, 0).transformDirection(back), THUMB);
          basis(way.along, way.back, FROM).slerp(THUMB, on);
          FROM.slerp(THUMB.slerp(basis(ahead.clone().add(v(side * 0.3, 0, 0)).addScaledVector(up, -0.1).transformDirection(back), up.clone().transformDirection(back), FLAT), on), on);
          HAND.along.set(0, 1, 0).applyQuaternion(FROM);
          HAND.back.set(0, 0, 1).applyQuaternion(FROM);
          HAND.wrist.copy(way.wrist).multiplyScalar(1 - on);
          grip.lerp(this.hold.worldToLocal(wrist), on);
          way = HAND;
        }
        const from = v(side * 0.24, -w.viewShoulder - 0.3 * arc, 0.06 - 0.12 * front), to = grip.clone().add(way.wrist).applyMatrix4(this.hold.matrixWorld), reach = (this.rig.len.upper + this.rig.len.fore) * 0.93;
        const gap = to.distanceTo(from) - reach;
        if (gap > 0) from.addScaledVector(to.sub(from).normalize(), gap);
        holdArm(this.rig, arm, from, grip, this.hold.matrixWorld, v(side * mix(w.viewElbowRight, mix(w.viewElbowLeft, c.castElbow, act), front), -1, 0.2).normalize().lerp(v(side, -0.35, 0.2), this.r.d ? hands[i].way.lift ?? 0 : 0).normalize(), way);
        this.rig.share(arm);
      }
      this.rig.settle(/^(elbow|wrist)/);
    }

    this.flT -= dt;
    if (this.flT <= 0) this.fl.visible = false;
    this.flash.intensity *= Math.exp(-30 * dt);
    // Fire and its light stand ahead of the barrel, and the gun hides what is behind it. With the sight at the eye both are weaker, to leave the target in view.
    this.fl.position.copy(g.group.localToWorld(g.muzzle.clone().add(v(0, 0, -FIRE.ahead))));
    this.fl.scale.setScalar(how.flash * this.puff * mix(1, FIRE.aimedSize, a));
    this.fl.material.opacity = mix(1, FIRE.aimedGlow, a);
    this.flash.position.copy(g.group.localToWorld(g.muzzle.clone().add(v(0, 0, -FIRE.lightAhead))));
    this.flash.color.setHex(FIRE.color).multiplyScalar(mix(1, FIRE.aimedLight, a));
    this.casings.update(dt);
  }

  /** How far the gun is off its usual place because the player goes over something, 0..1. */
  get astray() { return this.aside; }
  /** The way the barrel points in the world, as it looks on the screen. */
  barrelWorld(cam: THREE.PerspectiveCamera) { return this.muzzleWorld(cam, 0.5).sub(this.muzzleWorld(cam)).normalize(); }
  /** Muzzle position in world space, corrected for the two cameras having different fields of view. ahead: metres further along the barrel. */
  muzzleWorld(cam: THREE.PerspectiveCamera, ahead = 0) {
    const g = this.guns[this.cur], p = g.group.localToWorld(g.muzzle.clone().add(v(0, 0, -ahead))), z = -p.z;
    const ndc = p.project(this.camera), t = Math.tan((cam.fov * Math.PI) / 360);
    return cam.localToWorld(v(ndc.x * t * cam.aspect * z, ndc.y * t * z, -z));
  }
}
