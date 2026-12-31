// Builds the one pair of arms that everybody has in first person: public/agents/arms.json. Who somebody is comes from a picture alone, see art/arms.py.
//
//   node art/arms.mjs
//
// A second, slimmer pair for women goes to arms_f.json: on trial, seen in /dev/ only. Same bones, same picture, same hold on the gun.
//
// The hand, its strap and its cuff are those of the characters, which all wear the same ones. The sleeve is made here.
// Where things lie on the picture, as parts of its width and height from the top left:
//   sleeve  x 0..0.5, y 0..1: once around the arm, from the shoulder down to the wrist
//   hand    x 0.52..0.74 the back and 0.76..0.98 the palm, y 0.02..0.42: from the wrist to the finger tips, along the fingers however they are bent
//   cuff    x 0.52..0.98, y 0.46..0.58, and the strap at the wrist y 0.62..0.70: once around
import fs from 'node:fs';
import zlib from 'node:zlib';
import { physique } from '../src/characters/physique.ts';

const FROM = 'loi', DIR = new URL('../public/agents/', import.meta.url), AROUND = 28, RINGS = 44, LOW = -0.2;
/** Thickness of the sleeve in metres; it goes into the cuff at 1.66. Places: 0 shoulder, 1 elbow, 2 wrist. */
const GIRTH = [[-0.2, 0.012], [-0.17, 0.04], [-0.1, 0.057], [0, 0.063], [0.3, 0.06], [0.6, 0.056], [0.85, 0.054], [1, 0.053], [1.2, 0.054], [1.4, 0.052], [1.6, 0.047], [1.68, 0.0425], [1.76, 0.034], [1.9, 0.027], [2, 0.026]];
/** Which bones carry the sleeve, as [place, upper, elbow, fore, wrist]. */
const CARRY = [[0.6, 1, 0, 0, 0], [0.8, 0.75, 0.25, 0, 0], [0.9, 0.42, 0.5, 0.08, 0], [1, 0.22, 0.56, 0.22, 0], [1.1, 0.05, 0.5, 0.45, 0], [1.2, 0, 0.16, 0.84, 0], [1.4, 0, 0, 1, 0], [1.8, 0, 0, 0.95, 0.05], [1.9, 0, 0, 0.72, 0.28], [2, 0, 0, 0.4, 0.6]];

const pack = JSON.parse(fs.readFileSync(new URL(`${FROM}.json`, DIR), 'utf8')), raw = zlib.gunzipSync(Buffer.from(pack.join(''), 'base64')), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const size = new DataView(buf).getUint32(0, true), head = JSON.parse(Buffer.from(buf, 4, size).toString()), part = head.near, base = 4 + size;
const read = (T, [at, n]) => new T(buf, base + at, n);
const q = read(Uint16Array, part.p), P = Float32Array.from(q, (v, i) => head.min[i % 3] + (v / 65535) * head.size[i % 3]), B = read(Uint8Array, part.b), W = read(Uint8Array, part.w), I = read(Uint16Array, part.i);
// As lean as in the game.
const LEAN = 1, { joints, reshape } = physique(head.joints, head.bones, LEAN), got = {};
reshape({ attributes: { position: { array: P }, skinIndex: { array: B }, skinWeight: { array: W } }, setAttribute: (n, a) => { got[n] = a.array; } });

const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0), len = (a) => Math.hypot(...a), unit = (a) => a.map((v) => v / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Reads a table of [place, ...values] in between its rows. */
const table = (t, x) => { const n = Math.max(1, t.findIndex((r) => r[0] >= x)), i = x >= t.at(-1)[0] ? t.length - 1 : n, a = t[i - 1], b = t[i], k = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))), e = k * k * (3 - 2 * k); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * e); };

/* The left arm; the right one is its mirror image. */
const BONES = ['upper', 'elbow', 'fore', 'wrist', 'hand'], S = joints.shoulder[1], E = joints.elbow[1], H = joints.wrist[1], hand = joints.hand[1];
const verts = [], tris = [];
const put = (p, uv, w) => verts.push({ p, uv: [uv[0], 1 - uv[1]], w }) - 1;

