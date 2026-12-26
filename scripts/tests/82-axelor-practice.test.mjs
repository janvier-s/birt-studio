import assert from 'node:assert/strict';
import test from 'node:test';
import { assertHints, assertInMemory, assertShowMe, assertTexts, EDITIONS } from './_practice.mjs';
import { axelorConnection, axelorExercises, axelorPracticeStep, axelorView, freshAxelorPractice } from '../../web/src/lib/axelor-practice.ts';
import { COMMANDS } from '../../web/src/lib/slash-commands.ts';

const play = (actions, from = freshAxelorPractice) => actions.reduce(axelorPracticeStep, from);
const at = (step) => play(Array(axelorExercises.indexOf(step)).fill('skip'));

test('the four connection properties each take their own Axelor parameter', () => {
  // server/docs/axelor-reports.md, "Database connection"
  assert.deepEqual(axelorConnection, [['odaURL', 'DBName'], ['odaUser', 'UserName'], ['odaPassword', 'Password'], ['odaDriverClass', 'DefaultDriver']]);
  let state = play(['param:AttachmentPath']);
  assert.equal(state.linked, 0);
  assert.equal(state.hint, 'files');
  state = play(['param:Password'], state);
  assert.equal(state.linked, 0);
  assert.equal(state.hint, 'other');
  state = play(['param:DBName', 'param:UserName', 'param:Password'], state);
  assert.equal(state.linked, 3);
  assert.equal(state.hint, '');
  assert.equal(state.done, false);
  assert.equal(play(['param:DefaultDriver'], state).done, true);
});

test('a fixed text stays the same in every language, a key is translated', () => {
  let state = play(['title:fixed'], at('key'));
  assert.equal(state.hint, 'fixed');
  state = play(['title:key'], state);
  assert.equal(state.done, true);
  assert.equal(axelorView(state).title, 'Facture');
});

test('__locale changes the language of the print, and Timezone does not', () => {
  let state = play(['locale:timezone'], at('locale'));
  assert.equal(state.hint, 'timezone');
  assert.equal(axelorView(state).title, 'Facture');
  state = play(['locale:fr'], state);
  assert.equal(state.hint, 'fr');
  state = play(['locale:en'], state);
  assert.equal(state.done, true);
  assert.equal(axelorView(state).title, 'Invoice');
});

test('a font missing on the server is printed with Times', () => {
  let state = play(['font:mac'], at('font'));
  assert.equal(state.done, false);
  assert.equal(state.hint, 'missing');
  assert.equal(axelorView(state).font, 'Times');
  state = play(['font:server'], state);
  assert.equal(state.done, true);
  assert.equal(axelorView(state).font, 'Liberation Sans');
});

test('only /axelor runs the Axelor check', () => {
  let state = play(['command:explain'], at('check'));
  assert.equal(state.hint, 'explain');
  assert.equal(state.checked, false);
  state = play(['command:axelor'], state);
  assert.equal(state.done, true);
  assert.equal(state.checked, true);
});

test('Show me solves every step, and nothing moves past the last one', () => {
  assertShowMe(freshAxelorPractice, axelorExercises, axelorPracticeStep);
});

test('the texts name the real command and the real parameters', () => {
  assertTexts('axelorPractice', axelorExercises, () => [['locale', '__locale']]);
  assertHints('axelorPractice', ['files', 'other', 'fixed', 'timezone', 'fr', 'missing', 'explain']);
  const command = COMMANDS.find((c) => c.id === 'axelor');
  for (const { name, t } of EDITIONS) {
    assert.ok(t.tour.list.axelor.steps.check[1].includes(`\`/${command.fr}\``) && command.fr === command.en, name);
    const all = Object.values(t.tour.list.axelor.steps).map((s) => s[1]).join(' ');
    for (const parameter of ['DBName', 'UserName', 'Password', 'DefaultDriver', 'AttachmentPath', '__locale', 'Timezone']) assert.ok(all.includes('`' + parameter + '`'), `${name} ${parameter}`);
  }
});

test('AxelorPractice is purely in-memory, and sends nothing to the AI', () => {
  assertInMemory('components/AxelorPractice.tsx', 'lib/axelor-practice.ts');
});
