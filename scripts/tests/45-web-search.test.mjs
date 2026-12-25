// The web for one message of the chat (the globe): what the server refuses, and what it keeps out for each answer.
// No message is sent and no site is opened: Claude Code is a stand-in, and Codex is only read.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { buildCommand } from '../../server/ai-plan.mjs';
import { createGate } from '../../server/ai-gate.mjs';
import { TOOLS } from '../../server/mcp-stdio.mjs';
import { WEB_SITES, createWebChats, markReader, structureOnly, webReader } from '../../server/ai-web.mjs';
import { requestToRepeat } from '../../web/src/lib/web-search.ts';

const command = (id, more = {}) => buildCommand({
  live: true, prov: { id, label: id, models: [] }, model: 'm', effort: 'high', mode: 'report', level: 'ask', toolNames: ['birt_get_state', 'birt_search_docs', 'birt_set_property'],
  prompt: 'hello', pictures: [], cwd: '/tmp/agent', mcpEntry: { command: 'node', args: ['/x/mcp-stdio.mjs', '--session', '/tmp/agent/session.json'], env: {} }, mcpJsonPath: '/tmp/agent/mcp.json', ...more,
});

describe('Without the globe', () => {
  // Read from the code before the globe existed. A wanted change of a command: run this and take the new value
  const BEFORE = {
    claude: '7301fa6ced27e5be62c75013', codex: 'cf7fb7f76b97a57ddecc8243', antigravity: '4e589cf20d3f56382cc4c0d1', mistral: '6e1703351dbe216d002e7ace',
    copilot: '5dcfe9c6ea7e0a4a41d54d19', opencode: '5ed8bc106fcf31ef09b0a84d', kilocode: '59ce4ebb21ce9243c69782ea',
  };
  for (const [id, expected] of Object.entries(BEFORE)) {
    test(`the commands of ${id} are exactly those of before`, () => {
      const all = [];
      for (const [mode, level] of [['help', 'read'], ['report', 'read'], ['report', 'ask'], ['report', 'apply'], ...(['claude', 'codex'].includes(id) ? [['app', 'ask']] : [])]) {
        for (const live of [false, true]) for (const pictures of [[], [{ type: 'image/jpeg', data: 'QUJD', path: '/tmp/agent/annotation-1.jpg' }]]) all.push(command(id, { mode, level, live, pictures }));
      }
      // The path of Node changes with the computer, and is in no command given here
      assert.equal(createHash('sha256').update(JSON.stringify(all)).digest('hex').slice(0, 24), expected);
    });
  }
});

describe('The page guard of Claude Code', () => {
  const guard = (url, tool = 'WebFetch') => spawnSync(process.execPath, [path.join(ROOT_DIR, 'server', 'ai-web-guard.mjs'), ...WEB_SITES], { input: JSON.stringify({ tool_name: tool, tool_input: { url } }) }).status;
  test('a site of the list opens, everything else is refused', () => {
    assert.equal(guard('https://docs.axelor.com/adk/7.4/'), 0);
    for (const url of [
      'https://docs.python.org/3/', 'https://evil.github.com/', 'https://github.com.evil.example/', 'https://docs.axelor.com@evil.example/', 'https://github.com:8443/',
      'file:///etc/passwd', 'not an address', undefined,
    ]) assert.equal(guard(url), 2, String(url));
    assert.equal(guard('https://github.com/', 'Bash'), 2);
  });
});

