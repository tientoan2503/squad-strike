import test from 'node:test';
import assert from 'node:assert/strict';
import { duel } from './support/duel.js';
import { order } from '../dev/lab.js';
import { match } from '../dev/labmatch.mjs';
import { GUNS, bandOf, range, summarise, version } from '../dev/gunstats.js';
import { told, watch } from '../dev/monitor.js';
import { AGENTS, WEAPONS } from '../shared/config.js';

test('the monitor counts shots, hits and duels without changing them', (t) => {
  const d = duel(t, 'loi', 'loi', 10), kept = [];
  watch(d.room, d.now(), (r) => kept.push(r));
  told(d.p, { a: 1, h: 0 });
  for (let i = 0; i < 12 && d.q.alive; i++) d.fire(d.p, -0.03);
  assert.equal(d.q.alive, false);
  // Away from everybody: counts as a bullet, not as a miss.
  d.p.yaw = Math.PI / 2;
  const fired = WEAPONS.ar.mag - d.p.ammo[0];
  d.fire(d.p);
  d.room.phase = 'end';
  watch(d.room, d.now());
  const [g] = summarise(kept.slice(-1)).guns.filter((x) => x.id === 'ar');
  assert.deepEqual([g.shots.n, g.shots.hit, g.all, g.kills, g.deaths], [fired, fired, fired + 1, 1, 1]);
  assert.equal(g.sits[0].n, fired);
  assert.equal(g.dmg, AGENTS.loi.hp);
  // The same gun on both sides: how long it took counts, who won does not.
  assert.deepEqual([g.fights, g.duels], [1, 0]);
  assert.ok(g.ttk > 0);
});

test('a refused shot is not counted', (t) => {
  const d = duel(t, 'loi'), kept = [];
  watch(d.room, d.now(), (r) => kept.push(r));
  d.fire(d.p);
  d.p.ammo = [0, 0];
  d.fire(d.p);
  d.room.phase = 'end';
  watch(d.room, d.now());
  assert.equal(summarise(kept).guns[0].all, 1);
});

test('numbers changed since make old counts stale', () => {
  const row = (v) => ({ use: [], duels: [], shots: [['ar', v, 'h', 1, 0, 0, -1, 0, 5, 2, 1]] });
  const old = row('x'), now = row(version(GUNS.ar));
  assert.equal(summarise([old, now]).guns[0].all, 5);
  assert.equal(summarise([old, now], { old: true }).guns[0].all, 10);
  assert.equal(version({ ...GUNS.ar, name: 'X' }), version(GUNS.ar));
});

test('bands and margins', () => {
  assert.deepEqual([3, 6, 7, 30, 80].map(bandOf), [0, 0, 1, 3, 4]);
  const [lo, hi] = range(50, 100);
  assert.ok(lo > 39 && lo < 41 && hi > 59 && hi < 61);
});

test('test bots fight with the guns and characters asked for, and the clock is given back', () => {
  const clock = Date.now, r = match({ agents: ['loi', 'bang'].filter((a) => AGENTS[a]), guns: ['smg', 'ar3'], bots: 8, minutes: 2, skills: false }, 'toscana_blocks', 1e12);
  assert.equal(Date.now, clock);
  const s = summarise([r], { who: 't' });
  assert.deepEqual(s.guns.map((g) => g.id).sort(), ['ar3', 'smg']);
  assert.ok(s.guns.every((g) => g.shots.hit > 0 && g.shots.hit < g.shots.n));
  assert.ok(s.guns.reduce((n, g) => n + g.kills, 0) > 5);
  assert.equal(summarise([r], { who: 'h' }).guns.length, 0);
  // With people of one kind, skills stay out of it.
  assert.equal(r.mode, 'guns');
});

test('only sound orders reach the test bots', () => {
  const good = { agents: ['loi'], guns: ['ar', 'ar2'], maps: ['toscana_blocks'], bots: 10, minutes: 5, matches: 4, skills: true };
  assert.ok(order(good));
  assert.ok(order({ ...good, guns: [] }));
  for (const bad of [{ agents: [] }, { agents: ['toString'] }, { guns: ['beam'] }, { maps: ['../x'] }, { bots: 99 }, { minutes: 1.5 }, { matches: 1e9 }]) assert.equal(order({ ...good, ...bad }), null, JSON.stringify(bad));
});
