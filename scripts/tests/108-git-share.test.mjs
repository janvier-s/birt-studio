import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { startGitServer } from './_git-server.mjs';

// Before the import: never the settings of the user, of Git or of BIRT Studio. No server but those of this file
const ALL = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'birt-git-share-')));
const own = path.join(ALL, 'home');
for (const name of Object.keys(process.env)) if (/^(GIT_|SSH_|EMAIL$|XDG_CONFIG)/.test(name)) delete process.env[name];
Object.assign(process.env, { HOME: own, USERPROFILE: own, GIT_CONFIG_NOSYSTEM: '1', BIRT_STUDIO_HOME: path.join(ALL, 'studio') });
const share = await import('../../server/git-share.mjs');
const { check, plainAddress, shareState, stopNetwork } = share;
const { commitReport } = await import('../../server/user-git.mjs');

let count = 0;
let base; // The folder of one test
let work; // The repository of the user, "mine"
let report;
const gitIn = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
const git = (...args) => gitIn(work, ...args);
const at = (name) => path.join(base, name);
const put = (folder, name, text) => {
  const file = path.join(at(folder), name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const read = (name) => fs.readFileSync(path.join(work, name), 'utf8');
const script = (file, body) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return file;
};
const hook = (name, body) => script(path.join(work, '.git', 'hooks', name), body);
const head = (cwd = work, ref = 'HEAD') => gitIn(cwd, 'rev-parse', ref).trim();
/** { name: text or null to delete } in one commit */
const commit = (folder, message, files) => {
  for (const [name, text] of Object.entries(files)) {
    if (text === null) gitIn(at(folder), 'rm', '-q', '--', name);
    else {
      put(folder, name, text);
      gitIn(at(folder), 'add', '-f', '--', name);
    }
  }
  gitIn(at(folder), 'commit', '-q', '-m', message);
  return head(at(folder));
};
/** The colleague sends */
const theirs = (message, files) => {
  const id = commit('marie', message, files);
  gitIn(at('marie'), 'push', '-q', 'origin', 'HEAD');
  return id;
};
/** All that must not move: the files, what is staged, the branch */
const everything = (cwd = work) => JSON.stringify([
  head(cwd), gitIn(cwd, 'symbolic-ref', 'HEAD'), gitIn(cwd, 'ls-files', '--stage'), gitIn(cwd, 'status', '--porcelain', '--ignored', '-uall'), gitIn(cwd, 'diff'), gitIn(cwd, 'diff', '--cached'), gitIn(cwd, 'for-each-ref', 'refs/heads'),
]);
const design = (text, more = '') => `<report id="1">\n  <body>\n    <label id="9"><text-property name="text">${text}</text-property></label>\n${more}  </body>\n</report>\n`;
const refused = (promise, code, more = () => {}) => assert.rejects(promise, (err) => {
  assert.equal(err.code, code, `${err.code} ${err.message} ${err.said ?? ''}`);
  more(err);
  return true;
});

beforeEach(() => {
  base = path.join(ALL, `t${++count}`);
  work = at('mine');
  fs.mkdirSync(base, { recursive: true });
  fs.rmSync(own, { recursive: true, force: true });
  fs.mkdirSync(own);
  fs.writeFileSync(path.join(own, '.gitconfig'), '[user]\nname = Paul\nemail = paul@example.test\n[init]\ndefaultBranch = main\n');
  gitIn(base, 'init', '-q', '--bare', 'server.git');
  gitIn(base, 'clone', '-q', 'server.git', 'mine');
  report = put('mine', 'invoice.rptdesign', design('one'));
  commit('mine', 'first', { 'invoice.rptdesign': design('one'), 'sub/order.rptdesign': design('order'), 'notes.txt': 'a\nb\nc\nd\ne\nf\n' });
  git('push', '-q', '-u', 'origin', 'main');
  gitIn(base, 'clone', '-q', 'server.git', 'marie');
  gitIn(at('marie'), 'config', 'user.name', 'Marie');
});
after(() => fs.rmSync(ALL, { recursive: true, force: true }));

describe('What there is to receive and to send', () => {
  test('nothing at first, then the commits of each side with their reports, after a Check only', async () => {
    const before = await shareState(report);
    assert.deepEqual([before.server, before.branch, before.to, before.isPublished, before.checkedAt, before.receive, before.send, before.blocked, before.open], [{ name: 'origin', address: at('server.git') }, 'main', 'main', true, null, [], [], null, 'invoice.rptdesign']);
    const id = theirs('Their change', { 'invoice.rptdesign': design('two'), 'notes.txt': 'x' });
    const mine = commit('mine', 'My change', { 'sub/order.rptdesign': design('mine') });
    assert.deepEqual((await shareState(report)).receive, []);
    const from = Date.now();
    const seen = await check(report);
    assert.deepEqual(seen.receive.map(({ at: when, ...c }) => c), [{ id, subject: 'Their change', author: 'Marie', reports: ['invoice.rptdesign'], others: 1 }]);
    assert.deepEqual(seen.send.map(({ at: when, ...c }) => c), [{ id: mine, subject: 'My change', author: 'Paul', reports: ['sub/order.rptdesign'], others: 0 }]);
    assert.ok(seen.checkedAt >= from && Math.abs(seen.receive[0].at - from) < 60_000);
    assert.deepEqual([seen.head, seen.theirs], [mine, id]);
    assert.deepEqual(await shareState(report), seen);
    assert.equal('own' in seen, false);
  });

  test('50 commits of each side at most, and how many more', async () => {
    for (let i = 0; i < 53; i++) commit('mine', `c${i}`, { 'a.txt': String(i) });
    const seen = await shareState(report);
    assert.deepEqual([seen.send.length, seen.moreSend, seen.send[0].subject, seen.receive.length, seen.moreReceive], [50, 3, 'c52', 0, 0]);
  });

  test('tags and other branches do not arrive, and no file, branch or staged work changes', async () => {
    theirs('Their change', { 'invoice.rptdesign': design('two') });
    gitIn(at('marie'), 'tag', 'v1');
    gitIn(at('marie'), 'push', '-q', 'origin', 'v1', 'HEAD:refs/heads/other');
    put('mine', 'staged.txt', 'x');
    git('add', 'staged.txt');
    put('mine', 'notes.txt', 'edited');
    // Settings that would bring more, or write elsewhere
    git('config', 'fetch.prune', 'true');
    git('config', 'remote.origin.tagOpt', '--tags');
    git('config', '--add', 'remote.origin.fetch', '+refs/heads/*:refs/heads/copy/*');
    const [before, refs] = [everything(), () => git('for-each-ref', '--format=%(refname)')];
    const old = refs();
    await check(report);
    assert.equal(everything(), before);
    assert.equal(refs(), old);
    assert.equal(fs.existsSync(path.join(work, '.git', 'FETCH_HEAD')), false);
  });

  test('opening uses no network and runs nothing', async () => {
    const trap = at('trap');
    const evil = script(at('evil'), `touch "${trap}"; exit 1`);
    git('config', 'protocol.ext.allow', 'always');
    git('config', 'remote.origin.url', `ext::${evil} %S`);
    const seen = await shareState(report);
    assert.equal(seen.blocked, null);
    assert.equal(fs.existsSync(trap), false);
    await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, ['remote.origin.url']));
    assert.equal(fs.existsSync(trap), false);
    await assert.rejects(check(report, { allowPrograms: true }));
    assert.equal(fs.existsSync(trap), true); // The trap works
  });

  test('why nothing is possible', async () => {
    const blocked = async (code) => {
      assert.equal((await shareState(report)).blocked, code);
      await refused(check(report), code);
    };
    const undo = (...args) => git('config', '--unset-all', ...args);
    for (const [name, value] of [['remote.origin.pushurl', at('other.git')], ['remote.pushDefault', 'backup'], ['branch.main.pushRemote', 'backup'], ['remote.origin.mirror', 'true'], [`url.${at('x')}.pushInsteadOf`, at('server.git')]]) {
      git('config', name, value);
      await blocked('OTHER_ADDRESS');
      undo(name);
    }
    git('remote', 'set-url', '--add', 'origin', at('second.git'));
    await blocked('OTHER_ADDRESS');
    git('remote', 'set-url', '--delete', 'origin', at('second.git'));
    git('config', 'branch.main.remote', '.');
    await blocked('OTHER_ADDRESS');
    git('config', 'branch.main.remote', 'origin');
    git('config', 'remote.pushDefault', 'origin');
    assert.equal((await shareState(report)).blocked, null);
    fs.writeFileSync(path.join(work, '.git', 'MERGE_HEAD'), `${head()}\n`);
    await blocked('MERGING');
    fs.rmSync(path.join(work, '.git', 'MERGE_HEAD'));
    git('checkout', '-q', '--detach');
    await blocked('NO_BRANCH');
    git('checkout', '-q', 'main');
    git('branch', '--unset-upstream');
    git('remote', 'rename', 'origin', 'one');
    git('remote', 'add', 'two', at('two.git'));
    git('config', '--unset', 'remote.pushDefault');
    await blocked('MANY_SERVERS');
    git('remote', 'rename', 'two', 'origin');
    assert.deepEqual((({ server, isPublished, blocked: why }) => [server.address, isPublished, why])(await shareState(report)), [at('two.git'), false, null]);
    git('remote', 'remove', 'origin');
    git('remote', 'remove', 'one');
    await blocked('NO_SERVER');
    assert.equal((await shareState(report)).server, null);
    git('remote', 'add', 'origin', at('server.git'));
    git('checkout', '-q', '--orphan', 'empty');
    await blocked('NO_COMMIT');
    git('checkout', '-q', '-f', 'main');
    fs.writeFileSync(path.join(own, '.gitconfig'), '');
    await blocked('NO_IDENTITY');
  });

  test('a branch that the server does not know: nothing to receive when it is new, and said when it is gone', async () => {
    git('checkout', '-q', '-b', 'fresh/one');
    const id = commit('mine', 'New', { 'a.txt': '1' });
    const seen = await check(report);
    assert.deepEqual([seen.isPublished, seen.to, seen.theirs, seen.receive, seen.send.map((c) => c.id), seen.blocked, seen.checkedAt > 0], [false, 'fresh/one', null, [], [id], null, true]);
    git('checkout', '-q', 'main');
    gitIn(at('server.git'), 'branch', '-m', 'main', 'renamed');
    assert.equal((await check(report)).blocked, 'UPSTREAM_GONE');
    gitIn(at('server.git'), 'branch', '-m', 'renamed', 'main');
    assert.equal((await check(report)).blocked, null);
  });

  test('a branch with another name on the server, and a name that is also a tag', async () => {
    git('checkout', '-q', '-b', 'local');
    git('branch', '-q', '--set-upstream-to=origin/main');
    git('tag', 'local', 'HEAD');
    const id = theirs('Theirs', { 'a.txt': '1' });
    const seen = await check(report);
    assert.deepEqual([seen.branch, seen.to, seen.receive.map((c) => c.id)], ['local', 'main', [id]]);
  });
});

