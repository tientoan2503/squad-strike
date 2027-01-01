import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONES, rod, strike } from '../dev/cathit.js';
import { PARTS } from '../shared/config.js';

test('a shot meets a rod on its side, on its ends, or not at all', () => {
  const a = [0, 0, 0], b = [0, 1, 0];
  assert.ok(Math.abs(rod([0, 0.5, -5], [0, 0, 1], a, b, 0.2) - 4.8) < 1e-9);
  assert.ok(Math.abs(rod([0, 5, 0], [0, -1, 0], a, b, 0.2) - 3.8) < 1e-9);
  assert.equal(rod([0.3, 0.5, -5], [0, 0, 1], a, b, 0.2), -1);
  assert.equal(rod([0, 0.5, 5], [0, 0, 1], a, b, 0.2), -1);
});
test('the cat has the parts of a person, and the nearest one counts', () => {
  assert.deepEqual([...new Set(ZONES.map((z) => z.part))].sort(), Object.keys(PARTS).sort());
  const at = (y) => strike([0, y, 5], [0, 0, -1], ZONES)?.part;
  assert.equal(at(0.27), 'head'); assert.equal(at(0.12), 'chest'); assert.equal(at(0.06), 'belly'); assert.equal(at(0.5), undefined);
  assert.equal(strike([0, 0.12, 5], [0, 0, -1], ZONES, 1), null);
});
test('nothing gets between the zones from the head down to the belly', () => {
  for (let y = 0.02; y < 0.33; y += 0.01) assert.ok(strike([0, y, 5], [0, 0, -1], ZONES), y.toFixed(2));
});
