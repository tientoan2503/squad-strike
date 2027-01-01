// How a gun is reloaded: the magazine out, a fresh one from the belt, in with a slap, and the action worked. One script for the first-person arms and for the figures.
// Everything is a function of how far the reload is, 0..1, so any moment of it can be shown again on /dev/.
import * as THREE from 'three';
import type { Gun } from './guns';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = THREE.MathUtils.smoothstep;
/** A hand on something, in the gun's own frame (it points along -z): fingers, back of the hand, and wrist relative to what it holds. */
export interface Way { along: THREE.Vector3; back: THREE.Vector3; wrist: THREE.Vector3; /** Elbow out to the side, 0..1. */ lift?: number }

/** Around a magazine from below and the left. */
const MAG: Way = { along: V(0.62, 0.3, -0.72), back: V(-0.62, -0.62, -0.4), wrist: V(-0.056, -0.042, 0.05) };
/** On a magazine that lies on top of the gun. */
const TOP: Way = { along: V(0.9, -0.12, -0.42), back: V(-0.1, 0.98, -0.1), wrist: V(-0.075, 0.03, 0.035), lift: 0.6 };
/** A single shell between the fingertips. */
const SHELL: Way = { along: V(0.62, 0.5, -0.6), back: V(-0.5, -0.8, -0.2), wrist: V(-0.062, -0.062, 0.062) };
/** The left hand hooked over a handle on the left of the gun. */
const KNOB: Way = { along: V(0.62, 0.28, -0.73), back: V(-0.78, 0.35, -0.5), wrist: V(-0.062, -0.03, 0.068), lift: 0.4 };
/** The left hand over the slide of a pistol. */
const SLIDE: Way = { along: V(0.88, 0.1, -0.46), back: V(-0.3, 0.92, -0.2), wrist: V(-0.098, -0.004, 0.056), lift: 1 };
/** The right hand on a handle on the right of the gun. */
const RIGHT: Way = { along: V(-0.42, 0.2, -0.88), back: V(0.85, 0.45, -0.25), wrist: V(0.036, -0.02, 0.07) };

