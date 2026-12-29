// How someone goes down: jerked by the shot, knees giving way, the gun flying off, then along the ground until they lie still.
// Which way and how far follows from how they moved: whoever runs pitches forward and tumbles on, whoever backs off sits down and goes over, whoever slides keeps sliding.
// The whole thing is a function of time, so any moment of it can be shown again on /dev/.
import * as THREE from 'three';
import { MOVE } from '../../shared/config.js';
import type { Kit } from './kit';
import type { Rig } from './rig';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Quat = () => new THREE.Quaternion();
const ease = THREE.MathUtils.smoothstep, RAD = Math.PI / 180, UP = V(0, 1, 0), HALF_TURN = Quat().setFromAxisAngle(UP, Math.PI);
/** Seconds until the body lies still, unless it has far to fall first. */
export const FALL = 1.7;
/** Distance covered per radian of rolling. */
const ROUND = 0.17;
/** When the gun slips out of the hands. */
const SLIP = 0.09;

/** Metres per second a shot adds to someone, and at most in all. */
const JOLT = 1.1, TOP = 8;
/** The pull of the ground, as when jumping, and how hard it brakes a body that slides or rolls over it. */
const GRAVITY = MOVE.grav, BRAKE = 7;

interface Flat { x: number; z: number }
/** What someone brings into a fall and what is around them. push: the way the shot throws them, in the world. v: how they moved, in the world. crouch, slide: how much they did, 0..1. reach: free metres along their momentum. hand: which side the head goes, 0 for either. drop: metres down to the floor. */
export interface Hit { push?: Flat; v?: Flat & { y?: number }; crouch?: number; slide?: number; reach?: number; hand?: number; drop?: number }
export interface Fall {
  /** Which way the body tips, and how far it then turns away from that, to lie across it (a quarter turn) or nearly along it. */
  over: THREE.Vector3; hand: number; cross: number; roll: number;
  /** The way it travels, how fast, how hard it is braked, and metres beyond that, for someone who hardly moved. */
  dir: THREE.Vector3; speed: number; brake: number; extra: number;
  /** Seconds until it meets the floor, and upward speed. */
  land: number; rise: number; drop: number;
  /** Seconds it takes to tip over; how much the feet stay planted; whether it skids to a halt without rolling. */
  tip: number; plant: number; skid: boolean;
  /** Seconds until it lies still. */
  length: number;
  keys: Key[]; swap: boolean; gunTurn: number; gunSide: number; gun: { p: THREE.Vector3; q: THREE.Quaternion } | null;
}

/** What someone's own movement and the shot come to together: nobody who runs is stopped by a bullet. */
export function momentum(push: Flat | undefined, v: Flat | undefined, out = V()) {
  return out.set((push?.x ?? 0) * JOLT + (v?.x ?? 0), 0, (push?.z ?? 0) * JOLT + (v?.z ?? 0)).clampLength(0, TOP);
}
/** Seconds until someone who moves up at `rise` is `drop` metres further down. */
export const landing = (drop: number, rise = 0) => (rise + Math.sqrt(rise * rise + 2 * GRAVITY * Math.max(0, drop))) / GRAVITY;