/* Sleeve. */
{
  const line = (s) => (s < 1 ? add(S, sub(E, S), s) : add(E, sub(H, E), s - 1)), soft = (s) => [-2, -1, 0, 1, 2].map((k) => line(Math.min(2, s + k * 0.06))).reduce((a, b) => add(a, b, 0.2), [0, 0, 0]);
  const at = (s) => (s > 1.85 ? line(s) : soft(s));
  for (let r = 0; r <= RINGS; r++) {
    // Closer together at the round end, which would show as corners.
    const k = r / RINGS, s = r < 6 ? LOW + 0.2 * (r / 6) ** 1.5 : 2 * ((r - 6) / (RINGS - 6)), t = unit(sub(at(Math.min(2, s + 0.02)), at(s - 0.02))), z = unit(add([0, 0, 1], t, -t[2])), x = cross(t, z), w = table(CARRY, s);
    const wrinkled = Math.exp(-(((s - 1.05) / 0.22) ** 2)) + 0.8 * Math.exp(-(((s - 1.6) / 0.13) ** 2)) + 0.3;
    for (let n = 0; n <= AROUND; n++) {
      const a = (n / AROUND) * 2 * Math.PI, fold = Math.sin(s * 31 + 2 * Math.sin(a + 0.6)) * 0.6 + Math.sin(s * 47 - 1.7 * Math.sin(a * 2) + 1.3) * 0.4;
      const g = table(GIRTH, s)[0] + 0.0016 * fold * wrinkled * (s > 0 && s < 1.64 ? 1 : 0);
      put(add(add(at(s), x, -Math.cos(a) * g), z, Math.sin(a) * g * 1.05), [(0.5 * n) / AROUND, (s - LOW) / (2 - LOW)], { upper: w[0], elbow: w[1], fore: w[2], wrist: w[3] });
      if (r && n) { const c = verts.length - 1, up = c - AROUND - 1; tris.push([up - 1, up, c - 1], [up, c, c - 1]); }
    }
  }
}

