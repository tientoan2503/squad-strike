import * as THREE from 'three';
import { AGENTS, F, WEAPONS } from '../core/defs';
import type { Times } from '../../shared/execute.js';
import { makeGun, type Gun } from '../weapons/guns';
import { handle, lean as leaning } from '../weapons/reload';
import { knife } from '../weapons/knife';
import { LINE, SIDE, bend, gripOf, holdArm, reach } from './arms';
import { Act, type Role } from './execute';
import { fallPose, planFall, type Fall, type Hit } from './fall';
import { finished, overOf, palm, planted, share, vaultFoot, vaultRoll, vaultStance, type Over, type Way } from './vault';
import { APART, cadence, shuffle, sidestep, step as tread, type Foot } from './gait';
import { kitOf, whenKit, type Kit } from './kit';
import { Light, own, relight, type Probe } from './light';
import { Mood, bodyMaterial, liningMaterial, outlineMaterial } from './materials';
import { Rig, basis, skin } from './rig';
import { Side } from './side';
import { trunkOf } from './trunk';
/** One full set of numbers per stance and per movement, in metres and radians. `all` is for everyone; `own` holds the sets some agents do their own way. Tuned with the sliders on /dev/. */
import POSES from '../pose.json';
/** For the sliders on /dev/. They must take the numbers from here: after the file changes, the dev server can hand a second import of it a copy of its own. */
export { POSES };

const cloakMat = new THREE.MeshStandardMaterial({ color: 0xa9c4d8, transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0.6, depthWrite: false });
export const cloakAlly = new THREE.MeshStandardMaterial({ color: 0xc9a8ff, transparent: true, opacity: 0.34, roughness: 0.2, depthWrite: false });
/** Drawn only where something stands in front, giving the see-through-walls outline. */
const scanMat = new THREE.MeshBasicMaterial({ color: 0xff3b24, transparent: true, opacity: 0.55, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FOOT: Foot = { z: 0, y: 0, pitch: 0 }, HOP: Foot = { z: 0, y: 0, pitch: 0 };
/** Metres from the wrist to the tips of the fingers. */
const FINGERS = 0.17;
/** How far a foot turns against its shin, in radians. */
const ANKLE = 0.75;
const V1 = V(), V2 = V(), V3 = V(), AX = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), HINGE = V(), Q = new THREE.Quaternion();

export type Stances = typeof POSES.all;
const PARTS = Object.keys(POSES.all.idle) as (keyof Stances['idle'])[];
/** Numbers of the steps, which only movements have. They multiply the built-in stride. */
const STEPS = ['stride', 'lift', 'bob', 'sway', 'turn'] as const;
/** Running with the left hand off the gun, which only the movements on foot have. */
const ARM = ['oneHand', 'armSwing', 'armBend', 'armOut'] as const;
/** Tipped up further than this, in radians, the gun turns in the hand and no longer swings up around the shoulders. */
const TIP = -0.4;
/** Ways to stand about with the gun out of the way, for menus. The gun hangs from the torso, or stands on the floor; a hand is on its grip, on its muzzle, or free. */
export const RESTS = { restShoulder: ['grip', 'free'], restBack: ['free', 'free'], restGround: ['muzzle', 'free'] } as const;
export type Rest = keyof typeof RESTS;
const BODY = PARTS.filter((n) => !/^(gun|hang)/.test(n));
const R1 = V(), R2 = V(), R3 = V(), R4 = V(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion(), HELD = new THREE.Matrix4(), INV = new THREE.Matrix4(), OVER = V(), E1 = new THREE.Euler();
/** In front of the belly, where the hand lets go of the long gun and it swings to the hip: from there toward the middle, up and forward. Straight to the hip the arm would pass through the body. */
const LET_GO = [0.12, 0.12, 0.2] as const;
const PLACE = { p: V(), q: new THREE.Quaternion() };
const boxes = new Map<string, THREE.Box3>();
/** Space a gun takes up around its grip. */
function boxOf(id: string) {
  let b = boxes.get(id);
  if (!b) boxes.set(id, (b = new THREE.Box3().setFromObject(makeGun(id).group)));
  return b;
}
/** Whether a gun standing on the floor is long enough for a hand to lie on its muzzle. */
export const stands = (id: string) => boxOf(id).max.z - boxOf(id).min.z > 0.8;
/** Barrel up in front of the chest: every way of putting the gun away passes near this, so it never has to turn half around at once. */
const UPRIGHT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.4, 0, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI));
/** From a to b on a curve that leans toward `via`. Changes a. */
const curve = (a: THREE.Vector3, via: THREE.Vector3, b: THREE.Vector3, k: number) => a.multiplyScalar((1 - k) ** 2).addScaledVector(via, 2 * k * (1 - k)).addScaledVector(b, k * k);
/** Smooth step from a to b. */
const ease = THREE.MathUtils.smoothstep;

/** Someone aiming in the air or in a slide holds these the way they do when standing. */
const AIMED = PARTS.filter((n) => /^(gun|elbow|head)/.test(n));
const OWN: Record<string, Partial<Stances> | undefined> = POSES.own;
/** Every set of numbers as one agent uses it. */
export const posesOf = (id: string): Stances => ({ ...POSES.all, ...OWN[id] });

const SIZE = 1.08;

export interface Pose { vx: number; vz: number; pitch: number; flags: number }

