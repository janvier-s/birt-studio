import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT_DIR } from './_harness.mjs';
import { aiBulkExercises, aiBulkStep, freshAiBulk } from '../../web/src/lib/ai-bulk-practice.ts';

test('AI bulk practice validates rename, formats, and PDF annotations delegation', () => {
  let state = freshAiBulk;
  assert.equal(aiBulkExercises[state.index], 'rename');

  state = aiBulkStep(state, 'wrongCmd');
  assert.equal(state.done, false);
  assert.equal(state.wrongCmd, true);

  state = aiBulkStep(state, 'cmdRename');
  assert.equal(state.done, true);
  assert.equal(state.renamed, true);

  state = aiBulkStep(state, 'next');
  assert.equal(aiBulkExercises[state.index], 'formats');
  state = aiBulkStep(state, 'cmdFormats');
  assert.equal(state.done, true);
  assert.equal(state.formatted, true);

  state = aiBulkStep(state, 'next');
  assert.equal(aiBulkExercises[state.index], 'notes');
  state = aiBulkStep(state, 'sendNotes');
  assert.equal(state.done, true);
  assert.equal(state.notesSent, true);
});

test('Show me and skip work in AI bulk practice', () => {
  let state = aiBulkStep(freshAiBulk, 'skip');
  assert.equal(state.index, 1);
  state = aiBulkStep(state, 'show');
  assert.equal(state.done, true);
  assert.equal(state.formatted, true);
});

test('AiBulkPractice is purely in-memory with no API or network calls', () => {
  const source = readFileSync(path.join(ROOT_DIR, 'web/src/components/AiBulkPractice.tsx'), 'utf8');
  assert.doesNotMatch(source, /from '[^']*\/api'|fetch\(|onSetProperty/);
});
