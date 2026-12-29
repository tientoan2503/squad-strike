import test from 'node:test';
import assert from 'node:assert/strict';
import { F } from '../shared/config.js';
import { MAPS } from '../shared/maps.js';
import { lineOfSight, moveBody, overlaps, useMap } from '../shared/map.js';
import { coverage, findPath, hidden } from '../server/bots.js';
import { HEAT, forbidden, scald } from '../server/fountain.js';
import { surfaceAt } from '../src/audio/surface.ts';

const map = MAPS.rift, eye = (s, h = 1.6) => [s.x, s.y + h, s.z];
const inHall = (s) => map.fountains.some(({ r }) => s.x > r[0] && s.x < r[2] && s.z > r[1] && s.z < r[3]);

test('people come back to life behind ruined columns, unseen from outside their base, and walk out on every side', () => {
  useMap('rift');
  // The bases begin where x - z passes 34
  const spots = coverage();
  for (const [team, k] of [['blue', 1], ['red', -1]]) {
    const out = spots.filter((s) => (s.x - s.z) * k > -34);
    assert.ok(out.length > 3000);
    for (const s of map.spawns[team]) {
      assert.ok(inHall(s) && !out.some((q) => lineOfSight(eye(q), eye(s, 1.2))), `spawn at ${s.x}, ${s.z} is seen`);
      for (const [x, z] of [[-36, 20], [-24, 24], [-20, 36]]) assert.ok(findPath(s, { x: x * k, y: 3.6, z: z * k }).length > 3);
    }
  }
});

test('nobody can snipe from one base into the other', () => {
  useMap('rift');
  // The bases begin where x - z passes 34; every third spot of one against every fifth of the other
  const spots = coverage(), blue = spots.filter((s) => s.x - s.z < -34).filter((_, i) => i % 3 === 0), red = spots.filter((s) => s.x - s.z > 34).filter((_, i) => i % 5 === 0);
  assert.ok(blue.length > 200 && red.length > 150);
  for (const a of blue) for (const b of red) assert.ok(!lineOfSight(eye(a), eye(b, 1.3)), `${a.x}, ${a.z} sees ${b.x}, ${b.z}`);
});

test('the hall of a base burns enemies only, and nobody in a free-for-all', () => {
  useMap('rift');
  const hits = [], room = { mode: 'tdm', damage: (p, by, dmg, w) => hits.push([p.team, dmg, w]) }, [s] = map.spawns.blue;
  const red = { team: 'red', x: s.x, y: s.y, z: s.z }, blue = { ...red, team: 'blue' };
  for (let now = 1000; now < 1000 + HEAT.every * 3; now += 50) { scald(room, red, now); scald(room, blue, now); }
  assert.deepEqual(hits, Array(3).fill(['red', HEAT.dmg, 'fountain']));
  assert.ok(!forbidden({ mode: 'ffa' }, red) && !forbidden(room, red, 0, 0));
});

