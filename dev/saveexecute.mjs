// Writes shared/execute.json, how long finishing someone off takes, for the sliders on /dev/. Dev server only.
import fs from 'node:fs';
import { AGENTS } from '../shared/config.js';
import { tidyTimes, useTimes } from '../shared/execute.js';
import { local } from './local.mjs';

const FILE = new URL('../shared/execute.json', import.meta.url);

export const saveExecute = local(20000, (m) => {
  const next = tidyTimes(m);
  if (!next || !Object.keys(next.own).every((id) => Object.hasOwn(AGENTS, id))) return 'Số không hợp lệ';
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2) + '\n');
  // The game server runs in this same process.
  useTimes(next);
});
