import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { AGENTS } from '../shared/config.js';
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

test('a skin takes the picture of the arms along', () => {
  const r = apply({ do: 'save', agent: 'loi', name: 'A', image, arm: image }, empty);
  assert.equal(r.arm.toString('base64'), image);
  assert.equal(apply({ do: 'save', agent: 'loi', name: 'A', image, arm: 'AAAA' }, empty), 'Ảnh không hợp lệ');
});

test('every agent has a picture for the arms everybody shares', () => {
  for (const id in AGENTS) assert.ok(fs.existsSync(new URL(`../public/agents/${id}_arm.webp`, import.meta.url)), `${id}: add a line to LOOKS in art/arms.py and run it`);
  const raw = zlib.gunzipSync(Buffer.from(JSON.parse(fs.readFileSync(new URL('../public/agents/arms.json', import.meta.url), 'utf8')).join(''), 'base64')), size = raw.readUInt32LE(0), { bones, joints, near } = JSON.parse(raw.subarray(4, 4 + size));
  assert.deepEqual([...bones].sort(), ['upper', 'elbow', 'fore', 'wrist', 'hand'].flatMap((b) => [b + 0, b + 1]).sort());
  // Both arms are alike, so what fits one shoulder fits the other.
  for (const n of ['shoulder', 'elbow', 'wrist']) assert.deepEqual(joints[n][0], [-joints[n][1][0], ...joints[n][1].slice(1)]);
  const w = raw.subarray(4 + size + near.w[0], 4 + size + near.w[0] + near.w[1]);
  for (let v = 0; v < near.verts; v++) assert.equal(w[v * 4] + w[v * 4 + 1] + w[v * 4 + 2] + w[v * 4 + 3], 255);
});

test('the slimmer arms fit wherever the shared ones do', () => {
  const [all, slim] = ['arms', 'arms_f'].map((f) => {
    const raw = zlib.gunzipSync(Buffer.from(JSON.parse(fs.readFileSync(new URL(`../public/agents/${f}.json`, import.meta.url), 'utf8')).join(''), 'base64')), size = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + size));
    const part = (k, bytes) => raw.subarray(4 + size + head.near[k][0], 4 + size + head.near[k][0] + head.near[k][1] * bytes);
    return { head, part };
  });
  assert.deepEqual(slim.head.bones, all.head.bones);
  assert.deepEqual(slim.head.joints, all.head.joints);
  for (const [k, bytes] of [['uv', 2], ['b', 1], ['w', 1], ['i', 2]]) assert.ok(slim.part(k, bytes).equals(all.part(k, bytes)), k);
});
