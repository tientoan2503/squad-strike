// How fast somebody steps. The server counts the steps and tells everybody, so the legs a shooter sees are the ones a bullet meets.

const mix = (a, b, k) => a + (b - a) * k, soft = (x, a, b) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Radians a second. Two steps are one full turn. Runners take longer steps rather than many more of them; backwards the steps are shorter and quicker. */
export const cadence = (speed, gait, aft = 0) => mix(2.6 + speed * 1.75, 7.5 + speed * 0.57 + aft * 1.6, gait);
/** Sideways the body keeps facing ahead and the feet shuffle: apart, together, apart, never past each other. Quick and low. Radians a second. */
export const shuffle = (speed) => 8 + speed * 1.5;
/**
 * Goes on by dt seconds from what `follow` has just set and returns how fast the steps go, in radians a second.
 * m.gait: how much of a real run it is, with both feet off the ground between steps; below a jog there is none. m.strafe: how far straight to the side, which is no run at all.
 * gaits: the number `gait` of the poses run, back, side and sprint. vx, vz: as in `follow`. calm: busy with something else, which allows no run.
 * @param {Record<string, number>} m
 */
export function pacing(m, dt, gaits, vx, vz, calm = false) {
  const k = (r) => 1 - Math.exp(-r * dt), speed = Math.hypot(vx, vz), sprint = m.sprint * (1 - m.ads), fore = Math.max(0, m.dz) ** 2, aft = Math.max(0, -m.dz) ** 2;
  const walk = gaits[0] * fore + gaits[1] * aft + gaits[2] * (1 - fore - aft);
  const real = calm ? 0 : (walk * (1 - sprint) + gaits[3] * sprint) * (1 - m.ads) * (1 - m.crouch) * (1 - m.air) * (1 - m.slide) * soft(m.speed, 1.5, 3.2);
  m.gait += (real - m.gait) * k(8);
  if (speed > 0.3) m.strafe += (soft(Math.abs(vx) / speed, 0.8, 0.96) - m.strafe) * k(10);
  return calm ? cadence(m.speed, 0, aft) : mix(cadence(m.speed, m.gait, aft), shuffle(m.speed), m.strafe * (1 - m.air) * (1 - m.slide));
}
