// The AI program is started, read and stopped properly. The CLI is a stand-in: no message is sent.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR, startTestStack } from './_harness.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MODEL = 'opencode/big-pickle';

describe('AI process', () => {
  let stack;
  let dir;
  let pidFile;

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-ai-process-'));
    pidFile = path.join(dir, 'pid');
    execFileSync('git', ['init', '-q'], { cwd: dir });
    stack = await startTestStack({
      daemonPort: 4321,
      bridgePort: 4320,
      bridgeEnv: {
        BIRT_CLI_OPENCODE: path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs'),
        BIRT_CLI_CLAUDE: path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs'),
        BIRT_APP_ROOT: dir,
        FAKE_OPENCODE_MODELS: MODEL,
      },
    });
    await stack.bridgeFetch('/api/settings/ai', { method: 'POST', json: { appMode: true } });
    await stack.bridgeFetch('/api/chat/providers');
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const chat = (message, turnId, { signal, mode = 'help' } = {}) =>
    stack.bridgeFetch('/api/chat', { method: 'POST', signal, json: { provider: mode === 'app' ? 'claude' : 'opencode', model: MODEL, mode, message: `${message} PID=${pidFile}`, turnId } });
  const stop = async (turnId) => (await stack.bridgeFetch('/api/chat/stop', { method: 'POST', json: { turnId } })).json();
  const events = (text) =>
    text.split('\n\n').filter(Boolean).map((b) => ({ type: b.match(/^event: (.*)$/m)[1], data: JSON.parse(b.match(/^data: (.*)$/m)[1]) }));
  async function started() {
    for (let i = 0; i < 100 && !(existsSync(pidFile) && readFileSync(pidFile, 'utf8')); i++) await wait(50);
    return Number(readFileSync(pidFile, 'utf8'));
  }
  function isAlive(pid) {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  test('an accented letter cut between two chunks is read whole', async () => {
    const answer = events(await (await chat('CASE_SPLIT', 'split')).text());
    assert.equal(answer.filter((e) => e.type === 'chunk').map((e) => e.data.text).join(''), 'été réglé');
  });

  test('stopping is not shown as an error', async () => {
    rmSync(pidFile, { force: true });
    const answer = chat('CASE_SLEEP EXIT_143', 'code').then((r) => r.text());
    await started();
    assert.equal((await chat('CASE_SPLIT', 'code')).status, 409);
    assert.equal((await stop('code')).ok, true);
    assert.deepEqual(events(await answer).filter((e) => e.type === 'error'), []);
  });

  test('an agent that ignores the stop signal is ended', async () => {
    rmSync(pidFile, { force: true });
    const answer = chat('CASE_SLEEP IGNORE_STOP', 'stubborn').then((r) => r.text());
    const pid = await started();
    await stop('stubborn');
    await Promise.race([answer, wait(8000)]);
    assert.equal(isAlive(pid), false);
  });

  test('stopped or left before the agent starts, nothing runs', async () => {
    rmSync(pidFile, { force: true });
    // "app" first takes a snapshot of the folder
    const answer = chat('CASE_SLEEP', 'early', { mode: 'app' }).then((r) => r.text());
    let known = false;
    for (let i = 0; i < 100 && !known; i++) known = (await stop('early')).ok;
    assert.equal(known, true);
    assert.deepEqual(events(await answer).map((e) => e.type), ['done']);
    const gone = new AbortController();
    chat('CASE_SLEEP', 'gone', { signal: gone.signal }).catch(() => {});
    await wait(3);
    gone.abort();
    await wait(1500);
    assert.ok(!existsSync(pidFile) || !isAlive(await started()));
  });

  test('the render tool of the agents says why a preview failed', async () => {
    await stack.bridgeFetch('/api/settings/ai', { method: 'POST', json: { externalLevel: 'apply' } });
    const file = path.join(dir, 'p.rptdesign');
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1"><parameters><scalar-parameter name="annee" id="5"><property name="dataType">integer</property></scalar-parameter></parameters><page-setup><simple-master-page name="P" id="2"/></page-setup></report>`);
    assert.equal((await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } })).status, 200);
    const mcp = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs')], {
      env: { ...process.env, BIRT_DAEMON_URL: stack.daemonUrl, BIRT_BRIDGE_URL: stack.bridgeUrl },
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    let out = '';
    mcp.stdout.setEncoding('utf8').on('data', (c) => { out += c; });
    mcp.stdin.end(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'birt_render_preview', arguments: { params: { annee: 'abc' } } } })}\n`);
    await new Promise((r) => mcp.on('close', r));
    const { result } = JSON.parse(out);
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /Parameter annee/);
  });
});
