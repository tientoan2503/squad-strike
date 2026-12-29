import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../shared/maps.js';
import { moveBody, overlaps, rayWorld, topAt, useMap } from '../shared/map.js';

const DT = 1 / 60, G = 20;
const sloped = Object.values(MAPS).filter((m) => m.boxes.some((b) => b.ramp));

/** Walks across a slope from 1.2 m before it to 1.2 m past it and returns the height at every step. */
function cross(b, dir, speed) {
  const i = b.ramp[0] === 'x' ? 0 : 2, axis = b.ramp[0], other = axis === 'x' ? 'z' : 'x', j = 2 - i;
  const p = { [axis]: dir > 0 ? b.min[i] - 1.2 : b.max[i] + 1.2, [other]: (b.min[j] + b.max[j]) / 2, y: (dir > 0 ? b.ramp[1] : b.ramp[2]) + 0.001 };
  const v = { x: 0, y: 0, z: 0 }, out = [];
  for (let n = 0; n < 2000 && (dir > 0 ? p[axis] < b.max[i] + 1.2 : p[axis] > b.min[i] - 1.2); n++) {
    v[axis] = dir * speed;
    v.y -= G * DT;
    out.push({ on: moveBody(p, v, DT, 1.75), y: p.y });
  }
  return out;
}

for (const map of sloped) test(`${map.id}: slopes are walked up and down without a jolt`, () => {
  useMap(map.id);
  for (const b of map.boxes.filter((q) => q.ramp)) for (const dir of [1, -1]) for (const speed of [2, 6.5, 11]) {
    const way = cross(b, dir, speed), i = b.ramp[0] === 'x' ? 0 : 2, k = Math.abs(b.ramp[2] - b.ramp[1]) / (b.max[i] - b.min[i]), most = k * speed * DT + 0.012;
    assert.ok(way.length < 1999, `stuck on ${b.min} at ${way.at(-1).y}`);
    assert.ok(Math.abs(way.at(-1).y - (dir > 0 ? b.ramp[2] : b.ramp[1])) < 0.02, `ends at ${way.at(-1).y}`);
    way.forEach((w, n) => {
      if (n > 1) assert.ok(w.on, `loses the ground on ${b.min} at ${speed} m/s`);
      if (n) assert.ok(Math.abs(w.y - way[n - 1].y) <= most, `jumps ${(w.y - way[n - 1].y).toFixed(3)} m on ${b.min}`);
    });
  }
});

for (const map of sloped) test(`${map.id}: shots stop on the face of a slope`, () => {
  useMap(map.id);
  for (const b of map.boxes.filter((q) => q.ramp)) for (const t of [0.1, 0.5, 0.9]) {
    // Well inside the slope: there may be the stones of an archway at its corners.
    const at = (i) => b.min[i] + (b.max[i] - b.min[i]) * ((b.ramp[0] === 'x') === (i === 0) ? t : 0.35 + 0.3 * t), x = at(0), z = at(2), y = topAt(b, x, z);
    assert.ok(Math.abs(rayWorld([x, y + 1.5, z], [0, -1, 0]) - 1.5) < 1e-6);
    const d = [0.36, -0.8, 0.48], far = rayWorld([x - d[0], y - d[1], z - d[2]], d);
    assert.ok(Math.abs(far - 1) < 0.02, `${far}`);
  }
});

test('running over raised ground counts as standing on it, also in the long steps of the server', () => {
  for (const map of Object.values(MAPS)) {
    useMap(map.id);
    const wide = map.boxes.filter((b) => !b.ramp && b.max[1] > 0.05 && b.max[1] < 6 && b.max[0] - b.min[0] > 4);
    let tried = 0;
    for (const b of wide) for (const dt of [1 / 60, 0.05]) {
      const p = { x: b.min[0] + 1, y: b.max[1] + 0.001, z: (b.min[2] + b.max[2]) / 2 }, v = { x: 0, y: 0, z: 0 }, from = p.x;
// Only where nothing is in the way for the whole run.
      if ([0, 1, 2, 3].some((d) => p.x + d > b.max[0] || overlaps(p.x + d, p.y, p.z, 1.75))) continue;
      for (let t = 0; t < 0.3; t += dt) {
        v.x = 6.5;
        v.y -= G * dt;
        const on = moveBody(p, v, dt, 1.75);
        if (v.x) assert.ok(on, `${map.id}: loses the ground on ${b.min} at steps of ${dt} s`);
      }
      if (p.x > from + 1) tried++;
    }
    assert.ok(tried > 1, `${map.id}: nothing to run on`);
  }
});