describe('Marks and sources read from the answer', () => {
  test('a mark never shows, even cut in pieces; other brackets stay', () => {
    const text = 'Voir [[web] et a[[b]].\n[[web]]\nfin [[report]]';
    for (let size = 1; size < 12; size++) {
      let shown = '';
      const found = [];
      const reader = markReader((t) => { shown += t; }, (m) => found.push(m));
      for (let i = 0; i < text.length; i += size) reader.push(text.slice(i, i + size));
      reader.end();
      assert.equal(shown, 'Voir [[web] et a[[b]].\n\nfin ');
      assert.deepEqual(found, ['wanted', 'next']);
    }
  });

  test('Codex: its answer, its words and its pages', () => {
    let said = '';
    let seen;
    const reader = webReader('codex', null, (t) => { said += t; }, () => {}, (s) => { seen = s; });
    const lines = [
      { type: 'item.completed', item: { type: 'web_search', query: 'x', action: { type: 'search', queries: ['birt page break', 'birt saut'] } } },
      { type: 'item.completed', item: { type: 'web_search', action: { type: 'open_page', url: 'https://docs.axelor.com/x' } } },
      { type: 'item.completed', item: { type: 'agent_message', text: 'Bonjour' } },
    ].map((l) => JSON.stringify(l)).join('\n');
    reader.push(lines.slice(0, 50));
    reader.push(lines.slice(50));
    reader.end();
    assert.equal(said, 'Bonjour');
    assert.deepEqual(seen, { words: ['birt page break', 'birt saut'], pages: ['https://docs.axelor.com/x'] });
  });
});

describe('The request sent again by the globe', () => {
  const asked = { id: '1', role: 'user', content: 'q' };
  const wants = { id: '2', role: 'assistant', content: 'a', webMark: 'wanted' };
  test('only when the AI has just asked for it, and nothing else is being written', () => {
    assert.equal(requestToRepeat([asked, wants], ' ', 0), asked);
    assert.equal(requestToRepeat([asked, wants], 'else', 0), null);
    assert.equal(requestToRepeat([asked, wants], '', 1), null);
    assert.equal(requestToRepeat([asked, { ...wants, webMark: undefined }], '', 0), null);
    assert.equal(requestToRepeat([], '', 0), null);
  });
});

