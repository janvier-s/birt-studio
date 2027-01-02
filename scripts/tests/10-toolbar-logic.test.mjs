import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { canMergeDown, cellPlace } from '../../web/src/lib/canvas.ts';
import { captionWidth, captionedWidth, codeBarFold, visualBarFold } from '../../web/src/lib/toolbar-fold.ts';
import { elementAt, elementData, elementRange } from '../../web/src/lib/code-drafts.ts';
import { findInPage } from '../../web/src/lib/pdf-search.ts';
import { borderChanges, clearChanges, colorHex, fontFamilyChoices, isBold, pasteChanges, unquote, usedValues } from '../../web/src/lib/format.ts';
import { hexToHsv, hsvToHex } from '../../web/src/lib/color-space.ts';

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

test('colours are shown as hex and font lists include the fonts of the report and the computer', () => {
  assert.equal(colorHex('black'), '#000000');
  assert.equal(colorHex(' Red '), '#ff0000');
  assert.equal(colorHex('#ABC'), '#AABBCC');
  assert.equal(colorHex('#547ABC'), '#547ABC');
  assert.equal(colorHex('rgb(1, 2, 3)'), '#010203');
  assert.equal(colorHex('rgba(255, 0, 128, 0.5)'), '#ff0080');
  assert.equal(colorHex('rgb(50%, 25%, 0%)'), '#804000');
  assert.equal(colorHex('0xFF00AA'), '#FF00AA');
  assert.equal(colorHex('16711680'), '#ff0000');
  const base = [{ name: 'serif', label: 'Serif' }, { name: 'sans-serif', label: 'Sans Serif' }];
  assert.deepEqual(
    fontFamilyChoices(base, ['DejaVu Sans', 'serif'], ['Times New Roman', 'Arial', 'arial']),
    [
      { name: 'serif', label: 'Serif' },
      { name: 'sans-serif', label: 'Sans Serif' },
      { name: 'DejaVu Sans', label: 'DejaVu Sans' },
      { name: 'Arial', label: 'Arial' },
      { name: 'Times New Roman', label: 'Times New Roman' },
    ],
  );
  for (const hex of ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#804000', '#1F2937', '#C02A2A']) {
    assert.equal(hsvToHex(hexToHsv(hex)), hex.toLowerCase(), hex);
  }
  assert.deepEqual(hexToHsv('#ff0000'), { h: 0, s: 1, v: 1 });
  assert.deepEqual(hexToHsv('#000000'), { h: 0, s: 0, v: 0 });
  assert.deepEqual(hsvToHex({ h: 240, s: 1, v: 1 }), '#0000ff');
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

describe('what is marked in the XML of the selected element', () => {
  const xml = `<report id="1">
  <table id="10">
    <property name="fontSize">9pt</property>
    <property name="dataSet">Orders</property>
    <list-property name="boundDataColumns"><structure><property name="name">total</property></structure></list-property>
    <detail><row id="11"><cell id="12">
      <data id="13">
        <list-property name="boundDataColumns">
          <structure><property name="name">other</property></structure>
          <structure>
            <property name="name">total</property>
            <expression name="expression">row["a"]</expression>
          </structure>
        </list-property>
        <property name="resultSetColumn">total</property>
      </data>
      <label id="14"><text-property name="text">Hi</text-property></label>
    </cell></row></detail>
  </table>
</report>`;
  const marked = (id) => elementData(xml, id).data.map((s) => xml.slice(s.start, s.end));

  test('the id attribute', () => {
    const { start, end } = elementData(xml, 14).id;
    assert.equal(xml.slice(start, end), 'id="14"');
  });
  test('a label: its text', () => assert.deepEqual(marked(14), ['<text-property name="text">Hi</text-property>']));
  test('a data item: its column and that binding only', () => {
    const parts = marked(13);
    assert.equal(parts.length, 2);
    assert.ok(parts[0].includes('resultSetColumn') && parts[1].includes('row["a"]') && !parts[1].includes('other'));
  });
  test('a table: its data set, nothing from the elements inside, no style', () => {
    assert.deepEqual(marked(10), ['<property name="dataSet">Orders</property>']);
    assert.deepEqual(marked(12), []);
  });
  test('an unknown id', () => assert.deepEqual(elementData(xml, 99), { id: null, data: [] }));
});

describe('merge down and narrow code bar', () => {
  const cell = (id, rowSpan) => ({ id, type: 'Cell', rowSpan });
  const row = (id, ...cells) => ({ id, type: 'Row', slots: [{ name: 'cells', children: cells }] });
  const table = [{ id: 1, type: 'Table', slots: [
    { name: 'header', children: [row(2, cell(3))] },
    { name: 'detail', children: [row(4, cell(5, 2)), row(6), row(7, cell(8))] },
  ] }];

  test('merge down needs a row below in the same section', () => {
    assert.equal(canMergeDown(table, 3), false);
    assert.equal(canMergeDown(table, 5), true);
    assert.equal(canMergeDown(table, 8), false);
  });

  test('the code bar folds into menus as it narrows', () => {
    assert.deepEqual(codeBarFold(700, 3, true), { tabsAsMenu: false, endInMenu: false });
    assert.deepEqual(codeBarFold(303, 1, false), { tabsAsMenu: false, endInMenu: false });
    assert.deepEqual(codeBarFold(167, 1, false), { tabsAsMenu: false, endInMenu: true });
    assert.deepEqual(codeBarFold(303, 3, false), { tabsAsMenu: false, endInMenu: true });
    assert.deepEqual(codeBarFold(211, 2, false), { tabsAsMenu: true, endInMenu: true });
    assert.deepEqual(codeBarFold(303, 2, true), { tabsAsMenu: true, endInMenu: false });
  });

  test('the code bar keeps room for named buttons', () => {
    assert.deepEqual(codeBarFold(400, 2, true, true), { tabsAsMenu: false, endInMenu: true });
    assert.deepEqual(codeBarFold(700, 2, true, true), { tabsAsMenu: false, endInMenu: false });
  });

  test('the visual bar with labels keeps Insert open before the other groups fold', () => {
    const need = {
      insert: captionedWidth(['Label', 'Text', 'Dynamic text', 'Data', 'Grid', 'Table', 'List', 'Image', 'Page number', 'Total pages']),
      format: 112 + 64 + 24 + captionedWidth(['Bold', 'Italic', 'Underline', 'Alignment', 'Text colour', 'Background colour', 'Borders']),
      table: captionedWidth(['Data & Groups', 'Rows', 'Columns', 'Cells']),
      insertFolded: captionWidth('Insert'),
      formatFolded: captionWidth('Format') + 30,
      tableFolded: captionWidth('Table') + 30,
    };
    assert.equal(captionWidth('Grid'), 42);
    assert.ok(need.insert > 500 && need.insert < 650);
    // Without labels, the old thresholds still rule.
    assert.deepEqual(visualBarFold(900, false, need), { insert: true, format: false, table: false });
    assert.deepEqual(visualBarFold(800, false, need), { insert: true, format: false, table: false });
    assert.deepEqual(visualBarFold(700, false, need), { insert: true, format: true, table: true });
    // With labels, Insert stays open while Format and Table fold first.
    assert.deepEqual(visualBarFold(900, true, need), { insert: false, format: true, table: true });
    assert.deepEqual(visualBarFold(1300, true, need), { insert: false, format: true, table: false });
    assert.deepEqual(visualBarFold(1600, true, need), { insert: false, format: true, table: false });
    assert.deepEqual(visualBarFold(1750, true, need), { insert: false, format: false, table: false });
    assert.deepEqual(visualBarFold(400, true, need), { insert: true, format: true, table: true });
    assert.deepEqual(visualBarFold(0, true, need), { insert: false, format: false, table: false });
  });
});
