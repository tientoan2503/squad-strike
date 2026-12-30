import * as THREE from 'three';
import { file, picture } from '../core/files';
import { LOOKS } from './looks';
import { physique } from './physique';
import { hanging } from './trunk';
/** Skins made on /dev/skins.html: `use` names the one an agent wears, `list` has them all. */
import SKINS from '../skins.json';

/** Character files, made by art/agents.py. */
export type V3 = [number, number, number];
type Pair = [V3, V3];
/** Rest pose, right side first. */
export interface Joints {
  shoulder: Pair; elbow: Pair; wrist: Pair; hip: Pair; knee: Pair; ankle: Pair; toe: Pair;
  waist: V3; neck: V3; top: V3; hand: [Record<'along' | 'palm' | 'across', V3>, Record<'along' | 'palm' | 'across', V3>];
}
type Part = { verts: number } & Record<'p' | 'n' | 'uv' | 'b' | 'w' | 'm' | 'i', [number, number]>;
interface Head { bones: string[]; min: V3; size: V3; near: Part; far: Part; joints: Joints }

export interface Kit {
  id: string; bones: string[]; joints: Joints;
  near: THREE.BufferGeometry; far: THREE.BufferGeometry; arms: THREE.BufferGeometry;
  color: THREE.Texture; detail: THREE.Texture;
}

const kits = new Map<string, Kit>();
const loading = new Map<string, Promise<Kit>>();
export const kitOf = (id: string) => kits.get(id);
export function whenKit(id: string) {
  let p = loading.get(id);
  if (!p) {
    p = load(id).then((k) => { kits.set(id, k); return k; });
    p.catch(() => loading.delete(id)); // a later call may try again
    loading.set(id, p);
  }
  return p;
}

/** Fetches characters. Calling it again for ones already here costs nothing. */
export async function loadAgents(ids: string[], onProgress?: (k: number) => void) {
  let n = 0;
  await Promise.all(ids.map((id) => whenKit(id).then(() => onProgress?.(++n / ids.length))));
}

async function unpack(path: string) {
  const text = atob(((await (await file(path)).json()) as string[]).join('')), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
async function texture(path: string, space: string) {
  const t = new THREE.Texture(await picture(path));
  t.flipY = false; // the picture arrives already flipped
  t.colorSpace = space;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** The picture with an agent's colours: its own, or the one of a skin. */
export const colorsOf = (id: string, skin = (SKINS.use as Record<string, string | undefined>)[id] ?? '') => (skin ? `agents/skins/${id}-${skin}.webp` : `agents/${id}_c.webp`);

async function load(id: string): Promise<Kit> {
  const base = `agents/${id}`;
  const [buf, color, detail] = await Promise.all([unpack(`${base}.json`), texture(colorsOf(id), THREE.SRGBColorSpace), texture(`${base}_n.webp`, THREE.NoColorSpace)]);
  const size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as Head;
  const near = geometry(buf, 4 + size, head, head.near), far = geometry(buf, 4 + size, head, head.far), { joints, reshape } = physique(head.joints, head.bones, LOOKS[id].slim);
  reshape(near);
  reshape(far);
  const bones = COATS.includes(id) ? [...head.bones, 'tail0', 'tail1'] : head.bones;
  if (bones !== head.bones) for (const g of [near, far]) hem(g, bones);
  return { id, bones, joints, near, far, arms: armsOf(near, bones), color, detail };
}

/** Who wears a coat that reaches below the knee. */
const COATS = ['suong', 'sen'];
/** Hangs the coat on bones of its own, so that it need not go everywhere the thighs do. */
function hem(g: THREE.BufferGeometry, bones: string[]) {
  const kind = hanging(g, bones), ix = g.attributes.skinIndex.array;
  for (let v = 0; v < ix.length / 4; v++) if (kind(v) === 'cloth') for (let k = v * 4; k < v * 4 + 4; k++) if (bones[ix[k]].startsWith('thigh')) ix[k] = bones.indexOf('tail' + bones[ix[k]].slice(-1));
}

function geometry(buf: ArrayBuffer, at: number, h: Head, part: Part) {
  const g = new THREE.BufferGeometry(), n = part.verts, q = new Uint16Array(buf, at + part.p[0], part.p[1]), p = new Float32Array(n * 3);
  for (let i = 0; i < p.length; i++) p[i] = h.min[i % 3] + (q[i] / 65535) * h.size[i % 3];
  // Three bytes per normal are padded to four, the alignment graphics cards want.
  const s = new Int8Array(buf, at + part.n[0], part.n[1]), nor = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nor[i * 4 + k] = s[i * 3 + k];
  const bytes = (k: 'b' | 'w' | 'm') => new Uint8Array(buf, at + part[k][0], part[k][1]);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, at + part.uv[0], part.uv[1]), 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bytes('b'), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(bytes('w'), 4, true));
  g.setAttribute('aux', new THREE.BufferAttribute(bytes('m'), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at + part.i[0], part.i[1]), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
  return g;
}

/** The same mesh cut down to the arms, with everything above the elbow hung on the upper arm: there is no torso in first person. */
function armsOf(near: THREE.BufferGeometry, bones: string[]) {
  const arm = bones.map((b) => /^(upper|fore|hand|elbow|wrist|shoulder)\d/.test(b)), moved = bones.map((b, i) => (b.startsWith('shoulder') ? bones.indexOf('upper' + b.slice(-1)) : i));
  const ix = near.attributes.skinIndex.array, w = near.attributes.skinWeight.array, src = near.index!.array, x = near.attributes.position.array, out: number[] = [];
  const jx = new Uint8Array(ix.length), jw = new Uint8Array(w.length), on = new Uint8Array(ix.length / 4);
  for (let v = 0; v < on.length; v++) {
    let s = 0;
    for (let k = v * 4; k < v * 4 + 4; k++) if (arm[ix[k]]) { s += w[k]; jx[k] = moved[ix[k]]; jw[k] = w[k]; } else jx[k] = bones.indexOf(x[v * 3] > 0 ? 'upper1' : 'upper0');
    on[v] = s > 128 ? 1 : 0;
    for (let k = v * 4; k < v * 4 + 4; k++) if (!arm[ix[k]]) jw[k] = w[k];
  }
  for (let i = 0; i < src.length; i += 3) if (on[src[i]] && on[src[i + 1]] && on[src[i + 2]]) out.push(src[i], src[i + 1], src[i + 2]);
  const g = new THREE.BufferGeometry();
  for (const k in near.attributes) g.setAttribute(k, near.attributes[k]);
  g.setAttribute('skinIndex', new THREE.BufferAttribute(jx, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4, true));
  g.setIndex(out);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  return g;
}
