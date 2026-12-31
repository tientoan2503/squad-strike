import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AGENTS, F } from '../shared/config.js';
import { HITS, MOTIONS, VAULTS, bodyOf, follow, motionOf, rayPlayer, still, vaulting } from '../shared/hit.js';
import { BOXES } from '../shared/map.js';
import { AFTER, crossing, mantleAt } from '../shared/mantle.js';
import { pathZones } from '../dev/savehit.mjs';
import { poseSum } from '../dev/posesum.js';
import { duel } from './support/duel.js';

const VAULT = F.VAULT | F.AIR | F.CROUCH, poses = JSON.parse(fs.readFileSync(new URL('../src/pose.json', import.meta.url), 'utf8'));

test('the hit zones belong to the poses of today', () => {
  assert.ok(pathZones(VAULTS));
  for (const id in AGENTS) {
    assert.deepEqual(Object.keys(HITS.own[id]).sort(), [...MOTIONS].sort());
    for (const [m, sum] of Object.entries(VAULTS[id].from)) assert.equal(sum, poseSum(poses, id, m), `${id}, ${m}: the pose has changed and nobody said whether the hit zones go with it. Save it on /dev/, or measure again there on the tab "Vùng trúng đạn"`);
  }
});
test('every motion has its own zones, and one goes over into the next without a jump', () => {
  const head = (s) => bodyOf('loi', s).head.at, F0 = { [0]: 'idle', [F.ADS]: 'ads', [F.CROUCH]: 'crouch', [F.CROUCH | F.ADS]: 'crouchAds', [F.SLIDE]: 'slide', [F.AIR]: 'air' };
  for (const [f, name] of Object.entries(F0)) {
    const m = still();
    for (let i = 0; i < 60; i++) follow(m, 0.05, +f, 0, 0);
    assert.equal(motionOf(+f), name);
    head({ f: +f, motion: m }).forEach((v, i) => assert.ok(Math.abs(v - head({ f: +f, motion: name })[i]) < 1e-3, name));
  }
  // Running, backwards and sideways, as the figure is moved: vx to the left, vz to the front.
  for (const [vx, vz, f, name] of [[0, 5, 0, 'run'], [0, -5, 0, 'back'], [5, 0, 0, 'side'], [-5, 0, 0, 'side'], [0, 7, F.SPRINT, 'sprint'], [0, 3, F.ADS, 'aimWalk'], [0, 3, F.CROUCH, 'sneak'], [0, 3, F.CROUCH | F.ADS, 'sneakAds']]) {
    const m = still();
    let last = head({ f, motion: m });
    for (let i = 0; i < 120; i++) { follow(m, 1 / 60, f, vx, vz); const now = head({ f, motion: m }); assert.ok(Math.hypot(...now.map((v, k) => v - last[k])) < 0.12); last = now; }
    last.forEach((v, i) => assert.ok(Math.abs(v - head({ f, motion: name })[i]) < 1e-2, name));
  }
});
test('the head goes back looking up and forward looking down', () => {
  for (const id in AGENTS) { const z = (pitch) => bodyOf(id, { f: 0, pitch }).head.at[2]; assert.ok(z(0.7) > z(0) + 0.1 && z(-0.7) < z(0) - 0.05, id); }
});
test('the server follows how somebody moves and where they look', (t) => {
  const g = duel(t, 'loi', 'sen'), { q } = g;
  for (let i = 0; i < 20; i++) { q.z -= 0.35; Object.assign(q, { yaw: 0, f: F.MOVING | F.SPRINT, pitch: 0.4 }); g.run(50); }
  assert.ok(q.motion.sprint > 0.99 && q.motion.dz > 0.99 && Math.abs(q.motion.speed - 7) < 0.1);
  const past = g.room.poseAt(q, q.hist.at(-3).t + 25);
  assert.deepEqual([past.pitch, past.f], [0.4, F.MOVING | F.SPRINT]);
  assert.ok(past.motion.sprint > 0.9);
  bodyOf('sen', past).head.at.forEach((v, i) => assert.ok(Math.abs(v - bodyOf('sen', { f: 0, motion: 'sprint', pitch: 0.4 }).head.at[i]) < 0.02));
});
test('somebody finishing off another has the zones of that', (t) => {
  const g = duel(t, 'loi', 'sen'), { p, room } = g;
  p.exe = { killer: p, victim: null, at: g.now() - 500, times: { lower: 0.17, draw: 0.28, hold: 0.08, stab: 0.12, stay: 0.11, sheathe: 0.16, grip: 0.08, lift: 0.2, linger: 0 } };
  room.now = g.now();
  const [, s] = room.foes(g.q, g.now()).find(([x]) => x === p);
  assert.ok(s.over.kill && Math.abs(s.over.k - 0.5 / 1.2) < 1e-6);
  assert.notDeepEqual(bodyOf('loi', s), bodyOf('loi', { f: 0 }));
  p.exe = null;
});
test('zones on the way over follow the body and end where the usual ones are', () => {
  for (const id in AGENTS) {
    const at = (k, high, rest = 0) => bodyOf(id, { f: rest ? 0 : VAULT, over: { high, k, rest } }).head.at[1];
    assert.ok(at(0.5, 1) < bodyOf(id, { f: F.CROUCH }).head.at[1] - 0.2, `${id}: the head goes down over something high`);
    assert.ok(at(0.5, 1) < at(0.5, 0), `${id}: further than over something low`);
    assert.ok(Math.abs(at(1, 1, 1) - bodyOf(id, { f: 0 }).head.at[1]) < 1e-9);
    // No jump that a bullet could fall into.
    for (const high of [0, 0.5, 1]) for (let k = 0; k < 1; k += 0.02) assert.ok(Math.abs(at(k + 0.02, high) - at(k, high)) < 0.06, `${id} at ${k}`);
  }
  const m = { x: 0, y: 0, z: 0, dx: 0, dz: 1, edge: 0.1, far: 1.6, top: 1, time: 0.6 };
  assert.deepEqual([crossing(m, -0.01), crossing(m, 0.61 + AFTER)], [null, null]);
});
test('zones on the way over are mirrored with the gun', () => {
  const over = { high: 1, k: 0.5, rest: 0 }, at = (x, y, f) => rayPlayer([x, y, -5], [0, 0, 1], { x: 0, y: 0, z: 0, yaw: 0, f, over }, 'loi')?.part;
  for (let x = -0.6; x <= 0.6; x += 0.05) for (let y = -0.3; y < 1.2; y += 0.1) assert.equal(at(x, y, VAULT | F.LEFT), at(-x, y, VAULT));
});
test('on the server a shot at the head of somebody going over a wall hits the head, and one above them nothing', (t) => {
  const g = duel(t, 'loi', 'sen'), { p, q, room } = g;
  // q goes over a wall toward +z; p stands to the side.
  Object.assign(p, { x: -15, z: 1 });
  Object.assign(q, { x: -4, y: 0, z: 0, yaw: Math.PI });
  g.run(100);
  const from = { x: q.x, y: 0, z: q.z, yaw: Math.PI }, wall = { min: [-6, 0, 0.8], max: [-2, 1.1, 1.2], k: 'conc' };
  BOXES.push(wall);
  try {
    const way = vaulting('sen', from), began = g.now(), hits = [];
    assert.ok(Math.abs(way.top - 1.1) < 0.05);
    for (let n = 1; (n * 50) / 1000 < way.time; n++) {
      Object.assign(q, mantleAt(way, n * 0.05), { f: VAULT });
      room.tick(began + n * 50);
      assert.ok(q.over && Math.abs(q.over.k - (n * 0.05) / way.time) < 1e-6);
    }
    const last = q.hist.at(-1).t;
    for (const when of [0.45, 0.6, 0.75].map((k) => began + way.time * 1000 * k)) {
      const s = room.poseAt(q, when), b = bodyOf('sen', s), c = Math.cos(-s.yaw), n = Math.sin(-s.yaw), [x, y, z] = b.head.at;
      const head = [s.x + x * c - z * n, s.y + y, s.z + x * n + z * c], shot = (to) => { const o = [p.x, 1.6, p.z], d = to.map((v, i) => v - o[i]), l = Math.hypot(...d); return room.trace(p, o, d.map((v) => v / l), room.foes(p, when)); };
      hits.push(shot(head).part);
      // Where the zone of a crouch had the head.
      assert.equal(shot([head[0], s.y + bodyOf('sen', { f: F.CROUCH }).head.at[1] + 0.1, head[2]]).hit, null);
    }
    assert.ok(last <= began + way.time * 1000);
    assert.deepEqual(hits, ['head', 'head', 'head']);
    q.f = 0;
    for (let n = 1; n < 20; n++) room.tick(last + n * 50);
    assert.deepEqual([q.over, q.vault], [null, null]);
  } finally { BOXES.splice(BOXES.indexOf(wall), 1); }
});