/** What sets one gun's reload apart. Times are shares of the whole. */
interface Script {
  /** Magazine: starts to come off, free, in the pouch, fresh one in hand, at the gun, seated. */
  mag: [number, number, number, number, number, number];
  /** Which way it comes off, in metres, and how far it tips on the way, in radians. */
  pull: THREE.Vector3; tip: number;
  /** Where the hand holds it, from its own origin. */
  hold: THREE.Vector3; way: Way;
  /** Falls out by itself while the hand is already on its way to the belt. */
  drops?: boolean;
  /** Stays on the gun and only swings out, for a cylinder: the hand fetches the rounds alone. */
  swings?: boolean;
  /** Single shells instead of a magazine. */
  shells?: number;
  /** The action: which hand, where the handle is, how far it goes. Times: hand there, all the way back, let go, closed. */
  bolt: { hand: 0 | 1; at: THREE.Vector3; way: Way; far: number; t: [number, number, number, number]; turns?: boolean };
  /** How the gun is held meanwhile, at most: muzzle up, turned over to the left. */
  up: number; roll: number;
  /** How far it is pushed out in front, in metres, for a magazine near the shoulder that would stay out of the picture. */
  out?: number;
  /** How far a figure lowers it from the shoulder, in metres, for a magazine on top: the arm would have to reach over its own shoulder. */
  low?: number;
}
const RIFLE: Script = { mag: [0.1, 0.19, 0.35, 0.43, 0.6, 0.68], pull: V(0, -0.15, -0.01), tip: 0.3, hold: V(0, -0.1, -0.02), way: MAG, up: 0.3, roll: -0.5, bolt: { hand: 1, at: V(-0.044, 0.078, -0.03), way: KNOB, far: 0.06, t: [0.79, 0.865, 0.885, 0.905] } };
const PISTOL: Script = { ...RIFLE, mag: [0.07, 0.1, 0.27, 0.35, 0.56, 0.65], pull: V(0, -0.13, 0.03), tip: 0, hold: V(0, -0.06, 0.03), drops: true, up: 0.36, roll: -0.42, bolt: { hand: 1, at: V(0, 0.088, 0.03), way: SLIDE, far: 0.036, t: [0.78, 0.86, 0.88, 0.9] } };
const SCRIPTS: Record<string, Script> = {
  ar: RIFLE,
  // The magazine sits behind the grip, so the gun comes further up and turns over more; the knob rides in the open fore-end.
  ar2: { ...RIFLE, pull: V(0, -0.15, 0.02), tip: -0.25, hold: V(0, -0.095, -0.005), up: 0.36, roll: -0.6, out: 0.14, bolt: { ...RIFLE.bolt, at: V(-0.042, 0.079, -0.186) } },
  // A short straight magazine; the knob sits low on the left of the receiver.
  ar3: { ...RIFLE, pull: V(0, -0.15, 0.01), tip: 0.15, hold: V(0, -0.085, 0.005), bolt: { ...RIFLE.bolt, at: V(-0.042, 0.056, -0.163) } },
  br: { ...RIFLE, bolt: { ...RIFLE.bolt, at: V(-0.049, 0.08, -0.034) } },
  dmr: { ...RIFLE, hold: V(0, -0.075, -0.01), bolt: { ...RIFLE.bolt, at: V(-0.043, 0.077, -0.026) } },
  smg: { ...RIFLE, tip: 0.12, hold: V(0, -0.11, -0.015), bolt: { ...RIFLE.bolt, at: V(-0.041, 0.079, -0.062) } },
  // The magazine goes up through the raked grip, so it comes out down and backward, and the gun is pushed further ahead to show it.
  smg2: { ...RIFLE, pull: V(0, -0.15, 0.08), tip: 0, hold: V(0, -0.16, 0.088), up: 0.3, roll: -0.55, out: 0.13, bolt: { ...RIFLE.bolt, at: V(-0.05, 0.108, -0.252) } },
  carbine: { ...RIFLE, bolt: { ...RIFLE.bolt, at: V(-0.042, 0.078, -0.024) } },
  drumgun: { ...RIFLE, tip: 0.12, hold: V(0, -0.075, 0), bolt: { ...RIFLE.bolt, at: V(-0.045, 0.078, -0.04) } },
  // The right hand lets go of the grip to work these two.
  sniper: { ...RIFLE, mag: [0.09, 0.16, 0.29, 0.35, 0.49, 0.55], pull: V(0, -0.13, 0), tip: 0.12, hold: V(0, -0.05, 0), roll: -0.42, bolt: { hand: 0, at: V(0.074, 0.048, 0.03), way: RIGHT, far: 0.085, t: [0.66, 0.79, 0.81, 0.91], turns: true } },
  lmg: { ...RIFLE, mag: [0.1, 0.18, 0.34, 0.43, 0.6, 0.67], pull: V(0, -0.17, 0), tip: 0.15, hold: V(0, -0.08, 0), up: 0.22, roll: -0.36, bolt: { hand: 0, at: V(0.06, 0.053, 0.02), way: RIGHT, far: 0.06, t: [0.78, 0.86, 0.88, 0.905] } },
  pdw: { ...RIFLE, pull: V(-0.03, 0.06, -0.02), tip: -0.2, hold: V(-0.012, 0.012, -0.06), way: TOP, up: 0.12, roll: 0.22, low: 0.13, bolt: { ...RIFLE.bolt, at: V(-0.034, 0.087, -0.1) } },
  pistol: PISTOL,
  mpistol: { ...PISTOL, hold: V(0, -0.11, 0.024), bolt: { ...PISTOL.bolt, at: V(0, 0.11, -0.04) } },
  // The cylinder comes out to the left; at the end the hand cocks the hammer.
  revolver: { ...PISTOL, mag: [0.08, 0.16, 0.34, 0.42, 0.6, 0.68], pull: V(-0.05, -0.012, 0), hold: V(-0.02, -0.02, 0.01), drops: false, swings: true, bolt: { ...PISTOL.bolt, at: V(0, 0.1, 0.035), far: 0.012 } },
  // Shells go in from below; then the left hand works the pump it always holds.
  shotgun: { ...RIFLE, mag: [0, 0, 0.1, 0.1, 0.78, 0.78], shells: 4, pull: V(0, -0.075, 0.02), tip: 0, hold: V(0, -0.012, 0.012), way: SHELL, up: 0.24, roll: -0.62, bolt: { hand: 1, at: V(), way: KNOB, far: 0.075, t: [0.86, 0.905, 0.915, 0.955] } },
};
/** Weapons that are reloaded the way of another for now, because they are shown as that one. */
export const shownAs = new Map<string, string>();
const of = (weapon: string) => SCRIPTS[shownAs.get(weapon) ?? weapon] ?? RIFLE;
/** When the four sounds of a reload are due. A shotgun ticks for every shell. */
export function clicks(weapon: string): { u: number; f: number }[] {
  const { mag, bolt, shells } = of(weapon), end = [{ u: bolt.t[1], f: 2600 }, { u: bolt.t[3], f: 1900 }];
  if (shells) return [...Array.from({ length: shells }, (_, i) => ({ u: mag[2] + ((i + 0.84) / shells) * (mag[4] - mag[2]), f: 1300 })), ...end];
  return [{ u: mag[0] + 0.02, f: 1500 }, { u: mag[5], f: 1100 }, ...end];
}

