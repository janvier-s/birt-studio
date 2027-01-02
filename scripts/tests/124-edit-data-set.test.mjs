import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const DERBY = 'org.apache.derby.iapi.jdbc.AutoloadedDriver';
const SHOP = 'jdbc:derby:memory:editdata;create=true';
const col = (name, type, i) => `<structure><property name="position">${i}</property><property name="name">${name}</property><property name="dataType">${type}</property></structure>`;
const hint = (name, type, i) => `<structure><property name="position">${i}</property><property name="name">${name}</property><property name="dataType">${type}</property></structure>`;

const design = (query = "SELECT * FROM (VALUES ('Alpha', 10)) AS T(NAME, PRICE)") => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.26" id="1">
  <data-sources>
    <script-data-source name="Code" id="5"/>
    <oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Shop" id="6">
      <property name="odaDriverClass">${DERBY}</property><property name="odaURL">${SHOP}</property>
    </oda-data-source>
  </data-sources>
  <data-sets>
    <script-data-set name="MockOrdersDS" id="10">
      <property name="dataSource">Code</property>
      <list-property name="resultSetHints">${hint('order_id', 'integer', 1)}${hint('customer_name', 'string', 2)}${hint('total_amount', 'decimal', 3)}</list-property>
      <method name="open"><![CDATA[// open stays]]></method>
    </script-data-set>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="QueryDS" id="11">
      <structure name="cachedMetaData"><list-property name="resultSet">${col('NAME', 'string', 1)}${col('PRICE', 'integer', 2)}</list-property></structure>
      <property name="dataSource">Shop</property>
      <xml-property name="queryText"><![CDATA[${query}]]></xml-property>
    </oda-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Page" id="2"/></page-setup>
  <body><table name="Orders" id="30"><property name="dataSet">MockOrdersDS</property><column id="31"/><detail><row id="32"><cell id="33"><data id="34"><property name="resultSetColumn">order_id</property></data></cell></row></detail></table></body>
</report>`;

describe('changing a data set from the sidebar dialog', { concurrency: false }, () => {
  let stack;
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-edit-data-set-'));
  const file = path.join(dir, 'edit.rptdesign');

  async function call(url, json) {
    const res = await stack.bridgeFetch(url, json === undefined ? {} : { method: 'POST', json });
    return { status: res.status, body: await res.json() };
  }
  async function ok(url, json) {
    const { status, body } = await call(url, json);
    assert.equal(status, 200, `${url}: ${JSON.stringify(body).slice(0, 500)}`);
    return body;
  }
  const open = async (query) => {
    writeFileSync(file, design(query));
    return ok('/api/open', { path: file });
  };
  const dataSet = async (id) => (await ok('/api/report')).dataSets.find((d) => d.id === id);

  before(async () => {
    stack = await startTestStack({ daemonPort: 4413, bridgePort: 4412, externalLevel: 'apply' });
    await open();
    await ok('/api/trust', {});
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  beforeEach(() => open());

  test('a script data set changes its name and columns, keeps its script and computed columns, and undoes in one step', async () => {
    await ok('/api/data/dataset/10/computed-column', { op: 'add', name: 'DOUBLE', dataType: 'integer', expression: 'row["order_id"] * 2' });
    const before = await ok('/api/report');
    const res = await ok('/api/data/dataset/10', {
      name: 'Orders',
      dataSource: 'Code',
      columns: [
        { name: 'order_id', dataType: 'integer' },
        { name: 'customer_name', dataType: 'string' },
        { name: 'total_amount', dataType: 'decimal' },
        { name: 'note', dataType: 'string' },
      ],
    });
    assert.equal(res.id, 10);
    assert.equal(res.report.undoLabel, 'Change Data Set');
    const changed = res.report.dataSets.find((d) => d.id === 10);
    assert.equal(changed.name, 'Orders');
    assert.deepEqual(changed.columns.map((c) => [c.name, c.dataType, c.isComputed]), [
      ['order_id', 'integer', false],
      ['customer_name', 'string', false],
      ['total_amount', 'decimal', false],
      ['note', 'string', false],
      ['DOUBLE', 'integer', true],
    ]);
    assert.deepEqual(changed.computedColumns.map((c) => c.name), ['DOUBLE']);
    assert.match(res.report.xml, /\/\/ open stays/);
    assert.match(res.report.xml, /<property name="dataSet">Orders<\/property>/);
    assert.ok(res.report.xml.includes('name="Orders"'));

    await ok('/api/undo', {});
    const back = await dataSet(10);
    assert.equal(back.name, 'MockOrdersDS');
    assert.deepEqual(back.columns.filter((c) => !c.isComputed).map((c) => [c.name, c.dataType]), [
      ['order_id', 'integer'],
      ['customer_name', 'string'],
      ['total_amount', 'decimal'],
    ]);
    assert.match((await ok('/api/report')).xml, /<property name="dataSet">MockOrdersDS<\/property>/);
    assert.notEqual(before.revision, res.report.revision);
  });

  test('a query with explicit columns changes without asking the database', async () => {
    const res = await ok('/api/data/dataset/11', {
      name: 'QueryDS',
      dataSource: 'Shop',
      queryText: 'SELECT 1 AS ONE',
      columns: [{ name: 'ONE', dataType: 'integer' }],
    });
    const changed = res.report.dataSets.find((d) => d.id === 11);
    assert.equal(changed.queryText, 'SELECT 1 AS ONE');
    assert.deepEqual(changed.columns.map((c) => [c.name, c.dataType]), [['ONE', 'integer']]);
  });

  test('a new query without columns reads them again', async () => {
    const res = await ok('/api/data/dataset/11', {
      name: 'QueryDS',
      dataSource: 'Shop',
      queryText: "SELECT * FROM (VALUES (7, 'Seven')) AS T(CODE, LABEL)",
    });
    const changed = res.report.dataSets.find((d) => d.id === 11);
    assert.equal(res.columnsError, undefined);
    assert.deepEqual(changed.columns.map((c) => [c.name, c.dataType]), [['CODE', 'integer'], ['LABEL', 'string']]);
  });

  test('a "?" query clears the old columns until its values are connected', async () => {
    const res = await ok('/api/data/dataset/11', {
      name: 'QueryDS',
      dataSource: 'Shop',
      queryText: 'SELECT * FROM (VALUES (7)) AS T(CODE) WHERE CODE = ?',
    });
    const changed = res.report.dataSets.find((d) => d.id === 11);
    assert.equal(changed.inputCount, 1);
    assert.deepEqual(changed.columns, []);
  });

  test('a query that changes the database is not run, and says so', async () => {
    const res = await ok('/api/data/dataset/11', {
      name: 'QueryDS',
      dataSource: 'Shop',
      queryText: 'CREATE TABLE SHOP.NOPE (ID INT)',
    });
    assert.match(res.columnsError, /changes the database/i);
    const changed = res.report.dataSets.find((d) => d.id === 11);
    assert.equal(changed.queryText, 'CREATE TABLE SHOP.NOPE (ID INT)');
    assert.deepEqual(changed.columns, []);
  });
});
