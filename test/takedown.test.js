import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS, F } from '../shared/config.js';
import { EXECUTE, moments, timesOf } from '../shared/execute.js';
import { Hub } from '../server/hub.js';
import { execute } from '../server/execute.js';
import { push } from '../server/status.js';
import { duel, full } from './support/duel.js';

/** The first player right behind the second, both looking the same way. */
function behind(t, a = 'loi', b = 'bong', gap = 1.2, extra) {
  const d = duel(t, a, b, gap, extra);
  d.q.yaw = d.p.yaw;
  return { ...d, go: (seen = d.now()) => execute(d.room, d.p, d.q.id, seen, d.now()), why: () => d.got('exeno', 'a').at(-1)?.why, when: moments(timesOf(a)) };
}
const st = (q, x, z) => ({ s: q.seq, x, y: q.y, z, yaw: q.yaw, pitch: 0, f: 0, w: 0 });

test('from behind it kills when the knife goes in, and is rewarded', (t) => {
  const { room, p, q, go, run, got, when, now } = behind(t);
  go();
  const [m] = got('exe', 'a');
  assert.deepEqual([m.k, m.v], [p.id, q.id]);
  assert.ok(Math.abs(Math.hypot(p.x - q.x, p.z - q.z) - EXECUTE.apart) < 0.02);
  run(when.struck * 1000 - 100);
  assert.ok(q.alive);
  run(150);
  assert.ok(!q.alive && p.alive);
  assert.deepEqual([got('kill', 'a')[0].w, p.kills, p.armor], ['execute', 1, EXECUTE.armor]);
  // The killer still has a knife to put away.
  assert.ok(room.busy(p, now()));
  run(when.view * 1000 - when.struck * 1000);
  assert.ok(!room.busy(p, now()));
  run(EXECUTE.armorFor);
  room.damage(p, q, 10, 'ar', false, now());
  assert.equal(p.hp, full(p) - 10);
});

test('not from the front, unless they are stunned', (t) => {
  for (const [ill, works] of [[null, false], ['slow', false], ['blind', false], ['bound', false], ['daze', true], ['snare', true]]) {
    const { room, p, q, go, why, now, got } = behind(t);
    q.yaw = p.yaw + Math.PI;
    if (ill) room.afflict(q, ill, 1500, now());
    go();
    assert.equal(!!p.exe, works, `${ill}`);
    assert.equal(why(), works ? undefined : 'far');
    // Either way they are turned to face away from the killer.
    if (works) assert.ok(Math.abs(q.yaw - p.yaw) < 1e-6 && got('exe', 'b').length === 1);
  }
});

test('who is too far, above, looking away or behind a wall cannot do it', (t) => {
  const cases = { near: () => {}, far: (d) => { d.p.x -= 1; }, above: (d) => { d.p.y = 0.8; }, away: (d) => { d.p.yaw += Math.PI; }, side: (d) => { d.q.yaw += 1; }, wall: (d) => { d.place(d.p, 29.6); d.place(d.q, 30.8); } };
  for (const [name, change] of Object.entries(cases)) {
    const d = behind(t);
    change(d);
    d.go();
    assert.equal(!!d.p.exe, name === 'near', name);
  }
});

test('some cannot be seized, and some cannot do it', (t) => {
  const cases = {
    fresh: (d) => { d.q.protectUntil = d.now() + 500; }, air: (d) => { d.q.f = F.AIR; }, strong: (d) => d.room.give(d.q, 'bulwark', 3000, d.now()),
    self: (d) => { d.p.f = F.SLIDE; },
  };
  for (const [why, change] of Object.entries(cases)) { const d = behind(t); change(d); d.go(); assert.deepEqual([d.p.exe, d.why()], [null, why]); }
  const snared = behind(t);
  snared.room.afflict(snared.p, 'snare', 1000, snared.now());
  snared.go();
  assert.equal(snared.why(), 'self');
  const mates = behind(t);
  mates.q.team = mates.p.team;
  mates.go();
  assert.equal(mates.p.exe, null);
});

test('nobody moves, shoots, reloads or uses skills meanwhile, and nothing pushes them', (t) => {
  const { room, p, q, go, run, use, fire, got, now } = behind(t);
  go();
  const at = [p.x, p.z, q.x, q.z], shots = got('shot').length;
  p.ammo[0] = 1;
  for (const x of [p, q]) { room.move(x, st(x, x.x + 0.5, x.z), now()); room.reload(x, now()); room.throwNade(x, [x.x, 1.6, x.z], [0, 0, -1], now()); push(room, x, [9, 5, 0], now()); }
  use(p, 'adrenaline');
  fire(q);
  run(200);
  assert.deepEqual([p.x, p.z, q.x, q.z], at);
  assert.deepEqual([got('shot').length, got('skill').length, got('push').length, got('proj').length, p.reloadUntil], [shots, 0, 0, 0, 0]);
});

