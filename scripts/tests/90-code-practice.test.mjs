import assert from 'node:assert/strict';
import test from 'node:test';
import { EDITIONS, assertHints, assertInMemory, assertShowMe, assertTexts } from './_practice.mjs';
import { codeExercises, codePracticeStep, codeView, freshCodePractice } from '../../web/src/lib/code-practice.ts';
import { definitionAt } from '../../web/src/lib/code-links.ts';
import { xmlMistake } from '../../web/src/lib/code-hints.ts';

const play = (actions, from = freshCodePractice) => actions.reduce(codePracticeStep, from);
const at = (step) => play(Array(codeExercises.indexOf(step)).fill('skip'));
const lit = (state) => codeView(state).lines.filter((line) => line.lit).map((line) => line.text.trim());
const xml = (state) => codeView(state).lines.map((line) => line.text).join('\n');
/** The lines stand in one report, as in a file */
const mistake = (state) => xmlMistake(`<report>${xml(state)}</report>`);

test('a click on the page lights the lines of that element, and only the title is the right one', () => {
  let state = play(['select:client']);
  assert.equal(state.done, false);
  assert.equal(state.hint, 'client');
  assert.match(lit(state)[0], /id="8"/);
  state = play(['select:title'], state);
  assert.equal(state.done, true);
  assert.match(lit(state)[0], /id="7"/);
  assert.equal(lit(state).at(-1), '</label>');
});

test('Find uses lights each place with the name, Go to definition only the style', () => {
  let state = play(['go:uses'], at('definition'));
  assert.equal(state.hint, 'uses');
  assert.equal(lit(state).length, 2);
  state = play(['go:definition'], state);
  assert.equal(state.done, true);
  assert.deepEqual(lit(state), ['<style name="titre">']);
  // The editor itself would go to the same place
  const code = xml(state);
  const found = definitionAt(code, code.indexOf('>titre<') + 2);
  assert.equal(code.slice(0, found.start).split('\n').length, codeView(state).lines.findIndex((line) => line.lit) + 1);
});

test('the colour square opens first, then changes the code but not yet the page', () => {
  assert.equal(play(['color:green'], at('color')).color, 'blue');
  let state = play(['swatch', 'color:red'], at('color'));
  assert.equal(state.done, false);
  assert.equal(state.hint, 'red');
  state = play(['color:green'], state);
  assert.equal(state.done, true);
  const view = codeView(state);
  assert.ok(view.lines.some((line) => line.swatch && line.text.includes(line.swatch)));
  assert.notEqual(view.page.color, view.lines.find((line) => line.swatch).swatch);
});

test('a lone & is a mistake for the real checker too, and only &amp; repairs it', () => {
  let state = at('error');
  assert.equal(mistake(state)?.kind, 'ampersand');
  assert.equal(codeView(state).lines.filter((line) => line.mistake).length, 1);
  assert.equal(codeView(state).page.client, 'Durand');
  state = play(['fix:quotes'], state);
  assert.equal(state.hint, 'quotes');
  assert.equal(mistake(state)?.kind, 'ampersand');
  state = play(['fix:amp'], state);
  assert.equal(state.done, true);
  assert.equal(mistake(state), null);
  assert.ok(codeView(state).lines.every((line) => !line.mistake));
});

test('Apply brings the page up to date once, the automatic button finishes the step', () => {
  let state = play(['apply:once'], at('apply'));
  assert.equal(state.done, false);
  assert.equal(state.hint, 'once');
  assert.equal(codeView(state).page.client, 'Durand & Fils');
  state = play(['apply:auto'], state);
  assert.equal(state.done, true);
  assert.equal(codeView(state).page.color, codeView(state).lines.find((line) => line.swatch).swatch);
});

test('an action of another step does nothing', () => {
  assert.equal(play(['go:definition']), freshCodePractice);
  assert.equal(play(['fix:amp'], at('color')).done, false);
});

test('Show me solves every step, and nothing moves past the last one', () => {
  assertShowMe(freshCodePractice, codeExercises, codePracticeStep);
});

test('the texts name the controls as the editor shows them', () => {
  assertTexts('codePractice', codeExercises, (t) => [['definition', t.codeDefinition], ['apply', t.codeAutoApply]]);
  assertHints('codePractice', ['client', 'uses', 'red', 'quotes', 'once']);
  for (const { t, name } of EDITIONS) assert.ok(t.tour.codePractice.hints.uses.includes('`' + t.codeUses + '`'), name);
});

test('CodePractice is purely in-memory', () => {
  assertInMemory('components/CodePractice.tsx', 'lib/code-practice.ts');
});
