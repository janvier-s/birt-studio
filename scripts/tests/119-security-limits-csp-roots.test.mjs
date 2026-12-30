// What a hostile report or request cannot do: load from elsewhere in the preview, use up the computer, or widen the report folders.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
// First: it gives the tests a settings folder of their own
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { readAiSettings, readDaemonKey, readReportFolders, saveAiSettings, saveReportFolders } from '../../server/studio-home.mjs';
import { byteLimit } from '../../server/read-body.mjs';
import { PREVIEW_POLICY, PREVIEW_POLICY_TRUSTED, outsideLink, previewHtml, remoteImageHosts } from '../../web/src/lib/preview-html.ts';

const MAX_BODY = 200_000;
const MAX_RENDER = 300_000;

describe('The HTML preview', () => {
  const META = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}">`;
  test('its policy comes before all that the report wrote', () => {
    assert.equal(previewHtml('<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01//EN">\n<html><head><title>x</title></head></html>'), `<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01//EN">${META}\n<html><head><title>x</title></head></html>`);
    for (const html of ['<p>x</p>', '<!-- <head> --><img src="http://evil.example/">', '']) assert.ok(previewHtml(html).startsWith(META), html);
  });
  test('it loads nothing from elsewhere, and keeps styles, pictures and downloaded fonts', () => {
    const parse = (p) => Object.fromEntries(p.split(';').filter(Boolean).map((rule) => rule.trim().split(/ (.*)/s)));
    assert.deepEqual(parse(PREVIEW_POLICY), { 'default-src': "'none'", 'style-src': "'unsafe-inline'", 'img-src': 'data:', 'font-src': "'self' data:", 'base-uri': "'none'", 'form-action': "'none'" });
    assert.deepEqual(parse(PREVIEW_POLICY_TRUSTED), { 'default-src': "'none'", 'style-src': "'unsafe-inline'", 'img-src': 'data: http: https:', 'font-src': "'self' data:", 'base-uri': "'none'", 'form-action': "'none'" });
    assert.ok(previewHtml('<p>ok</p>', true).startsWith(`<meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY_TRUSTED}">`));
    assert.doesNotMatch(previewHtml('<base href="https://evil.example/"><p>ok</p>', true), /<base/i);
  });
  const own = (html) => previewHtml(html).replace(META, '');
  test('the tags that move the page or set a policy go away, however they are written', () => {
    for (const tag of [
      '<base href="https://evil.example/">', '<BASE\n  href=https://evil.example/ >', "<base/href='x>y'>", '<base target=_top>',
      '<meta http-equiv="refresh" content="0;url=https://evil.example/">', "<META content='0;url=x>y' HTTP-EQUIV='Refresh'>", '<meta\n\thttp-equiv = refresh\n content=0>',
      '<meta/http-equiv="refresh"/content=0>', '<meta http-equiv="&#114;efres&#x68;" content="0">', '<meta a"b http-equiv=refresh>', '<meta http-equiv=" refresh ">',
      '<meta http-equiv="Content-Security-Policy" content="style-src \'none\'">', '<meta http-equiv=content-security-policy-report-only content=x>',
    ]) assert.equal(own(`<p>a</p>${tag}<p>b</p>`), '<p>a</p> <p>b</p>', tag);
  });
  test('what is left never makes a new one', () => {
    for (const html of ['<ba<base>se href="https://evil.example/">', '<me<base x>ta http-equiv=refresh>', '<me<meta http-equiv=refresh>ta http-equiv=refresh>']) assert.doesNotMatch(own(html), /<(base|meta)[\s/>]/i, html);
    assert.doesNotMatch(own('<base href="https://evil.example/'), /<base/, 'without an end');
  });
  test('the rest stays as it is', () => {
    const html = '<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><meta name="refresh" content="a > b"><style>.a{color:red}</style></head><body><basefont><img src="data:image/png;base64,AA=="><a href="https://example.com">x</a></body></html>';
    assert.equal(own(html), html);
  });
  test('a long broken tag does not stop the page', () => {
    const start = Date.now();
    for (const part of ['<meta ', '<base a ', '<meta a="', "<meta a='x ", '<meta a = ', '<meta/', '<meta      ']) previewHtml(part.repeat(20_000));
    assert.ok(Date.now() - start < 10_000);
  });
  test('only whole addresses open: a relative one depends on nothing the report can change', () => {
    for (const href of ['https://example.com/a?b=1', 'http://example.com', 'HTTPS://example.com', ' https://example.com', 'mailto:a@example.com']) assert.ok(outsideLink(href), href);
    for (const href of ['/api/settings/ai', 'page.html', '../x', '//evil.example/', '?a=1', '', 'https:evil', 'http://', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'blob:http://127.0.0.1/1']) assert.equal(outsideLink(href), null, href);
  });
  test('remoteImageHosts finds remote image and CSS background hosts without false positives', () => {
    const html = `<!DOCTYPE html><html><head><style>
      /* url(https://css-comment.example/a.png) */
      @import url(https://import.example/a.css);
      @font-face { font-family: F; src: url(https://font.example/f.ttf); }
      .bg { background-image: url("https://CSS.Example/bg.png"); }
    </style></head><body>
      <!-- <img src="https://html-comment.example/a.png"> -->
      <a href="https://link.example/page">https://plain-text.example</a>
      <img src="data:image/png;base64,AA==">
      <img src="/api/image/1">
      <img src="https://cdn.example.com/logo.png">
      <img src="&#104;ttp://127.0.0.1:8080/a.png">
      <img srcset="https://a.example/1x.png 1x, https://b.example/2x.png 2x">
      <source srcset="https://src.example/pic.webp">
      <input type="image" src="https://btn.example/go.png">
      <svg><image xlink:href="https://svg.example/icon.png"/></svg>
      <div style="background: url('https://inline.example/tile.png')"></div>
    </body></html>`;
    assert.deepEqual(remoteImageHosts(html), [
      'css.example',
      'cdn.example.com',
      '127.0.0.1:8080',
      'a.example',
      'b.example',
      'src.example',
      'btn.example',
      'svg.example',
      'inline.example',
    ]);
    assert.deepEqual(remoteImageHosts('<p>Visit https://plain.example</p><a href="https://link.example">link</a><img src="data:image/png;base64,AA==">'), []);
    const start = Date.now();
    assert.deepEqual(remoteImageHosts('<img '.repeat(20_000)), []);
    assert.ok(Date.now() - start < 10_000);
  });
  test('both windows use them and require explicit opt-in for remote images', () => {
    const read = (file) => readFileSync(path.join(ROOT_DIR, 'web/src/components', file), 'utf8');
    for (const file of ['PreviewPanel.tsx', 'DetachedPreview.tsx']) {
      assert.match(read(file), /previewHtml\(/, file);
      assert.deepEqual([...read(file).matchAll(/srcDoc=\{(.*?)\}/g)].map((m) => m[1]), ['frameHtml'], file);
    }
    assert.match(read('PreviewPanel.tsx'), /previewHtml\(html,\s*allowRemoteImages\)/);
    assert.match(read('DetachedPreview.tsx'), /snapshot\?\.trusted\s*&&\s*snapshot\?\.remoteImages/);
    assert.doesNotMatch(read('preview/useHtmlPreview.ts'), /baseURI/);
  });
});

