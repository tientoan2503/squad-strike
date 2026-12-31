// Weapons on trial (art/guns_new.py), to be picked on the pages of /dev/ 
import { LOOKS } from '../src/characters/looks';
import { AGENTS, WEAPONS } from '../src/core/defs';
import { TRIALS, loadTrial } from '../src/weapons/guns';

export const trialName = (id: string) => `Mới: ${WEAPONS[TRIALS[id]].name}`;

/** Fetches them and makes their numbers known, out of sight of anything that goes through the list of weapons. */
export async function loadTrials(ids = Object.keys(TRIALS)) {
  for (const [id, old] of Object.entries(TRIALS)) Object.defineProperty(WEAPONS, id, { value: WEAPONS[old], configurable: true });
  await Promise.all(ids.filter((id) => TRIALS[id]).map((id) => loadTrial(id).catch((e) => console.warn(String(e)))));
}

/** Agents on trial (art/agentseven.py), with the numbers and guns of somebody else. Hidden from anything that goes through the list of agents, so the game does not offer them. */
const NEW = { so7: { name: 'Số 7', like: 'loi', look: { cloth: 0xc22a30, tone: 0xae2f2c, panel: 0x1c5a46, trim: 0xf2e6cc, sleeve: 3, flank: false, slim: 0 } } };
for (const [id, a] of Object.entries(NEW)) {
  Object.defineProperty(AGENTS, id, { value: { ...AGENTS[a.like], name: a.name }, configurable: true });
  Object.defineProperty(LOOKS, id, { value: a.look, configurable: true });
}
export const onTrial = (id: string) => Object.hasOwn(NEW, id);
/** Everybody the pages of /dev/ can show. */
export const CAST = { ...AGENTS, ...Object.fromEntries(Object.keys(NEW).map((id) => [id, AGENTS[id]])) };
