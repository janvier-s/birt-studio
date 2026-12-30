import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { AXELOR_INVOICE_REPORT, ROOT_DIR, findAllNodes, startTestStack } from './_harness.mjs';
import { discardDraft, findDraft, isOutdated, keepDraft, moveDrafts, rebaseDraft, settleDraft, trackElements } from '../../web/src/lib/code-drafts.ts';
import {
  buildDeclarations,
  insertSnippet,
  isSingleReference,
  listValueOf,
  replaceValueOf,
} from '../../web/src/lib/expression.ts';

const column = (name, type, i) =>
  `<structure><property name="position">${i}</property><property name="name">${name}</property><property name="dataType">${type}</property></structure>`;
const columns = `<structure name="cachedMetaData"><list-property name="resultSet">${column('PRODUCTNAME', 'string', 1)}${column('BUYPRICE', 'float', 2)}</list-property></structure>`;
const jdbc = 'extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet"';
const binding = (name, expr, extra = '') =>
  `<structure><property name="name">${name}</property>${expr ? `<expression name="expression" type="javascript">${expr}</expression>` : ''}<property name="dataType">string</property>${extra}</structure>`;

const FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.28" id="1">
    <property name="units">in</property>
    <parameters>
        <scalar-parameter name="Constant" id="10">
            <property name="dataType">string</property>
            <simple-property-list name="defaultValue"><value type="constant">0</value></simple-property-list>
        </scalar-parameter>
        <scalar-parameter name="Script" id="11">
            <property name="dataType">integer</property>
            <simple-property-list name="defaultValue"><value type="javascript">2 + 3</value></simple-property-list>
        </scalar-parameter>
        <scalar-parameter name="Several" id="12">
            <property name="dataType">string</property>
            <simple-property-list name="defaultValue"><value type="constant">a</value><value type="javascript">'b'</value></simple-property-list>
        </scalar-parameter>
    </parameters>
    <data-sources>
        <oda-data-source extensionID="org.eclipse.birt.report.data.oda.sampledb" name="Classic Models" id="5"/>
    </data-sources>
    <data-sets>
        <oda-data-set ${jdbc} name="Products" id="6">${columns}
            <list-property name="computedColumns">
                <structure><property name="name">DOUBLE</property><expression name="expression" type="javascript">row["BUYPRICE"] * 2</expression><property name="dataType">float</property></structure>
            </list-property>
            <property name="dataSource">Classic Models</property>
            <xml-property name="queryText"><![CDATA[SELECT PRODUCTNAME, BUYPRICE FROM CLASSICMODELS.PRODUCTS ORDER BY PRODUCTNAME]]></xml-property>
        </oda-data-set>
        <oda-data-set ${jdbc} name="Writer" id="7">${columns}
            <property name="dataSource">Classic Models</property>
            <xml-property name="queryText"><![CDATA[DELETE FROM CLASSICMODELS.PRODUCTS]]></xml-property>
        </oda-data-set>
    </data-sets>
    <page-setup><simple-master-page name="Page" id="2"><page-footer><label id="3"/></page-footer></simple-master-page></page-setup>
    <body>
        <label id="20"/>
        <table name="Outer" id="30">
            <property name="dataSet">Products</property>
            <list-property name="boundDataColumns">
                ${binding('Name', 'dataSetRow["PRODUCTNAME"]')}
                ${binding('Price', 'dataSetRow["BUYPRICE"]')}
                ${binding('Total', '', '<property name="aggregateFunction">SUM</property><list-property name="arguments"><structure><property name="name">Expression</property><expression name="value" type="javascript">dataSetRow["BUYPRICE"]</expression></structure></list-property>')}
            </list-property>
            <column id="31"/>
            <group id="50"><property name="groupName">ByName</property><expression name="keyExpr" type="constant">all</expression><structure name="toc"><expression name="expressionValue" type="javascript">row["Name"]</expression></structure></group>
            <detail><row id="32"><cell id="33">
                <text id="34">
                    <expression name="bookmark" type="constant">chapter</expression>
                    <list-property name="visibility"><structure><property name="format">all</property><expression name="valueExpr" type="constant">false</expression></structure></list-property>
                    <property name="contentType">html</property>
                    <text-property name="content"><![CDATA[<b><VALUE-OF>row["Name"]</VALUE-OF></b> : <VALUE-OF format="#,##0.00">row["Price"]</VALUE-OF>]]></text-property>
                </text>
                <table name="Inner" id="40">
                    <property name="dataSet">Writer</property>
                    <list-property name="paramBindings"><structure><property name="paramName">p</property><simple-property-list name="expression"><value type="javascript">row["Name"]</value></simple-property-list></structure></list-property>
                    <list-property name="boundDataColumns">${binding('InnerName', 'dataSetRow["PRODUCTNAME"]')}</list-property>
                    <list-property name="filter"><structure><property name="operator">in</property><expression name="expr" type="javascript">row["InnerName"]</expression><simple-property-list name="value1"><value type="constant">x</value><value type="javascript">row._outer["Name"]</value></simple-property-list></structure></list-property>
                    <column id="41"/>
                    <detail><row id="42"><cell id="43"><text id="44"><text-property name="content"><![CDATA[]]></text-property></text></cell></row></detail>
                </table>
                <text id="35"><list-property name="boundDataColumns">${binding('Name', 'row._outer["Name"]')}${binding('Extra', 'row["Price"]')}</list-property><text-property name="content"><![CDATA[]]></text-property></text>
            </cell></row></detail>
        </table>
    </body>
    <property name="pageVariables"><variable-element name="Step"><expression name="value" type="constant">one</expression><property name="type">report</property></variable-element></property>
