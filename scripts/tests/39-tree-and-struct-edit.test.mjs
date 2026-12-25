// Two web-logic fixes: a tree child keeps its real slot index while a filter is typed, and the open edit form of a
// list entry follows an in-place change but steps aside after a removal above it.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { slotChildEntries } from '../../web/src/lib/report-tree.ts';
import { hasChanged, reconcileStructEdit } from '../../web/src/lib/struct-edit.ts';

const node = (id, type, slots) => ({ id, type, slots: slots || [] });

describe('tree child entries under a filter', () => {
  const parent = node(1, 'Table', [
    { name: 'detail', children: [node(10, 'Row'), node(11, 'Row'), node(12, 'Row')] },
  ]);

  test('a child keeps its real index in the slot, not its index in the filtered list', () => {
    const only12 = slotChildEntries(parent, (c) => c.id === 12);
    assert.equal(only12.length, 1);
    // The drop uses this index against the real slot: it must be 2, not 0.
    assert.equal(only12[0].indexInSlot, 2);
    assert.equal(only12[0].rawSlotName, 'detail');
    assert.equal(only12[0].slotName, 'detail');
  });

  test('with no filter every child is there with its own index', () => {
    const all = slotChildEntries(parent, () => true);
    assert.deepEqual(all.map((e) => e.indexInSlot), [0, 1, 2]);
  });
});

describe('the edit form of a list entry', () => {
  const rules = () => [{ expr: 'a' }, { expr: 'b' }, { expr: 'c' }];
  const editingSecond = { index: 1, base: { expr: 'b' }, item: { expr: 'typed' }, count: 3 };

  test('follows an in-place change to the same entry, keeping the text being typed', () => {
    const changed = [{ expr: 'a' }, { expr: 'B2' }, { expr: 'c' }];
    const next = reconcileStructEdit(changed, editingSecond);
    assert.ok(next);
    assert.equal(next.index, 1);
    assert.equal(next.base.expr, 'B2');
    assert.equal(next.item.expr, 'typed'); // the user's text is kept
  });

  test('steps aside after an entry above it is removed, instead of editing the wrong entry', () => {
    const afterRemoveFirst = [{ expr: 'b' }, { expr: 'c' }]; // the first rule was removed; the list shrank
    const next = reconcileStructEdit(afterRemoveFirst, editingSecond);
    // The old code followed items[1] (now 'c') and would save the typed text into it.
    assert.equal(next, null, 'the form closes rather than follow the wrong entry');
  });

  test('stays put when nothing changed', () => {
    assert.equal(reconcileStructEdit(rules(), editingSecond), editingSecond);
  });

  test('a value is committed only when it differs', () => {
    assert.equal(hasChanged('x', 'x'), false);
    assert.equal(hasChanged('x', 'y'), true);
  });
});
