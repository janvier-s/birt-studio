// Notes on every surface, several elements changed or deleted at once, and where something is used
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CLASSIC_MODELS_REPORT, startTestStack } from './_harness.mjs';
import { atLines, codeOfNote, codePlace, codeTarget, noteRef, notesByElement, pinPlaces, propertyTarget, surfaceOf } from '../../web/src/lib/annotations.ts';
import { elementCode, lineInView } from '../../web/src/lib/code-drafts.ts';
import { MULTI_ANNOT_TEXT } from '../../web/src/lib/multi-annot-text.ts';
import { ranged, toggled } from '../../web/src/lib/multi-select.ts';
import { findUsages } from '../../web/src/lib/where-used.ts';

const { readNotes, saveNotes } = await import('../../server/annotations.mjs');

const base = { id: 'a-1', n: 3, label: 'Titre', text: 'Plus "grand"', state: 'open' };
const NOTES = {
  pdf: { ...base, page: 2, rect: [10, 20, 30, 40], under: [], element: 7, copy: 0, offset: [0, 0, 30, 40] },
  html: { ...base, surface: 'html', elementId: 7 },
  canvas: { ...base, surface: 'canvas', elementId: 7 },
  property: { ...base, ...propertyTarget(7, 'color', 'Couleur du texte', '#ff0000') },
  xml: { ...base, ...codeTarget({ codeKind: 'xml', startLine: 4, endLine: 5, text: '<label id="7">\n</label>', elementId: 7 }) },
  sql: { ...base, ...codeTarget({ codeKind: 'sql', startLine: 1, endLine: 1, text: 'select 1', elementId: 7 }) },
  script: { ...base, ...codeTarget({ codeKind: 'script', scriptName: 'onCreate', startLine: 2, endLine: 2, text: 'this.x = 1;', elementId: 7 }) },
};
const textOf = (note, reference = (id) => `[id="${id}"]`) => noteRef(note, { report: '/r.rptdesign', reference }).text;

