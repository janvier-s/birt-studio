import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { diffSnapshots, rollbackSnapshot, takeSnapshot } from '../../server/app-snapshot.mjs';
import { pickOpenCodeDefaultModel } from '../../server/ai-plan.mjs';
import { sortOpenCodeModels } from '../../server/model-ranking.mjs';

const FAKE_CLI = path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs');

function makeRepo() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-snap-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  mkdirSync(path.join(dir, 'web'));
  writeFileSync(path.join(dir, 'web', 'existing.txt'), 'committed\n');
  writeFileSync(path.join(dir, 'gone.txt'), 'to delete\n');
  git('add', '-A');
  git('commit', '-qm', 'init');
  // Uncommitted work that a rollback must never lose
  writeFileSync(path.join(dir, 'web', 'existing.txt'), 'uncommitted user work\n');
  writeFileSync(path.join(dir, 'untracked.txt'), 'untracked user work\n');
  return { dir, git, read: (f) => readFileSync(path.join(dir, f), 'utf8'), write: (f, c) => writeFileSync(path.join(dir, f), c) };
}

function parseSse(text) {
  return text
    .split('\n\n')
    .filter((b) => b.includes('data:'))
    .map((b) => ({
      type: b.match(/^event: (.*)$/m)?.[1],
      data: JSON.parse(b.match(/^data: (.*)$/m)[1]),
    }));
}

describe('OpenCode default model', () => {
  const m = (id) => ({ id, group: id.split('/')[0] });
  test('prefers a real 1214 build when the CLI lists one', () => {
    assert.equal(
      pickOpenCodeDefaultModel([m('opencode-go/deepseek-v4.1-flash'), m('opencode-go/deepseek-v4.1-flash-1214')]),
      'opencode-go/deepseek-v4.1-flash-1214',
    );
  });
  test('recognises 1214 by display name and skips the Fast variant', () => {
    assert.equal(
      pickOpenCodeDefaultModel([
        { ...m('opencode-go/deepseek-v4.1-flash-fast'), label: 'DeepSeek V4.1 Flash 1214 Fast' },
        { ...m('opencode-go/deepseek-v5'), label: 'DeepSeek V5' },
        { ...m('opencode-go/some-new-id'), label: 'DeepSeek V4.1 Flash 1214' },
      ]),
      'opencode-go/some-new-id',
    );
  });
  test('falls back to deepseek-v4.1-flash when no 1214 build is listed', () => {
    assert.equal(
      pickOpenCodeDefaultModel([m('opencode-go/claude-haiku-5-5'), m('opencode-go/deepseek-v4-pro'), m('opencode-go/deepseek-v4.1-flash')]),
      'opencode-go/deepseek-v4.1-flash',
    );
  });
  test('without a Go subscription, picks the free DeepSeek', () => {
    assert.equal(
      pickOpenCodeDefaultModel([
        m('opencode/big-pickle'),
        m('opencode/claude-paid'),
        { ...m('opencode/deepseek-v4.1-flash-free'), free: true },
      ]),
      'opencode/deepseek-v4.1-flash-free',
    );
  });
  test('without Go, never defaults to a paid model when a free one exists', () => {
    assert.equal(
      pickOpenCodeDefaultModel([m('opencode/claude-paid'), { ...m('opencode/big-pickle'), free: true }]),
      'opencode/big-pickle',
    );
  });
  test('returns an empty string rather than inventing a model', () => {
    assert.equal(pickOpenCodeDefaultModel([]), '');
  });
});

