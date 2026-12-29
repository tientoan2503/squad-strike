import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VIEWS } from '../dev/camrange.js';
import { seats } from '../dev/savecamera.mjs';

test('the stored places of the camera are sound, and wild ones are refused', () => {
  const now = JSON.parse(fs.readFileSync(new URL('../src/camera.json', import.meta.url), 'utf8'));
  assert.deepEqual(seats(now), now);
  assert.deepEqual(seats(VIEWS.first), VIEWS.first);
  const but = (change) => { const b = structuredClone(VIEWS.first); change(b); return seats(b); };
  for (const bad of [(b) => { delete b.aim; }, (b) => { delete b.hip.up; }, (b) => { b.hip.back = 99; }, (b) => { b.hip.side = null; }, (b) => { b.more = {}; }, (b) => { b.hip.more = 1; }]) assert.equal(but(bad), null);
  for (const bad of [null, [], {}, 'x']) assert.equal(seats(bad), null);
});
