// The lists of report parameters: fixed values, values from a query, several answers, and lists that follow one another
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, describe, test } from 'node:test';
import { answered, keepParams, keptParams, startingParams } from '../../web/src/lib/preview.ts';
import { describeAction } from '../../server/ai-permissions.mjs';
import { ROOT_DIR, startTestStack } from './_harness.mjs';

const VERSION = '3.2.23';
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="${VERSION}" id="1">
  <data-sources>
    <oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Base" id="4">
      <property name="odaDriverClass">org.apache.derby.iapi.jdbc.AutoloadedDriver</property>
      <property name="odaURL">jdbc:derby:memory:lists;create=true</property>
    </oda-data-source>
  </data-sources>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label name="L" id="10"><text-property name="text">x</text-property></label></body>
</report>`;
const PLACES = "(VALUES ('FR','France',1,'Lyon'),('FR','France',2,'Paris'),('BE','Belgique',3,'Liège'),('BE','Belgique',4,'Namur'),('CI','Côte d''Ivoire',5,'Abidjan')) AS p(code, country, cid, city)";
const TABLE = (dataSet, column) => `<table name="T" id="50"><property name="dataSet">${dataSet}</property>
  <list-property name="boundDataColumns"><structure><property name="name">${column}</property><expression name="expression">dataSetRow["${column}"]</expression><property name="dataType">string</property></structure></list-property>
  <column id="51"/><detail><row id="52"><cell id="53"><data name="D" id="54"><property name="resultSetColumn">${column}</property></data></cell></row></detail></table>`;

test('the answers of the preview: several at once, and a new country empties the cities', () => {
  const group = { id: 9 };
  const params = [{ name: 'Pays', group }, { name: 'Ville', group, after: 'Pays' }, { name: 'Zones', multiple: true, defaultValues: ['a', 'b'] }];
  const start = startingParams(params, {}, false);
  assert.deepEqual(start, { Zones: ['a', 'b'] });
  const typed = answered(params, { ...start, Pays: 'FR', Ville: 'Paris' }, 'Pays', 'BE');
  assert.deepEqual(typed, { Pays: 'BE', Ville: '', Zones: ['a', 'b'] });
  assert.equal(answered(params, typed, 'Zones', []).Zones, '', 'nothing ticked is no answer');
  assert.equal(answered(params, { Pays: 'BE', Ville: 'x' }, 'Zones', ['a']).Ville, 'x');
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  keepParams('/r', params, { ...typed, Zones: ['a'] });
  assert.deepEqual(keptParams('/r', params), { Pays: 'BE', Zones: ['a'] });
  keepParams('/r', params, typed);
  assert.deepEqual(keptParams('/r', params), { Pays: 'BE' }, 'the default answers are not kept');
});

describe('Lists of report parameters', { timeout: 180_000 }, () => {
  let stack, dir, file;
  const call = async (method, url, json) => {
    const res = await stack.daemonFetch(url, { method, ...(json ? { json } : {}) });
    const body = await res.text();
    let data = null;
    try { data = JSON.parse(body); } catch { /* a page */ }
    return { status: res.status, body, data };
  };
  const post = (url, json = {}) => call('POST', url, json);
  const report = async () => (await call('GET', '/api/report')).data;
  const param = async (name) => (await report()).parameters.find((p) => p.name === name);
  const make = async (body) => {
    const res = await post('/api/data/parameter', body);
    assert.equal(res.status, 200, res.body);
    return res.data.id;
  };
  const query = async (name, queryText) => {
    const res = await post('/api/data/dataset', { kind: 'oda', name, dataSource: 'Base', queryText });
    assert.equal(res.status, 200, res.body);
    assert.equal(res.data.columnsError, undefined);
    return res.data.id;
  };
  const refused = async (url, body, code) => {
    const before = (await report()).xml;
    const res = await post(url, body);
    assert.equal(res.status, 409, `${JSON.stringify(body)} ${res.body.slice(0, 300)}`);
    assert.equal(res.data.code, code, res.data.error);
    assert.equal((await report()).xml, before, 'a refusal changes nothing');
  };
  const lists = async (params = {}) => {
    const res = await post('/api/data/parameter-choices', { params });
    assert.equal(res.status, 200, res.body);
    return res.data.lists;
  };
  const labels = (list) => list.choices.map((c) => c.label);
  const showing = async (dataSet, column) => {
    writeFileSync(file, (await report()).xml.replace(/<body>[\s\S]*<\/body>/, `<body>${TABLE(dataSet, column)}</body>`));
    assert.equal((await post('/api/open', { path: file })).status, 200);
  };
  const html = async (params) => {
    const res = await post('/api/render', { format: 'HTML', params });
    assert.equal(res.status, 200, res.body.slice(0, 400));
    return res.body;
  };

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-lists-'));
    file = path.join(dir, 'p.rptdesign');
    writeFileSync(file, XML);
    stack = await startTestStack({ daemonPort: 4592, bridgePort: 4593, externalLevel: 'apply' });
    assert.equal((await post('/api/open', { path: file })).status, 200);
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('a fixed list keeps its order, its texts and its default answer, in one undo step', async () => {
    await make({ name: 'Etat', promptText: 'Quel état ?', dataType: 'string', required: true, defaultValue: 'v', choices: [{ value: 'v', label: 'Validée' }, { value: 'b', label: 'Brouillon' }, { value: 'a' }] });
    const p = await param('Etat');
    assert.deepEqual(p.choices, [{ value: 'v', label: 'Validée' }, { value: 'b', label: 'Brouillon' }, { value: 'a', label: 'a' }]);
    assert.equal(p.defaultValue, 'v');
    assert.equal(p.list, undefined);
    await post('/api/undo');
    assert.equal((await report()).parameters.length, 0);
    await post('/api/redo');
    assert.equal((await param('Etat')).choices.length, 3);
  });

  test('a list read by a query is sorted by what is shown, unless the query gives an order', async () => {
    const rows = (values) => `(VALUES ${values}) AS v(CODE, NOM)`;
    await query('Melange', `SELECT CODE, NOM FROM ${rows("(1,'Zoé'),(2,'émile'),(3,'Fanny'),(4,'Alain')")}`);
    await query('Range', `SELECT CODE, NOM FROM ${rows("(1,'Zoé'),(2,'émile'),(3,'Fanny'),(4,'Alain')")} ORDER BY CODE DESC`);
    await query('Nombres', `SELECT CODE, NOM FROM ${rows("(10,'a'),(9,'b'),(100,'c')")}`);
    await make({ name: 'PMelange', dataType: 'integer', list: { dataSet: 'Melange', valueColumn: 'CODE', labelColumn: 'NOM' } });
    await make({ name: 'PRange', dataType: 'integer', list: { dataSet: 'Range', valueColumn: 'CODE', labelColumn: 'NOM' } });
    await make({ name: 'PNombres', dataType: 'integer', list: { dataSet: 'Nombres', valueColumn: 'CODE' } });
    const got = await lists();
    const of = (name) => labels(Array.isArray(got) ? got.find((l) => l.name === name) : got[name]);
    assert.deepEqual(of('PMelange'), ['Alain', 'émile', 'Fanny', 'Zoé']);
    assert.deepEqual(of('PRange'), ['Alain', 'Fanny', 'émile', 'Zoé']);
    assert.deepEqual(of('PNombres'), ['9', '10', '100']);
    for (let i = 0; i < 6; i++) await post('/api/undo');
  });

  test('a wrong fixed list is refused with its reason', async () => {
    const url = '/api/data/parameter';
    await refused(url, { name: 'X', dataType: 'string', choices: [] }, 'LIST_EMPTY');
    await refused(url, { name: 'X', dataType: 'string', choices: [{ value: ' ' }] }, 'CHOICE_EMPTY');
    await refused(url, { name: 'X', dataType: 'string', choices: [{ value: 'a' }, { value: 'a' }] }, 'CHOICE_TWICE');
    await refused(url, { name: 'X', dataType: 'integer', choices: [{ value: 'un' }] }, 'VALUE_BAD');
    await refused(url, { name: 'X', dataType: 'integer', choices: [{ value: '1' }], defaultValue: '2' }, 'DEFAULT_NOT_LISTED');
    await refused(url, { name: 'X', dataType: 'string', multiple: true }, 'MULTIPLE_LIST');
    await refused(url, { name: 'X', dataType: 'string', list: { dataSet: 'Rien', valueColumn: 'A' } }, 'NO_LIST_QUERY');
  });

  test('a list read by a query shows a text and gives a value, each once', async () => {
    await query('Pays', `SELECT code, country, city FROM ${PLACES}`);
    await refused('/api/data/parameter', { name: 'Pays', dataType: 'string', list: { dataSet: 'Pays', valueColumn: 'NON' } }, 'NO_LIST_COLUMN');
    await make({ name: 'Pays', promptText: 'Quel pays ?', dataType: 'string', required: true, defaultValue: 'FR', list: { dataSet: 'Pays', valueColumn: 'CODE', labelColumn: 'COUNTRY' } });
    assert.deepEqual((await param('Pays')).list, { dataSet: 'Pays', valueColumn: 'CODE', labelColumn: 'COUNTRY' });
    const { Pays, Etat } = await lists();
    assert.equal(Etat, undefined, 'a fixed list needs no query');
    assert.deepEqual(Pays.choices, [{ value: 'BE', label: 'Belgique' }, { value: 'CI', label: "Côte d'Ivoire" }, { value: 'FR', label: 'France' }]);
  });

  test('two lists of one query follow one another without any "?"', async () => {
    await make({ name: 'Ville', dataType: 'string', required: true, list: { dataSet: 'Pays', valueColumn: 'CITY', after: 'Pays' } });
    const ville = await param('Ville');
    assert.equal(ville.after, 'Pays');
    assert.equal(ville.group.cascading, true);
    assert.equal(ville.group.label, 'Pays > Ville');
    assert.deepEqual(labels((await lists({ Pays: 'BE' })).Ville), ['Liège', 'Namur']);
    assert.deepEqual(labels((await lists()).Ville), ['Lyon', 'Paris'], 'the default answer counts');
    const { xml } = await report();
    assert.match(xml, /<cascading-parameter-group name="Pays_Ville"/);
    assert.match(xml, /<property name="dataSetMode">single<\/property>/);
  });

  test('the first list of a chain cannot change in a way that breaks the next one', async () => {
    const { id } = await param('Pays');
    const url = `/api/data/parameter/${id}`;
    await refused(url, { multiple: true }, 'MULTIPLE_FOLLOWED');
    await refused(url, { choices: [{ value: 'FR' }] }, 'LIST_FOLLOWED');
    await refused(url, { list: null }, 'LIST_FOLLOWED');
    assert.equal((await post(url, { promptText: 'Dans quel pays ?' })).status, 200);
    assert.equal((await param('Pays')).promptText, 'Dans quel pays ?');
    assert.equal((await param('Pays')).defaultValue, 'FR');
  });

  test('a list is taken out of its chain, and put back', async () => {
    const { id } = await param('Ville');
    const out = await post(`/api/data/parameter/${id}`, { list: { dataSet: 'Pays', valueColumn: 'CITY' } });
    assert.equal(out.status, 200, out.body);
    assert.doesNotMatch(out.data.report.xml, /cascading-parameter-group/);
    assert.deepEqual(out.data.report.parameters.map((p) => p.name), ['Etat', 'Pays', 'Ville']);
    assert.equal(labels((await lists()).Ville).length, 5);
    await post('/api/undo');
    assert.equal((await param('Ville')).after, 'Pays');
  });

  let region;
  test('a list with a query of its own takes the answer before it in place of its "?"', async () => {
    region = await query('Villes', `SELECT cid, city FROM ${PLACES} WHERE code = ?`);
    await make({ name: 'Libre', dataType: 'string' });
    await refused('/api/data/parameter', { name: 'V2', dataType: 'integer', list: { dataSet: 'Villes', valueColumn: 'CID', after: 'Pays' } }, 'NO_LIST_COLUMN');
    const linked = await post(`/api/data/dataset/${region}/inputs`, { inputs: [{ position: 1, parameter: 'Pays' }] });
    assert.equal(linked.status, 200, linked.body);
    assert.deepEqual(linked.data.report.dataSets.find((d) => d.name === 'Villes').inputParameters, ['Pays']);
    const list = { dataSet: 'Villes', valueColumn: 'CID', labelColumn: 'CITY' };
    await refused('/api/data/parameter', { name: 'V2', dataType: 'integer', list }, 'LIST_WAITS');
    await refused('/api/data/parameter', { name: 'V2', dataType: 'integer', list: { ...list, after: 'Libre' } }, 'NO_LIST_BEFORE');
    await refused('/api/data/parameter', { name: 'V2', dataType: 'integer', list: { ...list, after: 'Pays' } }, 'LIST_MIXED');
    // Ville leaves the chain: Pays can then have a list with its own query
    const { id } = await param('Ville');
    assert.equal((await post(`/api/data/parameter/${id}`, { list: null, required: false })).status, 200);
    await make({ name: 'V2', dataType: 'integer', required: true, list: { ...list, after: 'Pays' } });
    assert.match((await report()).xml, /<property name="dataSetMode">multiple<\/property>/);
    assert.deepEqual((await lists({ Pays: 'BE' })).V2.choices, [{ value: '3', label: 'Liège' }, { value: '4', label: 'Namur' }]);
    assert.deepEqual(labels((await lists({ Pays: 'CI' })).V2), ['Abidjan']);
  });

  test('a third list depends on the second one', async () => {
    const id = await query('Rues', "SELECT s.name FROM (VALUES (3,'rue Neuve'),(4,'rue de Fer')) AS s(cid, name) WHERE s.cid = ?");
    await post(`/api/data/dataset/${id}/inputs`, { inputs: [{ position: 1, parameter: 'V2' }] });
    await make({ name: 'Rue', dataType: 'string', list: { dataSet: 'Rues', valueColumn: 'NAME', after: 'V2' } });
    assert.equal((await param('Rue')).group.label, 'Pays > V2 > Rue');
    assert.deepEqual(labels((await lists({ Pays: 'BE', V2: '4' })).Rue), ['rue de Fer']);
    const waiting = await lists({ Pays: 'BE' });
    assert.equal(waiting.Rue.waitsFor, 'V2');
    assert.deepEqual(waiting.Rue.choices, []);
  });

  test('the answers of linked lists reach the report', async () => {
    await showing('Villes', 'CITY');
    const page = await html({ Pays: 'BE', V2: '3' });
    assert.match(page, /Namur/);
    assert.doesNotMatch(page, /Paris/);
  });

  test('several answers: a "?" refuses them, a filter keeps their rows', async () => {
    const id = await query('Clients', `SELECT cid, city, code FROM ${PLACES}`);
    const waiting = await query('Attente', `SELECT city FROM ${PLACES} WHERE code = ?`);
    await make({ name: 'Zones', dataType: 'string', required: true, multiple: true, defaultValues: ['FR', 'CI'], list: { dataSet: 'Clients', valueColumn: 'CODE' } });
    const p = await param('Zones');
    assert.equal(p.multiple, true);
    assert.deepEqual(p.defaultValues, ['FR', 'CI']);
    await refused(`/api/data/dataset/${waiting}/inputs`, { inputs: [{ position: 1, parameter: 'Zones' }] }, 'MULTIPLE_MARK');
    const { id: pays } = await param('Etat');
    await post(`/api/data/dataset/${waiting}/inputs`, { inputs: [{ position: 1, parameter: 'Etat' }] });
    await refused(`/api/data/parameter/${pays}`, { multiple: true }, 'MULTIPLE_MARK');
    await refused(`/api/data/dataset/${id}/inputs`, { among: [{ column: 'NON', parameter: 'Zones' }] }, 'NO_LIST_COLUMN');

    // The list of answers must not be cut by the answers
    await refused(`/api/data/dataset/${id}/inputs`, { among: [{ column: 'CODE', parameter: 'Zones' }] }, 'LIST_ITSELF');
    const shown = await query('Lieux', `SELECT cid, city, code FROM ${PLACES}`);
    const kept = await post(`/api/data/dataset/${shown}/inputs`, { among: [{ column: 'CODE', parameter: 'Zones' }] });
    assert.equal(kept.status, 200, kept.body);
    assert.deepEqual((await call('GET', `/api/data/dataset/${shown}/inputs`)).data.among, [{ column: 'CODE', parameter: 'Zones' }]);
    await showing('Lieux', 'CITY');
    let page = await html({ Pays: 'BE', V2: '3', Zones: ['BE', 'CI'] });
    for (const city of ['Liège', 'Namur', 'Abidjan']) assert.match(page, new RegExp(city));
    assert.doesNotMatch(page, /Paris/);
    page = await html({ Pays: 'BE', V2: '3', Zones: ['FR'] });
    assert.match(page, /Paris/);
    assert.doesNotMatch(page, /Namur/);
    page = await html({ Pays: 'BE', V2: '3', Zones: 'CI' });
    assert.match(page, /Abidjan/, 'one text is one answer');
    page = await html({ Pays: 'BE', V2: '3' });
    assert.match(page, /Paris/);
    assert.match(page, /Abidjan/, 'the default answers count');
    assert.doesNotMatch(page, /Namur/);
    const pdf = await post('/api/render', { format: 'PDF', params: { Pays: 'BE', V2: '3', Zones: ['BE', 'CI'] } });
    assert.equal(pdf.status, 200);
    assert.match(pdf.body, /^%PDF/);
  });

  test('the rows of a query show the same answers', async () => {
    const { id } = (await report()).dataSets.find((d) => d.name === 'Lieux');
    const cities = async (params) => {
      const res = await post(`/api/data/dataset/${id}/preview`, { mode: 'live', params });
      assert.equal(res.status, 200, res.body.slice(0, 400));
      return res.data.rows.map((r) => (r.CITY ?? r[1]).trim());
    };
    assert.deepEqual(await cities({ Zones: ['BE'] }), ['Liège', 'Namur']);
    assert.deepEqual(await cities({}), ['Lyon', 'Paris', 'Abidjan']);
  });

  test('numbers work as several answers too', async () => {
    const id = await query('Numeros', `SELECT cid, city FROM ${PLACES}`);
    await make({ name: 'Nums', dataType: 'integer', multiple: true, choices: [{ value: '1' }, { value: '4' }, { value: '5' }], defaultValues: ['1'] });
    await post(`/api/data/dataset/${id}/inputs`, { among: [{ column: 'CID', parameter: 'Nums' }] });
    await showing('Numeros', 'CITY');
    const page = await html({ Pays: 'BE', V2: '3', Nums: ['4', '5'] });
    assert.match(page, /Namur/);
    assert.match(page, /Abidjan/);
    assert.doesNotMatch(page, /Lyon/);
  });

  test('a filter written by hand stays when the answers are no longer used', async () => {
    const { id } = (await report()).dataSets.find((d) => d.name === 'Numeros');
    const added = await post(`/api/element/${id}/structure`, { name: 'filter', action: 'add', item: { expr: 'row["CID"]', operator: 'gt', value1: '0' } });
    assert.equal(added.status, 200, added.body);
    const res = await post(`/api/data/dataset/${id}/inputs`, { among: [] });
    assert.equal(res.status, 200, res.body);
    assert.doesNotMatch(res.data.report.xml, /params\["Nums"\]/);
    assert.match(res.data.report.xml, /<property name="operator">gt<\/property>/);
    await post('/api/undo');
    assert.match((await report()).xml, /params\["Nums"\]/);
  });

  test('a renamed parameter or query is followed by its lists', async () => {
    const { id } = await param('Zones');
    assert.equal((await post(`/api/element/${id}/rename`, { name: 'Secteurs', agreed: true })).status, 200);
    assert.match((await report()).xml, /params\["Secteurs"\]\.value/);
    const ds = (await report()).dataSets.find((d) => d.name === 'Clients');
    assert.equal((await post(`/api/element/${ds.id}/rename`, { name: 'Clientes' })).status, 200);
    assert.equal((await param('Secteurs')).list.dataSet, 'Clientes');
    assert.equal((await lists()).Secteurs.choices.length, 3);
  });

  test('a query that fails says why, and the other lists still show', async () => {
    const made = await post('/api/data/dataset', { kind: 'oda', name: 'Cassee', dataSource: 'Base', queryText: 'SELECT a FROM nulle_part', columns: [{ name: 'A', dataType: 'string' }] });
    assert.equal(made.status, 200, made.body);
    const id = await make({ name: 'Casse', dataType: 'string', list: { dataSet: 'Cassee', valueColumn: 'A' } });
    const all = await lists();
    assert.match(all.Casse.error, /NULLE_PART/i);
    assert.equal(all.Pays.choices.length, 3);
    assert.equal((await call('DELETE', `/api/element/${id}`)).status, 200);
  });

  test('the AI makes lists, links them and filters a query with its own tools', async () => {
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
      await query('Tout', `SELECT code, country, city FROM ${PLACES}`);
      const list = { dataSet: 'Tout', valueColumn: 'CODE', labelColumn: 'COUNTRY' };
      const first = await use('birt_create_parameter', { name: 'IaPays', dataType: 'string', list });
      assert.equal(first.ok, true, JSON.stringify(first));
      const second = await use('birt_create_parameter', { name: 'IaVilles', dataType: 'string', multiple: true, list: { dataSet: 'Tout', valueColumn: 'CITY', after: 'IaPays' } });
      const places = await query('Lignes', `SELECT city FROM ${PLACES}`);
      assert.equal(second.ok, true, JSON.stringify(second));
      assert.equal((await use('birt_change_parameter', { id: first.id, promptText: 'Quel pays ?' })).ok, true);
      const state = (await use('birt_get_state', {})).parameters.find((p) => p.name === 'IaVilles');
      assert.deepEqual([state.multiple, state.list], [true, { dataSet: 'Tout', valueColumn: 'CITY', after: 'IaPays' }]);
      const linked = await use('birt_connect_query', { id: places, among: [{ column: 'CITY', parameter: 'IaVilles' }] });
      assert.deepEqual(linked.among, [{ column: 'CITY', parameter: 'IaVilles' }]);
      // Removing a filter or a list is asked to the user, adding one is an ordinary change
      const ctx = { report: await report(), element: async (n) => (await call('GET', `/api/element/${n}`)).data };
      const reasons = async (name, args) => (await describeAction(name, args, ctx)).reasons.map((r) => r.kind);
      assert.deepEqual(await reasons('birt_connect_query', { id: places, among: [{ column: 'CITY', parameter: 'IaVilles' }] }), []);
      assert.deepEqual(await reasons('birt_connect_query', { id: places, among: [] }), ['delete']);
      assert.deepEqual(await reasons('birt_change_parameter', { id: second.id, removeList: true }), ['delete']);
      assert.deepEqual(await reasons('birt_change_parameter', { id: second.id, required: true }), []);
      assert.equal((await post(`/api/data/parameter/${second.id}`, { list: null })).status, 200);
      const left = await param('IaVilles');
      assert.deepEqual([left.list, left.multiple, left.after], [undefined, undefined, undefined], 'several answers go with the list');
    } finally {
      child.kill();
    }
  });

  test('saved, the report keeps its version and its lists', async () => {
    assert.equal((await post('/api/save')).status, 200);
    const saved = readFileSync(file, 'utf8');
    assert.match(saved, new RegExp(`version="${VERSION.replaceAll('.', '\\.')}"`));
    assert.match(saved, /<property name="paramType">multi-value<\/property>/);
    assert.match(saved, /<property name="valueType">dynamic<\/property>/);
    const before = (await report()).parameters;
    assert.equal((await post('/api/open', { path: file })).status, 200);
    const again = (await report()).parameters;
    assert.deepEqual(again.map((p) => [p.name, p.after, p.list, p.choices, p.defaultValues]), before.map((p) => [p.name, p.after, p.list, p.choices, p.defaultValues]));
  });
});
