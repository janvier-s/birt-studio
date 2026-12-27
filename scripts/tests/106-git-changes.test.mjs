// What the Git tab lists: read with real Git, in throwaway repositories
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, describe, test } from 'node:test';

// Before the import: never the settings of the user, of Git or of BIRT Studio
const ALL = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'birt-git-changes-')));
const own = path.join(ALL, 'home');
for (const name of Object.keys(process.env)) if (/^(GIT_|EMAIL$|XDG_CONFIG)/.test(name)) delete process.env[name];
Object.assign(process.env, { HOME: own, USERPROFILE: own, GIT_CONFIG_NOSYSTEM: '1', BIRT_STUDIO_HOME: path.join(ALL, 'studio') });
const { compareChange, contentOnDisk, folderMarks, listChanges } = await import('../../server/git-changes.mjs');
const { gitState } = await import('../../server/user-git.mjs');
const { filesBeside, secretsIn } = await import('../../server/template-secrets.mjs');

let count = 0;
let work;
const git = (...args) => execFileSync('git', args, { cwd: work, encoding: 'utf8', stdio: 'pipe' });
const write = (name, text = design(name)) => {
  const file = path.join(work, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const remove = (name) => fs.rmSync(path.join(work, name));
const move = (from, to) => {
  fs.mkdirSync(path.dirname(path.join(work, to)), { recursive: true });
  fs.renameSync(path.join(work, from), path.join(work, to));
};
const design = (text, inside = '') => `<report id="1">${inside}<body><label id="19"><text-property name="text">${text}</text-property></label></body></report>`;
const image = (uri) => `<image id="30"><property name="source">file</property><expression name="uri" type="javascript">"${uri}"</expression></image>`;
const uses = (kind, file) => `<list-property name="${kind}"><structure><property name="fileName">${file}</property></structure></list-property>`;
const commitAll = () => {
  git('add', '-A');
  git('commit', '-q', '-m', 'all');
};
const markOf = (name) => createHash('sha256').update(fs.readFileSync(path.join(work, name))).digest('hex');
const short = ({ files }) => files.map((f) => [f.path, f.state, ...(f.from ? [f.from] : [])]);
const find = ({ files }, name) => files.find((f) => f.path === name);

beforeEach(() => {
  work = path.join(ALL, `work ${++count}`);
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, '.gitconfig'), '[user]\nname = Marie\nemail = marie@example.test\n');
  git('init', '-q', '-b', 'main');
});
after(() => fs.rmSync(ALL, { recursive: true, force: true }));

