import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../server/hub.js';
import { AGENTS, TURN } from '../shared/config.js';

/** One person and some bots in a running match, on a fake clock. */
function match(t, { mode = 'tdm', bots = 0 } = {}) {
  let now = 1e6;
  t.mock.method(Date, 'now', () => now);
  const hub = new Hub(), got = [], c = hub.connect({ readyState: 1, send: (s) => got.push(JSON.parse(s)) });
  c.receive({ t: 'join', name: 'A', agent: 'loi', mode, map: 'rift' });
  const room = [...hub.rooms.values()][0], me = room.humans[0];
  for (let i = 0; i < bots; i++) room.addBot();
  c.receive({ t: 'start' });
  if (mode === 'squad') room.settle(now);
  const sides = () => ['red', 'blue'].map((k) => [...room.players.values()].filter((p) => p.team === k).length);
  return { room, me, got, sides, at: () => now, wait: (ms) => { now += ms; }, go: (team = me.team === 'red' ? 'blue' : 'red') => c.receive({ t: 'team', team }) };
}

test('changing sides in a match: a bot goes the other way and both stand in their new bases', (t) => {
  const { room, me, go, sides, got, at } = match(t, { bots: 5 }), was = me.team, before = sides();
  const mine = room.deploy(me, 'smoke', { x: 0, y: 0, z: 0 }, 9, at());
  got.length = 0;
  go();
  assert.notEqual(me.team, was);
  assert.deepEqual(sides(), before);
  assert.ok(me.alive && me.deaths === 0 && !room.ents.includes(mine));
  // Blue lives where x - z is small
  for (const p of room.players.values()) assert.equal(p.x - p.z < 0, p.team === 'blue');
  // The new sides are known before anyone appears
  assert.ok(got.findIndex((m) => m.t === 'pu') < got.findIndex((m) => m.t === 'spawn') && got.some((m) => m.t === 'ents'));
});

test('no way out of a fight, and not again and again', (t) => {
  const { me, go, got, at, wait } = match(t, { bots: 3 }), was = me.team;
  me.hurtAt = at();
  go();
  assert.ok(me.team === was && got.at(-1).t === 'stay');
  wait(TURN.calm);
  go();
  assert.notEqual(me.team, was);
  go();
  assert.ok(me.team !== was && got.at(-1).t === 'stay');
  wait(TURN.again);
  go();
  assert.equal(me.team, was);
});

test('whoever is dead waits as before, and the smaller side takes people without a trade', (t) => {
  const { room, me, go, at, sides } = match(t, { bots: 3 }), was = me.team;
  room.kill(me, me, 'ar', false, at());
  const due = me.respawnAt;
  go();
  assert.ok(me.team !== was && !me.alive && me.respawnAt === due);
  // Three against one: the one side has room
  const other = [...room.players.values()].find((p) => p.bot && p.team !== me.team);
  other.team = me.team;
  me.turnAt = 0;
  assert.deepEqual([...sides()].sort(), [1, 3]);
  go();
  assert.deepEqual(sides(), [2, 2]);
});

test('without a bot to trade with, or in a free-for-all, everyone stays', (t) => {
  const { room, me, go, got } = match(t, { bots: 1 }), was = me.team;
  for (const p of room.players.values()) p.bot = false;
  go();
  assert.ok(me.team === was && got.at(-1).t === 'stay');
  const ffa = match(t, { mode: 'ffa', bots: 2 });
  ffa.go('red');
  assert.equal(ffa.me.team, 'none');
});

test('in a full squad each team keeps one of every role', (t) => {
  const { room, me, go } = match(t, { mode: 'squad' }), was = me.team;
  go();
  assert.notEqual(me.team, was);
  for (const k of ['red', 'blue']) assert.equal(new Set([...room.players.values()].filter((p) => p.team === k).map((p) => AGENTS[p.next].role)).size, 5);
});
