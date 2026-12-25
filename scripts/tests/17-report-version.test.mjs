// A saved report keeps the version="..." of its file: an older BIRT, such as the one of Axelor, refuses a later one
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { AXELOR_INVOICE_REPORT, startTestStack } from './_harness.mjs';

const design = (version, { head = '', images = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design"${version && ` version="${version}"`} id="1">
    ${head}<property name="units">in</property>
    <page-setup>
        <simple-master-page name="Page" id="2"/>
    </page-setup>
    <body>
        <label name="Title" id="24">
            <text-property name="text">version="3.2.28"</text-property>
        </label>
    </body>
${images}</report>
`;
const WEBP = `    <list-property name="images"><structure><property name="name">a.webp</property>
<property name="type">image/webp</property><property name="data">UklGRg==</property></structure></list-property>\n`;
const EXCEL = '<property name="excelAutoFilter">true</property>';
const versionOf = (xml) => xml.match(/<report [^>]*? version="([^"]*)"/)?.[1];

describe('The version of a report file', () => {
  let stack;
  let dir;
  let file;
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-version-'));
    file = path.join(dir, 'report.rptdesign');
    stack = await startTestStack({ daemonPort: 4341, bridgePort: 4340 });
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const post = async (url, json = {}) => {
    const res = await stack.bridgeFetch(url, { method: 'POST', json });
    return { status: res.status, ...(await res.json()) };
  };
  const open = (xml) => {
    writeFileSync(file, xml);
    return post('/api/open', { path: file });
  };
  const rename = (value) => post('/api/element/24/property', { name: 'text', value });
  const onDisk = (at = file) => versionOf(readFileSync(at, 'utf8'));
  const save = async (options) => {
    const res = await post('/api/save', options);
    assert.equal(res.status, 200, res.error);
  };

  for (const version of ['3.2.23', '3.2.24', '3.2.26', '3.2.27', '3.2.28']) {
    test(`${version} stays after save, "save as", typed XML, undo and redo`, async () => {
      assert.equal(versionOf((await open(design(version))).xml), version);
      await save();
      assert.equal(readFileSync(file, 'utf8').trimEnd(), design(version).trimEnd(), 'nothing else changes');

      await rename('one');
      await save();
      assert.equal(onDisk(), version);

      // An AI, or a paste, may bring the version of another file
      const typed = await post('/api/xml', { xml: design(version === '3.2.28' ? '3.2.23' : '3.2.28') });
      assert.equal(versionOf(typed.xml), version);
      await save();
      assert.equal(onDisk(), version);
      for (const step of ['/api/undo', '/api/redo']) {
        assert.equal(versionOf((await post(step)).xml), version);
        await save();
        assert.equal(onDisk(), version);
      }

      const other = path.join(dir, `other-${version}.rptdesign`);
      await save({ path: other });
      assert.equal(onDisk(other), version);
      await rename('two');
      await save();
      assert.equal(onDisk(other), version);
    });
  }

  test('what an older BIRT refuses is not saved without agreement', async () => {
    await open(design('3.2.27'));
    const before = readFileSync(file, 'utf8');
    await post('/api/xml', { xml: design('3.2.27', { images: WEBP }) });
    for (const version of [undefined, 'keep']) {
      const refused = await post('/api/save', { version });
      assert.deepEqual([refused.status, refused.code], [409, 'VERSION']);
      assert.deepEqual(refused.detail, { from: '3.2.27', to: '3.2.28', birt: '4.26', features: ['image/webp'], keepable: false });
    }
    assert.equal(readFileSync(file, 'utf8'), before);

    await save({ version: 'raise' });
    assert.equal(onDisk(), '3.2.28');
    await rename('later');
    await save();
    assert.equal(onDisk(), '3.2.28', 'asked once');

    await post('/api/xml', { xml: design('3.2.27') });
    await save();
    assert.equal(onDisk(), '3.2.27', 'the reason is gone');
  });

  test('what an older BIRT ignores can keep the version', async () => {
    await open(design('3.2.23'));
    await post('/api/element/1/property', { name: 'excelAutoFilter', value: true });
    const refused = await post('/api/save');
    assert.deepEqual(refused.detail, { from: '3.2.23', to: '3.2.26', birt: '4.17', features: ['excelAutoFilter'], keepable: true });
    await save({ version: 'keep' });
    assert.equal(onDisk(), '3.2.23');
    await rename('later');
    await save();
    assert.equal(onDisk(), '3.2.23', 'asked once');
    await save({ version: 'raise' });
    assert.equal(onDisk(), '3.2.26', 'no later than needed');
  });

  test('what was in the file when it was opened asks nothing', async () => {
    await open(design('3.2.23', { head: EXCEL }));
    await rename('one');
    await save();
    assert.equal(onDisk(), '3.2.23');
  });

  for (const version of ['3.2.15', '']) {
    test(`a file too old to be written as it was (${version || 'no version'}) asks first`, async () => {
      await open(design(version));
      const refused = await post('/api/save');
      assert.deepEqual(refused.detail, { from: version, to: '3.2.23', birt: '4.2', features: [], keepable: false });
      await save({ version: 'raise' });
      assert.equal(onDisk(), '3.2.23');
      await save();
    });
  }

  test('an Axelor report is saved byte for byte', { skip: !existsSync(AXELOR_INVOICE_REPORT) }, async () => {
    copyFileSync(AXELOR_INVOICE_REPORT, file);
    await post('/api/open', { path: file });
    await save();
    assert.ok(readFileSync(file).equals(readFileSync(AXELOR_INVOICE_REPORT)));
  });
});
