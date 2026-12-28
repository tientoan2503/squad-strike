import * as THREE from 'three';
import { ball, box, cyl, torus } from '../effects/geo';
import type { Gun } from './guns';

/** What Volt fights with in the ultimate: a tuning fork of copper with a ball of lightning held between its prongs. */
const shell = new THREE.MeshStandardMaterial({ color: 0x2b3138, metalness: 0.5, roughness: 0.45 });
const copper = new THREE.MeshStandardMaterial({ color: 0xd07a34, metalness: 0.8, roughness: 0.3 });
const live = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff8a30, emissiveIntensity: 1.8 });
const core = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffc070, emissiveIntensity: 2.2 });

export function coil(): Gun {
  const group = new THREE.Group(), mag = new THREE.Group(), bolt = new THREE.Group(), body = new THREE.Group(), forward = { rx: Math.PI / 2 };
  box(body, shell, 0.05, 0.12, 0.06, { y: -0.03, z: 0.02, rx: 0.25 }, 0.014);
  box(body, shell, 0.075, 0.085, 0.2, { y: 0.045, z: -0.05 }, 0.02);
  box(body, live, 0.079, 0.012, 0.13, { y: 0.05, z: -0.05 }, 0.003);
  for (let i = 0; i < 4; i++) torus(body, copper, 0.042 - i * 0.002, 0.007, { y: 0.045, z: -0.17 - i * 0.022 });
  cyl(body, shell, 0.03, 0.034, 0.12, { y: 0.045, z: -0.2, ...forward });
  for (const s of [-1, 1]) {
    cyl(body, copper, 0.011, 0.011, 0.09, { x: s * 0.034, y: 0.045, z: -0.28, ry: s * -0.75, rx: Math.PI / 2 }, 8);
    cyl(body, copper, 0.006, 0.011, 0.2, { x: s * 0.062, y: 0.045, z: -0.4, ...forward }, 8);
    ball(body, live, 0.012, { x: s * 0.062, y: 0.045, z: -0.505 });
  }
  box(body, shell, 0.04, 0.07, 0.04, { y: -0.025, z: -0.17 }, 0.012);
  ball(bolt, core, 0.026, { y: 0.045, z: -0.42 });
  torus(bolt, live, 0.042, 0.004, { y: 0.045, z: -0.42, ry: 0.6 });
  torus(bolt, live, 0.036, 0.003, { y: 0.045, z: -0.42, rx: 1.2 });
  bolt.userData.keep = mag.userData.keep = true;
  mag.userData.home = new THREE.Vector3();
  group.add(body, mag, bolt);
  return { group, mag, bolt, muzzle: new THREE.Vector3(0, 0.045, -0.46), gripL: new THREE.Vector3(0, -0.02, -0.17), sight: new THREE.Vector3(0, 0.13, 0) };
}
