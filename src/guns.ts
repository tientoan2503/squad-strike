import * as THREE from 'three';
import { WEAPONS } from './defs';
import { file, picture } from './files';
import { add, bake, ball, box, cyl, plate, torus } from './geo';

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
/** Beyond this many metres the simple meshes are drawn. */
const FAR = 7;

/** Fetches every weapon. Await it before the first soldier or first-person view is made; a weapon that fails to load is drawn in its plain form. */
export async function loadGuns(onProgress?: (k: number) => void) {
  const ids = Object.keys(WEAPONS);
  let n = 0;
  await Promise.all(ids.map(async (id) => {
    if (!kits.has(id)) await fetchKit(id).then((k) => kits.set(id, k), (e) => console.warn(String(e)));
    onProgress?.(++n / ids.length);
  }));
}

async function texture(path: string, space: string) {
  const t = new THREE.Texture(await picture(path) as unknown as HTMLImageElement);
  t.flipY = false; // the picture arrives already flipped
  t.colorSpace = space;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
async function fetchKit(id: string): Promise<Kit> {
  const [text, map, normalMap, surface] = await Promise.all([
    file(`guns/${id}.json`).then((r) => r.json() as Promise<string[]>), texture(`guns/${id}_c.webp`, THREE.SRGBColorSpace),
    texture(`guns/${id}_n.webp`, THREE.NoColorSpace), texture(`guns/${id}_m.webp`, THREE.NoColorSpace)]);
  const s = atob(text.join('')), zip = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) zip[i] = s.charCodeAt(i);
  const buf = await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as Head;
  const skin = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1 });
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

// ---------------------------------------------------------------- plain forms, drawn when a file is missing

const worn = { userData: { worn: true } };
const steel = new THREE.MeshStandardMaterial({ ...worn, color: 0x3a3e44, metalness: 0.85, roughness: 0.38 });
const black = new THREE.MeshStandardMaterial({ ...worn, color: 0x1d1f22, metalness: 0.35, roughness: 0.55 });
const rubber = new THREE.MeshStandardMaterial({ ...worn, color: 0x141516, roughness: 0.88 });
const brass = new THREE.MeshStandardMaterial({ ...worn, color: 0xb98a3a, metalness: 0.9, roughness: 0.3 });
const paint = (c: number) => new THREE.MeshStandardMaterial({ ...worn, color: c, metalness: 0.25, roughness: 0.55 });
const glow = (c: number, k = 2.2) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: c, emissiveIntensity: k });
const lens = new THREE.MeshStandardMaterial({ color: 0x0c1830, metalness: 1, roughness: 0.08 });
const H = Math.PI / 2;

