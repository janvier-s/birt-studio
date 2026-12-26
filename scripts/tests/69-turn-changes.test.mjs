// What an answer of the AI changed, and taking it back: only that answer, and never what came after it.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { blobOf, createTurnChanges, describeChanges } from '../../server/turn-changes.mjs';
import { blobOf as pageBlobOf } from '../../web/src/lib/versions.ts';
import { foldedTurn } from '../../web/src/lib/turn-work.ts';
import { CLASSIC_MODELS_REPORT, ROOT_DIR, findNode, startTestStack } from './_harness.mjs';

const report = (body) => `<?xml version="1.0" encoding="UTF-8"?>\n<report xmlns="x" version="3.2.23" id="1">\n<body>\n${body}\n</body>\n</report>`;
const label = (id, props, text = 'Total') => `<label id="${id}">\n${props}\n<text-property name="text">${text}</text-property>\n</label>`;
const size = (value) => `<property name="fontSize">${value}</property>`;

describe('The changes in words', () => {
  test('a property says what it was and what it is', () => {
    const { items } = describeChanges(report(label(5, size('10pt'))), report(label(5, `${size('9pt')}<property name="color">red</property>`)));
    assert.deepEqual(items, [{ what: 'changed', id: 5, type: 'Label', name: 'Total', properties: [{ name: 'fontSize', from: '10pt', to: '9pt' }, { name: 'color', from: undefined, to: 'red' }] }]);
  });
  test('text is unescaped, and a long one is only said to have changed', () => {
    const [{ properties }] = describeChanges(report(label(5, '', 'A &amp; B')), report(label(5, '', 'A &lt; B'))).items;
    assert.deepEqual(properties, [{ name: 'text', from: 'A & B', to: 'A < B' }]);
    const script = (code) => report(`<label id="5"><method name="onCreate"><![CDATA[${code}]]></method></label>`);
    assert.deepEqual(describeChanges(script('a\nb'), script('a\nc')).items[0].properties, [{ name: 'onCreate', script: true, long: true }]);
  });
  test('one detail inside a list is named, several are not', () => {
    const rule = (color, weight) => report(`<label id="5"><list-property name="highlightRules"><structure><property name="color">${color}</property><property name="fontWeight">${weight}</property></structure></list-property></label>`);
    assert.deepEqual(describeChanges(rule('red', 'bold'), rule('blue', 'bold')).items[0].properties, [{ name: 'highlightRules', part: 'color', from: 'red', to: 'blue' }]);
    assert.deepEqual(describeChanges(rule('red', 'bold'), rule('blue', 'normal')).items[0].properties, [{ name: 'highlightRules', long: true }]);
  });
  test('a row says in which part of its table it is', () => {
    const table = (height) => report(`<table id="5"><header><row id="6"><property name="height">${height}</property><cell id="7"/></row></header></table>`);
    const [row] = describeChanges(table('1in'), table('2in')).items;
    assert.deepEqual([row.type, row.slot], ['Row', 'header']);
  });
  test('a password never comes out', () => {
    const source = (tag, name, value) => report(`<oda-data-source id="7" name="db"><${tag} name="${name}">${value}</${tag}></oda-data-source>`);
    for (const [tag, name] of [['encrypted-property', 'odaPassword'], ['property', 'odaPassword'], ['encrypted-property', 'other']]) {
      const said = describeChanges(source(tag, name, 'old-one'), source(tag, name, 'new-one'));
      assert.deepEqual(said.items[0].properties, [{ name, hidden: true }]);
      assert.doesNotMatch(JSON.stringify(said), /old-one|new-one/);
    }
  });
  test('what comes, goes and moves', () => {
    const [a, b, c] = [5, 6, 7].map((id) => label(id, '', `L${id}`));
    assert.deepEqual(describeChanges(report(a), report(`${a}${b}`)).items.map((i) => [i.what, i.id]), [['added', 6]]);
    assert.deepEqual(describeChanges(report(`${a}${b}`), report(a)).items.map((i) => [i.what, i.id, i.name]), [['removed', 6, 'L6']]);
    assert.deepEqual(describeChanges(report(`${a}${b}${c}`), report(`${c}${a}${b}`)).items.map((i) => [i.what, i.id]), [['moved', 7]]);
  });
  test('a difference outside the elements is admitted, not invented', () => {
    const plain = report(label(5, ''));
    assert.deepEqual(describeChanges(plain, plain.replace('<body>', '<!-- x --><body>')), { items: [], more: 0, other: true });
  });
  test('the page and the server give a text the same name', async () => {
    assert.equal(blobOf('Été €'), await pageBlobOf('Été €'));
  });
});

