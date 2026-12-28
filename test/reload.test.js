import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { clicks, handle, lean } from '../src/weapons/reload.ts';
import { WEAPONS } from '../shared/config.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const way = { along: V(0.8, 0.3, -0.5), back: V(-0.4, -0.9, 0), wrist: V() };
const gun = () => { const mag = new THREE.Object3D(), bolt = new THREE.Object3D(); mag.userData.home = V(0, 0, -0.1); return { mag, bolt, gripL: V(0, 0, -0.3) }; };
const at = (id, g, u) => handle(id, g, u * WEAPONS[id].reload, WEAPONS[id].reload, V(-0.3, -0.4, 0), [way, way]);

for (const id of Object.keys(WEAPONS).filter((k) => WEAPONS[k].reload)) {
  test(`${id}: hands travel without skipping, and everything ends where it began`, () => {
    const g = gun(), last = [null, null], step = 1 / 60 / WEAPONS[id].reload;
    for (let u = 0; u <= 1; u += step) at(id, g, u).forEach((h, i) => {
      if (last[i]) assert.ok(h.at.distanceTo(last[i]) < 0.16, `hand ${i} skips ${h.at.distanceTo(last[i]).toFixed(2)} m at ${u.toFixed(2)}`);
      last[i] = h.at.clone();
    });
    const [r, l] = at(id, g, 1);
    assert.ok(g.mag.position.distanceTo(g.mag.userData.home) < 1e-6 && g.mag.visible);
    assert.ok(g.bolt.position.length() < 1e-6 && Math.abs(g.bolt.rotation.z) < 1e-6);
    assert.ok(r.at.length() < 1e-6 && l.at.distanceTo(g.gripL) < 1e-6);
    for (const u of [0, 1]) assert.ok(Math.abs(lean(id, u).up) < 1e-6 && Math.abs(lean(id, u).roll) < 1e-6);
  });
  test(`${id}: any moment can be shown on its own`, () => {
    const a = gun(), b = gun();
    for (let u = 0; u < 0.5; u += 0.01) at(id, a, u);
    const x = at(id, a, 0.5)[1].at.clone(), y = at(id, b, 0.5)[1].at.clone();
    assert.ok(x.distanceTo(y) < 1e-9 && a.mag.position.distanceTo(b.mag.position) < 1e-9);
    const c = clicks(id).map((k) => k.u);
    assert.deepEqual(c, [...c].sort((p, q) => p - q));
  });
}
