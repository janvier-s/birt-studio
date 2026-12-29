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
