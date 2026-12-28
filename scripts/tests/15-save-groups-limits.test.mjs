// Saving over other files, groups used by totals, scripts without end, and what the bridge and the tests leave behind
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR, reservePort, startTestStack } from './_harness.mjs';

const MODEL = 'opencode/big-pickle';

const design = (body, head = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
${head}<property name="units">in</property>
<page-setup><simple-master-page name="Page" id="2"/></page-setup>
<body>${body}</body></report>`;

const label = (text) => design(`<label id="50"><text-property name="text">${text}</text-property></label>`);

const data = (fetch = '') => `<data-sources><script-data-source name="Source" id="5"/></data-sources>
<data-sets><script-data-set name="Ventes" id="6">
<list-property name="resultSetHints">
<structure><property name="position">1</property><property name="name">ville</property><property name="dataType">string</property></structure>
<structure><property name="position">2</property><property name="name">n</property><property name="dataType">integer</property></structure>
</list-property><property name="dataSource">Source</property>
<method name="open"><![CDATA[i = 0;]]></method>
<method name="fetch"><![CDATA[${fetch} if (i++ > 3) return false; row["ville"] = i < 3 ? "A" : "B"; row["n"] = i; return true;]]></method>
</script-data-set></data-sets>`;

/** A table grouped by G1 (#20). `total` is the expression of a binding, `inHeader` goes in the header of the table. */
const table = ({ total = 'row["n"]', inHeader = '', inGroup = '' }) => `<table id="10"><property name="dataSet">Ventes</property>
<list-property name="boundDataColumns">
<structure><property name="name">ville</property><expression name="expression" type="javascript">dataSetRow["ville"]</expression></structure>
<structure><property name="name">n</property><expression name="expression" type="javascript">dataSetRow["n"]</expression><property name="dataType">integer</property></structure>
<structure><property name="name">total</property><expression name="expression" type="javascript"><![CDATA[${total}]]></expression></structure>
</list-property><column id="11"/>
<header><row id="21"><cell id="101">${inHeader}</cell></row></header>
<group id="20"><property name="groupName">G1</property><expression name="keyExpr" type="javascript">row["ville"]</expression>
<header><row id="22"><cell id="102"><data id="202"><property name="resultSetColumn">total</property></data>${inGroup}</cell></row></header></group>
<detail><row id="23"><cell id="103"><data id="203"><property name="resultSetColumn">ville</property></data></cell></row></detail></table>`;

const text = (content) => `<text id="70"><property name="contentType">html</property><text-property name="content"><![CDATA[${content}]]></text-property></text>`;

describe('Saving, groups and limits', () => {
  let stack;
  let dir;
  let tmp;

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-save-'));
    tmp = path.join(dir, 'tmp');
    const app = path.join(dir, 'app');
    for (const d of [tmp, app]) mkdirSync(d);
    execFileSync('git', ['init', '-q'], { cwd: app });
    process.env.BIRT_SCRIPT_SECONDS = '2';
    stack = await startTestStack({
      daemonPort: 4331,
      bridgePort: 4330,
      bridgeEnv: {
        TMPDIR: tmp,
        BIRT_APP_ROOT: app,
        BIRT_CLI_OPENCODE: path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs'),
        BIRT_CLI_CLAUDE: path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs'),
        FAKE_OPENCODE_MODELS: MODEL,
      },
    });
  });
  after(async () => {
    delete process.env.BIRT_SCRIPT_SECONDS;
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const send = async (method, url, json) => {
    const res = await stack.bridgeFetch(url, { method, json, signal: AbortSignal.timeout(30000) });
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
  async function render() {
    const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML' }, signal: AbortSignal.timeout(30000) });
    const body = await res.text();
    return { status: res.status, body, errors: decodeURIComponent(res.headers.get('x-render-errors') ?? '') };
  }

  test('a report changed on disk is not overwritten without asking', async () => {
    const file = await open(label('avant'));
    await post('/api/element/50/property', { name: 'text', value: 'moi' });
    writeFileSync(file, label('dehors'));
    const refused = await post('/api/save');
    assert.deepEqual([refused.status, refused.code], [409, 'FILE_CHANGED']);
    assert.match(refused.error, /changed on disk.*force: true/);
    assert.equal((await post('/api/save', { path: file })).code, 'FILE_CHANGED', '"save as" onto itself');
    assert.match(readFileSync(file, 'utf8'), /dehors/);
    assert.equal((await post('/api/save', { force: true })).status, 200);
    assert.match(readFileSync(file, 'utf8'), /moi/);
    assert.equal((await post('/api/save')).status, 200, 'its own save is not a change');
    // Opening again takes the version on disk
    writeFileSync(file, label('git'));
    assert.match((await post('/api/open', { path: file })).xml, /git/);
    assert.equal((await post('/api/save')).status, 200);
    rmSync(file);
    assert.equal((await post('/api/save')).status, 200, 'a deleted file has nothing to lose');
  });

  test('"save as" does not replace another file without asking', async () => {
    const file = await open(label('un'));
    const other = path.join(dir, 'autre.rptdesign');
    writeFileSync(other, 'à garder');
    const refused = await post('/api/save', { path: other });
    assert.deepEqual([refused.status, refused.code], [409, 'FILE_EXISTS']);
    assert.equal(readFileSync(other, 'utf8'), 'à garder');
    assert.equal((await post('/api/save')).path, file, 'the open report is still the same');
    assert.equal((await post('/api/save', { path: other, force: true })).path, other);
    assert.match(readFileSync(other, 'utf8'), /un/);
    assert.equal((await post('/api/save')).status, 200);
  });

  test('save as asks again if the chosen file changed during confirmation', async () => {
    await open(label('mine'));
    const other = path.join(dir, 'shared.rptdesign');
    writeFileSync(other, 'first');
    const first = await post('/api/save', { path: other });
    assert.equal(first.code, 'FILE_EXISTS');
    writeFileSync(other, 'later');
    const overwrite = (diskRevision) => post('/api/save', { path: other, force: true, diskRevision });
    const retry = await overwrite(first.detail);
    assert.equal(retry.code, 'FILE_EXISTS');
    assert.notEqual(retry.detail, first.detail);
    assert.equal(readFileSync(other, 'utf8'), 'later');
    assert.equal((await overwrite(retry.detail)).status, 200);
    assert.match(readFileSync(other, 'utf8'), /mine/);
  });

  test('the MCP save is refused too, unless forced', async () => {
    const file = await open(label('un'));
    writeFileSync(file, label('dehors'));
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs')], {
      stdio: ['pipe', 'pipe', 'inherit'],
      env: { ...process.env, BIRT_DAEMON_URL: stack.daemonUrl, BIRT_BRIDGE_URL: stack.bridgeUrl },
    });
    await stack.bridgeFetch('/api/settings/ai', { method: 'POST', json: { externalLevel: 'apply' } });
    const questions = await stack.answerQuestions('allow');
    try {
      let out = '';
      child.stdout.on('data', (c) => { out += c; });
      const call = async (id, args) => {
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'birt_save', arguments: args } })}\n`);
        for (let i = 0; i < 100 && !out.includes(`"id":${id}`); i++) await new Promise((r) => setTimeout(r, 50));
        return out.split('\n').find((l) => l.includes(`"id":${id}`));
      };
      assert.match(await call(1, {}), /changed on disk/);
      assert.match(readFileSync(file, 'utf8'), /dehors/);
      assert.doesNotMatch(await call(2, { force: true }), /changed on disk/);
      assert.doesNotMatch(readFileSync(file, 'utf8'), /dehors/);
      assert.deepEqual(questions.asked.map((q) => q.reasons[0].kind), ['save', 'save'], 'saving always asks');
    } finally {
      questions.stop();
      child.kill();
    }
  });

  test('a group used by a total is not removed', async () => {
    const used = [
      [table({ total: 'Total.sum(row["n"], null, "G1")' }), 'total (#10)'],
      [table({ inHeader: text('<VALUE-OF>Total.count(null, "G1")</VALUE-OF>') }), '#70 content'],
      [table({}).replace('<expression name="expression" type="javascript"><![CDATA[row["n"]]]></expression>', '<simple-property-list name="aggregateOn"><value>G1</value></simple-property-list><property name="aggregateFunction">COUNT</property>'), 'total (#10)'],
    ];
    for (const [body, detail] of used) {
      for (const [method, url, json] of [['POST', '/api/table/10/group', { action: 'remove', groupId: 20 }], ['DELETE', '/api/element/20']]) {
        await open(design(body, data()));
        const res = await send(method, url, json);
        assert.deepEqual([res.status, res.code, res.detail], [409, 'GROUP_USED', detail], url);
        assert.match(res.error, /G1/);
        assert.equal((await render()).errors, '');
      }
    }
    // Totals of the whole table, other texts, and what goes away with the group do not count
    await open(design(table({ total: 'Total.sum(row["n"]) + "G1"', inGroup: text('<VALUE-OF>Total.count(null, "G1")</VALUE-OF>') }), data()));
    assert.equal((await send('DELETE', '/api/element/20')).status, 200);
    assert.equal((await render()).errors, '');
  });

  test('renaming a group renames it in expressions, in one undo step', async () => {
    const total = '/* é "G1" */ Total.sum(row["n"],\n null, "G1") + Total.max(row["n"], null, \'G1\') + "G1"';
    const body = table({ total, inHeader: text('<b>"G1"</b><VALUE-OF format="0">Total.count(null, "G1")</VALUE-OF>') });
    for (const name of ['Par ville', 'L\'"été" $1']) {
      const before = (await open(design(body, data())), await post('/api/element/20/rename', { name }));
      assert.equal(before.status, 200, before.error);
      const js = JSON.stringify(name);
      const single = `'${name.replace(/'/g, "\\'")}'`;
      const xml = before.report.xml.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
      for (const part of [`/* é "G1" */ Total.sum(row["n"],\n null, ${js}) + Total.max(row["n"], null, ${single}) + "G1"`, `<b>"G1"</b><VALUE-OF format="0">Total.count(null, ${js})</VALUE-OF>`]) {
        assert.ok(xml.includes(part), `${part}\n${xml}`);
      }
      assert.equal((await render()).errors, '', name);
      const undone = await post('/api/undo');
      assert.deepEqual([undone.canUndo, undone.xml.includes('null, "G1"') || undone.xml.includes('null, &quot;G1&quot;')], [false, true]);
    }
  });

  test('a script that never ends is stopped', async () => {
    const loop = 'while (true) { try { for (;;) {} } catch (e) {} }';
    const reports = {
      initialize: design('', `<method name="initialize"><![CDATA[${loop}]]></method>`),
      fetch: design(table({}), data(loop)),
      expression: design(table({ total: `(function () { ${loop} })()` }), data()),
      onCreate: design(table({}).replace('<data id="203">', `<data id="203"><method name="onCreate"><![CDATA[${loop}]]></method>`), data()),
    };
    for (const [where, xml] of Object.entries(reports)) {
      await open(xml);
      const start = Date.now();
      const res = await render();
      assert.equal(res.status, 400, `${where}: ${res.body.slice(0, 200)}`);
      assert.match(res.body, /script of the report was stopped/, where);
      // Far above the limit of a script: a busy computer is not a script that goes on
      assert.ok(Date.now() - start < 30000, where);
    }
    await open(design('', data(loop)));
    assert.match((await post('/api/data/dataset/6/preview', { mode: 'live' })).error, /script of the report was stopped/);
    // Many short scripts, and waiting, do not count
    await open(design(table({}), data('java.lang.Thread.sleep(700);')));
    await post('/api/trust');
    assert.deepEqual([(await render()).status, (await render()).errors], [200, '']);
  });

  test('two test files never get the same port', async () => {
    const got = await Promise.all(Array.from({ length: 8 }, () => reservePort(4400)));
    try {
      assert.equal(new Set(got.map((g) => g.port)).size, got.length);
    } finally {
      got.forEach((g) => g.release());
    }
  });

  // Last: it stops the bridge
  test('the copies kept for undoing app edits go away with the bridge', async () => {
    const copies = () => readdirSync(tmp).filter((f) => f.startsWith('birt-studio-snap-'));
    await stack.bridgeFetch('/api/settings/ai', { method: 'POST', json: { appMode: true } });
    const res = await stack.bridgeFetch('/api/chat', { method: 'POST', json: { provider: 'claude', mode: 'app', message: 'CASE_SPLIT', turnId: 'app' } });
    await res.text();
    assert.equal(copies().length, 2);
    assert.equal((await post('/api/chat/app-rollback', { turnId: 'app' })).ok, true, 'the undo still works before');
    await stack.stop();
    assert.deepEqual(copies(), []);
    assert.ok(existsSync(tmp));
  });
});