/** How the gun itself is moved during a reload: busy 0..1, high: how far it is lifted into view, 0..1, muzzle up and rolled to the left in radians, and short knocks, up and back, 0..1. */
export function lean(weapon: string, u: number) {
  const { mag, bolt, up, roll, shells, out = 0, low = 0 } = of(weapon), knock = (t: number, w: number) => (u > t - w * 0.35 && u < t + w ? Math.sin(((u - t + w * 0.35) / (w * 1.35)) * Math.PI) : 0);
  const busy = ease(u, 0, 0.1) - ease(u, 0.91, 1), work = ease(u, mag[5], bolt.t[0]);
  let hit = shells ? 0 : knock(mag[5], 0.05) - 0.5 * knock(mag[0] + 0.02, 0.05);
  if (shells) for (const c of clicks(weapon).slice(0, shells)) hit += 0.35 * knock(c.u, 0.035);
  // Level again for the action, and a jolt when it closes.
  return { busy, high: busy * (1 - 0.7 * work), out: busy * out * (1 - work), low: busy * low, up: busy * up * (1 - 0.45 * work), roll: busy * roll * (1 - (bolt.hand ? 0.35 : 0.75) * work), hit, back: ease(u, bolt.t[0], bolt.t[1]) - ease(u, bolt.t[2], bolt.t[3]), shut: knock(bolt.t[3], 0.035) };
}

/** Where a hand is: the point it holds, in the gun's frame, and how. */
export interface Hand { at: THREE.Vector3; way: Way; /** 0 on its usual grip, 1 away from it. */ off: number }
const make = (): Hand => ({ at: V(), way: { along: V(), back: V(), wrist: V() }, off: 0 });
const OVER = V(-0.5, 0, -0.86), HANDS = [make(), make()], POUCH = V(), POINT = V(), TURN = new THREE.Euler();

/** Puts magazine and bolt where they belong at a moment of the reload, or back in place when there is none, and returns what the two hands hold: right, left.
 * t: seconds since it began. d: how long it takes, 0 for no reload. pouch: where the belt is, in the gun's frame. grips: how the hands usually hold this gun. */
