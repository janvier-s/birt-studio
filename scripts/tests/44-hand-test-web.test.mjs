// Page findings of the hand test of 2026-12-25 (docs/reviews/2026-12-25-testing.md), by their number there.
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { commandCell, lengthToPx, pxToLength } from '../../web/src/lib/canvas.ts';
import { treeIndent } from '../../web/src/lib/report-tree.ts';
import { filterValue, otherDirection, propertyGroup, sizeExamples } from '../../web/src/lib/workbench-edit.ts';

describe('Rules of the page', () => {
  test('8: a text typed in a filter gets its quotes, the rest stays', () => {
    for (const [typed, stored] of [
      ['Ferrari', '"Ferrari"'], [' Classic Cars ', '"Classic Cars"'], ["O'Brien", '"O\'Brien"'], ['Smith (Paris)', '"Smith (Paris)"'],
      ['12" rim', '"12\\" rim"'], ['Total', '"Total"'], ['row', '"row"'], ['2026-12-25', '"2026-12-25"'], ['S10_1678', '"S10_1678"'],
      ['007', '"007"'], ['E10', '"E10"'], ['+', '"+"'], ['12,5', '"12,5"'], ['%rrari', '"%rrari"'],
    ]) assert.equal(filterValue(typed), stored, typed);
    for (const kept of [
      '', '100', '-3.5', '.5', '1e3', '100 * 5', 'true', 'null', '"USA"', "'USA'", 'row["MAKE"]', 'params["p"].value', 'row.MAKE',
      '"a" + row["b"]', 'new Date()', 'BirtDateTime.today()', 'Total.sum(row["x"])', '["a", "b"]', '/^Fer/i', 'reportContext.getLocale()',
    ]) assert.equal(filterValue(kept), kept, kept);
    assert.equal(filterValue('Ferrari, Ford, 12', 'in'), '["Ferrari", "Ford", 12]');
    assert.equal(filterValue('Ferrari', 'in'), '"Ferrari"');
  });

  const item = (id, type, children = []) => ({ id, type, slots: children.length ? [{ name: 'content', children }] : [] });
  const tree = [item(1, 'Table', [item(2, 'Row', [item(3, 'Cell', [item(4, 'Data'), item(5, 'Grid', [item(6, 'Row', [item(7, 'Cell', [item(8, 'Text')])])])])])]), item(9, 'Label')];
  test('12: an item in a cell has the commands of that cell', () => {
    const cellOf = (id, type) => commandCell(tree, { id, type })?.id ?? null;
    assert.equal(cellOf(4, 'Data'), 3);
    assert.equal(cellOf(8, 'Text'), 7, 'the closest cell');
    assert.equal(cellOf(3, 'Cell'), 3);
    for (const [id, type] of [[5, 'Grid'], [6, 'Row'], [1, 'Table'], [9, 'Label']]) assert.equal(cellOf(id, type), null, type);
  });

  test('13: a click on the direction of a sort changes it', () => {
    assert.deepEqual([null, undefined, 'asc', 'ASC', 'desc'].map(otherDirection), ['desc', 'desc', 'desc', 'desc', 'asc']);
  });

  test('15: a refused size shows sizes that the property takes', () => {
    assert.equal(sizeExamples(['in', 'cm', 'mm', 'pt', '%']), '2in, 5cm, 50mm');
    assert.equal(sizeExamples(['pt', '%']), '12pt, 50%');
    assert.equal(sizeExamples(), '2in, 5cm, 50mm');
  });

  test('17: the content of a Text is in the tab of the text', () => {
    assert.equal(propertyGroup({ name: 'content', group: 'General' }), 'Font & Text');
    assert.equal(propertyGroup({ name: 'contentType', group: 'General' }), 'General');
  });

  test('18: deep rows of the tree leave room for the name', () => {
    const pixels = (depth) => Number(treeIndent(depth).match(/min\((\d+)px, 34%\)/)[1]);
    assert.deepEqual([0, 1, 4].map(pixels), [6, 22, 70], 'the first levels keep their steps');
    for (let depth = 0; depth < 20; depth++) assert.ok(pixels(depth + 1) > pixels(depth));
    assert.ok(pixels(12) <= 120, `${pixels(12)}`);
  });

  test('20: a dragged border is written in the unit of the report', () => {
    assert.equal(pxToLength(48, 'in'), '0.5in');
    assert.equal(pxToLength(96, 'cm'), '2.54cm');
    assert.equal(pxToLength(96, 'mm'), '25.4mm');
    assert.equal(pxToLength(30, 'px'), '30px');
    assert.equal(pxToLength(96, null), '1in');
    for (const unit of ['in', 'cm', 'mm', 'pt', 'pc']) assert.ok(Math.abs(lengthToPx(pxToLength(123, unit)) - 123) < 1, unit);
  });
});

