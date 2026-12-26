import assert from 'node:assert/strict';
import test from 'node:test';
import { assertHints, assertInMemory, assertShowMe, assertTexts } from './_practice.mjs';
import { freshTablesPractice, tablesExercises, tablesPages, tablesPracticeStep } from '../../web/src/lib/tables-practice.ts';

const play = (actions, from = freshTablesPractice) => actions.reduce(tablesPracticeStep, from);
const at = (step) => play(Array(tablesExercises.indexOf(step)).fill('skip'));
const flat = (state) => tablesPages(state).map((lines) => lines.map((l) => l.kind === 'row' ? l.order : `${l.kind}:${l.client}`));

test('grouping by client gathers its rows, and grouping by amount is refused with a reason', () => {
  let state = play(['tab:groups', 'group:amount']);
  assert.equal(state.done, false);
  assert.equal(state.hint, 'amount');
  state = play(['group:client'], state);
  assert.equal(state.done, true);
  assert.equal(state.hint, '');
  assert.deepEqual(flat(state), [['header:Durand', 'C-101', 'C-104', 'header:Martin', 'C-102', 'C-103', 'C-105']]);
});

test('a control only answers in its own tab', () => {
  assert.equal(play(['tab:sorting', 'group:client']).done, false);
});

test('the sum adds the amounts of each client, and counting rows is not the sum', () => {
  let state = play(['tab:bindings', 'total:COUNT'], at('total'));
  assert.equal(state.done, false);
  assert.equal(state.hint, 'count');
  state = play(['total:SUM'], state);
  assert.equal(state.done, true);
  assert.deepEqual(tablesPages(state).flat().filter((l) => l.kind === 'footer').map((l) => l.total), [320, 630]);
});

test('sorting from largest to smallest reorders the rows inside each group', () => {
  let state = play(['tab:sorting', 'sort:asc'], at('sort'));
  assert.equal(state.hint, 'asc');
  state = play(['sort:desc'], state);
  assert.equal(state.done, true);
  assert.deepEqual(tablesPages(state).flat().filter((l) => l.kind === 'row').map((l) => l.amount), [200, 120, 300, 250, 80]);
});

test('the filter removes the cancelled order, and the totals follow', () => {
  let state = play(['tab:bindings', 'total:SUM', 'next', 'skip', 'tab:filtering', 'filter:only'], at('total'));
  assert.equal(state.hint, 'only');
  assert.equal(state.done, false);
  state = play(['filter:without'], state);
  assert.equal(state.done, true);
  const lines = tablesPages(state).flat();
  assert.ok(!lines.some((l) => l.order === 'C-104'));
  assert.deepEqual(lines.filter((l) => l.kind === 'footer').map((l) => l.total), [120, 630]);
});

test('repeating the first row prints the group header again on page 2', () => {
  const state = at('repeat');
  assert.equal(flat(state).length, 2);
  assert.notEqual(tablesPages(state)[1][0].kind, 'header');
  const done = play(['tab:groups', 'repeat'], state);
  assert.equal(done.done, true);
  assert.deepEqual(tablesPages(done)[1][0], { kind: 'header', client: 'Martin' });
});

test('skipping the group still creates it for the steps that need one', () => {
  assert.equal(at('total').group, true);
  assert.equal(freshTablesPractice.group, false);
});

test('Show me solves every step, and nothing moves past the last one', () => {
  assertShowMe(freshTablesPractice, tablesExercises, tablesPracticeStep);
});

test('the texts name the controls as the workbench shows them', () => {
  assertTexts('tablesPractice', tablesExercises, (t) => [
    ['group', t.workbenchTabGroups], ['total', t.workbenchTabBindings], ['total', t.workbenchCalculations.SUM],
    ['sort', t.workbenchTabSorting], ['filter', t.workbenchTabFiltering], ['repeat', t.workbenchTabGroups], ['repeat', t.workbenchRepeatHeader],
  ]);
  assertHints('tablesPractice', ['amount', 'count', 'asc', 'only']);
});

test('TablesPractice is purely in-memory with no API or network calls', () => {
  assertInMemory('components/TablesPractice.tsx', 'lib/tables-practice.ts');
});
