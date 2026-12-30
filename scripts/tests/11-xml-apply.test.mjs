import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <body>
    <label name="Title" id="24"><text-property name="text">T</text-property></label>
  </body>
</report>
`;
const TYPED = FIXTURE.replace('>T<', '>Typed<');

describe('POST /api/xml', () => {
  let stack;
  let dir;
  let file;
  const post = async (url, json = {}) => {
    const res = await stack.bridgeFetch(url, { method: 'POST', json });
    return { status: res.status, ...(await res.json()) };
  };

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-xml-'));
    file = path.join(dir, 'fixture.rptdesign');
    writeFileSync(file, FIXTURE);
    stack = await startTestStack({ daemonPort: 4260, bridgePort: 4261 });
  });
  beforeEach(() => post('/api/open', { path: file }));
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test('is undone and redone', async () => {
    await post('/api/xml', { xml: TYPED });
    const undone = await post('/api/undo');
    assert.ok(!undone.xml.includes('Typed'));
    assert.equal(undone.canRedo, true);
    assert.ok((await post('/api/redo')).xml.includes('Typed'));
  });

  test('cannot be redone over a later edit', async () => {
    await post('/api/xml', { xml: TYPED });
    await post('/api/undo');
    const { report } = await post('/api/element/24/property', { name: 'color', value: '#0F766E' });
    assert.equal(report.canRedo, false);
    const after = await post('/api/redo');
    assert.ok(after.xml.includes('#0F766E'), 'the edit is still there');
    assert.ok(!after.xml.includes('Typed'));
  });

  test('an XML apply cannot replace a second tab’s edit after the first tab read the report', async () => {
    const read = async () => (await stack.bridgeFetch('/api/report')).json();
    const before = await read();
    const { report } = await post('/api/element/24/property', { name: 'text', value: 'Other tab' });
    const stale = await post('/api/xml', { report: file, xml: TYPED, baseRevision: before.revision });
    assert.deepEqual([stale.status, stale.code], [409, 'XML_CHANGED']);
    assert.equal((await read()).xml, report.xml);
    const fresh = await post('/api/xml', { report: file, xml: TYPED, baseRevision: report.revision });
    assert.equal(fresh.status, 200);
    assert.ok(fresh.revision && fresh.revision !== report.revision);
    assert.equal((await post('/api/save', { path: path.join(dir, 'copy.rptdesign') })).revision, fresh.revision);
  });

  test('is refused when it was typed for another report', async () => {
    const res = await post('/api/xml', { xml: TYPED, report: path.join(dir, 'other.rptdesign') });
    assert.equal(res.status, 400);
    const { xml } = await (await stack.bridgeFetch('/api/report')).json();
    assert.ok(!xml.includes('Typed'));
    assert.equal((await post('/api/xml', { xml: TYPED, report: file })).status, 200);
  });
});
