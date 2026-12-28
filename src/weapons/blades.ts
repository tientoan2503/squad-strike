import * as THREE from 'three';
import { plate } from '../effects/geo';
import type { Gun } from './guns';

/** Falcon's throwing blades, shaped like flight feathers: one in the hand, the others hovering beside it. */
const steel = new THREE.MeshStandardMaterial({ color: 0xdbe9f4, metalness: 0.55, roughness: 0.24, emissive: 0x1c4a7a, emissiveIntensity: 0.35 });
const edge = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x6cc2ff, emissiveIntensity: 2.4 });
const wrap = new THREE.MeshStandardMaterial({ color: 0x1d2c40, roughness: 0.8 });

const VANE: [number, number][] = [[-0.013, -0.02], [-0.026, 0.04], [-0.02, 0.055], [-0.029, 0.1], [-0.021, 0.115], [-0.024, 0.155], [0, 0.265], [0.017, 0.19], [0.021, 0.09], [0.016, 0.02], [0.011, -0.02]];
const SPINE: [number, number][] = [[-0.0025, -0.02], [-0.0035, 0.12], [0, 0.235], [0.0035, 0.12], [0.0025, -0.02]];
const HANDLE: [number, number][] = [[-0.009, -0.1], [-0.007, -0.02], [0.007, -0.02], [0.009, -0.1], [0, -0.112]];

/** One blade pointing along -z. */
export function blade() {
  const g = new THREE.Group(), flat = { rx: -Math.PI / 2 };
  plate(g, steel, VANE, 0.006, flat, 0.002);
  plate(g, edge, SPINE, 0.011, flat, 0.001);
  plate(g, wrap, HANDLE, 0.015, flat, 0.003);
  return g;
}

/** Where the spare ones hover: beside the hand, fanned out like a wing. */
const FAN = [[-0.015, 0.03, -0.1, 0.3], [0.055, 0.062, -0.12, 0], [0.13, 0.058, -0.12, -0.32], [0.195, 0.018, -0.1, -0.65]];

export function blades(): Gun {
  const group = new THREE.Group(), mag = new THREE.Group(), bolt = new THREE.Group(), own = blade();
  own.rotation.set(0.35, 0.12, -0.3);
  own.position.set(0, 0.022, -0.035);
  bolt.add(own);
  for (const [x, y, z, a] of FAN) {
    const b = blade();
    b.position.set(x, y + 0.03, z - 0.04);
    b.rotation.set(0.6, a * 0.35, a);
    b.scale.setScalar(0.72);
    mag.add(b);
  }
  mag.userData.keep = bolt.userData.keep = true;
  mag.userData.home = new THREE.Vector3();
  group.add(mag, bolt);
  return { group, mag, bolt, muzzle: new THREE.Vector3(0, 0.03, -0.32), gripL: new THREE.Vector3(-0.24, -0.09, 0.03), sight: new THREE.Vector3(0, 0.1, 0) };
}
