import * as THREE from 'three';
import { geometry, texture, unpack, type Head, type Joints } from './kit';
/** Skins made on /dev/skins.html, see kit.ts. */
import SKINS from '../skins.json';

/**
 * The arms of first person. Everybody has the same pair, with the same bones, so guns and what the hands do on them fit once and for all.
 * Who somebody is comes from one picture, agents/<id>_arm.webp. See art/arms.mjs and art/arms.py.
 */
export interface Sleeves { id: string; bones: string[]; joints: Joints; mesh: THREE.BufferGeometry; color: THREE.Texture; detail: THREE.Texture }

const ready = new Map<string, Sleeves>(), loading = new Map<string, Promise<Sleeves>>();
type Pair = Pick<Sleeves, 'bones' | 'joints' | 'mesh' | 'detail'>;
const shared = new Map<string, Promise<Pair>>();
/** Who wears another pair than the shared one. On trial: only the pages of /dev/ fill this. */
const other = new Map<string, string>();
export function tryArms(id: string, file: string) { if (file) other.set(id, file); else other.delete(id); ready.delete(id); loading.delete(id); }

const pair = (file: string) => {
  let p = shared.get(file);
  if (!p) shared.set(file, (p = load(file)));
  return p;
};
const load = (file: string): Promise<Pair> => Promise.all([unpack(`agents/${file}.json`), texture('agents/arms_n.webp', THREE.NoColorSpace)]).then(([buf, detail]) => {
  const size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as Head, mesh = geometry(buf, 4 + size, head, head.near);
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  return { bones: head.bones, joints: head.joints, mesh, detail };
}).catch((e) => { shared.delete(file); throw e; });

/** The picture of an agent's arms: their own, or the one that goes with a skin. */
export const armsPicture = (id: string, skin = (SKINS.use as Record<string, string | undefined>)[id] ?? '') => (skin ? `agents/skins/${id}-${skin}_arm.webp` : `agents/${id}_arm.webp`);

export const sleevesOf = (id: string) => ready.get(id);
export function whenSleeves(id: string) {
  let p = loading.get(id);
  if (!p) {
    const own = () => texture(armsPicture(id, ''), THREE.SRGBColorSpace);
    // A skin made before arms had pictures goes with the agent's own.
    p = Promise.all([pair(other.get(id) ?? 'arms'), texture(armsPicture(id), THREE.SRGBColorSpace).catch(own)]).then(([all, color]) => { const s = { id, ...all, color }; ready.set(id, s); return s; });
    p.catch(() => loading.delete(id)); // a later call may try again
    loading.set(id, p);
  }
  return p;
}