describe('Taking an answer back', () => {
  const setup = (xml) => {
    const now = { path: '/a.rptdesign', xml };
    const applied = [];
    const changes = createTurnChanges({ alone: (work) => work(), report: async () => now, apply: (at, text) => { applied.push(text); now.xml = text; return now; } });
    return { now, applied, changes };
  };
  const run = (from, to) => ({ path: '/a.rptdesign', before: from, after: to });

  test('refused after any later change, and nothing is written', async () => {
    const { now, applied, changes } = setup('B');
    changes.add('t', [run('A', 'B')]);
    now.xml = 'B and the work of the user';
    await assert.rejects(changes.revert('t'), { code: 'CHANGED_SINCE' });
    assert.deepEqual(applied, []);
  });
  test('refused when the user worked during the answer, on another report, and when it is forgotten', async () => {
    const { now, applied, changes } = setup('D');
    assert.equal(changes.add('mixed', [run('A', 'B'), run('C', 'D')]).mixed, true);
    await assert.rejects(changes.revert('mixed'), { code: 'MIXED' });
    changes.add('t', [run('A', 'D')]);
    now.path = '/b.rptdesign';
    await assert.rejects(changes.revert('t'), { code: 'OTHER_REPORT' });
    await assert.rejects(changes.revert('unknown'), { code: 'GONE' });
    assert.deepEqual(applied, []);
  });
  test('the last answer first, then the one before', async () => {
    const { now, changes } = setup('C');
    changes.add('one', [run('A', 'B')]);
    changes.add('two', [run('B', 'C')]);
    await assert.rejects(changes.revert('one'), { code: 'CHANGED_SINCE' });
    await changes.revert('two');
    await changes.revert('one');
    assert.equal(now.xml, 'A');
  });
  test('an answer that undid its own work has no card', () => {
    assert.equal(setup('A').changes.add('t', [run('A', 'A')]), null);
    assert.equal(setup('A').changes.add('t', []), null);
  });
});

describe('The steps of an answer', () => {
  const step = (at) => ({ id: String(at), tool: 'birt_get_state', at, state: 'done' });
  test('what is written after the last step is the answer', () => {
    assert.deepEqual(foldedTurn('Let me look.\n\nDone.', [step(12)]), { work: [{ text: 'Let me look.' }, { step: step(12) }], answer: 'Done.' });
  });
  test('without a last word, the last text stays in sight', () => {
    assert.deepEqual(foldedTurn('It is done.', [step(0), step(11)]), { work: [{ step: step(0) }, { step: step(11) }], answer: 'It is done.' });
  });
  test('no step: all of it is the answer', () => {
    assert.deepEqual(foldedTurn('Hello', []), { work: [], answer: 'Hello' });
  });
});

