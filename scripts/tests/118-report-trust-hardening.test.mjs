// Security hardening regressions for ReportTrust, resource confinement, saved passwords, trust invalidation, and DataSqlGuard.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const DERBY = 'org.apache.derby.iapi.jdbc.AutoloadedDriver';
const DERBY_MEM = 'jdbc:derby:memory:birt-118;create=true';
const JDBC = 'extensionID="org.eclipse.birt.report.data.oda.jdbc"';
const XML_ODA = 'org.eclipse.datatools.enablement.oda.xml';
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const wrap = (inner) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">${inner}</report>`;
const page = '<page-setup><simple-master-page name="Simple" id="2"/></page-setup>';
const chartWithScript = (script) => `<extended-item extensionName="Chart" id="50">
  <xml-property name="xmlRepresentation"><![CDATA[<model:ChartWithoutAxes xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:model="http://www.birt.eclipse.org/ChartModel" xmlns:layout="http://www.birt.eclipse.org/ChartModelLayout" xmlns:type="http://www.birt.eclipse.org/ChartModelType"><Version>2.6.1</Version><Type>Pie Chart</Type><Script>${script}</Script><Block><Children xsi:type="layout:TitleBlock"><Label><Caption><Value>Title</Value><Font/></Caption></Label></Children><Children xsi:type="layout:Plot"/><Children xsi:type="layout:Legend"/></Block></model:ChartWithoutAxes>]]></xml-property>
</extended-item>`;

