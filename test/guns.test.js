import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../server/hub.js';
import { charge } from '../server/charge.js';
import { AGENTS, PLAYER, ULT } from '../shared/config.js';

/** One person and some bots in a running match, on a fake clock. */
function match(t, mode, bots) {
  let now = 1e6;
  t.mock.method(Date, 'now', () => now);
  const hub = new Hub(), got = [], c = hub.connect({ readyState: 1, send: (s) => got.push(JSON.parse(s)) });
  c.receive({ t: 'join', name: 'A', agent: 'hoaho', mode, map: 'toscana_blocks' });
  const room = [...hub.rooms.values()][0], me = room.humans[0];
  for (let i = 0; i < bots; i++) room.addBot();
  c.receive({ t: 'start' });
  return { c, room, me, got, at: () => now, run: (ms) => { for (const end = now + ms; now < end;) { now += 50; room.enter(); room.tick(now); } } };
}

test('guns only: no skill, ultimate or grenade can be used, whatever a client sends', (t) => {
  const { c, room, me, got } = match(t, 'guns', 1), o = [me.x, me.y + PLAYER.eye, me.z];
  assert.equal(room.mode, 'guns');
  assert.notEqual(me.team, 'none');
  assert.equal(me.nades, 0);
  charge(room, me, ULT.full);
  assert.equal(me.ult, 0);
  me.ult = ULT.full;
  for (let i = 0; i < 4; i++) c.receive({ t: 'skill', i, o, d: [0, 0, -1], k: 1 });
  c.receive({ t: 'nade', o, d: [0, 0, -1] });
  assert.ok(!got.some((m) => m.t === 'skill'));
  assert.equal(room.shots.length + room.ents.length, 0);
});

test('guns only: bots fight and kill with their guns alone, and no orbs grow', (t) => {
  const { room, got, run } = match(t, 'guns', 9), kinds = new Set();
  for (let i = 0; i < 120; i++) { run(1000); for (const e of [...room.ents, ...room.shots]) kinds.add(e.kind); }
  assert.deepEqual([...kinds], []);
  assert.ok(!got.some((m) => m.t === 'skill' || m.t === 'orb'));
  assert.ok([...room.players.values()].some((p) => p.kills > 0));
  assert.ok([...room.players.values()].every((p) => p.ult === 0));
});

test('guns only: traits rest, and come back with the next mode', (t) => {
  const { c, room, me, at } = match(t, 'guns', 1);
  room.enter();
  assert.equal(me.plain, true);
  room.finish(at());
  room.tick(at() + 50);
  c.receive({ t: 'mode', mode: 'tdm' });
  c.receive({ t: 'start' });
  assert.equal(me.plain, false);
  assert.equal(me.nades, AGENTS[me.agent].passive.id === 'bandolier' ? 2 : 1);
});