/** Settles which kind of fall it is, and everything that is left to chance. yaw: where the soldier faces. */
export function planFall({ push, v, crouch = 0, slide = 0, reach = 3, hand = 0, drop = 0 }: Hit, yaw: number): Fall {
  // Into the frame of the bones, which face +z and have their left at +x.
  const local = (p?: Flat) => V(p?.x ?? 0, 0, p?.z ?? 0).applyAxisAngle(UP, -yaw - Math.PI);
  const shot = local(push), m = momentum(shot, local(v));
  // With nothing to go by, backwards.
  if (m.lengthSq() < 1e-4) m.set((Math.random() - 0.5) * 0.8, 0, -1);
  const rise = v?.y ?? 0, land = drop > 0.02 || rise > 0 ? landing(drop, rise) : 0;
  let speed = m.length();
  const dir = m.clone().normalize();
  /* How much of it is stumbling forwards, backwards or sideways; the rest is dropping on the spot. */
  const going = ease(speed, 1.3, 3.2), glide = going * slide, walk = going - glide, fore = walk * Math.max(0, dir.z) ** 2, aft = walk * Math.max(0, -dir.z) ** 2, side = walk * dir.x ** 2;
  // Whoever slides goes feet first and drops onto the back. Everyone else goes over the way they move.
  const over = glide > 0.5 ? dir.clone().negate() : dir.clone();
  let skid = Math.random() < fore * (0.7 - 0.45 * ease(speed, 3.5, 7)) + aft * 0.95 + glide;
  // Landing head first takes a body's length more.
  if (glide <= 0.5 && reach < speed * land + (speed * speed) / (2 * BRAKE) + 0.95) skid = false;
  const room = Math.max(0.1, reach - 0.3);
  if (land) speed = Math.min(speed, room / (land + 0.1));
  const brake = Math.max(BRAKE, (speed * speed) / (2 * Math.max(0.05, room - speed * land))), way = (speed * speed) / (2 * brake);
  const h = hand || (Math.random() < 0.5 ? 1 : -1), cross = skid ? 0.12 + Math.random() * 0.35 : Math.PI / 2 - going * Math.random() * 0.3;
  const lie = heading(over, h, cross), front = V(0, 0, 1).applyQuaternion(Quat().setFromUnitVectors(UP, lie));
  // Roll until the chest points straight up or straight down: the nearest of them when skidding, else as often as there is way for.
  const from = Math.atan2(front.dot(V().crossVectors(lie, UP)), front.y);
  let roll = ((-h * from) % Math.PI + Math.PI) % Math.PI;
  if (skid) { if (roll > Math.PI / 2) roll -= Math.PI; } else {
    const most = Math.min(room / ROUND, going > 0.5 ? Math.min(way / ROUND, (speed > 6 ? 540 : 400) * RAD) : (230 - 80 * crouch) * RAD);
    while (roll < 25 * RAD || roll + Math.PI <= most) roll += Math.PI;
  }
  // Going sideways, the leading arm and leg are the first of each pair.
  const swap = side > 0.4 ? dir.x > 0 : Math.random() < 0.5, extra = Math.min(Math.max(0, room - speed * land - way), Math.max(0, 0.22 + (skid ? 0 : ROUND * roll) - way) * (1 - glide));
  const list = keys(shot.z, shot.x, dir.x, { fore, aft, side, glide, crouch: crouch * (1 - glide), air: ease(land, 0.12, 0.3), skid });
  return { over, hand: h, cross, roll, dir, speed, brake, extra, land, rise, drop, tip: 0.52 - 0.1 * crouch - 0.14 * glide, plant: (1 - going) * (1 - 0.35 * crouch), skid, length: FALL + Math.max(0, land - WAIT), keys: list, swap, gunTurn: (Math.random() - 0.5) * 5, gunSide: Math.random() < 0.5 ? 1 : -1, gun: null };
}
/** The moment in the fall that touching down belongs to. */
const WAIT = 0.5;
/** In the air the body goes through the first part of its fall, as slowly as it takes. */
const stage = (t: number, land: number) => (land <= WAIT ? t : t < land ? (WAIT * (1 - Math.exp(-2 * t))) / (1 - Math.exp(-2 * land)) : t - land + WAIT);
/** `over`, turned by an angle to the side of `hand`. */
const heading = (over: THREE.Vector3, hand: number, angle: number, out = V()) => out.crossVectors(UP, over).multiplyScalar(hand * Math.sin(angle)).addScaledVector(over, Math.cos(angle));

/* ---------- The poses on the way, in degrees ---------- */

