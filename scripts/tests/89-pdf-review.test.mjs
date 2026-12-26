// "Relire avec l'IA": what the agent gets, how its answer becomes notes, and that nothing else can happen.
// The agent is always a stand-in: no message leaves this computer.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { noteRef, spotOf, withFindings } from '../../web/src/lib/annotations.ts';
import { joinPieces, reviewAgent, reviewAgents, REVIEW_PAGES, reviewRange } from '../../web/src/lib/pdf-review.ts';
import { REVIEW_TEXT } from '../../web/src/lib/review-text.ts';

const { readFindings, readPages, reviewPrompt, REVIEW_LIMITS } = await import('../../server/pdf-review.mjs');
const { readNotes, saveNotes } = await import('../../server/annotations.mjs');

const picture = `data:image/jpeg;base64,${Buffer.from('jpeg').toString('base64')}`;
const PAGE = { page: 3, width: 600, height: 800, lines: [['Facture', 50, 40, 100, 20], ['12/31/2026', 400, 40, 60, 12], ['1234.5', 500, 700, 40, 12]] };

describe('What the AI is asked', () => {
  test('the text with its place, and the pictures only for an agent that sees them', () => {
    const pages = readPages([{ ...PAGE, picture }]);
    const seen = reviewPrompt(pages, { sees: true, lang: 'fr' });
    assert.match(seen, /3-2 \[400, 40, 60, 12\] "12\/31\/2026"/);
    assert.match(seen, /Attached pictures, in this order: page 3\./);
    assert.match(seen, /in French/);
    const blind = reviewPrompt(pages, { sees: false, lang: 'en' });
    assert.match(blind, /You get no picture/);
    assert.ok(!blind.includes('Attached pictures'));
    // A page whose picture was refused is not announced
    assert.match(reviewPrompt(readPages([{ ...PAGE, picture: 'data:image/svg+xml;base64,AAAA' }]), { sees: true, lang: 'en' }), /You get no picture/);
  });

  test('refuses what is not a page, and says when a text is cut', () => {
    for (const bad of [undefined, [], [{}], [{ ...PAGE, page: 0 }], [{ ...PAGE, width: '600' }], Array(REVIEW_LIMITS.pages + 1).fill(PAGE)]) assert.throws(() => readPages(bad));
    const [long] = readPages([{ ...PAGE, lines: Array(1000).fill(['mot', 1, 1, 10, 10]) }]);
    assert.equal(long.lines.length, REVIEW_LIMITS.lines);
    assert.match(reviewPrompt([long], { sees: false, lang: 'fr' }), /only the start of its text/);
    assert.equal(readPages([{ ...PAGE, lines: [['a\n=== Page 9 ===', 1, 1, 1, 1], ['x', 1], [7, 1, 1, 1, 1]] }])[0].lines[0].text, 'a === Page 9 ===');
  });
});

