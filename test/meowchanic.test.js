import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS, ROLES } from '../shared/config.js';
import { KIT } from '../dev/robotkit.js';

const before = Object.keys(AGENTS), taken = new Set(Object.values(AGENTS).map((a) => a.name));
const { MEOWCHANIC } = await import('../dev/meowchanic.js');

test('Meowchanic has every fact the agents of the game have', () => {
  for (const k of Object.keys(AGENTS.loi)) assert.equal(typeof MEOWCHANIC[k], typeof AGENTS.loi[k], k);
  assert.ok(ROLES[MEOWCHANIC.role] && !taken.has(MEOWCHANIC.name));
  assert.deepEqual(MEOWCHANIC.skills.map((s) => s.key), ['C', 'Q', 'E', 'X']);
  for (const s of MEOWCHANIC.skills) { assert.ok(s.desc); assert.equal(s.cd, KIT[s.id].cd); }
  for (const id of MEOWCHANIC.combo.steps) assert.ok(MEOWCHANIC.skills.some((s) => s.id === id), id);
});
test('the game does not offer it', () => {
  assert.equal(AGENTS.robot, MEOWCHANIC);
  assert.deepEqual(Object.keys(AGENTS), before);
});
