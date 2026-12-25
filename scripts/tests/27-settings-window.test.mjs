import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import './_harness.mjs';

const { readAiSettings, readInstructions, readUsage, recordUsage, saveAiSettings, saveInstructions } = await import('../../server/studio-home.mjs');
const { buildPrompt } = await import('../../server/ai-plan.mjs');

describe('Instructions and usage', () => {
  let dir;
  let file;
  before(() => { dir = mkdtempSync(path.join(os.tmpdir(), 'birt-usage-')); file = path.join(dir, 'settings.json'); });
  after(() => rmSync(dir, { recursive: true, force: true }));

  test('instructions are kept when a permission changes, and the reverse', () => {
    saveAiSettings({ reportLevel: 'apply' }, file);
    saveInstructions('  Dates en jj/mm/aaaa ', file);
    assert.equal(readInstructions(file), 'Dates en jj/mm/aaaa');
    assert.equal(readAiSettings(file).reportLevel, 'apply');
    saveAiSettings({ reportLevel: 'ask' }, file);
    assert.equal(readInstructions(file), 'Dates en jj/mm/aaaa');
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.throws(() => saveInstructions('x'.repeat(4001), file));
    assert.throws(() => saveInstructions({}, file));
  });

  test('saving instructions over a damaged file gives no more rights', () => {
    writeFileSync(file, '{');
    saveInstructions('Bonjour', file);
    assert.equal(readAiSettings(file).reportLevel, 'read');
    assert.equal(readInstructions(file), 'Bonjour');
  });

  test('the instructions go with the request, in report and help modes', () => {
    for (const mode of ['report', 'help']) {
      const args = { mode, lang: 'fr', message: 'Salut', root: process.cwd(), port: 1 };
      assert.match(buildPrompt({ ...args, wishes: 'Dates courtes' }), /Standing instructions[^]*Dates courtes[^]*User request: Salut/);
      assert.doesNotMatch(buildPrompt(args), /Standing instructions/);
    }
  });

  test('messages and changes of the last 7 days, without any text', () => {
    const usage = path.join(dir, 'usage.json');
    const at = (day) => new Date(2026, 11, day, 23, 30);
    recordUsage('claude', 5, usage, at(18));
    recordUsage('claude', 2, usage, at(19));
    recordUsage('claude', 1, usage, at(25));
    recordUsage('mistral', 0, usage, at(25));
    assert.deepEqual(readUsage(7, usage, at(25)), { claude: { messages: 2, changes: 3 }, mistral: { messages: 1, changes: 0 } });
    recordUsage('claude', 0, usage, new Date(2027, 5, 1));
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(usage, 'utf8')).days), ['2027-06-01']);
    writeFileSync(usage, '{');
    assert.deepEqual(readUsage(7, usage, at(25)), {});
  });
});
