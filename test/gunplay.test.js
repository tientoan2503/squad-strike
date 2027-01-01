import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS, HIP, WEAPONS } from '../shared/config.js';
import { Grip, recoilOf, spreadOf } from '../src/weapons/gunplay.ts';

const still = { speed: 0, crouched: false, air: false, aimed: 0, burst: 0 };
const guns = [...new Set(Object.values(AGENTS).flatMap((a) => a.weapons))].map((id) => [id, WEAPONS[id]]);

test('standing still the first shot goes to the crosshair, moving and jumping scatter it, crouching steadies it', () => {
  for (const [id, w] of guns) {
    const at = (s) => spreadOf(w, { ...still, ...s });
    if (!w.scope && w.pellets === 1) assert.ok(Math.tan(at({ aimed: 1 })) * 15 < 0.2 && Math.tan(at({})) * 7 < 0.2, `${id}: hits a head 15 m away when aimed, 7 m from the hip`);
    assert.equal(at({ speed: 0.2 }), at({}), `${id}: almost standing`);
    assert.ok(at({ speed: 1 }) > at({ speed: 0.6 }) && at({ speed: 0.6 }) > at({}) && at({ air: true }) > at({ speed: 1 }), `${id}: moving`);
    assert.ok(at({ crouched: true }) < at({}) && at({ crouched: true, burst: 20 }) < at({ burst: 20 }), `${id}: crouched`);
  }
});

test('crouching takes away part of the recoil, and every gun can be aimed', () => {
  for (const [id, w] of guns) {
    const sum = (low, aimed = 0) => { let up = 0, side = 0; for (let n = 0; n < Math.min(20, w.mag); n++) { const r = recoilOf(w, n, { ...still, crouched: low, aimed }, 1, 0, () => 0.8); up += r.up; side += Math.abs(r.side); } return [up, side]; };
    const [up, side] = sum(false), [u, s] = sum(true);
    assert.ok(u < up * 0.75 && s < side * 0.65, id);
    // Over a plain sight a gun shoots closer together and kicks less; a scope is there to see far.
    assert.ok(!w.scope !== !w.sight, `${id}: a sight or a scope`);
    if (w.sight) assert.ok(sum(false, 1)[0] < up && [{}, { burst: 20 }, { speed: 1 }].every((s) => spreadOf(w, { ...still, ...s, aimed: 1 }) < spreadOf(w, { ...still, ...s })), `${id}: aimed`);
  }
  assert.deepEqual(guns.filter(([, w]) => w.scope).map(([id]) => id).sort(), ['dmr', 'sniper']);
  assert.ok(spreadOf(WEAPONS.sniper, { ...still, aimed: 1 }) < 0.001 && spreadOf(WEAPONS.sniper, still) > 0.05);
});

test('firing from the hip scatters and kicks more, and aiming is as the numbers say', () => {
  const near = (a, b, id) => assert.ok(Math.abs(a - b) < 1e-9, `${id}: ${a} ${b}`), kick = (w, aimed) => recoilOf(w, 0, { ...still, aimed }, 1, 0, () => 0.8).up;
  for (const [id, w] of guns) {
    near(kick(w, 0), w.up * HIP.kick * w.free.up, id);
    near(kick(w, 1), w.up * (w.sight ? 0.72 : 1), id);
    // The pattern of a shotgun and the guns with a scope stay as they are.
    near(spreadOf(w, still), w.spread * (w.sight && w.pellets === 1 ? HIP.spread : 1), id);
    near(spreadOf(w, { ...still, aimed: 1 }), w.scope ? w.scope.spread : w.spread * 0.6, id);
  }
});

/** One magazine from the hip, by a hand that takes back a share of the climb from 0.15 s on. Returns how far the gun threw the view up and how far it strayed, and whether it was taken for held. */
function spray(w, share) {
  const grip = new Grip(), dt = 1 / 60, gap = 60 / w.rpm; let t = 0, next = 0, n = 0, due = 0, up = 0, side = 0;
  for (; n < w.mag; t += dt) {
    if (t >= next) { const r = recoilOf(w, n++, still, 1, grip.held, () => 0.5); next += gap; grip.rise(r.up); up += r.up; side += Math.abs(r.side); if (t > 0.15) due += r.up * share; }
    const by = due * 0.3; due -= by; grip.pull(by); grip.step(dt);
  }
  return { up, side, held: grip.held };
}
test('from the hip a spray climbs when left alone, and pushes to the sides when held down', () => {
  for (const [id, w] of guns) {
    if (!w.auto || !w.sight) continue;
    const free = spray(w, 0), held = spray(w, 1), some = spray(w, 0.1);
    assert.ok(free.held === 0 && some.held < 0.05 && held.held > 0.8, `${id}: told apart, ${held.held}`);
    assert.ok(held.up < free.up * 0.85 && held.side > free.side * 2.5, `${id}: ${JSON.stringify({ free, held })}`);
    assert.ok(free.up > free.side * 1.5, `${id}: climbs`);
    // Over the sight it makes no difference.
    const aimed = { ...still, aimed: 1 };
    assert.deepEqual(recoilOf(w, 12, aimed, 1, 1, () => 0.8), recoilOf(w, 12, aimed, 1, 0, () => 0.8));
  }
});

test('from the hip every gun climbs evenly to the last shot, and eases off over the sight', () => {
  for (const [id, w] of guns) {
    const up = (n, aimed) => recoilOf(w, n, { ...still, aimed }, 1).up;
    for (let n = 1; n < w.mag; n++) assert.ok(Math.abs(up(n, 0) - up(0, 0)) < 1e-9, `${id}: shot ${n}`);
    if (w.auto) assert.ok(up(w.mag - 1, 1) < up(0, 1) * 0.2, id);
  }
});

test('running makes a gun kick harder, crouching less, and aimed crouching hardly differs from standing', () => {
  for (const [id, w] of guns) for (const aimed of [0, 1]) {
    const kick = (s) => recoilOf(w, 0, { ...still, aimed, ...s }, 1, 0, () => 0.8), stand = kick({}), low = kick({ crouched: true }), run = kick({ speed: 1 });
    assert.ok(run.up > stand.up * 1.1 && run.side > stand.side * 1.1 && kick({ speed: 0.5 }).up < run.up && kick({ air: true }).up > run.up, `${id}: running`);
    assert.equal(kick({ speed: 0.2 }).up, stand.up, `${id}: almost standing`);
    const left = [low.up / stand.up, low.side / stand.side, spreadOf(w, { ...still, aimed, crouched: true }) / spreadOf(w, { ...still, aimed })];
    assert.ok(left.every((k) => aimed ? k > 0.8 && k < 1 : k < 0.83 && k > 0.2), `${id}: crouched, aimed ${aimed}: ${left}`);
  }
});

test('no two guns handle alike', () => {
  const own = guns.map(([id, w]) => { for (const k of ['free', 'held', 'jolt', 'low']) assert.ok(w[k], `${id}: ${k}`); return JSON.stringify([w.free, w.held, w.jolt, w.low]); });
  assert.equal(new Set(own).size, own.length);
});
