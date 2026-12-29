// Where the camera behind the shoulder is. Shared by the match and by /dev/, where its places are tuned.
import type { Vector3 } from 'three';
import data from '../camera.json';

/** Metres behind, beside and above the eyes. */
export interface Place { back: number; side: number; up: number }
/** hip: in play. aim: while aiming over a sight, or while a scope comes up; that is then looked through from the eyes. watch: following a team mate. */
export type Seat = keyof typeof data;
export const SEATS: Record<Seat, Place> = data;
/** How wide the player sees, and somebody dead who watches: degrees from top to bottom. */
export const FOV = 74, WATCHING = 58;

/** Moves `at` from the eyes to the camera. */
export function seat({ back, side, up }: Place, at: Vector3, yaw: number, pitch: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), h = Math.cos(pitch);
  at.x += c * side + s * h * back;
  at.y += up * Math.min(1, back) - Math.sin(pitch) * back;
  at.z += c * h * back - s * side;
  return at;
}