describe('OpenCode model ranking', () => {
  const sorted = (ids) =>
    sortOpenCodeModels(ids.map((id) => ({ id, group: id.split('/')[0], label: id.split('/')[1] }))).map((x) => x.label);

  test('favourites first, then by score, then unscored models by name', () => {
    assert.deepEqual(
      sorted([
        'opencode-go/longcat-2.5',
        'opencode-go/glm-5.3',
        'opencode-go/gpt-6-luna',
        'opencode-go/kimi-k3.1-pro',
        'opencode-go/minimax-m4',
        'opencode-go/kimi-k3.2-flash',
        'opencode-go/deepseek-v4.1-flash',
      ]),
      ['deepseek-v4.1-flash', 'kimi-k3.2-flash', 'minimax-m4', 'kimi-k3.1-pro', 'gpt-6-luna', 'glm-5.3', 'longcat-2.5'],
    );
  });
  test('a Fast variant ranks right after its base model', () => {
    assert.deepEqual(
      sorted([
        'opencode-go/kimi-k3.1-pro-fast',
        'opencode-go/qwen4-max',
        'opencode-go/kimi-k3.1-pro',
        'opencode-go/deepseek-v4.1-flash',
      ]),
      ['deepseek-v4.1-flash', 'kimi-k3.1-pro', 'kimi-k3.1-pro-fast', 'qwen4-max'],
    );
  });
  test('Go, then free models by score, then paid models', () => {
    const mk = (id, free) => ({ id, group: id.split('/')[0], label: id.split('/')[1], free });
    assert.deepEqual(
      sortOpenCodeModels([
        mk('opencode/a-paid', false),
        mk('opencode/big-pickle', true),
        mk('opencode/muse-ember-1.1-free', true),
        mk('opencode-go/deepseek-v4.1-flash', false),
        mk('opencode-go/longcat-2.5', false),
      ]).map((x) => x.label),
      ['deepseek-v4.1-flash', 'longcat-2.5', 'muse-ember-1.1-free', 'big-pickle', 'a-paid'],
    );
  });
  test('plain opencode models stay below opencode-go', () => {
    assert.deepEqual(sorted(['opencode/minimax-m4', 'opencode-go/longcat-2.5']), ['longcat-2.5', 'minimax-m4']);
  });
});

describe('Self-edit snapshots', () => {
  let repo;
  before(() => { repo = makeRepo(); });
  after(() => rmSync(repo.dir, { recursive: true, force: true }));

  test('rollback restores the pre-turn state, including uncommitted and untracked work', async () => {
    const statusBefore = repo.git('status', '--porcelain');
    const a = await takeSnapshot(repo.dir);
    repo.write('web/existing.txt', 'agent\n');
    repo.write('untracked.txt', 'agent\n');
    repo.write('web/new.txt', 'agent\n');
    rmSync(path.join(repo.dir, 'gone.txt'));
    const b = await takeSnapshot(repo.dir);

    const files = await diffSnapshots(a, b);
    assert.deepEqual(
      files.map((f) => `${f.status} ${f.path}`).sort(),
      ['A web/new.txt', 'D gone.txt', 'M untracked.txt', 'M web/existing.txt'],
    );

    const res = await rollbackSnapshot(a, b);
    assert.deepEqual(res.conflicts, []);
    assert.equal(repo.read('web/existing.txt'), 'uncommitted user work\n');
    assert.equal(repo.read('untracked.txt'), 'untracked user work\n');
    assert.equal(repo.read('gone.txt'), 'to delete\n');
    assert.equal(existsSync(path.join(repo.dir, 'web/new.txt')), false);
    assert.equal(repo.git('status', '--porcelain'), statusBefore, 'the git index must be untouched');
  });

  test('rollback leaves files edited after the AI turn alone and reports them', async () => {
    const a = await takeSnapshot(repo.dir);
    repo.write('web/existing.txt', 'agent\n');
    repo.write('untracked.txt', 'agent\n');
    const b = await takeSnapshot(repo.dir);
    repo.write('web/existing.txt', 'agent plus my later edit\n');

    const res = await rollbackSnapshot(a, b);
    assert.deepEqual(res.conflicts, ['web/existing.txt']);
    assert.deepEqual(res.restored, ['untracked.txt']);
    assert.equal(repo.read('web/existing.txt'), 'agent plus my later edit\n');
  });
});