describe('What changed', () => {
  test('each kind of change has its line', async () => {
    const report = write('b.rptdesign');
    for (const name of ['same.rptdesign', 'sub/changed.rptdesign', 'gone.rptdesign', 'old.rptdesign', 'crlf.rptlibrary']) write(name, `${design(name)}\n`);
    write('x.java', '1');
    write('y.java', '1');
    write('.gitignore', 'drafts/\n');
    commitAll();
    write('b.rptdesign', design('Total'));
    write('sub/changed.rptdesign', design('other'));
    write('sub/new.rpttemplate');
    write('drafts/x.rptdesign');
    write('x.java', '2');
    write('z.java', 'new');
    write('crlf.rptlibrary', `${design('crlf.rptlibrary')}\r\n`);
    remove('gone.rptdesign');
    move('old.rptdesign', 'sub/moved.rptdesign');
    // Known to Git, but in no commit: new
    write('added.rptdesign');
    git('add', 'added.rptdesign');
    const seen = await listChanges(report);
    assert.deepEqual([seen.root, seen.branch, seen.folder, seen.open, seen.more, seen.others, seen.outside], [work, 'main', '', 'b.rptdesign', 0, 2, []]);
    assert.deepEqual(short(seen), [
      ['b.rptdesign', 'changed'], ['added.rptdesign', 'new'], ['gone.rptdesign', 'deleted'], ['sub/changed.rptdesign', 'changed'],
      ['sub/moved.rptdesign', 'renamed', 'old.rptdesign'], ['sub/new.rpttemplate', 'new'],
    ]);
    assert.ok(seen.files.every((f) => f.kind === 'report' && f.blocked === null && f.usedBy.length === 0));
    assert.equal(find(seen, 'b.rptdesign').mark, markOf('b.rptdesign'));
    assert.equal(find(seen, 'gone.rptdesign').mark, null);
    assert.equal(find(seen, 'b.rptdesign').summary.changed.items[0].name, 'Total');
    assert.equal(find(seen, 'sub/new.rpttemplate').summary, null);
  });

  test('two files with the content of a deleted one are not a renamed one', async () => {
    const report = write('a.rptdesign');
    write('b.rptdesign', design('b'));
    commitAll();
    remove('b.rptdesign');
    write('c.rptdesign', design('b'));
    write('d.rptdesign', design('b'));
    assert.deepEqual(short(await listChanges(report)), [['b.rptdesign', 'deleted'], ['c.rptdesign', 'new'], ['d.rptdesign', 'new']]);
  });

  test('the folder, then the whole repository', async () => {
    const report = write('invoices/a.rptdesign');
    write('invoices/deep/b.rptdesign');
    write('orders/c.rptdesign');
    write('orders/was.rptdesign');
    write('invoices2/d.rptdesign');
    commitAll();
    for (const name of ['invoices/deep/b.rptdesign', 'orders/c.rptdesign', 'invoices2/d.rptdesign']) write(name, design('2'));
    write('orders/new.rptdesign');
    write('orders/x.java', '1');
    assert.deepEqual([(await listChanges(report)).folder, short(await listChanges(report))], ['invoices', [['invoices/deep/b.rptdesign', 'changed']]]);
    assert.equal((await listChanges(report)).others, 0);
    const whole = await listChanges(report, { whole: true });
    assert.deepEqual(short(whole).map(([name]) => name), ['invoices/deep/b.rptdesign', 'invoices2/d.rptdesign', 'orders/c.rptdesign', 'orders/new.rptdesign']);
    assert.equal(whole.others, 1);
    // From another folder: still told as renamed
    move('orders/was.rptdesign', 'invoices/now.rptdesign');
    assert.deepEqual(short(await listChanges(report)).at(-1), ['invoices/now.rptdesign', 'renamed', 'orders/was.rptdesign']);
  });

  test('a folder renamed with its reports', async () => {
    write('old/a.rptdesign');
    write('old/b.rptdesign');
    commitAll();
    fs.renameSync(path.join(work, 'old'), path.join(work, 'new'));
    assert.deepEqual(short(await listChanges(path.join(work, 'new', 'a.rptdesign'))), [['new/a.rptdesign', 'renamed', 'old/a.rptdesign'], ['new/b.rptdesign', 'renamed', 'old/b.rptdesign']]);
  });

  test('a name or a folder changed only by its capital letters is said, and blocked', async (t) => {
    const report = write('a.rptdesign');
    if (!fs.existsSync(path.join(work, 'A.rptdesign'))) return t.skip('capital letters make another file here');
    write('Sub/b.rptdesign');
    commitAll();
    fs.renameSync(report, path.join(work, 'A.rptdesign'));
    fs.renameSync(path.join(work, 'Sub'), path.join(work, 'sub'));
    for (const ignoreCase of ['true', 'false']) {
      git('config', 'core.ignorecase', ignoreCase);
      const seen = await listChanges(path.join(work, 'A.rptdesign'), { whole: true });
      assert.deepEqual(seen.files.map((f) => [f.path, f.from, f.state, f.blocked]), [
        ['A.rptdesign', 'a.rptdesign', 'renamed', 'CASE_RENAMED'], ['sub/b.rptdesign', 'Sub/b.rptdesign', 'renamed', 'CASE_RENAMED'],
      ], ignoreCase);
    }
  });

  test('before the first commit, every report is new', async () => {
    const report = write('a.rptdesign');
    write('sub/b.rptdesign');
    write('x.java', '1');
    const seen = await listChanges(report);
    assert.deepEqual([short(seen), seen.others], [[['a.rptdesign', 'new'], ['sub/b.rptdesign', 'new']], 1]);
  });

  test('odd names', async (t) => {
    const names = ['-a.rptdesign', '*.rptdesign', 'été 1.rptdesign', ':(top)b.rptdesign', 'two\nlines.rptdesign', 'tab\t"x".rptdesign'];
    const report = write('-sub/ok.rptdesign');
    for (const name of names) write(`-sub/${name}`);
    const seen = async () => (await listChanges(report)).files.map((f) => `${f.path.normalize('NFC')} ${f.state}`).sort();
    assert.deepEqual(await seen(), [...names, 'ok.rptdesign'].map((n) => `-sub/${n} new`).sort());
    commitAll();
    for (const name of names) write(`-sub/${name}`, design('2'));
    assert.deepEqual(await seen(), names.map((n) => `-sub/${n} changed`).sort());
    t.diagnostic(git('--version').trim());
  });

  test('at most 200 lines, and how many more', async () => {
    const report = write('open.rptdesign');
    for (let i = 0; i < 204; i++) write(`r${i}.rptdesign`);
    const seen = await listChanges(report);
    assert.deepEqual([seen.files.length, seen.more, seen.files[0].path], [200, 5, 'open.rptdesign']);
    commitAll();
    for (let i = 0; i < 40; i++) write(`r${i}.rptdesign`, design('2'));
    const { files } = await listChanges(report);
    assert.deepEqual([files.length, files.filter((f) => f.summary).length], [40, 30]);
  });

  test('files left out by a sparse checkout are not deleted', async () => {
    const report = write('a.rptdesign');
    write('b.rptdesign');
    commitAll();
    git('update-index', '--skip-worktree', 'b.rptdesign');
    remove('b.rptdesign');
    assert.deepEqual(short(await listChanges(report)), []);
  });
});

