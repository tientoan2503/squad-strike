// Everybody the pages of /dev/ can show, in the groups of the picker (dev/picker.ts).
// Somebody new in the game shows up by themselves, under their role. Somebody on trial with the bones of a person goes into NEW in dev/trials.ts,
// anything else (a machine, a cat) into GUESTS below. A picture for the picker comes from /dev/faces.html?agent=<id>.
import { AGENTS, ROLES } from '../src/core/defs';
import { MEOWCHANIC } from './meowchanic.js';
import { CAST, onTrial } from './trials';

export interface Entry { id: string; name: string; group: string; face: string; /** More words to find them by. */ tags?: string }

/** Those who are no soldiers: no guns, stances or hit zones of the game. forms: all they can be, each built and moved in dev/guests.ts; the first has the id of the character. */
export const GUESTS: Record<string, { name: string; tags: string; forms: Record<string, string> }> = {
  robot: { name: MEOWCHANIC.name, tags: 'tuna can robot mech máy khoang lái mèo meo phi công cat pilot cờ lê', forms: { robot: `Lái ${MEOWCHANIC.robot}`, meo: 'Mèo đi bộ' } },
};
/** Whose form this is, if it is one of theirs. */
export const guestOf = (id: string) => Object.keys(GUESTS).find((g) => Object.hasOwn(GUESTS[g].forms, id));
export const isGuest = (id: string) => !!guestOf(id);

/** Who can be chosen in the game, by role. */
export const PLAYERS: Entry[] = Object.entries(ROLES).flatMap(([role, { name: group }]) =>
  Object.entries(AGENTS).filter(([, a]) => a.role === role).map(([id, a]) => ({ id, name: a.name, group, face: `/agents/${id}_face.webp` })));
export const ROSTER: Entry[] = [
  ...PLAYERS,
  ...Object.keys(CAST).filter(onTrial).map((id) => ({ id, name: CAST[id].name, group: 'Đang thử', face: `/agents/${id}_face.webp` })),
  ...Object.entries(GUESTS).map(([id, { name, tags }]) => ({ id, name, tags, group: 'Đang thử', face: `/dev/cast/${id}.webp` })),
];
