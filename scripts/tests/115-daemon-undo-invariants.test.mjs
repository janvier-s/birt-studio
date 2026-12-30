// Regression and property tests for daemon editing, rename, save, and undo/redo counterexamples.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const SIMPLE_REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <page-setup>
    <simple-master-page name="Simple" id="2"/>
  </page-setup>
  <body>
    <label name="Title" id="24">
      <property name="masterPage">Simple</property>
      <text-property name="text">S0</text-property>
    </label>
  </body>
</report>
`;

const COMPUTED_REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="DS" id="10"/></data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Q" id="11">
      <list-property name="computedColumns">
        <structure>
          <property name="name">Net</property>
          <expression name="expression" type="javascript">row["price"]</expression>
          <property name="dataType">decimal</property>
        </structure>
      </list-property>
      <property name="dataSource">DS</property>
      <xml-property name="queryText"><![CDATA[SELECT price FROM items]]></xml-property>
    </oda-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body>
    <table id="30">
      <property name="dataSet">Q</property>
      <list-property name="boundDataColumns">
        <structure>
          <property name="name">Net</property>
          <expression name="expression" type="javascript">dataSetRow["Net"]</expression>
        </structure>
      </list-property>
    </table>
  </body>
</report>
`;

const JOINED_REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="DS" id="10"/></data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Orders" id="11">
      <property name="dataSource">DS</property>
      <xml-property name="queryText"><![CDATA[SELECT id FROM orders]]></xml-property>
    </oda-data-set>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Lines" id="12">
      <property name="dataSource">DS</property>
      <xml-property name="queryText"><![CDATA[SELECT id FROM lines]]></xml-property>
    </oda-data-set>
    <joint-data-set name="Joined" id="13">
      <list-property name="joinConditions">
        <structure>
          <property name="joinType">inner</property>
          <property name="joinOperator">eq</property>
          <property name="leftDataSet">Orders</property>
          <property name="rightDataSet">Lines</property>
          <expression name="leftExpression" type="javascript">dataSetRow["id"]</expression>
          <expression name="rightExpression" type="javascript">dataSetRow["id"]</expression>
        </structure>
      </list-property>
      <simple-property-list name="dataSets">
        <value>Orders</value>
        <value>Lines</value>
      </simple-property-list>
    </joint-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body>
    <table id="30">
      <property name="dataSet">Joined</property>
      <list-property name="boundDataColumns">
        <structure>
          <property name="name">OrderId</property>
          <expression name="expression" type="javascript">dataSetRow['Orders::id']</expression>
        </structure>
      </list-property>
    </table>
  </body>
