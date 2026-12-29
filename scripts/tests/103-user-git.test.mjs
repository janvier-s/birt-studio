import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

// Before the import: never the settings of the user, of Git or of BIRT Studio
const ALL = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'birt-user-git-')));
const own = path.join(ALL, 'home');
for (const name of Object.keys(process.env)) if (/^(GIT_|EMAIL$|XDG_CONFIG)/.test(name)) delete process.env[name];
Object.assign(process.env, { HOME: own, USERPROFILE: own, GIT_CONFIG_NOSYSTEM: '1', BIRT_STUDIO_HOME: path.join(ALL, 'studio') });
const { hashOf } = await import('../../server/studio-home.mjs');
const { commitFiles, commitReport, gitState, startRepository } = await import('../../server/user-git.mjs');
const { reportCommits } = await import('../../server/versions.mjs');
const { listChanges } = await import('../../server/git-changes.mjs');

const IDENTITY = '[user]\nname = Marie\nemail = marie@example.test\n';
let count = 0;
let work;
const git = (...args) => execFileSync('git', args, { cwd: work, encoding: 'utf8', stdio: 'pipe' });
const write = (name, text) => {
  const file = path.join(work, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const script = (file, body) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return file;
};
const hook = (name, body) => script(path.join(work, '.git', 'hooks', name), body);
const filesOf = (commit = 'HEAD') => git('show', '--format=', '--name-only', '-z', commit).split('\0').filter(Boolean);
const head = () => git('rev-parse', 'HEAD').trim();
const status = () => git('status', '--porcelain');
const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const go = (report, more) => commitReport(report, { message: 'A change', ...more });
/** A repository with one commit of a.rptdesign, changed since */
const changed = () => {
  git('init', '-q', '-b', 'main');
  const report = write('a.rptdesign', 'one');
  git('add', '.');
  git('commit', '-q', '-m', 'first');
  write('a.rptdesign', 'two');
  return report;
};

beforeEach(() => {
  work = path.join(ALL, `work ${++count}`);
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, '.gitconfig'), IDENTITY);
});
after(() => fs.rmSync(ALL, { recursive: true, force: true }));

