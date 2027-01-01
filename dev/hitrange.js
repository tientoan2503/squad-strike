// What the numbers of a hit zone may be. Shared by the sliders on /dev/ and the script that saves them.
import { BOXES, LIMBS } from '../shared/hit.js';

/** Metres. Side to the player's right, Up from the feet, Out to the front. A box has its middle, whole width, height and depth; a rod both its ends, 2 being the one farther from the trunk, and how thick it is from the middle. No part depends on another. */
const PLACE = { Side: [-1, 1], Up: [0, 2.2], Out: [-1.2, 1.2] };
const BOX = { ...PLACE, Wide: [0.04, 1], Tall: [0.04, 1.8], Deep: [0.04, 1.5] }, ROD = { ...PLACE, Side2: PLACE.Side, Up2: PLACE.Up, Out2: PLACE.Out, R: [0.02, 0.3] };
const rows = (parts, sizes) => Object.fromEntries(parts.flatMap((b) => Object.entries(sizes).map(([k, r]) => [b + k, r])));
export const RANGE = { headSide: PLACE.Side, headUp: PLACE.Up, headOut: PLACE.Out, headR: [0.05, 0.5], ...rows(BOXES, BOX), ...rows(LIMBS, ROD) };
/** `v` kept within what number `key` may be. */
export const held = (key, v) => Math.round(Math.min(RANGE[key][1], Math.max(RANGE[key][0], v)) * 1000) / 1000;
/** True for a full set of sensible numbers. */
export const sound = (set) => !!set && typeof set === 'object' && Object.keys(set).length === Object.keys(RANGE).length
  && Object.entries(RANGE).every(([k, [min, max]]) => Object.hasOwn(set, k) && Number.isFinite(set[k]) && set[k] >= min && set[k] <= max);
