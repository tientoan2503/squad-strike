import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD, BOARDS, STAND, across, group, harm, landing, points, sidesOf, solidsOf } from '../dev/targets.js';
import { WEAPONS } from '../shared/config.js';
import { BOXES, overlaps, rayShot, raySolid, useMap } from '../shared/map.js';

const EYE = [STAND.at[0], STAND.at[1] + 1.6, STAND.at[2]];
const aim = (x, y, z) => { const d = [x - EYE[0], y - EYE[1], z - EYE[2]], l = Math.hypot(...d); return d.map((v) => v / l); };

test('nine boards, each further away, none hidden from the line', () => {
  useMap('yard');
  assert.equal(BOARDS.length, 9);
  assert.ok(!overlaps(...STAND.at, 1.75));
  for (const [i, b] of BOARDS.entries()) {
    if (i) assert.ok(b.far > BOARDS[i - 1].far);
    for (const s of solidsOf(b)) for (const box of BOXES) assert.ok(s.max.some((v, k) => v <= box.min[k]) || s.min.some((v, k) => v >= box.max[k]), `board ${b.n} stands in something`);
    // The middle, and all four corners
    for (const [u, w] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const k = BOARD.r * 0.98, d = aim(b.x, b.y + w * k, b.z + u * k);
      assert.equal(landing(EYE, d, rayShot(EYE, d))?.n, b.n, `board ${b.n} from the line`);
    }
  }
});

test('the dark room closes the lane in and leaves the line and the boards alone', () => {
  const sides = sidesOf(), [x, y, z] = STAND.at, apart = (a, b) => a.max.some((v, k) => v <= b.min[k]) || a.min.some((v, k) => v >= b.max[k]);
  const me = { min: [x - 0.6, y, z - 0.6], max: [x + 0.6, y + 2.6, z + 0.6] };
  for (const s of sides) for (const b of [me, ...BOARDS.flatMap(solidsOf)]) assert.ok(apart(s, b));
  // Whichever way one looks but down, there is a wall
  for (let i = 0; i < 400; i++) {
    const a = i * 2.4, up = (i % 20) / 20, d = [Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up)];
    assert.ok(sides.some((s) => raySolid(EYE, d, s) < 70));
  }
});

test('points from 9 in the middle to 1 at the rim', () => {
  assert.deepEqual([0, 0.049, 0.051, 0.24, 0.449, 0.46].map((u) => points(u, 0)), [9, 9, 8, 5, 1, 0]);
  const b = BOARDS[3], d = aim(b.x, b.y + 0.12, b.z);
  assert.equal(landing(EYE, d, 300).points, 7);
  assert.equal(landing(EYE, d, 10), null, 'a wall in between');
  assert.equal(landing(EYE, [-1, 0, 0], 300), null);
});

test('damage falls with the distance, and spread grows with it', () => {
  const near = harm(WEAPONS.ar, 5), far = harm(WEAPONS.ar, 60);
  assert.deepEqual([near.body, near.head, near.bodyKill.shots, near.headKill.shots], [25, 42.5, 6, 4]);
  assert.ok(far.body < near.body);
  assert.ok(Math.abs(near.bodyKill.secs - 5 * 60 / 665) < 1e-9);
  assert.equal(harm(WEAPONS.shotgun, 5).bodyKill.shots, 1);
  assert.ok(Math.abs(across(0.01, 20) - 0.4) < 1e-3);
  assert.equal(group([{ u: 0, w: 0 }, { u: 0.3, w: 0.4 }, { u: 0.1, w: 0 }]), 0.5);
});
