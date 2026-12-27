import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { chosen, firstChoice, isAlone, keepChoice, toggle, withOpen } = await import('../../web/src/lib/git-choice.ts');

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
