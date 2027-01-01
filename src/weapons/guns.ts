import * as THREE from 'three';
import { WEAPONS } from '../core/defs';
import { file, picture } from '../core/files';
import { blades } from './blades';
import { coil } from './coil';
import { finish } from './finishes';
import { shownAs } from './reload';
import { glow, sketch } from './sketch';

/** Guns point along -z. The origin is the pistol grip, where the right hand holds. */
export interface Gun {
  group: THREE.Group;
  mag: THREE.Group;
  bolt: THREE.Group;
  muzzle: THREE.Vector3;
  gripL: THREE.Vector3;
  /** Point the eye lines up with when aiming. */
  sight: THREE.Vector3;
}

// ---------------------------------------------------------------- weapon files (made by art/guns.py)

type V3 = [number, number, number];
interface Piece { g: 'body' | 'mag' | 'bolt'; lod: 0 | 1; kind: 'tex' | 'glow' | 'glass'; c: number; n: number; min: V3; size: V3; p: [number, number]; nor: [number, number]; uv?: [number, number]; i: [number, number] }
interface Head { id: string; places: Record<'muzzle' | 'gripL' | 'sight' | 'home', V3>; parts: Piece[] }
interface Kit { head: Head; geo: THREE.BufferGeometry[]; skin: THREE.MeshStandardMaterial }

const kits = new Map<string, Kit>();
/** Weapons made of shapes drawn here, without a file. */
const DRAWN: Record<string, () => Gun> = { blade: blades, beam: coil };
/** Beyond this many metres the simple meshes are drawn. */
const FAR = 7;

/** Fetches every weapon. Await it before the first soldier or first-person view is made; a weapon that fails to load is drawn in its plain form. */
export async function loadGuns(onProgress?: (k: number) => void) {
  const ids = Object.keys(WEAPONS).filter((id) => !DRAWN[id]);
  let n = 0;
  await Promise.all(ids.map(async (id) => {
    if (!kits.has(id)) await fetchKit(id).then((k) => kits.set(id, k), (e) => console.warn(String(e)));
    onProgress?.(++n / ids.length);
  }));
  // While developing, ?gun=ar2 shows a weapon on trial in place of the one it is meant for. Nobody else sees it.
  if (import.meta.env.DEV) {
    const id = new URLSearchParams(location.search).get('gun') ?? '', { TRIALS, NUMBERS } = await import('../../dev/trialguns.js');
    if (Object.hasOwn(TRIALS, id)) { await loadTrial(id); shownAs.set(TRIALS[id], id); Object.assign(WEAPONS[TRIALS[id]], NUMBERS[id]); }
  }
}

/** Fetches a weapon on trial (dev/trialguns.js; made by art/guns_new.py, art/ar3.py and art/smg2.py) under its own name. */
export async function loadTrial(id: string) { kits.set(id, await fetchKit(id, 'dev/guns_new')); }


async function texture(path: string, space: string) {
  const t = new THREE.Texture(await picture(path) as unknown as HTMLImageElement);
  t.flipY = false; // the picture arrives already flipped
  t.colorSpace = space;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
async function fetchKit(id: string, folder = 'guns'): Promise<Kit> {
  const [text, map, normalMap, surface] = await Promise.all([
    file(`${folder}/${id}.json`).then((r) => r.json() as Promise<string[]>), texture(`${folder}/${id}_c.webp`, THREE.SRGBColorSpace),
    texture(`${folder}/${id}_n.webp`, THREE.NoColorSpace), texture(`${folder}/${id}_m.webp`, THREE.NoColorSpace)]);
  const s = atob(text.join('')), zip = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) zip[i] = s.charCodeAt(i);
  const buf = await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as Head;
  const skin = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1, userData: { patch: finish(id) } });
  return { head, geo: head.parts.map((p) => geometry(buf, 4 + size, p)), skin };
}
function geometry(buf: ArrayBuffer, at: number, h: Piece) {
  const g = new THREE.BufferGeometry(), q = new Uint16Array(buf, at + h.p[0], h.p[1]), p = new Float32Array(h.n * 3);
  for (let i = 0; i < p.length; i++) p[i] = h.min[i % 3] + (q[i] / 65535) * h.size[i % 3];
  // Three bytes per normal are padded to four, the alignment graphics cards want.
  const s = new Int8Array(buf, at + h.nor[0], h.nor[1]), nor = new Int8Array(h.n * 4);
  for (let i = 0; i < h.n; i++) for (let k = 0; k < 3; k++) nor[i * 4 + k] = s[i * 3 + k];
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  if (h.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, at + h.uv[0], h.uv[1]), 2, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at + h.i[0], h.i[1]), 1));
  return g;
}

const panes = new Map<number, THREE.MeshStandardMaterial>();
/** Tinted glass of a sight, or a light: neither needs a texture. */
function pane(kind: string, c: number) {
  let m = panes.get(c);
  if (!m) panes.set(c, (m = kind === 'glow' ? glow(c, 1.6) : new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0.2, depthWrite: false })));
  return m;
}
function assemble({ head, geo, skin }: Kit): Gun {
  const group = new THREE.Group(), mag = new THREE.Group(), bolt = new THREE.Group(), at = head.places;
  group.add(mag, bolt);
  for (const [name, into] of [['mag', mag], ['bolt', bolt], ['body', group]] as const) {
    const lod = new THREE.LOD(), near = new THREE.Group(), far = new THREE.Group();
    // Shadows are drawn on layer 2 and should use the same choice of mesh.
    lod.layers.enable(2);
    head.parts.forEach((p, i) => {
      if (p.g !== name) return;
      const m = new THREE.Mesh(geo[i], p.kind === 'tex' ? skin : pane(p.kind, p.c));
      m.castShadow = p.kind === 'tex';
      m.receiveShadow = true;
      (p.lod ? far : near).add(m);
    });
    if (!near.children.length) continue;
    lod.addLevel(near, 0);
    lod.addLevel(far, FAR, 0.08);
    into.add(lod);
  }
  mag.userData.keep = bolt.userData.keep = true;
  mag.position.set(...at.home);
  mag.userData.home = mag.position.clone();
  return { group, mag, bolt, muzzle: vec(...at.muzzle), gripL: vec(...at.gripL), sight: vec(...at.sight) };
}

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The master copy of a weapon. Copies share its geometry and textures. */
export function buildGun(id: string): Gun {
  const kit = kits.get(shownAs.get(id) ?? id);
  if (DRAWN[id]) return DRAWN[id]();
  return kit ? assemble(kit) : sketch(id);
}

const masters = new Map<string, Gun>();
/** A copy of a gun that shares geometry with every other copy. */
export function makeGun(id: string): Gun {
  let g = masters.get(id);
  if (!g) masters.set(id, (g = buildGun(id)));
  const group = g.group.clone();
  const at = (o: THREE.Object3D) => group.children[g!.group.children.indexOf(o)] as THREE.Group;
  return { ...g, group, mag: at(g.mag), bolt: at(g.bolt) };
}
