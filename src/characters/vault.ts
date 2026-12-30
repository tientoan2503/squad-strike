// Going over something low: a stride across what is knee-high, and over what is higher one hand on it, the legs passing beside the hand.
// Everything is a function of how far along the way is (shared/mantle.js), so hand and feet meet the thing where it really is.
// The numbers are in pose.json: one set for low things and one for high ones, from outside and through the eyes. In between, the two are mixed.
import * as THREE from 'three';
import type { findMantle } from '../../shared/mantle.js';
import { PLAYER } from '../core/defs';
import type { Stances } from './soldier';

export type Way = NonNullable<ReturnType<typeof findMantle>>;
export type Over = Stances['vaultHigh'];
export type OverView = Stances['fpVaultHigh'];
const ease = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
/** Seconds it takes to get out of the pose behind the thing, while falling. */
const AFTER = 0.26;
/** Metres: up to the first only the numbers for low things count, from the second only those for high ones. */
export const LOW = 0.55, HIGH = 0.8;

/** 0 for a low thing, 1 for a high one. */
export const highness = (rise: number) => ease(rise, LOW, HIGH);
export const riseOf = (w: Way) => highness(w.top - w.y);
export function blend<T extends Record<string, number>>(a: T, b: T, k: number) {
  const out = {} as Record<string, number>;
  for (const n in a) out[n] = mix(a[n], b[n], k);
  return out as T;
}
export const overOf = (p: Stances, w: Way): Over => blend(p.vaultLow, p.vaultHigh, riseOf(w));
export const overViewOf = (p: Stances, w: Way): OverView => blend(p.fpVaultLow, p.fpVaultHigh, riseOf(w));
/** The way at the pace of an agent. */
export const paced = (p: Stances, w: Way): Way => ({ ...w, time: w.time * overOf(p, w).overTime });

/** 1 while in the pose, with a short way in and out. */
export const share = (w: Way, t: number) => ease(t / w.time, 0, 0.16) * (1 - ease(t, w.time * 0.93, w.time + AFTER));
/** How far the free hand is on the thing. It is either put there or stays on the gun, never half of each. */
export const planted = (o: Over, w: Way, t: number) => (o.overHand < 0.7 ? 0 : ease(t / w.time, 0.02, 0.3) * (1 - ease(t / w.time, 0.64, 1.04)));
/** How far the gun points where the numbers say. With one hand on the thing it only turns away once that hand has let go of it, and is back before the hand is. */
export const outward = (o: Over, w: Way, t: number) => (o.overHand < 0.7 ? share(w, t) : ease(t / w.time, 0.25, 0.41) * (1 - ease(t / w.time, 0.54, 0.71)));
/** Metres from the start of the way to the front edge. */
const front = (w: Way) => w.edge + PLAYER.r * (Math.abs(w.dx) + Math.abs(w.dz));
/** Metres from the start of the way to the palm: just behind the front edge, and further in on a thick thing. */
const inward = (o: Over, w: Way) => front(w) + o.overPalmIn + Math.max(0, w.far - w.edge - 0.9) * 0.4;
export const finished = (w: Way, t: number) => t > w.time + AFTER;
/** Where the palm lies. side: 1 for the left hand, -1 for the right one. */
export function palm(o: Over, w: Way, side: number, out: THREE.Vector3) {
  const d = inward(o, w), s = o.overPalmSide * side;
  return out.set(w.x + w.dx * d + w.dz * s, w.top - 0.02, w.z + w.dz * d - w.dx * s);
}

/** A number at the moments given, with smooth steps between them. */
function at(track: number[][], k: number, n = 1) {
  let i = 0;
  while (i < track.length - 1 && track[i + 1][0] <= k) i++;
  const a = track[i], b = track[i + 1];
  return b ? a[n] + (b[n] - a[n]) * ease(k, a[0], b[0]) : a[n];
}
/** How the body gets from running to the middle of the way over and out again, as a share of the number for the middle. */
const HIPS = [[0, 0], [0.22, 0.27], [0.52, 1], [0.8, 0.98], [1, 0.72]];
const LEAN = [[0, 0], [0.22, 0.38], [0.47, 1], [0.8, 0.655], [1, 0.22]];
const ROLL = [[0.08, 0], [0.45, 1], [0.78, 0.86], [1, 0]];
/** Height of the hips above the feet, and how far one leans, when setting off. */
const TALL = 0.93, BENT = 0.3;
/** Feet, from below the hips: to the outside, away from the hand; up; ahead. The middle one of each is what the numbers replace. */
const LEAD = [[0, 0.1, -0.8, 0.1], [0.16, 0.1, -0.62, 0.02], [0.36, 0.2, -0.36, 0.34], [0.58, 0.34, -0.24, 0.5], [0.8, 0.24, -0.32, 0.56], [1, 0.12, -0.62, 0.42]];
const TRAIL = [[0.3, 0, -0.78, -0.3], [0.46, 0.14, -0.42, -0.42], [0.62, 0.26, -0.24, -0.16], [0.82, 0.18, -0.3, 0.16], [1, -0.04, -0.56, 0.04]];

