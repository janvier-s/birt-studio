import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AXELOR_INVOICE_REPORT, CLASSIC_MODELS_REPORT, findNode, startTestStack } from './_harness.mjs';
import { missingParameter, startingParams } from '../../web/src/lib/preview.ts';

describe('Preview parameters', () => {
  const params = [{ name: 'Lang', defaultValue: 'fr' }, { name: 'InvoiceId' }];
  test('typed values survive an edit but not a change of report', () => {
    assert.deepEqual(startingParams(params, { Lang: 'en', InvoiceId: '7' }, true), { Lang: 'en', InvoiceId: '7' });
    assert.deepEqual(startingParams(params, { Lang: 'en', Old: 'x' }, false), { Lang: 'fr' });
  });
  test('edited defaults take effect when no user override was typed, and removed overrides are dropped', () => {
    assert.deepEqual(startingParams([{ name: 'Region', defaultValue: 'West' }], {}, true), { Region: 'West' });
    assert.deepEqual(startingParams([{ name: 'Region', defaultValue: 'West' }], { Removed: 'x' }, true), { Region: 'West' });
    assert.deepEqual(startingParams([{ name: 'Region', defaultValue: 'West' }], { Region: 'South' }, true), { Region: 'South' });
  });
  test('recognises the missing required parameter', () => {
    assert.equal(missingParameter('Required parameter ReportType is not set.'), 'ReportType');
    assert.equal(missingParameter('Cannot connect to the database'), null);
  });
});

describe('Visibility', () => {
  let stack;
  let dir;
  let label;
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-vis-'));
    const file = path.join(dir, 'report.rptdesign');
    copyFileSync(CLASSIC_MODELS_REPORT, file);
    stack = await startTestStack({ daemonPort: 4215, bridgePort: 4214 });
    const report = await (await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } })).json();
    label = findNode(report.body, (n) => n.type === 'Label' && n.text === 'Best Selling Product');
  });
  after(async () => {
    if (stack) await stack.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  const post = async (url, json = {}) => (await stack.bridgeFetch(url, { method: 'POST', json })).json();
  const current = async () => {
    const report = await (await stack.bridgeFetch('/api/report')).json();
    return findNode(report.body, (n) => n.id === label.id);
  };
  const addRule = (item) => post(`/api/element/${label.id}/structure`, { name: 'visibility', action: 'add', item });

  test('"No Display" marks the element as hidden on the canvas', async () => {
    assert.equal(label.hidden, undefined);
    await post(`/api/element/${label.id}/property`, { name: 'display', value: 'none' });
    assert.equal((await current()).hidden, true);
    await post('/api/undo');
    assert.equal((await current()).hidden, undefined);
  });

  test('an always-true rule hides, and one undo removes it entirely', async () => {
    await addRule({ format: 'all', valueExpr: 'true' });
    const node = await current();
    assert.equal(node.hidden, true);
    assert.equal(node.visibilitySummary, 'all: true');
    await post('/api/undo');
    const inspector = await (await stack.bridgeFetch(`/api/element/${label.id}`)).json();
    assert.deepEqual(inspector.properties.find((p) => p.name === 'visibility').value, []);
  });

  test('a condition or a single output format does not count as always hidden', async () => {
    await addRule({ format: 'pdf', valueExpr: 'true' });
    let node = await current();
    assert.equal(node.hidden, undefined);
    assert.equal(node.hasVisibility, true);
    await post('/api/undo');
    await addRule({ format: 'all', valueExpr: 'row["X"] == null' });
    node = await current();
    assert.equal(node.hidden, undefined);
    await post('/api/undo');
  });

  test('a rule without an expression hides nothing in BIRT, so it is not marked', async () => {
    await addRule({ format: 'all' });
    const node = await current();
    assert.equal(node.hasVisibility, undefined);
    assert.equal(node.hidden, undefined);
    await post('/api/undo');
  });

  test('typed parameters are accepted as text, and a bad value is explained', { skip: !existsSync(AXELOR_INVOICE_REPORT) && 'needs a copy of Axelor Open Suite' }, async () => {
    // A copy without its database address: the queries of this report create functions
    const copy = path.join(mkdtempSync(path.join(os.tmpdir(), 'birt-params-')), 'Invoice.rptdesign');
    writeFileSync(copy, readFileSync(AXELOR_INVOICE_REPORT, 'utf8').replaceAll('5432', '9'));
    await post('/api/open', { path: copy });
    // This report binds odaURL and odaDriverClass via expressions, which requires trust before rendering
    await post('/api/trust');
    const render = (params) => post('/api/render', { format: 'PDF', params, allowDdl: true });
    // The integer gets through: BIRT moves on to the next requirement
    assert.match((await render({ AddressPositionSelect: '0' })).error, /Required parameter ReportType/);
    assert.match((await render({ AddressPositionSelect: 'abc' })).error, /AddressPositionSelect \(integer\)/);
  });
});