describe('What the AI reads', () => {
  const heads = {
    pdf: /^\[Annotation 3 on the PDF preview, page 2/,
    html: /^\[Annotation 3 on the HTML preview\]/,
    canvas: /^\[Annotation 3 on the canvas\]/,
    property: /^\[Annotation 3 on a property: Couleur du texte \(color\)\]/,
    xml: /^\[Annotation 3 on the XML of the report, lines 4-5\]/,
    sql: /^\[Annotation 3 on the SQL query, line 1\]/,
    script: /^\[Annotation 3 on the script onCreate, line 2\]/,
  };
  for (const [name, note] of Object.entries(NOTES)) {
    test(`a note on ${name}: its place, its element, the words of the user`, () => {
      const text = textOf(note);
      assert.match(text, heads[name]);
      assert.match(text, /\[id="7"\]/);
      assert.match(text, /Note of the user: "Plus \\"grand\\""$/);
      assert.match(textOf(note, () => null), /The element it was on is gone: "Titre"/);
      assert.deepEqual(noteRef(note, { report: '/r', reference: () => null }).note, { id: 'a-1', n: 3, report: '/r' });
    });
  }

  test('the value of a property and the lines of code go with it', () => {
    assert.match(textOf(NOTES.property), /Value when the note was written: "#ff0000"/);
    assert.match(textOf(NOTES.xml), /```xml\n<label id="7">\n<\/label>\n```/);
    assert.match(textOf(NOTES.sql), /```sql\nselect 1\n```/);
    assert.match(textOf(NOTES.script), /```javascript\nthis\.x = 1;\n```/);
  });

  test('long selections are cut, and passwords never leave', () => {
    const long = codeTarget({ codeKind: 'sql', startLine: 1, endLine: 30, elementId: 7, text: Array.from({ length: 30 }, (_, i) => `line${i}`).join('\n') });
    assert.equal(long.snippet.split('\n').length, 20);
    assert.match(textOf({ ...base, ...long }), /\[cut after 20 lines\]/);
    const secret = '<encrypted-property name="odaPassword" encryptionID="base64">c2VjcmV0</encrypted-property>';
    assert.ok(!codeTarget({ codeKind: 'xml', startLine: 1, endLine: 1, text: secret }).snippet.includes('c2VjcmV0'));
    assert.equal(propertyTarget(7, 'odaPassword', 'Mot de passe', 'secret').propertyValue, '');
  });
});

test('a code note follows its text, the closest one when there are several', () => {
  const note = { startLine: 5, endLine: 5, snippet: 'b' };
  assert.deepEqual(codePlace(note, 'b\na\na\na\na\na\nb'), { startLine: 7, endLine: 7 });
  assert.deepEqual(codePlace({ startLine: 1, endLine: 2, snippet: 'b\nc' }, 'a\r\nb\r\nc'), { startLine: 2, endLine: 3 });
  assert.equal(codePlace(note, 'nothing'), null);
  const secret = 'x\n<encrypted-property name="p">c2Vj</encrypted-property>';
  assert.equal(codePlace(codeTarget({ codeKind: 'xml', startLine: 2, endLine: 2, text: secret.split('\n')[1] }), secret)?.startLine, 2);
});

describe('A note on a script or a query finds its text in the report', () => {
  const xml = (script, sql) => `<report id="1">
  <data-sets><oda-data-set name="Q" id="7"><xml-property name="queryText"><![CDATA[${sql}]]></xml-property></oda-data-set></data-sets>
  <body><grid id="8"><method name="onCreate"><![CDATA[outer();]]></method><row id="9"><cell id="10"><label id="11"><method name="onCreate">${script}</method></label><label id="12"/></cell></row></grid>
  <label id="13" extends="lib.Title"/></body></report>`;
  const report = xml('a &lt; b;\nthis.x = 1;', 'select 1\nfrom t');
  const script = { ...NOTES.script, elementId: 11 };

  test('the text of its own element, with its entities', () => {
    assert.equal(elementCode(report, 11, 'onCreate'), 'a < b;\nthis.x = 1;');
    assert.equal(elementCode(report, 8, 'onCreate'), 'outer();');
    assert.equal(elementCode(report, 7, 'queryText'), 'select 1\nfrom t');
    assert.equal(elementCode(report, 12, 'onCreate'), '', 'the script was removed');
    assert.equal(elementCode(report, 9, 'onCreate'), '', 'never that of an element inside');
    assert.equal(elementCode(report, 99, 'onCreate'), undefined);
    assert.equal(elementCode(report, 13, 'onCreate'), undefined, 'it may come from the library');
  });

  test('gone when its lines are rewritten, there while they only move', () => {
    const there = (note, code) => codePlace(note, codeOfNote(note, code)) !== null;
    assert.ok(there(script, report) && there(NOTES.sql, report));
    assert.ok(!there(script, xml('this.x = 2;', 'select 1')));
    assert.ok(!there(NOTES.sql, xml('this.x = 1;', 'select 2')));
    assert.equal(codeOfNote(NOTES.xml, report), report);
  });

  test('its lines are those of now', () => {
    const moved = atLines(script, 'x\ny\nz\nthis.x = 1;');
    assert.deepEqual([moved.startLine, moved.endLine], [4, 4]);
    assert.match(textOf(moved), /on the script onCreate, line 4\]/);
    assert.equal(atLines(script, 'other'), script);
    assert.equal(atLines(script, undefined), script);
    assert.equal(atLines(NOTES.canvas, 'x'), NOTES.canvas);
  });
});

test('after a new width, the line to bring back is the first one of the element that was in view', () => {
  const block = { startLineNumber: 10, endLineNumber: 40 };
  assert.equal(lineInView(block, [{ startLineNumber: 5, endLineNumber: 20 }]), 10);
  assert.equal(lineInView(block, [{ startLineNumber: 25, endLineNumber: 60 }]), 25);
  assert.equal(lineInView(block, [{ startLineNumber: 1, endLineNumber: 3 }, { startLineNumber: 40, endLineNumber: 50 }]), 40);
  assert.equal(lineInView(block, [{ startLineNumber: 41, endLineNumber: 60 }]), null);
});

test('the numbers on the canvas never cover each other, nor leave it', () => {
  const at = (top, left, ...n) => ({ top, left, notes: n.map((one) => ({ n: one })) });
  const [a, b, c, d] = pinPlaces([at(100, 100, 1), at(104, 102, 2), at(98, 100, 3, 14), at(0, 0, 5)]);
  assert.ok(b.left >= a.left + 20 && c.left >= b.left + 20, JSON.stringify([a, b, c]));
  assert.deepEqual(d, { top: 4, left: 4 });
  assert.deepEqual(pinPlaces([at(100, 100, 1), at(300, 100, 2)]).map((p) => p.left), [81, 81]);
});