test('the middle lane goes straight over the river, and the river goes on below it', () => {
  useMap('rift');
  const go = (p, vx, vz, n) => { const v = { x: 0, y: 0, z: 0 }; for (let i = 0; i < n; i++) { v.x = vx; v.z = vz; v.y -= 20 / 60; moveBody(p, v, 1 / 60, 1.75); } return p; };
  // Beside the stone on the bridge, from blue's bank to red's
  const over = go({ x: -3.8, y: 2.401, z: 8.2 }, 4.6, -4.6, 200);
  const crown = go({ x: -3.8, y: 2.401, z: 8.2 }, 4.6, -4.6, 78);
  assert.ok(crown.y > 3.1 && crown.y < 3.4, `the bridge rises to its middle: ${JSON.stringify(crown)}`);
  assert.ok(over.x > 5 && Math.abs(over.y - 2.4) < 0.01, JSON.stringify(over));
  const under = go({ x: -6.6, y: 0.001, z: -6.6 }, 4.6, 4.6, 180);
  assert.ok(under.x > 6 && under.y < 0.01, JSON.stringify(under));
  // Along both sides of the vault, and jumping all the way: heads slide along the stone, nobody sticks in it
  for (const e of [-2.2, 0, 2.2]) {
    const p = { x: -6 + e, y: 0.001, z: -6 - e }, v = { x: 0, y: 0, z: 0 };
    let ground = true;
    for (let i = 0; i < 260; i++) { v.x = v.z = 3; if (ground) v.y = 7; v.y -= 20 / 60; ground = moveBody(p, v, 1 / 60, 1.75); assert.equal(overlaps(p.x, p.y, p.z, 1.75), null); }
    assert.ok(p.x + p.z > 10 && p.y < 2, `${e}: ${JSON.stringify(p)}`);
  }
  // Shots pass through the vault, and stop at the stone above it
  assert.ok(lineOfSight([-6, 1.6, -6], [6, 1.6, 6]) && lineOfSight([-5, 2.6, -5], [5, 2.6, 5]) && !lineOfSight([-5, 3, -5], [5, 3, 5]) && !lineOfSight([-3, 2.4, -7], [7, 2.4, 3]));
  assert.equal(surfaceAt(3, 0, 3), 'water');
  assert.equal(surfaceAt(-1.6, 3.16, 1.6), 'tile');
});

test('people glide over the bridge both ways without a jolt', () => {
  useMap('rift');
  // side: metres from the middle of the deck, clear of the stone on it and of the railings
  for (const dir of [1, -1]) for (const side of [-3, -2.4, 2.4, 3]) for (const speed of [2, 6.5, 11]) {
    const q = Math.SQRT1_2, p = { x: (side - 5.3 * dir) * q, y: 2.401, z: (side + 5.3 * dir) * q }, v = { x: 0, y: 0, z: 0 }, dt = 1 / 60;
    let y = p.y, n = 0, top = 0;
    for (; n < 600 && (p.x - p.z) * q * dir < 5.2; n++) {
      v.x = q * dir * speed; v.z = -q * dir * speed; v.y -= 20 * dt;
      const on = moveBody(p, v, dt, 1.75), where = `${side} m, ${speed} m/s, at ${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)}`;
      assert.ok(n < 2 || (on && Math.abs(p.y - y) < 0.45 * speed * dt + 0.012), `${on ? 'jumps' : 'loses the ground'}: ${where}`);
      top = Math.max(top, y = p.y);
    }
    assert.ok(n < 600 && top > 3.1 && Math.abs(p.y - 2.4) < 0.1, `stuck: ${side} m, ${speed} m/s at ${JSON.stringify(p)}`);
  }
});

test('tall grass lets people through and hides who crouches in it from bots', () => {
  useMap('rift');
  const { min, max } = map.bushes[0], q = { x: (min[0] + max[0]) / 2, y: min[1], z: (min[2] + max[2]) / 2, f: F.CROUCH };
  assert.ok(max[1] - min[1] < 1.3, 'no taller than a chest');
  for (const b of map.bushes) assert.equal(overlaps((b.min[0] + b.max[0]) / 2, b.min[1] + 0.01, (b.min[2] + b.max[2]) / 2, 1.75), null, `blocked at ${b.min}`);
  const from = (d) => [q.x + d, q.y + 1.6, q.z];
  assert.ok(hidden(from(8), q) && !hidden(from(3), q) && !hidden(from(8), { ...q, f: 0 }) && hidden(from(20), { ...q, f: 0 }));
  assert.ok(!hidden(from(8), { ...q, x: q.x + 6 }));
});

test('people slide along slanting walls instead of sticking to them', () => {
  useMap('rift');
  // Along the river, pushed against its bank all the time
  const p = { x: 4, y: 0.001, z: 2 }, v = { x: 0, y: 0, z: 0 }, from = { ...p };
  for (let i = 0; i < 170; i++) { v.x = 5; v.z = 0; v.y -= 20 / 60; moveBody(p, v, 1 / 60, 1.75); assert.equal(overlaps(p.x, p.y, p.z, 1.75), null); }
  assert.ok(p.x - from.x > 2 && p.z - from.z > 2, JSON.stringify(p));
});
