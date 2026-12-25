import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Small modelling kit: every character, gun and prop is assembled from these shapes in code. */
export type Mat = THREE.Material;
type At = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: [number, number, number] };

export function add(g: THREE.Object3D, geo: THREE.BufferGeometry, m: Mat, a: At = {}) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(a.x ?? 0, a.y ?? 0, a.z ?? 0);
  mesh.rotation.set(a.rx ?? 0, a.ry ?? 0, a.rz ?? 0);
  if (a.s) mesh.scale.set(...a.s);
  g.add(mesh);
  return mesh;
}

export const box = (g: THREE.Object3D, m: Mat, w: number, h: number, d: number, a: At = {}, r = Math.min(w, h, d) * 0.22) =>
  add(g, new RoundedBoxGeometry(w, h, d, 2, r), m, a);
/** Cylinder along y; pass rx: PI/2 to lay it along z. */
export const cyl = (g: THREE.Object3D, m: Mat, r0: number, r1: number, h: number, a: At = {}, seg = 14) =>
  add(g, new THREE.CylinderGeometry(r1, r0, h, seg), m, a);
export const ball = (g: THREE.Object3D, m: Mat, r: number, a: At = {}) => add(g, new THREE.SphereGeometry(r, 16, 12), m, a);
export const torus = (g: THREE.Object3D, m: Mat, r: number, t: number, a: At = {}, arc = Math.PI * 2) =>
  add(g, new THREE.TorusGeometry(r, t, 8, 22, arc), m, a);
/** A flat plate cut from an outline (x, y) and given thickness along z with bevelled edges. */
export function plate(g: THREE.Object3D, m: Mat, pts: [number, number][], depth: number, a: At = {}, bevel = 0.006) {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: Math.max(0.001, depth - bevel * 2), bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6,
  });
  geo.translate(0, 0, -depth / 2 + bevel);
  return add(g, geo, m, a);
}

/** Merges every mesh below g into one mesh per material, keeping draw calls low. Children marked `keep` stay separate. */
export function bake(g: THREE.Object3D) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const groups = new Map<Mat, THREE.BufferGeometry[]>(), gone: THREE.Object3D[] = [];
  const walk = (o: THREE.Object3D) => {
    if (o !== g && o.userData.keep) return;
    if (o instanceof THREE.Mesh) {
      const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()) as THREE.BufferGeometry;
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      const mtx = inv.clone().multiply(o.matrixWorld);
      geo.applyMatrix4(mtx);
      if (mtx.determinant() < 0) {
        // Mirrored parts need their triangles turned back outwards.
        for (const k of ['position', 'normal', 'uv']) {
          const at = geo.attributes[k] as THREE.BufferAttribute, n = at.itemSize, arr = at.array as Float32Array;
          for (let i = 0; i < at.count; i += 3) for (let j = 0; j < n; j++) {
            const x = arr[(i + 1) * n + j];
            arr[(i + 1) * n + j] = arr[(i + 2) * n + j];
            arr[(i + 2) * n + j] = x;
          }
        }
      }
      const list = groups.get(o.material as Mat) ?? [];
      list.push(geo);
      groups.set(o.material as Mat, list);
      gone.push(o);
    }
    o.children.forEach(walk);
  };
  walk(g);
  for (const o of gone) o.removeFromParent();
  for (const c of [...g.children]) if (!c.userData.keep && !hasKept(c)) c.removeFromParent();
  for (const [m, list] of groups) {
    const mesh = new THREE.Mesh(mergeGeometries(list)!, m);
    mesh.castShadow = !(m as THREE.MeshStandardMaterial).transparent;
    mesh.receiveShadow = true;
    g.add(mesh);
    list.forEach((x) => x.dispose());
  }
  return g;
}
function hasKept(o: THREE.Object3D): boolean {
  return !!o.userData.keep || o.children.some(hasKept);
}