test('notes of every surface are kept, and read back the same', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-notes98-'));
  const report = path.join(dir, 'a.rptdesign');
  try {
    const all = Object.values(NOTES).map((note, i) => ({ ...note, id: `a-${i}`, n: i + 1 }));
    saveNotes(report, all);
    assert.deepEqual(readNotes(report), all);
    assert.deepEqual(all.map(surfaceOf), ['pdf', 'html', 'canvas', 'property', 'code', 'code', 'code']);
    assert.equal(notesByElement(all)[0].notes.length, 7);
    for (const bad of [{ surface: 'other', elementId: 7 }, { surface: 'canvas' }, { surface: 'property', elementId: 7 }, { surface: 'code', codeKind: 'sql', startLine: 1, endLine: 1 }, { surface: 'code', codeKind: 'xml', startLine: 3, endLine: 1 }]) {
      assert.throws(() => saveNotes(report, [{ ...base, ...bad }]), JSON.stringify(bad));
    }
    saveNotes(report, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Cmd+click adds and takes out, Shift+click takes the rows between', () => {
  assert.deepEqual(toggled({ main: 1, ids: [1] }, 2), { main: 1, ids: [1, 2] });
  assert.deepEqual(toggled({ main: 1, ids: [1, 2] }, 1), { main: 2, ids: [2] });
  assert.deepEqual(toggled({ main: 1, ids: [1] }, 1), { main: 1, ids: [1] });
  assert.deepEqual(ranged(4, 2, [1, 2, 3, 4, 5]), { main: 4, ids: [4, 2, 3] });
  assert.deepEqual(ranged(9, 2, [1, 2, 3]), { main: 2, ids: [2] });
});

describe('Where is this used', () => {
  const XML = `<report id="1">
    <parameters><scalar-parameter name="Year" id="2"><text-property name="promptText">Year</text-property></scalar-parameter></parameters>
    <data-sets>
      <oda-data-set name="Sales" id="3">
        <list-property name="parameters"><structure><property name="paramName">Year</property></structure></list-property>
        <list-property name="columnHints"><structure><property name="columnName">AMOUNT</property></structure></list-property>
      </oda-data-set>
      <oda-data-set name="Other" id="4"/>
    </data-sets>
    <styles><style name="Total" id="5"/><style name="Unused" id="6"/></styles>
    <body>
      <table name="Main" id="10">
        <property name="dataSet">Sales</property>
        <list-property name="boundDataColumns"><structure><property name="name">Sum</property><expression name="expression">dataSetRow["AMOUNT"]</expression></structure></list-property>
        <detail id="11"><row id="12"><cell id="13">
          <data name="Amount" id="14"><property name="style">Total</property><property name="resultSetColumn">Sum</property></data>
          <text-data name="Formula" id="15"><expression name="valueExpr">row["Sum"] * params["Year"].value</expression></text-data>
        </cell></row></detail>
      </table>
      <table name="Second" id="20">
        <property name="dataSet">Other</property>
        <list-property name="boundDataColumns"><structure><property name="name">Sum</property><expression name="expression">dataSetRow["AMOUNT"]</expression></structure></list-property>
        <detail id="21"><row id="22"><cell id="23"><data id="24"><property name="resultSetColumn">Sum</property></data></cell></row></detail>
      </table>
      <label name="Scripted" id="30"><method name="onRender">if (vars["Page"] == 1) reportContext.getParameterValue("Year");</method></label>
    </body>
  </report>`;
  const uses = (kind, name, dataSet) => findUsages({ body: [] }, XML, { kind, name, ...(dataSet && { dataSet }) }).map((u) => u.elementId).sort((a, b) => a - b);

  test('a style', () => {
    assert.deepEqual(uses('style', 'Total'), [14]);
    assert.deepEqual(uses('style', 'Unused'), []);
  });
  test('a data set', () => assert.deepEqual(uses('dataSet', 'Sales'), [10]));
  test('a column, through its binding, in its own data set only', () => {
    assert.deepEqual(uses('column', 'AMOUNT', 'Sales'), [14, 15]);
    assert.deepEqual(uses('column', 'AMOUNT', 'Other'), [24]);
  });
  test('a parameter, in a formula and in a script', () => {
    const found = uses('parameter', 'Year');
    assert.ok(found.includes(15) && found.includes(30), String(found));
    assert.ok(!found.includes(2) && !found.includes(24), String(found));
    assert.deepEqual(uses('parameter', 'Yea'), []);
  });
  test('a variable', () => assert.deepEqual(uses('variable', 'Page'), [30]));
  test('each one has a name and a reason', () => {
    const [one] = findUsages({ body: [] }, XML, { kind: 'style', name: 'Total' });
    assert.deepEqual([one.elementName, one.reason], ['Amount', 'style']);
  });
});

describe('Several elements at once, in the report', () => {
  let stack;
  before(async () => {
    stack = await startTestStack({ daemonPort: 4398, bridgePort: 4399 });
  });
  after(() => stack?.stop());

  const send = async (url, json) => {
    const res = await stack.daemonFetch(url, { method: 'POST', json });
    return { status: res.status, body: await res.json() };
  };
  const report = async () => (await stack.daemonFetch('/api/report')).json();
  const open = () => send('/api/open', { path: CLASSIC_MODELS_REPORT });
  const COLOR = '#123456';
  const colored = (xml) => xml.split(COLOR).length - 1;

  test('one value on several elements is one step to undo', async () => {
    await open();
    const start = await report();
    const { status, body } = await send('/api/elements/set-property-batch', { ids: [29, 49, 54], name: 'color', value: COLOR });
    assert.equal(status, 200, JSON.stringify(body).slice(0, 300));
    assert.deepEqual([body.applied, body.skipped], [3, 0]);
    assert.equal(colored((await report()).xml), 3);
    await send('/api/undo', {});
    const back = await report();
    assert.equal(back.xml, start.xml);
    assert.equal(back.canUndo, start.canUndo);
  });

  test('each element can have its own value, and what lacks the property is skipped', async () => {
    await open();
    const { body } = await send('/api/elements/set-property-batch', { edits: [{ id: 29, name: 'text', value: 'Un' }, { id: 49, name: 'text', value: 'Deux' }, { id: 46, name: 'text', value: 'Trois' }] });
    assert.deepEqual([body.applied, body.skipped], [2, 1]);
    const { xml } = await report();
    assert.ok(xml.includes('>Un<') && xml.includes('>Deux<') && !xml.includes('>Trois<'));
  });

  test('nothing applied leaves nothing to undo, and an error leaves nothing changed', async () => {
    await open();
    const start = await report();
    const { body } = await send('/api/elements/set-property-batch', { ids: [46], name: 'text', value: 'x' });
    assert.deepEqual([body.applied, body.skipped], [0, 1]);
    assert.equal((await report()).canUndo, start.canUndo);
    for (const bad of [{ ids: [29, 999999], name: 'color', value: COLOR }, { edits: [{ id: 29, name: 'color', value: COLOR }, { id: 49, name: 'width', value: 'wide' }] }, { ids: [29, 49], name: 'name', value: 'same' }, { ids: [], name: 'color', value: COLOR }]) {
      const refused = await send('/api/elements/set-property-batch', bad);
      assert.ok(refused.status >= 400, JSON.stringify(bad));
    }
    const now = await report();
    assert.equal(now.xml, start.xml);
    assert.equal(now.canUndo, start.canUndo);
  });

  test('a parent and its child are deleted once, in one step to undo', async () => {
    await open();
    const start = await report();
    const { status, body } = await send('/api/elements/delete-batch', { ids: [49, 46, 54, 29], agreed: true });
    assert.equal(status, 200, JSON.stringify(body).slice(0, 300));
    assert.equal(body.deleted, 2);
    const gone = await report();
    for (const id of [29, 46, 49, 54]) assert.equal(new RegExp(` id="${id}"`).test(gone.xml), false, `${id} is still there`);
    await send('/api/undo', {});
    const back = await report();
    assert.equal(back.xml, start.xml);
    assert.equal(back.canUndo, start.canUndo);
  });

  test('the uses found in a real report are elements of it', async () => {
    await open();
    const snapshot = await report();
    const found = findUsages(snapshot, snapshot.xml, { kind: 'dataSet', name: 'Total Sales By Product' });
    assert.ok(found.some((u) => u.elementId === 46));
    const columns = findUsages(snapshot, snapshot.xml, { kind: 'column', name: 'PRODUCTNAME', dataSet: 'Total Sales By Product' });
    assert.ok(columns.some((u) => u.elementId === 54));
  });
});

test('the texts exist in both languages, without em dashes', () => {
  const keys = (value) => (value && typeof value === 'object' ? Object.entries(value).flatMap(([key, one]) => [key, ...keys(one).map((k) => `${key}.${k}`)]) : []);
  assert.deepEqual(keys(MULTI_ANNOT_TEXT.fr), keys(MULTI_ANNOT_TEXT.en));
  const files = ['web/src/lib/multi-annot-text.ts', 'web/src/lib/multi-select.ts', 'web/src/lib/where-used.ts', 'web/src/lib/hover.ts', 'web/src/lib/annotations.ts', 'web/src/components/ReportNotes.tsx', 'web/src/components/visual/CanvasMarks.tsx', 'web/src/components/visual/VisualBars.tsx', 'daemon/src/birtstudio/ElementBatches.java', 'scripts/tests/98-annotations-multiselect.test.mjs'];
  for (const file of files) assert.ok(!readFileSync(fileURLToPath(new URL(`../../${file}`, import.meta.url)), 'utf8').includes(String.fromCharCode(0x2014)), file);
});
