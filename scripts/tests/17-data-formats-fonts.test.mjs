import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { startTestStack } from './_harness.mjs';
import { queryReason } from '../../web/src/lib/data-text.ts';
import { unknownNames } from '../../web/src/lib/expression.ts';
import { canvasFont, missingFont, printedFont, setPrintable } from '../../web/src/lib/font-names.ts';
import { formatEntry } from '../../web/src/lib/value-format.ts';

const EMPTY_REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.26" id="1">
  <property name="units">in</property>
  <page-setup><simple-master-page name="Page" id="2"><property name="type">a4</property></simple-master-page></page-setup>
  <body/>
</report>`;
const LIBRARY = `<?xml version="1.0" encoding="UTF-8"?>
<library xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.26" id="1"><property name="units">in</property></library>`;
const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const QUERY = 'select PRODUCTNAME, BUYPRICE from CLASSICMODELS.PRODUCTS fetch first 2 rows only';

test('the canvas uses the font of the PDF, and a missing one is named', () => {
  setPrintable(null);
  assert.equal(missingFont('Nope'), null, 'nothing is said before the list of fonts is known');
  setPrintable(['Arial', 'Courier New']);
  assert.equal(printedFont('"Courier New"'), 'Courier New');
  assert.equal(printedFont('Nope, arial'), 'arial');
  assert.equal(printedFont('Nope'), 'Times');
  assert.equal(printedFont('sans-serif'), 'Helvetica');
  assert.equal(missingFont('"Nope", Arial'), 'Nope');
  assert.equal(missingFont('cursive'), null);
  assert.match(canvasFont('Nope'), /^"Times"/);
  setPrintable(null);
});

test('names the report does not have are found in an expression', () => {
  const context = { columns: [{ insert: 'row["a"]', name: 'a' }, { insert: 'row._outer["b"]', name: 'b' }], parameters: [{ name: 'p' }] };
  assert.deepEqual(unknownNames(`row["a"] + row['nope'] + params["p"].value + row._outer["b"] + row["__rownum"]`, context), ['nope']);
  assert.deepEqual(unknownNames('// row["x"]\n"text" + myrow["y"] /* params["z"] */', context), []);
  assert.deepEqual(unknownNames('params["q"].value + dataSetRow["a"]', context), ['q', 'a']);
});

test('a format is stored as BIRT does, and a failed query says only its cause', () => {
  assert.deepEqual(formatEntry('#,##0.00 €', 'fr_FR'), { category: 'Custom', pattern: '#,##0.00 €', locale: 'fr_FR' });
  assert.deepEqual(formatEntry('>', ''), { category: '>', pattern: '>' });
  assert.equal(queryReason("Live preview unavailable (Table 'X' (y) is missing.); using mock data."), "Table 'X' (y) is missing.");
});

