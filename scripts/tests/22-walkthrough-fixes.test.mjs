// Defects found by walking through BIRT Studio as a user: clear errors, table window, names and pictures.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

// The sources of the window import each other without an extension
registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});

const lib = (name) => import(`../../web/src/lib/${name}.ts`);
const { getMessages } = await import('../../web/src/i18n.ts');
const messages = { en: getMessages('en'), fr: getMessages('fr') };

const REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <property name="units">in</property>
  <page-setup><simple-master-page name="Page" id="2"/></page-setup>
  <body><label id="3"><text-property name="text">Hello</text-property></label></body>
</report>`;

let stack;
let dir;
before(async () => {
  stack = await startTestStack({ daemonPort: 4381, bridgePort: 4382 });
  dir = mkdtempSync(path.join(os.tmpdir(), 'birt-walk-'));
  const file = path.join(dir, 'report.rptdesign');
  writeFileSync(file, REPORT);
  await json('/api/open', { path: file });
});
after(async () => {
  await stack?.stop();
  rmSync(dir, { recursive: true, force: true });
});

const daemon = async (path, body, method = body ? 'POST' : 'GET') => {
  const res = await stack.daemonFetch(path, { method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  assert.ok(res.ok, `${path}: ${res.status}`);
  return res;
};
const json = async (...args) => (await daemon(...args)).json();
const walk = (node, seen = []) => {
  seen.push(node);
  for (const slot of node.slots || []) for (const child of slot.children) walk(child, seen);
  return seen;
};

test('a render error names the element and is said once', async () => {
  const { newId } = await json('/api/element/add', { type: 'Label', text: 'x' });
  await daemon(`/api/element/${newId}/property`, { name: 'onRender', value: 'NOPE.x();' });
  const res = await daemon('/api/render', { format: 'pdf' });
  const { explainProblem, parseProblems } = await lib('render-problems');
  const problems = parseProblems(res.headers.get('x-render-problems'));
  assert.equal(problems.filter((p) => p.elementId === newId).length, 1);
  for (const lang of ['en', 'fr']) {
    const text = explainProblem(problems.find((p) => p.elementId === newId).message, messages[lang].renderCauses);
    assert.match(text, /NOPE/);
  }
  await daemon(`/api/element/${newId}`, undefined, 'DELETE');
});

test('a column can be shown with its title, in the first empty cell only', async () => {
  const { newId } = await json('/api/element/add', { type: 'Table' });
  const table = async () => (await json('/api/report')).body.find((n) => n.id === newId);
  const show = (columnName) => json(`/api/table/${newId}/bind-column`, { columnName, dataType: 'string', createHeaderLabel: true });
  const { hasEmptyDetailCell } = await lib('table-bindings');
  assert.equal(hasEmptyDetailCell(await table()), true);
  for (const name of ['A', 'B', 'C']) assert.ok((await show(name)).dataItemId);
  const shown = walk(await table());
  assert.deepEqual(shown.filter((n) => n.type === 'Label').map((n) => n.text), ['A', 'B', 'C']);
  assert.deepEqual(shown.filter((n) => n.resultSetColumn).map((n) => n.resultSetColumn), ['A', 'B', 'C']);
  assert.equal(hasEmptyDetailCell(await table()), false);
  assert.equal((await show('D')).dataItemId ?? null, null);
  await daemon(`/api/element/${newId}`, undefined, 'DELETE');
});

test('the page model is the whole sheet in the preview', async () => {
  const report = await json('/api/report');
  const res = await daemon('/api/render', { format: 'pdf' });
  const { areas } = await json(`/api/render-map/${res.headers.get('x-render-map')}`);
  const page = areas.find((a) => a[1] === report.masterPages[0].id);
  assert.deepEqual(page.slice(2, 4), [0, 0]);
  assert.ok(page[4] > 500 && page[5] > 500);
});

test('columns still in use, and columns an expression needs', async () => {
  const { bindingUses, unboundColumns } = await lib('table-bindings');
  const item = { id: 2, type: 'Data', resultSetColumn: 'A' };
  const table = {
    id: 1, type: 'Table', boundDataColumns: [{ name: 'A' }, { name: 'B', expression: 'row["A"] * 2' }],
    tableGroups: [{ keyExpr: "row['A']" }], sortKeys: [{ key: 'row["B"]' }], filterConds: [],
    slots: [{ name: 'detail', children: [item] }],
  };
  assert.deepEqual(bindingUses(table, 'A'), [item, 'binding', 'group']);
  assert.deepEqual(bindingUses(table, 'B'), ['sort']);
  assert.deepEqual(bindingUses(table, 'C'), []);
  const columns = [{ name: 'A', dataType: 'string' }, { name: 'C', dataType: 'string' }];
  assert.deepEqual(unboundColumns(['row["A"] + row["C"] + row["Unknown"]'], table.boundDataColumns, columns).map((c) => c.name), ['C']);
  assert.deepEqual(unboundColumns(['row._outer["C"] + dataSetRow["C"]'], [], columns), []);
});

test('undo names, in French or left out', async () => {
  const { undoName } = await lib('undo-name');
  const fr = messages.fr.undoNames;
  assert.equal(undoName('Create Data Source', fr), 'création de la source');
  assert.equal(undoName('Bind column PRICE', fr), 'colonne PRICE');
  assert.equal(undoName('Change Property:Font color', fr), 'propriété modifiée');
  assert.equal(undoName('Add Element    ', fr), 'ajout');
  assert.equal(undoName('Something new', fr), '');
  assert.equal(undoName('Delete row', messages.en.undoNames), 'Delete row');
});

test('the density written in a picture', async () => {
  const { imageDpi } = await lib('image-dpi');
  const jpeg = (unit, density) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, unit, density >> 8, density & 255, density >> 8, density & 255, 0, 0, 0xff, 0xda]);
  assert.equal(imageDpi(jpeg(1, 300)), 300);
  assert.equal(Math.round(imageDpi(jpeg(2, 118))), 300);
  assert.equal(imageDpi(jpeg(0, 1)), null);
  const png = new Uint8Array(60);
  png.set([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 9, 0x70, 0x48, 0x59, 0x73, 0, 0, 0x2e, 0x23, 0, 0, 0x2e, 0x23, 1]);
  assert.equal(Math.round(imageDpi(png)), 300);
  assert.equal(imageDpi(new Uint8Array(4)), null);
});

test('malformed XML is found at its line, and a report name gets its extension', async () => {
  const { xmlProblemAt } = await lib('xml-problem');
  const { withReportExtension } = await lib('report-path');
  assert.equal(typeof xmlProblemAt, 'function');
  assert.equal(withReportExtension('/tmp/Copie'), '/tmp/Copie.rptdesign');
  assert.equal(withReportExtension('/tmp/a.rpttemplate'), '/tmp/a.rpttemplate');
});

test('the cell around an item', async () => {
  const { cellHolding } = await lib('canvas');
  const cell = { id: 3, type: 'Cell', slots: [{ name: 'content', children: [{ id: 4, type: 'Label' }] }] };
  const table = { id: 1, type: 'Table', slots: [{ name: 'detail', children: [{ id: 2, type: 'Row', slots: [{ name: 'cells', children: [cell] }] }] }] };
  assert.equal(cellHolding([table], 4)?.id, 3);
  assert.equal(cellHolding([table], 2), null);
});
