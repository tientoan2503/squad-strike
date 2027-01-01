import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as debug from '../server/debug.js';
import { F } from '../shared/config.js';
import { HITS, VAULTS, bodyOf } from '../shared/hit.js';
import { trialZones } from '../dev/savehit.mjs';
import { poseSum } from '../dev/posesum.js';
import { AIR, LENGTH, STAND, zonesAt } from '../dev/siuuclock.js';
import { duel } from './support/duel.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
/** Số 7 and somebody who shoots at him, on the dev server. */
const pitch = (t) => {
  const g = duel(t, 'loi', 'so7');
  const run = (ms) => { for (let i = 0; i < ms; i += 50) { debug.tend(g.room, g.now() + 50); g.run(50); } };
  return { ...g, run, say: (at) => debug.command(g.room, g.q, { do: 'siuu', at }, g.now()), hurt: (by = g.p, n = 30) => { const was = g.q.hp; g.room.damage(g.q, by, n, by === g.q ? 'fall' : 'ar', false, g.now()); return was - g.q.hp; } };
};

test('those on trial have hit zones of their own, kept out of the files of the game', () => {
  assert.ok(trialZones(read('../dev/hit-trials.json')));
  const poses = read('../src/pose.json');
  for (const id of ['so7', 'so10']) {
    for (const [m, sum] of Object.entries(VAULTS[id].from)) assert.equal(sum, poseSum(poses, id, m), `${id} ${m}: the pose has changed. Measure again on /dev/, tab "Vùng trúng đạn"`);
    assert.ok(HITS.own[id] && !read('../shared/hitbox.json').own[id] && !read('../shared/hitvault.json')[id] && !Object.keys(VAULTS).includes(id));
  }
  // Number 10 is the shorter one, and so are his zones, though his head is the larger for his size: its top lies lower too.
  for (const f of [0, F.CROUCH]) { const [seven, ten] = ['so7', 'so10'].map((id) => bodyOf(id, { f, pitch: 0 }).head); assert.ok(ten.at[1] < seven.at[1] - 0.1 && ten.at[1] + ten.r < seven.at[1] + seven.r - 0.1); }
});
test('the zones go through the celebration without a jump and end where the usual ones are', () => {
  const at = (t) => bodyOf('so7', { f: 0, over: zonesAt(t), pitch: 0.5 }), rest = bodyOf('so7', { f: 0, pitch: 0.5 });
  for (const t of [0, LENGTH]) at(t).head.at.forEach((v, i) => assert.ok(Math.abs(v - rest.head.at[i]) < 1e-9));
  for (let t = 0; t < LENGTH; t += 0.01) assert.ok(Math.hypot(...at(t + 0.01).head.at.map((v, i) => v - at(t).head.at[i])) < 0.05, `${t}`);
  // Hands above the head in the air, down beside the hips on the ground.
  const hands = (t) => at(t).arms.filter(([part]) => part === 'fore').map((l) => l[2][1]);
  assert.ok(hands(0.4).every((y) => y > at(0.4).head.at[1]) && hands(1.3).every((y) => y < 1.2));
});
test('nothing hurts him while he celebrates, and everything does afterwards', (t) => {
  const g = pitch(t), { q } = g;
  assert.equal(g.hurt(), 30);
  g.say('up');
  g.run(400);
  assert.deepEqual([g.hurt(), g.hurt(q)], [0, 0]);
  assert.ok(q.over.as === 'siuuu' && q.hist.at(-1).over === q.over);
  g.say('down');
  g.run(AIR * 1000);
  // A bullet still meets him.
  assert.ok(g.room.foes(g.p, g.now() - 25).find(([x]) => x === q)[1].over.as === 'siuuu');
  assert.deepEqual([g.hurt(), g.hurt(q)], [0, 0]);
  g.run((STAND - 0.1) * 1000);
  assert.equal(g.hurt(), 0, 'his own clock may be a little behind');
  g.run(600);
  assert.deepEqual([q.over, q.cheat], [null, {}]);
  assert.deepEqual([g.hurt(), g.hurt(q, 10)], [30, 10]);
});
test('it ends when he breaks it off, does not last forever, and is his alone', (t) => {
  const g = pitch(t), { q, p } = g;
  g.say('up');
  g.run(200);
  g.say('off');
  assert.equal(g.hurt(), 30);
  g.say('up');
  g.run(5200);
  assert.deepEqual([q.cheat, g.hurt()], [{}, 30], 'never told that he landed');
  debug.command(g.room, p, { do: 'siuu', at: 'up' }, g.now());
  assert.deepEqual(p.cheat, {});
});
