// Weapons on trial (art/guns_new.py), to be picked on the pages of /dev/ 
import { LOOKS } from '../src/characters/looks';
import { AGENTS, WEAPONS } from '../src/core/defs';
import { loadTrial } from '../src/weapons/guns';
import { NEWCOMERS } from './newcomers.js';
import { NUMBERS, TRIALS } from './trialguns.js';

export const trialName = (id: string) => `Mới: ${NUMBERS[id].name}`;

/** Fetches them and makes their numbers known, out of sight of anything that goes through the list of weapons. */
export async function loadTrials(ids = Object.keys(TRIALS)) {
  for (const [id, value] of Object.entries(NUMBERS)) Object.defineProperty(WEAPONS, id, { value, configurable: true });
  await Promise.all(ids.filter((id) => TRIALS[id]).map((id) => loadTrial(id).catch((e) => console.warn(String(e)))));
}

/** How the agents on trial look; who they are is in newcomers.js. Number 10 wears no magenta: his shorts and number are blue too and would be recoloured along with the shirt. */
const LOOK: Record<string, (typeof LOOKS)[string]> = { so7: { cloth: 0xc22a30, tone: 0xae2f2c, panel: 0x1c5a46, trim: 0xf2e6cc, sleeve: 3, flank: false, slim: 0 }, so10: { cloth: 0xff00ff, tone: 0xff00ff, panel: 0xf1f3f2, trim: 0xe9b53a, sleeve: 3, flank: false, slim: 0.8 } };
for (const [id, value] of Object.entries(LOOK)) Object.defineProperty(LOOKS, id, { value, configurable: true });
export const onTrial = (id: string) => Object.hasOwn(NEWCOMERS, id);
/** Everybody the pages of /dev/ can show. */
export const CAST = { ...AGENTS, ...Object.fromEntries(Object.keys(NEWCOMERS).map((id) => [id, AGENTS[id]])) };
