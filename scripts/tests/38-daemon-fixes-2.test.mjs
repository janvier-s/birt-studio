// Four daemon fixes: references followed on a rename, column ops kept in range, big-number precision in a
// preview, and the X-Birt-Report header that stops a write meant for another report.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack, walkNodes } from './_harness.mjs';

describe('More daemon fixes', () => {
  let stack;
  let dir;
  let n = 0;

  async function call(fetcher, route, init) {
    const res = await fetcher(route, init);
    const body = await res.text();
    let data;
    try { data = JSON.parse(body); } catch { data = body; }
    return { status: res.status, data, body };
  }
  const bridge = (route, json, method = 'POST') => call(stack.bridgeFetch, route, { method, ...(json ? { json } : {}) });
  const get = (route) => call(stack.bridgeFetch, route, { method: 'GET' });

  async function open(xml) {
    const file = path.join(dir, `r${++n}.rptdesign`);
    writeFileSync(file, xml);
    const res = await bridge('/api/open', { path: file });
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 200));
    return file;
  }
  async function saveAndRead(file) {
    const res = await bridge('/api/save', {});
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 200));
    return readFileSync(file, 'utf8');
  }
  function findNode(snapshot, id) {
    let hit = null;
    for (const key of ['body', 'masterPages', 'dataSources', 'dataSets', 'cubes', 'parameters', 'styles']) {
      walkNodes(snapshot[key] || [], (node) => (node.id === id ? ((hit = node), true) : false));
      if (hit) break;
    }
    return hit;
  }

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-fixes2-')));
    stack = await startTestStack({ daemonPort: 4280, bridgePort: 4281 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  const head = '<?xml version="1.0" encoding="UTF-8"?>\n<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">';
  const scriptSet = (name, id, hints, fetch) => `
    <data-sources><script-data-source name="S${id}" id="${id}0"/></data-sources>
    <data-sets><script-data-set name="${name}" id="${id}">
      <list-property name="resultSetHints">${hints}</list-property>
      <property name="dataSource">S${id}</property>
      <method name="open"><![CDATA[n = 0;]]></method>
      <method name="fetch"><![CDATA[${fetch}]]></method>
    </script-data-set></data-sets>`;
  const hint = (col, type) => `<structure><property name="position">1</property><property name="name">${col}</property><property name="dataType">${type}</property></structure>`;

  // ---- 1. References followed on a rename ----------------------------------

  test('renaming a data set follows a parameter dataSetName', async () => {
    const file = await open(`${head}
      ${scriptSet('D', 91, hint('a', 'string'), 'return false;')}
      <parameters><scalar-parameter name="P" id="60"><property name="dataSetName">D</property>
        <property name="valueExpr"><![CDATA[row["a"]]]></property></scalar-parameter></parameters>
      <page-setup><simple-master-page name="Simple" id="2"/></page-setup><body/></report>`);
    assert.equal((await bridge('/api/element/91/rename', { name: 'D2' })).status, 200);
    const xml = await saveAndRead(file);
    assert.match(xml, /name="dataSetName">D2</, 'the parameter now points at D2');
    assert.doesNotMatch(xml, /name="dataSetName">D</, 'the old name is gone');
  });

  test('renaming a page model follows an element masterPage', async () => {
    const file = await open(`${head}
      <page-setup><simple-master-page name="M" id="2"/></page-setup>
      <body><table id="40"><property name="masterPage">M</property>
        <column id="41"/><detail><row id="42"><cell id="43"/></row></detail></table></body></report>`);
    assert.equal((await bridge('/api/element/2/rename', { name: 'M2' })).status, 200);
    const xml = await saveAndRead(file);
    assert.match(xml, /name="masterPage">M2</, 'the element now uses M2');
    assert.doesNotMatch(xml, /name="masterPage">M</, 'the old name is gone');
  });

  test('renaming a column binding follows a data item resultSetColumn', async () => {
    await open(`${head}
      <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
      <body><table id="40">
        <list-property name="boundDataColumns"><structure><property name="name">X</property>
          <expression name="expression">1</expression></structure></list-property>
        <column id="41"/><detail><row id="42"><cell id="43">
          <data id="44"><property name="resultSetColumn">X</property></data></cell></row></detail></table></body></report>`);
    assert.equal((await bridge('/api/element/40/structure', { name: 'boundDataColumns', action: 'update', index: 0, item: { name: 'Y' } })).status, 200);
    const item = findNode((await get('/api/report')).data, 44);
    assert.equal(item?.resultSetColumn, 'Y', 'the data item follows the binding rename');
  });

  // ---- 2. Column operations kept in range ----------------------------------

  test('an out-of-range column insert still gives every row a cell, and a delete is refused', async () => {
    await open(`${head}
      <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
      <body><table id="40"><column id="41"/><column id="42"/>
        <detail><row id="43"><cell id="44"/><cell id="45"/></row></detail></table></body></report>`);
    // Insert far past the end: the column must land at the end with a cell in the row, not a column without cells.
    assert.equal((await bridge('/api/table/40/op', { op: 'insertColumn', colIndex: 99 })).status, 200);
    const table = findNode((await get('/api/report')).data, 40);
    const columns = (table.slots || []).find((s) => s.name === 'columns')?.children || [];
    const row = findNode((await get('/api/report')).data, 43);
    const cells = (row.slots || [])[0]?.children || [];
    assert.equal(cells.length, columns.length, 'the row has one cell per column');
    assert.equal(columns.length, 3, 'the column was added');
    // Delete out of range changes nothing and is refused
    const del = await bridge('/api/table/40/op', { op: 'deleteColumn', colIndex: 99 });
    assert.notEqual(del.status, 200, 'an out-of-range delete is refused');
    assert.match(JSON.stringify(del.data), /out of range/i);
  });

  // ---- 3. Big-number precision in a preview --------------------------------

  test('a big decimal keeps every digit in a live preview', async () => {
    const big = '123456789012345678.123456789';
    await open(`${head}
      ${scriptSet('D', 91, hint('d', 'decimal'), `if (n++ > 0) return false; row["d"] = new java.math.BigDecimal("${big}"); return true;`)}
      <page-setup><simple-master-page name="Simple" id="2"/></page-setup><body/></report>`);
    const res = await bridge('/api/data/dataset/91/preview', { mode: 'live', maxRows: 1 });
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 200));
    // Parse the way the browser does: a number would already be rounded here.
    const value = res.data.rows?.[0]?.d;
    assert.equal(value, big, 'the decimal survived as a string with all digits');
  });

  // ---- 6. The X-Birt-Report header (daemon side) ---------------------------

  describe('a write meant for another report', () => {
    const label = (text) => `${head}
      <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
      <body><label id="7"><text-property name="text">${text}</text-property></label></body></report>`;
    const daemon = (route, init) => call(stack.daemonFetch, route, init);
    const withReport = (p, json) => ({ method: 'POST', json, headers: { 'X-Birt-Report': encodeURIComponent(p) } });

    test('is refused with 409 REPORT_CHANGED and changes nothing', async () => {
      const a = path.join(dir, 'a.rptdesign');
      writeFileSync(a, label('A'));
      const b = path.join(dir, 'b.rptdesign');
      writeFileSync(b, label('B'));
      assert.equal((await daemon('/api/open', { method: 'POST', json: { path: a } })).status, 200);
      assert.equal((await daemon('/api/open', { method: 'POST', json: { path: b } })).status, 200);
      // B is open now; a write that names A must be refused.
      const wrong = await daemon('/api/element/7/property', withReport(a, { name: 'text', value: 'HACKED' }));
      assert.equal(wrong.status, 409);
      assert.equal(wrong.data.code, 'REPORT_CHANGED');
      assert.equal(findNode((await daemon('/api/report', { method: 'GET' })).data, 7).text, 'B', 'nothing changed');
      // The same write that names the open report goes through.
      const right = await daemon('/api/element/7/property', withReport(b, { name: 'text', value: 'OK' }));
      assert.equal(right.status, 200, JSON.stringify(right.data).slice(0, 200));
      assert.equal(findNode((await daemon('/api/report', { method: 'GET' })).data, 7).text, 'OK');
      // No header keeps today's behaviour.
      const none = await daemon('/api/element/7/property', { method: 'POST', json: { name: 'text', value: 'NOHDR' } });
      assert.equal(none.status, 200);
    });
  });
});
