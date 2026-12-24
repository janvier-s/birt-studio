import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { classifyCliError, explainCliError, pickOpenCodeDefaultModel } from '../../server/ai-plan.mjs';
import { answerAuthor, filterModels, groupModels, inlineAlternative, sourceOf } from '../../web/src/lib/ai-models.ts';

const FAKE_CLI = path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs');

describe('Answer author', () => {
  test('names the agent and the model that produced the answer', () => {
    const prov = { id: 'opencode', label: 'OpenCode', defaultModel: 'a/b', models: [{ id: 'a/b', label: 'DeepSeek' }] };
    assert.equal(answerAuthor(prov, 'opencode', 'a/b'), 'OpenCode · DeepSeek');
    assert.equal(answerAuthor(prov, 'opencode', ''), 'OpenCode · DeepSeek', 'an empty choice runs the default model');
    assert.equal(answerAuthor(prov, 'opencode', 'x/custom'), 'OpenCode · x/custom');
    assert.equal(answerAuthor({ id: 'codex', label: 'OpenAI Codex', models: [] }, 'codex', ''), 'OpenAI Codex');
    assert.equal(answerAuthor(null, 'codex', ''), 'codex');
  });
});

describe('Model list helpers', () => {
  const models = [
    { id: 'openai/gpt-5', label: 'GPT-5', group: 'openai', source: 'api' },
    { id: 'openrouter/x/kimi', label: 'Kimi', group: 'openrouter', source: 'api' },
    { id: 'opencode-go/kimi', label: 'Kimi Go', group: 'opencode-go', source: 'go' },
  ];
  test('keeps one source and matches every typed word on name, ID or provider', () => {
    assert.deepEqual(filterModels(models, { source: 'api' }).map((m) => m.id), ['openai/gpt-5', 'openrouter/x/kimi']);
    assert.deepEqual(filterModels(models, { source: 'api', query: 'KIMI openrouter' }).map((m) => m.id), ['openrouter/x/kimi']);
    assert.deepEqual(filterModels(models, { source: 'api', query: 'nothing' }), []);
  });
  test('the selected model stays listed while filtering', () => {
    assert.deepEqual(
      filterModels(models, { source: 'api', query: 'kimi', selected: 'openai/gpt-5' }).map((m) => m.id),
      ['openai/gpt-5', 'openrouter/x/kimi'],
    );
  });
  test('groups by provider with readable names', () => {
    assert.deepEqual(groupModels(filterModels(models, { source: 'api' })).groups.map(([g]) => g), ['OpenAI', 'OpenRouter']);
    assert.deepEqual(groupModels([{ id: 'a', label: 'A' }]).ungrouped.length, 1);
  });
  test('finds the source of a saved model, even one no longer listed', () => {
    assert.equal(sourceOf(models, 'openai/gpt-5'), 'api');
    assert.equal(sourceOf(models, 'opencode-go/retired'), 'go');
    assert.equal(sourceOf(models, 'groq/other'), 'api');
    assert.equal(sourceOf(models, ''), undefined);
  });
  test('a terminal-only agent is replaced by one that answers in the panel', () => {
    const buff = { id: 'freebuff', label: 'Freebuff', available: true, terminalOnly: true, models: [] };
    const oc = (sources) => ({ id: 'opencode', label: 'OpenCode', available: true, models, sources });
    const free = { defaultModel: 'opencode/f', count: 1 };
    const go = { defaultModel: 'opencode-go/kimi', count: 1 };
    const none = { defaultModel: '', count: 0 };
    const claude = { id: 'claude', label: 'Claude Code', available: true, models: [] };
    assert.deepEqual(inlineAlternative([buff, oc({ go, free, api: none })]), { provider: 'opencode', model: 'opencode/f' });
    assert.deepEqual(inlineAlternative([buff, oc({ go, free: none, api: none })]), { provider: 'opencode', model: 'opencode-go/kimi' });
    assert.deepEqual(inlineAlternative([buff, oc({ go: none, free: none, api: none }), claude]), { provider: 'claude', model: '' });
    assert.equal(inlineAlternative([buff]), null);
  });
});

describe('CLI errors', () => {
  test('a usage limit is shown alone, without the log lines, and suggests another agent', () => {
    const line = "ERROR: You've hit your usage limit. Try again at Dec 27th, 2026 1:31 PM.";
    const text = explainCliError(`2026-12-24T10:00:00Z WARN noise\n${line}\nReconnecting...\n${line}\n`, 1, 'fr');
    assert.equal(text.match(/usage limit/g).length, 1);
    assert.doesNotMatch(text, /noise|Reconnecting/);
    assert.match(text, /autre agent/);
    assert.equal(classifyCliError(line), 'limit');
  });
  test('sign-in problems are recognised', () => {
    assert.equal(classifyCliError('Error: Not logged in. Please run login'), 'auth');
    assert.equal(classifyCliError('401 Unauthorized'), 'auth');
    assert.equal(classifyCliError('Something broke'), 'other');
    assert.equal(classifyCliError('Failed after 14010 tokens'), 'other');
  });
});

test('never picks a billed API model on its own', () => {
  assert.equal(pickOpenCodeDefaultModel([{ id: 'openai/gpt-5', group: 'openai', source: 'api' }]), '');
});

