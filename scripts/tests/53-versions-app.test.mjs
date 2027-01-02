import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { findGit } from '../../server/versions.mjs';

describe('Versions in the app', () => {
  let stack;
  let dir;
  let report;
  const title = 'Best Selling Product';

  const call = async (url, { method = 'GET', json, meant = report } = {}) => {
    const res = await stack.bridgeFetch(url, { method, json, headers: method === 'GET' ? {} : { 'X-Birt-Report': encodeURIComponent(meant) } });
    return { status: res.status, ...(await res.json()) };
  };
  const list = async (file = report) => (await call(`/api/versions?report=${encodeURIComponent(file)}`)).versions;
  const setText = (text) => call('/api/element/19/property', { method: 'POST', json: { name: 'text', value: text } });
  const textNow = async () => (await call('/api/element/19')).properties.find((p) => p.name === 'text')?.value;
  async function pdf(more = {}) {
    const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'PDF', params: {}, ...more } });
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.equal(res.status, 200, bytes.toString('utf8').slice(0, 300));
    assert.equal(res.headers.get('x-render-source'), null, 'an address of the daemon stays in the bridge');
    return bytes;
  }
  async function until(check, what) {
    for (let i = 0; i < 100; i++) {
      const found = await check();
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Never came: ${what}`);
  }

  before(async () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'birt-versions-app-')));
    report = path.join(dir, 'facture.rptdesign');
    fs.writeFileSync(report, `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label id="19"><text-property name="text">${title}</text-property></label></body>
</report>`);
    // Taken away by the last test
    fs.writeFileSync(path.join(dir, 'git'), `#!/bin/sh\nexec "${findGit()}" "$@"\n`, { mode: 0o755 });
    stack = await startTestStack({ daemonPort: 4342, bridgePort: 4343, bridgeEnv: { BIRT_GIT: path.join(dir, 'git') } });
    assert.equal((await call('/api/open', { method: 'POST', json: { path: report } })).status, 200);
  });
  after(async () => {
    await stack?.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('a PDF saves a version when the BIRT changed, an HTML preview does not', async () => {
    const empty = await call(`/api/versions?report=${encodeURIComponent(report)}`);
    assert.deepEqual([empty.git, empty.auto, empty.days, empty.versions.length, empty.repository], [true, true, 90, 0, null]);
    await pdf({ format: 'HTML' });
    assert.equal((await pdf()).subarray(0, 4).toString(), '%PDF');
    await until(async () => (await list()).length === 1, 'the first version');
    await pdf();
    await setText('Changed title');
    await pdf();
    const all = await until(async () => { const v = await list(); return v.length > 1 && v; }, 'the second version');
    assert.equal(all.length, 2);
    assert.equal(all[0].kind, 'auto');
    assert.deepEqual(all[0].summary.changed.items, [{ type: 'Label', name: 'Changed title', was: title }]);
  });

  test('comparing gives both texts, and what going back would change', async () => {
    const [, first] = await list();
    const seen = await call(`/api/versions/${first.id}?report=${encodeURIComponent(report)}`);
    assert.ok(seen.xml.includes(title) && !seen.xml.includes('Changed title'));
    assert.ok(seen.current.includes('Changed title'));
    assert.equal(seen.summary.changed.items[0].name, title);
  });

  test('going back saves the state of now first, writes no file, and can be undone', async () => {
    const onDisk = fs.readFileSync(report);
    await setText('Not saved anywhere');
    const [, first] = await list();
    const back = await call(`/api/versions/${first.id}/restore`, { method: 'POST', json: {} });
    assert.equal(back.status, 200, back.error);
    const [newest] = await list();
    assert.equal(newest.kind, 'restore');
    assert.equal(newest.summary.changed.items[0].name, 'Not saved anywhere');
    // The page applies the text as any edit
    const applied = await call('/api/xml', { method: 'POST', json: { xml: back.xml, report } });
    assert.equal(applied.status, 200, applied.error);
    assert.equal(await textNow(), title);
    assert.equal(applied.canUndo, true);
    assert.deepEqual(fs.readFileSync(report), onDisk);
    await call('/api/undo', { method: 'POST', json: {} });
    assert.equal(await textNow(), 'Not saved anywhere');
  });

  test('a restored BIRT does not overwrite a file changed elsewhere', async () => {
    const mine = fs.readFileSync(report);
    fs.appendFileSync(report, '\n<!-- another program -->');
    const refused = await call('/api/save', { method: 'POST', json: {} });
    assert.deepEqual([refused.status, refused.code], [409, 'FILE_CHANGED']);
    assert.ok(fs.readFileSync(report, 'utf8').includes('another program'));
    fs.writeFileSync(report, mine);
  });

  test('a page that means another BIRT saves and restores nothing', async () => {
    const [first] = await list();
    const count = (await list()).length;
    const meant = path.join(dir, 'other.rptdesign');
    for (const url of ['/api/versions', `/api/versions/${first.id}/restore`]) {
      const refused = await call(url, { method: 'POST', json: {}, meant });
      assert.deepEqual([refused.status, refused.code], [409, 'REPORT_CHANGED']);
    }
    assert.equal((await list()).length, count);
    assert.equal((await call('/api/versions?report=relative.rptdesign')).status, 400);
    assert.equal((await fetch(`${stack.bridgeUrl}/api/versions?report=${encodeURIComponent(report)}`)).status, 401);
  });

  test('a version saved now gets its name, and a name can change', async () => {
    const saved = await call('/api/versions', { method: 'POST', json: { name: 'Envoyée au client' } });
    assert.equal((await list())[0].name, 'Envoyée au client');
    await call(`/api/versions/${saved.id}/name`, { method: 'POST', json: { name: 'Validée' } });
    assert.equal((await list())[0].name, 'Validée');
  });

  test('"save as" starts a list for the new file and leaves the first one alone', async () => {
    const count = (await list()).length;
    const target = path.join(dir, 'copie.rptdesign');
    assert.equal((await call('/api/save', { method: 'POST', json: { path: target } })).status, 200);
    const [only, ...others] = await until(async () => { const v = await list(target); return v.length && v; }, 'the version of the copy');
    assert.deepEqual([only.kind, only.from, others.length], ['copy', 'facture.rptdesign', 0]);
    assert.equal((await list()).length, count);
    report = target;
    // Renamed in the Finder, then opened: the versions follow
    const renamed = path.join(dir, 'renommée.rptdesign');
    fs.renameSync(target, renamed);
    await call('/api/open', { method: 'POST', json: { path: renamed } });
    report = renamed;
    assert.equal((await list()).length, 1);
  });

  test('a regular save keeps the exact saved report once, even if editing continues', async () => {
    await setText('Saved on disk');
    const saved = await stack.bridgeFetch('/api/save', { method: 'POST', json: {} });
    assert.equal(saved.status, 200);
    assert.equal(saved.headers.get('x-save-source'), null);
    await setText('Later edit');
    const newest = await until(async () => { const v = await list(); return v.length === 2 && v[0]; }, 'saved version');
    assert.equal(newest.kind, 'save');
    const seen = await call(`/api/versions/${newest.id}?report=${encodeURIComponent(report)}`);
    assert.ok(seen.xml.includes('Saved on disk') && !seen.xml.includes('Later edit'));
    await setText('Saved on disk');
    await call('/api/save', { method: 'POST', json: {} });
    await pdf();
    assert.equal((await list()).length, 2);
  });

  test('Git history can only be read for the open file', async () => {
    assert.equal((await call(`/api/versions/git?report=${encodeURIComponent(path.join(dir, 'facture.rptdesign'))}`)).code, 'REPORT_CHANGED');
  });

  test('turned off, neither saves nor PDFs create versions and a manual version still works', async () => {
    const off = await call('/api/settings/versions', { method: 'POST', json: { auto: false } });
    assert.equal(off.auto, false);
    await setText('While it is off');
    await call('/api/save', { method: 'POST', json: {} });
    await pdf();
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal((await list()).length, 2);
    await call('/api/versions', { method: 'POST', json: {} });
    assert.equal((await list()).length, 3);
    assert.equal((await call('/api/settings/versions', { method: 'POST', json: { days: 5 } })).status, 409);
  });

  test('unsaved edits since the last version are shown, and a saved one keeps what changed', async () => {
    const setColor = (value) => call('/api/element/19/property', { method: 'POST', json: { name: 'color', value } });
    assert.equal((await setColor('#000000')).status, 200);
    await call('/api/versions', { method: 'POST', json: {} });
    const before = await call(`/api/versions?report=${encodeURIComponent(report)}`);
    assert.equal(before.pending, null);
    assert.equal((await setColor('#ff0000')).status, 200);
    const shown = await call(`/api/versions?report=${encodeURIComponent(report)}`);
    assert.deepEqual(shown.pending.changed.items, [{ type: 'Label', name: 'While it is off', properties: [{ name: 'color', from: '#000000', to: '#FF0000' }] }]);
    await call('/api/versions', { method: 'POST', json: {} });
    const after = await call(`/api/versions?report=${encodeURIComponent(report)}`);
    assert.equal(after.pending, null);
    assert.deepEqual(after.versions[0].summary.changed.items[0].properties, [{ name: 'color', from: '#000000', to: '#FF0000' }]);
  });

  test('the settings page counts them, and deletes those of one BIRT or all of them', async () => {
    const page = await call('/api/settings/versions');
    assert.equal(page.reports.length, 2);
    assert.ok(page.reports.every((r) => r.bytes > 0 && r.count > 0));
    const [one] = page.reports;
    const less = await call(`/api/settings/versions?store=${one.id}`, { method: 'DELETE' });
    assert.equal(less.reports.length, 1);
    const none = await call('/api/settings/versions', { method: 'DELETE' });
    assert.deepEqual([none.reports.length, none.auto], [0, false]);
    assert.deepEqual(fs.readdirSync(none.folder), ['settings.json']);
  });

  test('without Git, the PDF is still made and the page is told why there are no versions', async () => {
    await call('/api/settings/versions', { method: 'POST', json: { auto: true } });
    fs.rmSync(path.join(dir, 'git'));
    assert.equal((await pdf()).subarray(0, 4).toString(), '%PDF');
    const said = await call(`/api/versions?report=${encodeURIComponent(report)}`);
    assert.deepEqual([said.ok, said.git, said.versions], [true, false, []]);
    assert.equal((await call('/api/versions', { method: 'POST', json: {} })).code, 'NO_GIT');
    assert.equal((await call('/api/settings/versions')).git, false);
  });
});