describe('The commit of one report', () => {
  test('holds this report only, with the name of the user', async () => {
    git('init', '-q', '-b', 'main');
    const report = write('a.rptdesign', '<report>one</report>');
    write('changed.txt', '1');
    git('add', '.');
    git('commit', '-q', '-m', 'first');
    write('a.rptdesign', 'two');
    write('changed.txt', '2');
    write('staged.txt', 'x');
    git('add', 'staged.txt');
    const seen = await gitState(report);
    assert.deepEqual([seen.repository, seen.state, seen.blocked, seen.programs, seen.last], [{ root: work, branch: 'main' }, 'changed', null, [], '<report>one</report>']);
    const made = await commitReport(report, { message: '  Fix the total\n\n#12 of the list ' });
    assert.deepEqual(made, { id: head(), subject: 'Fix the total' });
    assert.equal(git('log', '-1', '--format=%an <%ae>|%b').trim(), 'Marie <marie@example.test>|#12 of the list');
    assert.deepEqual(filesOf(), ['a.rptdesign']);
    assert.equal(status(), ' M changed.txt\nA  staged.txt\n');
    assert.equal((await gitState(report)).state, 'same');
  });

  test('odd names stay one file', async () => {
    git('init', '-q');
    write('sub/b.rptdesign', 'b');
    for (const name of ['-a.rptdesign', '*.rptdesign', 'été 1.rptdesign', ':(top)b.rptdesign']) {
      const report = write(`sub/${name}`, 'one');
      await go(report);
      assert.deepEqual(filesOf().map((f) => f.normalize('NFC')), [`sub/${name}`]);
      write(`sub/${name}`, 'two');
      await go(report);
      assert.deepEqual(filesOf().map((f) => f.normalize('NFC')), [`sub/${name}`]);
    }
    assert.equal(status(), '?? sub/b.rptdesign\n');
  });

  test('the first commit of a new repository', async () => {
    const report = write('a.rptdesign', 'one');
    write('b.rptdesign', 'b');
    assert.deepEqual(await gitState(report), { repository: null, folder: work, canStart: true });
    assert.deepEqual(await startRepository(report), { root: work });
    assert.throws(head);
    assert.equal((await gitState(report)).state, 'new');
    await go(report);
    assert.equal(git('rev-list', '--count', 'HEAD').trim(), '1');
    assert.deepEqual(filesOf(), ['a.rptdesign']);
    assert.equal(status(), '?? b.rptdesign\n');
  });

  test('a check that refuses is heard, and nothing changes', async () => {
    const report = changed();
    hook('commit-msg', 'echo "no ticket number" >&2; echo "password=hunter2"; cat a.rptdesign; exit 1');
    write('a.rptdesign', '<oda-data-source name="Main"><encrypted-property name="odaPassword">c2VjcmV0MTIz</encrypted-property></oda-data-source>');
    hook('pre-commit', "sed 's/<[^>]*>//g' a.rptdesign");
    const before = head();
    await assert.rejects(go(report, { allowPrograms: true }), (err) => {
      assert.equal(err.code, 'REFUSED');
      assert.match(err.said, /no ticket number/);
      assert.ok(!/hunter2|c2VjcmV0MTIz/.test(err.said + err.message), err.said);
      return true;
    });
    assert.deepEqual([head(), status()], [before, ' M a.rptdesign\n']);
  });

  test('a new file whose commit fails is not left half added', async () => {
    git('init', '-q');
    const first = write('a.rptdesign', 'one');
    hook('pre-commit', 'exit 1');
    await assert.rejects(go(first, { allowPrograms: true }), { code: 'REFUSED' });
    assert.equal(status(), '?? a.rptdesign\n');
    fs.rmSync(path.join(work, '.git', 'hooks', 'pre-commit'));
    await go(first);
    hook('pre-commit', 'exit 1');
    const second = write('new.rptdesign', 'one');
    await assert.rejects(go(second, { allowPrograms: true }), { code: 'REFUSED' });
    assert.equal(status(), '?? new.rptdesign\n');
    // Prepared by the user: it stays so
    git('add', 'new.rptdesign');
    await assert.rejects(go(second), { code: 'REFUSED' });
    assert.equal(status(), 'A  new.rptdesign\n');
  });

  const locks = () => fs.readdirSync(path.join(work, '.git')).filter((f) => f.endsWith('.lock'));

  test('a slow check that set the edits of another file aside has the time to put them back', async () => {
    const report = changed();
    const other = write('other.rptdesign', 'one');
    git('add', 'other.rptdesign');
    git('commit', '-q', '-m', 'other', '--', 'other.rptdesign');
    write('other.rptdesign', 'my edit');
    // As the "pre-commit" framework does
    hook('pre-commit', `cp other.rptdesign "${ALL}/aside"\ngit checkout -q -- other.rptdesign\ntrap 'sleep 2; cp "${ALL}/aside" other.rptdesign; exit 1' INT\nsleep 30`);
    await assert.rejects(go(report, { allowPrograms: true, limit: 1000 }), { code: 'TOO_SLOW' });
    // Already there when the answer comes
    assert.equal(fs.readFileSync(other, 'utf8'), 'my edit');
    assert.deepEqual(locks(), []);
    assert.equal(status(), ' M a.rptdesign\n M other.rptdesign\n');
  });

  test('a check that ignores every signal is stopped by force, with what it started, and this is said', async () => {
    const report = changed();
    const pid = path.join(ALL, 'pid');
    hook('pre-commit', `trap '' INT TERM\nsleep 30 &\necho $! > "${pid}"\nwait\nsleep 30`);
    const from = Date.now();
    await assert.rejects(go(report, { allowPrograms: true, limit: 1000, grace: [700, 700] }), { code: 'FORCED' });
    assert.ok(Date.now() - from < 6000);
    assert.equal(isAlive(Number(fs.readFileSync(pid, 'utf8'))), false);
    assert.deepEqual(locks(), []);
    assert.equal(status(), ' M a.rptdesign\n');
  });

  test('a commit already made when its last check is stopped is a commit', async () => {
    git('init', '-q');
    const report = write('a.rptdesign', 'one');
    hook('post-commit', 'sleep 30');
    assert.deepEqual(await go(report, { allowPrograms: true, limit: 1000 }), { id: head(), subject: 'A change' });
    assert.equal(status(), '');
  });

  test('only the content that was checked is committed', async () => {
    const report = changed();
    const before = head();
    await assert.rejects(go(report, { content: hashOf('what was checked') }), { code: 'FILE_CHANGED' });
    assert.equal(head(), before);
    await go(report, { content: hashOf('two') });
    assert.equal(git('show', 'HEAD:a.rptdesign'), 'two');
  });

  test('a password with special characters is masked in every form it can be printed in', async () => {
    const report = changed();
    write('a.rptdesign', `<property name="odaPassword">p&amp;ss&lt;w0rd&#33;</property><property name="odaPassword"><![CDATA[in<cdata>]]></property>
      <encrypted-property name="odaPassword" encryptionID="base64">${Buffer.from('été&hidden').toString('base64')}</encrypted-property>`);
    hook('pre-commit', "echo 'found p&ss<w0rd! and p&amp;ss&lt;w0rd&#33; and in<cdata> and été&hidden here'; exit 1");
    await assert.rejects(go(report, { allowPrograms: true }), (err) => {
      assert.equal(err.said, 'found *** and *** and *** and *** here');
      return true;
    });
  });

  test('two at once: one succeeds, nothing is left for the other', async () => {
    const report = changed();
    const all = await Promise.allSettled([go(report), go(report)]);
    assert.deepEqual(all.map((r) => r.reason?.code ?? r.status).sort(), ['UNCHANGED', 'fulfilled']);
    assert.equal(git('rev-list', '--count', 'HEAD').trim(), '2');
  });

  test('a file that only looks changed, because of a filter of the user', async () => {
    fs.appendFileSync(path.join(own, '.gitconfig'), '[filter "up"]\nclean = tr a-z A-Z\n');
    git('init', '-q');
    write('.gitattributes', '*.rptdesign filter=up\n');
    const report = write('a.rptdesign', 'one');
    await go(report);
    assert.equal(git('show', 'HEAD:a.rptdesign'), 'ONE');
    await assert.rejects(go(report), { code: 'UNCHANGED' });
  });

  test('the variables of the server do not move the repository', async () => {
    const report = changed();
    const other = path.join(ALL, 'other');
    execFileSync('git', ['init', '-q', other]);
    process.env.GIT_DIR = path.join(other, '.git');
    process.env.BIRT_SECRET = 'x';
    hook('pre-commit', `env > "${ALL}/env"`);
    try {
      await go(report, { allowPrograms: true });
    } finally {
      delete process.env.GIT_DIR;
      delete process.env.BIRT_SECRET;
    }
    assert.deepEqual(filesOf(), ['a.rptdesign']);
    assert.doesNotMatch(fs.readFileSync(path.join(ALL, 'env'), 'utf8'), /^(BIRT_|GIT_LITERAL_PATHSPECS)/m);
  });
});

