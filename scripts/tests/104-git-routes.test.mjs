import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

describe('Git from the page', () => {
  const SECRET = 'c2VjcmV0MTIz';
  let stack;
  let base;
  let work;
  let report;
  let env;
  const answers = [];

  const git = (...args) => execFileSync('git', args, { cwd: work, encoding: 'utf8', stdio: 'pipe', env });
  const commits = () => Number(git('rev-list', '--count', '--all'));
  const call = async (url, { method = 'POST', json = {}, meant = report, headers = {} } = {}) => {
    const res = await stack.bridgeFetch(url, { method, ...(method === 'GET' ? {} : { json, headers: { 'X-Birt-Report': encodeURIComponent(meant), ...headers } }) });
    const text = await res.text();
    answers.push(text);
    return { status: res.status, ...JSON.parse(text) };
  };
  const state = async () => call(`/api/versions/git/state?report=${encodeURIComponent(report)}`, { method: 'GET' });
  const commit = (more = {}, options = {}) => call('/api/versions/git/commit', { json: { message: 'A change', ...more }, ...options });
  const setText = (value) => call('/api/element/19/property', { json: { name: 'text', value } });
  const save = async () => assert.equal((await call('/api/save')).status, 200);
  const code = ({ status, code: name }) => [status, name];

  before(async () => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'birt-git-routes-')));
    const home = path.join(base, 'home');
    work = path.join(base, 'work');
    fs.mkdirSync(home);
    fs.mkdirSync(work);
    fs.writeFileSync(path.join(home, '.gitconfig'), '[user]\nname = Marie\nemail = marie@example.test\n');
    const bridgeEnv = { HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1' };
    env = { ...process.env, ...bridgeEnv };
    report = path.join(work, 'facture.rptdesign');
    fs.writeFileSync(report, `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Main" id="7"><property name="odaUser">sa</property></oda-data-source></data-sources>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label id="19"><text-property name="text">Title</text-property></label></body>
</report>`);
    fs.writeFileSync(path.join(work, 'other.txt'), 'x');
    stack = await startTestStack({ daemonPort: 4804, bridgePort: 4805, bridgeEnv });
    assert.equal((await call('/api/open', { json: { path: report } })).status, 200);
  });
  after(async () => {
    await stack?.stop();
    fs.rmSync(base, { recursive: true, force: true });
  });

  test('start, then a first commit of this report only', async () => {
    assert.deepEqual((({ repository, folder, canStart }) => ({ repository, folder, canStart }))(await state()), { repository: null, folder: work, canStart: true });
    assert.deepEqual(code(await commit()), [409, 'NO_REPOSITORY']);
    const started = await call('/api/versions/git/start');
    assert.deepEqual([started.status, started.root], [200, work]);
    assert.deepEqual(code(await call('/api/versions/git/start')), [409, 'ALREADY_GIT']);
    const seen = await state();
    assert.deepEqual([seen.state, seen.summary, seen.secrets, seen.blocked, 'last' in seen], ['new', null, [], null, false]);
    const made = await commit({ message: 'First' });
    assert.deepEqual([made.status, made.subject], [200, 'First']);
    assert.equal(git('log', '--format=%H %an').trim(), `${made.id} Marie`);
    assert.equal(git('show', '--format=', '--name-only').trim(), 'facture.rptdesign');
    assert.equal((await state()).blocked, 'UNCHANGED');
    assert.deepEqual(code(await commit()), [409, 'UNCHANGED']);
  });

  test('what is not saved, or meant for another report, or changed by another program', async () => {
    await setText('Second');
    const seen = await state();
    assert.equal(seen.summary.changed.items[0].name, 'Second');
    assert.deepEqual(code(await commit()), [409, 'UNSAVED']);
    await save();
    assert.deepEqual(code(await commit({}, { meant: path.join(work, 'other.rptdesign') })), [409, 'REPORT_CHANGED']);
    const mine = fs.readFileSync(report);
    fs.appendFileSync(report, '\n<!-- another program -->');
    assert.deepEqual(code(await commit()), [409, 'FILE_CHANGED']);
    assert.equal(commits(), 1);
    fs.writeFileSync(report, mine);
    assert.equal((await commit()).status, 200);
    assert.equal(commits(), 2);
  });

  test('the key of the AI opens none of it', async () => {
    const [{ id }] = (await call(`/api/versions/git?report=${encodeURIComponent(report)}`, { method: 'GET' })).commits;
    for (const action of ['commit', 'start', `${id}/restore`]) {
      const refused = await call(`/api/versions/git/${action}`, { json: { message: 'x' }, headers: { 'x-birt-ai-key': 'x' } });
      assert.equal(refused.status, 401, action);
      const outside = await fetch(`${stack.bridgeUrl}/api/versions/git/${action}`, { method: 'POST', headers: { ...stack.bridgeAuth(), Origin: 'https://evil.example' }, body: '{}' });
      assert.equal(outside.status, 403, action);
    }
    assert.equal(commits(), 2);
  });

  test('a password asks first, once, and its value never leaves', async () => {
    const withPassword = async (value) => {
      const { xml } = await call('/api/report', { method: 'GET' });
      answers.pop(); // The text of the report itself
      const next = xml.replace(/\s*<encrypted-property name="odaPassword"[\s\S]*?<\/encrypted-property>/, '')
        .replace('</oda-data-source>', `<encrypted-property name="odaPassword" encryptionID="base64">${value}</encrypted-property></oda-data-source>`);
      assert.equal((await call('/api/xml', { json: { xml: next, report } })).status, 200);
      answers.pop();
      await save();
      answers.pop();
    };
    await withPassword(SECRET);
    fs.writeFileSync(path.join(work, '.git', 'hooks', 'pre-commit'), `#!/bin/sh\nsed 's/<[^>]*>/ /g' facture.rptdesign\nexit 1\n`, { mode: 0o755 });
    assert.deepEqual((await state()).secrets, ['Main']);
    const asked = await commit();
    assert.deepEqual([...code(asked), asked.secrets], [409, 'ASK_SECRETS', ['Main']]);
    // The other question comes after, and one yes is not the other
    const programs = await commit({ allowSecrets: true });
    assert.deepEqual([...code(programs), programs.programs], [409, 'ASK_PROGRAMS', ['pre-commit']]);
    assert.deepEqual(code(await commit({ allowPrograms: true })), [409, 'ASK_SECRETS']);
    const refused = await commit({ allowSecrets: true, allowPrograms: true });
    assert.deepEqual(code(refused), [409, 'REFUSED']);
    assert.match(refused.said, /\*\*\*/);
    fs.rmSync(path.join(work, '.git', 'hooks', 'pre-commit'));
    assert.equal(commits(), 2);
    assert.equal((await commit({ allowSecrets: true })).status, 200);
    await setText('Third');
    await save();
    assert.deepEqual((await state()).secrets, []);
    assert.equal((await commit()).status, 200);
    // Another password at the same place is not in Git yet
    await withPassword('b3RoZXI0NTY=');
    assert.deepEqual(code(await commit()), [409, 'ASK_SECRETS']);
    assert.equal((await commit({ allowSecrets: true })).status, 200);
    const told = answers.filter((text) => !text.includes('"xml"')).join('\n');
    for (const value of [SECRET, 'b3RoZXI0NTY', 'secret123', 'other456']) assert.ok(!told.includes(value), value);
  });

  test('a commit that waits its turn does not take what was saved meanwhile', async () => {
    const file = path.join(work, '.git', 'hooks', 'pre-commit');
    const started = path.join(base, 'started');
    fs.writeFileSync(file, `#!/bin/sh\ntouch "${started}"\nsleep 2\n`, { mode: 0o755 });
    await setText('Fourth');
    await save();
    assert.deepEqual(code(await commit()), [409, 'ASK_PROGRAMS']);
    const first = commit({ message: 'First of two', allowPrograms: true });
    for (let i = 0; i < 60 && !fs.existsSync(started); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    const second = commit({ message: 'Second of two' });
    await new Promise((resolve) => setTimeout(resolve, 700));
    const { xml } = await call('/api/report', { method: 'GET' });
    const next = xml.replace(/(name="odaPassword"[^>]*>)[^<]*/, '$1bGF0ZXNlY3JldA==');
    assert.notEqual(next, xml);
    await call('/api/xml', { json: { xml: next, report } });
    await save();
    assert.equal((await first).status, 200);
    assert.deepEqual(code(await second), [409, 'FILE_CHANGED']);
    assert.ok(!git('log', '-p', '--all').includes('bGF0ZXNlY3JldA'));
    fs.rmSync(file);
    assert.equal((await commit({ allowSecrets: true })).status, 200);
  });

  test('going back to a commit keeps the state of now, and can be undone', async () => {
    const all = (await call(`/api/versions/git?report=${encodeURIComponent(report)}`, { method: 'GET' })).commits;
    const list = async () => (await call(`/api/versions?report=${encodeURIComponent(report)}`, { method: 'GET' })).versions;
    const kept = async () => (await list()).filter((v) => v.kind === 'restore').length;
    const onDisk = fs.readFileSync(report);
    await setText('Now');
    assert.equal(await kept(), 0);
    assert.deepEqual(code(await call('/api/versions/git/HEAD/restore')), [409, 'GONE']);
    assert.equal(await kept(), 0);
    const back = await call(`/api/versions/git/${all.at(-1).id}/restore`);
    assert.equal(back.status, 200, back.error);
    assert.ok(back.xml.includes('Title'));
    assert.equal(await kept(), 1);
    assert.equal((await call('/api/xml', { json: { xml: back.xml, report } })).canUndo, true);
    assert.deepEqual(fs.readFileSync(report), onDisk);
    await call('/api/undo');
    const text = (await call('/api/element/19', { method: 'GET' })).properties.find((p) => p.name === 'text')?.value;
    assert.equal(text, 'Now');
  });
});
