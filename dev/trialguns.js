// Guns on trial: the one each would replace, its name, and the numbers in which it differs from that one. Scored by dev/balance.mjs.
// Used by the pages (dev/trials.ts), by the game on the dev server (src/weapons/guns.ts) and by that server (server/debug.js).
// Names: L for the maker, Luke, a letter that belongs to that one gun, and its build, which starts at 1 and goes up by anything from 1 to 10 with every change asked for to that same gun, until it goes into the game under the name it has then.
import { WEAPONS } from '../shared/config.js';

const GUNS = {
  ar2: { like: 'ar', name: 'LR-11', dmg: 26, rpm: 580, bloom: 0.012, up: 0.0115, side: 0.005, range: 65, draw: 0.3, aim: 0.15, free: { up: 0.54, side: 0.08 }, held: 0.42, jolt: 0.22, low: 1.1 },
  ar3: { like: 'ar', name: 'LA-15', dmg: 30, rpm: 570, reload: 2.2, up: 0.02, side: 0.009, range: 50, free: { up: 0.4, side: 0.13 }, held: 0.6, jolt: 0.36, low: 0.95 },
  smg2: { like: 'smg', name: 'LS-20', dmg: 18, rpm: 1100, mag: 40, reload: 1.8, spread: 0.01, bloom: 0.024, up: 0.0088, range: 24, draw: 0.17, aim: 0.085, free: { up: 0.56, side: 0.12 }, held: 0.58, jolt: 0.14, low: 0.8 },
};
/** What a gun on trial would replace, by its id. */
export const TRIALS = Object.fromEntries(Object.entries(GUNS).map(([id, g]) => [id, g.like]));
/** All their numbers, by id. Made when this file is read, before a page may put one of them in the place of another gun. */
export const NUMBERS = Object.fromEntries(Object.entries(GUNS).map(([id, { like, ...own }]) => [id, { ...WEAPONS[like], ...own }]));
