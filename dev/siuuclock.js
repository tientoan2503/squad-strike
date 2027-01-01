// The clock of the celebration in dev/siuu.ts, for the figure on the screen and for the hit zones on the server of npm run dev.

/** Seconds: in the air on flat ground, standing there, and back to the gun. */
export const AIR = 0.7, STAND = 1, BACK = 0.34;
export const LENGTH = AIR + STAND + BACK;
/** Where the motion is dt seconds later. It waits in the air until they land. Landing early, on something higher, it catches up instead of jumping ahead. */
export const later = (t, dt, landed) => (landed ? t + dt * (t < AIR ? 4 : 1) : Math.min(AIR - 0.03, t + dt));

const ease = (t, a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** What the hit zones go by at that moment, as `over` of bodyOf in shared/hit.js. */
export const zonesAt = (t) => ({ as: 'siuuu', k: Math.min(1, t / LENGTH), rest: 1 - ease(t, 0, 0.12) * (1 - ease(t, LENGTH - 0.1, LENGTH)) });
