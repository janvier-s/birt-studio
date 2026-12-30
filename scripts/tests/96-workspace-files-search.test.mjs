// The BIRT files of the side bar, and the search in all of them
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
// First: it gives the tests a settings folder of their own
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { allowedRoots, checkedName, folderToShow, isInside, revealReport, searchXml, trashReport, workspaceFileRoutes } from '../../server/report-files.mjs';
import { folderMarks } from '../../server/git-changes.mjs';
import { crumbsOf, lineOfMatch, matchesName, rootOf, splitName } from '../../web/src/lib/workspace-files.ts';
import { WORKSPACE_FILES_TEXTS } from '../../web/src/lib/workspace-files-text.ts';

const INVOICE = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
    <data-sets>
        <oda-data-set extensionID="x" name="Lines" id="8">
            <xml-property name="queryText"><![CDATA[SELECT customer, total
FROM invoice_line
WHERE total < 100]]></xml-property>
        </oda-data-set>
    </data-sets>
    <styles><style name="customer-style" id="4"/></styles>
    <body>
        <label id="20">
            <text-property name="text">Customer name</text-property>
        </label>
        <data id="21">
            <list-property name="boundDataColumns">
                <structure>
                    <property name="name">customer</property>
                    <expression name="expression" type="javascript">dataSetRow["customer"]</expression>
                </structure>
            </list-property>
            <property name="resultSetColumn">customer</property>
            <method name="onRender"><![CDATA[if (row["customer"] == null) {
    this.text = "-";
}]]></method>
        </data>
        <image id="22"/>
        <text-property name="after">loose customer</text-property>
    </body>
    <list-property name="images"><structure><property name="data">customerAAAAcustomer</property></structure></list-property>
</report>
`;
const ORDER = `<report id="1">
    <body>
        <text id="7">
            <text-property name="content">Orders &amp; CUSTOMER list</text-property>
        </text>
        <data id="9"><expression name="value">params["pCustomer"].value</expression></data>
    </body>
</report>
`;

let base;
let work;
let trashDir;
let server;
let url;
let openPath = null;
let saved = [];

/** The routes alone, without the engine */
before(async () => {
  const readJson = async (req) => {
    let raw = '';
    for await (const part of req) raw += part;
    return JSON.parse(raw);
  };
  const sendJson = (res, status, obj) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(obj));
  const handle = workspaceFileRoutes({ readJson, sendJson, state: async () => ({ openPath, defaultDir: work }), saved: () => saved });
  server = http.createServer((req, res) => handle(req, res, new URL(req.url, 'http://x')));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}/api/workspace/`;
});
after(() => server.close());

beforeEach(() => {
  base = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-files-')));
  work = path.join(base, 'work');
  trashDir = path.join(base, 'trash');
  process.env.BIRT_TRASH_DIR = trashDir;
  for (const dir of ['work/Sales/deep', 'work/.git', 'work/node_modules', 'work/target', 'other']) mkdirSync(path.join(base, dir), { recursive: true });
  const put = (file, text) => writeFileSync(path.join(base, file), text);
  put('work/Invoice.rptdesign', INVOICE);
  put('work/base.rptlibrary', '<library id="1"/>');
  put('work/notes.txt', 'customer');
  put('work/Sales/Order.rptdesign', ORDER);
  put('work/Sales/deep/Start.rpttemplate', '<report id="1"/>');
  for (const dir of ['.git', 'node_modules', 'target']) put(`work/${dir}/Hidden.rptdesign`, ORDER);
  put('other/Secret.rptdesign', INVOICE);
});
afterEach(() => {
  openPath = null;
  saved = [];
  delete process.env.BIRT_TRASH_DIR;
  rmSync(base, { recursive: true, force: true });
});