test('the victim is out of reach for others, the killer is not; whose death frees the victim', (t) => {
  const { room, p, q, more: [c], go, run, got, now, when } = behind(t, 'loi', 'bong', 1.2, ['ung']);
  c.team = p.team;
  go();
  room.damage(q, c, 30, 'ar', false, now());
  assert.equal(q.hp, full(q));
  c.team = q.team;
  room.damage(p, c, 9999, 'ar', false, now());
  assert.ok(!p.alive && q.alive && !q.exe);
  assert.equal(got('exeend', 'b').length, 1);
  run(when.done * 1000);
  assert.ok(q.alive);
  room.move(q, st(q, q.x + 0.1, q.z), now());
  assert.equal(got('fix', 'b').length, 1);
});

test('a ward still saves, and they cannot be seized again at once', (t) => {
  const { room, p, q, go, run, got, when, now, why } = behind(t, 'loi', 'sen');
  room.give(q, 'ward', 5000, now());
  go();
  run(when.struck * 1000 + 50);
  assert.ok(q.alive && !q.exe && !p.exe && p.armor === 0);
  assert.equal(got('exeend', 'a').length, 1);
  p.yaw = q.yaw;
  go();
  assert.equal(why(), 'safe');
  run(EXECUTE.safe);
  go();
  assert.ok(p.exe);
});

test('leaving, or the end of the match, sets the other one free', (t) => {
  for (const end of [(d) => d.room.remove(d.p), (d) => d.room.remove(d.q), (d) => d.room.finish(d.now())]) {
    const d = behind(t);
    d.go();
    end(d);
    assert.ok(!d.p.exe && !d.q.exe);
    d.run(1500);
    assert.equal(d.got('kill').length, 0);
  }
});

test('what the killer saw a moment ago counts, but not for long', (t) => {
  for (const [ago, works] of [[200, true], [450, false]]) {
    const d = behind(t);
    d.run(50);
    const x = d.q.x;
    for (let i = 0; i < ago / 50; i++) { d.q.x = x + 1.5 * (i + 1) / (ago / 50); d.run(50); }
    d.go(d.now() - ago);
    assert.equal(!!d.p.exe, works, `${ago}`);
  }
});

test('a copy falls for it and takes its revenge', (t) => {
  const { room, p, q, use, now, run, got } = behind(t, 'loi', 'bong', 5);
  use(q, 'decoy');
  const e = room.ents.find((e) => e.kind === 'decoy');
  assert.ok(e);
  Object.assign(p, { x: e.x + Math.sin(e.yaw) * 1.2, z: e.z + Math.cos(e.yaw) * 1.2, yaw: e.yaw });
  execute(room, p, -e.id, now(), now());
  assert.ok(!room.ents.includes(e) && room.under(p, 'dark', now()));
  assert.equal(got('exe').length, 0);
  run(50);
});

test('every agent can do it to every other, and bots hold still for it', (t) => {
  for (const a of Object.keys(AGENTS)) for (const b of Object.keys(AGENTS)) {
    const { q, go, run } = behind(t, a, b);
    go();
    run(1600);
    assert.ok(!q.alive, `${a} ${b}`);
  }
  let now = 2e6;
  t.mock.method(Date, 'now', () => now);
  const hub = new Hub(), c = hub.connect({ readyState: 1, send() {} });
  c.receive({ t: 'join', name: 'A', agent: 'loi' });
  c.receive({ t: 'bot', add: true });
  c.receive({ t: 'start' });
  const [room] = hub.rooms.values(), me = room.humans[0], bot = [...room.players.values()].find((p) => p.bot);
  Object.assign(bot, { protectUntil: 0, yaw: me.yaw, x: me.x - Math.sin(me.yaw) * 1.2, y: me.y, z: me.z - Math.cos(me.yaw) * 1.2, team: me.team === 'red' ? 'blue' : 'red' });
  c.receive({ t: 'exe', id: bot.id, at: now });
  const at = [bot.x, bot.z];
  assert.ok(bot.exe);
  for (let i = 0; i < 10; i++) { now += 50; hub.tick(now); }
  assert.deepEqual([bot.x, bot.z], at);
  for (const bad of [{}, { id: 'x' }, { id: 1e9 }, { id: -5 }, { id: me.id }]) c.receive({ t: 'exe', ...bad });
  for (let i = 0; i < 10; i++) { now += 50; hub.tick(now); }
  assert.ok(!bot.alive);
});