export class Soldier {
  root = new THREE.Group();
  /** Everything inside faces +z, so it is turned around to match yaw 0 = -z. */
  private body = new THREE.Group();
  private rig: Rig | null = null;
  private near!: THREE.SkinnedMesh;
  private far!: THREE.SkinnedMesh;
  private line: THREE.SkinnedMesh | null = null;
  private lining: THREE.SkinnedMesh | null = null;
  private skinMat!: THREE.Material;
  gun!: Gun;
  /** The gun in hand. */
  weapon = '';
  /** The gun it is to be, and how far along the change is: halfway, down at the hip, one takes the place of the other. */
  private next = '';
  private swap = 1;
  /** The change is between the long gun and the sidearm: one is hung at the hip before the other is drawn. */
  private paired = false;
  /** The long gun, hanging at the hip while the sidearm is in hand. */
  private spare: Gun | null = null;
  /** How far the hanging gun is tipped back to keep its muzzle off the ground, in radians. */
  private tipped = 0;
  agent: string;
  /** What to draw into a shadow map (also on layer 2). Null while cloaked or not loaded yet. */
  caster: THREE.Object3D | null = null;
  /** 0..1: how far the gun is lowered when standing around in menus. */
  relaxed = 0;
  /** What `relaxed` looks like: '' for the gun held low, or one of RESTS. Changing it takes the gun back into both hands on the way. */
  rest: Rest | '' = '';
  private resting: Rest | '' = '';
  /** 0..1: how far into `resting`. */
  private settled = 0;
  /** Stands this way at once, without the move into it. */
  settle(rest: Rest | '') { this.rest = this.resting = rest; this.settled = rest ? 1 : 0; }
  private phase = Math.random() * 6;
  private c = { alert: 0, loose: 0, tip: 0, crouch: 0, ads: 0, sprint: 0, air: 0, slide: 0, speed: 0, dx: 0, dz: 1, chill: 0, rim: 0, gait: 0, legs: 0, strafe: 0 };
  /** The stance right now: a blend of the sets in POSES. */
  private stance = { ...POSES.all.idle };
  private step = { stride: 1, lift: 1, bob: 1, sway: 1, turn: 1 };
  /** How fast `phase` runs, in radians a second. */
  private pace = 0;
  private arm = { oneHand: 0, armSwing: 1, armBend: 1.5, armOut: 0 };
  private kick = 0;
  /** Seconds since the last shot. */
  private shot = 9;
  private reload = { t: 0, d: 0 };
  /** Which shoulder the gun is at. */
  private side = new Side();
  /** Seconds since dying, or -1. */
  private dead = -1;
  private fall: Fall | null = null;
  /** The body has come to rest, so there is nothing left to work out. */
  private still = false;
  /** Finishing somebody off, or being finished off. */
  act: Act | null = null;
  private knife: THREE.Group | null = null;
  private pitch = 0;
  private cloak = 0;
  private tint = 0;
  private outlined: boolean;
  private distant = false;
  private gone = false;
  private skins = new Map<THREE.Mesh, THREE.Material>();
  private scans: THREE.Mesh[] = [];
  private time = Math.random() * 10;
  private light = new Light();
  private mood = new Mood();
  /** This soldier's own copies of shared materials. */
  private made = new Map<THREE.Material, THREE.Material>();
  private head = V(0, 1.62, 0);

  private self: boolean;

  /** tint: colour of the team accents, 0 for the agent's own. outlined: draws a thin line in that colour around the figure. self: the body the player sees when looking down, without head, forearms and gun. */
  constructor(agent: string, tint: number, { weapon = AGENTS[agent].weapons[0], outlined = false, self = false } = {}) {
    this.outlined = outlined;
    this.self = self;
    this.agent = agent;
    this.body.rotation.y = Math.PI;
    this.root.add(this.body);
    const k = kitOf(agent);
    if (k) this.dress(k); else whenKit(agent).then((kit) => { if (!this.gone) this.dress(kit); }, () => {});
    this.setTint(tint);
    this.setWeapon(weapon);
  }

  private dress(kit: Kit) {
    const rig = (this.rig = new Rig(kit, this.body));
    this.skinMat = bodyMaterial(kit, this.light, this.mood, this.self);
    const cut = (g: THREE.BufferGeometry) => (this.self ? trunkOf(kit, g) : g);
    this.near = skin(cut(kit.near), this.skinMat, rig);
    this.far = skin(cut(kit.far), this.skinMat, rig);
    this.body.add(this.near, this.far);
    if (this.self) this.body.add((this.lining = skin(this.near.geometry, liningMaterial(), rig)));
    this.showLod();
    this.setTint(this.tint);
    const c = this.cloak;
    this.cloak = 0;
    this.caster = this.body;
    this.setCloak(c);
  }
  /** The light far mesh always throws the shadow; it is only seen from a distance. The outline goes with whichever mesh is seen. */
  private showLod() {
    this.near.visible = !this.distant;
    this.far.layers.set(2);
    if (this.distant) this.far.layers.enable(0);
    // Half a body throws no shadow.
    if (this.self) { this.far.layers.set(0); this.far.visible = this.distant; }
    if (this.lining) this.lining.geometry = (this.distant ? this.far : this.near).geometry;
    if (this.line) this.line.geometry = (this.distant ? this.far : this.near).geometry;
  }
  /** Tells the soldier how far the camera is. */
  lod(dist: number) {
    const d = this.distant ? dist > 13 : dist > 15;
    if (d === this.distant) return;
    this.distant = d;
    if (this.rig) this.showLod();
  }

  setTint(tint: number) {
    this.tint = tint;
    this.mood.u.team.value.setHex(tint || AGENTS[this.agent].color);
    if (!this.rig) return;
    if (this.outlined && !this.line) {
      this.line = skin((this.distant ? this.far : this.near).geometry, outlineMaterial(), this.rig);
      this.line.receiveShadow = false;
      this.body.add(this.line);
    }
    if (!this.line) return;
    this.line.visible = !this.cloak;
    (this.line.material as THREE.MeshBasicMaterial).color.setHex(tint);
  }
  /** Light at the soldier's position. Cheap enough to call every frame. `sun` is not used here: the sun's shadow map already covers it. */
  setLight(l: Probe) { this.light.set(l); }

  /** Frees what belongs to this soldier alone; meshes and textures are shared. */
  dispose() {
    this.gone = true;
    this.root.removeFromParent();
    for (const m of this.made.values()) m.dispose();
    this.made.clear();
    if (!this.rig) return;
    this.skinMat.dispose();
    (this.line?.material as THREE.Material | undefined)?.dispose();
    (this.lining?.material as THREE.Material | undefined)?.dispose();
    this.rig.skeleton.dispose();
  }

