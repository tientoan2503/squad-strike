import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { F } from '../shared/config.js';
import { HITS, rayPlayer, useHits } from '../shared/hit.js';
import { RANGE, held, sound } from '../dev/hitrange.js';
import { zones } from '../dev/savehit.mjs';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8')), first = read('../dev/hit-first.json');
const fire = (y, f, agent = 'loi') => rayPlayer([0, y, -5], [0, 0, 1], { x: 0, y: 0, z: 0, yaw: 0, f }, agent)?.part;

test('the stored hit zones and the original ones are sound', () => {
  const now = read('../shared/hitbox.json');
  assert.deepEqual(zones(now), now);
  assert.deepEqual(zones({ all: first, own: {} }).all, first);
});
test('zones with missing, wild or unknown parts are refused', () => {
  const book = (change) => { const b = structuredClone({ all: first, own: {} }); change(b); return zones(b); };
  assert.ok(book(() => {}));
  for (const bad of [(b) => { delete b.all.slide; }, (b) => { delete b.all.up.bellyUp; }, (b) => { b.all.up.headR = 9; }, (b) => { b.all.up.headR = null; }, (b) => { b.all.up.legLTall = 0; },
    (b) => { b.own.nobody = {}; }, (b) => { b.own.loi = { rest: first.up }; }, (b) => { b.more = 1; }]) assert.equal(book(bad), null);
  for (const bad of [null, [], {}, 'x']) assert.equal(zones(bad), null);
});
test('any number can go to either end of its slider, whatever the others are', () => {
  for (const at of Object.values(first)) for (const [k, ends] of Object.entries(RANGE)) for (const v of ends) {
    assert.equal(held(k, v), v);
    assert.ok(sound({ ...at, [k]: v }), k);
  }
  assert.deepEqual([held('headR', 9), held('chestUp', -4)], [0.5, 0]);
});
test('a part moved as far as it goes can still be hit', () => {
  const before = structuredClone(HITS);
  try {
    useHits({ all: { ...structuredClone(first), up: { ...first.up, legRSide: 1, legROut: 1.2, legRWide: 1, legRDeep: 1.5 } }, own: {} });
    assert.equal(rayPlayer([1.45, 5, -1.9], [0, -1, 0], { x: 0, y: 0, z: 0, yaw: 0, f: 0 }, 'loi')?.part, 'leg');
  } finally { useHits(before); }
});
test('zones can be moved sideways, and no part takes another along', () => {
  const before = structuredClone(HITS), at = (x, y) => rayPlayer([x, y, -5], [0, 0, 1], { x: 0, y: 0, z: 0, yaw: 0, f: 0 }, 'loi')?.part;
  try {
    useHits({ all: { ...structuredClone(first), up: { ...first.up, headSide: 0.3, armLSide: -0.6, legRSide: 0.5, legRUp: 0.55, legRTall: 0.5 } }, own: {} });
    assert.deepEqual([at(0.4, 1.6), at(-0.1, 1.6), at(-0.6, 1.3), at(-0.3, 1.3), at(0.3, 1.3)], ['head', undefined, 'arm', undefined, 'arm']);
    assert.deepEqual([at(-0.1, 0.2), at(0.1, 0.2), at(0.5, 0.5), at(0.5, 0.2)], ['leg', undefined, 'leg', undefined]);
  } finally { useHits(before); }
});
test('each stance uses its own zones, and an agent can have zones of its own', () => {
  const before = structuredClone(HITS);
  try {
    useHits({ all: structuredClone(first), own: {} });
    assert.deepEqual([1.6, 1.2, 0.9, 0.4].map((y) => fire(y, 0)), ['head', 'chest', 'belly', 'leg']);
    assert.equal(fire(1.6, F.CROUCH), undefined);
    assert.equal(fire(1.1, F.CROUCH), 'head');
    useHits({ all: { ...structuredClone(first), slide: { ...first.slide, headUp: 0.9 } }, own: { voithep: { up: { ...first.up, headUp: 1.85 } } } });
    assert.deepEqual([fire(1.25, F.SLIDE), fire(1.25, F.CROUCH)], [undefined, 'head']);
    assert.deepEqual([fire(1.95, 0), fire(1.95, 0, 'voithep')], [undefined, 'head']);
  } finally { useHits(before); }
});
