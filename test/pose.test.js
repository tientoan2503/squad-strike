import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checked } from '../dev/savepose.mjs';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));

test('only full sets of sensible numbers are saved, for everyone and for known agents', () => {
  const all = { idle: { a: 1, b: 2 }, ads: { a: 3, b: 0 } }, now = { all, own: {} };
  assert.deepEqual(JSON.parse(checked({ own: { loi: { ads: { b: 0.12345, a: 0 } }, sen: {} }, all }, now)), { all, own: { loi: { ads: { a: 0, b: 0.123 } } } });
  for (const bad of [null, 'x', {}, { all }, { all: { idle: all.idle }, own: {} }, { all: { ...all, ads: { a: 1 } }, own: {} }, { all: { ...all, ads: { a: 1, b: 99 } }, own: {} },
    { all, own: [] }, { all, own: { nobody: {} } }, { all, own: { loi: { fly: all.idle } } }, { all, own: { loi: { ads: { a: 1, b: '2' } } } }, { all, own: { loi: null } }]) assert.equal(checked(bad, now), null);
});

test('the stored poses are valid, and the first numbers cover every part', () => {
  const now = read('../src/pose.json'), first = read('../dev/pose-first.json');
  assert.ok(checked(now, now));
  assert.ok(checked({ all: first, own: {} }, now));
});
