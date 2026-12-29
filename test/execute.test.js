import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AGENTS } from '../shared/config.js';
import { ACTIONS, EXECUTIONS, FIRST, STEPS, clock, moments, tidyTimes, timesOf } from '../shared/execute.js';

test('the stored times are sound, and wild ones are refused', () => {
  const now = JSON.parse(fs.readFileSync(new URL('../shared/execute.json', import.meta.url), 'utf8')), first = { all: { 1: FIRST }, own: {} };
  assert.deepEqual(tidyTimes(now), now);
  assert.ok(Object.keys(now.own).every((id) => AGENTS[id]));
  assert.deepEqual(tidyTimes({ ...first, own: { loi: { 1: FIRST }, bong: {} } }), { ...first, own: { loi: { 1: FIRST } } });
  const but = (change) => { const b = structuredClone({ ...first, own: { loi: { 1: FIRST } } }); change(b); return tidyTimes(b); };
  for (const bad of [(b) => { delete b.all[1]; }, (b) => { delete b.all[1].stab; }, (b) => { b.all[1].stab = 9; }, (b) => { b.own.loi[1].hold = null; }, (b) => { b.own.loi[7] = FIRST; }, (b) => { b.all[1].more = 1; }, (b) => { b.more = 1; }, (b) => { delete b.own; }]) assert.equal(but(bad), null);
  for (const bad of [null, [], {}, 'x']) assert.equal(tidyTimes(bad), null);
});

test('the clock of the motion goes forward without a jump, whatever the times', () => {
  const least = Object.fromEntries([...STEPS.map((s) => [s.id, s.min]), ['linger', 0]]), most = Object.fromEntries([...STEPS.map((s) => [s.id, s.max]), ['linger', 0.5]]);
  for (const times of [FIRST, least, most]) {
    const { struck, free, view, done } = moments(times);
    assert.ok(0 < struck && struck < free && free < view && view <= done);
    assert.ok(Math.abs(clock(struck, times) - 0.65) < 1e-9 && Math.abs(clock(free, times) - 0.76) < 1e-9);
    assert.equal(clock(done + 1, times), STEPS.at(-1).at);
    assert.equal(clock(0, times), 0);
    for (let t = 0, last = 0; t < done; t += 0.001) { const c = clock(t, times); assert.ok(c >= last && c - last < 0.02, `${t}: ${last} -> ${c}`); last = c; }
  }
  // As it was made, the two clocks are the same.
  for (const t of [0.1, 0.5, 0.7, 1.1]) assert.ok(Math.abs(clock(t, FIRST) - t) < 1e-9);
});

test('an agent without times of its own takes those of everyone', () => {
  for (const id of Object.keys(AGENTS)) for (const a of Object.keys(ACTIONS)) assert.equal(timesOf(id, a), EXECUTIONS.own[id]?.[a] ?? EXECUTIONS.all[a]);
});
