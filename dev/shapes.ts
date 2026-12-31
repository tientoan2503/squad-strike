// Outlines shared by the character viewer and the in-match debug panel.
import * as THREE from 'three';
import { F } from '../shared/config.js';
import { bodyOf } from '../shared/hit.js';

export const COLOR: Record<string, number> = { head: 0xff4a3d, neck: 0xff8a3d, chest: 0xf0b429, belly: 0xffe08a, upper: 0x3ec1ff, fore: 0x8a9bff, thigh: 0x5fe08a, shin: 0x2fb8a0, foot: 0xb6f07a };
type Box = [string, number[], number[]];

type Rod = [string, number[], number[], number, string];

export function boxLines(list: { min: number[]; max: number[]; color: number }[], rods: { a: number[]; b: number[]; r: number; color: number }[] = []) {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color();
  for (const { min, max, color } of list) {
    c.setHex(color);
    const at = (i: number) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]];
    for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) { pos.push(...at(i), ...at(i | b)); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), along = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), N = 12;
  for (const { a, b, r, color } of rods) {
    c.setHex(color);
    A.fromArray(a); B.fromArray(b); along.copy(B).sub(A);
    if (along.lengthSq() < 1e-8) along.set(0, 1, 0);
    along.normalize();
    u.set(Math.abs(along.x) < 0.8 ? 1 : 0, 0, Math.abs(along.x) < 0.8 ? 0 : 1).cross(along).normalize();
    w.crossVectors(along, u);
    /** On the skin: k around, up from the ring at `end` toward its tip. */
    const on = (end: THREE.Vector3, k: number, up: number) => end.clone().addScaledVector(u, Math.cos(k) * Math.cos(up) * r).addScaledVector(w, Math.sin(k) * Math.cos(up) * r).addScaledVector(along, Math.sin(up) * r).toArray();
    const line = (p: number[], q: number[]) => { pos.push(...p, ...q); col.push(c.r, c.g, c.b, c.r, c.g, c.b); };
    for (let i = 0; i < N; i++) {
      const k = (i / N) * Math.PI * 2, next = ((i + 1) / N) * Math.PI * 2;
      for (const end of [A, B]) line(on(end, k, 0), on(end, next, 0));
      if (i % 3) continue;
      line(on(A, k, 0), on(B, k, 0));
      for (const [end, way] of [[A, -1], [B, 1]] as const) for (let j = 0; j < 3; j++) line(on(end, k, (way * j * Math.PI) / 6), on(end, k, (way * (j + 1) * Math.PI) / 6));
    }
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
  let shown = '';
  /** Shows the zones of an agent. */
  const pose = (agent: string, s: Parameters<typeof bodyOf>[1]) => {
    const b = bodyOf(agent, s), now = JSON.stringify(b);
    group.scale.x = s.f & F.LEFT ? -1 : 1;
    if (now === shown) return;
    shown = now;
    group.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); o.material.dispose(); } });
    group.clear();
    const head = new THREE.Mesh(new THREE.SphereGeometry(b.head.r, 12, 8), new THREE.MeshBasicMaterial({ color: COLOR.head, wireframe: true, depthTest: false, transparent: true, opacity: 0.35, fog: false, toneMapped: false }));
    head.position.fromArray(b.head.at);
    head.renderOrder = 10;
    group.add(head, boxLines((b.boxes as Box[]).map(([part, min, max]) => ({ min, max, color: COLOR[part] })), ([...b.legs, ...b.arms] as Rod[]).map(([part, a, q, r]) => ({ a, b: q, r, color: COLOR[part] }))));
  };
  return { group, pose };
}
