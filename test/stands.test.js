import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { AGENTS } from '../shared/config.js';
import { STANDS, chosen } from '../dev/savestand.mjs';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));

test('an agent can be given its own stances, and let go again', () => {
  const book = chosen({ agent: 'loi', stands: ['restBack', 'rest', 'rest'] }, { sen: ['rest'] });
  assert.deepEqual(book, { sen: ['rest'], loi: ['rest', 'restBack'] });
  assert.deepEqual(chosen({ agent: 'loi', stands: [] }, book), { sen: ['rest'] });
});
test('unknown agents and stances are refused', () => {
  for (const m of [null, {}, { agent: 'nobody', stands: ['rest'] }, { agent: 'toString', stands: ['rest'] }, { agent: 'loi' }, { agent: 'loi', stands: 'rest' }, { agent: 'loi', stands: ['rest', 'run'] }]) assert.equal(chosen(m, {}), null);
});
test('the stored stances exist', () => {
  const poses = read('../src/pose.json');
  for (const s of STANDS) assert.ok(poses.all[s], s);
  for (const [a, list] of Object.entries(read('../src/stands.json'))) assert.ok(Object.hasOwn(AGENTS, a) && list.length && list.every((s) => STANDS.includes(s)), a);
});
