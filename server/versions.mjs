// The saved versions of each BIRT, kept with Git in the folder of BIRT Studio, never next to the BIRT.
//
//   versions/settings.json      automatic or not, how long
//   versions/<id>/birt.json     which file these versions are of
//   versions/<id>/git/          a Git repository without working files, for this BIRT only
//
// One repository for each BIRT: deleting its versions deletes one folder, and a damaged one harms no other. Each version
// is a commit of its own, with no parent, under refs/versions/<its date>: removing one never rewrites the others.
// Every command names its repository: the repositories of the user are only read (userRepository), never written.
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { accessSync, appendFileSync, constants, existsSync } from 'node:fs';
import { chmod, cp, lstat, mkdir, open, readFile, readdir, realpath, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { hashOf, HOME } from './studio-home.mjs';
import { summarize } from './version-summary.mjs';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const FILE_NAME = 'report.rptdesign';
const VERSION_ID = /^\d{8}T\d{9}Z-[0-9a-f]{6}$/;
const STORE_ID = /^[0-9a-f]{32}$/;
const NONE = '0'.repeat(40);
export const MAX_BYTES = 100 * 1024 * 1024;
export const MAX_NAME = 80;
/** 0: for ever */
export const DAYS = [7, 30, 90, 365, 0];
const DEFAULTS = { auto: true, days: 90 };

const problem = (code, message) => Object.assign(new Error(message), { code });

/** As Git names a text: a version that changes nothing is seen without asking Git */
export const blobId = (data, algorithm = 'sha1') => createHash(algorithm).update(`blob ${data.length}\0`).update(data).digest('hex');

// ---- Git ----

function canRun(file) {
  try {
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

let foundGit = null;
/** The path of Git, or null. BIRT_GIT names another one. */
export function findGit() {
  if ('BIRT_GIT' in process.env) return canRun(process.env.BIRT_GIT) ? process.env.BIRT_GIT : null;
  if (foundGit && existsSync(foundGit)) return foundGit;
  const windows = process.platform === 'win32';
  const folders = (process.env.PATH || '').split(path.delimiter).filter((dir) => path.isAbsolute(dir));
  if (windows) folders.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Git', 'cmd'));
  else folders.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin');
  foundGit = folders.map((dir) => path.join(dir, windows ? 'git.exe' : 'git')).find((file) => canRun(file) && !isEmptyShell(file)) ?? null;
  return foundGit;
}

/** On a Mac without the tools of Apple, /usr/bin/git only opens a window that offers to install them */
function isEmptyShell(file) {
  if (process.platform !== 'darwin' || file !== '/usr/bin/git') return false;
  try {
    execFileSync('/usr/bin/xcode-select', ['-p'], { stdio: 'ignore', timeout: 5000 });
    return false;
  } catch {
    return true;
  }
}

const NOWHERE = os.devNull;
// Nothing of the settings of the user or of the computer: no hook, no signature, no filter, no background work
const OPTIONS = Object.entries({
  'core.hooksPath': NOWHERE, 'core.attributesFile': NOWHERE, 'core.excludesFile': NOWHERE, 'core.fsmonitor': 'false', 'core.fsync': 'committed',
  'core.logAllRefUpdates': 'false', 'core.bigFileThreshold': '20m', 'commit.gpgSign': 'false', 'tag.gpgSign': 'false', 'gc.auto': '0', 'maintenance.auto': 'false',
  'pack.threads': '1', 'pack.windowMemory': '64m', 'protocol.allow': 'never',
}).flatMap(([name, value]) => ['-c', `${name}=${value}`]);

function gitEnvironment(home) {
  const kept = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_|SSH_|GPG_|XDG_CONFIG)/i.test(name)));
  return {
    ...kept,
    HOME: home, // Git before 2.32 does not know GIT_CONFIG_GLOBAL
    XDG_CONFIG_HOME: home,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_SYSTEM: NOWHERE, GIT_CONFIG_GLOBAL: NOWHERE, GIT_ATTR_NOSYSTEM: '1',
    GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0', GIT_LITERAL_PATHSPECS: '1', GIT_DEFAULT_HASH: 'sha1', GIT_PAGER: 'cat',
    // Never the name of the user
    GIT_AUTHOR_NAME: 'BIRT Studio', GIT_AUTHOR_EMAIL: 'versions@birt-studio.invalid',
    GIT_COMMITTER_NAME: 'BIRT Studio', GIT_COMMITTER_EMAIL: 'versions@birt-studio.invalid',
    LC_ALL: 'C',
  };
}

