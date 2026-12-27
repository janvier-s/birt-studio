import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { chosen, firstChoice, isAlone, isLeftOut, keepChoice, toggle, withOpen } = await import('../../web/src/lib/git-choice.ts');
const { prepare, wanted } = await import('../../web/src/lib/git-commit.ts');

const report = (path, more) => ({ path, state: 'changed', kind: 'report', usedBy: [], mark: `m ${path}`, blocked: null, summary: null, ...more });
const used = (path, usedBy, more) => report(path, { kind: 'used', state: 'new', usedBy, ...more });
const changes = (...files) => ({ root: '/r', branch: 'main', folder: '', open: 'a', files, more: 0, others: 0, outside: [] });
const names = (choice, list) => chosen(choice, list).map((f) => f.path);
const list = changes(report('a'), used('logo', ['a', 'b']), report('b'), used('lib', ['b']), used('deep', ['lib']), report('c', { state: 'deleted', mark: null }));

describe('What is ticked', () => {
  test('at first: the open report and the files it uses', () => {
    assert.deepEqual(names(firstChoice(list, 'a'), list), ['a', 'logo']);
  });
  test('a file used by the open report, which has not changed itself', () => {
    const only = changes(used('logo', ['a']), report('b'));
    assert.deepEqual(names(firstChoice(only, 'a'), only), ['logo']);
  });
  test('an image used by two reports stays for the other', () => {
    let choice = toggle(firstChoice(list, 'a'), 'b', list);
    assert.deepEqual(names(choice, list), ['a', 'logo', 'b', 'lib', 'deep']);
    choice = toggle(choice, 'a', list);
    assert.deepEqual(names(choice, list), ['logo', 'b', 'lib', 'deep']);
    choice = toggle(choice, 'b', list);
    assert.deepEqual(names(choice, list), []);
  });
  test('a used file can be unticked, stays so after a new reading, and can be ticked again', () => {
    let choice = toggle(firstChoice(list, 'a'), 'logo', list);
    assert.deepEqual(names(choice, list), ['a']);
    choice = toggle(choice, 'b', list);
    assert.deepEqual(names(choice, list), ['a', 'b', 'lib', 'deep']);
    choice = keepChoice(choice, list, changes(...list.files));
    assert.deepEqual(names(choice, list), ['a', 'b', 'lib', 'deep']);
    assert.deepEqual(names(toggle(choice, 'logo', list), list), ['a', 'logo', 'b', 'lib', 'deep']);
    // What a library uses goes with the library
    assert.deepEqual(names(toggle(choice, 'lib', list), list), ['a', 'b']);
  });
  test('a used file alone, without its report', () => {
    const choice = toggle(toggle(firstChoice(list, 'a'), 'a', list), 'lib', list);
    assert.deepEqual(names(choice, list), ['lib', 'deep']);
    assert.deepEqual(names(toggle(choice, 'lib', list), list), []);
  });
  test('"cannot tell" starts unticked and can be ticked, also when it is used', () => {
    const odd = changes(report('a', { state: 'unknown' }), used('logo', ['b'], { state: 'unknown' }), report('b'));
    let choice = firstChoice(odd, 'a');
    assert.deepEqual(names(choice, odd), []);
    choice = toggle(toggle(choice, 'b', odd), 'a', odd);
    assert.deepEqual(names(choice, odd), ['a', 'b']);
    assert.deepEqual(names(toggle(choice, 'logo', odd), odd), ['a', 'logo', 'b']);
    // The only change: as before there was a list
    const one = changes(report('a', { state: 'unknown' }));
    assert.deepEqual(names(firstChoice(one, 'a'), one), ['a']);
  });
  test('a blocked one cannot be ticked', () => {
    const blocked = changes(report('a', { blocked: 'CASE_RENAMED' }), report('b'));
    const choice = firstChoice(blocked, 'a');
    assert.deepEqual(names(choice, blocked), []);
    assert.deepEqual(names(toggle(choice, 'a', blocked), blocked), []);
  });
  test('after a new reading: what is gone is dropped, nothing new is ticked but the files that follow', () => {
    const choice = toggle(firstChoice(list, 'a'), 'b', list);
    const now = changes(report('a'), report('new'), used('more', ['a']), used('other', ['new']));
    const kept = keepChoice(choice, list, now);
    assert.deepEqual(names(kept, now), ['a', 'more']);
    // Gone, then back: not ticked by itself
    assert.deepEqual(names(keepChoice(kept, now, list), list), ['a', 'logo']);
  });
});

