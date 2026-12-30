import * as THREE from 'three';
import { PROPS } from '../../shared/props.js';
import type { Probe } from '../characters/light';
import { packed } from '../core/files';

/** An object in a map; see shared/props.js. */
export interface Placed { id: string; p: number[]; turn?: number; s?: number[]; c?: string }
interface Part { m: string; pos: Int16Array; oct: Int8Array; uv: Int16Array; tint: Uint8Array; look: Uint8Array; ix: Uint16Array; sway?: Int8Array; k: number }
interface Head { scale: number; props: Record<string, { m: string; v: number; i: number; k?: number }[]> }

let library: Promise<{ scale: number; props: Map<string, Part[]> }> | undefined;
/** The models written by art/props.py, fetched once for all maps. */
function models() {
  return (library ??= packed<Head>('props.json').then(([head, bytes]) => {
    let at = 0;
    const buf = bytes.slice().buffer, props = new Map<string, Part[]>();
    // Copied, because numbers of two bytes must start at an even place.
    const cut = <T>(A: new (b: ArrayBuffer) => T, n: number) => new A(buf.slice(at, (at += n)));
    for (const [id, groups] of Object.entries(head.props)) props.set(id, groups.map(({ m, v, i, k = 0 }) => ({ m, k, pos: cut(Int16Array, v * 6), oct: cut(Int8Array, v * 2), uv: cut(Int16Array, v * 4), tint: cut(Uint8Array, v * 4), look: cut(Uint8Array, v * 2), ix: cut(Uint16Array, i * 2), sway: k ? cut(Int8Array, v * 12) : undefined })));
    return { scale: head.scale, props };
  }, (e) => { library = undefined; throw e; }));
}

/**
 * Puts every object of a map in its place and joins all that share a material, so that many objects cost few draw calls.
 * Each corner takes the light the map has at that point. light: baked light there, and gamma packs it like the map's own.
 */
export async function placeProps(list: Placed[], light: (x: number, y: number, z: number, out: Probe) => Probe, gamma: (v: number) => number, probe: Probe) {
  if (!list.length) return [];
  const { scale, props } = await models(), bins = new Map<string, { o: Placed; part: Part }[]>();
  for (const o of list) for (const part of props.get(o.id) ?? []) { const b = bins.get(part.m); if (b) b.push({ o, part }); else bins.set(part.m, [{ o, part }]); }
  return [...bins].map(([m, items]) => {
    const n = items.reduce((k, { part }) => k + part.pos.length / 3, 0), ni = items.reduce((k, { part }) => k + part.ix.length, 0);
    const pos = new Float32Array(n * 3), oct = new Float32Array(n * 2), uv = new Int16Array(n * 2), tint = new Uint8Array(n * 4), lit = new Uint8Array(n * 4), ix = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    // How corners sway, four numbers per axis; only statues do.
    const sways = items.some(({ part }) => part.sway) ? [0, 1, 2].map(() => new Float32Array(n * 4)) : [];
    const c = new THREE.Color(), up = new THREE.Color();
    let v = 0, i = 0;
    for (const { o: { id, p, turn = 0, s = [1, 1, 1], c: hex }, part } of items) {
      const a = (turn * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), first = v;
      c.set(hex ?? PROPS[id].color ?? '#ffffff').convertLinearToSRGB();
      // Neighbours of a kind are not all the same shade.
      const shade = 0.9 + 0.14 * (((Math.sin(p[0] * 12.9 + p[2] * 78.2 + p[1] * 37.7) * 43758.5) % 1 + 1) % 1);
      for (let k = 0; k < part.pos.length / 3; k++, v++) {
        const x = (part.pos[k * 3] / scale) * s[0], y = (part.pos[k * 3 + 1] / scale) * s[1], z = (part.pos[k * 3 + 2] / scale) * s[2];
        const wx = p[0] + x * co + z * si, wy = p[1] + y, wz = p[2] - x * si + z * co;
        pos[v * 3] = wx; pos[v * 3 + 1] = wy; pos[v * 3 + 2] = wz;
        if (part.sway) for (let j = 0; j < 4; j++) {
          const [dx, dy, dz] = [0, 1, 2].map((q) => part.sway![k * 12 + j * 3 + q] * part.k * s[q]);
          sways[0][v * 4 + j] = dx * co + dz * si; sways[1][v * 4 + j] = dy; sways[2][v * 4 + j] = dz * co - dx * si;
        }
        let nx = part.oct[k * 2] / 127, nz = part.oct[k * 2 + 1] / 127, ny = 1 - Math.abs(nx) - Math.abs(nz);
        if (ny < 0) [nx, nz] = [(1 - Math.abs(nz)) * (nx < 0 ? -1 : 1), (1 - Math.abs(nx)) * (nz < 0 ? -1 : 1)];
        nx /= s[0]; ny /= s[1]; nz /= s[2];
        [nx, nz] = [nx * co + nz * si, nz * co - nx * si];
        const l = Math.hypot(nx, ny, nz), sum = Math.abs(nx) + Math.abs(ny) + Math.abs(nz);
        oct[v * 2] = ny < 0 ? (1 - Math.abs(nz / sum)) * (nx < 0 ? -1 : 1) : nx / sum;
        oct[v * 2 + 1] = ny < 0 ? (1 - Math.abs(nx / sum)) * (nz < 0 ? -1 : 1) : nz / sum;
        uv[v * 2] = part.uv[k * 2]; uv[v * 2 + 1] = part.uv[k * 2 + 1];
        const paint = part.look[k * 2 + 1] > 0, r = (j: number, own: number) => Math.min(255, part.tint[k * 4 + j] * (paint ? own : shade));
        tint[v * 4] = r(0, c.r); tint[v * 4 + 1] = r(1, c.g); tint[v * 4 + 2] = r(2, c.b); tint[v * 4 + 3] = part.tint[k * 4 + 3];
        light(wx + (nx / l) * 0.4, wy + (ny / l) * 0.4, wz + (nz / l) * 0.4, probe);
        const dark = part.look[k * 2] / 255, t = ny / l;
        up.copy(probe.side).lerp(t > 0 ? probe.up : probe.down, Math.abs(t)).multiplyScalar(dark);
        lit[v * 4] = gamma(up.r) * 255; lit[v * 4 + 1] = gamma(up.g) * 255; lit[v * 4 + 2] = gamma(up.b) * 255;
      }
      for (const q of part.ix) ix[i++] = q + first;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('oct', new THREE.BufferAttribute(oct, 2));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true));
    geo.setAttribute('light', new THREE.BufferAttribute(lit, 4, true));
    sways.forEach((a, j) => geo.setAttribute(['swayX', 'swayY', 'swayZ'][j], new THREE.BufferAttribute(a, 4)));
    geo.setIndex(new THREE.BufferAttribute(ix, 1));
    geo.computeBoundingSphere();
    if (sways.length) geo.boundingSphere!.radius += 0.5;
    return { m, geo };
  });
}

