import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { apply } from '../dev/saveskin.mjs';

const image = Buffer.from('RIFF0000WEBPVP8 ', 'latin1').toString('base64'), empty = { use: {}, list: {} };

test('a skin is saved under its name, used, overwritten and dropped', () => {
  const a = apply({ do: 'save', agent: 'loi', name: ' Đỏ rực ', image }, empty);
  assert.deepEqual(a.book.list, { loi: [{ id: 'do-ruc', name: 'Đỏ rực' }] });
  assert.equal(a.write, 'loi-do-ruc.webp');
  assert.deepEqual(empty, { use: {}, list: {} });
  const b = apply({ do: 'save', agent: 'loi', name: 'Do ruc!', image }, a.book);
  assert.equal(b.write, 'loi-do-ruc-2.webp');
  assert.equal(apply({ do: 'save', agent: 'loi', id: 'do-ruc', image }, a.book).write, 'loi-do-ruc.webp');
  const c = apply({ do: 'use', agent: 'loi', id: 'do-ruc' }, a.book);
  assert.deepEqual(c.book.use, { loi: 'do-ruc' });
  assert.deepEqual(apply({ do: 'use', agent: 'loi', id: '' }, c.book).book.use, {});
  const d = apply({ do: 'drop', agent: 'loi', id: 'do-ruc' }, c.book);
  assert.deepEqual(d, { book: empty, drop: 'loi-do-ruc.webp' });
});

test('nothing outside the list of skins can be written or dropped', () => {
  const book = { use: {}, list: { loi: [{ id: 'a', name: 'A' }] } };
  for (const bad of [null, {}, { do: 'save', agent: 'x', name: 'A', image }, { do: 'save', agent: '../loi', name: 'A', image }, { do: 'save', agent: 'loi', name: ' ', image }, { do: 'save', agent: 'loi', name: 'A', image },
    { do: 'save', agent: 'loi', name: 'B', image: 'AAAA' }, { do: 'save', agent: 'loi', name: 'B' }, { do: 'save', agent: 'loi', id: '../../x', image }, { do: 'use', agent: 'loi', id: 'b' }, { do: 'drop', agent: 'loi', id: '../a' }, { do: 'drop', agent: 'loi' }, { do: 'other', agent: 'loi' }]) assert.equal(typeof apply(bad, book), 'string');
});

test('every skin in the list has its picture', () => {
  const book = JSON.parse(fs.readFileSync(new URL('../src/skins.json', import.meta.url), 'utf8'));
  for (const [agent, list] of Object.entries(book.list)) for (const s of list) assert.ok(fs.existsSync(new URL(`../public/agents/skins/${agent}-${s.id}.webp`, import.meta.url)), `${agent} ${s.id}`);
  for (const [agent, id] of Object.entries(book.use)) assert.ok(book.list[agent]?.some((s) => s.id === id));
});
