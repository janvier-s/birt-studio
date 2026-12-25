// Two daemon fixes: a new data set does not reach a risky database without the trust question,
// and saving a report is atomic (a sibling file is moved into place, through symlinks, keeping permissions).
import assert from 'node:assert/strict';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

describe('Daemon save and trust', () => {
  let stack;
  let dir;
  let n = 0;
  async function call(route, json) {
    const res = await stack.bridgeFetch(route, { method: 'POST', json });
    const body = await res.text();
    let data;
    try { data = JSON.parse(body); } catch { data = body; }
    return { status: res.status, data };
  }
  async function open(xml) {
    const file = path.join(dir, `r${++n}.rptdesign`);
    writeFileSync(file, xml);
    const res = await call('/api/open', { path: file });
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 200));
    return file;
  }

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-save-trust-')));
    stack = await startTestStack({ daemonPort: 4278, bridgePort: 4279 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  // A data source whose address carries an active option (socketFactory=) is risky: the preview asks about it.
  const risky = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="J" id="80">
    <property name="odaDriverClass">org.postgresql.Driver</property>
    <property name="odaURL">jdbc:postgresql://localhost:1/x?socketFactory=javax.net.SocketFactory</property>
  </oda-data-source></data-sources>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup><body/></report>`;

  test('a new data set does not reach a risky database before the report is trusted', async () => {
    await open(risky);
    const res = await call('/api/data/dataset', { kind: 'oda', name: 'New', dataSource: 'J', queryText: 'select 1' });
    // The data set is still created, but its columns stay unread with the trust question, not a connection error.
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 200));
    assert.match(res.data.columnsError || '', /trust/i);
    // Before the fix the query connected and failed trying to build the attacker-named socket factory.
    assert.doesNotMatch(res.data.columnsError || '', /could not be instantiated|get connection/i);
  });

  const simple = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label id="7"><text-property name="text">Hello</text-property></label></body></report>`;

  test('saving keeps the file permissions and writes through a symlink', async () => {
    const real = await open(simple);
    // Save once to confirm a plain round-trip, then set unusual permissions and save again.
    assert.equal((await call('/api/save', {})).status, 200);
    const { chmodSync } = await import('node:fs');
    chmodSync(real, 0o640);
    assert.equal((await call('/api/save', {})).status, 200);
    assert.equal(statSync(real).mode & 0o777, 0o640, 'permissions kept across a save');
    assert.ok(readFileSync(real, 'utf8').includes('<report'), 'the report is intact');

    // Open through a symlink: saving must update the real file and leave the link a link.
    const link = path.join(dir, 'link.rptdesign');
    symlinkSync(real, link);
    assert.equal((await call('/api/open', { path: link })).status, 200);
    assert.equal((await call('/api/save', {})).status, 200);
    assert.ok(lstatSync(link).isSymbolicLink(), 'the symlink stays a symlink');
    assert.equal(statSync(real).mode & 0o777, 0o640, 'permissions of the target kept');
  });
});
