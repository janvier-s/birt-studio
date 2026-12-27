import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { describeAction } from '../../server/ai-permissions.mjs';
import { DATA_COMFORT_TEXT } from '../../web/src/lib/data-comfort-text.ts';
import { apart, insertInQuery, openQuery, sqlName, sqlTable, starterQuery } from '../../web/src/lib/sql-names.ts';
import { filterEdit } from '../../web/src/lib/workbench-edit.ts';

const DERBY = 'org.apache.derby.iapi.jdbc.AutoloadedDriver';
const SHOP = 'jdbc:derby:memory:comfort';
const JDBC = 'extensionID="org.eclipse.birt.report.data.oda.jdbc"';
const column = (name, type, i) => `<structure><property name="position">${i}</property><property name="name">${name}</property><property name="dataType">${type}</property></structure>`;
const binding = (name, expr) => `<structure><property name="name">${name}</property><expression name="expression" type="javascript">${expr}</expression><property name="dataType">string</property></structure>`;

/** `script` runs at the start of a render: it makes the tables */
const design = ({ script = '', body = '', sources = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.26" id="1">
  <list-property name="propertyBindings"><structure><property name="name">odaURL</property><property name="id">7</property><expression name="value" type="javascript">params["Url"].value</expression></structure></list-property>
  <property name="units">in</property>
  ${script && `<method name="initialize"><![CDATA[${script}]]></method>`}
  <data-sources>
    <oda-data-source ${JDBC} name="Shop" id="5"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">${SHOP}</property></oda-data-source>
    <script-data-source name="Code" id="6"/>
    <oda-data-source ${JDBC} name="Bound" id="7">
      <property name="odaDriverClass">${DERBY}</property>
    </oda-data-source>
    ${sources}
  </data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Items" id="10">
      <structure name="cachedMetaData"><list-property name="resultSet">${column('NAME', 'string', 1)}${column('PRICE', 'integer', 2)}${column('QTY', 'integer', 3)}</list-property></structure>
      <property name="dataSource">Shop</property>
      <xml-property name="queryText"><![CDATA[SELECT * FROM (VALUES ('Alpha', 10, 2), ('Delta', 20, 3), ('Gamma', 30, 4)) AS T(NAME, PRICE, QTY)]]></xml-property>
    </oda-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Page" id="2"/></page-setup>
  <body>${body}</body>
</report>`;

const ACTIVE = `<oda-data-source ${JDBC} name="Active" id="8"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">jdbc:derby:memory:x;socketFactory=a.B</property></oda-data-source>`;

const TABLE = `<table name="Lines" id="30"><property name="dataSet">Items</property>
  <list-property name="boundDataColumns">${binding('NAME', 'dataSetRow["NAME"]')}${binding('SHOWN', '"[" + dataSetRow["TOTAL"] + "]"')}</list-property>
  <column id="31"/><column id="32"/>
  <detail><row id="33"><cell id="34"><data id="35"><property name="resultSetColumn">NAME</property></data></cell><cell id="36"><data id="37"><property name="resultSetColumn">SHOWN</property></data></cell></row></detail></table>`;

const MAKE_TABLES = `
  var c = new Packages.${DERBY}().connect("${SHOP};create=true", new java.util.Properties());
  var s = c.createStatement();
  s.executeUpdate("CREATE SCHEMA SHOP"); s.executeUpdate("CREATE TABLE SHOP.CUSTOMER (ID INT NOT NULL PRIMARY KEY, FULL_NAME VARCHAR(40))");
  s.executeUpdate("CREATE TABLE SHOP.ORDER_LINE (ORDER_ID INT NOT NULL, LINE_NO INT NOT NULL, AMOUNT DECIMAL(10,2), PRIMARY KEY (ORDER_ID, LINE_NO))");
  s.executeUpdate("CREATE TABLE SHOP.ORDERXLINE (OTHER INT)");
  s.executeUpdate("CREATE VIEW SHOP.CUSTOMER_NAMES AS SELECT FULL_NAME FROM SHOP.CUSTOMER");
  c.close();`;

test('names are written as the database needs them', () => {
  const derby = { quote: '"', nameCase: 'upper', defaultSchema: 'APP' };
  assert.equal(sqlName('PRICE', derby), 'PRICE');
  assert.equal(sqlName('price', derby), '"price"');
  assert.equal(sqlName('ORDER', derby), '"ORDER"');
  assert.equal(sqlName('a"b', derby), '"a""b"');
  assert.equal(sqlName('user', { quote: '"', nameCase: 'lower', defaultSchema: 'public' }), '"user"');
  assert.equal(sqlName('My Col', { quote: '`', nameCase: 'mixed', defaultSchema: null }), '`My Col`');
  assert.equal(sqlTable({ schema: 'APP', name: 'T' }, derby), 'T');
  assert.equal(starterQuery({ schema: 'SHOP', name: 'T', type: 'TABLE', columns: [{ name: 'A' }, { name: 'b' }] }, derby), 'SELECT A, "b"\nFROM SHOP.T');
});

test('what is inserted is not glued to the query around it', () => {
  assert.equal(apart('', 'SELECT A\nFROM T', 'SELECT 1'), 'SELECT A\nFROM T\n');
  assert.equal(apart('SELECT 1', 'SELECT A\nFROM T', ''), '\nSELECT A\nFROM T');
  assert.equal(apart('SELECT', 'A', 'FROM T'), ' A ');
  assert.equal(apart('SELECT T.', 'A', ', B'), 'A');
  assert.equal(apart('', 'A', ''), 'A');
});

test('a name goes only to an open query of the same source', () => {
  const got = [];
  assert.equal(insertInQuery('Shop', 'A'), false);
  const close = openQuery('Shop', (text) => got.push(text));
  assert.equal(insertInQuery('Other', 'A'), false);
  assert.equal(insertInQuery('Shop', 'B'), true);
  close();
  assert.equal(insertInQuery('Shop', 'C'), false);
  assert.deepEqual(got, ['B']);
});

test('a filter value that was not touched keeps its kind', () => {
  assert.equal(filterEdit('12', 'eq', '"12"'), '"12"');
  assert.equal(filterEdit('13', 'eq', '"12"'), '13');
  assert.equal(filterEdit('Paris', 'eq', null), '"Paris"');
  assert.equal(filterEdit('a, b', 'in', '["a","b"]'), '["a","b"]');
  assert.equal(filterEdit('a, b', 'eq', '["a","b"]'), '"a, b"');
});

test('both languages have the same texts, and no new file has a long dash', () => {
  const keys = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${at}${k}.`) : `${at}${k}`)).sort();
  assert.deepEqual(keys(DATA_COMFORT_TEXT.fr), keys(DATA_COMFORT_TEXT.en));
  for (const file of [
    'daemon/src/birtstudio/DatabaseSchemaService.java', 'daemon/src/birtstudio/DatasetRules.java', 'daemon/src/birtstudio/PageVariableService.java',
    'web/src/lib/data-comfort-text.ts', 'web/src/lib/sql-names.ts', 'web/src/components/DbSchemaBrowser.tsx',
    'web/src/components/DatasetRulesDialog.tsx', 'web/src/components/PageVariablesDialog.tsx', 'scripts/tests/97-data-comfort.test.mjs',
  ]) assert.equal(readFileSync(path.join(ROOT_DIR, file), 'utf8').includes(String.fromCharCode(0x2014)), false, file);
});

test('the AI asks before a deletion or a script, not for a plain rule', async () => {
  const element = async (id) => ({ id, type: 'OdaDataSet', name: 'Items', properties: [{ name: 'filter', type: 'struct', value: [{ expr: 'row["A"]' }] }] });
  const reasons = async (name, args) => (await describeAction(name, args, { report: { id: 1, path: '/tmp/a.rptdesign', pageVariables: [{ name: 'V' }] }, element, workspace: '/tmp' })).reasons.map((r) => r.kind);
  const rule = (args) => reasons('birt_manage_dataset_rule', { id: 10, ...args });
  assert.deepEqual(await rule({ rule: 'computed-column', op: 'add', name: 'T', expression: 'row["A"] * 2' }), []);
  assert.deepEqual(await rule({ rule: 'computed-column', op: 'add', name: 'T', expression: 'Packages.java.lang.System.exit(0)' }), ['script']);
  assert.deepEqual(await rule({ rule: 'filter', op: 'add', expr: 'row["A"]', operator: 'eq', value1: '"x"' }), []);
  assert.deepEqual(await rule({ rule: 'filter', op: 'remove', index: 0 }), ['delete']);
  assert.deepEqual(await rule({ rule: 'computed-column', op: 'update', index: 0, name: 'a"] + x["' }), ['script']);
  assert.deepEqual(await reasons('birt_manage_page_variable', { op: 'add', name: 'V2', value: '0' }), []);
  assert.deepEqual(await reasons('birt_manage_page_variable', { op: 'add', name: 'V2', value: 'new java.io.File("x")' }), ['script']);
  assert.deepEqual(await reasons('birt_manage_page_variable', { op: 'remove', oldName: 'V' }), ['delete']);
});

describe('database, data set rules and variables', { concurrency: false }, () => {
  let stack;
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-comfort-'));
  const file = path.join(dir, 'comfort.rptdesign');

  async function call(url, json, via = 'daemonFetch') {
    const res = await stack[via](url, json === undefined ? {} : { method: 'POST', json });
    return { status: res.status, body: await res.json() };
  }
  async function ok(url, json, via) {
    const { status, body } = await call(url, json, via);
    assert.equal(status, 200, `${url}: ${JSON.stringify(body).slice(0, 400)}`);
    return body;
  }
  const report = () => ok('/api/report');
  const items = async () => (await report()).dataSets.find((d) => d.id === 10);
  const open = async (options) => {
    writeFileSync(file, design(options));
    return ok('/api/open', { path: file });
  };
  async function render(format = 'HTML') {
    const res = await stack.daemonFetch('/api/render', { method: 'POST', json: { format, params: {} } });
    const text = await res.text();
    assert.equal(res.status, 200, text.slice(0, 500));
    assert.equal(decodeURIComponent(res.headers.get('x-render-errors') || ''), '');
    return text;
  }
  const schema = (json = {}, id = 5, via) => ok(`/api/data/source/${id}/schema`, json, via);
  const col = (json) => call('/api/data/dataset/10/computed-column', json);
  const filter = (json) => call('/api/data/dataset/10/filter', json);
  const variable = (json) => call('/api/variables', json);
  const good = async (answer) => {
    const { status, body } = await answer;
    assert.equal(status, 200, JSON.stringify(body).slice(0, 400));
    return body;
  };
  const bad = async (answer) => {
    const { status, body } = await answer;
    assert.ok(status >= 400, JSON.stringify(body).slice(0, 200));
    return body;
  };

  before(async () => {
    stack = await startTestStack({ daemonPort: 4397, bridgePort: 4396, externalLevel: 'apply' });
    await open({ script: MAKE_TABLES, body: '<label id="20"/>' });
    await ok('/api/trust', {});
    await render();
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  beforeEach(() => open({ body: TABLE }));

  // ---- Database

  test('lists tables, views, columns and primary keys', async () => {
    const got = await schema();
    assert.equal(got.ok, true, JSON.stringify(got));
    assert.match(got.productName, /Derby/);
    assert.ok(got.schemas.includes('SHOP'));
    assert.deepEqual(got.tables.map((t) => `${t.schema}.${t.name}:${t.type}`).sort(), ['SHOP.CUSTOMER:TABLE', 'SHOP.CUSTOMER_NAMES:VIEW', 'SHOP.ORDERXLINE:TABLE', 'SHOP.ORDER_LINE:TABLE']);
    assert.deepEqual(got.tables.find((t) => t.name === 'CUSTOMER').columns, [
      { name: 'ID', typeName: 'INTEGER', nullable: false, primaryKey: true },
      { name: 'FULL_NAME', typeName: 'VARCHAR', nullable: true, primaryKey: false },
    ]);
    assert.deepEqual([got.quote, got.nameCase], ['"', 'upper']);
    assert.equal((await report()).needsSave, false);
  });

  test('searches by name, and reads one exact table', async () => {
    assert.deepEqual((await schema({ search: 'customer' })).tables.map((t) => t.name).sort(), ['CUSTOMER', 'CUSTOMER_NAMES']);
    const one = await schema({ table: 'ORDER_LINE', schema: 'SHOP' });
    assert.deepEqual(one.tables.map((t) => t.name), ['ORDER_LINE'], '"_" is not a joker');
    assert.deepEqual(one.tables[0].columns.map((c) => [c.name, c.primaryKey]), [['ORDER_ID', true], ['LINE_NO', true], ['AMOUNT', false]]);
    assert.deepEqual((await schema({ schema: 'NOPE' })).tables, []);
  });

  test('says why a source cannot be read', async () => {
    assert.equal((await schema({}, 6)).code, 'NOT_JDBC');
    assert.equal((await schema({}, 7)).code, 'CALCULATED');
    const wrong = await schema({ connection: { driver: 'no.Driver', url: 'jdbc:x:y', user: '', password: '' } });
    assert.deepEqual([wrong.ok, wrong.code], [false, 'NO_DRIVER']);
    const lost = await schema({ connection: { driver: DERBY, url: 'jdbc:derby:memory:nowhere', user: '', password: '' } });
    assert.equal(lost.ok, false);
    assert.ok(lost.error);
  });

  test('an address that runs something is asked about first', async () => {
    await open({ sources: ACTIVE });
    const active = await bad(call('/api/data/source/8/schema', {}));
    assert.equal(active.code, 'REPORT_TRUST');
  });

  test('a saved connection takes the place of the address of the report', async () => {
    const page = (json, id) => schema(json, id, 'bridgeFetch');
    // Written by hand in the request: the bridge ignores it
    assert.equal((await page({ connection: { driver: DERBY, url: SHOP } }, 7)).code, 'CALCULATED');
    const { connection } = await ok('/api/connections', { name: 'Shop', driver: DERBY, url: SHOP, user: '', password: 'pw', writes: 'never' }, 'bridgeFetch');
    assert.equal((await page({ connectionId: connection.id }, 7)).tables.length, 4);
    assert.equal((await call('/api/data/source/7/schema', { connectionId: 'gone' }, 'bridgeFetch')).body.code, 'UNKNOWN');
    await ok('/api/connections/choose', { id: connection.id }, 'bridgeFetch');
    assert.equal((await page({}, 7)).tables.length, 4);
    await ok('/api/connections/choose', { id: null }, 'bridgeFetch');
  });

  // ---- Computed columns

  test('a computed column is added, shown, changed, followed and removed', async () => {
    const added = await good(col({ op: 'add', name: 'TOTAL', dataType: 'integer', expression: 'row["PRICE"] * row["QTY"]' }));
    assert.equal(added.index, 0);
    assert.equal(added.report.undoLabel, 'Computed Column');
    const set = added.report.dataSets.find((d) => d.id === 10);
    assert.deepEqual(set.computedColumns, [{ name: 'TOTAL', dataType: 'integer', expression: 'row["PRICE"] * row["QTY"]', aggregateFunction: null, aggregateOn: null, filterExpression: null }]);
    assert.ok(set.columns.some((c) => c.name === 'TOTAL' && c.isComputed));
    const html = await render();
    for (const value of ['[20]', '[60]', '[120]']) assert.ok(html.includes(value), value);

    await good(col({ op: 'update', index: 0, expression: 'row["PRICE"] + 1' }));
    assert.ok((await render()).includes('[31]'));
    assert.equal((await items()).computedColumns[0].dataType, 'integer', 'a field left out stays');
    await ok('/api/undo', {});
    assert.equal((await items()).computedColumns[0].expression, 'row["PRICE"] * row["QTY"]');

    await good(col({ op: 'add', name: 'DOUBLE', dataType: 'integer', expression: 'row["TOTAL"] * 2' }));
    await good(col({ op: 'update', index: 0, name: 'AMOUNT' }));
    assert.equal((await items()).computedColumns[1].expression, 'row["AMOUNT"] * 2');
    assert.match((await report()).xml, /dataSetRow\["AMOUNT"\]/);
    assert.ok((await render()).includes('[120]'));
    await ok('/api/undo', {});
    assert.deepEqual((await items()).computedColumns.map((c) => [c.name, c.expression]), [['TOTAL', 'row["PRICE"] * row["QTY"]'], ['DOUBLE', 'row["TOTAL"] * 2']]);

    await good(col({ op: 'remove', index: 1 }));
    assert.deepEqual((await items()).computedColumns.map((c) => c.name), ['TOTAL']);
    await ok('/api/undo', {});
    assert.equal((await items()).computedColumns.length, 2);
  });

  test('a computed column is not a new column of the query, and an exact number stays exact', async () => {
    const preview = async () => (await ok('/api/data/dataset/10/preview', { mode: 'live' })).columns;
    writeFileSync(file, design({ body: TABLE }).replace(/SELECT \* FROM/, 'SELECT NAME, CAST(PRICE AS DECIMAL(10,2)) AS PRICE, QTY FROM').replace(column('PRICE', 'integer', 2), column('PRICE', 'decimal', 2)));
    await ok('/api/open', { path: file });
    await good(col({ op: 'add', name: 'DOUBLE_PRICE', dataType: 'decimal', expression: 'row["PRICE"] * 2' }));
    const read = await preview();
    assert.deepEqual(read.map((c) => [c.name, c.isComputed]), [['NAME', false], ['PRICE', false], ['QTY', false], ['DOUBLE_PRICE', true]]);
    const listed = async () => (await items()).columns.map((c) => [c.name, c.dataType, c.isComputed]);
    const right = [['NAME', 'string', false], ['PRICE', 'decimal', false], ['QTY', 'integer', false], ['DOUBLE_PRICE', 'decimal', true]];
    assert.deepEqual(await listed(), right);
    // Also when the page does not say which one is computed
    await ok('/api/data/dataset/10/columns', { columns: read.map((c) => ({ ...c, isComputed: false })) });
    assert.deepEqual(await listed(), right);
    const { xml } = await report();
    assert.equal(xml.split('<property name="name">DOUBLE_PRICE</property>').length, 2, 'written once, as a computed column');

    // Eclipse lists it with the columns of the query
    writeFileSync(file, xml.replace(/(<property name="name">QTY<\/property>\s*<property name="dataType">integer<\/property>\s*<\/structure>)/, `$1${column('DOUBLE_PRICE', 'decimal', 4)}`));
    await ok('/api/open', { path: file });
    assert.deepEqual(await listed(), right);
  });

  test('one undo takes a new computed column away', async () => {
    const before = (await report()).xml;
    await good(col({ op: 'add', name: 'TOTAL', dataType: 'integer', expression: '1' }));
    const undone = await ok('/api/undo', {});
    assert.equal(undone.canUndo ?? undone.report?.canUndo, false);
    assert.equal((await report()).xml, before);
  });

  test('totals over the data set', async () => {
    const shown = async (json) => {
      await open({ body: TABLE });
      await good(col({ op: 'add', name: 'TOTAL', expression: 'row["PRICE"]', dataType: 'float', ...json }));
      return [...(await render()).matchAll(/>\[([^\][<]*)\]</g)].map((m) => m[1]);
    };
    const same = (n) => [n, n, n];
    assert.deepEqual((await shown({ aggregateFunction: 'SUM' })).map(Number), same(60));
    assert.deepEqual((await shown({ aggregateFunction: 'AVG' })).map(Number), same(20));
    assert.deepEqual((await shown({ aggregateFunction: 'MIN' })).map(Number), same(10));
    assert.deepEqual((await shown({ aggregateFunction: 'MAX' })).map(Number), same(30));
    assert.deepEqual((await shown({ aggregateFunction: 'COUNT', expression: '', dataType: 'integer' })).map(Number), same(3));
    assert.deepEqual((await shown({ aggregateFunction: 'RUNNINGSUM' })).map(Number), [10, 30, 60]);
    assert.deepEqual((await shown({ aggregateFunction: 'SUM', filterExpression: 'row["QTY"] > 2' })).map(Number), same(50));
    assert.equal((await shown({ aggregateFunction: 'RANK', dataType: 'integer' })).length, 3);
    assert.equal((await shown({ aggregateFunction: 'CONCATENATE', expression: 'row["NAME"]', dataType: 'string' }))[0].replace(/\W/g, ''), 'AlphaDeltaGamma');
    // From one function to none, the formula stays
    await good(col({ op: 'update', index: 0, aggregateFunction: '' }));
    const [last] = (await items()).computedColumns;
    assert.deepEqual([last.aggregateFunction, last.expression], [null, 'row["NAME"]']);
  });

  test('a wrong computed column changes nothing', async () => {
    const before = (await report()).xml;
    assert.equal((await bad(col({ op: 'add', name: 'PRICE', dataType: 'integer', expression: '1' }))).code, 'NAME_TAKEN');
    await bad(col({ op: 'add', name: 'X', dataType: 'money', expression: '1' }));
    await bad(col({ op: 'add', name: 'X', dataType: 'integer' }));
    await bad(col({ op: 'add', name: ' ', dataType: 'integer', expression: '1' }));
    await bad(col({ op: 'update', index: 4, name: 'X' }));
    await bad(col({ op: 'remove' }));
    await bad(col({ op: 'nope', index: 0 }));
    await bad(call('/api/data/dataset/30/computed-column', { op: 'remove', index: 0 }));
    const after = await report();
    assert.equal(after.xml, before);
    assert.equal(after.canUndo, false);
  });

  // ---- Filters

  test('a filter of the data set is added, applied, changed and removed', async () => {
    await good(col({ op: 'add', name: 'TOTAL', dataType: 'integer', expression: 'row["PRICE"] * row["QTY"]' }));
    const names = async () => ['Alpha', 'Delta', 'Gamma'].filter((n) => seen.includes(n));
    let seen = await render();
    assert.deepEqual(await names(), ['Alpha', 'Delta', 'Gamma']);

    const added = await good(filter({ op: 'add', expr: 'row["NAME"]', operator: 'eq', value1: '"Delta"' }));
    assert.deepEqual(added.report.dataSets.find((d) => d.id === 10).filters, [{ expr: 'row["NAME"]', operator: 'eq', value1: '"Delta"', value2: null }]);
    seen = await render();
    assert.deepEqual(await names(), ['Delta']);

    await good(filter({ op: 'update', index: 0, operator: 'in', value1: '["Alpha", "Gamma"]' }));
    seen = await render();
    assert.deepEqual(await names(), ['Alpha', 'Gamma']);
    await ok('/api/undo', {});
    assert.equal((await items()).filters[0].operator, 'eq');

    // On a computed column, between two values
    await good(filter({ op: 'update', index: 0, expr: 'row["TOTAL"]', operator: 'between', value1: '50', value2: '130' }));
    seen = await render();
    assert.deepEqual(await names(), ['Delta', 'Gamma']);
    await good(filter({ op: 'update', index: 0, expr: 'row["NAME"]', operator: 'is-not-null' }));
    assert.deepEqual((await items()).filters, [{ expr: 'row["NAME"]', operator: 'is-not-null', value1: null, value2: null }]);

    await good(filter({ op: 'remove', index: 0 }));
    assert.deepEqual((await items()).filters, []);
    await ok('/api/undo', {});
    assert.equal((await items()).filters.length, 1);
  });

  test('a filter written in Eclipse keeps its values until they are changed', async () => {
    const values = '<list-property name="filter"><structure><property name="operator">in</property><expression name="expr" type="javascript">row["NAME"]</expression><simple-property-list name="value1"><value type="constant">Alpha</value><value type="constant">Delta</value></simple-property-list></structure></list-property>';
    writeFileSync(file, design({ body: TABLE }).replace('name="Items" id="10">', `name="Items" id="10">${values}`));
    await ok('/api/open', { path: file });
    const [known] = (await items()).filters;
    assert.equal(known.value1, '[Alpha, Delta]');
    await good(filter({ op: 'update', index: 0, operator: 'not-in', value1: known.value1 }));
    assert.match((await report()).xml, /<value type="constant">Alpha<\/value>\s*<value type="constant">Delta<\/value>/);
  });

  test('a wrong filter changes nothing', async () => {
    const before = (await report()).xml;
    await bad(filter({ op: 'add', operator: 'eq', value1: '1' }));
    await bad(filter({ op: 'add', expr: 'row["PRICE"]', operator: 'nope', value1: '1' }));
    await bad(filter({ op: 'add', expr: 'row["PRICE"]', operator: 'eq' }));
    await bad(filter({ op: 'add', expr: 'row["PRICE"]', operator: 'between', value1: '1' }));
    await bad(filter({ op: 'remove', index: 0 }));
    assert.equal((await report()).xml, before);
  });

  // ---- Variables

  test('a variable is added, offered, shown, renamed and removed', async () => {
    await open({ body: '<text-data id="20"><expression name="valueExpr">"=" + vars["Greeting"] + "="</expression><property name="contentType">html</property></text-data>' });
    const added = await good(variable({ op: 'add', name: 'Greeting', type: 'report', value: '"hello"' }));
    assert.deepEqual(added.report.pageVariables.map(({ name, type, value }) => ({ name, type, value })), [{ name: 'Greeting', type: 'report', value: '"hello"' }]);
    const context = await ok('/api/element/20/expression-context?property=valueExpr');
    assert.ok(context.variables.some((v) => v.insert === 'vars["Greeting"]' && v.dataType === 'report'));
    // The formula of a variable has the builder too, before and after it exists
    for (const property of ['pageVariables', 'pageVariables.Greeting']) assert.equal((await ok(`/api/element/1/expression-context?property=${property}`)).elementId, 1);
    assert.ok((await render()).includes('=hello='));

    await good(variable({ op: 'update', oldName: 'Greeting', name: 'Hello', type: 'page', value: '"bye"' }));
    const now = await report();
    assert.deepEqual(now.pageVariables.map(({ name, type, value }) => [name, type, value]), [['Hello', 'page', '"bye"']]);
    assert.match(now.xml, /vars\["Hello"\]/);
    await ok('/api/undo', {});
    assert.deepEqual((await report()).pageVariables.map((v) => v.name), ['Greeting']);
    assert.match((await report()).xml, /vars\["Greeting"\]/);

    const used = await bad(variable({ op: 'remove', oldName: 'Greeting' }));
    assert.deepEqual([used.code, used.detail.ids], ['IN_USE', [20]]);
    await good(variable({ op: 'remove', oldName: 'Greeting', agreed: true }));
    assert.deepEqual((await report()).pageVariables, []);
    await ok('/api/undo', {});
    assert.equal((await report()).pageVariables.length, 1);
    await ok('/api/undo', {});
    assert.equal((await report()).canUndo, false);
    assert.deepEqual((await report()).pageVariables, []);
  });

  test('a variable survives a save, and a wrong one is refused', async () => {
    await open({ body: '<label id="20"/>' });
    await good(variable({ op: 'add', name: 'Carried', type: 'page', value: '0' }));
    assert.equal((await bad(variable({ op: 'add', name: 'Carried', type: 'page' }))).code, 'NAME_TAKEN');
    await bad(variable({ op: 'add', name: '', type: 'page' }));
    await bad(variable({ op: 'add', name: 'X', type: 'global' }));
    await bad(variable({ op: 'update', oldName: 'Nope', name: 'X' }));
    await ok('/api/save', {});
    await ok('/api/open', { path: file });
    assert.deepEqual((await report()).pageVariables.map(({ name, type, value }) => [name, type, value]), [['Carried', 'page', '0']]);
    await render('PDF');
  });

  test('the AI does the same with its own tools', async () => {
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs')], {
      stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, BIRT_DAEMON_URL: stack.daemonUrl, BIRT_BRIDGE_URL: stack.bridgeUrl },
    });
    const answers = new Map();
    createInterface({ input: child.stdout }).on('line', (line) => {
      const msg = JSON.parse(line);
      answers.get(msg.id)?.(msg.result ?? msg.error);
    });
    let next = 0;
    const rpc = (method, params) => new Promise((resolve) => {
      answers.set(++next, resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: next, method, params })}\n`);
    });
    const use = async (name, args) => {
      const { content } = await rpc('tools/call', { name, arguments: args });
      try {
        return JSON.parse(content[0].text);
      } catch {
        throw new Error(content[0].text);
      }
    };
    try {
      await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
      const made = await use('birt_manage_dataset_rule', { id: 10, rule: 'computed-column', op: 'add', name: 'TOTAL', dataType: 'integer', expression: 'row["PRICE"] * 2' });
      assert.equal(made.computedColumns[0].name, 'TOTAL');
      const kept = await use('birt_manage_dataset_rule', { id: 10, rule: 'filter', op: 'add', expr: 'row["PRICE"]', operator: 'gt', value1: '10' });
      assert.equal(kept.filters.length, 1);
      assert.equal((await use('birt_manage_page_variable', { op: 'add', name: 'Step', type: 'page', value: '0' })).pageVariables[0].name, 'Step');
      const state = await use('birt_get_state', {});
      assert.deepEqual([state.pageVariables[0].name, state.dataSets[0].filters.length], ['Step', 1]);
    } finally {
      child.kill();
    }
  });
});