function rail(g: THREE.Object3D, y: number, z0: number, z1: number) {
  box(g, black, 0.024, 0.01, z1 - z0, { y, z: (z0 + z1) / 2 }, 0.002);
  for (let z = z0 + 0.012; z < z1; z += 0.022) box(g, black, 0.03, 0.008, 0.011, { y: y + 0.007, z }, 0.002);
}
function grip(g: THREE.Object3D) {
  box(g, rubber, 0.034, 0.12, 0.05, { y: -0.035, z: 0.012, rx: 0.32 }, 0.012);
  torus(g, black, 0.028, 0.005, { y: 0.012, z: -0.048, ry: H });
}
function barrel(g: THREE.Object3D, y: number, z0: number, len: number, r = 0.011) {
  cyl(g, steel, r, r, len, { y, z: z0 - len / 2, rx: H });
}
/** Tube with slots cut visually by dark rings. */
function brake(g: THREE.Object3D, y: number, z: number, r = 0.019, len = 0.075) {
  cyl(g, black, r, r, len, { y, z: z - len / 2, rx: H });
  for (let i = 0; i < 3; i++) box(g, steel, r * 2.12, r * 0.5, 0.008, { y, z: z - len * (0.3 + i * 0.22) }, 0.001);
}
function redDot(g: THREE.Object3D, y: number, z: number, c = 0xff3020) {
  box(g, black, 0.036, 0.018, 0.07, { y: y + 0.008, z }, 0.004);
  for (const s of [-1, 1]) box(g, black, 0.005, 0.054, 0.042, { x: s * 0.029, y: y + 0.041, z }, 0.002);
  box(g, black, 0.063, 0.006, 0.042, { y: y + 0.069, z }, 0.002);
  ball(g, glow(c, 5), 0.0012, { y: y + 0.044, z: z - 0.01 });
  return new THREE.Vector3(0, y + 0.044, z);
}
function scope(g: THREE.Object3D, y: number, z: number, len: number, r: number) {
  const c = y + r + 0.022;
  cyl(g, black, r * 0.72, r * 0.72, len, { y: c, z, rx: H }, 20);
  cyl(g, black, r * 0.75, r * 1.12, len * 0.3, { y: c, z: z - len * 0.42, rx: -H }, 20);
  cyl(g, black, r * 0.75, r, len * 0.2, { y: c, z: z + len * 0.42, rx: H }, 20);
  add(g, new THREE.CircleGeometry(r * 0.98, 20), lens, { y: c, z: z - len * 0.572, ry: Math.PI });
  add(g, new THREE.CircleGeometry(r * 0.86, 20), lens, { y: c, z: z + len * 0.522 });
  cyl(g, black, r * 0.42, r * 0.42, 0.03, { y: c + r * 0.8, z });
  cyl(g, black, r * 0.42, r * 0.42, 0.03, { x: r * 0.8, y: c, z, rz: H });
  for (const s of [-1, 1]) box(g, steel, 0.03, 0.03, 0.022, { y: y + 0.012, z: z + s * len * 0.22 }, 0.004);
  return new THREE.Vector3(0, c, z + len * 0.52);
}
function curvedMag(m: THREE.Object3D, mat: THREE.Material, w: number, d: number, n: number, bend: number) {
  let y = 0, z = 0, a = 0;
  for (let i = 0; i < n; i++) {
    box(m, mat, w, 0.036, d, { y, z, rx: a }, 0.004);
    a += bend;
    y -= 0.031 * Math.cos(a);
    z -= 0.031 * Math.sin(a);
  }
  box(m, rubber, w * 1.15, 0.014, d * 1.1, { y: y + 0.01, z, rx: a }, 0.004);
}
function stockTele(g: THREE.Object3D, mat: THREE.Material, y: number, z: number) {
  cyl(g, black, 0.015, 0.015, 0.16, { y, z: z + 0.08, rx: H });
  plate(g, mat, [[0, 0.03], [0.15, 0.03], [0.16, -0.09], [0.125, -0.095], [0.02, -0.03]], 0.034, { y, z: z + 0.05, ry: -H });
  box(g, rubber, 0.036, 0.13, 0.016, { y: y - 0.03, z: z + 0.218 }, 0.006);
}

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The master copy of a weapon. Copies share its geometry and textures. */
export function buildGun(id: string): Gun {
  const kit = kits.get(id);
  return kit ? assemble(kit) : sketch(id);
}
function sketch(id: string): Gun {
  const g = new THREE.Group(), mag = new THREE.Group(), bolt = new THREE.Group();
  mag.userData.keep = bolt.userData.keep = true;
  g.add(mag, bolt);
  let muzzle = vec(0, 0.06, -0.6), gripL = vec(0, 0.01, -0.32), sight = vec(0, 0.13, 0);

  switch (id) {
    case 'ar': {
      const body = paint(0x5b5f4a);
      box(g, black, 0.046, 0.05, 0.22, { y: 0.045, z: -0.04 });
      plate(g, body, [[-0.09, 0.02], [0.16, 0.02], [0.18, 0.05], [0.16, 0.095], [-0.09, 0.095]], 0.05, { z: 0.01, ry: H });
      box(g, body, 0.05, 0.056, 0.25, { y: 0.062, z: -0.285 });
      for (let i = 0; i < 4; i++) box(g, rubber, 0.053, 0.014, 0.034, { y: 0.06, z: -0.2 - i * 0.054 }, 0.004);
      rail(g, 0.098, -0.4, 0.07);
      barrel(g, 0.062, -0.4, 0.15);
      brake(g, 0.062, -0.53);
      grip(g);
      stockTele(g, body, 0.055, 0.08);
      curvedMag(mag, black, 0.028, 0.062, 6, 0.09);
      mag.position.set(0, 0.0, -0.1);
      box(bolt, steel, 0.012, 0.014, 0.034, { x: 0.031, y: 0.075, z: -0.02 }, 0.003);
      box(g, black, 0.026, 0.055, 0.03, { y: 0.012, z: -0.31, rx: -0.25 }, 0.008);
      sight = redDot(g, 0.106, -0.05);
      muzzle = vec(0, 0.062, -0.61);
      gripL = vec(0, 0.015, -0.3);
      break;
    }
    case 'smg': {
      const body = paint(0xd9a72a);
      box(g, black, 0.044, 0.07, 0.3, { y: 0.055, z: -0.06 });
      plate(g, body, [[-0.1, 0.035], [0.06, 0.03], [0.09, 0.09], [-0.1, 0.095]], 0.05, { z: -0.02, ry: H });
      cyl(g, black, 0.026, 0.026, 0.17, { y: 0.06, z: -0.28, rx: H });
      for (let i = 0; i < 5; i++) torus(g, steel, 0.026, 0.0035, { y: 0.06, z: -0.22 - i * 0.03 });
      rail(g, 0.095, -0.2, 0.08);
      grip(g);
      box(g, steel, 0.01, 0.014, 0.2, { x: 0.02, y: 0.075, z: 0.18 }, 0.003);
      box(g, steel, 0.01, 0.014, 0.2, { x: -0.02, y: 0.075, z: 0.18 }, 0.003);
      box(g, rubber, 0.05, 0.1, 0.014, { y: 0.04, z: 0.28 }, 0.005);
      curvedMag(mag, black, 0.024, 0.036, 6, 0.03);
      mag.position.set(0, 0.0, -0.13);
      box(bolt, steel, 0.02, 0.012, 0.012, { x: -0.03, y: 0.08, z: -0.14 }, 0.003);
      box(g, rubber, 0.026, 0.09, 0.032, { y: 0.0, z: -0.24 }, 0.01);
      sight = redDot(g, 0.103, -0.02, 0x40ff70);
      muzzle = vec(0, 0.06, -0.38);
      gripL = vec(0, -0.0, -0.235);
      break;
    }
    case 'pdw': {
      const body = paint(0x4a525c), hot = glow(0xffb62e, 1.8);
      plate(g, body, [[-0.2, 0.01], [-0.2, 0.1], [0.24, 0.1], [0.27, 0.075], [0.22, 0.02], [0.1, 0.012], [0.05, 0.03], [-0.04, 0.03], [-0.1, -0.05], [-0.18, -0.07]], 0.054, { ry: H });
      box(g, hot, 0.058, 0.006, 0.15, { y: 0.05, z: -0.13 }, 0.002);
      box(mag, new THREE.MeshStandardMaterial({ color: 0x9a7b35, transparent: true, opacity: 0.6, roughness: 0.2 }), 0.046, 0.022, 0.26, { z: -0.05 }, 0.006);
      mag.position.set(0, 0.114, 0);
      barrel(g, 0.06, -0.24, 0.06, 0.014);
      brake(g, 0.06, -0.29, 0.02, 0.05);
      grip(g);
      box(g, rubber, 0.045, 0.12, 0.014, { y: 0.02, z: 0.2 }, 0.005);
      box(bolt, steel, 0.02, 0.012, 0.03, { x: 0.034, y: 0.085, z: -0.1 }, 0.003);
      sight = redDot(g, 0.128, -0.08, 0xffb62e);
      muzzle = vec(0, 0.06, -0.34);
      gripL = vec(0, 0.0, -0.17);
      break;
    }
    case 'lmg': {
      const body = paint(0x4c4a42);
      box(g, black, 0.062, 0.085, 0.36, { y: 0.055, z: -0.07 });
      box(g, body, 0.068, 0.034, 0.24, { y: 0.105, z: -0.05 });
      box(g, body, 0.064, 0.06, 0.2, { y: 0.045, z: -0.35 });
      for (let i = 0; i < 5; i++) box(g, rubber, 0.067, 0.03, 0.012, { y: 0.05, z: -0.28 - i * 0.034 }, 0.002);
      cyl(g, steel, 0.02, 0.02, 0.3, { y: 0.07, z: -0.55, rx: H });
      for (let i = 0; i < 9; i++) torus(g, steel, 0.021, 0.004, { y: 0.07, z: -0.44 - i * 0.026 });
      brake(g, 0.07, -0.69, 0.026, 0.09);
      cyl(g, steel, 0.009, 0.009, 0.2, { y: 0.025, z: -0.5, rx: H });
      for (const s of [-1, 1]) cyl(g, black, 0.007, 0.007, 0.24, { x: s * 0.03, y: 0.012, z: -0.5, rx: H });
      box(g, black, 0.012, 0.045, 0.012, { x: 0.02, y: 0.16, z: -0.18 }, 0.003);
      box(g, black, 0.02, 0.014, 0.13, { y: 0.185, z: -0.14 }, 0.005);
      grip(g);
      stockTele(g, body, 0.06, 0.1);
      box(mag, body, 0.1, 0.12, 0.13, { y: -0.055, x: 0.012 }, 0.012);
      box(mag, black, 0.104, 0.02, 0.134, { y: -0.03, x: 0.012 }, 0.004);
      for (let i = 0; i < 6; i++) cyl(mag, brass, 0.0055, 0.0055, 0.056, { x: 0.052 - i * 0.004, y: 0.018 + i * 0.013, z: 0, rx: H, rz: 0 }, 8);
      mag.position.set(0, -0.01, -0.12);
      box(bolt, steel, 0.03, 0.014, 0.02, { x: 0.045, y: 0.05, z: 0.02 }, 0.004);
      rail(g, 0.124, -0.14, 0.07);
      sight = redDot(g, 0.132, -0.02);
      muzzle = vec(0, 0.07, -0.79);
      gripL = vec(0, -0.0, -0.34);
      break;
    }
    case 'shotgun': {
      const body = paint(0x46365f), hot = glow(0x9a62ff, 2);
      box(g, black, 0.048, 0.07, 0.24, { y: 0.05, z: -0.05 });
      plate(g, body, [[-0.1, 0.03], [0.1, 0.02], [0.13, 0.09], [-0.1, 0.095]], 0.054, { z: 0.0, ry: H });
      cyl(g, steel, 0.017, 0.017, 0.42, { y: 0.072, z: -0.37, rx: H });
      cyl(g, black, 0.015, 0.015, 0.36, { y: 0.034, z: -0.34, rx: H });
      box(g, black, 0.05, 0.02, 0.026, { y: 0.052, z: -0.5 }, 0.004);
      box(bolt, rubber, 0.054, 0.046, 0.14, { y: 0.035, z: -0.3 }, 0.014);
      for (let i = 0; i < 4; i++) box(bolt, body, 0.057, 0.034, 0.012, { y: 0.034, z: -0.25 - i * 0.032 }, 0.003);
      box(g, hot, 0.056, 0.006, 0.11, { y: 0.065, z: -0.02 }, 0.002);
      brake(g, 0.072, -0.56, 0.026, 0.06);
      grip(g);
      plate(g, body, [[0, 0.03], [0.17, 0.0], [0.17, -0.11], [0.12, -0.11], [0, -0.03]], 0.036, { y: 0.055, z: 0.06, ry: -H });
      box(g, rubber, 0.038, 0.125, 0.016, { y: 0.0, z: 0.238 }, 0.006);
      for (let i = 0; i < 5; i++) cyl(g, paint(0xa32c22), 0.0095, 0.0095, 0.055, { x: -0.034, y: 0.055, z: -0.13 + i * 0.024 }, 10);
      cyl(mag, paint(0xa32c22), 0.0095, 0.0095, 0.055, { rx: H }, 10);
      mag.position.set(0, 0.012, -0.06);
      rail(g, 0.094, -0.14, 0.05);
      sight = redDot(g, 0.102, -0.04, 0x9a62ff);
      muzzle = vec(0, 0.072, -0.63);
      gripL = vec(0, 0.012, -0.3);
      break;
    }
    case 'br': {
      const body = paint(0x7d2f1d);
      box(g, black, 0.052, 0.06, 0.26, { y: 0.045, z: -0.05 });
      plate(g, body, [[-0.13, 0.03], [0.17, 0.02], [0.2, 0.06], [0.16, 0.102], [-0.13, 0.102]], 0.058, { z: 0.0, ry: H });
      box(g, body, 0.058, 0.07, 0.27, { y: 0.06, z: -0.32 });
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) box(g, black, 0.004, 0.06, 0.016, { x: s * 0.0295, y: 0.06, z: -0.23 - i * 0.046, rx: 0.5 }, 0.001);
      rail(g, 0.104, -0.44, 0.08);
      barrel(g, 0.064, -0.45, 0.16, 0.014);
      brake(g, 0.064, -0.58, 0.026, 0.1);
      grip(g);
      stockTele(g, body, 0.058, 0.09);
      curvedMag(mag, steel, 0.034, 0.08, 5, 0.05);
      mag.position.set(0, 0.0, -0.11);
      box(bolt, steel, 0.02, 0.016, 0.03, { x: 0.036, y: 0.08, z: -0.03 }, 0.004);
      box(g, rubber, 0.03, 0.05, 0.1, { y: 0.012, z: -0.36 }, 0.01);
      sight = redDot(g, 0.112, -0.05);
      muzzle = vec(0, 0.064, -0.68);
      gripL = vec(0, 0.01, -0.33);
      break;
    }
    case 'dmr': {
      const body = paint(0xc9d2da), blue = paint(0x2e6fb8);
      box(g, black, 0.044, 0.052, 0.24, { y: 0.045, z: -0.05 });
      plate(g, body, [[-0.12, 0.028], [0.15, 0.018], [0.18, 0.05], [0.15, 0.096], [-0.12, 0.096]], 0.05, { ry: H });
      box(g, body, 0.046, 0.052, 0.34, { y: 0.06, z: -0.35 });
      box(g, blue, 0.05, 0.012, 0.3, { y: 0.06, z: -0.35 }, 0.003);
      rail(g, 0.098, -0.5, 0.07);
      barrel(g, 0.062, -0.5, 0.26, 0.012);
      brake(g, 0.062, -0.75, 0.018, 0.08);
      grip(g);
      plate(g, body, [[0, 0.035], [0.2, 0.035], [0.21, -0.09], [0.16, -0.09], [0.12, -0.02], [0.02, -0.02]], 0.036, { y: 0.055, z: 0.07, ry: -H });
      box(g, rubber, 0.038, 0.13, 0.016, { y: 0.03, z: 0.285 }, 0.006);
      curvedMag(mag, black, 0.028, 0.07, 4, 0.03);
      mag.position.set(0, 0.0, -0.1);
      box(bolt, steel, 0.018, 0.014, 0.03, { x: 0.032, y: 0.075, z: -0.02 }, 0.003);
      sight = scope(g, 0.104, -0.06, 0.2, 0.024);
      muzzle = vec(0, 0.062, -0.83);
      gripL = vec(0, 0.02, -0.34);
      break;
    }
    case 'sniper': {
      const body = paint(0x5a6b52), dark = paint(0x353b32);
      box(g, steel, 0.046, 0.046, 0.3, { y: 0.068, z: -0.07 });
      plate(g, body, [[-0.3, 0.02], [-0.06, 0.0], [0.02, 0.02], [0.3, 0.03], [0.3, 0.062], [-0.3, 0.062]], 0.058, { ry: H });
      plate(g, body, [[0, 0.0], [0.24, 0.02], [0.24, -0.11], [0.2, -0.115], [0.1, -0.05], [0, -0.045]], 0.044, { y: 0.045, z: 0.04, ry: -H });
      box(g, dark, 0.036, 0.03, 0.13, { y: 0.083, z: 0.18 }, 0.012);
      box(g, rubber, 0.046, 0.14, 0.02, { y: 0.0, z: 0.29 }, 0.007);
      barrel(g, 0.07, -0.2, 0.62, 0.0135);
      for (let i = 0; i < 3; i++) torus(g, dark, 0.018, 0.005, { y: 0.07, z: -0.4 - i * 0.1 });
      box(g, black, 0.056, 0.036, 0.1, { y: 0.07, z: -0.86 }, 0.008);
      box(g, steel, 0.06, 0.018, 0.018, { y: 0.07, z: -0.84 }, 0.002);
      box(g, steel, 0.06, 0.018, 0.018, { y: 0.07, z: -0.88 }, 0.002);
      for (const s of [-1, 1]) cyl(g, black, 0.007, 0.007, 0.22, { x: s * 0.022, y: 0.02, z: -0.4, rx: H });
      grip(g);
      box(mag, black, 0.036, 0.07, 0.1, { y: -0.02 }, 0.005);
      mag.position.set(0, 0.0, -0.12);
      cyl(bolt, steel, 0.006, 0.006, 0.05, { x: 0.044, y: 0.06, z: 0.03, rz: 1.1 }, 8);
      ball(bolt, black, 0.012, { x: 0.066, y: 0.048, z: 0.03 });
      sight = scope(g, 0.094, -0.06, 0.32, 0.03);
      muzzle = vec(0, 0.07, -0.92);
      gripL = vec(0, 0.012, -0.28);
      break;
    }
    default: {
      box(g, black, 0.03, 0.03, 0.17, { y: 0.045, z: -0.075 }, 0.006);
      box(g, rubber, 0.032, 0.115, 0.05, { y: -0.02, z: 0.008, rx: 0.22 }, 0.011);
      torus(g, black, 0.024, 0.004, { y: 0.015, z: -0.045, ry: H });
      box(bolt, steel, 0.032, 0.03, 0.19, { y: 0.074, z: -0.08 }, 0.006);
      for (let i = 0; i < 4; i++) box(bolt, black, 0.034, 0.022, 0.004, { y: 0.074, z: -0.006 - i * 0.009 }, 0.001);
      box(bolt, black, 0.006, 0.01, 0.008, { y: 0.093, z: -0.165 }, 0.001);
      for (const s of [-1, 1]) box(bolt, black, 0.007, 0.01, 0.008, { x: s * 0.0085, y: 0.093, z: 0.004 }, 0.001);
      box(g, steel, 0.022, 0.022, 0.05, { y: 0.028, z: -0.13 }, 0.004);
      box(mag, steel, 0.024, 0.1, 0.036, { y: -0.03, z: 0.012, rx: 0.22 }, 0.004);
      sight = vec(0, 0.096, 0.0);
      muzzle = vec(0, 0.074, -0.18);
      gripL = vec(-0.012, -0.025, -0.008);
    }
  }
  bake(mag);
  bake(bolt);
  mag.userData.home = mag.position.clone();
  bake(g);
  return { group: g, mag, bolt, muzzle, gripL, sight };
}
