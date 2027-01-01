import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../server/hub.js';
import { KILLS, LIMITS, MINUTES } from '../shared/config.js';

/** Two people in a room that has not started, on a fake clock. */
function lobby(t, mode = 'tdm') {
  let now = 1e6;
  t.mock.method(Date, 'now', () => now);
  const hub = new Hub(), got = [], join = (m) => { const c = hub.connect({ readyState: 1, send: (s) => got.push(JSON.parse(s)) }); c.receive({ t: 'join', name: 'A', agent: 'loi', map: 'toscana_blocks', ...m }); return c; };
  const host = join({ mode }), room = [...hub.rooms.values()][0], guest = join({ code: room.code });
  return { host, guest, room, got, run: (ms) => { for (const end = now + ms; now < end;) { now += 50; hub.tick(now); } }, at: () => now };
}

test('only the host sets what ends a match, only in the lobby, and only to a value on the list', (t) => {
  const { host, guest, room } = lobby(t), rules = () => [room.limit, room.minutes];
  assert.deepEqual(rules(), [40, 10]);
  guest.receive({ t: 'rules', limit: 5, minutes: 3 });
  for (const bad of [{ limit: 7 }, { limit: '5' }, { minutes: -1 }, { minutes: null }, {}]) host.receive({ t: 'rules', ...bad });
  assert.deepEqual(rules(), [40, 10]);
  host.receive({ t: 'rules', limit: 5 });
  host.receive({ t: 'rules', minutes: 3 });
  assert.deepEqual(rules(), [5, 3]);
  host.receive({ t: 'start' });
  host.receive({ t: 'rules', limit: 100 });
  assert.deepEqual(rules(), [5, 3]);
});

test('another mode brings its own number of kills, unless the host chose one', (t) => {
  const { host, room } = lobby(t);
  host.receive({ t: 'mode', mode: 'ffa' });
  assert.equal(room.limit, LIMITS.ffa);
  host.receive({ t: 'rules', limit: 60 });
  host.receive({ t: 'mode', mode: 'guns' });
  assert.equal(room.limit, 60);
  for (const m in LIMITS) assert.ok(KILLS.includes(LIMITS[m]), m);
  assert.ok(MINUTES.includes(10));
});

test('the match ends at the kills that were set, and the room is open again at once with its rules', (t) => {
  const { host, guest, room, got, run, at } = lobby(t);
  host.receive({ t: 'rules', limit: 5 });
  host.receive({ t: 'start' });
  const [a, b] = room.humans;
  for (let i = 0; i < 5; i++) {
    assert.equal(room.phase, 'play');
    if (!b.alive) room.spawn(b, at());
    b.protectUntil = 0;
    room.damage(b, a, 999, 'ar', false, at());
  }
  assert.equal(got.filter((m) => m.t === 'end').length, 2);
  assert.equal(got.findLast((m) => m.t === 'end').winner, a.team);
  run(50);
  assert.deepEqual([room.phase, room.limit, a.kills], ['lobby', 5, 5]);
  guest.receive({ t: 'start' });
  assert.equal(room.phase, 'lobby');
  host.receive({ t: 'start' });
  assert.deepEqual([room.phase, a.kills], ['play', 0]);
});

test('the match ends when the minutes that were set are over', (t) => {
  const { host, room, got, run } = lobby(t);
  host.receive({ t: 'rules', minutes: 3 });
  host.receive({ t: 'start' });
  run(179000);
  assert.equal(room.phase, 'play');
  run(1100);
  assert.equal(room.phase, 'lobby');
  assert.equal(got.findLast((m) => m.t === 'end').winner, 'draw');
});
