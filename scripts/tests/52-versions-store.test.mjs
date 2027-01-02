import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { blobId, createVersions, findGit, outdated, reportCommits, userRepository } from '../../server/versions.mjs';
import { summarize } from '../../server/version-summary.mjs';

// The sources of the window import each other without an extension
registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'birt-versions-')));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const MODULE = fileURLToPath(new URL('../../server/versions.mjs', import.meta.url));
const DAY = 86_400_000;

let count = 0;
/** A home, a folder of BIRT files, and a clock that moves by one minute at each look */
function place(options = {}) {
  const base = path.join(TMP, String(++count));
  const clock = { at: Date.UTC(2026, 0, 5, 10) };
  fs.mkdirSync(path.join(base, 'work'), { recursive: true });
  const home = path.join(base, 'home');
  return { base, home, clock, versions: createVersions({ home, now: () => (clock.at += 60_000), ...options }) };
}
const design = (text, more = '') => `<report id="1"><property name="units">in</property><body><label id="5"><text-property name="text">${text}</text-property></label>${more}</body></report>`;
function write(base, name, text) {
  const file = path.join(base, 'work', name);
  fs.writeFileSync(file, text);
  return file;
}
const keep = (versions, report, text, more) => versions.save({ report, xml: Buffer.from(text), ...more });
const git = (dir, ...args) => execFileSync('git', [`--git-dir=${dir}`, ...args], { encoding: 'utf8' });
/** Every file of a folder with its content and its date */
const photo = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true }).sort().map((f) => {
  const info = fs.statSync(path.join(dir, f));
  return [f, `${info.mtimeMs} ${info.isFile() ? blobId(fs.readFileSync(path.join(dir, f))) : ''}`];
}));
const storesOf = (home) => fs.readdirSync(path.join(home, 'versions')).filter((n) => /^[0-9a-f]{32}/.test(n));

describe('Versions of one BIRT', { concurrency: true }, () => {
  test('saves a changed text once, the newest first, and gives it back exactly', async () => {
    const { base, versions } = place();
    const report = write(base, 'a.rptdesign', design('One'));
    const odd = design('Deux é 漢\r\n');
    assert.equal((await keep(versions, report, design('One'))).isNew, true);
    assert.equal((await keep(versions, report, design('One'))).isNew, false);
    await keep(versions, report, odd);
    const all = await versions.list(report);
    assert.equal(all.length, 2);
    assert.equal(all[1].summary, null);
    assert.deepEqual(all[0].summary.changed.items, [{ type: 'Label', name: 'Deux é 漢', was: 'One' }]);
    assert.equal((await versions.content(report, all[0].id)).xml.toString(), odd);
    assert.equal((await versions.content(report, all[1].id)).xml.toString(), design('One'));
  });

  test('a name goes on the last version when nothing changed, and never replaces another name', async () => {
    const { base, versions } = place();
    const report = write(base, 'a.rptdesign', design('One'));
    await keep(versions, report, design('One'));
    await keep(versions, report, design('One'), { kind: 'manual', name: '  Sent\n to "Paul" ' });
    assert.deepEqual((await versions.list(report)).map((v) => [v.name, v.kind]), [['Sent to "Paul"', 'manual']]);
    await keep(versions, report, design('One'), { kind: 'manual', name: 'Other' });
    assert.deepEqual((await versions.list(report)).map((v) => v.name), ['Other', 'Sent to "Paul"']);
    const [{ id }] = await versions.list(report);
    await versions.setName(report, id, 'x'.repeat(200));
    assert.equal((await versions.list(report))[0].name.length, 80);
  });

  test('nothing of the user goes in, and the folder is for the user only', async () => {
    const { base, home, versions } = place();
    await keep(versions, write(base, 'a.rptdesign', 'x'), design('One'));
    const [store] = storesOf(home);
    const repository = path.join(home, 'versions', store, 'git');
    if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(home, 'versions')).mode & 0o777, 0o700);
    const [ref] = git(repository, 'for-each-ref', '--format=%(refname)').trim().split('\n');
    const commit = git(repository, 'cat-file', 'commit', ref);
    assert.match(commit, /author BIRT Studio <versions@birt-studio\.invalid> \d+ \+0000/);
    assert.match(commit, /committer BIRT Studio <versions@birt-studio\.invalid>/);
    assert.ok(!commit.includes('gpgsig'));
    assert.equal(git(repository, 'remote'), '');
    assert.equal(fs.existsSync(path.join(repository, 'hooks')), false);
  });

  test('a removed version is really erased, also when it held a password', async () => {
    const { base, home, versions } = place();
    const report = write(base, 'a.rptdesign', 'x');
    const secret = design('secret');
    await keep(versions, report, secret);
    await keep(versions, report, design('Two'));
    await versions.remove(report, (await versions.list(report))[1].id);
    assert.equal((await versions.list(report)).length, 1);
    const repository = path.join(home, 'versions', storesOf(home)[0], 'git');
    assert.throws(() => execFileSync('git', [`--git-dir=${repository}`, 'cat-file', '-e', blobId(Buffer.from(secret))], { stdio: 'ignore' }));
    await assert.rejects(versions.content(report, '20260101T000000000Z-abcdef'), { code: 'GONE' });
    await assert.rejects(versions.content(report, '../../x'), { code: 'GONE' });
  });

  test('the summary of a version is about the one before it, also when another was removed between them', async () => {
    const { base, versions } = place();
    const report = write(base, 'a.rptdesign', 'x');
    const grid = '<grid id="9" name="Totals"><row id="10"><cell id="11"/></row></grid>';
    await keep(versions, report, design('One'));
    await keep(versions, report, design('One', grid));
    await keep(versions, report, design('Two', grid));
    const [, middle] = await versions.list(report);
    assert.deepEqual(middle.summary.added, { count: 1, items: [{ type: 'Grid', name: 'Totals' }] });
    await versions.remove(report, middle.id);
    const [last] = await versions.list(report);
    assert.equal(last.summary.added.count, 1);
    assert.equal(last.summary.changed.count, 1);
  });

  test('a very large BIRT is refused with a reason, a large one is kept', async () => {
    const { base, versions } = place();
    const report = write(base, 'a.rptdesign', 'x');
    const large = Buffer.alloc(12_000_000, 'abcdefghij');
    await versions.save({ report, xml: large });
    await versions.save({ report, xml: Buffer.concat([large, Buffer.from('!')]) });
    assert.deepEqual((await versions.list(report))[0].summary, { sizes: [12_000_000, 12_000_001] });
    await assert.rejects(versions.save({ report, xml: Buffer.alloc(100 * 1024 * 1024 + 1) }), { code: 'TOO_LARGE' });
  });
});

