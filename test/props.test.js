import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAPS } from '../shared/maps.js';
import { overlaps, useMap } from '../shared/map.js';
import { PROPS, solids } from '../shared/props.js';

test('every object has a model and every model an object', () => {
  const [head] = JSON.parse(readFileSync(new URL('../public/props.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(head.props).sort(), Object.keys(PROPS).sort());
});

test('a turned and scaled object is solid where it stands', () => {
  const [b] = solids([{ id: 'cart', p: [10, 1, 5], turn: 90, s: [2, 1, 1] }]), [w, h, d] = PROPS.cart.size;
  [10 - d / 2, 1, 5 - w, 10 + d / 2, 1 + h, 5 + w].forEach((v, i) => assert.ok(Math.abs([...b.min, ...b.max][i] - v) < 1e-3));
  assert.equal(solids([{ id: 'balcony', p: [0, 0, 0] }]).length, 0);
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

for (const map of Object.values(MAPS).filter((m) => m.objects?.length)) test(`${map.id}: objects are not stuck in walls or in each other`, () => {
  const things = map.boxes.filter((b) => b.prop), into = (a, b) => Math.min(...[0, 1, 2].map((i) => Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i])));
  for (const a of things) for (const b of map.boxes) if (a !== b && !b.ramp) assert.ok(into(a, b) < 0.03, `${a.prop} at ${a.min} is in ${b.prop ?? 'a wall'} at ${b.min}`);
});
