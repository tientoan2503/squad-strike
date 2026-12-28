import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
globalThis.devicePixelRatio = 1;
registerHooks({ resolve: (s, c, next) => next(s === '../core/store' ? '../core/store.ts' : s, c) });
const { Quality } = await import('../src/render/quality.ts');

/** Milliseconds a frame takes at full sharpness on a machine, per level. Half of it follows the number of pixels. */
const cost = (q, ms) => Math.max(1000 / 60, ms[q.level] * (0.5 + 0.5 * q.k * q.k));
/** Lives of 20 s with 4 s between them, after a while in the menu. Returns every rebuild and every change of sharpness. */
function play(ms, { menu = 0, lives = 8, from = 'mid' } = {}) {
  kept.clear();
  kept.set('ss.auto', from);
  const q = new Quality(), log = [];
  let mood = 'menu', life = 0;
  q.onLevel = () => log.push({ level: q.level, mood, life });
  q.onScale = () => log.push({ k: q.k, mood, life });
  const run = (m, s) => { mood = m; for (let t = 0; t < s; t += cost(q, ms) / 1000) q.frame(cost(q, ms) / 1000, m); };
  run('menu', menu);
  for (life = 1; life <= lives; life++) { run('fight', 20); run('dead', 4); }
  return { q, log };
}

test('a fast machine is not interrupted during a match, and gets a better picture in the menu', () => {
  const fast = { low: 5, mid: 8, high: 11 };
  assert.deepEqual(play(fast).log, []);
  const { q, log } = play(fast, { menu: 30 });
  assert.equal(q.level, 'high');
  assert.ok(log.every((x) => x.mood === 'menu'));
});

test('the sharpness settles instead of going up at every death and down in every fight', () => {
  const { log } = play({ low: 12, mid: 22, high: 40 });
  assert.ok(log.length > 0 && log.length <= 4, JSON.stringify(log));
  assert.ok(log.every((x) => x.life === 1 && x.k < 1));
});

test('the map is never rebuilt while the player is alive, and a level that was too slow is remembered', () => {
  const { q, log } = play({ low: 12, mid: 45, high: 80 }), levels = log.filter((x) => x.level);
  assert.deepEqual(levels, [{ level: 'low', mood: 'dead', life: 1 }]);
  const next = new Quality();
  for (let i = 0; i < 3600; i++) next.frame(1 / 60, 'menu');
  assert.equal(next.level, 'low');
  next.choose('auto');
  for (let i = 0; i < 3600; i++) next.frame(1 / 60, 'menu');
  assert.equal(next.level, 'high');
  assert.equal(q.level, 'low');
});
