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
const { buildMerge, check, incoming, plainAddress, receive, send, shareState, stopNetwork } = share;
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
    if (text === null) gitIn(at(folder), '--literal-pathspecs', 'rm', '-q', '--', name);
    else {
      put(folder, name, text);
      gitIn(at(folder), '--literal-pathspecs', 'add', '-f', '--', name);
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
const until = async (isTrue) => {
  for (const end = Date.now() + 30_000; !isTrue(); await sleep(20)) if (Date.now() > end) throw new Error('Not in time');
};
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
      // Only sending: see "an address to send to, set by the repository"
      assert.deepEqual((({ blocked: all, sendBlocked }) => [all, sendBlocked])(await shareState(report)), [null, 'OTHER_ADDRESS']);
      undo(name);
    }
    git('remote', 'set-url', '--add', 'origin', at('second.git'));
    assert.equal((await shareState(report)).sendBlocked, 'OTHER_ADDRESS');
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
    // Nothing is known of a folder that is not found: asked first
    await refused(check(report), 'ASK_PROGRAMS');
    await refused(check(report, { allowPrograms: true }), 'NOT_FOUND');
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
      await until(() => sockets.size >= 2);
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
    await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, [`core.hookspath (${at('server.git')})`])); // Those of "hooks" do not run any more
  });
});

describe('Two sides that both moved', () => {
  /** Both sides, then a Check: what buildMerge needs */
  const moved = async (mine, other) => {
    commit('mine', 'Mine', mine);
    theirs('Theirs', other);
    const { head: from, theirs: to } = await check(report);
    return { from, to, build: (choices = {}, more) => buildMerge(work, { head: from, theirs: to, choices, from: 'origin/main', ...more }), both: async () => (await incoming(work, { head: from, theirs: to })).both };
  };
  const inTree = (id, name) => {
    try {
      return gitIn(work, 'show', `${id}:${name}`);
    } catch {
      return null;
    }
  };
  /** Runs `work`, and checks that nothing of the user moved */
  const still = async (action) => {
    const before = everything();
    const files = () => fs.readdirSync(path.join(work, '.git')).sort();
    const had = files();
    try {
      return await action();
    } finally {
      assert.equal(everything(), before);
      assert.deepEqual(files(), had);
    }
  };

  test('the same report: a question, then exactly the chosen file, with both parents', async () => {
    const [a, b] = [design('mine\r\n é'), design('theirs')];
    const m = await moved({ 'invoice.rptdesign': a, 'only-mine.rptdesign': design('m') }, { 'invoice.rptdesign': b, 'only-theirs.rptdesign': design('t') });
    assert.deepEqual(await m.both(), [{ path: 'invoice.rptdesign', mine: 'changed', theirs: 'changed', authors: ['Marie'] }]);
    assert.deepEqual((await incoming(work, { head: m.from, theirs: m.to })).paths, ['invoice.rptdesign', 'only-theirs.rptdesign']);
    for (const choices of [{}, { 'invoice.rptdesign': 'both' }, { other: 'mine' }, undefined]) {
      await still(() => refused(m.build(choices), 'ASK_SIDES', (err) => assert.equal(err.both[0].path, 'invoice.rptdesign')));
    }
    for (const [choice, text] of [['mine', a], ['theirs', b]]) {
      const id = await still(() => m.build({ 'invoice.rptdesign': choice }, { lang: 'fr' }));
      assert.equal(inTree(id, 'invoice.rptdesign'), text);
      assert.deepEqual([inTree(id, 'only-mine.rptdesign'), inTree(id, 'only-theirs.rptdesign')], [design('m'), design('t')]);
      assert.equal(git('log', '-1', '--format=%P|%an|%s', id).trim(), `${m.from} ${m.to}|Paul|Fusion du travail de l’équipe (origin/main)`);
    }
    assert.equal(git('log', '-1', '--format=%s', await m.build({ 'invoice.rptdesign': 'mine' })).trim(), 'Merge the work of the team (origin/main)');
  });

  test('two changes far apart that Git could mix are a question too', async () => {
    const lines = Array.from({ length: 40 }, (_, i) => `    <label id="${i + 20}"/>\n`);
    const with_ = (i, text) => design('x', lines.with(i, text).join(''));
    commit('mine', 'long', { 'invoice.rptdesign': design('x', lines.join('')) });
    git('push', '-q');
    gitIn(at('marie'), 'pull', '-q');
    const [a, b] = [with_(1, '    <text id="1"/>\n'), with_(38, '    <text id="2"/>\n')];
    const m = await moved({ 'invoice.rptdesign': a }, { 'invoice.rptdesign': b });
    await refused(m.build(), 'ASK_SIDES');
    assert.equal(inTree(await m.build({ 'invoice.rptdesign': 'mine' }), 'invoice.rptdesign'), a);
    assert.equal(inTree(await m.build({ 'invoice.rptdesign': 'theirs' }), 'invoice.rptdesign'), b);
  });

  test('renamed or deleted on one side, changed on the other', async () => {
    const order = design('order');
    const m = await moved(
      { 'invoice.rptdesign': null, 'renamed.rptdesign': design('one'), 'sub/order.rptdesign': design('order 2') },
      { 'invoice.rptdesign': design('changed there'), 'sub/order.rptdesign': null },
    );
    assert.deepEqual(await m.both(), [
      { path: 'invoice.rptdesign', mine: 'deleted', theirs: 'changed', authors: ['Marie'] },
      { path: 'sub/order.rptdesign', mine: 'changed', theirs: 'deleted', authors: ['Marie'] },
    ]);
    await refused(m.build({ 'invoice.rptdesign': 'mine' }), 'ASK_SIDES');
    const mine = await still(() => m.build({ 'invoice.rptdesign': 'mine', 'sub/order.rptdesign': 'mine' }));
    assert.deepEqual(['invoice.rptdesign', 'renamed.rptdesign', 'sub/order.rptdesign'].map((name) => inTree(mine, name)), [null, design('one'), design('order 2')]);
    const other = await still(() => m.build({ 'invoice.rptdesign': 'theirs', 'sub/order.rptdesign': 'theirs' }));
    assert.deepEqual(['invoice.rptdesign', 'renamed.rptdesign', 'sub/order.rptdesign'].map((name) => inTree(other, name)), [design('changed there'), design('one'), null]);
    assert.notEqual(order, design('order 2'));
  });

  test('the same change on both sides is no question', async () => {
    const same = { 'invoice.rptdesign': design('same'), 'sub/order.rptdesign': null, 'new.rptlibrary': design('new') };
    const m = await moved({ ...same, 'm.txt': '1' }, same);
    assert.deepEqual(await m.both(), []);
    const id = await m.build();
    assert.deepEqual([inTree(id, 'invoice.rptdesign'), inTree(id, 'sub/order.rptdesign'), inTree(id, 'm.txt')], [design('same'), null, '1']);
  });

  test('added on both sides under the same name, and a template', async () => {
    const m = await moved({ 'new.RPTTEMPLATE': 'a' }, { 'new.RPTTEMPLATE': 'b' });
    assert.deepEqual(await m.both(), [{ path: 'new.RPTTEMPLATE', mine: 'changed', theirs: 'changed', authors: ['Marie'] }]);
    assert.equal(inTree(await m.build({ 'new.RPTTEMPLATE': 'theirs' }), 'new.RPTTEMPLATE'), 'b');
  });

  test('other files: merged by Git when it can, else the terminal', async () => {
    const m = await moved({ 'notes.txt': 'A\nb\nc\nd\ne\nf\n' }, { 'notes.txt': 'a\nb\nc\nd\ne\nF\n' });
    assert.deepEqual(await m.both(), []);
    assert.equal(inTree(await still(() => m.build()), 'notes.txt'), 'A\nb\nc\nd\ne\nF\n');
    const n = await moved({ 'notes.txt': 'mine\n' }, { 'notes.txt': 'theirs\n' });
    await still(() => refused(n.build(), 'OTHER_CONFLICTS', (err) => assert.deepEqual(err.paths, ['notes.txt'])));
  });

  test('a file on one side and a folder on the other', async () => {
    const m = await moved({ 'invoice.rptdesign': design('mine') }, { 'invoice.rptdesign': null, 'invoice.rptdesign/in.txt': 'x' });
    await still(() => refused(m.build({ 'invoice.rptdesign': 'mine' }), 'OTHER_CONFLICTS', (err) => assert.ok(err.paths.length)));
  });

  test('a report is never mixed, also when the history has two common points', async () => {
    const m = await moved({ 'invoice.rptdesign': design('m1') }, { 'sub/order.rptdesign': design('t1') });
    // Each one takes the commit of the other
    gitIn(at('marie'), 'pull', '-q', '--no-rebase', at('mine'), 'main');
    git('merge', '-q', '-m', 'cross', m.to);
    commit('mine', 'm2', { 'sub/order.rptdesign': design('m2') });
    theirs('t2', { 'sub/order.rptdesign': design('t2') });
    const { head: from, theirs: to } = await check(report);
    assert.equal(git('merge-base', '--all', from, to).trim().split('\n').length, 2);
    await refused(buildMerge(work, { head: from, theirs: to, choices: {} }), 'ASK_SIDES', (err) => assert.deepEqual(err.both.map((b) => b.path), ['sub/order.rptdesign']));
    assert.equal(inTree(await buildMerge(work, { head: from, theirs: to, choices: { 'sub/order.rptdesign': 'theirs' } }), 'sub/order.rptdesign'), design('t2'));
  });

  test('names with accents, spaces and signs', async () => {
    const names = ['été/a b.rptdesign', ':(top)x.rptdesign', '-c.rptdesign', '__proto__.rptdesign'];
    const all = (text) => Object.fromEntries(names.map((name) => [name, design(text)]));
    const m = await moved(all('m'), all('t'));
    const both = await m.both();
    assert.equal(both.length, 4);
    assert.ok(both.every((b) => b.authors[0] === 'Marie'));
    const id = await m.build(Object.fromEntries(both.map((b, i) => [b.path, i % 2 ? 'mine' : 'theirs'])));
    both.forEach((b, i) => assert.equal(inTree(id, b.path), design(i % 2 ? 'm' : 't')));
  });

  test('signed when the user signs, and a refusal of the signature is heard', async () => {
    const m = await moved({ 'm.txt': '1' }, { 't.txt': '1' });
    const gpg = script(path.join(own, 'gpg'), 'cat > /dev/null; echo "[GNUPG:] SIG_CREATED " >&2; printf -- "-----BEGIN PGP SIGNATURE-----\\n\\nfalse\\n-----END PGP SIGNATURE-----\\n"');
    fs.appendFileSync(path.join(own, '.gitconfig'), `[commit]\ngpgSign = true\n[gpg]\nprogram = ${gpg}\n`);
    assert.match(git('cat-file', 'commit', await m.build()), /^gpgsig -----BEGIN PGP SIGNATURE/m);
    script(gpg, 'echo "no secret key" >&2; exit 1');
    await still(() => refused(m.build(), 'REFUSED', (err) => assert.match(err.said, /no secret key|gpg failed/)));
  });

  test('only one side moved: no merge at all', async () => {
    const id = theirs('Theirs', { 'invoice.rptdesign': design('two') });
    const { head: from } = await check(report);
    assert.equal(await buildMerge(work, { head: from, theirs: id, choices: {} }), id);
    assert.deepEqual(await incoming(work, { head: from, theirs: id }), { paths: ['invoice.rptdesign'], both: [] });
  });

  test('a history that is not complete, or without a common point', async () => {
    commit('mine', 'more', { 'x.txt': '1' });
    git('push', '-q');
    gitIn(base, 'clone', '-q', '--depth', '1', `file://${at('server.git')}`, 'short');
    commit('short', 'Mine', { 's.txt': '1' });
    gitIn(at('marie'), 'pull', '-q');
    const to = theirs('Theirs', { 't.txt': '1' });
    const there = path.join(at('short'), 'invoice.rptdesign');
    // The folder of a server on this computer, by its address: nothing to ask
    await check(there);
    await refused(buildMerge(at('short'), { head: head(at('short')), theirs: to, choices: {} }), 'NOT_COMPLETE');
    git('checkout', '-q', '--orphan', 'alone');
    const alone = commit('mine', 'alone', { 'z.txt': '1' });
    await check(report).catch(() => {});
    git('fetch', '-q');
    await refused(buildMerge(work, { head: alone, theirs: to, choices: {} }), 'NOT_COMPLETE');
  });

  test('a Git that is too old says so', async () => {
    const m = await moved({ 'm.txt': '1' }, { 't.txt': '1' });
    process.env.BIRT_GIT = script(path.join(own, 'old-git'), 'for a in "$@"; do [ "$a" = version ] && echo "git version 2.37.1" && exit 0; done\nexec git "$@"');
    try {
      await refused(m.build(), 'OLD_GIT');
    } finally {
      delete process.env.BIRT_GIT;
    }
  });
});