/** arm: forward, out, elbow, turned out. leg: forward, out, knee, turned out, toes down. Right side first. */
interface Key { t: number; spine: number[]; head: number[]; arms: number[][]; legs: number[][] }
/** Dropping on the spot. f, s: how much of the shot goes forward and to the left. */
const crumple = (f: number, s: number): Key[] => [
  { t: 0, spine: [12 * f, -8 * s, 0], head: [0, 0, 0], arms: [[45, 15, 70, 0], [55, 10, 60, 0]], legs: [[5, 5, 10, 0, 0], [5, 5, 10, 0, 0]] },
  { t: 0.16, spine: [30 * f, -20 * s, 14], head: [-28 * f, 22 * s, -8], arms: [[40, 38, 55, 10], [62, 30, 45, 0]], legs: [[16, 6, 30, 0, 0], [8, 8, 20, 0, 0]] },
  { t: 0.4, spine: [14 * f + 14, -12 * s, 10], head: [18 * f + 8, -14 * s, 12], arms: [[28, 48, 50, 15], [42, 42, 60, 10]], legs: [[48, 10, 88, 5, 20], [26, 10, 62, 5, 15]] },
  { t: 0.62, spine: [18, -6 * s, -6], head: [22, 8 * s, -10], arms: [[38, 14, 105, -20], [34, 18, 95, -20]], legs: [[44, 10, 74, 8, 25], [22, 10, 50, 8, 25]] },
  { t: 1.12, spine: [12, 0, 10], head: [16, 0, 14], arms: [[36, 6, 112, -30], [40, 8, 100, -30]], legs: [[26, 12, 50, 18, 35], [10, 8, 28, 12, 35]] },
  { t: 1.5, spine: [2, 7, 4], head: [4, 10, 34], arms: [[6, 66, 38, 40], [4, 30, 24, 35]], legs: [[12, 26, 48, 58, 40], [2, 10, 10, 28, 40]] },
  { t: FALL, spine: [0, 7, 3], head: [2, 12, 38], arms: [[0, 70, 30, 52], [0, 28, 16, 45]], legs: [[8, 27, 44, 62, 42], [0, 10, 8, 30, 42]] }];
type Part = Partial<Omit<Key, 't'>>;
/** The other ways to go down, as far as they differ, at the same moments from 0.16 s on. */
/** Tripping forward: one leg caught in mid-stride, the other left behind, arms thrown out ahead. */
const TRIP: Part[] = [
  { spine: [16, 0, 10], arms: [[70, 30, 50, 0], [40, 40, 60, 0]], legs: [[30, 5, 60, 0, 10], [-12, 6, 40, 0, 15]] },
  { spine: [16, 0, 6], head: [-14, 0, 6], arms: [[112, 28, 45, 0], [82, 42, 50, 0]], legs: [[14, 6, 80, 0, 20], [-14, 8, 45, 0, 20]] }];
/** Landing flat on the chest and skidding on, the shins swinging up behind. */
const PRONE: Part[] = [
  { spine: [-6, 0, 4], head: [-12, 0, 20], arms: [[140, 38, 50, 10], [66, 58, 70, 20]], legs: [[-6, 8, 58, 5, 35], [-8, 10, 34, 5, 35]] },
  { spine: [-2, 4, 4], head: [-4, 6, 36], arms: [[148, 42, 50, 15], [30, 52, 50, 30]], legs: [[0, 12, 16, 14, 40], [0, 12, 10, 16, 40]] },
  { spine: [0, 6, 3], head: [0, 10, 40], arms: [[146, 44, 46, 15], [14, 46, 36, 36]], legs: [[4, 20, 26, 36, 42], [0, 11, 8, 22, 42]] },
  { spine: [0, 6, 3], head: [0, 10, 40], arms: [[146, 44, 46, 15], [12, 46, 34, 38]], legs: [[4, 20, 26, 38, 42], [0, 11, 8, 24, 42]] }];
/** Backwards: sitting down with the arms thrown forward, over onto the back, the legs following and dropping last. */
const SIT: Part[] = [
  { spine: [4, 0, 8], head: [10, 0, 0], arms: [[60, 30, 40, 0], [68, 26, 40, 0]], legs: [[34, 6, 40, 0, 0], [14, 8, 34, 0, 0]] },
  { spine: [26, 0, 6], head: [22, 0, 4], arms: [[66, 34, 30, 0], [58, 38, 40, 0]], legs: [[78, 9, 72, 4, 10], [58, 10, 62, 4, 10]] },
  { spine: [10, 0, 2], head: [8, 0, 6], arms: [[46, 58, 36, 20], [40, 52, 44, 20]], legs: [[62, 12, 58, 8, 20], [42, 14, 40, 8, 20]] },
  { spine: [0, 4, 3], head: [-4, 6, 22], arms: [[10, 72, 34, 45], [8, 48, 28, 42]], legs: [[20, 20, 46, 36, 35], [6, 12, 14, 22, 35]] }];
