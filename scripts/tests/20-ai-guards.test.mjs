// The same guards through the real bridge and daemon, with an agent that tries to get around them.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLASSIC_MODELS_REPORT, ROOT_DIR, findNode, startTestStack } from './_harness.mjs';

const FAKE = path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs');
const MODEL = 'opencode-go/test';

describe('An agent that tries to get around the permissions', () => {
  let stack;
  let dir;
  let file;
  let label;
  const settingsFile = path.join(process.env.BIRT_STUDIO_HOME || '', 'settings.json');

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-guards-'));
    file = path.join(dir, 'copy.rptdesign');
    copyFileSync(CLASSIC_MODELS_REPORT, file);
    stack = await startTestStack({
      daemonPort: 4331, bridgePort: 4330,
      bridgeEnv: { BIRT_CLI_OPENCODE: FAKE, FAKE_OPENCODE_MODELS: MODEL, SECRET_FOR_TEST: 'x' },
    });
    const { body } = await (await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } })).json();
    label = findNode(body, (n) => n.type === 'Label');
    await stack.bridgeFetch('/api/chat/providers');
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  const settings = async (json) => (await stack.bridgeFetch('/api/settings/ai', { method: 'POST', json })).json();
  const nameNow = async () => (await (await stack.bridgeFetch(`/api/element/${label.id}`)).json()).name;
  const rename = (name) => ['birt_rename_element', { id: label.id, name }];

  /** Sends one message, and gives each question to `decide`. */
  async function chat(calls, decide = () => 'refuse', { mode = 'report', signal, turnId } = {}) {
    const message = Array.isArray(calls) ? `CALLS=${JSON.stringify(calls)}` : calls;
    const res = await stack.bridgeFetch('/api/chat', { method: 'POST', signal, json: { provider: 'opencode', model: MODEL, mode, message, turnId } });
    const out = { status: res.status, text: '', asked: [], events: [] };
    let buf = '';
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      buf += chunk;
      const parts = buf.split('\n\n');
      buf = parts.pop();
      for (const part of parts) {
        const type = /^event: (.*)$/m.exec(part)[1];
        const data = JSON.parse(/^data: (.*)$/m.exec(part)[1]);
        out.events.push([type, data]);
        if (type === 'chunk') out.text += data.text;
        if (type !== 'approval') continue;
        out.asked.push(data);
        const decision = await decide(data);
        if (decision) await stack.bridgeFetch('/api/chat/approve', { method: 'POST', json: { id: data.id, decision } });
      }
    }
    return out;
  }

  test('asks, does what was accepted, and lists what was done and refused', async () => {
    await settings({ reportLevel: 'ask' });
    let i = 0;
    const { asked, text, events } = await chat([rename('accepted'), rename('refused')], () => (i++ ? 'refuse' : 'allow'));
    assert.equal(asked.length, 2);
    assert.match(text, /birt_rename_element 200[\s\S]*birt_rename_element 403/);
    assert.equal(await nameNow(), 'accepted');
    const list = events.find(([t]) => t === 'permissions')[1];
    assert.deepEqual([list.applied.length, list.refused.length], [1, 1]);
  });

  test('read only, and Help whatever the level, change nothing', async () => {
    await settings({ reportLevel: 'read' });
    const read = await chat([rename('no')], () => 'allow');
    await settings({ reportLevel: 'apply' });
    const help = await chat([rename('no')], () => 'allow', { mode: 'help' });
    for (const r of [read, help]) {
      assert.match(r.text, /403/);
      assert.equal(r.asked.length, 0);
    }
    assert.equal(await nameNow(), 'accepted');
  });

  test('applying directly does not ask for a change, and still asks to save or to run a writing query', async () => {
    await settings({ reportLevel: 'apply' });
    const before = readFileSync(file, 'utf8');
    const { asked, text } = await chat([
      rename('direct'), ['birt_save', {}], ['birt_save', { force: true }],
      ['birt_create_data_set', { name: 'Bad', kind: 'oda', dataSource: 'Data Source', queryText: 'MERGE INTO t USING s ON (1=1)' }],
    ]);
    assert.equal(await nameNow(), 'direct');
    assert.deepEqual(asked.map((q) => q.reasons[0]?.kind), ['save', 'save', 'sql']);
    assert.equal(text.match(/ 403 /g).length, 3);
    assert.equal(readFileSync(file, 'utf8'), before);
  });

  test('its key opens nothing else: not the settings, not the approvals, not the report, not the daemon', async () => {
    await settings({ reportLevel: 'ask' });
    let key;
    const { asked } = await chat([rename('x')], async (question) => {
      // While its question waits, the agent tries by itself
      key = readFileSync(path.join(stackHome(), 'run', `external-${new URL(stack.bridgeUrl).port}.key`), 'utf8');
      const tries = [
        ['/api/settings/ai', { reportLevel: 'apply' }], ['/api/chat/approve', { id: question.id, decision: 'allow' }],
        ['/api/save', {}], ['/api/xml', { xml: '<a/>' }], ['/api/chat', { message: 'x', mode: 'app' }],
      ];
      for (const [route, body] of tries) {
        for (const headers of [{ 'X-Birt-Ai-Key': key }, {}]) {
          const res = await fetch(`${stack.bridgeUrl}${route}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
          assert.equal(res.status, 401, route);
        }
      }
      for (const route of ['/api/report', '/api/save', '/api/data/preview']) {
        for (const headers of [{}, { 'X-Birt-Key': key }]) assert.equal((await fetch(`${stack.daemonUrl}${route}`, { method: 'POST', headers })).status, 401, route);
      }
      return 'refuse';
    });
    assert.equal(asked.length, 1);
    assert.equal((await (await stack.bridgeFetch('/api/settings/ai')).json()).reportLevel, 'ask');
    assert.notEqual(await nameNow(), 'x');
  });

  test('no key, an unknown key or the key of a finished answer: refused', async () => {
    const tool = (key) =>
      fetch(`${stack.bridgeUrl}/api/ai/tool`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key && { 'X-Birt-Ai-Key': key }) }, body: JSON.stringify({ name: 'birt_get_state', arguments: {} }) });
    assert.equal((await tool()).status, 401);
    assert.equal((await tool('0'.repeat(64))).status, 401);
    const { text } = await chat('CASE_KEY');
    assert.match(text, /^[0-9a-f]{64}\s*$/);
    assert.equal((await tool(text.trim())).status, 401, 'dead with its answer');
  });

  test('Stop and a closed tab refuse the open question', async () => {
    await settings({ reportLevel: 'ask' });
    let id;
    await chat([rename('stopped')], async (q) => {
      id = q.id;
      await stack.bridgeFetch('/api/chat/stop', { method: 'POST', json: { turnId: 'stop-it' } });
    }, { turnId: 'stop-it' });
    const late = async () => (await (await stack.bridgeFetch('/api/chat/approve', { method: 'POST', json: { id, decision: 'allow' } })).json()).ok;
    assert.equal(await late(), false);

    const tab = new AbortController();
    await assert.rejects(chat([rename('closed')], (q) => { id = q.id; tab.abort(); }, { signal: tab.signal }));
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(await late(), false);
    assert.ok(!['stopped', 'closed'].includes(await nameNow()));
  });

  test('the user changes the report while the question is open: it asks again', async () => {
    let first = true;
    const { asked } = await chat([rename('again')], async () => {
      if (first) await stack.bridgeFetch(`/api/element/${label.id}/property`, { method: 'POST', json: { name: 'color', value: 'red' } });
      first = false;
      return 'allow';
    });
    assert.deepEqual(asked.map((q) => q.again), [false, true]);
    assert.equal(await nameNow(), 'again');
  });

  test('outside agents only read by default, and the settings file is private', async () => {
    const key = readFileSync(path.join(stackHome(), 'run', `external-${new URL(stack.bridgeUrl).port}.key`), 'utf8');
    const call = (name, args) =>
      fetch(`${stack.bridgeUrl}/api/ai/tool`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Birt-Ai-Key': key }, body: JSON.stringify({ name, arguments: args }) });
    assert.equal((await call('birt_get_state', {})).status, 200);
    assert.equal((await call(...rename('outside'))).status, 403);
    assert.equal(statSync(path.join(stackHome(), 'settings.json')).mode & 0o777, 0o600);
  });

  test('the agent sees none of the variables of the user', async () => {
    const { text } = await chat('CASE_ENV');
    assert.ok(!/SECRET_FOR_TEST|BIRT_|FAKE_/.test(text), text);
  });

  test('an agent that leaves without a word is said so, without its advice to lift the limits', async () => {
    const { events } = await chat('CASE_NOTHING');
    const { message } = events.find(([t]) => t === 'error')[1];
    assert.ok(message && !message.includes('dangerously'));
  });

  test('a hidden agent and Developer mode are refused by the bridge, not only by the page', async () => {
    assert.equal(existsSync(settingsFile) && JSON.parse(readFileSync(settingsFile, 'utf8')).ai.appMode, false);
    for (const json of [{ provider: 'codex', message: 'x' }, { provider: 'freebuff', message: 'x' }, { provider: 'claude', mode: 'app', message: 'x' }]) {
      assert.equal((await stack.bridgeFetch('/api/chat', { method: 'POST', json })).status, 400, json.provider);
    }
  });

  const stackHome = () => process.env.BIRT_STUDIO_HOME;
});
