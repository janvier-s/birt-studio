import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT_DIR } from './_harness.mjs';
import { freshLayoutPractice, layoutExercises, layoutPracticeStep } from '../../web/src/lib/layout-practice.ts';

test('layout practice requires Master Page footer for page numbers and both Bold + Align Right for Total', () => {
  let state = freshLayoutPractice;
  assert.equal(layoutExercises[state.index], 'pageNum');

  // Clicking Body nudges toward Master Page Footer without advancing
  state = layoutPracticeStep(state, 'bodyClick');
  assert.equal(state.done, false);
  assert.equal(state.wrongPlace, true);

  state = layoutPracticeStep(state, 'footerPageNum');
  assert.equal(state.done, true);
  assert.equal(state.pageNum, true);
  assert.equal(state.wrongPlace, false);

  state = layoutPracticeStep(state, 'next');
  assert.equal(layoutExercises[state.index], 'total');
  assert.equal(state.done, false);
  assert.equal(state.pageNum, true);

  // One format control alone is not enough
  state = layoutPracticeStep(state, 'bold');
  assert.equal(state.bold, true);
  assert.equal(state.done, false);

  state = layoutPracticeStep(state, 'alignRight');
  assert.equal(state.alignRight, true);
  assert.equal(state.done, true);

  state = layoutPracticeStep(state, 'next');
  assert.equal(layoutExercises[state.index], 'border');
  state = layoutPracticeStep(state, 'headerBorder');
  assert.equal(state.headerBorder, true);
  assert.equal(state.done, true);
});

test('Show me completes each step and skipping advances without mutating earlier flags', () => {
  let state = layoutPracticeStep(freshLayoutPractice, 'skip');
  assert.equal(state.index, 1);
  assert.equal(state.pageNum, false);
  assert.equal(state.done, false);

  state = layoutPracticeStep(state, 'show');
  assert.equal(state.bold, true);
  assert.equal(state.alignRight, true);
  assert.equal(state.done, true);

  state = layoutPracticeStep(state, 'next');
  assert.equal(state.index, 2);
  state = layoutPracticeStep(state, 'show');
  assert.equal(state.headerBorder, true);
  assert.equal(state.done, true);
});

test('LayoutPractice is purely in-memory with no API or network calls', () => {
  const source = readFileSync(path.join(ROOT_DIR, 'web/src/components/LayoutPractice.tsx'), 'utf8');
  assert.doesNotMatch(source, /from '[^']*\/api'|fetch\(|onSetProperty/);
});
