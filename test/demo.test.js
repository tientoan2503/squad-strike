import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGENTS } from '../shared/config.js';

test('every skill has a demo, and descriptions stay short', () => {
  const src = readFileSync(new URL('../src/ui/demo.ts', import.meta.url), 'utf8');
  for (const a of Object.values(AGENTS)) for (const s of a.skills) {
    assert.match(src, new RegExp(`^  ${s.id}\\(p, t\\)`, 'm'), s.id);
    assert.ok(s.desc.length <= 55, `${s.id}: ${s.desc.length} characters`);
  }
});
