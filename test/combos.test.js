import test from 'node:test';
import assert from 'node:assert/strict';
import { dir } from '../server/bots.js';
import { AGENTS, COMBO, F, KEG, QUAKE, SLAM, WARD_HP } from '../shared/config.js';
import { down, duel, full } from './support/duel.js';

const wait = (g, p, id) => Math.max(0, p.ready[AGENTS[p.agent].skills.findIndex((s) => s.id === id)] - g.now());
/** Another enemy who just stands there. */
function extra(g, agent, x, z) {
  const b = g.room.addBot(agent);
  return Object.assign(b, { team: g.q.team, alive: true, brain: null, protectUntil: 0, hp: full(b), x, y: 0, z });
}
const slay = (g, by, q, wid = 'ar') => g.room.damage(q, by, 999, wid, false, g.now());

test('every combo names skills of its own kit and stays short', () => {
  for (const a of Object.values(AGENTS)) {
    assert.ok(a.combo.steps.length >= 3 && a.combo.steps.every((id) => a.skills.some((s) => s.id === id)), a.name);
    assert.ok(a.combo.desc.length <= 125, `${a.name}: ${a.combo.desc.length} characters`);
    for (const s of a.skills) assert.ok(s.desc.length <= 55, `${s.name}: ${s.desc.length} characters`);
  }
});
test('Volt: electricity left by a flash leaps on with every bullet, and a kill brings Adrenaline back', (t) => {
  const g = duel(t, 'loi', 'voithep', 14), near = extra(g, 'sen', g.q.x, 4);
  g.fire(g.p, 0);
  assert.equal(near.hp, full(near), 'plain bullets do not leap');
  g.use(g.p, 'adrenaline');
  g.use(g.p, 'flash', down(10));
  g.run(1000);
  assert.ok(g.room.under(g.q, 'charged', g.now()));
  g.fire(g.p, 0);
  assert.ok(near.hp < full(near));
  assert.ok(wait(g, g.p, 'adrenaline') > 10000);
  slay(g, g.p, g.q);
  assert.equal(wait(g, g.p, 'adrenaline'), 0);
  assert.deepEqual(g.got('cd', 'a').at(-1).hot, [2]);
});
test('Shade: trades places with her copy once, and a kill in the dark brings the dash back', (t) => {
  const g = duel(t, 'bong', 'loi', 25);
  g.use(g.p, 'dash');
  g.use(g.p, 'gloom');
  g.use(g.p, 'decoy');
  g.run(1500);
  const copy = g.room.ents.find((e) => e.kind === 'decoy'), from = g.p.x, to = copy.x;
  assert.ok(to > from + 6);
  g.use(g.p, 'decoy');
  assert.ok(Math.abs(g.p.x - to) < 1 && Math.abs(copy.x - from) < 0.1, `she is at ${g.p.x}, the copy at ${copy.x}`);
  const x = g.p.x;
  g.use(g.p, 'decoy');
  assert.equal(g.p.x, x, 'only once');
  assert.ok(g.room.under(g.q, 'dark', g.now()) && wait(g, g.p, 'dash') > 0);
  slay(g, g.p, g.q, 'shotgun');
  assert.ok(wait(g, g.p, 'dash') === 0 && wait(g, g.p, 'gloom') > 0 && wait(g, g.p, 'decoy') > 0);
});
test('Strix: a kill on one who was seen or held brings the hook back, the ultimate brings the owl', (t) => {
  const g = duel(t, 'cuvo', 'voithep', 20), hook = AGENTS.cuvo.skills.findIndex((s) => s.id === 'grapple');
  const kill = (state) => {
    Object.assign(g.q, { alive: true, hp: full(g.q), fx: {}, protectUntil: 0 });
    g.p.ready[hook] = g.now() + 12000;
    if (state) g.room.afflict(g.q, state, 1000, g.now());
    slay(g, g.p, g.q, 'sniper');
    return wait(g, g.p, 'grapple');
  };
  assert.ok(kill('snare') === 0 && kill('seen') === 0);
  assert.ok(kill() > 0, 'not for somebody nobody had found');
  g.use(g.p, 'owl');
  g.use(g.p, 'owl');
  g.use(g.p, 'pierce');
  assert.equal(wait(g, g.p, 'owl'), 0);
});
test('Falcon: bullets bite harder on people off their feet, a kill in flight brings the jet back, in the ultimate any kill does', (t) => {
  const g = duel(t, 'ung', 'voithep', 15);
  g.use(g.p, 'strike', down(15));
  g.run(1050);
  g.room.clear();
  const hp = g.q.hp;
  g.room.damage(g.q, g.p, 40, 'dmr', false, g.now());
  assert.equal(hp - g.q.hp, 50);
  g.run(COMBO.loft + 100);
  g.room.damage(g.q, g.p, 40, 'dmr', false, g.now());
  assert.equal(hp - g.q.hp, 90, 'back on the ground');
  g.p.ready = [0, 0, 0, 0];
  g.use(g.p, 'jet');
  g.p.f = F.AIR;
  slay(g, g.p, g.q, 'dmr');
  assert.equal(wait(g, g.p, 'jet'), 0);
  g.p.f = 0; g.p.wing = 0;
  g.use(g.p, 'feather');
  g.use(g.p, 'jet');
  assert.equal(wait(g, g.p, 'jet'), COMBO.wing, 'soon again');
  Object.assign(g.q, { alive: true, hp: full(g.q), protectUntil: 0 });
  slay(g, g.p, g.q, 'blade');
  assert.equal(wait(g, g.p, 'jet'), 0);
});
test('Mammoth: bullets in the shield bring the slam back, and it hits harder on whoever the magnet pulled', (t) => {
  const g = duel(t, 'voithep', 'loi', 9);
  g.use(g.p, 'slam');
  g.use(g.p, 'shield');
  const due = wait(g, g.p, 'slam');
  for (let i = 0; i < 8; i++) g.fire(g.q, 0);
  assert.ok(due - wait(g, g.p, 'slam') > 8 * 25 * COMBO.guard);
  g.run(16000);
  g.p.ready = [0, 0, 0, 0]; g.q.hp = full(g.q); g.q.alive = true;
  g.place(g.q, g.p.x + 7); g.room.clear();
  g.use(g.p, 'magnet', down(9));
  g.run(1600);
  assert.ok(g.room.under(g.q, 'reel', g.now()));
  g.place(g.q, g.p.x + 12);
  g.use(g.p, 'slam', down(12));
  g.run(SLAM.delay);
  assert.ok(full(g.q) - g.q.hp === SLAM.dmg * COMBO.slam && g.room.under(g.q, 'daze', g.now()));
  g.use(g.p, 'bulwark');
  assert.equal(wait(g, g.p, 'slam'), 0, 'ready at once in his ultimate');
  g.use(g.p, 'slam');
  assert.equal(wait(g, g.p, 'slam'), COMBO.pound, 'and soon again');
});
test('Relay: the pulse brings the robot back, and the turret goes for whoever it found', (t) => {
  const g = duel(t, 'role', 'voithep', 10), near = extra(g, 'loi', -4, -3);
  g.use(g.p, 'bug');
  g.use(g.p, 'disc', -0.2);
  g.run(2000);
  assert.equal(wait(g, g.p, 'bug'), 0);
  g.room.clear();
  near.fx = {};
  g.place(g.q, g.p.x + 26, 3);
  g.use(g.p, 'turret', down(3));
  g.run(1500);
  assert.ok(near.hp < full(near) && g.q.hp === full(g.q), 'the closest one first');
  const slow = full(near) - near.hp;
  near.hp = full(near);
  g.room.afflict(g.q, 'frail', 3000, g.now());
  // Not every round finds somebody that far away.
  g.run(2000);
  assert.ok(g.q.hp < full(g.q) && near.hp === full(near), `then the weak one far away (${slow})`);
});
test('Blaze: flames heal him, and somebody on fire sets off a keg by running past it', (t) => {
  const g = duel(t, 'hoaho', 'voithep', 12);
  g.p.hp = 50; g.p.hurtAt = g.now();
  g.room.deploy(g.p, 'fire', { x: g.p.x, y: 0, z: 0 }, 3, g.now());
  g.run(2000);
  assert.ok(g.p.hp > 65 && g.p.hp < 80, `${g.p.hp}`);
  g.room.clear();
  g.use(g.p, 'keg', down(6));
  g.run(1000);
  g.place(g.p, -30);
  const [keg] = g.room.ents;
  g.place(g.q, keg.x + 1);
  g.run(300);
  assert.equal(g.room.ents.length, 1, 'people do not set it off');
  g.place(g.q, keg.x + 12);
  g.room.deploy(g.p, 'fire', { x: g.q.x, y: 0, z: 0 }, 0.3, g.now());
  g.run(400);
  g.place(g.q, keg.x + 1);
  const hp = g.q.hp;
  g.run(100);
  assert.ok(g.room.ents.length === 0 && hp - g.q.hp > KEG.dmg * 0.4);
});
test('Mist: people get cold in her clouds, a lance freezes the cold ones, and she can step into the storm', (t) => {
  const g = duel(t, 'suong', 'loi', 9);
  g.use(g.p, 'lance');
  g.run(500);
  assert.ok(g.room.under(g.q, 'bound', g.now()) && !g.room.under(g.q, 'snare', g.now()), 'warm people are only tied');
  g.room.clear(); g.p.ready = [0, 0, 0, 0];
  g.room.deploy(g.p, 'smoke', { x: g.q.x, y: 0, z: 0 }, 5, g.now());
  g.run(100);
  assert.ok(g.room.under(g.q, 'cold', g.now()) && g.room.under(g.q, 'slow', g.now()) && !g.room.under(g.p, 'cold', g.now()));
  g.use(g.p, 'lance');
  g.run(500);
  assert.ok(g.room.under(g.q, 'snare', g.now()));
  g.room.clear();
  g.room.deploy(g.p, 'blizzard', { x: 15, y: 0, z: 0 }, 9, g.now());
  g.use(g.p, 'drift');
  assert.ok(Math.abs(g.p.x - 15) < 3);
});
test('Lotus: what the thorns take brings the healing back sooner, and the raised come back guarded', (t) => {
  const g = duel(t, 'sen', 'voithep', 8, ['loi']), [mate] = g.more;
  g.p.ready[2] = g.now() + 15000;
  g.room.deploy(g.p, 'thorns', { x: g.q.x, y: 0, z: 0 }, 8, g.now());
  for (let i = 0; i < 20; i++) { g.q.x += i < 10 ? 0.2 : -0.2; g.run(50); }
  assert.ok(wait(g, g.p, 'heal') < 12000, `${wait(g, g.p, 'heal')}`);
  slay(g, g.q, mate);
  assert.ok(!mate.alive);
  g.use(g.p, 'revive', down(8));
  g.room.clear();
  assert.ok(mate.alive && g.room.has(mate, 'ward', g.now()));
  mate.protectUntil = 0;
  slay(g, g.q, mate);
  assert.ok(mate.alive && mate.hp === WARD_HP);
});
test('Tempo: the shock wave is wider next to the drum', (t) => {
  const g = duel(t, 'cong', 'voithep', 16);
  const hit = () => { g.q.fx = {}; g.p.ready = [0, 0, 0, 0]; g.use(g.p, 'quake'); g.run(1200); return g.room.under(g.q, 'daze', g.now()); };
  g.place(g.q, g.q.x, QUAKE.half * 1.2);
  assert.ok(!hit(), 'just past the edge');
  g.use(g.p, 'drum', down(3));
  assert.ok(hit());
});
