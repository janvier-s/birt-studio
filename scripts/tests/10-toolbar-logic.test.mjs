import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { cellPlace } from '../../web/src/lib/canvas.ts';
import { elementAt, elementRange } from '../../web/src/lib/code-drafts.ts';
import { findInPage } from '../../web/src/lib/pdf-search.ts';
import { borderChanges, clearChanges, isBold, pasteChanges, unquote, usedValues } from '../../web/src/lib/format.ts';

const XML = `<report id="1">
  <body>
    <!-- <label id="9"/> -->
    <grid id="20">
      <row id="22"><cell id="23"><label id="24"><text-property name="text">a > b</text-property></label></cell></row>
    </grid>
    <label name="x>y" id="30"/>
  </body>
</report>`;
const cut = (id) => {
  const range = elementRange(XML, id);
  return range && XML.slice(range.start, range.end);
};

describe('element blocks in the XML', () => {
  test('from the opening tag to the closing tag', () => {
    assert.ok(cut(20).startsWith('<grid id="20">') && cut(20).endsWith('</grid>'));
    assert.equal(cut(24), '<label id="24"><text-property name="text">a > b</text-property></label>');
    assert.equal(cut(30), '<label name="x>y" id="30"/>');
    assert.equal(cut(9), null);
  });
  test('innermost element with an id around the cursor', () => {
    assert.equal(elementAt(XML, XML.indexOf('a > b')), 24);
    assert.equal(elementAt(XML, XML.indexOf('<row')), 22);
    assert.equal(elementAt(XML, XML.indexOf('<body>')), 1);
    assert.equal(elementAt(XML, XML.length), null);
  });
});

test('bold rule, font quotes, values used in the report', () => {
  assert.deepEqual(['bold', 'bolder', '600', '900', 'normal', '500', ''].map(isBold), [true, true, true, true, false, false, false]);
  assert.equal(unquote('"DejaVu Sans"'), 'DejaVu Sans');
  const xml = '<property name="fontFamily">&quot;DejaVu Sans&quot;</property><property name="color">#0F766E</property>';
  assert.deepEqual(usedValues(xml), { fonts: ['DejaVu Sans'], colors: ['#0F766E'] });
});

test('border, paste and clear changes', () => {
  assert.equal(borderChanges('Bottom', 'solid', '1pt', 'black').length, 3);
  assert.equal(borderChanges('All', 'solid', '1pt', 'black').length, 12);
  assert.ok(borderChanges('None').every((c) => c.clear));
  const target = { supported: ['color', 'fontSize', 'fontStyle'], local: { fontStyle: 'italic', fontSize: '9pt' } };
  assert.deepEqual(clearChanges(target), [{ name: 'fontSize', clear: true }, { name: 'fontStyle', clear: true }]);
  assert.deepEqual(pasteChanges({ color: 'red', fontSize: '9pt', backgroundColor: 'blue' }, target), [
    { name: 'fontStyle', clear: true },
    { name: 'color', value: 'red' },
  ]);
});

test('the column of a cell counts merged cells before it', () => {
  const cell = (id, extra) => ({ id, type: 'Cell', ...extra });
  const row = (id, cells) => ({ id, type: 'Row', slots: [{ name: 'content', children: cells }] });
  const table = {
    id: 1,
    type: 'Table',
    slots: [
      { name: 'columns', children: [{ id: 11, repeat: 2 }, { id: 12 }, { id: 13 }] },
      { name: 'detail', children: [row(20, [cell(21, { colSpan: 2, rowSpan: 2 }), cell(22), cell(23)]), row(30, [cell(31), cell(32)])] },
    ],
  };
  assert.deepEqual(cellPlace([table], 22), { rowId: 20, columnIndex: 2, columnId: 12 });
  assert.deepEqual(cellPlace([table], 32), { rowId: 30, columnIndex: 3, columnId: 13 });
  assert.equal(cellPlace([table], 99), null);
});

test('PDF text search ignores case, accents and kinds of space', () => {
  const pieces = [{ str: 'Total HT : 1\u202f234,56', hasEOL: true }, { str: 'Réf' }, { str: 'érence' }];
  assert.equal(findInPage(pieces, '1 234,56').length, 1);
  assert.deepEqual(findInPage(pieces, 'reference'), [[{ item: 1, from: 0, to: 3 }, { item: 2, from: 0, to: 6 }]]);
  assert.equal(findInPage(pieces, '234,56 ref').length, 1);
  assert.deepEqual(findInPage(pieces, '  '), []);
});
