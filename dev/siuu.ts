// Số 7 on trial: a jump out of a sprint becomes a goal celebration. He turns round in the air while the camera swings round him the other way, so that it sees his face in passing and his back with the number when he lands, legs apart, arms thrown down, with a shout.
// dev/debug.ts puts it on top of a running match; the game itself knows nothing of it. Only the player's own figure does it: nobody else sees it. The server of npm run dev is told, lets nothing hurt him meanwhile and moves the hit zones along (server/debug.js).
import * as THREE from 'three';
import { reach } from '../src/characters/arms';
import { HUNG, type Act } from '../src/characters/execute';
import type { Kit } from '../src/characters/kit';
import { basis, type Rig } from '../src/characters/rig';
import type { Soldier, Stances } from '../src/characters/soldier';
import type { Place } from '../src/match/shoulder';
import { sound } from '../src/audio';
import { F } from '../src/core/defs';
import type { Engine } from '../src/audio/engine';
import { AIR, BACK, LENGTH, STAND, later, zonesAt } from './siuuclock.js';
import { siuu } from './siuvoice.js';

const WHO = 'so7';
const RATE = 48000;
/** Where the camera goes: far enough for the whole figure. */
const FILM: Place = { back: 2.2, side: 0, up: -0.3 };
/** The camera looks up at him a little, whatever the player aimed at, and only follows this much of the jump. */
const TILT = 0.03, FOLLOW = 0.45;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = THREE.MathUtils.smoothstep;
type Track = [number, number][];
function at(track: Track, t: number) {
  let i = 0;
  while (i < track.length - 1 && track[i + 1][0] <= t) i++;
  const [t0, a] = track[i], [t1, b] = track[i + 1] ?? [t0 + 1, a];
  return a + (b - a) * ease(t, t0, t1);
}
/** The stance, in the units of the sliders. He lands at AIR. */
const STANCE: Partial<Record<keyof Stances['idle'], Track>> = {
  // One foot pushes off, the legs hang nearly straight in the air and open just before the ground.
  feet: [[0.04, 0.1], [0.3, 0.13], [0.5, 0.17], [0.69, 0.4], [0.8, 0.43]], stagger: [[0.04, 0.34], [0.3, 0.12], [0.6, 0]], hipBack: [[0.6, 0], [0.77, 0.06], [1.0, -0.07]],
  // Deep into the knees with the landing, then up tall with the chest out.
  dip: [[0, 0.09], [0.14, 0.02], [0.34, 0.1], [0.6, 0.07], [0.7, 0.1], [0.8, 0.2], [1.02, 0.075]],
  lean: [[0, 0.16], [0.2, -0.06], [0.42, -0.12], [0.66, 0.1], [0.79, 0.24], [1.02, -0.15]],
  twist: [[0, 0]], headNod: [[0.2, -0.12], [0.6, 0.06], [0.79, 0.16], [1.02, -0.2]], headTurn: [[0, 0]], headTilt: [[0, 0]], headSide: [[0, 0]],
};
/** The left hand from its shoulder, as shares of the length of the arm: both swing up with the jump, open at the top, and are thrown down past the hips with the landing, a little too far at first. */
const HAND: [number, THREE.Vector3][] = [
  [0, V(0.05, -0.55, 0.45)], [0.14, V(-0.02, 0.05, 0.72)], [0.32, V(0.1, 0.72, 0.45)], [0.46, V(0.36, 0.76, 0.16)], [0.6, V(0.84, 0.36, 0.14)], [0.69, V(0.86, -0.34, 0.12)], [0.79, V(0.5, -0.78, -0.36)], [0.98, V(0.6, -0.74, -0.24)],
];
/** Where the gun hangs, from the place it has in a takedown: clear of the sleeves while the arms swing, then closer to the chest. And how far it swings out on the way there. */
const SLING = { side: 0.03, up: -0.1, out: 0.215, close: 0.185, round: 0.11 };
const A = V(), B = V(), P = V(), Q = new THREE.Quaternion(), M = new THREE.Matrix4();

/** Private parts of the match that this needs. */
export interface Stage {
  p: THREE.Vector3; yaw: number; pitch: number; camera: THREE.PerspectiveCamera; third: boolean; arm: Place; sprint: number; ground: boolean; alive: boolean;
  fireHeld: boolean; aimHeld: boolean; held: unknown; climb: unknown; pull: unknown; drone: unknown; caught: unknown; dashT: number; slideT: number;
  keys: Set<string>; self: { agent: string }; vm: { raise(): void }; figure: Soldier | null; shape(): Soldier;
  hud: { crosshair(show: boolean, ...more: unknown[]): void };
  move(dt: number): void; tread(gait: string): void; pose(dt: number, how: { vx: number; vz: number; flags: number }, away: boolean): void; seat(at: THREE.Vector3, yaw: number, pitch: number): THREE.Vector3; turnView(): void;
  reachOut(at: THREE.Vector3, yaw: number, pitch: number, place: Place, dt: number, haste?: number): void;
}

