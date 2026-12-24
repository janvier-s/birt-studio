import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><script-data-source name="Src" id="2"/></data-sources>
  <data-sets><script-data-set name="Set" id="3"><property name="dataSource">Src</property></script-data-set></data-sets>
  <parameters><parameter-group name="Group" id="4"><parameters><scalar-parameter name="Param" id="5"/></parameters></parameter-group></parameters>
  <styles><style name="Bold" id="6"/></styles>
  <page-setup><simple-master-page name="Page" id="7"/></page-setup>
  <body>
    <table name="Lines" id="30"><column id="31"/><group id="32"><property name="groupName">byName</property><expression name="keyExpr">1</expression></group></table>
    <image name="Logo" id="10"><property name="source">url</property><expression name="uri">"logo.png"</expression></image>
    <grid name="Head" id="20">
      <column id="21"/>
      <row id="22"><cell id="23"><label name="Title" id="24"><text-property name="text">T</text-property></label></cell></row>
    </grid>
  </body>
</report>
`;

describe('Copies get a free name', () => {
  let stack;
  let dir;

  const get = async (url) => (await stack.bridgeFetch(url)).json();
  const post = async (url, json) => {
    const res = await stack.bridgeFetch(url, { method: 'POST', json });
    return { status: res.status, ...(await res.json()) };
  };
  const names = async () => [...(await get('/api/report')).xml.matchAll(/<(?:image|grid|label)\b[^>]*?\bname="([^"]+)"/g)].map((m) => m[1]);

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-copy-'));
    const file = path.join(dir, 'fixture.rptdesign');
    writeFileSync(file, FIXTURE);
    stack = await startTestStack({ daemonPort: 4228, bridgePort: 4229 });
    await post('/api/open', { path: file });
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test('duplicate twice, then duplicate the copy', async () => {
    const first = await post('/api/element/10/duplicate', {});
    assert.equal(first.status, 200, JSON.stringify(first));
    assert.equal((await post('/api/element/10/duplicate', {})).status, 200);
    assert.equal((await post(`/api/element/${first.newId}/duplicate`, {})).status, 200);
    assert.deepEqual((await names()).filter((n) => n.startsWith('Logo')).sort(), ['Logo', 'Logo_1', 'Logo_2', 'Logo_3']);
  });

  test('paste, including named elements inside a container', async () => {
    const image = await post('/api/element/10/paste', { targetParentId: 23 });
    assert.equal(image.status, 200, JSON.stringify(image));
    const grid = await post('/api/element/20/paste', {});
    assert.equal(grid.status, 200, JSON.stringify(grid));
    const all = await names();
    assert.equal(new Set(all).size, all.length, all.join());
    assert.ok(all.includes('Head_1') && all.includes('Title_1'), all.join());
  });

  test('every named kind of element can be duplicated', async () => {
    for (const id of [2, 3, 4, 5, 6, 7, 30, 32]) {
      const res = await post(`/api/element/${id}/duplicate`, {});
      assert.equal(res.status, 200, `#${id}: ${res.error}`);
    }
    const xml = (await get('/api/report')).xml;
    for (const name of ['Src_1', 'Set_1', 'Group_1', 'Param_1', 'Bold_1', 'Page_1', 'Lines_1']) assert.ok(xml.includes(`name="${name}"`), name);
    const groups = [...xml.matchAll(/<property name="groupName">([^<]+)/g)].map((m) => m[1]).sort();
    // The copied table keeps its group's name, the group copied on its own gets a new one
    assert.deepEqual(groups, ['byName', 'byName', 'byName_1']);
  });

  test('one undo removes a pasted copy', async () => {
    const before = await names();
    await post('/api/element/20/duplicate', {});
    await post('/api/undo', {});
    assert.deepEqual(await names(), before);
  });
});