describe('The files that a report uses', () => {
  test('are named by the XML as BIRT writes it', () => {
    assert.deepEqual(filesBeside('<simple-property-list name="includeResource"><value>messages</value><value>i18n/other.properties</value></simple-property-list>'), ['messages.properties', 'i18n/other.properties']);
    assert.deepEqual(filesBeside(`${image('R&amp;D.png')}<image id="3"><property name="source">file</property><expression name="uri" type="constant">img/a.png</expression></image>`), ['R&D.png', 'img/a.png']);
  });

  test('changed ones only, each once, with every report that uses it', async () => {
    const report = write('sub/a.rptdesign');
    write('sub/b.rptdesign');
    write('sub/idle.rptdesign', design('idle', image('idle.png')));
    write('sub/idle.png', '1');
    write('sub/same.png', 'same');
    write('sub/messages.properties', 'a=1');
    write('sub/messages_fr.properties', 'a=1');
    write('style.css', '1');
    commitAll();
    write('sub/a.rptdesign', design('a', `${image('logo.png')}${image('same.png')}${image('missing.png')}${uses('libraries', '../lib/base.rptlibrary')}${uses('cssStyleSheets', '../style.css')}`));
    write('sub/b.rptdesign', design('b', `${image('./logo.png')}<simple-property-list name="includeResource"><value>messages</value></simple-property-list>`));
    write('sub/logo.png', 'logo');
    write('sub/idle.png', '2'); // Used by a report that has not changed
    write('sub/messages_fr.properties', 'a=2');
    write('lib/base.rptlibrary', `<library id="1">${image('deep.png')}</library>`);
    write('lib/deep.png', 'deep');
    write('style.css', '2');
    const seen = await listChanges(report);
    assert.deepEqual(seen.files.map((f) => [f.path, f.kind, f.state, f.usedBy]), [
      ['sub/a.rptdesign', 'report', 'changed', []],
      ['lib/base.rptlibrary', 'used', 'new', ['sub/a.rptdesign']],
      ['lib/deep.png', 'used', 'new', ['lib/base.rptlibrary']],
      ['style.css', 'used', 'changed', ['sub/a.rptdesign']],
      ['sub/logo.png', 'used', 'new', ['sub/a.rptdesign', 'sub/b.rptdesign']],
      ['sub/b.rptdesign', 'report', 'changed', []],
      ['sub/messages_fr.properties', 'used', 'changed', ['sub/b.rptdesign']],
    ]);
    assert.equal(seen.others, 1);
  });

  test('of the open report too when only they changed, and as it is in the editor', async () => {
    const report = write('a.rptdesign', design('a', image('logo.png')));
    write('logo.png', '1');
    commitAll();
    write('logo.png', '2');
    write('typed.png', '1');
    assert.deepEqual((await listChanges(report)).files.map((f) => [f.path, f.usedBy]), [['logo.png', ['a.rptdesign']]]);
    const unsaved = await listChanges(report, { xml: design('a', image('typed.png')) });
    assert.deepEqual(unsaved.files.map((f) => f.path), ['typed.png']);
  });

  test('two libraries that use each other are both listed', async () => {
    const report = write('a.rptdesign');
    write('b.rptlibrary', design('b', uses('libraries', 'c.rptlibrary')));
    write('c.rptlibrary', design('c', uses('libraries', 'b.rptlibrary')));
    assert.deepEqual((await listChanges(report)).files.map((f) => f.path), ['a.rptdesign', 'b.rptlibrary', 'c.rptlibrary']);
  });
});

