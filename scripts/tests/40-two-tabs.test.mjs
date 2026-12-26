// One report is open for all the tabs: a tab that shows another one must not change it
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { CLASSIC_MODELS_REPORT, startTestStack } from './_harness.mjs';

let stack;
let dir;
const send = (url, body, report) =>
  fetch(`${stack.bridgeUrl}${url}`, {
    method: 'POST',
    headers: { ...stack.bridgeAuth(), 'Content-Type': 'application/json', Origin: new URL(stack.bridgeUrl).origin, ...(report && { 'X-Birt-Report': encodeURIComponent(report) }) },
    body: JSON.stringify(body),
  });
before(async () => {
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-tabs-')));
  for (const name of ['été A.rptdesign', 'B.rptdesign']) copyFileSync(CLASSIC_MODELS_REPORT, path.join(dir, name));
  stack = await startTestStack({ daemonPort: 4294, bridgePort: 4295 });
});
after(async () => {
  await stack?.stop();
  rmSync(dir, { recursive: true, force: true });
});

test('the other tabs hear of an opened report, and their changes and saves are refused', async () => {
  const a = path.join(dir, 'été A.rptdesign');
  const b = path.join(dir, 'B.rptdesign');
  const events = (await fetch(`${stack.bridgeUrl}/api/events`, { headers: stack.bridgeAuth() })).body.pipeThrough(new TextDecoderStream()).getReader();
  const opened = await send('/api/open', { path: a });
  assert.equal(opened.status, 200);
  const property = `/api/element/${(await opened.json()).body[0].id}/property`;
  const label = { name: 'comments', value: 'from tab A' };
  assert.equal((await send(property, label, a)).status, 200);
  assert.equal((await send('/api/save', {}, a)).status, 200);
  assert.equal((await send('/api/open', { path: b })).status, 200);
  const untouched = readFileSync(b, 'utf8');
  for (const [url, body] of [[property, label], ['/api/close', { path: b }], ['/api/save', {}], ['/api/undo', {}]]) {
    const res = await send(url, body, a);
    assert.equal(res.status, 409, url);
    assert.equal((await res.json()).code, 'REPORT_CHANGED', url);
  }
  assert.equal(readFileSync(b, 'utf8'), untouched);
  assert.equal((await send(property, label, b)).status, 200);
  let heard = '';
  while ((heard.match(/event: report-opened/g) || []).length < 2) heard += (await events.read()).value;
  await events.cancel();
});
