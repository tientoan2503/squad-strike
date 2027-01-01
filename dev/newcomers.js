// Agents on trial (art/agentseven.py) with the numbers and guns of somebody else. Kept out of sight of anything that goes through the list of agents, so the game does not offer them.
// Used by the pages (dev/trials.ts) and by the server of npm run dev (server/debug.js), so that they can be played in the test map.
import { AGENTS } from '../shared/config.js';
import { HITS, VAULTS } from '../shared/hit.js';
/** Their hit zones, as in shared/hitbox.json and shared/hitvault.json. Measured by dev/fit.ts. */
import ZONES from './hit-trials.json' with { type: 'json' };

export const NEWCOMERS = { so7: { name: 'Số 7', like: 'loi', /** Motions nobody else has, with hit zones of their own. */ own: ['siuuu'] }, so10: { name: 'Số 10', like: 'loi' } };
for (const [id, a] of Object.entries(NEWCOMERS)) if (!Object.hasOwn(AGENTS, id)) Object.defineProperty(AGENTS, id, { value: { ...AGENTS[a.like], name: a.name }, configurable: true });
for (const [id, set] of Object.entries(ZONES.hits)) HITS.own[id] = set;
for (const [id, value] of Object.entries(ZONES.paths)) Object.defineProperty(VAULTS, id, { value, configurable: true });
