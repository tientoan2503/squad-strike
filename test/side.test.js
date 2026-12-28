import assert from 'node:assert/strict';
import test from 'node:test';
import { F } from '../shared/config.js';
import { rayPlayer } from '../shared/hit.js';
import { CHANGE, Side } from '../src/characters/side.ts';
import { duel } from './support/duel.js';

const run = (s, left, busy, each = () => {}) => { for (let t = 0; t < CHANGE + 0.05; t += 0.01) { s.step(0.01, left, busy); each(s); } };

test('the gun goes over in one smooth move and turns over right in the middle', () => {
  const s = new Side();
  s.step(0.01, false);
  assert.deepEqual([s.k, s.flip, s.moving], [1, 1, false]);
  let last = 1, turned = 0, flip = 1;
  run(s, true, false, () => {
    assert.ok(s.k <= last + 1e-9 && last - s.k < 0.12);
    last = s.k;
    if (s.flip !== flip) { flip = s.flip; turned++; assert.ok(Math.abs(s.k) < 0.1); }
    // One hand stays on the gun all the way.
    assert.ok(Math.min(s.crossing(0), 1 - s.crossing(0)) < 0.35 || Math.min(s.crossing(1), 1 - s.crossing(1)) < 0.35);
  });
  assert.deepEqual([s.k, s.flip, s.role(0), turned], [-1, -1, 1, 1]);
});
test('hands do not jump when the gun turns over', () => {
  const s = new Side(), hand = (x) => ({ at: v(x, -0.1, -0.2), way: { along: v(x, 0.3, -1), back: v(1, x, 0), wrist: v(x, 0, 0) }, off: 0 });
  const v = (x, y, z) => Object.assign(new (s.pair[0].at.constructor)(), { x, y, z });
  s.step(0.01, false);
  let last = null;
  for (let i = 0; i < 600; i++) {
    s.step(0.001, true);
    const h = s.cross([hand(0.02), hand(-0.06)]), now = [0, 1].map((arm) => h[s.role(arm)].at.x * s.flip);
    if (last) now.forEach((x, arm) => assert.ok(Math.abs(x - last[arm]) < 0.002, `arm ${arm} at ${s.t}`));
    last = now;
  }
});
test('a change waits for busy hands, and whoever appears left-handed is so at once', () => {
  const s = new Side();
  s.step(0.01, false);
  run(s, true, true);
  assert.equal(s.k, 1);
  run(s, true, false);
  assert.equal(s.k, -1);
  const other = new Side();
  other.step(0.01, true);
  assert.equal(other.k, -1);
});
test('hit zones are mirrored with the gun', () => {
  const at = (x, y, f) => rayPlayer([x, y, -5], [0, 0, 1], { x: 0, y: 0, z: 0, yaw: 0, f }, 'loi')?.part ?? null;
  for (const f of [0, F.CROUCH, F.SLIDE]) for (let x = -0.6; x <= 0.6; x += 0.05) for (let y = 0.1; y < 1.9; y += 0.1) assert.equal(at(x, y, f | F.LEFT), at(-x, y, f));
});
test('the server tells everyone which shoulder a player uses, and still lets nobody set its own flags', (t) => {
  const g = duel(t, 'loi'), { p } = g;
  g.room.move(p, { s: p.seq, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: 0, f: F.LEFT | F.ADS | F.WARD | F.CLOAK, w: 0 }, g.now());
  g.run(100);
  const f = g.got('snap', 'b').at(-1).ps.find((x) => x[0] === p.id)[6];
  assert.equal(f, F.LEFT | F.ADS);
  assert.equal(p.hist.at(-1).f & F.LEFT, F.LEFT);
});
