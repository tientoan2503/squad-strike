// Where a bullet hits the pilot on foot. Every zone is a rod with round ends that sits on a bone (dev/robotwalk.ts), so it goes along with every movement by itself.
// part: as for people (PARTS in shared/config.js); a, b: its ends in the model at rest (art/cat.py, y up, z ahead); r: how thick. Ears, scarf and wrench do not count.
const both = (part, bone, a, b, r) => [0, 1].map((i) => { const s = i ? 1 : -1; return { part, bone: bone + i, a: [a[0] * s, a[1], a[2]], b: [b[0] * s, b[1], b[2]], r }; });
export const ZONES = [
  { part: 'head', bone: 'head', a: [0, 0.236, 0.008], b: [0, 0.264, 0.006], r: 0.074 },
  { part: 'neck', bone: 'torso', a: [-0.018, 0.178, 0], b: [0.018, 0.178, 0], r: 0.052 },
  { part: 'chest', bone: 'torso', a: [-0.018, 0.125, 0.002], b: [0.018, 0.125, 0.002], r: 0.062 },
  { part: 'belly', bone: 'hips', a: [-0.018, 0.066, 0.002], b: [0.018, 0.066, 0.002], r: 0.056 },
  ...both('upper', 'upper', [0.064, 0.143, 0], [0.083, 0.106, 0], 0.028),
  ...both('fore', 'fore', [0.083, 0.106, 0], [0.090, 0.050, 0.002], 0.025),
  ...both('fore', 'hand', [0.090, 0.045, 0.000], [0.091, 0.016, -0.002], 0.018),
  ...both('thigh', 'thigh', [0.034, 0.040, 0], [0.036, 0.006, 0.003], 0.033),
  ...both('shin', 'shin', [0.036, 0.006, 0.003], [0.034, -0.030, -0.002], 0.026),
  ...both('foot', 'foot', [0.034, -0.040, -0.012], [0.034, -0.043, 0.026], 0.020),
];
export const HP = 100;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** How far along the line from o in direction d (length 1) it goes into a rod, or -1. */
export function rod(o, d, a, b, r) {
  let best = -1;
  const take = (t) => { if (t >= 0 && (best < 0 || t < best)) best = t; };
  // The side of the rod
  const ab = sub(b, a), oa = sub(o, a), L = dot(ab, ab), bd = dot(ab, d), bo = dot(ab, oa), A = L - bd * bd, B = L * dot(oa, d) - bo * bd, C = L * (dot(oa, oa) - r * r) - bo * bo, h = B * B - A * C;
  if (A > 1e-9 && h >= 0) { const t = (-B - Math.sqrt(h)) / A, y = bo + t * bd; if (y > 0 && y < L) take(t); }
  // The round ends
  for (const c of [a, b]) { const oc = sub(o, c), p = dot(oc, d), q = p * p - dot(oc, oc) + r * r; if (q >= 0) take(-p - Math.sqrt(q)); }
  return best;
}
/** The first zone a shot meets within `far`: its part and how far away, or null. */
export function strike(o, d, zones, far = Infinity) {
  let hit = null;
  for (const z of zones) { const t = rod(o, d, z.a, z.b, z.r); if (t >= 0 && t < far && (!hit || t < hit.t)) hit = { part: z.part, t }; }
  return hit;
}
