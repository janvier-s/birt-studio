// Saved connections: chosen for a report, given to its runs, never written in it, and the password never shown.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startTestStack } from './_harness.mjs';
import { createGate } from '../../server/ai-gate.mjs';
import { createConnections } from '../../server/connections.mjs';
import { TOOLS } from '../../server/mcp-stdio.mjs';

const DERBY = 'org.apache.derby.iapi.jdbc.AutoloadedDriver';
const PASSWORD = 'very-secret-1';
const profile = (more = {}) => ({ name: 'Démo', driver: DERBY, url: 'jdbc:derby:memory:saved;create=true', user: 'app', password: PASSWORD, ...more });

describe('The file of the saved connections', () => {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-conn-')));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'connections.json');
  const all = createConnections(file);

  test('keeps the password for itself, in a file of the user only', () => {
    const saved = all.save(profile());
    assert.equal(saved.hasPassword, true);
    assert.ok(!JSON.stringify([saved, all.list('/r')]).includes(PASSWORD));
    if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
    // Saved again without a password: it stays. An empty one removes it
    all.save({ ...saved, name: 'Démo 2' });
    assert.equal(all.login({ id: saved.id }).odaPassword, PASSWORD);
    assert.equal(all.save({ ...saved, password: '' }).hasPassword, false);
    all.remove(saved.id);
  });

  test('refuses what cannot work', () => {
    assert.throws(() => all.save(profile({ name: ' ' })), { code: 'NAME' });
    assert.throws(() => all.save(profile({ url: 'postgres://x' })), { code: 'ADDRESS' });
    const one = all.save(profile());
    assert.throws(() => all.save(profile({ name: 'DÉMO' })), { code: 'NAME_TAKEN' });
    assert.throws(() => all.choose('/r', 'nothing'), { code: 'UNKNOWN' });
    all.remove(one.id);
  });

  test('the right to write: asked by default, given to the page, to the AI only when said', () => {
    const { id } = all.save(profile({ writes: 'nonsense', aiWrites: true }));
    all.choose('/r', id);
    const run = (who, body = {}) => all.withConnection('/api/render', body, '/r', who);
    assert.equal(run('page').allowDdl, undefined);
    assert.equal(run('page', { acceptWrites: 'm' }).acceptWrites, 'm');
    assert.equal(all.aiMayWrite('/r'), false);
    all.save(profile({ id, writes: 'allow' }));
    assert.equal(run('page').allowDdl, true);
    assert.equal(run('ai').allowDdl, undefined);
    assert.equal(all.aiMayWrite('/r'), false);
    all.save(profile({ id, writes: 'allow', aiWrites: true }));
    assert.equal(all.aiMayWrite('/r'), true);
    all.save(profile({ id, writes: 'never', aiWrites: true }));
    assert.equal(all.aiMayWrite('/r'), false);
    const locked = run('page', { allowDdl: true, acceptWrites: 'm' });
    assert.deepEqual([locked.allowDdl, locked.acceptWrites, locked.connection.readOnly], [undefined, undefined, true]);
    // Only for the chosen report, only for a run, and never one that the request brings
    assert.equal(all.withConnection('/api/render', { connection: { url: 'x' } }, '/other', 'ai').connection, undefined);
    assert.equal(all.withConnection('/api/save', {}, '/r', 'page').connection, undefined);
    all.remove(id);
    assert.equal(all.list('/r').chosen, null);
  });

  test('a damaged file is told, not replaced', () => {
    writeFileSync(file, '{ half');
    assert.throws(() => all.save(profile()), { code: 'DAMAGED' });
    assert.equal(readFileSync(file, 'utf8'), '{ half');
  });
});

describe('The AI and SQL that writes', () => {
  /** What happens to the preview of a data set that writes: the question asked, and what ran */
  async function preview({ mayWrite, mode = 'report', careful = false }) {
    const ran = [];
    let asked = 0;
    const gate = createGate({
      tools: TOOLS, mayWrite: () => mayWrite,
      run: async (name, args) => { ran.push(args); return { ok: true }; },
      report: async () => ({ path: '/r', xml: '<a/>', undoLabel: '', dataSources: [], dataSets: [{ id: 3, name: 'W', dataSource: 'S', queryText: 'delete from t' }] }),
      element: async (id) => ({ id, type: 'OdaDataSet', name: 'W', properties: [] }), selected: async () => null, workspace: async () => '/',
      settings: () => ({ reportLevel: 'ask', externalLevel: 'ask', appMode: false }),
    });
    const turn = gate.open({ mode, careful, waitMs: 300, emit: (type, data) => { if (type === 'approval') { asked++; gate.answer(data.id, 'refuse'); } } });
    await gate.call(turn.key, 'birt_preview_data', { id: 3 }).catch(() => {});
    return { asked, ran: ran.map((args) => args.allowDdl) };
  }

  test('asks, unless the user allowed the AI too for this connection', async () => {
    assert.deepEqual(await preview({ mayWrite: false }), { asked: 1, ran: [] });
    assert.deepEqual(await preview({ mayWrite: true }), { asked: 0, ran: [true] });
  });

  test('a program outside and an answer that read the web always ask', async () => {
    assert.deepEqual((await preview({ mayWrite: true, mode: 'external' })).ran, []);
    assert.deepEqual((await preview({ mayWrite: true, careful: true })).ran, []);
  });
});