describe('The report folders kept by the server', () => {
  let dir;
  let file;
  before(() => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-folders-')));
    file = path.join(dir, 'settings.json');
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  test('saved with the other settings, and checked', () => {
    assert.deepEqual(readReportFolders(file), { saved: false, folders: [] });
    saveAiSettings({ reportLevel: 'apply' }, file);
    assert.deepEqual(saveReportFolders([`${dir}/`, dir, '~/reports'], { file }), { saved: true, folders: [dir, path.join(os.homedir(), 'reports')] });
    assert.equal(readAiSettings(file).reportLevel, 'apply');
    saveAiSettings({ externalLevel: 'ask' }, file);
    assert.equal(readReportFolders(file).folders.length, 2);
    for (const wrong of [['/'], ['/tmp/..'], ['relative'], [''], [5], ['/a\0b'], 'x', null, undefined, Array(51).fill(dir)]) assert.throws(() => saveReportFolders(wrong, { file }), /Report folders/, String(wrong));
    assert.equal(readReportFolders(file).folders.length, 2, 'a refused list changes nothing');
  });
  test('the list of a browser is taken once, and never over the one of the server', () => {
    const fresh = path.join(dir, 'fresh.json');
    assert.deepEqual(saveReportFolders([dir, '/', 'relative'], { first: true, file: fresh }).folders, [dir], 'what is not a folder of reports is left out');
    assert.deepEqual(saveReportFolders(['/Users'], { first: true, file: fresh }).folders, [dir]);
    saveReportFolders([], { file: fresh });
    assert.deepEqual(saveReportFolders(['/Users'], { first: true, file: fresh }), { saved: true, folders: [] }, 'an empty list is a choice too');
  });
  test('a damaged file, or one changed by hand, allows nothing more', () => {
    const broken = path.join(dir, 'broken.json');
    writeFileSync(broken, '{"folders":["/Users"]');
    assert.deepEqual(readReportFolders(broken), { saved: false, folders: [] });
    assert.deepEqual(saveReportFolders([dir], { first: true, file: broken }), { saved: false, folders: [] });
    assert.equal(readAiSettings(broken).problem, true, 'the warning about it stays');
    writeFileSync(broken, JSON.stringify({ version: 1, ai: {}, folders: ['/', 3, 'x', dir] }));
    assert.deepEqual(readReportFolders(broken).folders, [dir]);
  });
});

test('a limit that is not a number leaves the usual one', () => {
  for (const [text, limit] of [['1000', 1000], [' 7 ', 7], ['', 5], ['0', 5], ['-1', 5], ['1e9', 5], ['Infinity', 5], ['99999999999999', 5], [undefined, 5]]) assert.equal(byteLimit('X', 5, { X: text }), limit, text);
});

describe('The temporary folder of the daemon', { skip: process.platform === 'win32' }, () => {
  const mode = (file) => statSync(file).mode & 0o777;
  /** The start script, with a false Java that says what it is given */
  function start(home, env = {}) {
    const java = path.join(home, 'java');
    writeFileSync(java, '#!/bin/sh\nfor a in "$@"; do echo "$a"; done\n', { mode: 0o755 });
    const build = path.join(home, 'build');
    mkdirSync(path.join(build, 'birtstudio'), { recursive: true });
    const { BIRT_TMPDIR, ...rest } = process.env;
    const out = execFileSync('bash', [path.join(ROOT_DIR, 'scripts/start-daemon.sh')], { encoding: 'utf8', stdio: 'pipe', env: { ...rest, HOME: home, BIRT_STUDIO_HOME: path.join(home, 'studio'), BIRT_JAVA: java, BIRT_DAEMON_BUILD: build, ...env } });
    return /^-Djava\.io\.tmpdir=(.*)$/m.exec(out)[1];
  }
  test('is of the user only', (t) => {
    const home = mkdtempSync(path.join(os.tmpdir(), 'birt-home-'));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    assert.equal(start(home), path.join(home, 'studio', 'tmp'));
    assert.equal(mode(path.join(home, 'studio', 'tmp')), 0o700);
    assert.equal(start(home, { BIRT_STUDIO_HOME: '' }), path.join(home, '.birt-studio', 'tmp'));
    chmodSync(path.join(home, 'studio', 'tmp'), 0o777);
    start(home);
    assert.equal(mode(path.join(home, 'studio', 'tmp')), 0o700, 'also one that was open to all');
    const chosen = path.join(home, 'chosen');
    assert.equal(start(home, { BIRT_TMPDIR: chosen }), chosen);
    assert.equal(mode(chosen), 0o700);
    rmSync(path.join(home, 'studio', 'tmp'), { recursive: true });
    symlinkSync(chosen, path.join(home, 'studio', 'tmp'));
    assert.throws(() => start(home), /is a link/);
  });
  test('the one of the app too', () => {
    assert.match(readFileSync(path.join(ROOT_DIR, 'server/launch.mjs'), 'utf8'), /const temp = mkdtempSync\(/);
    const made = mkdtempSync(path.join(os.tmpdir(), 'birt-studio-app-'));
    assert.equal(mode(made), 0o700);
    rmSync(made, { recursive: true });
  });
});

const design = (body, head = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
${head}<property name="units">in</property>
<page-setup><simple-master-page name="Page" id="2"/></page-setup>
<body>${body}</body></report>`;
/** A table of `rows` rows. `work` runs once for each */
const rowsOf = (rows, work = '', cell = 'row["n"]') => design(`<table id="10"><property name="dataSet">Rows</property>
<list-property name="boundDataColumns"><structure><property name="name">n</property><expression name="expression" type="javascript">dataSetRow["n"]</expression></structure>
<structure><property name="name">shown</property><expression name="expression" type="javascript"><![CDATA[${cell}]]></expression></structure></list-property><column id="11"/>
<detail><row id="23"><cell id="103"><data id="203"><property name="resultSetColumn">shown</property></data></cell></row></detail></table>`, `<data-sources><script-data-source name="Source" id="5"/></data-sources>
<data-sets><script-data-set name="Rows" id="6"><list-property name="resultSetHints"><structure><property name="position">1</property><property name="name">n</property><property name="dataType">integer</property></structure></list-property>
<property name="dataSource">Source</property><method name="open"><![CDATA[i = 0;]]></method>
<method name="fetch"><![CDATA[${work} if (i++ >= ${rows}) return false; row["n"] = i; return true;]]></method></script-data-set></data-sets>`);

describe('Limits of the running app', () => {
  let stack;
  let dir;
  let work;
  const LIMITS = { BIRT_SCRIPT_SECONDS: '2', BIRT_MAX_BODY_BYTES: String(MAX_BODY), BIRT_MAX_RENDER_BYTES: String(MAX_RENDER), JAVA_TOOL_OPTIONS: '-Dsun.net.httpserver.maxReqTime=8' };

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-limits-')));
    work = path.join(dir, 'work');
    for (const name of ['work', 'other', 'dist']) mkdirSync(path.join(dir, name));
    writeFileSync(path.join(dir, 'dist', 'index.html'), 'home');
    Object.assign(process.env, LIMITS, { BIRT_WORKSPACE_DIR: work });
    stack = await startTestStack({ daemonPort: 4372, bridgePort: 4373, bridgeEnv: { BIRT_WEB_DIST: path.join(dir, 'dist') } });
  });
  after(async () => {
    for (const name of [...Object.keys(LIMITS), 'BIRT_WORKSPACE_DIR']) delete process.env[name];
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  async function render(xml, format = 'HTML') {
    const file = path.join(work, 'hostile.rptdesign');
    writeFileSync(file, xml);
    const open = await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } });
    assert.equal(open.status, 200, await open.text());
    const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format }, signal: AbortSignal.timeout(90_000) });
    return { status: res.status, trusted: res.headers.get('x-render-trusted'), errors: decodeURIComponent(res.headers.get('x-render-errors') ?? ''), body: await res.text() };
  }

  test('the page has a policy of its own', async () => {
    const policy = (await stack.bridgeFetch('/')).headers.get('content-security-policy');
    for (const rule of ["default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'self'"]) assert.ok(policy.split('; ').includes(rule), rule);
    assert.doesNotMatch(policy, /script-src[^;]*(unsafe-inline|unsafe-eval'(?<!wasm-unsafe-eval')|https?:)|(style|font|connect|frame)-src[^;]*https?:/);
  });

  test('render marks trusted reports in X-Render-Trusted only after trust', async () => {
    const untrusted = await render(rowsOf(1));
    assert.equal(untrusted.status, 200);
    assert.equal(untrusted.trusted, null);
    assert.equal((await stack.bridgeFetch('/api/trust', { method: 'POST' })).status, 200);
    const trusted = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML' } });
    assert.equal(trusted.status, 200);
    assert.equal(trusted.headers.get('x-render-trusted'), '1');
  });

  test('many short scripts get no more time than a long one', async () => {
    const burn = 'for (var k = 0; k < 400000; k++) {}';
    for (const [where, xml] of [['rows', rowsOf(100_000, burn)], ['cells', rowsOf(100_000, '', `(function () { ${burn} return 1; })()`)], ['inside others', rowsOf(100_000, `reportContext.evaluate("${burn}");`)]]) {
      const start = Date.now();
      const res = await render(xml);
      assert.equal(res.status, 400, `${where}: ${res.body.slice(0, 200)}`);
      assert.match(res.body, /script of the report was stopped/, where);
      assert.ok(Date.now() - start < 60_000, where);
    }
  });

  test('a usual report of many rows is not stopped', async () => {
    const res = await render(rowsOf(1000));
    assert.deepEqual([res.status, res.errors], [200, '']);
  });

  test('a file that is too large is refused, and the next render works', async () => {
    for (const format of ['HTML', 'PDF']) {
      const res = await render(rowsOf(format === 'HTML' ? 20_000 : 60_000, '', 'row["n"] + " " + Math.random() + Math.random()'), format);
      assert.equal(res.status, 413, `${format}: ${res.body.slice(0, 200)}`);
      const said = JSON.parse(res.body);
      assert.deepEqual([said.ok, said.code], [false, 'TOO_LARGE']);
      assert.match(said.error, /larger than/);
    }
    assert.equal((await render(rowsOf(5), 'PDF')).status, 200);
  });

  test('a body that is too large is refused with 413, by the server and by the daemon', async () => {
    const big = JSON.stringify({ path: 'x'.repeat(MAX_BODY) });
    const routes = ['/api/open', '/api/selection', '/api/annotations?report=/a', '/api/workspace/search', '/api/settings/folders', '/api/connections', '/api/chat/plan'];
    for (const route of routes) {
      const res = await stack.bridgeFetch(route, { method: route.includes('annotations') ? 'PUT' : 'POST', headers: { Origin: stack.bridgeUrl, 'Content-Type': 'application/json' }, body: big });
      assert.equal(res.status, 413, `${route}: ${await res.clone().text()}`);
      assert.equal((await res.json()).ok, false);
    }
    // Without a length given first
    const chunks = async function* () { for (let i = 0; i < 40; i++) yield Buffer.alloc(10_000, 'x'); };
    for (const [ask, name] of [[stack.bridgeFetch, 'server'], [stack.daemonFetch, 'daemon']]) {
      const res = await ask('/api/open', { method: 'POST', body: chunks(), duplex: 'half' });
      assert.equal(res.status, 413, name);
      assert.equal((await res.json()).ok, false);
    }
    const direct = await stack.daemonFetch('/api/open', { method: 'POST', body: big });
    assert.deepEqual([direct.status, (await direct.json()).code], [413, 'TOO_LARGE']);
    const small = await stack.bridgeFetch('/api/selection', { method: 'POST', json: { selectedElementId: null, more: 'x'.repeat(MAX_BODY - 1000) } });
    assert.equal(small.status, 200, 'just under the limit');
  });

  test('the threads of the daemon have a limit, and come back', async () => {
    const all = [];
    // The system itself refuses more than about 50 new connections at the same instant
    for (let i = 0; i < 5; i++) all.push(...await Promise.all(Array.from({ length: 40 }, () => stack.daemonFetch('/api/health').then((res) => res.status))));
    assert.deepEqual([...new Set(all)], [200], 'many short requests at once all work');

    const { port } = new URL(stack.daemonUrl);
    const half = `POST /api/open HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nX-Birt-Key: ${readDaemonKey(port)}\r\nContent-Type: application/json\r\nContent-Length: 1000\r\n\r\n{`;
    const sockets = [];
    const holdOne = (tries = 0) => new Promise((resolve, reject) => {
      let connected = false;
      const socket = net.connect(Number(port), '127.0.0.1', () => {
        connected = true;
        socket.write(half, () => resolve());
      });
      socket.on('error', (err) => {
        // Once connected, the daemon may cut excess sockets right away when the pool is full
        if (connected) resolve();
        // On a busy computer the queue of new connections overflows: try again
        else if (err.code === 'ECONNRESET' && tries < 30) setTimeout(() => holdOne(tries + 1).then(resolve, reject), 100);
        else reject(err);
      });
      sockets.push(socket);
    });
    try {
      // Each one holds a thread, or a place in the queue: 64 and 256
      for (let i = 0; i < 17; i++) {
        await Promise.all(Array.from({ length: 20 }, () => holdOne()));
      }
      const ask = (method, body = '') => new Promise((resolve, reject) => {
        const req = http.request(`${stack.daemonUrl}/api/health`, { method, agent: false, timeout: 3000, headers: { 'Content-Length': body.length } }, (res) => { res.resume(); resolve(res.statusCode); });
        req.once('timeout', () => req.destroy(new Error('No answer'))).once('error', reject).end(body);
      });
      assert.equal(await ask('GET'), 503);
      assert.equal(await ask('POST', '{}'), 503);
      // They never end, and are still there: the daemon lets go of them
      let back = 0;
      for (let i = 0; i < 150 && back !== 200; i++) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        back = await ask('GET').catch(() => 0);
      }
      assert.equal(back, 200);
    } finally {
      for (const socket of sockets) socket.destroy();
    }
  });

  test('only the page of the user changes the folders, and a request adds none', async () => {
    const other = path.join(dir, 'other');
    writeFileSync(path.join(other, 'Secret.rptdesign'), '<report id="1"/>');
    const list = async (query) => { const res = await stack.bridgeFetch(`/api/workspace/files?${new URLSearchParams(query)}`); return { status: res.status, ...(await res.json()) }; };
    const save = (json, headers = { Origin: stack.bridgeUrl }) => stack.bridgeFetch('/api/settings/folders', { method: 'POST', headers, json });

    assert.deepEqual(await (await stack.bridgeFetch('/api/settings/folders')).json(), { ok: true, saved: false, folders: [] });
    for (const query of [{ dir: other }, { dir: other, folder: other }, { folder: other }, { dir: '/', folder: '/' }]) assert.equal((await list(query)).code, 'OUTSIDE', JSON.stringify(query));
    const trash = await stack.bridgeFetch('/api/workspace/files/trash', { method: 'POST', json: { path: path.join(other, 'Secret.rptdesign'), folders: [other] } });
    assert.equal(trash.status, 403);
    assert.ok(existsSync(path.join(other, 'Secret.rptdesign')));

    assert.equal((await save({ folders: [other] }, {})).status, 403, 'a program, without a page');
    assert.equal((await save({ folders: [other] }, { Origin: 'https://evil.example' })).status, 403);
    assert.equal((await save({ folders: [other] }, { Origin: stack.bridgeUrl, 'X-Birt-Ai-Key': 'x' })).status, 401, 'an agent');
    assert.equal((await fetch(`${stack.bridgeUrl}/api/settings/folders`, { method: 'POST', body: '{"folders":[]}' })).status, 401);
    assert.equal((await save({ folders: ['/'] })).status, 400);
    assert.equal((await list({ dir: other })).status, 403);

    assert.deepEqual((await (await save({ folders: [other], first: true })).json()).folders, [other]);
    assert.deepEqual((await list({ dir: other })).entries.map((e) => e.name), ['Secret.rptdesign']);
    assert.deepEqual((await (await save({ folders: [dir], first: true })).json()).folders, [other], 'a second browser does not add its own');
    assert.equal((await list({ dir })).status, 403);
    assert.equal((await save({ folders: [] })).status, 200);
    assert.equal((await list({ dir: other })).status, 403, 'removed');
  });
});
