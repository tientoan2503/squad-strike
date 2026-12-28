// Keeps the ways each agent stands in the menu, ticked on /dev/, in src/stands.json. An agent that is not listed uses them all. Dev server only.
import fs from 'node:fs';
import { AGENTS } from '../shared/config.js';
import { local } from './local.mjs';

const FILE = new URL('../src/stands.json', import.meta.url);
export const STANDS = ['rest', 'restShoulder', 'restBack', 'restGround'];

/** The new book after message `m`, or null if it names an unknown agent or stance. No stances at all takes the agent off the list. */
export function chosen(m, now) {
  if (!m || typeof m.agent !== 'string' || !Object.hasOwn(AGENTS, m.agent) || !Array.isArray(m.stands) || !m.stands.every((s) => STANDS.includes(s))) return null;
  const next = { ...now, [m.agent]: STANDS.filter((s) => m.stands.includes(s)) };
  if (!m.stands.length) delete next[m.agent];
  return next;
}

export const saveStand = local(1000, (m) => {
  const next = chosen(m, JSON.parse(fs.readFileSync(FILE, 'utf8')));
  if (!next) return 'Không có nhân vật hoặc dáng này';
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2) + '\n');
});
