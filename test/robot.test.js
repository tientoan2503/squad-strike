import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ARMS } from '../dev/robotrange.js';
import { seat } from '../dev/saverobot.mjs';

test('the arms of the robot keep only numbers within their sliders', () => {
  assert.deepEqual(seat(ARMS.first), ARMS.first);
  assert.ok(seat(JSON.parse(fs.readFileSync(new URL('../dev/robot.json', import.meta.url), 'utf8'))));
  for (const bad of [null, {}, { ...ARMS.first, side: 999 }, { ...ARMS.first, up: 'x' }, { ...ARMS.first, more: 1 }]) assert.equal(seat(bad), null);
});
