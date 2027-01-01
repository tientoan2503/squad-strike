import test from 'node:test';
import assert from 'node:assert/strict';
import { dossier, sound } from '../dev/review.js';
import { GUNS, STEPS, summarise } from '../dev/gunstats.js';
import { match } from '../dev/labmatch.mjs';

const r = match({ agents: ['loi'], guns: ['ar', 'smg', 'ar3'], bots: 8, minutes: 2, skills: false }, 'toscana_blocks', 1e12);

test('the finer counts add up to the rough ones', () => {
  const { guns, fights } = summarise([r], { who: 't' }), sum = (l) => l.reduce((a, b) => a + b, 0);
  for (const g of guns) {
    assert.equal(sum(g.spray.flat().map((t) => t.n)), g.shots.n);
    assert.equal(sum(g.reach.map((t) => t.hit)), g.shots.hit);
    assert.ok(Math.abs(sum(Object.values(g.parts).map((p) => p.dmg)) - g.dmg) < 1);
    assert.equal(sum(Object.values(g.versus).map((v) => v.duels)), g.duels);
    for (const [id, v] of Object.entries(g.versus)) assert.equal(v.won + guns.find((o) => o.id === id).versus[g.id].won, v.duels);
  }
  assert.equal(fights.length, STEPS);
  assert.equal(sum(fights), r.duels.length);
});

test('what Claude reads holds the numbers and no names of people', () => {
  const d = dossier([{ ...r, name: 'Somebody' }], { who: 't' });
  assert.equal(d.empty, false);
  for (const id of ['ar', 'smg', 'ar3']) assert.ok(d.text.includes(`${id} = ${GUNS[id].name}`));
  assert.ok(!d.text.includes('Somebody') && !/undefined|NaN/.test(d.text));
  assert.equal(dossier([r], { who: 'h' }).empty, true);
});

test('only changes that fit a gun as it is are shown', () => {
  const change = (key, to) => ({ key, to, why: '' }), w = GUNS.ar;
  const [g, ...rest] = sound({ guns: [{ id: 'ar', changes: [change('dmg', w.dmg + 1), change('free.up', w.free.up * 0.9), change('dmg', w.dmg * 3), change('name', 1), change('constructor', 1), change('dmg', w.dmg), change('nope.x', 1)] }, { id: 'toString', changes: [] }] }).guns;
  assert.equal(rest.length, 0);
  assert.deepEqual(g.changes.map((c) => [c.key, c.from]), [['dmg', w.dmg], ['free.up', w.free.up]]);
});
