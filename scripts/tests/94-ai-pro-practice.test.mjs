import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT_DIR } from './_harness.mjs';
import { aiProExercises, aiProStep, freshAiPro } from '../../web/src/lib/ai-pro-practice.ts';

test('AI pro practice walks through /fix, sharp prompt selection, and /axelor audit', () => {
  let state = freshAiPro;
  assert.equal(aiProExercises[state.index], 'fix');

  state = aiProStep(state, 'wrongCmd');
  assert.equal(state.done, false);
  assert.equal(state.nudge, 'wrongCmd');

  state = aiProStep(state, 'cmdFix');
  assert.equal(state.done, true);
  assert.equal(state.fixed, true);

  state = aiProStep(state, 'next');
  assert.equal(aiProExercises[state.index], 'prompt');

  state = aiProStep(state, 'vaguePrompt');
  assert.equal(state.done, false);
  assert.equal(state.nudge, 'vaguePrompt');

  state = aiProStep(state, 'sharpPrompt');
  assert.equal(state.done, true);
  assert.equal(state.prompted, true);

  state = aiProStep(state, 'next');
  assert.equal(aiProExercises[state.index], 'axelor');
  state = aiProStep(state, 'cmdAxelor');
  assert.equal(state.done, true);
  assert.equal(state.audited, true);
});

test('Show me and skip work in AI pro practice', () => {
  let state = aiProStep(freshAiPro, 'skip');
  assert.equal(state.index, 1);
  state = aiProStep(state, 'show');
  assert.equal(state.done, true);
  assert.equal(state.prompted, true);
});

test('AiProPractice is purely in-memory with no API or network calls', () => {
  const source = readFileSync(path.join(ROOT_DIR, 'web/src/components/AiProPractice.tsx'), 'utf8');
  assert.doesNotMatch(source, /from '[^']*\/api'|fetch\(|onSetProperty/);
});
