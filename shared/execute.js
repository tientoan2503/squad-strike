// Finishing someone off by hand: how long each part of it takes. Shared so that the server can decide the moment it counts and the client can show it.
// execute.json: `all` for everyone, `own` for the agents that take their own time, each by action. Tuned on /dev/.
import data from './execute.json' with { type: 'json' };

/** @typedef {{ lower: number, draw: number, hold: number, stab: number, stay: number, sheathe: number, grip: number, lift: number, linger: number }} Times */
/** @typedef {{ all: Record<string, Times>, own: Record<string, Record<string, Times>> }} Executions */

/** @type {Executions} */
export const EXECUTIONS = data;
/** Every action there is, by its number. */
export const ACTIONS = { 1: 'Khoá cổ, đâm từ sau lưng' };

/**
 * The parts of an action in order. at: when each ends on the clock the motion itself is written in, src/characters/execute.ts. min, max: seconds it may take.
 * `linger` is no part of the motion: it is how long the view from outside stays once the hand is back on the gun.
 */
export const STEPS = [
  { id: 'lower', at: 0.17, name: 'Áp sát, hạ súng', min: 0.1, max: 0.5 },
  { id: 'draw', at: 0.45, name: 'Rút dao, giơ lên', min: 0.12, max: 0.8 },
  { id: 'hold', at: 0.53, name: 'Khựng lại trước khi đâm', min: 0.03, max: 0.6 },
  { id: 'stab', at: 0.65, name: 'Đâm xuống', min: 0.06, max: 0.4 },
  { id: 'stay', at: 0.76, name: 'Giữ dao trong người địch', min: 0.04, max: 0.6 },
  { id: 'sheathe', at: 0.92, name: 'Rút ra, cất dao', min: 0.1, max: 0.5 },
  { id: 'grip', at: 1, name: 'Nắm lại súng', min: 0.05, max: 0.3 },
  { id: 'lift', at: 1.2, name: 'Nâng súng lên', min: 0.1, max: 0.5 },
];
/** How long that clock runs. */
export const KILL = STEPS.at(-1).at;
export const LINGER = { id: 'linger', name: 'Giữ góc thứ ba sau khi nắm súng', min: 0, max: 0.5 };
/** The times the action was first made with. */
export const FIRST = { lower: 0.17, draw: 0.28, hold: 0.08, stab: 0.12, stay: 0.11, sheathe: 0.16, grip: 0.08, lift: 0.2, linger: 0 };

/** @returns {Times} */
export const timesOf = (agent, action = '1') => EXECUTIONS.own[agent]?.[action] ?? EXECUTIONS.all[action];

/** Seconds from the start: when the knife goes in, the victim is let go of, the player looks through their own eyes again, and the gun is ready. */
export function moments(times) {
  let t = 0;
  const end = {};
  for (const s of STEPS) end[s.id] = t += times[s.id];
  return { struck: end.stab, free: end.stay, view: Math.min(t, end.grip + times.linger), done: t };
}
/** Where on the motion's own clock someone is after t seconds. */
export function clock(t, times) {
  let from = 0;
  for (const s of STEPS) {
    const long = times[s.id];
    if (t < long) return from + (s.at - from) * Math.max(0, t) / long;
    t -= long;
    from = s.at;
  }
  return from;
}
/** Takes other numbers, for the sliders on /dev/ and the dev server. */
export function useTimes(next) { EXECUTIONS.all = next.all; EXECUTIONS.own = next.own; }

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
/** The numbers to store, tidied, or null when one is missing, unknown or out of range. */
export function tidyTimes(next) {
  const parts = [...STEPS, LINGER], ids = Object.keys(ACTIONS);
  const one = (t) => (isObj(t) && Object.keys(t).length === parts.length && parts.every(({ id, min, max }) => Number.isFinite(t[id]) && t[id] >= min && t[id] <= max)
    ? Object.fromEntries(parts.map(({ id }) => [id, Math.round(t[id] * 100) / 100])) : null);
  const sets = (o) => {
    if (!isObj(o) || !Object.keys(o).every((a) => ids.includes(a))) return null;
    const out = Object.fromEntries(Object.entries(o).map(([a, t]) => [a, one(t)]));
    return Object.values(out).every(Boolean) ? out : null;
  };
  if (!isObj(next) || !isObj(next.own) || Object.keys(next).length !== 2) return null;
  const all = sets(next.all), own = {};
  if (!all || Object.keys(all).length !== ids.length) return null;
  for (const [agent, o] of Object.entries(next.own)) {
    const mine = sets(o);
    if (!mine) return null;
    if (Object.keys(mine).length) own[agent] = mine;
  }
  return { all, own };
}

/* ---------- When it may be done, in a match ---------- */

/**
 * reach, tall: metres between the two, level and in height. behind: how far off the victim's back counts as behind, and front: how far to the side the
 * killer may look, both in radians. apart: metres between them while it lasts. late: how far back in time the server follows what the killer saw, ms.
 * armor, armorFor: the reward. safe: ms before somebody who got away can be seized again.
 */
export const EXECUTE = { reach: 1.8, tall: 0.5, behind: (50 * Math.PI) / 180, front: (60 * Math.PI) / 180, apart: 0.45, late: 250, armor: 50, armorFor: 10000, safe: 3000 };

const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** The way from a to b, as a yaw. */
export const wayTo = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
/** Whether k stands right for it: close to v, looking at them, and behind them unless they are stunned. */
export function within(k, v, stunned) {
  const way = wayTo(k, v), far = Math.hypot(v.x - k.x, v.z - k.z);
  if (far > EXECUTE.reach || Math.abs(v.y - k.y) > EXECUTE.tall) return false;
  return (far < 0.2 || off(k.yaw, way) < EXECUTE.front) && (stunned || off(v.yaw, far < 0.2 ? k.yaw : way) < EXECUTE.behind);
}
