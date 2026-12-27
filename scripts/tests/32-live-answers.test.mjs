import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
// First: it gives the tests a settings folder of their own
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { answerReader } from '../../server/ai-live.mjs';
import { buildCommand, buildPrompt, promptParts } from '../../server/ai-plan.mjs';
import { elementLabel } from '../../web/src/lib/element-name.ts';
import { addTab, allIds, arrangement, focus, nextId, NO_LAYOUT, numbers, place, remove, resize, restore, split } from '../../web/src/lib/terminal-layout.ts';
import { keysText } from '../../web/src/lib/keys.ts';
import { shownPart } from '../../web/src/lib/markdown.ts';
import { closeTab, numbered } from '../../web/src/lib/chat-tabs.ts';
import { dangers } from '../../web/src/lib/trust.ts';

const FAKE = path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs');

describe('Answers while they are written', () => {
  const read = (agent, ...chunks) => {
    const got = { said: [], failed: [] };
    const reader = answerReader(agent, (x) => got.said.push(x), (x) => got.failed.push(x));
    chunks.forEach(reader.push);
    reader.end();
    return got;
  };
  const line = (x) => `${JSON.stringify(x)}\n`;
  const word = (text, parent = null) => line({ type: 'stream_event', parent_tool_use_id: parent, event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
  const block = (type) => line({ type: 'stream_event', event: { type: 'content_block_start', content_block: { type } } });

  test('Claude Code: each word once, a blank line between two texts, nothing of its helpers', () => {
    const all = block('text') + word('Un ') + word('été') + block('tool_use') + word('helper', 'tool1') + block('text') + word('Fin') + line({ type: 'result', result: 'Fin', is_error: false });
    assert.deepEqual(read('claude', all).said, ['Un ', 'été', '\n\n', 'Fin']);
    // Cut anywhere, the text is the same
    for (const at of [1, 50, 151, all.length - 1]) assert.equal(read('claude', all.slice(0, at), all.slice(at)).said.join(''), 'Un été\n\nFin');
  });

  test('Claude Code: the result alone is shown, an error is not an answer, other lines stay', () => {
    assert.deepEqual(read('claude', line({ type: 'result', result: 'Tout' })), { said: ['Tout'], failed: [] });
    assert.deepEqual(read('claude', line({ type: 'result', is_error: true, result: 'usage limit reached' })), { said: [], failed: ['usage limit reached'] });
    assert.deepEqual(read('claude', 'OK').said, ['OK\n']);
    assert.deepEqual(read('copilot', '{"a":', '1}').said, ['{"a":', '1}']);
  });

  test('only the chat asks Claude Code for its words one by one', () => {
    const args = (live) => buildCommand({ live, prov: { id: 'claude' }, mode: 'help', prompt: 'x', cwd: '/', mcpJsonPath: '/m' }).args.join(' ');
    assert.match(args(true), /--output-format stream-json --include-partial-messages --verbose/);
    assert.match(args(false), /--output-format text/);
  });

  describe('with a server', () => {
    let stack;
    before(async () => {
      stack = await startTestStack({ daemonPort: 4268, bridgePort: 4269, bridgeEnv: { BIRT_CLI_OPENCODE: FAKE, FAKE_OPENCODE_MODELS: 'opencode-go/deepseek-v4.1-flash', FAKE_LIVE_API_KEY: '1' } });
    });
    after(() => stack?.stop());

    test('OpenCode: the words come one after the other', async () => {
      const res = await stack.bridgeFetch('/api/chat', { method: 'POST', json: { provider: 'opencode', model: 'opencode-go/deepseek-v4.1-flash', message: 'Bonjour', lang: 'fr', mode: 'help' } });
      assert.equal(res.status, 200);
      const times = [];
      let all = '';
      for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
        all += chunk;
        if (chunk.includes('event: chunk')) times.push(Date.now());
      }
      const said = [...all.matchAll(/event: chunk\ndata: (.*)/g)].map((m) => JSON.parse(m[1]).text).join('');
      assert.equal(said, 'Un été\n\nFin');
      assert.ok(times.length >= 3 && times.at(-1) - times[0] > 400, `${times.length} parts`);
      assert.match(all, /event: done\ndata: \{"code":0,"ms":\d+\}/);
    });

    test('the settings show what the AI receives, in each mode', async () => {
      const get = async (mode) => (await (await stack.bridgeFetch(`/api/settings/context?mode=${mode}&lang=fr`)).json());
      const report = await get('report');
      assert.match(report.parts.find((p) => p.id === 'rules').text, /Reply in French/);
      assert.ok(report.tools.length > 10 && report.toolsSize > 1000);
      const help = await get('help');
      assert.match(help.parts.find((p) => p.id === 'guides').text, /USER GUIDE/);
      assert.deepEqual(help.tools.map((x) => x.name).sort(), ['birt_check_report', 'birt_get_element', 'birt_get_state', 'birt_search_docs']);
      assert.deepEqual((await get('app')).tools, []);
      assert.doesNotMatch(JSON.stringify(report), /[0-9a-f]{48}/, 'no key');
    });
  });

  test('the prompt is its parts, in order', () => {
    const request = { mode: 'report', lang: 'fr', message: 'Bonjour', root: ROOT_DIR, context: 'CTX', wishes: 'W', history: [{ role: 'user', content: 'Avant' }] };
    assert.deepEqual(promptParts(request).map((p) => p.id), ['rules', 'guides', 'wishes', 'report', 'others', 'history', 'files', 'request']);
    const others = [{ title: 'Totaux', mode: 'help', messages: [{ role: 'user', content: 'Un total ?' }, { role: 'assistant', content: 'Oui' }] }];
    assert.match(buildPrompt({ ...request, others }), /CTX\n\nOther open tabs, for information:\n--- "Totaux" \(Comprendre\) ---\nUser: Un total \?\nAssistant: Oui\n\nRecent/);
    assert.match(buildPrompt(request), /W\n\nCTX\n\nRecent conversation:\nUser: Avant\n\n\nUser request: Bonjour$/);
  });
});

describe('Tabs of the AI panel', () => {
  test('a closed tab leaves its place to the next one, and one tab always stays', () => {
    globalThis.sessionStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
    const tabs = [{ id: 'a', mode: 'report' }, { id: 'b', mode: 'help' }, { id: 'c', mode: 'report' }];
    assert.equal(closeTab({ tabs, active: 'b' }, 'b').active, 'c');
    assert.equal(closeTab({ tabs, active: 'c' }, 'c').active, 'b');
    assert.equal(closeTab({ tabs, active: 'a' }, 'b').active, 'a');
    const last = closeTab({ tabs: [tabs[1]], active: 'b' }, 'b');
    assert.equal(last.tabs.length, 1);
    assert.notEqual(last.active, 'b');
  });
});

test('two tabs with the same name are numbered', () => {
  assert.deepEqual(numbered(['Chat', 'Aide', 'Chat', 'Chat']), ['Chat', 'Aide', 'Chat 2', 'Chat 3']);
});

test('a text that arrives bit by bit never shows half a word or an open bold', () => {
  const text = '**Voici un titre.**\n\n- **Noms** : clairs';
  for (let n = 0; n < text.length; n++) {
    const part = shownPart(text, n);
    assert.equal(part.split('**').length % 2, 1, part);
    assert.ok(!part.endsWith('****'), part);
  }
  assert.equal(shownPart(text, 12), '**Voici un**');
  assert.equal(shownPart(text, 999), text);
});

test('shortcuts follow the computer', () => {
  assert.equal(keysText('Cmd+K Cmd+Shift+J', true), '⌘K ⌘⇧J');
  assert.equal(keysText('Cmd+K Cmd+Shift+J', false), 'Ctrl+K Ctrl+Shift+J');
});

describe('Dangers of a report', () => {
  test('each one is said once, the worst first', () => {
    const uses = [
      { kind: 'java', name: 'java.io.FileWriter', element: '' },
      { kind: 'java', name: 'java.net.URL', element: '' },
      { kind: 'java', name: 'java.io.File', element: '' },
      { kind: 'java', name: 'java.lang.Runtime', element: '' },
      { kind: 'class', name: 'evil.Handler', element: '' },
    ];
    assert.deepEqual(dangers(uses), [['programs', ['java.lang.Runtime']], ['files', ['java.io.FileWriter', 'java.io.File']], ['network', ['java.net.URL']], ['classes', ['evil.Handler']]]);
  });
});

describe('Places of the terminals', () => {
  const three = split(split(addTab(NO_LAYOUT, 'a'), 'row', 'b'), 'column', 'c');

  test('a split takes half of the terminal in use', () => {
    assert.deepEqual(place(three.tabs[0].tree).boxes, { a: { x: 0, y: 0, w: 0.5, h: 1 }, b: { x: 0.5, y: 0, w: 0.5, h: 0.5 }, c: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } });
    assert.equal(three.tabs[0].focus, 'c');
    const wide = resize(three, '', 0.8);
    assert.equal(place(wide.tabs[0].tree).boxes.a.w, 0.8);
    assert.equal(place(resize(three, 'b', 5).tabs[0].tree).boxes.b.h, 0.9);
  });

  test('a name keeps its number when another terminal closes', () => {
    let layout = NO_LAYOUT;
    for (let i = 0; i < 3; i++) layout = addTab(layout, nextId(layout));
    const [one, two, three3] = allIds(layout);
    const left = remove(layout, two);
    assert.deepEqual([...numbers(left)], [[one, 1], [three3, 3]]);
    assert.match(nextId(left), /^t2-/);
    assert.deepEqual([...numbers(three).values()], [1, 2, 3]);
  });

  test('the list says how the terminals are placed', () => {
    assert.equal(arrangement('a'), 'one');
    assert.equal(arrangement(split(split(addTab(NO_LAYOUT, 'a'), 'column', 'b'), 'column', 'c').tabs[0].tree), 'stacked');
    assert.equal(arrangement(three.tabs[0].tree), 'mixed');
  });

  test('closing gives the room back, then the tab goes', () => {
    const two = addTab(three, 'd');
    assert.equal(two.active, 1);
    const back = remove(two, 'd');
    assert.equal(back.active, 0);
    const less = remove(back, 'c');
    assert.equal(less.tabs[0].focus, 'b');
    assert.deepEqual(place(less.tabs[0].tree).boxes.b, { x: 0.5, y: 0, w: 0.5, h: 1 });
    assert.deepEqual(remove(remove(less, 'a'), 'b'), NO_LAYOUT);
    assert.equal(remove(focus(two, 'a'), 'd').active, 0);
  });

  test('after a reload, only what still runs, and nothing is lost', () => {
    const raw = JSON.stringify(addTab(three, 'd'));
    assert.deepEqual(restore(raw, ['a', 'b', 'c', 'd']), JSON.parse(raw));
    assert.deepEqual(allIds(restore(raw, ['b', 'new'])), ['b', 'new']);
    assert.deepEqual(restore(raw, []), NO_LAYOUT);
    for (const bad of [null, '{', '[]', '{"tabs":[{"tree":{"dir":"x"},"focus":"a"}],"active":0}', '{"tabs":[{"tree":"a","focus":"a"},{"tree":"a","focus":"a"}],"active":0}']) {
      assert.deepEqual(allIds(restore(bad, ['a'])), ['a'], String(bad));
    }
  });
});

test('a cell without a name shows its first content, a renamed one its name', () => {
  const t = { canvasTypes: { Cell: 'Cellule', Label: 'Étiquette' } };
  const cell = { id: 16, type: 'Cell', slots: [{ children: [{ id: 17, type: 'Label', text: 'Classic Models, Inc.' }] }] };
  assert.equal(elementLabel(t, cell), 'Cellule · Classic Models, Inc.');
  const picture = { ...cell, slots: [{ children: [{ id: 15, type: 'Image', imageName: 'C:\\My Documents\\logo.jpg' }] }] };
  assert.equal(elementLabel(t, picture), 'Cellule · logo.jpg');
  assert.equal(elementLabel(t, { ...cell, displayLabel: 'Société' }), 'Cellule · Société');
  assert.equal(elementLabel(t, { id: 16, type: 'Cell', slots: [] }), 'Cellule #16');
});