  /** Changes guns: the old one goes down to the hip and the new one comes up from there. now: at once. */
  setWeapon(id: string, now = false) {
    if (id === this.next && !(now && this.swap < 1)) return;
    // Changed again on the way: from the same height, down or back up.
    if (this.swap < 1) this.swap = id === this.weapon ? Math.max(this.swap, 1 - this.swap) : Math.min(this.swap, 1 - this.swap);
    else this.swap = 0;
    const long = AGENTS[this.agent].weapons[0], side = (w: string) => !!WEAPONS[w]?.sidearm;
    this.paired = [this.weapon || id, id].every((w) => w === long || side(w)) && (this.swap > 0 ? this.paired : side(this.weapon) !== side(id));
    this.next = id;
    this.reload.d = 0;
    if (now || !this.gun || !this.rig || this.self || this.dead >= 0) { this.swap = 1; this.mount(); }
  }
  private mount() {
    const id = this.next;
    if (id === this.weapon) return;
    this.reveal(false);
    const c = this.cloak;
    this.setCloak(0);
    const { weapons } = AGENTS[this.agent], [long] = weapons, old = this.gun as Gun | undefined, was = this.weapon;
    old?.group.removeFromParent();
    this.gun = id === long && this.spare ? this.spare : this.ready(id);
    // With the sidearm in hand the long gun hangs at the hip. Something conjured up leaves it where it is.
    if (WEAPONS[id].sidearm && !this.self) {
      this.spare ??= was === long && old ? old : this.ready(long);
      this.body.add(this.spare.group);
    } else if (weapons.includes(id)) {
      if (this.spare !== this.gun) this.spare?.group.removeFromParent();
      this.spare = null;
    }
    this.weapon = id;
    this.still = false;
    if (this.fall) this.fall.gun = null;
    if (!this.self) this.body.add(this.gun.group);
    this.setCloak(c);
  }
  private ready(id: string) {
    const gun = makeGun(id);
    gun.group.scale.setScalar(SIZE);
    relight(gun.group, this.light, this.made);
    gun.group.traverse((m) => { if (m instanceof THREE.Mesh) { m.castShadow = false; m.receiveShadow = true; m.layers.enable(2); } });
    return gun;
  }
  fire() { this.kick = 1; this.shot = 0; }
  startReload(ms: number) { this.reload = { t: 0, d: ms / 1000 }; }

  /** How fast the soldier moves, in the world. */
  going() {
    const { speed, dx, dz } = this.c, a = this.root.rotation.y, s = Math.sin(a), c = Math.cos(a), l = speed / (Math.hypot(dx, dz) || 1);
    return { x: (-dz * s - dx * c) * l, z: (-dz * c + dx * s) * l };
  }
  /** Goes down. Tell it where the shot came from and how much room there is; the stance and the movement of that moment are where the fall begins. */
  die(hit: Hit = {}) {
    this.dead = 0;
    this.still = false;
    this.mount();
    this.swap = 1;
    // Whoever goes down with the knife in hand drops everything; whoever it went into falls the way they were held.
    if (this.act?.role === 'killer') this.act = null;
    this.fall = planFall({ v: this.going(), crouch: this.c.crouch, slide: this.c.slide, ...hit }, this.root.rotation.y);
    this.reload.d = 0;
    this.setCloak(0);
    this.reveal(false);
  }
  /** Takes part in finishing someone off. `other` is who it is done to, or by; `times` are those of the killer. The killer has to be updated after the victim. */
  execute(role: Role, other: Soldier, times: Times) {
    this.act = new Act(role, other, times);
    this.reload.d = 0;
    if (role !== 'killer' || this.knife) return;
    this.knife = knife();
    relight(this.knife, this.light, this.made);
    this.knife.traverse((m) => { if (m instanceof THREE.Mesh) { m.receiveShadow = true; m.layers.enable(2); } });
    this.knife.visible = false;
    this.body.add(this.knife);
  }
  rigging() { return this.rig && { rig: this.rig, body: this.body }; }
  revive() { this.act = null; this.dead = -1; this.fall = null; this.body.rotation.set(0, Math.PI, 0); this.body.position.set(0, 0, 0); }
  /** The middle of the body, also while it rolls away. */
  middle(out: THREE.Vector3) { return this.body.localToWorld(this.rig ? out.copy(this.rig.bone.hips.position) : out.set(0, 0.9, 0)); }

  /** Where the neck is, in the space of `root`: ahead is -z. Always in the middle, however the head leans. */
  neck(out: THREE.Vector3) { return this.rig ? out.copy(this.rig.bone.head.position).set(0, out.y, -out.z) : out.set(0, 1.45, 0); }

  private solid() {
    const out: THREE.Mesh[] = this.rig ? [this.near, this.far] : [];
    for (const g of [this.gun, this.spare]) g?.group.traverse((o) => { if (o instanceof THREE.Mesh && !o.userData.scan) out.push(o); });
    return out;
  }
  /** 0: visible, 1: enemy cloak, 2: cloak as teammates see it. */
  setCloak(mode: number) {
    if (mode === this.cloak) return;
    this.cloak = mode;
    this.caster = mode || !this.rig ? null : this.body;
    if (this.line) this.line.visible = !mode;
    if (this.lining) this.lining.visible = !mode;
    if (!mode) {
      for (const [m, mat] of this.skins) m.material = mat;
      this.skins.clear();
      return;
    }
    for (const m of this.solid()) {
      if (!this.skins.has(m)) this.skins.set(m, m.material as THREE.Material);
      m.material = own(mode === 1 ? cloakMat : cloakAlly, this.light, this.made);
    }
  }

  /** Shows the body through walls. */
  reveal(on: boolean) {
    if (on === this.scans.length > 0 || (on && !this.rig)) return;
    if (!on) {
      for (const o of this.scans) o.removeFromParent();
      this.scans = [];
      return;
    }
    const s = skin(kitOf(this.agent)!.far, scanMat, this.rig!);
    s.userData.scan = true;
    s.renderOrder = 5;
    this.body.add(s);
    this.scans.push(s);
  }

  /** Turns foot i back to where its shin lets it go. */
  private unwind(i: number) {
    const { bone, rest } = this.rig!, foot = bone['foot' + i].quaternion, back = rest['shin' + i].back, shin = Q.copy(bone['shin' + i].quaternion).multiply(back);
    const along = V1.set(0, 1, 0).applyQuaternion(Q3.copy(back).invert()), q = Q3.copy(shin).invert().multiply(foot);
    const spun = 2 * Math.atan2(q.x * along.x + q.y * along.y + q.z * along.z, q.w), a = Math.atan2(Math.sin(spun), Math.cos(spun)), over = a - THREE.MathUtils.clamp(a, -ANKLE, ANKLE);
    if (over) foot.copy(shin).multiply(q.multiply(Q4.setFromAxisAngle(along, -over)));
  }
  /** On the way over something, for how many seconds. */
  private over: { way: Way; t: number; set: Over } | null = null;
  /** Goes over something low. The root has to be moved along the same way. */
  vault(way: Way) { this.over = { way, t: 0, set: overOf(posesOf(this.agent), way) }; }
  /** Where in its steps the figure is, in radians: 0 is the right leg farthest ahead, a quarter turn its middle on the ground. What shakes with the steps follows this. */
  get steps() { return this.phase; }
  /** 1 going forwards, -1 backwards: then the leg that is farthest along is the one behind, and arms and gun sway the other way round. 0 sideways, where they stay square. */
  get heading() { return Math.max(-1, Math.min(1, this.c.dz + Math.abs(this.c.dx))) * (1 - this.c.strafe); }
  headWorld(out: THREE.Vector3) { return this.body.localToWorld(out.copy(this.head)); }
  muzzleWorld(out: THREE.Vector3) { return this.gun.group.localToWorld(out.copy(this.gun.muzzle)); }
  /** The way the barrel points. */
  barrelWorld(out: THREE.Vector3) { return out.set(0, 0, -1).transformDirection(this.gun.group.matrixWorld); }

