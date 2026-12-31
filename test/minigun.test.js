import test from 'node:test';
import assert from 'node:assert/strict';
import { GUN, gun, spread, stray, turnGun } from '../dev/minigun.js';

/** Runs the gun for some seconds; gives the shots and when the first one left. */
function run(g, held, secs, hz = 60) {
  let shots = 0, first = null;
  for (let i = 1; i <= Math.round(secs * hz); i++) { const n = turnGun(g, held, 1 / hz); if (n && first === null) first = i / hz; shots += n; }
  return { shots, first };
}
const near = (a, b, by = 0.05) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('the minigun fires only at full speed, one second after the trigger', () => {
  for (const hz of [30, 60, 144]) near(run(gun(), true, 2, hz).first, 1);
  assert.equal(run(gun(), true, 0.9).shots, 0);
});

test('it takes two seconds to stand still, and runs up from the speed it still has', () => {
  const g = gun();
  run(g, true, 1.5);
  run(g, false, 1.9);
  assert.ok(g.speed > 0);
  run(g, false, 0.15);
  assert.equal(g.speed, 0);
  const h = gun();
  run(h, true, 1.5);
  run(h, false, 0.5);
  near(h.speed, 0.75);
  near(run(h, true, 1).first, 0.25);
});

test('forty shots in a row make it too hot, and it fires again five seconds later', () => {
  for (const hz of [30, 60, 144]) {
    const g = gun();
    let shots = 0, t = 0;
    while (!g.lock) { shots += turnGun(g, true, 1 / hz); t += 1 / hz; }
    assert.equal(shots, 40);
    near(t, 1 + 39 * GUN.every, 0.1);
    near(run(g, true, 6, hz).first, 5, 2.1 / hz); // to within two pictures
  }
});

test('aiming turns the barrels without a shot or heat, and then the first one leaves at once', () => {
  const g = gun(), dt = 1 / 60;
  let early = 0;
  for (let i = 0; i < 90; i++) early += turnGun(g, false, dt, true);
  assert.deepEqual([early, g.heat, g.speed], [0, 0, 1]);
  assert.equal(turnGun(g, true, dt, true), 1);
  // Clicking as fast as one can is no faster than holding.
  let n = 0;
  for (let i = 0; i < 60; i++) n += turnGun(g, i % 2 === 0, dt, true);
  assert.ok(n <= 10, `${n} shots`);
});

test('with the feet braced it fires sixty in a row, and strays least; aiming lies in between', () => {
  const g = gun();
  let shots = 0;
  while (!g.lock) shots += turnGun(g, true, 1 / 60, false, true);
  assert.equal(shots, GUN.braced);
  const s = GUN.spread;
  near(spread(0, 0), s.free, 1e-9);
  near(spread(1, 0), s.aimed, 1e-9);
  for (const zoom of [0, 1]) near(spread(zoom, 1), s.braced, 1e-9);
  // Walking spreads them, more so the faster it goes
  near(spread(0, 0, 1), s.free * s.walk, 1e-9);
  assert.ok(spread(1, 0, 0.6) > s.aimed && spread(1, 0, 0.6) < spread(0, 0, 1));
  assert.ok(0 < s.braced && s.braced < s.aimed && s.aimed < s.free);
  const far = Math.max(...Array.from({ length: 500 }, () => Math.hypot(...stray(s.free))));
  assert.ok(far <= s.free && far > s.free * 0.8);
});

test('short bursts never lock it, and it never runs out', () => {
  const g = gun();
  let shots = 0;
  for (let i = 0; i < 40; i++) { shots += run(g, true, 1.5).shots; run(g, false, 2.5); assert.equal(g.lock, 0); }
  assert.ok(shots > 150);
});
