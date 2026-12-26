// A new total shows itself at the end of the table or of its group, and the windows know an Axelor BIRT
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { freeName, isAxelorReport } from '../../web/src/lib/form-text.ts';

const binding = (name) => `<structure><property name="name">${name}</property><expression name="expression" type="javascript">dataSetRow["${name}"]</expression><property name="dataType">string</property></structure>`;
const cells = (row, inside = ['', '', '']) => `<row id="${row}">${inside.map((x, i) => `<cell id="${row + 1 + i}">${x}</cell>`).join('')}</row>`;
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources>
    <oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Base" id="4">
      <property name="odaDriverClass">org.apache.derby.iapi.jdbc.AutoloadedDriver</property>
      <property name="odaURL">jdbc:derby:memory:totals;create=true</property>
    </oda-data-source>
  </data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Ventes" id="5">
      <property name="dataSource">Base</property>
      <xml-property name="queryText"><![CDATA[SELECT v.CLIENT, v.VILLE, v.MONTANT FROM (VALUES ('A','Paris',10),('B','Lyon',20),('C','Paris',12)) AS v(CLIENT, VILLE, MONTANT)]]></xml-property>
    </oda-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><table id="10"><property name="dataSet">Ventes</property>
    <list-property name="boundDataColumns">${['CLIENT', 'VILLE', 'MONTANT'].map(binding).join('')}</list-property>
    <column id="11"/><column id="12"/><column id="13"/>
    <group id="20"><property name="groupName">Villes</property><expression name="keyExpr" type="javascript">row["VILLE"]</expression></group>
    <detail>${cells(30, ['CLIENT', 'MONTANT', 'VILLE'].map((c, i) => `<data id="${40 + i}"><property name="resultSetColumn">${c}</property></data>`))}</detail>
  </table></body>
</report>`;

describe('Totals that show themselves', { timeout: 120_000 }, () => {
  let stack, dir;
  const call = async (url, json) => {
    const res = await stack.daemonFetch(url, json ? { method: 'POST', json } : {});
    return { status: res.status, data: await res.json() };
  };
  const total = (over) => call('/api/table/10/bind-column', { columnName: 'MONTANT', dataType: 'decimal', aggregateFunction: 'SUM', expression: 'dataSetRow["MONTANT"]', showTotal: true, ...over });
  const find = (node, id) => {
    if (node?.id === id) return node;
    for (const slot of node?.slots ?? []) for (const child of slot.children) { const hit = find(child, id); if (hit) return hit; }
    return null;
  };
  /** The rows of a section, each cell as the names or texts it shows */
  const rows = async (owner, name) => {
    const { data } = await call('/api/report');
    const node = find(data.body[0], owner);
    return (node.slots.find((s) => s.name === name)?.children ?? []).map((row) =>
      row.slots.flatMap((s) => s.children).map((cell) => cell.slots.flatMap((s) => s.children).map((x) => x.resultSetColumn ?? x.text).join('+')));
  };

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-totals-'));
    const file = path.join(dir, 'ventes.rptdesign');
    writeFileSync(file, XML);
    stack = await startTestStack({ daemonPort: 4494, bridgePort: 4495, homeDir: dir });
    assert.equal((await call('/api/open', { path: file })).status, 200);
  });
  after(async () => { await stack?.stop(); rmSync(dir, { recursive: true, force: true }); });

  test('goes under its column, with its text on the left, in one step to undo', async () => {
    const res = await total({ bindingName: 'sum_montant', totalLabel: 'Total à payer' });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.deepEqual(await rows(10, 'footer'), [['Total à payer', 'sum_montant', '']]);
    assert.equal((await call('/api/undo', {})).status, 200);
    assert.deepEqual(await rows(10, 'footer'), []);
  });

  test('a second total gets its own row when the place is taken, and a count goes first', async () => {
    await total({ bindingName: 'sum_montant', totalLabel: 'Total' });
    await total({ bindingName: 'ave_montant', aggregateFunction: 'AVE', totalLabel: 'Moyenne' });
    await total({ bindingName: 'count', columnName: '', expression: '1', dataType: 'integer', aggregateFunction: 'COUNT', totalLabel: 'Ventes' });
    assert.deepEqual(await rows(10, 'footer'), [['Total', 'sum_montant', ''], ['Moyenne', 'ave_montant', ''], ['Ventes+count', '', '']]);
  });

  test('a total of a group goes at the end of that group', async () => {
    const res = await total({ bindingName: 'par_ville', aggregateOn: 'Villes', totalLabel: '' });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.deepEqual(await rows(20, 'footer'), [['', 'par_ville', '']]);
    const wrong = await total({ bindingName: 'perdu', aggregateOn: 'Absent' });
    assert.notEqual(wrong.status, 200);
    assert.ok(!JSON.stringify((await call('/api/report')).data.body).includes('perdu'), 'nothing is left behind');
  });

  test('computes the right values, and counts every row', async () => {
    const value = async (name) => {
      const ask = () => call('/api/data/dataset/5/preview', { mode: 'live', elementId: 10, property: 'computedColumns', expression: `row["${name}"]` });
      let res = await ask();
      // A busy computer can pass the 6 seconds a calculation has: only that answer is asked again
      for (let n = 0; n < 4 && ['STILL_RUNNING', 'BUSY'].includes(res.data.code); n++) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        res = await ask();
      }
      assert.equal(res.data.ok, true, JSON.stringify(res.data));
      return Number(res.data.value);
    };
    assert.equal(await value('sum_montant'), 42);
    assert.equal(await value('ave_montant'), 14);
    assert.equal(await value('count'), 3);
  });

  test('not shown unless asked', async () => {
    const before = await rows(10, 'footer');
    assert.equal((await total({ bindingName: 'cache', showTotal: false })).status, 200);
    assert.deepEqual(await rows(10, 'footer'), before);
  });
});

test('an Axelor BIRT is recognised by what Axelor puts in it, not by a table name', () => {
  const says = (xml) => isAxelorReport({ xml });
  assert.ok(says('importPackage(Packages.com.axelor.apps.tool)'));
  assert.ok(says('left join meta_translation t'));
  assert.ok(says('<scalar-parameter name="AttachmentPath" id="3">'));
  assert.ok(says('<property name="odaURL">jdbc:postgresql://localhost:5432/axelor</property>'));
  assert.ok(!says(XML));
  assert.ok(!says('<property name="author">someone at Axelor</property>'));
});

test('a name already taken gets a number', () => {
  assert.equal(freeName('sum_x', []), 'sum_x');
  assert.equal(freeName('sum_x', ['sum_x', 'sum_x_2']), 'sum_x_3');
});
