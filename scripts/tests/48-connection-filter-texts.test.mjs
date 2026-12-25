import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { frenchSpaces } from '../../web/src/lib/typography.ts';
import { columnOf, shownValue } from '../../web/src/lib/workbench-edit.ts';
import { saveAsPathOf } from '../../web/src/lib/report-path.ts';

const NB = '\u00a0';

describe('Texts and small rules', () => {
  test('French signs stay with the word before them', () => {
    assert.equal(frenchSpaces('une erreur, un bouton introuvable ? Je réponds'), `une erreur, un bouton introuvable${NB}? Je réponds`);
    assert.equal(frenchSpaces('Le PDF : « {font} » ; oui !'), `Le PDF${NB}: «${NB}{font}${NB}»${NB}; oui${NB}!`);
  });
  test('code and queries are left alone', () => {
    for (const text of ['`a ? b : c`', 'WHERE x = ?', 'https://x.org', '12:30']) assert.equal(frenchSpaces(text), text);
  });
  test('a filter shows its column and its value without the code around them', () => {
    assert.equal(columnOf('row["COUNTRY"]'), 'COUNTRY');
    assert.equal(columnOf('row["A"] + row["B"]'), null);
    assert.equal(shownValue('"USA"'), 'USA');
    assert.equal(shownValue('["a", "b"]'), 'a, b');
    assert.equal(shownValue('params["x"].value'), 'params["x"].value');
  });
  test('"save as" joins the folder and the name', () => {
    assert.equal(saveAsPathOf('/a/b', 'c'), '/a/b/c.rptdesign');
    assert.equal(saveAsPathOf('/a/b/', 'c.rptdesign'), '/a/b/c.rptdesign');
    assert.equal(saveAsPathOf('/a', '/z/c'), '/z/c.rptdesign');
    assert.equal(saveAsPathOf('C:\\a', 'c'), 'C:\\a\\c.rptdesign');
    assert.equal(saveAsPathOf('', 'c'), '');
    assert.equal(saveAsPathOf('/a', ' '), '');
  });
});

describe('Testing a database connection', () => {
  let stack;
  let dir;
  const DERBY = 'org.apache.derby.iapi.jdbc.AutoloadedDriver';
  const ask = async (json) => {
    const res = await stack.bridgeFetch('/api/data/connection-test', { method: 'POST', json });
    return { status: res.status, ...(await res.json()) };
  };
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-connection-')));
    stack = await startTestStack({ daemonPort: 4298, bridgePort: 4299 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('a database that answers', async () => {
    const got = await ask({ odaDriverClass: DERBY, odaURL: 'jdbc:derby:memory:one;create=true' });
    assert.equal(got.connected, true, JSON.stringify(got));
    assert.match(got.database, /Derby/);
  });
  test('each problem has its name', async () => {
    assert.equal((await ask({ odaDriverClass: '', odaURL: '' })).code, 'INCOMPLETE');
    assert.equal((await ask({ odaDriverClass: 'no.such.Driver', odaURL: 'jdbc:x:y' })).code, 'NO_DRIVER');
    // A class that is not a driver is never started
    assert.equal((await ask({ odaDriverClass: 'java.lang.Object', odaURL: 'jdbc:x:y' })).code, 'NO_DRIVER');
    assert.equal((await ask({ odaDriverClass: DERBY, odaURL: 'jdbc:other:thing' })).code, 'BAD_ADDRESS');
    assert.equal((await ask({ odaDriverClass: DERBY, odaURL: 'jdbc:derby:memory:none' })).connected, false);
  });
  test('a source of the BIRT is tried with its own login, and the test changes nothing', async () => {
    const file = path.join(dir, 'c.rptdesign');
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1"><data-sources>
<oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Fixed" id="4"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">jdbc:derby:memory:two;create=true</property></oda-data-source>
</data-sources><page-setup><simple-master-page name="Simple" id="2"/></page-setup></report>`);
    const opened = await (await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } })).json();
    const got = await ask({ id: 4 });
    assert.equal(got.connected, true, JSON.stringify(got));
    const now = await (await stack.bridgeFetch('/api/report')).json();
    assert.equal(now.dirty ?? false, opened.dirty ?? false);
    assert.notEqual((await ask({ id: 2 })).status, 200);
  });
  test('a server that never answers does not hold the window', async () => {
    const mute = createServer(() => {});
    await new Promise((done) => mute.listen(0, '127.0.0.1', done));
    const t0 = Date.now();
    const got = await ask({ odaDriverClass: 'org.apache.derby.client.ClientAutoloadedDriver', odaURL: `jdbc:derby://127.0.0.1:${mute.address().port}/x` });
    mute.close();
    // Without the network driver of Derby there is nothing to wait for
    assert.ok(['TIMEOUT', 'NO_DRIVER'].includes(got.code), JSON.stringify(got));
    assert.ok(Date.now() - t0 < 13000);
  });
});
