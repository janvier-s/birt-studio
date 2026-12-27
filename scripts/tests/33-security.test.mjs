// What the review of the terminal found on 2026-12-25
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
// First: it gives the tests a settings folder of their own
import { startTestStack } from './_harness.mjs';
import { diffSnapshots, disposeSnapshot, takeSnapshot } from '../../server/app-snapshot.mjs';
import { createTerminal } from '../../server/terminal.mjs';

const { createLink } = await import('../../server/studio-home.mjs');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><script>fetch("/api/settings/terminal")</script></svg>';
const REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><image id="7"><property name="source">embed</property><property name="imageName">a.svg</property></image></body>
  <list-property name="images"><structure><property name="name">a.svg</property><property name="type">image/svg+xml</property><property name="data">${Buffer.from(SVG).toString('base64')}</property></structure></list-property>
</report>`;

describe('A report or another program cannot act as the user', () => {
  let stack;
  let dir;
  const signIn = async () => {
    const res = await fetch(createLink(4273), { redirect: 'manual' });
    return { cookie: res.headers.get('set-cookie').split(';')[0], key: res.headers.get('location').split('#key=')[1] };
  };
  const ask = (route, { cookie, key }, init = {}) =>
    fetch(`${stack.bridgeUrl}${route}`, { ...init, headers: { Cookie: cookie, ...(key && { 'X-Birt-Page': key }), 'Content-Type': 'application/json', Origin: stack.bridgeUrl } });

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-sec-'));
    writeFileSync(path.join(dir, 'svg.rptdesign'), REPORT);
    const dist = path.join(dir, 'dist');
    mkdirSync(dist);
    writeFileSync(path.join(dist, 'index.html'), 'home');
    stack = await startTestStack({ daemonPort: 4272, bridgePort: 4273, bridgeEnv: { BIRT_WEB_DIST: dist } });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('API credentials stay separate even on bootstrap and health requests', async () => {
    const link = createLink(4273);
    const headers = { 'X-Birt-Ai-Key': 'agent' };
    assert.equal((await fetch(link, { headers, redirect: 'manual' })).status, 401);
    assert.equal((await fetch(link, { redirect: 'manual' })).status, 303);
    assert.equal((await fetch(stack.bridgeUrl + '/api/health', { headers })).status, 401);
    const { cookie, key } = await signIn();
    for (const route of ['/api/workspace/files', '/api/diagnostics', '/api/variables', '/api/data/source/7/schema', '/api/elements/rename-batch']) {
      const url = stack.bridgeUrl + route;
      const page = { Cookie: cookie, 'X-Birt-Page': key };
      assert.equal((await fetch(url, { headers: { Cookie: cookie } })).status, 401);
      assert.equal((await fetch(url, { headers: { ...page, ...headers } })).status, 401);
      assert.equal((await fetch(url, { headers: { ...page, Origin: 'ftp://localhost:4171' } })).status, 403);
    }
    const bad = await ask('/api/settings/ai', { cookie, key }, { method: 'POST', body: 'private-value' });
    assert.equal(bad.status, 400);
    assert.doesNotMatch(await bad.text(), /private-value/);
  });

  test('public static files stay inside the distribution directory', async (t) => {
    if (process.platform === 'win32') return t.skip('Requires symlink privileges');
    const outside = path.join(dir, 'dist-other');
    mkdirSync(outside);
    writeFileSync(path.join(outside, 'private.txt'), 'private-value');
    symlinkSync(outside, path.join(dir, 'dist', 'link'));
    const res = await fetch(stack.bridgeUrl + '/link/private.txt');
    assert.equal(res.status, 404);
    assert.doesNotMatch(await res.text(), /private-value/);
  });

  test('the cookie alone opens nothing: other ports of this computer receive it', async () => {
    const [one, two] = [await signIn(), await signIn()];
    for (const route of ['/api/report', '/api/settings/ai', '/api/settings/terminal', '/api/chat/providers']) {
      assert.equal((await ask(route, { cookie: one.cookie })).status, 401, route);
      assert.equal((await ask(route, { cookie: one.cookie, key: two.key })).status, 401, route);
    }
    for (const route of ['/api/settings/terminal', '/api/settings/ai', '/api/terminal/open']) {
      assert.equal((await ask(route, { cookie: one.cookie }, { method: 'POST', body: '{"on":true,"appMode":true}' })).status, 401, route);
    }
    assert.equal((await ask('/api/settings/ai', one)).status, 200);
    assert.equal((await ask('/api/settings/ai', two)).status, 200);
  });

  test('a picture with a script runs nothing when it is opened as a page', async () => {
    const open = await stack.daemonFetch('/api/open', { method: 'POST', json: { path: path.join(dir, 'svg.rptdesign') } });
    assert.equal(open.status, 200, JSON.stringify(open.data));
    const res = await ask('/api/image/7', { cookie: (await signIn()).cookie });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /<script>/);
    assert.match(res.headers.get('content-security-policy'), /^sandbox; default-src 'none'/);
    assert.match((await ask('/', await signIn())).headers.get('content-security-policy'), /script-src 'self'/);
  });

  test('a link used twice leads to the explanation', async () => {
    const link = createLink(4273);
    assert.equal((await fetch(link, { redirect: 'manual' })).status, 303);
    const res = await fetch(link, { redirect: 'manual' });
    assert.equal(res.status, 401);
    assert.match(await res.text(), /start\.sh|open-link/);
  });
});

test('links to the app itself are recognised', async () => {
  globalThis.location = new URL('http://127.0.0.1:4171/');
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const { isOwnAddress } = await import('../../web/src/lib/page-key.ts');
  for (const own of ['/api/image/7', 'http://127.0.0.1:4171/x', 'http://localhost:4171/', 'http://LOCALHOST.:4171', 'http://2130706433:4171/', 'http://[::1]:4171', 'http://a.localhost:4171', 'blob:http://127.0.0.1:4171/1']) assert.equal(isOwnAddress(own), true, own);
  for (const other of ['https://example.com', 'http://localhost:8080/axelor', 'mailto:a@example.com', 'http://example.com:4171']) assert.equal(isOwnAddress(other), false, other);
  delete globalThis.location;
});

test('a shell that ignores the end is ended all the same', async () => {
  const terminal = createTerminal({ isOn: () => true, folder: async () => null, env: { ...process.env, SHELL: '/bin/sh' } });
  const pidFile = path.join(mkdtempSync(path.join(os.tmpdir(), 'birt-sh-')), 'pid');
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  for (const now of [false, true]) {
    rmSync(pidFile, { force: true });
    const { key } = await terminal.handle('open', { origin: 'x', body: { id: 'a' } });
    await terminal.handle('input', { origin: 'x', body: { key, data: `trap '' HUP TERM; echo $$ > '${pidFile}'\r` } });
    let pid = 0;
    for (let i = 0; i < 50 && !pid; i++) {
      await sleep(100);
      try { pid = Number(readFileSync(pidFile, 'utf8')); } catch { /* Not yet */ }
    }
    assert.ok(alive(pid));
    terminal.stop(now);
    for (let i = 0; i < 40 && alive(pid); i++) await sleep(100);
    assert.equal(alive(pid), false);
  }
});

test('Developer mode shows a change in the packages the server runs', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'birt-snap-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  writeFileSync(path.join(root, '.gitignore'), 'server/node_modules/\n');
  mkdirSync(path.join(root, 'server', 'node_modules', 'x'), { recursive: true });
  const file = path.join(root, 'server', 'node_modules', 'x', 'index.js');
  writeFileSync(file, '1');
  const one = await takeSnapshot(root);
  writeFileSync(file, '2');
  const two = await takeSnapshot(root);
  assert.deepEqual((await diffSnapshots(one, two)).map((f) => f.path), ['server/node_modules/x/index.js']);
  await Promise.all([disposeSnapshot(one), disposeSnapshot(two)]);
  rmSync(root, { recursive: true, force: true });
});

test('AI results and CLI failures redact named fields and bearer credentials', async () => {
  const { hideSecrets } = await import('../../server/ai-permissions.mjs');
  const { explainCliError } = await import('../../server/ai-plan.mjs');
  const secret = 'private-value';
  const fields = { api_key: secret, Password: secret, nested: { name: 'odaPassword', defaultValues: [secret] } };
  const error = 'Authorization: Bearer private-value, apiKey="private-value"';
  assert.doesNotMatch(JSON.stringify(hideSecrets({ ...fields, error })), /private-value/);
  assert.doesNotMatch(explainCliError(error, 1, 'en'), /private-value/);
});

test('private stores refuse linked folders, files and stale temporary paths', async (t) => {
  if (process.platform === 'win32') return t.skip('Requires symlink privileges');
  const { downloadFile } = await import('../../server/download.mjs');
  const { createHash } = await import('node:crypto');
  const { writePrivate } = await import('../../server/studio-home.mjs');
  const { createTemplates } = await import('../../server/templates.mjs');
  const { createFontLibrary } = await import('../../server/font-library.mjs');
  const { createAttachments } = await import('../../server/attachments.mjs');
  const home = mkdtempSync(path.join(os.tmpdir(), 'birt-links-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const target = path.join(home, 'private');
  writeFileSync(target, 'untouched');
  const file = path.join(home, 'settings.json');
  symlinkSync(target, `${file}.${process.pid}.tmp`);
  writePrivate(file, 'changed');
  assert.equal(readFileSync(target, 'utf8'), 'untouched');
  const to = path.join(home, 'model');
  symlinkSync(target, `${to}.${process.pid}.part`);
  await downloadFile({ url: 'data:,test', to, size: 4, sha256: createHash('sha256').update('test').digest('hex'), abort: new AbortController() });
  assert.equal(readFileSync(target, 'utf8'), 'untouched');
  assert.equal(readFileSync(to, 'utf8'), 'test');
  const { trashReport } = await import('../../server/report-files.mjs');
  const report = path.join(home, 'report.rptdesign');
  const info = path.join(home, '.local', 'share', 'Trash', 'info');
  mkdirSync(info, { recursive: true });
  symlinkSync(target, path.join(info, 'report.rptdesign.trashinfo'));
  writeFileSync(report, 'report');
  const { realpathSync } = await import('node:fs');
  await assert.rejects(trashReport(report, [realpathSync(home)], { platform: 'linux', env: {}, home }), { code: 'TRASH' });
  assert.equal(readFileSync(target, 'utf8'), 'untouched');
  assert.equal(readFileSync(report, 'utf8'), 'report');
  const dir = path.join(home, 'templates', 'abcdef123456');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'info.json'), '{"name":"test"}');
  symlinkSync(target, path.join(dir, 'template.rptdesign'));
  assert.deepEqual(createTemplates({ home }).list().own, []);
  symlinkSync(home, path.join(home, 'fonts'));
  await assert.rejects(createFontLibrary({ home }).remove('carlito'), /Linked storage/);
  const files = createAttachments(home);
  const chat = 'abcd1234';
  const { id } = files.add({ chat, browser: 'browser1', kind: 'text', size: 2, name: 'a', text: 'ok' });
  const part = path.join(home, chat, id + '.txt');
  rmSync(part);
  symlinkSync(target, part);
  assert.throws(() => files.part(chat, id, 'text'));
});

test('malformed MCP envelopes cannot stop the next call', () => {
  const input = 'null\n{"method":3}\n{"id":7,"method":"ping"}\n';
  const answers = execFileSync(process.execPath, ['server/mcp-stdio.mjs'], { input, encoding: 'utf8' }).trim().split('\n').map(JSON.parse);
  assert.equal(answers[0].error.code, -32600);
  assert.equal(answers[1].error.code, -32600);
  assert.deepEqual(answers[2], { jsonrpc: '2.0', id: 7, result: {} });
});

test('daemon JSON errors redact nested driver details and keep status and length', async () => {
  const { proxyDaemon } = await import('../../server/routes-proxy.mjs');
  const error = { error: 'driver', detail: { odaPassword: 'private-value', url: 'jdbc:x?password=private-value' } };
  const daemonFetch = async () => Response.json(error, { status: 409 });
  const res = {
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(buf) { this.body = buf; },
  };
  await proxyDaemon({ method: 'GET', headers: {} }, res, new URL('http://localhost/api/report'), { daemonFetch });
  assert.equal(res.status, 409);
  assert.equal(res.headers['Content-Length'], res.body.length);
  assert.doesNotMatch(res.body.toString(), /private-value/);
  assert.equal(JSON.parse(res.body).error, 'driver');
});