/** Sideways: the leading leg buckles under the weight, that arm reaches for the floor, the other leg trails. s: to the left. */
const LURCH = (s: number): Part[] => [
  { spine: [6, -16 * s, 8], head: [2, 16 * s, 0], arms: [[36, 52, 40, 5], [44, 26, 60, 0]], legs: [[22, 3, 44, 0, 5], [6, 20, 18, 0, 5]] },
  { spine: [10, -20 * s, 6], head: [8, 14 * s, 4], arms: [[40, 82, 26, 5], [40, 30, 70, 0]], legs: [[42, 4, 84, 4, 20], [6, 27, 26, 4, 15]] }];
/** Already on the ground: the trunk goes flat while the legs keep pointing ahead. */
const GLIDE: Part[] = [
  { spine: [6, 0, 6], head: [14, 0, 0], arms: [[46, 40, 50, 10], [50, 36, 50, 10]], legs: [[52, 8, 30, 4, 10], [48, 10, 60, 4, 10]] },
  { spine: [-2, 0, 4], head: [6, 0, 8], arms: [[30, 66, 36, 30], [24, 56, 40, 30]], legs: [[20, 10, 24, 10, 25], [26, 12, 56, 10, 25]] },
  { spine: [0, 3, 3], head: [-4, 4, 20], arms: [[12, 78, 34, 45], [10, 52, 34, 42]], legs: [[4, 12, 14, 20, 35], [16, 18, 48, 30, 35]] },
  { spine: [0, 6, 3], head: [0, 9, 32], arms: [[4, 76, 32, 50], [4, 40, 24, 45]], legs: [[2, 12, 10, 28, 40], [12, 24, 48, 52, 40]] }];
/** Off the ground: limbs fly out until there is something to land on. */
const FLY: Part[] = [
  { arms: [[56, 52, 45, 5], [48, 58, 40, 5]], legs: [[34, 10, 44, 0, 25], [4, 10, 30, 0, 25]] },
  { arms: [[70, 70, 34, 5], [52, 76, 40, 5]], legs: [[30, 14, 40, 0, 30], [2, 14, 34, 0, 30]] }];
/** Knees that were bent stay so for longer. */
const LOW: Part[] = [{ legs: [[74, 12, 106, 0, 10], [58, 12, 108, 0, 10]] }, { legs: [[70, 12, 110, 5, 20], [46, 12, 92, 5, 20]] }, { legs: [[56, 12, 92, 8, 25], [34, 12, 70, 8, 25]] }];

/** Mixes the ways to go down. d: how much of the way goes to the left. */
function keys(f: number, s: number, d: number, w: { fore: number; aft: number; side: number; glide: number; crouch: number; air: number; skid: boolean }) {
  const list = crumple(f, s);
  const mix = (parts: Part[], k: number) => {
    if (k > 0) parts.forEach((p, i) => { for (const n of ['spine', 'head', 'arms', 'legs'] as const) if (p[n]) {
      const to = (list[i + 1][n] as (number | number[])[]), by = p[n] as (number | number[])[], go = (a: number, b: number) => a + (b - a) * k;
      by.forEach((b, j) => { to[j] = typeof b === 'number' ? go(to[j] as number, b) : b.map((x, q) => go((to[j] as number[])[q], x)); });
    } });
  };
  // Who tumbles on tucks in like everyone else once the shoulder is down.
  mix(TRIP, w.fore);
  mix(SIT.slice(0, 2), w.aft);
  mix(LURCH(d), w.side);
  mix(LOW, w.crouch * 0.85);
  mix(GLIDE, w.glide);
  // A skid ends wholly one way or the other, however slowly it began.
  if (w.skid && w.glide < 0.5) mix(w.fore > w.aft ? [{}, {}, ...PRONE] : [{}, {}, ...SIT.slice(2)], 1);
  mix(FLY, w.air * 0.8);
  return list;
}
/** The value of a list of numbers at time t, on a smooth curve through the keys. */
function between(k: Key[], t: number, of: (k: Key) => number[]) {
  let i = 0;
  while (i < k.length - 2 && k[i + 1].t <= t) i++;
  const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)], w = c.t - b.t, x = Math.min(1, (t - b.t) / w), x2 = x * x, x3 = x2 * x;
  return of(b).map((_, n) => {
    const slope = (p: Key, q: Key) => (q.t > p.t ? ((of(q)[n] - of(p)[n]) / (q.t - p.t)) * w : 0);
    return ((2 * x3 - 3 * x2 + 1) * of(b)[n] + (x3 - 2 * x2 + x) * slope(a, c) + (3 * x2 - 2 * x3) * of(c)[n] + (x3 - x2) * slope(b, d)) * RAD;
  });
}

