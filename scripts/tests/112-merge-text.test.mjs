// Taking back typed XML that a change made elsewhere has replaced: both changes stay, or the user is asked.
// In the app: flows 92 and 93 of tests-e2e.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeText } from '../../web/src/lib/merge-text.ts';

const text = (...lines) => lines.join('\n');
const BASE = text('a', 'b', 'c', 'd', 'e');
/** Without a clash, both answers are the same text */
const merged = (base, mine, theirs) => {
  const all = mergeText(base, mine, theirs);
  assert.deepEqual(all.clashes, []);
  assert.equal(all.mine, all.theirs);
  return all.mine;
};

test('changes at two places both stay', () => {
  assert.equal(merged(BASE, text('a', 'b', 'c', 'MINE', 'e'), text('THEIRS', 'b', 'c', 'd', 'e')), text('THEIRS', 'b', 'c', 'MINE', 'e'));
});

test('two lines next to each other are two places', () => {
  assert.equal(merged(BASE, text('a', 'MINE', 'c', 'd', 'e'), text('a', 'b', 'THEIRS', 'd', 'e')), text('a', 'MINE', 'THEIRS', 'd', 'e'));
});

test('lines added and removed shift nothing', () => {
  assert.equal(merged(BASE, text('a', 'new', 'more', 'b', 'c', 'd', 'e'), text('a', 'b', 'c', 'e')), text('a', 'new', 'more', 'b', 'c', 'e'));
});

test('a change on one side only is that side', () => {
  const changed = text('a', 'x', 'c', 'd', 'e', 'f');
  assert.equal(merged(BASE, changed, BASE), changed);
  assert.equal(merged(BASE, BASE, changed), changed);
});

test('the same change on both sides is no clash', () => {
  assert.equal(merged(BASE, text('a', 'x', 'c', 'd', 'e'), text('a', 'x', 'c', 'd', 'E')), text('a', 'x', 'c', 'd', 'E'));
});

test('the same line changed twice is a clash, and only that line depends on the answer', () => {
  assert.deepEqual(mergeText(BASE, text('a', 'b', 'MINE', 'd', 'e2'), text('new', 'a', 'b', 'THEIRS', 'd', 'e')), {
    mine: text('new', 'a', 'b', 'MINE', 'd', 'e2'),
    theirs: text('new', 'a', 'b', 'THEIRS', 'd', 'e2'),
    clashes: [{ line: 4, mine: 'MINE', theirs: 'THEIRS' }],
  });
});

test('a line changed here and removed there is a clash', () => {
  assert.deepEqual(mergeText(BASE, text('a', 'b', 'MINE', 'd', 'e'), text('a', 'e')).clashes, [{ line: 2, mine: text('b', 'MINE', 'd'), theirs: '' }]);
});

test('lines added at the same place are a clash: their order is not known', () => {
  assert.deepEqual(mergeText(BASE, text('a', 'm', 'b', 'c', 'd', 'e'), text('a', 't', 'b', 'c', 'd', 'e')).clashes, [{ line: 2, mine: 'm', theirs: 't' }]);
});

test('a long report rewritten on one side ends quickly', () => {
  const lines = Array.from({ length: 40_000 }, (_, i) => `line ${i}`);
  const base = lines.join('\n');
  const start = performance.now();
  mergeText(base, lines.map((line) => `${line}!`).join('\n'), base.replace('line 20000', 'x'));
  assert.ok(performance.now() - start < 3000);
});

test('any two edits: each side alone gives that side, and a merge without a clash holds both', () => {
  let seed = 7;
  const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let run = 0; run < 2000; run++) {
    const base = Array.from({ length: 12 }, () => 'xyz'[pick(3)]);
    const edit = (mark) => base.flatMap((line, i) => (pick(8) ? [line] : [[], [mark + i], [line, mark + i]][pick(3)]));
    const [mine, theirs] = [edit('m'), edit('t')];
    const say = (lines) => lines.join('\n');
    assert.equal(merged(say(base), say(mine), say(base)), say(mine));
    assert.equal(merged(say(base), say(base), say(theirs)), say(theirs));
    const all = mergeText(say(base), say(mine), say(theirs));
    const has = (lines, mark) => lines.filter((line) => line.startsWith(mark));
    if (!all.clashes.length) {
      assert.deepEqual(has(all.mine.split('\n'), 'm'), has(mine, 'm'));
      assert.deepEqual(has(all.mine.split('\n'), 't'), has(theirs, 't'));
    }
  }
});
