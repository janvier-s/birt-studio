// Daemon findings of the hand test of 2026-12-25 (docs/reviews/2026-12-25-testing.md), by their number there.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ROOT_DIR, startTestStack, walkNodes } from './_harness.mjs';

describe('Daemon hand-test fixes', () => {
  let stack;
  let dir;
  let n = 0;

  async function call(route, init) {
    const res = await stack.bridgeFetch(route, init);
    const body = await res.text();
    let data;
    try { data = JSON.parse(body); } catch { data = body; }
    return { status: res.status, data, body, headers: res.headers };
  }
  const post = (route, json) => call(route, { method: 'POST', ...(json ? { json } : {}) });
  const get = (route) => call(route, { method: 'GET' });
  async function openXml(xml, name = `r${++n}.rptdesign`, folder = dir) {
    const file = path.join(folder, name);
    writeFileSync(file, xml);
    const res = await post('/api/open', { path: file });
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 200));
    return file;
  }
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-hand-')));
    // Without the module that reads XML: a BIRT can always ask for one that is not there
    const drivers = path.join(dir, 'drivers');
    cpSync(path.join(ROOT_DIR, 'drivers'), drivers, { recursive: true, filter: (f) => !f.includes('oda.xml_') });
    process.env.BIRT_DRIVERS = drivers;
    stack = await startTestStack({ daemonPort: 4284, bridgePort: 4285 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  const head = '<?xml version="1.0" encoding="UTF-8"?>\n<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">';
  const page = '<page-setup><simple-master-page name="Simple" id="2"/></page-setup>';

  const LIB = `<?xml version="1.0" encoding="UTF-8"?>
<library xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <components>
    <text name="LibText" id="10"><property name="contentType">html</property>
      <text-property name="content">Hello library</text-property></text>
    <label name="LibLabel" id="11"><text-property name="text">Lib label</text-property></label>
  </components>
</library>`;
  const LIB_REPORT = `${head}
  <list-property name="libraries"><structure>
    <property name="fileName">lib.rptlibrary</property>
    <property name="namespace">Lib</property></structure></list-property>
  ${page}
  <body>
    <text name="t1" id="101" extends="Lib.LibText"/>
    <label name="l1" id="102" extends="Lib.LibLabel"/>
  </body></report>`;

  async function reportSnapshot() {
    return (await get('/api/report')).data;
  }

  // ---- 2. Library elements have properties ---------------------------------
  test('an element that extends a library element still shows its properties', async () => {
    writeFileSync(path.join(dir, 'lib.rptlibrary'), LIB);
    await openXml(LIB_REPORT, 'withlib.rptdesign');
    for (const id of [101, 102]) {
      const res = await get(`/api/element/${id}`);
      assert.equal(res.status, 200, `element ${id}: ${res.body.slice(0, 200)}`);
      const value = (name) => res.data.properties.find((p) => p.name === name)?.value;
      assert.equal(value(id === 101 ? 'content' : 'text'), id === 101 ? 'Hello library' : 'Lib label', 'the inherited value');
      assert.equal(value('extends'), id === 101 ? 'Lib.LibText' : 'Lib.LibLabel');
    }
  });

  // ---- 1. Parameter groups opened -----------------------------------------
  test('the snapshot opens parameter groups into their parameters', async () => {
    await openXml(`${head}${page}
      <parameters>
        <cascading-parameter-group name="grpC" id="20"><property name="promptText">Customer</property>
          <parameters>
            <scalar-parameter name="p1" id="21"><property name="dataType">string</property></scalar-parameter>
            <scalar-parameter name="p2" id="22"><property name="dataType">string</property></scalar-parameter>
          </parameters>
        </cascading-parameter-group>
        <parameter-group name="grpP" id="25"><property name="promptText">Options</property>
          <parameters>
            <scalar-parameter name="p3" id="26"><property name="dataType">string</property></scalar-parameter>
          </parameters>
        </parameter-group>
        <scalar-parameter name="solo" id="30"><property name="dataType">string</property></scalar-parameter>
      </parameters>
      <body/></report>`, 'params.rptdesign');
    const params = (await reportSnapshot()).parameters;
    const types = params.map((p) => p.type);
    assert.ok(!types.some((t) => /ParameterGroup/i.test(t)), `a group is still listed as a field: ${types}`);
    const byName = Object.fromEntries(params.map((p) => [p.name, p]));
    assert.deepEqual(params.map((p) => p.name), ['p1', 'p2', 'p3', 'solo'], 'wrong order or missing parameters');
    assert.equal(byName.p1.group.name, 'grpC');
    assert.equal(byName.p1.group.cascading, true);
    assert.equal(byName.p1.group.label, 'Customer');
    assert.ok(typeof byName.p1.group.id === 'number');
    assert.equal(byName.p3.group.name, 'grpP');
    assert.equal(byName.p3.group.cascading, false);
    assert.equal(byName.solo.group, undefined, 'a parameter outside a group must not carry one');
  });

  // ---- 5. Inserted column has a visible width -----------------------------
  async function widthsAfterInsert(columns, anchor, count) {
    await openXml(`${head}${page}<body><table name="tbl" id="50">${columns}
      <detail><row id="80">${Array.from({ length: count }, (_, i) => `<cell id="${81 + i}"/>`).join('')}</row></detail></table></body></report>`);
    const res = await post(`/api/table/${anchor}/op`, { op: 'insertColumn', direction: 'right' });
    assert.equal(res.status, 200, res.body.slice(0, 200));
    const found = [];
    walkNodes((await reportSnapshot()).body, (node) => { if (node.type === 'Column') found.push([node.width, node.repeat || 1]); return false; });
    return found;
  }
  const sum = (found) => found.reduce((all, [width, repeat]) => all + parseFloat(width) * repeat, 0);

  test('a column inserted among fixed widths takes its share, and the table keeps its width', async () => {
    const found = await widthsAfterInsert(`<column id="51"><property name="width">4in</property></column>
      <column id="52"><property name="width">2in</property></column>`, 51, 2);
    assert.deepEqual(found, [['2.667in', 1], ['2in', 1], ['1.333in', 1]]);
    assert.ok(Math.abs(sum(found) - 6) < 0.01);
    assert.equal((await post('/api/undo')).status, 200);
    assert.equal((await reportSnapshot()).canUndo, false, 'one undo');
  });

  test('a column inserted between repeated ones, other units, or free widths', async () => {
    const repeated = await widthsAfterInsert('<column id="51"><property name="width">2in</property><property name="repeat">3</property></column>', 81, 3);
    assert.deepEqual(repeated, [['1.5in', 4]]);
    const mixed = await widthsAfterInsert(`<column id="51"><property name="width">1in</property></column>
      <column id="52"><property name="width">2.54cm</property></column>`, 52, 2);
    assert.deepEqual(mixed.map(([w]) => w), ['0.667in', '1.693cm', '0.667in']);
    const free = await widthsAfterInsert('<column id="51"/><column id="52"><property name="width">2in</property></column>', 52, 2);
    assert.deepEqual(free.map(([w]) => w || null), [null, '2in', null]);
  });

  // ---- 6. Image without an address ----------------------------------------
  test('images without an address do not stop the preview, and are named', async () => {
    await openXml(`${head}${page}<body>
      <label id="60"><text-property name="text">BeforeImage</text-property></label>
      <image name="img1" id="61"><property name="source">file</property></image>
      <image id="62"/>
      <image id="63"><property name="source">embed</property></image>
      <label id="64"><text-property name="text">AfterImage</text-property></label></body></report>`);
    for (const format of ['PDF', 'HTML']) {
      const res = await post('/api/render', { format });
      assert.equal(res.status, 200, res.body.slice(0, 200));
      if (format === 'HTML') assert.match(res.body, /BeforeImage[\s\S]*AfterImage/);
      const problems = JSON.parse(decodeURIComponent(res.headers.get('x-render-problems')));
      assert.deepEqual(problems.map((p) => p.elementId), [61, 62, 63]);
      assert.match(problems[0].message, /"img1" has no address/);
    }
    let kept = 0;
    walkNodes((await reportSnapshot()).body, (node) => { if (node.type === 'Image') kept++; return false; });
    assert.equal(kept, 3, 'the report itself keeps its images');
  });

  test('an image whose script gives the address is still rendered', async () => {
    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await openXml(`${head}${page}<body><image id="61"><property name="source">url</property>
      <method name="onCreate"><![CDATA[this.URL = "data:image/png;base64,${pixel}";]]></method></image></body></report>`);
    const res = await post('/api/render', { format: 'HTML' });
    assert.equal(res.status, 200, res.body.slice(0, 200));
    assert.match(res.body, /<img/);
  });

  // ---- 14. Adding a page number is one undo -------------------------------
  test('adding a page number is undone in a single step', async () => {
    // In a header that holds something, as in the hand test
    await openXml(`${head}<page-setup><simple-master-page name="Simple" id="2"><page-header>
      <label id="3"><text-property name="text">Title</text-property></label></page-header></simple-master-page></page-setup><body/></report>`);
    const base = (await reportSnapshot()).canUndo;
    const add = await post('/api/element/add', { parentId: 2, slotName: 'pageHeader', type: 'AutoText', text: 'page-number' });
    assert.equal(add.status, 200, add.body.slice(0, 200));
    let snap = await reportSnapshot();
    let present = false;
    walkNodes(snap.masterPages, (node) => { if (node.type === 'AutoText') present = true; return false; });
    assert.ok(present, 'the page number was not added');
    assert.equal((await post('/api/undo')).status, 200);
    snap = await reportSnapshot();
    present = false;
    walkNodes(snap.masterPages, (node) => { if (node.type === 'AutoText') present = true; return false; });
    assert.ok(!present, 'one undo did not remove the page number');
    assert.equal(snap.canUndo, base, 'a second, invisible undo step is left over');
  });

  // ---- 19. A failed render names the element and the line -----------------
  // Uses the hand-test's own file: it opens fine, but its library data set uses an ODA XML extension that this
  // stack was started without, so the engine refuses the whole report. Before the fix the detail was only
  // "has error and can not be run"; now it names the element and the line of each problem.
  const SAMPLE = '/Users/Janvier/Work/50-59-tools/54-eclipse/BIRT Sample Reports/Reporting Feature Examples/Libraries';
  test('a render that fails names the element and the line', { skip: !existsSync(SAMPLE) && 'no sample' }, async () => {
    const sub = path.join(dir, 'nf');
    cpSync(SAMPLE, sub, { recursive: true });
    const opened = await post('/api/open', { path: path.join(sub, 'Newsfeeds_After.rptdesign') });
    assert.equal(opened.status, 200);
    // Its library XML sources point at remote RSS URLs, which now ask for trust first
    assert.equal((await post('/api/trust', {})).status, 200);
    const res = await post('/api/render', { format: 'PDF' });
    assert.equal(res.status, 400, res.body.slice(0, 200));
    assert.match(res.data.error, /\nEclipseHeadlines, line 16: .+/, res.data.error);
    // The data set of the library too has its properties
    assert.equal((await get(`/api/element/${opened.data.dataSets[0].id}`)).status, 200);
  });

  test('a file with a mistake does not open, and the message names the element and the line', async () => {
    const bad = path.join(dir, 'bad.rptdesign');
    writeFileSync(bad, `${head}\n${page}\n<body>\n<label name="Total" id="9">\n<property name="width">abc</property>\n</label></body></report>`);
    const res = await post('/api/open', { path: bad });
    assert.equal(res.status, 400);
    assert.match(res.data.error, /\nTotal, line [56]: .*abc/, res.data.error);
  });

  // ---- 4. "Save as" in another folder keeps the library link --------------
  test('save as in another folder keeps the library, also after an undo', async () => {
    const home = path.join(dir, 'à côté');
    mkdirSync(path.join(home, 'autre dossier'), { recursive: true });
    writeFileSync(path.join(home, 'lib.rptlibrary'), LIB);
    await openXml(LIB_REPORT, 'src.rptdesign', home);
    assert.equal((await post('/api/element/102/property', { name: 'color', value: 'red' })).status, 200);
    const copy = path.join(home, 'autre dossier', 'copy.rptdesign');
    const saved = await post('/api/save', { path: copy });
    assert.equal(saved.status, 200, saved.body.slice(0, 200));
    assert.match(readFileSync(copy, 'utf8'), /<property name="fileName">\.\.\/lib\.rptlibrary<\/property>/);
    assert.match(readFileSync(path.join(home, 'src.rptdesign'), 'utf8'), /<property name="fileName">lib\.rptlibrary<\/property>/);

    const undone = await post('/api/undo');
    assert.equal(undone.status, 200);
    const snap = await reportSnapshot();
    assert.equal(snap.canUndo, false, 'the link is not a step of the undo');
    assert.match(snap.xml, /\.\.\/lib\.rptlibrary/);

    assert.equal((await post('/api/open', { path: copy })).status, 200);
    const shown = await post('/api/render', { format: 'HTML' });
    assert.match(shown.body, /Hello library[\s\S]*Lib label/);
  });

  test('save as is refused when the library is gone, and leaves everything as it was', async () => {
    const home = path.join(dir, 'gone');
    mkdirSync(path.join(home, 'other'), { recursive: true });
    writeFileSync(path.join(home, 'lib.rptlibrary'), LIB);
    const source = await openXml(LIB_REPORT, 'src.rptdesign', home);
    rmSync(path.join(home, 'lib.rptlibrary'));
    const copy = path.join(home, 'other', 'copy.rptdesign');
    const refused = await post('/api/save', { path: copy });
    assert.equal(refused.status, 409);
    assert.equal(refused.data.code, 'LIBRARY_MISSING');
    assert.match(refused.data.error, /lib\.rptlibrary/);
    assert.ok(!existsSync(copy));
    assert.equal((await reportSnapshot()).path, source);
    assert.equal((await post('/api/save', { path: path.join(home, 'same.rptdesign') })).status, 200, 'the same folder loses nothing');
  });
});
