// The player's own body, cut out of an agent's mesh when it is first needed. The camera is much closer than it ever gets to others, so joints and cloth are cleaned up. The shared mesh stays as it is.
import * as THREE from 'three';
import type { Kit } from './kit';

/** Metres above and below the knee that take part in its bend, and the longest edge allowed there: in the full mesh and in the light one. */
const BAND = 0.12, EDGE = 0.022, EDGE_FAR = 0.045;
const trunks = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
type List = Float32Array | Int8Array | Uint8Array | Uint16Array;
const smooth = THREE.MathUtils.smoothstep;

/** A mesh of `kit` without head, forearms and hands. The sleeves stay whole, so that no cloth is torn. */
export function trunkOf(kit: Kit, g: THREE.BufferGeometry) {
  let t = trunks.get(g);
  if (!t) trunks.set(g, (t = cut(kit, g)));
  return t;
}

/** Which vertices hang together. Those at the same spot count as one, or every seam of the texture would be a cut. */
function pieces(p: THREE.BufferAttribute, src: ArrayLike<number>) {
  const up = new Uint32Array(p.count), at = new Map<string, number>();
  const root = (v: number) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (let v = 0; v < p.count; v++) {
    const key = `${Math.round(p.getX(v) * 5000)} ${Math.round(p.getY(v) * 5000)} ${Math.round(p.getZ(v) * 5000)}`, same = at.get(key);
    up[v] = same ?? v;
    if (same === undefined) at.set(key, v);
  }
  for (let i = 0; i < src.length; i += 3) for (const k of [1, 2]) up[root(src[i])] = root(src[i + k]);
  return Uint32Array.from(up, (_, v) => root(v));
}

/** What kind of piece a vertex belongs to: the trousers and what is strapped to the knee, or cloth hanging over them. */
export function hanging(g: THREE.BufferGeometry, bones: string[], piece = pieces(g.attributes.position as THREE.BufferAttribute, g.index!.array)) {
  const { position, skinIndex, skinWeight } = g.attributes as Record<string, THREE.BufferAttribute>, ix = skinIndex.array, w = skinWeight.array, n = position.count;
  const share = (v: number, on: boolean[]) => { let s = 0; for (let k = v * 4; k < v * 4 + 4; k++) if (on[ix[k]]) s += w[k]; return s / 255; };
  const those = (r: RegExp) => bones.map((b) => r.test(b)), calf = those(/^(knee|shin|foot)/), thigh = those(/^(groin|thigh|tail)/), upper = those(/^(upper|shoulder|elbow)/);
  const sum = new Map<number, { n: number; calf: number; thigh: number; arm: number; lo: number; hi: number }>();
  for (let v = 0; v < n; v++) {
    let s = sum.get(piece[v]);
    if (!s) sum.set(piece[v], (s = { n: 0, calf: 0, thigh: 0, arm: 0, lo: 9, hi: -9 }));
    const y = position.getY(v);
    s.n++; s.calf += share(v, calf); s.thigh += share(v, thigh); s.arm += share(v, upper);
    s.lo = Math.min(s.lo, y); s.hi = Math.max(s.hi, y);
  }
  return (v: number) => { const s = sum.get(piece[v])!; return s.calf > s.n * 0.03 ? 'leg' : s.thigh > s.n * 0.25 && s.arm < s.n * 0.01 && s.hi - s.lo > 0.2 ? 'cloth' : ''; };
}

