// Writes shared/hitbox.json for the hit zones on /dev/. Dev server only.
import fs from 'node:fs';
import { AGENTS } from '../shared/config.js';
import { useHits } from '../shared/hit.js';
import { RANGE, sound } from './hitrange.js';
import { local } from './local.mjs';

const FILE = new URL('../shared/hitbox.json', import.meta.url), STANCES = ['up', 'low', 'slide'];
const isObj = (a) => !!a && typeof a === 'object' && !Array.isArray(a);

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

export const saveHit = local(100000, (m) => {
  const next = zones(m);
  if (!next) return 'Số không hợp lệ';
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2) + '\n');
  // The game server runs in this same process and decides the hits, so it follows without a restart.
  useHits(next);
});
