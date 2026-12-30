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

test('the round dens: people climb out over the broken steps, drop in through the gaps and shoot through them', () => {
  useMap('rift');
  for (const k of [1, -1]) {
    // A spot of the den: degrees from x towards z, and metres from its middle
    const at = (deg, r) => [k * (10 + r * Math.cos((deg * Math.PI) / 180)), k * (22 + r * Math.sin((deg * Math.PI) / 180))];
    // Runs from spot to spot, and jumps when something is in the way
    const run = (y, ...spots) => {
      const [x, z] = at(...spots[0]), p = { x, y, z }, v = { x: 0, y: 0, z: 0 };
      let ground = false, n = 0;
      for (const s of spots.slice(1)) for (const [tx, tz] = at(...s); n < 1200; n++) {
        const dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz), bx = p.x, bz = p.z;
        if (l < 0.25 && ground) break;
        const speed = Math.min(4, l * 20);
        v.x = (dx / (l || 1)) * speed; v.z = (dz / (l || 1)) * speed; v.y -= 20 / 60;
        const up = ground;
        ground = moveBody(p, v, 1 / 60, 1.75);
        if (up && l > 0.3 && Math.hypot(p.x - bx, p.z - bz) < 0.02) v.y = 7;
      }
      return { ...p, n };
    };
    for (const steps of [[[16, 3.4], [16, 4.85], [30, 4.85], [44, 4.85], [56, 5.4], [58, 6.2], [58, 7.4]], [[268, 3.4], [268, 4.85], [254, 4.85], [240, 4.85], [228, 5.4], [226, 6.2], [226, 7.4]]]) {
      const out = run(0.001, ...steps);
      assert.ok(out.n < 1200 && Math.abs(out.y - 3.6) < 0.02, `stuck on the steps ${steps[0][0]} at ${JSON.stringify(out)}`);
    }
    // The gaps, the window with its lintel among them
    for (const deg of [16, 58, 116, 142, 184, 226]) {
      const p = run(3.601, [deg, 7.4], [deg, 3.4]), a = at(deg, 7.4), b = at(deg, 2.4);
      assert.ok(p.n < 1200 && p.y < 1, `gap at ${deg}: ${JSON.stringify(p)}`);
      assert.ok(lineOfSight([a[0], 5.2, a[1]], [b[0], 1.7, b[1]]), `no shot through the gap at ${deg}`);
    }
    // Between them the wall hides who stands behind it
    for (const deg of [2, 30, 72, 86, 100, 128, 156, 198, 212, 240, 268]) { const a = at(deg, 7.4), b = at(deg, 3); assert.ok(!lineOfSight([a[0], 5.2, a[1]], [b[0], 1.2, b[1]]), `${deg}`); }
  }
});

test('nothing stands in front of the people shown in the lobby', () => {
  useMap('rift');
  // stage.ts puts the camera up to 9.3 m in front of them and up to five side by side
  const { at: [x, y, z], yaw } = map.stage, at = (a, h, b) => [x + a * Math.cos(yaw) + b * Math.sin(yaw), y + h, z - a * Math.sin(yaw) + b * Math.cos(yaw)];
  for (let a = -4; a <= 4; a += 0.5) {
    const [px, , pz] = at(a, 0, 0);
    assert.ok(!overlaps(px, y + 0.01, pz, 1.8, 0.4), `something stands at ${a}`);
    for (const h of [0.2, 1, 1.9]) assert.ok(lineOfSight(at(0, 1.45, 9.3), at(a, h, 0.8)), `hidden at ${a}, ${h}`);
  }
});

test('nobody can stand on the rock or on anything tall', () => {
  useMap('rift');
  const tops = map.boxes.filter((b) => b.sky);
  assert.ok(tops.some((b) => b.rock) && ['tower', 'column', 'boulder', 'pine', 'golem'].every((id) => tops.some((b) => b.prop === id)));
  // Coming down from high above a tower, a column and the rock beside the lane, pushed towards their middle all the time
  const widest = (id) => tops.filter((q) => q.prop === id).sort((a, c) => c.max[0] - c.min[0] - a.max[0] + a.min[0])[0];
  for (const b of [widest('tower'), widest('column'), widest('boulder'), tops.filter((q) => q.rock && [0, 2].every((i) => q.min[i] > -42 && q.max[i] < 42)).sort((a, c) => Math.abs(a.min[0] + a.max[0]) - Math.abs(c.min[0] + c.max[0]))[0]]) {
    const m = [(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2], from = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => ({ x: x ? (x > 0 ? b.max[0] : b.min[0]) + x * 0.5 : m[0], y: b.max[1] + 1, z: z ? (z > 0 ? b.max[2] : b.min[2]) + z * 0.5 : m[1] })).filter((p) => !overlaps(p.x, p.y, p.z, 1.75));
    assert.ok(from.length || b.rock, `${b.prop}`);
    for (const p of from) {
      const v = { x: 0, y: 0, z: 0 };
      for (let i = 0; i < 240; i++) { v.x = Math.sign(m[0] - p.x) * 4; v.z = Math.sign(m[1] - p.z) * 4; v.y -= 20 / 60; moveBody(p, v, 1 / 60, 1.75); }
      assert.ok(p.y < b.max[1] - 0.5, `${b.prop ?? 'rock'}: ends at ${JSON.stringify(p)}`);
    }
  }
  // Shots, grenades and drones still pass above
  const t = tops.find((b) => b.prop === 'column'), x = (t.min[0] + t.max[0]) / 2, z = (t.min[2] + t.max[2]) / 2;
  assert.ok(overlaps(x, 12, z, 1.75) && !overlaps(x, 12, z, 0.4, 0.3, true) && lineOfSight([x - 2, 9.3, z], [x + 2, 9.3, z]));
  // What one can jump onto stays that way
  assert.ok(map.boxes.some((b) => b.prop === 'rock' && !b.sky) && map.boxes.some((b) => b.k === 'arch' && b.rail && !b.sky));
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
