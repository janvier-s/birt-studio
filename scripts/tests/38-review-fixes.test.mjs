// Findings of the code review of 2026-12-25, on the side of the server
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { CLASSIC_MODELS_REPORT, startTestStack } from './_harness.mjs';

const { describeAction } = await import('../../server/ai-permissions.mjs');

describe('A script is always asked about', () => {
  const el = {
    id: 5, type: 'Label', name: 'L',
    properties: [{ name: 'eventHandlerClass', type: 'string', value: '' }, { name: 'bookmark', type: 'expression', value: '' }, { name: 'text', type: 'string', value: '' }],
    scripts: [{ name: 'onCreate', value: '' }],
  };
  const kinds = async (name, value) =>
    (await describeAction('birt_set_property', { id: 5, name, value }, { report: { path: '/r/x.rptdesign', dataSets: [], dataSources: [], xml: '' }, workspace: '/r', element: async () => el })).reasons.map((r) => r.kind);
  const code = 'new Packages.java.io.FileWriter("/tmp/x");';

  test('whatever type the agent gives it', async () => {
    for (const name of ['onCreate', 'eventHandlerClass']) {
      assert.deepEqual(await kinds(name, code), ['script'], name);
      for (const value of [{ value: code, type: 'constant' }, { value: code, type: 'constant', was: '' }, { value: { value: code, type: 'constant' }, type: 'constant' }]) {
        assert.deepEqual(await kinds(name, value), ['script'], `${name} ${JSON.stringify(value)}`);
      }
    }
  });

  test('and a fixed text in a formula or a label still needs no question', async () => {
    assert.deepEqual(await kinds('bookmark', { value: 'Chapter (1)', type: 'constant' }), []);
    assert.deepEqual(await kinds('text', { value: 'Total', type: 'constant' }), []);
  });
});

describe('With the app running', () => {
  let stack;
  let dir;
  const get = async (url, body) => {
    const res = await fetch(`${stack.bridgeUrl}${url}`, {
      method: body ? 'POST' : 'GET',
      headers: { ...stack.bridgeAuth(), 'Content-Type': 'application/json', Origin: new URL(stack.bridgeUrl).origin },
      body: body && JSON.stringify(body),
    });
    return res;
  };
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-review-'));
    const file = path.join(dir, 'copy.rptdesign');
    const source = '<oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Secret base" id="99001"><property name="odaURL">jdbc:x://u:hunter2@h/db</property><encrypted-property name="odaPassword" encryptionID="base64">aHVudGVyMg==</encrypted-property></oda-data-source></data-sources>';
    writeFileSync(file, readFileSync(CLASSIC_MODELS_REPORT, 'utf8').replace('</data-sources>', source));
    stack = await startTestStack({ daemonPort: 4282, bridgePort: 4283, bridgeEnv: { SHELL: '/bin/sh' } });
    const opened = await stack.daemonFetch('/api/open', { method: 'POST', json: { path: file } });
    assert.ok(opened);
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('the password of a selected connection stays out of the message to the AI', async () => {
    await get('/api/selection', { selectedElementId: 99001 });
    const text = JSON.stringify(await (await get('/api/settings/context?mode=report')).json());
    assert.match(text, /id=99001/);
    assert.match(text, /odaPassword/);
    assert.ok(!/hunter2|aHVudGVyMg/.test(text));
  });

  test('a shell paused for a slow page goes on for the next page', async () => {
    assert.equal((await get('/api/settings/terminal', { on: true })).status, 200);
    const { key } = await (await get('/api/terminal/open', { id: 'slow', cols: 80, rows: 24 })).json();
    /** One page with this shell. Its first line is its name */
    const pageOf = async () => {
      const [mine, name] = (await get('/api/terminal/stream', {})).body.tee();
      const first = name.getReader();
      const { page } = JSON.parse(new TextDecoder().decode((await first.read()).value));
      void first.cancel(); // Only ends with the other half
      assert.equal((await get('/api/terminal/attach', { key, page })).status, 200);
      return mine;
    };
    const slow = await pageOf(); // never read
    await get('/api/terminal/input', { key, data: "head -c 8000000 /dev/zero | tr '\\0' x; echo; echo end=$((40+2))\r" });
    await new Promise((done) => setTimeout(done, 2000));
    const next = await pageOf();
    const limit = AbortSignal.timeout(30000);
    let tail = '';
    for await (const part of next.pipeThrough(new TextDecoderStream(), { signal: limit })) {
      tail = (tail + part).slice(-4000 - part.length);
      if (/end=42/.test(tail)) break;
    }
    assert.match(tail, /end=42/);
    await slow.cancel().catch(() => {});
  });
});
