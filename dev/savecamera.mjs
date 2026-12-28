// Writes src/camera.json, where the camera behind the shoulder stands, for the sliders of the test panel. Dev server only.
import fs from 'node:fs';
import { VIEWS } from './camrange.js';
import { local } from './local.mjs';

const FILE = new URL('../src/camera.json', import.meta.url), { sets, range } = VIEWS;
const has = (o, keys) => !!o && typeof o === 'object' && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));

/** The numbers to store, tidied, or null when one is missing, unknown or out of range. */
export function seats(next) {
  const all = Object.keys(sets), parts = Object.keys(range);
  if (!has(next, all) || !all.every((s) => has(next[s], parts) && parts.every((k) => Number.isFinite(next[s][k]) && next[s][k] >= range[k].min && next[s][k] <= range[k].max))) return null;
  return Object.fromEntries(all.map((s) => [s, Object.fromEntries(parts.map((k) => [k, Math.round(next[s][k] * 100) / 100]))]));
}

export const saveCamera = local(1000, (m) => {
  const next = seats(m);
  if (!next) return 'Số không hợp lệ';
  fs.writeFileSync(FILE, `{\n${Object.entries(next).map(([s, v]) => `  "${s}": { ${Object.entries(v).map(([k, n]) => `"${k}": ${n}`).join(', ')} }`).join(',\n')}\n}\n`);
});