/** Runs Git and gives what it writes, as a Buffer. */
function runGit(args, { cwd, home, input, env, slow = false, started = () => {} }) {
  const git = findGit();
  if (!git) return Promise.reject(problem('NO_GIT', 'Git is not installed'));
  return new Promise((resolve, reject) => {
    const child = spawn(git, [...OPTIONS, ...args], { cwd, env: { ...gitEnvironment(home), ...env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, timeout: slow ? 10 * 60_000 : 60_000 });
    if (child.pid) started(child.pid);
    const [out, err] = [[], []];
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => err.push(chunk));
    child.stdin.on('error', () => {}); // It stopped before reading everything: its exit says why
    child.on('error', (e) => reject(problem('GIT_FAILED', e.message)));
    child.on('close', (code) => {
      if (code === 0) return resolve(Buffer.concat(out));
      const said = Buffer.concat(err).toString('utf8').trim();
      reject(problem(/no space left/i.test(said) ? 'DISK_FULL' : 'GIT_FAILED', `git ${args.find((a) => !a.startsWith('-'))}: ${said.slice(0, 400) || `exit ${code}`}`));
    });
    if (slow && child.pid) {
      try {
        os.setPriority(child.pid, os.constants.priority.PRIORITY_LOW);
      } catch {
        // Only a courtesy
      }
    }
    child.stdin.end(input);
  });
}

// ---- Which versions go ----

/**
 * The versions that automatic cleaning removes. `all`: the newest first. Never the newest, nor one the user named or
 * asked for. The others go after `days`. Older automatic snapshots are thinned to the last one of each hour.
 */
export function outdated(all, days, now = Date.now()) {
  const hours = new Set();
  return all.filter((v, i) => {
    const hour = Math.floor(v.at / HOUR);
    const old = v.at < now - DAY && (v.kind === 'auto' || v.kind === 'save');
    const later = old && hours.has(hour);
    if (old) hours.add(hour);
    if (i === 0 || v.name || v.kind === 'manual') return false;
    return later || (days > 0 && v.at < now - days * DAY);
  });
}

const cleanName = (name) => String(name ?? '').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, MAX_NAME);

/** The path with its links followed, also for a file that is gone */
export async function realPath(file) {
  const full = path.resolve(file);
  try {
    return await realpath(full);
  } catch {
    const parent = path.dirname(full);
    return parent === full ? full : path.join(await realPath(parent), path.basename(full));
  }
}