describe('OpenCode sources and terminal-only agents', () => {
  let stack;
  let dir;
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "birt term's "));
    const fakeFreebuff = path.join(dir, 'freebuff');
    // Hangs like the real one: the bridge must never wait for it
    writeFileSync(fakeFreebuff, '#!/bin/sh\nsleep 60\n', { mode: 0o755 });
    stack = await startTestStack({
      daemonPort: 4211,
      bridgePort: 4210,
      bridgeEnv: {
        BIRT_CLI_OPENCODE: FAKE_CLI,
        BIRT_CLI_FREEBUFF: fakeFreebuff,
        FAKE_OPENCODE_CATALOG: JSON.stringify({
          data: [
            { id: 'some-pro', providerID: 'opencode', name: 'Some Pro', variants: [], cost: [{ input: 2, output: 8 }] },
            { id: 'qwen4-high', providerID: 'openrouter', name: 'Qwen4 High', variants: [], cost: [] },
          ],
        }),
        FAKE_OPENCODE_MODELS:
          'openrouter/qwen4-high,openai/gpt-5,opencode/some-pro,opencode/big-pickle,opencode-go/deepseek-v4.1-flash',
      },
    });
  });
  after(async () => {
    if (stack) await stack.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  const post = (url, json, headers) => stack.bridgeFetch(url, { method: 'POST', json, headers });
  const provider = async (id) =>
    (await (await stack.bridgeFetch('/api/chat/providers')).json()).providers.find((p) => p.id === id);

  test('every model carries its source; default only for Go and free', async () => {
    const oc = await provider('opencode');
    assert.deepEqual(
      Object.fromEntries(oc.models.map((m) => [m.id, m.source])),
      {
        'opencode-go/deepseek-v4.1-flash': 'go',
        'opencode/big-pickle': 'free',
        'openai/gpt-5': 'api',
        'opencode/some-pro': 'api',
        'openrouter/qwen4-high': 'api',
      },
    );
    assert.equal(oc.sources.go.defaultModel, 'opencode-go/deepseek-v4.1-flash');
    assert.equal(oc.sources.free.defaultModel, 'opencode/big-pickle');
    assert.equal(oc.sources.api.defaultModel, '');
    assert.equal(oc.sources.api.count, 3);
    assert.equal(oc.sources.go.hint, undefined);
  });

  test('an API model reaches the CLI unchanged, even when its ID ends like an effort', async () => {
    const { args } = await (await post('/api/chat/dry-run', { provider: 'opencode', model: 'openrouter/qwen4-high', message: 'x' })).json();
    assert.equal(args[args.indexOf('--model') + 1], 'openrouter/qwen4-high');
  });

  test('Freebuff is flagged and refused at once instead of timing out', async () => {
    assert.equal((await provider('freebuff')).terminalOnly, true);
    const started = Date.now();
    const res = await (await post('/api/chat/test', { provider: 'freebuff', live: true, lang: 'fr' })).json();
    assert.equal(res.ok, false);
    assert.equal(res.kind, 'terminal');
    assert.match(res.error, /terminal/);
    const chat = await post('/api/chat', { provider: 'freebuff', message: 'x', lang: 'fr' });
    assert.equal(chat.status, 400);
    assert.ok(Date.now() - started < 5000);
  });

  test('opens Freebuff in a terminal, connected to the report', async () => {
    const res = await (await post('/api/chat/open-terminal', { provider: 'freebuff', action: 'chat', dryRun: true })).json();
    assert.equal(res.ok, true);
    assert.equal(res.opened, false);
    assert.match(res.command, /--trust-agents/);
    assert.ok(statSync(res.script).mode & 0o100, 'the script must be executable');
    assert.ok(readFileSync(res.script, 'utf8').includes(res.command));
    const mcp = JSON.parse(readFileSync(path.join(res.cwd, '.agents', 'mcp.json'), 'utf8'));
    assert.equal(mcp.mcpServers['birt-studio'].env.BIRT_DAEMON_URL, stack.daemonUrl);
    assert.equal(mcp.mcpServers['birt-studio'].env.BIRT_READ_ONLY, undefined);
  });

  test('offers the login command, and nothing outside the fixed list', async () => {
    const login = await (await post('/api/chat/open-terminal', { provider: 'opencode', action: 'login', dryRun: true })).json();
    assert.match(login.command, /auth login$/);
    for (const body of [{ provider: 'nope', action: 'login' }, { provider: 'opencode', action: 'chat' }, { provider: 'opencode', action: 'rm' }]) {
      assert.equal((await post('/api/chat/open-terminal', { ...body, dryRun: true })).status, 400);
    }
  });

  test('AI routes refuse other websites and accept the local app', async () => {
    const body = { provider: 'opencode', action: 'login', dryRun: true };
    assert.equal((await post('/api/chat/open-terminal', body, { Origin: 'https://evil.example' })).status, 403);
    assert.equal((await post('/api/chat/open-terminal', body, { Origin: 'http://localhost.evil.example' })).status, 403);
    assert.equal((await post('/api/chat/open-terminal', body, { Origin: 'null' })).status, 403);
    assert.equal((await post('/api/chat/open-terminal', body, { Origin: 'http://localhost:4172' })).status, 200);
    assert.equal((await post('/api/chat/open-terminal', body, { Origin: 'http://127.0.0.1:4171' })).status, 200);
  });
});