/** Changes the numbers of a stance. waist: height of the hips when standing. */
export function vaultStance(st: Stances['idle'], o: Over, w: Way, t: number, waist: number) {
  const k = t / w.time, m = share(w, t), to = (n: keyof Stances['idle'], v: number) => { st[n] += (v - st[n]) * m; };
  to('dip', waist - mix(TALL, o.overHips, at(HIPS, k))); to('lean', mix(BENT, o.overLean, at(LEAN, k))); to('twist', o.overTwist); to('hipBack', 0);
  to('gunSide', o.overGunSide); to('gunDrop', o.overGunDrop); to('gunOut', o.overGunOut);
  const away = outward(o, w, t);
  st.gunPitch = mix(st.gunPitch, o.overGunPitch, away); st.gunTurn = mix(st.gunTurn, o.overGunTurn, away); st.gunRoll = mix(st.gunRoll, o.overGunRoll, away);
}
/** How far the body tips over toward the hand, in radians. */
export const vaultRoll = (o: Over, w: Way, t: number) => o.overTip * at(ROLL, t / w.time) * share(w, t);
/**
 * Where the ankle goes, in the frame of the body, and how far the toes point down.
 * lead: the leg away from the hand. f: the way they go, start: where they pushed off, both in that frame too. side: 1 if the left hand is on it.
 */
export function vaultFoot(o: Over, w: Way, t: number, lead: boolean, side: number, f: THREE.Vector3, start: THREE.Vector3, hips: THREE.Vector3, sole: number, out: THREE.Vector3) {
  const k = t / w.time, track = lead ? LEAD : TRAIL, mid = track[lead ? 3 : 2];
  // The numbers move the middle of the track; its ends stay with the running legs.
  const near = ease(k, 0.16, mid[0]) * (1 - ease(k, mid[0], 1)), [a, b, c] = lead ? [o.overLeadOut, o.overLeadUp, o.overLeadFront] : [o.overTrailOut, o.overTrailUp, o.overTrailFront];
  const x = -side * (at(track, k, 1) + (a - mid[1]) * near), y = at(track, k, 2) + (b - mid[2]) * near, z = at(track, k, 3) + (c - mid[3]) * near;
  out.set(hips.x + f.x * z + f.z * x, hips.y + y, hips.z + f.z * z - f.x * x);
  // Not into the thing on the way across.
  if (k > 0.42 && k < 0.9) out.y = Math.max(out.y, sole + 0.09);
  const push = lead ? 1 - ease(k, 0.03, 0.16) : 1 - ease(k, 0.2, 0.36);
  if (push > 0) out.lerp(start.clone().add(new THREE.Vector3(f.z * side * (lead ? -0.1 : 0.1), sole, -f.x * side * (lead ? -0.1 : 0.1))), push);
  return lead ? 0.5 * ease(k, 0.1, 0.3) * (1 - ease(k, 0.75, 1) * 0.7) : 0.9 * ease(k, 0.05, 0.3) * (1 - ease(k, 0.7, 1) * 0.6);
}

/* ---------- Through the eyes ---------- */

/** Height of the eyes above the feet after dt more seconds on the way. */
export const eyeOver = (v: OverView, w: Way, t: number, eye: number, dt: number) => eye + ((t < w.time * 0.75 ? v.overEye : PLAYER.eyeCrouch) - eye) * (1 - Math.exp(-11 * dt));
/** How far the head nods and tips toward the hand. */
export function headOver(v: OverView, w: Way, t: number) {
  const k = Math.sin(Math.PI * Math.min(1, t / w.time));
  return { nod: -v.overNod * k, tip: v.overHeadTip * k };
}
/** How far the hand of the first-person arms holds on to the edge: it is there before the body rises and pushes off once the body has passed it. */
const held = (o: Over, v: OverView, w: Way, t: number) => (o.overHand < 0.7 ? 0 : ease(t / w.time, 0, 0.23) * (1 - ease(t / w.time, v.overGripUntil, v.overGripUntil + 0.28)));
/**
 * The hand on the thing for the first-person arms, whose camera (fov) sees less far to the side than the one of the world (cam). side: as in palm.
 * It keeps its place on the edge while the player goes past, even out of the picture.
 */
export function grasp(o: Over, v: OverView, w: Way, t: number, side: number, cam: THREE.PerspectiveCamera, fov: number) {
  const to = Math.tan((fov * Math.PI) / 360) / Math.tan((cam.fov * Math.PI) / 360);
  cam.updateMatrixWorld();
  const d = front(w) + v.overGripIn, s = v.overGripSide * side;
  const at = cam.worldToLocal(new THREE.Vector3(w.x + w.dx * d + w.dz * s, w.top - 0.02, w.z + w.dz * d - w.dx * s)), turn = cam.quaternion.clone().invert();
  at.x *= to;
  at.y *= to;
  // Out of the picture below by then: an arm reaching behind the eyes would flip over on its way back to the gun.
  at.z = Math.min(at.z, -0.35);
  return { k: held(o, v, w, t), busy: share(w, t), out: outward(o, w, t), level: -headOver(v, w, t).nod * to, high: riseOf(w), at, ahead: new THREE.Vector3(w.dx, 0, w.dz).applyQuaternion(turn), up: new THREE.Vector3(0, 1, 0).applyQuaternion(turn) };
}