describe('The commit of several files', () => {
  const image = (name) => `<image id="3"><property name="source">file</property><expression name="uri">"${name}"</expression></image>`;
  const secret = (value) => `<property name="odaPassword">${value}</property>`;
  /** As the page: the marks of the list */
  const choose = async (report, ...names) => (await listChanges(report, { whole: true })).files.filter((f) => names.includes(f.path)).map(({ path: at, mark, from }) => ({ path: at, mark, ...(from && { from }) }));
  const commit = (report, files, more) => commitFiles(report, { files, message: 'Several', ...more });
  const start = () => {
    git('init', '-q', '-b', 'main');
    const report = write('a.rptdesign', 'a1');
    for (const name of ['b.rptdesign', 'gone.rptdesign', 'was.rptdesign', 'x.java']) write(name, `${name} 1`);
    git('add', '.');
    git('commit', '-q', '-m', 'first');
    return report;
  };

  test('changed, new, deleted and renamed together, and the rest stays as it was', async () => {
    const report = start();
    write('a.rptdesign', `a2 ${image('logo.png')}`);
    write('b.rptdesign', 'b2');
    write('logo.png', 'logo');
    write('sub/new.rptdesign', 'new');
    write('left.rptdesign', 'left');
    fs.rmSync(path.join(work, 'gone.rptdesign'));
    fs.renameSync(path.join(work, 'was.rptdesign'), path.join(work, 'sub', 'is.rptdesign'));
    write('staged.txt', 'staged');
    git('add', 'staged.txt');
    write('staged.txt', 'and edited');
    write('x.java', '2');
    const files = await choose(report, 'a.rptdesign', 'logo.png', 'sub/new.rptdesign', 'gone.rptdesign', 'sub/is.rptdesign');
    assert.equal(files.length, 5);
    const made = await commit(report, files);
    assert.deepEqual(made, { id: head(), subject: 'Several' });
    assert.deepEqual(git('show', '--format=', '--name-status', '--no-renames', '-z').split('\0').filter(Boolean).join(' '),
      'M a.rptdesign D gone.rptdesign A logo.png A sub/is.rptdesign A sub/new.rptdesign D was.rptdesign');
    assert.equal(git('status', '--porcelain', '-uall'), ' M b.rptdesign\nAM staged.txt\n M x.java\n?? left.rptdesign\n');
    assert.equal(git('show', ':staged.txt'), 'staged');
  });

  test('a rename already told to Git, and a deletion too', async () => {
    const report = start();
    git('mv', 'was.rptdesign', 'is.rptdesign');
    git('rm', '-q', 'gone.rptdesign');
    await commit(report, await choose(report, 'is.rptdesign', 'gone.rptdesign'));
    assert.equal(status(), '');
    assert.equal(git('rev-list', '--count', 'HEAD').trim(), '2');
  });

  test('a renamed file seen as such in its folder, though its content is also elsewhere', async () => {
    start();
    fs.mkdirSync(path.join(work, 'in'));
    fs.renameSync(path.join(work, 'was.rptdesign'), path.join(work, 'in', 'is.rptdesign'));
    write('twin.rptdesign', 'was.rptdesign 1');
    const report = path.join(work, 'in', 'is.rptdesign');
    const [seen] = (await listChanges(report)).files;
    assert.deepEqual([seen.state, seen.from], ['renamed', 'was.rptdesign']);
    await commit(report, [{ path: seen.path, mark: seen.mark, from: seen.from }]);
    assert.equal(status(), '?? twin.rptdesign\n');
    // A "from" that is not the old name of this file
    write('n.rptdesign', 'n');
    const [mine] = await choose(report, 'n.rptdesign');
    await assert.rejects(commit(report, [{ ...mine, from: 'x.java' }]), { code: 'FILE_CHANGED' });
  });

  test('new files of a commit that fails, or is stopped, are not left half added', async () => {
    git('init', '-q');
    const report = write('n1.rptdesign', '1');
    write('sub/n2.rptdesign', '2');
    write('n3.rptdesign', '3');
    const all = ['n1.rptdesign', 'sub/n2.rptdesign', 'n3.rptdesign'];
    const refusals = async () => {
      write('mine.txt', 'x');
      git('add', 'mine.txt');
      const before = git('status', '--porcelain', '-uall');
      hook('pre-commit', 'exit 1');
      await assert.rejects(commit(report, await choose(report, ...all), { allowPrograms: true }), { code: 'REFUSED' });
      assert.equal(git('status', '--porcelain', '-uall'), before);
      hook('pre-commit', 'sleep 30');
      await assert.rejects(commit(report, await choose(report, ...all), { allowPrograms: true, limit: 1000 }), { code: 'TOO_SLOW' });
      assert.equal(git('status', '--porcelain', '-uall'), before);
      assert.deepEqual(fs.readdirSync(path.join(work, '.git')).filter((f) => f.endsWith('.lock')), []);
      fs.rmSync(path.join(work, '.git', 'hooks', 'pre-commit'));
    };
    await refusals(); // Before the first commit
    git('commit', '-q', '-m', 'mine');
    fs.rmSync(path.join(work, 'mine.txt'));
    git('commit', '-q', '-a', '-m', 'none');
    await refusals();
    await commit(report, await choose(report, ...all));
    assert.deepEqual(filesOf().sort(), [...all].sort());
  });

  test('a name that is not in the list is refused, and named', async () => {
    const report = start();
    write('a.rptdesign', 'a2');
    write('x.java', '2');
    write('.gitignore', 'ignored.rptdesign\n');
    write('ignored.rptdesign', 'x');
    write('idle.png', 'x');
    const before = [head(), status()];
    const good = await choose(report, 'a.rptdesign');
    for (const name of ['x.java', '../a.rptdesign', '.git/config', path.join(work, 'a.rptdesign'), 'ignored.rptdesign', 'idle.png', 'sub/../a.rptdesign', '', '.']) {
      const mark = fs.existsSync(path.resolve(work, name)) && fs.statSync(path.resolve(work, name)).isFile() ? hashOf(fs.readFileSync(path.resolve(work, name), 'utf8')) : null;
      await assert.rejects(commit(report, [...good, { path: name, mark }]), (err) => err.code === 'NOT_IN_LIST' && assert.deepEqual(err.paths, [name]) === undefined, name);
    }
    for (const files of [[], undefined, 'a']) await assert.rejects(commit(report, files), { code: 'NOTHING_CHOSEN' });
    await assert.rejects(commit(report, [null]), { code: 'NOT_IN_LIST' });
    assert.deepEqual([head(), status()], before);
  });

  test('a file changed, deleted or come back since the list: it is named, and nothing is committed', async () => {
    const report = start();
    write('a.rptdesign', 'a2');
    write('b.rptdesign', `b2 ${image('logo.png')}`);
    write('logo.png', '1');
    write('new.rptdesign', 'new');
    fs.rmSync(path.join(work, 'gone.rptdesign'));
    const names = ['a.rptdesign', 'b.rptdesign', 'gone.rptdesign', 'new.rptdesign', 'logo.png'];
    const files = await choose(report, ...names);
    assert.equal(files.length, 5);
    const before = head();
    const moves = {
      'b.rptdesign': [() => write('b.rptdesign', `b3 ${image('logo.png')}`), () => write('b.rptdesign', `b2 ${image('logo.png')}`)],
      'a.rptdesign': [() => write('a.rptdesign', 'a1'), () => write('a.rptdesign', 'a2')], // As in the last commit again
      'gone.rptdesign': [() => write('gone.rptdesign', 'gone.rptdesign 1'), () => fs.rmSync(path.join(work, 'gone.rptdesign'))],
      'new.rptdesign': [() => fs.rmSync(path.join(work, 'new.rptdesign')), () => write('new.rptdesign', 'new')],
      'logo.png': [() => fs.rmSync(path.join(work, 'logo.png')), () => write('logo.png', '1')],
    };
    for (const [name, [change, back]] of Object.entries(moves)) {
      change();
      await assert.rejects(commit(report, files), (err) => err.code === 'FILE_CHANGED' && assert.deepEqual(err.paths, [name]) === undefined, name);
      back();
    }
    assert.equal(head(), before);
    await commit(report, files);
    assert.equal(status(), '');
  });

  test('a file changed while a filter runs, just before the commit', async () => {
    const report = start();
    write('b.rptdesign', 'b2');
    write('was.rptdesign', 'was2');
    // Runs when Git compares b, before the commit and after the list was read again
    git('config', 'filter.x.clean', `cat; echo late > "${path.join(work, 'was.rptdesign')}"`);
    write('.git/info/attributes', 'b.rptdesign filter=x\n');
    const files = await choose(report, 'b.rptdesign', 'was.rptdesign');
    const before = head();
    await assert.rejects(commit(report, files, { allowPrograms: true }), (err) => err.code === 'FILE_CHANGED' && assert.deepEqual(err.paths, ['was.rptdesign']) === undefined);
    assert.equal(head(), before);
  });

  test('the passwords of every chosen file are masked in a refusal', async () => {
    const report = start();
    write('a.rptdesign', secret('firstone'));
    write('b.rptdesign', secret('secondone'));
    write('sub/c.rptdesign', secret('notchosen'));
    write('messages.properties', 'db.password=thirdone\n');
    write('b.rptdesign', `${secret('secondone')}<simple-property-list name="includeResource"><value>messages</value></simple-property-list>`);
    hook('pre-commit', 'echo "firstone secondone thirdone"; exit 1');
    await assert.rejects(commit(report, await choose(report, 'a.rptdesign', 'b.rptdesign', 'messages.properties'), { allowPrograms: true }), (err) => {
      assert.equal(err.said, '*** *** ***');
      return true;
    });
  });

  test('capital letters only: told, and never a message of Git', async (t) => {
    const report = start();
    if (!fs.existsSync(path.join(work, 'A.rptdesign'))) return t.skip('capital letters make another file here');
    fs.renameSync(path.join(work, 'b.rptdesign'), path.join(work, 'B.rptdesign'));
    const before = [head(), status()];
    await assert.rejects(commit(report, await choose(report, 'B.rptdesign')), (err) => err.code === 'CASE_RENAMED' && assert.deepEqual(err.paths, ['B.rptdesign']) === undefined);
    assert.deepEqual([head(), status()], before);
  });

  test('a merge under way, no branch, no name, a program not accepted', async () => {
    const report = start();
    write('b.rptdesign', 'b2'); // The open report has not changed
    const files = await choose(report, 'b.rptdesign');
    fs.writeFileSync(path.join(work, '.git', 'MERGE_HEAD'), `${head()}\n`);
    await assert.rejects(commit(report, files), { code: 'MERGING' });
    fs.rmSync(path.join(work, '.git', 'MERGE_HEAD'));
    git('checkout', '-q', '--detach');
    await assert.rejects(commit(report, files), { code: 'NO_BRANCH' });
    git('checkout', '-q', 'main');
    fs.writeFileSync(path.join(own, '.gitconfig'), '');
    await assert.rejects(commit(report, files), { code: 'NO_IDENTITY' });
    fs.writeFileSync(path.join(own, '.gitconfig'), IDENTITY);
    const trap = path.join(ALL, `trap${count}`);
    hook('pre-commit', `touch "${trap}"`);
    await assert.rejects(commit(report, files), { code: 'ASK_PROGRAMS' });
    assert.equal(fs.existsSync(trap), false);
    assert.equal((await gitState(report)).repositoryBlocked, null);
    await assert.rejects(commit(report, files, { message: ' ' }), { code: 'EMPTY_MESSAGE' });
    await commit(report, files, { allowPrograms: true });
    assert.deepEqual(filesOf(), ['b.rptdesign']);
  });

  test('odd names, together', async () => {
    const report = start();
    const names = ['-a.rptdesign', '*.rptdesign', 'été 1.rptdesign', ':(top)b.rptdesign', 'two\nlines.rptdesign'];
    for (const name of names) write(`sub/${name}`, name);
    write('sub/other.rptdesign', 'x');
    const all = (await listChanges(report)).files.filter((f) => f.path !== 'sub/other.rptdesign');
    await commit(report, all.map(({ path: at, mark }) => ({ path: at, mark })));
    assert.deepEqual(filesOf().map((f) => f.normalize('NFC')).sort(), names.map((n) => `sub/${n}`).sort());
    assert.equal(status(), '?? sub/other.rptdesign\n');
  });

  test('the passwords of a .properties file are hidden in what a check prints, in each form', async () => {
    const report = start();
    write('a.rptdesign', '<report><simple-property-list name="includeResource"><value>db</value></simple-property-list></report>');
    write('db.properties', 'db.password=MySecret99\nsmtp.password=correct horse staple\nx.password : h\\u0075nter\\!2\ny.password=first part\\\n   second part\n');
    hook('pre-commit', 'cat db.properties >&2; echo "hunter!2, first partsecond part" >&2; exit 1');
    await assert.rejects(commit(report, await choose(report, 'a.rptdesign', 'db.properties'), { allowPrograms: true }), (err) => {
      assert.equal(err.code, 'REFUSED');
      assert.doesNotMatch(err.said, /MySecret|horse|nter|part/);
      assert.match(err.said, /db\.password=\*\*\*/);
      return true;
    });
  });

  test('a file never listed is never deleted: the old name of a renamed file is only the one that was seen', async () => {
    const report = start();
    write('copy.rptdesign', 'b.rptdesign 1');
    const [copy] = await choose(report, 'copy.rptdesign');
    assert.equal(copy.from, undefined);
    fs.rmSync(path.join(work, 'b.rptdesign')); // By another program
    const before = head();
    await assert.rejects(commit(report, [copy]), (err) => err.code === 'FILE_CHANGED' && assert.deepEqual(err.paths, ['copy.rptdesign']) === undefined);
    // Read again, it is seen as renamed. Then its old name comes back, as it was or not
    const [renamed] = await choose(report, 'copy.rptdesign');
    assert.equal(renamed.from, 'b.rptdesign');
    for (const text of ['b.rptdesign 1', 'other']) {
      write('b.rptdesign', text);
      await assert.rejects(commit(report, [renamed]), (err) => err.code === 'FILE_CHANGED' && assert.deepEqual(err.paths, ['copy.rptdesign']) === undefined, text);
    }
    assert.equal(head(), before);
    fs.rmSync(path.join(work, 'b.rptdesign'));
    await commit(report, [renamed]);
    assert.equal(git('show', '--format=', '--name-status', '--no-renames').trim(), 'D\tb.rptdesign\nA\tcopy.rptdesign');
  });

  test('a folder in the place of a report, or a report in the place of a folder: told, never a message of Git', async () => {
    const report = start();
    write('dir.rptdesign/in.rptdesign', '1');
    write('dir.rptdesign/k.java', '1');
    git('add', 'dir.rptdesign');
    git('commit', '-q', '-m', 'dir');
    fs.rmSync(path.join(work, 'b.rptdesign'));
    write('b.rptdesign/x.txt', '1');
    fs.rmSync(path.join(work, 'dir.rptdesign'), { recursive: true });
    write('dir.rptdesign', 'a report now');
    const { files } = await listChanges(report);
    assert.deepEqual(files.map((f) => [f.path, f.state, f.blocked]), [['b.rptdesign', 'deleted', 'IS_FOLDER'], ['dir.rptdesign', 'new', 'IS_FOLDER'], ['dir.rptdesign/in.rptdesign', 'deleted', null]]);
    const before = [head(), status()];
    for (const { path: at, mark } of files.slice(0, 2)) {
      await assert.rejects(commit(report, [{ path: at, mark }]), (err) => err.code === 'IS_FOLDER' && assert.deepEqual(err.paths, [at]) === undefined);
    }
    assert.deepEqual([head(), status()], before);
  });

  test('accents stored in another form (NFD), as some computers write them', async () => {
    const nfd = (name) => name.normalize('NFD');
    for (const [stored, onDisk] of [[nfd, nfd], [nfd, (n) => n], [(n) => n, nfd]]) {
      fs.rmSync(work, { recursive: true });
      fs.mkdirSync(work);
      git('init', '-q', '-b', 'main');
      git('config', 'core.precomposeunicode', 'false');
      const name = 'dossié/été.rptdesign';
      write(stored(name), '<report>1</report>');
      write(stored('gone é.rptdesign'), '1');
      git('add', '-A');
      git('commit', '-q', '-m', 'first');
      if (process.platform === 'darwin') git('config', 'core.precomposeunicode', 'true');
      fs.rmSync(work + '/' + stored('dossié'), { recursive: true });
      fs.rmSync(path.join(work, stored('gone é.rptdesign')));
      // Another system has two names here, and a report that is really renamed
      if (stored !== onDisk && process.platform !== 'darwin') continue;
      const report = write(onDisk(name), '<report>2</report>');
      write(onDisk('dossié/new é.rptdesign'), 'new');
      const seen = await gitState(report);
      assert.deepEqual([seen.state, seen.last], ['changed', '<report>1</report>']);
      assert.equal((await reportCommits(report)).length, 1);
      const { files } = await listChanges(report, { whole: true });
      assert.deepEqual(files.map((f) => [f.path.normalize('NFC'), f.state]), [[name, 'changed'], ['dossié/new é.rptdesign', 'new'], ['gone é.rptdesign', 'deleted']]);
      // Refused, then made: the new one is not left half added
      hook('pre-commit', 'exit 1');
      const all = files.map(({ path: at, mark }) => ({ path: at, mark }));
      await assert.rejects(commit(report, all, { allowPrograms: true }), { code: 'REFUSED' });
      assert.equal(git('ls-files', '-z').split('\0').filter((n) => n.includes('new')).length, 0);
      fs.rmSync(path.join(work, '.git', 'hooks', 'pre-commit'));
      await commit(report, all);
      assert.equal(git('ls-tree', '-r', '-z', '--name-only', 'HEAD').split('\0').filter(Boolean).length, 2);
      assert.deepEqual((await listChanges(report, { whole: true })).files, []);
      assert.equal((await gitState(report)).state, 'same');
      write(onDisk(name), '<report>3</report>');
      await go(report);
      assert.equal((await gitState(report)).state, 'same');
    }
  });
});