test('the open report that is not saved has its line, once', () => {
  const others = changes(report('b'));
  assert.deepEqual(withOpen(others, { state: 'same', summary: null }).files.map((f) => [f.path, f.state, f.mark]), [['a', 'changed', null], ['b', 'changed', 'm b']]);
  const summary = { sizes: [1, 2] };
  const seen = withOpen(list, { state: 'changed', summary });
  assert.deepEqual([seen.files.length, seen.files[0].summary, seen.files[0].mark], [list.files.length, summary, 'm a']);
});

test('the open report as the only change', () => {
  assert.equal(isAlone(changes(report('a'))), true);
  assert.equal(isAlone(changes()), true);
  assert.equal(isAlone(changes(report('b'))), false);
  assert.equal(isAlone(changes(report('a'), used('logo', ['a']))), false);
});

describe('What a commit takes', () => {
  const pair = changes(report('a'), report('b'));
  const only = { reports: new Set(['b']), without: new Set() };
  const never = () => assert.fail('not asked for');
  const quiet = { needsSave: never, save: never, changes: never };
  const sent = (...files) => files.map((f) => ({ path: f.path, mark: f.mark, from: f.from }));

  test('the open report that is not ticked is neither saved nor sent', async () => {
    const what = wanted({ changes: pair, choice: only });
    assert.deepEqual([what.isList, what.hasOpen, what.files.map((f) => f.path)], [true, false, ['b']]);
    assert.deepEqual(await prepare(what, 'x', quiet), { order: { message: 'x', isList: true, files: sent(report('b')) } });
  });
  test('without any list, the open report alone', async () => {
    const what = wanted(null);
    assert.deepEqual([what.isList, what.hasOpen, what.files], [false, true, []]);
    let saved = 0;
    const done = await prepare(what, 'x', { ...quiet, needsSave: async () => true, save: async () => ++saved > 0 });
    assert.deepEqual([done, saved], [{ order: { message: 'x', isList: false, files: null } }, 1]);
  });
  test('the open report that was unticked keeps its box when it is the only change left', async () => {
    const alone = changes(report('a'));
    assert.equal(isLeftOut(only, alone), true);
    const what = wanted({ changes: alone, choice: only });
    assert.deepEqual([what.isList, what.hasOpen, what.files], [true, false, []]);
    assert.equal(wanted({ changes: alone, choice: firstChoice(alone, 'a') }).isList, false);
    // A line that cannot be ticked is not one that was unticked
    assert.equal(isLeftOut(only, changes(report('a', { blocked: 'CASE_RENAMED' }))), false);
  });
  test('saving gives the open report a new mark, and the others go as they were seen', async () => {
    const what = wanted({ changes: pair, choice: { reports: new Set(['a', 'b']), without: new Set() } });
    const now = changes(report('a', { mark: 'new' }), report('b', { mark: 'other' }));
    const done = await prepare(what, 'x', { needsSave: async () => true, save: async () => true, changes: async () => now });
    assert.deepEqual(done.order.files, sent(report('a', { mark: 'new' }), report('b')));
  });
  test('it stops when saving fails, when it brings new used files, and when nothing is left', async () => {
    const what = wanted({ changes: changes(report('a')), choice: firstChoice(changes(report('a')), 'a') });
    const after = (now, save = true) => prepare(what, 'x', { needsSave: async () => true, save: async () => save, changes: async () => now });
    assert.deepEqual(await after(null, false), { stop: 'notSaved' });
    assert.deepEqual(await after(changes(report('a'), used('logo', ['a']))), { stop: 'listChanged' });
    // Never sent without its files: that would mean the open report alone
    assert.deepEqual(await after(changes()), { stop: 'UNCHANGED' });
    // A used file that the user does not take changes nothing
    const both = changes(report('a'), report('b'));
    const some = wanted({ changes: both, choice: firstChoice(both, 'a') });
    assert.ok((await prepare(some, 'x', { needsSave: async () => true, save: async () => true, changes: async () => changes(report('a'), report('b'), used('z', ['b'])) })).order);
  });
  test('the list that cannot be read after saving stops the commit', async () => {
    const what = wanted({ changes: pair, choice: firstChoice(pair, 'a') });
    await assert.rejects(prepare(what, 'x', { needsSave: async () => true, save: async () => true, changes: async () => { throw new Error('no'); } }), /no/);
  });
});