describe('Receive', () => {
  const order = ({ head: from, theirs: to, place }, more) => ({ head: from, theirs: to, place, ...more });
  const go = async (more) => receive(report, order(await check(report), more));
  const nothingMoves = async (action) => {
    const before = everything();
    await action();
    assert.equal(everything(), before);
  };

  test('nothing was committed here: the branch goes forward, and other work stays as it is', async () => {
    const id = theirs('Theirs', { 'invoice.rptdesign': design('two'), 'new/a.rptdesign': design('new'), 'sub/order.rptdesign': null });
    put('mine', 'notes.txt', 'edited');
    put('mine', 'staged.txt', 'staged');
    git('add', 'staged.txt');
    put('mine', 'staged.txt', 'and edited');
    put('mine', 'loose.txt', 'x');
    const work_ = () => [git('diff'), git('diff', '--cached'), git('status', '--porcelain')];
    const before = work_();
    assert.deepEqual(await go(), { id, paths: ['invoice.rptdesign', 'new/a.rptdesign', 'sub/order.rptdesign'], isOpenChanged: true });
    assert.deepEqual(work_(), before);
    assert.deepEqual([head(), read('invoice.rptdesign'), read('new/a.rptdesign'), fs.existsSync(path.join(work, 'sub'))], [id, design('two'), design('new'), false]);
    await refused(go(), 'NOTHING_TO_RECEIVE');
  });

  test('both sides: the chosen report is there, and the other one stays in the history', async () => {
    const mine = commit('mine', 'Mine', { 'invoice.rptdesign': design('mine') });
    const id = theirs('Theirs', { 'invoice.rptdesign': design('theirs'), 'a.txt': '1' });
    await nothingMoves(() => refused(go(), 'ASK_SIDES', (err) => assert.deepEqual(err.both, [{ path: 'invoice.rptdesign', mine: 'changed', theirs: 'changed', authors: ['Marie'] }])));
    assert.deepEqual((await shareState(report)).both.map((b) => b.path), ['invoice.rptdesign']);
    put('mine', 'staged.txt', 'x');
    git('add', 'staged.txt');
    const done = await go({ choices: { 'invoice.rptdesign': 'mine' } });
    assert.deepEqual([done.paths, done.isOpenChanged, read('invoice.rptdesign'), read('a.txt')], [['a.txt'], false, design('mine'), '1']);
    assert.equal(git('log', '-1', '--format=%P').trim(), `${mine} ${id}`);
    assert.equal(git('show', `${id}:invoice.rptdesign`), design('theirs'));
    assert.equal(git('status', '--porcelain'), 'A  staged.txt\n');
    assert.equal((await shareState(report)).receive.length, 0);
  });

  test('a new or an ignored file of here is never replaced: named, and nothing moves', async () => {
    fs.appendFileSync(path.join(work, '.git', 'info', 'exclude'), 'ignored.*\nhidden/\n');
    theirs('Theirs', { 'new.rptdesign': design('t'), 'ignored.rptdesign': design('t'), 'hidden/x.txt': 't', 'way/in.txt': 't', 'fine.txt': 't' });
    const files = { 'new.rptdesign': 'mine', 'ignored.rptdesign': 'mine', 'hidden/x.txt': 'mine', way: 'a file' };
    for (const [name, text] of Object.entries(files)) put('mine', name, text);
    await nothingMoves(() => refused(go(), 'WOULD_REPLACE', (err) => assert.deepEqual(err.paths, ['hidden/x.txt', 'ignored.rptdesign', 'new.rptdesign', 'way'])));
    for (const [name, text] of Object.entries(files)) assert.equal(read(name), text);
  });

  test('changed, staged, deleted here, and also received: all are named, and nothing moves', async () => {
    commit('mine', 'more', { 'a.txt': '1', 'b.txt': '1', 'c.txt': '1', 'd.txt': '1' });
    git('push', '-q');
    gitIn(at('marie'), 'pull', '-q');
    theirs('Theirs', { 'a.txt': '2', 'b.txt': '2', 'c.txt': '2', 'd.txt': '2', 'e.txt': '2' });
    put('mine', 'a.txt', 'edited');
    put('mine', 'b.txt', 'staged');
    git('add', 'b.txt');
    put('mine', 'b.txt', '1'); // As in the last commit on the disk, not in what is staged
    fs.rmSync(path.join(work, 'c.txt'));
    git('update-index', '--assume-unchanged', 'a.txt');
    await nothingMoves(() => refused(go(), 'WOULD_REPLACE', (err) => assert.deepEqual(err.paths, ['a.txt', 'b.txt', 'c.txt'])));
  });

  test('a name that differs only by its capital letters', async (t) => {
    if (!fs.existsSync(path.join(work, 'INVOICE.rptdesign'))) return t.skip('capital letters make another file here');
    theirs('Theirs', { 'New.rptdesign': design('t') });
    put('mine', 'new.rptdesign', 'mine');
    await nothingMoves(() => refused(go(), 'WOULD_REPLACE', (err) => assert.deepEqual(err.paths, ['New.rptdesign'])));
    assert.equal(read('new.rptdesign'), 'mine');
  });

  test('only what was shown is received: anything else since, or nothing', async () => {
    theirs('Theirs', { 'a.txt': '1' });
    const seen = order(await check(report));
    // The team sends again: not known here, so not received
    const later = theirs('Later', { 'b.txt': '1' });
    const other = order(await check(report));
    await nothingMoves(() => refused(receive(report, seen), 'MOVED'));
    // A commit in a terminal
    commit('mine', 'Mine', { 'm.txt': '1' });
    await nothingMoves(() => refused(receive(report, other), 'MOVED'));
    // Another branch with the same commit, and another server
    const now = order(await shareState(report));
    git('checkout', '-q', '-b', 'same');
    git('branch', '-q', '--set-upstream-to=origin/main');
    await nothingMoves(() => refused(receive(report, now), 'MOVED'));
    git('checkout', '-q', 'main');
    git('remote', 'set-url', 'origin', at('marie'));
    await nothingMoves(() => refused(receive(report, now), 'MOVED'));
    git('remote', 'set-url', 'origin', at('server.git'));
    for (const missing of ['head', 'theirs', 'place']) await refused(receive(report, { ...now, [missing]: undefined }), 'MOVED');
    await receive(report, now);
    assert.equal(git('log', '-1', '--format=%P').trim().split(' ')[1], later);
  });

  test('a commit made at the last moment, in a terminal', async () => {
    theirs('Theirs', { 'invoice.rptdesign': design('two') });
    let mine;
    await refused(go({ beforeMove: async () => { mine = commit('mine', 'Mine', { 'm.txt': '1' }); } }), 'MOVED');
    assert.deepEqual([head(), read('invoice.rptdesign')], [mine, design('one')]);
    // Or a change of a file
    await refused(go({ beforeMove: async () => put('mine', 'invoice.rptdesign', 'late') }), 'WOULD_REPLACE', (err) => assert.deepEqual(err.paths, ['invoice.rptdesign']));
    assert.deepEqual([head(), read('invoice.rptdesign')], [mine, 'late']);
    put('mine', 'invoice.rptdesign', design('one'));
    // Or a file that Git ignores, in the place of one that arrives: only Git itself can see it now
    fs.appendFileSync(path.join(work, '.git', 'info', 'exclude'), 'ignored.*\n');
    theirs('Theirs', { 'ignored.txt': 't' });
    await refused(go({ beforeMove: async () => put('mine', 'ignored.txt', 'late') }), 'WOULD_REPLACE', (err) => assert.deepEqual(err.paths, ['ignored.txt']));
    assert.deepEqual([head(), read('ignored.txt'), read('invoice.rptdesign')], [mine, 'late', design('one')]);
  });

  test('the open report: told before it changes, and never taken away', async () => {
    theirs('Theirs', { 'a.txt': '1' });
    const told = [];
    await go({ beforeMove: async (what) => told.push([what, read('invoice.rptdesign')]) });
    theirs('Theirs', { 'invoice.rptdesign': design('two') });
    await go({ beforeMove: async (what) => told.push([what, read('invoice.rptdesign')]) });
    assert.deepEqual(told, [[{ isOpenChanged: false }, design('one')], [{ isOpenChanged: true }, design('one')]]);
    theirs('Theirs', { 'invoice.rptdesign': design('three') });
    await nothingMoves(() => assert.rejects(go({ beforeMove: async () => { throw new Error('no space'); } }), /no space/));
    theirs('Gone', { 'invoice.rptdesign': null });
    await nothingMoves(() => refused(go(), 'OPEN_DELETED'));
  });

  test('a program that runs after a merge asks first', async () => {
    const trap = at('trap');
    theirs('Theirs', { 'a.txt': '1' });
    const seen = order(await check(report));
    hook('post-merge', `touch "${trap}"`);
    await nothingMoves(() => refused(receive(report, seen), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, ['post-merge'])));
    assert.equal(fs.existsSync(trap), false);
    await receive(report, { ...seen, allowPrograms: true });
    assert.equal(fs.existsSync(trap), true);
  });

  test('settings of the user that change a merge do not change this one', async () => {
    const id = theirs('Theirs', { 'invoice.rptdesign': design('two') });
    git('config', 'branch.main.mergeOptions', '--squash --no-ff --autostash');
    git('config', 'merge.ff', 'false');
    git('config', 'merge.verifySignatures', 'true');
    git('config', 'merge.autoStash', 'true');
    assert.equal((await go()).id, id);
    assert.deepEqual([head(), git('status', '--porcelain')], [id, '']);
  });

  test('a filter that fails, as Git LFS without a network: nothing moves at all', async () => {
    theirs('Theirs', { 'a1.txt': '1', '.gitattributes': '*.bin filter=x\n', 'z.bin': 'z', 'invoice.rptdesign': design('two') });
    const flag = path.join(own, 'online');
    fs.appendFileSync(path.join(own, '.gitconfig'), `[filter "x"]\nclean = cat\nsmudge = ${script(path.join(own, 'smudge'), `test -f "${flag}" && exec cat; echo "no network password=hunter2" >&2; exit 1`)}\nrequired = true\n`);
    await nothingMoves(() => refused(go(), 'REFUSED', (err) => {
      assert.match(err.said, /no network/);
      assert.doesNotMatch(err.said, /hunter2/);
    }));
    fs.writeFileSync(flag, '');
    await go();
    assert.deepEqual([read('z.bin'), read('a1.txt'), git('status', '--porcelain')], ['z', '1', '']);
  });

  test('while files are put in place, nothing is stopped: neither by Stop nor by a time limit', async () => {
    const id = theirs('Theirs', { 'a.txt': '1', 'z.txt': '2' });
    // Slow, and it would fail when stopped. The first use is the trial
    const [seen, slow] = [at('seen'), at('slow')];
    fs.appendFileSync(path.join(own, '.gitconfig'), `[filter "x"]\nclean = cat\nsmudge = "if test -f ${slow}; then touch ${seen}; sleep 3; fi; cat"\nrequired = true\n`);
    fs.writeFileSync(path.join(work, '.git', 'info', 'attributes'), 'z.txt filter=x\n');
    const running = go({ limit: 60_000, beforeMove: async () => fs.writeFileSync(slow, '') });
    await until(() => fs.existsSync(seen));
    await stopNetwork(report);
    assert.equal(head() === id, false); // Still at work
    assert.equal((await running).id, id);
    assert.deepEqual([read('a.txt'), read('z.txt'), git('status', '--porcelain')], ['1', '2', '']);
    // Too long: it goes on, this is said, and nothing else starts
    fs.rmSync(seen);
    fs.rmSync(slow);
    const next = theirs('Next', { 'b.txt': '1', 'z.txt': '3' });
    let isOver = false;
    await refused(go({ placing: 700, beforeMove: async () => fs.writeFileSync(slow, ''), whenOver: () => { isOver = true; } }), 'STILL_WORKING');
    await refused(check(report), 'STILL_WORKING');
    await until(() => isOver);
    assert.deepEqual([head(), read('b.txt'), read('z.txt'), git('status', '--porcelain')], [next, '1', '3', '']);
    assert.equal((await check(report)).receive.length, 0);
  });

  test('a program that never ends after the merge is stopped, and the commits are received', async () => {
    const id = theirs('Theirs', { 'a.txt': '1' });
    hook('post-merge', 'sleep 60');
    await check(report, { allowPrograms: true });
    assert.equal((await go({ placing: 1500, grace: [500, 500] })).id, id);
    assert.deepEqual([head(), read('a.txt'), git('status', '--porcelain')], [id, '1', '']);
  });

  test('stopped before the files are touched: all is as before', async () => {
    commit('mine', 'Mine', { 'm.txt': '1' });
    theirs('Theirs', { 'a.txt': '1' });
    const gpg = script(path.join(own, 'gpg'), `touch "${at('signing')}"; sleep 30`);
    fs.appendFileSync(path.join(own, '.gitconfig'), `[commit]\ngpgSign = true\n[gpg]\nprogram = ${gpg}\n`);
    await nothingMoves(async () => {
      const running = refused(go(), 'STOPPED');
      await until(() => fs.existsSync(at('signing')));
      await stopNetwork(report);
      await running;
    });
    await nothingMoves(() => refused(go({ limit: 1500 }), 'TOO_SLOW'));
  });

  test('the content of a file that is not on this computer: said before anything moves', async () => {
    const id = theirs('Theirs', { 'a.txt': 'only there', 'b.txt': '2' });
    await check(report);
    const blob = head(work, `${id}:a.txt`);
    fs.rmSync(path.join(work, '.git', 'objects', blob.slice(0, 2), blob.slice(2)));
    const seen = order(await shareState(report));
    await nothingMoves(() => refused(receive(report, seen), 'NOT_COMPLETE'));
  });
});