describe('The same rules in BIRT', () => {
  let stack;
  let dir;
  const post = async (route, json) => {
    const res = await stack.bridgeFetch(route, { method: 'POST', json });
    const text = await res.text();
    return { status: res.status, text, problems: res.headers.get('x-render-problems'), data: res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null };
  };
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-hand-web-')));
    stack = await startTestStack({ daemonPort: 4286, bridgePort: 4287 });
    const file = path.join(dir, 'r.rptdesign');
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><script-data-source name="S" id="10"/></data-sources>
  <data-sets><script-data-set name="D" id="11">
    <list-property name="resultSetHints"><structure><property name="position">1</property><property name="name">make</property><property name="dataType">string</property></structure></list-property>
    <property name="dataSource">S</property>
    <method name="open"><![CDATA[makes = ["Ferrari", "Ford", "Lancia"]; n = 0;]]></method>
    <method name="fetch"><![CDATA[if (n >= makes.length) return false; row["make"] = makes[n++]; return true;]]></method>
  </script-data-set></data-sets>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><table id="50"><property name="dataSet">D</property>
    <list-property name="boundDataColumns"><structure><property name="name">make</property><expression name="expression">dataSetRow["make"]</expression><property name="dataType">string</property></structure></list-property>
    <detail><row id="53"><cell id="54"><data id="55"><property name="resultSetColumn">make</property></data></cell></row></detail></table></body></report>`);
    assert.equal((await post('/api/open', { path: file })).status, 200);
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('8: the filters give the rows that were asked', async () => {
    for (const [operator, typed, makes] of [
      ['eq', 'Ferrari', ['Ferrari']], ['ne', 'Ferrari', ['Ford', 'Lancia']], ['like', 'F%', ['Ferrari', 'Ford']], ['in', 'Ferrari, Lancia', ['Ferrari', 'Lancia']],
    ]) {
      const added = await post('/api/element/50/structure', { name: 'filter', action: 'add', item: { expr: 'row["make"]', operator, value1: filterValue(typed, operator) } });
      assert.equal(added.status, 200, added.text.slice(0, 200));
      const shown = await post('/api/render', { format: 'HTML' });
      assert.equal(shown.problems, null, `${operator}: ${decodeURIComponent(shown.problems ?? '')}`);
      assert.deepEqual(['Ferrari', 'Ford', 'Lancia'].filter((make) => shown.text.includes(make)), makes, operator);
      await post('/api/element/50/structure', { name: 'filter', action: 'remove', index: 0 });
    }
  });

  test('13: the direction of a sort is changed in place', async () => {
    await post('/api/element/50/structure', { name: 'sort', action: 'add', item: { key: 'row["make"]', direction: 'asc' } });
    const changed = await post('/api/element/50/structure', { name: 'sort', action: 'update', index: 0, item: { direction: otherDirection('asc') } });
    assert.equal(changed.status, 200, changed.text.slice(0, 200));
    const shown = (await post('/api/render', { format: 'HTML' })).text;
    assert.ok(shown.indexOf('Lancia') < shown.indexOf('Ferrari'));
  });

  test('15 and 20: BIRT takes the examples and the size of a dragged border, and refuses the bad size', async () => {
    const examples = sizeExamples().split(', ');
    for (const value of [...examples, pxToLength(61, 'in'), pxToLength(61, 'cm')]) {
      assert.equal((await post('/api/element/53/property', { name: 'height', value })).status, 200, value);
    }
    const bad = await post('/api/element/53/property', { name: 'height', value: '5 pouces' });
    assert.equal(bad.status, 400);
  });
});

test('27-12: a text made by a formula is named by its words, and a row by the chart inside it', async () => {
  const { firstKind, elementName } = await import('../../web/src/lib/element-name.ts');
  const { shownText } = await import('../../web/src/lib/canvas.ts');
  const names = { canvasTypes: { TextData: 'Texte dynamique', Chart: 'Graphique' } };
  const text = (value) => ({ type: 'TextData', id: 3, text: value });
  assert.equal(shownText(text('"<b>" + row["CITY"] + "</b>"')), '[CITY]');
  assert.equal(elementName(names, text('"Ville : <i>" + row["CITY"] + "</i>"')), 'Texte dynamique · Ville : [CITY]');
  assert.equal(shownText(text('row["A"] > 1 ? "<b>x</b>" : "y"')), 'row["A"] > 1 ? "<b>x</b>" : "y"');
  assert.equal(shownText({ type: 'Text', text: '<b>Bon</b>jour' }), 'Bonjour');
  const row = (...children) => ({ type: 'Row', id: 1, slots: [{ name: 'cells', children: [{ type: 'Cell', id: 2, slots: [{ name: 'content', children }] }] }] });
  assert.equal(firstKind(names, row({ type: 'Chart', id: 4 })), 'Graphique');
  assert.equal(firstKind(names, row({ type: 'ExtendedItem', extensionName: 'Chart', id: 4 })), 'Graphique');
  assert.equal(firstKind(names, row()), '');
});
