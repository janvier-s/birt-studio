import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { clearLog, logEntries, logEvent, maskLog } from '../../web/src/lib/log.ts';
import { searchShortcuts } from '../../web/src/lib/shortcuts.ts';

describe('The log', () => {
  test('keeps the last 300 events, the newest first, and a repeated one once', () => {
    for (let i = 0; i < 310; i++) logEvent('info', `event ${i}`);
    logEvent('error', 'down');
    logEvent('error', 'down');
    assert.equal(logEntries().length, 300);
    assert.deepEqual(logEntries().slice(0, 2).map((e) => e.text), ['down', 'event 309']);
    clearLog();
    assert.equal(logEntries().length, 0);
  });
  test('an export hides what belongs to the user', () => {
    const text = maskLog('Cannot read /Users/me/Clients/Dupont SA/facture.rptdesign: "Dupont" at jdbc:postgresql://10.0.0.4:5432/prod for paul@dupont.fr, 0612345678. Query: SELECT name FROM client');
    for (const secret of ['Dupont', '/Users', 'postgresql', '10.0.0.4', 'paul', '0612345678', 'client']) assert.ok(!text.includes(secret), `${secret} in ${text}`);
    assert.match(text, /^Cannot read \[path\]/);
  });
});

test('shortcuts are found by action, without accents, and by key', () => {
  const rows = [{ label: 'Répéter', keys: 'Cmd+S' }, { label: 'Copier', keys: 'Cmd+C' }];
  assert.deepEqual(searchShortcuts(rows, 'repeter').map((r) => r.keys), ['Cmd+S']);
  assert.deepEqual(searchShortcuts(rows, 'ctrl+c').map((r) => r.keys), ['Cmd+C']);
  assert.equal(searchShortcuts(rows, '').length, 2);
});

describe('Storage', () => {
  let stack;
  before(async () => { stack = await startTestStack({ daemonPort: 4300, bridgePort: 4301 }); });
  after(() => stack?.stop());
  test('sizes only, never the content nor the keys', async () => {
    const text = await (await stack.bridgeFetch('/api/settings/storage')).text();
    const got = JSON.parse(text);
    assert.deepEqual(got.items.map((i) => i.name), ['settings', 'annotations', 'usage', 'trusted', 'repositories', 'connections', 'web', 'attachments', 'tools', 'voice', 'versions', 'fonts', 'templates']);
    for (const item of got.items) assert.deepEqual(Object.keys(item).sort(), ['bytes', 'count', 'name']);
    assert.ok(!/\.key|"run"/.test(text));
  });
});
