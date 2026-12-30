// How a foot goes when someone really runs: a short time on the ground, off the toes, heel up behind, knee forward, and both feet in the air in between.
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const soft = (x: number, a: number, b: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Radians a second. Two steps are one full turn. Runners take longer steps rather than many more of them; backwards the steps are shorter and quicker. */
export const cadence = (speed: number, gait: number, aft = 0) => mix(2.6 + speed * 1.75, 7.5 + speed * 0.57 + aft * 1.6, gait);

/** Ankle: metres from the hip in the direction of travel, and above where it stands; pitch: heel up, in radians. */
export interface Foot { z: number; y: number; pitch: number }

/** One way of running. front: how far from the hip the foot lands; way: how far the body passes over it; both and AIR also have what is added at full speed. */
interface Gait { front: [number, number]; way: [number, number]; pitch: (t: number) => number; to: 1 | -1; air: number[][] }
/** In the air: share of the time, z, y, pitch; and how much more of the last three at full speed. */
const FORE: Gait = {
  front: [0.27, 0.06], way: [0.73, 0.18], to: 1,
  // The heel comes down first, the toes push off.
  pitch: (t) => -0.12 * (1 - soft(t, 0, 0.2)) + 0.85 * soft(t, 0.4, 1.1),
  air: [
    [0.18, -0.52, 0.20, 1.1, -0.09, 0.09, 0.2],
    [0.38, -0.33, 0.33, 1.05, -0.04, 0.17, 0.2],
    [0.58, 0.00, 0.28, 0.55, 0.03, 0.12, 0.05],
    [0.76, 0.28, 0.17, 0.10, 0.08, 0.08, 0],
    [0.9, 0.37, 0.08, -0.14, 0.07, 0.02, 0],
  ],
};
const AFT: Gait = {
  front: [0.37, 0.03], way: [0.68, 0.04], to: -1,
  // The toes reach back and land first, then the heel comes down; it leaves the ground last.
  pitch: (t) => 0.55 * (1 - soft(t, 0, 0.45)) - 0.16 * soft(t, 0.75, 1.1),
  air: [
    [0.2, -0.35, 0.10, 0.02, 0, 0, 0],
    [0.45, -0.08, 0.23, 0.32, 0, 0.02, 0],
    [0.7, 0.25, 0.20, 0.58, 0, 0.02, 0],
    [0.88, 0.42, 0.14, 0.62, 0, 0, 0],
  ],
};
const keys = Array.from({ length: 7 }, () => [0, 0, 0, 0]);

/**
 * phase: 0 is this leg farthest ahead, a quarter turn is the middle of its time on the ground. toe, sole: from the ankle to the tip of the foot and to the ground.
 * On the ground the foot moves back exactly as fast as the body goes on, so it does not slide.
 */
function go(g: Gait, phase: number, speed: number, rate: number, stride: number, lift: number, toe: number, sole: number, out: Foot) {
  const fast = soft(speed, 4.5, 7), front = (g.front[0] + g.front[1] * fast) * stride, way = (g.way[0] + g.way[1] * fast) * stride, turn = Math.PI * 2;
  const held = Math.min(0.5, Math.max(0.2, (way * rate) / (turn * Math.max(0.5, speed))));
  const u = (((phase / turn - 0.25 + held / 2) % 1) + 1) % 1;
  // Rolling over the toes takes the ankle up and toward them.
  const stand = (t: number) => {
    const p = g.pitch(t);
    out.pitch = p;
    out.y = p > 0 ? toe * Math.sin(p) - sole * (1 - Math.cos(p)) : 0;
    out.z = front - way * t + (p > 0 ? g.to * (toe * (1 - Math.cos(p)) + sole * Math.sin(p)) : 0);
    return out;
  };
  if (u < held) return stand(u / held);
  const w = (u - held) / (1 - held), last = g.air.length + 1, back = (-way / held) * (1 - held);
  stand(1);
  keys[0][0] = 0; keys[0][1] = out.z; keys[0][2] = out.y; keys[0][3] = out.pitch;
  g.air.forEach((a, i) => { const k = keys[i + 1]; k[0] = a[0]; k[1] = (a[1] + a[4] * fast) * stride; k[2] = (a[2] + a[5] * fast) * lift; k[3] = a[3] + a[6] * fast; });
  stand(0);
  keys[last][0] = 1; keys[last][1] = out.z; keys[last][2] = out.y; keys[last][3] = out.pitch;
  let i = 0;
  while (i < last - 1 && w > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], d = b[0] - a[0], t = (w - a[0]) / d, t2 = t * t, t3 = t2 * t;
  // Leaves and meets the ground at the speed the ground has.
  const slope = (n: number, c: number) => {
    if (n === 0) return c === 1 ? back * 0.6 : (keys[1][c] - keys[0][c]) / keys[1][0];
    if (n === last) return c === 1 ? back : c === 2 ? -0.7 : 0;
    return (keys[n + 1][c] - keys[n - 1][c]) / (keys[n + 1][0] - keys[n - 1][0]);
  };
  const at = (c: number) => (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * d * slope(i, c) + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * d * slope(i + 1, c);
  out.z = at(1);
  out.y = Math.max(0, at(2));
  out.pitch = at(3);
  return out;
}

const F1: Foot = { z: 0, y: 0, pitch: 0 }, F2: Foot = { z: 0, y: 0, pitch: 0 };
/** along: 1 the legs face the way they run, -1 the opposite way. In between, a mix of both. */
export function step(along: number, phase: number, speed: number, rate: number, stride: number, lift: number, toe: number, sole: number, out: Foot) {
  const k = soft(along, -0.5, 0.5);
  go(FORE, phase, speed, rate, stride, lift, toe, sole, F1);
  go(AFT, phase, speed, rate, stride, lift, toe, sole, F2);
  for (const n of ['z', 'y', 'pitch'] as const) out[n] = mix(F2[n], F1[n], k);
  return out;
}

/** Sideways the body keeps facing ahead and the feet shuffle: apart, together, apart, never past each other. Quick and low. Radians a second. */
export const shuffle = (speed: number) => 8 + speed * 1.5;
/** How far each foot stays out to its own side, and how far it goes to and fro from there. */
export const APART = 0.25;
const REACH = 0.19;
/** z: metres along the way the body goes, from where the foot stands apart. The phase is that of `step`. */
export function sidestep(phase: number, speed: number, rate: number, lift: number, out: Foot) {
  const turn = Math.PI * 2, held = Math.min(0.5, Math.max(0.2, (2 * REACH * rate) / (turn * Math.max(0.5, speed))));
  const u = (((phase / turn - 0.25 + held / 2) % 1) + 1) % 1;
  if (u < held) { out.z = REACH * (1 - (2 * u) / held); out.y = out.pitch = 0; return out; }
  const w = (u - held) / (1 - held), up = Math.sin(Math.PI * w);
  out.z = REACH * (2 * soft(w, 0, 1) - 1);
  out.y = 0.085 * lift * up;
  // The toes hang a little while the foot is off the ground.
  out.pitch = 0.28 * up * lift;
  return out;
}