  /** vx, vz: velocity in the soldier's own frame, vz forward and vx to the soldier's left. */
  update(dt: number, s: Pose) {
    const c = this.c, k = (r: number) => 1 - Math.exp(-r * dt), f = s.flags, down = this.dead >= 0, to = (n: 'crouch' | 'slide' | 'ads' | 'sprint' | 'air', bit: number, r: number) => { c[n] += ((f & bit ? 1 : 0) - c[n]) * k(r); };
    if (down) this.dead += dt;
    if (this.still && this.fall && this.dead >= this.fall.length) return;
    if (this.act?.over) this.act = null;
    const act = this.act;
    if (act && !down) act.step(dt);
    if (this.knife) this.knife.visible = !!act?.armed;
    if (!down) { this.time += dt; this.pitch = s.pitch * (act?.usual ?? 1); }
    const speed = Math.hypot(s.vx, s.vz);
    // The dead keep the stance they were hit in.
    if (!down) {
      to('crouch', F.CROUCH, 12); to('slide', F.SLIDE, 12); to('ads', F.ADS, 12); to('sprint', F.SPRINT, 9); to('air', F.AIR, 12);
      c.speed += (speed - c.speed) * k(12);
      if (speed > 0.3) { c.dx += (s.vx / speed - c.dx) * k(10); c.dz += (s.vz / speed - c.dz) * k(10); }
    }
    this.kick = Math.max(0, this.kick - dt * 9);
    const sd = this.side;
    // The dead let go of the gun where it is.
    if (!down) sd.step(dt, !!(f & F.LEFT), this.reload.d > 0 || this.swap < 1);
    // Every number that points sideways is meant for the right shoulder and is multiplied by this.
    const h = sd.k, flip = sd.flip, arc = sd.arc;
    this.phase += dt * this.pace * (c.speed > 0.2 && !down ? 1 : 0);

    /* Effects: armour is a faint shell, power a warm rim, slow a cold tint. */
    const u = this.mood.u, armor = f & F.ARMOR, power = f & F.POWER;
    c.chill += ((f & F.SLOW ? 1 : 0) - c.chill) * k(6);
    c.rim += ((power ? 1.6 + Math.sin(this.time * 7) * 0.3 : armor ? 0.9 : 0) - c.rim) * k(8);
    u.chill.value = c.chill;
    u.rimK.value = c.rim;
    if (power) u.rim.value.setRGB(1.6, 0.55, 0.12); else if (armor) u.rim.value.setRGB(0.5, 0.95, 1.5);

    if (this.swap < 1) {
      // A shot waits for nothing.
      this.swap = Math.min(1, this.swap + (dt / posesOf(this.agent).change.changeTime) * (this.shot < 0.2 || this.reload.d ? 3 : 1));
      if (this.swap >= 0.5) this.mount();
    }
    // From the long gun, 0, to the sidearm, 1. Back again is the same thing in reverse.
    const small = !!WEAPONS[this.weapon].sidearm, pair = this.swap < 1 && this.paired, d = pair ? (WEAPONS[this.next].sidearm ? this.swap : 1 - this.swap) : +small, usual = act?.usual ?? 1;
    // 1 while the gun is at the hip; whether the hand is on its way from one hip to the other; and how far the other hand has let go.
    const lowered = (pair ? (small ? 1 - ease(d, 0.62, 1) : ease(d, 0, 0.42)) : this.swap < 0.5 ? ease(this.swap, 0, 0.46) : 1 - ease(this.swap, 0.54, 1)) * usual;
    const crossed = pair ? (small ? 1 - ease(d, 0.38, 0.62) : ease(d, 0.38, 0.62)) * usual : 0, waiting = pair ? (small ? 1 - ease(d, 0.7, 1) : ease(d, 0.03, 0.24)) * usual : lowered;
    const rig = this.rig;
    if (this.spare) this.spare.group.visible = !!rig;
    if (!rig) { this.gun.group.visible = false; return; }
    this.gun.group.visible = true;
    const j = rig.joints, b = rig.bone;
    const moving = Math.min(1, c.speed / 2.5), breathe = Math.sin(this.time * 1.7) * 0.004;
    const st = this.stance, step = this.step, sprint = c.sprint * (1 - c.ads), mix = (a: number, b: number, k: number) => a + (b - a) * k;
    const { rest, idle, ads, crouch: squat, crouchAds, run, back, side, sprint: dash, aimWalk, sneak, sneakAds, air, slide } = posesOf(this.agent);
    // Turning from forwards to backwards passes through sideways.
    const fore = Math.max(0, c.dz) ** 2, aft = Math.max(0, -c.dz) ** 2, walk = (n: keyof typeof run) => run[n] * fore + back[n] * aft + side[n] * (1 - fore - aft);
    for (const n of PARTS) {
      const up = mix(mix(mix(idle[n], walk(n), moving), mix(ads[n], aimWalk[n], moving), c.ads), dash[n], sprint);
      const low = mix(mix(squat[n], sneak[n], moving), mix(crouchAds[n], sneakAds[n], moving), c.ads);
      const ground = mix(mix(up, low, c.crouch), rest[n], this.relaxed), aimed = AIMED.includes(n) ? c.ads : 0;
      st[n] = mix(mix(ground, mix(air[n], ads[n], aimed), c.air), mix(slide[n], ads[n], aimed), c.slide);
    }
    if (this.rest !== this.resting) { this.settled -= dt / 0.7; if (this.settled <= 0) { this.settled = 0; this.resting = this.rest; } }
    else if (this.resting) this.settled = Math.min(1, this.settled + dt / 0.9);
    const way = this.resting && RESTS[this.resting], at = way && !act ? this.settled * this.relaxed : 0, set = (way ? posesOf(this.agent)[this.resting as Rest] : {}) as Record<string, number>;
    if (at) for (const n of BODY) st[n] = mix(st[n], set[n], ease(at, 0, 1));
    act?.stance(st);
    if (this.over && ((this.over.t += dt), act || down || finished(this.over.way, this.over.t))) this.over = null;
    const { over } = this, tipped = over ? vaultRoll(over.set, over.way, over.t) * h : 0;
    if (over) vaultStance(st, over.set, over.way, over.t, j.waist[1]);
    // From the world to the frame of the body, which faces +z.
    const inside = (x: number, y: number, z: number, out: THREE.Vector3) => { const a = this.root.rotation.y, s = Math.sin(a), c = Math.cos(a); return out.set(-x * c + z * s, y, -x * s - z * c); };
    for (const n of STEPS) step[n] = mix(mix(mix(mix(walk(n), aimWalk[n], c.ads), dash[n], sprint), mix(sneak[n], sneakAds[n], c.ads), c.crouch), 1, Math.max(c.air, c.slide));
    // A real run, with both feet off the ground between steps. Below a jog there is none.
    const real = (walk('gait') * (1 - sprint) + dash.gait * sprint) * (1 - c.ads) * (1 - c.crouch) * (1 - c.air) * (1 - c.slide) * ease(c.speed, 1.5, 3.2) * (act ? 0 : 1);
    c.gait += (real - c.gait) * k(8);
    const gait = act ? 0 : c.gait;
    // Straight to the side it is no run at all: the hips stay to the front and the feet shuffle.
    if (!down && speed > 0.3) c.strafe += (ease(Math.abs(s.vx) / speed, 0.8, 0.96) - c.strafe) * k(10);
    const strafe = act ? 0 : c.strafe * (1 - c.air) * (1 - c.slide);
    if (!down) this.pace = mix(cadence(c.speed, gait, aft), shuffle(c.speed), strafe);
    // Seen from the eyes the chest stays square and upright, or the empty sleeve would come forward and the legs disappear behind.
    if (this.self) { st.twist = 0; st.lean = Math.min(0, st.lean); }
    const arm = this.arm;
    for (const n of ARM) arm[n] = mix(walk(n), dash[n], sprint);
    // Both hands and a level barrel for shooting, and for a moment after.
    this.shot += dt;
    c.alert += ((this.shot < 0.6 ? 1 : 0) - c.alert) * k(this.shot < 0.6 ? 20 : 7);
    // Lowest in the middle of a step, highest in the air.
    const bounce = (Math.cos(this.phase * 2) * 0.034 - 0.03) * gait;
    const drop = -st.dip + breathe - 0.02 * moving + (Math.abs(Math.sin(this.phase)) * 0.035 * (1 - gait) + bounce) * step.bob * moving;
    const hipZ = -st.hipBack, { heading } = this;
    const lean = st.lean + (this.self ? 0 : c.dz * moving * 0.05);
    const twist = -st.twist * h, sway = mix(Math.sin(this.phase) * 0.06, Math.cos(this.phase) * 0.13 * Math.max(-0.6, heading), gait) * step.sway * moving, dip = Math.sin(this.phase) * 0.075 * step.sway * gait;

    /* Going sideways, the legs turn toward the way they run instead of crossing through each other; going backwards they turn the other way. */
    const ahead = Math.min(1, Math.max(0, (c.dz + 0.5) / 0.4)), aimed = c.dx * (ahead * ahead * (3 - 2 * ahead) * 1.7 - 0.7) * step.turn * (1 - strafe * 0.88) * moving * (1 - c.crouch * 0.35) * (1 - c.air) * (1 - c.slide);
    // Running, they need a moment to come round when the way changes.
    c.legs += (aimed - c.legs) * k(9);
    const legs = mix(aimed, c.legs, gait);
    const cos = Math.cos(legs), sin = Math.sin(legs), across = c.dx * cos - c.dz * sin, along = c.dx * sin + c.dz * cos;

    const { hips, torso, head } = b;
    // Running, the hip of the leg in the air goes forward and sinks, and the weight moves over the other one.
    hips.position.set(-dip * 0.2, j.waist[1] + drop, hipZ);
    hips.rotation.set(lean * 0.4, twist * 0.35 + sway + legs * 0.55, -dip - tipped * 0.8);
    torso.position.copy(hips.position);
    torso.rotation.set(lean - this.pitch * 0.35 - bounce * 0.5, twist - sway, dip * 0.45 - tipped, 'YXZ');
    torso.updateMatrix();
    const onTorso = (p: readonly number[], out: THREE.Vector3) => out.set(p[0] - j.waist[0], p[1] - j.waist[1], p[2] - j.waist[2]).applyMatrix4(torso.matrix);
    onTorso(j.neck, head.position);
    // The body faces +z, so its right is -x.
    head.position.x -= st.headSide * h;
    head.position.y -= st.headDrop;
    head.position.z += st.headOut;
    head.rotation.set(-this.pitch * 0.85 + st.headNod, -st.headTurn * h, st.headTilt * h, 'YXZ');
    this.head.set(0, 0.13, 0.02).applyQuaternion(head.quaternion).add(head.position);

    /* Gun: held in a frame at shoulder height that follows the aim, not the torso twist. */
    const mid = T1.set(0, (j.shoulder[0][1] + j.shoulder[1][1]) / 2 - j.waist[1], 0).applyMatrix4(torso.matrix);
    const g = this.gun.group, pistol = !!WEAPONS[this.weapon].sidearm, low = Math.max(sprint, this.relaxed), r = this.reload;
    if (r.d) { r.t += dt; if (r.t >= r.d) r.d = 0; }
    // For a reload the gun comes in and up, turned so that the left hand can get at it, and the eyes follow.
    const rl = leaning(this.weapon, r.d ? r.t / r.d : 1);
    if (rl.busy) head.rotation.set(head.rotation.x + rl.busy * 0.28, head.rotation.y + rl.busy * 0.1 * h, head.rotation.z, 'YXZ');
    const off = T2.set(
      (-st.gunSide + (pistol ? 0.05 : 0)) * h,
      -st.gunDrop + (pistol ? -0.05 : 0.015) * rl.busy + rl.hit * 0.018 - 0.07 * arc,
      st.gunOut + (pistol ? 0.16 : 0) - this.kick * 0.045 - (pistol ? 0.1 : 0.02) * rl.busy - rl.back * 0.012 + rl.shut * 0.012 + 0.09 * arc,
    );
    // The arms give, so the gun rocks with the shoulders and rides out part of the bounce.
    off.x -= Math.cos(this.phase) * 0.016 * heading * gait * (1 + sprint);
    off.y -= bounce * 0.35;
    // Turning the gun up takes a moment, too. For a reload or a shot it comes down level.
    c.tip += (Math.min(0, st.gunPitch - TIP) - c.tip) * k(8);
    const calm = (1 - rl.busy) * (1 - c.alert) * (1 - lowered), tip = c.tip * calm, base = Math.max(TIP, st.gunPitch) * (1 - Math.min(1, -c.tip / 0.4) * (1 - calm));
    const aim = (-this.pitch * (1 - low * 0.7) * (1 - rl.busy * 0.75)) * (1 - Math.min(1, -tip)) + base - this.kick * 0.05;
    off.applyAxisAngle(AX.set(1, 0, 0), aim);
    // Upright in both hands it is carried lower, or the left one would reach above the head.
    off.y += 0.24 * Math.max(-1, tip) * (1 - ease(c.loose, 0, 1));
    g.position.copy(mid).add(off);
    g.rotation.set(-aim - tip + rl.up + rl.hit * 0.05 - rl.shut * 0.03 + 0.55 * arc, Math.PI + st.gunTurn * h, (st.gunRoll + rl.roll) * h + Math.cos(this.phase - 0.5) * 0.05 * heading * gait * (1 + sprint), 'YXZ');
    g.scale.set(SIZE * flip, SIZE, SIZE);
    if (lowered) {
      const spot = pair && !small ? this.hung(h, arc, d) : this.holster(h);
      g.position.lerp(spot.p, lowered);
      g.quaternion.slerp(spot.q, lowered);
    }
    act?.hang(rig, kitOf(this.agent)!, g);
    g.updateMatrix();
    HELD.copy(g.matrix);
    // Over the right shoulder.
    onTorso(j.shoulder[0], OVER).add(R1.set(-0.12, 0.3, 0.05));
    if (at) {
      const k = ease(at, 0, this.resting === 'restBack' ? 1 : 0.7), box = boxOf(this.weapon);
      // Tipped up or down first, then sideways; the roll goes around the barrel.
      Q.setFromEuler(E1.set(set.holdPitch, 0, set.holdTilt, 'ZXY')).multiply(Q3.setFromEuler(E1.set(0, Math.PI, set.holdRoll, 'YXZ')));
      const spot = R1.set(-set.holdSide, set.holdUp ?? 0, set.holdOut), size = g.scale.x;
      if (this.resting === 'restGround') spot.sub(box.getCenter(R2).setZ(box.max.z).multiplyScalar(size).applyQuaternion(Q));
      else {
        Q.premultiply(torso.quaternion);
        spot.applyQuaternion(torso.quaternion).add(mid);
        if (this.resting === 'restBack') spot.sub(box.getCenter(R2).multiplyScalar(size).applyQuaternion(Q));
      }
      if (this.resting === 'restBack') curve(g.position, OVER, spot, k);
      else { g.position.lerp(spot, k); g.position.x -= Math.sin(k * Math.PI) * 0.1; }
      Q4.copy(UPRIGHT).slerp(Q, k);
      g.quaternion.slerp(UPRIGHT, k).slerp(Q4, k);
    }
    g.updateMatrix();
    // Fresh magazines sit on the belt, at the front of the hip away from the gun.
    const belt = R1.set(j.waist[0] + 0.17 * flip, j.waist[1] - 0.02, j.waist[2] + 0.15);
    onTorso([belt.x, belt.y, belt.z], belt).applyMatrix4(INV.copy(g.matrix).invert());
    const hands = sd.cross(handle(this.weapon, this.gun, r.t, r.d, belt, [gripOf(0, this.weapon), gripOf(1, this.weapon)]));

    /* Arms */
    // Letting go takes a moment longer than the step into a run. A reload has its own clock.
    c.loose += (arm.oneHand * moving * (1 - c.alert) * (1 - c.ads) * (1 - c.crouch) * (1 - c.air) * (1 - c.slide) * (1 - this.relaxed) - c.loose) * k(7);
    const loose = ease(c.loose, 0, 1) * (1 - rl.busy) * (1 - arc);
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, role = sd.role(i), { at: grip, way: hold } = hands[role], cross = sd.crossing(role), elbow = mix(st.elbowRight, st.elbowLeft, role ? 1 - cross : cross);
      const from = onTorso(j.shoulder[i], T1), pole = T3.set(side * elbow, -1, -0.25).normalize();
      if (lowered && !role) {
        // Out and back at the own hip; reaching over to the other, lower, or the upper arm would wring.
        const over = pair ? (small ? crossed : 1 - crossed) : 0;
        pole.lerp(R2.set(side * 0.6, -0.3, -1).lerp(R3.set(side * 0.6, -0.5, -0.2), over).normalize(), lowered).normalize();
      }
      if (hold.lift) pole.lerp(R2.set(side, -0.1, -0.15), hold.lift).normalize();
      // A hand on its way to hang free leaves from where the gun was held; following the gun behind the back would break the arm.
      const free = at && way && way[i] === 'free';
      holdArm(rig, i, from, grip, free ? HELD : g.matrix, pole, hold);
      if (at && way && way[i] !== 'grip') {
        // The left hand lets go first; the right one brings the gun to its place.
        const k = i ? ease(at, 0, 0.6) : ease(at, free ? 0 : 0.45, 1), who = i ? 'left' : 'right', hand = b['hand' + i];
        const to = (way[i] === 'muzzle' ? R1.copy(this.gun.muzzle).applyMatrix4(g.matrix) : R1.copy(from)).add(R2.set(side * set[who + 'Side'], set[who + 'Up'], set[who + 'Out']));
        Q.setFromEuler(E1.set(-set[who + 'Pitch'], side * set[who + 'Turn'], side * set[who + 'Roll'], 'ZXY'));
        basis(R3.set(0, -1, 0).applyQuaternion(Q), R4.set(side, 0, 0).applyQuaternion(Q), Q3);
        if (free && !i) curve(hand.position, OVER, to, k); else hand.position.lerp(to, k);
        hand.quaternion.slerp(Q3, k);
        reach(rig, i, from, pole);
      }
      if (!role && crossed) {
        // Empty, from the grip of one gun to that of the other.
        const spot = small ? this.hung(h, arc, d) : this.holster(h), hand = b['hand' + i];
        HELD.compose(spot.p, spot.q, R4.copy(g.scale));
        R1.copy(grip).add(hold.wrist).applyMatrix4(HELD);
        basis(R2.copy(hold.along).transformDirection(HELD), R3.copy(hold.back).transformDirection(HELD), Q3);
        hand.position.lerp(R1, crossed);
        // In front of the belly, not through it.
        hand.position.z += 0.13 * Math.sin(Math.PI * crossed);
        hand.quaternion.slerp(Q3, crossed);
        reach(rig, i, from, pole);
      }
      if (role && waiting) {
        // It waits in front of the belly for the next gun, or swings out to the side to let the long one pass on its way to the hip.
        const hand = b['hand' + i], { asideOut, asideUp, asideFront, asideElbow } = posesOf(this.agent).change;
        if (pair) {
          // To the side of where the figure faces, however the trunk is turned.
          pole.lerp(R2.set(side, asideElbow, -0.2), waiting).normalize();
          hand.position.lerp(R1.set(side * asideOut, asideUp, asideFront).add(torso.position), waiting);
          basis(R2.set(side * 0.25, 0, 1), R3.set(side, 0.35, 0), Q3);
        } else {
          hand.position.lerp(R1.set(side * 0.09, 0.17, 0.27).applyQuaternion(torso.quaternion).add(torso.position), waiting);
          basis(R2.set(-side * 0.55, 0.25, 0.8).applyQuaternion(torso.quaternion), R3.set(side * 0.75, 0.2, 0.5).applyQuaternion(torso.quaternion), Q3);
        }
        hand.quaternion.slerp(Q3, waiting);
        reach(rig, i, from, pole);
      }
      if (role && over) {
        const w = planted(over.set, over.way, over.t), hand = b['hand' + i], { root } = this;
        if (w > 0) {
          // On the thing, fingers ahead. Too far away for the arm, it lies nearer along the top, and if the top itself is too low, only the fingers touch it.
          const to = palm(over.set, over.way, side, R1).sub(root.position), ahead = inside(over.way.dx, 0, over.way.dz, R2);
          inside(to.x, to.y + 0.045, to.z, R1).addScaledVector(ahead, -0.07);
          const long = (rig.len.upper + rig.len.fore) * 0.97, high = from.y - R1.y, flat = Math.hypot(R1.x - from.x, R1.z - from.z), room = Math.max(0.12, Math.sqrt(Math.max(0, long * long - high * high)));
          if (flat > room) { R1.x = from.x + ((R1.x - from.x) * room) / flat; R1.z = from.z + ((R1.z - from.z) * room) / flat; }
          const short = Math.max(0, Math.hypot(high, Math.min(flat, room)) - long), down = Math.min(0.9, short / FINGERS);
          basis(R3.copy(ahead).add(R4.set(side * 0.35, 0, 0)).normalize().multiplyScalar(Math.sqrt(1 - down * down)).add(R4.set(0, -0.12 - down, 0)), R4.copy(ahead).multiplyScalar(down).setY(1), Q3);
          hand.position.lerp(R1, w);
          hand.quaternion.slerp(Q3, w);
          reach(rig, i, from, pole.lerp(R4.set(side * 0.8, 0.1, -0.7), w).normalize());
        }
      }
      if (role && loose > 0.001) {
        // Off the gun it swings like any runner's: forward with the leg of the other side, the elbow bent.
        const swing = side * Math.cos(this.phase) * heading * arm.armSwing * moving, a = swing * 0.6 - 0.15, e = a + Math.max(0.35, arm.armBend - a * 0.4), hand = b['hand' + i];
        // The whole arm moves in one plane, tilted outwards.
        const so = Math.sin(arm.armOut), co = Math.cos(arm.armOut), el = R1.set(side * so * Math.cos(a), -co * Math.cos(a), Math.sin(a)).multiplyScalar(rig.len.upper).add(from), way = R2.set(side * so * Math.cos(e), -co * Math.cos(e), Math.sin(e));
        hand.position.lerp(R3.copy(way).multiplyScalar(rig.len.fore).add(el), loose);
        hand.quaternion.slerp(basis(way, R4.set(side * co, so, 0), Q3), loose);
        // The elbow points back, square to the arm.
        const m = (a + e) / 2;
        reach(rig, i, from, pole.lerp(R1.set(side * so * Math.sin(m), -co * Math.sin(m), -Math.cos(m)), loose).normalize());
      }
      if (this.self) {
        // Out of sight behind the back; the arms the player sees are drawn with the gun.
        const hand = b['hand' + i], way = R2.set(side * 0.12, -0.75, -0.65).normalize();
        hand.position.copy(from).addScaledVector(way, (rig.len.upper + rig.len.fore) * 0.97);
        basis(way, R4.set(side, 0, 0), hand.quaternion);
        reach(rig, i, from, pole.set(side * 0.2, -0.65, -0.75).normalize());
      }
      if (!act) rig.share(i);
    }