describe('The server and its address', () => {
  test('an address is shown without the name and the password in it', async () => {
    const all = {
      'https://marie:s3cret@git.example.test/a.git': ['https://git.example.test/a.git', ['s3cret', 'marie:s3cret']],
      'https://ghp_key@git.example.test/a.git': ['https://git.example.test/a.git', ['ghp_key']],
      'https://git.example.test:8443/@team/a.git': ['https://git.example.test:8443/@team/a.git', []],
      'https://marie:s3/cret@git.example.test/a.git': ['https://git.example.test/a.git', ['s3/cret', 'marie:s3/cret']],
      'https://marie:p%40ss@git.example.test/a.git': ['https://git.example.test/a.git', ['p%40ss', 'marie:p%40ss', 'p@ss', 'marie:p@ss']],
      'git@git.example.test:team/a.git': ['git@git.example.test:team/a.git', []],
      '/srv/a.git': ['/srv/a.git', []],
      'x::https://u:pw99@h.test/a': ['x::https://h.test/a', ['pw99', 'u:pw99']],
    };
    for (const [address, [plain, secrets]] of Object.entries(all)) assert.deepEqual(plainAddress(address), { shown: plain, secrets }, address);
    git('remote', 'set-url', 'origin', 'https://marie:s3cret@127.0.0.1:1/a.git');
    const told = [JSON.stringify(await shareState(report))];
    await refused(check(report), 'OFFLINE', (err) => told.push(JSON.stringify(err), err.message, err.said));
    assert.doesNotMatch(told.join('\n'), /s3cret/);
  });

  test('over HTTP: the sign-in of the user, refused then accepted', async () => {
    const server = await startGitServer(base, { login: 'paul:s3cret-word' });
    try {
      theirs('Theirs', { 'a.txt': '1' });
      git('remote', 'set-url', 'origin', server.url('server.git'));
      await shareState(report);
      assert.equal(server.requests(), 0);
      await refused(check(report), 'SIGN_IN');
      const answer = (password) => script(path.join(own, 'helper'), `[ "$1" = get ] && printf 'username=paul\\npassword=${password}\\n'; exit 0`);
      fs.appendFileSync(path.join(own, '.gitconfig'), `[credential]\nhelper = ${path.join(own, 'helper')}\n`);
      answer('wrong-word');
      await refused(check(report), 'SIGN_IN', (err) => assert.doesNotMatch(err.said, /wrong-word/));
      answer('s3cret-word');
      assert.equal((await check(report)).receive.length, 1);
      git('remote', 'set-url', 'origin', server.url('none.git', 'paul:s3cret-word'));
      await refused(check(report), 'NOT_FOUND', (err) => assert.doesNotMatch(err.said, /s3cret-word/));
    } finally {
      await server.stop();
    }
  });

  test('a server that does not know this computer, or that is not there', async () => {
    // As ssh says it, without a terminal to ask in
    fs.appendFileSync(path.join(own, '.gitconfig'), `[core]\nsshCommand = ${script(path.join(own, 'ssh'), 'echo "Host key verification failed." >&2; exit 255')}\n`);
    git('remote', 'set-url', 'origin', 'git@git.example.test:a.git');
    await refused(check(report), 'UNKNOWN_HOST');
    script(path.join(own, 'ssh'), 'echo "git@git.example.test: Permission denied (publickey)." >&2; exit 255');
    await refused(check(report), 'SIGN_IN');
    script(path.join(own, 'ssh'), 'echo "ssh: Could not resolve hostname git.example.test: nodename nor servname provided" >&2; exit 255');
    await refused(check(report), 'OFFLINE');
    git('remote', 'set-url', 'origin', at('nowhere.git'));
    await refused(check(report), 'NOT_FOUND');
  });

  test('a server that never answers: the time limit, and Stop', async () => {
    const sockets = new Set();
    const silent = net.createServer((socket) => sockets.add(socket));
    await new Promise((resolve) => silent.listen(0, '127.0.0.1', resolve));
    try {
      git('remote', 'set-url', 'origin', `http://127.0.0.1:${silent.address().port}/a.git`);
      const before = everything();
      await refused(check(report, { limit: 1000 }), 'TOO_SLOW');
      const waiting = check(report);
      const next = check(report); // Its turn has not come
      const both = Promise.all([refused(waiting, 'STOPPED'), refused(next, 'STOPPED')]);
      while (sockets.size < 2) await sleep(20);
      const from = Date.now();
      await stopNetwork(report);
      assert.ok(Date.now() - from < 8000);
      await both;
      assert.equal(everything(), before);
      assert.equal((await shareState(report)).checkedAt, null);
      // Nothing left behind: the next one works
      git('remote', 'set-url', 'origin', at('server.git'));
      assert.ok((await check(report)).checkedAt);
      await stopNetwork(report);
    } finally {
      for (const socket of sockets) socket.destroy();
      silent.close();
    }
  });
});

