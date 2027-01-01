// Writes shared/hitbox.json for the hit zones on /dev/. Dev server only.
import fs from 'node:fs';
import { AGENTS } from '../shared/config.js';
import { JOINTS, MOTIONS, NUMBERS, STEPS, useHits, useVaults } from '../shared/hit.js';
import { RANGE, sound } from './hitrange.js';
import { local } from './local.mjs';
import { NEWCOMERS } from './newcomers.js';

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

const TRIALS = new URL('./hit-trials.json', import.meta.url);
const keepTrials = (next) => fs.writeFileSync(TRIALS, JSON.stringify(next).replace(/\],\[/g, '],\n[').replace(/\},"/g, '},\n"') + '\n');
/** Agents on trial are not in the files of the game. */
function keep({ all, own }) {
  const mine = Object.entries(own), on = ([id]) => Object.hasOwn(NEWCOMERS, id), trials = JSON.parse(fs.readFileSync(TRIALS, 'utf8')), hits = Object.fromEntries(mine.filter(on));
  fs.writeFileSync(FILE, written({ all, own: Object.fromEntries(mine.filter((e) => !on(e))) }));
  if (JSON.stringify(hits) !== JSON.stringify(trials.hits)) keepTrials({ ...trials, hits });
}

export const saveHit = local(400000, (m) => {
  const next = zones(m);
  if (!next) return 'Số không hợp lệ';
  keep(next);
  // The game server runs in this same process and decides the hits, so it follows without a restart.
  useHits(next);
});

const PATHS = new URL('../shared/hitvault.json', import.meta.url);
/** Every pose that has zones measured for it. */
const SHOT = [...MOTIONS, 'vaultLow', 'vaultHigh'];
const frames = (l, most = 30) => Array.isArray(l) && l.length > 1 && l.length < most && l.every((f) => Array.isArray(f) && f.length === NUMBERS.length && sound(Object.fromEntries(NUMBERS.map((k, i) => [k, f[i]]))));
// Whole centimetres for every joint, at moments spread evenly over two steps.
const steps = (l) => Array.isArray(l) && l.length > 3 && l.length < 30 && l.every((f) => Array.isArray(f) && f.length === JOINTS.length * 3 && f.every((v) => Number.isInteger(v) && Math.abs(v) < 150));
/** own: motions only this agent has. */
const path = (a, own = []) => isObj(a) && Object.keys(a).length === 7 + own.length && isObj(a.from) && Object.keys(a.from).length === SHOT.length && SHOT.every((m) => typeof a.from[m] === 'string' && a.from[m].length < 12)
  && Array.isArray(a.pace) && a.pace.length === 2 && a.pace.every((v) => v > 0.2 && v < 4) && [a.low, a.high, a.kill].every((l) => frames(l)) && own.every((m) => frames(a[m], 60))
  && Array.isArray(a.gait) && a.gait.length === 4 && a.gait.every((v) => v >= 0 && v <= 1) && isObj(a.steps) && Object.keys(a.steps).length === STEPS.length && STEPS.every((k) => steps(a.steps[k]));
/** True for the zones of every agent through the motions with a start and an end, as dev/fit.ts measures them. */
export const pathZones = (next) => isObj(next) && Object.keys(next).length === Object.keys(AGENTS).length && Object.keys(AGENTS).every((id) => path(next[id]));
/** The same for those on trial: { hits, paths }, each by agent. */
export const trialZones = (next) => {
  const ids = Object.keys(NEWCOMERS);
  return isObj(next) && isObj(next.hits) && isObj(next.paths) && [next.hits, next.paths].every((l) => Object.keys(l).length === ids.length) && ids.every((id) => isObj(next.hits[id]) && STANCES.every((s) => sound(next.hits[id][s])) && path(next.paths[id], NEWCOMERS[id].own));
};
/** Only the page that measured them reloads; the server needs to be started again to go by them. */
export const saveTrials = local(2000000, (m) => { if (!trialZones(m)) return 'Số không hợp lệ'; keepTrials(m); }, false);
export const saveFit = local(2000000, (m) => {
  const hits = isObj(m) && zones(m.hits);
  if (!hits || !pathZones(m.paths)) return 'Số không hợp lệ';
  keep(hits);
  // One line for each moment.
  fs.writeFileSync(PATHS, JSON.stringify(m.paths).replace(/\],\[/g, '],\n[').replace(/\},"/g, '},\n"') + '\n');
  useHits(hits);
  useVaults(m.paths);
});
