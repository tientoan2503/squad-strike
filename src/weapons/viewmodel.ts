import * as THREE from 'three';
import { AGENTS, CONJURED, WEAPONS } from '../core/defs';
import { flash } from '../effects/textures';
import { gripOf, holdArm } from '../characters/arms';
import { kitOf, whenKit, type Kit } from '../characters/kit';
import { Light, own, relight, type Probe } from '../characters/light';
import { Mood, bodyMaterial } from '../characters/materials';
import { Rig, skin } from '../characters/rig';
import { cloakAlly } from '../characters/soldier';
import { Casings } from './casings';
import { handling } from './handling';
import { magHome, makeGun, type Gun } from './guns';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Sunlight on the arms when nothing shades the player. */
const SUN = 2.2;

/** Height of the bolt's axis above the gun's origin. */
const BORE = 0.068;
const FORE = v(0, 0, 1);

export interface ViewState { ads: number; sprint: number; speed: number; ground: boolean; lookX: number; lookY: number; vy: number; slide: number; stowed?: boolean }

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
  private act = 0;
  private fl: THREE.Sprite;
  private flT = 0;
  private flash = new THREE.PointLight(0xffb060, 0, 3);
  private dip = 0;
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
    this.fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: flash(), blending: THREE.AdditiveBlending, depthTest: false, color: new THREE.Color(2.2, 1.8, 1.4) }));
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
      const kit = kitOf(id);
      if (kit) this.dress(kit); else whenKit(id).then((k) => { if (this.agent === id && !this.rig) this.dress(k); }, () => {});
      for (const g of Object.values(this.guns)) g.group.removeFromParent();
      this.guns = Object.fromEntries([...AGENTS[id].weapons, ...AGENTS[id].skills.flatMap((s) => CONJURED[s.id as keyof typeof CONJURED] ?? [])].map((w) => [w, makeGun(w)]));
      for (const g of Object.values(this.guns)) relight(g.group, this.light, this.made);
      this.scene.traverse((o) => { if (!(o instanceof THREE.Mesh) || o.parent === this.casings.group) return; o.receiveShadow = true; o.castShadow = !o.material.transparent; o.frustumCulled = false; });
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
  /** False while the gun is being raised. */
  get ready() { return this.swap >= 0.86; }

  fire() {
    const w = WEAPONS[this.cur], { flash } = handling(this.cur);
    this.kick = Math.min(1.6, this.kick + 0.55 + w.up * 14);
    this.kickR = (Math.random() - 0.5) * 2;
    this.kick = handling(this.cur).thrown ? 1.5 : this.kick;
    this.fl.visible = flash > 0;
    this.flT = 0.034;
    this.fl.material.rotation = Math.random() * 6;
    this.fl.scale.setScalar(flash).multiplyScalar(0.75 + Math.random() * 0.5);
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
  /** Quick left-hand motion for throwing or activating something. */
  gesture() { this.act = 1; }
  /** How far the gun is lowered to make room for a skill, 0..1. */
  private stowed = 0;

  update(dt: number, s: ViewState) {
    const g = this.guns[this.cur];
    if (!g) return;
    const k = (r: number) => 1 - Math.exp(-r * dt);
    if (this.swap < 1) {
      this.swap = Math.min(1, this.swap + dt * 3.2);
      if (this.swap >= 0.5 && this.cur !== this.next) this.mount();
    }
    this.stowed += ((s.stowed ? 1 : 0) - this.stowed) * k(14);
    const down = Math.sin(Math.min(1, this.swap) * Math.PI) ** 0.8 * (this.swap < 1 ? 1 : 0) + this.stowed * 0.42;
    this.kick *= Math.exp(-13 * dt);
    this.act = Math.max(0, this.act - dt * 2.4);
    if (s.ground && !this.wasGround) this.dip = Math.min(1, -s.vy * 0.12 + 0.25);
    this.wasGround = s.ground;
    this.dip *= Math.exp(-7 * dt);
    this.bob += dt * (s.ground ? s.speed * 1.55 : 0);
    this.sway.lerp(v(THREE.MathUtils.clamp(-s.lookX * 0.9, -0.05, 0.05), THREE.MathUtils.clamp(s.lookY * 0.9, -0.05, 0.05), 0), k(10));

    const a = s.ads * s.ads * (3 - 2 * s.ads), hip = 1 - a, amp = Math.min(1, s.speed / 6) * (hip * 0.9 + 0.1) * (s.ground ? 1 : 0.2);
    const how = handling(this.cur), pistol = !!WEAPONS[this.cur].sidearm, sp = s.sprint * hip;
    if (this.r.d) { this.r.t += dt; if (this.r.t >= this.r.d) this.r.d = 0; }
    const rt = this.r.d ? this.r.t / this.r.d : 0, rk = this.r.d ? Math.min(1, rt * 6, (1 - rt) * 6) : 0;
    const drop = this.r.d ? THREE.MathUtils.clamp(rt < 0.5 ? (rt - 0.12) * 6 : (0.72 - rt) * 6, 0, 1) : 0;

    if (this.b.d) { this.b.t += dt; if (this.b.t >= this.b.d) this.b.d = 0; }
    const bt = this.b.d ? this.b.t / this.b.d : 0, ramp = (from: number, to: number) => THREE.MathUtils.smoothstep(bt, from, to);
    const onBolt = this.b.d ? ramp(0.06, 0.24) - ramp(0.8, 0.97) : 0, lifted = this.b.d ? ramp(0.24, 0.34) - ramp(0.68, 0.78) : 0, pulled = this.b.d ? ramp(0.34, 0.48) - ramp(0.52, 0.68) : 0;

    const pos = v(pistol ? 0.13 : 0.16, pistol ? -0.17 : -0.215, pistol ? -0.48 : -0.5).multiplyScalar(hip)
      .add(v(-g.sight.x, -g.sight.y, (pistol ? -0.42 : -0.25) - g.sight.z).multiplyScalar(a));
    pos.x += Math.cos(this.bob) * 0.011 * amp + this.sway.x * 0.5 * hip - sp * 0.04;
    pos.y += -Math.abs(Math.sin(this.bob)) * 0.013 * amp + this.sway.y * 0.4 * hip - sp * 0.05 - down * 0.3 - this.dip * 0.05 - rk * 0.03;
    pos.z += this.kick * (0.03 + a * -0.008) + rk * 0.03;
    if (how.thrown) { pos.z -= this.kick * 0.19; pos.y += this.kick * 0.035; pos.x -= this.kick * 0.05; }
    pos.y -= onBolt * 0.012;
    pos.z += pulled * 0.016;
    this.hold.position.copy(pos);
    this.hold.rotation.set(
      (how.thrown ? this.kick * -0.55 : this.kick * (0.045 * hip + 0.008)) + this.sway.y * 1.1 * hip - sp * 0.28 - down * 0.7 + rk * 0.3 + onBolt * 0.05 + pulled * 0.03,
      this.sway.x * 1.3 * hip + sp * 0.62 + hip * 0.03,
      this.sway.x * -1.6 * hip + this.kickR * this.kick * 0.03 * hip + sp * 0.2 - rk * 0.42 + s.slide * 0.22 * hip + onBolt * 0.2 + lifted * 0.05,
      'YXZ',
    );
    this.hold.updateMatrixWorld(true);
    const home = magHome(this.cur);
    g.mag.position.set(...how.mag).multiplyScalar(drop).add(home);
    const bk = this.kick * 0.028 + (this.r.d && rt > 0.8 ? Math.sin(((rt - 0.8) / 0.2) * Math.PI) * 0.05 : 0);
    g.bolt.position.z = this.cur === 'shotgun' ? Math.max(0, this.kick - 0.15) * 0.07 : Math.min(how.travel, bk);

    // The bolt turns about the bore, not about the gun's origin.
    const turn = lifted * 0.95, handle = v(0.066, 0.048 - BORE, 0.03).applyAxisAngle(FORE, turn);
    g.bolt.rotation.z = turn;
    g.bolt.position.x = Math.sin(turn) * BORE;
    g.bolt.position.y = (1 - Math.cos(turn)) * BORE;
    g.bolt.position.z += pulled * 0.085;
    handle.y += BORE;
    handle.z += pulled * 0.085;

    /* Arms reach from below the camera to the grips. */
    const act = Math.sin(this.act * Math.PI);
    if (this.rig) {
      for (const i of [0, 1]) {
        const side = i ? -1 : 1, grip = v();
        if (i) {
          grip.copy(g.gripL);
          if (drop > 0) grip.lerp(g.mag.position.clone().setY(g.mag.position.y - 0.04), Math.min(1, drop * 3));
          if (act > 0) grip.lerp(this.hold.worldToLocal(v(-0.14, -0.06, -0.44)), act * 0.85);
        } else if (onBolt > 0) grip.lerp(handle.add(v(-0.004, -0.018, 0.012)), onBolt);
        // Guns are held further out than an arm is long; the shoulder is out of sight, so it follows.
        const way = gripOf(i, drop > 0 || act > 0 || how.thrown ? '' : this.cur), from = v(side * 0.24, -0.34, i ? -0.06 : 0.06), to = grip.clone().add(way.wrist).applyMatrix4(this.hold.matrixWorld), reach = (this.rig.len.upper + this.rig.len.fore) * 0.93;
        const gap = to.distanceTo(from) - reach;
        if (gap > 0) from.addScaledVector(to.sub(from).normalize(), gap);
        holdArm(this.rig, i, from, grip, this.hold.matrixWorld, v(side * 0.9, -1, 0.2).normalize(), way);
      }
      this.rig.settle(/^(elbow|wrist)/);
    }

    this.flT -= dt;
    if (this.flT <= 0) this.fl.visible = false;
    this.flash.intensity *= Math.exp(-30 * dt);
    const mz = g.group.localToWorld(g.muzzle.clone());
    this.fl.position.copy(mz);
    this.flash.position.copy(mz);
    this.casings.update(dt);
  }

  /** Muzzle position in world space, corrected for the two cameras having different fields of view. */
  muzzleWorld(cam: THREE.PerspectiveCamera) {
    const g = this.guns[this.cur], p = g.group.localToWorld(g.muzzle.clone()), z = -p.z;
    const ndc = p.project(this.camera), t = Math.tan((cam.fov * Math.PI) / 360);
    return cam.localToWorld(v(ndc.x * t * cam.aspect * z, ndc.y * t * z, -z));
  }
}