describe('Nothing leaves the repository, and nothing of it runs', () => {
  test('a file outside, a link to the outside, a repository inside', async () => {
    fs.writeFileSync(path.join(ALL, 'secret.png'), 'x');
    fs.writeFileSync(path.join(ALL, 'secret.rptdesign'), design('secret'));
    fs.mkdirSync(path.join(ALL, 'far'), { recursive: true });
    fs.writeFileSync(path.join(ALL, 'far', 'b.rptdesign'), design('far'));
    const report = write('sub/a.rptdesign', design('a', ['../../secret.png', 'link.png', 'way/b.rptdesign', '/etc/hosts', '.git/config'].map(image).join('')));
    fs.symlinkSync(path.join(ALL, 'secret.png'), path.join(work, 'sub', 'link.png'));
    fs.symlinkSync(path.join(ALL, 'secret.rptdesign'), path.join(work, 'sub', 'link.rptdesign'));
    fs.symlinkSync(path.join(ALL, 'far'), path.join(work, 'sub', 'way'));
    write('sub/nested/c.rptdesign');
    execFileSync('git', ['init', '-q', path.join(work, 'sub', 'nested')]);
    execFileSync('git', ['-C', path.join(work, 'sub', 'nested'), 'commit', '-q', '--allow-empty', '-m', 'x']);
    const seen = await listChanges(report, { whole: true });
    assert.deepEqual(short(seen), [['sub/a.rptdesign', 'new']]);
    assert.deepEqual(seen.outside, ['../../secret.png', 'link.png', 'way/b.rptdesign', '/etc/hosts'].map((name) => ({ path: name, usedBy: 'sub/a.rptdesign', reason: 'outside' })));
  });

  test('a folder of the last commit that is now a link to the outside is not read', async () => {
    const report = write('a.rptdesign');
    write('sub/b.rptdesign');
    commitAll();
    fs.rmSync(path.join(work, 'sub'), { recursive: true });
    fs.mkdirSync(path.join(ALL, 'other'), { recursive: true });
    fs.writeFileSync(path.join(ALL, 'other', 'b.rptdesign'), design('not ours'));
    fs.symlinkSync(path.join(ALL, 'other'), path.join(work, 'sub'));
    assert.deepEqual(short(await listChanges(report)), [['sub/b.rptdesign', 'deleted']]);
  });

  test('reading runs no filter, no fsmonitor and no hook', async () => {
    const report = write('a.rptdesign');
    write('plain.rptdesign');
    write('logo.png', '1');
    write('b.png', '1');
    commitAll();
    write('a.rptdesign', design('2', image('logo.png')));
    write('logo.png', '2');
    write('b.png', '2');
    write('new.rptdesign');
    write('.gitattributes', 'a.rptdesign filter=x\n*.png filter=x\n');
    const trap = path.join(ALL, 'trap');
    const evil = path.join(ALL, 'evil');
    fs.writeFileSync(evil, `#!/bin/sh\ntouch "${trap}"\ncat\n`, { mode: 0o755 });
    for (const name of fs.readdirSync(path.join(work, '.git', 'hooks'))) fs.copyFileSync(evil, path.join(work, '.git', 'hooks', name.replace('.sample', '')));
    for (const name of ['core.fsmonitor', 'filter.x.clean', 'filter.x.process', 'filter.x.smudge']) git('config', name, evil);
    fs.rmSync(trap, { force: true }); // By the commands above
    const seen = await listChanges(report);
    assert.deepEqual(short(seen), [['a.rptdesign', 'unknown'], ['new.rptdesign', 'new'], ['logo.png', 'unknown']]);
    // A filter hides whether b.png changed: not counted. Only .gitattributes is
    assert.equal(seen.others, 1);
    await folderMarks(work);
    assert.equal(fs.existsSync(trap), false);
  });

  test('a list of ignored files of the user counts', async () => {
    fs.writeFileSync(path.join(own, 'list'), 'mine.rptdesign\n');
    fs.appendFileSync(path.join(own, '.gitconfig'), '[core]\nexcludesFile = ~/list\n');
    const report = write('a.rptdesign');
    write('mine.rptdesign');
    assert.deepEqual(short(await listChanges(report)), [['a.rptdesign', 'new']]);
  });

  test('a report outside any repository', async () => {
    fs.mkdirSync(path.join(ALL, 'none'), { recursive: true });
    const file = path.join(ALL, 'none', 'a.rptdesign');
    fs.writeFileSync(file, design('a'));
    await assert.rejects(listChanges(file), { code: 'NO_REPOSITORY' });
    assert.deepEqual(await folderMarks(path.dirname(file)), {});
  });
});