describe('The comparison of the two sides', () => {
  test('only for a report changed on both, without its passwords', async () => {
    const secret = (value) => `    <property name="odaPassword">${value}</property>\n`;
    commit('mine', 'Mine', { 'invoice.rptdesign': design('mine', secret('hunterone')), 'sub/order.rptdesign': null });
    theirs('Theirs', { 'invoice.rptdesign': design('theirs', secret('huntertwo')), 'sub/order.rptdesign': design('kept'), 'a.txt': '1' });
    await check(report);
    const seen = await share.compareSides(report, 'invoice.rptdesign');
    assert.deepEqual([seen.mine.includes('mine'), seen.theirs.includes('theirs'), seen.hidden, seen.summary.changed.items.some((i) => i.name === 'theirs')], [true, true, true, true]);
    assert.doesNotMatch(JSON.stringify(seen), /hunter/);
    const gone = await share.compareSides(report, 'sub/order.rptdesign');
    assert.deepEqual([gone.mine, gone.theirs.includes('kept'), gone.summary], ['', true, null]);
    for (const name of ['a.txt', '../x', 'notes.txt', undefined]) await refused(share.compareSides(report, name), 'NOT_IN_LIST');
  });
});

describe('Send', () => {
  const secret = (value) => `    <property name="odaPassword">${value}</property>\n`;
  const order = ({ head: from, theirs: to, place }, more) => ({ head: from, theirs: to, place, ...more });
  const go = async (more) => send(report, order(await check(report, { allowPrograms: true }), more));
  const onServer = (ref = 'main') => head(at('server.git'), ref);
  const serverRefs = () => gitIn(at('server.git'), 'for-each-ref', '--format=%(refname)').trim().split('\n');

  test('the commits arrive, and nothing else: no tag, no other branch, no commit made after', async () => {
    const shown = commit('mine', 'Mine', { 'a.txt': '1' });
    git('tag', '-a', '-m', 'x', 'v1');
    git('branch', 'other');
    git('config', 'push.followTags', 'true');
    git('config', 'push.default', 'matching');
    git('config', '--add', 'remote.origin.push', '+refs/heads/*:refs/heads/*');
    const seen = order(await check(report));
    const later = commit('mine', 'After', { 'b.txt': '1' });
    await refused(send(report, seen), 'MOVED');
    assert.notEqual(onServer(), shown);
    // Made while it is being sent
    git('reset', '-q', '--hard', shown);
    hook('pre-push', `unset $(git rev-parse --local-env-vars); cd "${work}" && git merge -q --ff-only ${later}`);
    const done = await send(report, { ...seen, allowPrograms: true });
    assert.equal(head(), later);
    assert.equal(onServer(), shown);
    assert.deepEqual([done.send.map((c) => c.id), done.theirs, done.checkedAt > 0], [[later], shown, true]);
    assert.deepEqual(serverRefs(), ['refs/heads/main']);
  });

  test('another server, another branch, or something else on the server than what was shown', async () => {
    commit('mine', 'Mine', { 'a.txt': '1' });
    const seen = order(await check(report));
    const before = onServer();
    gitIn(base, 'init', '-q', '--bare', 'elsewhere.git');
    git('remote', 'set-url', 'origin', at('elsewhere.git'));
    await refused(send(report, { ...seen, publish: true }), 'MOVED');
    git('remote', 'set-url', 'origin', at('server.git'));
    git('checkout', '-q', '-b', 'same');
    await refused(send(report, { ...seen, publish: true }), 'MOVED');
    git('checkout', '-q', 'main');
    for (const missing of ['head', 'theirs', 'place']) await refused(send(report, { ...seen, [missing]: undefined }), 'MOVED');
    assert.equal(onServer(), before);
    assert.equal(gitIn(at('elsewhere.git'), 'for-each-ref'), '');
  });

  test('a server that moved is never overwritten: receive first', async () => {
    commit('mine', 'Mine', { 'a.txt': '1' });
    const seen = order(await check(report));
    const other = theirs('Theirs', { 'b.txt': '1' });
    git('config', 'push.force', 'true');
    await refused(send(report, seen), 'RECEIVE_FIRST');
    assert.equal(onServer(), other);
    // The Check that follows shows it
    const now = await shareState(report);
    assert.deepEqual(now.receive.map((c) => c.id), [other]);
    // Known here: not even asked
    git('config', 'core.sshCommand', 'false');
    git('config', '--unset', 'core.sshCommand');
    fs.renameSync(at('server.git'), at('away.git'));
    await refused(send(report, order(now)), 'RECEIVE_FIRST');
    fs.renameSync(at('away.git'), at('server.git'));
    // The team sends at the very moment of ours
    await receive(report, order(now));
    commit('marie', 'At once', { 'c.txt': '1' });
    hook('pre-push', `unset $(git rev-parse --local-env-vars); git -C "${at('marie')}" push -q origin HEAD:main`);
    await refused(go({ allowPrograms: true }), 'RECEIVE_FIRST');
    assert.equal(onServer(), head(at('marie')));
  });

  test('a protected branch: the server refuses, its words are shown, without a password', async () => {
    script(path.join(at('server.git'), 'hooks', 'pre-receive'), 'echo "branch protected, ask Marie. password=hunter2 filepass77" >&2; exit 1');
    const before = onServer();
    commit('mine', 'Mine', { 'invoice.rptdesign': design('x', secret('filepass77')) });
    await refused(go({ allowSecrets: true, allowPrograms: true }), 'REFUSED', (err) => {
      assert.match(err.said, /branch protected, ask Marie/);
      assert.doesNotMatch(err.said, /hunter2|filepass77/);
    });
    assert.equal(onServer(), before);
  });

  test('the first time: asked with the address, then the branch follows the server', async () => {
    git('checkout', '-q', '-b', 'fresh');
    const id = commit('mine', 'New', { 'a.txt': '1' });
    const config = fs.readFileSync(path.join(work, '.git', 'config'), 'utf8');
    for (const publish of [undefined, 'yes', false]) await refused(go({ publish }), 'ASK_PUBLISH', (err) => assert.deepEqual([err.address, err.branch], [at('server.git'), 'fresh']));
    assert.deepEqual([serverRefs(), fs.readFileSync(path.join(work, '.git', 'config'), 'utf8')], [['refs/heads/main'], config]);
    const done = await go({ publish: true });
    assert.deepEqual([done.isPublished, done.theirs, done.send, onServer('fresh')], [true, id, [], id]);
    assert.deepEqual(git('config', '--get-regexp', '^branch\\.fresh').trim().split('\n'), ['branch.fresh.remote origin', 'branch.fresh.merge refs/heads/fresh']);
    await refused(go(), 'NOTHING_TO_SEND');
  });

  test('a name that the server cannot take is a refusal, not something to receive', async () => {
    gitIn(at('server.git'), 'branch', 'fresh', 'main');
    git('checkout', '-q', '-b', 'fresh/one');
    commit('mine', 'New', { 'a.txt': '1' });
    await refused(go({ publish: true }), 'REFUSED', (err) => assert.match(err.said, /fresh/));
    assert.deepEqual([serverRefs(), (await shareState(report)).isPublished], [['refs/heads/fresh', 'refs/heads/main'], false]);
  });

  test('a password in any of the commits asks, also one taken away since. One that the server has does not', async () => {
    commit('mine', 'known', { 'invoice.rptdesign': design('one', secret('known-value')) });
    git('push', '-q');
    commit('mine', 'a', { 'sub/order.rptdesign': design('x', secret('hunterone')), 'db.properties': 'db.password=huntertwo\n', 'invoice.rptdesign': design('two', secret('known-value')) });
    commit('mine', 'b', { 'sub/order.rptdesign': design('x'), 'db.properties': null, 'moved.rptdesign': design('two', secret('known-value')) });
    fs.writeFileSync(path.join(work, 'logo.png'), Buffer.from('\x89PNG\0 password="hunterpng"', 'latin1'));
    git('add', 'logo.png');
    git('commit', '-q', '-m', 'c');
    const before = onServer();
    await refused(go(), 'ASK_SECRETS', (err) => {
      assert.deepEqual(err.secrets, [{ path: 'db.properties', names: [''] }, { path: 'sub/order.rptdesign', names: [''] }]);
      assert.doesNotMatch(JSON.stringify(err) + err.message, /hunter|known-value/);
    });
    await refused(go({ allowSecrets: 'yes' }), 'ASK_SECRETS');
    assert.equal(onServer(), before);
    await go({ allowSecrets: true });
    assert.equal(onServer(), head());
    commit('mine', 'd', { 'sub/order.rptdesign': design('y') });
    await go();
  });

  test('a merge: what comes from the team is not asked about, what was changed in it is', async () => {
    commit('mine', 'Mine', { 'm.txt': '1' });
    theirs('Theirs', { 'sub/order.rptdesign': design('x', secret('hunterteam')) });
    await receive(report, order(await check(report)));
    commit('marie', 'x', { 'x.txt': '1' });
    await go();
    // Put in by hand while merging
    git('checkout', '-q', '-b', 'side', 'HEAD~1');
    commit('mine', 'side', { 's.txt': '1' });
    git('checkout', '-q', 'main');
    git('merge', '-q', '--no-ff', '--no-commit', 'side');
    commit('mine', 'merge', { 'hand.rptdesign': design('x', secret('hunterhand')) });
    await refused(go(), 'ASK_SECRETS', (err) => assert.deepEqual(err.secrets.map((s) => s.path), ['hand.rptdesign']));
  });

  test('a report kept by Git LFS: its own content is searched, or it is said that it could not be', async () => {
    const text = design('x', secret('hunterlfs'));
    const oid = (await import('node:crypto')).createHash('sha256').update(text).digest('hex');
    commit('mine', 'lfs', { 'big.rptdesign': `version https://git-lfs.github.com/spec/v1\noid sha256:${oid}\nsize ${text.length}\n` });
    await refused(go(), 'ASK_SECRETS', (err) => assert.deepEqual(err.secrets, [{ path: 'big.rptdesign', names: [], unread: true }]));
    const file = path.join(work, '.git', 'lfs', 'objects', oid.slice(0, 2), oid.slice(2, 4), oid);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    await refused(go(), 'ASK_SECRETS', (err) => assert.deepEqual(err.secrets, [{ path: 'big.rptdesign', names: [''] }]));
  });

  test('"pre-push" asks first, and can refuse', async () => {
    const trap = at('trap');
    const before = onServer();
    commit('mine', 'Mine', { 'a.txt': '1' });
    const seen = order(await check(report));
    hook('pre-push', `touch "${trap}"; echo "tests are red" >&2; exit 1`);
    await refused(send(report, seen), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, ['pre-push']));
    assert.equal(fs.existsSync(trap), false);
    await refused(send(report, { ...seen, allowPrograms: true }), 'REFUSED', (err) => assert.match(err.said, /tests are red/));
    assert.deepEqual([fs.existsSync(trap), onServer()], [true, before]);
  });

  test('stopped before the server has taken it, and after', async () => {
    const inHook = (name) => script(path.join(at('server.git'), 'hooks', name), `touch "${at(name)}"; sleep 60`);
    inHook('pre-receive');
    const before = onServer();
    const id = commit('mine', 'Mine', { 'a.txt': '1' });
    const stopWhen = async (name) => {
      await until(() => fs.existsSync(at(name)));
      await stopNetwork(report);
    };
    await Promise.all([refused(go({ allowPrograms: true, grace: [500, 500] }), 'MAY_ARRIVE'), stopWhen('pre-receive')]);
    assert.equal(onServer(), before);
    assert.equal((await shareState(report)).send.length, 1);
    fs.rmSync(path.join(at('server.git'), 'hooks', 'pre-receive'));
    inHook('post-receive');
    const [done] = await Promise.all([go({ allowPrograms: true, grace: [500, 500] }), stopWhen('post-receive')]);
    assert.deepEqual([onServer(), done.theirs, done.send], [id, id, []]);
  });

  test('a line cut after the server has taken it, and a server that then says nothing', async () => {
    let isCut = true;
    let isAway = false;
    const server = await startGitServer(base, { login: 'paul:s3cret-word', cut: (req) => {
      const isSend = isCut && req.method === 'POST' && req.url.endsWith('git-receive-pack');
      isAway ||= isSend && isCut === 'away';
      return isSend || isAway;
    } });
    try {
      git('remote', 'set-url', 'origin', server.url('server.git', 'paul:s3cret-word'));
      const id = commit('mine', 'Mine', { 'a.txt': '1' });
      const done = await go();
      assert.deepEqual([onServer(), done.send], [id, []]);
      isCut = 'away';
      commit('mine', 'More', { 'a.txt': '2' });
      await refused(go(), 'SEND_UNKNOWN', (err) => assert.doesNotMatch(JSON.stringify(err) + err.message + err.said, /s3cret/));
      isCut = false;
      isAway = false;
      assert.equal((await check(report)).send.length, 0);
      // Never reached at all: nothing can have arrived
      commit('mine', 'Offline', { 'a.txt': '3' });
      const seen = order(await check(report));
      await server.stop();
      await refused(send(report, seen), 'OFFLINE');
    } finally {
      await server.stop();
    }
  });

  test('a server that takes nothing from this user', async () => {
    const server = await startGitServer(base, { login: 'paul:s3cret-word' });
    try {
      gitIn(at('server.git'), 'config', 'http.receivepack', 'false');
      git('remote', 'set-url', 'origin', server.url('server.git', 'paul:s3cret-word'));
      const before = onServer();
      commit('mine', 'Mine', { 'a.txt': '1' });
      await refused(go(), 'SIGN_IN', (err) => assert.doesNotMatch(err.said, /s3cret/));
      assert.equal(onServer(), before);
    } finally {
      await server.stop();
    }
  });
});

