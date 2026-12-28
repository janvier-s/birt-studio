// The state of the preview: one render at a time, a file to download goes first, and nothing passes from one report to the next
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBusy, nothingRendered, renderStep, startsIn } from '../../web/src/lib/render-state.ts';

const after = (...events) => events.reduce(renderStep, nothingRendered);
const start = (id, target = 'PDF', from = 'v1') => ({ type: 'started', run: { id, since: 0, target, at: 0 }, from });
const said = (text) => ({ text, problems: [{ message: text, count: 1 }] });
const blob = (name) => new Blob([name]);
const pdf = (name, more) => ({ format: 'PDF', url: `blob:${name}`, areas: [], blob: blob(name), ms: 5, fonts: [], at: 1, ...more });
const done = (id, pages = null, words = null) => ({ type: 'done', id, said: words, pages });
const failed = (id, text = 'No', needed = []) => ({ type: 'failed', id, said: said(text), needed });
const refused = (id, target) => ({ type: 'refused', id, why: 'pausedWrites', question: target ? { mark: 'm', queries: [], target } : null });
const change = { type: 'changed', wait: 200, why: null };

test('however a file to download ends, the preview it interrupted starts again', () => {
  const ends = { made: done('w'), failed: failed('w'), stopped: { type: 'stopped', id: 'w' }, trust: { type: 'refused', id: 'w', why: 'pausedTrust', question: null } };
  for (const [name, end] of Object.entries(ends)) {
    const during = after(start('p'), start('w', 'DOCX'));
    assert.equal(startsIn(during), null, 'not before the end');
    const ended = renderStep(during, end);
    assert.equal(startsIn(ended), 0, name);
    assert.ok(isBusy(ended), name);
    assert.equal(startsIn(renderStep(ended, start('p2'))), null, 'once');
  }
});

test('a question about the file holds the interrupted preview until its answer', () => {
  const asked = after(start('p'), start('w', 'DOCX'), refused('w', 'DOCX'));
  assert.deepEqual([startsIn(asked), isBusy(asked)], [null, false]);
  assert.equal(startsIn(renderStep(asked, { type: 'declined' })), 0);
  const agreed = [start('w2', 'DOCX'), done('w2')].reduce(renderStep, asked);
  assert.deepEqual([startsIn(agreed), agreed.question], [0, null]);
});

test('a file that nothing waits for starts no preview, and changes nothing said of it', () => {
  const shown = after(start('p'), done('p', pdf('a'), said('Oops')));
  for (const end of [done('w'), failed('w'), { type: 'stopped', id: 'w' }]) {
    const next = [start('w', 'XLSX'), end].reduce(renderStep, shown);
    assert.equal(startsIn(next), null);
    assert.deepEqual([next.last, next.pages, next.failed], [shown.last, shown.pages, false]);
  }
});

test('a change during the file, with the automatic preview off, does not lose the preview it interrupted', () => {
  assert.equal(startsIn(after(start('p'), start('w', 'DOCX'), { type: 'changedOff', from: 'v2' }, done('w'))), 0);
});

test('a second file does not make the first one a preview', () => {
  assert.equal(startsIn(after(start('w', 'DOCX'), start('x', 'XLSX'), done('x'))), null);
  assert.equal(startsIn(after(start('p'), start('w', 'DOCX'), start('x', 'XLSX'), done('x'))), 0);
});

test('a change waits for the file, and replaces a preview only when its time comes', () => {
  assert.equal(startsIn(after(change, start('w', 'DOCX'))), null);
  assert.equal(startsIn(after(change, start('w', 'DOCX'), failed('w'))), 200);
  const during = after(start('p'), change);
  assert.deepEqual([during.run.id, startsIn(during)], ['p', 200]);
  assert.equal(startsIn(renderStep(during, done('p', pdf('a')))), 200, 'still scheduled after the pages of before');
  assert.equal(startsIn(renderStep(during, { type: 'stopped', id: 'p' })), 200);
});

test('the errors of the file stay over the preview that starts again, until the next one', () => {
  const again = after(start('p'), start('w', 'DOCX'), failed('w', 'No Word'), start('p2'), done('p2', pdf('a')));
  assert.equal(again.exported.text, 'No Word');
  assert.equal(renderStep(again, start('p3')).exported, null);
});

test('a late answer changes nothing', () => {
  const state = after(start('p'), start('q'));
  for (const event of [done('p', pdf('late')), failed('p'), refused('p', 'PDF'), { type: 'stopped', id: 'p' }, { type: 'stage', id: 'p', at: 2 }]) assert.equal(renderStep(state, event), state);
  const other = renderStep(state, { type: 'otherReport' });
  assert.equal(renderStep(other, done('q', pdf('late'))), other);
});

test('nothing of a report is left for the next one', () => {
  const full = after(start('p'), done('p', pdf('a', { fonts: ['Ghost Sans'] })), start('q'), failed('q', 'No', ['year']), { type: 'detail' }, start('w', 'DOCX'), failed('w'), change);
  assert.equal(renderStep(full, { type: 'otherReport' }), nothingRendered);
});

test('a failed preview keeps the pages of before, to look at only, until one works', () => {
  const state = after(start('p'), done('p', pdf('a')), start('q'), { type: 'stage', id: 'q', at: 1 }, failed('q', 'No', ['year']));
  assert.deepEqual([state.pages.url, state.failed, state.last.at, state.needed], ['blob:a', true, 1, ['year']]);
  // Tried again and stopped: the pages are still those of before
  const stopped = [start('r'), { type: 'stopped', id: 'r' }].reduce(renderStep, state);
  assert.deepEqual([stopped.failed, stopped.last.end, stopped.next], [true, 'stopped', { step: 'paused', why: 'pausedStopped' }]);
  const works = [start('s'), done('s', pdf('b'))].reduce(renderStep, stopped);
  assert.deepEqual([works.failed, works.last, works.next, works.needed], [false, null, null, []]);
});

test('two PDFs are compared, even with an HTML preview between them', async () => {
  const html = { format: 'HTML', html: '<p>', ms: 1, fonts: [], at: 2 };
  const state = after(start('a'), done('a', pdf('one')), start('b', 'HTML'), done('b', html), start('c'), done('c', pdf('two')));
  assert.deepEqual(await Promise.all([state.previousPdf.text(), state.lastPdf.text()]), ['one', 'two']);
});

test('with the automatic preview off, pages of before a change say so, and only them', () => {
  const off = (from) => ({ type: 'changedOff', from });
  assert.equal(after(off('v1')).next, null);
  assert.equal(after(change, off('v1')).next, null);
  const shown = after(start('p', 'PDF', 'v1'), done('p', pdf('a')));
  assert.equal(renderStep(shown, off('v1')).next, null);
  assert.deepEqual(renderStep(shown, off('v2')).next, { step: 'paused', why: 'pausedOff' });
  // A change during the render: its pages are old when they come
  assert.deepEqual(after(start('p', 'PDF', 'v1'), off('v2'), done('p', pdf('a'))).next, { step: 'paused', why: 'pausedOff' });
});

test('once the report is trusted, the preview that waited for it is made', () => {
  const waits = after(start('p'), { type: 'refused', id: 'p', why: 'pausedTrust', question: null });
  assert.equal(startsIn(waits), null);
  assert.equal(startsIn([{ type: 'trusted' }, start('w', 'DOCX'), done('w')].reduce(renderStep, waits)), 0);
});
