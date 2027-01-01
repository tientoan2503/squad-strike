// Agents on trial (art/agentseven.py) with the numbers and guns of somebody else. Kept out of sight of anything that goes through the list of agents, so the game does not offer them.
// Used by the pages (dev/trials.ts) and by the server of npm run dev (server/debug.js), so that they can be played in the test map.
import { AGENTS } from '../shared/config.js';

export const NEWCOMERS = { so7: { name: 'Số 7', like: 'loi' } };
for (const [id, a] of Object.entries(NEWCOMERS)) if (!Object.hasOwn(AGENTS, id)) Object.defineProperty(AGENTS, id, { value: { ...AGENTS[a.like], name: a.name }, configurable: true });
