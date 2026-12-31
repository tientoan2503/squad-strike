// Writes dev/robot.json, where the arms of the robot sit, for the sliders of /?try=robot. Dev server only.
import fs from 'node:fs';
import { local } from './local.mjs';
import { ARMS } from './robotrange.js';

const FILE = new URL('./robot.json', import.meta.url), parts = Object.keys(ARMS.range);

/** The numbers to store, tidied, or null when one is missing, unknown or out of range. */
export function seat(next) {
  if (!next || typeof next !== 'object' || Object.keys(next).length !== parts.length) return null;
  if (!parts.every((k) => Object.hasOwn(next, k) && Number.isFinite(next[k]) && next[k] >= ARMS.range[k].min && next[k] <= ARMS.range[k].max)) return null;
  return Object.fromEntries(parts.map((k) => [k, Math.round(next[k])]));
}

// The robot is not in the game, so there is nothing to build again.
export const saveRobot = local(1000, (m) => {
  const next = seat(m);
  if (!next) return 'Số không hợp lệ';
  fs.writeFileSync(FILE, JSON.stringify(next) + '\n');
}, false);