describe('Which versions go', () => {
  const now = Date.UTC(2026, 5, 1);
  const v = (at, more = {}) => ({ at, kind: 'auto', name: '', ...more });
  test('never the newest, a named one or one asked for', () => {
    const all = [v(now - 400 * DAY), v(now - 401 * DAY, { name: 'Sent' }), v(now - 402 * DAY, { kind: 'manual' }), v(now - 403 * DAY), v(now - 404 * DAY, { kind: 'restore' })];
    assert.deepEqual(outdated(all, 30, now), [all[3], all[4]]);
    assert.deepEqual(outdated(all, 0, now), []);
  });
  test('after a day, the last one of each hour stays', () => {
    const hour = now - 2 * DAY;
    const all = [v(now - 1000), v(now - 2000), v(hour + 3000), v(hour + 2000, { name: 'Sent' }), v(hour + 1000, { kind: 'save' }), v(hour - 1000)];
    assert.deepEqual(outdated(all, 90, now), [all[4]]);
  });
  test('they are removed after a save', async () => {
    const { base, clock, versions } = place();
    const report = write(base, 'a.rptdesign', 'x');
    await keep(versions, report, design('1'));
    await keep(versions, report, design('2'), { kind: 'manual', name: 'Sent' });
    await keep(versions, report, design('3'));
    await versions.saveSettings({ days: 30 });
    clock.at += 40 * DAY;
    await keep(versions, report, design('4'));
    await versions.idle();
    const left = await versions.list(report);
    assert.deepEqual(left.map((x) => x.name), ['', 'Sent']);
    assert.equal((await versions.content(report, left[1].id)).xml.toString(), design('2'));
  });
  test('a damaged settings file deletes nothing', async () => {
    const { home, versions } = place();
    fs.mkdirSync(path.join(home, 'versions'), { recursive: true });
    fs.writeFileSync(path.join(home, 'versions', 'settings.json'), '{"days": 7');
    assert.deepEqual(await versions.settings(), { auto: true, days: 0 });
    await assert.rejects(versions.saveSettings({ days: 3 }));
  });
});

