import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

describe('Receiving and sending from the page', () => {
  let stack;
  let base;
  let work;
  let report;
  let env;
  const answers = [];

  const gitIn = (folder, ...args) => execFileSync('git', args, { cwd: path.join(base, folder), encoding: 'utf8', stdio: 'pipe', env });
  const git = (...args) => gitIn('mine', ...args);
  const call = async (url, { method = 'POST', json = {}, meant = report, headers = {} } = {}) => {
    const res = await stack.bridgeFetch(url, { method, ...(method === 'GET' ? {} : { json, headers: { 'X-Birt-Report': encodeURIComponent(meant), ...headers } }) });
    const text = await res.text();
    if (url.startsWith('/api/versions/git/')) answers.push(text);
    return { status: res.status, ...JSON.parse(text) };
  };
  const get = (address, more = {}) => call(`/api/versions/git/${address}?${new URLSearchParams({ report, ...more })}`, { method: 'GET' });
  const act = (action, json, options) => call(`/api/versions/git/${action}`, { json, ...options });
  const code = ({ status, code: name }) => [status, name];
  const setText = (value) => call('/api/element/19/property', { json: { name: 'text', value } });
  const save = async () => assert.equal((await call('/api/save')).status, 200);
  const design = (text, value = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Main" id="7"><property name="odaUser">sa</property>${value && `<encrypted-property name="odaPassword" encryptionID="base64">${Buffer.from(value).toString('base64')}</encrypted-property>`}</oda-data-source></data-sources>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label id="19"><text-property name="text">${text}</text-property></label></body>
</report>`;
  const commit = (folder, message, files) => {
    for (const [name, text] of Object.entries(files)) {
      const file = path.join(base, folder, name);
      if (text === null) fs.rmSync(file);
      else fs.writeFileSync(file, text);
    }
    gitIn(folder, 'add', '-A');
    gitIn(folder, 'commit', '-q', '-m', message);
    return gitIn(folder, 'rev-parse', 'HEAD').trim();
  };
  /** The colleague receives, commits and sends */
  const theirs = (message, files) => {
    gitIn('marie', 'fetch', '-q');
    gitIn('marie', 'reset', '-q', '--hard', 'origin/main');
    const id = commit('marie', message, files);
    gitIn('marie', 'push', '-q', 'origin', 'HEAD');
    return id;
  };
  /** What the page saw, as it sends it back */
  const seen = async () => (({ head, theirs: to, place }) => ({ head, theirs: to, place }))(await act('check'));
  const head = () => git('rev-parse', 'HEAD').trim();
  const versions = async () => (await call(`/api/versions?${new URLSearchParams({ report })}`, { method: 'GET' })).versions;
  const reopen = async () => assert.equal((await call('/api/open', { json: { path: report } })).status, 200);

  before(async () => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'birt-share-routes-')));
    const home = path.join(base, 'home');
    work = path.join(base, 'mine');
    fs.mkdirSync(home);
    fs.writeFileSync(path.join(home, '.gitconfig'), '[user]\nname = Paul\nemail = paul@example.test\n[init]\ndefaultBranch = main\n');
    const bridgeEnv = { HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1' };
    env = { ...process.env, ...bridgeEnv };
    gitIn('.', 'init', '-q', '--bare', 'server.git');
    gitIn('.', 'clone', '-q', 'server.git', 'mine');
    commit('mine', 'first', { 'invoice.rptdesign': design('one'), 'order.rptdesign': design('order') });
    git('push', '-q', '-u', 'origin', 'main');
    gitIn('.', 'clone', '-q', 'server.git', 'marie');
    report = path.join(work, 'invoice.rptdesign');
    stack = await startTestStack({ daemonPort: 4806, bridgePort: 4807, bridgeEnv });
    await reopen();
  });
  after(async () => {
    await stack?.stop();
    fs.rmSync(base, { recursive: true, force: true });
  });

  test('the state, a Check, then the commits of the team', async () => {
    const start = await get('share');
    assert.deepEqual([start.status, start.server.name, start.checkedAt, start.receive], [200, 'origin', null, []]);
    const id = theirs('Theirs', { 'order.rptdesign': design('order 2') });
    assert.deepEqual((await get('share')).receive, []);
    const now = await act('check');
    assert.deepEqual([now.status, now.receive.map((c) => c.id)], [200, [id]]);
    // Not concerned: what is not saved in the open report stays
    await setText('Not saved');
    const done = await act('receive', { head: now.head, theirs: now.theirs, place: now.place });
    assert.deepEqual([done.status, done.id, done.paths, done.isOpenChanged], [200, id, ['order.rptdesign'], false]);
    assert.equal((await call('/api/report', { method: 'GET' })).needsSave, true);
    assert.equal(git('status', '--porcelain'), '');
  });

  test('the open report: refused while it is not saved, then kept as a version before it is replaced', async () => {
    const id = theirs('Theirs', { 'invoice.rptdesign': design('two') });
    const order = await seen();
    const before = head();
    assert.deepEqual(code(await act('receive', order)), [409, 'UNSAVED']);
    assert.equal(head(), before);
    await call('/api/undo');
    await reopen();
    const had = (await versions()).length;
    const done = await act('receive', order);
    assert.deepEqual([done.status, done.id, done.isOpenChanged], [200, id, true]);
    const [kept, ...rest] = await versions();
    assert.equal(rest.length, had);
    assert.equal(kept.kind, 'restore');
    const { xml } = await call(`/api/versions/${kept.id}?${new URLSearchParams({ report })}`, { method: 'GET' });
    assert.ok(xml.includes('>one<'));
    await reopen();
    assert.ok((await call('/api/report', { method: 'GET' })).xml.includes('>two<'));
    // Undo does not go back over what was received: the old content is in the versions only
    await call('/api/undo');
    const now = await call('/api/report', { method: 'GET' });
    assert.deepEqual([now.xml.includes('>two<'), now.needsSave], [true, false]);
  });

  test('a version that cannot be kept: nothing is received', async () => {
    theirs('Theirs', { 'invoice.rptdesign': design('three') });
    const order = await seen();
    const before = head();
    const folder = path.join(process.env.BIRT_STUDIO_HOME, 'versions');
    fs.chmodSync(folder, 0o500);
    const aside = `${folder}-aside`;
    fs.renameSync(folder, aside);
    fs.writeFileSync(folder, 'not a folder');
    try {
      assert.notEqual((await act('receive', order)).status, 200);
      assert.deepEqual([head(), fs.readFileSync(report, 'utf8').includes('>two<')], [before, true]);
    } finally {
      fs.rmSync(folder);
      fs.renameSync(aside, folder);
      fs.chmodSync(folder, 0o700);
    }
    assert.equal((await act('receive', order)).status, 200);
    await reopen();
  });

  test('both sides: the question, the comparison without a password, and the choice', async () => {
    commit('mine', 'Mine', { 'invoice.rptdesign': design('mine', 'hunterone') });
    const id = theirs('Theirs', { 'invoice.rptdesign': design('theirs', 'huntertwo') });
    await reopen();
    const order = await seen();
    const asked = await act('receive', order);
    assert.deepEqual([...code(asked), asked.both.map((b) => [b.path, b.authors])], [409, 'ASK_SIDES', [['invoice.rptdesign', ['Paul']]]]);
    const compared = await get('share/compare', { path: 'invoice.rptdesign' });
    assert.deepEqual([compared.status, compared.mine.includes('mine'), compared.theirs.includes('theirs'), compared.hidden], [200, true, true, true]);
    assert.deepEqual(code(await get('share/compare', { path: 'order.rptdesign' })), [409, 'NOT_IN_LIST']);
    const done = await act('receive', { ...order, choices: { 'invoice.rptdesign': 'theirs' }, lang: 'fr' });
    assert.deepEqual([done.status, done.isOpenChanged], [200, true]);
    assert.equal(fs.readFileSync(report, 'utf8'), design('theirs', 'huntertwo'));
    assert.deepEqual(git('log', '-1', '--format=%P|%s').trim().split('|'), [`${order.head} ${id}`, 'Fusion du travail de l’équipe (origin/main)']);
    await reopen();
    git('push', '-q');
    for (const value of ['hunterone', 'huntertwo']) for (const form of [value, Buffer.from(value).toString('base64')]) assert.ok(!answers.join('\n').includes(form), form);
  });

  test('files of here that would be replaced, the open report that would go away, and something else than what was shown', async () => {
    theirs('Theirs', { 'order.rptdesign': design('order 3'), 'new.rptdesign': design('new') });
    fs.writeFileSync(path.join(work, 'new.rptdesign'), 'mine');
    const order = await seen();
    const asked = await act('receive', order);
    assert.deepEqual([...code(asked), asked.paths], [409, 'WOULD_REPLACE', ['new.rptdesign']]);
    fs.rmSync(path.join(work, 'new.rptdesign'));
    assert.deepEqual(code(await act('receive', { ...order, theirs: order.head })), [409, 'MOVED']);
    assert.equal((await act('receive', order)).status, 200);
    theirs('Gone', { 'invoice.rptdesign': null });
    assert.deepEqual(code(await act('receive', await seen())), [409, 'OPEN_DELETED']);
    assert.ok(fs.existsSync(report));
    theirs('Back', { 'invoice.rptdesign': fs.readFileSync(report, 'utf8') });
  });

  test('send: the first time, a password that was taken away, and what the team sent meanwhile', async () => {
    const from = answers.length;
    await act('receive', await seen()).catch(() => {});
    git('fetch', '-q');
    git('merge', '-q', '--ff-only', 'origin/main');
    await reopen();
    commit('mine', 'With a password', { 'order.rptdesign': design('order', 'hunterfour') });
    const id = commit('mine', 'Without', { 'order.rptdesign': design('order 4') });
    const order = await seen();
    const asked = await act('send', order);
    assert.deepEqual([...code(asked), asked.secrets], [409, 'ASK_SECRETS', [{ path: 'order.rptdesign', names: ['Main'] }]]);
    const sent = await act('send', { ...order, allowSecrets: true });
    assert.deepEqual([sent.status, sent.send, sent.theirs], [200, [], id]);
    assert.equal(gitIn('server.git', 'rev-parse', 'main').trim(), id);
    assert.deepEqual(code(await act('send', await seen())), [409, 'NOTHING_TO_SEND']);
    git('checkout', '-q', '-b', 'fresh');
    const first = await act('send', await seen());
    assert.deepEqual([...code(first), first.address, first.branch], [409, 'ASK_PUBLISH', path.join(base, 'server.git'), 'fresh']);
    git('checkout', '-q', 'main');
    commit('mine', 'More', { 'order.rptdesign': design('order 5') });
    const late = await seen();
    const other = theirs('Meanwhile', { 'a.txt': '1' });
    assert.deepEqual(code(await act('send', late)), [409, 'RECEIVE_FIRST']);
    assert.equal(gitIn('server.git', 'rev-parse', 'main').trim(), other);
    for (const form of ['hunterfour', Buffer.from('hunterfour').toString('base64')]) assert.ok(!answers.slice(from).join('\n').includes(form));
  });

  test('the page is told when files are put in place, which nothing stops', async () => {
    const placed = [];
    const abort = new AbortController();
    const events = await stack.bridgeFetch('/api/events', { signal: abort.signal });
    const reading = (async () => {
      let text = '';
      for await (const chunk of events.body.pipeThrough(new TextDecoderStream())) {
        text += chunk;
        const parts = text.split('\n\n');
        text = parts.pop();
        placed.push(...parts.filter((part) => part.startsWith('event: git-placing\n')).map((part) => JSON.parse(part.slice(part.indexOf('data: ') + 6)).report));
      }
    })().catch(() => {});
    try {
      git('fetch', '-q');
      git('reset', '-q', '--hard', 'origin/main');
      theirs('Refused', { 'late.txt': '1' });
      fs.writeFileSync(path.join(work, 'late.txt'), 'mine');
      const order = await seen();
      assert.deepEqual(code(await act('receive', order)), [409, 'WOULD_REPLACE']);
      fs.rmSync(path.join(work, 'late.txt'));
      assert.deepEqual(placed, []);
      assert.equal((await act('receive', order)).status, 200);
      for (let i = 0; i < 100 && !placed.length; i++) await new Promise((resolve) => setTimeout(resolve, 20));
      assert.deepEqual(placed, [report]);
    } finally {
      abort.abort();
      await reading;
    }
  });

  test('not for the AI, another website, or another report', async () => {
    const before = head();
    for (const action of ['check', 'receive', 'send', 'stop']) {
      assert.equal((await act(action, {}, { headers: { 'x-birt-ai-key': 'x' } })).status, 401, action);
      const outside = await fetch(`${stack.bridgeUrl}/api/versions/git/${action}`, { method: 'POST', headers: { ...stack.bridgeAuth(), Origin: 'https://evil.example' }, body: '{}' });
      assert.equal(outside.status, 403, action);
      assert.deepEqual(code(await act(action, {}, { meant: path.join(work, 'order.rptdesign') })), [409, 'REPORT_CHANGED'], action);
    }
    for (const address of ['share', 'share/compare']) {
      const res = await stack.bridgeFetch(`/api/versions/git/${address}?${new URLSearchParams({ report })}`, { headers: { 'x-birt-ai-key': 'x' } });
      assert.equal(res.status, 401, address);
      assert.deepEqual(code(await get(address, { report: path.join(work, 'order.rptdesign') })), [409, 'REPORT_CHANGED']);
    }
    assert.equal(head(), before);
    assert.equal((await act('stop')).status, 200); // Nothing to stop
  });
});