</report>
`;

/** `row["a"]` and friends used by an expression, without the ones inside comments. */
const REFERENCE = /(?<![\w.$])(?:dataSetRow|row(?:\._outer)*|data)\s*\[\s*(["'])(.+?)\1\s*\]/g;
const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

describe('Expression builder', () => {
  let stack;
  let dir;
  let file;

  const get = async (url) => (await stack.bridgeFetch(url)).json();
  const post = async (url, json) => {
    const res = await stack.bridgeFetch(url, { method: 'POST', json });
    return { status: res.status, ...(await res.json()) };
  };
  const context = (id, query) => get(`/api/element/${id}/expression-context?${new URLSearchParams(query)}`);
  const inserts = (ctx) => ctx.columns.map((c) => c.insert);
  const xmlOf = async () => (await get('/api/report')).xml.replace(/\s+/g, ' ');
  const openFixture = () => {
    writeFileSync(file, FIXTURE);
    return post('/api/open', { path: file });
  };

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-expr-'));
    file = path.join(dir, 'fixture.rptdesign');
    stack = await startTestStack({ daemonPort: 4226, bridgePort: 4227, externalLevel: 'apply' });
    await openFixture();
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  describe('Context of a field', () => {
    test('an element inside nested tables reads its own table, then the enclosing one', async () => {
      const ctx = await context(44, { property: 'content' });
      assert.equal(ctx.prefix, 'row');
      assert.deepEqual(inserts(ctx), [
        'row["InnerName"]',
        'row._outer["Name"]',
        'row._outer["Price"]',
        'row._outer["Total"]',
      ]);
      assert.deepEqual(ctx.columns.map((c) => c.origin), ['Inner', 'Outer', 'Outer', 'Outer']);
      assert.equal(ctx.columns[0].dataType, 'string');
    });

    test('an item with bindings but no data set also reads the rows of its parent', async () => {
      const ctx = await context(35, { property: 'content' });
      // Checked by rendering: the hidden name and the totals of the parent need _outer
      assert.deepEqual(inserts(ctx), ['row["Name"]', 'row["Extra"]', 'row["Price"]', 'row._outer["Name"]', 'row._outer["Total"]']);
      assert.deepEqual(ctx.columns.map((c) => c.origin), ['Text #35', 'Text #35', 'Outer', 'Outer', 'Outer']);
      const definition = await context(35, { property: 'boundDataColumns', member: 'expression', index: 0 });
      assert.deepEqual(inserts(definition).slice(-4), ['row["Extra"]', 'row["Price"]', 'row._outer["Name"]', 'row._outer["Total"]']);
    });

    test('a column computed from a total of the parent also needs _outer', async () => {
      for (const [name, expression] of [['Share', 'row["Total"] * 2'], ['Deep', 'row["Share"] + 1'], ['Sum', 'Total.sum(row["Price"])'], ['Plain', 'row["Price"] * 2']]) {
        await post('/api/element/30/structure', { name: 'boundDataColumns', action: 'add', item: { name, expression, dataType: 'float' } });
      }
      const offered = inserts(await context(35, { property: 'content' }));
      assert.ok(offered.includes('row["Plain"]'));
      for (const name of ['Share', 'Deep', 'Sum']) {
        assert.ok(offered.includes(`row._outer["${name}"]`), name);
        assert.ok(!offered.includes(`row["${name}"]`), name);
      }
      assert.ok(inserts(await context(30, { property: 'sort', member: 'key' })).includes('row["Deep"]'), 'the table reads its own totals');
      await openFixture();
    });

    test('a binding is defined from the data set, and may use the other bindings', async () => {
      const ctx = await context(30, { property: 'boundDataColumns', member: 'expression', index: 1 });
      assert.equal(ctx.prefix, 'dataSetRow');
      assert.deepEqual(inserts(ctx), [
        'dataSetRow["PRODUCTNAME"]',
        'dataSetRow["BUYPRICE"]',
        'dataSetRow["DOUBLE"]',
        'row["Name"]',
        'row["Total"]',
      ]);
      assert.equal(ctx.columns[1].origin, 'Products');
      assert.equal(ctx.columns[1].dataType, 'float');
    });

    test('a data set parameter is computed before its query: it reads the enclosing table', async () => {
      const ctx = await context(40, { property: 'paramBindings', member: 'expression', index: 0 });
      assert.deepEqual(inserts(ctx), ['row["Name"]', 'row["Price"]', 'row["Total"]']);
    });

    test('a data set reads its own columns with row', async () => {
      const ctx = await context(6, { property: 'computedColumns', member: 'expression', index: 0 });
      assert.deepEqual(inserts(ctx), ['row["PRODUCTNAME"]', 'row["BUYPRICE"]']);
    });

    test('outside any table only parameters, variables and functions are offered', async () => {
      for (const id of [20, 3]) {
        const ctx = await context(id, { property: 'bookmark' });
        assert.deepEqual(ctx.columns, []);
        assert.equal(ctx.prefix, null);
        assert.equal(ctx.parameters[0].insert, 'params["Constant"].value');
        assert.deepEqual(ctx.variables.map((v) => v.insert), ['vars["Step"]']);
      }
    });

    test('functions come from BIRT, and the Axelor helpers are marked', async () => {
      const { functions } = await context(20, { property: 'bookmark' });
      const groups = new Set(functions.map((f) => f.group));
      for (const name of ['Total', 'BirtMath', 'BirtDateTime', 'BirtStr', 'BirtComp', 'Formatter', 'reportContext', 'I18n', 'ImageTool']) {
        assert.ok(groups.has(name), `missing ${name}`);
      }
      assert.equal(functions.find((f) => f.group === 'Total' && f.name === 'runningSum').insert, 'Total.runningSum()');
      assert.deepEqual([...new Set(functions.filter((f) => f.axelorOnly).map((f) => f.group))].sort(), ['I18n', 'ImageTool']);
    });

    test('the stored type and text are returned, for a property and for a field of a list', async () => {
      const parameter = await context(10, { property: 'defaultValue' });
      assert.deepEqual([parameter.type, parameter.value], ['constant', '0']);
      const rule = await context(34, { property: 'visibility', member: 'valueExpr', index: 0 });
      assert.deepEqual([rule.type, rule.value], ['constant', 'false']);
      const empty = await context(20, { property: 'bookmark' });
      assert.deepEqual([empty.type, empty.value], ['javascript', null]);
    });

    test('an unknown element is refused', async () => {
      assert.match((await context(999999, { property: 'bookmark' })).error, /not found/i);
    });

    test('an unknown property or field is refused', async () => {
      assert.match((await context(34, { property: 'nonsense' })).error, /nonsense/);
      assert.match((await context(34, {})).error, /property/i);
      assert.match((await context(34, { property: 'visibility', member: 'nonsense', index: 0 })).error, /nonsense/);
    });
  });

  describe('Syntax check', () => {
    const check = (expression) => post('/api/expression/check', { expression });

    test('accepts what BIRT accepts, on one or several lines', async () => {
      for (const ok of ['row["a"]', 'if (row["a"] == 1) {\n  "yes"\n} else {\n  "no"\n}', '// note\nvar x = 1; x']) {
        assert.equal((await check(ok)).valid, true, ok);
      }
    });

    test('reports a missing parenthesis with its line', async () => {
      const res = await check('var a = 1;\nif (row["a"] == 1 {\n  "yes"\n}');
      assert.equal(res.valid, false);
      assert.equal(res.line, 2);
      assert.match(res.message, /\)/);
    });

    test('needs an expression', async () => {
      for (const body of [{}, { expression: null }, { expression: ' ' }]) {
        const res = await post('/api/expression/check', body);
        assert.equal(res.status, 400);
        assert.match(res.error, /expression/i);
      }
    });

    test('never runs the code', async () => {
      assert.equal((await check('java.lang.System.exit(1)')).valid, true);
      assert.equal((await get('/api/health')).ok, true);
    });
  });

  describe('Writing', () => {
    before(openFixture);

    test('the type of a property is kept, and one undo reverts the change', async () => {
      const saved = await xmlOf();
      await post('/api/element/34/property', { name: 'bookmark', value: 'other' });
      assert.match(await xmlOf(), /name="bookmark" type="constant">other</);
      await post('/api/element/10/property', { name: 'defaultValue', value: '1' });
      assert.match(await xmlOf(), /<value type="constant">1</);
      await post('/api/element/11/property', { name: 'defaultValue', value: '4 + 4' });
      assert.match(await xmlOf(), /<value type="javascript">4 \+ 4</);
      for (let i = 0; i < 3; i++) await post('/api/undo', {});
      assert.equal(await xmlOf(), saved);
    });

    test('the type of a field in a list is kept, also after saving, and one undo reverts it', async () => {
      const saved = await xmlOf();
      const res = await post('/api/element/34/structure', {
        name: 'visibility', action: 'update', index: 0, item: { valueExpr: 'true' },
      });
      assert.equal(res.ok, true);
      const copy = path.join(dir, 'saved.rptdesign');
      await post('/api/save', { path: copy });
      assert.match(readFileSync(copy, 'utf8'), /name="valueExpr" type="constant">true</);
      await post('/api/undo', {});
      assert.equal(await xmlOf(), saved);
      await openFixture();
    });

    test('the type changes only when asked', async () => {
      await post('/api/element/34/property', { name: 'bookmark', value: { value: 'row["Name"]', type: 'javascript' } });
      assert.match(await xmlOf(), /name="bookmark" type="javascript">row\["Name"\]</);
      await post('/api/undo', {});
    });

    test('the expression of an aggregation is readable and editable', async () => {
      const item = (await get('/api/element/30')).properties.find((p) => p.name === 'boundDataColumns').value[2];
      assert.equal(item['arguments.Expression'], 'dataSetRow["BUYPRICE"]');
      assert.equal(item.arguments, undefined);
      const ctx = await context(30, { property: 'boundDataColumns', member: 'arguments.Expression', index: 2 });
      assert.deepEqual([ctx.type, ctx.value], ['javascript', 'dataSetRow["BUYPRICE"]']);
      await post('/api/element/30/structure', {
        name: 'boundDataColumns', action: 'update', index: 2, item: { 'arguments.Expression': 'dataSetRow["DOUBLE"]' },
      });
      assert.match(await xmlOf(), /name="value" type="javascript">dataSetRow\["DOUBLE"\]</);
      await post('/api/undo', {});
    });

    test('one entry of a list of values changes without touching the others', async () => {
      const filter = (await get('/api/element/40')).properties.find((p) => p.name === 'filter').value[0];
      assert.deepEqual([filter['value1.0'], filter['value1.1']], ['x', 'row._outer["Name"]']);
      await post('/api/element/40/structure', {
        name: 'filter', action: 'update', index: 0, item: { 'value1.1': 'row._outer["Price"]' },
      });
      assert.match(await xmlOf(), /<value type="constant">x<\/value> <value type="javascript">row\._outer\["Price"\]</);
      await post('/api/undo', {});

      const names = (await get('/api/element/12')).properties.filter((p) => p.name.startsWith('defaultValue'));
      assert.deepEqual(names.map((p) => [p.name, p.type, p.value]), [
        ['defaultValue.0', 'expression', 'a'],
        ['defaultValue.1', 'expression', "'b'"],
      ]);
      await post('/api/element/12/property', { name: 'defaultValue.0', value: 'z' });
      assert.match(await xmlOf(), /<value type="constant">z<\/value> <value type="javascript">'b'</);
      await post('/api/undo', {});
    });

    test('clearing one value and changing another in one go keeps the rest', async () => {
      await post('/api/element/40/structure', { name: 'filter', action: 'update', index: 0, item: { value1: "'a'" } });
      const values = async () => (await get('/api/element/40')).properties.find((p) => p.name === 'filter').value[0];
      writeFileSync(file, FIXTURE.replace('<value type="javascript">row._outer["Name"]</value>', '<value type="constant">B2</value><value type="constant">c</value>'));
      await post('/api/open', { path: file });
      await post('/api/element/40/structure', { name: 'filter', action: 'update', index: 0, item: { 'value1.0': '', 'value1.1': 'EDITED' } });
      const after = await values();
      assert.deepEqual([after['value1.0'], after['value1.1'], after['value1.2']], ['EDITED', 'c', undefined]);
      await openFixture();
    });

    test('the table of contents entry of a group and of an item is an expression', async () => {
      const toc = async (id) => (await get(`/api/element/${id}`)).properties.find((p) => p.name === 'toc.expressionValue');
      assert.equal((await toc(50)).type, 'expression');
      assert.equal((await toc(50)).value, 'row["Name"]');
      const ctx = await context(50, { property: 'toc.expressionValue' });
      assert.equal(ctx.value, 'row["Name"]');
      assert.ok(inserts(ctx).includes('row["Price"]'));
      const before = await xmlOf();
      assert.equal((await post('/api/element/50/property', { name: 'toc.expressionValue', value: 'row["Price"]' })).status, 200);
      assert.equal((await toc(50)).value, 'row["Price"]');
      await post('/api/undo', {});
      assert.equal(await xmlOf(), before);

      // Not set yet
      assert.equal((await toc(20)).value, null);
      assert.equal((await post('/api/element/20/property', { name: 'toc.expressionValue', value: { value: 'Chapter', type: 'constant' } })).status, 200);
      assert.match(await xmlOf(), /<structure name="toc"> <expression name="expressionValue" type="constant">Chapter</);
      await post('/api/undo', {});
      assert.equal(await xmlOf(), before);
    });

    test('the value of a page variable is edited on the report', async () => {
      const step = async () => (await get('/api/element/1')).properties.find((p) => p.name === 'pageVariables.Step');
      assert.deepEqual([(await step()).type, (await step()).value], ['expression', 'one']);
      assert.equal((await context(1, { property: 'pageVariables.Step' })).type, 'constant');
      const before = await xmlOf();
      await post('/api/element/1/property', { name: 'pageVariables.Step', value: 'two' });
      assert.match(await xmlOf(), /<variable-element name="Step"> <expression name="value" type="constant">two</);
      await post('/api/undo', {});
      assert.equal(await xmlOf(), before);
    });

    test('an edit started from another text or another report is refused', async () => {
      const before = await xmlOf();
      const edit = (was, report = file) => ({ value: 'NEW', was, report });
      const refused = async (url, body, code) => {
        const res = await post(url, body);
        assert.equal(res.status, 409, JSON.stringify(res).slice(0, 200));
        assert.equal(res.code, code);
        assert.equal(await xmlOf(), before);
      };
      await refused('/api/element/34/property', { name: 'bookmark', value: edit('other') }, 'CHANGED');
      await refused('/api/element/34/property', { name: 'bookmark', value: edit('chapter', '/tmp/other.rptdesign') }, 'OTHER_REPORT');
      await refused('/api/element/34/property', { name: 'content', value: edit('other') }, 'CHANGED');
      await refused('/api/element/34/property', { name: 'onCreate', value: edit('other') }, 'CHANGED');
      await refused('/api/element/34/structure', { name: 'visibility', action: 'update', index: 0, item: { valueExpr: edit('true') } }, 'CHANGED');
      await refused('/api/table/30/group', { action: 'update', groupId: 50, name: 'ByName', keyExpr: edit('row["Name"]') }, 'CHANGED');

      assert.equal((await post('/api/element/34/property', { name: 'bookmark', value: edit('chapter') })).status, 200);
      assert.match(await xmlOf(), /name="bookmark" type="constant">NEW</);
      assert.equal((await post('/api/element/34/property', { name: 'onCreate', value: edit('') })).status, 200);
      assert.match(await xmlOf(), /<method name="onCreate">.*NEW/);
      await openFixture();
    });

    test('a default value is shown as an expression', async () => {
      const prop = (await get('/api/element/10')).properties.find((p) => p.name === 'defaultValue');
      assert.deepEqual([prop.type, prop.value], ['expression', '0']);
    });

    test('filters and sort keys can be added, in one undo step', async () => {
      const saved = await xmlOf();
      for (const [name, item] of [
        ['filter', { expr: 'row["Name"]', operator: 'eq', value1: '"a"' }],
        ['sort', { key: 'row["Name"]', direction: 'desc' }],
      ]) {
        const res = await post('/api/element/30/structure', { name, action: 'add', item });
        assert.equal(res.ok, true, res.error);
        assert.notEqual(await xmlOf(), saved);
        await post('/api/undo', {});
        assert.equal(await xmlOf(), saved);
      }
    });

    test('the workbench routes keep the type too', async () => {
      await post('/api/element/30/structure', {
        name: 'boundDataColumns', action: 'update', index: 0, item: { expression: { value: 'fixed', type: 'constant' } },
      });
      await post('/api/table/30/bind-column', { columnName: 'Name', bindingName: 'Name', expression: 'fixed too' });
      assert.match(await xmlOf(), /name="expression" type="constant">fixed too</);
      await post('/api/table/30/group', { action: 'update', groupId: 50, name: 'ByName', keyExpr: 'every' });
      assert.match(await xmlOf(), /name="keyExpr" type="constant">every</);
      await post('/api/table/30/group', { action: 'update', groupId: 50, name: 'ByName', keyExpr: { value: 'row["Name"]', type: 'javascript' } });
      assert.match(await xmlOf(), /name="keyExpr" type="javascript">row\["Name"\]</);
      await openFixture();
    });
  });

  describe('Value on the first row', () => {
    before(openFixture);
    const compute = async (id, property, expression) => {
      const ctx = await context(id, { property });
      return post(`/api/data/dataset/${ctx.dataSetId}/preview`, { mode: 'live', elementId: id, property, expression });
    };

    test('is computed through the bindings of the table', async () => {
      const text = await compute(34, 'content', 'row["Name"] + "!"');
      assert.equal(text.ok, true, text.error);
      assert.match(text.value, /^1.+!$/);
      assert.equal((await compute(30, 'boundDataColumns', 'dataSetRow["DOUBLE"] / dataSetRow["BUYPRICE"]')).value, 2);
      assert.equal((await compute(6, 'computedColumns', 'row["BUYPRICE"] > 0')).value, true);
      assert.equal((await compute(34, 'content', 'params["Script"].value + 1')).value, 6);
    });

    test('says why when it cannot be computed', async () => {
      const res = await compute(34, 'content', 'unknownThing.x');
      assert.equal(res.status, 400);
      assert.match(res.error, /unknownThing/);
    });

    test('an endless script is stopped, and blocks nothing meanwhile', async () => {
      const endless = 'var n = 0; while (true) { try { while (true) { n++; } } catch (e) {} } n';
      const t0 = Date.now();
      const running = Promise.all([1, 2, 3, 4].map(() => compute(34, 'content', endless)));
      await new Promise((resolve) => setTimeout(resolve, 500));
      const t1 = Date.now();
      assert.equal((await post('/api/undo', {})).status, 200);
      assert.equal((await get('/api/report')).path, file);
      assert.ok(Date.now() - t1 < 1500, `other requests waited ${Date.now() - t1} ms`);
      const results = await running;
      assert.ok(Date.now() - t0 < 12000, `gave up after ${Date.now() - t0} ms`);
      for (const res of results) assert.equal(res.status, 400);
      assert.ok(results.some((res) => /seconds/.test(res.error)), JSON.stringify(results));
      // The scripts are really gone: their places are free again
      const next = await Promise.all([1, 2].map(() => compute(34, 'content', 'row["Name"]')));
      for (const res of next) assert.equal(res.ok, true, res.error);
    });

    test('keeps the DDL guard', async () => {
      const res = await compute(44, 'content', 'row["InnerName"]');
      assert.equal(res.status, 400);
      assert.equal(res.code, 'DDL_BLOCKED');
    });

    test('Java code that cannot be stopped takes at most two places', async () => {
      // The two threads stay busy until the daemon stops: keep this test last
      // Java outside of what a report needs: refused until the user trusts the report
      assert.match((await compute(34, 'content', 'new Packages.java.util.concurrent.Semaphore(0)')).error, /must first trust it/);
      await post('/api/trust', {});
      const sleep = 'new Packages.java.util.concurrent.Semaphore(0).acquireUninterruptibly(); 1';
      const results = await Promise.all([1, 2, 3].map(() => compute(34, 'content', sleep)));
      assert.equal(results.filter((res) => /still running/.test(res.error)).length, 1, JSON.stringify(results));
      assert.match((await compute(34, 'content', '1')).error, /still running/);
      assert.equal((await get('/api/report')).path, file);
    });
  });

  test('looking, checking and computing leave the report and the file untouched', async () => {
    const opened = await openFixture();
    await context(34, { property: 'content' });
    await post('/api/expression/check', { expression: 'row["Name"' });
    await post('/api/data/dataset/6/preview', { mode: 'live', elementId: 34, property: 'content', expression: 'row["Name"]' });
    const now = await get('/api/report');
    assert.equal(now.xml, opened.xml);
    assert.equal(now.needsSave, false);
    assert.equal(now.canUndo, false);
    assert.equal(readFileSync(file, 'utf8'), FIXTURE);
  });

  test('every column used by Invoice.rptdesign is offered where it is used, and its code is accepted', { skip: !existsSync(AXELOR_INVOICE_REPORT) && 'needs a copy of Axelor Open Suite' }, async () => {
    const copy = path.join(dir, 'Invoice.rptdesign');
    copyFileSync(AXELOR_INVOICE_REPORT, copy);
    const report = await post('/api/open', { path: copy });
    const roots = ['body', 'masterPages', 'dataSources', 'dataSets', 'parameters'].flatMap((k) => report[k]);
    const ids = [report.id, ...findAllNodes(roots, () => true).map((n) => n.id)];
    const totals = new Set(
      [...report.xml.matchAll(/<structure>((?:(?!<structure>|<\/structure>)[\s\S])*?)<property name="aggregateFunction">/g)].map(
        (m) => m[1].match(/<property name="name">([^<]*)</)[1],
      ),
    );
    assert.ok(totals.size > 5, 'the totals of the report are found');
    const missing = [];
    const reached = [];
    let fields = 0;
    let references = 0;

    const verify = async (id, query, value) => {
      fields++;
      reached.push(value);
      const ctx = await context(id, query);
      const where = `#${id} ${Object.values(query).join(' ')}`;
      if (query.property !== 'content') assert.equal(ctx.value, value, where);
      if (ctx.type === 'constant') return;
      assert.equal((await post('/api/expression/check', { expression: value })).valid, true, `${where}: ${value}`);
      const offered = inserts(ctx);
      for (const m of withoutComments(value).matchAll(REFERENCE)) {
        references++;
        const wanted = m[0].replace(/\s/g, '').replace(/\[.*/, `["${m[2]}"]`);
        // The builder writes the shortest form: row["x"] when row._outer["x"] reads the same column.
        // A total is not the same column: BIRT gives null without _outer.
        const forms = [wanted];
        while (!totals.has(m[2]) && forms.at(-1).includes('._outer')) forms.push(forms.at(-1).replace('._outer', ''));
        if (!forms.some((f) => offered.includes(f))) missing.push(`${where}: ${wanted}`);
      }
    };

    for (const id of ids) {
      const el = await get(`/api/element/${id}`);
      for (const p of el.properties) {
        if (p.type === 'expression' && p.value) await verify(id, { property: p.name }, p.value);
        if (p.type !== 'struct') continue;
        const members = p.structMembers.filter((m) => m.type === 'expression' || m.type === 'struct').map((m) => m.name);
        for (const [index, item] of p.value.entries()) {
          for (const [member, value] of Object.entries(item)) {
            if (members.includes(member.split('.')[0]) && value) await verify(id, { property: p.name, member, index }, value);
          }
        }
      }
      if (el.type === 'Text') {
        const content = el.properties.find((p) => p.name === 'content')?.value || '';
        for (const part of listValueOf(content)) await verify(id, { property: 'content' }, part.expression);
      }
    }
    // Every expression written in the file can be reached
    const unescape = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#13;/g, '\r').replace(/&amp;/g, '&');
    const written = [...report.xml.matchAll(/<(expression|value)\b[^>]*\btype="[a-z]+"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => unescape(m[2])).filter(Boolean);
    for (const value of reached) if (written.includes(value)) written.splice(written.indexOf(value), 1);
    assert.deepEqual(written, []);
    const grid = inserts(await context(5396, { property: 'content' }));
    assert.deepEqual(grid.filter((i) => totals.has(i.match(/^row\["(.*)"\]$/)?.[1])), [], 'the grid does not read the totals of its table with row');
    assert.ok(grid.some((i) => totals.has(i.match(/^row\._outer\["(.*)"\]$/)?.[1])));
    assert.ok(fields > 900, `only ${fields} fields found`);
    assert.ok(references > 800, `only ${references} references found`);
    // Mistakes of the report itself: these columns are not in the table that is read, and BIRT gives null
    assert.deepEqual(missing.sort(), [
      '#5104 visibility valueExpr 0: row._outer["invoice_comments"]',
      '#5426 content: row["productCode"]',
      '#5666 boundDataColumns expression 29: row._outer["tableFontSize"]',
      '#5709 content: row["invoice_total_discount"]',
      '#5709 visibility valueExpr 0: row["in_ati"]',
      '#5709 visibility valueExpr 0: row["invoice_sum_discount_line"]',
      '#6093 content: row._outer._outer["currencyCode"]',
      '#6097 content: row._outer["currencyCode"]',
    ]);
  });

  test('the MCP server offers the context and the check', async () => {
    await openFixture();
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs')], {
      env: { ...process.env, BIRT_DAEMON_URL: stack.daemonUrl, BIRT_BRIDGE_URL: stack.bridgeUrl },
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    const answers = [];
    let buffer = '';
    const done = new Promise((resolve) => {
      child.stdout.on('data', (chunk) => {
        buffer += chunk;
        const lines = buffer.split('\n');
        buffer = lines.pop();
        answers.push(...lines.filter(Boolean).map((l) => JSON.parse(l)));
        if (answers.length === 3) resolve();
      });
    });
    const call = (id, name, args) =>
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } })}\n`);
    call(1, 'birt_get_expression_context', { id: 44, property: 'content' });
    call(2, 'birt_check_expression', { expression: 'foo(1' });
    call(3, 'birt_check_expression', {});
    await done;
    child.kill();
    answers.sort((a, b) => a.id - b.id);
    assert.match(JSON.stringify(answers.pop()), /isError":true|"error"/);
    const [ctx, checked] = answers.map((a) => JSON.parse(a.result.content[0].text));
    assert.equal(ctx.prefix, 'row');
    assert.ok(ctx.columns.includes('row._outer["Name"] : string (Outer)'), JSON.stringify(ctx.columns));
    assert.equal(checked.valid, false);
    assert.equal(checked.line, 1);
  });
});

describe('Insertion helpers', () => {
  test('a snippet replaces the selection, and the cursor goes between the parentheses', () => {
    assert.deepEqual(insertSnippet('a +  + b', 4, 4, 'row["x"]'), { text: 'a + row["x"] + b', cursor: 12 });
    assert.deepEqual(insertSnippet('row["a"]', 0, 8, 'row["b"]'), { text: 'row["b"]', cursor: 8 });
    assert.deepEqual(insertSnippet('', 0, 0, 'BirtMath.round()'), { text: 'BirtMath.round()', cursor: 15 });
  });

  test('a function wraps the selected text', () => {
    assert.deepEqual(insertSnippet('row["a"]', 0, 8, 'BirtMath.round()'), { text: 'BirtMath.round(row["a"])', cursor: 24 });
  });

  test('a single column or parameter is recognised, so that one click replaces it', () => {
    for (const yes of ['row["a"]', " dataSetRow['a b'] ", 'row._outer["x"];', 'params["p"].value', 'row["a\\"b"]']) {
      assert.equal(isSingleReference(yes), true, yes);
    }
    for (const no of ['', 'row["a"] + 1', 'row["a"] + row["b"]', '"text"', 'BirtMath.round(row["a"])']) {
      assert.equal(isSingleReference(no), false, no);
    }
  });

  test('the dynamic parts of a text are found and replaced one by one', () => {
    const text = '<b><VALUE-OF>row["a"]</VALUE-OF></b> <value-of format="#,##0">\nrow["b"] > 1\n</value-of>';
    const parts = listValueOf(text);
    assert.deepEqual(parts.map((p) => p.expression), ['row["a"]', '\nrow["b"] > 1\n']);
    assert.equal(
      replaceValueOf(text, 1, 'row["$&"]'),
      '<b><VALUE-OF>row["a"]</VALUE-OF></b> <value-of format="#,##0">row["$&"]</value-of>',
    );
    assert.equal(replaceValueOf(text, 0, parts[0].expression), text);
  });

  test('autocomplete knows the columns, the parameters and the functions of the place', () => {
    const code = buildDeclarations({
      columns: [
        { name: 'a "b"', dataType: 'string', origin: 'T', insert: 'row["a \\"b\\""]' },
        { name: 'o', dataType: 'integer', origin: 'U', insert: 'row._outer["o"]' },
      ],
      parameters: [{ name: 'p', dataType: 'string', insert: 'params["p"].value' }],
      variables: [{ name: 'v', dataType: 'any', insert: 'vars["v"]' }],
      functions: [
        { group: 'BirtMath', name: 'round', insert: 'BirtMath.round()', signature: 'round(value, digits)', description: 'x */ y' },
        { group: 'I18n', name: 'get', insert: 'Packages.com.axelor.i18n.I18n.get()', signature: 'get(key)', description: '', axelorOnly: true },
      ],
    });
    assert.match(code, /declare const row: \{ "a \\"b\\"": any; _outer: \{ "o": any; \} \};/);
    assert.match(code, /declare const params: \{ "p": \{ value: any \}; \};/);
    assert.match(code, /declare const vars: \{ "v": any; \};/);
    assert.match(code, /declare const BirtMath: \{/);
    assert.match(code, /round\(\.\.\.args: any\[\]\): any;/);
    assert.ok(!code.includes('x */ y'), 'a description must not close the comment');
  });
});

describe('Unsaved script and SQL text', () => {
  const at = (id, name, type = 'Label', report = '/a.rptdesign') => ({ report, id, name, type });
  const xml = (...labels) => `<report id="1"><body>${labels.map((id) => `<label id="${id}"/>`).join('')}</body></report>`;

  test('is kept per report, element and field until it is applied or discarded', () => {
    let drafts = keepDraft([], at(7, 'queryText'), 'SELECT 2', 'SELECT 1');
    drafts = keepDraft(drafts, at(9, 'onCreate'), 'x()', '');
    assert.equal(findDraft(drafts, at(7, 'queryText')).text, 'SELECT 2');
    assert.equal(findDraft(drafts, at(9, 'onCreate')).text, 'x()');
    assert.equal(findDraft(drafts, at(9, 'onCreate', 'Label', '/b.rptdesign')), undefined);
    assert.deepEqual(discardDraft(drafts, at(7, 'queryText')).map((d) => d.id), [9]);
  });

  test('is forgotten when the text is back to the saved one', () => {
    assert.deepEqual(keepDraft(keepDraft([], at(7, 'open'), 'b', 'a'), at(7, 'open'), 'a', 'a'), []);
  });

  test('is outdated when the report changed under it, until the user chooses', () => {
    let drafts = keepDraft([], at(7, 'open'), 'mine', 'a');
    assert.equal(isOutdated(drafts[0], 'Label', 'a'), false);
    assert.equal(isOutdated(drafts[0], 'Label', 'by the AI'), true);
    assert.equal(isOutdated(drafts[0], 'Label', 'mine'), false, 'the same text on both sides');
    assert.equal(isOutdated(drafts[0], 'Text', 'a'), true, 'another element took the ID');
    drafts = keepDraft(drafts, at(7, 'open'), 'mine too', 'by the AI');
    assert.equal(isOutdated(drafts[0], 'Label', 'by the AI'), true, 'typing on does not hide the change');
    drafts = rebaseDraft(drafts, at(7, 'open'), 'by the AI');
    assert.equal(drafts[0].text, 'mine too');
    assert.equal(isOutdated(drafts[0], 'Label', 'by the AI'), false);
  });

  test('is outdated once its element was deleted, even if the ID comes back', () => {
    let drafts = keepDraft([], at(7, 'open'), 'x', '');
    assert.equal(trackElements(drafts, '/a.rptdesign', xml(7, 8)), drafts, 'nothing changed');
    assert.equal(trackElements(drafts, '/b.rptdesign', xml(8)), drafts, 'another report');
    drafts = trackElements(drafts, '/a.rptdesign', xml(8));
    assert.equal(drafts[0].text, 'x');
    assert.equal(isOutdated(trackElements(drafts, '/a.rptdesign', xml(7, 8))[0], 'Label', ''), true);
  });

  test('is outdated when typed XML gives its ID to another element', () => {
    const drafts = keepDraft([], at(7, 'open'), 'x', '');
    assert.equal(trackElements(drafts, '/a.rptdesign', xml(8, 7), xml(7, 8))[0].replaced, true);
    const changed = xml(7, 8).replace('<body>', '<property name="id">7</property><body><!-- <label id="7"/> -->');
    assert.equal(trackElements(drafts, '/a.rptdesign', changed, xml(7, 8)), drafts, 'the same element');
  });

  test('typed while it is being applied or saved elsewhere is kept', () => {
    const [applied] = keepDraft([], at(7, 'open'), 'one', '');
    assert.deepEqual(settleDraft([applied], applied), []);
    const [more] = settleDraft(keepDraft([applied], at(7, 'open'), 'one two', ''), applied);
    assert.deepEqual([more.text, more.base], ['one two', 'one']);
    assert.equal(moveDrafts([more], '/a.rptdesign', '/copy.rptdesign')[0].report, '/copy.rptdesign');
  });
});
