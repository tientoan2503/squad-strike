import test from 'node:test';
import assert from 'node:assert/strict';
import { MANTLE, MOVE } from '../shared/config.js';
import { BOXES, moveBody } from '../shared/map.js';
import { findMantle } from '../shared/mantle.js';
import { FALL, LEAP, dropSpot, fallHurt, leapSpeed, robotHurt, robotWay, squeeze, stuck } from '../dev/robotmove.js';

const TALL = 2.35, START = { x: 0, y: 0, z: 0.4 }, AHEAD = { x: 0, z: 1 };
const bare = (boxes, run) => { const kept = BOXES.splice(0, BOXES.length, ...boxes); try { return run(); } finally { BOXES.splice(0, BOXES.length, ...kept); } };
const wall = (h, deep = 0.4) => ({ min: [-3, 0, 1], max: [3, h, 1 + deep], k: '' });

test('the robot jumps, but not as high as a person', () => {
  const top = (speed) => bare([], () => { const p = { x: 0, y: 0, z: 0 }, v = { x: 0, y: speed, z: 0 }; let y = 0; for (let i = 0; i < 90; i++) { v.y -= MOVE.grav / 60; moveBody(p, v, 1 / 60, TALL); y = Math.max(y, p.y); } return y; });
  assert.ok(top(leapSpeed) > 0.7 && top(leapSpeed) < top(MOVE.jump) * 0.8);
});

test('it gets over low walls, and not over some that a person gets over', () => {
  assert.ok(LEAP.over < MANTLE.max);
  for (const h of [0.6, 0.9, 1.1, 1.2]) bare([wall(h)], () => { const m = robotWay(START, AHEAD, TALL); assert.ok(m, `${h} m`); assert.ok(m.time > findMantle(START, AHEAD).time); });
  bare([wall(1.4)], () => { assert.ok(findMantle(START, AHEAD)); assert.equal(robotWay(START, AHEAD, TALL), null); });
  // Under a beam a person ducks through where the robot would hit its head.
  bare([wall(1), { min: [-3, 3, -3], max: [3, 3.3, 5], k: '' }], () => { assert.ok(findMantle(START, AHEAD)); assert.equal(robotWay(START, AHEAD, TALL), null); });
});

test('a fall hurts it from two and a half metres on, and every metre one and a half times as much as a person', () => {
  assert.equal(robotHurt(LEAP.jump), 0);
  assert.equal(robotHurt(LEAP.over + LEAP.jump), 0);
  assert.equal(robotHurt(2.4), 0);
  assert.ok(robotHurt(2.5) > 0 && fallHurt(2.5) === 0 && FALL.safe > LEAP.hurts);
  for (const d of [4, 5, 7]) { assert.equal(robotHurt(d + 1) - robotHurt(d), (fallHurt(d + 1) - fallHurt(d)) * 1.5); assert.ok(robotHurt(d) >= fallHurt(d) * 1.5); }
});

test('its arms and shoulders stay out of the walls, however it walks and turns', () => {
  const room = [wall(5, 1), { min: [-9, 0, -9], max: [-4, 5, 9], k: '' }];
  // Straight at a wall, slantwise along it, and turning before it
  for (const [vx, vz, turn] of [[0, 3, 0], [2, 2.2, 0], [0, 3, 1.9], [-2, 2, -1.9]]) bare(room, () => {
    const p = { x: 0, y: 0, z: -2 };
    let yaw = Math.PI, was;
    for (let i = 0; i < 150; i++) {
      was = { ...p, yaw };
      const v = { x: vx, y: 0, z: vz };
      moveBody(p, v, 1 / 60, TALL);
      yaw = squeeze(p, v, yaw + turn / 60, was, TALL);
      assert.ok(stuck(p, yaw) < 0.011, `${vx} ${vz} ${turn}: ${stuck(p, yaw)}`);
    }
    if (vx > 0) assert.ok(p.x > 2, 'it slides along the wall');
  });
  // In a lane too narrow to turn in it stays as it stands, and can still leave
  bare([{ min: [-9, 0, -9], max: [-1.75, 5, 9], k: '' }, { min: [1.75, 0, -9], max: [9, 5, 9], k: '' }], () => {
    const p = { x: 0, y: 0, z: 0 };
    let yaw = 0;
    for (let i = 0; i < 60; i++) { const was = { ...p, yaw }, v = { x: 0, y: 0, z: -3 }; moveBody(p, v, 1 / 60, TALL); yaw = squeeze(p, v, yaw, was, TALL); }
    assert.ok(p.z < -2.8);
  });
  // Low walls it can climb do not keep its arms away
  bare([wall(LEAP.over)], () => {
    const p = { x: 0, y: 0, z: -1 };
    for (let i = 0; i < 90; i++) { const was = { ...p, yaw: Math.PI }, v = { x: 0, y: 0, z: 3 }; moveBody(p, v, 1 / 60, TALL); squeeze(p, v, Math.PI, was, TALL); }
    assert.ok(robotWay(p, AHEAD, TALL), `${p.z}`);
  });
});

test('a called robot lands where it is called, aside of a roof, or nowhere', () => {
  const at = { x: 0, y: 0, z: 0 }, roof = (n) => ({ min: [-n, 4, -n], max: [n, 4.3, n], k: '' }), floor = { min: [-20, -1, -20], max: [20, 0, 20], k: '' };
  bare([floor], () => assert.deepEqual(dropSpot(at, 0, TALL, 14), at));
  bare([floor, roof(1)], () => { const p = dropSpot(at, 0, TALL, 14); assert.ok(p); assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) > 1.2); });
  bare([floor, roof(6)], () => assert.equal(dropSpot(at, 0, TALL, 14), null));
});
