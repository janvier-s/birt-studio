import assert from 'node:assert/strict';
import test from 'node:test';
import { assertHints, assertInMemory, assertShowMe, assertTexts } from './_practice.mjs';
import { freshScriptsPractice, scriptEvents, scriptsExercises, scriptsPracticeStep, scriptsRows, scriptsView } from '../../web/src/lib/scripts-practice.ts';

const play = (actions, from = freshScriptsPractice) => actions.reduce(scriptsPracticeStep, from);
const at = (step) => play(Array(scriptsExercises.indexOf(step)).fill('skip'));

test('a wrong formula shows its result and why it is wrong, the right one multiplies', () => {
  let state = play(['total:add']);
  assert.equal(state.done, false);
  assert.equal(state.hint, 'add');
  assert.deepEqual(scriptsView(state).map((r) => r.total), scriptsRows.map((r) => String(r.quantity + r.price)));
  state = play(['total:multiply'], state);
  assert.equal(state.done, true);
  assert.deepEqual(scriptsView(state).map((r) => r.total), ['600', '80']);
});

test('addDay gives a date 30 days later, + 30 only writes 30 after the text of the date', () => {
  let state = play(['date:plus'], at('date'));
  assert.equal(state.hint, 'plus');
  assert.match(scriptsView(state)[0].due, /30$/);
  state = play(['date:addDay'], state);
  assert.equal(state.done, true);
  // January has 31 days, and February 2026 has 28
  assert.deepEqual(scriptsView(state).map((r) => r.due), ['14/02/2026', '12/03/2026']);
});

test('toUpper writes capitals, trim only removes spaces', () => {
  let state = play(['text:trim'], at('text'));
  assert.equal(state.hint, 'trim');
  assert.equal(scriptsView(state)[0].client, 'Durand');
  state = play(['text:upper'], state);
  assert.equal(state.done, true);
  assert.deepEqual(scriptsView(state).map((r) => r.client), ['DURAND', 'LÉGER']);
});

test('the four events are placed in the order BIRT runs them, and a wrong one is not placed', () => {
  assert.deepEqual(scriptEvents, ['beforeOpen', 'onFetch', 'onCreate', 'onRender']);
  let state = play(['event:onCreate'], at('order'));
  assert.deepEqual(state.order, []);
  assert.equal(state.hint, 'order');
  state = play(['event:beforeOpen', 'event:onFetch', 'event:onCreate'], state);
  assert.deepEqual(state.order, ['beforeOpen', 'onFetch', 'onCreate']);
  assert.equal(state.done, false);
  assert.equal(state.hint, '');
  assert.equal(play(['event:onRender'], state).done, true);
});

test('only onCreate can colour an amount from the value of its row', () => {
  for (const event of ['beforeOpen', 'onFetch']) {
    const state = play([`script:${event}`], at('script'));
    assert.equal(state.done, false);
    assert.equal(state.hint, event);
    assert.ok(scriptsView(state).every((r) => !r.red));
  }
  const state = play(['script:onCreate'], at('script'));
  assert.equal(state.done, true);
  assert.deepEqual(scriptsView(state).map((r) => r.red), [true, false]);
});

test('Show me solves every step, and nothing moves past the last one', () => {
  assertShowMe(freshScriptsPractice, scriptsExercises, scriptsPracticeStep);
  assert.deepEqual(play(['show'], at('order')).order, scriptEvents);
});

test('the texts name the controls as the editor shows them', () => {
  assertTexts('scriptsPractice', scriptsExercises, (t) => [['script', t.scripts], ['total', t.exprTitle]]);
  assertHints('scriptsPractice', ['add', 'plus', 'trim', 'order', 'beforeOpen', 'onFetch']);
});

test('ScriptsPractice is purely in-memory, and runs no script', () => {
  assertInMemory('components/ScriptsPractice.tsx', 'lib/scripts-practice.ts');
});
