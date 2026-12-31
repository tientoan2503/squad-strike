// The pilot of the robot: a cat, made by art/cat.py from "Cat with jet pack" by Muru (CC-BY-4.0). Only for /?try=robot.
import * as THREE from 'three';
import { texture, unpack, type Joints } from '../src/characters/kit';
import { lit, type Light } from '../src/characters/light';
import { skin, type Rig } from '../src/characters/rig';

type At = [number, number];
interface Shape { legs: boolean; pictures?: number; metal?: number; glow?: number; p: At; n: At; uv?: At; c?: At; b: At; w: At; i: At }
export interface Cat { bones: string[]; joints: Joints; shapes: { legs: boolean; mesh: THREE.BufferGeometry; paint: THREE.MeshStandardMaterial }[] }

export async function loadCat(): Promise<Cat> {
  const buf = await unpack('dev/cat/cat.json'), size = new DataView(buf).getUint32(0, true), at = 4 + size;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as { bones: string[]; joints: Joints; shapes: Shape[] };
  const shapes = await Promise.all(head.shapes.map(async (s) => {
    const g = new THREE.BufferGeometry(), floats = (a: At, n: number) => new THREE.BufferAttribute(new Float32Array(buf, at + a[0], a[1]), n), bytes = (a: At, n: number, unit: boolean) => new THREE.BufferAttribute(new Uint8Array(buf, at + a[0], a[1]), n, unit);
    g.setAttribute('position', floats(s.p, 3));
    // Three bytes per normal are padded to four, the alignment graphics cards want.
    const from = new Int8Array(buf, at + s.n[0], s.n[1]), nor = new Int8Array((from.length / 3) * 4);
    for (let i = 0; i < from.length; i++) nor[Math.floor(i / 3) * 4 + (i % 3)] = from[i];
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    if (s.uv) g.setAttribute('uv', floats(s.uv, 2));
    if (s.c) g.setAttribute('color', floats(s.c, 3));
    g.setAttribute('skinIndex', bytes(s.b, 4, false));
    g.setAttribute('skinWeight', bytes(s.w, 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at + s.i[0], s.i[1]), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.2, 0), 0.4);
    const { legs } = s;
    if (s.pictures === undefined) return { legs, mesh: g, paint: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: s.metal, roughness: s.metal ? 0.35 : 0.7, emissive: s.glow ? 0x35c4ee : 0, emissiveIntensity: 1.2 }) };
    const [map, normalMap, surface] = await Promise.all([texture(`dev/cat/cat${s.pictures}_c.webp`, THREE.SRGBColorSpace), texture(`dev/cat/cat${s.pictures}_n.webp`, THREE.NoColorSpace), texture(`dev/cat/cat${s.pictures}_m.webp`, THREE.NoColorSpace)]);
    return { legs, mesh: g, paint: new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: surface, metalnessMap: surface, metalness: 1, roughness: 1 }) };
  }));
  return { bones: head.bones, joints: head.joints, shapes };
}

/** legs: also what is below the belt. In the seat of the robot nobody sees it, and it would go through the hull. */
export function dressCat(cat: Cat, rig: Rig, light: Light, legs = false) {
  const all = new THREE.Group();
  for (const { mesh, paint, legs: low } of cat.shapes) { if (low && !legs) continue; const m = skin(mesh, lit(paint, light), rig); m.frustumCulled = false; all.add(m); }
  return all;
}