describe('Files that move', { concurrency: true }, () => {
  test('a renamed file keeps its versions, also after an edit', async () => {
    const { base, home, versions } = place();
    const report = write(base, 'a.rptdesign', design('One'));
    await keep(versions, report, design('One'));
    const moved = path.join(base, 'work', 'sub', 'b.rptdesign');
    fs.mkdirSync(path.dirname(moved));
    fs.renameSync(report, moved);
    fs.appendFileSync(moved, ' ');
    assert.equal((await versions.list(moved)).length, 1);
    assert.equal(storesOf(home).length, 1);
    // Another BIRT takes the old name: it starts empty
    write(base, 'a.rptdesign', design('New'));
    assert.equal((await versions.list(report)).length, 0);
  });
  test('a renamed file keeps its versions when another one took its name first', async () => {
    const { base, versions } = place();
    const report = write(base, 'a.rptdesign', design('One'));
    await keep(versions, report, design('One'));
    const moved = path.join(base, 'work', 'b.rptdesign');
    fs.renameSync(report, moved);
    write(base, 'a.rptdesign', design('New'));
    assert.equal((await versions.list(moved)).length, 1);
  });
  test('a copy starts its own list, and the first file keeps its own', async () => {
    const { base, versions } = place();
    const report = write(base, 'a.rptdesign', design('One'));
    await keep(versions, report, design('One'));
    const copy = write(base, 'b.rptdesign', design('One'));
    assert.equal((await versions.list(copy)).length, 0);
    await keep(versions, copy, design('One'), { kind: 'copy', from: 'a.rptdesign' });
    assert.deepEqual((await versions.list(copy)).map((v) => v.from), ['a.rptdesign']);
    assert.equal((await versions.list(report)).length, 1);
  });
  test('the same text on another disk gets a copy of the versions', async () => {
    const { base, home, versions } = place();
    const report = write(base, 'a.rptdesign', design('One'));
    await keep(versions, report, design('One'));
    const other = write(base, 'elsewhere.rptdesign', design('One'));
    fs.rmSync(report);
    assert.equal((await versions.list(other)).length, 1);
    assert.equal(storesOf(home).length, 2);
  });
  test('the versions of a file that is gone can be given to another one', async () => {
    const { base, home, versions } = place();
    const old = write(base, 'old.rptdesign', design('Old'));
    await keep(versions, old, design('Old'), { name: 'Sent' });
    fs.rmSync(old);
    const report = write(base, 'new.rptdesign', design('New'));
    await keep(versions, report, design('New'));
    const lost = (await versions.overview()).find((r) => !r.exists);
    await versions.adopt(report, lost.id);
    const all = await versions.list(report);
    assert.deepEqual(all.map((v) => v.name), ['', 'Sent']);
    assert.equal((await versions.content(report, all[1].id)).xml.toString(), design('Old'));
    assert.equal(storesOf(home).length, 1);
    await assert.rejects(versions.adopt(report, '../..'), { code: 'GONE' });
  });
});

