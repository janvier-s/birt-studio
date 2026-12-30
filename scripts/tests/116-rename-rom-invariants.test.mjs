// What a rename must keep: the same render, one undo step, redo, and the saved file. A refused one changes nothing.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

let stack, dir, seq = 0;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'birt-rename-rom-'));
  stack = await startTestStack({ daemonPort: 4810, bridgePort: 4811 });
});
after(async () => {
  await stack?.stop();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

// ---- Requests ---------------------------------------------------------------

async function send(route, json = {}) {
  const res = await stack.daemonFetch('/api/' + route, { method: 'POST', json });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

async function post(route, json) {
  const { status, data } = await send(route, json);
  assert.equal(status, 200, `${route}: ${status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

const report = async () => (await stack.daemonFetch('/api/report')).json();

async function rendered(parameters) {
  const res = await stack.daemonFetch('/api/render', { method: 'POST', json: { format: 'HTML', params: parameters ?? {} } });
  const html = await res.text();
  assert.ok(res.ok, `render ${res.status} ${html.slice(0, 300)}`);
  return html.split(/<body\b[^>]*>/i).at(-1).replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function open(xml) {
  const path = join(dir, `${++seq}.rptdesign`);
  writeFileSync(path, xml);
  return { path, opened: await post('open', { path }) };
}

/** The change keeps the render, also after redo and in the saved file, and one undo gives the first text back. */
async function follows(xml, route, body, expected, { before: given, after: givenAfter } = {}) {
  const { path, opened } = await open(xml);
  assert.equal(await rendered(given), expected, 'baseline');
  await post(route, body);
  const renamed = (await report()).xml;
  assert.notEqual(renamed, opened.xml, 'something was renamed');
  assert.equal(await rendered(givenAfter), expected, 'renamed');
  const undone = await post('undo');
  assert.equal(undone.xml, opened.xml, 'one undo gives the first text back');
  assert.equal(undone.canUndo, false, 'it was one step');
  assert.equal((await post('redo')).xml, renamed, 'redo gives the renamed text back');
  await post('save');
  const again = await post('open', { path });
  assert.equal(again.xml, renamed, 'the file has the renamed text');
  assert.equal(await rendered(givenAfter), expected, 'saved and opened again');
  return renamed;
}

async function refused(xml, route, body, status, code) {
  const { opened } = await open(xml);
  const res = await send(route, body);
  assert.equal(res.status, status, JSON.stringify(res.data).slice(0, 300));
  if (code) assert.equal(res.data.code, code);
  const now = await report();
  assert.equal(now.xml, opened.xml, 'the report is as it was');
  assert.equal(now.canUndo, false, 'there is nothing to undo');
}

// ---- Reports ----------------------------------------------------------------

const js = (name, code) => `<expression name="${name}" type="javascript"><![CDATA[${code}]]></expression>`;
const prop = (name, value) => `<property name="${name}">${value}</property>`;
const wrap = (inner) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="DS" id="4">
    <property name="odaDriverClass">org.apache.derby.iapi.jdbc.AutoloadedDriver</property><property name="odaURL">jdbc:derby:memory:birt-116;create=true</property>
  </oda-data-source></data-sources>${inner}</report>`;
const query = (name, id, sql, extra = '') => `<oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="${name}" id="${id}">
  ${extra}<property name="dataSource">DS</property><xml-property name="queryText"><![CDATA[${sql}]]></xml-property></oda-data-set>`;
const page = '<page-setup><simple-master-page name="Simple" id="2"/></page-setup>';
const sets = (...all) => `<data-sets>${all.join('')}</data-sets>`;
const binding = (name, code, extra = '') => `<structure>${prop('name', name)}${extra}${js('expression', code)}</structure>`;
const bindings = (...all) => `<list-property name="boundDataColumns">${all.join('')}</list-property>`;
const data = (id, column) => `<data id="${id}">${prop('resultSetColumn', column)}</data>`;
const text = (id, code) => `<text-data id="${id}">${js('valueExpr', code)}</text-data>`;
/** A table of one repeated row. Its inner IDs start at `id` + 1. */
const table = (id, head, items, extra = '') => `<table name="T${id}" id="${id}">${head}<column id="${id + 1}"/>${extra}
  <detail><row id="${id + 2}"><cell id="${id + 3}">${items}</cell></row></detail></table>`;
const chart = (id, code, head) => `<extended-item extensionName="Chart" id="${id}"><xml-property name="xmlRepresentation"><![CDATA[<model:ChartWithoutAxes xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:model="http://www.birt.eclipse.org/ChartModel" xmlns:layout="http://www.birt.eclipse.org/ChartModelLayout" xmlns:type="http://www.birt.eclipse.org/ChartModelType"><Version>2.6.1</Version><Type>Pie Chart</Type><Block><Children xsi:type="layout:TitleBlock"><Label><Caption><Value>Title</Value><Font/></Caption></Label></Children><Children xsi:type="layout:Plot"/><Children xsi:type="layout:Legend"/></Block><SeriesDefinitions><Series xsi:type="type:PieSeries"><DataDefinition><Definition>${code.replaceAll('"', '&quot;')}</Definition></DataDefinition></Series></SeriesDefinitions></model:ChartWithoutAxes>]]></xml-property>${head}</extended-item>`;

const ONE = query('Q', 5, "SELECT 'Alpha' AS NAME FROM SYSIBM.SYSDUMMY1");
const onQ = prop('dataSet', 'Q');

// ---- 1. Bindings of another item --------------------------------------------

describe('bindings shared by dataBindingRef', () => {
  const shared = wrap(`${sets(ONE)}${page}<body>
    ${table(10, onQ + bindings(binding('Old', 'dataSetRow["NAME"]')), data(14, 'Old'))}
    ${table(50, prop('dataBindingRef', 'T10'), data(54, 'Old') + text(55, 'row["Old"] + row.Old')
      + `<label id="56"><method name="onCreate"><![CDATA[this.text = this.getRowData().getColumnValue("Old") + this.getRowData().getExpressionValue("row[Old]");]]></method><text-property name="text">x</text-property></label>`)}
  </body>`);
  const seen = 'Alpha Alpha AlphaAlpha AlphaAlpha';

  for (const [from, id] of [['the owner', 10], ['the item that uses it', 50]]) {
    test(`renamed on ${from}, both follow`, async () => {
      await open(shared);
      const preview = await post(`element/${id}/rename-binding`, { name: 'Old', newName: 'Next', preview: true });
      assert.equal(preview.count, 6);
      assert.deepEqual([...preview.ids].sort(), [14, 54, 55, 56]);
      const xml = await follows(shared, `element/${id}/rename-binding`, { name: 'Old', newName: 'Next' }, seen);
      assert.ok(!xml.includes('Old'));
      assert.equal(xml.match(/boundDataColumns/g).length, 1, 'no copy of the bindings on the other item');
    });
  }

  test('changed in the list of the item that uses it, name and formula go to the owner', async () => {
    const xml = await follows(shared, 'element/50/structure',
      { name: 'boundDataColumns', action: 'update', index: 0, item: { name: 'Next', expression: 'dataSetRow.NAME' } }, seen);
    assert.ok(xml.includes('dataSetRow.NAME'));
    assert.equal(xml.match(/boundDataColumns/g).length, 1);
  });

  test('a binding is not offered to its own formula, also from the item that uses it', async () => {
    await open(shared);
    const offered = async (id, index) => {
      const res = await stack.daemonFetch(`/api/element/${id}/expression-context?property=boundDataColumns&index=${index}&member=expression`);
      assert.equal(res.status, 200);
      return (await res.json()).columns.map((c) => c.insert);
    };
    for (const id of [10, 50]) {
      assert.ok(!(await offered(id, 0)).includes('row["Old"]'), `#${id}: the one being changed`);
      assert.ok((await offered(id, -1)).includes('row["Old"]'), `#${id}: a new one`);
    }
  });

  test('bindings left on the item that uses those of another do not hide them', () => follows(wrap(`${sets(ONE)}${page}<body>
    ${table(10, onQ + bindings(binding('Old', 'dataSetRow["NAME"]')), data(14, 'Old'))}
    ${table(50, prop('dataBindingRef', 'T10') + bindings(binding('Old', '"Left"')), text(54, 'row["Old"]'))}</body>`),
    'element/10/rename-binding', { name: 'Old', newName: 'Next' }, 'Alpha Alpha'));

  test('a chart that uses them stops the rename', () => refused(wrap(`${sets(ONE)}${page}<body>
    ${table(10, onQ + bindings(binding('Old', 'dataSetRow["NAME"]')), data(14, 'Old'))}
    ${chart(50, 'row["Old"]', prop('dataBindingRef', 'T10'))}</body>`), 'element/10/rename-binding', { name: 'Old', newName: 'Next' }, 409, 'RENAME_LEFT'));
});

// ---- 2. Parts of a cube -------------------------------------------------------

const cube = (id, name, dim, measure) => `<tabular-cube name="${name}" id="${id}"><property name="dimensions">
    <tabular-dimension name="${dim}" id="${id + 1}">${prop('defaultHierarchy', 'H' + id)}<property name="hierarchies"><tabular-hierarchy name="H${id}" id="${id + 2}"><property name="levels">
      <tabular-level name="Lvl" id="${id + 3}">${prop('dataType', 'string')}${prop('levelType', 'dynamic')}${prop('columnName', 'CAT')}
        <list-property name="attributes"><structure>${prop('name', 'TAG')}${prop('dataType', 'string')}</structure></list-property></tabular-level>
    </property></tabular-hierarchy></property></tabular-dimension></property>
  <property name="measureGroups"><tabular-measure-group name="MG${id}" id="${id + 4}"><property name="measures">
    <tabular-measure name="${measure}" id="${id + 5}">${prop('function', 'sum')}${js('measureExpression', 'dataSetRow["AMT"]')}${prop('dataType', 'integer')}</tabular-measure>
  </property></tabular-measure-group></property>${onQ}</tabular-cube>`;
const crosstab = (id, name, dim, measure) => `<extended-item extensionName="Crosstab" id="${id}">${prop('cube', name)}
  ${bindings(
    binding('CAT_B', `dimension["${dim}"]["Lvl"]`, prop('dataType', 'string')),
    binding('AMT_B', `measure["${measure}"]`, `${prop('dataType', 'integer')}<simple-property-list name="aggregateOn"><value>${dim}/Lvl</value></simple-property-list>`))}
  <property name="rows"><extended-item extensionName="CrosstabView" id="${id + 1}"><property name="views">
    <extended-item extensionName="DimensionView" id="${id + 2}">${prop('dimension', dim)}<property name="levels">
      <extended-item extensionName="LevelView" name="LV${id}" id="${id + 3}">${prop('level', dim + '/Lvl')}
        <property name="filter"><filter-condition-element id="${id + 20}">${prop('operator', 'ne')}${js('expr', `dimension["${dim}"]["Lvl"]`)}<simple-property-list name="value1"><value type="javascript">"Zed"</value></simple-property-list></filter-condition-element></property>
        <property name="member">
        <extended-item extensionName="CrosstabCell" id="${id + 4}"><property name="content">${data(id + 5, 'CAT_B')}
          <text id="${id + 6}">${prop('contentType', 'html')}<text-property name="content"><![CDATA[<i>measure.Amt</i> <value-of>dimension["${dim}"]["Lvl"]["TAG"]</value-of>]]></text-property></text>
        </property></extended-item></property></extended-item></property></extended-item></property></extended-item></property>
  <property name="measures"><extended-item extensionName="MeasureView" id="${id + 7}">${prop('measure', measure)}<property name="detail">
    <extended-item extensionName="CrosstabCell" id="${id + 8}"><property name="content">${data(id + 9, 'AMT_B')}</property></extended-item></property></extended-item></property>
</extended-item>`;
const SALES = query('Q', 5, "SELECT CAT, AMT FROM (VALUES ('Book',10),('Book',20),('Pen',5)) AS T(CAT,AMT)",
  `<list-property name="computedColumns"><structure>${prop('name', 'TAG')}${js('expression', '"T_" + row["CAT"]')}${prop('dataType', 'string')}</structure></list-property>`);
const cubeReport = (body) => wrap(`${sets(SALES)}<cubes>${cube(80, 'C1', 'Dim', 'Amt')}${cube(180, 'C2', 'Other', 'Amt2')}</cubes>${page}<body>${body}</body>`);

describe('parts of a cube', () => {
  const both = cubeReport(crosstab(90, 'C1', 'Dim', 'Amt') + crosstab(190, 'C2', 'Other', 'Amt2'));
  const one = 'Book measure.Amt T_Book 30 Pen measure.Amt T_Pen 5';

  for (const [what, id, gone, kept, count] of [
    ['dimension', 81, ['dimension["Dim"]', 'Dim/Lvl'], ['dimension["Other"]["Lvl"]', 'Other/Lvl'], 7],
    ['level', 83, ['dimension["Dim"]["Lvl"]', 'Dim/Lvl'], ['dimension["Other"]["Lvl"]', 'Other/Lvl'], 6],
    ['measure', 85, ['measure["Amt"]'], ['measure["Amt2"]', '<i>measure.Amt</i>'], 2],
  ]) {
    test(`a ${what} is followed in its crosstab, and not in that of another cube`, async () => {
      await open(both);
      const preview = await post(`element/${id}/rename`, { name: 'Next', preview: true });
      assert.equal(preview.count, count);
      assert.ok(preview.ids.includes(90) && !preview.ids.some((i) => i >= 190 && i < 200), JSON.stringify(preview.ids));
      const xml = await follows(both, `element/${id}/rename`, { name: 'Next' }, `${one} ${one}`);
      for (const text of gone) assert.ok(!xml.includes(text), text);
      for (const text of kept) assert.ok(xml.includes(text), text);
    });
  }

  for (const [id, code] of [[81, 'dimension["Dim"]["Lvl"]'], [83, 'dimension["Dim"]["Lvl"]'], [85, 'measure["Amt"]']]) {
    test(`a chart that reads ${code} stops the rename of #${id}`, () =>
      refused(cubeReport(chart(90, code, prop('cube', 'C1'))), `element/${id}/rename`, { name: 'Next' }, 409, 'RENAME_LEFT'));
  }

  test('a name already used changes nothing', async () => {
    const { opened } = await open(both);
    const res = await send('element/81/rename', { name: 'Other' });
    assert.ok(res.status >= 400, String(res.status));
    const now = await report();
    assert.deepEqual([now.xml, now.canUndo], [opened.xml, false]);
  });

  // 7. The attribute of a level is a column of the data set
  test('a computed column read as an attribute is followed in a text and in a script', async () => {
    const script = both.replace(data(95, 'CAT_B'), `<data id="95"><method name="onCreate"><![CDATA[/* dimension["Dim"]["Lvl"]["TAG"] */ if (false) dimension["Dim"]["Lvl"]["TAG"];]]></method>${prop('resultSetColumn', 'CAT_B')}</data>`);
    const xml = await follows(script, 'data/dataset/5/computed-column', { op: 'update', index: 0, name: 'TAG2' }, `${one} ${one}`);
    assert.ok(xml.includes('/* dimension["Dim"]["Lvl"]["TAG"] */ if (false) dimension["Dim"]["Lvl"]["TAG2"];'), 'the code follows, the comment stays');
    assert.equal(xml.match(/"TAG"/g).length, 1);
  });
});

// ---- 3. Parameters of joined data sets ------------------------------------------

describe('parameters of joined data sets', () => {
  const asked = (name, id, column) => query(name, id, `SELECT ID, ${column} FROM (VALUES (1, 'One'), (2, 'Two')) AS T(ID, ${column}) WHERE ID = ?`,
    `<list-property name="parameters"><structure>${prop('name', 'p1')}${prop('dataType', 'integer')}${prop('position', 1)}${prop('isInput', true)}${js('defaultValue', '999')}</structure></list-property>`);
  const joint = (name, id, left, right, on = ['ID', 'ID']) => `<joint-data-set name="${name}" id="${id}"><list-property name="joinConditions"><structure>
    ${prop('joinType', 'inner')}${prop('joinOperator', 'eq')}${prop('leftDataSet', left)}${prop('rightDataSet', right)}
    ${js('leftExpression', `dataSetRow["${on[0]}"]`)}${js('rightExpression', `dataSetRow["${on[1]}"]`)}</structure></list-property>
    <simple-property-list name="dataSets"><value>${left}</value>${left === right ? '' : `<value>${right}</value>`}</simple-property-list></joint-data-set>`;
  const given = (...names) => `<list-property name="paramBindings">${names.map((n) =>
    `<structure>${prop('paramName', n)}<simple-property-list name="expression"><value type="javascript">1</value></simple-property-list></structure>`).join('')}</list-property>`;
  const P = query('P', 6, "SELECT ID, TAG FROM (VALUES (1, 'Uno'), (2, 'Dos')) AS T(ID, TAG)");
  const shown = (set, names, ...columns) => `${page}<body>${table(10, prop('dataSet', set) + given(...names)
    + bindings(...columns.map((c, i) => binding('B' + i, `dataSetRow["${c}"]`))), columns.map((_, i) => data(20 + i, 'B' + i)).join(''))}</body>`;

  test('a plain join', async () => {
    const xml = wrap(sets(asked('Q', 5, 'NAME'), P, joint('J', 7, 'Q', 'P')) + shown('J', ['Q::p1'], 'Q::NAME', 'P::TAG'));
    await open(xml);
    const preview = await post('element/5/rename', { name: 'QNew', preview: true });
    assert.ok(preview.ids.includes(10));
    // The join, its condition, the parameter and the column
    assert.equal(preview.count, 4);
    assert.ok((await follows(xml, 'element/5/rename', { name: 'QNew' }, 'One Uno')).includes('QNew::p1'));
  });

  test('joined with itself', async () => {
    const xml = await follows(wrap(sets(asked('Q', 5, 'NAME'), joint('J', 7, 'Q', 'Q')) + shown('J', ['Q1::p1', 'Q2::p1'], 'Q1::NAME', 'Q2::NAME')),
      'element/5/rename', { name: 'QNew' }, 'One One');
    assert.ok(xml.includes('QNew1::p1') && xml.includes('QNew2::p1'));
  });

  test('a join of a join', async () => {
    const nested = wrap(sets(asked('Q', 5, 'NAME'), P, joint('J', 7, 'Q', 'P'), query('R', 8, 'SELECT 1 AS ID FROM SYSIBM.SYSDUMMY1'),
      joint('K', 9, 'J', 'R', ['Q::ID', 'ID'])) + shown('K', ['J::Q::p1'], 'J::Q::NAME'));
    const { opened } = await open(nested);
    await post('element/5/rename', { name: 'QNew' });
    const { xml } = await report();
    assert.ok(xml.includes('J::QNew::p1') && !xml.includes('J::Q::p1'));
    assert.equal((await post('undo')).xml, opened.xml);
  });
});

// ---- 4. Names that code escapes ---------------------------------------------------

describe('binding names with a quote or a backslash', () => {
  for (const [name, code] of [['a"b', 'row["a\\"b"]'], ["a'b", "row['a\\'b']"], ['a\\b', 'row["a\\\\b"]']]) {
    test(code, async () => {
      const xml = wrap(`${sets(ONE)}${page}<body>${table(10, onQ + bindings(binding(name.replaceAll('"', '&quot;'), 'dataSetRow["NAME"]')),
        text(14, code) + `<label id="15"><method name="onCreate"><![CDATA[this.text = this.getRowData().getColumnValue(${code.slice(4, -1)});]]></method><text-property name="text">x</text-property></label>`
        + `<text id="16">${prop('contentType', 'html')}<text-property name="content"><![CDATA[<value-of>${code}</value-of>]]></text-property></text>`)}</body>`);
      await open(xml);
      assert.equal((await post('element/10/rename-binding', { name, newName: 'Clean', preview: true })).count, 3);
      await follows(xml, 'element/10/rename-binding', { name, newName: 'Clean' }, 'Alpha Alpha Alpha');
    });
  }
});

// ---- 5 and 8. Groups ----------------------------------------------------------------

const grouped = (group, total) => wrap(`${sets(query('Q', 5, "SELECT G, AMT FROM (VALUES ('A',10),('A',20),('B',30)) AS T(G,AMT)"))}${page}<body>
  ${table(10, onQ + bindings(binding('G', 'dataSetRow["G"]'), binding('AMT', 'dataSetRow["AMT"]', prop('dataType', 'integer')), total), data(14, 'AMT'),
    `<group id="20">${prop('groupName', group)}${js('keyExpr', 'row["G"]')}<footer><row id="21"><cell id="22">${data(23, 'S')}</cell></row></footer></group>`)}</body>`);
const SUM_ON = `<structure>${prop('name', 'S')}${prop('aggregateFunction', 'SUM')}${prop('aggregateOn', 'Old')}
  <list-property name="arguments"><structure>${prop('name', 'Expression')}${js('value', 'dataSetRow["AMT"]')}</structure></list-property></structure>`;

describe('groups', () => {
  for (const [route, body] of [
    ['table/10/group', { action: 'update', groupId: 20, name: '  Next  ' }],
    ['element/20/property', { name: 'groupName', value: '  Next  ' }],
    ['element/20/properties', { changes: [{ name: 'groupName', value: '  Next  ' }] }],
    ['element/20/rename', { name: '  Next  ' }],
  ]) {
    test(`${route} leaves no spaces around the name`, async () => {
      const xml = await follows(grouped('Old', SUM_ON), route, body, '10 20 30 30 30');
      assert.ok(!xml.includes('Next ') && !xml.includes(' Next'));
    });
  }

  for (const [route, body] of [
    ['element/20/property', { name: 'groupName', value: '   ' }],
    ['element/20/properties', { changes: [{ name: 'groupName', value: ' \t ' }] }],
    ['element/20/properties', { changes: [{ name: 'groupName', value: 'Ghost', clear: true }] }],
  ]) {
    test(`${route} ${JSON.stringify(body)} is refused while a total uses the group`, () => refused(grouped('Old', SUM_ON), route, body, 409, 'GROUP_USED'));
  }

  // The last argument is a group only when all the others are there
  for (const [name, code, expected] of [
    ['true', 'Total.sum(row["AMT"], "true")', false],
    ['true', 'Total.count("true")', false],
    ['true', 'Total.weightedAve(row["AMT"], 1, "true")', false],
    ['Old', 'Total.sum(row["AMT"], null, "Old")', true],
    ['Old', 'Total.count(null, "Old")', true],
    ['Old', 'Total.weightedAve(row["AMT"], 1, null, "Old")', true],
  ]) {
    test(`${code}: ${expected ? 'the group follows' : 'the filter stays'}`, async () => {
      const xmlBefore = grouped(name, binding('S', code));
      await open(xmlBefore);
      const xml = await follows(xmlBefore, 'element/20/rename', { name: 'Next' }, await rendered());
      assert.ok(xml.includes(expected ? code.replace('"Old"', '"Next"') : code));
    });
  }
});

// ---- 6 and 11. Lists of columns ---------------------------------------------------------

describe('columns changed in their list', () => {
  const columns = wrap(`${sets(query('Q', 5, 'SELECT AMT FROM (VALUES (10)) AS T(AMT)', `
    <list-property name="resultSetHints"><structure>${prop('position', 1)}${prop('name', 'AMT')}${prop('dataType', 'integer')}</structure></list-property>
    <list-property name="computedColumns"><structure>${prop('name', 'C1')}${js('expression', 'row["AMT"] * 2')}${prop('dataType', 'integer')}</structure>
      <structure>${prop('name', 'C2')}${js('expression', '7')}${prop('dataType', 'integer')}</structure></list-property>`))}${page}<body>
    ${table(10, onQ + bindings(binding('B1', 'dataSetRow["C1"]')), data(14, 'B1'))}</body>`);
  const computed = (name) => ['element/5/structure', { name: 'computedColumns', action: 'update', index: 0, item: { name } }];

  for (const taken of ['AMT', 'C2']) test(`a computed column cannot take the name ${taken}`, () => refused(columns, ...computed(taken), 409, 'NAME_TAKEN'));
  test('a free name is followed', () => follows(columns, ...computed('Next'), '20'));
  test('its own name is no conflict', async () => {
    await open(columns);
    await post(...computed('C1'));
  });
  test('a binding does not lose its name to null', () => refused(columns, 'element/10/structure',
    { name: 'boundDataColumns', action: 'update', index: 0, item: { name: null, expression: 'dataSetRow["AMT"]' } }, 400));
});

// ---- 9. Parameters -----------------------------------------------------------------------

describe('what still reads a parameter', () => {
  const parameter = `<parameters><scalar-parameter name="Old" id="50">${prop('dataType', 'string')}${prop('controlType', 'text-box')}</scalar-parameter></parameters>`;
  const label = '<label id="6"><text-property name="text">Use params.Old here</text-property></label>';

  test('a label only talks about it', async () => {
    const xml = await follows(wrap(`${parameter}${page}<body>${label}${text(7, 'params["Old"].value')}</body>`),
      'element/50/rename', { name: 'Next', agreed: true }, 'Use params.Old here V', { before: { Old: 'V' }, after: { Next: 'V' } });
    assert.ok(xml.includes('Use params.Old here'));
  });

  const lists = (more = '') => wrap(`<simple-property-list name="includeResource"><value>params.Old</value></simple-property-list>
    <parameters><scalar-parameter name="Old" id="50">${prop('dataType', 'string')}${prop('controlType', 'text-box')}</scalar-parameter>
    <scalar-parameter name="Plain" id="51">${prop('dataType', 'string')}<simple-property-list name="defaultValue"><value>params.Old</value></simple-property-list></scalar-parameter>
    <scalar-parameter name="Constant" id="52">${prop('dataType', 'string')}<simple-property-list name="defaultValue"><value type="constant">params.Old</value></simple-property-list></scalar-parameter></parameters>
    ${sets(ONE)}${page}<body>${more}</body>`);

  test('plain texts in a list are no code, but a default value without a type is', async () => {
    // BIRT computes the default value of Plain, and shows that of Constant as it is
    const xml = await follows(lists(text(7, 'params["Old"].value + "|" + params["Plain"].value + "|" + params["Constant"].value')),
      'element/50/rename', { name: 'Next', agreed: true }, 'V|V|params.Old', { before: { Old: 'V' }, after: { Next: 'V' } });
    assert.match(xml, /name="includeResource">\s*<value>params\.Old<\/value>/);
    assert.match(xml, /<value type="constant">params\.Old<\/value>/);
    assert.match(xml, /name="defaultValue">\s*<value>params\["Next"\]<\/value>/);
  });

  for (const type of ['', ' type="javascript"']) {
    test(`a formula in a list${type} follows`, async () => {
      const filter = `<list-property name="filter"><structure>${prop('operator', 'eq')}${js('expr', 'row["B"]')}
        <simple-property-list name="value1"><value${type}>params["Old"].value</value></simple-property-list></structure></list-property>`;
      const xml = await follows(lists(table(10, onQ + bindings(binding('B', 'dataSetRow["NAME"]')) + filter, data(14, 'B'))),
        'element/50/rename', { name: 'Next', agreed: true }, 'Alpha', { before: { Old: 'Alpha' }, after: { Next: 'Alpha' } });
      assert.ok(xml.includes('params["Next"].value') && !xml.includes('params["Old"]'));
    });
  }

  test('the value of a page variable follows', async () => {
    const xml = await follows(wrap(`${parameter}${page}<body>${text(7, 'vars["V"]')}</body>
      <property name="pageVariables"><variable-element name="V">${js('value', 'params["Old"].value')}</variable-element></property>`),
      'element/50/rename', { name: 'Next', agreed: true }, 'V', { before: { Old: 'V' }, after: { Next: 'V' } });
    assert.ok(!xml.includes('Old'));
  });

  for (const code of ['params["Old"].value', 'params.Old.value']) {
    test(`a chart that reads ${code} stops the rename`, () => refused(wrap(`${parameter}${sets(ONE)}${page}<body>${label}${chart(60, code, onQ)}</body>`),
      'element/50/rename', { name: 'Next', agreed: true }, 409, 'PARAM_LEFT'));
  }
});

// ---- 10. Charts --------------------------------------------------------------------------

describe('charts that read further away', () => {
  test('a column of the table around it', () => refused(wrap(`${sets(ONE)}${page}<body>
    ${table(10, onQ + bindings(binding('Old', 'dataSetRow["NAME"]')), chart(50, 'row._outer["Old"]', onQ))}</body>`),
    'element/10/rename-binding', { name: 'Old', newName: 'Next' }, 409, 'RENAME_LEFT'));

  test('its own column of the same name does not stop it', async () => {
    await open(wrap(`${sets(ONE)}${page}<body>${table(10, onQ + bindings(binding('Old', 'dataSetRow["NAME"]')),
      chart(50, 'row["Old"]', onQ + bindings(binding('Old', 'dataSetRow["NAME"]'))))}</body>`));
    await post('element/10/rename-binding', { name: 'Old', newName: 'Next' });
  });

  const variable = (code) => wrap(`${sets(ONE)}${page}<body>${text(6, 'vars["Old"]')}${chart(50, code, onQ)}</body>
    <property name="pageVariables"><variable-element name="Old">${js('value', '1')}</variable-element></property>`);
  for (const code of ['vars["Old"]', 'vars.Old', 'reportContext.getPageVariable("Old")', 'reportContext.setPageVariable("Old", 1)']) {
    test(`a page variable, by ${code}`, () => refused(variable(code), 'variables', { op: 'update', oldName: 'Old', name: 'Next' }, 409, 'RENAME_LEFT'));
  }
  test('the chart is told as a user of the variable', async () => {
    await open(variable('vars["Old"]'));
    const res = await send('variables', { op: 'remove', oldName: 'Old' });
    assert.deepEqual([res.status, res.data.code], [409, 'IN_USE']);
    assert.ok(JSON.stringify(res.data).includes('50'));
  });
});

// ---- 12. Clearing ----------------------------------------------------------------------------

describe('clear: true never renames', () => {
  const xml = wrap(`<styles><style name="Old" id="40">${prop('color', '#FF0000')}</style></styles>
    <parameters><scalar-parameter name="P" id="50">${prop('dataType', 'string')}</scalar-parameter></parameters>${sets(ONE)}${page}<body><label id="6">${prop('style', 'Old')}</label></body>`);
  for (const [what, id] of [['a style', 40], ['a data set', 5], ['a parameter', 50]]) {
    test(what, async () => {
      const { opened } = await open(xml);
      const res = await send(`element/${id}/properties`, { changes: [{ name: 'name', value: 'Ghost', clear: true }] });
      const now = await report();
      assert.ok(!now.xml.includes('Ghost'));
      if (res.status !== 200) assert.deepEqual([now.xml, now.canUndo], [opened.xml, false]);
    });
  }
});
