// What bullets and eyes meet of the objects in a map: their true outside, triangle by triangle, so that a shot beside a round trunk
// flies on and a hole sits on the stone one sees. People still walk against the simple boxes of shared/props.js.
// shapes.json is written by art/props.py from the same models that are drawn; leaves and running water are not in it.
// Objects may sway: every corner goes p + a cos t + b sin t + c cos 2t + d sin 2t, here and on the graphics card alike.
import data from './shapes.json' with { type: 'json' };

/** Milliseconds a statue takes for one round of its idle. */
const ROUND = 2600;
/** cos t, sin t, cos 2t, sin 2t of a moment by the clock of the server. */
export const swayAt = (ms) => { const t = ((ms % ROUND) / ROUND) * 2 * Math.PI; return [Math.cos(t), Math.sin(t), Math.cos(2 * t), Math.sin(2 * t)]; };
let beat = 0;
/** Chooses the moment at which everything below sees the statues. */
export const setBeat = (ms) => { if (Number.isFinite(ms)) beat = ms; };

const LEAF = 6, bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
/** id -> { p: corners, t: corner numbers, three per triangle, tree, w: how the corners sway }, unpacked when first asked for */
const made = new Map();

function shape(id) {
  if (made.has(id)) return made.get(id);
  const raw = data.shapes[id];
  let out = null;
  if (raw) {
    const p = Float64Array.from(new Int16Array(bytes(raw.v)), (v) => v / data.scale), t = new Uint16Array(bytes(raw.t));
    const w = raw.w && Float64Array.from(new Int8Array(bytes(raw.w)), (v) => v * raw.k);
    // How far a corner gets from its middle along each axis, at any time.
    const far = w && Float64Array.from(p, (_, i) => { const k = ((i / 3) | 0) * 12 + (i % 3); return Math.hypot(w[k], w[k + 3]) + Math.hypot(w[k + 6], w[k + 9]); });
    out = { p, t, w, at: NaN, now: null, tree: split(p, t, Array.from({ length: t.length / 3 }, (_, i) => i), far) };
  }
  made.set(id, out);
  return out;
}
/** Boxes in boxes around the triangles, so that a ray looks at few of them. */
function split(p, t, list, far) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const i of list) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const c = t[i * 3 + k] * 3 + j, v = p[c], e = far ? far[c] : 0; if (v - e < min[j]) min[j] = v - e; if (v + e > max[j]) max[j] = v + e; }
  if (list.length <= LEAF) return { min, max, list };
  const wide = max.map((v, j) => v - min[j]), j = wide.indexOf(Math.max(...wide)), mid = (i) => p[t[i * 3] * 3 + j] + p[t[i * 3 + 1] * 3 + j] + p[t[i * 3 + 2] * 3 + j];
  const sorted = [...list].sort((a, b) => mid(a) - mid(b)), half = sorted.length >> 1;
  return { min, max, a: split(p, t, sorted.slice(0, half), far), b: split(p, t, sorted.slice(half), far) };
}
/** The corners as they are at the chosen moment. */
function posed(s) {
  if (!s.w || s.at === beat) return s.w ? s.now : s.p;
  const { p, w } = s, q = (s.now ??= new Float64Array(p.length)), [a, b, c, d] = swayAt(beat);
  for (let i = 0, k = 0; i < p.length; k += 9) for (let j = 0; j < 3; j++, i++, k++) q[i] = p[i] + a * w[k] + b * w[k + 3] + c * w[k + 6] + d * w[k + 9];
  s.at = beat;
  return q;
}