describe('A file used by a report that the team will not get', () => {
  test('is told with its reason: ignored, or in another repository', async () => {
    write('messages.properties', 'a=1');
    write('.gitignore', '*.tmp.png\nlib/\nmessages_fr.properties\n');
    commitAll();
    const report = write('sub/a.rptdesign', design('a', `${['logo.tmp.png', 'missing.png', 'inner/x.png', 'ok.png'].map(image).join('')}${uses('libraries', '../lib/base.rptlibrary')}<simple-property-list name="includeResource"><value>../messages</value></simple-property-list>`));
    for (const name of ['sub/logo.tmp.png', 'lib/base.rptlibrary', 'messages_fr.properties', 'sub/ok.png']) write(name, 'x');
    write('sub/inner/x.png', 'x');
    execFileSync('git', ['init', '-q', path.join(work, 'sub', 'inner')]);
    execFileSync('git', ['-C', path.join(work, 'sub', 'inner'), 'commit', '-q', '--allow-empty', '-m', 'x']);
    const seen = await listChanges(report, { whole: true });
    assert.deepEqual(short(seen), [['sub/a.rptdesign', 'new'], ['sub/ok.png', 'new']]);
    assert.deepEqual(seen.outside.map(({ path: at, reason }) => [at, reason]).sort(), [
      ['lib/base.rptlibrary', 'ignored'], ['messages_fr.properties', 'ignored'], ['sub/inner/x.png', 'nested'], ['sub/logo.tmp.png', 'ignored'],
    ]);
  });
  test('an ignored name that Git knows already is not told', async () => {
    write('logo.png', '1');
    commitAll();
    write('.gitignore', '*.png\n');
    write('logo.png', '2');
    const seen = await listChanges(write('a.rptdesign', design('a', image('logo.png'))));
    assert.deepEqual([find(seen, 'logo.png').state, seen.outside], ['changed', []]);
  });
});