/* ---------- Touching the ground ---------- */

const CORE = ['hips', 'torso', 'head'] as const, WITH: Record<string, string> = { hips: 'hips', spine: 'torso', torso: 'torso', neck: 'torso', head: 'head' };
const SIDES: THREE.Vector3[] = [];
for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) SIDES.push(V(x, y, z).normalize());
const hulls = new WeakMap<Kit, Record<string, THREE.Vector3[]>>();
/** The outermost spots of trunk and head, measured from their bones, so that packs and armour lie on the floor and not in it. */
function hullOf(kit: Kit, rig: Rig) {
  let h = hulls.get(kit);
  if (h) return h;
  h = {};
  const { position: p, skinIndex: ix, skinWeight: w } = kit.far.attributes, spots: Record<string, THREE.Vector3[]> = { hips: [], torso: [], head: [] };
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 4; k++) {
    const on = WITH[kit.bones[ix.getComponent(i, k)]];
    if (on && w.getComponent(i, k) > 0.5) {
      const v = V().fromBufferAttribute(p, i).sub(rig.rest[on].p);
      // Hanging from the hips there are cloaks, which carry nobody.
      if (on !== 'hips' || (Math.abs(v.x) < 0.24 && v.z > -0.2)) spots[on].push(v);
    }
  }
  // Not quite the furthest: the hem of a cloak may sink in.
  for (const n of CORE) h[n] = spots[n].length ? SIDES.map((d) => spots[n].map((v) => ({ v, far: v.dot(d) })).sort((a, b) => b.far - a.far)[Math.min(spots[n].length - 1, Math.max(3, Math.floor(spots[n].length * 0.05)))].v) : [];
  // Thick packs and pouches give way, or their wearer would lie across them like over a barrel.
  for (const v of h.torso) v.z = Math.max(-0.17, Math.min(0.18, v.z));
  h.hips.push(...SIDES.map((d) => d.clone().multiplyScalar(0.13)));
  hulls.set(kit, h);
  return h;
}

/* ---------- Putting it together ---------- */

/** How far an upper arm or a thigh turns around its own length. */
const SPIN = 62 * RAD;
const LOW_AT = V(), EU = new THREE.Euler(), A = V(), B = V(), C = V(), AT = V(), TIP = V(), W = Quat(), BACK = Quat(), FIX = Quat(), GQ = Quat();
const turn = (x: number, y: number, z: number, order: THREE.EulerOrder = 'ZXY') => Quat().setFromEuler(EU.set(x, y, z, order));
/** How high the end of each limb bone stays off the floor. */
const THICK: Record<string, number> = { upper: 0.055, fore: 0.045, thigh: 0.085, shin: 0.075, hand: 0.03, foot: 0.03 };

