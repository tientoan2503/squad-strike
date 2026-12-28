import test from 'node:test';
import assert from 'node:assert/strict';
import { BOXES, MAP, topAt, useMap } from '../shared/map.js';
import { PLAYER } from '../shared/config.js';
import { MAP_IDS } from '../shared/maps.js';
import { surfaceAt } from '../src/audio/surface.ts';

test('every map tells its pavings apart by sound, on stairs and raised ground too', () => {
  for (const id of MAP_IDS) {
    useMap(id);
    const heard = new Set();
    for (const f of MAP.decor.filter((d) => d.k === 'ramp')) {
      const steps = BOXES.filter((b) => !b.k && b.min[0] >= f.p[0] - f.w / 2 - 0.01 && b.max[0] <= f.p[0] + f.w / 2 + 0.01 && b.min[2] >= f.p[2] - f.d / 2 - 0.01 && b.max[2] <= f.p[2] + f.d / 2 + 0.01);
      assert.ok(steps.length, `${id}: steps lie within their ramp`);
    }
    for (let x = -MAP.half.x + 1; x < MAP.half.x; x += 2) for (let z = -MAP.half.z + 1; z < MAP.half.z; z += 2) heard.add(surfaceAt(x, 0, z));
    for (const b of BOXES.filter((b) => b.k === 'ground')) heard.add(surfaceAt((b.min[0] + b.max[0]) / 2, b.max[1], (b.min[2] + b.max[2]) / 2));
    assert.ok(heard.size >= 2, `${id}: ${[...heard]}`);
  }
  useMap('dunes');
  const car = BOXES.find((b) => b.k === 'car');
  assert.equal(surfaceAt((car.min[0] + car.max[0]) / 2, car.max[1], (car.min[2] + car.max[2]) / 2), 'metal');
  assert.equal(surfaceAt(1, 0, -9), 'gravel');
});

test('smooth slopes sound like the stairs they show, and loose objects like what they are made of', () => {
  useMap('toscana_blocks');
  const mid = (b) => [(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2], paved = { grass: 'grass', plank: 'wood', sand: 'gravel', terra: 'tile', patio: 'tile', marble: 'tile' };
  const slopes = BOXES.filter((b) => b.ramp);
  assert.ok(slopes.length);
  for (const b of slopes) {
    const [x, z] = mid(b), look = MAP.decor.find((d) => d.k === 'ramp' && Math.abs(d.p[0] - x) < 0.01 && Math.abs(d.p[2] - z) < 0.01);
    assert.equal(surfaceAt(x, topAt(b, x, z, PLAYER.r), z), paved[look.m] ?? 'stone', `${look.m} at ${x}, ${z}`);
  }
  for (const [prop, heard] of Object.entries({ crate: 'crate', cart: 'crate', car: 'metal', tarp: 'soft' })) {
    const b = BOXES.find((q) => q.prop === prop), [x, z] = mid(b);
    assert.equal(surfaceAt(x, b.max[1], z), heard, prop);
  }
});
