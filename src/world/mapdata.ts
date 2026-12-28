import * as THREE from 'three';
import { packed, picture } from '../core/files';

export interface Group { m: string; flat: number; s: number; v: number; i: number }
export interface Sign { t: string; p: [number, number, number]; ry: number; s: number; c: number; flat?: number; neon?: number }
interface Head { id: string; range: number; gamma: number; groups: Group[]; signs: Sign[]; probe: { x: number; z: number; y: number[]; step: number; x0: number; z0: number } }
export interface MapData { head: Head; parts: { g: Group; geo: THREE.BufferGeometry }[]; light: ImageBitmap; probes: Float32Array }

/** Undoes the packing in art/maps.py: byte planes of differences between neighbours. */
export async function loadMapData(id: string): Promise<MapData> {
  const [[head, b], light] = await Promise.all([packed<Head>(`maps/${id}.json`), picture(`maps/${id}_light.webp`)]);
  let at = 0;
  // A map built from blocks is so light that drawing all of it at once beats sorting out what is in view.
  const whole = head.groups.reduce((n, g) => n + g.i, 0) < 100_000;
  const read = (n: number, k: number, size: number) => {
    const total = n * k, raw = new Int32Array(total), out = new Int32Array(total);
    for (let p = 0; p < size; p++) { const s = 8 * p; for (let i = 0; i < total; i++) raw[i] |= b[at + i] << s; at += total; }
    const up = 32 - 8 * size;
    for (let c = 0; c < k; c++) for (let i = 0, sum = 0; i < n; i++) { sum = ((sum + raw[c * n + i]) << up) >> up; out[i * k + c] = sum; }
    return out;
  };
  const parts = head.groups.map((g) => {
    const geo = new THREE.BufferGeometry(), set = (n: string, a: THREE.TypedArray, k: number, norm = false) => geo.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
    /** Vertex buffers want multiples of four bytes, so three shorts travel as four. */
    const pad = (a: Int32Array, A: Int16ArrayConstructor) => { const o = new A(g.v * 4); for (let i = 0; i < g.v; i++) { o[i * 4] = a[i * 3]; o[i * 4 + 1] = a[i * 3 + 1]; o[i * 4 + 2] = a[i * 3 + 2]; } return o; };
    const pos = pad(read(g.v, 3, 2), Int16Array);
    geo.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(pos, 4), 3, 0));
    const n = read(g.v, 2, 1), nn = new Int8Array(g.v * 4);
    for (let i = 0; i < g.v; i++) { nn[i * 4] = n[i * 2]; nn[i * 4 + 1] = n[i * 2 + 1]; }
    set('oct', nn, 4, true);
    set('uv', Int16Array.from(read(g.v, 2, 2)), 2);
    set('tint', Uint8Array.from(read(g.v, 4, 1)), 4, true);
    if (g.flat) { const u = read(g.v, 2, 2), o = new Uint16Array(u.length); for (let i = 0; i < u.length; i++) o[i] = u[i] + 32768; set('luv', o, 2, true); } else {
      const l = read(g.v, 3, 1), o = new Uint8Array(g.v * 4);
      for (let i = 0; i < g.v; i++) { o[i * 4] = l[i * 3]; o[i * 4 + 1] = l[i * 3 + 1]; o[i * 4 + 2] = l[i * 3 + 2]; }
      set('light', o, 4, true);
    }
    return cells(geo, pos, read(g.i / 3, 3, 4), g, whole).map((geo) => ({ g, geo }));
  }).flat();
  const probes = Float32Array.from(b.subarray(at), (v) => (v / 255) ** head.gamma * head.range);
  return { head, parts, light, probes };
}

const CELL = 27;
/** Cuts a mesh into squares of the map that share their vertices, so what is behind the camera is never drawn. */
function cells(from: THREE.BufferGeometry, pos: Int16Array, ix: Int32Array, g: Group, whole: boolean) {
  const bins = new Map<number, number[]>(), one = whole || g.s !== 256;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 4, x = pos[a] / g.s, z = pos[a + 2] / g.s, key = one ? 0 : Math.floor((x + 60) / CELL) * 100 + Math.floor((z + 41) / CELL);
    let b = bins.get(key);
    if (!b) bins.set(key, (b = []));
    b.push(ix[i], ix[i + 1], ix[i + 2]);
  }
  return [...bins.values()].map((list) => {
    const geo = new THREE.BufferGeometry(), box = new THREE.Box3(), p = new THREE.Vector3();
    for (const [n, a] of Object.entries(from.attributes)) geo.setAttribute(n, a);
    geo.setIndex(new THREE.BufferAttribute(g.v > 65535 ? Uint32Array.from(list) : Uint16Array.from(list), 1));
    for (const i of list) box.expandByPoint(p.set(pos[i * 4], pos[i * 4 + 1], pos[i * 4 + 2]));
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return geo;
  });
}