/* Hand, strap and cuff: pieces of the character that hang together. */
{
  const n = P.length / 3, first = new Map(), weld = new Int32Array(n), up = Int32Array.from({ length: n }, (_, i) => i), root = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, pos = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  for (let v = 0; v < n; v++) { const key = pos(v).map((c) => Math.round(c * 5e3)).join(); if (!first.has(key)) first.set(key, v); weld[v] = first.get(key); up[root(v)] = root(weld[v]); }
  for (let i = 0; i < I.length; i += 3) { up[root(I[i])] = root(I[i + 1]); up[root(I[i + 2])] = root(I[i + 1]); }
  const pieces = new Map();
  for (let i = 0; i < I.length; i += 3) { const r = root(I[i]); if (!pieces.has(r)) pieces.set(r, []); pieces.get(r).push([I[i], I[i + 1], I[i + 2]]); }
  const place = got.sleeve, mine = [...pieces.values()].map((t) => { const l = t.flat().filter((v) => P[v * 3] > 0.1).map((v) => place[v]); return { t, lo: l.length ? l.reduce((a, b) => Math.min(a, b), 9) : 0, hi: l.reduce((a, b) => Math.max(a, b), 0) }; }).filter((c) => c.lo > 1.6);
  const glove = mine.find((c) => c.hi > 2.3), rings = mine.filter((c) => c !== glove).sort((a, b) => b.t.length - a.t.length);
  if (!glove || rings.length !== 2) throw new Error(`Expected a hand and two rings, got ${mine.map((c) => c.t.length)}`);
  const weights = (v) => { const w = {}; for (let k = v * 4; k < v * 4 + 4; k++) if (W[k]) { const b = head.bones[B[k]].slice(0, -1); if (!BONES.includes(b)) throw new Error(b); w[b] = (w[b] ?? 0) + W[k] / 255; } return w; };

  // How far every spot of the hand is from the wrist, over the surface.
  const near = new Map(), join = (a, b) => { if (!near.has(a)) near.set(a, new Set()); near.get(a).add(b); };
  for (const t of glove.t) for (let k = 0; k < 3; k++) { const a = weld[t[k]], b = weld[t[(k + 1) % 3]]; join(a, b); join(b, a); }
  const down = (v) => dot(sub(pos(v), H), hand.along), least = Math.min(...[...near.keys()].map(down)), far = new Map([...near.keys()].filter((v) => down(v) < least + 0.006).map((v) => [v, 0]));
  for (let again = true; again;) { again = false; for (const [v, l] of near) for (const o of l) { const d = (far.get(o) ?? 9) + len(sub(pos(v), pos(o))); if (d < (far.get(v) ?? 9) - 1e-6) { far.set(v, d); again = true; } } }
  const most = Math.max(...far.values()), wide = [...near.keys()].map((v) => dot(sub(pos(v), H), hand.across)), [l, r] = [Math.min(...wide), Math.max(...wide)];
  console.log('hand', most.toFixed(3), 'm long,', (r - l).toFixed(3), 'm wide; wrist at', (-least / most).toFixed(2));
  const ids = new Map(), once = (v, side, uv) => { const key = v + side; if (!ids.has(key)) ids.set(key, put(pos(v), uv, weights(v))); return ids.get(key); };
  for (const t of glove.t) {
    const [a, b, c] = t.map(pos), palm = dot(cross(sub(b, a), sub(c, a)), hand.palm) > 0;
    tris.push(t.map((v) => once(v, palm ? 'p' : 'b', [(palm ? 0.76 : 0.52) + 0.22 * ((dot(sub(pos(v), H), hand.across) - l) / (r - l)), 0.02 + 0.4 * (far.get(weld[v]) / most)])));
  }
  rings.forEach((ring, n) => {
    const axis = unit(sub(H, E)), z = unit(add([0, 0, 1], axis, -axis[2])), x = cross(axis, z), all = [...new Set(ring.t.flat())].map((v) => dot(sub(pos(v), H), axis)), [lo, hi] = [Math.min(...all), Math.max(...all)], [top, bottom] = n ? [0.62, 0.7] : [0.46, 0.58];
    for (const t of ring.t) {
      const turn = t.map((v) => { const d = sub(pos(v), H); return Math.atan2(dot(d, z), -dot(d, x)) / (2 * Math.PI) + 0.5; }), over = Math.max(...turn) - Math.min(...turn) > 0.5;
      tris.push(t.map((v, k) => { const u = over && turn[k] < 0.5 ? turn[k] + 1 : turn[k]; return once(v, `r${n}${u > 1}`, [0.52 + 0.46 * Math.min(1, u), top + (bottom - top) * ((dot(sub(pos(v), H), axis) - lo) / (hi - lo))]); }));
    }
  });
}

/** Normals, smooth across the seams of the picture. */
function shade(verts) {
  const sum = new Map(), key = (v) => verts[v].p.map((c) => Math.round(c * 5e3)).join();
  for (const t of tris) { const [a, b, c] = t.map((v) => verts[v].p), n = cross(sub(b, a), sub(c, a)); for (const v of t) sum.set(key(v), add(sum.get(key(v)) ?? [0, 0, 0], n)); }
  verts.forEach((v, i) => { v.n = unit(sum.get(key(i)) ?? [0, 1, 0]); });
  return verts;
}

/** How thick a woman's arm is next to the shared one: [place, share], and how much thinner her fingers are in metres, outside and where they touch the gun. */
const LEANER = [[-0.2, 0.92], [0, 0.88], [0.5, 0.83], [0.9, 0.84], [1.1, 0.84], [1.35, 0.8], [1.66, 0.8], [1.85, 0.8], [2, 0.82], [2.12, 0.9], [2.3, 0.95]], FINGER = [0.0014, 0.0003];
function slender() {
  const grip = add(add(H, hand.along, 0.08), hand.palm, 0.03), u = unit(sub(E, S)), f = unit(sub(H, E)), lu = len(sub(E, S)), lf = len(sub(H, E));
  return shade(verts.map((v) => {
    // Toward the line through the bones, which itself does not move.
    const fore = dot(sub(v.p, E), f), upper = dot(sub(v.p, S), u), lower = (v.w.upper ?? 0) + (v.w.elbow ?? 0) * 0.5 < 0.5, s = lower ? 1 + fore / lf : Math.min(1, upper / lu);
    const k = table(LEANER, s)[0], c = lower ? add(E, f, fore) : add(S, u, upper), p = add(c, sub(v.p, c), k), tip = Math.min(1, Math.max(0, (dot(sub(v.p, H), hand.along) - 0.03) / 0.03)) * (v.w.hand ?? 0);
    const inner = Math.max(0, dot(v.n, unit(sub(grip, v.p))));
    return { ...v, p: add(p, v.n, -tip * (FINGER[0] + (FINGER[1] - FINGER[0]) * Math.min(1, inner * 1.6))) };
  }));
}

