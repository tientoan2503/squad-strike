// How the minigun of the robot fires: it must run up to full speed first, never runs out, and gets too hot when the trigger is held.
// Shared by dev/robot.ts and its test. Seconds, and shots.
export const GUN = {
  /** From standing to full speed, and from full speed to standing. */
  up: 1, down: 2,
  /** Between two shots. */
  every: 0.1,
  /** Shots in a row until it is too hot, and how long it then does not fire. */
  shots: 40, lock: 5,
  /** The same with the feet braced. */
  braced: 60,
  /** Radians a bullet strays from the aim at most: standing, aiming, and with the feet braced. walk: how many times that at full pace or in the air. */
  spread: { free: 0.014, aimed: 0.009, braced: 0.003, walk: 2.2 },
  /** Off the trigger it waits a moment, then loses this much of its 100 heat a second. */
  rest: 0.6, cool: 17,
};

/** A gun at rest. speed 0 to 1, heat 0 to 100, lock: seconds until it fires again. */
export const gun = () => ({ speed: 0, heat: 0, lock: 0, wait: 0, calm: 0 });

/**
 * One step of the gun; gives the number of shots that leave it.
 * Let go and pressed again, it runs up from the speed it still has. While it is locked it runs down,
 * and with the trigger held it runs up again just in time.
 * aimed: looking down the sight keeps the barrels turning without the trigger, so that the first shot leaves at once.
 * braced: the feet are braced, it takes longer to get too hot.
 */
export function turnGun(g, held, dt, aimed = false, braced = false) {
  const locked = g.lock > 0, drive = (held || aimed) && g.lock - 2 * dt <= GUN.up * (1 - g.speed) + 1e-9;
  g.speed = Math.min(1, Math.max(0, g.speed + (drive ? dt / GUN.up : -dt / GUN.down)));
  if (locked) {
    g.lock = Math.max(0, g.lock - dt);
    g.wait = 0;
    g.heat = 100 * g.lock / GUN.lock;
    return 0;
  }
  if (!held || g.speed < 1 - 1e-9) {
    // Quick clicks at full speed fire no faster than holding
    g.wait = Math.max(0, g.wait - dt);
    if ((g.calm -= dt) <= 0) g.heat = Math.max(0, g.heat - GUN.cool * dt);
    return 0;
  }
  g.calm = GUN.rest;
  let n = 0;
  for (g.wait -= dt; g.wait <= 0 && !g.lock; g.wait += GUN.every) {
    n++;
    g.heat += 100 / (braced ? GUN.braced : GUN.shots);
    if (g.heat >= 100 - 1e-6) { g.heat = 100; g.lock = GUN.lock; }
  }
  return n;
}
/** Radians a bullet strays at most. aimed, brace: 0 to 1, how far it is zoomed in and how firmly the feet are braced; walk: 0 to 1, how fast it goes. */
export function spread(aimed, brace, walk = 0) {
  const s = GUN.spread, up = (s.free + (s.aimed - s.free) * aimed) * (1 + (s.walk - 1) * walk);
  return up + (s.braced - up) * brace;
}
/** How far one bullet strays, sideways and up, in radians. */
export function stray(most, random = Math.random) {
  const a = random() * Math.PI * 2, r = Math.sqrt(random()) * most;
  return [Math.cos(a) * r, Math.sin(a) * r];
}