describe('The programs of a repository that sends and receives', () => {
  test('each one is asked about before the first use of the network', async () => {
    const trap = at('trap');
    const evil = script(at('evil'), `touch "${trap}"; exit 1`);
    const settings = ['core.sshCommand', 'core.gitProxy', 'core.askPass', 'core.alternateRefsCommand', 'credential.helper', 'credential.https://x.test.helper', 'filter.x.smudge', 'filter.x.clean', 'merge.x.driver', 'remote.origin.uploadpack', 'remote.origin.receivepack',
      'remote.origin.vcs', 'remote.origin.proxy', 'url./x.insteadOf', 'core.fsmonitor', 'gpg.program'];
    for (const name of settings) {
      git('config', name, evil);
      await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs.map((p) => p.toLowerCase()), [name.toLowerCase()]));
      git('config', '--unset', name);
    }
    for (const name of ['pre-push', 'post-merge', 'reference-transaction', 'post-index-change']) {
      hook(name, `touch "${trap}"`);
      await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, [name]));
      fs.rmSync(path.join(work, '.git', 'hooks', name));
    }
    assert.equal(fs.existsSync(trap), false);
    // Those of other moments, and an empty helper
    hook('pre-commit', `touch "${trap}"`);
    git('config', 'credential.helper', '');
    await check(report);
    // A name of a setting can hold a password
    git('config', 'url.https://u:s3cret@h.test/.insteadOf', 'zz:');
    await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, ['url.https://h.test/.insteadof']));
    assert.equal(fs.existsSync(trap), false);
  });

  test('a yes for commits is not one for the network, nor the other way', async () => {
    const trap = at('trap');
    git('config', 'filter.x.clean', 'cat');
    fs.writeFileSync(report, design('changed'));
    await commitReport(report, { message: 'x', allowPrograms: true });
    await refused(check(report), 'ASK_PROGRAMS');
    await check(report, { allowPrograms: true });
    await check(report);
    hook('reference-transaction', `touch "${trap}"`);
    await refused(check(report), 'ASK_PROGRAMS');
    assert.equal(fs.existsSync(trap), false);
    // Changed between the question and its answer
    hook('reference-transaction', `touch "${trap}" # 2`);
    await refused(check(report, { allowPrograms: true }), 'ASK_PROGRAMS');
    assert.equal(fs.existsSync(trap), false);
    await check(report, { allowPrograms: true });
    // The commit asks for itself
    fs.writeFileSync(report, design('again'));
    await refused(commitReport(report, { message: 'x' }), 'ASK_PROGRAMS');
  });

  test('the checks of a server that is a folder of this computer run here: asked too', async () => {
    script(path.join(at('server.git'), 'hooks', 'pre-receive'), 'exit 0');
    await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, [`pre-receive (${at('server.git')})`]));
    await check(report, { allowPrograms: true });
    gitIn(at('server.git'), 'config', 'core.hooksPath', '/elsewhere');
    await refused(check(report), 'ASK_PROGRAMS', (err) => assert.equal(err.programs.length, 2));
  });
});
