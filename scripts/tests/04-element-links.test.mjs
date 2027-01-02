import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLASSIC_MODELS_REPORT, findNode, startTestStack } from './_harness.mjs';
import { chartsAsPictures, elementIdFromInstance, elementReference, stripInstanceIds } from '../../web/src/lib/element-ref.ts';
import { birtToCss } from '../../web/src/lib/canvas.ts';

const report = {
  id: 1,
  title: 'Annual Sales',
  path: '/reports/Sales.rptdesign',
  body: [
    { id: 10, type: 'Grid', slots: [{ children: [{ id: 13, type: 'Row', slots: [{ children: [{ id: 14, type: 'Label', text: 'Best <b>Selling</b>' }] }] }] }] },
  ],
  dataSets: [{ id: 7, type: 'OdaDataSet', name: 'Total Sales' }],
};

describe('Links to an element', () => {
  test('name the element, its parents, its ID and its file', () => {
    assert.equal(
      elementReference(report, 14),
      '[BIRT Label #14 "Best Selling" in Grid #10 > Row #13 | id="14" in /reports/Sales.rptdesign]',
    );
    assert.equal(elementReference(report, 7), '[BIRT OdaDataSet #7 "Total Sales" | id="7" in /reports/Sales.rptdesign]');
    assert.equal(elementReference(report, 1), '[BIRT ReportDesign #1 "Annual Sales" | id="1" in /reports/Sales.rptdesign]');
    assert.equal(elementReference(report, 99), null);
  });
  test('a spot in the HTML preview leads to its element', () => {
    assert.equal(elementIdFromInstance('/2.33/4.44/0.46(QuRs1:0)'), 46);
    assert.equal(elementIdFromInstance('/24'), 24);
    assert.equal(elementIdFromInstance(''), null);
    assert.equal(stripInstanceIds('<p class="a" iid="/3(0:1)">x</p>'), '<p class="a">x</p>');
    assert.equal(chartsAsPictures('<embed iid="/3" src="data:image/svg+xml;base64,A">'), '<img iid="/3" src="data:image/svg+xml;base64,A">');
    assert.equal(chartsAsPictures('<embed src="film.swf">'), '<embed src="film.swf">');
  });
});

describe('Styles shown on the canvas', () => {
  test('text effects, spacing and margins are drawn', () => {
    assert.deepEqual(
      birtToCss({ textUnderline: 'underline', textLineThrough: 'line-through', textTransform: 'uppercase', letterSpacing: '2pt', marginTop: '4pt' }),
      { marginTop: '4pt', textDecoration: 'underline line-through', textTransform: 'uppercase', letterSpacing: '2pt' },
    );
    assert.deepEqual(birtToCss({ textUnderline: 'none' }), {});
  });

  test('a dark page keeps chosen colours and picks readable neutral text for its background', () => {
    assert.deepEqual(birtToCss({ color: 'black', backgroundColor: '#FFD700' }, true), { color: '#0a0a0a', backgroundColor: '#FFD700' });
    assert.deepEqual(birtToCss({ color: 'black' }, true, '#161616'), { color: '#f2f2f2' });
    assert.deepEqual(birtToCss({ color: 'white' }, true, '#4B6987'), { color: '#f2f2f2' });
    assert.deepEqual(birtToCss({ color: 'black' }, true, '#EAEAEA'), { color: '#0a0a0a' });
    assert.deepEqual(birtToCss({ color: '#FFD700' }, true, '#161616'), { color: '#FFD700' });
    assert.deepEqual(birtToCss({ color: 'black' }), { color: 'black' });
  });
});

describe('Unsaved changes and HTML element IDs', () => {
  let stack;
  let dir;
  let file;
  let label;
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-links-'));
    file = path.join(dir, 'report.rptdesign');
    copyFileSync(CLASSIC_MODELS_REPORT, file);
    stack = await startTestStack({ daemonPort: 4219, bridgePort: 4218 });
    const opened = await post('/api/open', { path: file });
    assert.equal(opened.needsSave, false);
    label = findNode(opened.body, (n) => n.type === 'Label' && n.text === 'Best Selling Product');
  });
  after(async () => {
    if (stack) await stack.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  const post = async (url, json = {}) => (await stack.bridgeFetch(url, { method: 'POST', json })).json();
  const needsSave = async () => (await (await stack.bridgeFetch('/api/report')).json()).needsSave;
  const rename = (value) => post(`/api/element/${label.id}/property`, { name: 'text', value });

  test('stay flagged after a refresh and a render, until saved', async () => {
    await rename('Changed');
    assert.equal(await needsSave(), true);
    await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML', params: {} } });
    assert.equal(await needsSave(), true, 'a preview must not mark the report as saved');
    await post('/api/save');
    assert.equal(await needsSave(), false);
    assert.match(readFileSync(file, 'utf8'), />Changed</);
  });

  test('are gone once every change is undone', async () => {
    await rename('Again');
    assert.equal(await needsSave(), true);
    await post('/api/undo');
    assert.equal(await needsSave(), false);
  });

  test('labels, cells and rows of the HTML preview carry their ID', async () => {
    const html = await (await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML', params: {} } })).text();
    const ids = [...html.matchAll(/<(\w+)[^>]* iid="([^"]*)"/g)].map((m) => [m[1], elementIdFromInstance(m[2])]);
    assert.ok(ids.some(([, id]) => id === label.id));
    assert.ok(ids.some(([tag]) => tag === 'td') && ids.some(([tag]) => tag === 'tr'));
    assert.ok(ids.every(([, id]) => id > 0), 'every ID must be readable');
    assert.doesNotMatch(stripInstanceIds(html), / iid=/);
  });
});
