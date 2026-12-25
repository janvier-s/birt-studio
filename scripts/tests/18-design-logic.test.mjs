import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { cleanNumber, shortSize } from '../../web/src/lib/numbers.ts';
import { fitPanels, readPanels, shownPanels, togglePanel, writePanels } from '../../web/src/lib/panels.ts';

describe('panels in a narrow window', () => {
  const all = { open: ['code', 'visual', 'preview'], aside: [] };

  test('the oldest is put aside, and comes back in a wide window', () => {
    const narrow = fitPanels(all, true);
    assert.deepEqual(shownPanels(narrow, true), ['visual', 'preview']);
    assert.deepEqual(narrow.open, all.open);
    assert.deepEqual(shownPanels(fitPanels(narrow, false), false), all.open);
  });

  test('opening a third one replaces the oldest shown', () => {
    const next = togglePanel(fitPanels(all, true), 'code', true);
    assert.deepEqual(shownPanels(next, true), ['preview', 'code']);
    assert.equal(next.open.length, 3);
  });

  test('the last panel shown cannot be closed', () => {
    const one = { open: ['code'], aside: [] };
    assert.equal(togglePanel(one, 'code', false), one);
  });

  test('the browser keeps the order of opening', () => {
    assert.deepEqual(readPanels(writePanels(['preview', 'code'])), ['preview', 'code']);
    assert.deepEqual(readPanels('not json'), ['code', 'visual']);
  });
});

describe('numbers on screen', () => {
  test('computer noise goes, real decimals stay', () => {
    assert.equal(cleanNumber(3853922.4899999965), '3853922.49');
    assert.equal(cleanNumber('0.30000000000000004'), '0.3');
    assert.equal(cleanNumber('123456.1234567'), '123456.1234567');
    assert.equal(cleanNumber('1.234567890123456789'), '1.234567890123456789');
    assert.equal(cleanNumber('AB-12.50'), 'AB-12.50');
  });

  test('sizes are rounded in the language of the screen', () => {
    assert.equal(shortSize('27.675416666666667cm', 'fr'), '27,68 cm');
    assert.equal(shortSize('10pt', 'fr'), '10pt');
  });
});