describe('The programs of a repository', () => {
  test('nothing runs before the question, asked once for the same programs', async () => {
    const report = changed();
    const trap = path.join(ALL, `trap${count}`);
    hook('pre-commit', `touch "${trap}"`);
    hook('pre-push', `touch "${trap}"`);
    fs.writeFileSync(path.join(work, '.git', 'hooks', 'post-commit'), 'not executable', { mode: 0o644 });
    assert.deepEqual((await gitState(report)).programs, ['pre-commit']);
    for (const allowPrograms of [undefined, 'true', 1]) {
      await assert.rejects(go(report, { allowPrograms }), (err) => err.code === 'ASK_PROGRAMS' && assert.deepEqual(err.programs, ['pre-commit']) === undefined);
    }
    assert.equal(fs.existsSync(trap), false);
    // Changed between the question and the answer: the answer was for another program
    hook('pre-commit', `touch "${trap}" # 2`);
    await assert.rejects(go(report, { allowPrograms: true }), { code: 'ASK_PROGRAMS' });
    assert.equal(fs.existsSync(trap), false);
    await go(report, { allowPrograms: true });
    assert.equal(fs.existsSync(trap), true);
    const kept = path.join(process.env.BIRT_STUDIO_HOME, 'trusted-repositories.json');
    assert.equal(fs.statSync(kept).mode & 0o777, 0o600);
    write('a.rptdesign', 'three');
    await go(report);
    write('a.rptdesign', 'four');
    fs.rmSync(trap);
    hook('pre-commit', `touch "${trap}" # 3`);
    await assert.rejects(go(report), { code: 'ASK_PROGRAMS' });
    assert.equal(fs.existsSync(trap), false);
  });

  test('each way to run one is seen, and reading runs none', async () => {
    const report = changed();
    const trap = path.join(ALL, `trap${count}`);
    const evil = script(path.join(ALL, `evil${count}`), `touch "${trap}"\ncat`);
    write('.gitattributes', '*.rptdesign filter=x\n');
    const settings = ['core.fsmonitor', 'filter.x.clean', 'filter.x.process', 'gpg.program', 'gpg.ssh.program', 'gpg.ssh.defaultKeyCommand', 'hook.x.command', 'gc.recentObjectsHook'];
    for (const name of settings) {
      git('config', name, evil);
      fs.rmSync(trap, { force: true }); // By the command above, not by us
      assert.deepEqual((await gitState(report)).programs.map((p) => p.toLowerCase()), [name.toLowerCase()]);
      await assert.rejects(go(report), { code: 'ASK_PROGRAMS' });
      assert.equal(fs.existsSync(trap), false, name);
      git('config', '--unset', name);
    }
    // Not a program: Git's own watcher
    git('config', 'core.fsmonitor', 'false');
    assert.deepEqual((await gitState(report)).programs, []);
    // In a file that the settings include, by an address only the user's own folder gives
    fs.writeFileSync(path.join(own, 'more'), `[filter "x"]\nclean = ${evil}\n`);
    git('config', 'include.path', '~/more');
    assert.deepEqual((await gitState(report)).programs, ['filter.x.clean']);
    git('config', '--unset', 'include.path');
    // Another folder of checks, named by the repository
    script(path.join(work, 'checks', 'commit-msg'), `touch "${trap}"`);
    git('config', 'core.hooksPath', 'checks');
    assert.deepEqual((await gitState(report)).programs.toSorted(), ['commit-msg', 'core.hookspath']);
    git('config', '--unset', 'core.hooksPath');
    // ... or by the user, but in the repository
    fs.appendFileSync(path.join(own, '.gitconfig'), '[core]\nhooksPath = checks\n');
    assert.deepEqual((await gitState(report)).programs, ['commit-msg']);
    assert.equal(fs.existsSync(trap), false);
  });

  test('a link does not hide the checks of a repository', async () => {
    const trap = path.join(ALL, 'linked');
    script(path.join(ALL, 'outside', 'pre-commit'), `touch "${trap}"`);
    const isAsked = async (report) => {
      assert.deepEqual((await gitState(report)).programs, ['pre-commit']);
      await assert.rejects(go(report), { code: 'ASK_PROGRAMS' });
      assert.equal(fs.existsSync(trap), false);
    };
    const report = changed();
    fs.rmSync(path.join(work, '.git', 'hooks'), { recursive: true });
    fs.symlinkSync(path.join(ALL, 'outside'), path.join(work, '.git', 'hooks'));
    await isAsked(report);
    fs.rmSync(path.join(work, '.git', 'hooks'));
    // Named by the user, but found through the repository: directly, or by a link on the way
    fs.symlinkSync(path.join(ALL, 'outside'), path.join(work, '.githooks'));
    fs.symlinkSync(work, path.join(ALL, 'way'));
    for (const named of ['.githooks', path.join(ALL, 'way', '.githooks'), path.join(work, '.githooks')]) {
      fs.writeFileSync(path.join(own, '.gitconfig'), `${IDENTITY}[core]\nhooksPath = ${named}\n`);
      await isAsked(report);
    }
    // ".." after a link is beside what the link leads to
    fs.mkdirSync(path.join(ALL, 'far', 'in'), { recursive: true });
    fs.symlinkSync(path.join(ALL, 'outside'), path.join(ALL, 'far', 'checks'));
    fs.symlinkSync(path.join(ALL, 'far', 'in'), path.join(work, 'jump'));
    fs.writeFileSync(path.join(own, '.gitconfig'), `${IDENTITY}[core]\nhooksPath = jump/../checks\n`);
    await isAsked(report);
    // A link of the user, all of it outside, stays theirs
    fs.symlinkSync(path.join(ALL, 'outside'), path.join(own, 'linked'));
    fs.writeFileSync(path.join(own, '.gitconfig'), `${IDENTITY}[core]\nhooksPath = ~/linked\n`);
    assert.deepEqual((await gitState(report)).programs, []);
  });

  test('a changed script of Husky asks again', async () => {
    const report = changed();
    const trap = path.join(ALL, 'husky');
    script(path.join(work, '.husky', '_', 'pre-commit'), '. "$(dirname "$0")/h"');
    fs.writeFileSync(path.join(work, '.husky', '_', 'h'), 'sh -e "$(dirname "$(dirname "$0")")/$(basename "$0")"\n');
    write('.husky/pre-commit', 'true\n');
    git('config', 'core.hooksPath', '.husky/_');
    await go(report, { allowPrograms: true });
    for (const file of ['.husky/pre-commit', '.husky/_/h']) {
      write('a.rptdesign', file);
      write(file, `touch "${trap}"\n`);
      await assert.rejects(go(report), { code: 'ASK_PROGRAMS' });
      assert.equal(fs.existsSync(trap), false);
      await go(report, { allowPrograms: true });
      fs.rmSync(trap);
    }
  });

  test('the checks of the user apply, without a question', async () => {
    const report = changed();
    const trap = path.join(ALL, `trap${count}`);
    script(path.join(own, 'checks', 'pre-commit'), `touch "${trap}"`);
    fs.appendFileSync(path.join(own, '.gitconfig'), '[core]\nhooksPath = ~/checks\n');
    assert.deepEqual((await gitState(report)).programs, []);
    await go(report);
    assert.equal(fs.existsSync(trap), true);
  });
});

