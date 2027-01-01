// The maps. Every solid is an axis-aligned box: the server collides with these, and Blender (art/) builds
// detailed models around the very same boxes, so what you see is what you hit.
//
// box fields: min, max, k (what it is made of or which model fills it; empty means a decor model covers it), plus options.
// decor: models nobody collides with. lamps: lights baked into the map. places: names of areas, for the HUD.
// test: a place to try things in, which players do not find among the maps.
// A map is a plan in maps/, turned into boxes and decor by maps/town.js.

import { cloister } from './maps/cloister.js';
import { dunes } from './maps/dunes.js';
import { lagoon } from './maps/lagoon.js';
import { medina } from './maps/medina.js';
import { rift } from './maps/rift.js';
import { toscana, toscanaBlocks } from './maps/toscana.js';
import { yard } from './maps/yard.js';

export const MAPS = Object.fromEntries([dunes(), toscana(), toscanaBlocks(), medina(), lagoon(), cloister(), rift(), yard()].map((m) => [m.id, m]));
export const MAP_IDS = Object.keys(MAPS);
