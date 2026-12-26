import assert from 'node:assert/strict';
import test from 'node:test';
import { exercises, freshPractice, practiceStep } from '../../web/src/lib/data-practice.ts';

test('practice waits for the requested action, including the correct invoice column', () => {
  let state = freshPractice;
  for (const [index, action] of exercises.entries()) {
    assert.equal(state.index, index);
    assert.equal(state.done, false);
    assert.equal(practiceStep(state, 'next'), state);
    assert.equal(practiceStep(state, action === 'source' ? 'expand' : 'source'), state);
    if (action === 'quantite') {
      state = practiceStep(state, 'reference');
      assert.equal(state.done, false);
      assert.equal(state.wrongColumn, true);
    }
    state = practiceStep(state, action);
    assert.equal(state.done, true);
    assert.equal(state.wrongColumn, false);
    state = practiceStep(state, 'next');
  }
  assert.equal(state.index, 2);
  assert.equal(state.done, true);
  assert.deepEqual(freshPractice, { index: 0, done: false, wrongColumn: false });
});

test('Show me completes one step and skipping does not complete the next one', () => {
  const shown = practiceStep(freshPractice, 'show');
  assert.equal(shown.done, true);
  const expanded = practiceStep(shown, 'next');
  assert.equal(expanded.done, false);
  const column = practiceStep(expanded, 'skip');
  assert.equal(column.index, 2);
  assert.equal(column.done, false);
  assert.equal(practiceStep(column, 'skip'), column);
  assert.equal(practiceStep(column, 'show').done, true);
});
