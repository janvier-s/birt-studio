import assert from 'node:assert/strict';
import test from 'node:test';
import { assertHints, assertInMemory, assertShowMe, assertTexts } from './_practice.mjs';
import { citiesOf, freshRulesPractice, rulesExercises, rulesPracticeStep, rulesView } from '../../web/src/lib/rules-practice.ts';

const play = (actions, from = freshRulesPractice) => actions.reduce(rulesPracticeStep, from);
const at = (step) => play(Array(rulesExercises.indexOf(step)).fill('skip'));
const invoices = (state) => rulesView(state).map((r) => r.invoice);

test('the list of cities follows the country, and a new country empties the city', () => {
  assert.deepEqual(citiesOf(freshRulesPractice), []);
  let state = play(['country:Belgique']);
  assert.deepEqual(citiesOf(state), ['Bruxelles']);
  assert.equal(state.hint, 'country');
  state = play(['country:France', 'city:Paris'], state);
  assert.deepEqual(citiesOf(state), ['Lyon', 'Paris']);
  assert.equal(state.hint, 'city');
  assert.equal(play(['country:Belgique'], state).city, '');
  assert.equal(play(['city:Lyon'], state).done, true);
});

test('a city of another country cannot be chosen', () => {
  const state = play(['country:Belgique', 'city:Lyon']);
  assert.equal(state.city, '');
  assert.equal(state.done, false);
});

test('an answer filters nothing until the ? of the query is linked to the parameter', () => {
  let state = play(['country:France', 'city:Lyon']);
  assert.equal(invoices(state).length, 4);
  state = play(['next', 'mark:montant'], state);
  assert.equal(state.hint, 'column');
  assert.equal(invoices(state).length, 4);
  state = play(['mark:Ville'], state);
  assert.equal(state.done, true);
  assert.deepEqual(invoices(state), ['F-01', 'F-03']);
});

test('the discount is hidden only where it is 0', () => {
  let state = play(['hide:always'], at('hide'));
  assert.equal(state.hint, 'always');
  assert.ok(rulesView(state).every((r) => r.discountShown));
  state = play(['hide:zero'], state);
  assert.equal(state.done, true);
  for (const row of rulesView(state)) assert.equal(row.discountShown, row.discount !== 0, row.invoice);
});

test('the highlight colours the amounts above 500 only', () => {
  let state = play(['color:under'], at('highlight'));
  assert.equal(state.hint, 'under');
  state = play(['color:over'], state);
  assert.equal(state.done, true);
  for (const row of rulesView(state)) assert.equal(row.red, row.amount > 500, row.invoice);
});

test('the map shows a word for a code and leaves the other codes alone', () => {
  let state = play(['map:reversed'], at('map'));
  assert.equal(state.hint, 'reversed');
  state = play(['map:paid'], state);
  assert.equal(state.done, true);
  assert.deepEqual([...new Set(rulesView(state).map((r) => r.status))].sort(), ['A', 'Payée']);
});

test('skipping the answer still gives one to the query', () => {
  assert.deepEqual([at('mark').country, at('mark').city], ['France', 'Lyon']);
});

test('Show me solves every step, and nothing moves past the last one', () => {
  assertShowMe(freshRulesPractice, rulesExercises, rulesPracticeStep);
});

test('the texts name the controls as the editor shows them', () => {
  assertTexts('rulesPractice', rulesExercises, (t) => [
    ['hide', t.groups.Visibility ?? 'Visibility'], ['highlight', t.groups['Highlights & Map'] ?? 'Highlights & Map'], ['mark', '?'],
  ]);
  assertHints('rulesPractice', ['country', 'city', 'column', 'always', 'under', 'reversed']);
});

test('RulesPractice is purely in-memory with no API or network calls', () => {
  assertInMemory('components/RulesPractice.tsx', 'lib/rules-practice.ts');
});