/** Feet of somebody: [left, right], each its far end. */
const feet = (id, s) => ['footL', 'footR'].map((b) => bodyOf(id, s).legs.find((l) => l[4] === b)[2]);
test('the legs go along with the steps, one after the other', () => {
  for (const id in AGENTS) for (const [motion, axis, far] of [['run', 2, 0.35], ['back', 2, 0.25], ['sprint', 2, 0.35], ['side', 0, 0.15], ['sneak', 2, 0.1]]) {
    const at = (steps) => feet(id, { f: 0, motion, steps }), path = Array.from({ length: 32 }, (_, i) => at((i / 32) * Math.PI * 2));
    for (const i of [0, 1]) { const l = path.map((p) => p[i][axis]); assert.ok(Math.max(...l) - Math.min(...l) > far, `${id}, ${motion}`); }
    // Half a turn on, the other leg is the one ahead, or behind.
    if (axis === 2) { const apart = ([l, r]) => r[2] - l[2]; assert.ok((apart(at(Math.PI)) - apart(at(0))) * (motion === 'back' ? -1 : 1) > far, `${id}, ${motion}: the right leg leads at 0`); }
    // No jump, also not from one turn to the next.
    path.forEach((p, i) => p.forEach((foot, k) => assert.ok(Math.hypot(...foot.map((v, c) => v - path[(i + 1) % 32][k][c])) < 0.3, `${id}, ${motion}`)));
  }
});
test('a bullet meets the leg where it is, and goes through the gap where it was', () => {
  const s = (steps) => ({ x: 0, y: 0, z: 0, yaw: 0, f: 0, motion: 'sprint', steps }), shot = (z, y, steps) => rayPlayer([-5, y, z], [1, 0, 0], s(steps), 'loi')?.part;
  let gaps = 0;
  for (let i = 0; i < 16; i++) {
    const now = (i / 16) * Math.PI * 2, [x, y, z] = feet('loi', s(now))[0];
    assert.ok(['foot', 'shin'].includes(shot(z, y, now)) && Number.isFinite(x));
    if (!shot(z, y, now + Math.PI / 2)) gaps++;
  }
  assert.ok(gaps > 8, `${gaps}`);
});
test('everybody is told where the steps of the others are, and the server hits them there', (t) => {
  const g = duel(t, 'loi', 'sen'), { q } = g, seen = [];
  for (let i = 0; i < 20; i++) { q.z -= 0.25; Object.assign(q, { yaw: 0, f: F.MOVING }); g.run(50); seen.push(g.got('snap', 'a').at(-1).ps.find((r) => r[0] === q.id)[8]); }
  const pace = (seen.at(-1) - seen.at(-6)) / 0.25;
  assert.ok(pace > 7 && pace < 14, `${pace}`);
  assert.ok(seen.every((v, i) => !i || v >= seen[i - 1]));
  const [a, b] = q.hist.slice(-2), past = g.room.poseAt(q, (a.t + b.t) / 2);
  assert.ok(Math.abs(past.motion.steps - (a.motion.steps + b.motion.steps) / 2) < 1e-9 && Math.abs(b.motion.steps - seen.at(-1)) < 0.006);
  // Standing still, so do the legs.
  g.run(1500);
  const stop = q.motion.steps;
  g.run(500);
  assert.equal(q.motion.steps, stop);
});
test('no bullet gets through the middle of somebody from the head down to between the legs', () => {
  for (const id in AGENTS) for (const motion of ['idle', 'ads', 'crouch', 'crouchAds', 'run', 'back', 'sprint', 'aimWalk', 'sneak']) for (const steps of [0, 1.5, 3, 4.5]) {
    const s = { x: 0, y: 0, z: 0, yaw: 0, f: 0, motion, steps }, b = bodyOf(id, s), [x, top] = b.head.at, hips = b.legs.filter((l) => l[0] === 'thigh').reduce((n, l) => n + l[1][1] / 2, 0);
    for (let y = hips - 0.12; y < top; y += 0.02) assert.ok(rayPlayer([x * ((y - hips) / (top - hips)), y, -5], [0, 0, 1], s, id), `${id}, ${motion}: ${y.toFixed(2)}`);
  }
});