/** Stands in for a takedown in the figure: it takes the same parts of the body away from the usual pose. */
export class Siuu {
  readonly role = 'siuu'; readonly crossing = null; readonly armed = false;
  /** On the clock of the motion, which waits in the air until he lands. */
  t = 0; landed = false; done = false;
  /** Metres the camera stays below the eyes while he is up. */
  low = 0;
  private from: number;
  constructor(private m: Pick<Stage, 'p' | 'yaw'>, private yaw: number, readonly third: boolean) { this.from = m.p.y; }
  /** 0..1: back to the gun. */
  get leaving() { return ease(this.t, AIR + STAND, AIR + STAND + BACK); }
  /** How far the camera is round him. He turns the other way, and both go back together. */
  get orbit() { return -Math.PI * (ease(this.t, 0.08, 0.66) - this.leaving); }
  get over() { return this.done; }
  cancel() { this.done = true; }
  step() {}
  run(dt: number) {
    this.t = later(this.t, dt, this.landed);
    this.low = this.landed ? this.low * Math.exp(-9 * dt) : Math.max(0, this.m.p.y - this.from) * (1 - FOLLOW);
    if (this.t >= LENGTH) this.done = true;
  }
  private get force() { return ease(this.t, 0, 0.12) * (1 - this.leaving); }
  get usual() { return 1 - this.force; }
  stance(st: Stances['idle']) {
    for (const n in STANCE) { const k = n as keyof Stances['idle']; st[k] += (at(STANCE[k]!, this.t) - st[k]) * this.force; }
  }
  /** Down to hang in front of the chest, so that the number stays free. */
  hang(rig: Rig, _kit: Kit, gun: THREE.Object3D) {
    const k = ease(this.t, 0, 0.18) * (1 - this.leaving), { torso } = rig.bone;
    if (!k) return;
    A.set(...HUNG.muzzle).normalize().negate();
    B.set(...HUNG.top).addScaledVector(A, -A.dot(B)).normalize();
    gun.quaternion.slerp(Q.setFromRotationMatrix(M.makeBasis(P.crossVectors(B, A), B, A)).premultiply(torso.quaternion), k);
    gun.position.lerp(P.set(HUNG.at[0] + SLING.side, HUNG.at[1] + SLING.up, SLING.out + (SLING.close - SLING.out) * ease(this.t, 0.4, 0.72)).applyQuaternion(torso.quaternion).add(torso.position), k);
    // Around the chest on the way there and back, not through it.
    gun.position.add(P.set(0, 0, SLING.round * Math.sin(Math.PI * k)).applyQuaternion(torso.quaternion));
  }
  /** Toes down in the air. Call once the figure is in its pose. */
  toes(rig: Rig) {
    const k = this.landed ? 0 : 0.75 * ease(this.t, 0.02, 0.16) * (1 - ease(this.t, 0.52, 0.67));
    if (k) { for (const i of [0, 1]) rig.bone['foot' + i].rotateX(k); rig.settle(); }
  }
  arms(rig: Rig, body: THREE.Object3D, _knife: unknown, shoulder: (i: number, out: THREE.Vector3) => THREE.Vector3) {
    // Half a turn in the air and the other half at the end. Meanwhile the mouse turns only the view.
    body.rotation.y = Math.PI * (1 + ease(this.t, 0.06, 0.6) + this.leaving) + (this.yaw - this.m.yaw) * (1 - this.leaving);
    const long = rig.len.upper + rig.len.fore, { torso } = rig.bone;
    let n = 0;
    while (n < HAND.length - 1 && HAND[n + 1][0] <= this.t) n++;
    const a = HAND[n], b = HAND[n + 1] ?? a, share = b === a ? 0 : ease(this.t, a[0], b[0]), down = ease(this.t, 0.6, 0.78), strain = this.landed ? Math.sin(this.t * 58) * 0.006 * (1 - ease(this.t, 1, 1.6)) : 0;
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, hand = rig.bone['hand' + i], from = shoulder(i, V()), way = V().lerpVectors(a[1], b[1], share);
      way.x = (way.x + strain) * side;
      way.applyQuaternion(torso.quaternion);
      hand.position.lerp(P.copy(from).addScaledVector(way, long), this.force);
      const pole = V(side * 0.9, -0.5, 0.1).lerp(V(side * 0.5, 0.1, -1), down).normalize();
      // Fingers go on from the forearm, palms to the back once the arms are down.
      const along = A.copy(way).normalize().lerp(B.set(0, 1, 0), 0.4 * (1 - down)).normalize();
      hand.quaternion.slerp(basis(along, B.set(side * (0.9 - 0.4 * down), 0.1, 0.25 + 0.6 * down), Q), this.force);
      reach(rig, i, from, pole);
    }
  }
}

