import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS } from '../shared/config.js';
import { duel } from './support/duel.js';

test('the score table counts the health really lost, armour included, and starts again with each match', (t) => {
  const { room, p, q, got, run, now: at } = duel(t, 'loi', 'bong'), hp = AGENTS.bong.hp, now = at();
  const rows = () => got('board', 'a').at(-1).ps, row = (x) => rows().find((r) => r[0] === x.id).slice(1);
  room.damage(q, p, 30, 'ar', false, now);
  assert.deepEqual([p.dealt, p.taken, q.dealt, q.taken], [30, 0, 0, 30]);
  Object.assign(q, { armor: 20, armorUntil: Infinity });
  room.damage(q, p, 50, 'ar', false, now);
  assert.equal(p.dealt, 80);
  // Far more than was left: only what was left counts
  room.damage(q, p, 9999, 'ar', false, now);
  assert.equal(p.dealt, hp + 20);
  assert.equal(q.taken, hp + 20);
  assert.deepEqual(row(p), [1, 0, 0, hp + 20, 0], 'a kill sends the table at once');
  // What one does to oneself is taken, not dealt
  room.damage(p, p, 25, 'nade', false, now);
  assert.deepEqual([p.dealt, p.taken], [hp + 20, 25]);
  run(1200);
  assert.deepEqual(row(p), [1, 0, 0, hp + 20, 25], 'damage alone follows within about a second');
  const sent = () => got('board', 'a').length, before = sent();
  run(3000);
  assert.equal(sent(), before, 'and nothing is sent while nobody is hurt');
  room.finish(at());
  run(100);
  room.start();
  assert.deepEqual([p.dealt, p.taken, q.dealt, q.taken], [0, 0, 0, 0]);
});