describe('OpenCode without a Go subscription', () => {
  let stack;
  before(async () => {
    stack = await startTestStack({
      daemonPort: 4207,
      bridgePort: 4206,
      bridgeEnv: {
        BIRT_CLI_OPENCODE: FAKE_CLI,
        FAKE_SERVICE_DOWN: '1', // the list must also work without OpenCode's background service
        FAKE_OPENCODE_CATALOG: JSON.stringify({
          data: [
            { id: 'big-pickle', providerID: 'opencode', name: 'Big Pickle', variants: [], cost: [{ input: 0, output: 0 }] },
            { id: 'some-pro', providerID: 'opencode', name: 'Some Pro', variants: [], cost: [{ input: 2, output: 8 }] },
          ],
        }),
        FAKE_OPENCODE_MODELS: 'opencode/some-pro,opencode/big-pickle,opencode/deepseek-v4.1-flash-free',
      },
    });
  });
  after(async () => { if (stack) await stack.stop(); });

  test('lists the free models, flags them and selects one', async () => {
    const { providers } = await (await stack.bridgeFetch('/api/chat/providers')).json();
    const oc = providers.find((p) => p.id === 'opencode');
    assert.deepEqual(
      oc.models.map((m) => `${m.label}${m.free ? ' (free)' : ''}`),
      ['deepseek-v4.1-flash-free (free)', 'Big Pickle (free)', 'Some Pro'],
    );
    assert.equal(oc.defaultModel, 'opencode/deepseek-v4.1-flash-free');
    assert.equal(oc.setupHint, undefined);
    assert.equal(oc.sources.free.hint, undefined);
    assert.match(oc.sources.go.hint.fr, /Se connecter/);
  });
});

