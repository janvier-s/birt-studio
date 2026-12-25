// Safety and reading of Axelor-like reports: writing queries, used names, copies between reports, translated labels.
// Made-up reports only. The database address is a closed port: nothing connects.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const lib = (name) => import(`../../web/src/lib/${name}.ts`);

const report = ({ query = 'select id, name from orders where day &lt; ?', dataSet = 'Orders', extra = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <simple-property-list name="includeResource"><value>texts</value><value>texts_fr</value></simple-property-list>
  <parameters>
    <scalar-parameter name="lastDay" id="50"><property name="dataType">string</property><property name="controlType">text-box</property></scalar-parameter>
    <scalar-parameter name="unused" id="51"><property name="dataType">string</property><property name="controlType">text-box</property></scalar-parameter>
  </parameters>
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Shop" id="60">
    <property name="odaDriverClass">org.postgresql.Driver</property>
    <property name="odaURL">jdbc:postgresql://127.0.0.1:9/nothing</property>
  </oda-data-source></data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="${dataSet}" id="70">
      <list-property name="parameters"><structure>
        <property name="name">p1</property><property name="paramName">lastDay</property><property name="dataType">string</property>
        <property name="position">1</property><property name="isInput">true</property><property name="isOutput">false</property>
      </structure></list-property>
      <property name="dataSource">Shop</property>
      <xml-property name="queryText">${query}</xml-property>
    </oda-data-set>
  </data-sets>
  <cubes><tabular-cube name="Sales" id="80"><property name="dataSet">${dataSet}</property></tabular-cube></cubes>
  <page-setup><simple-master-page name="First" id="2"/><simple-master-page name="Second" id="3"/></page-setup>
  <body>
    <label id="10"><text-property name="text">Hello</text-property></label>
    <text id="11">
      <property name="dataSet">${dataSet}</property>
      <list-property name="paramBindings"><structure>
        <property name="paramName">p1</property>
        <simple-property-list name="expression"><value type="javascript">'Invoice.paymentCondition'</value></simple-property-list>
      </structure></list-property>
      <property name="contentType">html</property>
      <text-property name="content">&lt;VALUE-OF&gt;row["translation"]&lt;/VALUE-OF&gt; :</text-property>
    </text>
    <text-data id="12"><expression name="valueExpr">params["lastDay"].value + " (lastDay)"</expression></text-data>
    <extended-item extensionName="Crosstab" name="Totals" id="40">
      <property name="cube">Sales</property>
      <property name="header"><extended-item extensionName="CrosstabCell" id="41">
        <property name="content"><label id="42"><text-property name="text">In the crosstab</text-property></label></property>
      </extended-item></property>
    </extended-item>${extra}
  </body>
</report>`;

let stack;
let dir;
const daemon = async (url, body, method = body ? 'POST' : 'GET') => {
  const res = await stack.daemonFetch(url, { method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  return { status: res.status, data: res.headers.get('content-type')?.includes('json') ? await res.json() : null };
};
const open = async (name, xml) => {
  const file = path.join(dir, `${name}.rptdesign`);
  writeFileSync(file, xml);
  const { status, data } = await daemon('/api/open', { path: file });
  assert.equal(status, 200, JSON.stringify(data));
  return data;
};
const now = async () => (await daemon('/api/report')).data;
const walk = (nodes, seen = []) => {
  for (const node of nodes || []) {
    seen.push(node);
    for (const slot of node.slots || []) walk(slot.children, seen);
  }
  return seen;
};

before(async () => {
  stack = await startTestStack({ daemonPort: 4391, bridgePort: 4392 });
  dir = mkdtempSync(path.join(os.tmpdir(), 'birt-axelor-'));
});
beforeEach(() => open('report', report()));
after(async () => {
  await stack?.stop();
  rmSync(dir, { recursive: true, force: true });
});

test('a report that changes the database is rendered only for the queries that were shown', async () => {
  await open('writes', report({ query: 'DROP FUNCTION IF EXISTS f(bigint); select 1' }));
  const asked = await daemon('/api/render', { format: 'PDF' });
  assert.equal(asked.status, 409);
  assert.equal(asked.data.code, 'DDL_BLOCKED');
  const { mark, queries } = asked.data.detail;
  assert.deepEqual(queries.map((q) => [q.name, q.source]), [['Orders', 'Shop']]);
  assert.match(queries[0].text, /DROP FUNCTION/);
  assert.notEqual((await daemon('/api/render', { format: 'PDF', acceptWrites: mark })).data?.code, 'DDL_BLOCKED');

  await daemon('/api/element/70/property', { name: 'queryText', value: 'DROP TABLE orders' });
  assert.equal((await daemon('/api/render', { format: 'PDF', acceptWrites: mark })).data.code, 'DDL_BLOCKED', 'the queries changed after the answer');
});

test('a parameter is renamed with its uses, after a yes', async () => {
  const before = (await now()).xml;
  for (const [url, body] of [['rename', { name: 'untilDay' }], ['property', { name: 'name', value: 'untilDay' }]]) {
    const asked = await daemon(`/api/element/50/${url}`, body);
    assert.equal(asked.data.code, 'PARAM_NAME');
    assert.equal((await now()).xml, before);
    assert.equal((await daemon(`/api/element/50/${url}`, { ...body, agreed: true })).status, 200);
    const { xml } = await now();
    assert.ok(xml.includes('params["untilDay"].value + " (lastDay)"'), 'the code, not the words');
    assert.ok(xml.includes('<property name="paramName">untilDay</property>'));
    await daemon('/api/undo', {});
    assert.equal((await now()).xml, before, 'one undo');
  }
});

test('what is in use is deleted only after a yes', async () => {
  for (const [id, name] of [[50, 'lastDay'], [60, 'Shop'], [70, 'Orders'], [80, 'Sales']]) {
    const asked = await daemon(`/api/element/${id}`, null, 'DELETE');
    assert.equal(asked.data.code, 'IN_USE', name);
    assert.equal(asked.data.detail.name, name);
    assert.ok(asked.data.detail.ids.length > 0);
  }
  assert.equal((await daemon('/api/element/51', null, 'DELETE')).status, 200, 'an unused one goes at once');
  assert.equal((await daemon('/api/element/50?agreed=1', null, 'DELETE')).status, 200);
});

test('a crosstab keeps its parts, and shows what is in it', async () => {
  const { data } = await daemon('/api/element/40');
  assert.ok(!data.properties.some((p) => ['rows', 'columns', 'measures', 'header'].includes(p.name)));
  assert.notEqual((await daemon('/api/element/40/property', { name: 'header', value: 'x' })).status, 200);
  const snap = await now();
  assert.deepEqual(snap.cubes.map((c) => [c.name, c.dataSet]), [['Sales', 'Orders']]);
  const inside = walk(snap.body).find((n) => n.id === 42);
  assert.equal(inside.fixed, true);
  assert.notEqual((await daemon('/api/element/42/move', { targetParentId: 1, targetSlotName: 'body' })).status, 200);
});

test('a copy goes to another report only when that report has what it needs', async () => {
  const label = (await daemon('/api/element/10/copy', {})).data.copyId;
  await open('other', report({ dataSet: 'Others' }));
  const pasted = await daemon('/api/paste', { copyId: label, targetParentId: 1 });
  assert.equal(pasted.status, 200);
  assert.equal(walk(pasted.data.report.body).find((n) => n.id === pasted.data.newId).text, 'Hello');

  await open('report', report());
  const text = (await daemon('/api/element/11/copy', {})).data.copyId;
  const { xml } = await open('other', report({ dataSet: 'Others' }));
  const refused = await daemon('/api/paste', { copyId: text, targetParentId: 1 });
  assert.equal(refused.data.code, 'PASTE_MISSING');
  assert.deepEqual(refused.data.detail.dataSet, ['Orders']);
  assert.equal((await now()).xml, xml);
  assert.equal((await daemon('/api/paste', { copyId: 'old', targetParentId: 1 })).data.code, 'COPY_GONE');
});

test('no columns are made up, and several resource files stay several', async () => {
  const { data } = await daemon('/api/data/dataset/70/preview', { mode: 'mock' });
  assert.deepEqual([data.ok, data.columns, data.rows, data.warnings], [true, [], [], []]);
  const names = async () => (await now()).xml.match(/name="includeResource">([\s\S]*?)<\/simple/)[1].match(/<value>.*?<\/value>/g);
  await daemon('/api/element/1/property', { name: 'includeResource', value: 'texts; texts_en' });
  assert.deepEqual(await names(), ['<value>texts</value>', '<value>texts_en</value>']);
});

test('the structure shows the key of a translated label', async () => {
  const { shownText, translationKey } = await lib('canvas');
  const { firstContent } = await lib('element-name');
  const node = walk((await now()).body).find((n) => n.id === 11);
  assert.equal(translationKey(node), 'Invoice.paymentCondition');
  assert.equal(shownText(node), 'paymentCondition :');
  assert.equal(firstContent({ slots: [{ children: [node] }] }), 'paymentCondition :');
  assert.equal(translationKey({ ...node, text: 'row["name"]' }), null);
});

test('a database is reached only after the user asked, files and samples are not one', async () => {
  const { agreeToConnect, databasesOf, isDatabase, mayConnect, readsDatabase } = await lib('database');
  const snap = await now();
  const databases = databasesOf(snap);
  assert.equal(databases.length, 1);
  assert.equal(readsDatabase(snap, snap.dataSets[0]), true);
  assert.equal(mayConnect(snap.path, databases), false);
  agreeToConnect(snap.path, databases);
  assert.equal(mayConnect(snap.path, databases), true);
  assert.equal(mayConnect(snap.path, ['Shop jdbc:postgresql://elsewhere/x']), false, 'another address asks again');
  assert.equal(mayConnect('/other', databases), false);
  assert.equal(isDatabase({ extensionId: 'org.eclipse.datatools.connectivity.oda.flatfile' }), false);
  const jdbc = 'org.eclipse.birt.report.data.oda.jdbc';
  assert.equal(isDatabase({ extensionId: jdbc, odaURL: 'jdbc:classicmodels:sampledb' }), false);
  assert.equal(isDatabase({ extensionId: jdbc, odaURL: 'jdbc:classicmodels:sampledb', hasPropertyBindings: true }), true);
});

test('typed parameter values are kept, passwords are not', async () => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  try {
    const { keepParams, keptParams } = await lib('preview');
    const params = [{ name: 'day' }, { name: 'DbPassword' }, { name: 'pin', concealed: true }, { name: 'lang', defaultValue: 'fr' }];
    keepParams('/a', params, { day: '1', DbPassword: 'secret', pin: 'secret', lang: 'fr' });
    assert.ok(![...kept.values()].join().includes('secret'));
    assert.deepEqual(keptParams('/a', params), { day: '1' });
    assert.deepEqual(keptParams('/b', params), {});
    assert.deepEqual(keptParams('/a', [{ name: 'day', concealed: true }]), {});
  } finally {
    delete globalThis.localStorage;
  }
});

test('the texts exist in both languages, with the same parts to fill in', async () => {
  const { SAFETY_TEXT } = await lib('safety-text');
  const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[at + k, v]] : flat(v, `${at}${k}.`)));
  const fr = new Map(flat(SAFETY_TEXT.fr));
  for (const [key, text] of flat(SAFETY_TEXT.en)) {
    assert.deepEqual((fr.get(key).match(/\{\w+\}/g) || []).sort(), (text.match(/\{\w+\}/g) || []).sort(), key);
  }
});