/** The soft dark rim where things meet the floor. It belongs to the things, because the map's own light knows nothing about them. */
export function contacts(list: Placed[]) {
  const solid = list.filter((o) => PROPS[o.id].solid), REACH = 0.45, pos: number[] = [], at: number[] = [], half: number[] = [], ix: number[] = [];
  const size = (o: Placed) => PROPS[o.id].size.map((v, i) => v * (o.s?.[i] ?? 1));
  for (const o of solid) {
    // Not for things that stand on other things.
    if (solid.some((q) => q !== o && Math.abs(q.p[1] + size(q)[1] - o.p[1]) < 0.05 && Math.hypot(q.p[0] - o.p[0], q.p[2] - o.p[2]) < size(q)[0] / 2)) continue;
    const [w, , d] = size(o), a = ((o.turn ?? 0) * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), n = pos.length / 3;
    for (const [i, j] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      const x = i * (w / 2 + REACH), z = j * (d / 2 + REACH);
      pos.push(o.p[0] + x * co + z * si, o.p[1] + 0.015, o.p[2] - x * si + z * co);
      at.push(x, z); half.push(w / 2, d / 2);
    }
    ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('at', new THREE.Float32BufferAttribute(at, 2));
  geo.setAttribute('half2', new THREE.Float32BufferAttribute(half, 2));
  geo.setIndex(ix);
  const mat = new THREE.ShaderMaterial({
    name: 'map-contact', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: 'attribute vec2 at, half2; varying vec2 vA, vH; varying float vD; void main(){ vA = at; vH = half2; vec4 p = modelViewMatrix * vec4(position, 1.); vD = length(p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vA, vH; varying float vD; void main(){ float k = max(0., 1. - length(max(abs(vA) - vH + .08, 0.)) / ${REACH + 0.08}); gl_FragColor = vec4(0., 0., 0., .55 * k * k * clamp(2. - vD / 40., 0., 1.)); }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 41;
  return mesh;
}