function meets(o, d, { min, max }, best) {
  let t0 = 0, t1 = best;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) { if (o[i] < min[i] || o[i] > max[i]) return false; continue; }
    const a = (min[i] - o[i]) / d[i], b = (max[i] - o[i]) / d[i];
    if (a < b) { if (a > t0) t0 = a; if (b < t1) t1 = b; } else { if (b > t0) t0 = b; if (a < t1) t1 = a; }
    if (t0 > t1) return false;
  }
  return true;
}
function rayTree(o, d, p, t, node, best) {
  if (!meets(o, d, node, best)) return best;
  if (node.a) return rayTree(o, d, p, t, node.b, rayTree(o, d, p, t, node.a, best));
  const [dx, dy, dz] = d;
  for (const i of node.list) {
    const a = t[i * 3] * 3, b = t[i * 3 + 1] * 3, c = t[i * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz;
    if (Math.abs(det) < 1e-12) continue;
    const sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2], u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const far = (vx * qx + vy * qy + vz * qz) / det;
    if (far >= 0 && far < best) best = far;
  }
  return best;
}

/** The objects of a map that stop shots, ready to be asked. stops: which kinds do. */
export function targets(objects, stops) {
  return objects.filter((o) => stops(o.id) && shape(o.id)).map(({ id, p, turn = 0, s = [1, 1, 1] }) => {
    const own = shape(id), a = (turn * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), { min, max } = own.tree;
    const box = { min: [Infinity, p[1] + min[1] * s[1], Infinity], max: [-Infinity, p[1] + max[1] * s[1], -Infinity] };
    for (const x of [min[0] * s[0], max[0] * s[0]]) for (const z of [min[2] * s[2], max[2] * s[2]]) {
      const wx = p[0] + x * co + z * si, wz = p[2] - x * si + z * co;
      box.min[0] = Math.min(box.min[0], wx); box.max[0] = Math.max(box.max[0], wx); box.min[2] = Math.min(box.min[2], wz); box.max[2] = Math.max(box.max[2], wz);
    }
    return { ...box, id, own, p, s, co, si };
  });
}
/** Into the object's own frame. A ray keeps its distances, as its direction shrinks along with everything else. */
const inside = ({ s, co, si }, x, y, z) => [(x * co - z * si) / s[0], y / s[1], (x * si + z * co) / s[2]];

/** Distance along a ray to an object, or `best` if it is no nearer. */
export function rayObject(o, d, b, best) {
  if (!meets(o, d, b, best)) return best;
  return rayTree(inside(b, o[0] - b.p[0], o[1] - b.p[1], o[2] - b.p[2]), inside(b, d[0], d[1], d[2]), posed(b.own), b.own.t, b.own.tree, best);
}

/** The way the surface of an object faces at a point no further than `reach` from it, or null: { off, n, sways }. sways: this part of it moves. */
export function faceOf(at, b, reach) {
  if (at.some((v, i) => v < b.min[i] - reach || v > b.max[i] + reach)) return null;
  const { t } = b.own, p = posed(b.own), { s, co, si } = b, world = (i) => { const x = p[i * 3] * s[0], z = p[i * 3 + 2] * s[2]; return [b.p[0] + x * co + z * si - at[0], b.p[1] + p[i * 3 + 1] * s[1] - at[1], b.p[2] - x * si + z * co - at[2]]; };
  let best = null;
  for (let i = 0; i < t.length; i += 3) {
    const A = world(t[i]), B = world(t[i + 1]), C = world(t[i + 2]), u = B.map((v, j) => v - A[j]), w = C.map((v, j) => v - A[j]);
    const n = cross(u, w), l = Math.hypot(...n);
    if (l < 1e-9) continue;
    n.forEach((v, j) => { n[j] = v / l; });
    const off = Math.abs(dot(n, A));
    if (off > reach || (best && off >= best.off)) continue;
    // The point must lie over the triangle, or no further than reach from its edges.
    if ([[A, B], [B, C], [C, A]].every(([q, r]) => { const e = r.map((v, j) => v - q[j]); return dot(cross(e, q.map((v) => -v)), n) >= -reach * Math.hypot(...e); })) best = { off, n, sways: !!b.own.w && [0, 1, 2].some((k) => b.own.w.subarray(t[i + k] * 12, t[i + k] * 12 + 12).some(Boolean)) };
  }
  return best;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
