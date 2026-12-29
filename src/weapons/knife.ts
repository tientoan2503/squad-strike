import * as THREE from 'three';
import { plate } from '../effects/geo';

/** The combat knife for finishing someone off. The fist closes around the origin and the blade points along -z. */
const steel = new THREE.MeshStandardMaterial({ color: 0xb9c2c8, metalness: 0.75, roughness: 0.3 });
const dark = new THREE.MeshStandardMaterial({ color: 0x23282b, metalness: 0.3, roughness: 0.6 });
const wrap = new THREE.MeshStandardMaterial({ color: 0x3a342b, roughness: 0.9 });

const BLADE: [number, number][] = [[-0.013, 0], [-0.014, 0.12], [-0.006, 0.165], [0.004, 0.185], [0.013, 0.14], [0.013, 0]];
const FULLER: [number, number][] = [[-0.003, 0.01], [-0.003, 0.115], [0.003, 0.115], [0.003, 0.01]];
const GUARD: [number, number][] = [[-0.031, -0.006], [-0.034, 0.006], [0.028, 0.008], [0.028, -0.006]];
const HANDLE: [number, number][] = [[-0.013, -0.115], [-0.015, -0.06], [-0.012, 0], [0.012, 0], [0.013, -0.05], [0.015, -0.115]];
/** From the middle of the fist to the guard, and on to the tip. */
export const GUARD_AT = 0.055, TIP_AT = GUARD_AT + 0.185;

export function knife() {
  const g = new THREE.Group(), flat = { z: -GUARD_AT, rx: -Math.PI / 2 };
  plate(g, steel, BLADE, 0.006, flat, 0.002);
  plate(g, dark, FULLER, 0.0075, flat, 0.0005);
  plate(g, dark, GUARD, 0.018, flat, 0.003);
  plate(g, wrap, HANDLE, 0.02, flat, 0.004);
  return g;
}
