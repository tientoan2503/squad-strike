import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS, WEAPONS } from '../shared/config.js';
import { recoilOf, spreadOf } from '../src/weapons/gunplay.ts';

const still = { speed: 0, crouched: false, air: false, scoped: 0, burst: 0 };
const guns = [...new Set(Object.values(AGENTS).flatMap((a) => a.weapons))].map((id) => [id, WEAPONS[id]]);

test('standing still the first shot goes to the crosshair, moving and jumping scatter it, crouching steadies it', () => {
  for (const [id, w] of guns) {
    const at = (s) => spreadOf(w, { ...still, ...s });
    if (!w.scope && w.pellets === 1) assert.ok(Math.tan(at({})) * 15 < 0.2, `${id}: hits a head 15 m away`);
    assert.equal(at({ speed: 0.2 }), at({}), `${id}: almost standing`);
    assert.ok(at({ speed: 1 }) > at({ speed: 0.6 }) && at({ speed: 0.6 }) > at({}) && at({ air: true }) > at({ speed: 1 }), `${id}: moving`);
    assert.ok(at({ crouched: true }) < at({}) && at({ crouched: true, burst: 20 }) < at({ burst: 20 }), `${id}: crouched`);
  }
});

test('crouching takes away part of the recoil, and only the two scoped rifles can be aimed through', () => {
  for (const [id, w] of guns) {
    const sum = (low) => { let up = 0, side = 0; for (let n = 0; n < Math.min(20, w.mag); n++) { const r = recoilOf(w, n, low, 1, () => 0.8); up += r.up; side += Math.abs(r.side); } return [up, side]; };
    const [up, side] = sum(false), [u, s] = sum(true);
    assert.ok(u < up * 0.65 && s < side * 0.5, id);
  }
  assert.deepEqual(guns.filter(([, w]) => w.scope).map(([id]) => id).sort(), ['dmr', 'sniper']);
  assert.ok(spreadOf(WEAPONS.sniper, { ...still, scoped: 1 }) < 0.001 && spreadOf(WEAPONS.sniper, still) > 0.05);
});
