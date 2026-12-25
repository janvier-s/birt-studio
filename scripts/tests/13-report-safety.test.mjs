// Nothing in the report may be lost, moved or changed without the user asking for it
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findNode, startTestStack } from './_harness.mjs';

const design = (body, head = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
${head}<property name="units">in</property>
<page-setup><simple-master-page name="Page" id="2"/></page-setup>
<body>${body}</body></report>`;

const label = (id, text) => `<label id="${id}"><text-property name="text">${text}</text-property></label>`;

/** 3 columns, 3 rows, letters A to I in cells 101 to 109. A goes over the first two rows when `merged`. */
function grid(merged, columns = '<column id="11"/><column id="12"/><column id="13"/>') {
  const cell = (n) => `<cell id="${101 + n}">${merged && n === 0 ? '<property name="rowSpan">2</property>' : ''}${label(201 + n, 'ABCDEFGHI'[n])}</cell>`;
  const row = (r) => `<row id="${21 + r}">${[0, 1, 2].map((c) => r * 3 + c).filter((n) => !(merged && n === 3)).map(cell).join('')}</row>`;
  return `<grid id="10">${columns}${[0, 1, 2].map(row).join('')}</grid>`;
}

const DATA = `<data-sources><script-data-source name="Source" id="5"/></data-sources>
<data-sets><script-data-set name="Ventes" id="6">
<list-property name="resultSetHints">
<structure><property name="position">1</property><property name="name">ville</property><property name="dataType">string</property></structure>
<structure><property name="position">2</property><property name="name">jour</property><property name="dataType">date-time</property></structure>
</list-property><property name="dataSource">Source</property>
<method name="open"><![CDATA[n = 0;]]></method>
<method name="fetch"><![CDATA[if (n++ > 0) return false; row["ville"] = "Orléans"; row["jour"] = new Date(2024, 0, 1); return true;]]></method>
</script-data-set></data-sets>`;

const TABLE = `<table id="10"><property name="dataSet">Ventes</property>
<list-property name="boundDataColumns">
<structure><property name="name">ville</property><expression name="expression" type="javascript">dataSetRow["ville"].toUpperCase()</expression><property name="dataType">string</property></structure>
<structure><property name="name">total</property><property name="dataType">integer</property><simple-property-list name="aggregateOn"><value>Groupe</value></simple-property-list><property name="aggregateFunction">COUNT</property></structure>
</list-property><column id="11"/>
<header><row id="21"><cell id="101"/></row></header>
<group id="20"><property name="groupName">Groupe</property><expression name="keyExpr" type="javascript">row["ville"]</expression>
<header><row id="22"><cell id="102"><data id="202"><property name="resultSetColumn">total</property></data></cell></row></header></group>
<detail><row id="23"><cell id="103"><data id="203"><property name="resultSetColumn">ville</property></data></cell></row></detail></table>`;

/** One text per row, such as "A2|B|C": the text of each cell, then its rowSpan or "c" and its colSpan. */
function shape(report) {
  const rows = findNode(report.body, (n) => n.id === 10).slots.flatMap((s) => s.children).filter((n) => n.type === 'Row');
  return rows.map((row) =>
    row.slots[0].children
      .map((c) => `${c.slots[0].children.map((x) => x.text).join('+') || '.'}${c.rowSpan > 1 ? c.rowSpan : ''}${c.colSpan > 1 ? `c${c.colSpan}` : ''}`)
      .join('|'),
  );
}

describe('Report safety', () => {
  let stack;
  let dir;

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-safety-'));
    stack = await startTestStack({ daemonPort: 4311, bridgePort: 4310 });
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const send = async (method, url, json) => {
    const res = await stack.bridgeFetch(url, { method, json, signal: AbortSignal.timeout(15000) });
    return { status: res.status, ...(await res.json()) };
  };
  const post = (url, json = {}) => send('POST', url, json);
  async function open(xml, name = 'rapport.rptdesign') {
    const file = path.join(dir, name);
    writeFileSync(file, xml);
    const res = await post('/api/open', { path: file });
    assert.equal(res.status, 200, res.error);
    return file;
  }
  const op = async (id, body) => {
    const res = await post(`/api/table/${id}/op`, body);
    assert.equal(res.status, 200, res.error);
    return shape(res.report);
  };

  test('table operations keep the content next to a cell merged downwards', async () => {
    const cases = [
      ['deleteColumn', 10, { colIndex: 1 }, ['A2|C', 'F', 'G|I']],
      ['deleteColumn', 10, { colIndex: 0 }, ['B|C', 'E|F', 'H|I']],
      ['insertColumn', 10, { colIndex: 1 }, ['A2|.|B|C', '.|E|F', 'G|.|H|I']],
      ['insertColumn', 105, { direction: 'right' }, ['A2|B|.|C', 'E|.|F', 'G|H|.|I']],
      ['insertRow', 21, { direction: 'below' }, ['A3|B|C', '.|.', 'E|F', 'G|H|I']],
      ['insertRow', 22, { direction: 'below' }, ['A2|B|C', 'E|F', '.|.|.', 'G|H|I']],
      ['deleteRow', 21, {}, ['A|E|F', 'G|H|I']],
      ['deleteRow', 22, {}, ['A|B|C', 'G|H|I']],
      ['mergeCells', 105, { direction: 'down' }, ['A2|B|C', 'E+H2|F', 'G|I']],
      ['splitCell', 101, {}, ['A|B|C', '.|E|F', 'G|H|I']],
    ];
    for (const [name, id, options, expected] of cases) {
      await open(design(grid(true)));
      assert.deepEqual(await op(id, { op: name, ...options }), expected, `${name} on #${id}`);
      const undone = await post('/api/undo');
      assert.deepEqual([shape(undone), undone.canUndo], [['A2|B|C', 'E|F', 'G|H|I'], false], `one undo after ${name}`);
    }
    await open(design(grid(true)));
    const refused = await post('/api/table/107/op', { op: 'mergeCells', direction: 'down' });
    assert.equal(refused.status, 400);
  });

  test('columns described together, or not at all, stay right', async () => {
    const columns = (report) => report.xml.match(/<grid[\s\S]*?<row/)[0].replace(/\s+/g, ' ');
    await open(design(grid(false, '<column id="11"><property name="repeat">2</property></column><column id="12"/>')));
    let res = await post('/api/table/10/op', { op: 'insertColumn', colIndex: 1 });
    assert.match(columns(res.report), /<property name="repeat">3<\/property> <\/column> <column id="12"\/> <row/);
    await open(design(grid(false, '')));
    res = await post('/api/table/10/op', { op: 'insertColumn', colIndex: 3 });
    assert.doesNotMatch(columns(res.report), /<column/);
    assert.deepEqual(await op(10, { op: 'insertRow' }), ['A|B|C|.', 'D|E|F|.', 'G|H|I|.', '.|.|.|.']);
  });

  test('a cell, a row or a column is never taken out alone', async () => {
    await open(design(grid(true)));
    assert.deepEqual(shape((await send('DELETE', '/api/element/102')).report), ['A2|.|C', 'E|F', 'G|H|I']);
    assert.deepEqual(shape((await send('DELETE', '/api/element/13')).report), ['A2|.', 'E', 'G|H']);
    assert.deepEqual(shape((await send('DELETE', '/api/element/21')).report), ['A|E', 'G|H']);
    await open(design(grid(true)));
    for (const [url, body] of [
      ['/api/element/102/duplicate', {}],
      ['/api/element/102/move', { targetParentId: 23 }],
      ['/api/element/21/duplicate', {}],
      ['/api/element/23/move', { targetParentId: 10, position: 1 }],
    ]) assert.equal((await post(url, body)).status, 400, url);
    assert.deepEqual(shape((await post('/api/element/23/duplicate')).report), ['A2|B|C', 'E|F', 'G|H|I', 'G|H|I']);
  });

  test('a dropped column does not change a binding of the same name', async () => {
    await open(design(TABLE, DATA));
    const drop = { columnName: 'ville', displayName: 'ville', dataType: 'string', dataSetName: 'Ventes', targetCellId: 103 };
    const first = await post('/api/table/10/bind-column', drop);
    assert.equal(first.bindingName, 'ville_1');
    assert.match(first.report.xml, /toUpperCase/);
    assert.equal((await post('/api/table/10/bind-column', drop)).bindingName, 'ville_1', 'the plain binding is used again');
  });

  test('renaming a group keeps its totals', async () => {
    for (const [url, body] of [
      ['/api/table/10/group', { action: 'update', groupId: 20, name: 'Par ville' }],
      ['/api/element/20/rename', { name: 'Par ville' }],
      ['/api/element/20/property', { name: 'groupName', value: 'Par ville' }],
    ]) {
      await open(design(TABLE, DATA));
      const res = await post(url, body);
      assert.equal(res.status, 200, `${url} ${res.error}`);
      assert.match(res.report.xml, /<value>Par ville<\/value>/, url);
      const html = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML' } });
      assert.equal(html.headers.get('x-render-errors'), '', url);
      const undone = await post('/api/undo');
      assert.deepEqual([undone.canUndo, /<value>Groupe<\/value>/.test(undone.xml)], [false, true], `one undo: ${url}`);
    }
  });

  test('a refused name is said, and a label can be taken away', async () => {
    await open(design(label(50, 'un') + label(51, 'deux') + grid(false)));
    assert.equal((await post('/api/element/50/rename', { name: 'Titre' })).status, 200);
    assert.equal((await post('/api/element/51/rename', { name: 'Autre' })).status, 200);
    assert.equal((await post('/api/element/51/rename', { name: 'Titre' })).status, 400);
    assert.equal((await post('/api/element/21/rename', { name: 'Ligne' })).element.displayLabel, 'Ligne');
    const cleared = await post('/api/element/21/rename', { name: '' });
    assert.equal(cleared.element.displayLabel, undefined);
  });

  test('after a refused "save as", saving still goes to the report', async () => {
    const file = await open(design(label(50, 'un')));
    await post('/api/element/50/property', { name: 'text', value: 'été' });
    assert.equal((await post('/api/save', { path: path.join(dir, 'absent', 'x.rptdesign') })).status, 400);
    assert.equal((await post('/api/save')).path, file);
    assert.match(readFileSync(file, 'utf8'), /été/);
  });

  test('"save as" with a bare name saves next to the report', async () => {
    await open(design(label(50, 'un')));
    const res = await post('/api/save', { path: 'copie œuvre.rptdesign' });
    assert.equal(res.path, path.join(dir, 'copie œuvre.rptdesign'));
    assert.ok(existsSync(res.path));
  });

  test('an error with special letters does not lose the preview', async () => {
    await open(design('<data id="50"><list-property name="boundDataColumns"><structure><property name="name">x</property><expression name="expression" type="javascript">cœurÉté€()</expression></structure></list-property><property name="resultSetColumn">x</property></data>'));
    const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML' } });
    assert.equal(res.status, 200);
    assert.match(decodeURIComponent(res.headers.get('x-render-errors')), /illegal character: €/);
  });

  test('dates of a preview have the hour of the report', async () => {
    await open(design('', DATA));
    const res = await post('/api/data/dataset/6/preview', { mode: 'live' });
    assert.deepEqual(res.rows, [{ ville: 'Orléans', jour: '2024-01-01T00:00:00' }]);
  });

  test('a folder that cannot be read does not hide the reports of the others', async () => {
    const root = path.join(dir, 'dossier');
    const closed = path.join(root, 'ferme');
    mkdirSync(closed, { recursive: true });
    writeFileSync(path.join(root, 'a.rptdesign'), '');
    chmodSync(closed, 0);
    try {
      const res = await send('GET', `/api/files?dir=${encodeURIComponent(root)}`);
      assert.deepEqual(res.files?.map((f) => f.name), ['a.rptdesign'], res.error);
    } finally {
      chmodSync(closed, 0o755);
    }
  });

  test('a request that is too deep gets an answer', async () => {
    const res = await stack.bridgeFetch('/api/expression/check', { method: 'POST', body: '['.repeat(200000), signal: AbortSignal.timeout(10000) });
    assert.equal(res.status, 400);
  });

  // Last: its scripts run until the daemon stops
  test('saving works while previews never end', async () => {
    const file = await open(design(label(50, 'un'), '<method name="initialize"><![CDATA[while (true) {}]]></method>'), 'boucle.rptdesign');
    const gone = new AbortController();
    for (let i = 0; i < 6; i++) stack.daemonFetch('/api/render', { method: 'POST', json: { format: 'HTML' }, signal: gone.signal }).catch(() => {});
    await new Promise((r) => setTimeout(r, 1000));
    await post('/api/element/50/property', { name: 'text', value: 'gardé' });
    assert.equal((await post('/api/save')).status, 200);
    assert.match(readFileSync(file, 'utf8'), /gardé/);
    gone.abort();
  });
});
