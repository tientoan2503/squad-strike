// What the numbers of a hit zone may be. Shared by the sliders on /dev/ and the script that saves them.

/** Every part but the head, which is a ball. L and R: the player's left and right. */
export const BOXES = ['chest', 'belly', 'legL', 'legR', 'armL', 'armR'];
/** Metres. Where the middle of a part is: Side to the player's right, Up from the feet, Out to the front. Then its whole width, height and depth. No part depends on another. */
const BOX = { Side: [-1, 1], Up: [0, 2.2], Out: [-1.2, 1.2], Wide: [0.04, 1], Tall: [0.04, 1.8], Deep: [0.04, 1.5] };
export const RANGE = {
  headSide: BOX.Side, headUp: BOX.Up, headOut: BOX.Out, headR: [0.05, 0.5],
  ...Object.fromEntries(BOXES.flatMap((b) => Object.entries(BOX).map(([k, r]) => [b + k, r]))),
};
/** `v` kept within what number `key` may be. */
export const held = (key, v) => Math.round(Math.min(RANGE[key][1], Math.max(RANGE[key][0], v)) * 1000) / 1000;
/** True for a full set of sensible numbers. */
export const sound = (set) => !!set && typeof set === 'object' && Object.keys(set).length === Object.keys(RANGE).length
  && Object.entries(RANGE).every(([k, [min, max]]) => Object.hasOwn(set, k) && Number.isFinite(set[k]) && set[k] >= min && set[k] <= max);
