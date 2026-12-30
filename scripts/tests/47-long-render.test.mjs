// A long render: asked about while it runs, and stopped. No database: the data comes from scripts of the report,
// or from a small made-up driver that only knows how to wait.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ROOT_DIR, startTestStack } from './_harness.mjs';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const busy = (ms) => `var until = new Date().getTime() + ${ms}; while (new Date().getTime() < until) {}`;
const report = (data, rowScript = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  ${data}
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><table id="50"><property name="dataSet">D</property>
    <list-property name="boundDataColumns"><structure><property name="name">make</property><expression name="expression">dataSetRow["make"]</expression><property name="dataType">string</property></structure></list-property>
    <detail><row id="53"><cell id="54"><data id="55">${rowScript && `<method name="onCreate"><![CDATA[${rowScript}]]></method>`}<property name="resultSetColumn">make</property></data></cell></row></detail></table></body></report>`;
const HINTS = '<list-property name="resultSetHints"><structure><property name="position">1</property><property name="name">make</property><property name="dataType">string</property></structure></list-property>';
const scripted = ({ open = '', rows = 3, fetch = '' }) => `<data-sources><script-data-source name="S" id="10"/></data-sources>
  <data-sets><script-data-set name="D" id="11">${HINTS}<property name="dataSource">S</property>
    <method name="open"><![CDATA[n = 0; ${open}]]></method>
    <method name="fetch"><![CDATA[${fetch} if (n >= ${rows}) return false; row["make"] = "make " + (++n); return true;]]></method>
  </script-data-set></data-sets>`;

const DRIVER = `package slowtest;
import java.lang.reflect.*; import java.nio.file.*; import java.sql.*; import java.util.*; import java.util.concurrent.*;
public class SlowDriver implements Driver {
  static final CountDownLatch cancelled = new CountDownLatch(1);
  static { try { DriverManager.registerDriver(new SlowDriver()); } catch (SQLException e) { throw new RuntimeException(e); } }
  static void note(String what) { try { Files.writeString(Path.of(System.getenv("SLOW_DRIVER_LOG")), what + "\\n", StandardOpenOption.CREATE, StandardOpenOption.APPEND); } catch (java.io.IOException e) { } }
  static Object fake(Class<?> type) {
    return Proxy.newProxyInstance(SlowDriver.class.getClassLoader(), new Class<?>[] {type}, (self, m, args) -> {
      switch (m.getName()) {
        case "cancel": note("cancel"); cancelled.countDown(); return null;
        case "execute": case "executeQuery":
          note("execute");
          if (!cancelled.await(60, TimeUnit.SECONDS)) note("waited in vain");
          throw new SQLException("canceling statement due to user request");
        case "equals": return self == args[0];
        case "hashCode": return System.identityHashCode(self);
        case "toString": return "fake " + type.getSimpleName();
      }
      Class<?> r = m.getReturnType();
      if (r == boolean.class) return m.getName().equals("isValid");
      if (r == int.class) return 0;
      if (r == long.class) return 0L;
      if (r == String.class) return "fake";
      return r.isInterface() && r.getName().startsWith("java.sql.") ? fake(r) : null;
    });
  }
  public Connection connect(String url, Properties p) { return acceptsURL(url) ? (Connection) fake(Connection.class) : null; }
  public boolean acceptsURL(String url) { return url.startsWith("jdbc:slowtest:"); }
  public DriverPropertyInfo[] getPropertyInfo(String url, Properties p) { return new DriverPropertyInfo[0]; }
  public int getMajorVersion() { return 1; } public int getMinorVersion() { return 0; }
  public boolean jdbcCompliant() { return false; }
  public java.util.logging.Logger getParentLogger() { return null; }
}`;
const DATABASE = `<data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="S" id="10">
    <property name="odaDriverClass">slowtest.SlowDriver</property><property name="odaURL">jdbc:slowtest:x</property></oda-data-source></data-sources>
  <data-sets><oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="D" id="11">${HINTS}
    <property name="dataSource">S</property><xml-property name="queryText"><![CDATA[select make from cars]]></xml-property></oda-data-set></data-sets>`;

describe('Long renders', () => {
  let stack;
  let dir;
  let n = 0;
  const post = async (route, json) => {
    const res = await stack.bridgeFetch(route, { method: 'POST', json: json ?? {} });
    const text = await res.text();
    return { status: res.status, text, json: () => JSON.parse(text) };
  };
  const status = async (id) => (await stack.bridgeFetch(`/api/render/status?id=${id}`)).json();
  const stop = async (id) => (await post('/api/render/stop', { id })).json();
  /** Opens the report, and gives a function that renders it */
  async function open(xml) {
    const file = path.join(dir, `r${++n}.rptdesign`);
    writeFileSync(file, xml);
    assert.equal((await post('/api/open', { path: file })).status, 200);
    assert.equal((await post('/api/trust')).status, 200);
    return (id, format = 'PDF') => post('/api/render', { format, renderId: id });
  }
  /** Asks until the answer fits, and fails when it never does */
  async function until(id, fits, limit = 15_000) {
    const end = Date.now() + limit;
    let last;
    while (Date.now() < end) {
      last = await status(id);
      if (fits(last)) return last;
      await wait(40);
    }
    assert.fail(`${id} never came to it: ${JSON.stringify(last)}`);
  }
  async function stopped(rendering, since, limit = 5_000) {
    const res = await rendering;
    assert.equal(res.status, 409, res.text.slice(0, 200));
    assert.equal(res.json().code, 'RENDER_STOPPED');
    assert.ok(Date.now() - since < limit, `stopped after ${Date.now() - since} ms`);
  }

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-long-')));
    const build = path.join(dir, 'build');
    cpSync(process.env.BIRT_DAEMON_BUILD ?? path.join(ROOT_DIR, 'daemon', 'build'), build, { recursive: true });
    mkdirSync(path.join(dir, 'src'));
    writeFileSync(path.join(dir, 'src', 'SlowDriver.java'), DRIVER);
    const find = (pattern) => execFileSync('find', ['/Applications/Eclipse Java.app/Contents/Eclipse/plugins', '-maxdepth', '4', '-path', pattern, '-type', 'f'], { encoding: 'utf8' }).split('\n')[0];
    execFileSync(process.env.BIRT_JAVA || find('*justj*/jre/bin/java'), ['-jar', process.env.BIRT_ECJ || find('*org.eclipse.jdt.core.compiler.batch_*.jar'), '-21', '-nowarn', '-d', build, path.join(dir, 'src', 'SlowDriver.java')]);
    const env = { BIRT_DAEMON_BUILD: process.env.BIRT_DAEMON_BUILD, SLOW_DRIVER_LOG: process.env.SLOW_DRIVER_LOG };
    Object.assign(process.env, { BIRT_DAEMON_BUILD: build, SLOW_DRIVER_LOG: path.join(dir, 'driver.log') });
    try {
      stack = await startTestStack({ daemonPort: 4288, bridgePort: 4289 });
    } finally {
      for (const [name, value] of Object.entries(env)) value === undefined ? delete process.env[name] : (process.env[name] = value);
    }
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('an id that nobody knows is not running, and there is nothing to stop', async () => {
    assert.deepEqual(await status('nobody'), { running: false, seconds: 0, phase: null, page: null });
    assert.deepEqual(await stop('nobody'), { stopped: false });
    assert.deepEqual((await post('/api/render/stop')).json(), { stopped: false });
  });

  test('the status tells the data, then the pages, then the end', async () => {
    const render = await open(report(scripted({ open: busy(1500), rows: 150 }), busy(12)));
    let over = false;
    const rendering = render('told').finally(() => (over = true));
    const seen = [];
    let slowest = 0;
    while (!over) {
      const asked = Date.now();
      const now = await status('told');
      slowest = Math.max(slowest, Date.now() - asked);
      if (now.running) seen.push(now);
      await wait(40);
    }
    const res = await rendering;
    assert.equal(res.status, 200, res.text.slice(0, 200));
    assert.ok(slowest < 1000, `an answer took ${slowest} ms`);
    const first = (fits) => seen.findIndex(fits);
    const data = first((s) => s.phase === 'data');
    const layout = first((s) => s.phase === 'layout');
    assert.ok(data >= 0 && layout > data, `data ${data}, layout ${layout}`);
    const pages = seen.map((s) => s.page ?? 0);
    assert.equal(pages[data], 0);
    assert.ok(Math.max(...pages) >= 2, `pages ${Math.max(...pages)}`);
    assert.deepEqual(pages, [...pages].sort((a, b) => a - b));
    assert.ok(seen.at(-1).seconds >= 2, `${seen.at(-1).seconds} s`);
    for (const s of seen) assert.ok([null, 'waiting', 'run', 'data', 'layout', 'output'].includes(s.phase), s.phase);
    assert.deepEqual(await status('told'), { running: false, seconds: 0, phase: null, page: null });
    assert.deepEqual(await stop('told'), { stopped: false });
  });

  for (const format of ['PDF', 'HTML']) {
    test(`${format}: a script that never ends is stopped`, async () => {
      const render = await open(report(scripted({ open: 'while (true) {}' })));
      const rendering = render('endless', format);
      await until('endless', (s) => s.phase === 'data');
      const since = Date.now();
      assert.deepEqual(await stop('endless'), { stopped: true });
      await stopped(rendering, since);
      assert.equal((await status('endless')).running, false);
      assert.deepEqual(await stop('endless'), { stopped: false });
    });

    test(`${format}: rows that never end are stopped`, async () => {
      const render = await open(report(scripted({ rows: 1e9 })));
      const rendering = render('rows', format);
      await until('rows', (s) => (format === 'PDF' ? s.page > 2 : s.seconds >= 1));
      const since = Date.now();
      assert.deepEqual(await stop('rows'), { stopped: true });
      await stopped(rendering, since);
    });
  }

  test('a render that waits for its turn is stopped too, and stopping gives the places back', async () => {
    const render = await open(report(scripted({ open: 'while (true) {}' })));
    const ids = ['p1', 'p2', 'p3', 'p4'];
    const all = ids.map((id) => render(id));
    for (const id of ids) await until(id, (s) => s.phase === 'data');
    const fifth = render('p5');
    await until('p5', (s) => s.running);
    await wait(500);
    assert.equal((await status('p5')).phase, 'waiting');
    let since = Date.now();
    assert.deepEqual(await stop('p5'), { stopped: true });
    await stopped(fifth, since, 1500);
    since = Date.now();
    for (const id of ids) assert.deepEqual(await stop(id), { stopped: true });
    for (const one of all) await stopped(one, since);
    const quick = await open(report(scripted({})));
    since = Date.now();
    assert.equal((await quick('after')).status, 200);
    assert.ok(Date.now() - since < 5000, 'the places were not given back');
  });

  test('the running query of a database is cancelled', async () => {
    const render = await open(report(DATABASE));
    const rendering = render('query');
    await until('query', (s) => s.phase === 'data');
    const log = () => { try { return readFileSync(path.join(dir, 'driver.log'), 'utf8').trim().split('\n'); } catch { return []; } };
    for (let i = 0; i < 100 && !log().includes('execute'); i++) await wait(50);
    assert.deepEqual(log(), ['execute']);
    const since = Date.now();
    assert.deepEqual(await stop('query'), { stopped: true });
    await stopped(rendering, since);
    assert.ok(log().includes('cancel'), log().join(', '));
  });

  test('while the finished file is sent it says so, and it is too late to stop', async () => {
    await open(report(scripted({ rows: 20_000 })));
    // Straight from the engine, and not read yet: the bridge would take the whole file at once
    const res = await stack.daemonFetch('/api/render', { method: 'POST', json: { format: 'HTML', renderId: 'big' } });
    assert.equal(res.status, 200);
    assert.deepEqual([(await status('big')).running, (await status('big')).phase], [true, 'output']);
    assert.deepEqual(await stop('big'), { stopped: false });
    assert.match(await res.text(), /make 20000/);
    await until('big', (s) => !s.running);
  });

  test('without an id a render works as before, and two at once cannot share an id', async () => {
    const quick = await open(report(scripted({})));
    assert.equal((await quick(undefined, 'HTML')).status, 200);
    const render = await open(report(scripted({ open: 'while (true) {}' })));
    const rendering = render('twice');
    await until('twice', (s) => s.phase === 'data');
    assert.equal((await render('twice')).status, 400);
    assert.equal((await status('twice')).running, true);
    const since = Date.now();
    await stop('twice');
    await stopped(rendering, since);
  });
});