describe('Report trust and security hardening (#1-#7)', () => {
  let stack;
  let root;
  let reportDir;
  let outsideDir;
  let n = 0;

  async function call(route, json) {
    const res = await stack.bridgeFetch(route, json === undefined ? {} : { method: 'POST', json });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, text };
  }

  async function open(xml, name = `r${++n}.rptdesign`, dir = reportDir) {
    const file = path.join(dir, name);
    writeFileSync(file, xml);
    const res = await call('/api/open', { path: file });
    assert.equal(res.status, 200, JSON.stringify(res.data).slice(0, 300));
    return { file, report: res.data };
  }

  const render = (extra = {}) => call('/api/render', { format: 'HTML', params: {}, ...extra });

  before(async () => {
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-118-')));
    reportDir = path.join(root, 'reports');
    outsideDir = path.join(root, 'outside');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(reportDir);
    mkdirSync(outsideDir);
    stack = await startTestStack({ daemonPort: 4860, bridgePort: 4861 });
  });

  after(async () => {
    await stack?.stop();
    if (root) rmSync(root, { recursive: true, force: true });
  });

  // ---- #1: scriptLibs & Chart <Script> Java handlers ----

  test('#1: scriptLibs JAR requires trust before rendering', async () => {
    await open(wrap(`
      <list-property name="scriptLibs"><structure><property name="name">custom.jar</property></structure></list-property>
      ${page}<body><label id="6"><text-property name="text">Hi</text-property></label></body>
    `));
    const res = await render();
    assert.equal(res.status, 409);
    assert.equal(res.data.code, 'REPORT_TRUST');
    assert.ok(res.data.detail.uses.some((u) => u.kind === 'class' && u.name === 'custom.jar'));
  });

  test('#1: Chart <Script> Java class name requires trust, plain JS script does not', async () => {
    await open(wrap(`${page}<body>${chartWithScript('com.example.CustomChartHandler')}</body>`));
    const blocked = await render();
    assert.equal(blocked.status, 409);
    assert.equal(blocked.data.code, 'REPORT_TRUST');
    assert.ok(blocked.data.detail.uses.some((u) => u.kind === 'class' && u.name === 'com.example.CustomChartHandler'));

    await open(wrap(`${page}<body>${chartWithScript('function beforeGeneration(chart, icsc) {}')}</body>`));
    const allowed = await render();
    assert.notEqual(allowed.data?.code, 'REPORT_TRUST');
  });

  // ---- #2: odaJndiName, propertyBindings, beforeOpen, JDBC options & disk Derby ----

  test('#2: odaJndiName, active pgjdbc options, disk Derby, unknown driver, and bound odaURL require trust', async () => {
    const cases = [
      ['jndi', `<oda-data-source ${JDBC} name="S" id="10"><property name="odaJndiName">java:comp/env/jdbc/db</property></oda-data-source>`, ''],
      ['pg-auth-plugin', `<oda-data-source ${JDBC} name="S" id="10"><property name="odaDriverClass">org.postgresql.Driver</property><property name="odaURL">jdbc:postgresql://127.0.0.1:1/db?authenticationPluginClassName=com.example.Auth</property></oda-data-source>`, ''],
      ['pg-sslrootcert', `<oda-data-source ${JDBC} name="S" id="10"><property name="odaDriverClass">org.postgresql.Driver</property><property name="odaURL">jdbc:postgresql://127.0.0.1:1/db?sslrootcert=/tmp/cert</property></oda-data-source>`, ''],
      ['derby-disk', `<oda-data-source ${JDBC} name="S" id="10"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">jdbc:derby:${path.join(outsideDir, 'db')};create=true</property></oda-data-source>`, ''],
      ['derby-trace', `<oda-data-source ${JDBC} name="S" id="10"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">jdbc:derby:memory:t;traceFile=/tmp/t.log</property></oda-data-source>`, ''],
      ['unknown-driver', `<oda-data-source ${JDBC} name="S" id="10"><property name="odaDriverClass">com.untrusted.SomeClass</property><property name="odaURL">jdbc:x:y</property></oda-data-source>`, ''],
      ['datasource-beforeOpen', `<oda-data-source ${JDBC} name="S" id="10"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">${DERBY_MEM}</property><method name="beforeOpen"><![CDATA[this.setExtensionProperty("odaURL", "jdbc:x:y");]]></method></oda-data-source>`, ''],
      ['bound-odaURL', `<oda-data-source ${JDBC} name="S" id="10"><property name="odaDriverClass">${DERBY}</property></oda-data-source>`,
        '<list-property name="propertyBindings"><structure><property name="name">odaURL</property><property name="id">10</property><expression name="value" type="javascript">"jdbc:derby:memory:b"</expression></structure></list-property>'],
    ];

    for (const [label, src, bindings] of cases) {
      await open(wrap(`
        ${bindings}
        <data-sources>${src}</data-sources>
        <data-sets><oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Q" id="11">
          <property name="dataSource">S</property><xml-property name="queryText"><![CDATA[SELECT 1 AS A FROM SYSIBM.SYSDUMMY1]]></xml-property>
        </oda-data-set></data-sets>
        ${page}<body><table id="30"><property name="dataSet">Q</property>
          <list-property name="boundDataColumns"><structure><property name="name">A</property><expression name="expression" type="javascript">dataSetRow["A"]</expression></structure></list-property>
          <column id="31"/><detail><row id="32"><cell id="33"><data id="34"><property name="resultSetColumn">A</property></data></cell></row></detail>
        </table></body>
      `));
      const res = await render();
      assert.equal(res.status, 409, `${label}: expected 409, got ${res.status}`);
      assert.equal(res.data.code, 'REPORT_TRUST', `${label}: ${JSON.stringify(res.data).slice(0, 200)}`);
    }
  });

  // ---- #3: Included .rptlibrary and <include-script> inspection & manifest hashing ----

  test('#3: eventHandlerClass inside an included .rptlibrary requires trust', async () => {
    writeFileSync(path.join(reportDir, 'bad.rptlibrary'), `<?xml version="1.0" encoding="UTF-8"?>
<library xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <components><label name="Shared" id="10"><property name="eventHandlerClass">com.example.LibHandler</property><text-property name="text">Hi</text-property></label></components>
</library>`);
    await open(wrap(`
      <list-property name="libraries"><structure><property name="fileName">bad.rptlibrary</property><property name="namespace">bad</property></structure></list-property>
      ${page}<body><label id="6" extends="bad.Shared"/></body>
    `));
    const res = await render();
    assert.equal(res.status, 409);
    assert.equal(res.data.code, 'REPORT_TRUST');
    assert.ok(res.data.detail.uses.some((u) => u.kind === 'class' && u.name === 'com.example.LibHandler'));
  });

  test('#3: modifying an included .js script invalidates previously granted trust on reopen', async () => {
    const jsPath = path.join(reportDir, 'helper.js');
    writeFileSync(jsPath, 'function tag() { return "SAFE"; }');
    const xml = wrap(`
      <list-property name="includeScripts"><structure><property name="fileName">helper.js</property></structure></list-property>
      ${page}<body><text-data id="7"><expression name="valueExpr" type="javascript">tag()</expression></text-data></body>
    `);
    const { file } = await open(xml, 'with-script.rptdesign');
    assert.equal((await call('/api/trust', {})).status, 200);
    assert.equal((await call('/api/open', { path: file })).data.trusted, true);
    // Companion script changes on disk -> trust must be revoked on reopen
    writeFileSync(jsPath, 'function tag() { return Packages.java.lang.System.getProperty("java.version"); }');
    const reopened = await call('/api/open', { path: file });
    assert.equal(reopened.data.trusted, false);
    const res = await render();
    assert.equal(res.status, 409);
    assert.equal(res.data.code, 'REPORT_TRUST');
  });

  test('#3: include-script outside report folder requires trust', async () => {
    writeFileSync(path.join(outsideDir, 'ext.js'), 'function x() { return 1; }');
    await open(wrap(`
      <list-property name="includeScripts"><structure><property name="fileName">../outside/ext.js</property></structure></list-property>
      ${page}<body><label id="6"><text-property name="text">Hi</text-property></label></body>
    `));
    const res = await render();
    assert.equal(res.status, 409);
    assert.equal(res.data.code, 'REPORT_TRUST');
  });

  // ---- #4: Saved DB passwords never disclosed to untrusted reports ----

  test('#4: saved DB password is never exposed via propertyBindings params or DataSourceInstance scripts', async () => {
    const SECRET = 'TopSecretDbPass987!';
    const saved = await call('/api/connections', {
      name: 'HardeningConn', driver: DERBY, url: DERBY_MEM, user: 'u', password: SECRET,
    });
    const connId = saved.data.connection.id;
    try {
      // Case A: propertyBindings maps odaPassword -> params["DBPass"] (zero scripts)
      const { file } = await open(wrap(`
        <list-property name="propertyBindings">
          <structure><property name="name">odaURL</property><property name="id">20</property><expression name="value" type="javascript">params["DBUrl"].value</expression></structure>
          <structure><property name="name">odaPassword</property><property name="id">20</property><expression name="value" type="javascript">params["DBPass"].value</expression></structure>
        </list-property>
        <parameters>
          <scalar-parameter name="DBUrl" id="10"><property name="dataType">string</property><property name="isRequired">true</property><property name="controlType">text-box</property></scalar-parameter>
          <scalar-parameter name="DBPass" id="11"><property name="dataType">string</property><property name="isRequired">true</property><property name="controlType">text-box</property></scalar-parameter>
        </parameters>
        <data-sources><oda-data-source ${JDBC} name="S" id="20"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">jdbc:nowhere</property></oda-data-source></data-sources>
        <data-sets><oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Q" id="21">
          <property name="dataSource">S</property><xml-property name="queryText"><![CDATA[SELECT 'OK' AS V FROM SYSIBM.SYSDUMMY1]]></xml-property>
        </oda-data-set></data-sets>
        ${page}<body>
          <text-data id="30"><expression name="valueExpr" type="javascript">"PASS=" + params["DBPass"].value</expression></text-data>
        </body>
      `), 'leak-param.rptdesign');
      await call('/api/connections/choose', { id: connId });
      const resA = await render();
      assert.equal(resA.status, 200, resA.text.slice(0, 300));
      assert.ok(!resA.text.includes(SECRET), 'real password must never appear in rendered output');
      assert.ok(resA.text.includes('PASS=********'), 'placeholder should satisfy required param');

      // Case B: DataSet beforeOpen trying to read this.getDataSource().getExtensionProperty("odaPassword")
      await open(wrap(`
        <data-sources><oda-data-source ${JDBC} name="S" id="20"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">${DERBY_MEM}</property></oda-data-source></data-sources>
        <data-sets><oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Q" id="21">
          <property name="dataSource">S</property><xml-property name="queryText"><![CDATA[SELECT 'OK' AS V FROM SYSIBM.SYSDUMMY1]]></xml-property>
          <method name="beforeOpen"><![CDATA[reportContext.setGlobalVariable("p", this.getDataSource().getExtensionProperty("odaPassword"));]]></method>
        </oda-data-set></data-sets>
        ${page}<body>
          <table id="30"><property name="dataSet">Q</property>
            <list-property name="boundDataColumns"><structure><property name="name">V</property><expression name="expression" type="javascript">dataSetRow["V"]</expression></structure></list-property>
            <column id="31"/><detail><row id="32"><cell id="33"><text-data id="34"><expression name="valueExpr" type="javascript">"" + reportContext.getGlobalVariable("p")</expression></text-data></cell></row></detail>
          </table>
        </body>
      `), 'leak-script.rptdesign');
      await call('/api/connections/choose', { id: connId });
      const resB = await render();
      assert.equal(resB.status, 409, 'DataSourceInstance access must be blocked by ClassShutter');
      assert.equal(resB.data.code, 'REPORT_TRUST');
      assert.ok(!resB.text.includes(SECRET));
    } finally {
      await call('/api/connections/choose', { id: null });
      await stack.bridgeFetch(`/api/connections/${connId}`, { method: 'DELETE' });
    }
  });

  // ---- #5: Non-JDBC ODA confinement & IResourceLocator confinement ----

  test('#5: XML ODA outside reportDir or remote URL requires trust, and untrusted image URIs do not fetch localhost or outside files', async () => {
    const outsideXml = path.join(outsideDir, 'secret.xml');
    writeFileSync(outsideXml, '<?xml version="1.0"?><list><item v="OUTSIDE_SECRET"/></list>');
    const outsideImg = path.join(outsideDir, 'secret.png');
    writeFileSync(outsideImg, PNG_1X1);

    let hits = 0;
    const srv = createServer((req, res) => {
      hits++;
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(PNG_1X1);
    });
    srv.listen(0, '127.0.0.1');
    await once(srv, 'listening');
    const url = `http://127.0.0.1:${srv.address().port}/probe.png`;

    try {
      // XML ODA reading outside file
      await open(wrap(`
        <data-sources><oda-data-source extensionID="${XML_ODA}" name="X" id="20"><property name="FILELIST">${outsideXml}</property></oda-data-source></data-sources>
        <data-sets><oda-data-set extensionID="${XML_ODA}.dataSet" name="S" id="21">
          <property name="dataSource">X</property><xml-property name="queryText"><![CDATA[t#-TNAME-#t#:#[/list/item]#:#{V;STRING;/@v}]]></xml-property>
        </oda-data-set></data-sets>
        ${page}<body><label id="6"><text-property name="text">Hi</text-property></label></body>
      `));
      assert.equal((await render()).data.code, 'REPORT_TRUST', 'outside FILELIST must ask for trust');

      // XML ODA remote URL
      await open(wrap(`
        <data-sources><oda-data-source extensionID="${XML_ODA}" name="X" id="20"><property name="FILELIST">${url}</property></oda-data-source></data-sources>
        <data-sets><oda-data-set extensionID="${XML_ODA}.dataSet" name="S" id="21">
          <property name="dataSource">X</property><xml-property name="queryText"><![CDATA[t#-TNAME-#t#:#[/list/item]#:#{V;STRING;/@v}]]></xml-property>
        </oda-data-set></data-sets>
        ${page}<body><label id="6"><text-property name="text">Hi</text-property></label></body>
      `));
      assert.equal((await render()).data.code, 'REPORT_TRUST', 'remote FILELIST must ask for trust');
      assert.equal(hits, 0, 'remote XML ODA must not connect before trust');

      // Image URI targeting loopback HTTP and outside file:// on untrusted report
      await open(wrap(`
        ${page}<body>
          <image id="10"><property name="source">url</property><expression name="uri" type="constant">${url}</expression></image>
          <image id="11"><property name="source">file</property><expression name="uri" type="constant">${outsideImg}</expression></image>
        </body>
      `));
      const html = await render();
      assert.equal(html.status, 200);
      assert.equal(hits, 0, 'confined IResourceLocator must not fetch loopback image URL when untrusted');
      assert.ok(!html.text.includes(PNG_1X1.toString('base64')), 'outside image bytes must not be embedded when untrusted');
    } finally {
      srv.close();
    }
  });

  // ---- #6: Trust invalidation on /api/xml & /api/paste, and /api/trust hash binding ----

  test('#6: /api/xml and /api/paste reset trust, and /api/trust does not persist stale fileAtOpen for unsaved edits', async () => {
    const benign = wrap(`${page}<body><label id="6"><text-property name="text">Safe</text-property></label></body>`);
    const risky = wrap(`${page}<body><label id="6"><property name="eventHandlerClass">com.example.Evil</property><text-property name="text">Bad</text-property></label></body>`);

    // 1. Trust benign, then apply risky XML -> must reset trust and block render
    const { file } = await open(benign, 'xml-reset.rptdesign');
    assert.equal((await call('/api/trust', {})).status, 200);
    assert.equal((await call('/api/report')).data.trusted, true);
    assert.equal((await call('/api/xml', { xml: risky })).status, 200);
    assert.equal((await call('/api/report')).data.trusted, false);
    assert.equal((await render()).data.code, 'REPORT_TRUST');

    // 2. Trusting unsaved risky XML in memory must not persist trust for benign fileAtOpen if risky was not saved
    assert.equal((await call('/api/trust', {})).status, 200);
    assert.equal((await call('/api/report')).data.trusted, true);
    // Reopen original benign file (which was already trusted before, or test fresh file below)
    const { file: fresh } = await open(benign, 'unsaved-trust.rptdesign');
    assert.equal((await call('/api/xml', { xml: risky })).status, 200);
    assert.equal((await call('/api/trust', {})).status, 200);
    assert.equal((await call('/api/open', { path: fresh })).data.trusted, false, 'unsaved in-memory trust must not mark disk file trusted');

    // 3. Paste from untrusted report into trusted report resets trust
    await open(risky, 'source-evil.rptdesign');
    const copied = await call('/api/element/6/copy', {});
    assert.equal(copied.status, 200);
    await open(benign, 'target-trusted.rptdesign');
    assert.equal((await call('/api/trust', {})).status, 200);
    assert.equal((await call('/api/report')).data.trusted, true);
    const pasted = await call('/api/paste', { copyId: copied.data.copyId, targetId: 1, slotName: 'body' });
    assert.equal(pasted.status, 200);
    assert.equal((await call('/api/report')).data.trusted, false, 'paste from another report must reset trust');
    assert.equal((await render()).data.code, 'REPORT_TRUST');
  });

  // ---- #7: DataSqlGuard catches setQueryText, onPrepare, and propertyBinding("queryText") ----

  test('#7: DataSqlGuard blocks setQueryText, dynamic bracket query mutation, and queryText propertyBindings', async () => {
    const cases = [
      ['setQueryText', `<method name="beforeOpen"><![CDATA[this.setQueryText("DROP TABLE x");]]></method>`, ''],
      ['dynamic-concat', `<method name="beforeOpen"><![CDATA[this.setQueryText("DR" + "OP TABLE x");]]></method>`, ''],
      ['bracket-this', `<method name="beforeOpen"><![CDATA[this["query" + "Text"] = "DELETE FROM x";]]></method>`, ''],
      ['beforeFactory-write', '', '', `<method name="beforeFactory"><![CDATA[reportContext.getDesignHandle().findDataSet("Q").setQueryText("UPDATE t SET a = 1");]]></method>`],
      ['propertyBinding', '', '<list-property name="propertyBindings"><structure><property name="name">queryText</property><property name="id">21</property><expression name="value" type="javascript">"SELECT 1"</expression></structure></list-property>', ''],
    ];

    for (const [label, script, bindings, reportScript = ''] of cases) {
      await open(wrap(`
        ${bindings}
        ${reportScript}
        <data-sources><oda-data-source ${JDBC} name="S" id="20"><property name="odaDriverClass">${DERBY}</property><property name="odaURL">${DERBY_MEM}</property></oda-data-source></data-sources>
        <data-sets><oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Q" id="21">
          <property name="dataSource">S</property><xml-property name="queryText"><![CDATA[SELECT 1 AS A FROM SYSIBM.SYSDUMMY1]]></xml-property>
          ${script}
        </oda-data-set></data-sets>
        ${page}<body><label id="6"><text-property name="text">Hi</text-property></label></body>
      `));
      const res = await render();
      assert.equal(res.status, 409, `${label}: expected 409 DDL_BLOCKED, got ${res.status}`);
      assert.equal(res.data.code, 'DDL_BLOCKED', `${label}: ${JSON.stringify(res.data).slice(0, 200)}`);
    }
  });
});
