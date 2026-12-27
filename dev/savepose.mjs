// Writes src/pose.json for the sliders on /dev/. Dev server only, and only for a page opened on this same machine.
import fs from 'node:fs';
import { AGENTS } from '../shared/config.js';
import { local } from './local.mjs';

const FILE = new URL('../src/pose.json', import.meta.url);

/** The text to store, or null when `next` is not every stance and movement, plus those some agents do their own way, each with a full set of sensible numbers. */
export function checked(next, now) {
  if (!next || typeof next !== 'object') return null;
  const isObj = (a) => !!a && typeof a === 'object' && !Array.isArray(a);
  const same = (a, b) => isObj(a) && Object.keys(a).length === Object.keys(b).length && Object.keys(b).every((k) => Object.hasOwn(a, k));
  /** Copies the stances of `from` in the file's own order, or returns null if any number is missing or wild. */
  const tidy = (from) => {
    const out = {};
    for (const [stance, set] of Object.entries(now.all)) {
      if (!Object.hasOwn(from, stance)) continue;
      const mine = from[stance];
      if (!same(mine, set) || !Object.values(mine).every((v) => Number.isFinite(v) && Math.abs(v) <= 3)) return null;
      out[stance] = Object.fromEntries(Object.keys(set).map((k) => [k, Math.round(mine[k] * 1000) / 1000]));
    }
    return Object.keys(from).every((k) => k in out) ? out : null;
  };
  if (!same(next, now) || !same(next.all, now.all) || !isObj(next.own)) return null;
  const all = tidy(next.all), own = {};
  for (const [id, sets] of Object.entries(next.own)) {
    if (!Object.hasOwn(AGENTS, id) || !isObj(sets) || !(own[id] = tidy(sets))) return null;
    if (!Object.keys(own[id]).length) delete own[id];
  }
  return all && JSON.stringify({ all, own }, null, 2) + '\n';
}

export const savePose = local(200000, (m) => {
  const text = checked(m, JSON.parse(fs.readFileSync(FILE, 'utf8')));
  if (!text) return 'Số không hợp lệ';
  fs.writeFileSync(FILE, text);
});