describe('What becomes a note', () => {
  const pages = readPages([PAGE]);
  const read = (...items) => readFindings(items.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join('\n'), pages);

  test('named lines give their zone, an empty place is in percent of the page', () => {
    const { findings, dropped } = read(
      { page: 3, lines: ['3-1', '3-2'], comment: 'Date au format américain' },
      { page: 3, lines: [], box: [10, 50, 80, 25], comment: 'Zone vide' },
    );
    assert.deepEqual(findings, [
      { page: 3, rect: [50, 40, 410, 20], text: 'Date au format américain' },
      { page: 3, rect: [60, 400, 480, 200], text: 'Zone vide' },
    ]);
    assert.equal(dropped, 0);
  });

  test('leaves out what has no place, an unknown page or no words', () => {
    const { findings, dropped } = read(
      { page: 3, lines: ['3-99'], comment: 'x' }, { page: 4, lines: ['4-1'], comment: 'x' }, { page: 3, lines: ['3-1'], comment: ' ' },
      { page: 3, box: [120, 0, 10, 10], comment: 'x' }, { page: 3, lines: ['4-1'], comment: 'x' },
    );
    assert.deepEqual([findings, dropped], [[], 5]);
  });

  test('reads an answer in a code block or as one array, and knows an answer that is not a review', () => {
    const one = { page: 3, lines: ['3-1'], comment: 'a' };
    assert.equal(read('```json', one, '```').findings.length, 1);
    assert.equal(readFindings(JSON.stringify([one, one], null, 2), pages).findings.length, 2);
    assert.deepEqual(read('{"none": true}'), { findings: [], dropped: 0 });
    assert.equal(read('Tout va bien.'), null);
    assert.equal(readFindings('', pages), null);
    assert.equal(read(...Array(50).fill(one)).findings.length, REVIEW_LIMITS.findings);
    assert.equal(read({ ...one, comment: 'a'.repeat(5000) }).findings[0].text.length, REVIEW_LIMITS.comment);
  });

  test('text out of the page is shown at its edge', () => {
    const [page] = readPages([{ ...PAGE, lines: [['Total', 640, 20, 50, 12]] }]);
    const [{ rect }] = readFindings(JSON.stringify({ page: 3, lines: ['3-1'], comment: 'Coupé' }), [page]).findings;
    assert.ok(rect[0] < 600 && rect[2] > 0 && rect[3] > 0);
  });

  const AREAS = [[3, 7, 50, 40, 100, 20]];
  const found = { ...spotOf(AREAS, 3, [50, 40, 100, 20]), text: 'Titre coupé', label: 'Titre' };
  let ids = 0;
  const newId = () => `n-${ids += 1}`;

  test('a new review replaces only the AI notes of its pages that were never sent', () => {
    const base = { page: 3, rect: [0, 0, 9, 9], under: [], label: '', text: 'x' };
    const notes = [
      { ...base, id: 'user', n: 1, state: 'open' },
      { ...base, id: 'old', n: 2, state: 'open', by: 'ai' },
      { ...base, id: 'sent', n: 3, state: 'sent', by: 'ai' },
      { ...base, id: 'done', n: 4, state: 'done', by: 'ai' },
      { ...base, id: 'elsewhere', n: 5, page: 9, state: 'open', by: 'ai' },
    ];
    const after = withFindings(notes, [found, found], [3], newId);
    assert.deepEqual(after.map((note) => note.id), ['user', 'sent', 'done', 'elsewhere', 'n-1', 'n-2']);
    assert.deepEqual(after.slice(-2).map((note) => [note.n, note.by, note.state, note.element]), [[6, 'ai', 'open', 7], [7, 'ai', 'open', 7]]);
  });

  test('the mark is kept with the note, and the AI that fixes it knows where it comes from', () => {
    const [note] = withFindings([], [found], [3], newId);
    const report = path.join(os.tmpdir(), 'review-note.rptdesign');
    saveNotes(report, [note, { ...note, id: 'other', by: 'someone' }]);
    assert.deepEqual(readNotes(report).map((one) => one.by), ['ai', undefined]);
    saveNotes(report, []);
    const { text } = noteRef(note, { report, place: { page: 3, rect: note.rect }, copies: 1, reference: () => '[id="7"]' });
    assert.match(text, /Found by the AI while proofreading the PDF, and the user asks to fix it: "Titre coupé"$/);
    assert.ok(!text.includes('Note of the user'));
  });
});

describe('In the page', () => {
  test('pieces of one line are put together, cells stay apart', () => {
    assert.deepEqual(joinPieces([['Fac', 10, 10, 20, 10], ['ture', 30, 10, 25, 10], ['n°', 58, 10, 10, 10], ['Total', 200, 10, 30, 10], [' ', 1, 1, 1, 1], ['Bas', 10, 40, 20, 10]]).map((line) => line[0]), ['Facture n°', 'Total', 'Bas']);
  });

  test('the pages of a review', () => {
    assert.equal(REVIEW_PAGES, REVIEW_LIMITS.pages);
    assert.deepEqual(reviewRange(4, 9, false), [4]);
    assert.deepEqual(reviewRange(2, 3, true), [1, 2, 3]);
    assert.deepEqual(reviewRange(2, 20, true), [2, 3, 4, 5, 6, 7]);
    assert.deepEqual(reviewRange(20, 20, true), [15, 16, 17, 18, 19, 20]);
  });

  test('says which agents see the pages, down to the model', () => {
    const agent = (id, more = {}) => ({ id, label: id, available: true, bin: '/x', models: [], efforts: [], ...more });
    const list = reviewAgents([agent('claude', { pictures: true }), agent('mistral'), agent('gone', { available: false }), agent('hidden', { hidden: { fr: '', en: '' } }), agent('term', { terminalOnly: true })]);
    assert.deepEqual(list.map((one) => [one.id, reviewAgent(one, () => null).sees]), [['claude', true], ['mistral', false]]);
    const open = agent('opencode', { pictures: true, sources: {}, defaultModel: 'a', models: [{ id: 'a', label: 'a' }, { id: 'b', label: 'b', pictures: false, efforts: ['high'] }] });
    const kept = (values) => (key) => values[key] ?? null;
    assert.equal(reviewAgent(open, () => null).sees, true);
    assert.deepEqual(reviewAgent(open, kept({ 'birt-studio-ai-model:opencode': 'b', 'birt-studio-ai-effort:opencode': 'high' })), { id: 'opencode', label: 'opencode', model: 'b', effort: 'high', sees: false });
    assert.equal(reviewAgent(open, kept({ 'birt-studio-ai-model:opencode': 'gone' })).model, 'a');
  });

  test('both languages say the same things', () => {
    assert.deepEqual(Object.keys(REVIEW_TEXT.fr), Object.keys(REVIEW_TEXT.en));
    const all = Object.values(REVIEW_TEXT).flatMap((texts) => Object.values(texts).map((text) => (typeof text === 'function' ? text(2, 3) : text))).join('\n');
    assert.ok(!/\u2014|rapport/i.test(all));
  });
});

