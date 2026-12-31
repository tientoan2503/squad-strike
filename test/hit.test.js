import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { AGENTS, F, PARTS } from '../shared/config.js';
import { HITS, bodyOf, rayPlayer, useHits } from '../shared/hit.js';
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
  for (const bad of [(b) => { delete b.all.slide; }, (b) => { delete b.all.idle.bellyUp; }, (b) => { b.all.idle.headR = 9; }, (b) => { b.all.idle.headR = null; }, (b) => { b.all.idle.shinLR = 0; },
    (b) => { b.own.nobody = {}; }, (b) => { b.own.loi = { rest: first.idle }; }, (b) => { b.more = 1; }]) assert.equal(book(bad), null);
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
    useHits({ all: { ...structuredClone(first), idle: { ...first.idle, shinRSide: 1, shinROut: 1.2, shinRSide2: 1, shinROut2: 1.2, shinRR: 0.3 } }, own: {} });
    assert.equal(rayPlayer([1.25, 5, -1.25], [0, -1, 0], { x: 0, y: 0, z: 0, yaw: 0, f: 0 }, 'loi')?.part, 'shin');
  } finally { useHits(before); }
});
test('zones can be moved sideways, and no part takes another along', () => {
  const before = structuredClone(HITS), at = (x, y) => rayPlayer([x, y, -5], [0, 0, 1], { x: 0, y: 0, z: 0, yaw: 0, f: 0 }, 'loi')?.part;
  try {
    useHits({ all: { ...structuredClone(first), idle: { ...first.idle, headSide: 0.4, foreLSide: -0.7, foreLUp: 1.3, foreLSide2: -0.7, foreLUp2: 1.3, shinRSide: 0.6, shinRUp: 0.7, shinRSide2: 0.6, shinRUp2: 0.4 } }, own: {} });
    assert.deepEqual([at(0.45, 1.6), at(-0.1, 1.6), at(-0.7, 1.3), at(-0.55, 1.3)], ['head', undefined, 'fore', undefined]);
    assert.deepEqual([at(first.idle.shinLSide2, 0.25), at(first.idle.shinRSide2, 0.25), at(0.6, 0.5), at(0.6, 0.2)], ['shin', undefined, 'shin', undefined]);
  } finally { useHits(before); }
});
test('each stance uses its own zones, and an agent can have zones of its own', () => {
  const before = structuredClone(HITS);
  try {
    useHits({ all: structuredClone(first), own: {} });
    assert.deepEqual([1.6, 1.2, 0.9, 0.4].map((y) => fire(y, 0)).slice(0, 3), ['head', 'chest', 'belly']);
    assert.equal(fire(1.6, F.CROUCH), undefined);
    const { headUp } = first.crouch;
    assert.equal(fire(headUp, F.CROUCH), 'head');
    useHits({ all: { ...structuredClone(first), slide: { ...first.slide, headUp: 0.7 } }, own: { voithep: { idle: { ...first.idle, headUp: 1.85 } } } });
    assert.deepEqual([fire(headUp, F.SLIDE), fire(headUp, F.CROUCH)], [undefined, 'head']);
    assert.deepEqual([fire(1.95, 0), fire(1.95, 0, 'voithep')], [undefined, 'head']);
  } finally { useHits(before); }
});
test('every part of the body can be hit and has its own share of the damage', () => {
  const body = bodyOf('loi', { f: 0 }), parts = [...body.boxes, ...body.legs, ...body.arms].map(([name]) => name);
  assert.deepEqual([...new Set(['head', ...parts])].sort(), Object.keys(PARTS).sort());
  for (const id in AGENTS) {
    const seen = new Set();
    // From in front, from behind and from both sides.
    for (const [o, d] of [[(a, y) => [a, y, -5], [0, 0, 1]], [(a, y) => [a, y, 5], [0, 0, -1]], [(a, y) => [-5, y, a], [1, 0, 0]], [(a, y) => [5, y, a], [-1, 0, 0]]]) {
      for (let a = -0.6; a <= 0.6; a += 0.03) for (let y = 0.05; y < 1.9; y += 0.03) seen.add(rayPlayer(o(a, y), d, { x: 0, y: 0, z: 0, yaw: 0, f: 0 }, id)?.part);
    }
    for (const part in PARTS) assert.ok(seen.has(part), `${id}: no bullet reaches the ${part}`);
  }
});
