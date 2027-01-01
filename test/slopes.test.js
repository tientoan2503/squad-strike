import { MOVE, PLAYER } from '../shared/config.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../shared/maps.js';
import { clear, moveBody, overlaps, rayWorld, topAt, useMap } from '../shared/map.js';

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
  for (const b of map.boxes.filter((q) => q.ramp && q.ramp[0] !== 'd')) for (const dir of [1, -1]) for (const speed of [2, 6.5, 11]) {
    const way = cross(b, dir, speed), i = b.ramp[0] === 'x' ? 0 : 2, k = Math.abs(b.ramp[2] - b.ramp[1]) / (b.max[i] - b.min[i]), most = k * speed * DT + 0.012;
    assert.ok(way.length < 1999, `stuck on ${b.min} at ${way.at(-1).y}`);
    assert.ok(Math.abs(way.at(-1).y - (dir > 0 ? b.ramp[2] : b.ramp[1])) < 0.02, `ends at ${way.at(-1).y}`);
    way.forEach((w, n) => {
      if (n > 1) assert.ok(w.on, `loses the ground on ${b.min} at ${speed} m/s`);
      if (n) assert.ok(Math.abs(w.y - way[n - 1].y) <= most, `jumps ${(w.y - way[n - 1].y).toFixed(3)} m on ${b.min}`);
    });
  }
});

for (const map of sloped.filter((m) => m.boxes.some((b) => b.ramp?.[0] === 'd'))) test(`${map.id}: slopes that run slantwise carry people up and down too`, () => {
  useMap(map.id);
  const hills = Map.groupBy(map.boxes.filter((b) => b.ramp?.[0] === 'd' && b.k !== 'arch'), (b) => b.ramp.join());
  let tried = 0;
  // Slopes with level ground at both ends; the pieces of an arch follow each other and are walked in rift.test.js.
  for (const [, parts] of hills) for (const dir of [1, -1]) for (const speed of [2, 6.5, 11]) {
    const [, lo, hi, a, c, from, to] = parts[0].ramp, over = (x, z) => parts.some((b) => !clear(b, x, z));
    // Every line across it that is free of objects.
    for (let side = -60; side < 60; side += 0.5) {
      const at = (t) => [a * t - c * side, c * t + a * side], tall = Math.max(lo, hi);
      if (![0, 0.25, 0.5, 0.75, 1].every((q) => [-0.6, 0, 0.6].every((w) => { const [x, z] = at(from + 0.05 + (to - from - 0.1) * q); return over(x - c * w, z + a * w); }))) continue;
      const height = (t) => lo + (hi - lo) * Math.min(1, Math.max(0, (t - from) / (to - from)));
      if ([from - 0.9, to + 0.9, ...[-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((q) => from + ((to - from) * q) / 8)].some((t) => { const [x, z] = at(t); return overlaps(x, height(t) + 0.45, z, 1.3); })) continue;
      const [x, z] = at(dir > 0 ? from - 0.9 : to + 0.9), p = { x, y: (dir > 0 ? lo : hi) + 0.001, z }, v = { x: 0, y: 0, z: 0 };
      if (overlaps(p.x, p.y, p.z, 1.75) || !overlaps(p.x, p.y - 0.1, p.z, 0.05) && p.y > 0.01) continue;
      let y = p.y, n = 0;
      const t = () => a * p.x + c * p.z;
      for (; n < 1500 && (dir > 0 ? t() < to + 0.8 : t() > from - 0.8); n++) {
        v.x = a * dir * speed; v.z = c * dir * speed; v.y -= G * DT;
        const on = moveBody(p, v, DT, 1.75);
        assert.ok(on || n < 2, `loses the ground at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        assert.ok(Math.abs(p.y - y) < (Math.abs(hi - lo) / (to - from)) * speed * DT * 1.5 + 0.012 || n < 2, `jumps ${(p.y - y).toFixed(3)} m at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        y = p.y;
      }
      assert.ok(n < 1500 && Math.abs(p.y - (dir > 0 ? hi : lo)) < 0.02, `stuck at ${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)}`);
      tried++;
    }
  }
  assert.ok(tried > hills.size * 6, `${tried} walks on ${hills.size} slopes`);
});

for (const map of sloped) test(`${map.id}: shots stop on the face of a slope`, () => {
  useMap(map.id);
  for (const b of map.boxes.filter((q) => q.ramp)) for (const t of [0.1, 0.5, 0.9]) {
    // Well inside the slope: there may be the stones of an archway at its corners.
    const at = (i) => b.min[i] + (b.max[i] - b.min[i]) * (b.ramp[0] === 'd' || (b.ramp[0] === 'x') === (i === 0) ? t : 0.35 + 0.3 * t), x = at(0), z = at(2), y = topAt(b, x, z);
    if (clear(b, x, z) || overlaps(x, y + 0.02, z, 1.4, 0.4)) continue;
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
      if ([0, 1, 2, 3].some((d) => p.x + d > b.max[0] || overlaps(p.x + d, p.y, p.z, 1.75) || !overlaps(p.x + d, p.y - 0.1, p.z, 0.05))) continue;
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

test('whoever stands still stays on the ground however short a frame is', () => {
  useMap('yard');
  const p = { x: -3.5, y: 2.5, z: 13 }, v = { x: 0, y: 0, z: 0 }, step = (dt) => { v.y -= MOVE.grav * dt; return moveBody(p, v, dt, PLAYER.h); };
  for (let i = 0; i < 60; i++) step(1 / 60);
  const y = p.y;
  for (const dt of [0.006, 0.001, 0.006, 0.0005, 0.0001, 0.002, 0.016]) { assert.equal(step(dt), true, `${dt * 1000} ms`); assert.ok(Math.abs(p.y - y) < 1e-6); }
});
