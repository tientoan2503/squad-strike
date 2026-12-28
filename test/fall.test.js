import test from 'node:test';
import assert from 'node:assert/strict';
import { landing, momentum, planFall } from '../src/characters/fall.ts';

const many = (hit, look, n = 200) => { for (let i = 0; i < n; i++) look(planFall(hit, 0)); };
// Facing yaw 0 is facing -z in the world, which is +z for the bones.
const ahead = { x: 0, z: -5.4 }, fromFront = { x: 0, z: 1 };

test('a shot does not stop someone who runs', () => {
  assert.ok(momentum(fromFront, ahead).z < -4);
  many({ push: fromFront, v: ahead, reach: 8 }, (f) => { assert.ok(f.dir.z > 0.99); assert.ok(f.over.z > 0.99); });
});

test('someone who stands goes the way the shot pushes, someone who backs off falls backwards, someone who slides goes feet first', () => {
  many({ push: fromFront, reach: 8 }, (f) => { assert.ok(f.dir.z < -0.99); assert.ok(f.speed < 1.5); });
  many({ push: { x: 0, z: -1 }, v: { x: 0, z: 5.4 }, reach: 8 }, (f) => assert.ok(f.over.z < -0.99));
  many({ v: { x: 0, z: -8 }, slide: 1, reach: 8 }, (f) => { assert.ok(f.dir.z > 0.99 && f.over.z < -0.99 && f.skid); });
});

test('nobody goes further than there is room for, and faster means further', () => {
  const way = (f) => f.speed * f.land + f.speed ** 2 / (2 * f.brake) + f.extra;
  for (const reach of [0, 0.5, 1, 2, 8]) for (const z of [0, -3, -5.4, -8]) for (const drop of [0, 1, 4]) many({ push: fromFront, v: { x: 0, z }, drop, reach }, (f) => assert.ok(way(f) <= Math.max(0.35, reach) + 1e-6, `${way(f)} of ${reach}`), 30);
  const far = (z) => way(planFall({ v: { x: 0, z }, reach: 8 }, 0));
  assert.ok(far(-7.4) > far(-5.4) && far(-5.4) > far(-3.2));
});

test('someone in the air falls as long as gravity takes', () => {
  assert.ok(Math.abs(landing(4) - Math.sqrt(0.4)) < 1e-9);
  assert.ok(Math.abs(landing(0, 7) - 0.7) < 1e-9);
  assert.equal(planFall({ push: fromFront }, 0).land, 0);
  assert.ok(planFall({ push: fromFront, drop: 10 }, 0).length > planFall({ push: fromFront }, 0).length);
});
