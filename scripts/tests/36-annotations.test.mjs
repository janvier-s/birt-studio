// Notes on the PDF: what they point at, how they follow it, what the AI gets, and where they are kept
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { nextNumber, noteRef, notesByElement, placeOf, spotOf } from '../../web/src/lib/annotations.ts';
import { keepRefs } from '../../web/src/lib/chat-refs.ts';

const { pictureNote, readNotes, readPictures, saveNotes } = await import('../../server/annotations.mjs');
const { buildCommand } = await import('../../server/ai-plan.mjs');
const { HOME } = await import('../../server/studio-home.mjs');

// A table 1 with a row 2 printed on two lines, each with a cell 3 and a cell 4; a label 9 on page 2
const AREAS = [
  [1, 1, 10, 100, 200, 60],
  [1, 2, 10, 100, 200, 30], [1, 3, 10, 100, 100, 30], [1, 4, 110, 100, 100, 30],
  [1, 2, 10, 130, 200, 30], [1, 3, 10, 130, 100, 30], [1, 4, 110, 130, 100, 30],
  [2, 9, 50, 50, 80, 20],
];

describe('A note on the PDF', () => {
  test('points at the smallest element around the zone, and at the copy that was chosen', () => {
    const spot = spotOf(AREAS, 1, [15, 135, 40, 10]);
    assert.deepEqual([spot.element, spot.copy, spot.offset], [3, 1, [5, 5, 40, 10]]);
    assert.equal(spotOf(AREAS, 1, [10, 100, 100, 30]).element, 3);
    const wide = spotOf(AREAS, 1, [12, 102, 190, 26]);
    assert.deepEqual([wide.element, wide.under], [2, [3, 4]]);
  });

  test('a zone larger than the element takes it, an empty place has none', () => {
    assert.equal(spotOf(AREAS, 2, [40, 40, 120, 50]).element, 9);
    const empty = spotOf(AREAS, 2, [300, 300, 20, 20]);
    assert.equal(empty.element, undefined);
    assert.deepEqual(placeOf(empty, AREAS, 2), { page: 2, rect: [300, 300, 20, 20] });
    assert.equal(placeOf(empty, AREAS, 1), null);
  });

  test('follows its element to another page, and knows when it is gone', () => {
    const spot = spotOf(AREAS, 2, [55, 52, 10, 10]);
    assert.deepEqual(placeOf(spot, [[3, 9, 100, 200, 80, 20]], 3), { page: 3, rect: [105, 202, 10, 10] });
    assert.equal(placeOf(spot, AREAS.slice(0, 7), 3), null);
    // Fewer rows than before: the last one left
    const second = spotOf(AREAS, 1, [15, 135, 40, 10]);
    assert.deepEqual(placeOf(second, AREAS.slice(0, 4), 1).rect, [15, 105, 40, 10]);
  });

  test('tells the AI the element, its copies and the words of the user', () => {
    const note = { ...spotOf(AREAS, 1, [15, 135, 40, 10]), id: 'x', n: 4, label: 'Cellule', text: 'En "gras"', state: 'open' };
    const ref = noteRef(note, { report: '/r.rptdesign', place: { page: 1, rect: note.rect }, copies: 2, reference: (id) => `[id="${id}"]`, picture: 'data:image/jpeg;base64,AAAA' });
    assert.match(ref.text, /^\[Annotation 4 on the PDF preview, page 1/);
    assert.match(ref.text, /\[id="3"\]\nThis element is printed 2 times/);
    assert.match(ref.text, /Note of the user: "En \\"gras\\""$/);
    assert.deepEqual(ref.note, { id: 'x', n: 4, report: '/r.rptdesign' });
    // Pictures would fill the storage of the browser
    assert.ok(!keepRefs([ref]).includes('base64'));
    assert.match(noteRef(note, { report: '/r', place: null, copies: 0, reference: () => null }).text, /The element it was on is gone: "Cellule"/);
    assert.equal(nextNumber([note]), 5);
  });
});

test('the canvas shows the notes still to be done, together when they are on one element', () => {
  const note = (n, element, state = 'open') => ({ id: `n${n}`, n, page: 1, rect: [0, 0, 9, 9], under: [], label: '', text: 'x', state, ...(element && { element }) });
  const groups = notesByElement([note(1, 7), note(2), note(3, 9, 'done'), note(4, 8, 'sent'), note(5, 7)]);
  assert.deepEqual(groups.map((g) => [g.element, g.notes.map((one) => one.n)]), [[7, [1, 5]], [8, [4]]]);
});

describe('Pictures for the agents', () => {
  const picture = { label: 'Annotation 1', data: `data:image/jpeg;base64,${Buffer.from('jpeg').toString('base64')}` };
  const plan = (id, pictures) => buildCommand({ live: true, prov: { id, label: id, models: [], defaultModel: 'm' }, mode: 'report', prompt: 'PROMPT', pictures, cwd: '/tmp', mcpEntry: { command: 'node', args: [] }, mcpJsonPath: '/tmp/m.json' });

  test('only JPEG pictures of a fair size pass', () => {
    assert.equal(readPictures([picture]).length, 1);
    for (const data of ['data:image/svg+xml;base64,AAAA', 'data:image/jpeg;base64,"><', 'file:///etc/passwd', 'x'.repeat(3_000_000), 7]) assert.deepEqual(readPictures([{ label: 'a', data }]), []);
    assert.equal(readPictures(Array(20).fill(picture)).length, 6);
    assert.equal(pictureNote([]), '');
    assert.match(pictureNote(readPictures([picture])), /in this order: Annotation 1\./);
  });

  test('each agent gets them its own way, and nothing changes without them', () => {
    const [one] = readPictures([picture]);
    one.path = '/tmp/annotation-1.jpg';
    const claude = plan('claude', [one]);
    assert.ok(!claude.args.includes('PROMPT'));
    assert.deepEqual(JSON.parse(claude.stdin).message.content.map((c) => c.type), ['image', 'text']);
    assert.ok(plan('codex', [one]).args.includes('--image=/tmp/annotation-1.jpg'));
    const { args } = plan('opencode', [one]);
    assert.equal(args[args.indexOf('--file') + 1], '/tmp/annotation-1.jpg');
    assert.equal(args.at(-1), 'PROMPT');
    assert.equal(plan('claude', []).stdin, undefined);
    assert.deepEqual(plan('claude', []).args.slice(0, 2), ['-p', 'PROMPT']);
  });
});

describe('Where the notes are kept', () => {
  let stack;
  let dir;
  const note = { id: 'a-1', n: 1, page: 1, rect: [1, 2, 3, 4], element: 7, copy: 0, offset: [0, 0, 3, 4], under: [8], label: 'Titre', text: 'Plus grand', state: 'open' };
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-notes-'));
    stack = await startTestStack({ daemonPort: 4280, bridgePort: 4281 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('one file per report, for the user only, in the settings folder', () => {
    const report = path.join(dir, 'a.rptdesign');
    assert.deepEqual(saveNotes(report, [note]), [note]);
    assert.deepEqual(readNotes(report), [note]);
    assert.deepEqual(readNotes(path.join(dir, 'b.rptdesign')), []);
    const [file] = readdirSync(path.join(HOME, 'annotations'));
    assert.equal(statSync(path.join(HOME, 'annotations', file)).mode & 0o777, 0o600);
    assert.deepEqual(readdirSync(dir), []);
    for (const bad of [{ ...note, id: '../x' }, { ...note, rect: [1] }, { ...note, state: 'x' }, null]) assert.throws(() => saveNotes(report, [bad]));
    saveNotes(report, []);
    assert.deepEqual(readdirSync(path.join(HOME, 'annotations')), []);
  });

  test('two tabs editing the same note list cannot silently replace each other', async () => {
    const url = `/api/annotations?report=${encodeURIComponent(path.join(dir, 'shared.rptdesign'))}`;
    const read = async () => (await stack.bridgeFetch(url)).json();
    const put = (base, notes) => stack.bridgeFetch(url, { method: 'PUT', json: { revision: base.revision, notes } });
    const [a, b] = await Promise.all([read(), read()]);
    const second = { ...note, id: 'b-2', n: 2 };
    assert.equal((await put(a, [note])).status, 200);
    const stale = await put(b, [second]);
    assert.deepEqual((await read()).notes, [note]);
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).code, 'NOTES_CHANGED');
    const fresh = await read();
    assert.equal((await put(fresh, [...fresh.notes, second])).status, 200);
    assert.deepEqual((await read()).notes, [note, second]);
  });

  test('the page reads and writes them through the bridge', async () => {
    const url = `/api/annotations?report=${encodeURIComponent(path.join(dir, 'c.rptdesign'))}`;
    const put = await stack.bridgeFetch(url, { method: 'PUT', json: { notes: [note] } });
    assert.equal(put.status, 200);
    assert.deepEqual((await (await stack.bridgeFetch(url)).json()).notes, [note]);
    assert.equal((await stack.bridgeFetch('/api/annotations?report=relative')).status, 400);
    assert.equal((await fetch(`${stack.bridgeUrl}${url}`)).status, 401);
  });
});
