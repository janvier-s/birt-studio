// The agents are told the tags that the chat can draw
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('every control told to the agents is one the chat draws, and the other way round', () => {
  const drawn = [...read('web/src/lib/ui-refs.ts').split('UI_REFS: Record')[1].split('\n};')[0].matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
  const told = [...read('server/ai-plan.mjs').matchAll(/\[\[ui:(\w+)\]\]/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(told)].sort(), drawn.sort());
});
