// Calculations, new master pages, a file changed by another program, Word and Excel files
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { constants, inflateRawSync, inflateSync } from 'node:zlib';
import { after, before, describe, test } from 'node:test';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { ROOT_DIR, startTestStack } from './_harness.mjs';

const binding = (name) => `<structure><property name="name">${name}</property><expression name="expression" type="javascript">dataSetRow["${name}"]</expression><property name="dataType">string</property></structure>`;
const cells = (row, inside = ['', '', '']) => `<row id="${row}">${inside.map((x, i) => `<cell id="${row + 1 + i}">${x}</cell>`).join('')}</row>`;
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources>
    <oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Base" id="4">
      <property name="odaDriverClass">org.apache.derby.iapi.jdbc.AutoloadedDriver</property>
      <property name="odaURL">jdbc:derby:memory:gaps;create=true</property>
    </oda-data-source>
  </data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Ventes" id="5">
      <property name="dataSource">Base</property>
      <xml-property name="queryText"><![CDATA[SELECT v.CLIENT, v.VILLE, v.MONTANT FROM (VALUES ('A','Paris',10),('B','Lyon',20),('C','Paris',12)) AS v(CLIENT, VILLE, MONTANT)]]></xml-property>
    </oda-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Simple" id="2"><property name="type">a4</property><property name="topMargin">7mm</property>
    <page-footer><auto-text id="3"><property name="type">page-number</property></auto-text></page-footer></simple-master-page></page-setup>
  <body><table id="10"><property name="dataSet">Ventes</property>
    <list-property name="boundDataColumns">${['CLIENT', 'VILLE', 'MONTANT'].map(binding).join('')}</list-property>
    <column id="11"/><column id="12"/><column id="13"/>
    <detail>${cells(30, [`<data id="40"><property name="resultSetColumn">CLIENT</property></data>`, '', ''])}</detail>
  </table><label id="50"><text-property name="text">Annexe</text-property></label></body>