/** Takes a figure through all of it on the spot, `n` moments evenly spread from start to end. For measuring. */
export function played(s: Soldier, n: number, see: (t: number) => void) {
  const a = new Siuu({ p: V(), yaw: 0 }, 0, false);
  s.act = a as unknown as Act;
  for (let i = 0; i < n; i++) {
    a.t = (LENGTH * i) / (n - 1);
    a.landed = a.t >= AIR;
    s.update(1 / 60, { vx: 0, vz: 0, pitch: 0, flags: 0 });
    a.toes(s.rigging()!.rig);
    see(a.t);
  }
  s.act = null;
  s.rigging()!.body.rotation.y = Math.PI;
}

/** tell: where he is in it, for the server: 'up', 'down' on the ground, or 'off'. */
export function celebrate(match: unknown, tell: (at: string) => void) {
  const m = match as Stage, { move, tread, pose, reachOut, seat, turnView } = m, cross = m.hud.crosshair;
  let now: Siuu | null = null, wave: Float32Array<ArrayBuffer> | undefined, voice: AudioBuffer | null = null, fresh = new Set<string>();

  const shout = () => {
    const e = (sound as unknown as { e: Engine }).e, v = e.own(0.6);
    if (!v) return;
    const x = (wave ??= siuu(RATE));
    if (!voice) { voice = e.ctx!.createBuffer(1, x.length, RATE); voice.copyToChannel(x, 0); }
    e.play(v, voice, 0.55);
  };
  // It takes a quarter of a second to work out, so not when he lands.
  setTimeout(() => { wave ??= siuu(RATE); }, 1500);
  const stop = () => {
    const s = now!;
    now = null;
    tell('off');
    s.cancel();
    const body = m.figure?.rigging()?.body;
    if (body) body.rotation.y = Math.PI;
    m.third = s.third;
    if (!s.third && m.alive && !m.caught) { m.arm = { back: 0, side: 0, up: 0 }; m.vm.raise(); }
  };
  m.tread = (gait) => {
    tread.call(m, gait);
    if (gait !== 'jump' || now || m.self.agent !== WHO || m.climb || m.sprint < 0.5 || m.fireHeld || m.aimHeld || m.held || m.drone) return;
    now = new Siuu(m, m.yaw, m.third);
    tell('up');
    if (!m.third) { m.third = true; m.arm = { back: 0, side: 0, up: 0 }; }
  };
  m.move = (dt) => {
    // Whoever wants to fight, or presses a key anew once he stands there, has the gun back at once.
    if (now?.landed) for (const k of m.keys) if (!fresh.has(k)) { stop(); break; }
    if (now) fresh = new Set([...fresh].filter((k) => m.keys.has(k)));
    if (now && (now.done || m.fireHeld || m.aimHeld || m.held || m.climb || m.pull || m.drone || m.caught || m.dashT > 0 || m.slideT > 0 || m.self.agent !== WHO)) stop();
    const { keys } = m;
    if (now?.landed) m.keys = new Set();
    move.call(m, dt);
    m.keys = keys;
    if (!now) return;
    if (!now.landed && m.ground) { now.landed = true; tell('down'); fresh = new Set(keys); shout(); }
    now.run(dt);
  };
  m.pose = (dt, how, away) => {
    if (!now) { pose.call(m, dt, how, away); return; }
    const f = m.shape();
    f.act = now as unknown as Act;
    // No running or jumping legs of the game underneath: these are his own.
    pose.call(m, dt, { vx: 0, vz: 0, flags: how.flags & ~(F.AIR | F.MOVING | F.SPRINT | F.ADS) }, away);
    const rig = f.rigging()?.rig;
    if (rig) now.toes(rig);
  };
  m.reachOut = (at, yaw, pitch, place, dt, haste) => {
    if (!now || m.caught) { reachOut.call(m, at, yaw, pitch, place, dt, haste); return; }
    const k = now.leaving, to = now.third ? place : { back: 0, side: 0, up: 0 };
    at.y -= now.low;
    reachOut.call(m, at, yaw + now.orbit, lookOf(now, pitch), { back: FILM.back + (to.back - FILM.back) * k, side: to.side * k, up: FILM.up + (to.up - FILM.up) * k }, dt, 9 + 30 * k);
  };
  /** From where the player looked to the level of the film, and back. */
  const lookOf = (s: Siuu, pitch: number) => pitch + (TILT - pitch) * ease(s.t, 0, 0.3) * (1 - s.leaving);
  m.seat = (at, yaw, pitch) => {
    if (!now || m.caught || at !== m.camera.position) return seat.call(m, at, yaw, pitch);
    m.camera.rotation.set(lookOf(now, pitch), yaw + now.orbit, 0, 'YXZ');
    return seat.call(m, at, yaw + now.orbit, lookOf(now, pitch));
  };
  // The key for the view counts for afterwards.
  m.turnView = () => { if (now) stop(); turnView.call(m); };
  m.hud.crosshair = (show, ...more) => cross.call(m.hud, show && !now, ...more);
  return { get now() { return now; }, /** For drawing the hit zones. */ get over() { return now && zonesAt(now.t); }, get dead() { return !m.alive && !!now; }, stop };
}