const at = (...names) => path.join(work, ...names);
async function get(params = {}) {
  const res = await fetch(`${url}files?${new URLSearchParams(params)}`);
  return { status: res.status, ...(await res.json()) };
}
async function post(action, body) {
  const res = await fetch(url + action, { method: 'POST', body: JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
}

describe('List of the files', () => {
  test('folders first, then the BIRT files only', async () => {
    const list = await get();
    assert.equal(list.status, 200);
    assert.equal(list.dir, work);
    assert.equal(list.parentDir, null, 'nothing above the report folder');
    assert.deepEqual(list.entries.map((e) => [e.kind, e.name]), [['dir', 'Sales'], ['dir', 'target'], ['file', 'base.rptlibrary'], ['file', 'Invoice.rptdesign']]);
    assert.equal(list.entries[0].reportCount, 1);
    const invoice = list.entries.at(-1);
    assert.equal(invoice.ext, '.rptdesign');
    assert.equal(invoice.size, Buffer.byteLength(INVOICE));
    assert.ok(invoice.mtimeMs > 0);
  });
  test('a subfolder has a parent, and the open report gives the first folder', async () => {
    openPath = at('Sales', 'Order.rptdesign');
    const list = await get();
    assert.equal(list.dir, at('Sales'));
    assert.equal(list.parentDir, work);
    assert.equal(list.entries.find((e) => e.name === 'Order.rptdesign').open, true);
  });
  test('the folder of an open report is allowed, and a folder of the settings too', async () => {
    const other = path.join(base, 'other');
    assert.equal((await get({ dir: other })).status, 403);
    saved = [other];
    assert.equal((await get({ dir: other })).status, 200);
    assert.equal((await get({ dir: work })).status, 200, 'the usual one stays allowed');
    saved = [];
    assert.equal((await get({ dir: other })).status, 403);
    openPath = path.join(other, 'Secret.rptdesign');
    assert.equal((await get({ dir: other })).status, 200);
  });
});

describe('Nothing outside the report folders', () => {
  test('".." and unknown places', async () => {
    for (const dir of [`${work}/../other`, `${work}/Sales/../../other`, `${work}/../missing/x`, base, '/']) {
      const res = await get({ dir });
      assert.deepEqual([res.status, res.code], [403, 'OUTSIDE'], dir);
      assert.ok(res.error);
    }
    assert.equal((await get({ dir: at('missing') })).status, 404);
    assert.equal((await get({ dir: 'Sales' })).status, 400);
    assert.equal((await get({ dir: `${work}/Sales/..` })).status, 200, 'still inside');
  });
  test('a request cannot add a folder by naming it', async () => {
    const other = path.join(base, 'other');
    const secret = path.join(other, 'Secret.rptdesign');
    for (const folder of [other, base, '/', `${work}/../other`, '~']) {
      for (const dir of [other, work]) {
        const res = await get({ dir, folder });
        assert.deepEqual([res.status, res.code], [403, 'OUTSIDE'], folder);
      }
      for (const action of ['copy', 'rename', 'trash', 'reveal']) {
        const res = await post(`files/${action}`, { path: secret, newName: 'x.rptdesign', folders: [work, folder] });
        assert.deepEqual([res.status, res.code], [403, 'OUTSIDE'], `${action} ${folder}`);
      }
      assert.equal((await post('search', { query: 'customer', folders: [folder] })).code, 'OUTSIDE', folder);
    }
    assert.deepEqual(readdirSync(other), ['Secret.rptdesign']);
    await assert.rejects(folderToShow(other, [other], async () => ({ defaultDir: work }), () => []), { status: 403, code: 'OUTSIDE' });
    assert.equal(await folderToShow(other, [], async () => ({ defaultDir: work }), () => [other]), other);
  });
  test('a request can look in fewer folders, and one that is gone is left out', async () => {
    saved = [work, path.join(base, 'other')];
    const names = async (folders) => (await post('search', { query: 'customer', folders })).files.map((f) => f.name).sort();
    assert.deepEqual(await names(undefined), ['Invoice.rptdesign', 'Order.rptdesign', 'Secret.rptdesign']);
    assert.deepEqual(await names([at('Sales')]), ['Order.rptdesign']);
    assert.deepEqual(await names([path.join(base, 'gone'), at('Sales')]), ['Order.rptdesign']);
  });
  test('each action on a file refuses it, and leaves it there', async () => {
    const secret = `${work}/../other/Secret.rptdesign`;
    for (const action of ['copy', 'rename', 'trash', 'reveal']) {
      assert.equal((await post(`files/${action}`, { path: secret, newName: 'x.rptdesign' })).status, 403, action);
    }
    assert.equal((await post('search', { query: 'customer', dirs: [path.join(base, 'other')] })).status, 403);
    assert.deepEqual(readdirSync(path.join(base, 'other')), ['Secret.rptdesign']);
  });
  test('a link leads nowhere else', { skip: process.platform === 'win32' }, async () => {
    symlinkSync(path.join(base, 'other'), at('way-out'));
    symlinkSync(path.join(base, 'other', 'Secret.rptdesign'), at('Link.rptdesign'));
    assert.equal((await get({ dir: at('way-out') })).status, 403);
    for (const file of [at('way-out', 'Secret.rptdesign'), at('Link.rptdesign')]) assert.equal((await post('files/copy', { path: file })).status, 403, file);
    assert.ok(!(await get()).entries.some((e) => /way-out|Link/.test(e.name)));
    const found = await post('search', { query: 'invoice_line' });
    assert.deepEqual(found.files.map((f) => f.name), ['Invoice.rptdesign']);
  });
  test('a whole disk is not a report folder, and "work2" is not in "work"', () => {
    assert.deepEqual(allowedRoots(['/', undefined, '', at('missing'), work, `${work}/Sales/..`]), [work]);
    assert.equal(isInside('/a/work', '/a/work2/x'), false);
    assert.equal(isInside('/a/work', '/a/work/..x'), true);
  });
  test('other kinds of files', async () => {
    for (const action of ['copy', 'rename', 'trash', 'reveal']) {
      const res = await post(`files/${action}`, { path: at('notes.txt'), newName: 'x.rptdesign' });
      assert.deepEqual([res.status, res.code], [400, 'KIND'], action);
    }
    assert.ok(existsSync(at('notes.txt')));
  });
  test('bad requests', async () => {
    assert.equal((await fetch(`${url}files/copy`, { method: 'POST', body: '{' })).status, 400);
    assert.equal((await fetch(`${url}files/copy`)).status, 405);
    assert.equal((await fetch(`${url}nothing`)).status, 404);
  });
});

describe('Copy, rename and trash', () => {
  test('a copy finds a free name', async () => {
    const file = at('Invoice.rptdesign');
    assert.equal((await post('files/copy', { path: file })).path, at('Invoice (copie).rptdesign'));
    assert.equal((await post('files/copy', { path: file })).path, at('Invoice (copie 2).rptdesign'));
    assert.equal((await post('files/copy', { path: at('Invoice (copie).rptdesign') })).path, at('Invoice (copie 3).rptdesign'));
    assert.equal((await post('files/copy', { path: file, lang: 'en' })).path, at('Invoice (copy).rptdesign'));
    assert.equal(readFileSync(at('Invoice (copie 2).rptdesign'), 'utf8'), INVOICE);
  });
  test('a copy replaces nothing', async () => {
    writeFileSync(at('Taken.rptdesign'), 'mine');
    const res = await post('files/copy', { path: at('Invoice.rptdesign'), newName: 'Taken.rptdesign' });
    assert.deepEqual([res.status, res.code], [409, 'EXISTS']);
    assert.equal(readFileSync(at('Taken.rptdesign'), 'utf8'), 'mine');
    assert.equal((await post('files/copy', { path: at('Invoice.rptdesign'), newName: 'Free' })).path, at('Free.rptdesign'));
  });
  test('rename', async () => {
    const res = await post('files/rename', { path: at('Invoice.rptdesign'), newName: 'Facture été.rptdesign' });
    assert.equal(res.path, at('Facture été.rptdesign'));
    assert.ok(!existsSync(at('Invoice.rptdesign')));
    assert.equal(readFileSync(res.path, 'utf8'), INVOICE);
    assert.equal((await post('files/rename', { path: res.path, newName: 'FACTURE été.rptdesign' })).status, 200, 'only the capitals change');
  });
  test('rename refuses a taken name and a wrong one', async () => {
    writeFileSync(at('Taken.rptdesign'), 'mine');
    const file = at('Invoice.rptdesign');
    assert.equal((await post('files/rename', { path: file, newName: 'Taken.rptdesign' })).status, 409);
    for (const newName of ['', '  ', '../x.rptdesign', 'a/b.rptdesign', 'a\\b.rptdesign', 'x.txt', 'x.rptlibrary', '.rptdesign', '.x.rptdesign', 'a:b.rptdesign', 'CON.rptdesign', 'é'.repeat(130), 5, undefined]) {
      assert.equal((await post('files/rename', { path: file, newName })).status, 400, String(newName));
    }
    assert.equal(readFileSync(at('Taken.rptdesign'), 'utf8'), 'mine');
    assert.ok(existsSync(file));
    assert.equal(checkedName('  Mine ', '.rptdesign'), 'Mine.rptdesign');
  });
  test('the trash keeps every file', async () => {
    for (let i = 0; i < 3; i++) {
      writeFileSync(at('Invoice.rptdesign'), `v${i}`);
      assert.equal((await post('files/trash', { path: at('Invoice.rptdesign') })).status, 200);
      assert.ok(!existsSync(at('Invoice.rptdesign')));
    }
    assert.deepEqual(readdirSync(trashDir).sort().map((name) => [name, readFileSync(path.join(trashDir, name), 'utf8')]), [['Invoice 2.rptdesign', 'v1'], ['Invoice 3.rptdesign', 'v2'], ['Invoice.rptdesign', 'v0']]);
    assert.equal((await post('files/trash', { path: at('Invoice.rptdesign') })).status, 404);
  });
  test('the trash of each computer', { skip: process.platform === 'win32' }, async () => {
    const home = path.join(base, 'home');
    const roots = [work];
    assert.equal(await trashReport(at('Invoice.rptdesign'), roots, { platform: 'darwin', env: {}, home }), path.join(home, '.Trash', 'Invoice.rptdesign'));
    await trashReport(at('base.rptlibrary'), roots, { platform: 'linux', env: {}, home });
    const trash = path.join(home, '.local', 'share', 'Trash');
    assert.ok(existsSync(path.join(trash, 'files', 'base.rptlibrary')));
    assert.match(readFileSync(path.join(trash, 'info', 'base.rptlibrary.trashinfo'), 'utf8'), /^\[Trash Info\]\nPath=\/.*\/work\/base\.rptlibrary\nDeletionDate=\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\n$/);

    const order = at('Sales', 'Order.rptdesign');
    let call;
    const exec = async (...args) => { call = args; rmSync(order); };
    await trashReport(order, roots, { platform: 'win32', env: {}, exec });
    assert.equal(call[0], 'powershell.exe');
    assert.match(call[1].join(' '), /SendToRecycleBin/);
    assert.ok(!call[1].join(' ').includes('Order'), 'the path is not in the command');
    assert.equal(call[2].env.BIRT_TRASH_FILE, order);
    const start = at('Sales', 'deep', 'Start.rpttemplate');
    await assert.rejects(trashReport(start, roots, { platform: 'win32', env: {}, exec: async () => { throw new Error('no PowerShell'); } }), { code: 'TRASH' });
    assert.ok(existsSync(start), 'never deleted instead');
  });
  test('shown in the file manager, without a shell', async () => {
    const file = at('Invoice.rptdesign');
    const calls = [];
    for (const platform of ['darwin', 'win32', 'linux']) await revealReport(file, [work], { platform, start: async (bin, args) => calls.push([bin, ...args]) });
    assert.deepEqual(calls, [['open', '-R', file], ['explorer.exe', `/select,"${file}"`], ['xdg-open', work]]);
  });
});

describe('Search in all the files', () => {
  test('"XML" finds tags, attributes and plain settings, not queries nor texts', () => {
    const xml = '<a name="needle" id="1"><property name="color">needle</property><xml-property name="queryText"><![CDATA[SELECT <needle> FROM t]]></xml-property><text-property name="text">needle</text-property></a>';
    const at = (kind) => searchXml(xml, { query: 'needle', kind }).matches.map((m) => m.kind);
    assert.deepEqual(at('xml'), ['other', 'other']);
    assert.deepEqual(at('all'), ['other', 'other', 'sql', 'labels']);
    const field = '<list-property name="boundDataColumns"><structure><property name="needle">x</property></structure></list-property>';
    assert.equal(searchXml(field, { query: 'needle', kind: 'xml' }).matches.length, 1, 'an attribute inside the fields');
    assert.equal(searchXml(field, { query: 'x</', kind: 'xml' }).matches.length, 0);
  });
  const brief = (res) => res.files.map((f) => [f.name, f.matches.map((m) => [m.kind, m.line, m.elementId])]);
  test('everything, with the kind and the element of each match', async () => {
    const res = await post('search', { query: 'customer' });
    assert.deepEqual(brief(res), [
      ['Invoice.rptdesign', [['sql', 5, 8], ['other', 10, 4], ['labels', 13, 20], ['fields', 18, 21], ['fields', 19, 21], ['fields', 22, 21], ['scripts', 23, 21], ['other', 28, 1]]],
      ['Order.rptdesign', [['labels', 4, 7], ['fields', 6, 9]]],
    ]);
    assert.deepEqual([res.query, res.scannedFiles, res.totalMatches, res.truncated], ['customer', 4, 10, false]);
    assert.deepEqual([res.files[1].path, res.files[1].dir], [at('Sales', 'Order.rptdesign'), at('Sales')]);
  });
  test('one kind only', async () => {
    const lines = async (kind) => brief(await post('search', { query: 'customer', kind })).map(([name, all]) => [name[0], ...all.map((m) => m[1])]);
    assert.deepEqual(await lines('sql'), [['I', 5]]);
    assert.deepEqual(await lines('scripts'), [['I', 23]]);
    assert.deepEqual(await lines('labels'), [['I', 13], ['O', 4]]);
    assert.deepEqual(await lines('fields'), [['I', 18, 19, 22, 23], ['O', 6]]);
    assert.equal((await post('search', { query: 'customer', kind: 'colours' })).status, 400);
  });
  test('capitals', async () => {
    assert.deepEqual(brief(await post('search', { query: 'CUSTOMER', caseSensitive: true })), [['Order.rptdesign', [['labels', 4, 7]]]]);
    assert.equal((await post('search', { query: 'Customer', caseSensitive: true })).totalMatches, 2);
  });
  test('signs that XML writes in another way, and signs of patterns', async () => {
    const [match] = (await post('search', { query: 'Orders & customer' })).files[0].matches;
    assert.equal(match.snippet.slice(match.start, match.start + match.length), 'Orders & CUSTOMER');
    assert.equal((await post('search', { query: 'total < 100' })).totalMatches, 1);
    assert.equal((await post('search', { query: 'row["customer"]' })).totalMatches, 2, 'dataSetRow too');
    assert.equal((await post('search', { query: '.*' })).totalMatches, 0);
  });
  test('column and snippet', () => {
    const { matches: [match] } = searchXml(`<a id="3">\n  <b>${'x'.repeat(200)}needle${'y'.repeat(300)}</b>\n</a>`, { query: 'needle' });
    assert.deepEqual([match.line, match.column, match.elementId], [2, 206, 3]);
    assert.ok(match.snippet.length < 200);
    assert.equal(match.snippet.slice(match.start, match.start + match.length), 'needle');
  });
  test('the closest element around, not the one before', () => {
    const id = (xml) => searchXml(xml, { query: 'needle' }).matches[0].elementId;
    assert.equal(id('<a id="1"><b id="2"/><c>needle</c></a>'), 1);
    assert.equal(id('<a id="1"><b id="2"><d id="3"></d>needle</b></a>'), 2);
    assert.equal(id('<a id="1"><!-- <b id="9"> --><b name="needle > x" id="2"/></a>'), 2);
    assert.equal(id('<a>needle</a>'), undefined);
  });
  test('a limit, and folders', async () => {
    const few = await post('search', { query: 'customer', maxMatches: 3 });
    assert.deepEqual([few.totalMatches, few.truncated], [3, true]);
    assert.equal((await post('search', { query: 'customer', maxMatches: 10 })).truncated, false);
    const one = await post('search', { query: 'customer', dirs: [at('Sales'), at('Sales'), at('gone')] });
    assert.deepEqual(one.files.map((f) => f.name), ['Order.rptdesign']);
    const other = path.join(base, 'other');
    saved = [other];
    assert.deepEqual((await post('search', { query: 'invoice_line' })).files.map((f) => f.name), ['Secret.rptdesign'], 'the folders of the settings replace the usual one');
    for (const query of ['', '  ', undefined, 'x'.repeat(501)]) assert.equal((await post('search', { query })).status, 400);
  });
});

describe('In the page', () => {
  test('names and steps of a path', () => {
    assert.deepEqual(splitName('Facture.v2.rptdesign'), ['Facture.v2', '.rptdesign']);
    assert.ok(matchesName('Été 2026.rptdesign', 'ete 26'));
    assert.equal(rootOf('/a/b/c', ['/a', '/a/b', '/a/b/cc']), '/a/b');
    assert.equal(rootOf('/x', ['/a']), null);
    assert.deepEqual(crumbsOf('/a/b/c/d', '/a/b'), [{ name: 'b', path: '/a/b' }, { name: 'c', path: '/a/b/c' }, { name: 'd', path: '/a/b/c/d' }]);
    assert.deepEqual(crumbsOf('C:\\r\\s', 'C:\\r').at(-1), { name: 's', path: 'C:\\r\\s' });
  });
  test('the line of a match, also when BIRT wrote the XML again', () => {
    assert.equal(lineOfMatch(INVOICE, { line: 13, elementId: 20 }, 'customer name'), 13);
    assert.equal(lineOfMatch(INVOICE.replace('<body>', '<body>\n\n\n'), { line: 13, elementId: 20 }, 'Customer name'), 16);
    assert.equal(lineOfMatch(INVOICE, { line: 1 }, 'nowhere'), null);
    assert.equal(lineOfMatch(INVOICE, { line: 5, elementId: 20 }, 'customer'), 13, 'the same word in another element is not it');
  });
  test('both languages have every text, without a long dash', () => {
    const shape = (o) => (typeof o === 'string' ? (o.match(/\{\w+\}/g) ?? []).sort().join() : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)])));
    assert.deepEqual(shape(WORKSPACE_FILES_TEXTS.fr), shape(WORKSPACE_FILES_TEXTS.en));
    const files = ['server/report-files.mjs', 'web/src/lib/workspace-files.ts', 'web/src/lib/workspace-files-text.ts', 'web/src/components/ReportFilesSidebar.tsx', 'web/src/components/GlobalSearchDialog.tsx', 'scripts/tests/96-workspace-files-search.test.mjs'];
    for (const file of files) assert.ok(!readFileSync(path.join(ROOT_DIR, file), 'utf8').includes('\u2014'), file);
  });
});

