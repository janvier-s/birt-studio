// PowerPoint and accessible PDF files, the queue of the AI chat, the PDF outline and comparison, the Developer changes
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { after, before, describe, test } from 'node:test';
import { describeChanges, isGenerated } from '../../server/app-changes.mjs';
import { cancel, clearQueue, dequeue, enqueue, move, pause, putBack, queueOf, readQueues, resume, reword, take, writeQueues } from '../../web/src/lib/chat-queue.ts';
import { diffPixels } from '../../web/src/lib/pdf-diff.ts';
import { countEntries, outlineEntries, placeOfDest } from '../../web/src/lib/pdf-outline.ts';
import { isDetached } from '../../web/src/lib/preview-channel.ts';
import { PREVIEW_EXTRAS_TEXT } from '../../web/src/lib/preview-extras-text.ts';
import { ROOT_DIR, startTestStack } from './_harness.mjs';

const cells = (row, name) => `<row id="${row}"><cell id="${row + 1}"><data id="${row + 2}"><property name="resultSetColumn">${name}</property></data></cell></row>`;
const report = (extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">${extra}
  <data-sources>
    <oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Base" id="4">
      <property name="odaDriverClass">org.apache.derby.iapi.jdbc.AutoloadedDriver</property>
      <property name="odaURL">jdbc:derby:memory:polish;create=true</property>
    </oda-data-source>
  </data-sources>
  <data-sets>
    <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Clients" id="5">
      <property name="dataSource">Base</property>
      <xml-property name="queryText"><![CDATA[SELECT v.CLIENT FROM (VALUES ('Alpha'),('Beta')) AS v(CLIENT)]]></xml-property>
    </oda-data-set>
  </data-sets>
  <page-setup><simple-master-page name="Simple" id="2"><property name="type">a4</property></simple-master-page></page-setup>
  <body>
    <label id="50"><text-property name="text">Annexe</text-property><structure name="toc"><expression name="expressionValue" type="javascript">"Annexe"</expression></structure></label>
    <table id="10"><property name="dataSet">Clients</property>
      <list-property name="boundDataColumns"><structure><property name="name">CLIENT</property><expression name="expression" type="javascript">dataSetRow["CLIENT"]</expression><property name="dataType">string</property></structure></list-property>
      <column id="11"/><detail>${cells(30, 'CLIENT')}</detail>
    </table>
  </body>
</report>`;

/** The files of a ZIP, read from its central directory */
function unzip(zip) {
  const files = new Map();
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  assert.ok(end >= 0, 'a ZIP file');
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const [method, size, name, extra, comment, local] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + size);
    files.set(zip.toString('utf8', at + 46, at + 46 + name), () => (method ? inflateRawSync(data) : data).toString('utf8'));
    at += 46 + name + extra + comment;
  }
  return files;
}

describe('PowerPoint and accessible PDF', () => {
  let stack;
  let dir;
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-polish-'));
    stack = await startTestStack({ daemonPort: 4639, bridgePort: 4638 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  const post = (route, json) => stack.daemonFetch(route, { method: 'POST', json, signal: AbortSignal.timeout(40000) });
  async function open(name, xml = report()) {
    const file = path.join(dir, name);
    writeFileSync(file, xml);
    const res = await post('/api/open', { path: file });
    assert.equal(res.status, 200, await res.text());
  }
  async function render(options) {
    const res = await post('/api/render', options);
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.equal(res.status, 200, bytes.toString('utf8', 0, 500));
    assert.equal(decodeURIComponent(res.headers.get('x-render-errors') || ''), '');
    assert.equal(res.headers.get('x-render-problems'), null);
    return { bytes, type: res.headers.get('content-type') };
  }

  test('a PowerPoint file has its presentation and the data of the report', async () => {
    await open('Pptx.rptdesign');
    const { bytes, type } = await render({ format: 'PPTX' });
    assert.equal(type, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    const files = unzip(bytes);
    assert.match(files.get('ppt/presentation.xml')(), /<p:presentation/);
    const slides = [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map((name) => files.get(name)()).join('');
    for (const word of ['Annexe', 'Alpha', 'Beta']) assert.ok(slides.includes(word), word);
  });

  test('an accessible PDF is tagged, with a title and the language of the render', async () => {
    await open('Facture client.rptdesign');
    const { bytes, type } = await render({ format: 'PDF', pdfUa: true, locale: 'fr' });
    const pdf = bytes.toString('latin1');
    assert.equal(type, 'application/pdf');
    assert.ok(pdf.startsWith('%PDF-'));
    assert.match(pdf, /pdfuaid:part>1</);
    assert.match(pdf, /\/StructTreeRoot/);
    assert.match(pdf, /\/Lang\s*\(fr\)/);
    assert.match(pdf, /Facture client/);
  });

  test('without a chosen language, an accessible PDF says the one of the app, unless the report has its own', async () => {
    const lang = async () => (await render({ format: 'PDF', pdfUa: true, appLocale: 'fr-FR' })).bytes.toString('latin1').match(/\/Lang\s*\(([^)]*)\)/)[1].toLowerCase();
    await open('Automatique.rptdesign');
    assert.equal(await lang(), 'fr-fr');
    await open('Titre.rptdesign', report('<property name="locale">de</property>'));
    assert.equal(await lang(), 'de');
  });

  test('the title and the language of the report are kept', async () => {
    await open('Titre.rptdesign', report('<text-property name="title">Bilan annuel</text-property><property name="locale">de</property>'));
    const pdf = (await render({ format: 'PDF', pdfUa: true })).bytes.toString('latin1');
    assert.match(pdf, /Bilan annuel/);
    assert.match(pdf, /\/Lang\s*\(de\)/);
  });

  test('the open report and the usual PDF stay as they were', async () => {
    await open('Normal.rptdesign');
    await render({ format: 'PDF', pdfUa: true });
    const { bytes } = await render({ format: 'PDF' });
    const pdf = bytes.toString('latin1');
    assert.ok(!pdf.includes('pdfuaid'));
    assert.match(pdf, /\/Outlines/, 'the table of contents of the report is in the PDF');
  });
});

describe('Queue of the AI chat', () => {
  const message = (id, more = {}) => ({ id, text: `text ${id}`, refs: [], files: [], ...more });
  const ids = (all, tab = 'a') => queueOf(all, tab).items.map((m) => m.id);
  const two = enqueue(enqueue({}, 'a', message('1')), 'a', message('2'));

  test('messages leave in the order they came', () => {
    const first = dequeue(two, 'a');
    assert.equal(first.next.id, '1');
    const second = dequeue(first.all, 'a');
    assert.equal(second.next.id, '2');
    assert.equal(dequeue(second.all, 'a').next, null);
    assert.deepEqual(second.all, {});
    assert.deepEqual(ids(two), ['1', '2'], 'the first list did not change');
  });

  test('cancel, edit and move', () => {
    assert.deepEqual(ids(cancel(two, 'a', '1')), ['2']);
    assert.equal(cancel(two, 'a', 'unknown'), two);
    const file = { key: 'f', name: 'a.txt' };
    const { taken, all } = take(enqueue(two, 'a', message('3', { refs: [{ label: 'r', text: 'r' }], files: [file], web: true })), 'a', '3');
    assert.deepEqual([taken.text, taken.refs.length, taken.files[0], taken.web], ['text 3', 1, file, true]);
    assert.deepEqual(ids(all), ['1', '2']);
    assert.deepEqual(ids(move(two, 'a', '2', -1)), ['2', '1']);
    assert.equal(move(two, 'a', '1', -1), two);
    assert.equal(move(two, 'a', '2', 1), two);
  });

  test('a message is rewritten in its place, with what goes with it', () => {
    const file = { key: 'f', name: 'a.txt' };
    const three = pause(enqueue(enqueue({}, 'a', message('1', { files: [file], web: true })), 'a', message('2')), 'a');
    const next = reword(three, 'a', '1', '  other words ');
    assert.deepEqual(ids(next), ['1', '2']);
    assert.deepEqual(queueOf(next, 'a').items[0], message('1', { text: 'other words', files: [file], web: true }));
    assert.equal(queueOf(next, 'a').paused, true);
    for (const [id, text] of [['1', 'text 1'], ['1', '  '], ['gone', 'x']]) assert.equal(reword(three, 'a', id, text), three);
  });

  test('after Stop nothing leaves until the user says so', () => {
    const stopped = pause(two, 'a');
    assert.equal(dequeue(stopped, 'a').next, null);
    assert.equal(dequeue(enqueue(stopped, 'a', message('3')), 'a').next, null, 'a new message does not start the queue');
    assert.equal(dequeue(resume(stopped, 'a'), 'a').next.id, '1');
    assert.deepEqual(pause({}, 'a'), {}, 'an empty queue has nothing to hold');
    assert.equal(queueOf(cancel(cancel(stopped, 'a', '1'), 'a', '2'), 'a').paused, false, 'the pause goes with the last message');
  });

  test('a message that could not leave comes back first, and holds the others', () => {
    const { next, all } = dequeue(two, 'a');
    const back = putBack(all, 'a', next);
    assert.deepEqual(ids(back), ['1', '2']);
    assert.equal(queueOf(back, 'a').paused, true);
  });

  test('each tab has its own', () => {
    const both = enqueue(two, 'b', message('9'));
    const stopped = pause(both, 'a');
    assert.equal(dequeue(stopped, 'b').next.id, '9');
    assert.deepEqual(ids(dequeue(stopped, 'b').all), ['1', '2']);
    assert.deepEqual(ids(clearQueue(both, 'a'), 'b'), ['9']);
    assert.deepEqual(ids(clearQueue(both, 'a'), 'a'), []);
  });

  test('after a reload the messages are there, on hold, without files and pictures', () => {
    const saved = writeQueues(enqueue({}, 'a', message('1', { files: [{ key: 'f' }], refs: [{ label: 'r', text: 'r', picture: 'data:' }] })));
    const { items, paused } = queueOf(readQueues(saved), 'a');
    assert.equal(paused, true);
    assert.deepEqual(items, [{ id: '1', text: 'text 1', refs: [{ label: 'r', text: 'r' }], files: [] }]);
    for (const bad of [null, '', '{', '[1]', '{"a":{"items":[{"id":1}]}}']) assert.deepEqual(readQueues(bad), {}, String(bad));
  });
});

describe('PDF viewer', () => {
  test('the outline keeps its levels, and counts all of them', () => {
    const entries = outlineEntries([{ title: ' A \n b', dest: 'x', bold: true, items: [{ title: 'C', dest: null, items: [] }] }]);
    assert.deepEqual(entries, [{ title: 'A b', dest: 'x', items: [{ title: 'C', dest: null, items: [] }] }]);
    assert.equal(countEntries(entries), 2);
    assert.deepEqual(outlineEntries(null), []);
  });

  test('a destination gives its page, and the height when it has one', async () => {
    const page = { num: 7, gen: 0 };
    const doc = {
      getDestination: async (name) => (name === 'here' ? [page, { name: 'XYZ' }, 0, 700, 0] : null),
      getPageIndex: async (ref) => (ref === page ? 2 : assert.fail()),
      getPage: async () => ({ getViewport: () => ({ convertToViewportPoint: (x, y) => [x, 842 - y] }) }),
    };
    assert.deepEqual(await placeOfDest(doc, 'here'), { page: 3, top: 142 });
    assert.deepEqual(await placeOfDest(doc, [0, { name: 'Fit' }]), { page: 1 });
    assert.equal(await placeOfDest(doc, 'nowhere'), null);
    assert.equal(await placeOfDest(doc, null), null);
  });

  test('the comparison marks what changed, not the smoothing of the letters', () => {
    const white = () => new Uint8ClampedArray(20 * 20 * 4).fill(255);
    const [a, b] = [white(), white()];
    assert.equal(diffPixels(a, b, 20, 20).changed, 0);
    b[(3 * 20 + 3) * 4] = 230;
    assert.equal(diffPixels(a, b, 20, 20).changed, 0);
    b.fill(0, (10 * 20 + 10) * 4, (10 * 20 + 10) * 4 + 3);
    const { overlay, changed } = diffPixels(a, b, 20, 20);
    assert.equal(changed, 1);
    const alpha = (x, y) => overlay[(y * 20 + x) * 4 + 3];
    assert.ok(alpha(10, 10) > 0 && alpha(10, 10) < 255 && alpha(12, 8) > 0);
    assert.equal(alpha(13, 10), 0);
  });

  test('only its own address opens the separate window', () => {
    assert.equal(isDetached('?detachedPreview=1&from=x'), true);
    for (const other of ['', '?detachedPreview=0', '?report=a']) assert.equal(isDetached(other), false);
  });
});

describe('Changes of the Developer mode', () => {
  const file = (name) => ({ path: name, status: 'M', additions: 1, deletions: 0 });

  test('what a build made is counted apart from the sources', () => {
    const card = describeChanges(['web/src/App.tsx', 'web/dist/index.html', 'web/dist/assets/a.js', 'server/node_modules/x/index.js', 'daemon/build/birtstudio/A.class'].map(file));
    assert.deepEqual(card.files.map((f) => f.path), ['web/src/App.tsx']);
    assert.deepEqual(card.generated, { count: 4, folders: ['daemon/build', 'server/node_modules', 'web/dist'] });
    assert.deepEqual(card.areas, { web: true, server: true, daemon: false });
    assert.equal(card.permissions, true, 'a package of the server can change the protections');
  });

  test('a build alone changes no source', () => {
    const card = describeChanges([file('web/dist/index.html')]);
    assert.deepEqual([card.files.length, card.generated.count, card.areas.web, card.permissions], [0, 1, false, false]);
  });

  test('sources with a close name stay in the list', () => {
    for (const name of ['web/src/lib/distance.ts', 'scripts/build-daemon.sh', 'docs/dist.md']) assert.equal(isGenerated(name), false, name);
  });
});

describe('Texts', () => {
  const NEW = ['web/src/lib/preview-extras-text.ts', 'web/src/lib/chat-queue.ts', 'web/src/lib/pdf-diff.ts', 'web/src/lib/pdf-open.ts', 'web/src/lib/pdf-outline.ts', 'web/src/lib/preview-channel.ts', 'web/src/lib/preview-share.ts',
    'web/src/components/PdfOutline.tsx', 'web/src/components/PdfDiffSlider.tsx', 'web/src/components/DetachedPreview.tsx', 'web/src/components/ChatQueue.tsx', 'server/app-changes.mjs', 'docs/specs/DEVELOPER_SANDBOX.md', 'scripts/tests/99-pdf-export-polish.test.mjs'];

  test('no em dash in the new files', () => {
    for (const name of NEW) {
      assert.ok(existsSync(path.join(ROOT_DIR, name)), name);
      assert.ok(!readFileSync(path.join(ROOT_DIR, name), 'utf8').includes(String.fromCharCode(0x2014)), name);
    }
  });

  test('French and English say the same things', () => {
    const shape = (value) => (typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, x]) => [key, shape(x)])) : typeof value);
    assert.deepEqual(shape(PREVIEW_EXTRAS_TEXT.fr), shape(PREVIEW_EXTRAS_TEXT.en));
  });
});
