// Two daemon fixes: a new data set does not reach a risky database without the trust question,
// and saving a report is atomic (a sibling file is moved into place, through symlinks, keeping permissions).
import assert from 'node:assert/strict';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { CLASSIC_MODELS_REPORT, startTestStack } from './_harness.mjs';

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

  test('a trust prompt omits JDBC passwords', async () => {
    await open(risky.replace('?socketFactory', '?password=hidden&amp;socketFactory'));
    const res = await stack.daemonFetch('/api/data/connection-test', { method: 'POST', json: { id: 80 } });
    assert.equal(res.status, 409);
    assert.doesNotMatch(await res.text(), /hidden/);
  });

  test('column discovery cannot edit a different report opened while JDBC waits', async () => {
    const server = createServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    let socket;
    try {
      await open(risky.replace('localhost:1/x?socketFactory=javax.net.SocketFactory',
        `127.0.0.1:${server.address().port}/x?sslmode=disable`));
      const connected = once(server, 'connection', { signal: AbortSignal.timeout(10000) });
      const pending = stack.daemonFetch('/api/data/dataset', {
        method: 'POST', json: { kind: 'oda', name: 'Pending', dataSource: 'J', queryText: 'select 1' },
      });
      [socket] = await connected;
      await open(risky);
      server.close();
      socket.destroy();
      const response = await pending;
      assert.equal(response.status, 409);
      assert.equal((await response.json()).code, 'REPORT_CHANGED');
      assert.deepEqual((await (await stack.daemonFetch('/api/report')).json()).dataSets, []);
    } finally {
      socket?.destroy();
      if (server.listening) server.close();
    }
  });

  test('an image symlink must resolve inside a permitted directory', async () => {
    const outside = path.join(dir, 'outside.png');
    writeFileSync(outside, 'outside');
    const nested = mkdtempSync(path.join(dir, 'images-'));
    const file = path.join(nested, 'image.rptdesign');
    const image = name => `<image id="8"><property name="source">file</property><expression name="uri" type="constant">${name}</expression></image>`;
    writeFileSync(file, simple.replace('</body>', image('link.png') + '</body>'));
    const link = path.join(nested, 'link.png');
    symlinkSync(outside, link);
    assert.equal((await call('/api/open', { path: file })).status, 200);
    assert.equal((await stack.daemonFetch('/api/image/8')).status, 404);
    rmSync(link);
    writeFileSync(path.join(nested, 'local.png'), 'inside');
    symlinkSync('local.png', link);
    assert.equal(await (await stack.daemonFetch('/api/image/8')).text(), 'inside');
  });

  test('snapshot hides JDBC credentials and read-only previews reject write overrides', async () => {
    const file = await open(risky.replace('socketFactory=javax.net.SocketFactory', 'password=secret&amp;ssl=true'));
    const post = (route, json) => stack.daemonFetch(route, { method: 'POST', json });
    const report = await (await post('/api/open', { path: file })).json();
    assert.equal(report.dataSources[0].odaURL, 'jdbc:postgresql://localhost:1/x?password=***&ssl=true');
    assert.ok(readFileSync(file, 'utf8').includes('password=secret'));
    const queries = [
      '/* first */ -- next\n RENAME TABLE a TO b',
      'SELECT 1; /* next */ COPY t FROM STDIN',
      'WITH q AS (SELECT 1) DELETE FROM t',
      "SELECT REPLACE(name, 'a', 'b') FROM t",
    ];
    for (const [i, queryText] of queries.entries()) {
      const response = await post('/api/data/dataset', {
        kind: 'oda', name: `Query${i}`, dataSource: 'J', queryText, columns: [{ name: 'a', dataType: 'string' }],
      });
      const ds = (await response.json()).report.dataSets.find(d => d.name === `Query${i}`);
      assert.equal(ds.hasDdlStatements, i < 3, queryText);
      if (!ds.hasDdlStatements) continue;
      const preview = await post(`/api/data/dataset/${ds.id}/preview`, {
        mode: 'live', allowDdl: true, connection: { readOnly: true },
      });
      assert.equal(preview.status, 409);
      assert.equal((await preview.json()).code, 'READ_ONLY_CONNECTION');
    }
  });

  test('an old 3.2.17 report is unsaved until its upgrade is agreed, then saved', async () => {
    const old = readFileSync(CLASSIC_MODELS_REPORT, 'utf8').replace(/(<report [^>]*version=")[^"]*/, '$13.2.17');
    const file = await open(old);
    const needsSave = async () => (await (await stack.bridgeFetch('/api/report')).json()).needsSave;
    assert.equal(await needsSave(), false);
    assert.equal((await call('/api/element/29/property', { name: 'text', value: 'Edited' })).status, 200);
    assert.equal(await needsSave(), true);

    // BIRT converts a file this old while reading it: written under its old number, it would be converted twice
    for (const version of [undefined, 'keep']) {
      const refused = await call('/api/save', { version });
      assert.deepEqual([refused.status, refused.data.code, refused.data.detail.keepable], [409, 'VERSION', false]);
      assert.equal(readFileSync(file, 'utf8'), old, 'a refused save writes nothing');
      assert.equal(await needsSave(), true, 'so the edit is still unsaved');
    }

    assert.equal((await call('/api/save', { version: 'raise' })).status, 200);
    assert.equal(await needsSave(), false);
    assert.match(readFileSync(file, 'utf8'), /version="3\.2\.23"[\s\S]*>Edited</);

    // Once agreed, the next saves ask nothing
    await call('/api/element/29/property', { name: 'text', value: 'Again' });
    assert.equal((await call('/api/save', {})).status, 200);
    assert.equal(await needsSave(), false);
  });

  test('an external replacement while writing the temporary file survives save', async () => {
    const outside = simple.replace('Hello', 'External edit');
    // Retry only when the writer missed the staging period altogether.
    for (let attempt = 0; attempt < 3; attempt++) {
      const file = await open(simple);
      const replacement = path.join(dir, 'external');
      writeFileSync(replacement, outside);
      // A large label gives the concurrent writer time to run after the initial disk check.
      assert.equal((await call('/api/element/7/property', { name: 'text', value: 'X'.repeat(3_000_000) })).status, 200);
      const writer = new Worker(`
        const { parentPort, workerData: { dir, file, replacement } } = require('node:worker_threads');
        const { readdirSync, renameSync, existsSync } = require('node:fs');
        parentPort.postMessage('ready');
        const end = Date.now() + 5000;
        let during = false;
        while (Date.now() < end) {
          const name = readdirSync(dir).find((f) => f.startsWith('.birt-save-'));
          if (name) {
            renameSync(replacement, file);
            during = existsSync(require('node:path').join(dir, name));
            break;
          }
        }
        parentPort.postMessage(during);
      `, { eval: true, workerData: { dir, file, replacement } });
      try {
        await once(writer, 'message');
        const [during, save] = await Promise.all([once(writer, 'message'), call('/api/save', {})]);
        if (!during[0] && save.status === 200) continue;
        assert.deepEqual([save.status, save.data.code], [409, 'FILE_CHANGED']);
        assert.equal(readFileSync(file, 'utf8'), outside);
        assert.equal((await (await stack.daemonFetch('/api/report')).json()).needsSave, true);
        return;
      } finally {
        await writer.terminate();
      }
    }
    assert.fail('the concurrent writer missed all three attempts');
  });

  test('saving keeps the file permissions and writes through a symlink', async () => {
    const real = await open(simple);
    // Save once to confirm a plain round-trip, then set unusual permissions and save again.
    assert.equal((await call('/api/save', {})).status, 200);
    const { chmodSync } = await import('node:fs');
    chmodSync(real, 0o640);
    assert.equal((await call('/api/save', {})).status, 200);
    assert.equal(statSync(real).mode & 0o777, 0o640, 'permissions kept across a save');
    assert.match(readFileSync(real, 'utf8'), /<report [^>]*version="3\.2\.23"/, 'opening and saving preserves the original version');

    // Open through a symlink: saving must update the real file and leave the link a link.
    const link = path.join(dir, 'link.rptdesign');
    symlinkSync(real, link);
    assert.equal((await call('/api/open', { path: link })).status, 200);
    assert.equal((await call('/api/save', {})).status, 200);
    assert.ok(lstatSync(link).isSymbolicLink(), 'the symlink stays a symlink');
    assert.equal(statSync(real).mode & 0o777, 0o640, 'permissions of the target kept');
  });
});