test('the marks of Git have their words, and are none without Git or a repository', async () => {
  const { en, fr } = WORKSPACE_FILES_TEXTS;
  assert.match(en.marks.changed, /^changed/);
  assert.match(en.marks.new, /^new/);
  assert.match(fr.marks.changed, /^modifié/);
  assert.match(fr.marks.new, /^nouveau/);
  assert.deepEqual(await folderMarks(work), {});
  process.env.BIRT_GIT = '';
  try {
    assert.deepEqual(await folderMarks(work), {});
  } finally {
    delete process.env.BIRT_GIT;
  }
});

test('the bridge serves it to a signed-in page only', async () => {
  const stack = await startTestStack({ daemonPort: 4296, bridgePort: 4297, bridgeEnv: { BIRT_TRASH_DIR: trashDir } });
  try {
    assert.equal((await fetch(`${stack.bridgeUrl}/api/workspace/files`)).status, 401);
    const report = at('Sales', 'Order.rptdesign');
    // One that the engine can really open
    writeFileSync(at('Invoice.rptdesign'), '<?xml version="1.0" encoding="UTF-8"?>\n<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1"><page-setup><simple-master-page name="Simple" id="2"/></page-setup><body><label id="7"/></body></report>');
    assert.equal((await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: at('Invoice.rptdesign') } })).status, 200);
    const list = await stack.bridgeFetch('/api/workspace/files');
    assert.equal(list.status, 200);
    const { dir, entries } = await list.json();
    assert.equal(dir, work);
    assert.equal(entries.find((e) => e.open)?.name, 'Invoice.rptdesign');
    const marks = async (folder) => {
      const res = await stack.bridgeFetch(`/api/versions/git/marks?${new URLSearchParams({ report: at('Invoice.rptdesign'), dir: folder })}`);
      return [res.status, (await res.json()).marks];
    };
    assert.deepEqual([await marks(work), await marks(path.join(base, 'other')), await marks('/')], [[200, {}], [403, undefined], [403, undefined]]);
    assert.equal((await stack.bridgeFetch('/api/workspace/files/trash', { method: 'POST', json: { path: report } })).status, 200);
    assert.deepEqual([existsSync(report), readdirSync(trashDir)], [false, ['Order.rptdesign']]);
    assert.equal((await stack.bridgeFetch('/api/workspace/files/trash', { method: 'POST', json: { path: path.join(base, 'other', 'Secret.rptdesign') } })).status, 403);
  } finally {
    await stack.stop();
  }
});
