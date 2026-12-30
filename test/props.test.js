import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAPS } from '../shared/maps.js';
import { clear, overlaps, rayWorld, useMap } from '../shared/map.js';
import { PROPS, solids } from '../shared/props.js';

test('every object has a model and every model an object', () => {
  const [head] = JSON.parse(readFileSync(new URL('../public/props.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(head.props).sort(), Object.keys(PROPS).sort());
});

test('a turned and scaled object is solid where it stands', () => {
  const [b] = solids([{ id: 'sacks', p: [10, 1, 5], turn: 90, s: [2, 1, 1] }]), [w, h, d] = PROPS.sacks.size;
  [10 - d / 2, 1, 5 - w, 10 + d / 2, 1 + h, 5 + w].forEach((v, i) => assert.ok(Math.abs([...b.min, ...b.max][i] - v) < 1e-3));
  // A round one stops people as far as it reaches on every side, but not in the corners of its box.
  const [foot] = solids([{ id: 'column', p: [4, 0, 6], turn: 30 }]), r = PROPS.column.size[0] / 2;
  for (let i = 0; i < 8; i++) for (const [k, open] of [[0.98, false], [1.1, true]]) assert.equal(clear(foot, 4 + r * k * Math.cos((i * Math.PI) / 4), 6 + r * k * Math.sin((i * Math.PI) / 4)) || r * k * Math.max(Math.abs(Math.cos((i * Math.PI) / 4)), Math.abs(Math.sin((i * Math.PI) / 4))) > r, open);
  assert.equal(solids([{ id: 'flowerbox', p: [0, 0, 0] }]).length, 0);
  // An awning reaches out from its wall, whichever way that faces.
  const far = solids([{ id: 'awning', p: [3, 2, 7], turn: 270 }]);
  assert.ok(Math.abs(Math.min(...far.map((q) => q.min[0])) - (3 - PROPS.awning.size[2])) < 1e-3 && far.every((q) => q.max[0] < 3.001));
});

for (const map of Object.values(MAPS).filter((m) => m.objects?.length)) test(`${map.id}: objects are known, stand on something and stop people`, () => {
  useMap(map.id);
  for (const o of map.objects) {
    const at = `${o.id} at ${o.p}`;
    assert.ok(PROPS[o.id], at);
    assert.ok(o.p.every(Number.isFinite) && (!o.c || /^#[0-9a-f]{6}$/.test(o.c)), at);
    if (!PROPS[o.id].solid) continue;
    const [x, y, z] = o.p, h = PROPS[o.id].size[1] * (o.s?.[1] ?? 1);
    assert.ok(overlaps(x, y + 0.1, z, h - 0.2), `can be walked through: ${at}`);
    assert.ok(y < 0.01 || overlaps(x, y - 0.1, z, 0.05), `floating: ${at}`);
  }
});

/** Whether none of a, seen from above, lies in a box with slanting sides. */
function beside(a, b) {
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) if (!clear(b, a.min[0] + 0.03 + ((a.max[0] - a.min[0] - 0.06) * i) / 12, a.min[2] + 0.03 + ((a.max[2] - a.min[2] - 0.06) * j) / 12)) return false;
  return true;
}
for (const map of Object.values(MAPS).filter((m) => m.objects?.length)) test(`${map.id}: objects are not stuck in walls or in each other`, () => {
  const things = map.boxes.filter((b) => b.prop), into = (a, b) => Math.min(...[0, 1, 2].map((i) => Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i])));
  for (const a of things) for (const b of map.boxes) if (a !== b && !b.ramp && !(a.quad && (!b.prop || b.quad)) && !(b.quad && !a.prop)) assert.ok(into(a, b) < 0.03 || (b.cuts && beside(a, b)), `${a.prop} at ${a.min} is in ${b.prop ?? 'a wall'} at ${b.min}`);
});

for (const map of Object.values(MAPS).filter((m) => m.blocks && !m.water)) test(`${map.id}: nobody walks through the stones of an archway`, () => {
  useMap(map.id);
  const mouths = map.decor.filter((o) => o.k === 'portal');
  assert.ok(mouths.length);
  for (const { p, ry, w, h } of mouths) {
    const at = (x, y) => overlaps(p[0] + x * Math.cos(ry), p[1] + y, p[2] - x * Math.sin(ry), 0.1, 0.01);
    for (const s of [-1, 1]) assert.ok(at(s * (w / 2 - 0.15), 1.2), `post at ${p}`);
    assert.ok(at(0, h - 0.3), `beam at ${p}`);
    assert.ok(!at(0, 1.2), `closed: ${p}`);
  }
});

for (const map of Object.values(MAPS).filter((m) => m.blocks && (m.models?.length || m.objects.some((o) => o.id === 'car')))) test(`${map.id}: shots pass where a car or a pillar has nothing, and stop where it has something`, () => {
  useMap(map.id);
  // From one metre to the side of a point, straight at it and one metre past it.
  const free = (x, y, z, along = 'z', far = 2) => rayWorld(along === 'z' ? [x, y, z - far / 2] : [x - far / 2, y, z], along === 'z' ? [0, 0, 1] : [1, 0, 0], far) >= far;
  const cars = map.objects.filter((o) => o.id === 'car' && !o.turn), pillars = map.models ?? [];
  assert.ok(cars.length || pillars.length);
  for (const { p: [x, y, z] } of cars) {
    for (const [dx, h, open] of [[-1.9, 1.3, true], [1.9, 1.3, true], [0, 0.15, true], [0, 1.4, false], [-1.9, 0.6, false], [0, 0.6, false]]) assert.equal(free(x + dx, y + h, z, 'z', 2.2), open, `car at ${x}, ${z}: ${dx} along, ${h} up`);
  }
  for (const { min, max } of pillars) {
    const x = min[0] + (max[0] - min[0]) * 0.06, z = (min[2] + max[2]) / 2, y = (min[1] + max[1]) / 2, far = max[2] - min[2] + 0.2; // short, as a wall may stand right behind
    assert.ok(free(x, y, z, 'z', far) && !free(x, min[1] + 0.2, z, 'z', far) && !free(x, max[1] - 0.2, z, 'z', far) && !free((min[0] + max[0]) / 2, y, z, 'z', far), `pillar at ${min}`);
  }
});