describe('When something goes wrong', { concurrency: true }, () => {
  test('two programs that save at the same time lose nothing', async () => {
    const { base, home, versions } = place();
    const report = write(base, 'a.rptdesign', 'x');
    const code = `const { createVersions } = await import(process.argv[1]);
      const versions = createVersions({ home: process.argv[2] });
      for (let i = 0; i < 6; i++) await versions.save({ report: process.argv[3], xml: Buffer.from(process.argv[4] + i) });
      await versions.idle();`;
    const run = (tag) => new Promise((resolve) => spawn(process.execPath, ['--input-type=module', '-e', code, MODULE, home, report, tag], { stdio: 'inherit' }).on('close', resolve));
    assert.deepEqual(await Promise.all([run('a'), run('b')]), [0, 0]);
    assert.equal((await versions.list(report)).length, 12);
    assert.equal(storesOf(home).length, 1);
  });

  test('a program killed in the middle leaves a list that still works', async () => {
    const { base, home, versions } = place();
    const report = write(base, 'a.rptdesign', 'x');
    await keep(versions, report, design('first'));
    const code = `const { createVersions } = await import(process.argv[1]);
      const versions = createVersions({ home: process.argv[2] });
      console.log('go');
      for (let i = 0; ; i++) await versions.save({ report: process.argv[3], xml: Buffer.from('x'.repeat(200000) + i) });`;
    for (const ms of [15, 40, 90, 160]) {
      const child = spawn(process.execPath, ['--input-type=module', '-e', code, MODULE, home, report], { stdio: ['ignore', 'pipe', 'ignore'] });
      await new Promise((resolve) => child.stdout.once('data', resolve));
      await new Promise((resolve) => setTimeout(resolve, ms));
      child.kill('SIGKILL');
      await new Promise((resolve) => child.once('close', resolve));
      const before = (await versions.list(report)).length;
      await keep(versions, report, design(`after ${ms}`));
      const all = await versions.list(report);
      assert.ok(all.length > before, `${all.length} after ${before}`);
      for (const v of all.slice(0, 3)) assert.equal(blobId((await versions.content(report, v.id)).xml), v.blob);
    }
  });

  test('the next program waits for the Git that a killed one left at work', { skip: process.platform === 'win32' }, async () => {
    const { base, home, versions } = place();
    const report = write(base, 'a.rptdesign', 'x');
    await keep(versions, report, design('first')); // Old: the next save cleans it away
    await versions.idle();
    // A Git whose cleaning is slow, and that says when it starts and ends
    const slow = path.join(base, 'slow-git');
    const [started, ended] = [path.join(base, 'started'), path.join(base, 'ended')];
    fs.writeFileSync(slow, `#!/bin/sh
case " $* " in *" gc "*) ;; *) exec '${findGit()}' "$@" ;; esac
touch '${started}'
sleep 1
'${findGit()}' "$@"
touch '${ended}'
`, { mode: 0o755 });
    const code = `const { createVersions } = await import(process.argv[1]);
      const versions = createVersions({ home: process.argv[2] });
      await versions.save({ report: process.argv[3], xml: Buffer.from('second') });
      setInterval(() => {}, 1000);`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', code, MODULE, home, report], { stdio: 'ignore', env: { ...process.env, BIRT_GIT: slow } });
    while (!fs.existsSync(started)) await new Promise((resolve) => setTimeout(resolve, 10));
    child.kill('SIGKILL');
    await new Promise((resolve) => child.once('close', resolve));
    assert.equal(fs.existsSync(ended), false);
    await keep(versions, report, design('after'));
    assert.equal(fs.existsSync(ended), true, 'saved while the cleaning of the killed program was still erasing');
    for (const v of await versions.list(report)) assert.equal(blobId((await versions.content(report, v.id)).xml), v.blob);
  });

  test('locks and a missing part left by a stopped Git are repaired by the next start', async () => {
    const { base, home, clock, versions } = place();
    const report = write(base, 'a.rptdesign', 'x');
    await keep(versions, report, design('1'));
    await versions.idle();
    const repository = path.join(home, 'versions', storesOf(home)[0], 'git');
    fs.writeFileSync(path.join(repository, 'packed-refs.lock'), '');
    fs.writeFileSync(path.join(repository, 'gc.pid'), '1 other');
    fs.rmSync(path.join(repository, 'HEAD'));
    fs.writeFileSync(path.join(home, 'versions', 'lock'), '999999');
    fs.mkdirSync(path.join(home, 'versions', `${'a'.repeat(32)}.1234abcd.tmp`));
    const next = createVersions({ home, now: () => (clock.at += 60_000) });
    await keep(next, report, design('2'));
    assert.equal((await next.list(report)).length, 2);
    await next.remove(report, (await next.list(report))[1].id);
    await next.sweep();
    assert.equal(storesOf(home).length, 1);
  });

  test('without Git: a clear refusal, and nothing written', async () => {
    const { base, home } = place();
    const code = `const { createVersions, findGit } = await import(process.argv[1]);
      const versions = createVersions({ home: process.argv[2] });
      const code = await versions.save({ report: process.argv[3], xml: Buffer.from('x') }).catch((e) => e.code);
      console.log(JSON.stringify([findGit(), code]));`;
    const said = execFileSync(process.execPath, ['--input-type=module', '-e', code, MODULE, home, write(base, 'a.rptdesign', 'x')], { env: { ...process.env, BIRT_GIT: '/nowhere/git' }, encoding: 'utf8' });
    assert.deepEqual(JSON.parse(said), [null, 'NO_GIT']);
    assert.deepEqual(fs.readdirSync(path.join(home, 'versions')), []);
  });
});

