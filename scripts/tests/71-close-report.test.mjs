import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startTestStack } from './_harness.mjs';

test('Close releases a report and discards only changes the user has seen', async (t) => {
  const stack = await startTestStack({ daemonPort: 4760, bridgePort: 4761 });
  t.after(() => stack.stop());
  const post = (url, json) => stack.bridgeFetch(url, { method: 'POST', json });
  const health = async () => (await stack.bridgeFetch('/api/health')).json();
  const folder = mkdtempSync(join(tmpdir(), 'birt-close-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, 'été.rptdesign');
  const original = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <page-setup><simple-master-page name="Page" id="2"/></page-setup>
  <body><label id="3"><text-property name="text">Example</text-property></label></body>
</report>`;
  writeFileSync(path, original);
  const open = async () => (await post('/api/open', { path })).json();
  const report = await open();
  const close = (discardXml) => post('/api/close', { path: report.path, discardXml });
  assert.equal((await post('/api/close', { path: 'other' })).status, 409);
  assert.equal((await close()).status, 200);
  assert.equal((await health()).openPath, null);
  assert.equal((await health()).explicitlyClosed, true);
  await open();
  assert.equal((await health()).explicitlyClosed, false);
  const rename = async (value) => (await post(`/api/element/${report.body[0].id}/property`, { name: 'comments', value })).json();
  const first = await rename('Unsaved');
  assert.equal(first.report.needsSave, true);
  assert.equal((await close()).status, 409);
  const second = await rename('Later edit');
  const switchTo = (expectedPath, discardXml) => post('/api/open', { path, expectedPath, discardXml });
  assert.equal((await switchTo(report.path, first.report.xml)).status, 409);
  assert.equal((await switchTo('another report', second.report.xml)).status, 409);
  assert.equal((await (await stack.bridgeFetch('/api/report')).json()).xml, second.report.xml);
  assert.equal((await close(first.report.xml)).status, 409);
  assert.equal((await close(second.report.xml)).status, 200);
  assert.equal((await health()).openPath, null);
  assert.equal(readFileSync(path, 'utf8'), original);
  const reopened = await open();
  assert.equal(reopened.canUndo, false);
  assert.equal(reopened.needsSave, false);
  const last = await rename('Discard this');
  assert.equal((await switchTo(report.path, last.report.xml)).status, 200);
});
