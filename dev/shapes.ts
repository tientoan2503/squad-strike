// Outlines shared by the character viewer and the in-match debug panel.
import * as THREE from 'three';
import { F } from '../shared/config.js';
import { bodyOf } from '../shared/hit.js';

export const COLOR: Record<string, number> = { head: 0xff4a3d, chest: 0xf0b429, belly: 0xffe08a, arm: 0x3ec1ff, leg: 0x5fe08a };
type Box = [string, number[], number[]];

export function boxLines(list: { min: number[]; max: number[]; color: number }[]) {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color();
  for (const { min, max, color } of list) {
    c.setHex(color);
    const at = (i: number) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]];
    for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) { pos.push(...at(i), ...at(i | b)); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, fog: false, toneMapped: false }));
  o.frustumCulled = false;
  o.renderOrder = 10;
  return o;
}

/** The shapes bullets are tested against, straight from shared/hit.js. Turn the group by the player's yaw. */
export function hitboxes() {
  const group = new THREE.Group();
  let shown: ReturnType<typeof bodyOf> | null = null;
  /** Shows the zones of an agent in the state given by flags `f`. */
  const pose = (agent: string, f: number) => {
    const b = bodyOf(agent, f);
    group.scale.x = f & F.LEFT ? -1 : 1;
    if (b === shown) return;
    shown = b;
    group.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); o.material.dispose(); } });
    group.clear();
    const head = new THREE.Mesh(new THREE.SphereGeometry(b.head.r, 12, 8), new THREE.MeshBasicMaterial({ color: COLOR.head, wireframe: true, depthTest: false, transparent: true, opacity: 0.35, fog: false, toneMapped: false }));
    head.position.fromArray(b.head.at);
    head.renderOrder = 10;
    group.add(head, boxLines(([...b.boxes, ...b.arms] as Box[]).map(([part, min, max]) => ({ min, max, color: COLOR[part] }))));
  };
  return { group, pose };
}
