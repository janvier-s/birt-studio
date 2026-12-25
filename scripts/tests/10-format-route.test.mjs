import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <body>
    <label name="Title" id="24"><text-property name="text">T</text-property></label>
  </body>
</report>
`;

describe('POST /api/element/{id}/properties', () => {
  let stack;
  let dir;
  const xml = async () => (await (await stack.bridgeFetch('/api/report')).json()).xml;
  const post = async (url, json) => {
    const res = await stack.bridgeFetch(url, { method: 'POST', json });
    return { status: res.status, ...(await res.json()) };
  };

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-format-'));
    const file = path.join(dir, 'fixture.rptdesign');
    writeFileSync(file, FIXTURE);
    stack = await startTestStack({ daemonPort: 4258, bridgePort: 4259 });
    await post('/api/open', { path: file });
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test('several properties are one undo step', async () => {
    const res = await post('/api/element/24/properties', {
      changes: [{ name: 'borderBottomStyle', value: 'solid' }, { name: 'borderBottomWidth', value: '1pt' }, { name: 'color', value: '#0F766E' }],
    });
    assert.equal(res.status, 200, JSON.stringify(res));
    assert.equal(res.element.id, 24);
    for (const name of ['borderBottomStyle', 'borderBottomWidth', 'color']) assert.ok((await xml()).includes(`name="${name}"`), name);
    await post('/api/undo', {});
    assert.ok(!(await xml()).includes('borderBottom'));
    assert.ok(!(await xml()).includes('#0F766E'));
  });

  test('one refused value changes nothing', async () => {
    const before = await xml();
    for (const bad of [{ name: 'fontSize', value: 'very big indeed 12zz' }, { name: 'noSuchProperty', value: '1' }]) {
      const res = await post('/api/element/24/properties', { changes: [{ name: 'fontWeight', value: 'bold' }, bad] });
      assert.notEqual(res.status, 200, bad.name);
      assert.equal(await xml(), before);
    }
  });

  test('clear removes what was set', async () => {
    await post('/api/element/24/properties', { changes: [{ name: 'fontStyle', value: 'italic' }] });
    await post('/api/element/24/properties', { changes: [{ name: 'fontStyle', clear: true }] });
    assert.ok(!(await xml()).includes('fontStyle'));
  });
});