describe('data, formats, fonts and lists of a report', { concurrency: false }, () => {
  let stack;
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-data-'));
  const file = path.join(dir, 'empty.rptdesign');

  async function call(method, url, json) {
    const res = await stack.daemonFetch(url, { method, json });
    return { status: res.status, body: await res.json() };
  }
  async function ok(url, json) {
    const { status, body } = await call('POST', url, json);
    assert.equal(status, 200, `${url}: ${body.error}`);
    return body;
  }
  const change = (id, name, action, item, index = 0) => call('POST', `/api/element/${id}/structure`, { name, action, item, index });
  const add = async (type, text) => (await ok('/api/element/add', { type, text })).newId;
  const valueOf = async (id, name) => (await call('GET', `/api/element/${id}`)).body.properties.find((p) => p.name === name);
  const xml = async () => (await call('GET', '/api/report')).body.xml;
  async function renders() {
    const res = await stack.daemonFetch('/api/render', { method: 'POST', json: { format: 'HTML', params: {} } });
    const html = await res.text();
    assert.equal(res.status, 200, html);
    assert.equal(decodeURIComponent(res.headers.get('x-render-errors') || ''), '');
    return html;
  }
  /** The text of the PDF, compressed parts included: that is where the font names are */
  async function pdf() {
    const res = await stack.daemonFetch('/api/render', { method: 'POST', json: { format: 'PDF', params: {} } });
    assert.equal(res.status, 200);
    const raw = Buffer.from(await res.arrayBuffer()).toString('latin1');
    const parts = [...raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map((m) => {
      try {
        return inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
      } catch {
        return '';
      }
    });
    return [raw, ...parts].join('\n');
  }
  const addSource = () => ok('/api/data/source', {
    kind: 'jdbc', name: 'Src', odaDriverClass: 'org.eclipse.birt.report.data.oda.sampledb.Driver',
    odaURL: 'jdbc:classicmodels:sampledb', odaUser: 'ClassicModels',
  });
  const columnsOf = (body, name) => body.report.dataSets.find((d) => d.name === name).columns.map((c) => `${c.name}:${c.dataType}`);

  before(async () => {
    stack = await startTestStack({ daemonPort: 4351, bridgePort: 4350 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  beforeEach(async () => {
    writeFileSync(file, EMPTY_REPORT);
    await ok('/api/open', { path: file });
  });

  test('an SQL data set accepts typed columns', async () => {
    await addSource();
    const body = await ok('/api/data/dataset', {
      kind: 'oda', name: 'Typed', dataSource: 'Src', queryText: QUERY,
      columns: [{ name: 'id', dataType: 'integer' }, { name: 'label', dataType: 'string' }],
    });
    assert.deepEqual(columnsOf(body, 'Typed'), ['id:integer', 'label:string']);
  });

  test('without columns, those of the query are read, in one undo step', async () => {
    await addSource();
    const body = await ok('/api/data/dataset', { kind: 'oda', name: 'Read', dataSource: 'Src', queryText: QUERY });
    assert.deepEqual(columnsOf(body, 'Read'), ['PRODUCTNAME:string', 'BUYPRICE:float']);
    assert.equal(body.columnsError, undefined);
    const undone = await ok('/api/undo', {});
    assert.equal(undone.dataSets.length, 0);
  });

  test('a query that fails still creates the data set, and says why', async () => {
    await addSource();
    const body = await ok('/api/data/dataset', { kind: 'oda', name: 'Bad', dataSource: 'Src', queryText: 'select A from NOWHERE' });
    assert.match(body.columnsError, /NOWHERE/);
    assert.deepEqual(columnsOf(body, 'Bad'), []);
  });

  test('a query that writes is not run to read its columns', async () => {
    await addSource();
    const body = await ok('/api/data/dataset', { kind: 'oda', name: 'Ddl', dataSource: 'Src', queryText: 'delete from CLASSICMODELS.PRODUCTS' });
    assert.match(body.columnsError, /not run/);
  });

  test('a column can be added by hand, and a preview replaces the list', async () => {
    await addSource();
    const { id } = await ok('/api/data/dataset', { kind: 'oda', name: 'S', dataSource: 'Src', queryText: QUERY });
    const hand = await change(id, 'resultSetHints', 'add', { name: 'extra', dataType: 'string', position: '3' });
    assert.equal(hand.status, 200, hand.body.error);
    assert.ok(columnsOf(hand.body, 'S').includes('extra:string'));
    const { columns } = await ok(`/api/data/dataset/${id}/preview`, { mode: 'live', maxRows: 1 });
    const kept = await ok(`/api/data/dataset/${id}/columns`, { columns });
    assert.deepEqual(columnsOf(kept, 'S'), ['PRODUCTNAME:string', 'BUYPRICE:float']);
  });

  test('a price prints with its format, which can be read, changed and removed', async () => {
    const id = await add('Data');
    await change(id, 'boundDataColumns', 'add', { name: 'price', expression: '1234.5', dataType: 'float' });
    await ok(`/api/element/${id}/property`, { name: 'resultSetColumn', value: 'price' });
    const added = await change(id, 'numberFormat', 'add', { category: 'Custom', pattern: '#,##0.00 €', locale: 'fr_FR' });
    assert.equal(added.status, 200, added.body.error);
    assert.match((await renders()).replace(/&#160;|&nbsp;|&#xa0;|&#8239;|[\u00a0\u202f]/gi, ' ').replace(/&#8364;|&euro;/g, '€'), /1 234,50 €/);
    assert.deepEqual((await valueOf(id, 'numberFormat')).value, [{ category: 'Custom', pattern: '#,##0.00 €', locale: 'fr_FR' }]);
    assert.equal((await change(id, 'numberFormat', 'update', { pattern: '0.0' })).status, 200);
    assert.equal((await valueOf(id, 'numberFormat')).value[0].pattern, '0.0');
    assert.equal((await change(id, 'numberFormat', 'remove')).status, 200);
    assert.deepEqual((await valueOf(id, 'numberFormat')).value, []);
  });

  test('a text in capitals prints in capitals', async () => {
    const id = await add('Data');
    await change(id, 'boundDataColumns', 'add', { name: 'word', expression: '"abc"', dataType: 'string' });
    await ok(`/api/element/${id}/property`, { name: 'resultSetColumn', value: 'word' });
    assert.equal((await change(id, 'stringFormat', 'add', formatEntry('>', ''))).status, 200);
    assert.match(await renders(), />ABC</);
  });

  test('a link takes a plain address or a formula', async () => {
    const plain = await add('Label', 'one');
    const formula = await add('Label', 'two');
    assert.equal((await change(plain, 'action', 'add', { linkType: 'hyperlink', uri: 'https://example.org/a' })).status, 200);
    assert.equal((await change(formula, 'action', 'add', { linkType: 'hyperlink', uri: '"https://example.org/" + "b"' })).status, 200);
    let html = await renders();
    assert.match(html, /href="https:\/\/example\.org\/a"/);
    assert.match(html, /href="https:\/\/example\.org\/b"/);
    assert.equal((await change(plain, 'action', 'update', { uri: '"https://example.org/" + "c"' })).status, 200);
    html = await renders();
    assert.match(html, /href="https:\/\/example\.org\/c"/);
  });

  test('style sheets, libraries, images, colours and scripts can be added and removed', async () => {
    writeFileSync(path.join(dir, 'a.css'), '.big { font-size: 20pt }');
    writeFileSync(path.join(dir, 'shared.rptlibrary'), LIBRARY);
    const items = {
      cssStyleSheets: { fileName: 'a.css' },
      libraries: { fileName: 'shared.rptlibrary' },
      images: { name: 'dot.png', type: 'image/png', data: DOT },
      colorPalette: { name: 'brand', color: '#112233' },
      includeScripts: { fileName: 'a.js' },
    };
    for (const [name, item] of Object.entries(items)) {
      const added = await change(1, name, 'add', item);
      assert.equal(added.status, 200, `${name}: ${added.body.error}`);
      assert.equal((await valueOf(1, name)).value.length, 1, name);
      if (name === 'images') {
        assert.ok((await xml()).replace(/\s/g, '').includes(DOT));
        assert.equal((await valueOf(1, name)).value[0].data, undefined, 'the bytes are not sent to the page');
      }
      const removed = await change(1, name, 'remove');
      assert.equal(removed.status, 200, `${name}: ${removed.body.error}`);
      assert.equal((await valueOf(1, name)).value.length, 0, name);
    }
  });

  test('what is missing is named, and what cannot be filled in has no button', async () => {
    const noFile = await change(1, 'libraries', 'add', { fileName: 'nowhere.rptlibrary' });
    assert.deepEqual([noFile.body.code, noFile.body.detail], ['FILE_NOT_FOUND', 'nowhere.rptlibrary']);
    assert.equal((await change(1, 'images', 'add', {})).body.code, 'FIELD_REQUIRED');
    const label = await add('Label', 'x');
    assert.equal((await valueOf(label, 'action')).canAdd, true);
    assert.equal((await valueOf(label, 'userProperties')).canAdd, false);
  });

  test('a parameter takes a list of choices', async () => {
    const report = EMPTY_REPORT.replace('<page-setup>', `<parameters><scalar-parameter name="country" id="9">
      <property name="valueType">static</property><property name="dataType">string</property>
      <property name="paramType">simple</property><property name="controlType">list-box</property></scalar-parameter></parameters><page-setup>`);
    await ok('/api/xml', { xml: report });
    const list = await change(9, 'selectionList', 'add', { value: 'FR', label: 'France' });
    assert.equal(list.status, 200, list.body.error);
    assert.deepEqual(list.body.report.parameters[0].choices, [{ value: 'FR', label: 'France' }]);
  });

  test('the average works, also under the name AVG, and twice in a table', async () => {
    await addSource();
    await ok('/api/data/dataset', { kind: 'oda', name: 'S', dataSource: 'Src', queryText: QUERY });
    const table = (await ok('/api/element/add', { type: 'Table', cols: 2 })).newId;
    const node = (await call('GET', '/api/report')).body.body.find((n) => n.id === table);
    const cells = node.slots.find((s) => s.name.toLowerCase() === 'footer').children[0].slots[0].children;
    for (const [i, name] of ['AVG', 'AVE'].entries()) {
      await ok(`/api/table/${table}/bind-column`, {
        dataSetName: 'S', columnName: 'BUYPRICE', bindingName: `mean${name}`, dataType: 'float',
        expression: 'dataSetRow["BUYPRICE"]', aggregateFunction: name, targetCellId: cells[i].id,
      });
    }
    assert.ok(!(await xml()).includes('>AVG<'));
    assert.equal((await renders()).match(/73[.,]695/g)?.length, 2);
  });

  test('a library or a broken file does not open, and the open report stays', async () => {
    const library = path.join(dir, 'lib.rptlibrary');
    const broken = path.join(dir, 'broken.rptdesign');
    writeFileSync(library, LIBRARY);
    writeFileSync(broken, '<nope');
    assert.equal((await call('POST', '/api/open', { path: library })).body.code, 'LIBRARY');
    assert.equal((await call('POST', '/api/open', { path: broken })).status, 400);
    await add('Label', 'still here');
    assert.match(await xml(), /still here/);
    const { files } = (await call('GET', `/api/files?dir=${encodeURIComponent(dir)}`)).body;
    assert.ok(!files.some((f) => f.name.endsWith('.rptlibrary')));
  });

  test('the drivers folder is read, and a missing driver is told', async () => {
    const driver = async (name) => (await call('GET', `/api/data/drivers?class=${name}`)).body;
    assert.equal((await driver('org.postgresql.Driver')).installed, true);
    const missing = await driver('com.example.NoDriver');
    assert.equal(missing.installed, false);
    assert.match(missing.folder, /drivers$/);
  });

  test('the PDF embeds an installed font', { timeout: 60000 }, async (t) => {
    const { families } = (await call('GET', '/api/fonts')).body;
    const font = ['Verdana', 'Georgia', 'DejaVu Sans'].find((f) => families.includes(f));
    if (!font) return t.skip('none of the fonts of this test is installed');
    assert.ok(!(await pdf()).includes(`+${font.replace(' ', '')}`));
    const label = await add('Label', 'text');
    await ok(`/api/element/${label}/property`, { name: 'fontFamily', value: font });
    assert.ok((await pdf()).includes(`+${font.replace(' ', '')}`));
  });
});
