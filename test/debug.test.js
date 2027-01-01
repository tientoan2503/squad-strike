import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../server/hub.js';
import * as debug from '../server/debug.js';
import { AGENTS, WEAPONS } from '../shared/config.js';

/** One person against three bots, on a fake clock. */
function match(t, options) {
  let now = 1e6;
  t.mock.method(Date, 'now', () => now);
  const hub = new Hub(options), c = hub.connect({ readyState: 1, send() {} });
  c.receive({ t: 'join', name: 'A', agent: 'loi' });
  for (let i = 0; i < 3; i++) c.receive({ t: 'bot', add: true });
  c.receive({ t: 'start' });
  const room = [...hub.rooms.values()][0], me = room.humans[0];
  return { room, me, send: (m) => c.receive({ t: 'dbg', ...m }), now: () => now, run: (ms) => { for (const end = now + ms; now < end;) { now += 50; hub.tick(now); } } };
}

test('the normal server ignores test commands', (t) => {
  const { room, me, send } = match(t);
  send({ set: { god: true, freeze: true }, do: 'ult' });
  assert.deepEqual([me.cheat, room.cheat, me.ult], [{}, {}, 0]);
});

test('god mode, endless ammo and skills', (t) => {
  const { room, me, send, now, run } = match(t, { debug });
  send({ set: { god: true, ammo: true, cd: true, freeze: true } });
  me.protectUntil = 0;
  room.damage(me, [...room.players.values()].find((p) => p.team !== me.team), 999, 'ar', false, now());
  assert.equal(me.hp, AGENTS.loi.hp);
  me.ammo = [0, 0]; me.nades = 0; me.ready = [1e9, 1e9, 1e9, 1e9];
  run(50);
  assert.deepEqual([me.ammo[0], me.ready, me.ult], [WEAPONS.ar.mag, [0, 0, 0, 0], 100]);
  assert.ok(me.nades > 0);
});

test('frozen bots stand still, can be fetched, and an endless match goes on', (t) => {
  const { room, me, send, run } = match(t, { debug });
  send({ set: { freeze: true, endless: true } });
  send({ do: 'front' });
  const foes = [...room.players.values()].filter((p) => p.bot && p.team !== me.team), at = foes.map((b) => [b.x, b.z]);
  for (const b of foes) assert.ok(Math.hypot(b.x - me.x, b.z - me.z) < 7.1);
  run(3000);
  assert.deepEqual(foes.map((b) => [b.x, b.z]), at);
  room.endsAt = 0;
  run(100);
  assert.equal(room.phase, 'play');
  send({ set: { endless: false } });
  room.endsAt = 0;
  run(100);
  assert.equal(room.phase, 'lobby', 'over, and the room is open again');
});

test('enemies can be fetched with their backs turned, and made to finish off the player', (t) => {
  const { room, me, send, run } = match(t, { debug });
  send({ set: { freeze: true, endless: true } });
  send({ do: 'backs' });
  for (const b of [...room.players.values()].filter((p) => p.bot && p.team !== me.team)) assert.ok(Math.hypot(b.x - me.x, b.z - me.z) < 3.1 && Math.cos(b.yaw - Math.atan2(me.x - b.x, me.z - b.z)) > 0.99);
  me.yaw += 0.01;
  send({ do: 'seized' });
  assert.ok(me.exe);
  run(1000);
  assert.ok(!me.alive);
});

test('changing agent on the spot', (t) => {
  const { me, send, run } = match(t, { debug }), at = [me.x, me.z];
  send({ set: { cd: true } });
  run(50);
  send({ do: 'agent', agent: 'sen' });
  assert.deepEqual([me.agent, me.x, me.z, me.hp], ['sen', ...at, AGENTS.sen.hp]);
  run(50);
  assert.deepEqual([me.ult, me.ultSent], [100, 100]);
  send({ do: 'agent', agent: 'constructor' });
  assert.equal(me.agent, 'sen');
});

test('another gun in the same hands, until the agent changes', (t) => {
  const { room, me, send } = match(t, { debug }), at = [me.x, me.z];
  send({ do: 'gun', gun: 'sniper' });
  assert.deepEqual([room.wid(me, 0), me.ammo, me.agent, me.x, me.z], ['sniper', [WEAPONS.sniper.mag, WEAPONS[AGENTS.loi.weapons[1]].mag], 'loi', ...at]);
  send({ do: 'gun', gun: 'constructor' });
  assert.equal(room.wid(me, 0), 'sniper');
  send({ do: 'agent', agent: 'sen' });
  assert.equal(room.wid(me, 0), AGENTS.sen.weapons[0]);
  send({ do: 'gun', gun: 'lmg' });
  send({ do: 'gun' });
  assert.equal(room.wid(me, 0), AGENTS.sen.weapons[0]);
});

test('somebody on trial can be played on the dev server, but is not offered', (t) => {
  const { me, send } = match(t, { debug });
  assert.ok(!Object.keys(AGENTS).includes('so7'));
  send({ do: 'agent', agent: 'so7' });
  assert.deepEqual([me.agent, me.hp], ['so7', AGENTS.loi.hp]);
});

test('a gun on trial has its own numbers, and only in the hands of whoever asked for it', (t) => {
  const { room, me, send } = match(t, { debug }), bot = [...room.players.values()].find((p) => p.bot);
  send({ set: { trial: 'smg2' } });
  send({ do: 'gun', gun: 'smg' });
  assert.deepEqual([room.wid(me, 0), room.gun(me).rpm, me.ammo[0]], ['smg', 1100, 40]);
  assert.equal(room.numbers(bot, 'smg'), WEAPONS.smg);
  send({ set: { trial: 'constructor' } });
  assert.equal(room.gun(me).rpm, 1100);
});
