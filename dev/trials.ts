// Weapons on trial (art/guns_new.py), to be picked on the pages of /dev/ 
import { WEAPONS } from '../src/core/defs';
import { TRIALS, loadTrial } from '../src/weapons/guns';

export const trialName = (id: string) => `Mới: ${WEAPONS[TRIALS[id]].name}`;

/** Fetches them and makes their numbers known, out of sight of anything that goes through the list of weapons. */
export async function loadTrials(ids = Object.keys(TRIALS)) {
  for (const [id, old] of Object.entries(TRIALS)) Object.defineProperty(WEAPONS, id, { value: WEAPONS[old], configurable: true });
  await Promise.all(ids.filter((id) => TRIALS[id]).map((id) => loadTrial(id).catch((e) => console.warn(String(e)))));
}
