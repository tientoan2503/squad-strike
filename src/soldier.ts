import * as THREE from 'three';
import { AGENTS, F } from './defs';
import { Light, Mood, Rig, basis, bodyMaterial, kitOf, outlineMaterial, own, relight, skin, whenKit, type Kit, type Probe } from './agentmesh';
import { buildGun, type Gun } from './guns';
/** One full set of numbers per stance and per movement, in metres and radians. `all` is for everyone; `own` holds the sets some agents do their own way. Tuned with the sliders on /dev/. */
import POSES from './pose.json';

export { loadAgents } from './agentmesh';
export type { Probe } from './agentmesh';

const guns = new Map<string, Gun>();
/** A copy of a gun that shares geometry with every other copy. */
export function makeGun(id: string): Gun {
  let g = guns.get(id);
  if (!g) guns.set(id, (g = buildGun(id)));
  const group = g.group.clone();
  const at = (o: THREE.Object3D) => group.children[g!.group.children.indexOf(o)] as THREE.Group;
  return { ...g, group, mag: at(g.mag), bolt: at(g.bolt) };
}
export const magHome = (id: string) => guns.get(id)!.mag.userData.home as THREE.Vector3;

const cloakMat = new THREE.MeshStandardMaterial({ color: 0xa9c4d8, transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0.6, depthWrite: false });
export const cloakAlly = new THREE.MeshStandardMaterial({ color: 0xc9a8ff, transparent: true, opacity: 0.34, roughness: 0.2, depthWrite: false });
/** Drawn only where something stands in front, giving the see-through-walls outline. */
const scanMat = new THREE.MeshBasicMaterial({ color: 0xff3b24, transparent: true, opacity: 0.55, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const D = V(), P = V(), AX = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), T6 = V(), HINGE = V(), Q = new THREE.Quaternion();

/** Elbow or knee position for a two-bone limb. Also pulls the target in when it is out of reach. */
export function bend(a: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, out: THREE.Vector3) {
  const d = D.subVectors(t, a), max = (l1 + l2) * 0.999;
  let len = d.length();
  if (len > max) { d.multiplyScalar(max / len); t.copy(a).add(d); len = max; }
  d.divideScalar(len || 1);
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len || 1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  P.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  return out.copy(a).addScaledVector(d, x).addScaledVector(P, h);
}

/** How each hand sits on a gun, in the gun's own frame (it points along -z): fingers, back of the hand, and wrist relative to the grip. */
export const GRIP = {
  right: { along: V(0.10, -0.42, -0.9), back: V(1, 0.05, 0.05), wrist: V(0.030, 0.012, 0.075) },
  left: { along: V(0.80, 0.34, -0.50), back: V(-0.38, -0.92, -0.05), wrist: V(-0.058, -0.048, 0.036) },
  /** Left hand wrapped around the right one, for pistols. */
  cup: { along: V(0.42, -0.16, -0.90), back: V(-0.90, -0.24, -0.38), wrist: V(-0.050, -0.030, 0.068) },
};
/** The grip that hand `i` takes on a gun. */
export const gripOf = (i: number, weapon: string) => (!i ? GRIP.right : weapon === 'pistol' ? GRIP.cup : GRIP.left);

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
function reach(rig: Rig, i: number, shoulder: THREE.Vector3, pole: THREE.Vector3) {
  const wrist = rig.bone['hand' + i].position;
  const el = bend(shoulder, wrist, rig.len.upper, rig.len.fore, pole, T4);
  // The point of the elbow faces away from the line between shoulder and wrist.
  const front = T5.addVectors(shoulder, wrist).multiplyScalar(-0.5).add(el).normalize().addScaledVector(pole, 0.15);
  rig.limb('upper' + i, shoulder, el, front);
  rig.limb('fore' + i, el, wrist, front);
}

/** Numbers for the legs. They also follow a fall, which bends the knees. */
const LEGS = ['feet', 'stagger', 'dip', 'hipBack'];
export type Stances = typeof POSES.all;
const PARTS = Object.keys(POSES.all.idle) as (keyof Stances['idle'])[];
/** Numbers of the steps, which only movements have. They multiply the built-in stride. */
const STEPS = ['stride', 'lift', 'bob', 'sway', 'turn'] as const;
/** Ways to stand about with the gun out of the way, for menus. The gun hangs from the torso, or stands on the floor; a hand is on its grip, on its muzzle, or free. */
export const RESTS = { restShoulder: ['grip', 'free'], restBack: ['free', 'free'], restGround: ['muzzle', 'free'] } as const;
export type Rest = keyof typeof RESTS;
const BODY = PARTS.filter((n) => !n.startsWith('gun'));
const R1 = V(), R2 = V(), R3 = V(), R4 = V(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion(), HELD = new THREE.Matrix4(), OVER = V(), E1 = new THREE.Euler();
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

export interface Pose { vx: number; vz: number; pitch: number; flags: number }

export class Soldier {
  root = new THREE.Group();
  /** Everything inside faces +z, so it is turned around to match yaw 0 = -z. */
  private body = new THREE.Group();
  private rig: Rig | null = null;
  private near!: THREE.SkinnedMesh;
  private far!: THREE.SkinnedMesh;
  private line: THREE.SkinnedMesh | null = null;
  private skinMat!: THREE.Material;
  gun!: Gun;
  weapon = '';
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
  private c = { crouch: 0, ads: 0, sprint: 0, air: 0, slide: 0, speed: 0, dx: 0, dz: 1, chill: 0, rim: 0 };
  /** The stance right now: a blend of the sets in POSES. */
  private stance = { ...POSES.all.idle };
  private step = { stride: 1, lift: 1, bob: 1, sway: 1, turn: 1 };
  private kick = 0;
  private reload = { t: 0, d: 0 };
  private dead = -1;
  private fall = 1;
  private cloak = 0;
  private tint = 0;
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

  /** tint: colour of the outline and the team accents; 0 for no outline and the agent's own colour. */
  constructor(agent: string, tint: number, weapon = AGENTS[agent].weapons[0]) {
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
    this.skinMat = bodyMaterial(kit, this.light, this.mood);
    this.near = skin(kit.near, this.skinMat, rig);
    this.far = skin(kit.far, this.skinMat, rig);
    this.body.add(this.near, this.far);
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
    if (tint && !this.line) {
      this.line = skin((this.distant ? this.far : this.near).geometry, outlineMaterial(), this.rig);
      this.line.receiveShadow = false;
      this.body.add(this.line);
    }
    if (!this.line) return;
    this.line.visible = !!tint && !this.cloak;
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
    this.rig.skeleton.dispose();
  }

  setWeapon(id: string) {
    if (id === this.weapon) return;
    this.reveal(false);
    const c = this.cloak;
    this.setCloak(0);
    if (this.gun) this.gun.group.removeFromParent();
    this.gun = makeGun(id);
    this.gun.group.scale.setScalar(1.08);
    relight(this.gun.group, this.light, this.made);
    this.gun.group.traverse((m) => { if (m instanceof THREE.Mesh) { m.castShadow = false; m.receiveShadow = true; m.layers.enable(2); } });
    this.weapon = id;
    this.body.add(this.gun.group);
    this.reload.d = 0;
    this.setCloak(c);
  }
  fire() { this.kick = 1; }
  startReload(ms: number) { this.reload = { t: 0, d: ms / 1000 }; }

  die() { this.dead = 0; this.fall = Math.random() < 0.5 ? 1 : -1; this.setCloak(0); this.reveal(false); }
  revive() { this.dead = -1; this.body.rotation.x = 0; this.body.position.set(0, 0, 0); }

  private solid() {
    const out: THREE.Mesh[] = this.rig ? [this.near, this.far] : [];
    this.gun?.group.traverse((o) => { if (o instanceof THREE.Mesh && !o.userData.scan) out.push(o); });
    return out;
  }
  /** 0: visible, 1: enemy cloak, 2: cloak as teammates see it. */
  setCloak(mode: number) {
    if (mode === this.cloak) return;
    this.cloak = mode;
    this.caster = mode || !this.rig ? null : this.body;
    if (this.line) this.line.visible = !mode && !!this.tint;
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

  headWorld(out: THREE.Vector3) { return this.body.localToWorld(out.copy(this.head)); }
  muzzleWorld(out: THREE.Vector3) { return this.gun.group.localToWorld(out.copy(this.gun.muzzle)); }

  /** vx, vz: velocity in the soldier's own frame, vz forward and vx to the soldier's left. */
  update(dt: number, s: Pose) {
    const c = this.c, k = (r: number) => 1 - Math.exp(-r * dt), f = s.flags, to = (n: 'crouch' | 'slide' | 'ads' | 'sprint' | 'air', bit: number, r: number) => { c[n] += ((f & bit ? 1 : 0) - c[n]) * k(r); };
    this.time += dt;
    const speed = Math.hypot(s.vx, s.vz);
    to('crouch', F.CROUCH, 12); to('slide', F.SLIDE, 12); to('ads', F.ADS, 12); to('sprint', F.SPRINT, 9); to('air', F.AIR, 12);
    c.speed += (speed - c.speed) * k(12);
    if (speed > 0.3) { c.dx += (s.vx / speed - c.dx) * k(10); c.dz += (s.vz / speed - c.dz) * k(10); }
    this.kick = Math.max(0, this.kick - dt * 9);
    this.phase += dt * (2.6 + c.speed * 1.75) * (c.speed > 0.2 ? 1 : 0);

    /* Effects: armour is a faint shell, power a warm rim, slow a cold tint. */
    const u = this.mood.u, armor = f & F.ARMOR, power = f & F.POWER;
    c.chill += ((f & F.SLOW ? 1 : 0) - c.chill) * k(6);
    c.rim += ((power ? 1.6 + Math.sin(this.time * 7) * 0.3 : armor ? 0.9 : 0) - c.rim) * k(8);
    u.chill.value = c.chill;
    u.rimK.value = c.rim;
    if (power) u.rim.value.setRGB(1.6, 0.55, 0.12); else if (armor) u.rim.value.setRGB(0.5, 0.95, 1.5);

    const rig = this.rig;
    if (!rig) { this.gun.group.visible = false; return; }
    this.gun.group.visible = true;
    const j = rig.joints, b = rig.bone;
    const moving = Math.min(1, c.speed / 2.5), breathe = Math.sin(this.time * 1.7) * 0.004;
    const deadK = this.dead >= 0 ? Math.min(1, this.dead) : 0;
    const crouch = Math.max(c.crouch, deadK * 0.5);
    const st = this.stance, step = this.step, sprint = c.sprint * (1 - c.ads), mix = (a: number, b: number, k: number) => a + (b - a) * k;
    const { rest, idle, ads, crouch: squat, crouchAds, run, back, side, sprint: dash, aimWalk, sneak, sneakAds, air, slide } = posesOf(this.agent);
    // Turning from forwards to backwards passes through sideways.
    const fore = Math.max(0, c.dz) ** 2, aft = Math.max(0, -c.dz) ** 2, walk = (n: keyof typeof run) => run[n] * fore + back[n] * aft + side[n] * (1 - fore - aft);
    for (const n of PARTS) {
      const up = mix(mix(mix(idle[n], walk(n), moving), mix(ads[n], aimWalk[n], moving), c.ads), dash[n], sprint);
      const down = mix(mix(squat[n], sneak[n], moving), mix(crouchAds[n], sneakAds[n], moving), c.ads);
      const ground = mix(mix(up, down, LEGS.includes(n) ? crouch : c.crouch), rest[n], this.relaxed), aimed = AIMED.includes(n) ? c.ads : 0;
      st[n] = mix(mix(ground, mix(air[n], ads[n], aimed), c.air), mix(slide[n], ads[n], aimed), c.slide);
    }
    if (this.rest !== this.resting) { this.settled -= dt / 0.7; if (this.settled <= 0) { this.settled = 0; this.resting = this.rest; } }
    else if (this.resting) this.settled = Math.min(1, this.settled + dt / 0.9);
    const way = this.resting && RESTS[this.resting], at = way ? this.settled * this.relaxed : 0, set = (way ? posesOf(this.agent)[this.resting as Rest] : {}) as Record<string, number>;
    if (at) for (const n of BODY) st[n] = mix(st[n], set[n], ease(at, 0, 1));
    for (const n of STEPS) step[n] = mix(mix(mix(mix(walk(n), aimWalk[n], c.ads), dash[n], sprint), mix(sneak[n], sneakAds[n], c.ads), c.crouch), 1, Math.max(c.air, c.slide));
    const drop = -st.dip + breathe - 0.02 * moving + Math.abs(Math.sin(this.phase)) * 0.035 * step.bob * moving;
    const hipZ = -st.hipBack;
    const lean = st.lean + c.dz * moving * 0.05;
    const twist = -st.twist, sway = Math.sin(this.phase) * 0.06 * step.sway * moving;

    /* Going sideways, the legs turn toward the way they run instead of crossing through each other; going backwards they turn the other way. */
    const ahead = Math.min(1, Math.max(0, (c.dz + 0.5) / 0.4)), legs = c.dx * (ahead * ahead * (3 - 2 * ahead) * 1.7 - 0.7) * step.turn * moving * (1 - c.crouch * 0.35) * (1 - c.air) * (1 - c.slide);
    const cos = Math.cos(legs), sin = Math.sin(legs), across = c.dx * cos - c.dz * sin, along = c.dx * sin + c.dz * cos;

    const { hips, torso, head } = b;
    hips.position.set(0, j.waist[1] + drop, hipZ);
    hips.rotation.set(lean * 0.4, twist * 0.35 + sway + legs * 0.55, 0);
    torso.position.copy(hips.position);
    torso.rotation.set(lean - s.pitch * 0.35, twist - sway, 0, 'YXZ');
    torso.updateMatrix();
    const onTorso = (p: readonly number[], out: THREE.Vector3) => out.set(p[0] - j.waist[0], p[1] - j.waist[1], p[2] - j.waist[2]).applyMatrix4(torso.matrix);
    onTorso(j.neck, head.position);
    // The body faces +z, so its right is -x.
    head.position.x -= st.headSide;
    head.position.y -= st.headDrop;
    head.position.z += st.headOut;
    head.rotation.set(-s.pitch * 0.85 + st.headNod, -st.headTurn, st.headTilt, 'YXZ');
    this.head.set(0, 0.13, 0.02).applyQuaternion(head.quaternion).add(head.position);

    /* Gun: held in a frame at shoulder height that follows the aim, not the torso twist. */
    const mid = T1.set(0, (j.shoulder[0][1] + j.shoulder[1][1]) / 2 - j.waist[1], 0).applyMatrix4(torso.matrix);
    const g = this.gun.group, pistol = this.weapon === 'pistol', low = Math.max(sprint, this.relaxed), r = this.reload;
    if (r.d) { r.t += dt; if (r.t >= r.d) r.d = 0; }
    const rk = r.d ? Math.sin(Math.min(1, r.t / r.d) * Math.PI) : 0;
    const off = T2.set(
      -st.gunSide + (pistol ? 0.05 : 0),
      -st.gunDrop - rk * 0.03,
      st.gunOut + (pistol ? 0.16 : 0) - this.kick * 0.045,
    );
    const aim = -s.pitch * (1 - low * 0.7) + st.gunPitch - this.kick * 0.05 + deadK * 0.9 + rk * -0.25;
    off.applyAxisAngle(AX.set(1, 0, 0), aim);
    g.position.copy(mid).add(off);
    g.rotation.set(-aim, Math.PI + st.gunTurn, rk * 0.5 + st.gunRoll, 'YXZ');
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
    const home = magHome(this.weapon), out = r.d ? Math.max(0, Math.sin((r.t / r.d) * Math.PI * 1.25)) : 0;
    this.gun.mag.position.set(home.x, home.y - out * 0.16, home.z);

    /* Arms */
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, grip = T2.set(0, 0, 0);
      if (i) {
        grip.copy(this.gun.gripL);
        if (out > 0) grip.lerp(T3.set(home.x, home.y - 0.04 - out * 0.16, home.z), Math.min(1, out * 2));
      }
      const from = onTorso(j.shoulder[i], T1), pole = T3.set(side * (i ? st.elbowLeft : st.elbowRight), -1, -0.25).normalize();
      // A hand on its way to hang free leaves from where the gun was held; following the gun behind the back would break the arm.
      const free = at && way && way[i] === 'free';
      holdArm(rig, i, from, grip, free ? HELD : g.matrix, pole, i ? leaving(this.weapon, out * 2) : GRIP.right);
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
      rig.share(i);
    }

    /* Legs */
    const stride = Math.min(0.42, 0.1 + c.speed * 0.062) * step.stride * moving, lift = Math.min(0.2, 0.06 + c.speed * 0.022) * step.lift * moving, sole = j.ankle[0][1], ground = (1 - c.air) * (1 - c.slide);
    const turned = (v: THREE.Vector3) => v.set(v.x * cos + v.z * sin, v.y, v.z * cos - v.x * sin);
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, ph = this.phase + (i ? Math.PI : 0);
      const hip = T1.set(j.hip[i][0] - j.waist[0], j.hip[i][1] - j.waist[1], j.hip[i][2] - j.waist[2]).applyQuaternion(hips.quaternion).add(hips.position);
      const swing = Math.cos(ph) * stride, up = Math.max(0, -Math.sin(ph)) * lift, stance = side * st.stagger;
      // Sideways steps stay short enough for the feet to pass without touching.
      const wide = Math.max(0, Math.abs(st.feet) - 0.07), reach = Math.min(1, wide / Math.max(1e-4, Math.abs(across) * stride));
      const foot = turned(T2.set(side * st.feet + across * reach * swing, sole + up, stance + along * swing - 0.02));
      foot.lerp(T3.set(side * air.feet, hips.position.y - 0.74 + air.footUp + side * air.split, side * air.stagger + air.footOut), c.air * 0.8);
      foot.lerp(T3.set(side * slide.feet, slide.footUp + side * slide.split, side * slide.stagger + slide.footOut), c.slide);
      const pole = turned(T3.set(side * 0.22, 0, 1)), knee = bend(hip, foot, rig.len.thigh, rig.len.shin, pole, T4);
      // An ankle only folds so far: past that the heel comes up and the foot stands on its toes.
      const tilt = Math.atan2((knee.x - foot.x) * sin + (knee.z - foot.z) * cos, knee.y - foot.y), heel = Math.min(1.1, Math.max(0, tilt - 0.6)) * ground;
      if (heel > 0) {
        const toe = Math.hypot(j.toe[i][0] - j.ankle[i][0], j.toe[i][2] - j.ankle[i][2]);
        foot.y += toe * Math.sin(heel) - sole * (1 - Math.cos(heel));
        bend(hip, foot, rig.len.thigh, rig.len.shin, pole, knee);
      }
      // Thigh and shin share the axis of the knee, so neither can spin around itself, however the leg points.
      HINGE.crossVectors(D, P);
      rig.limb('thigh' + i, hip, knee, T5.subVectors(knee, hip).cross(HINGE).negate());
      rig.limb('shin' + i, knee, foot, T5.subVectors(foot, knee).cross(HINGE).negate());
      const ft = b['foot' + i];
      ft.position.copy(foot);
      ft.rotation.set(up * 2.2 + heel + c.air * air.toe + c.slide * slide.toe, side * 0.16 + (i ? 0.05 : -0.15) + legs, 0, 'YXZ');
    }
    rig.settle();

    if (this.dead >= 0) {
      this.dead += dt * 2.1;
      const t = Math.min(1, this.dead), e = t * t * (3 - 2 * t);
      this.body.rotation.x = -this.fall * e * 1.5;
      this.body.position.y = e * 0.13;
    }
  }
}
