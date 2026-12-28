import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../server/hub.js';

test('bots turn and hold their gun calmly enough to be watched', (t) => {
  let now = 1e12;
  t.mock.method(Date, 'now', () => now);
  const hub = new Hub({}), c = hub.connect({ readyState: 1, send() {} });
  c.receive({ t: 'join', code: '', mode: 'tdm', map: 'toscana_blocks', name: 'a', agent: 'loi' });
  for (let i = 0; i < 9; i++) c.receive({ t: 'bot', add: true });
  c.receive({ t: 'start' });
  const room = [...hub.rooms.values()][0], last = new Map(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  room.cheat.endless = true;
  let jerk = 0, flips = 0, n = 0;
  for (let i = 0; i < 3000; i++) {
    hub.tick((now += 50));
    for (const p of room.players.values()) {
      if (!p.bot || !p.alive) { last.delete(p); continue; }
      const l = last.get(p), turn = l ? wrap(p.yaw - l.yaw) : 0, up = !!(p.brain.target || p.brain.lost);
      if (l) { n++; jerk += Math.abs(turn - l.turn) * 57.3; if (up !== l.up) flips++; }
      last.set(p, { yaw: p.yaw, turn, up });
    }
  }
  // Before their aim was smoothed: 3 degrees and 80 times a minute.
  assert.ok(jerk / n < 1.6, `the turning speed changes by ${(jerk / n).toFixed(2)} degrees a tick`);
  assert.ok((flips / n) * 1200 < 30, `the gun goes up or down ${((flips / n) * 1200).toFixed(0)} times a minute`);
});