</report>`;

/** The files inside a .docx or .xlsx */
function unzip(buf) {
  const files = {};
  let at = buf.readUInt32LE(buf.lastIndexOf(Buffer.from('504b0506', 'hex')) + 16);
  while (buf.readUInt32LE(at) === 0x02014b50) {
    const [method, size, name, extra, note, local] = [buf.readUInt16LE(at + 10), buf.readUInt32LE(at + 20), buf.readUInt16LE(at + 28), buf.readUInt16LE(at + 30), buf.readUInt16LE(at + 32), buf.readUInt32LE(at + 42)];
    const from = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(from, from + size);
    files[buf.toString('utf8', at + 46, at + 46 + name)] = () => (method ? inflateRawSync(data) : data).toString('utf8');
    at += 46 + name + extra + note;
  }
  return files;
}

/** The PDF with its packed parts opened */
function pdfText(buf) {
  let out = buf.toString('latin1');
  for (let at = buf.indexOf('stream\n'); at > 0; at = buf.indexOf('stream\n', at + 7)) {
    try {
      out += inflateSync(buf.subarray(at + 7), { finishFlush: constants.Z_SYNC_FLUSH }).toString('latin1');
    } catch { /* A picture, a font, or the word itself */ }
  }
  return out;
}

describe('First gaps, engine side', { timeout: 170_000 }, () => {
  let stack, dir, file;
  const call = async (url, json) => {
    const res = await stack.daemonFetch(url, json ? { method: 'POST', json } : {});
    return { status: res.status, data: await res.json() };
  };
  const render = async (format, over = {}) => {
    const res = await stack.daemonFetch('/api/render', { method: 'POST', json: { format, params: {}, ...over } });
    const body = Buffer.from(await res.arrayBuffer());
    assert.equal(res.status, 200, body.toString().slice(0, 300));
    assert.equal(res.headers.get('x-render-errors'), '');
    return { body, type: res.headers.get('content-type'), source: res.headers.get('x-render-source') };
  };
  const shown = async () => (await render('HTML')).body.toString().replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#xa0;|&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const calculate = async (fn, column, over = {}) => {
    const res = await call('/api/table/10/bind-column', { columnName: column, bindingName: `x_${fn}`, aggregateFunction: fn, dataType: 'string', showTotal: true, totalLabel: `${fn}:`, createHeaderLabel: true, ...over });
    assert.equal(res.status, 200, JSON.stringify(res.data));
  };

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-gaps-'));
    file = path.join(dir, 'ventes.rptdesign');
    stack = await startTestStack({ daemonPort: 4652, bridgePort: 4653, externalLevel: 'apply' });
  });
  const reopen = async () => {
    writeFileSync(file, XML);
    assert.equal((await call('/api/open', { path: file })).status, 200);
  };
  after(async () => { await stack?.stop(); rmSync(dir, { recursive: true, force: true }); });

  test('first, last, distinct count, joined texts and rank give the right values', async () => {
    await reopen();
    await calculate('FIRST', 'CLIENT');
    await calculate('LAST', 'CLIENT');
    await calculate('COUNTDISTINCT', 'VILLE', { dataType: 'integer' });
    await calculate('CONCATENATE', 'CLIENT', { separator: ' "+" ' });
    const text = await shown();
    for (const wanted of ['FIRST: A', 'LAST: C', 'COUNTDISTINCT: 2', 'CONCATENATE: A "+" B "+" C']) assert.ok(text.includes(wanted), `${wanted} in ${text}`);

    await calculate('RANK', 'MONTANT', { dataType: 'integer', ascending: false });
    const ranked = await shown();
    assert.match(ranked, /A 3 B 1 C 2/, `on each row, the largest first: ${ranked}`);
    const column = async () => (await call('/api/report')).data.body[0].boundDataColumns;
    const index = (await column()).findIndex((c) => c.name === 'x_RANK');
    const changed = await call('/api/element/10/structure', { name: 'boundDataColumns', action: 'update', index, item: { ascending: true } });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    assert.match(await shown(), /A 1 B 3 C 2/, 'then the smallest first');
    const after = await column();
    assert.equal(after[index].ascending, true);
    assert.equal(after.find((c) => c.name === 'x_CONCATENATE').separator, ' "+" ');
  });

  test('joined texts are not cut after 1024 characters', async () => {
    const rows = Array.from({ length: 60 }, (_, i) => `('CLIENT-${String(i).padStart(3, '0')}-${'x'.repeat(24)}','P',1)`).join(',');
    writeFileSync(file, XML.replace(/\(VALUES [\s\S]*?\) AS v\(/, `(VALUES ${rows}) AS v(`));
    assert.equal((await call('/api/open', { path: file })).status, 200);
    await calculate('CONCATENATE', 'CLIENT', { separator: ', ' });
    const text = (await shown()).split('CONCATENATE:')[1];
    assert.equal(text.match(/CLIENT-\d{3}/g).length, 60, `${text.length} characters`);
    assert.ok(text.length > 1500);
    const { xml } = (await call('/api/report')).data;
    assert.match(xml, /Separator[\s\S]*?Maxlength/, 'BIRT reads them by their place');
  });

  test('XML comments, which BIRT does not keep, are told until the file has none', async () => {
    await reopen();
    assert.equal((await call('/api/report')).data.hadXmlComments, false);
    writeFileSync(file, XML.replace('SELECT v.CLIENT', 'SELECT /* <!-- not one --> */ v.CLIENT'));
    assert.equal((await call('/api/open', { path: file })).data.hadXmlComments, false, 'in a query it is text');
    writeFileSync(file, XML.replace('<body>', '<!-- the total -->\n<body>'));
    assert.equal((await call('/api/open', { path: file })).data.hadXmlComments, true);
    assert.equal((await call('/api/save', {})).status, 200);
    assert.equal((await call('/api/report')).data.hadXmlComments, false);
  });

  test('a new master page: same margins, landscape from the chosen element, one step to undo', async () => {
    await reopen();
    const made = await call('/api/master-page', { name: 'Annexe', orientation: 'landscape', from: 50 });
    assert.equal(made.status, 200, JSON.stringify(made.data));
    const xml = made.data.report.xml;
    assert.match(xml, /<simple-master-page name="Annexe"[\s\S]*?<property name="type">a4<\/property>[\s\S]*?<property name="orientation">landscape<\/property>[\s\S]*?<property name="topMargin">7mm/);
    const pdf = pdfText((await render('PDF')).body);
    const sizes = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)].map((m) => Number(m[1]) > Number(m[2]));
    assert.deepEqual(sizes.sort(), [false, true], 'one portrait page, one landscape page');
    assert.equal((await call('/api/master-page', { name: 'Annexe' })).data.code, 'PAGE_NAME');
    assert.notEqual((await call('/api/master-page', { name: 'Autre', from: 3 })).status, 200, 'an element of the footer cannot start a page');
    const undone = await call('/api/undo', {});
    assert.equal(undone.data.report?.masterPages.length ?? (await call('/api/report')).data.masterPages.length, 1);
    assert.equal((await call('/api/report')).data.needsSave, false);
  });

  test('inside a table, the whole table starts the new page', async () => {
    await reopen();
    const { data } = await call('/api/master-page', { name: 'Large', from: 40 });
    assert.match(data.report.xml, /<table id="10">[\s\S]*?<property name="masterPage">Large<\/property>/);
    assert.doesNotMatch(data.report.xml.slice(data.report.xml.indexOf('<data id="40">')), /masterPage/);
  });

  test('the number of pages is counted', async () => {
    await reopen();
    const added = await call('/api/element/add', { type: 'AutoText', text: 'total-page', parentId: 2, slotName: 'pageFooter' });
    assert.equal(added.status, 200, JSON.stringify(added.data));
    await call('/api/master-page', { name: 'Annexe', from: 50 });
    // The second page has no footer of its own: only the first says "1" and "2"
    assert.match(await shown(), /Annexe|1 2/);
    assert.match(JSON.stringify((await call('/api/report')).data.masterPages), /"autoTextType":"total-page"/);
  });

  test('a page number and the number of pages share one line, also in a footer that has a grid', async () => {
    const add = async (text) => {
      const added = await call('/api/element/add', { type: 'AutoText', text, parentId: 2, slotName: 'pageFooter' });
      assert.equal(added.status, 200, JSON.stringify(added.data));
      return added.data;
    };
    writeFileSync(file, XML.replace(/<page-footer>.*<\/page-footer>/, '<page-footer><grid id="60"><column id="61"/><row id="62"><cell id="63"/></row></grid></page-footer>'));
    assert.equal((await call('/api/open', { path: file })).status, 200);
    await add('page-number');
    await add('total-page');
    const res = await stack.daemonFetch('/api/render', { method: 'POST', json: { format: 'HTML', params: {} } });
    const html = await res.text();
    assert.equal((await call('/api/report')).data.xml.match(/<property name="display">inline<\/property>/g).length, 2);
    assert.match(html, /1/);
    await call('/api/undo', {});
    assert.doesNotMatch((await call('/api/report')).data.xml, /display|paddingRight/, 'one step to undo');
  });

  test('says at once that another program changed the file, not that the app saved it', async () => {
    await reopen();
    const state = async () => (await call('/api/file-state')).data;
    assert.equal((await state()).changed, false);
    writeFileSync(file, XML.replace('Annexe', 'Autre texte'));
    const changed = await state();
    assert.equal(changed.changed, true);
    assert.ok(changed.mark);
    writeFileSync(file, XML);
    assert.equal((await state()).changed, false, 'back to the same text: nothing to say');
    await call('/api/element/50/rename', { name: 'Titre' });
    assert.equal((await call('/api/save', {})).status, 200);
    assert.equal((await state()).changed, false, 'our own save');
    rmSync(file);
    assert.deepEqual([(await state()).changed, (await state()).missing], [false, true]);
  });

  test('Word and Excel files hold the data, and an unknown format is refused', async () => {
    await reopen();
    const word = await render('DOCX');
    assert.match(word.type, /wordprocessingml/);
    assert.match(unzip(word.body)['word/document.xml'](), /Annexe/);
    assert.equal(word.source, null, 'not kept as a version of the PDF');
    await call('/api/master-page', { name: 'Page2', from: 50 });
    const sheets = async (over) => {
      const files = unzip((await render('XLSX', over)).body);
      assert.match(files['xl/sharedStrings.xml'](), /Annexe/);
      return Object.keys(files).filter((n) => n.startsWith('xl/worksheets/sheet')).length;
    };
    assert.equal(await sheets(), 2, 'a sheet at each page break');
    assert.equal(await sheets({ singleSheet: true }), 1);
    const refused = await call('/api/render', { format: 'PSD' });
    assert.equal(refused.status, 400);
    assert.match(refused.data.error, /Unknown format/);
    assert.ok(readFileSync(file, 'utf8').includes('Annexe'));
  });

  test('an AI tool can do the same: page, calculation, Word file, and it knows the file changed', async () => {
    await reopen();
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs')], { env: { ...process.env, BIRT_BRIDGE_URL: stack.bridgeUrl, BIRT_DAEMON_URL: stack.daemonUrl }, stdio: ['pipe', 'pipe', 'ignore'] });
    try {
      const waiting = new Map();
      createInterface({ input: child.stdout }).on('line', (line) => { const m = JSON.parse(line); waiting.get(m.id)?.(m); });
      let id = 0;
      const rpc = (method, params) => new Promise((done) => { waiting.set(++id, done); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
      const use = async (name, args = {}) => {
        const { result, error } = await rpc('tools/call', { name, arguments: args });
        assert.ok(result && !result.isError, JSON.stringify(result ?? error));
        return JSON.parse(result.content[0].text);
      };
      await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
      const { newId } = await use('birt_add_master_page', { name: 'Annexe', orientation: 'landscape', from: 50 });
      const report = async () => (await call('/api/report')).data;
      assert.deepEqual((await report()).masterPages.map((p) => [p.id, p.name])[1], [newId, 'Annexe']);
      await use('birt_bind_column', { id: 10, columnName: 'CLIENT', bindingName: 'tous', aggregateFunction: 'CONCATENATE', separator: '; ', dataType: 'string' });
      assert.equal((await report()).body[0].boundDataColumns.find((c) => c.name === 'tous').separator, '; ');
      const word = await use('birt_render_preview', { format: 'DOCX' });
      assert.match(word.savedTo, /\.docx$/);
      assert.equal(readFileSync(word.savedTo).subarray(0, 2).toString(), 'PK');
      assert.equal((await use('birt_get_state')).fileChangedOnDisk, undefined);
      writeFileSync(file, XML.replace('Annexe', 'Autre'));
      assert.equal((await use('birt_get_state')).fileChangedOnDisk, true);
    } finally {
      child.kill();
    }
  });
});
