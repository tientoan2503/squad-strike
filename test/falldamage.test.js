import test from 'node:test';
import assert from 'node:assert/strict';
import { FALL, MOVE, PLAYER, fallHurt } from '../shared/config.js';
import { BOXES, moveBody } from '../shared/map.js';
import { duel, full } from './support/duel.js';

/** A client that lets itself fall: tells the server where it is about 30 times a second, as the game does. */
function client(d, p) {
  const v = { x: 0, y: 0, z: 0 }, at = { x: p.x, y: p.y, z: p.z };
  let now = d.now();
  const say = () => d.room.move(p, { s: p.seq, ...at, yaw: 0, pitch: 0, f: 0, w: 0 }, now);
  const run = (secs, each) => { let on = false; for (let i = 0; i < secs * 60; i++) { now += 1000 / 60; v.y -= MOVE.grav / 60; each?.(v, at, on); on = moveBody(at, v, 1 / 60, PLAYER.h); if (i % 2) say(); } };
  return { v, at, run, say, set: (y) => { at.y = p.y = y; p.peak = p.low = null; v.y = 0; say(); } };
}
const lost = (p) => full(p) - p.hp;

test('a fall hurts by its height, and jumping about does not', (t) => {
  const d = duel(t, 'loi'), c = client(d, d.p);
  c.run(1, (v, at, on) => { if (on) v.y = MOVE.jump; });
  assert.equal(lost(d.p), 0);
  c.run(1);
  c.set(FALL.safe - 0.1); c.run(1.2);
  assert.equal(lost(d.p), 0);
  for (const h of [5, 8]) { d.p.hp = full(d.p); c.set(h); c.run(1.5); assert.ok(Math.abs(lost(d.p) - fallHurt(h)) <= 1, `${h} m: ${lost(d.p)}`); }
  assert.equal(fallHurt(5), 24);
});

test('whoever jumps again the moment they land does not get away with it, nor does a wall on the way down help', (t) => {
  const d = duel(t, 'loi'), c = client(d, d.p);
  c.set(6);
  c.run(2, (v, at, on) => { if (on) v.y = MOVE.jump; });
  assert.ok(Math.abs(lost(d.p) - fallHurt(6)) <= 5, `${lost(d.p)}`);
  const wall = { min: [-9.68, 0, -3], max: [-9, 9, 3], k: '' };
  BOXES.push(wall);
  try { d.p.hp = full(d.p); c.at.x = -10.0001; c.set(6); c.run(1.5, (v) => { v.x = 3; }); assert.ok(Math.abs(lost(d.p) - fallHurt(6)) <= 1, `${lost(d.p)}`); } finally { BOXES.splice(BOXES.indexOf(wall), 1); }
});

test('Falcon comes down on his jets, except where nobody has a passive', (t) => {
  const d = duel(t, 'ung'), c = client(d, d.p);
  c.set(8); c.run(1.5);
  assert.equal(lost(d.p), 0);
  d.p.plain = true;
  c.set(8); c.run(1.5);
  assert.ok(lost(d.p) > 50);
});

test('being put somewhere starts it anew, and a deadly one is told as such', (t) => {
  const d = duel(t, 'loi'), c = client(d, d.p);
  c.set(8); c.at.y = 4; c.say();
  d.room.place(d.p, [-10, 1, 0], d.now());
  c.at.y = 1; c.v.y = 0; c.run(1);
  assert.equal(lost(d.p), 0);
  d.p.hp = 10;
  c.set(8); c.run(1.5);
  assert.ok(!d.p.alive);
  const [k] = d.got('kill', 'a');
  assert.deepEqual([k.k, k.v, k.w], [d.p.id, d.p.id, 'fall']);
});
