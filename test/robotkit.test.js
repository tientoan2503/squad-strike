import test from 'node:test';
import assert from 'node:assert/strict';
import { CALL, FAULT, GLASS, HARM, KIT, WRENCH, blastAt, breaks, caught, fallAt, leapAt, off, row, soak, vent } from '../dev/robotkit.js';
import { AGENTS } from '../shared/config.js';

test('steam cools the gun but does not free a locked one', () => {
  const g = { heat: 80, lock: 0 };
  vent(g);
  assert.equal(g.heat, 30);
  vent(g);
  assert.equal(g.heat, 0);
  const l = { heat: 80, lock: 4 };
  vent(l);
  assert.deepEqual(l, { heat: 80, lock: 4 });
});

test('the shield stops what comes from the front until it breaks', () => {
  const at = { x: 0, z: 0 }, w = { left: 5, hp: 100 };
  assert.ok(off(at, 0, { x: 0, z: -5 }) < 1e-9);
  assert.ok(Math.abs(off(at, Math.PI / 2, { x: -5, z: 0 })) < 1e-9);
  assert.equal(soak(w, 40, off(at, 0, { x: 1, z: -5 })), 0);
  assert.equal(soak(w, 40, off(at, 0, { x: 0, z: 5 })), 40);
  assert.equal(soak(w, 90, 0), 0);
  assert.equal(w.left, 0);
  assert.equal(soak(w, 10, 0), 10);
});

test('the rain stops at a wall and never comes down behind it', () => {
  assert.equal(row(99).length, KIT.rain.count);
  for (const free of [2, 4, 9, 15]) { const r = row(free); assert.ok(r.length >= 1 && r.every((d) => d <= Math.max(2, free))); }
});

test('a blast is weaker at its edge', () => {
  assert.equal(blastAt(90, 3, 0), 90);
  assert.equal(blastAt(90, 3, 1.5), 90);
  assert.ok(blastAt(90, 3, 2.9) < 50);
  assert.equal(blastAt(90, 3, 3), 0);
});

test('the glass breaks a step further at every mark, never before', () => {
  assert.equal(breaks(100), 0);
  assert.equal(breaks(80.5), 0);
  GLASS.forEach((n, i) => { assert.equal(breaks(n), i + 1); assert.equal(breaks(n + 0.5), i); });
  assert.equal(HARM.length, GLASS.length + 1, 'the outside has a look for every break');
  const bad = FAULT.filter((s) => s > 0);
  assert.equal(FAULT.length, GLASS.length + 1);
  assert.ok(FAULT[0] === 0 && bad.every((s, i) => !i || s < bad[i - 1]), 'the screen fails more often the worse it gets');
});
test('nobody falls at the first blow of the wrench, everybody at the second', () => {
  const all = Object.values(AGENTS).map((a) => a.hp), mean = all.reduce((a, b) => a + b) / all.length;
  assert.ok(all.every((hp) => WRENCH.dmg < hp && WRENCH.dmg * 2 >= hp));
  assert.ok(Math.abs(WRENCH.dmg / mean - 0.8) < 0.05);
});
test('a called robot catches the cat in the air, before it lands', () => {
  assert.equal(fallAt(0), CALL.from);
  assert.equal(fallAt(CALL.land), 0);
  assert.equal(leapAt(0), 0);
  let t = 0;
  while (!caught(t) && t < 2) t += 0.01;
  assert.ok(t > 0.3 && t < CALL.land - 0.03, String(t));
});