const design = (query) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
    <list-property name="propertyBindings">
        <structure><property name="name">odaURL</property><property name="id">20</property><expression name="value" type="javascript">params["DBName"].value</expression></structure>
        <structure><property name="name">odaDriverClass</property><property name="id">20</property><expression name="value" type="javascript">params["DefaultDriver"].value</expression></structure>
    </list-property>
    <parameters>${['DBName', 'DefaultDriver'].map((name, i) => `
        <scalar-parameter name="${name}" id="${10 + i}"><property name="valueType">static</property><property name="dataType">string</property><property name="isRequired">true</property><property name="controlType">text-box</property></scalar-parameter>`).join('')}
    </parameters>
    <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Source" id="20"><property name="odaDriverClass">no.such.Driver</property><property name="odaURL">jdbc:nowhere</property></oda-data-source></data-sources>
    <data-sets><oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Set" id="21">
        <list-property name="resultSet"><structure><property name="position">1</property><property name="name">WORD</property><property name="nativeName">WORD</property><property name="dataType">string</property></structure></list-property>
        <property name="dataSource">Source</property><xml-property name="queryText"><![CDATA[${query}]]></xml-property></oda-data-set></data-sets>
    <page-setup><simple-master-page name="Page" id="2"/></page-setup>
    <body><table id="30"><property name="dataSet">Set</property>
        <list-property name="boundDataColumns"><structure><property name="name">WORD</property><expression name="expression" type="javascript">dataSetRow["WORD"]</expression><property name="dataType">string</property></structure></list-property>
        <column id="31"/><detail><row id="32"><cell id="33"><data id="34"><property name="resultSetColumn">WORD</property></data></cell></row></detail></table></body>
</report>`;
const READS = "select 'from-the-chosen-database' as WORD from sysibm.sysdummy1";

describe('A report with a saved connection', () => {
  let stack;
  let dir;
  let file;
  const call = async (route, method = 'GET', json) => {
    const res = await stack.bridgeFetch(route, { method, ...(json && { json }) });
    const text = await res.text();
    return { status: res.status, text, data: text.startsWith('{') ? JSON.parse(text) : null, errors: decodeURIComponent(res.headers.get('x-render-errors') ?? '') };
  };
  const open = async (query) => {
    writeFileSync(file, design(query));
    assert.equal((await call('/api/open', 'POST', { path: file })).status, 200);
  };
  const render = () => call('/api/render', 'POST', { format: 'HTML', params: {} });
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-conn-app-')));
    file = path.join(dir, 'axelor.rptdesign');
    stack = await startTestStack({ daemonPort: 4278, bridgePort: 4279 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('uses it in the page and in the data preview, and keeps its own address in the file', async () => {
    await open(READS);
    assert.notEqual((await render()).status, 200);
    const { data } = await call('/api/connections', 'POST', profile());
    assert.equal((await call('/api/connections/test', 'POST', { id: data.connection.id })).data.connected, true);
    assert.equal((await call('/api/connections/choose', 'POST', { id: data.connection.id })).data.chosen, data.connection.id);
    const page = await render();
    assert.equal(page.status, 200, page.text.slice(0, 400));
    assert.equal(page.errors, '');
    assert.match(page.text, /from-the-chosen-database/);
    const preview = await call('/api/data/dataset/21/preview', 'POST', { mode: 'live' });
    assert.match(preview.text, /from-the-chosen-database/);
    for (const route of ['/api/report', '/api/connections']) assert.ok(!(await call(route)).text.includes(PASSWORD));
    const xml = (await call('/api/report')).data.xml;
    assert.match(xml, /jdbc:nowhere/);
    assert.match(xml, /params\["DBName"\]/);
    // Back to its own address
    await call('/api/connections/choose', 'POST', { id: null });
    assert.notEqual((await render()).status, 200);
  });

  test('SQL that writes: asked, refused or done, as the connection says', async () => {
    await open('create table made_by_report (n int)');
    const { connections } = (await call('/api/connections')).data;
    const [c] = connections;
    await call('/api/connections/choose', 'POST', { id: c.id });
    assert.equal((await render()).data.code, 'DDL_BLOCKED');
    await call('/api/connections', 'POST', { ...c, writes: 'never' });
    assert.equal((await render()).data.code, 'READ_ONLY_CONNECTION');
    assert.equal((await call('/api/data/dataset/21/preview', 'POST', { mode: 'live', allowDdl: true })).data.code, 'READ_ONLY_CONNECTION');
    await call('/api/connections', 'POST', { ...c, writes: 'allow' });
    const done = await render();
    assert.ok(!['DDL_BLOCKED', 'READ_ONLY_CONNECTION'].includes(done.data?.code), done.text.slice(0, 300));
  });
});
