// XML files as a data source. The kind of BIRT 2.1 is renamed by BIRT when it opens: without the module of the new kind, saving lost the address.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startTestStack } from './_harness.mjs';

const OLD = 'org.eclipse.birt.report.data.oda.xml';
const NEW = 'org.eclipse.datatools.enablement.oda.xml';
const source = (kind, file) => `<oda-data-source extensionID="${kind}" name="Fruit" id="20"><property name="FILELIST">${file}</property></oda-data-source>`;
const set = (kind) => `<oda-data-set extensionID="${kind}.dataSet" name="Set" id="21">
        <list-property name="resultSet"><structure><property name="position">1</property><property name="name">NAME</property><property name="nativeName">NAME</property><property name="dataType">string</property></structure></list-property>
        <property name="dataSource">Fruit</property><xml-property name="queryText"><![CDATA[table0#-TNAME-#table0#:#[/list/fruit]#:#{NAME;STRING;/@name}]]></xml-property></oda-data-set>`;
const design = (sources, sets, more = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">${more}
    <data-sources>${sources}</data-sources><data-sets>${sets}</data-sets>
    <page-setup><simple-master-page name="Page" id="2"/></page-setup>
    <body><table id="30"><property name="dataSet">Set</property>
        <list-property name="boundDataColumns"><structure><property name="name">NAME</property><expression name="expression" type="javascript">dataSetRow["NAME"]</expression><property name="dataType">string</property></structure></list-property>
        <column id="31"/><detail><row id="32"><cell id="33"><data id="34"><property name="resultSetColumn">NAME</property></data></cell></row></detail></table></body>
</report>`;

describe('XML data sources', () => {
  let stack;
  let dir;
  let fruit;
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-xml-')));
    fruit = path.join(dir, 'fruit.xml');
    writeFileSync(fruit, '<?xml version="1.0"?><list><fruit name="Pomme"/><fruit name="Cerise"/></list>');
    stack = await startTestStack({ daemonPort: 4280, bridgePort: 4281 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  async function draw(xml) {
    const file = path.join(dir, 'fruit.rptdesign');
    writeFileSync(file, xml);
    assert.equal((await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } })).status, 200);
    const kept = (await (await stack.bridgeFetch('/api/report')).json()).xml;
    const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML', params: {} } });
    return { kept, page: await res.text() };
  }

  for (const [name, kind] of [['the kind of today', NEW], ['the kind of BIRT 2.1', OLD]]) {
    test(`${name} is read, and keeps its address`, async () => {
      const { kept, page } = await draw(design(source(kind, fruit), set(kind)));
      assert.ok(kept.includes(`<property name="FILELIST">${fruit}</property>`), kept.slice(0, 900));
      assert.match(page, /Pomme[\s\S]*Cerise/);
    });
  }

  test('one that comes from a library is read too', async () => {
    writeFileSync(path.join(dir, 'shared.rptlibrary'), `<?xml version="1.0" encoding="UTF-8"?>
<library xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.2" id="1"><data-sources>${source(OLD, fruit)}</data-sources><data-sets>${set(OLD)}</data-sets></library>`);
    const libraries = '<list-property name="libraries"><structure><property name="fileName">shared.rptlibrary</property><property name="namespace">shared</property></structure></list-property>';
    const { page } = await draw(design('', `<oda-data-set extensionID="${OLD}.dataSet" name="Set" id="21" extends="shared.Set"/>`, libraries));
    assert.match(page, /Pomme[\s\S]*Cerise/);
  });
});
