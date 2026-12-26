// What the tests of the practice exercises share.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { ROOT_DIR } from './_harness.mjs';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { getMessages } = await import('../../web/src/i18n.ts');

/** The three interfaces: English, French, and French with the Eclipse terms */
export const EDITIONS = [['en', false], ['fr', false], ['fr', true]].map(([lang, eclipse]) => ({ name: `${lang}${eclipse ? ' (Eclipse)' : ''}`, t: getMessages(lang, eclipse) }));

/** Each step says what to do and what was learnt; `labels(t)` lists [step, label] the text must quote as the screen shows it */
export function assertTexts(key, steps, labels) {
  for (const { name, t } of EDITIONS) {
    const copy = t.tour[key];
    for (const step of steps) assert.ok(copy[step] && copy[`${step}Done`], `${name} ${step}`);
    for (const [step, label] of labels(t)) assert.ok(copy[step].includes('`' + label + '`'), `${name} ${step}: ${label}`);
  }
}

/** Every hint a state machine can give has its words */
export function assertHints(key, hints) {
  for (const { name, t } of EDITIONS) assert.deepEqual(Object.keys(t.tour[key].hints).sort(), [...hints].sort(), name);
}

/** Show me solves every step, Next waits for it, and nothing moves past the last one */
export function assertShowMe(fresh, steps, step) {
  let state = fresh;
  for (const name of steps) {
    assert.equal(steps[state.index], name);
    assert.equal(step(state, 'next'), state);
    state = step(state, 'show');
    assert.equal(state.done, true, name);
    assert.equal(state.hint, '');
    if (name !== steps.at(-1)) state = step(state, 'next');
  }
  assert.equal(step(state, 'next'), state);
  assert.equal(step(state, 'skip'), state);
}

export function assertInMemory(...files) {
  for (const file of ['components/PracticeDialog.tsx', 'lib/practice.ts', ...files]) {
    assert.doesNotMatch(readFileSync(path.join(ROOT_DIR, 'web/src', file), 'utf8'), /from '[^']*\/api'|fetch\(|onSetProperty|localStorage/, file);
  }
}