describe('When a commit is not possible', () => {
  const blocked = async (report, code) => {
    assert.equal((await gitState(report)).blocked, code);
    const before = status();
    await assert.rejects(go(report), { code });
    assert.equal(status(), before);
  };

  test('a merge, a cherry-pick or a rebase under way', async () => {
    const report = changed();
    for (const name of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']) {
      fs.writeFileSync(path.join(work, '.git', name), `${head()}\n`);
      await blocked(report, 'MERGING');
      fs.rmSync(path.join(work, '.git', name));
    }
    for (const name of ['rebase-merge', 'rebase-apply']) {
      fs.mkdirSync(path.join(work, '.git', name));
      await blocked(report, 'MERGING');
      fs.rmdirSync(path.join(work, '.git', name));
    }
    assert.equal((await gitState(report)).blocked, null);
  });

  test('no branch, nothing changed, no name', async () => {
    const report = changed();
    git('checkout', '-q', '--detach');
    await blocked(report, 'NO_BRANCH');
    git('checkout', '-q', 'main');
    write('a.rptdesign', 'one');
    await blocked(report, 'UNCHANGED');
    write('a.rptdesign', 'two');
    fs.writeFileSync(path.join(own, '.gitconfig'), '[user]\nname = Marie\n');
    await blocked(report, 'NO_IDENTITY');
    process.env.EMAIL = 'marie@example.test';
    try {
      assert.equal((await gitState(report)).blocked, null);
    } finally {
      delete process.env.EMAIL;
    }
  });

  test('a file that Git ignores, by the repository or by the user', async () => {
    changed();
    write('.gitignore', 'drafts/\n');
    await blocked(write('drafts/x.rptdesign', 'x'), 'IGNORED');
    await blocked(write('drafts/:(top)x.rptdesign', 'x'), 'IGNORED');
    assert.equal((await gitState(write('*.rptdesign', 'x'))).blocked, null);
    fs.rmSync(path.join(work, '*.rptdesign'));
    fs.mkdirSync(path.join(own, '.config', 'git'), { recursive: true });
    fs.writeFileSync(path.join(own, '.config', 'git', 'ignore'), 'mine.rptdesign\na.rptdesign\n');
    await blocked(write('mine.rptdesign', 'x'), 'IGNORED');
    // Already known: the rule does not count
    assert.equal((await gitState(path.join(work, 'a.rptdesign'))).blocked, null);
    fs.rmSync(path.join(own, '.config'), { recursive: true });
    fs.writeFileSync(path.join(own, 'list'), 'other.rptdesign\n');
    fs.appendFileSync(path.join(own, '.gitconfig'), '[core]\nexcludesFile = ~/list\n');
    await blocked(write('other.rptdesign', 'x'), 'IGNORED');
  });

  test('a name or a folder changed only by its capital letters', async (t) => {
    const report = changed();
    if (!fs.existsSync(path.join(work, 'A.rptdesign'))) return t.skip('capital letters make another file here');
    write('Sub/b.rptdesign', 'b');
    git('add', 'Sub');
    git('commit', '-q', '-m', 'sub', '--', 'Sub');
    const renamed = path.join(work, 'A.rptdesign');
    fs.renameSync(report, renamed);
    await blocked(renamed, 'CASE_RENAMED');
    fs.renameSync(path.join(work, 'Sub'), path.join(work, 'sub'));
    write('sub/b.rptdesign', 'c');
    await blocked(path.join(work, 'sub', 'b.rptdesign'), 'CASE_RENAMED');
    // Told to Git, but not in a commit: ours would keep both names
    git('mv', 'a.rptdesign', 'A.rptdesign');
    await blocked(renamed, 'CASE_RENAMED');
    git('commit', '-q', '-m', 'renamed');
    write('A.rptdesign', 'three');
    assert.equal((await gitState(renamed)).blocked, null);
    await go(renamed);
    assert.deepEqual(filesOf(), ['A.rptdesign']);
  });

  test('a file kept through a filter is not said to have changed, and nothing runs to know', async () => {
    git('init', '-q');
    const trap = path.join(ALL, `trap${count}`);
    const design = '<?xml version="1.0"?>\n<report xmlns="x"><body/></report>';
    const report = write('a.rptdesign', design);
    // Stored as Git LFS does
    const pointer = 'version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 3\n';
    write('a.rptdesign', pointer);
    git('add', '.');
    git('commit', '-q', '-m', 'pointer');
    write('a.rptdesign', design);
    assert.equal((await gitState(report)).state, 'unknown');
    const [{ id }] = await reportCommits(report);
    await assert.rejects(reportCommits(report, id), { code: 'NOT_A_REPORT' });
    // A filter that leaves a report, named by the repository or by the user
    write('a.rptdesign', '<report>other</report>');
    git('commit', '-q', '-m', 'report', '--', 'a.rptdesign');
    write('a.rptdesign', design);
    assert.equal((await gitState(report)).state, 'changed');
    fs.appendFileSync(path.join(own, '.gitconfig'), `[filter "x"]\nclean = touch "${trap}"; cat\n`);
    write('.gitattributes', '*.rptdesign filter=nothing\n');
    assert.equal((await gitState(report)).state, 'changed');
    write('.gitattributes', '*.rptdesign filter=x\n');
    assert.equal((await gitState(report)).state, 'unknown');
    fs.rmSync(path.join(work, '.gitattributes'));
    fs.mkdirSync(path.join(own, '.config', 'git'), { recursive: true });
    fs.writeFileSync(path.join(own, '.config', 'git', 'attributes'), '*.rptdesign filter=x\n');
    assert.equal((await gitState(report)).state, 'unknown');
    fs.rmSync(path.join(own, '.config'), { recursive: true });
    assert.equal(fs.existsSync(trap), false);
  });

  test('an empty message', async () => {
    const report = changed();
    for (const message of ['', ' \n', undefined]) await assert.rejects(commitReport(report, { message }), { code: 'EMPTY_MESSAGE' });
  });

  test('no repository inside another, nor in the home folder, nor in a closed one', async () => {
    git('init', '-q');
    const inside = write('sub/deep/a.rptdesign', 'x');
    await assert.rejects(startRepository(inside), { code: 'ALREADY_GIT' });
    assert.equal(fs.existsSync(path.join(work, 'sub', 'deep', '.git')), false);
    // Damaged, but there
    fs.rmSync(path.join(work, '.git', 'HEAD'));
    assert.deepEqual(await gitState(inside), { repository: null, folder: path.dirname(inside), canStart: false });
    await assert.rejects(startRepository(inside), { code: 'ALREADY_GIT' });
    const atHome = path.join(own, 'a.rptdesign');
    fs.writeFileSync(atHome, 'x');
    await assert.rejects(startRepository(atHome), { code: 'BAD_FOLDER' });
    await assert.rejects(startRepository(path.join(path.parse(ALL).root, 'a.rptdesign')), { code: 'BAD_FOLDER' });
    const closed = path.join(ALL, 'closed');
    fs.mkdirSync(closed, { mode: 0o555 });
    await assert.rejects(startRepository(path.join(closed, 'a.rptdesign')), { code: 'BAD_FOLDER' });
    await assert.rejects(commitReport(atHome, { message: 'x' }), { code: 'NO_REPOSITORY' });
  });
});

test('Java properties spellings of the same password all protect its decoded and printed forms', async () => {
  const { secretsIn } = await import('../../server/template-secrets.mjs');
  for (const key of ['db.pass', 'clé.api-key', 'db.mdp', 'db.pa\\u0073sword']) {
    for (const separator of ['=', ' : ', '\t']) {
      for (const newline of ['\n', '\r\n', '\r']) {
        const lines = ['! password=Ignored', 'password=Mot de passe :', key + separator + 'first part\\', '   s\\u0065cond'];
        const found = new Set();
        secretsIn(lines.join(newline), 'db.properties', (value) => found.add(value));
        assert.deepEqual(found, new Set(['first partsecond', 'first parts\\u0065cond', 'first part', 's\\u0065cond']), JSON.stringify(lines));
      }
    }
  }
});
