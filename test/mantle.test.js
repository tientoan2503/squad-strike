import test from 'node:test';
import assert from 'node:assert/strict';
import { F, MANTLE, PLAYER } from '../shared/config.js';
import { duel } from './support/duel.js';
import { BOXES, moveBody, overlaps } from '../shared/map.js';
import { findMantle, mantleAt } from '../shared/mantle.js';
import { PROPS, solids } from '../shared/props.js';

// One object at a time on bare ground: no map is needed, so these hold whatever the maps look like.
const bare = (boxes, run) => { const kept = BOXES.splice(0, BOXES.length, ...boxes); try { return run(); } finally { BOXES.splice(0, BOXES.length, ...kept); } };
const wall = (h, deep, more = {}) => ({ min: [-3, 0, 1], max: [3, h, 1 + deep], k: '', ...more });
const AHEAD = { x: 0, z: 1 }, START = { x: 0, y: 0, z: 0.4 };

/** Goes the whole way and lets the body fall from there. Fails if it ever passes through something. */
function climb(m, where) {
  let p;
  for (let t = 0; t <= m.time + 1 / 60; t += 1 / 60) {
    p = mantleAt(m, t);
    // As the server looks at it.
    assert.equal(overlaps(p.x, p.y + 0.01, p.z, PLAYER.hCrouch - 0.02, PLAYER.r - 0.02), null, `${where}: through something`);
  }
  const v = { x: 0, y: 0, z: 0 };
  let on = false;
  for (let i = 0; i < 60; i++) { v.y -= 20 / 60; on = moveBody(p, v, 1 / 60, PLAYER.h); }
  assert.ok(on && !overlaps(p.x, p.y + 0.01, p.z, PLAYER.h - 0.02), `${where}: does not end up standing`);
  return p;
}

test('no object is passed through on the way over it', () => {
  const rows = [];
  for (const [id, prop] of Object.entries(PROPS)) for (const turn of [0, 90]) {
    const boxes = solids([{ id, p: [0, 0, 0], turn }]);
    if (!boxes.length) continue;
    bare(boxes, () => {
      let over = 0, none = 0, slow = 0;
      const reach = Math.hypot(prop.size[0], prop.size[2]) / 2 + 1;
      for (let a = 0; a < 48; a++) for (const aside of [-0.4, 0, 0.4]) {
        const w = (a / 48) * Math.PI * 2, dir = { x: -Math.sin(w), z: -Math.cos(w) }, p = { x: Math.sin(w) * reach + dir.z * aside, y: 0, z: Math.cos(w) * reach - dir.x * aside }, v = { x: 0, y: 0, z: 0 };
        // Walks up to it, as a player would.
        for (let i = 0; i < 90; i++) { v.x = dir.x * 4; v.z = dir.z * 4; v.y = -1; moveBody(p, v, 1 / 60, PLAYER.h); if (findMantle(p, dir)) break; }
        const m = findMantle(p, dir), where = `${id} ${turn}° from ${a}`;
        if (!m) { none++; continue; }
        const end = climb(m, where);
        assert.ok(m.top - p.y <= MANTLE.max + 0.03, `${where}: too high`);
        over++;
        assert.ok(end.y < m.top - 0.1, `${where}: is still on it`);
        slow = Math.max(slow, m.time);
      }
      if (!turn) rows.push({ id, high: prop.size[1], over, none, slow: +slow.toFixed(2) });
    });
  }
  if (process.env.SHOW) console.table(rows);
  for (const id of ['crate', 'crate_low', 'barrel', 'pot', 'stump']) { const r = rows.find((q) => q.id === id); assert.ok(r.over > r.none * 2, `${id} is hardly ever climbed`); }
  for (const id of ['column', 'shelf', 'oak', 'boulder', 'fountain', 'planter']) { const r = rows.find((q) => q.id === id); assert.equal(r.over, 0, `${id} is too high or too thick`); }
});

test('thin things are gone over, and what is too thick, too low, too high or barred is not', () => {
  const at = (...boxes) => bare(boxes, () => findMantle(START, AHEAD));
  assert.ok(at(wall(1, 0.5)));
  assert.ok(at(wall(1, 1.2)));
  assert.equal(at(wall(1, 1.6)), null);
  assert.equal(at(wall(1, 4)), null);
  assert.equal(at(), null);
  assert.equal(at(wall(0.4, 0.5)), null);
  assert.equal(at(wall(MANTLE.max + 0.1, 0.5)), null);
  assert.equal(at(wall(1, 0.5, { sky: 1 })), null);
  // A ceiling right above, and a wall right behind.
  assert.equal(at(wall(1, 0.5), { min: [-3, 1.9, -3], max: [3, 2.2, 5], k: '' }), null);
  assert.equal(at(wall(1, 0.4), { min: [-3, 0, 1.4], max: [3, 5, 2], k: '' }), null);
  // Out of reach, along it, and away from it.
  bare([wall(1, 0.5)], () => {
    assert.equal(findMantle({ x: 0, y: 0, z: -1 }, AHEAD), null);
    assert.equal(findMantle(START, { x: 0.97, z: Math.sqrt(1 - 0.97 ** 2) }), null);
    assert.equal(findMantle(START, { x: 0, z: -1 }), null);
  });
});

test('nothing is climbed that a jump does not reach already', () => {
  let best = 0;
  for (let h = 0.5; h < 2.2; h += 0.02) bare([wall(h, 6)], () => {
    const p = { ...START }, v = { x: 0, y: 7, z: 0 };
    for (let i = 0; i < 90; i++) { v.z = 5; v.y -= 20 / 60; moveBody(p, v, 1 / 60, PLAYER.h); }
    if (p.y > h - 0.05) best = h;
  });
  assert.ok(MANTLE.max <= best, `a jump gets ${best.toFixed(2)} m high`);
});

test('the server lets everyone see that somebody is going over something', (t) => {
  const g = duel(t, 'loi'), { p } = g, f = F.VAULT | F.AIR | F.CROUCH;
  g.room.move(p, { s: p.seq, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: 0, f, w: 0 }, g.now());
  g.run(100);
  assert.equal(g.got('snap', 'b').at(-1).ps.find((x) => x[0] === p.id)[6], f);
});

test('somebody going over something can shoot, from the muzzle and along the barrel', (t) => {
  const g = duel(t, 'loi'), { p, q } = g, hp = q.hp, shots = p.ammo[p.w];
  g.room.move(p, { s: p.seq, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: 0, f: F.VAULT | F.AIR | F.CROUCH, w: 0 }, g.now());
  // The barrel is a metre ahead of the eyes and points 40 degrees aside: whoever is in front is not hit.
  const o = [p.x + 0.9, p.y + 1.2, p.z + 0.5], a = (40 * Math.PI) / 180;
  g.room.shoot(p, o, [[Math.cos(a), 0, Math.sin(a)]], g.now(), g.now());
  assert.equal(p.ammo[p.w], shots - 1);
  assert.equal(q.hp, hp);
  g.run(200);
  const d = [q.x - o[0], 0, q.z - o[2]], l = Math.hypot(...d);
  g.room.shoot(p, o, [d.map((v) => v / l)], g.now(), g.now());
  assert.equal(p.ammo[p.w], shots - 2);
  assert.ok(q.hp < hp);
});
