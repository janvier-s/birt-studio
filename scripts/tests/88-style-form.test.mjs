// The window of a style, the parts of a list and the notes under the values: the logic of the page, without a browser
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { listBands } from '../../web/src/lib/canvas.ts';
import { findEnclosingTable } from '../../web/src/lib/report-tree.ts';
import { emptyStyle, originNote, styleChange, styleForm, styleTargets } from '../../web/src/lib/style-form.ts';
import { STYLE_TEXT, styleError } from '../../web/src/lib/style-text.ts';

const own = (name, value) => ({ name, value, isLocal: true });

describe('Style window', () => {
  test('only what the user changed is sent', () => {
    const before = styleForm('Titre', [own('fontSize', '14pt'), own('color', '#AA0000'), { name: 'fontFamily', value: 'serif', isLocal: false }]);
    assert.equal(before.values.fontFamily, '', 'a value the style does not set itself is not shown as its own');
    assert.deepEqual(styleChange(before, before), {});
    const after = { ...before, name: 'Grand titre', values: { ...before.values, fontSize: '18pt', color: '' } };
    assert.deepEqual(styleChange(before, after), { name: 'Grand titre', properties: { fontSize: '18pt', color: null } });
  });

  test('sides with different lines are kept until the borders are changed', () => {
    const before = styleForm('B', [own('borderTopStyle', 'solid'), own('borderTopWidth', '1px'), own('borderBottomStyle', 'double'), own('borderBottomWidth', '3px'), own('borderLeftStyle', 'none')]);
    assert.deepEqual(before.border.sides, ['Top', 'Bottom']);
    assert.deepEqual(styleChange(before, { ...before, values: { ...before.values, fontWeight: 'bold' } }), { properties: { fontWeight: 'bold' } });
    const { properties } = styleChange(before, { ...before, border: { ...before.border, sides: ['Bottom'] } });
    assert.equal(properties.borderTopStyle, null);
    assert.equal(properties.borderBottomStyle, 'solid');
    assert.ok(!('borderLeftStyle' in properties), 'a side that had no line is left alone');
  });

  test('coloured rows are read, changed and removed; other highlight rules are not taken for them', () => {
    const other = { testExpr: 'row["TOTAL"]', backgroundColor: 'red' };
    assert.equal(styleForm('R', [own('highlightRules', [other])]).stripes, null);
    const before = styleForm('R', [own('highlightRules', [other, { testExpr: 'row["__rownum"] % 2', value1: ['0'], backgroundColor: '#EEF2FF' }])]);
    assert.deepEqual(before.stripes, { color: '#EEF2FF', textColor: '', start: 'first' });
    assert.equal(styleChange(before, { ...before, stripes: null }).stripes, null);
    assert.equal(styleChange(before, { ...before, stripes: { ...before.stripes, start: 'second' } }).stripes.start, 'second');
    assert.ok(!('stripes' in styleChange(emptyStyle(), { ...emptyStyle(), name: 'A' })));
  });

  test('coloured rows go to the repeated row of a table', () => {
    const table = { id: 1, type: 'Table', slots: [{ name: 'header', children: [{ id: 2 }] }, { name: 'detail', children: [{ id: 3 }, { id: 4 }] }] };
    assert.deepEqual(styleTargets(table, true), [3, 4]);
    assert.deepEqual(styleTargets(table, false), [1]);
    assert.deepEqual(styleTargets({ id: 9, type: 'Label' }, true), [9]);
  });
});

describe('Lists on the canvas', () => {
  const list = {
    id: 1, type: 'List', slots: [
      { name: 'header', children: [] },
      { name: 'groups', children: [
        { id: 10, type: 'ListGroup', slots: [{ name: 'header', children: [{ id: 11, type: 'Label', slots: [] }] }, { name: 'footer', children: [] }] },
        { id: 20, type: 'ListGroup', slots: [{ name: 'header', children: [] }, { name: 'footer', children: [] }] },
      ] },
      { name: 'detail', children: [{ id: 12, type: 'Data', slots: [] }] },
      { name: 'footer', children: [] },
    ],
  };

  test('every part has its place, in the order it prints, the empty ones too', () => {
    assert.deepEqual(listBands(list).map((b) => `${b.band} ${b.parentId}:${b.slotName} ${b.rows.length}`), [
      'header 1:header 0', 'group header 10:header 1', 'group header 20:header 0', 'detail 1:detail 1',
      'group footer 20:footer 0', 'group footer 10:footer 0', 'footer 1:footer 0',
    ]);
  });

  test('an item of a list finds the columns of the list', () => {
    assert.equal(findEnclosingTable([list], 12).id, 1);
    assert.equal(findEnclosingTable([list], 11).id, 1);
    const inside = { id: 5, type: 'Table', slots: [{ name: 'detail', children: [{ id: 6, type: 'Row', slots: [] }] }] };
    assert.equal(findEnclosingTable([{ ...list, slots: [{ name: 'detail', children: [inside] }] }], 6).id, 5);
  });
});

describe('Where a value comes from', () => {
  test('a note is shown only when there is something to tell', () => {
    assert.equal(originNote(undefined), null);
    assert.equal(originNote({ from: 'default' }), null);
    assert.equal(originNote({ from: 'own' }), null);
    assert.deepEqual(originNote({ from: 'own', over: { from: 'style', name: 'A' } }), { kind: 'over', source: { from: 'style', name: 'A' } });
    assert.equal(originNote({ from: 'container', id: 3 }).kind, 'from');
  });

  test('every source and every refusal has its words, in French and in English', () => {
    for (const text of [STYLE_TEXT.en, STYLE_TEXT.fr]) {
      for (const from of ['style', 'by_name', 'parent', 'column', 'container']) assert.ok(text.from[from] && text.over[from], from);
      assert.ok(!JSON.stringify(text).includes('\u2014'));
    }
    assert.match(styleError('NAME_TAKEN', 'A$&', 'fr'), /« A\$& » est déjà utilisé/);
    assert.equal(styleError('OTHER', '', 'fr'), undefined);
    assert.equal(styleError(undefined, '', 'fr'), undefined);
  });
});
