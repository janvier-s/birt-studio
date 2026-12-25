import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startTestStack } from './_harness.mjs';
import { isOwnPrint } from '../../web/src/lib/print-pdf.ts';

const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-print-'));
const seen = path.join(dir, 'opened.txt');
const opener = path.join(dir, 'open.sh');
let stack;

before(async () => {
  writeFileSync(opener, `#!/bin/sh\nprintf '%s' "$1" > '${seen}'\n`);
  chmodSync(opener, 0o755);
  stack = await startTestStack({ daemonPort: 4316, bridgePort: 4317, bridgeEnv: { BIRT_OPEN_COMMAND: opener } });
});
after(async () => {
  await stack?.stop();
  rmSync(dir, { recursive: true, force: true });
});

test('a replaced print() is not trusted', () => {
  assert.equal(isOwnPrint(Math.max), true);
  assert.equal(isOwnPrint(() => {}), false);
  assert.equal(isOwnPrint(undefined), false);
});

test('the PDF opens in the system viewer, inside its own folder', async () => {
  const res = await stack.bridgeFetch('/api/open-pdf?name=' + encodeURIComponent('../../é tat'), { method: 'POST', body: '%PDF-1.4 x' });
  assert.deepEqual(await res.json(), { ok: true, opened: true });
  const file = readFileSync(seen, 'utf8');
  assert.match(path.dirname(file), /birt-studio-print-\d+$/);
  assert.equal(readFileSync(file, 'utf8'), '%PDF-1.4 x');
  rmSync(path.dirname(file), { recursive: true, force: true });
});

test('anything else than a PDF is refused, and so is another website', async () => {
  rmSync(seen, { force: true });
  assert.equal((await stack.bridgeFetch('/api/open-pdf', { method: 'POST', body: '#!/bin/sh' })).status, 400);
  assert.equal((await stack.bridgeFetch('/api/open-pdf', { method: 'POST', body: '%PDF-1', headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal(existsSync(seen), false);
});