describe('Git LFS', () => {
  const pointer = (data) => `version https://git-lfs.github.com/spec/v1\noid sha256:${createHash('sha256').update(data).digest('hex')}\nsize ${Buffer.byteLength(data)}\n`;
  const trap = path.join(ALL, 'lfs-ran');
  const useLfs = () => {
    write('.gitattributes', '*.png filter=lfs diff=lfs merge=lfs -text\nlfs.rptdesign filter=lfs\nother.png filter=y\n');
    fs.appendFileSync(path.join(own, '.gitconfig'), ['lfs', 'y'].map((n) => `[filter "${n}"]\nclean = touch "${trap}"; cat\nrequired = true\n`).join(''));
  };
  /** As a checkout with Git LFS leaves it: the pointer in the commit, the content on the disk */
  const store = (files) => {
    for (const [name, data] of Object.entries(files)) write(name, pointer(data));
    git('-c', 'filter.lfs.clean=cat', '-c', 'filter.y.clean=cat', 'add', '-A');
    git('-c', 'filter.lfs.clean=cat', '-c', 'filter.y.clean=cat', 'commit', '-q', '-m', 'lfs');
    for (const [name, data] of Object.entries(files)) write(name, data);
    fs.rmSync(trap, { force: true });
  };

  test('unchanged files are not listed, changed ones are said to be, and no filter runs', async () => {
    const images = Object.fromEntries(Array.from({ length: 230 }, (_, i) => [`img/${i}.png`, `image ${i}`]));
    write('z.rptdesign');
    write('open.rptdesign');
    useLfs();
    store({ ...images, 'lfs.rptdesign': design('lfs'), 'gone.png': 'gone', 'late.png': 'late' });
    const report = write('open.rptdesign', design('open', [...Object.keys(images), 'late.png', 'gone.png'].map(image).join('')));
    write('z.rptdesign', design('really changed'));
    write('img/7.png', 'image X'); // The same size
    write('img/8.png', 'another size');
    write('late.png', pointer('late')); // Not downloaded
    remove('gone.png');
    const seen = await listChanges(report);
    assert.deepEqual(short(seen), [['open.rptdesign', 'changed'], ['gone.png', 'deleted'], ['img/7.png', 'changed'], ['img/8.png', 'changed'], ['z.rptdesign', 'changed']]);
    assert.deepEqual([seen.more, seen.others], [0, 0]);
    assert.equal((await gitState(path.join(work, 'lfs.rptdesign'))).state, 'same');
    write('lfs.rptdesign', design('lfs 2'));
    assert.equal((await gitState(path.join(work, 'lfs.rptdesign'))).state, 'changed');
    assert.deepEqual([find(await listChanges(report), 'lfs.rptdesign').state, (await folderMarks(work))[path.join(work, 'lfs.rptdesign')]], ['changed', 'changed']);
    // Counted only when they changed
    const plain = await listChanges(write('open.rptdesign'));
    assert.equal(plain.others, 3);
    assert.equal(fs.existsSync(trap), false);
  });

  test('an unchanged report behind it brings nothing in the list', async () => {
    const report = write('open.rptdesign');
    useLfs();
    store({ 'lfs.rptdesign': design('lfs', image('9.png')), '9.png': '9' });
    write('9.png', 'changed');
    const seen = await listChanges(report);
    assert.deepEqual([seen.files, seen.others], [[], 1]);
  });

  test('what is not strictly a pointer, or not of Git LFS, stays unknown, and comes last', async () => {
    write('open.rptdesign');
    write('z.rptdesign');
    useLfs();
    const strange = { 'a.png': 'ext-0-x sha256:0\n', 'b.png': 'more\n' };
    for (const [name, more] of Object.entries(strange)) write(name, `${pointer('x')}${more}`);
    store({ 'other.png': 'x' });
    for (const name of Object.keys(strange)) write(name, 'x');
    write('z.rptdesign', design('2'));
    const report = write('open.rptdesign', design('o', ['a.png', 'b.png', 'other.png'].map(image).join('')));
    assert.deepEqual(short(await listChanges(report)), [['open.rptdesign', 'changed'], ['z.rptdesign', 'changed'], ['a.png', 'unknown'], ['b.png', 'unknown'], ['other.png', 'unknown']]);
  });
});