describe('Through the real bridge and daemon', () => {
  const FAKE = path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs');
  const MODEL = 'opencode-go/test';
  let stack;
  let dir;
  let target;
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-turns-'));
    const file = path.join(dir, 'copy.rptdesign');
    copyFileSync(CLASSIC_MODELS_REPORT, file);
    stack = await startTestStack({ daemonPort: 4431, bridgePort: 4430, bridgeEnv: { BIRT_CLI_OPENCODE: FAKE, FAKE_OPENCODE_MODELS: MODEL } });
    const { body } = await (await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } })).json();
    target = findNode(body, (n) => n.type === 'Label');
    await stack.bridgeFetch('/api/chat/providers');
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  const xmlNow = async () => (await (await stack.bridgeFetch('/api/report')).json()).xml;
  const setSize = (value) => ['birt_set_property', { id: target.id, name: 'fontSize', value }];
  const byUser = (name) => stack.bridgeFetch(`/api/element/${target.id}/rename`, { method: 'POST', json: { name } });
  const revert = async (turnId) => {
    const res = await stack.bridgeFetch('/api/chat/report-changes', { method: 'POST', json: { turnId } });
    return { status: res.status, ...(await res.json()) };
  };
  async function chat(turnId, calls, level = 'apply', onAsk = () => {}) {
    await stack.bridgeFetch('/api/settings/ai', { method: 'POST', json: { reportLevel: level } });
    const res = await stack.bridgeFetch('/api/chat', { method: 'POST', json: { provider: 'opencode', model: MODEL, mode: 'report', message: `CALLS=${JSON.stringify(calls)}`, turnId } });
    const events = [];
    let buf = '';
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      buf += chunk;
      const parts = buf.split('\n\n');
      buf = parts.pop();
      for (const part of parts) {
        const [type, data] = [/^event: (.*)$/m.exec(part)[1], JSON.parse(/^data: (.*)$/m.exec(part)[1])];
        events.push([type, data]);
        if (type !== 'approval') continue;
        await onAsk(events.filter(([t]) => t === 'approval').length);
        await stack.bridgeFetch('/api/chat/approve', { method: 'POST', json: { id: data.id, decision: 'allow' } });
      }
    }
    return { events, card: events.find(([t]) => t === 'report-changes')?.[1], of: (type) => events.filter(([t]) => t === type).map(([, d]) => d) };
  }

  test('steps, duration, card, and two answers taken back one after the other', async () => {
    const start = await xmlNow();
    const one = await chat('one', [['birt_get_state', {}], setSize('17pt')]);
    assert.equal(one.of('started').length, 1);
    assert.deepEqual(one.of('step').map((s) => [s.tool, s.target]), [['birt_get_state', undefined], ['birt_set_property', target.id]]);
    assert.deepEqual(one.of('step-done').map((s) => s.state), ['done', 'done']);
    assert.ok(one.of('done')[0].ms > 0);
    assert.equal(one.card.items.length, 1);
    assert.deepEqual([one.card.items[0].id, one.card.items[0].properties[0].name, one.card.items[0].properties[0].to], [target.id, 'fontSize', '17pt']);
    assert.equal(one.card.after, blobOf(await xmlNow()));
    const two = await chat('two', [setSize('18pt')]);
    assert.deepEqual(two.card.items[0].properties, [{ name: 'fontSize', from: '17pt', to: '18pt' }]);
    // The first one would take the second away
    assert.equal((await revert('one')).code, 'CHANGED_SINCE');
    assert.equal((await revert('two')).status, 200);
    assert.equal(blobOf(await xmlNow()), two.card.before);
    assert.equal((await revert('one')).status, 200);
    assert.equal(await xmlNow(), start);
    // The way back can itself be undone
    await stack.bridgeFetch('/api/undo', { method: 'POST', json: {} });
    assert.equal(blobOf(await xmlNow()), one.card.after);
  });

  test('an edit of the user after the answer is never lost', async () => {
    const { card } = await chat('three', [setSize('21pt')]);
    assert.ok(card);
    await byUser('mine');
    const xml = await xmlNow();
    const refused = await revert('three');
    assert.deepEqual([refused.status, refused.code], [409, 'CHANGED_SINCE']);
    assert.equal(await xmlNow(), xml);
    assert.match(xml, /mine/);
  });

  test('nor one made between two changes of the AI', async () => {
    const { card } = await chat('four', [setSize('22pt'), setSize('23pt')], 'ask', async (n) => { if (n === 2) await byUser('between'); });
    assert.equal(card.mixed, true);
    // Its own changes only: the new name is not one of them
    assert.doesNotMatch(JSON.stringify(card.items.map((i) => i.properties)), /between/);
    assert.equal((await revert('four')).code, 'MIXED');
    assert.match(await xmlNow(), /between/);
  });

  test('an answer that only reads has no card', async () => {
    assert.equal((await chat('five', [['birt_get_state', {}]])).card, undefined);
  });
});