function cut(kit: Kit, g: THREE.BufferGeometry) {
  const { bones, joints: j } = kit, { position, skinIndex, skinWeight } = g.attributes as Record<string, THREE.BufferAttribute>, src = g.index!.array, n = position.count, edge = g === kit.far ? EDGE_FAR : EDGE;
  const ix = skinIndex.array, w = skinWeight.array, piece = pieces(position, src);
  const share = (v: number, on: boolean[]) => { let s = 0; for (let k = v * 4; k < v * 4 + 4; k++) if (on[ix[k]]) s += w[k]; return s / 255; };
  const those = (r: RegExp) => bones.map((b) => r.test(b));
  const gone = those(/^(head|fore|hand|wrist)/), hangs = hanging(g, bones, piece);

  /* Everything a vertex has, in lists that can grow. */
  const names = Object.keys(g.attributes).filter((k) => !k.startsWith('skin')), lists = names.map((k) => Array.from(g.attributes[k].array as List)), sizes = names.map((k) => g.attributes[k].itemSize);
  const pos = lists[names.indexOf('position')], skin: Map<number, number>[] = [], leg: boolean[] = [], lift: number[] = [], hip = j.hip[0][1];
  for (let v = 0; v < n; v++) {
    const m = new Map<number, number>(), what = hangs(v);
    for (let k = v * 4; k < v * 4 + 4; k++) if (w[k]) m.set(ix[k], (m.get(ix[k]) ?? 0) + w[k] / 255);
    skin.push(m);
    leg.push(what === 'leg');
    lift.push(what === 'cloth' ? 1 - smooth(pos[v * 3 + 1], hip + 0.03, hip + 0.12) : 0);
  }
  const heads = [0, 1].map((i) => j.knee[i][1]);
  const near = (v: number) => { const y = pos[v * 3 + 1] - heads[pos[v * 3] > 0 ? 1 : 0]; return Math.abs(y) < BAND * 1.3; };

  let tris: number[] = [];
  for (let i = 0; i < src.length; i += 3) if (![0, 1, 2].some((k) => share(src[i + k], gone) > 0.5)) tris.push(src[i], src[i + 1], src[i + 2]);

  /* Split long edges around the knee. Whether one is split depends on its two ends alone, so neighbours always agree. */
  for (let pass = 0; pass < 3; pass++) {
    const mids = new Map<number, number>(), next: number[] = [];
    const mid = (a: number, b: number) => {
      if (!leg[a] || !leg[b] || !(near(a) || near(b)) || Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) < edge) return -1;
      const key = Math.min(a, b) * 1e6 + Math.max(a, b), have = mids.get(key);
      if (have !== undefined) return have;
      const v = skin.length, m = new Map<number, number>();
      lists.forEach((l, i) => { for (let k = 0; k < sizes[i]; k++) l.push((l[a * sizes[i] + k] + l[b * sizes[i] + k]) / 2); });
      for (const o of [skin[a], skin[b]]) for (const [bone, x] of o) m.set(bone, (m.get(bone) ?? 0) + x / 2);
      skin.push(m); leg.push(true); lift.push(0);
      mids.set(key, v);
      return v;
    };
    for (let i = 0; i < tris.length; i += 3) {
      const c = [tris[i], tris[i + 1], tris[i + 2]], m = c.map((a, k) => mid(a, c[(k + 1) % 3])), cuts = m.filter((v) => v >= 0).length;
      if (!cuts) { next.push(...c); continue; }
      if (cuts === 3) { next.push(c[0], m[0], m[2], m[0], c[1], m[1], m[2], m[1], c[2], m[0], m[1], m[2]); continue; }
      // Turned so that the first edge is split and, with two, the second one as well.
      const s = cuts === 1 ? m.findIndex((v) => v >= 0) : (m.findIndex((v) => v < 0) + 1) % 3, [a, b, d] = [c[s], c[(s + 1) % 3], c[(s + 2) % 3]], p = m[s], q = m[(s + 1) % 3];
      if (cuts === 1) next.push(a, p, d, p, b, d); else next.push(p, b, q, a, p, q, a, q, d);
    }
    tris = next;
  }

  /* Around the knee everything bends by its height alone: pads and trousers with weights of their own come apart. */
  const count = skin.length, si = new Uint8Array(count * 4), sw = new Uint8Array(count * 4);
  for (let v = 0; v < count; v++) {
    const i = pos[v * 3] > 0 ? 1 : 0, y = (pos[v * 3 + 1] - heads[i]) / BAND;
    let m = skin[v];
    if (leg[v] && Math.abs(y) < 1) { const far = smooth(Math.abs(y), 0, 1); m = new Map([[bones.indexOf('knee' + i), 1 - far], [bones.indexOf((y > 0 ? 'thigh' : 'shin') + i), far]]); }
    const best = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), all = best.reduce((s, [, x]) => s + x, 0);
    let rest = 255;
    best.forEach(([bone, x], k) => { si[v * 4 + k] = bone; rest -= sw[v * 4 + k] = Math.round((x / all) * 255); });
    sw[v * 4] += rest;
  }

  const t = new THREE.BufferGeometry();
  names.forEach((k, i) => { const a = g.attributes[k] as THREE.BufferAttribute, Kind = (a.array as List).constructor as new (l: number[]) => List; t.setAttribute(k, new THREE.BufferAttribute(new Kind(lists[i]), a.itemSize, a.normalized)); });
  t.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  t.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  t.setAttribute('lift', new THREE.BufferAttribute(Float32Array.from(lift), 1));
  t.setIndex(tris);
  t.boundingSphere = g.boundingSphere;
  return t;
}