describe('Passwords in a .properties file', () => {
  const found = (text) => {
    const values = [];
    secretsIn(text, 'x.properties', (value) => values.push(value));
    return values;
  };
  test('every way to write one', () => {
    const cases = {
      'db.password=MySecret99': 'MySecret99', 'smtp.password=correct horse staple': 'correct horse staple', 'db.password : a:b=c': 'a:b=c', 'db.password hunter': 'hunter',
      '  db.password\t=\thunter  ': 'hunter', 'db.pass\\\n   word = hunter': 'hunter', 'password=one\\\n    two': 'onetwo', 'db\\ password=hunter': 'hunter',
      'password=h\\u0075nter\\!': 'hunter!', 'a=1\r\npassword=hunter\r\nb=2': 'hunter', 'dbPwd=hunter': 'hunter', 'api.key=hunter': 'hunter', 'db.pass=hunter': 'hunter',
      'mot_de_passe=hunter': 'hunter', 'password=password': 'password', 'db.password=secret': 'secret', 'url=jdbc\\:mysql\\://u\\:hunter@h/db': 'hunter',
    };
    for (const [text, value] of Object.entries(cases)) assert.ok(found(text).includes(value), `${text} -> ${found(text)}`);
    // As it is written too: a check of the team can print the line
    assert.ok(found('password=h\\u0075nter\\!').includes('h\\u0075nter\\!'));
    assert.ok(found('password=first\\\n   second').includes('second'));
  });
  test('labels, comments and empty values are not passwords', () => {
    for (const text of ['password=Password', 'password=Password :', 'login.password = Password *', 'password=Mot de passe', 'password=Mot de passe\\u00a0:', 'password=Your password', '# password=hunter', '! password=hunter', 'password=', 'password', 'title=Total 99', 'db.password=${DB_PASSWORD}', 'token=Token']) {
      assert.deepEqual(found(text), [], text);
    }
  });
});

