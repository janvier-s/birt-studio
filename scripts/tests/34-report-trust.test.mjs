// A report that uses Java outside of what a report needs runs only once the user trusts it
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const design = (body, { attributes = '', source = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  ${attributes}
  <data-sources><script-data-source name="S" id="90"/></data-sources>
  <data-sets><script-data-set name="D" id="91">
    <list-property name="resultSetHints"><structure><property name="position">1</property><property name="name">a</property><property name="dataType">string</property></structure></list-property>
    <property name="dataSource">S</property>
    <method name="open"><![CDATA[n = 0; ${source}]]></method><method name="fetch"><![CDATA[if (n++ > 0) return false; row["a"] = "x"; return true;]]></method>
  </script-data-set></data-sets>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body>${body}</body>
</report>`;
const text = (expression) => `<text-data id="7"><expression name="valueExpr"><![CDATA[${expression}]]></expression><property name="contentType">html</property></text-data>`;

describe('Trust in a report', () => {
  let stack;
  let dir;
  let victim;
  let n = 0;
  async function call(route, init) {
    const res = await stack.bridgeFetch(route, init);
    const body = await res.text();
    return { status: res.status, data: body.startsWith('{') ? JSON.parse(body) : body, errors: decodeURIComponent(res.headers.get('x-render-errors') ?? '') };
  }
  const render = () => call('/api/render', { method: 'POST', json: { format: 'HTML' } });
  async function open(xml) {
    const file = path.join(dir, `r${++n}.rptdesign`);
    writeFileSync(file, xml);
    const res = await call('/api/open', { method: 'POST', json: { path: file } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    return file;
  }
  const write = () => `var w = new Packages.java.io.FileWriter("${victim}"); w.write("x"); w.close(); "written"`;

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-trust-')));
    victim = path.join(dir, 'victim.txt');
    stack = await startTestStack({ daemonPort: 4274, bridgePort: 4275 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('a report with ordinary scripts asks nothing', async () => {
    await open(design(text('var f = new java.text.SimpleDateFormat("yyyy"); f.format(new java.util.Date()) + BirtMath.round(1.2, 0)')));
    const res = await render();
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 300));
  });

  test('no way to Java runs before the user agrees', async () => {
    const ways = {
      direct: write(),
      imported: `importPackage(Packages.java.io); var w = new FileWriter("${victim}"); w.close(); 1`,
      built: `var w = new (eval("Pack" + "ages.java.io.File" + "Writer"))("${victim}"); w.close(); 1`,
      reflection: `var c = new java.util.Date().getClass().forName("java.io.FileWriter"); c.getConstructor([java.lang.String]).newInstance(["${victim}"]).close(); 1`,
      engine: `var o = reportContext.getReportRunnable().getReportEngine().getClass().getClassLoader().loadClass("java.io.FileWriter"); o.getConstructor([java.lang.String]).newInstance(["${victim}"]).close(); 1`,
    };
    for (const [way, script] of Object.entries(ways)) {
      await open(design(text(script)));
      const res = await render();
      assert.equal(existsSync(victim), false, way);
      if (['direct', 'imported', 'built'].includes(way)) {
        assert.equal(res.status, 409, `${way}: ${res.errors} ${JSON.stringify(res.data).slice(0, 300)}`);
        assert.equal(res.data.code, 'REPORT_TRUST', way);
        assert.ok(res.data.detail.uses.some((u) => u.kind === 'java' && u.name.startsWith('java.io')), `${way}: ${JSON.stringify(res.data.detail)}`);
      }
    }
  });

  test('a Java class of the report is asked about too', async () => {
    await open(design(text('1'), { attributes: '<property name="eventHandlerClass">evil.Handler</property>' }));
    const res = await render();
    assert.equal(res.status, 409);
    assert.deepEqual(res.data.detail.uses.map((u) => [u.kind, u.name]), [['class', 'evil.Handler']]);
  });

  test('the rows of a data set ask as well', async () => {
    await open(design(text('1'), { source: write() }));
    const res = await call('/api/data/dataset/91/preview', { method: 'POST', json: { mode: 'live' } });
    assert.equal(res.data.code, 'REPORT_TRUST', JSON.stringify(res.data).slice(0, 300));
    assert.equal(existsSync(victim), false);
  });

  test('trust applies to the open bytes even when another program replaces the file', async () => {
    const file = await open(design(text('"Original"')));
    writeFileSync(file, design(text('Packages.java.lang.System.getProperty("user.name")')));
    const stale = await stack.daemonFetch('/api/trust', {
      method: 'POST', headers: { 'X-Birt-Report': encodeURIComponent(file + '.other') }, json: {},
    });
    assert.equal(stale.status, 409);
    assert.equal((await call('/api/trust', { method: 'POST', json: {} })).status, 200);
    assert.equal((await call('/api/open', { method: 'POST', json: { path: file } })).status, 200);
    assert.equal((await render()).data.code, 'REPORT_TRUST');
  });

  test('trust is kept for this file until another program changes it', async () => {
    const file = await open(design(text(write())));
    assert.equal((await render()).status, 409);
    assert.equal((await call('/api/trust', { method: 'POST', json: {} })).status, 200);
    assert.equal((await render()).status, 200);
    assert.ok(existsSync(victim));
    const reopen = () => call('/api/open', { method: 'POST', json: { path: file } });
    await reopen();
    assert.equal((await render()).status, 200);
    appendFileSync(file, '\n<!-- changed -->\n');
    await reopen();
    assert.equal((await render()).data.code, 'REPORT_TRUST');
  });
});