</report>
`;

describe('Daemon edit, rename, save, and undo/redo invariants', () => {
  let stack;
  let dir;
  let seq = 0;

  async function post(route, json = {}) {
    const res = await stack.daemonFetch(route, { method: 'POST', json });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  }

  async function get(route) {
    const res = await stack.daemonFetch(route);
    return { status: res.status, data: await res.json() };
  }

  async function openXml(xml, name = `r${++seq}.rptdesign`) {
    const file = path.join(dir, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, xml);
    const res = await post('/api/open', { path: file });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    return { file, report: res.data };
  }

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-undo-inv-')));
    stack = await startTestStack({ daemonPort: 4391, bridgePort: 4390 });
  });

  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('INV-4: a JVM Error inside a compound transaction rolls back cleanly and does not break future undo', async () => {
    const longCol = 'a'.repeat(12000);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources>
    <oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="DS" id="10"/>
  </data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Q" id="11">
      <list-property name="resultSet">
        <structure>
          <property name="position">1</property>
          <property name="name">id</property>
          <property name="nativeName">id</property>
          <property name="dataType">integer</property>
        </structure>
      </list-property>
      <list-property name="filter">
        <structure>
          <property name="operator">in</property>
          <expression name="expr" type="javascript">row["${longCol}"]</expression>
          <simple-property-list name="value1">
            <value type="javascript">params["p"].value</value>
          </simple-property-list>
        </structure>
      </list-property>
      <property name="dataSource">DS</property>
      <xml-property name="queryText"><![CDATA[SELECT 1]]></xml-property>
    </oda-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label name="Title" id="24"><text-property name="text">Before</text-property></label></body>
</report>
`;
    await openXml(xml);
    // Triggers ParameterService.connect -> setAmong -> AMONG_COLUMN backtracking StackOverflowError inside startTrans
    const failed = await post('/api/data/dataset/11/inputs', { among: [] });
    assert.notEqual(failed.status, 200, 'expected StackOverflowError request to fail');

    // Subsequent normal edit must commit to CommandStack and be undoable
    const edited = await post('/api/element/24/property', { name: 'text', value: 'After' });
    assert.equal(edited.status, 200);
    const snap = (await get('/api/report')).data;
    assert.equal(snap.canUndo, true, 'CommandStack transaction was left unclosed after Error; undo is permanently broken');
    const undone = await post('/api/undo');
    assert.ok(undone.data.xml.includes('>Before<'), 'undo after Error failed to revert later edit');
  });

  test('INV-5: a failed Save As with version raise must not corrupt fileVersion or needsSave', async () => {
    const { file } = await openXml(SIMPLE_REPORT);
    // Setting pdfVersion requires format 3.2.26 (> 3.2.23)
    const edit = await post('/api/element/1/property', { name: 'pdfVersion', value: '1.7' });
    assert.equal(edit.status, 200);

    // Save As to a non-existent directory fails after fileVersion.prepareSave
    const badSave = await post('/api/save', {
      path: path.join(dir, 'no-such-dir', 'out.rptdesign'),
      version: 'raise',
    });
    assert.notEqual(badSave.status, 200);

    // Undo the pdfVersion edit: report now matches original file
    const undone = await post('/api/undo');
    assert.equal(undone.status, 200);
    assert.match(undone.data.xml, /version="3\.2\.23"/, 'failed save mutated fileVersion.written permanently');
    assert.equal(undone.data.needsSave, false, 'needsSave stayed true after undoing back to clean state');

    // Re-apply pdfVersion and try a plain save without version: "raise": must still refuse with 409 VERSION
    await post('/api/element/1/property', { name: 'pdfVersion', value: '1.7' });
    const plainSave = await post('/api/save', {});
    assert.equal(plainSave.status, 409, 'failed save leaked fileVersion.agreed so a plain save silently upgraded the file');
    assert.match(readFileSync(file, 'utf8'), /version="3\.2\.23"/);
  });

  test('INV-6a: POST /api/xml must not erase prior GUI undo steps', async () => {
    await openXml(SIMPLE_REPORT);
    await post('/api/element/24/property', { name: 'text', value: 'E1' });
    await post('/api/element/24/property', { name: 'color', value: '#0F766E' });
    const xmlNow = (await get('/api/report')).data.xml;
    await post('/api/xml', { xml: xmlNow.replace('>E1<', '>E3<') });

    const u1 = (await post('/api/undo')).data;
    assert.ok(u1.xml.includes('>E1<') && u1.xml.includes('#0F766E'));
    assert.equal(u1.canUndo, true, 'GUI undo history was wiped by POST /api/xml');

    const u2 = (await post('/api/undo')).data;
    assert.ok(!u2.xml.includes('#0F766E'), 'second undo did not revert color edit');
    const u3 = (await post('/api/undo')).data;
    assert.ok(u3.xml.includes('>S0<'), 'third undo did not revert text edit');
    assert.equal(u3.needsSave, false);
  });

  test('INV-6c: branching GUI edit after XML undo must clear stale XML_REDO', async () => {
    await openXml(SIMPLE_REPORT);
    await post('/api/xml', { xml: SIMPLE_REPORT.replace('>S0<', '>S1<') });
    await post('/api/xml', { xml: SIMPLE_REPORT.replace('>S0<', '>S2<') });
    await post('/api/undo'); // back to S1
    await post('/api/element/24/property', { name: 'color', value: '#0F766E' }); // branch S1'
    await post('/api/undo'); // back to S1
    await post('/api/undo'); // back to S0

    const r1 = (await post('/api/redo')).data;
    const r2 = (await post('/api/redo')).data;
    assert.ok(!r1.xml.includes('>S2<') && !r2.xml.includes('>S2<'), 'stale abandoned XML branch S2 was resurrected by redo');
  });

  test('INV-6 property: randomized GUI edit / XML apply / undo / redo sequences match a linear history model', async () => {
    // Seeded LCG across multiple seeds for deterministic property testing
    for (const initialSeed of [0x51a7c0de, 0x12345678, 0xdeadbeef, 0x9e3779b9]) {
      let seed = initialSeed;
      const nextInt = (max) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return (seed >>> 16) % max;
      };
      const labelText = (xml) => /<text-property name="text">([^<]+)<\/text-property>/.exec(xml)?.[1] ?? null;

      await openXml(SIMPLE_REPORT);
      let states = ['S0'];
      let cursor = 0;
      const trace = [];

      for (let step = 0; step < 30; step++) {
        const op = ['gui', 'xml', 'undo', 'redo'][nextInt(4)];
        let snap;
        if (op === 'gui') {
          const val = `G${step}`;
          trace.push(`gui(${val})`);
          const res = await post('/api/element/24/property', { name: 'text', value: val });
          assert.equal(res.status, 200);
          snap = (await get('/api/report')).data;
          states = states.slice(0, cursor + 1).concat(val);
          cursor += 1;
        } else if (op === 'xml') {
          const val = `X${step}`;
          trace.push(`xml(${val})`);
          const curXml = (await get('/api/report')).data.xml;
          const nextXml = curXml.replace(/<text-property name="text">[^<]+<\/text-property>/, `<text-property name="text">${val}</text-property>`);
          const res = await post('/api/xml', { xml: nextXml });
          assert.equal(res.status, 200);
          snap = res.data;
          states = states.slice(0, cursor + 1).concat(val);
          cursor += 1;
        } else if (op === 'undo') {
          trace.push('undo');
          snap = (await post('/api/undo')).data;
          if (cursor > 0) cursor -= 1;
        } else {
          trace.push('redo');
          snap = (await post('/api/redo')).data;
          if (cursor < states.length - 1) cursor += 1;
        }

        const why = `seed=0x${initialSeed.toString(16)}, trace=[${trace.join(' -> ')}], cursor=${cursor}, states=${JSON.stringify(states)}`;
        assert.equal(labelText(snap.xml), states[cursor], `text mismatch: ${why}`);
        assert.equal(snap.canUndo, cursor > 0, `canUndo mismatch: ${why}`);
        assert.equal(snap.canRedo, cursor < states.length - 1, `canRedo mismatch: ${why}`);
      }
    }
  });

  test('INV-7c: renaming a DataSet computedColumn via /structure updates dataSetRow[...] bindings', async () => {
    await openXml(COMPUTED_REPORT);
    const res = await post('/api/element/11/structure', {
      name: 'computedColumns',
      action: 'update',
      index: 0,
      item: { name: 'NetTotal', expression: 'row["price"]', dataType: 'decimal' },
    });
    assert.equal(res.status, 200);
    const snap = (await get('/api/report')).data;
    assert.ok(snap.xml.includes('dataSetRow["NetTotal"]'), 'Table binding kept dangling dataSetRow["Net"]');
  });

  test('INV-7d: clearing groupName while an aggregation targets it must be refused', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="DS" id="10"/></data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Q" id="11">
      <property name="dataSource">DS</property>
      <xml-property name="queryText"><![CDATA[SELECT cat, amt FROM items]]></xml-property>
    </oda-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body>
    <table id="30">
      <property name="dataSet">Q</property>
      <list-property name="boundDataColumns">
        <structure>
          <property name="name">TotalAmt</property>
          <property name="dataType">decimal</property>
          <simple-property-list name="aggregateOn"><value>G1</value></simple-property-list>
          <property name="aggregateFunction">SUM</property>
          <list-property name="arguments">
            <structure>
              <property name="name">Expression</property>
              <expression name="value" type="javascript">dataSetRow["amt"]</expression>
            </structure>
          </list-property>
        </structure>
      </list-property>
      <column id="31"/>
      <group id="32">
        <property name="groupName">G1</property>
        <expression name="keyExpr" type="javascript">dataSetRow["cat"]</expression>
      </group>
    </table>
  </body>
</report>
`;
    await openXml(xml);
    const res = await post('/api/element/32/property', { name: 'groupName', clear: true });
    assert.equal(res.status, 409, `clearing used groupName succeeded with HTTP ${res.status}, stranding aggregateOn="G1"`);
  });

  test('INV-7e: renaming a joined DataSet to a name with a single quote keeps valid JS syntax', async () => {
    await openXml(JOINED_REPORT);
    const res = await post('/api/element/11/rename', { name: "O'Brien" });
    assert.equal(res.status, 200);
    const snap = (await get('/api/report')).data;
    assert.ok(
      snap.xml.includes("dataSetRow['O\\'Brien::id']") || snap.xml.includes('dataSetRow["O\'Brien::id"]'),
      `single-quoted joined column became invalid JS: ${snap.xml.match(/dataSetRow\[[^\]]*::id[^\]]*\]/)?.[0]}`,
    );
  });

  // ---- Found by the review of the fixes ----

  test('INV-7e: a joined DataSet renamed away from a name with a quote is followed too', async () => {
    await openXml(JOINED_REPORT);
    for (const name of ["O'Brien", 'Say "hi"', 'Sales']) {
      assert.equal((await post('/api/element/11/rename', { name })).status, 200);
    }
    const { xml } = (await get('/api/report')).data;
    assert.ok(xml.includes("dataSetRow['Sales::id']"), xml.match(/dataSetRow\['[^\]]*\]/)?.[0]);
  });

  test('INV-7c: a computed column renamed away from a name with a quote is followed too', async () => {
    await openXml(COMPUTED_REPORT.replace('dataSetRow["Net"]', "dataSetRow['Net']"));
    for (const name of ["N'et", 'Total']) {
      const res = await post('/api/element/11/structure', { name: 'computedColumns', action: 'update', index: 0, item: { name } });
      assert.equal(res.status, 200);
    }
    const { xml } = (await get('/api/report')).data;
    assert.ok(xml.includes("dataSetRow['Total']"), xml.match(/dataSetRow\[[^\]]*\]/)?.[0]);
  });

  test('INV-7c: a computed column cannot take the name of another one', async () => {
    await openXml(COMPUTED_REPORT.replace('</structure>', `</structure><structure>
      <property name="name">Tax</property>
      <expression name="expression" type="javascript">1</expression>
      <property name="dataType">decimal</property>
    </structure>`));
    const res = await post('/api/element/11/structure', { name: 'computedColumns', action: 'update', index: 0, item: { name: 'Tax' } });
    assert.notEqual(res.status, 200);
    assert.ok((await get('/api/report')).data.xml.includes('dataSetRow["Net"]'));
  });

  test('INV-6: a refused edit keeps the XML redo, a refused XML keeps the GUI undo and redo', async () => {
    const text = (value) => post('/api/element/24/property', { name: 'text', value });
    await openXml(SIMPLE_REPORT);
    await post('/api/xml', { xml: SIMPLE_REPORT.replace('>S0<', '>S1<') });
    assert.equal((await post('/api/undo')).data.canRedo, true);
    const refused = await post('/api/element/24/properties', { changes: [{ name: 'color', value: '#112233' }, { name: 'nope', value: 'x' }] });
    assert.equal(refused.status, 400);
    assert.equal((await get('/api/report')).data.canRedo, true);

    for (const value of ['A', 'B', 'C']) await text(value);
    await post('/api/undo');
    assert.notEqual((await post('/api/xml', { xml: '<report><broken' })).status, 200);
    assert.ok((await post('/api/redo')).data.xml.includes('>C<'));
    for (const value of ['B', 'A', 'S0']) assert.ok((await post('/api/undo')).data.xml.includes(`>${value}<`));
  });

  test('INV-6: a big report keeps only its latest steps across typed XML, without a gap', async () => {
    const big = SIMPLE_REPORT.replace('</body>', `<label id="25"><text-property name="text">${'x'.repeat(6_000_000)}</text-property></label></body>`);
    await openXml(big);
    for (let i = 0; i < 8; i++) await post('/api/element/24/property', { name: 'text', value: `T${i}` });
    const { xml } = (await get('/api/report')).data;
    let snap = (await post('/api/xml', { xml: xml.replace('>T7<', '>X<') })).data;
    let expected = 7;
    while (snap.canUndo) {
      snap = (await post('/api/undo')).data;
      assert.ok(snap.xml.includes(`>T${expected}<`), `expected T${expected}`);
      expected -= 1;
    }
    assert.ok(expected < 6 && expected > 0, `kept down to T${expected + 1}`);
  });

  const NAMES_REPORT = SIMPLE_REPORT.replace('</body>', '<label id="25"/><grid id="30"><column id="31"/><row id="32"><cell id="33"/></row></grid></body>');

  test('INV-7f: an element without a name cannot take one that is used or not valid', async () => {
    const { report } = await openXml(NAMES_REPORT);
    for (const name of ['Title', 'a.b', 'x/y']) {
      for (const [route, body] of [
        ['/api/element/25/rename', { name }],
        ['/api/elements/rename-batch', { items: [{ id: 24, name: 'Other' }, { id: 25, name: name === 'Title' ? 'Other' : name }] }],
        ['/api/element/25/property', { name: 'name', value: name }],
      ]) {
        const res = await post(route, body);
        assert.equal(res.status, 400, `${route} ${name}`);
        assert.ok(res.data.error, `${route} ${name}`);
        assert.equal(res.data.code, name === 'Title' ? 'NAME_TAKEN' : 'NAME_INVALID', `${route} ${name}`);
      }
    }
    assert.equal((await get('/api/report')).data.xml, report.xml, 'nothing changed');
    const free = await post('/api/element/25/rename', { name: 'Subtitle' });
    assert.equal(free.data.element.name, 'Subtitle');
  });

  test('INV-7f: a row, a cell and a column keep a label, also one that is used or not a valid name', async () => {
    await openXml(NAMES_REPORT);
    for (const id of [31, 32, 33]) {
      for (const name of ['Title', 'a.b', 'Header row']) {
        const res = await post(`/api/element/${id}/rename`, { name });
        assert.equal(res.status, 200, JSON.stringify(res.data));
        assert.equal(res.data.element.displayLabel, name);
      }
    }
  });

  test('INV-7c: a renamed computed column is followed in the dotted form, in scripts and in dynamic text, and only there', async () => {
    const other = `<oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Other" id="12">
      <list-property name="computedColumns"><structure><property name="name">Twice</property><expression name="expression" type="javascript">row.Net * 2</expression><property name="dataType">decimal</property></structure></list-property>
      <property name="dataSource">DS</property><xml-property name="queryText"><![CDATA[SELECT Net FROM other]]></xml-property>
    </oda-data-set></data-sets>`;
    await openXml(COMPUTED_REPORT
      .replace('</structure>', `</structure><structure><property name="name">Tax</property><expression name="expression" type="javascript">row.Net * 0.2 + row . Network + row["Net"]</expression><property name="dataType">decimal</property></structure>`)
      .replace('<property name="dataSource">', '<method name="onFetch"><![CDATA[row.Net = 1; narrow.Net = dataSetRow["Net"];]]></method><property name="dataSource">')
      .replace('</data-sets>', other)
      .replace('dataSetRow["Net"]', 'dataSetRow.Net')
      .replace('</table>', `<column id="31"/><detail><row id="32"><cell id="33">
        <text id="34"><property name="contentType">html</property><text-property name="content"><![CDATA[dataSetRow.Net is <VALUE-OF>dataSetRow.Net + dataSetRow['Net']</VALUE-OF> <VALUE-OF>row["Net"]</VALUE-OF>]]></text-property></text>
        <label id="35"><method name="onCreate"><![CDATA[var a = dataSetRow.Net, b = row.Net;]]></method></label>
      </cell></row></detail></table>`));
    const res = await post('/api/data/dataset/11/computed-column', { op: 'update', index: 0, name: 'Net total' });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const { xml } = (await get('/api/report')).data;
    for (const kept of [
      'row["Net total"] * 0.2 + row . Network + row["Net total"]',
      'row["Net total"] = 1; narrow.Net = dataSetRow["Net total"];',
      'type="javascript">dataSetRow["Net total"]<',
      `dataSetRow.Net is <VALUE-OF>dataSetRow["Net total"] + dataSetRow['Net total']</VALUE-OF> <VALUE-OF>row["Net"]</VALUE-OF>`,
      // On the page, row is the column of the table: its name did not change
      'var a = dataSetRow["Net total"], b = row.Net;',
      'row.Net * 2',
    ]) assert.ok(xml.includes(kept), `${kept}\n${xml.match(/<data-sets>[\s\S]*<\/body>/)?.[0]}`);
    await post('/api/undo');
    assert.ok(!(await get('/api/report')).data.xml.includes('Net total'), 'one step to undo');
  });

  // Q and P both compute "x". What joins them names their columns "Q::x" and "P::x", or "Q1::x" and "Q2::x" for Q with itself.
  const queryWith = (name, id) => `<oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="${name}" id="${id}">
    <list-property name="computedColumns"><structure><property name="name">x</property><expression name="expression" type="javascript">1</expression><property name="dataType">decimal</property></structure></list-property>
    <property name="dataSource">DS</property><xml-property name="queryText"><![CDATA[SELECT id FROM t]]></xml-property></oda-data-set>`;
  const join = (name, id, left, right, onLeft, onRight, more = '') => `<joint-data-set name="${name}" id="${id}">${more}
    <list-property name="joinConditions"><structure><property name="joinType">inner</property><property name="joinOperator">eq</property>
      <property name="leftDataSet">${left}</property><property name="rightDataSet">${right}</property>
      <expression name="leftExpression" type="javascript">${onLeft}</expression><expression name="rightExpression" type="javascript">${onRight}</expression></structure></list-property>
    <simple-property-list name="dataSets"><value>${left}</value>${left === right ? '' : `<value>${right}</value>`}</simple-property-list></joint-data-set>`;
  const showing = (dataSet, id, ...reads) => `<table id="${id}"><property name="dataSet">${dataSet}</property><list-property name="boundDataColumns">${reads.map((read, i) =>
    `<structure><property name="name">c${i}</property><expression name="expression" type="javascript">${read}</expression></structure>`).join('')}</list-property></table>`;
  const columnsReport = (sets, body) => COMPUTED_REPORT
    .replace(/<data-sets>[\s\S]*<\/data-sets>/, () => `<data-sets>${queryWith('Q', 11)}${queryWith('P', 12)}${sets}</data-sets>`)
    .replace(/<body>[\s\S]*<\/body>/, () => `<body>${body}</body>`);
  const renameColumn = (id, name, index = 0) => post(`/api/data/dataset/${id}/computed-column`, { op: 'update', index, name });
  /** Every read of a column, by the id of the element that holds it, in the order of the file. */
  const readsOf = (xml, id) => [...(xml.match(new RegExp(`id="${id}">[\\s\\S]*?(?=</(?:table|joint-data-set|oda-data-set)>)`))?.[0] ?? '').matchAll(/type="javascript">([^<]*)</g)].map((m) => m[1]);

  test('INV-7c: a renamed computed column is followed in what joins its data set, on its side only', async () => {
    const own = `<list-property name="computedColumns"><structure><property name="name">x</property><expression name="expression" type="javascript">row["Q::x"] + row["P::x"]</expression><property name="dataType">decimal</property></structure></list-property>`;
    const lists = `<list-property name="resultSetHints"><structure><property name="position">1</property><property name="name">Q::x</property></structure><structure><property name="position">2</property><property name="name">P::x</property></structure></list-property>
      <list-property name="columnHints"><structure><property name="columnName">Q::x</property></structure><structure><property name="columnName">P::x</property></structure></list-property>`;
    const { report } = await openXml(columnsReport(
      join('J', 13, 'Q', 'P', 'dataSetRow["x"]', 'dataSetRow["x"]', own + lists)
        + join('Right', 14, 'P', 'Q', 'dataSetRow["x"]', 'row.x')
        + join('Self', 15, 'Q', 'Q', 'dataSetRow["x"]', 'dataSetRow["x"]')
        + join('Twice', 16, 'J', 'P', 'dataSetRow["Q::x"] + dataSetRow["x"]', 'dataSetRow["x"]'),
      showing('J', 30, 'dataSetRow["Q::x"]', 'dataSetRow["P::x"]', 'dataSetRow["x"]')
        + showing('Self', 31, 'dataSetRow["Q1::x"]', "dataSetRow['Q2::x']", 'dataSetRow["Q::x"]')
        + showing('Twice', 32, 'dataSetRow["J::Q::x"]', 'dataSetRow["J::P::x"]', 'dataSetRow["P::x"]', 'dataSetRow["J::x"]')
        + showing('P', 33, 'dataSetRow["x"]'),
    ));
    const before = report.xml;
    const res = await renameColumn(11, 'y');
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const { xml } = (await get('/api/report')).data;
    assert.deepEqual(Object.fromEntries([13, 14, 15, 16, 30, 31, 32, 33].map((id) => [id, readsOf(xml, id)])), {
      13: ['row["Q::y"] + row["P::x"]', 'dataSetRow["y"]', 'dataSetRow["x"]'],
      14: ['dataSetRow["x"]', 'row["y"]'],
      15: ['dataSetRow["y"]', 'dataSetRow["y"]'],
      16: ['dataSetRow["Q::y"] + dataSetRow["x"]', 'dataSetRow["x"]'],
      30: ['dataSetRow["Q::y"]', 'dataSetRow["P::x"]', 'dataSetRow["x"]'],
      // BIRT knows no "Q::x" there
      31: ['dataSetRow["Q1::y"]', "dataSetRow['Q2::y']", 'dataSetRow["Q::x"]'],
      32: ['dataSetRow["J::Q::y"]', 'dataSetRow["J::P::x"]', 'dataSetRow["P::x"]', 'dataSetRow["J::x"]'],
      33: ['dataSetRow["x"]'],
    });
    assert.deepEqual([...xml.matchAll(/<property name="(?:name|columnName)">([QP]::\w)</g)].map((m) => m[1]).sort(), ['P::x', 'P::x', 'Q::y', 'Q::y']);
    await post('/api/undo');
    assert.equal((await get('/api/report')).data.xml, before, 'one step to undo');
  });

  test('INV-7c: a renamed column of a joined data set is not the one its conditions compare', async () => {
    const own = `<list-property name="computedColumns"><structure><property name="name">x</property><expression name="expression" type="javascript">1</expression><property name="dataType">decimal</property></structure></list-property>`;
    await openXml(columnsReport(join('J', 13, 'Q', 'P', 'dataSetRow["x"]', 'dataSetRow["x"]', own), showing('J', 30, 'dataSetRow["x"]', 'dataSetRow["Q::x"]')));
    // By the other route
    const res = await post('/api/element/13/structure', { name: 'computedColumns', action: 'update', index: 0, item: { name: 'y' } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const { xml } = (await get('/api/report')).data;
    assert.deepEqual(readsOf(xml, 13), ['1', 'dataSetRow["x"]', 'dataSetRow["x"]']);
    assert.deepEqual(readsOf(xml, 30), ['dataSetRow["y"]', 'dataSetRow["Q::x"]']);
  });

  test('INV-7c: data sets that join each other without end do not stop a rename', async () => {
    await openXml(columnsReport(
      join('A', 13, 'Q', 'B', 'dataSetRow["x"]', 'dataSetRow["x"]') + join('B', 14, 'P', 'A', 'dataSetRow["x"]', 'dataSetRow["Q::x"]'), ''));
    const res = await renameColumn(11, 'y');
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const { xml } = (await get('/api/report')).data;
    assert.deepEqual([readsOf(xml, 13), readsOf(xml, 14)], [['dataSetRow["y"]', 'dataSetRow["x"]'], ['dataSetRow["x"]', 'dataSetRow["Q::y"]']]);
  });

  const scripted = (id, script) => `<label id="${id}"><method name="onCreate"><![CDATA[${script}]]></method></label>`;
  const inTable = (content) => (xml) => xml.replace('</table>', () => `<column id="31"/><detail><row id="32"><cell id="33">${content}</cell></row></detail></table>`);
  const scriptOf = (xml, id) => xml.match(new RegExp(`id="${id}">\\s*<method name="onCreate"><!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`))?.[1];
  const renameBinding = (body) => post('/api/element/30/rename-binding', { name: 'Net', newName: 'Total', ...body });

  test('INV-7d: a renamed binding is followed where a script reads it from the data of the row', async () => {
    const inner = `<table id="40"><property name="dataSet">Q</property><list-property name="boundDataColumns"><structure><property name="name">Net</property><expression name="expression" type="javascript">1</expression></structure></list-property>
      <column id="41"/><detail><row id="42"><cell id="43">${scripted(44, 'this.getRowData().getColumnValue("Net");')}</cell></row></detail></table>`;
    const { report } = await openXml(inTable(
      scripted(34, `var a = this.getRowData().getColumnValue("Net"), b = this . getRowData( ).getColumnValue( 'Net' ), c = this.getRowData().getColumnValue("Network");`)
        + scripted(35, 'var data = this.getRowData();\nif (data.getColumnValue("Net") > row["Net"]) metadata.getColumn("Net");')
        + inner,
    )(COMPUTED_REPORT));
    assert.equal((await renameBinding({ preview: true })).data.count, 4);
    const res = await renameBinding({});
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const { xml } = (await get('/api/report')).data;
    assert.equal(scriptOf(xml, 34), `var a = this.getRowData().getColumnValue("Total"), b = this . getRowData( ).getColumnValue( 'Total' ), c = this.getRowData().getColumnValue("Network");`);
    assert.equal(scriptOf(xml, 35), 'var data = this.getRowData();\nif (data.getColumnValue("Total") > row["Total"]) metadata.getColumn("Net");');
    assert.equal(scriptOf(xml, 44), 'this.getRowData().getColumnValue("Net");', 'the table inside has its own');
    await post('/api/undo');
    assert.equal((await get('/api/report')).data.xml, report.xml, 'one step to undo');

    // It reads the binding, which keeps its name when the column of the data set changes
    assert.equal((await renameColumn(11, 'Other')).status, 200);
    const after = (await get('/api/report')).data.xml;
    assert.ok(after.includes('dataSetRow["Other"]'));
    assert.equal(scriptOf(after, 34), scriptOf(report.xml, 34));
  });

  test('INV-7d: a binding read from the data of a row that is not known is not renamed', async () => {
    for (const script of [
      'this.getParent().getRowData().getColumnValue("Net");',
      'var d = this.getRowData(); d = other; d.getColumnValue("Net");',
    ]) {
      const { report } = await openXml(inTable(scripted(34, script))(COMPUTED_REPORT));
      for (const preview of [true, false]) {
        const res = await renameBinding({ preview });
        assert.equal(res.data.code, 'RENAME_LEFT', `${script} ${JSON.stringify(res.data).slice(0, 200)}`);
        assert.deepEqual(res.data.detail.ids, [34]);
      }
      const now = (await get('/api/report')).data;
      assert.equal(now.xml, report.xml);
      assert.equal(now.canUndo, false);
    }
  });

  // What BIRT accepts there besides row["..."]: it makes a binding of its own for it
  const chart = (dataSet, reads, binding = '') => `<extended-item extensionName="Chart" id="50"><xml-property name="xmlRepresentation"><![CDATA[<model:ChartWithoutAxes xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:model="http://www.birt.eclipse.org/ChartModel" xmlns:layout="http://www.birt.eclipse.org/ChartModelLayout" xmlns:type="http://www.birt.eclipse.org/ChartModelType"><Version>2.6.1</Version><Type>Pie Chart</Type><Block><Children xsi:type="layout:TitleBlock"><Label><Caption><Value>Title</Value><Font/></Caption></Label></Children><Children xsi:type="layout:Plot"/><Children xsi:type="layout:Legend"/></Block><SeriesDefinitions><Series xsi:type="type:PieSeries"><DataDefinition><Definition>${reads.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}</Definition></DataDefinition></Series></SeriesDefinitions></model:ChartWithoutAxes>]]></xml-property>
    <property name="dataSet">${dataSet}</property><list-property name="boundDataColumns"><structure><property name="name">x</property><expression name="expression" type="javascript">${binding}</expression></structure></list-property></extended-item>`;

  test('INV-7c: a computed column a chart reads by a binding is followed, one it reads itself is not renamed', async () => {
    const joined = join('J', 13, 'Q', 'P', 'dataSetRow["x"]', 'dataSetRow["x"]');
    await openXml(columnsReport(joined, chart('Q', 'row["x"]', 'dataSetRow["x"]')));
    assert.equal((await renameColumn(11, 'y')).status, 200);
    const { xml } = (await get('/api/report')).data;
    assert.ok(xml.includes('type="javascript">dataSetRow["y"]<'));
    assert.ok(xml.includes('<Definition>row[&quot;x&quot;]<'));

    for (const [dataSet, reads] of [['Q', 'dataSetRow["x"]'], ['J', 'dataSetRow["Q::x"]']]) {
      const { report } = await openXml(columnsReport(joined, chart(dataSet, reads, '1')));
      for (const rename of [
        () => renameColumn(11, 'y'),
        () => post('/api/element/11/structure', { name: 'computedColumns', action: 'update', index: 0, item: { name: 'y' } }),
      ]) {
        const res = await rename();
        assert.equal(res.data.code, 'RENAME_LEFT', JSON.stringify(res.data).slice(0, 200));
        assert.deepEqual(res.data.detail.ids, [50]);
      }
      const now = (await get('/api/report')).data;
      assert.equal(now.xml, report.xml);
      assert.equal(now.canUndo, false);
      // The column of the same name of another data set
      assert.equal((await renameColumn(12, 'y')).status, 200);
      assert.ok((await get('/api/report')).data.xml.includes(`<Definition>${reads.replaceAll('"', '&quot;')}<`));
    }
  });

  test('INV-7c: a chart that reads a column with a sign XML writes its own way is found too', async () => {
    const named = (reads) => columnsReport('', chart('Q', reads, '1')).replaceAll('<property name="name">x</property>', '<property name="name">A&amp;B</property>');
    await openXml(named('dataSetRow["A&B"]'));
    assert.equal((await renameColumn(11, 'y')).data.code, 'RENAME_LEFT');
    await openXml(named('row["A&B"]'));
    assert.equal((await post('/api/element/50/rename-binding', { name: 'A&B', newName: 'y' })).data.code, 'RENAME_LEFT');
  });

  // What a cube names is written into the report twice: with the old name, and as it has to be afterwards
  const named = (name, id, column = 'x') => queryWith(name, id).replace('<property name="name">x<', `<property name="name">${column}<`);
  const cubesReport = (sets, cubes, body = '') => COMPUTED_REPORT
    .replace(/<data-sets>[\s\S]*<\/data-sets>/, () => `<data-sets>${sets}</data-sets>${cubes ? `<cubes>${cubes}</cubes>` : ''}`)
    .replace(/<body>[\s\S]*<\/body>/, () => `<body>${body}</body>`);
  const formula = (name, code) => `<expression name="${name}" type="javascript">${code}</expression>`;
  const keep = (code) => `<list-property name="filter"><structure><property name="operator">is-not-null</property>${formula('expr', code)}</structure></list-property>`;
  const dimension = (name, id, column, { dataSet = '', keys = '', filter = '' } = {}) => `<tabular-dimension name="${name}" id="${id}"><property name="defaultHierarchy">${name}H</property><property name="hierarchies"><tabular-hierarchy name="${name}H" id="${id + 1}">
    ${filter}${dataSet && `<property name="dataSet">${dataSet}</property>`}${keys}<property name="levels"><tabular-level name="L" id="${id + 2}"><property name="dataType">string</property><property name="levelType">dynamic</property>
      <property name="columnName">${column}</property>${formula('displayColumnName', `dataSetRow["${column}"] + row["x"]`)}${formula('memberACLExpression', `dataSetRow["${column}"]`)}
      <list-property name="attributes"><structure><property name="name">${column}</property><property name="dataType">string</property></structure><structure><property name="name">id</property><property name="dataType">string</property></structure></list-property>
    </tabular-level></property></tabular-hierarchy></property></tabular-dimension>`;
  const cube = (name, id, dataSet, column, dimensions, more = '') => `<tabular-cube name="${name}" id="${id}">${keep(`dataSetRow["${column}"]`)}${more}<property name="dataSet">${dataSet}</property>
    <property name="dimensions">${dimensions}</property>
    <property name="measureGroups"><tabular-measure-group name="${name}G" id="${id + 1}"><property name="measures">
      <tabular-measure name="${name}M" id="${id + 2}"><property name="function">sum</property>${formula('measureExpression', `dataSetRow["${column}"] + row["x"]`)}<property name="dataType">float</property></tabular-measure>
      <tabular-measure name="${name}C" id="${id + 3}">${formula('measureExpression', 'measure["x"]')}<property name="isCalculated">true</property><property name="dataType">float</property></tabular-measure></property></tabular-measure-group></property></tabular-cube>`;
  const starJoin = (hierarchy, cubeKey, hierarchyKey) => `<list-property name="dimensionConditions"><structure><property name="hierarchy">${hierarchy}</property><list-property name="joinConditions"><structure>
    <property name="cubeKey">${cubeKey}</property><property name="hierarchyKey">${hierarchyKey}</property></structure></list-property></structure></list-property>`;
  const primary = (column) => `<simple-property-list name="primaryKeys"><value>${column}</value></simple-property-list>`;
  const crosstab = (id, of, ...reads) => `<extended-item extensionName="Crosstab" id="${id}"><property name="cube">${of}</property><list-property name="boundDataColumns">${reads.map((read, i) =>
    `<structure><property name="name">c${i}</property>${formula('expression', read)}</structure>`).join('')}</list-property></extended-item>`;

  /** `write('old')` becomes `write('new')`, to the last character, and one undo brings it back. */
  async function follows(write, rename) {
    const wanted = (await openXml(write(true))).report.xml;
    const { report } = await openXml(write(false));
    const res = await rename();
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 400));
    assert.equal((await get('/api/report')).data.xml, wanted);
    await post('/api/undo');
    const now = (await get('/api/report')).data;
    assert.equal(now.xml, report.xml, 'one step to undo');
    assert.equal(now.canUndo, false);
  }

  test('INV-7c: a renamed computed column is followed in a cube, and not in the cube of another data set', async () => {
    await follows((done) => {
      const q = done ? 'y' : 'x';
      return cubesReport(named('Q', 11, q) + named('P', 12),
        // One dimension reads the rows of the cube, the other those of its own data set
        cube('A', 80, 'Q', q, dimension('D', 100, q) + dimension('E', 110, 'x', { dataSet: 'P', keys: primary('x'), filter: keep('dataSetRow["x"]') }), starJoin('EH', q, 'x'))
          + cube('B', 90, 'P', 'x', dimension('F', 120, 'x') + dimension('G', 130, q, { dataSet: 'Q', keys: primary(q), filter: keep(`dataSetRow["${q}"]`) }), starJoin('GH', 'x', q)),
        crosstab(50, 'A', `dimension["D"]["L"]["${q}"]`, `dimension['D']['L']['${q}']`, 'dimension["E"]["L"]["x"]', 'dimension["D"]["x"]', 'measure["x"]', 'dimension["D"]["L"]["id"]')
          + crosstab(51, 'B', 'dimension["F"]["L"]["x"]', `dimension["G"]["L"]["${q}"]`, 'dimension["D"]["L"]["x"]'));
    }, () => renameColumn(11, 'y'));
  });

  test('INV-7c: a renamed computed column is followed in a cube on what joins its data set, on its side only', async () => {
    await follows((done) => {
      const q = done ? 'y' : 'x';
      return cubesReport(named('Q', 11, q) + named('P', 12) + join('J', 13, 'Q', 'P', `dataSetRow["${q}"]`, 'dataSetRow["x"]') + join('Self', 14, 'Q', 'Q', `dataSetRow["${q}"]`, `dataSetRow["${q}"]`),
        cube('A', 80, 'J', `Q::${q}`, dimension('D', 100, `Q::${q}`) + dimension('E', 110, 'P::x'))
          + cube('B', 90, 'Self', `Q2::${q}`, dimension('F', 120, `Q1::${q}`) + dimension('G', 130, 'Q::x')),
        crosstab(50, 'A', `dimension["D"]["L"]["Q::${q}"]`, 'dimension["E"]["L"]["P::x"]'));
    }, () => renameColumn(11, 'y'));
  });

  const hints = (...columns) => `<list-property name="resultSetHints">${columns.map((c, i) => `<structure><property name="position">${i + 1}</property><property name="name">${c}</property></structure>`).join('')}</list-property>
    <list-property name="columnHints">${columns.map((c) => `<structure><property name="columnName">${c}</property></structure>`).join('')}</list-property>`;
  const renameSet = (id, name) => post(`/api/element/${id}/rename`, { name });

  test('INV-7e: a renamed data set is followed in the cubes on it and on what joins it', async () => {
    await follows((done) => {
      const q = done ? 'N' : 'Q';
      return cubesReport(named(q, 11) + named('P', 12) + join('J', 13, q, 'P', 'dataSetRow["x"]', 'dataSetRow["x"]', hints(`${q}::x`, 'P::x')) + join('K', 14, 'J', 'P', `dataSetRow["${q}::x"]`, 'dataSetRow["x"]'),
        cube('A', 80, q, 'x', dimension('D', 100, 'x'))
          + cube('B', 90, 'J', `${q}::x`, dimension('E', 110, 'P::x') + dimension('F', 120, 'x', { dataSet: q, keys: primary('x') }), starJoin('FH', `${q}::x`, 'x'))
          + cube('C', 140, 'K', `J::${q}::x`, dimension('G', 150, 'P::x'))
          // Not the name of a joined column here
          + cube('Z', 160, 'P', 'Q::x', dimension('Y', 170, 'Q::x')),
        crosstab(50, 'B', 'dimension["E"]["L"]["P::x"]') + showing('K', 31, `dataSetRow["J::${q}::x"]`, 'dataSetRow["P::x"]'));
    }, () => renameSet(11, 'N'));
  });

  test('INV-7e: a data set joined with itself is followed on both sides, and one really named so is left alone', async () => {
    const write = (done) => {
      const q = done ? 'N' : 'Q';
      return cubesReport(named(q, 11) + named('Q1', 12) + join('Self', 13, q, q, 'dataSetRow["x"]', 'dataSetRow["x"]') + join('Other', 14, 'Q1', q, 'dataSetRow["x"]', 'dataSetRow["x"]')
        + join('Again', 15, 'Self', 'Q1', `dataSetRow["${q}1::x"]`, 'dataSetRow["x"]'),
      cube('A', 80, 'Self', `${q}1::x`, dimension('D', 100, `${q}2::x`)),
      showing('Self', 30, `dataSetRow["${q}1::x"]`, `dataSetRow['${q}2::x']`) + showing('Other', 31, 'dataSetRow["Q1::x"]', `dataSetRow["${q}::x"]`)
        + showing('Again', 32, `dataSetRow["Self::${q}2::x"]`, 'dataSetRow["Q1::x"]') + showing('Q1', 33, 'dataSetRow["x"]'));
    };
    await follows(write, () => renameSet(11, 'N'));
    await openXml(write(false));
    assert.equal((await post('/api/element/11/rename', { name: 'N', preview: true })).data.count, 16);
  });

  test('INV-7e: a column binding that has the name of a joined column keeps it', async () => {
    await follows((done) => {
      const q = done ? 'N' : 'Q';
      return cubesReport(named(q, 11) + named('P', 12) + join('J', 13, q, 'P', 'dataSetRow["x"]', 'dataSetRow["x"]'), '',
        `<table id="30"><property name="dataSet">J</property><list-property name="boundDataColumns"><structure><property name="name">Q::x</property>${formula('expression', `dataSetRow["${q}::x"]`)}</structure></list-property>
          <column id="31"/><detail><row id="32"><cell id="33"><text-data id="34">${formula('valueExpr', 'row["Q::x"]')}</text-data>${scripted(35, `this.getRowData().getColumnValue("Q::x"); this.getRowData().getExpressionValue('row["Q::x"]');`)}</cell></row></detail></table>`);
    }, () => renameSet(11, 'N'));
  });

  test('INV-7e: a data set whose joined column a chart reads itself is not renamed', async () => {
    const { report } = await openXml(cubesReport(named('Q', 11) + named('P', 12) + join('J', 13, 'Q', 'P', 'dataSetRow["x"]', 'dataSetRow["x"]'), '', chart('J', 'dataSetRow["Q::x"]', '1')));
    for (const more of [{ preview: true }, {}]) {
      const res = await post('/api/element/11/rename', { name: 'N', ...more });
      assert.equal(res.data.code, 'RENAME_LEFT', JSON.stringify(res.data).slice(0, 200));
      assert.deepEqual([res.data.detail.name, res.data.detail.ids], ['Q', [50]]);
    }
    const now = (await get('/api/report')).data;
    assert.equal(now.xml, report.xml);
    assert.equal(now.canUndo, false);
    assert.equal((await renameSet(12, 'N')).status, 200);
  });

  test('INV-7d: a renamed binding is followed in the older form that takes an expression', async () => {
    const write = (done) => {
      const [plain, single, double] = done ? [`row[\\"Total\\"]`, `row["Total"]`, `row[\\"Total\\"]`] : ['row[Net]', 'row["Net"]', 'row[\\"Net\\"]'];
      return inTable(scripted(34, `var a = this.getRowData().getExpressionValue("${plain}"), b = this.getRowData().getExpressionValue('${single}'), c = this.getRowData().getExpressionValue( "${double} * 2" );`)
        + scripted(35, `var data = this.getRowData();\ndata.getExpressionValue("${done ? plain : 'row.Net'}"); data.getExpressionValue("row[Network]"); data.getExpressionValue("Net"); data.getExpressionValue(1);`)
        + `<table id="40"><property name="dataSet">Q</property><list-property name="boundDataColumns"><structure><property name="name">Net</property>${formula('expression', '1')}</structure></list-property>
          <column id="41"/><detail><row id="42"><cell id="43">${scripted(44, 'this.getRowData().getExpressionValue("row[Net]");')}</cell></row></detail></table>`)(
        done ? COMPUTED_REPORT.replace(/(<table id="30">[\s\S]*?"name">)Net/, '$1Total') : COMPUTED_REPORT);
    };
    await follows(write, () => renameBinding({}));
    await openXml(write(false));
    assert.equal((await renameBinding({ preview: true })).data.count, 4);
    // It reads the binding, which keeps its name when the column of the data set changes
    assert.equal((await renameColumn(11, 'Other')).status, 200);
    assert.equal(scriptOf((await get('/api/report')).data.xml, 44), 'this.getRowData().getExpressionValue("row[Net]");');
  });

  test('INV-7d: the older form is not renamed for a row that is not known, or in a text that would not come back as it was', async () => {
    for (const script of [
      'this.getParent().getRowData().getExpressionValue("row[Net]");',
      `var d = this.getRowData(); d = other; d.getExpressionValue('row["Net"]');`,
      'this.getRowData().getExpressionValue("row[Net] +\\n1");',
    ]) {
      const { report } = await openXml(inTable(scripted(34, script))(COMPUTED_REPORT));
      for (const preview of [true, false]) {
        const res = await renameBinding({ preview });
        assert.equal(res.data.code, 'RENAME_LEFT', `${script} ${JSON.stringify(res.data).slice(0, 200)}`);
        assert.deepEqual(res.data.detail.ids, [34]);
      }
      assert.equal((await get('/api/report')).data.xml, report.xml);
    }
  });

  // Reading its columns takes a moment: time to change something else
  const SLOW_REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <parameters><scalar-parameter name="p" id="5"><property name="dataType">integer</property><simple-property-list name="defaultValue"><value type="constant">0</value></simple-property-list></scalar-parameter></parameters>
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="DS" id="10">
    <method name="beforeOpen"><![CDATA[var end = new Date().getTime() + 1500; while (new Date().getTime() < end) {}]]></method>
    <property name="odaDriverClass">org.eclipse.birt.report.data.oda.sampledb.Driver</property>
    <property name="odaURL">jdbc:classicmodels:sampledb</property>
    <property name="odaUser">ClassicModels</property>
  </oda-data-source></data-sources>
  <data-sets><oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Q" id="11">
    <property name="dataSource">DS</property>
    <xml-property name="queryText"><![CDATA[SELECT CUSTOMERNAME FROM CLASSICMODELS.CUSTOMERS WHERE CUSTOMERNUMBER > ?]]></xml-property>
  </oda-data-set></data-sets>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label name="Title" id="24"><text-property name="text">S0</text-property></label></body>
</report>
`;
  const connect = () => post('/api/data/dataset/11/inputs', { inputs: [{ position: 1, parameter: 'p' }] });
  const columnsOf = (report, name) => report.dataSets.find((d) => d.name === name).columns.map((c) => c.name);
  /** `edit` while `slow` reads the database. The engine still answers meanwhile. */
  async function meanwhile(slow, edit) {
    let done = false;
    const running = slow().finally(() => { done = true; });
    await new Promise((resolve) => setTimeout(resolve, 500));
    const edited = await edit();
    assert.equal(edited.status, 200, JSON.stringify(edited.data));
    assert.equal(done, false, 'the edit came during the reading');
    return running;
  }

  test('INV-8: a query edited while its columns are read does not get the columns of the old one', async () => {
    await openXml(SLOW_REPORT);
    const res = await meanwhile(connect, () => post('/api/element/11/property', { name: 'queryText', value: 'SELECT CITY FROM CLASSICMODELS.CUSTOMERS WHERE CUSTOMERNUMBER > ?' }));
    const { data: report } = await get('/api/report');
    assert.deepEqual(columnsOf(report, 'Q'), []);
    assert.equal(res.status, 409);
    assert.equal(res.data.code, 'NO_INPUT');
    assert.equal(report.undoLabel.includes('Connect'), false);
    // Tried again, it reads the new query
    assert.deepEqual(columnsOf((await connect()).data.report, 'Q'), ['CITY']);
  });

  test('INV-8: a change elsewhere while the columns are read is no reason to refuse them', async () => {
    await openXml(SLOW_REPORT);
    const res = await meanwhile(connect, () => post('/api/element/24/property', { name: 'text', value: 'S1' }));
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.deepEqual(columnsOf(res.data.report, 'Q'), ['CUSTOMERNAME']);
  });

  test('INV-8: a new data set keeps no columns read at an address that changed meanwhile', async () => {
    await openXml(SLOW_REPORT);
    const create = (name) => post('/api/data/dataset', { kind: 'oda', name, dataSource: 'DS', queryText: 'SELECT CITY FROM CLASSICMODELS.CUSTOMERS' });
    const moved = await meanwhile(() => create('New'), () => post('/api/element/10/property', { name: 'odaURL', value: 'jdbc:none:other' }));
    assert.equal(moved.status, 200, JSON.stringify(moved.data));
    assert.deepEqual(columnsOf(moved.data.report, 'New'), []);
    assert.match(moved.data.columnsError, /changed/);
    await post('/api/element/10/property', { name: 'odaURL', value: 'jdbc:classicmodels:sampledb' });
    const same = await meanwhile(() => create('Next'), () => post('/api/element/24/property', { name: 'text', value: 'S1' }));
    assert.deepEqual(columnsOf(same.data.report, 'Next'), ['CITY']);
  });
});
