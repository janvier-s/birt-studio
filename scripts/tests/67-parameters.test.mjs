// Report parameters: create them, and give their value to the "?" of a query
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, describe, test } from 'node:test';
import { ROOT_DIR, startTestStack } from './_harness.mjs';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources>
    <oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Base" id="4">
      <property name="odaDriverClass">org.apache.derby.iapi.jdbc.AutoloadedDriver</property>
      <property name="odaURL">jdbc:derby:memory:params;create=true</property>
    </oda-data-source>
  </data-sources>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label name="L" id="10"><text-property name="text">x</text-property></label></body>
</report>`;
const ORDERS = "SELECT o.id, o.ref FROM (VALUES (1,'CMD-A'),(2,'CMD-B')) AS o(id, ref) WHERE o.id = ?";
const LINES = "SELECT l.item FROM (VALUES (1,'vis'),(2,'clou'),(2,'écrou')) AS l(oid, item) WHERE l.oid = ? AND l.item <> '?'";

describe('Report parameters', { timeout: 120_000 }, () => {
  let stack, dir, file;
  const call = async (method, url, json) => {
    const res = await stack.daemonFetch(url, { method, ...(json ? { json } : {}) });
    const body = await res.text();
    let data = null;
    try { data = JSON.parse(body); } catch { /* a PDF */ }
    return { status: res.status, body, data };
  };
  const post = (url, json = {}) => call('POST', url, json);
  const report = async () => (await call('GET', '/api/report')).data;

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-param-'));
    file = path.join(dir, 'p.rptdesign');
    writeFileSync(file, XML);
    stack = await startTestStack({ daemonPort: 4492, bridgePort: 4493, externalLevel: 'apply' });
    assert.equal((await post('/api/open', { path: file })).status, 200);
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  let orderParam, orders, lines;

  test('a parameter is created with all its answers, in one undo step', async () => {
    const res = await post('/api/data/parameter', { name: 'OrderId', promptText: 'Commande', dataType: 'integer', required: true, hidden: false, defaultValue: '2' });
    assert.equal(res.status, 200, res.body);
    orderParam = res.data.id;
    const p = res.data.report.parameters.find((x) => x.id === orderParam);
    assert.deepEqual([p.name, p.promptText, p.dataType, p.isRequired, p.defaultValue], ['OrderId', 'Commande', 'integer', true, '2']);
    assert.match((await report()).xml, /<scalar-parameter name="OrderId"/);
    const undone = await post('/api/undo');
    assert.equal(undone.status, 200);
    let snap = await report();
    assert.equal(snap.parameters.length, 0);
    assert.equal(snap.canUndo, false);
    await post('/api/redo');
    snap = await report();
    orderParam = snap.parameters[0].id;
  });

  test('a name that is taken, a wrong name and a wrong value are refused', async () => {
    for (const [body, code] of [
      [{ name: 'orderid', dataType: 'string' }, 'NAME_TAKEN'],
      [{ name: ' ', dataType: 'string' }, 'NAME_EMPTY'],
      [{ name: 'A.b', dataType: 'string' }, 'NAME_BAD'],
      [{ name: 'N', dataType: 'integer', defaultValue: 'deux' }, 'VALUE_BAD'],
      [{ name: 'D', dataType: 'date', defaultValue: '2026-02-31' }, 'VALUE_BAD'],
      [{ name: 'B', dataType: 'boolean', defaultValue: 'oui' }, 'VALUE_BAD'],
      [{ name: 'T', dataType: 'color' }, 'TYPE_BAD'],
    ]) {
      const res = await post('/api/data/parameter', body);
      assert.equal(res.status, 409, `${JSON.stringify(body)} ${res.body}`);
      assert.equal(res.data.code, code);
    }
    assert.equal((await report()).parameters.length, 1);
  });

  test('a query says how many values it waits for', async () => {
    const made = await post('/api/data/dataset', { kind: 'oda', name: 'Commandes', dataSource: 'Base', queryText: ORDERS });
    assert.equal(made.status, 200, made.body);
    orders = made.data.id;
    assert.equal(made.data.report.dataSets[0].missingInputs, 1);
    const seen = await call('GET', `/api/data/dataset/${orders}/inputs`);
    assert.equal(seen.status, 200, seen.body);
    assert.equal(seen.data.inputs.length, 1);
    assert.equal(seen.data.inputs[0].position, 1);
    assert.equal(seen.data.inputs[0].parameter ?? null, null);
  });

  test('a parameter given to the query reads its columns and filters it, in one undo step', async () => {
    const res = await post(`/api/data/dataset/${orders}/inputs`, { inputs: [{ position: 1, parameter: 'OrderId' }] });
    assert.equal(res.status, 200, res.body);
    assert.equal(res.data.columnsError, undefined);
    const ds = res.data.report.dataSets[0];
    assert.equal(ds.missingInputs, 0);
    assert.deepEqual(ds.columns.map((c) => c.name), ['ID', 'REF']);
    await post('/api/undo');
    let back = (await report()).dataSets[0];
    assert.equal(back.missingInputs, 1);
    assert.equal(back.columns.length, 0);
    await post('/api/redo');
    const preview = await post(`/api/data/dataset/${orders}/preview`, { mode: 'live' });
    assert.deepEqual(preview.data.rows.map((r) => r.REF ?? r[1]), ['CMD-B'], preview.body.slice(0, 300));
    const other = await post(`/api/data/dataset/${orders}/preview`, { mode: 'live', params: { OrderId: 1 } });
    assert.deepEqual(other.data.rows.map((r) => r.REF ?? r[1]), ['CMD-A'], other.body.slice(0, 300));
  });

  test('a table inside a table gives the column of its row', async () => {
    const made = await post('/api/data/dataset', { kind: 'oda', name: 'Lignes', dataSource: 'Base', queryText: LINES });
    lines = made.data.id;
    assert.equal(made.data.report.dataSets[1].missingInputs, 1, 'a "?" in quotes is text');
    // No table shows this query yet
    const early = await post(`/api/data/dataset/${lines}/inputs`, { inputs: [{ position: 1, column: 'ID' }] });
    assert.equal(early.status, 409);
    assert.equal(early.data.code, 'NO_ROW');
    const xml = (await report()).xml.replace(/<body>[\s\S]*<\/body>/, `<body>
      <table name="Dehors" id="50"><property name="dataSet">Commandes</property>
        <list-property name="boundDataColumns">
          <structure><property name="name">ID</property><expression name="expression">dataSetRow["ID"]</expression><property name="dataType">integer</property></structure>
        </list-property><column id="51"/>
        <detail><row id="52"><cell id="53">
          <table name="Dedans" id="60"><property name="dataSet">Lignes</property>
            <list-property name="boundDataColumns">
              <structure><property name="name">ITEM</property><expression name="expression">dataSetRow["ITEM"]</expression><property name="dataType">string</property></structure>
            </list-property><column id="61"/>
            <detail><row id="62"><cell id="63"><data name="Article" id="64"><property name="resultSetColumn">ITEM</property></data></cell></row></detail>
          </table></cell></row></detail>
      </table></body>`);
    writeFileSync(file, xml);
    assert.equal((await post('/api/open', { path: file })).status, 200);
    lines = (await report()).dataSets.find((d) => d.name === 'Lignes').id;
    const seen = await call('GET', `/api/data/dataset/${lines}/inputs`);
    assert.deepEqual(seen.data.columns.map((c) => c.name), ['ID']);
    const bad = await post(`/api/data/dataset/${lines}/inputs`, { inputs: [{ position: 1, column: 'NOPE' }] });
    assert.equal(bad.data.code, 'NO_COLUMN');
    const res = await post(`/api/data/dataset/${lines}/inputs`, { inputs: [{ position: 1, column: 'ID' }] });
    assert.equal(res.status, 200, res.body);
    const again = await call('GET', `/api/data/dataset/${lines}/inputs`);
    assert.equal(again.data.inputs[0].column, 'ID');
    const html = await post('/api/render', { format: 'HTML', params: { OrderId: 2 } });
    assert.equal(html.status, 200, html.body.slice(0, 300));
    assert.match(html.body, /clou/);
    assert.match(html.body, /écrou/);
    assert.doesNotMatch(html.body, />vis</);
  });

  test('going back to a parameter removes the column', async () => {
    const res = await post(`/api/data/dataset/${lines}/inputs`, { inputs: [{ position: 1, parameter: 'OrderId' }] });
    assert.equal(res.status, 200, res.body);
    assert.doesNotMatch(res.data.report.xml, /paramBindings/);
    const html = await post('/api/render', { format: 'HTML', params: { OrderId: 1 } });
    assert.match(html.body, />vis</);
    assert.equal((await post(`/api/data/dataset/${lines}/inputs`, { inputs: [{ position: 1, parameter: 'Absent' }] })).data.code, 'NO_PARAMETER');
    assert.equal((await post(`/api/data/dataset/${lines}/inputs`, { inputs: [{ position: 2, parameter: 'OrderId' }] })).data.code, 'NO_INPUT');
  });

  test('a parameter that a query uses is not deleted without a question', async () => {
    const p = (await report()).parameters[0];
    const res = await call('DELETE', `/api/element/${p.id}`);
    assert.equal(res.status, 409);
    assert.equal(res.data.code, 'IN_USE');
  });

  test('what was saved opens again the same', async () => {
    assert.equal((await post('/api/save')).status, 200);
    const saved = readFileSync(file, 'utf8');
    assert.match(saved, /<property name="paramName">OrderId<\/property>/);
    assert.equal((await post('/api/open', { path: file })).status, 200);
    assert.equal((await report()).dataSets.every((d) => d.missingInputs === 0), true);
  });

  test('the AI creates a parameter and connects a query with its own tools', async () => {
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs')], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: { ...process.env, BIRT_DAEMON_URL: stack.daemonUrl, BIRT_BRIDGE_URL: stack.bridgeUrl },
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
    const use = async (name, args) => JSON.parse((await rpc('tools/call', { name, arguments: args })).content[0].text);
    try {
      await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
      assert.equal((await use('birt_create_parameter', { name: 'Autre', dataType: 'integer', defaultValue: '1' })).ok, true);
      const id = (await report()).dataSets.find((d) => d.name === 'Commandes').id;
      assert.equal((await use('birt_connect_query', { id })).inputs[0].parameter, 'OrderId');
      assert.equal((await use('birt_connect_query', { id, inputs: [{ position: 1, parameter: 'Autre' }] })).inputs[0].parameter, 'Autre');
    } finally {
      child.kill();
    }
  });
});
