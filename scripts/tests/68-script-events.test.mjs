// The Scripts tab says when each event runs, and shows the events that hold code first.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { codeFirst, firstLine, scriptOwner } from '../../web/src/lib/script-events.ts';
import { startTestStack } from './_harness.mjs';

// The labels import other files without their extension, as the app does
registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { getMessages } = await import('../../web/src/i18n.ts');

const REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
    <parameters><scalar-parameter name="P" id="10"/></parameters>
    <data-sources><script-data-source name="Src" id="20"/><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Db" id="22"/></data-sources>
    <data-sets>
        <script-data-set name="Rows" id="21"><property name="dataSource">Src</property></script-data-set>
        <oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="Sales" id="23">
            <method name="onFetch"><![CDATA[

  count++;
]]></method>
            <property name="dataSource">Db</property><xml-property name="queryText"><![CDATA[select 1]]></xml-property>
        </oda-data-set>
        <script-data-set name="Fetched" id="24"><method name="fetch"><![CDATA[return false;]]></method><property name="dataSource">Src</property></script-data-set>
        <script-data-set name="Blank" id="25"><method name="open"><![CDATA[  ]]></method><property name="dataSource">Src</property></script-data-set>
    </data-sets>
    <page-setup><simple-master-page name="Page" id="2"/></page-setup>
    <body>
        <label id="30"/><text id="31"/><text-data id="32"/><image id="33"/><list id="34"/>
        <grid id="35"><column id="36"/><row id="37"><cell id="38"/></row></grid>
        <table id="39"><column id="40"/><group id="41"/><detail><row id="42"><cell id="43"><data id="44"/></cell></row></detail></table>
        <extended-item extensionName="Crosstab" id="45"/>
    </body>
</report>`;

describe('script events', () => {
  let stack;
  let dir;
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-scripts-')));
    const file = path.join(dir, 'scripts.rptdesign');
    writeFileSync(file, REPORT);
    stack = await startTestStack({ daemonPort: 4680, bridgePort: 4681 });
    assert.equal((await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } })).status, 200);
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  const element = async (id) => (await stack.bridgeFetch(`/api/element/${id}`)).json();

  test('every event BIRT offers is explained in both languages', async () => {
    const seen = new Set();
    for (const id of [1, 2, 10, 20, 21, 22, 23, 30, 31, 32, 33, 34, 35, 37, 38, 39, 41, 42, 44, 45]) {
      const { type, scripts } = await element(id);
      assert.ok(scripts.length > 0, `${type} has events`);
      for (const { name } of scripts) {
        const owner = scriptOwner(type);
        seen.add(`${owner}.${name}`);
        for (const lang of ['en', 'fr']) assert.ok(getMessages(lang).scriptNotes[owner][name], `${lang}: ${type}.${name}`);
      }
    }
    const written = Object.entries(getMessages('en').scriptNotes).flatMap(([owner, notes]) => Object.keys(notes).map((name) => `${owner}.${name}`));
    assert.deepEqual(written.filter((key) => !seen.has(key)), [], 'no text for an event BIRT does not have');
  });

  test('a data set says whether any of its events has code', async () => {
    const { dataSets } = await (await stack.bridgeFetch('/api/report')).json();
    const flags = Object.fromEntries(dataSets.map((d) => [d.name, [d.hasScript, d.hasBeforeOpenScript]]));
    assert.deepEqual(flags, { Rows: [false, false], Sales: [true, false], Fetched: [true, false], Blank: [false, false] });
  });

  test('the events with code come first, with their first line', async () => {
    const { scripts } = await element(23);
    const rows = codeFirst(scripts);
    assert.equal(rows[0].name, 'onFetch');
    assert.equal(firstLine(rows[0].value), 'count++;');
    assert.equal(rows.length, 5);
    assert.equal(firstLine(' \n '), '');
  });
});