describe('Each change asks after the web', () => {
  const setup = (more) => {
    const events = [];
    const ran = [];
    const gate = createGate({
      tools: TOOLS, run: async (name) => { ran.push(name); return { ok: true, path: '/secret/a.rptdesign' }; },
      report: async () => ({ path: '/r/a.rptdesign', xml: '<a/>', undoLabel: '', dataSets: [], dataSources: [] }),
      element: async (id) => ({ id, type: 'Label', name: 'L', properties: [] }), selected: async () => null, workspace: async () => '/r',
      settings: () => ({ reportLevel: 'apply', externalLevel: 'read', appMode: false }),
    });
    const turn = gate.open({ mode: 'report', waitMs: 3000, emit: (type, data) => events.push([type, data]), ...more });
    const asked = async (n) => {
      for (let i = 0; i < 300; i++) {
        const list = events.filter(([t]) => t === 'approval');
        if (list.length >= n) return list[n - 1][1];
        await new Promise((r) => setTimeout(r, 5));
      }
      throw new Error('no question');
    };
    return { gate, turn, ran, events, asked, rename: (name) => gate.call(turn.key, 'birt_rename_element', { id: 9, name }) };
  };

  test('also at the level that asks nothing, and "all of them" is refused', async () => {
    const free = setup({});
    await free.rename('A');
    assert.equal(free.events.filter(([t]) => t === 'approval').length, 0);

    const { gate, rename, asked, ran } = setup({ careful: true });
    for (const n of [1, 2]) {
      const done = rename(`N${n}`);
      const q = await asked(n);
      assert.equal(q.reasons[0].kind, 'web');
      assert.equal(ran.length, n - 1);
      assert.equal(gate.answer(q.id, 'allow-all'), false);
      gate.answer(q.id, 'allow');
      await done;
    }
  });

  test('a tool out of the list is refused, and everything stops when the connection changes', async () => {
    let same = true;
    const { gate, turn, ran } = setup({ careful: true, only: ['birt_get_state'], same: async () => same });
    assert.deepEqual(gate.allowedTools(turn).map((t) => t.name), ['birt_get_state']);
    await assert.rejects(gate.call(turn.key, 'birt_preview_data', { id: 1 }), /refused while the web is on/);
    await gate.call(turn.key, 'birt_get_state', {});
    same = false;
    await assert.rejects(gate.call(turn.key, 'birt_get_state', {}), /changed since/);
    assert.deepEqual(ran, ['birt_get_state']);
  });

  test('the conversations that used the web are known again after a restart, and a damaged list makes all of them careful', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-web-'));
    try {
      const file = path.join(dir, 'web-chats.json');
      const [a, b] = [randomUUID(), randomUUID()];
      const now = { agent: 'claude', mode: 'report', lang: 'en', mark: 'm', toolNames: ['birt_get_state'], readOnly: null };
      const first = createWebChats(file);
      first.setAnswer(a, { answer: 'no' }, 'm');
      first.prepare({ chat: a, web: true, refs: [], message: 'q' }, now);
      const next = createWebChats(file);
      assert.equal(next.prepare({ chat: a, message: 'q' }, now).careful, true);
      assert.equal(next.answerOf(a, 'm'), null);
      assert.equal(next.prepare({ chat: b, message: 'q' }, now).careful, false);
      // An answer passed on from the first conversation, then without a word about it
      assert.equal(next.prepare({ chat: b, from: [a], message: 'q' }, now).careful, true);
      assert.equal(next.prepare({ chat: b, message: 'q' }, now).careful, true);
      // An old page that does not say which conversation it is
      assert.equal(next.prepare({ message: 'q' }, now).careful, true);
      writeFileSync(file, '{');
      assert.equal(createWebChats(file).prepare({ chat: randomUUID(), message: 'q' }, now).careful, true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

test('structure: no path, no connection, no value of a parameter', () => {
  const state = structureOnly('birt_get_state', { path: '/p', fileName: 'f', parameters: [{ name: 'n', defaultValue: 'SECRET' }], units: 'in' });
  assert.deepEqual(state, { units: 'in', parameters: [{ name: 'n' }] });
  for (const type of ['OdaDataSource', 'ScalarParameter']) assert.ok(!JSON.stringify(structureOnly('birt_get_element', { id: 1, type, name: 'x', properties: [{ value: 'SECRET' }] })).includes('SECRET'));
  assert.equal(structureOnly('birt_get_element', { type: 'Label', text: 'T' }).text, 'T');
});

describe('The server, with an open report', () => {
  let stack;
  let dir;
  let report;
  let plan;
  let sourceId;

  const open = (file) => stack.daemonFetch('/api/open', { method: 'POST', json: { path: file } });
  const post = async (url, json) => {
    const res = await stack.bridgeFetch(url, { method: 'POST', json });
    return { status: res.status, ...(await res.json()) };
  };
  const newChat = async (answer, rule) => {
    const chat = randomUUID();
    if (answer) assert.deepEqual((await post('/api/chat/web', { chat, answer, rule })).answer, { answer, rule: rule ?? '' });
    return chat;
  };
  const ELEMENT = { kind: 'element', text: 'ELEMENT-CANARY' };
  /** All that must be kept or left out, by its name */
  const full = (chat, more = {}) => ({
    provider: 'claude', lang: 'en', mode: 'report', chat, web: true, message: 'THE-QUESTION',
    refs: [ELEMENT, { kind: 'text', text: 'RENDERED-CANARY' }, { kind: 'element', text: '[Text selected in the rendered report: OLD-RENDERED-CANARY]' }, { kind: 'chat', text: 'ANSWER-CANARY' }, { kind: 'code', text: 'odaURL jdbc:REF-CANARY' }],
    history: [{ role: 'user', content: 'HISTORY-CANARY' }], others: [{ title: 'TAB-CANARY', mode: 'report', chat: randomUUID(), messages: [{ role: 'user', content: 'TAB-TEXT-CANARY' }] }],
    pictures: [{ type: 'image/jpeg', data: Buffer.from('PICTURE-CANARY').toString('base64') }],
    ...more,
  });
  const dry = (json) => post('/api/chat/dry-run', json);
  const CANARIES = ['ELEMENT', 'RENDERED', 'OLD-RENDERED', 'ANSWER', 'REF', 'HISTORY', 'TAB', 'TAB-TEXT', 'WISH'].map((n) => `${n}-CANARY`);
  const shown = (res) => {
    const all = JSON.stringify([res.prompt, res.args, res.files]);
    return CANARIES.filter((c) => new RegExp(`(?<![A-Z-])${c}`).test(all));
  };
  const option = (args, name) => args[args.indexOf(name) + 1];
  const toolsOf = (res) => option(res.args, '--allowedTools').split(',');

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-web-search-')));
    plan = path.join(dir, 'plan.json');
    const cli = path.join(dir, 'claude');
    writeFileSync(cli, `#!/bin/sh\nBIRT_FAKE_PLAN='${plan}' exec '${process.execPath}' '${path.join(ROOT_DIR, 'scripts', 'tests', '_fake-web-claude.mjs')}' "$@"\n`, { mode: 0o755 });
    report = path.join(dir, 'PATH-CANARY.rptdesign');
    // Never connected: nothing here runs a query
    writeFileSync(report, `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <parameters><scalar-parameter name="Customer" id="2"><property name="dataType">string</property><simple-property-list name="defaultValue"><value type="constant">PARAMETER-CANARY</value></simple-property-list></scalar-parameter></parameters>
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Base" id="3"><property name="odaDriverClass">none</property><property name="odaURL">jdbc:none:SOURCE-CANARY</property></oda-data-source></data-sources>
  <body><label id="4"><text-property name="text">Hello</text-property></label></body>
</report>`);
    writeFileSync(path.join(dir, 'other.rptdesign'), readFileSync(report));
    stack = await startTestStack({ daemonPort: 4241, bridgePort: 4240, bridgeEnv: { BIRT_CLI_CLAUDE: cli, BIRT_CLI_CODEX: '/usr/bin/false', BIRT_CLI_OPENCODE: '/usr/bin/false', BIRT_CLI_MISTRAL: '/usr/bin/false' } });
    await post('/api/settings/ai', { reportLevel: 'apply', appMode: true, instructions: 'WISH-CANARY' });
    sourceId = (await (await open(report)).json(), (await (await stack.daemonFetch('/api/report')).json()).dataSources[0].id);
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });
  beforeEach(async () => { await open(report); });

  test('no answer, a wrong answer, another agent, another mode, a page that hides something: refused, with nothing given', async () => {
    const without = await post('/api/chat', full(await newChat()));
    assert.equal(without.status, 400);
    assert.equal(without.webQuestion, true);
    assert.ok(!('prompt' in without) && !('args' in without));

    const chat = await newChat('no');
    for (const [name, more] of Object.entries({
      'another agent': { provider: 'opencode', model: 'opencode/x' }, 'another agent, Mistral': { provider: 'mistral' }, 'Developer mode': { mode: 'app' }, 'refs missing': { refs: undefined },
      'refs not a list': { refs: 'x' }, 'no conversation': { chat: undefined }, 'a false conversation': { chat: '../../x' }, 'a flag that is not true': { web: 'yes' }, 'a number': { web: 1 },
    })) {
      const res = await dry(full(chat, more));
      assert.equal(res.status, 400, name);
      assert.ok(!('prompt' in res), name);
    }
    for (const given of [{ answer: 'maybe' }, { answer: null }, { answer: 'other', rule: '  ' }, { answer: ['no'] }, { answer: 'no', chat: 'x' }]) {
      assert.notEqual((await post('/api/chat/web', { chat: randomUUID(), ...given })).status, 200, JSON.stringify(given));
    }
    // The page cannot give the answer with the message
    assert.equal((await dry(full(await newChat(), { answer: 'no', webAnswer: 'no', share: 'all' }))).status, 400);
    // Nor one conversation for another
    assert.equal((await dry(full(randomUUID()))).status, 400);
  });

  for (const [answer, rule] of [['yes'], ['unknown'], ['other', 'RULE-OF-THE-USER']]) {
    test(`"${answer}": only the question goes out`, async () => {
      const res = await dry(full(await newChat(answer, rule)));
      assert.equal(res.status, 200, res.error);
      assert.deepEqual(shown(res), []);
      const all = JSON.stringify(res);
      for (const c of ['PATH-CANARY', 'SOURCE-CANARY', 'PARAMETER-CANARY', Buffer.from('PICTURE-CANARY').toString('base64')]) assert.ok(!all.includes(c), c);
      assert.match(res.prompt, /THE-QUESTION/);
      assert.equal(res.prompt.includes('RULE-OF-THE-USER'), answer === 'other');
      assert.deepEqual(toolsOf(res).filter((t) => t.startsWith('mcp__')), ['mcp__birt-studio__birt_search_docs']);
      assert.deepEqual(toolsOf(res).filter((t) => t.startsWith('WebFetch')), WEB_SITES.map((s) => `WebFetch(domain:${s})`));
      assert.match(option(res.args, '--settings'), /ai-web-guard/);
    });
  }

  test('"structure": the layout, never the data, the connection or what was said', async () => {
    const res = await dry(full(await newChat('structure')));
    assert.deepEqual(shown(res), ['ELEMENT-CANARY']);
    for (const c of ['PATH-CANARY', 'SOURCE-CANARY', 'PARAMETER-CANARY']) assert.ok(!JSON.stringify(res).includes(c), c);
    const tools = toolsOf(res).join();
    assert.match(tools, /birt_get_element/);
    assert.doesNotMatch(tools, /birt_preview_data|birt_render_preview/);
    assert.match(option(res.args, '--settings'), /ai-web-guard/);
  });

  test('"no": everything and any site, except what was said about another connection', async () => {
    const chat = await newChat('no');
    // The first message of a conversation: what comes with it was said before the server knew it
    assert.ok(!shown(await dry(full(chat))).includes('HISTORY-CANARY'));
    const known = await newChat('no');
    await dry({ ...full(known), web: undefined, history: [] });
    const res = await dry(full(known));
    assert.ok(shown(res).includes('HISTORY-CANARY'));
    assert.ok(shown(res).includes('RENDERED-CANARY') && shown(res).includes('WISH-CANARY'));
    assert.ok(!shown(res).includes('TAB-TEXT-CANARY'), 'a tab the server knows nothing about');
    assert.ok(toolsOf(res).includes('WebFetch'));
    assert.match(toolsOf(res).join(), /birt_preview_data/);
  });

  test('Codex: same rules, with its own list of sites', async () => {
    const short = await dry(full(await newChat('yes'), { provider: 'codex' }));
    assert.equal(short.status, 200, short.error);
    assert.deepEqual(shown(short), []);
    assert.equal(option(short.args, '--web-search'), 'cached');
    assert.ok(short.args.some((a) => a.startsWith('tools.web_search.allowed_domains=') && a.includes('docs.axelor.com')));
    const off = await dry(full(await newChat('yes'), { provider: 'codex', web: false }));
    assert.equal(option(off.args, '--web-search'), 'disabled');
    assert.ok(!off.args.some((a) => a.includes('allowed_domains')));
  });

  test('the answer is lost when the connection changes, or when another report is opened', async () => {
    const chat = await newChat('no');
    assert.equal((await dry(full(chat))).status, 200);
    const changed = await stack.daemonFetch(`/api/element/${sourceId}/property`, { method: 'POST', json: { name: 'odaURL', value: 'jdbc:none:other' } });
    assert.equal(changed.status, 200, await changed.text());
    assert.equal((await post('/api/chat', full(chat))).webQuestion, true);
    assert.equal((await post('/api/chat/web', { chat })).answer, null);
    await post('/api/chat/web', { chat, answer: 'no' });
    assert.equal((await dry(full(chat))).status, 200);
    await open(path.join(dir, 'other.rptdesign'));
    assert.equal((await post('/api/chat', full(chat))).webQuestion, true);
  });

  test('another tab that used the web is not read by a conversation that did not', async () => {
    const web = await newChat('no');
    await dry(full(web));
    const tab = (chat) => ({ title: 'x', mode: 'report', chat, messages: [{ role: 'user', content: 'TAB-TEXT-CANARY' }] });
    const res = async (chat) => shown(await dry({ provider: 'claude', mode: 'report', chat: randomUUID(), message: 'q', others: [tab(chat)] })).includes('TAB-TEXT-CANARY');
    assert.equal(await res(web), false);
    assert.equal(await res(undefined), false);
    assert.equal(await res(randomUUID()), true);
  });

  test('no Developer mode in a conversation that used the web', async () => {
    const chat = await newChat('no');
    await dry(full(chat));
    const res = await dry({ provider: 'claude', mode: 'app', chat, message: 'q' });
    assert.equal(res.status, 400);
    assert.equal((await dry({ provider: 'claude', mode: 'app', chat: randomUUID(), message: 'q' })).status, 200);
    assert.equal((await dry({ provider: 'claude', mode: 'app', chat: randomUUID(), from: [chat], message: 'q' })).status, 400);
  });

  /** A whole answer of the stand-in. `decide`: the click on each question. */
  async function live(json, what, decide = 'refuse') {
    writeFileSync(plan, JSON.stringify(what));
    const res = await stack.bridgeFetch('/api/chat', { method: 'POST', json: { live: true, ...json } });
    if (res.status !== 200) return { status: res.status, ...(await res.json()) };
    const events = [];
    let rest = '';
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      const blocks = (rest + chunk).split('\n\n');
      rest = blocks.pop();
      for (const b of blocks.filter((x) => x.includes('data: '))) {
        const event = { type: b.match(/^event: (.*)$/m)?.[1], data: JSON.parse(b.match(/^data: (.*)$/m)[1]) };
        events.push(event);
        if (event.type === 'approval') await post('/api/chat/approve', { id: event.data.id, decision: decide });
      }
    }
    return { status: 200, events, of: (type) => events.filter((e) => e.type === type).map((e) => e.data), text: events.filter((e) => e.type === 'chunk').map((e) => e.data.text).join('') };
  }

  test('a whole search, then the report: words, pages, tools refused, and a change that asks', async () => {
    const chat = await newChat('yes');
    const ask = full(chat, { refs: [], history: [], others: [], pictures: [] });
    const search = await live(ask, {
      words: ['birt page break'], pages: ['https://docs.axelor.com/x', 'https://refused.example/'], text: 'Found.\n[[report]]',
      tools: [['birt_get_state', {}], ['birt_preview_data', { id: 1 }], ['birt_rename_element', { id: 4, name: 'Bad' }]],
    });
    assert.equal(search.status, 200, search.error);
    assert.deepEqual(search.of('web').at(-1), { words: ['birt page break'], pages: ['https://docs.axelor.com/x'] });
    assert.deepEqual(search.of('web-mark'), [{ mark: 'next' }]);
    assert.equal(search.text.match(/=403/g)?.length, 3, search.text);
    assert.ok(!search.text.includes('[[report]]') && !search.text.includes('CANARY'));

    // The level is "apply": without the web before, nothing would be asked
    const change = { tools: [['birt_rename_element', { id: 4, name: 'Title' }]] };
    const next = await live({ provider: 'claude', mode: 'report', chat, message: 'THE-QUESTION', afterWeb: true }, change, 'allow');
    assert.equal(next.of('approval').length, 1, next.text);
    assert.equal(next.of('approval')[0].reasons[0].kind, 'web');
    const free = await live({ provider: 'claude', mode: 'report', chat: randomUUID(), message: 'q' }, { tools: [['birt_rename_element', { id: 4, name: 'Again' }]] });
    assert.equal(free.of('approval').length, 0, free.text);
  });

  test('structure: what the tools give back is cleaned too', async () => {
    const res = await live(full(await newChat('structure')), { tools: [['birt_get_state', {}], ['birt_get_element', { id: sourceId }], ['birt_get_element', { id: 4 }], ['birt_render_preview', {}]] });
    assert.ok(!/PATH-CANARY|SOURCE-CANARY|PARAMETER-CANARY/.test(res.text), res.text.match(/.{80}CANARY/)?.[0]);
    assert.match(res.text, /birt_get_element=200/);
    assert.match(res.text, /birt_render_preview=403/);
  });

  test('without the globe, the AI can ask for it; the mark means nothing else', async () => {
    const res = await live({ provider: 'claude', mode: 'report', chat: randomUUID(), message: 'q' }, { text: 'Click the globe.\n[[web]] [[report]]' });
    assert.deepEqual(res.of('web-mark'), [{ mark: 'wanted' }]);
    assert.ok(!res.text.includes('[['));
    assert.equal(res.of('web').length, 0);
  });
});
