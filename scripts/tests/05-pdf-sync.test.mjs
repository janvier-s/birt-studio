import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLASSIC_MODELS_REPORT, findNode, startTestStack } from './_harness.mjs';
import { boxesOf, elementAt } from '../../web/src/lib/pdf-areas.ts';
import { ignoredInPdf } from '../../web/src/lib/pdf-support.ts';

describe('Click in the PDF', () => {
  const areas = [
    [1, 10, 0, 0, 500, 300],
    [1, 11, 10, 10, 100, 20],
    [1, 12, 10, 10, 100, 20],
    [2, 10, 0, 0, 500, 80],
  ];
  test('finds the most precise element', () => {
    assert.equal(elementAt(areas, 1, 50, 15), 12);
    assert.equal(elementAt(areas, 1, 300, 200), 10);
    assert.equal(elementAt(areas, 2, 50, 15), 10);
    assert.equal(elementAt(areas, 2, 50, 200), null);
    assert.equal(elementAt([], 1, 50, 15), null);
  });
  test('an element split over two pages has a box on each', () => {
    assert.deepEqual(boxesOf(areas, 10).map((a) => a[0]), [1, 2]);
    assert.deepEqual(boxesOf(areas, null), []);
  });
});

describe('Settings without effect in the PDF', () => {
  test('are flagged only on the elements concerned', () => {
    assert.equal(ignoredInPdf('Label', 'fontVariant'), true);
    assert.equal(ignoredInPdf('Cell', 'marginTop'), true);
    assert.equal(ignoredInPdf('Label', 'marginTop'), false);
    assert.equal(ignoredInPdf('Row', 'paddingLeft'), true);
    assert.equal(ignoredInPdf('Cell', 'paddingLeft'), false);
  });
});

describe('Element positions of a PDF render', () => {
  let stack;
  let dir;
  let title;
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-pdf-'));
    const file = path.join(dir, 'report.rptdesign');
    copyFileSync(CLASSIC_MODELS_REPORT, file);
    stack = await startTestStack({ daemonPort: 4223, bridgePort: 4222 });
    const opened = await (await render('/api/open', { path: file })).json();
    title = findNode(opened.body, (n) => n.type === 'Label' && n.text === 'Best Selling Product');
  });
  after(async () => {
    if (stack) await stack.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  const render = (route, body) =>
    fetch(`${stack.bridgeUrl}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  test('come with the PDF, and lead back to the element', async () => {
    const res = await render('/api/render', { format: 'PDF', params: {} });
    assert.equal(res.status, 200);
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    const key = res.headers.get('x-render-map');
    assert.ok(key);
    const { areas } = await (await fetch(`${stack.bridgeUrl}/api/render-map/${key}`)).json();
    const [box] = boxesOf(areas, title.id);
    assert.ok(box, 'the title has a box');
    const [page, , x, y, w, h] = box;
    assert.equal(page, 1);
    assert.ok(x >= 0 && y >= 0 && x + w <= 612.5 && y + h <= 792.5, JSON.stringify(box));
    assert.equal(elementAt(areas, page, x + w / 2, y + h / 2), title.id);
  });
  test('an HTML render has none but carries its images, and an unknown preview is refused', async () => {
    const res = await render('/api/render', { format: 'HTML', params: {} });
    const html = await res.text();
    assert.equal(res.headers.get('x-render-map'), null);
    // A browser refuses local files: the images are in the page
    assert.match(html, /<img[^>]+src="data:image\//);
    assert.doesNotMatch(html, /src="file:/);
    assert.notEqual((await fetch(`${stack.bridgeUrl}/api/render-map/nope`)).status, 200);
  });
});