export function handle(weapon: string, gun: Gun, t: number, d: number, pouch: THREE.Vector3, grips: [Way, Way]) {
  const { mag: m, pull, tip, hold, way, drops, swings, shells, bolt } = of(weapon), home = gun.mag.userData.home as THREE.Vector3, u = d ? Math.min(1, t / d) : 1;
  const [right, left] = HANDS;
  gun.mag.position.copy(home);
  gun.mag.rotation.set(0, 0, 0);
  gun.mag.visible = true;
  gun.bolt.position.set(0, 0, 0);
  gun.bolt.rotation.set(0, 0, 0);
  set(right, V(), grips[0], 0);
  set(left, gun.gripL, grips[1], 0);
  if (!d || u >= 1) return HANDS;

  /* The magazine, or the shell in the fingers. `out` is how far it is off the gun, `gone` how far on the way to the belt. */
  let out = 0, gone = 0, seen = true;
  if (shells) {
    const x = ((u - m[2]) / (m[4] - m[2])) * shells, n = x - Math.floor(x);
    // Down to the belt and up to the port, then pushed forward into the tube.
    if (x >= 0 && x < shells) {
      const down = x < 1 ? 1 : ease(n, 0, 0.36);
      gone = down - ease(n, 0.38, 0.74);
      out = down - ease(n, 0.68, 0.86);
      seen = n > 0.36 && n < 0.9;
    }
    else { gone = x < 0 ? 1 : 0; out = x < 0 ? 1 : 0; seen = false; }
  } else {
    out = ease(u, m[0], m[1]) - ease(u, m[4], m[5]);
    gone = ease(u, m[1] - 0.02, m[2]) - ease(u, m[3], m[4]);
    seen = swings || u < m[2] || u > m[3];
  }
  POUCH.copy(pouch).sub(hold);
  const lies = gun.mag.position.addScaledVector(pull, out), fell = drops && u < m[3];
  if (fell) {
    // Nobody holds the empty one: it slides out and drops.
    const s = Math.max(0, u - m[0]) * d;
    lies.copy(home).addScaledVector(pull, Math.min(1, s * 9)).y -= 5 * Math.max(0, s - 0.11) ** 2;
    seen = s < 0.42;
  } else if (!swings) lies.lerp(POUCH, gone);
  if (shells) lies.z -= 0.05 * (1 - out);
  gun.mag.rotation.x = fell ? 0 : tip * out;
  gun.mag.visible = seen;

  /* The action. */
  const [there, back, open, shut] = bolt.t, work = ease(u, there, back) - ease(u, open, shut);
  if (bolt.turns) {
    // Handle up, back, forward, down.
    const step = (back - there) * 0.35, lift = ease(u, there, there + step) - ease(u, shut - 0.03, shut), slide = ease(u, there + step, back) - ease(u, open, shut - 0.03), a = lift * 0.95;
    turnBolt(gun, a, slide * bolt.far);
    POINT.copy(bolt.at);
    onBolt(POINT, a, slide * bolt.far);
  } else {
    gun.bolt.position.z = work * bolt.far;
    // Let go at the back, it snaps shut alone.
    POINT.copy(bolt.at);
    POINT.z += ease(u, there, back) * bolt.far;
  }

  /* The hands. */
  const grip = V().copy(gun.gripL), held = V();
  if (fell) held.copy(pouch); else held.copy(hold).applyEuler(TURN.set(gun.mag.rotation.x, 0, 0)).add(lies);
  if (swings) held.lerp(pouch, gone);
  if (shells) {
    // The shell leaves the fingers inside the gun; they stay outside.
    held.z += 0.05 * (1 - out);
    held.y = Math.min(held.y, 0.002);
    grip.z += gun.bolt.position.z;
    stage(left, u, [[0, grip, grips[1]], [m[2], held, way], [m[4], held, way], [there - 0.02, grip, grips[1]]]);
    return HANDS;
  }
  const first = drops ? m[2] : m[0];
  if (bolt.hand) stage(left, u, [[0, grip, grips[1]], [first, held, way], [m[5] + 0.015, held, way], [there, POINT, bolt.way], [open + 0.01, POINT, bolt.way], [0.99, grip, grips[1]]]);
  else {
    stage(left, u, [[0, grip, grips[1]], [first, held, way], [m[5] + 0.015, held, way], [m[5] + 0.13, grip, grips[1]]]);
    stage(right, u, [[m[5] + 0.01, V(), grips[0]], [there, POINT, bolt.way], [bolt.turns ? shut : open + 0.01, POINT, bolt.way], [Math.min(0.99, shut + 0.08), V(), grips[0]]]);
  }
  return HANDS;
}
/** Height of a bolt-action's axis above the gun's origin. */
const BORE = 0.068, FORE = V(0, 0, 1);
/** Turns a bolt about the bore, not about the gun's origin, and draws it back. */
export function turnBolt(gun: Gun, a: number, back: number) {
  gun.bolt.rotation.z = a;
  gun.bolt.position.set(Math.sin(a) * BORE, (1 - Math.cos(a)) * BORE, back);
}
/** Takes a spot on the bolt along with it. */
export function onBolt(p: THREE.Vector3, a: number, back: number) {
  p.y -= BORE;
  p.applyAxisAngle(FORE, a);
  p.y += BORE;
  p.z += back;
  return p;
}

function set(h: Hand, at: THREE.Vector3, way: Way, off: number) {
  h.at.copy(at);
  for (const n of ['along', 'back', 'wrist'] as const) h.way[n].copy(way[n]);
  h.way.lift = way.lift ?? 0;
  h.off = off;
}
/** Moves a hand through its stops: at each time it holds that spot in that way; in between it travels. */
function stage(h: Hand, u: number, stops: [number, THREE.Vector3, Way][]) {
  let i = 0;
  while (i < stops.length - 1 && stops[i + 1][0] <= u) i++;
  const [t0, a, wa] = stops[i], next = stops[i + 1];
  if (!next || u <= t0) { set(h, a, wa, i && i < stops.length - 1 ? 1 : 0); return; }
  const [t1, b, wb] = next, k = ease(u, t0, t1), x = k;
  h.at.lerpVectors(a, b, x);
  // Around the gun, not through it.
  if (wa !== wb) h.at.x += (h === HANDS[0] ? 0.035 : -0.035) * Math.sin(k * Math.PI);
  for (const n of ['along', 'back', 'wrist'] as const) h.way[n].lerpVectors(wa[n], wb[n], x);
  h.way.lift = THREE.MathUtils.lerp(wa.lift ?? 0, wb.lift ?? 0, k);
  // Turning the palm over, the thumb goes up and the back of the hand forward.
  h.way.back.addScaledVector(OVER, Math.max(0, -wa.back.dot(wb.back)) * Math.sin(k * Math.PI));
  h.off = i === 0 ? k : i === stops.length - 2 ? 1 - k : 1;
}
