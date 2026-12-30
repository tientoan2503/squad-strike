import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MAPS } from '../shared/maps.js';
import { sight, useMap } from '../shared/map.js';
import { PROPS } from '../shared/props.js';
import { faceOf, rayObject, targets } from '../shared/shapes.js';

const put = (id, o = {}) => targets([{ id, p: [0, 0, 0], ...o }], () => true)[0];
const flat = (b, y, x) => rayObject([x, y, -9], [0, 0, 1], b, Infinity);

test('shapes that stop shots are those of the models that are drawn', () => {
  const [head, z] = JSON.parse(readFileSync(new URL('../public/props.json', import.meta.url), 'utf8')), raw = gunzipSync(Buffer.from(z, 'base64'));
  const { shapes } = JSON.parse(readFileSync(new URL('../shared/shapes.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(shapes).sort(), Object.keys(PROPS).filter((id) => PROPS[id].solid || PROPS[id].parts).sort());
  let at = 0;
  for (const [id, groups] of Object.entries(head.props)) {
    const drawn = new Set();
    for (const { v, i, k: sways } of groups) {
      for (let k = 0; k < v; k++) drawn.add([0, 2, 4].map((j) => raw.readInt16LE(at + k * 6 + j)).join());
      at += v * 18 + i * 2 + (sways ? v * 12 : 0);
    }
    if (!shapes[id]) continue;
    const b = Buffer.from(shapes[id].v, 'base64');
    for (let k = 0; k < b.length; k += 6) assert.ok(drawn.has([0, 2, 4].map((j) => b.readInt16LE(k + j)).join()), `${id}: run python art/props.py`);
  }
  assert.equal(at, raw.length);
});

test('shots fly past what is round and leave their holes on it', () => {
  for (const turn of [0, 30, 45, 90]) {
    const column = put('column', { turn }), oak = put('oak', { turn });
    // The shaft is 0.66 to 0.74 wide, a trunk 0.36 at chest height
    assert.ok(flat(column, 2, 0.6) < 9 && flat(column, 2, 0.76) === Infinity && flat(column, 0.1, 0.9) < 9);
    assert.ok(flat(oak, 1.5, 0.25) < 9 && flat(oak, 1.5, 0.5) === Infinity);
    for (let a = 0; a < 6.28; a += 0.2) {
      const d = [-Math.cos(a), 0, -Math.sin(a)], o = [-9 * d[0], 2, -9 * d[2]], l = rayObject(o, d, column, Infinity), hit = o.map((v, i) => v + d[i] * l), r = Math.hypot(hit[0], hit[2]);
      assert.ok(r > 0.6 && r < 0.75, `${r}`);
      const { off, n } = faceOf(hit, column, 0.03);
      assert.ok(off < 1e-3 && n[0] * d[0] + n[2] * d[2] < -0.3, `turned away at ${a}: ${n}`);
    }
  }
});

test('shots and sight stop at every object that stands in the way, on every map', () => {
  for (const map of Object.values(MAPS).filter((m) => m.objects?.length)) {
    useMap(map.id);
    const known = sight().objects.length;
    assert.equal(known, map.objects.filter((o) => PROPS[o.id].solid || PROPS[o.id].parts).length);
    for (const b of sight().objects.filter((q) => PROPS[q.id].solid)) {
      const y = b.min[1] + Math.min(0.5, (b.max[1] - b.min[1]) / 2), x = (b.min[0] + b.max[0]) / 2, z = (b.min[2] + b.max[2]) / 2, far = 12;
      const hit = [[1, 0], [0, 1]].some(([dx, dz]) => rayObject([x - dx * far, y, z - dz * far], [dx, 0, dz], b, 2 * far) < 2 * far);
      assert.ok(hit || b.id === 'ribs' || b.id === 'cart' || b.id === 'car', `${map.id}: ${b.id} at ${b.p}`);
    }
  }
});
