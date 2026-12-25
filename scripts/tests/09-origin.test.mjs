import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { CLASSIC_MODELS_REPORT, ROOT_DIR, startTestStack } from './_harness.mjs';

const EVIL = 'https://evil.example';

/** fetch() hides Host and Origin, so the headers a browser would send are written by hand. */
function send(base, reqPath, { method = 'GET', headers = {}, body } = {}) {
  const { hostname, port } = new URL(base);
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname, port, path: reqPath, method, headers }, (res) => {
      const done = (text) => resolve({ status: res.statusCode, headers: res.headers, text });
      if (String(res.headers['content-type']).startsWith('text/event-stream')) {
        done('');
        return req.destroy();
      }
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => done(text));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(body);
  });
}

describe('Other websites cannot reach the app', () => {
  let stack;
  let dir;
  let report;
  // With what the page and the bridge hold: the refusals below are about the origin alone
  const signed = (auth, o = {}) => ({ ...o, headers: { ...auth, ...o.headers } });
  const bridge = (p, o) => send(stack.bridgeUrl, p, signed(stack.bridgeAuth(), o));
  const daemon = (p, o) => send(stack.daemonUrl, p, signed(stack.daemonAuth(), o));
  const both = () => [['bridge', bridge], ['daemon', daemon]];
  const portOf = (url) => new URL(url).port;

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-origin-'));
    report = path.join(dir, 'copy.rptdesign');
    copyFileSync(CLASSIC_MODELS_REPORT, report);
    const web = path.join(dir, 'web');
    mkdirSync(path.join(web, 'assets'), { recursive: true });
    writeFileSync(path.join(web, 'index.html'), '<title>app</title>');
    stack = await startTestStack({ daemonPort: 4254, bridgePort: 4255, bridgeEnv: { BIRT_WEB_DIST: web } });
    const res = await stack.daemonFetch('/api/open', { method: 'POST', json: { path: report } });
    assert.equal(res.status, 200);
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test('reading is refused, and no answer carries a CORS permission', async () => {
    for (const [name, call] of both()) {
      for (const Origin of [EVIL, 'null', 'http://localhost.evil.example', 'http://127.0.0.1.evil.example', 'http://localhost:3000']) {
        const res = await call('/api/report', { headers: { Origin } });
        assert.equal(res.status, 403, `${name} ${Origin}`);
        assert.ok(!res.text.includes('<report'), name);
      }
      for (const headers of [{}, { Origin: EVIL }]) {
        const res = await call('/api/health', { headers });
        assert.equal(res.headers['access-control-allow-origin'], undefined, name);
      }
    }
  });

  test('requests sent without a preflight change nothing', async () => {
    const copy = path.join(dir, 'stolen.rptdesign');
    const before = readFileSync(report, 'utf8');
    for (const [name, call] of both()) {
      for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x']) {
        const headers = { Origin: EVIL, 'Content-Type': type };
        const res = await call('/api/save', { method: 'POST', headers, body: JSON.stringify({ path: copy }) });
        assert.equal(res.status, 403, `${name} ${type}`);
      }
    }
    assert.equal(existsSync(copy), false);
    assert.equal(readFileSync(report, 'utf8'), before);
  });

  test('images, links and event streams of another site are refused too', async () => {
    for (const [name, call] of both()) {
      for (const site of ['cross-site', 'same-site']) {
        const res = await call('/api/files', { headers: { 'Sec-Fetch-Site': site, 'Sec-Fetch-Mode': 'no-cors' } });
        assert.equal(res.status, 403, `${name} ${site}`);
      }
    }
    assert.equal((await bridge('/api/events', { headers: { Origin: EVIL } })).status, 403);
    assert.equal((await bridge('/api/chat/providers', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    const upgrade = { Origin: EVIL, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==' };
    assert.equal((await bridge('/api/events', { headers: upgrade })).status, 403);
  });

  test('a preflight is refused', async () => {
    for (const [name, call] of both()) {
      const headers = { Origin: EVIL, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' };
      const res = await call('/api/save', { method: 'OPTIONS', headers });
      assert.equal(res.status, 403, name);
      assert.equal(res.headers['access-control-allow-origin'], undefined, name);
    }
  });

  test('a domain pointed at this computer (DNS rebinding) is refused', async () => {
    for (const [name, call] of both()) {
      for (const Host of ['evil.example', 'evil.example:4171', 'localhost.evil.example', '127.0.0.1.evil.example:4170', '127.0.0.1@evil.example']) {
        const res = await call('/api/report', { headers: { Host } });
        assert.equal(res.status, 403, `${name} ${Host}`);
      }
      const res = await call('/api/report', { headers: { Host: 'evil.example:4171', Origin: 'http://evil.example:4171', 'Sec-Fetch-Site': 'same-origin' } });
      assert.equal(res.status, 403, name);
    }
    assert.equal((await bridge('/', { headers: { Host: 'evil.example' } })).status, 403);
  });

  test('another site cannot show the app in a frame', async () => {
    const { headers } = await bridge('/');
    assert.equal(headers['content-security-policy'], "frame-ancestors 'self'");
    assert.equal(headers['x-frame-options'], 'SAMEORIGIN');
  });

  test('the HTML preview runs no script of the report', () => {
    const source = readFileSync(path.join(ROOT_DIR, 'web/src/components/PreviewPanel.tsx'), 'utf8');
    assert.equal(source.match(/<iframe/g).length, 1);
    assert.match(source, /sandbox="allow-same-origin"/);
  });

  test('a report is only saved as a report file', async () => {
    const target = path.join(dir, 'profile.sh');
    for (const [name, call] of both()) {
      const res = await call('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: target }) });
      assert.equal(res.status, 400, name);
      assert.equal(existsSync(target), false, name);
    }
  });

  test('a malformed request does not stop the bridge', async () => {
    const json = { 'Content-Type': 'application/json' };
    for (const [p, o] of [['//', {}], ['/assets', {}], ['/api/notify', { method: 'POST', headers: json, body: '{' }], ['/api/selection', { method: 'POST', headers: json, body: '{' }]]) {
      await bridge(p, o).catch(() => {});
      assert.equal((await bridge('/api/health')).status, 200, `after ${p}`);
    }
  });

  test('the app and the Vite dev server still work', async () => {
    const own = portOf(stack.bridgeUrl);
    const callers = {
      'older browser, GET': {},
      'app on 127.0.0.1': { Origin: `http://127.0.0.1:${own}`, 'Sec-Fetch-Site': 'same-origin' },
      'app on localhost': { Host: `localhost:${own}`, Origin: `http://localhost:${own}`, 'Sec-Fetch-Site': 'same-origin' },
      'app, GET without Origin': { 'Sec-Fetch-Site': 'same-origin' },
      'address typed by the user': { 'Sec-Fetch-Site': 'none' },
      'older browser': { Origin: `http://127.0.0.1:${own}` },
      'Vite': { Origin: 'http://localhost:4172', 'Sec-Fetch-Site': 'same-origin' },
      'Vite on its next free port': { Origin: 'http://localhost:4173', 'Sec-Fetch-Site': 'same-origin' },
      'Vite, older browser': { Origin: 'http://localhost:4172' },
    };
    for (const [name, headers] of Object.entries(callers)) {
      assert.equal((await bridge('/api/report', { headers })).status, 200, name);
      const post = { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{"format":"HTML"}' };
      assert.equal((await bridge('/api/render', post)).status, 200, name);
    }
    assert.equal((await bridge('/api/events', { headers: callers['app, GET without Origin'] })).status, 200);
    // What curl -d sends by default
    const form = { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: '{}' };
    assert.equal((await bridge('/api/selection', form)).status, 200);
    assert.equal((await daemon('/api/report')).status, 200);
    assert.equal((await daemon('/api/report', { headers: { Host: `localhost:${portOf(stack.daemonUrl)}` } })).status, 200);
    // Programs hold no cookie, and nothing else lets them in
    assert.equal((await send(stack.bridgeUrl, '/api/report')).status, 401);
    // A link to the app from another site: the browser keeps the cookie back, so the page asks again by itself
    const link = await send(stack.bridgeUrl, '/', { headers: { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' } });
    assert.match(link.text, /http-equiv="refresh"/);
    assert.equal((await send(stack.bridgeUrl, '/', { headers: { 'Sec-Fetch-Site': 'same-origin' } })).status, 401);
    assert.equal((await bridge('/', { headers: { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' } })).status, 200);
  });
});