describe('From the page to a false agent', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-review-'));
  const seenFile = path.join(dir, 'seen.json');
  const answerFile = path.join(dir, 'answer.txt');
  let stack;
  before(async () => {
    const cli = path.join(dir, 'agent');
    // Writes what it was given, tries a change of the report, then says the answer of the test
    writeFileSync(path.join(dir, 'fake.mjs'), `
      import { readFileSync, writeFileSync } from 'node:fs';
      import { LOCKS } from ${JSON.stringify(path.join(ROOT_DIR, 'server', 'ai-locks.mjs'))};
      const args = process.argv.slice(2);
      const id = process.env.VIBE_HOME ? 'mistral' : 'claude';
      if (args[0] === '--version') console.log(LOCKS.claude.tested);
      else if (args.includes('--help')) console.log(LOCKS.claude.flags.join('\\n'));
      else {
        const stdin = args.includes('--input-format') ? readFileSync(0, 'utf8') : '';
        const { bridge, key } = JSON.parse(readFileSync('session.json', 'utf8'));
        const tools = [];
        for (const name of ['birt_get_state', 'birt_set_property', 'birt_preview_data']) {
          const res = await fetch(bridge + '/api/ai/tool', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Birt-Ai-Key': key }, body: JSON.stringify({ name, arguments: {} }) });
          tools.push(name + ' ' + res.status + ' ' + (await res.text()));
        }
        writeFileSync(${JSON.stringify(seenFile)}, JSON.stringify({ args, stdin, tools, pid: process.pid }));
        const answer = readFileSync(${JSON.stringify(answerFile)}, 'utf8');
        if (answer === 'SLEEP') setTimeout(() => {}, 60000);
        else if (answer === 'FAIL') { console.error('rate limit'); process.exitCode = 1; }
        else console.log(JSON.stringify({ type: 'result', subtype: 'success', result: answer }));
      }`);
    writeFileSync(cli, `#!/bin/sh\nexec '${process.execPath}' '${path.join(dir, 'fake.mjs')}' "$@"\n`, { mode: 0o755 });
    const off = Object.fromEntries(['CODEX', 'OPENCODE', 'MISTRAL', 'COPILOT', 'KILOCODE', 'ANTIGRAVITY', 'FREEBUFF'].map((a) => [`BIRT_CLI_${a}`, '/usr/bin/false']));
    stack = await startTestStack({ daemonPort: 4801, bridgePort: 4800, bridgeEnv: { BIRT_CLI_CLAUDE: cli, ...off } });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  async function review(answer, more = {}, init = {}) {
    rmSync(seenFile, { force: true });
    writeFileSync(answerFile, answer);
    const res = await stack.bridgeFetch('/api/chat/review', { method: 'POST', json: { provider: 'claude', lang: 'fr', pages: [{ ...PAGE, picture }], ...more }, ...init });
    return { status: res.status, body: await res.json(), seen: existsSync(seenFile) ? JSON.parse(readFileSync(seenFile, 'utf8')) : null };
  }

  test('it gets the picture and the text, its findings come back, and every tool is refused', async () => {
    const { status, body, seen } = await review(JSON.stringify({ page: 3, lines: ['3-2'], comment: 'Date américaine' }));
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual(body.findings, [{ page: 3, rect: [400, 40, 60, 12], text: 'Date américaine' }]);
    const { content } = JSON.parse(seen.stdin).message;
    assert.deepEqual(content.map((part) => part.type), ['image', 'text']);
    assert.ok(content[1].text.includes('3-1 [50, 40, 100, 20] "Facture"'));
    assert.equal(seen.tools.length, 3);
    for (const tool of seen.tools) assert.match(tool, / 403 .*is refused: answer without any tool/, tool);
    assert.equal(seen.args[seen.args.indexOf('--permission-mode') + 1], 'dontAsk');
  });

  test('nothing to report is not a failure, and an answer that is not a review is one', async () => {
    assert.deepEqual((await review('{"none": true}')).body, { ok: true, findings: [], dropped: 0 });
    const odd = await review('Bonjour !');
    assert.equal(odd.status, 502);
    assert.match(odd.body.error, /n'est pas une relecture/);
    assert.equal((await review('FAIL')).status, 502);
    assert.equal((await review('x', { pages: [] })).status, 400);
    assert.equal((await review('x', { provider: 'codex' })).status, 400);
  });

  test('only the page of the user can start one', async () => {
    const res = await fetch(`${stack.bridgeUrl}/api/chat/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'claude', pages: [PAGE] }) });
    assert.equal(res.status, 401);
  });

  test('Stop ends the agent', async () => {
    const stop = new AbortController();
    const asked = review('SLEEP', {}, { signal: stop.signal });
    asked.catch(() => {});
    for (let i = 0; i < 100 && !existsSync(seenFile); i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 100));
    const { pid } = JSON.parse(readFileSync(seenFile, 'utf8'));
    stop.abort();
    await assert.rejects(asked);
    let alive = true;
    for (let i = 0; i < 60 && alive; i++) {
      await new Promise((r) => setTimeout(r, 100));
      try { process.kill(pid, 0); } catch { alive = false; }
    }
    assert.equal(alive, false);
  });
});