describe('Large files', () => {
  test('are named as Git does, piece by piece, also with the line ends of Windows', async () => {
    const piece = 256 * 1024;
    const texts = { 'edge.txt': `${'a'.repeat(piece - 1)}\r\n${'b'.repeat(piece - 2)}\r\r\n\r`, 'plain.txt': 'x\ny', 'empty.txt': '', 'crlf.txt': 'a\r\n'.repeat(200_000), 'cr.txt': `${'c'.repeat(piece - 1)}\r` };
    for (const [name, text] of Object.entries(texts)) {
      const file = write(name, text);
      write('stripped', text.replaceAll('\r\n', '\n'));
      const { ids, mark } = await contentOnDisk(file);
      assert.deepEqual([...new Set(ids)], [...new Set([name, 'stripped'].map((n) => git('hash-object', '--no-filters', n).trim()))], name);
      assert.equal(mark, markOf(name));
    }
  });

  test('two readings at once share the work, with little memory', async () => {
    const report = write('a.rptdesign');
    const big = Buffer.alloc(60 * 1024 * 1024, 'abcdefg');
    fs.writeFileSync(path.join(work, 'big.bin'), big);
    fs.writeFileSync(path.join(work, 'sized.bin'), big);
    commitAll();
    big[5] = 0;
    fs.writeFileSync(path.join(work, 'big.bin'), big);
    fs.writeFileSync(path.join(work, 'sized.bin'), big.subarray(0, 1000)); // Its size says it all
    const { default: promises } = await import('node:fs/promises');
    const { syncBuiltinESMExports } = await import('node:module');
    const real = promises.open;
    const opened = [];
    promises.open = (file, ...more) => (opened.push(path.basename(String(file))), real(file, ...more));
    syncBuiltinESMExports();
    const before = process.memoryUsage().arrayBuffers;
    let most = 0;
    const timer = setInterval(() => { most = Math.max(most, process.memoryUsage().arrayBuffers - before); }, 2);
    try {
      const both = await Promise.all([listChanges(report), listChanges(report)]);
      assert.deepEqual(both.map((seen) => seen.others), [2, 2]);
    } finally {
      clearInterval(timer);
      promises.open = real;
      syncBuiltinESMExports();
    }
    assert.deepEqual(opened.filter((n) => n.endsWith('.bin')), ['big.bin']);
    assert.ok(most < 30 * 1024 * 1024, `${most}`);
  });
});

describe('One report of the list', () => {
  test('is compared from the last commit to the disk, without its passwords', async () => {
    const source = (value) => `<oda-data-source name="Main" id="7"><encrypted-property name="odaPassword">${value}</encrypted-property></oda-data-source>`;
    const report = write('a.rptdesign');
    write('b.rptdesign', design('before', source('b2xkc2VjcmV0')));
    commitAll();
    write('b.rptdesign', design('now', source('bmV3c2VjcmV0')));
    const seen = await compareChange(report, 'b.rptdesign');
    assert.match(seen.xml, /before/);
    assert.match(seen.current, /now/);
    assert.equal(seen.hidden, true);
    assert.doesNotMatch(JSON.stringify(seen), /b2xkc2VjcmV0|bmV3c2VjcmV0/);
    assert.ok(seen.summary.changed.count > 0);
    for (const name of ['a.rptdesign', 'x.java', '../b.rptdesign', path.join(work, 'b.rptdesign'), '.git/config']) await assert.rejects(compareChange(report, name), { code: 'NOT_IN_LIST' }, name);
  });
});

test('the marks of one folder', async () => {
  for (const name of ['a.rptdesign', 'same.rptdesign', 'gone.rptdesign', 'sub/c.rptdesign']) write(name);
  commitAll();
  for (const name of ['a.rptdesign', 'sub/c.rptdesign']) write(name, design('2'));
  write('new.rptdesign');
  write('x.java', '1');
  remove('gone.rptdesign');
  assert.deepEqual(await folderMarks(work), { [path.join(work, 'a.rptdesign')]: 'changed', [path.join(work, 'new.rptdesign')]: 'new' });
});

test('2,000 reports: quick the first time, quicker the second', async (t) => {
  const report = write('r0.rptdesign');
  const body = 'x'.repeat(30_000);
  for (let i = 0; i < 2000; i++) write(`d${i % 20}/r${i}.rptdesign`, design(i, `<!--${body}-->`));
  commitAll();
  for (let i = 0; i < 10; i++) write(`d${i}/r${i}.rptdesign`, design('changed', `<!--${body}-->`));
  // Files just written are read again: their date alone cannot say that they stayed the same
  await new Promise((resolve) => setTimeout(resolve, 2100));
  const times = [];
  // The best of the later ones: a busy computer can slow any of them
  for (let i = 0; i < 6; i++) {
    const from = performance.now();
    assert.equal((await listChanges(report)).files.length, 10);
    times.push(Math.round(performance.now() - from));
  }
  t.diagnostic(`${times.join(' ms, then ')} ms`);
  assert.ok(times[0] < 2000 && Math.min(...times.slice(1)) < 500, times.join(' '));
});