describe('Chat runtime with a fake OpenCode CLI', () => {
  let stack;
  let repo;
  const pidFile = path.join(os.tmpdir(), `birt-fake-pid-${process.pid}`);

  before(async () => {
    repo = makeRepo();
    stack = await startTestStack({
      daemonPort: 4187,
      bridgePort: 4186,
      bridgeEnv: {
        BIRT_CLI_OPENCODE: FAKE_CLI,
        BIRT_CLI_CLAUDE: FAKE_CLI,
        BIRT_APP_ROOT: repo.dir,
        FAKE_OPENCODE_CATALOG: JSON.stringify({
          data: [
            { id: 'deepseek-v4.1-flash', providerID: 'opencode-go', name: 'DeepSeek V4.1 Flash 1214', variants: [{ id: 'low' }, { id: 'max' }] },
            { id: 'not-in-models-list', providerID: 'opencode-go', name: 'Ghost', variants: [] },
          ],
        }),
        FAKE_OPENCODE_MODELS: 'openrouter/deepseek/deepseek-v4.1-flash-1214,opencode-go/qwen4-max,opencode-go/deepseek-v4.1-flash',
      },
    });
  });
  after(async () => {
    if (stack) await stack.stop();
    rmSync(repo.dir, { recursive: true, force: true });
    rmSync(pidFile, { force: true });
  });

  const chat = (body, opts = {}) =>
    stack.bridgeFetch('/api/chat', { method: 'POST', json: { provider: 'opencode', lang: 'fr', ...body }, ...opts });

  test('lists exactly what the CLI reports, default model first', async () => {
    const { providers } = await (await stack.bridgeFetch('/api/chat/providers')).json();
    const oc = providers.find((p) => p.id === 'opencode');
    assert.deepEqual(oc.models.map((m) => m.id), [
      'opencode-go/deepseek-v4.1-flash',
      'opencode-go/qwen4-max',
      'openrouter/deepseek/deepseek-v4.1-flash-1214',
    ]);
    assert.equal(oc.defaultModel, 'opencode-go/deepseek-v4.1-flash');
    assert.equal(oc.models[0].label, 'DeepSeek V4.1 Flash 1214', 'display name comes from the CLI catalog');
    assert.deepEqual(oc.models[0].efforts, ['low', 'max'], 'only the efforts this model accepts');
    assert.equal(oc.models[1].label, 'qwen4-max', 'the ID is shown when no name is known');
    assert.equal(oc.setupHint, undefined);
  });

  test('says so when the free models are blocked by the OpenCode config', async () => {
    const { providers } = await (await stack.bridgeFetch('/api/chat/providers')).json();
    assert.match(providers.find((p) => p.id === 'opencode').sources.free.hint.fr, /opencode\.jsonc/);
  });

  test('live connection test returns the CLI answer', async () => {
    const res = await (await stack.bridgeFetch('/api/chat/test', { method: 'POST', json: { provider: 'opencode', live: true } })).json();
    assert.equal(res.ok, true);
    assert.equal(res.reply, 'OK');
  });

  test('unavailable model streams an error with a French hint, then done', async () => {
    const events = parseSse(await (await chat({ message: 'CASE_UNAVAILABLE' })).text());
    const err = events.find((e) => e.type === 'error');
    assert.match(err.data.message, /Model unavailable/);
    assert.match(err.data.message, /Actualiser/);
    assert.equal(events.at(-1).type, 'done');
  });

  test('a silent CLI failure still surfaces an error', async () => {
    const events = parseSse(await (await chat({ message: 'CASE_SILENT_FAILURE' })).text());
    assert.match(events.find((e) => e.type === 'error').data.message, /code 3/);
  });

  test('app mode reports changed files and can be rolled back', async () => {
    const edit = { provider: 'claude', mode: 'app', turnId: 'turn-1', message: 'CASE_EDIT' };
    assert.equal((await chat(edit)).status, 400, 'off until the user turns it on');
    assert.equal(repo.read('web/existing.txt'), 'uncommitted user work\n');
    await stack.bridgeFetch('/api/settings/ai', { method: 'POST', json: { appMode: true } });
    assert.equal((await chat({ ...edit, provider: 'opencode' })).status, 400, 'not with this agent');
    const events = parseSse(await (await chat(edit)).text());
    const card = events.find((e) => e.type === 'app-changes').data;
    assert.deepEqual(card.files.map((f) => f.path).sort(), ['web/created.txt', 'web/existing.txt']);
    assert.equal(card.areas.web, true);
    assert.equal(card.areas.server, false);

    const bad = await stack.bridgeFetch('/api/chat/app-rollback', { method: 'POST', json: { turnId: 'turn-1', files: ['../../etc/passwd'] } });
    assert.equal(bad.status, 400);
    assert.equal(repo.read('web/existing.txt'), 'edited by agent\n');

    const res = await (await stack.bridgeFetch('/api/chat/app-rollback', { method: 'POST', json: { turnId: 'turn-1' } })).json();
    assert.equal(res.ok, true);
    assert.equal(repo.read('web/existing.txt'), 'uncommitted user work\n');
    assert.equal(existsSync(path.join(repo.dir, 'web/created.txt')), false);
  });

  test('POST /api/chat/stop terminates the running CLI', async () => {
    const pending = chat({ turnId: 'turn-2', message: `CASE_SLEEP PID=${pidFile}` }).then((r) => r.text());
    for (let i = 0; i < 50 && !existsSync(pidFile); i++) await new Promise((r) => setTimeout(r, 100));
    const pid = Number(readFileSync(pidFile, 'utf8'));
    const res = await (await stack.bridgeFetch('/api/chat/stop', { method: 'POST', json: { turnId: 'turn-2' } })).json();
    assert.equal(res.ok, true);
    await pending;
    assert.throws(() => process.kill(pid, 0), 'the CLI process must be gone');
  });

  test('read-only MCP server hides and refuses mutating tools', async () => {
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs')], {
      env: { ...process.env, BIRT_DAEMON_URL: stack.daemonUrl, BIRT_BRIDGE_URL: stack.bridgeUrl },
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'birt_undo', arguments: {} } })}\n`);
    for (let i = 0; i < 50 && out.trim().split('\n').length < 2; i++) await new Promise((r) => setTimeout(r, 100));
    child.kill();
    const [list, call] = out.trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(list.result.tools.map((x) => x.name).sort(), ['birt_check_report', 'birt_get_element', 'birt_get_state', 'birt_search_docs']);
    assert.match(JSON.stringify(call), /read-only/i);
  });
});