describe('The Git repository of the user', () => {
  test('is read, never written, whatever its settings and those of the user', async () => {
    const { base, versions } = place();
    const work = path.join(base, 'work');
    const trap = path.join(base, 'trap');
    const hook = `#!/bin/sh\ntouch "${trap}"\n`;
    const own = path.join(base, 'user-home');
    fs.mkdirSync(own);
    const run = (...args) => execFileSync('git', args, { cwd: work, stdio: 'pipe', env: { ...process.env, HOME: own, GIT_CONFIG_NOSYSTEM: '1' } });
    run('init', '-q', '-b', 'clients');
    const report = write(base, 'a.rptdesign', design('One'));
    run('add', '.');
    run('-c', 'user.name=Someone', '-c', 'user.email=someone@example.com', 'commit', '-q', '-m', 'x');
    // What would run a program of the user, or sign
    const script = path.join(base, 'hook.sh');
    fs.writeFileSync(script, hook, { mode: 0o755 });
    fs.writeFileSync(path.join(own, '.gitconfig'), `[user]\nname = Someone\nemail = someone@example.com\n[commit]\ngpgSign = true\n[gpg]\nprogram = ${script}\n[core]\nfsmonitor = ${script}\nhooksPath = ${base}\n`);
    run('config', 'core.fsmonitor', script);
    for (const name of ['post-index-change', 'reference-transaction', 'post-commit']) fs.writeFileSync(path.join(work, '.git', 'hooks', name), hook, { mode: 0o755 });
    fs.rmSync(trap, { force: true });
    const before = photo(work);
    const saved = { HOME: process.env.HOME, GIT_DIR: process.env.GIT_DIR, GIT_INDEX_FILE: process.env.GIT_INDEX_FILE };
    Object.assign(process.env, { HOME: own, GIT_DIR: path.join(work, '.git'), GIT_INDEX_FILE: path.join(work, '.git', 'index') });
    try {
      assert.deepEqual(await userRepository(report), { branch: 'clients', state: 'same' });
      const [commit, ...older] = await reportCommits(report);
      assert.deepEqual([commit.author, commit.subject, older], ['Someone', 'x', []]);
      assert.equal(await reportCommits(report, commit.id), design('One'));
      await assert.rejects(reportCommits(report, 'HEAD'), { code: 'GONE' });
      await assert.rejects(reportCommits(path.join(work, 'other.rptdesign'), commit.id), { code: 'GONE' });
      await keep(versions, report, design('One'));
      await keep(versions, report, design('Two'), { kind: 'manual', name: 'Sent' });
      await versions.remove(report, (await versions.list(report))[1].id);
      await versions.idle();
      assert.deepEqual(photo(work), before);
      assert.equal(fs.existsSync(trap), false);
      fs.appendFileSync(report, ' ');
      assert.deepEqual(await userRepository(report), { branch: 'clients', state: 'changed' });
      assert.deepEqual(await userRepository(write(base, 'new.rptdesign', 'x')), { branch: 'clients', state: 'new' });
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
    assert.equal(await userRepository(path.join(own, 'x.rptdesign')), null);
  });
});

describe('The summary', () => {
  const grid = (cells) => `<report id="1"><body><grid id="2">${cells}</grid><label id="7"><text-property name="text"><![CDATA[A & B]]></text-property></label></body></report>`;
  test('counts a moved element, and a table with its cells once', () => {
    const a = grid('<row id="3"><cell id="4"/></row><row id="5"><cell id="6"/></row>');
    const b = grid('<row id="5"><cell id="6"/></row><row id="3"><cell id="4"/></row>');
    const moved = summarize(a, b);
    assert.deepEqual([moved.added.count, moved.removed.count, moved.changed.count, moved.moved.count], [0, 0, 0, 1]);
    const gone = summarize(a, '<report id="1"><body></body></report>');
    assert.deepEqual(gone.removed, { count: 2, items: [{ type: 'Grid', name: '' }, { type: 'Label', name: 'A & B' }] });
    assert.equal(summarize(a, a.replaceAll('<row', '\n   <row')).changed.count, 0);
  });
  test('never holds a password or a query', () => {
    const source = (secret) => `<report id="1"><data-sources><oda-data-source name="Main" id="2"><encrypted-property name="odaPassword" encryptionID="base64">${secret}</encrypted-property></oda-data-source></data-sources></report>`;
    const said = summarize(source('c2VjcmV0'), source('b3RoZXI='));
    assert.deepEqual(said.changed.items, [{ type: 'OdaDataSource', name: 'Main' }]);
    assert.ok(!JSON.stringify(said).includes('b3Ro'));
    const query = (text) => `<report id="1"><body><oda-data-set name="Q" id="2"><property name="queryText">${text}</property></oda-data-set></body></report>`;
    const sql = summarize(query('select secret'), query('select other'));
    assert.deepEqual(sql.changed.items, [{ type: 'OdaDataSet', name: 'Q', properties: [{ name: 'queryText' }] }]);
    assert.doesNotMatch(JSON.stringify(sql), /secret|other/);
  });
  test('a changed setting says which one, and its old and new value when safe', () => {
    const label = (color) => `<report id="1"><body><label id="5"><property name="color">${color}</property><text-property name="text">L</text-property></label></body></report>`;
    assert.deepEqual(summarize(label('#000000'), label('#ff0000')).changed.items, [
      { type: 'Label', name: 'L', properties: [{ name: 'color', from: '#000000', to: '#ff0000' }] },
    ]);
    const both = summarize(label('#000000'), label('#ff0000').replace('>L<', '>M<'));
    assert.deepEqual(both.changed.items, [{ type: 'Label', name: 'M', was: 'L', properties: [{ name: 'color', from: '#000000', to: '#ff0000' }] }]);
  });
});

describe('The words of the page', () => {
  const now = new Date(2026, 0, 5, 15, 30).getTime();
  const part = (...items) => ({ count: items.length, items });
  test('dates, by day and by minute', async () => {
    const { agoText, byDay, dayText } = await import('../../web/src/lib/versions.ts');
    const { getMessages } = await import('../../web/src/i18n.ts');
    const t = getMessages('fr');
    assert.equal(dayText(now - DAY, now, 'fr', t), 'Hier');
    assert.equal(dayText(new Date(2026, 0, 2).getTime(), now, 'fr', t), 'Vendredi 2 janvier');
    assert.equal(dayText(new Date(2025, 11, 22).getTime(), now, 'en', getMessages('en')), 'Monday, December 22, 2025');
    assert.deepEqual([agoText(now - 5000, now, 'fr', t), agoText(now - 300_000, now, 'fr', t), agoText(now - 2 * 3_600_000, now, 'fr', t)], ['à l’instant', 'il y a 5 minutes', '']);
    assert.deepEqual(byDay([{ at: now }, { at: now - 1000 }, { at: now - DAY }], now, 'fr', t).map((d) => d.versions.length), [2, 1]);
  });
  test('changes, in both languages', async () => {
    const { blobOf, summaryLines } = await import('../../web/src/lib/versions.ts');
    const { getMessages } = await import('../../web/src/i18n.ts');
    const none = part();
    const summary = { added: { count: 5, items: [{ type: 'Cell', name: '' }, { type: 'Cell', name: '' }, { type: 'ExtendedItem', extension: 'Chart', name: 'Ventes' }] }, removed: none, changed: part({ type: 'Label', name: 'B', was: 'A' }, { type: 'ReportDesign', name: '' }), moved: none };
    assert.deepEqual(summaryLines(summary, 'fr', getMessages('fr')), [
      ['Modifié', 'label «\u00a0A\u00a0» → «\u00a0B\u00a0», réglages du BIRT'],
      ['Ajouté', 'cellule (2), graphique «\u00a0Ventes\u00a0» et 2 autres'],
    ]);
    assert.equal(summaryLines(summary, 'en', getMessages('en'), true)[1][0], 'Would come back');
    assert.deepEqual(summaryLines({ added: none, removed: none, changed: none, moved: none }, 'en', getMessages('en')), [['', 'Small differences in the code only']]);
    const withSetting = { added: none, removed: none, moved: none, changed: part({ type: 'Label', name: 'L', properties: [{ name: 'color', from: '#000000', to: '#ff0000' }, { name: 'textAlign', from: 'left', to: 'center' }] }) };
    assert.deepEqual(summaryLines(withSetting, 'fr', getMessages('fr')), [['Modifié', 'label «\u00a0L\u00a0» (Couleur du texte : #000000 → #ff0000, Alignement du texte : gauche → centré)']]);
    assert.deepEqual(summaryLines(withSetting, 'en', getMessages('en')), [['Changed', 'label “L” (color: #000000 → #ff0000, text align: left → center)']]);
    assert.equal(await blobOf('é\n'), blobId(Buffer.from('é\n')));
  });
});