describe('What a review found', () => {
  const secret = (value) => `    <property name="odaPassword">${value}</property>\n`;
  const order = ({ head: from, theirs: to, place }, more) => ({ head: from, theirs: to, place, ...more });
  const sendNow = async (more) => send(report, order(await check(report, { allowPrograms: true }), more));
  const receiveNow = async (more) => receive(report, order(await check(report, { allowPrograms: true }), more));
  const onServer = (ref = 'main') => head(at('server.git'), ref);
  const onServerNow = () => gitIn(at('server.git'), 'for-each-ref', '--format=%(refname:short)').trim().split('\n');
  const settingsOfUser = (text) => fs.appendFileSync(path.join(own, '.gitconfig'), text);
  const nothingMoves = async (action) => {
    const before = everything();
    await action();
    assert.equal(everything(), before);
  };

  // 1
  test('a branch deleted on the server hides nothing: its commits are counted, and its password is asked about', async () => {
    git('checkout', '-q', '-b', 'old');
    commit('mine', 'Old', { 'invoice.rptdesign': design('x', secret('hunterold')) });
    git('push', '-q', '-u', 'origin', 'old');
    gitIn(at('server.git'), 'update-ref', '-d', 'refs/heads/old');
    gitIn(at('server.git'), 'gc', '-q', '--prune=now');
    git('checkout', '-q', '-b', 'next');
    commit('mine', 'Next', { 'invoice.rptdesign': design('y') });
    assert.equal((await shareState(report)).send.length, 3); // Never asked: nothing is known to be there
    const seen = await check(report);
    assert.deepEqual(seen.send.map((c) => c.subject), ['Next', 'Old']);
    await refused(send(report, order(seen, { publish: true })), 'ASK_SECRETS', (err) => assert.deepEqual(err.secrets.map((s) => s.path), ['invoice.rptdesign']));
    assert.deepEqual(onServerNow(), ['main']);
    assert.ok(head(work, 'refs/remotes/origin/old')); // Left to the user
    // The same in a branch that the server knows
    git('checkout', '-q', 'main');
    git('merge', '-q', '--ff-only', 'old');
    await refused(sendNow(), 'ASK_SECRETS');
  });

  test('more would go than what was shown: nothing is sent, and the list is right again', async () => {
    git('checkout', '-q', '-b', 'old');
    commit('mine', 'Old', { 'a.txt': '1' });
    git('push', '-q', '-u', 'origin', 'old');
    git('checkout', '-q', '-b', 'next');
    commit('mine', 'Next', { 'a.txt': '2' });
    const seen = await check(report);
    assert.deepEqual(seen.send.map((c) => c.subject), ['Next']);
    gitIn(at('server.git'), 'update-ref', '-d', 'refs/heads/old');
    await refused(send(report, order(seen, { publish: true })), 'MOVED');
    assert.deepEqual([onServerNow(), (await shareState(report)).send.map((c) => c.subject)], [['main'], ['Next', 'Old']]);
    // The team took a commit back
    git('checkout', '-q', 'main');
    const first = head();
    commit('mine', 'Back', { 'b.txt': '1' });
    git('push', '-q');
    commit('mine', 'After', { 'b.txt': '2' });
    const now = await check(report);
    gitIn(at('server.git'), 'update-ref', 'refs/heads/main', first);
    await refused(send(report, order(now)), 'MOVED');
    assert.equal(onServer(), first);
    assert.deepEqual((await shareState(report)).send.map((c) => c.subject), ['After', 'Back']);
    // Or the whole branch
    const last = await check(report);
    gitIn(at('server.git'), 'branch', '-m', 'main', 'renamed');
    await refused(send(report, order(last)), 'MOVED');
    assert.deepEqual([onServerNow(), (await shareState(report)).blocked], [['renamed'], 'UPSTREAM_GONE']);
  });

  // 2
  test('stopped while the server works: never "it does not have them"', async () => {
    script(path.join(at('server.git'), 'hooks', 'pre-receive'), `trap '' INT TERM; touch "${at('started')}"; sleep 4`);
    const before = onServer();
    const id = commit('mine', 'Mine', { 'a.txt': '1' });
    const server = await startGitServer(base);
    try {
      gitIn(at('server.git'), 'config', 'http.receivepack', 'true');
      git('remote', 'set-url', 'origin', server.url('server.git'));
      const seen = await check(report);
      const running = refused(send(report, order(seen, { grace: [500, 500] })), 'MAY_ARRIVE');
      const isStarted = until(() => fs.existsSync(at('started')));
      await isStarted;
      await stopNetwork(report);
      await running;
      assert.equal(onServer(), before);
      await until(() => onServer() === id); // It did arrive
      assert.equal((await check(report)).send.length, 0);
    } finally {
      await server.stop();
    }
  });

  // 3
  const shut = (name) => fs.chmodSync(path.join(work, name), 0o555);
  const open = (name) => fs.chmodSync(path.join(work, name), 0o755);
  const filterOnce = (body) => { // Its trial works, then `body` runs
    const flag = at('flag');
    settingsOfUser(`[filter "x"]\nclean = cat\nsmudge = ${script(path.join(own, 'smudge'), `if test -f "${flag}"; then ${body}; echo "no space left" >&2; exit 1; fi; exec cat`)}\nrequired = true\n`);
    fs.appendFileSync(path.join(work, '.git', 'info', 'attributes'), '*.bin filter=x\n');
    return async () => fs.writeFileSync(flag, '');
  };
  const more = { 'a/one.txt': '1\n', 'a/gone.txt': 'g\n', 'b/two.txt': '1\n', 'b/run.sh': 'x\n' };
  const arriving = { 'a/one.txt': '2\n', 'a/gone.txt': null, 'a/new/deep.txt': 'n\n', 'b/two.txt': '2\n', 'b/new.txt': 'n\n', 'z.bin': 'z\n' };
  const teamHas = () => {
    commit('mine', 'more', more);
    fs.chmodSync(path.join(work, 'b/run.sh'), 0o755);
    git('commit', '-qam', 'run');
    git('push', '-q');
    gitIn(at('marie'), 'pull', '-q');
    return theirs('Theirs', arriving);
  };

  test('a folder that cannot be written: said before anything moves', async () => {
    teamHas();
    shut('b');
    try {
      await nothingMoves(() => refused(receiveNow(), 'CANNOT_WRITE', (err) => assert.deepEqual(err.paths, ['b'])));
    } finally {
      open('b');
    }
  });

  test('stopped in the middle: what Git had changed is put back, and nothing else', async () => {
    const id = teamHas();
    put('mine', 'notes.txt', 'edited');
    put('mine', 'staged.txt', 'staged');
    git('add', 'staged.txt');
    put('mine', 'staged.txt', 'and edited');
    put('mine', 'a/loose.txt', 'mine');
    // A folder closed at the last moment
    try {
      await nothingMoves(() => refused(receiveNow({ beforeMove: async () => shut('b') }), 'REFUSED'));
    } finally {
      open('b');
    }
    // A filter that fails after the others are written
    const breaks = filterOnce(':');
    await nothingMoves(() => refused(receiveNow({ beforeMove: breaks }), 'REFUSED', (err) => assert.match(err.said, /no space left/)));
    assert.deepEqual([read('a/one.txt'), fs.existsSync(path.join(work, 'a/new')), read('a/gone.txt'), read('a/loose.txt'), fs.statSync(path.join(work, 'b/run.sh')).mode & 0o111], ['1\n', false, 'g\n', 'mine', 0o111]);
    fs.rmSync(at('flag'));
    assert.equal((await receiveNow()).id, id);
  });

  test('what the user wrote meanwhile is never touched, and the next Receive finishes what could not be put back', async () => {
    const id = teamHas();
    const breaks = filterOnce(`printf late > "${path.join(work, 'b/two.txt')}"; chmod 555 "${path.join(work, 'a')}"`);
    const before = git('ls-files', '--stage');
    try {
      await refused(receiveNow({ beforeMove: breaks }), 'LEFT_CHANGED', (err) => assert.deepEqual(err.paths, ['a/gone.txt', 'a/one.txt', 'b/two.txt']));
    } finally {
      open('a');
    }
    assert.deepEqual([read('b/two.txt'), read('a/one.txt'), git('ls-files', '--stage')], ['late', '2\n', before]);
    fs.rmSync(at('flag'));
    // What is of the user is still named; what is of Git is not
    await refused(receiveNow(), 'WOULD_REPLACE', (err) => assert.deepEqual(err.paths, ['b/two.txt']));
    assert.equal(read('b/two.txt'), 'late');
    git('checkout', '-q', '--', 'b/two.txt');
    assert.equal((await receiveNow()).id, id);
    assert.deepEqual([read('a/one.txt'), fs.existsSync(path.join(work, 'a/gone.txt')), git('status', '--porcelain')], ['2\n', false, '']);
  });

  test('a file that Git had only begun to write, as on a full disk, is put back', async () => {
    teamHas();
    const long = '0123456789'.repeat(60_000);
    const id = theirs('Long', { 'b/two.txt': long, 'b/new.txt': long });
    const cut = (name) => `printf %s "${long.slice(0, 7)}" > "${path.join(work, name)}"`;
    const breaks = filterOnce(`${cut('b/two.txt')}; ${cut('b/new.txt')}`);
    await nothingMoves(() => refused(receiveNow({ beforeMove: breaks }), 'REFUSED'));
    fs.rmSync(at('flag'));
    assert.equal((await receiveNow()).id, id);
  });

  test('there is not enough space: known before anything moves', async () => {
    const { closedAmong, hasRoom } = await import('../../server/git-put-back.mjs');
    assert.deepEqual([hasRoom(work, 1), hasRoom(work, Number.MAX_SAFE_INTEGER)], [true, false]);
    // One that is only for reading can be replaced
    fs.chmodSync(report, 0o444);
    assert.deepEqual(closedAmong(work, ['invoice.rptdesign', 'new/way/a.txt']), []);
  });

  // 4
  test('new capital letters, or a file in the place of a folder, and Git stops in the middle: all is as before', async (t) => {
    if (!fs.existsSync(path.join(work, 'INVOICE.rptdesign'))) return t.skip('capital letters make another file here');
    commit('mine', 'more', { 'dir/a.txt': '1', 'dir/deep/b.txt': '1' });
    git('push', '-q');
    gitIn(at('marie'), 'pull', '-q');
    gitIn(at('marie'), 'mv', 'notes.txt', 'Notes.txt');
    gitIn(at('marie'), 'rm', '-q', '-r', 'dir');
    const id = theirs('Theirs', { dir: 'now a file', 'z.bin': 'z' });
    const breaks = filterOnce(':');
    const names = fs.readdirSync(work).sort();
    await nothingMoves(() => refused(receiveNow({ beforeMove: breaks }), 'REFUSED'));
    assert.deepEqual([fs.readdirSync(work).sort(), read('dir/deep/b.txt')], [names, '1']);
    fs.rmSync(at('flag'));
    assert.equal((await receiveNow()).id, id);
  });

  test('the team changes only the capital letters of a name, or turns a folder into a file', async (t) => {
    if (!fs.existsSync(path.join(work, 'INVOICE.rptdesign'))) return t.skip('capital letters make another file here');
    commit('mine', 'more', { 'dir/a.txt': '1', 'dir/deep/b.txt': '1' });
    git('push', '-q');
    gitIn(at('marie'), 'pull', '-q');
    const rename = (from, to) => gitIn(at('marie'), 'mv', from, to);
    rename('notes.txt', 'Notes.txt');
    rename('sub', 'Sub.tmp');
    rename('Sub.tmp', 'Sub');
    const id = theirs('Renamed', { 'a.txt': '1' });
    put('mine', 'notes.txt', 'edited');
    await nothingMoves(() => refused(receiveNow(), 'WOULD_REPLACE', (err) => assert.ok(err.paths.includes('notes.txt'))));
    git('checkout', '-q', '--', 'notes.txt');
    assert.equal((await receiveNow()).id, id);
    assert.deepEqual([fs.readdirSync(work).filter((name) => /notes|sub/i.test(name)), git('status', '--porcelain')], [['Notes.txt', 'Sub'], '']);
    // A folder that becomes a file
    gitIn(at('marie'), 'rm', '-q', '-r', 'dir');
    const next = theirs('File', { dir: 'now a file' });
    fs.appendFileSync(path.join(work, '.git', 'info', 'exclude'), 'ignored.*\n');
    put('mine', 'dir/deep/ignored.txt', 'mine');
    await nothingMoves(() => refused(receiveNow(), 'WOULD_REPLACE', (err) => assert.deepEqual(err.paths, ['dir/deep/ignored.txt'])));
    fs.rmSync(path.join(work, 'dir/deep/ignored.txt'));
    assert.equal((await receiveNow()).id, next);
    assert.deepEqual([read('dir'), git('status', '--porcelain')], ['now a file', '']);
  });

  // 5
  test('a server that is a folder is found as Git finds it, and its checks are asked about', async () => {
    const real = at('server.git');
    fs.cpSync(real, at('odd.git#a'), { recursive: true });
    gitIn(base, 'init', '-q', '--separate-git-dir', at('apart.git'), 'linked');
    for (const folder of [real, at('odd.git#a'), at('apart.git')]) script(path.join(folder, 'hooks', 'pre-receive'), 'exit 0');
    const asks = { [at('server')]: real, [`file://localhost${real}`]: real, [`file://${at('odd.git#a')}`]: at('odd.git#a'), [`file://${at('server%2Egit')}`]: real, [at('linked')]: at('apart.git'), '../server': real };
    for (const [address, folder] of Object.entries(asks)) {
      git('remote', 'set-url', 'origin', address);
      await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, [`pre-receive (${folder})`], address));
    }
    // A local address without a folder that we know: asked, before Git is
    git('remote', 'set-url', 'origin', at('nowhere'));
    await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, ['remote.origin.url']));
    // Only another computer knows these
    git('remote', 'set-url', 'origin', 'https://127.0.0.1:1/a.git');
    await refused(check(report), 'OFFLINE');
  });

  test('the checks that a server names elsewhere: asked again when one changes', async () => {
    const hooks = path.join(at('server.git'), 'own-hooks');
    gitIn(at('server.git'), 'config', 'core.hooksPath', 'own-hooks');
    script(path.join(hooks, 'pre-receive'), 'exit 0');
    await refused(check(report), 'ASK_PROGRAMS', (err) => assert.ok(err.programs.includes(`pre-receive (${at('server.git')})`)));
    await check(report, { allowPrograms: true });
    await check(report);
    script(path.join(hooks, 'pre-receive'), 'exit 0 # changed');
    await refused(check(report), 'ASK_PROGRAMS');
  });

  // 6
  test('a content or a commit that Git was told to read as another one: what is really sent is searched', async () => {
    commit('mine', 'Mine', { 'invoice.rptdesign': design('x', secret('hunterreal')) });
    put('mine', 'clean.txt', design('x'));
    git('replace', git('rev-parse', 'HEAD:invoice.rptdesign').trim(), git('hash-object', '-w', 'clean.txt').trim());
    await refused(sendNow(), 'ASK_SECRETS');
    git('replace', '-d', git('rev-parse', 'HEAD~0:invoice.rptdesign').trim());
    // The commit with it is hidden from the history: by a replacement, then by a graft
    commit('mine', 'Clean', { 'invoice.rptdesign': design('y') });
    git('replace', '--graft', 'HEAD', 'origin/main');
    assert.equal((await check(report)).send.length, 2);
    await refused(sendNow(), 'ASK_SECRETS');
    git('replace', '-d', 'HEAD');
    fs.writeFileSync(path.join(work, '.git', 'info', 'grafts'), `${head()} ${head(work, 'origin/main')}\n`);
    assert.equal((await check(report)).send.length, 2);
    await refused(sendNow(), 'ASK_SECRETS');
  });

  test('a report that Git was told to read as another one: receiving puts the real one', async () => {
    commit('mine', 'Mine', { 'm.txt': '1' });
    const id = theirs('Theirs', { 'sub/order.rptdesign': design('real') });
    await check(report);
    put('mine', 'fake.txt', design('fake'));
    git('replace', git('rev-parse', `${id}:sub/order.rptdesign`).trim(), git('hash-object', '-w', 'fake.txt').trim());
    await receiveNow();
    assert.equal(read('sub/order.rptdesign'), design('real'));
  });

  // 7
  test('an address to send to, set by the user: it is shown, and it is the one that is asked', async () => {
    gitIn(base, 'clone', '-q', '--bare', 'server.git', 'push.git');
    theirs('Theirs', { 't.txt': '1' });
    settingsOfUser(`[url "${at('push.git')}"]\npushInsteadOf = ${at('server.git')}\n`);
    const seen = await check(report);
    assert.deepEqual([seen.blocked, seen.sendBlocked, seen.server], [null, null, { name: 'origin', address: at('server.git'), sendAddress: at('push.git') }]);
    await receive(report, order(seen));
    const id = commit('mine', 'Mine', { 'm.txt': '1' });
    // That place has less than the other: more would go than what was shown
    await refused(sendNow(), 'MOVED');
    const now = await shareState(report);
    assert.deepEqual(now.send.map((c) => c.subject), ['Mine', 'Theirs']);
    await send(report, order(now));
    assert.deepEqual([head(at('push.git'), 'main'), onServer() === id], [id, false]);
    // A new branch: the question says where it really goes
    git('checkout', '-q', '-b', 'fresh');
    commit('mine', 'Fresh', { 'f.txt': '1' });
    await refused(sendNow(), 'ASK_PUBLISH', (err) => assert.equal(err.address, at('push.git')));
    await sendNow({ publish: true });
    assert.equal(head(at('push.git'), 'fresh'), head());
    assert.deepEqual(onServerNow(), ['main']);
    // It cannot be reached: Check and Receive still work
    git('checkout', '-q', 'main');
    fs.renameSync(at('push.git'), at('away.git'));
    commit('marie', 'More', { 't.txt': '2' });
    gitIn(at('marie'), 'push', '-q', `file://${at('server.git')}`, 'HEAD:main');
    assert.equal((await check(report, { allowPrograms: true })).receive.length, 1);
  });

  test('an address to send to, set by the repository: Check and Receive work, Send does not', async () => {
    const id = theirs('Theirs', { 't.txt': '1' });
    const settings = [['remote.origin.pushurl', at('other.git')], ['remote.pushDefault', 'backup'], ['branch.main.pushRemote', 'backup'], ['remote.origin.mirror', 'true'], [`url.${at('x')}.pushInsteadOf`, at('server.git')]];
    for (const [name, value] of settings) {
      git('config', name, value);
      const allow = { allowPrograms: /^url/.test(name) };
      const seen = await check(report, allow);
      assert.deepEqual([seen.blocked, seen.sendBlocked, seen.receive.length], [null, 'OTHER_ADDRESS', 1], name);
      await refused(send(report, order(seen, allow)), 'OTHER_ADDRESS');
      git('config', '--unset-all', name);
    }
    git('remote', 'set-url', '--add', 'origin', at('second.git'));
    const seen = await check(report);
    assert.equal(seen.sendBlocked, 'OTHER_ADDRESS');
    assert.equal((await receive(report, order(seen))).id, id);
  });

  // 8
  test('a copy of one branch only: a new branch is followed after it is sent', async () => {
    gitIn(base, 'clone', '-q', '--single-branch', `file://${at('server.git')}`, 'single');
    work = at('single');
    report = path.join(work, 'invoice.rptdesign');
    git('checkout', '-q', '-b', 'fresh');
    commit('single', 'Fresh', { 'a.txt': '1' });
    const done = await sendNow({ publish: true });
    assert.deepEqual([done.isPublished, done.send], [true, []]);
    commit('single', 'More', { 'a.txt': '2' });
    await sendNow();
    assert.equal(onServer('fresh'), head());
  });

  // 9
  test('a way to merge set for the branch or for all: the branch goes to the very commit that was meant', async () => {
    for (const [i, [name, value]] of [['branch.main.mergeOptions', '-s ours'], ['pull.twohead', 'ours'], ['branch.main.mergeOptions', '--no-commit --no-ff']].entries()) {
      const id = theirs(`Theirs ${i}`, { 'a.txt': String(i) });
      git('config', name, value);
      await receiveNow();
      assert.deepEqual([head(), read('a.txt'), git('status', '--porcelain')], [id, String(i), ''], `${name} ${value}`);
      git('config', '--unset', name);
    }
    git('checkout', '-q', '-b', 'a=b');
    git('branch', '-q', '--set-upstream-to=origin/main');
    git('config', 'branch.a=b.mergeOptions', '-s ours');
    const id = theirs('Theirs', { 'a.txt': 'x' });
    await receiveNow();
    assert.equal(head(), id);
  });

  test('a commit that a program makes right after the merge is not a failure', async () => {
    const id = theirs('Theirs', { 'a.txt': '1' });
    hook('post-merge', 'git commit -q --allow-empty -m after');
    assert.equal((await receiveNow({ allowPrograms: true })).id, id);
    assert.equal(head(work, 'HEAD~1'), id);
  });

  // 10
  test('settings of the repository that send the work or the sign-in elsewhere are asked about', async () => {
    const all = { 'http.proxy': 'http://x.test', 'http.https://h.test/.proxy': 'http://x.test', 'http.sslVerify': 'false', 'http.sslCAInfo': '/x', 'http.sslCAPath': '/x', 'http.cookieFile': '/x', 'http.saveCookies': 'true', 'http.curloptResolve': 'h.test:443:127.0.0.1', 'http.followRedirects': 'true', 'push.pushOption': 'ci.skip',
      'lfs.url': 'http://x.test', 'lfs.pushurl': 'http://x.test', 'remote.origin.lfsurl': 'http://x.test', 'remote.origin.lfspushurl': 'http://x.test', 'remote.lfsdefault': 'x', 'remote.lfspushdefault': 'x', 'lfs.standalonetransferagent': 'x', 'lfs.https://h.test.standalonetransferagent': 'x', 'lfs.customtransfer.x.path': '/x', 'lfs.customtransfer.x.args': 'x', 'lfs.extension.x.clean': '/x', 'lfs.extension.x.smudge': '/x' };
    for (const [name, value] of Object.entries(all)) {
      git('config', name, value);
      await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs.map((p) => p.toLowerCase()), [name.toLowerCase()]));
      git('config', '--unset', name);
    }
    for (const [name, value] of [['http.sslVerify', 'true'], ['http.saveCookies', 'false'], ['http.followRedirects', 'initial'], ['http.proxy', '']]) git('config', name, value);
    await check(report);
  });

  test('".lfsconfig" in the repository, of here or arriving: asked about when Git LFS is used', async () => {
    put('mine', '.lfsconfig', '[lfs]\nurl = http://x.test\n[lfs]\nfetchexclude = x\n');
    await check(report);
    settingsOfUser('[filter "lfs"]\nclean = cat\nsmudge = cat\n');
    await refused(check(report), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, ['lfs.url (.lfsconfig)']));
    fs.rmSync(path.join(work, '.lfsconfig'));
    await check(report);
    theirs('Theirs', { '.lfsconfig': '[lfs]\npushurl = http://x.test\n' });
    const seen = await check(report);
    await nothingMoves(() => refused(receive(report, order(seen)), 'ASK_PROGRAMS', (err) => assert.deepEqual(err.programs, ['lfs.pushurl (.lfsconfig)'])));
  });

  // 11
  test('the checks of the team can read accents, and what Git says is still understood', async () => {
    commit('mine', 'Mine', { 'a.txt': '1' });
    hook('pre-push', `locale charmap > "${at('charmap')}"; echo "$LANGUAGE" >> "${at('charmap')}"`);
    const old = process.env.LANG;
    process.env.LANG = 'fr_FR.UTF-8';
    try {
      await sendNow({ allowPrograms: true });
    } finally {
      if (old === undefined) delete process.env.LANG;
      else process.env.LANG = old;
    }
    assert.equal(fs.readFileSync(at('charmap'), 'utf8'), 'UTF-8\nC\n');
    git('remote', 'set-url', 'origin', 'https://127.0.0.1:1/a.git');
    await refused(check(report, { allowPrograms: true }), 'OFFLINE');
  });

  test('the words for files that only the terminal can put together are true', async () => {
    commit('mine', 'Mine', { 'notes.txt': 'mine', 'invoice.rptdesign': design('mine') });
    theirs('Theirs', { 'notes.txt': 'theirs', 'invoice.rptdesign': design('theirs') });
    await refused(receiveNow({ choices: { 'invoice.rptdesign': 'mine' } }), 'OTHER_CONFLICTS', (err) => assert.deepEqual(err.paths, ['notes.txt']));
    assert.throws(() => git('pull', '-q', '--no-rebase', '--no-commit'));
    git('checkout', 'MERGE_HEAD', '--', 'invoice.rptdesign');
    put('mine', 'notes.txt', 'both');
    git('add', 'notes.txt');
    git('commit', '-q', '-m', 'Both');
    assert.deepEqual([read('invoice.rptdesign'), read('notes.txt'), git('status', '--porcelain'), (await check(report)).receive], [design('theirs'), 'both', '', []]);
  });

  // 12
  test('a history with two common points: a report that Git would mix is a question', async () => {
    const lines = (a, b) => `<report>\n${a}\n1\n2\n3\n4\n5\n6\n7\n8\n${b}\n</report>\n`;
    commit('mine', 'base', { 'x.rptdesign': lines('a', 'b') });
    git('push', '-q');
    gitIn(at('marie'), 'pull', '-q');
    commit('mine', 'm1', { 'x.rptdesign': lines('a-mine', 'b') });
    const other = theirs('t1', { 'x.rptdesign': lines('a', 'b-theirs') });
    await check(report);
    // Each one takes the commit of the other, and keeps its own report
    gitIn(at('marie'), 'fetch', '-q', at('mine'), 'main');
    gitIn(at('marie'), 'merge', '-q', '-s', 'ours', '-m', 'cross', 'FETCH_HEAD');
    gitIn(at('marie'), 'push', '-q', 'origin', 'HEAD');
    git('merge', '-q', '-s', 'ours', '-m', 'cross', other);
    const seen = await check(report);
    assert.equal(git('merge-base', '--all', seen.head, seen.theirs).trim().split('\n').length, 2);
    assert.deepEqual(seen.both.map((b) => b.path), ['x.rptdesign']);
    await nothingMoves(() => refused(receive(report, order(seen)), 'ASK_SIDES'));
    await receive(report, order(seen, { choices: { 'x.rptdesign': 'theirs' } }));
    assert.equal(read('x.rptdesign'), lines('a', 'b-theirs'));
  });
});