/** Moves the bones, the gun and `body` from the living pose they are in to the one at time t. */
export function fallPose(rig: Rig, kit: Kit, body: THREE.Object3D, gun: THREE.Object3D, box: THREE.Box3, plan: Fall, t: number) {
  const { over, hand, dir, speed, brake, land, skid, keys: list } = plan, real = t;
  // From here on t is where in the fall the body is; only what flies or slides goes by the clock.
  t = stage(real, land);
  const k = ease(t, 0, 0.2), now = Math.min(t, FALL);
  /* How far every bone is turned from the rest pose, and where it goes from there. */
  const live = (n: string) => Quat().copy(rig.bone[n].quaternion).multiply(rig.rest[n].back), to: Record<string, THREE.Quaternion> = {}, at: Record<string, THREE.Vector3> = {};
  const sp = between(list, now, (x) => x.spine), hd = between(list, now, (x) => x.head);
  to.hips = Quat();
  to.torso = turn(sp[0], sp[2], sp[1]);
  to.head = to.torso.clone().multiply(turn(hd[0], hd[2], hd[1]));
  for (const i of [0, 1]) {
    const side = i ? 1 : -1, n = plan.swap ? 1 - i : i, a = between(list, now, (x) => x.arms[n]), l = between(list, now, (x) => x.legs[n]);
    to['upper' + i] = to.torso.clone().multiply(turn(-a[0], side * a[3], side * a[1]));
    to['fore' + i] = to['upper' + i].clone().multiply(turn(-a[2], 0, 0));
    to['hand' + i] = to['fore' + i].clone().multiply(turn(-0.2 * k, 0, 0));
    to['thigh' + i] = turn(-l[0], side * l[3], side * l[1]);
    to['shin' + i] = to['thigh' + i].clone().multiply(turn(l[2], 0, 0));
    to['foot' + i] = to['shin' + i].clone().multiply(turn(l[4], 0, 0));
  }
  for (const n in to) to[n].copy(live(n).slerp(to[n], k));
  const rest = (n: string) => rig.rest[n].p, along = (from: string, n: string) => AT.subVectors(rest(n), rest(from)).applyQuaternion(to[from]);
  const start = rig.bone.hips.position;
  at.hips = start.clone();
  at.torso = start.clone();
  at.head = V().copy(at.torso).add(along('torso', 'head'));

  /* The whole body tips over, turns to lie across its way or along it, and rolls on. */
  const x = Math.min(1, Math.max(0, (t - 0.1) / plan.tip)), tip = (Math.PI / 2) * x ** 2.1, round = plan.cross * ease(t, 0.1, 0.6);
  const y = Math.min(1, Math.max(0, (t - 0.46) / 0.92)), turned = 1 - (1 - y ** 1.35) ** 2, roll = plan.roll * turned;
  heading(over, hand, round, B);
  C.set(0, Math.cos(tip), 0).addScaledVector(B, Math.sin(tip));
  W.setFromAxisAngle(C, hand * roll).multiply(BACK.setFromUnitVectors(UP, C));
  // Nothing holds a body in the air; on the ground friction brings it to a halt.
  const after = Math.min(speed / brake, Math.max(0, real - land)), gone = speed * (Math.min(real, land) + after) - (brake / 2) * after * after;
  const place = V(start.x, 0, start.z).addScaledVector(B, 0.5 * plan.plant * Math.sin(tip)).addScaledVector(dir, gone + plan.extra * (0.2 * ease(t, 0.05, 0.6) + 0.8 * turned));

  /** Height over the hips of a spot on the body. */
  const high = (v: THREE.Vector3) => TIP.copy(v).sub(at.hips).applyQuaternion(W).y;
  const hull = hullOf(kit, rig), slack = skid ? ease(t, 0.6, 1.05) : ease(t, 1.15, 1.6);
  /** The lowest spot of a part of the trunk; it stays in TIP. */
  const under = (n: string) => { let y = Infinity; for (const v of hull[n]) { const h = high(C.copy(v).applyQuaternion(to[n]).add(at[n])); if (h < y) { y = h; LOW_AT.copy(TIP); } } return y; };
  // Whoever lies on a pack or a broad chest: the hips come down as well, and the trunk leans.
  if (slack) {
    const up = under('hips') - under('torso'), far = Math.max(0.2, Math.hypot(LOW_AT.x, LOW_AT.z)), a = Math.max(-0.4, Math.min(0.4, Math.asin(Math.max(-1, Math.min(1, up / far))))) * slack;
    C.set(0, 1, 0).applyQuaternion(W).setY(0).normalize();
    W.premultiply(FIX.setFromUnitVectors(C, B.copy(C).multiplyScalar(Math.cos(a)).setY(Math.sin(a))));
  }
  let low = Math.min(...CORE.map(under));
  for (const i of [0, 1]) low = Math.min(low, high(C.copy(at.torso).add(along('torso', 'upper' + i))) - 0.07);
  /** Lays out a limb from its root. */
  const chain = (root: string, names: string[]) => { let from = root; for (const n of names) { at[n] = V().copy(at[from]).add(along(from, n)); from = n; } };
  let feet = Infinity, arms = Infinity;
  for (const i of [0, 1]) {
    chain('torso', ['upper' + i, 'fore' + i, 'hand' + i]);
    chain('hips', ['thigh' + i, 'shin' + i, 'foot' + i]);
    const sole = rest('foot' + i).y;
    feet = Math.min(feet, high(at['foot' + i]) - sole, high(at['shin' + i]) - 0.07);
    arms = Math.min(arms, high(at['fore' + i]) - 0.055, high(at['hand' + i]) - 0.045);
  }
  // Feet carry the body until it is down; then it rolls over its folded arms, and in the end they give way too.
  const calm = skid ? ease(t, 0.55, 0.85) : ease(t, 1.2, 1.5), lift = Math.max(-low, -feet - 0.7 * ease(t, 0.5, 0.8), -arms - 0.5 * (calm + 1 - ease(t, 0.35, 0.55)));

  /* Limbs that would go into the floor lie on it, and in the end nothing holds up the others either. */
  if (slack) {
    // The head drops until it touches, as far as the neck lets it.
    let bend = 0;
    for (let i = 0; i < 4; i++) {
      const gap = under('head') + lift, step = Math.max(0, Math.min(0.9 - bend, gap / 0.2));
      if (step < 0.01) break;
      bend += step;
      // Around the level line across the neck, in the body's frame.
      A.set(0, 1, 0).applyQuaternion(to.head).applyQuaternion(W).cross(B.set(0, -1, 0)).normalize().applyQuaternion(BACK.copy(W).invert());
      to.head.premultiply(FIX.setFromAxisAngle(A, step * slack));
    }
  }
  for (const i of [0, 1]) for (const [root, names] of [['torso', ['upper', 'fore', 'hand']], ['hips', ['thigh', 'shin', 'foot']]] as const) {
    const near = root === 'torso' ? (skid ? ease(t, 0.5, 0.75) : ease(t, 1.15, 1.38)) : ease(t, 0.55, 0.85);
    names.forEach((part, n) => {
      // Hands come last, as they turn too freely to be laid down while the arm still moves.
      // Feet stand on the floor from the start: as the knees give way, the ankles fold instead of the toes going through.
      const loose = part === 'hand' ? (skid ? ease(t, 0.6, 0.95) : ease(t, 1.35, 1.65)) : part === 'foot' ? Math.max(near, ease(t, 0, 0.12)) : near, me = part + i, next = n < 2 ? names[n + 1] + i : '';
      if (n) chain(n > 1 ? names[n - 2] + i : root, n > 1 ? [names[n - 1] + i, me] : [names[0] + i, me]);
      // Fingers and toes have no bone at their end.
      if (next) AT.copy(along(me, next)); else AT.copy(part === 'hand' ? B.fromArray(rig.joints.hand[i].along).multiplyScalar(0.15) : B.fromArray(rig.joints.toe[i]).sub(rest(me))).applyQuaternion(to[me]);
      const long = AT.length(), v = AT.applyQuaternion(W), y0 = high(at[me]) + lift, need = THICK[part] - y0;
      // Lying on the back, the toes may point up.
      const by = v.y < need ? loose : part === 'foot' ? 0 : part === 'hand' ? loose : root === 'torso' && !skid ? ease(t, 1.28, 1.68) : slack;
      if (!by) return;
      B.copy(v).divideScalar(long);
      const rise = Math.max(-0.96, Math.min(0.96, need / long)), flat = Math.hypot(v.x, v.z) || 1e-5, level = Math.sqrt(1 - rise * rise);
      C.set(v.x / flat, 0, v.z / flat);
      // One that stands on end has no way of its own to drop, so it goes on in line with the one it hangs on.
      if (n && v.y > need) C.addScaledVector(TIP.subVectors(at[me], at[n > 1 ? names[n - 1] + i : names[0] + i]).applyQuaternion(W).setY(0).normalize(), 1.6 * ((v.y - need) / long) ** 2).normalize();
      FIX.setFromUnitVectors(B, C.multiplyScalar(level).setY(rise));
      FIX.slerp(GQ.identity(), 1 - by);
      // From the floor's frame into the body's, for this bone and all that hangs on it.
      FIX.premultiply(BACK.copy(W).invert()).multiply(W);
      for (const m of names.slice(n)) to[m + i].premultiply(FIX);
      if (n) return;
      // Shoulder and hip only turn so far around the limb.
      const bone = A.subVectors(rest(next), rest(me)).normalize(), q = GQ.copy(to[root]).invert().multiply(to[me]), spun = 2 * Math.atan2(q.x * bone.x + q.y * bone.y + q.z * bone.z, q.w), by0 = spun > Math.PI ? spun - 2 * Math.PI : spun < -Math.PI ? spun + 2 * Math.PI : spun, much = (Math.max(-SPIN, Math.min(SPIN, by0)) - by0) * Math.min(1, (Math.PI - Math.abs(by0)) / 0.8);
      if (much) { FIX.setFromAxisAngle(bone.applyQuaternion(to[me]), much); for (const m of names) to[m + i].premultiply(FIX); }
    });
    chain(root, names.map((m) => m + i));
  }
  for (const n in to) {
    rig.bone[n].quaternion.copy(to[n]).multiply(BACK.copy(rig.rest[n].back).invert());
    rig.bone[n].position.copy(at[n]);
  }
  rig.settle();

  // Held up by whatever touches the floor, or else falling freely.
  place.y = Math.max(lift - plan.drop, land ? start.y + plan.rise * real - (GRAVITY / 2) * real * real : -Infinity);
  place.sub(C.copy(at.hips).applyQuaternion(W));
  body.quaternion.copy(HALF_TURN).multiply(W);
  body.position.copy(place).applyQuaternion(HALF_TURN);

  /* The gun: thrown clear, turning over, and flat on its side in the end. Still in the body's old frame here. */
  const size = gun.scale.y, middle = box.getCenter(V()).multiply(gun.scale), g = (plan.gun ??= { p: middle.clone().applyQuaternion(gun.quaternion).add(gun.position), q: gun.quaternion.clone() });
  const s = Math.max(0, real - SLIP), rise = 1.1 + plan.rise, thin = ((box.max.x - box.min.x) / 2) * size, high0 = g.p.y + plan.drop - thin, down = (rise + Math.sqrt(rise * rise + 2 * GRAVITY * Math.max(0, high0))) / GRAVITY, air = Math.min(s, down);
  const slid = air + (1 - Math.exp(-7 * (s - air))) * 0.09, q = s / down, fly = V().copy(dir).multiplyScalar(0.7).addScaledVector(heading(over, hand, Math.PI / 2, A), -1.15);
  // It keeps the speed it was carried at, and skids less than a body does.
  const p = g.p.clone().addScaledVector(fly, slid).addScaledVector(dir, Math.min(gone + 0.6, speed * (Math.min(real, SLIP) + air + (1 - Math.exp(-7 * (s - air))) * 0.09)));
  p.y = s < down ? g.p.y + rise * s - (GRAVITY / 2) * s * s : thin - plan.drop;
  const spin = plan.gunTurn * (Math.min(1, q) + (1 - Math.exp(-7 * (s - air))) * 0.2);
  GQ.setFromEuler(EU.set(0, 0, plan.gunSide * (Math.PI / 2), 'YXZ'));
  FIX.copy(g.q).slerp(GQ, ease(q, 0, 1)).premultiply(BACK.setFromAxisAngle(UP, spin));
  p.sub(middle.applyQuaternion(FIX)).sub(place);
  BACK.copy(W).invert();
  gun.position.copy(p.applyQuaternion(BACK));
  gun.quaternion.copy(BACK).multiply(FIX);
}
