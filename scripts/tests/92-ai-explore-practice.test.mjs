import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT_DIR } from './_harness.mjs';
import { aiExploreExercises, aiExploreStep, freshAiExplore } from '../../web/src/lib/ai-explore-practice.ts';

test('AI explore practice nudges on wrong mode/permission and completes all 3 steps', () => {
  let state = freshAiExplore;
  assert.equal(aiExploreExercises[state.index], 'understand');

  state = aiExploreStep(state, 'modeAct');
  assert.equal(state.done, false);
  assert.equal(state.nudge, 'wrongMode');

  state = aiExploreStep(state, 'modeUnderstand');
  assert.equal(state.done, true);
  assert.equal(state.mode, 'understand');

  state = aiExploreStep(state, 'next');
  assert.equal(aiExploreExercises[state.index], 'permission');

  state = aiExploreStep(state, 'permApply');
  assert.equal(state.done, false);
  assert.equal(state.nudge, 'wrongPerm');

  state = aiExploreStep(state, 'permAsk');
  assert.equal(state.done, true);
  assert.equal(state.permission, 'ask');

  state = aiExploreStep(state, 'next');
  assert.equal(aiExploreExercises[state.index], 'continue');
  state = aiExploreStep(state, 'continueAct');
  assert.equal(state.done, true);
  assert.equal(state.continued, true);
  assert.equal(state.mode, 'act');
});

test('Show me and skip advance cleanly in AI explore practice', () => {
  let state = aiExploreStep(freshAiExplore, 'skip');
  assert.equal(state.index, 1);
  state = aiExploreStep(state, 'show');
  assert.equal(state.done, true);
  assert.equal(state.permission, 'ask');
});

test('AiExplorePractice is purely in-memory with no API or network calls', () => {
  const source = readFileSync(path.join(ROOT_DIR, 'web/src/components/AiExplorePractice.tsx'), 'utf8');
  assert.doesNotMatch(source, /from '[^']*\/api'|fetch\(|onSetProperty/);
});
