import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { aiSelection } from '../../web/src/lib/ai-context.ts';
import { columnDrag } from '../../web/src/lib/canvas.ts';
import { codeFontSize, codeLineHeight } from '../../web/src/lib/code-font.ts';

test('the element taken out of the chat stays out until another is selected', () => {
  assert.deepEqual(aiSelection(24, 24), { sent: null, dropped: 24 });
  assert.deepEqual(aiSelection(30, 24), { sent: 30, dropped: null });
  assert.deepEqual(aiSelection(24, null), { sent: 24, dropped: null });
});

test('code text size stays within its bounds', () => {
  assert.deepEqual([null, '', 'x', '9', '99', '15'].map(codeFontSize), [13, 13, 13, 10, 24, 15]);
  assert.equal(codeLineHeight(13), 21);
});

describe('column border drag', () => {
  const cols = (...widths) => widths.map((width, i) => ({ id: i + 1, width }));
  const widths = (drag) => drag.changes.map((c) => c.width);

  test('the next column loses what the dragged one gains, in the declared units', () => {
    assert.deepEqual(widths(columnDrag(cols('2in', '2in', '1in'), [200, 200, 100], 0, 50, 1)), ['2.5in', '1.5in']);
    assert.deepEqual(widths(columnDrag(cols('40%', '60%'), [400, 600], 0, -100, 1)), ['30%', '70%']);
    assert.deepEqual(widths(columnDrag(cols('1in', '2.54cm'), [96, 96], 0, 48, 1)), ['1.5in', '1.27cm']);
  });
  test('a column without a width gets pixels of the report, not of the zoomed screen', () => {
    assert.deepEqual(widths(columnDrag(cols(null, null, null), [200, 200, 200], 1, 40, 2)), ['120px', '80px']);
  });
  test('the minimum width is kept', () => {
    assert.deepEqual(widths(columnDrag(cols('100px', '100px'), [100, 100], 0, 500, 1)), ['188px', '12px']);
    assert.deepEqual(widths(columnDrag(cols('100px', '100px'), [100, 100], 0, -500, 1)), ['12px', '188px']);
  });
  test('a repeated column shares the move between its copies', () => {
    const repeated = [{ id: 1, width: '100px' }, { id: 1, width: '100px' }, { id: 2, width: '100px' }];
    assert.deepEqual(widths(columnDrag(repeated, [100, 100, 100], 1, 20, 1)), ['110px', '80px']);
    assert.equal(columnDrag(repeated, [100, 100, 100], 0, 20, 1), null);
  });
  test('a click changes nothing', () => {
    assert.equal(columnDrag(cols('1in', '1in'), [96, 96], 0, 2, 1), null);
  });
});

describe('two column widths in one request', () => {
  let stack;
  let dir;
  const xml = async () => (await (await stack.bridgeFetch('/api/report')).json()).xml;
  const post = async (url, json) => (await stack.bridgeFetch(url, { method: 'POST', json })).status;
  const width = (id, value) => ({ id, name: 'width', value });

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-columns-'));
    const file = path.join(dir, 'fixture.rptdesign');
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <body>
    <grid id="20"><column id="21"/><column id="22"/><row id="23"><cell id="24"/><cell id="25"/></row></grid>
  </body>
</report>
`);
    stack = await startTestStack({ daemonPort: 4264, bridgePort: 4265 });
    await post('/api/open', { path: file });
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test('both change, and one undo restores both', async () => {
    const before = await xml();
    assert.equal(await post('/api/element/21/properties', { changes: [width(21, '2in'), width(22, '1in')] }), 200);
    const changed = await xml();
    assert.ok(changed.includes('>2in<') && changed.includes('>1in<'), changed);
    await post('/api/undo', {});
    assert.equal(await xml(), before);
  });
  test('all or nothing', async () => {
    const before = await xml();
    for (const bad of [width(22, 'wide 12zz'), width(999, '1in')]) {
      assert.notEqual(await post('/api/element/21/properties', { changes: [width(21, '2in'), bad] }), 200, JSON.stringify(bad));
      assert.equal(await xml(), before);
    }
  });
});