    // One goes out of sight and the other comes into it within a few frames, not from one to the next.
    if (pair ? small : this.swap < 1) g.scale.multiplyScalar(Math.max(0.05, pair ? ease(d, 0.48, 0.6) : ease(Math.abs(this.swap - 0.5), 0, 0.16)));

    act?.arms(rig, this.body, this.knife, (i, out) => onTorso(j.shoulder[i], out));
    if (act) for (const i of [0, 1]) rig.share(i);

    /* Legs */
    const stride = Math.min(0.42, 0.1 + c.speed * 0.062) * step.stride * moving, lift = Math.min(0.2, 0.06 + c.speed * 0.022) * step.lift * moving, sole = j.ankle[0][1], ground = (1 - c.air) * (1 - c.slide);
    const turned = (v: THREE.Vector3) => v.set(v.x * cos + v.z * sin, v.y, v.z * cos - v.x * sin);
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, ph = this.phase + (i ? Math.PI : 0);
      // One foot after the other trades places with its neighbour.
      const moved = sd.moving ? ease(sd.t, i ? 0.45 : 0, i ? 1 : 0.55) : 1, front = sd.to * (2 * moved - 1), hop = Math.sin(moved * Math.PI) * 0.05 * (1 - moving);
      const hip = T1.set(j.hip[i][0] - j.waist[0], j.hip[i][1] - j.waist[1], j.hip[i][2] - j.waist[2]).applyQuaternion(hips.quaternion).add(hips.position);
      const swing = Math.cos(ph) * stride, up = Math.max(0, -Math.sin(ph)) * lift, stance = side * st.stagger * front;
      // Sideways steps stay short enough for the feet to pass without touching.
      const wide = Math.max(0, Math.abs(st.feet) - 0.07), reach = Math.min(1, wide / Math.max(1e-4, Math.abs(across) * stride));
      const toe = Math.hypot(j.toe[i][0] - j.ankle[i][0], j.toe[i][2] - j.ankle[i][2]);
      const trod = tread(along, ph, c.speed, this.pace, step.stride, step.lift, toe, sole, FOOT);
      // Running, the feet go in two lines beside the way the body takes. Only a step straight to the side has to keep them from meeting.
      const free = ease(Math.abs(along), 0.25, 0.6), line = side * st.feet * Math.sign(along) * free;
      T2.set(mix(side * st.feet + across * reach * swing, side * st.feet * (1 - free) + line * along + across * mix(reach, 1, free) * trod.z, gait), sole + mix(up, trod.y, gait) + hop, stance * (1 - gait) + mix(along * swing, along * trod.z - line * across, gait) - 0.02);
      const foot = turned(T2);
      if (strafe) {
        sidestep(ph, c.speed, this.pace, step.lift, HOP);
        // On the ground a foot stays where it is, whatever the hips do.
        foot.lerp(T3.set((side * APART + c.dx * HOP.z) * moving + side * st.feet * (1 - moving), sole + HOP.y * moving + hop, stance + c.dz * HOP.z * moving - 0.02), strafe);
      }
      foot.lerp(T3.set(side * air.feet, hips.position.y - 0.74 + air.footUp + side * front * air.split, side * front * air.stagger + air.footOut), c.air * 0.8);
      foot.lerp(T3.set(side * slide.feet, slide.footUp + side * front * slide.split, side * front * slide.stagger + slide.footOut), c.slide);
      let point = 0;
      const vaulting = over ? share(over.way, over.t) : 0;
      if (over) {
        const { way, t } = over, { root } = this;
        inside(way.dx, 0, way.dz, V1);
        inside(way.x - root.position.x, way.y - root.position.y, way.z - root.position.z, V2);
        point = vaultFoot(over.set, way, t, side !== flip, flip, V1, V2, hips.position, sole, V3);
        foot.lerp(V3, vaulting);
      }
      const pole = turned(T3.set(side * 0.22, 0, 1)), knee = bend(hip, foot, rig.len.thigh, rig.len.shin, pole, T4);
      // An ankle only folds so far: past that the heel comes up and the foot stands on its toes.
      const tilt = Math.atan2((knee.x - foot.x) * sin + (knee.z - foot.z) * cos, knee.y - foot.y), heel = Math.min(1.1, Math.max(0, tilt - 0.6)) * ground * (1 - gait) * (1 - vaulting);
      if (heel > 0) {
        foot.y += toe * Math.sin(heel) - sole * (1 - Math.cos(heel));
        bend(hip, foot, rig.len.thigh, rig.len.shin, pole, knee);
      }
      // Thigh and shin share the axis of the knee, so neither can spin around itself, however the leg points.
      HINGE.crossVectors(LINE, SIDE);
      rig.limb('thigh' + i, hip, knee, T5.subVectors(knee, hip).cross(HINGE).negate());
      rig.limb('shin' + i, knee, foot, T5.subVectors(foot, knee).cross(HINGE).negate());
      const ft = b['foot' + i];
      ft.position.copy(foot);
      ft.rotation.set(mix(mix(up * 2.2, trod.pitch, gait), HOP.pitch * moving, strafe) + heel + c.air * air.toe * (1 - vaulting) + c.slide * slide.toe + point * vaulting, side * 0.26 - 0.05 * front + legs, 0, 'YXZ');
      if (vaulting) this.unwind(i);
    }
    // Going over something, the knees come up so far that a long coat would stand up in front of the face.
    rig.drape += ((over ? 1 : 0) - rig.drape) * (1 - Math.exp(-14 * dt));
    if (rig.drape < 0.01) rig.drape = 0;
    rig.settle();

    if (this.fall) {
      fallPose(rig, kitOf(this.agent)!, this.body, g, boxOf(this.weapon), this.fall, this.dead);
      this.head.set(0, 0.13, 0.02).applyQuaternion(head.quaternion).add(head.position);
      this.still = this.dead >= this.fall.length;
    }
    if (this.spare) {
      // Off the ground when crouching or sliding: the muzzle goes back.
      const long = -this.spare.muzzle.z * SIZE, room = hips.position.y - 0.03;
      this.tipped += ((down ? 0 : Math.acos(Math.min(1, Math.max(0, room / long)))) - this.tipped) * k(12);
      const o = this.spare.group, spot = this.hung(h, arc, d);
      o.position.copy(spot.p);
      o.quaternion.copy(spot.q);
      o.scale.set(SIZE * flip, SIZE, SIZE);
    }
  }
  /* Both places come from the set `change` in pose.json, measured from the waist joint for a gun in the right hand. The first-person arms have a clock of their own, which decides when a shot is possible; a shot hurries this one. */
  /** Where the sidearm is drawn. h: 1 for the right hand, -1 for the left. */
  private holster(h: number) {
    const { drawSide, drawUp, drawOut, drawTip } = posesOf(this.agent).change;
    return this.spot(R1.set(-drawSide * h, drawUp, drawOut), R2.set(-0.1 * h, -Math.cos(drawTip), Math.sin(drawTip)), R3.set(0, Math.sin(drawTip), Math.cos(drawTip)));
  }
  /** Where the long gun hangs: the place from `change`, moved by what the stance or movement adds to keep it off the legs. d: how far the change to the sidearm is; arc: 1 in the middle of a change of shoulders, when it swings around in front. */
  private hung(h: number, arc: number, d: number) {
    const { hungSide, hungUp, hungOut, hungTip, hungLean, hungTurn } = posesOf(this.agent).change, turned = ease(d, 0.4, 0.75), held = 1 - turned, { hangSide, hangUp, hangOut, hangTip, hangLean, hangTurn } = this.stance, a = this.tipped + hungTip + hangTip * turned + Math.sin(this.phase) * 0.07 * Math.min(1, this.c.speed / 5);
    // It is put there with its top to the outside and then turns flat against the leg.
    const roll = hungTurn + hangTurn, top = R3.set(0.7, 0.2, 0.7).lerp(R4.set(Math.sin(roll), 0, Math.cos(roll)), turned);
    top.x *= h;
    return this.spot(R1.set((hungSide + hangSide * turned - LET_GO[0] * held) * h, hungUp + hangUp * turned + LET_GO[1] * held, hungOut + hangOut * turned + 0.2 * arc + LET_GO[2] * held), R2.set((hungLean + hangLean * turned) * h, -Math.cos(a), -Math.sin(a)), top);
  }
  /** A place for a gun next to the hips, in the space of the body: its grip, where the muzzle points and where the top does. Good until the next call. */
  private spot(at: THREE.Vector3, muzzle: THREE.Vector3, top: THREE.Vector3) {
    const { hips } = this.rig!.bone, back = muzzle.normalize().negate();
    top.addScaledVector(back, -top.dot(back)).normalize();
    PLACE.q.setFromRotationMatrix(INV.makeBasis(R4.crossVectors(top, back), top, back)).premultiply(hips.quaternion);
    PLACE.p.copy(at).applyQuaternion(hips.quaternion).add(hips.position);
    return PLACE;
  }
}