async function readJsonFile(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function writePrivate(file, value) {
  const next = `${file}.${randomBytes(12).toString('hex')}.tmp`;
  try {
    await writeFile(next, `${JSON.stringify(value)}\n`, { flag: 'wx', mode: 0o600 });
    await rename(next, file);
  } catch (err) {
    if (err.code !== 'EEXIST') await rm(next, { force: true });
    throw err;
  }
}

async function folderBytes(dir) {
  let sum = 0;
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const at = path.join(dir, entry.name);
    sum += entry.isDirectory() ? await folderBytes(at) : ((await lstat(at).catch(() => null))?.size ?? 0);
  }
  return sum;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** `changed({ report, problem })`: after each change of the versions, or a save that failed. */
export function createVersions({ home = HOME, changed = () => {}, now = Date.now } = {}) {
  const root = path.join(home, 'versions');
  const settingsFile = path.join(root, 'settings.json');
  const lockFile = path.join(root, 'lock');
  const checked = new Set(); // Stores whose left-over locks were removed
  const sinceCleaning = new Map(); // Store -> versions saved since the last cleaning
  const summaries = new Map(); // "before after" -> summary

  // ---- One change at a time, also with another BIRT Studio on the same folder ----

  // The lock names this program, then each Git it starts, one number on each line. When the program is killed its Git
  // goes on alone, and a cleaning (gc) would erase what the next program is saving: the lock is free once all have ended.
  let holding = false;
  function nameInLock(pid) {
    if (!holding) return;
    try {
      appendFileSync(lockFile, `\n${pid}`, { flag: constants.O_WRONLY | constants.O_APPEND }); // Never makes the file
    } catch {
      // The folder was removed: the work itself says so
    }
  }

  let last = Promise.resolve();
  function alone(work) {
    const done = last.then(async () => {
      await mkdir(root, { recursive: true, mode: 0o700 });
      await chmod(root, 0o700); // The BIRT files hold passwords
      await takeLock();
      try {
        return await work();
      } finally {
        holding = false;
        await unlink(lockFile).catch(() => {});
      }
    });
    last = done.catch(() => {});
    return done;
  }

  async function takeLock() {
    for (let i = 0; i < 400; i++) {
      try {
        const lock = await open(lockFile, 'wx', 0o600);
        await lock.writeFile(String(process.pid));
        await lock.close();
        holding = true;
        return;
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
      if (await isLeftOver()) await unlink(lockFile).catch(() => {});
      else await wait(50);
    }
    throw problem('BUSY', 'Another BIRT Studio is working on the versions');
  }

  /** The program that held the lock was stopped in the middle */
  async function isLeftOver() {
    const info = await stat(lockFile).catch(() => null);
    if (!info) return false;
    if (Date.now() - info.mtimeMs > 15 * 60_000) return true;
    const [pid, ...gits] = (await readFile(lockFile, 'utf8').catch(() => '')).split('\n').map(Number);
    if (!pid) return Date.now() - info.mtimeMs > 2000;
    // Ours are released before the next one: an older program had this number
    return (pid === process.pid || hasEnded(pid)) && gits.filter(Boolean).every(hasEnded);
  }

  function hasEnded(pid) {
    try {
      process.kill(pid, 0);
      return false;
    } catch (err) {
      return err.code === 'ESRCH';
    }
  }

  // ---- Settings ----

  async function settings() {
    let text;
    try {
      text = await readFile(settingsFile, 'utf8');
    } catch (err) {
      return err.code === 'ENOENT' ? { ...DEFAULTS } : { auto: false, days: 0 };
    }
    try {
      const { auto, days } = JSON.parse(text);
      // Damaged: nothing may be deleted because of it
      return { auto: auto !== false, days: DAYS.includes(days) ? days : 0 };
    } catch {
      return { auto: true, days: 0 };
    }
  }

  function saveSettings(change) {
    return alone(async () => {
      const next = { ...(await settings()), ...change };
      if (typeof next.auto !== 'boolean' || !DAYS.includes(next.days)) throw problem('BAD_REQUEST', 'Unknown setting');
      await writePrivate(settingsFile, { auto: next.auto, days: next.days });
      return next;
    });
  }

  // ---- The store of a BIRT ----

  const gitIn = (dir, args, options) => runGit([`--git-dir=${path.join(dir, 'git')}`, ...args], { cwd: dir, home: root, started: nameInLock, ...options });
  const recordOf = (dir) => readJsonFile(path.join(dir, 'birt.json'));
  const stores = async () => (await readdir(root).catch(() => [])).filter((name) => STORE_ID.test(name)).map((name) => path.join(root, name));

  /** What recognises a file after it was renamed or moved */
  async function identityOf(file, known) {
    const info = await stat(file, { bigint: true }).catch(() => null);
    if (!info?.isFile()) return null;
    const same = { ino: String(info.ino), dev: String(info.dev), born: String(info.birthtimeNs) };
    const seen = `${info.size} ${info.mtimeNs}`;
    if (known?.seen === seen && known.text) return { ...same, seen, text: known.text };
    return { ...same, seen, text: info.size <= MAX_BYTES ? blobId(await readFile(file)) : '' };
  }

  async function remember(dir, file) {
    const known = await recordOf(dir);
    const identity = await identityOf(file, known);
    // A file that is gone keeps its last identity: it may come back under another name
    const next = { ...known, ...identity, path: file };
    if (JSON.stringify(next) !== JSON.stringify(known)) await writePrivate(path.join(dir, 'birt.json'), next);
  }

  /** The store of this file, or null. One of a file that was renamed or moved follows it. Call inside `alone`. */
  async function locate(report) {
    const file = await realPath(report);
    const dir = path.join(root, hashOf(file).slice(0, 32));
    if (existsSync(path.join(dir, 'birt.json'))) return dir;
    const mine = await identityOf(file);
    if (!mine) return null;
    const sameText = [];
    for (const other of await stores()) {
      const record = await recordOf(other);
      if (!record) continue;
      const isSame = (x) => x && x.ino === record.ino && x.dev === record.dev && x.born === record.born;
      const there = await identityOf(record.path, record);
      // `path` is ours already: stopped between the two steps of a move
      if (record.path === file || (isSame(mine) && !isSame(there))) {
        await writePrivate(path.join(other, 'birt.json'), { ...record, ...mine, path: file });
        await rename(other, dir);
        return dir;
      }
      if (!there && record.text && record.text === mine.text) sameText.push(other);
    }
    // The same text, and the first file is not there. Its disk may only be unplugged: it keeps its versions, this one gets a copy
    if (sameText.length !== 1) return null;
    const copy = path.join(root, `${path.basename(dir)}.${randomBytes(4).toString('hex')}.tmp`);
    await cp(sameText[0], copy, { recursive: true });
    await remember(copy, file);
    await rename(copy, dir);
    return dir;
  }

  async function create(report) {
    const file = await realPath(report);
    const dir = path.join(root, hashOf(file).slice(0, 32));
    // Complete before it gets its name: a program stopped in the middle leaves no half store
    const fresh = path.join(root, `${path.basename(dir)}.${randomBytes(4).toString('hex')}.tmp`);
    await mkdir(fresh, { mode: 0o700 });
    await initialise(fresh);
    await remember(fresh, file);
    await rename(fresh, dir);
    return dir;
  }

  const initialise = (dir) => runGit(['init', '--quiet', '--bare', '--template=', path.join(dir, 'git')], { cwd: dir, home: root, started: nameInLock });

  /** Once for each store: the locks that a stopped Git left. We hold the lock of the folder, so nobody uses them. */
  async function removeOldLocks(dir) {
    if (checked.has(dir)) return;
    const git = path.join(dir, 'git');
    for (const folder of [git, path.join(git, 'refs', 'versions')]) {
      for (const name of await readdir(folder).catch(() => [])) if (name.endsWith('.lock') || name === 'gc.pid') await rm(path.join(folder, name), { force: true });
    }
    // Makes the missing parts of a repository again, and leaves the rest as it is
    await initialise(dir);
    checked.add(dir);
  }

  function parse(id, commit, text) {
    try {
      const { at, kind, name, blob, bytes, base, summary, errors, from } = JSON.parse(text);
      if (!VERSION_ID.test(id) || !Number.isFinite(at)) return null;
      return { id, commit, at, kind, name: name || '', blob, bytes, base: base || '', summary: summary ?? null, errors: errors === true, from: from || '' };
    } catch {
      return null;
    }
  }

  /** The newest first */
  async function read(dir) {
    const list = (format) => gitIn(dir, ['for-each-ref', '--sort=-refname', `--format=${format}`, 'refs/versions']).then((out) => out.toString('utf8').split('\n').filter(Boolean));
    try {
      return (await list('%(refname:lstrip=2)%00%(objectname)%00%(contents:subject)')).map((line) => parse(...line.split('\0'))).filter(Boolean);
    } catch {
      // One damaged version must not hide the others
      const all = await Promise.all((await list('%(refname:lstrip=2)%00%(objectname)')).map(async (line) => {
        const [id, commit] = line.split('\0');
        const text = await gitIn(dir, ['cat-file', 'commit', commit]).catch(() => null);
        return text && parse(id, commit, text.toString('utf8').split('\n\n').slice(1).join('\n\n').trim());
      }));
      return all.filter(Boolean);
    }
  }

  const contentOf = (dir, version) => gitIn(dir, ['cat-file', 'blob', version.blob]);

  async function commit(dir, id, facts, old = NONE) {
    const { id: _id, commit: _commit, ...kept } = facts;
    const tree = (await gitIn(dir, ['mktree'], { input: `100644 blob ${facts.blob}\t${FILE_NAME}\n` })).toString().trim();
    const date = `${Math.floor(facts.at / 1000)} +0000`;
    const made = (await gitIn(dir, ['commit-tree', tree, '-F', '-'], { input: JSON.stringify(kept), env: { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } })).toString().trim();
    // The last step, and the only one that counts: stopped before it, nothing was saved and nothing is broken
    await gitIn(dir, ['update-ref', `refs/versions/${id}`, made, old]);
    return { ...facts, id, commit: made };
  }

  async function deleteVersions(dir, gone) {
    if (gone.length) await gitIn(dir, ['update-ref', '--stdin'], { input: gone.map((v) => `delete refs/versions/${v.id} ${v.commit}\n`).join('') });
  }

  /** Packs the versions together, and really erases what was removed. */
  async function pack(dir) {
    sinceCleaning.set(dir, 0);
    await gitIn(dir, ['gc', '--quiet', '--prune=now'], { slow: true });
  }

  async function clean(dir, all, { days }) {
    const gone = outdated(all, days, now());
    await deleteVersions(dir, gone);
    if (gone.length || (sinceCleaning.get(dir) ?? 0) >= 25) await pack(dir);
    return gone.length;
  }

  const summaryOf = (before, after) => summarize(before.toString('utf8'), after.toString('utf8'));

  /**
   * Saves a text, unless it is the one of the last version. `kind`: auto (a PDF), save (file saved), manual (asked for), restore (just before
   * going back to an earlier version), copy (a BIRT saved under a new name).
   */
  function save({ report, xml, kind = 'auto', name = '', errors = false, from = '' }) {
    return alone(async () => {
      if (!findGit()) throw problem('NO_GIT', 'Git is not installed');
      if (xml.length > MAX_BYTES) throw problem('TOO_LARGE', 'This BIRT is too large');
      const title = cleanName(name);
      let dir = await locate(report);
      if (dir) await removeOldLocks(dir);
      else {
        dir = await create(report);
        checked.add(dir);
      }
      const all = await read(dir);
      const [previous] = all;
      const blob = blobId(xml);
      let version = previous;
      const renames = Boolean(title && previous?.name && previous.name !== title);
      if (previous?.blob !== blob || renames) {
        const stored = (await gitIn(dir, ['hash-object', '-w', '--stdin', '--no-filters'], { input: xml })).toString().trim();
        if (stored !== blob) throw problem('GIT_FAILED', 'Git kept another text');
        // The clock of the computer may go back: the order of the versions does not
        const at = Math.max(now(), (previous?.at ?? 0) + 1);
        const id = `${new Date(at).toISOString().replace(/[-:.]/g, '')}-${randomBytes(3).toString('hex')}`;
        const before = previous && (await contentOf(dir, previous).catch(() => null));
        version = await commit(dir, id, { at, kind, name: title, blob, bytes: xml.length, base: previous?.blob ?? '', summary: before && summaryOf(before, xml), errors, from });
        sinceCleaning.set(dir, (sinceCleaning.get(dir) ?? 0) + 1);
      } else if (kind === 'manual' && (title || previous.kind !== 'manual')) {
        // Nothing changed since: the last version is the one the user means. It is now kept for good
        version = await commit(dir, previous.id, { ...previous, kind: 'manual', name: title || previous.name }, previous.commit);
      }
      await remember(dir, await realPath(report));
      return { version, isNew: version.id !== previous?.id, dir };
    }).then(({ version, isNew, dir }) => {
      changed({ report });
      // Later and apart: whoever saves does not wait for it
      if (isNew) void alone(async () => clean(dir, await read(dir), await settings())).then((gone) => gone && changed({ report }), () => {});
      return { version, isNew };
    });
  }

  /** The store of a report, for reading. Most often without waiting for a change in progress. */
  async function storeOf(report) {
    const dir = path.join(root, hashOf(await realPath(report)).slice(0, 32));
    if (existsSync(path.join(dir, 'birt.json'))) return dir;
    return existsSync(root) ? alone(() => locate(report)) : null;
  }

  async function find(report, id) {
    const dir = VERSION_ID.test(id) ? await storeOf(report) : null;
    const version = dir && (await read(dir)).find((v) => v.id === id);
    if (!version) throw problem('GONE', 'This version no longer exists');
    return { dir, version };
  }

  /** The versions of a report, the newest first. Their summary is about the version just before, also when others were removed. */
  async function list(report) {
    const dir = await storeOf(report);
    const all = dir ? await read(dir) : [];
    for (const [i, v] of all.entries()) {
      const before = all[i + 1];
      if (!before) continue;
      // A summary kept before the details of the changed settings is made again once, and shown from the memory after that
      const old = v.summary && !v.summary.sizes && v.summary.v !== 2;
      if (v.base === before.blob && !old) continue;
      const key = `${before.blob} ${v.blob}`;
      if (!summaries.has(key)) {
        const texts = v.blob === before.blob ? null : await Promise.all([contentOf(dir, before), contentOf(dir, v)]).catch(() => null);
        if (summaries.size > 500) summaries.clear();
        summaries.set(key, texts && summaryOf(...texts));
      }
      v.summary = summaries.get(key);
    }
    return all.map(({ commit: _commit, base: _base, ...v }, i) => (i === all.length - 1 ? { ...v, summary: null } : v));
  }

  async function content(report, id) {
    const { dir, version } = await find(report, id);
    return { version, xml: await contentOf(dir, version) };
  }

  const change = (report, id, work) => alone(async () => {
    const file = await realPath(report);
    const dir = path.join(root, hashOf(file).slice(0, 32));
    const version = existsSync(path.join(dir, 'birt.json')) && VERSION_ID.test(id) && (await read(dir)).find((v) => v.id === id);
    if (!version) throw problem('GONE', 'This version no longer exists');
    await removeOldLocks(dir);
    return work(dir, version);
  }).then((result) => {
    changed({ report });
    return result;
  });

  const setName = (report, id, name) => change(report, id, (dir, version) => commit(dir, id, { ...version, name: cleanName(name) }, version.commit));
  const remove = (report, id) => change(report, id, async (dir, version) => {
    await deleteVersions(dir, [version]);
    await pack(dir);
  });

  // ---- All the stores ----

  /** Each BIRT that has versions: { id, name, path, exists, count, named, latest, bytes } */
  async function overview() {
    const out = [];
    for (const dir of await stores()) {
      const record = await recordOf(dir);
      if (!record) continue;
      const all = findGit() ? await read(dir).catch(() => []) : [];
      out.push({
        id: path.basename(dir), name: path.basename(record.path), path: record.path, exists: existsSync(record.path),
        count: all.length, named: all.filter((v) => v.name).length, latest: all[0]?.at ?? 0, bytes: await folderBytes(dir),
      });
    }
    return out.sort((a, b) => b.latest - a.latest);
  }

  /** Erases every version of one BIRT, or of all of them. */
  const removeStores = (id) => alone(async () => {
    if (id !== undefined && !STORE_ID.test(id)) throw problem('GONE', 'Unknown BIRT');
    const wanted = (await readdir(root)).filter((name) => (id === undefined ? /^[0-9a-f]{32}(\.|$)/.test(name) : name === id));
    for (const name of wanted) {
      checked.delete(path.join(root, name));
      // Out of the list at once, even when erasing it is stopped in the middle
      const gone = path.join(root, `${name.slice(0, 32)}.${randomBytes(4).toString('hex')}.tmp`);
      await rename(path.join(root, name), gone);
      await rm(gone, { recursive: true, force: true, maxRetries: 3 });
    }
    return wanted.length;
  }).then((count) => {
    changed({});
    return count;
  });

  /** Gives the versions of a file that is gone to this one, which keeps its own. */
  const adopt = (report, from) => alone(async () => {
    const file = await realPath(report);
    const old = path.join(root, STORE_ID.test(from) ? from : '-');
    const record = await recordOf(old);
    if (!record || existsSync(record.path)) throw problem('GONE', 'These versions belong to another file');
    const dir = path.join(root, hashOf(file).slice(0, 32));
    if (!existsSync(path.join(dir, 'birt.json'))) {
      await writePrivate(path.join(old, 'birt.json'), { ...record, ...(await identityOf(file)), path: file });
      await rename(old, dir);
      return;
    }
    await removeOldLocks(old);
    await removeOldLocks(dir);
    const mine = new Set((await read(dir)).map((v) => v.id));
    for (const version of await read(old)) {
      if (mine.has(version.id)) continue;
      await gitIn(dir, ['hash-object', '-w', '--stdin', '--no-filters'], { input: await contentOf(old, version) });
      await commit(dir, version.id, version);
    }
    // Only once every version is in its new place
    checked.delete(old);
    await rm(old, { recursive: true, force: true });
    await pack(dir);
  }).then(() => changed({ report }));

  /** A BIRT was written on the disk: its versions still recognise it. */
  async function fileSaved(report) {
    if (!existsSync(root)) return;
    await alone(async () => {
      const dir = await locate(report);
      if (dir) await remember(dir, await realPath(report));
    });
  }

  /** At a quiet moment after the start: old versions go also for the BIRTs nobody opens, and so does what a stopped program left. */
  async function sweep() {
    if (!existsSync(root) || !findGit()) return;
    await alone(async () => {
      for (const name of await readdir(root)) if (/^[0-9a-f]{32}\..*tmp$/.test(name)) await rm(path.join(root, name), { recursive: true, force: true });
    });
    for (const dir of await stores()) {
      await alone(async () => {
        if (!existsSync(dir)) return;
        await removeOldLocks(dir);
        await clean(dir, await read(dir), await settings());
      }).catch(() => {});
    }
  }

  return { settings, saveSettings, save, list, content, setName, remove, overview, removeStores, adopt, fileSaved, sweep, idle: () => last, folder: root };
}

// ---- The repository of the user ----

/** Runs Git beside this file, with nothing of the settings of the user. Gives a text. `feed(input, ...args)`: the same with something to read, and gives bytes. `env`: more variables */
export function readGit(file, env) {
  const cwd = path.dirname(file);
  const feed = (input, ...args) => runGit(['--no-optional-locks', ...args], { cwd, home: os.tmpdir(), input, env });
  return Object.assign((...args) => feed(undefined, ...args).then((out) => out.toString('utf8')), { feed });
}

// On a Mac, Git can rewrite the accents of the names it is given, and then not find those it stores in another form
export const EXACT = ['-c', 'core.precomposeunicode=false'];

/**
 * The name, from the root, that Git has for this file of the folder of `git`: its accents can be in another form than on the
 * disk. `place`: a commit, or 'index'. Null when it is not there.
 */
export async function nameInGit(git, name, place = 'HEAD') {
  const full = ((await git('rev-parse', '--show-prefix')).replace(/\n$/, '') + name).normalize('NFC');
  const isPlain = /^[\x00-\x7f]*$/.test(full);
  const names = (await (place === 'index'
    ? git(...EXACT, '--no-literal-pathspecs', 'ls-files', '-z', '--cached', '--full-name', '--', `:(top${isPlain ? ',literal' : ''})${isPlain ? full : ''}`)
    : git(...EXACT, 'ls-tree', '-r', '-z', '--name-only', '--full-tree', place, ...(isPlain ? ['--', full] : [])).catch(() => ''))).split('\0');
  return names.find((one) => one === full) ?? names.find((one) => one.normalize('NFC') === full) ?? null;
}

/** The name Git gives to this content of this file at a commit, or null */
export async function blobOf(git, name, place = 'HEAD') {
  const stored = await nameInGit(git, name, place);
  return stored && (/^100[0-7]{3} blob ([0-9a-f]+)\t/.exec(await git(...EXACT, 'ls-tree', '-z', '--full-tree', place, '--', stored))?.[1] ?? null);
}

/** What Git LFS stores in the place of a file, { oid, size }: its SHA-256 and its size. Null for anything else, or more */
export function pointerIn(text) {
  const [, oid, size] = /^version https:\/\/git-lfs\.github\.com\/spec\/v1\noid sha256:([0-9a-f]{64})\nsize (0|[1-9]\d{0,14})\n$/.exec(text) ?? [];
  return oid ? { oid, size: Number(size) } : null;
}

/** A filter such as Git LFS stores a short note in the place of the report */
export const isReport = (text) => /<(?:[\w.-]+:)?(?:report|library)[\s>/]/.test(text);

/** Only this report at its current path on the current branch. Read the log on demand. */
export async function reportCommits(report, id) {
  const file = await realPath(report);
  const name = path.basename(file);
  const git = readGit(file);
  const stored = await nameInGit(git, name);
  const log = await git(...EXACT, '--no-literal-pathspecs', 'log', '-50', '--no-patch', '--no-show-signature', '--no-notes', '--no-decorate', '--no-color',
    '--no-ext-diff', '--no-textconv', '--no-renames', '--diff-filter=AM', '--format=%H%x00%ct%x00%an%x00%s', 'HEAD', '--', stored ? `:(top,literal)${stored}` : `:(literal)${name}`);
  const commits = log.split('\n').filter(Boolean).map((line) => {
    const [hash, date, author, subject] = line.split('\0');
    return { id: hash, at: Number(date) * 1000, author, subject };
  });
  if (!id) return commits;
  // Never pass a revision expression from the page to Git or read another file in the repository.
  const commit = commits.find((c) => c.id === id);
  if (!commit) throw problem('GONE', 'Commit unavailable for this report');
  const blob = await blobOf(git, name, commit.id);
  if (!blob) throw problem('GONE', 'Report unavailable at this commit');
  if (Number(await git('cat-file', '-s', blob)) > MAX_BYTES) throw problem('TOO_LARGE', 'This BIRT is too large');
  const text = await git('cat-file', 'blob', blob);
  if (!isReport(text)) throw problem('NOT_A_REPORT', 'Git does not store the report itself in this commit');
  return text;
}

/**
 * Whether this file is in a Git repository of the user: { branch, state }, or null. `state`: same, changed, or new (not in
 * the last commit). Reads only: no command here can write, and the file is compared by us, without the filters of Git.
 */
export async function userRepository(report) {
  try {
    const file = await realPath(report);
    const git = readGit(file);
    if ((await git('rev-parse', '--is-inside-work-tree')).trim() !== 'true') return null;
    const branch = (await git('symbolic-ref', '--short', '-q', 'HEAD').catch(() => '')).trim();
    const found = await blobOf(git, path.basename(file));
    if (!found) return { branch, state: 'new' };
    const data = await readFile(file);
    // Git may keep the lines without the carriage returns of Windows
    const same = [data, Buffer.from(data.toString('latin1').replace(/\r\n/g, '\n'), 'latin1')].some((d) => blobId(d, found.length === 64 ? 'sha256' : 'sha1') === found);
    return { branch, state: same ? 'same' : 'changed' };
  } catch {
    return null;
  }
}
