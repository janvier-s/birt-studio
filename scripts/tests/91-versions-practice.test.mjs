import assert from 'node:assert/strict';
import test from 'node:test';
import { EDITIONS, assertHints, assertInMemory, assertShowMe, assertTexts } from './_practice.mjs';
import { freshVersionsPractice, versionsExercises, versionsPracticeStep, versionsView } from '../../web/src/lib/versions-practice.ts';

const play = (actions, from = freshVersionsPractice) => actions.reduce(versionsPracticeStep, from);
const at = (step) => play(Array(versionsExercises.indexOf(step)).fill('skip'));
const ids = (state) => versionsView(state).versions;

test('a saved version joins the list, and the report stays as it is', () => {
  assert.deepEqual(ids(freshVersionsPractice), []);
  const state = play(['save']);
  assert.equal(state.done, true);
  assert.deepEqual(ids(state), ['sent']);
  assert.equal(versionsView(state).total, true);
});

test('the total is lost later, and only the version sent to the client shows it', () => {
  let state = at('compare');
  assert.deepEqual(ids(state), ['preview', 'sent']);
  assert.equal(versionsView(state).total, false);
  state = play(['compare:preview'], state);
  assert.equal(state.done, false);
  assert.equal(state.hint, 'same');
  assert.deepEqual(versionsView(state).diff, []);
  state = play(['compare:sent'], state);
  assert.equal(state.done, true);
  const { diff } = versionsView(state);
  assert.ok(diff.some((line) => line.sign === '+' && line.text.includes('Total')));
  assert.ok(diff.some((line) => line.sign === '-'));
  // To compare changes nothing
  assert.equal(versionsView(state).total, false);
});

test('going back brings the total back, and keeps the state left behind', () => {
  let state = play(['restore:preview'], at('restore'));
  assert.equal(state.hint, 'late');
  assert.equal(versionsView(state).total, false);
  state = play(['restore:sent'], state);
  assert.equal(state.done, true);
  assert.equal(versionsView(state).total, true);
  assert.deepEqual(ids(state), ['before', 'preview', 'sent']);
});

test('a template is offered for new reports, a copy of the file is not', () => {
  let state = play(['template:copy'], at('template'));
  assert.equal(state.hint, 'copy');
  assert.equal(state.template, false);
  state = play(['template:save'], state);
  assert.equal(state.done, true);
  assert.equal(state.template, true);
});

test('Excel is the format to compute with, PDF and Word say why they are not', () => {
  for (const format of ['pdf', 'word']) assert.equal(play([`export:${format}`], at('export')).hint, format);
  const state = play(['export:excel'], at('export'));
  assert.equal(state.done, true);
  assert.equal(state.format, 'excel');
});

test('an action of another step does nothing', () => {
  assert.equal(play(['export:excel']), freshVersionsPractice);
  assert.equal(play(['restore:sent'], at('compare')).done, false);
});

test('Show me solves every step, and nothing moves past the last one', () => {
  assertShowMe(freshVersionsPractice, versionsExercises, versionsPracticeStep);
});

test('the texts name the controls as the app shows them', () => {
  assertTexts('versionsPractice', versionsExercises, (t) => [['save', t.versions.save], ['compare', t.versions.compare], ['restore', t.versions.restore]]);
  assertHints('versionsPractice', ['same', 'late', 'copy', 'pdf', 'word']);
  for (const { t, name } of EDITIONS) {
    assert.ok(t.tour.versionsPractice.hints.copy.includes('`' + t.saveAs + '`'), name);
    assert.ok(t.tour.versionsPractice.templateDone.includes('`' + t.templates.newBirt + '`'), name);
  }
});

test('VersionsPractice is purely in-memory', () => {
  assertInMemory('components/VersionsPractice.tsx', 'lib/versions-practice.ts');
});
