// Writes shared/hitbox.json for the hit zones on /dev/. Dev server only.
import fs from 'node:fs';
import { AGENTS } from '../shared/config.js';
import { JOINTS, MOTIONS, NUMBERS, STEPS, useHits, useVaults } from '../shared/hit.js';
import { RANGE, sound } from './hitrange.js';
import { local } from './local.mjs';

const FILE = new URL('../shared/hitbox.json', import.meta.url), STANCES = MOTIONS;
const isObj = (a) => !!a && typeof a === 'object' && !Array.isArray(a);

/** The text of the file: one line for every motion. */
const written = (z) => JSON.stringify(z).replace(/\},"/g, '},\n"').replace(/:\{"(all|own|idle|\w+)":\{/g, ':{\n"$1":{') + '\n';
/** The numbers to store, tidied, or null when a set is missing, unknown or makes no sound body. */
export function zones(next) {
  if (!isObj(next) || !isObj(next.all) || !isObj(next.own) || Object.keys(next).length !== 2 || !STANCES.every((s) => Object.hasOwn(next.all, s))) return null;
  const tidy = (sets) => {
    if (!isObj(sets) || !Object.keys(sets).every((s) => STANCES.includes(s) && sound(sets[s]))) return null;
    return Object.fromEntries(STANCES.filter((s) => Object.hasOwn(sets, s)).map((s) => [s, Object.fromEntries(Object.keys(RANGE).map((k) => [k, Math.round(sets[s][k] * 1000) / 1000]))]));
  };
  const all = tidy(next.all), own = {};
  for (const [id, sets] of Object.entries(next.own)) {
    if (!Object.hasOwn(AGENTS, id) || !(own[id] = tidy(sets))) return null;
    if (!Object.keys(own[id]).length) delete own[id];
  }
  return all && { all, own };
}

export const saveHit = local(400000, (m) => {
  const next = zones(m);
  if (!next) return 'Số không hợp lệ';
  fs.writeFileSync(FILE, written(next));
  // The game server runs in this same process and decides the hits, so it follows without a restart.
  useHits(next);
});

const PATHS = new URL('../shared/hitvault.json', import.meta.url);
/** Every pose that has zones measured for it. */
const SHOT = [...MOTIONS, 'vaultLow', 'vaultHigh'];
/** True for the zones of every agent through the motions with a start and an end, as dev/fit.ts measures them. */
export const pathZones = (next) => {
  const frames = (l) => Array.isArray(l) && l.length > 1 && l.length < 30 && l.every((f) => Array.isArray(f) && f.length === NUMBERS.length && sound(Object.fromEntries(NUMBERS.map((k, i) => [k, f[i]]))));
  // Whole centimetres for every joint, at moments spread evenly over two steps.
  const steps = (l) => Array.isArray(l) && l.length > 3 && l.length < 30 && l.every((f) => Array.isArray(f) && f.length === JOINTS.length * 3 && f.every((v) => Number.isInteger(v) && Math.abs(v) < 150));
  return isObj(next) && Object.keys(next).length === Object.keys(AGENTS).length && Object.keys(AGENTS).every((id) => {
    const a = next[id];
    return isObj(a) && Object.keys(a).length === 7 && isObj(a.from) && Object.keys(a.from).length === SHOT.length && SHOT.every((m) => typeof a.from[m] === 'string' && a.from[m].length < 12)
      && Array.isArray(a.pace) && a.pace.length === 2 && a.pace.every((v) => v > 0.2 && v < 4) && [a.low, a.high, a.kill].every(frames)
      && Array.isArray(a.gait) && a.gait.length === 4 && a.gait.every((v) => v >= 0 && v <= 1) && isObj(a.steps) && Object.keys(a.steps).length === STEPS.length && STEPS.every((k) => steps(a.steps[k]));
  });
};
export const saveFit = local(2000000, (m) => {
  const hits = isObj(m) && zones(m.hits);
  if (!hits || !pathZones(m.paths)) return 'Số không hợp lệ';
  fs.writeFileSync(FILE, written(hits));
  // One line for each moment.
  fs.writeFileSync(PATHS, JSON.stringify(m.paths).replace(/\],\[/g, '],\n[').replace(/\},"/g, '},\n"') + '\n');
  useHits(hits);
  useVaults(m.paths);
});