function write(file, verts) {

/* Both arms in one file, in the format of the characters. */
const flip = ([x, y, z]) => [-x, y, z], count = verts.length, all = [...verts.map((v) => ({ ...v, p: flip(v.p), n: flip(v.n), side: 0 })), ...verts.map((v) => ({ ...v, side: 1 }))], bones = [0, 1].flatMap((i) => BONES.map((b) => b + i));
const index = [...tris.flatMap(([a, b, c]) => [a, c, b]), ...tris.flat().map((v) => v + count)];
const min = [0, 1, 2].map((k) => all.reduce((m, v) => Math.min(m, v.p[k]), 9) - 1e-4), span = min.map((m, k) => all.reduce((x, v) => Math.max(x, v.p[k]), -9) + 1e-4 - m);
const heavy = all.map((v) => {
  const l = Object.entries(v.w).filter((e) => e[1] > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((n, e) => n + e[1], 0), w = l.map((e) => Math.round((e[1] / t) * 255));
  w[0] += 255 - w.reduce((a, b) => a + b, 0);
  return [0, 1, 2, 3].map((k) => (l[k] ? [bones.indexOf(l[k][0] + v.side), w[k]] : [0, 0]));
});
const data = {
  p: Uint16Array.from(all.flatMap((v) => v.p.map((c, k) => Math.round(((c - min[k]) / span[k]) * 65535)))), n: Int8Array.from(all.flatMap((v) => v.n.map((c) => Math.round(c * 127)))), uv: Uint16Array.from(all.flatMap((v) => v.uv.map((c) => Math.round(c * 65535)))),
  b: Uint8Array.from(heavy.flat().map((e) => e[0])), w: Uint8Array.from(heavy.flat().map((e) => e[1])), m: new Uint8Array(all.length * 4), i: Uint16Array.from(index),
};
let blob = Buffer.alloc(0);
const near = { verts: all.length, tris: index.length / 3 };
for (const [k, a] of Object.entries(data)) { blob = Buffer.concat([blob, Buffer.alloc((4 - (blob.length % 4)) % 4)]); near[k] = [blob.length, a.length]; blob = Buffer.concat([blob, Buffer.from(a.buffer)]); }
// Both sides alike. The rest of the body only fills in the rest pose.
const alike = Object.fromEntries(Object.entries(joints).map(([k, j]) => [k, !Array.isArray(j[0]) && typeof j[0] === 'number' ? j : k === 'hand' ? [Object.fromEntries(Object.entries(j[1]).map(([n, v]) => [n, flip(v)])), j[1]] : [flip(j[1]), j[1]]]));
alike.hand[0].across = joints.hand[0].across;
let text = JSON.stringify({ bones, min, size: span, near, joints: alike });
while ((Buffer.byteLength(text) + 4) % 4) text += ' ';
const n = Buffer.alloc(4);
n.writeUInt32LE(Buffer.byteLength(text));
const z = zlib.gzipSync(Buffer.concat([n, Buffer.from(text), blob]), { level: 9 }).toString('base64');
fs.writeFileSync(new URL(file, DIR), JSON.stringify(z.match(/.{1,60000}/g)));
console.log(file, near.verts, 'v', near.tris, 't', Math.round(z.length / 1024), 'KB');
}
write('arms.json', shade(verts));
write('arms_f.json', slender());
