// Commits reports, and the files they use, in the repository of the user, with their own setup: name, signature, filters and the checks of the
// team (hooks), as in a terminal. This is the only place that does: every other reading or writing of Git is isolated
// (versions.mjs). Here too, reading runs nothing of the repository, and nothing of it runs before the user's yes.
import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chosenFiles, contentOnDisk, textsOf } from './git-changes.mjs';
import { stopTree, usualFolders } from './programs.mjs';
import { maskText } from './redact.mjs';
import { hashOf, HOME, writePrivate } from './studio-home.mjs';
import { secretsIn } from './template-secrets.mjs';
import { blobOf, EXACT, findGit, isReport, MAX_BYTES, nameInGit, pointerIn, readGit, realPath, userRepository } from './versions.mjs';

const WINDOWS = process.platform === 'win32';
const LIMIT = 60_000;
// A check that is stopped may first put back files it had set aside: it has this long after the interrupt, as with Ctrl+C,
// then this long after the signal to end. Only then is it stopped by force
const GRACE = [10_000, 5000];
const MAX_SAID = 8000;
const TRUSTED = path.join(HOME, 'trusted-repositories.json');

export const problem = (code, message, more) => Object.assign(new Error(message), { code, ...more });
const exists = (file) => Boolean(statSync(file, { throwIfNoEntry: false }));

// ---- Git with the setup of the user ----

// Any other GIT_ variable could move the repository, or change how names are read
const KEPT = /^GIT_(AUTHOR_|COMMITTER_|CONFIG_(?!PARAMETERS)|ASKPASS$|EXEC_PATH$|SSH|TEMPLATE_DIR$)/i;

/** Of the server, without what is of BIRT Studio. The checks of the team inherit it. */
function userEnvironment() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(BIRT_|GPG_TTY$)/i.test(name) && (!/^GIT_/i.test(name) || KEPT.test(name))));
  // An app opened with a double-click does not know where gpg or node are
  const at = Object.keys(env).find((name) => /^path$/i.test(name)) ?? 'PATH';
  const folders = (env[at] ?? '').split(path.delimiter).filter(Boolean);
  env[at] = [...new Set([...folders, ...usualFolders()])].join(path.delimiter);
  // No question in a terminal, no editor, no download of a missing part
  return { ...env, GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true', GIT_NO_LAZY_FETCH: '1' };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Stops the command and everything it started, and waits for the end of all of it: Git ends first, and its checks may still
 * be putting files back. True when the interrupt was enough. Windows has no interrupt to send: always by force there.
 */
async function stopAll(child, grace) {
  if (!child.pid) return true;
  if (WINDOWS) {
    const ended = new Promise((resolve) => child.once('exit', resolve));
    stopTree(child.pid);
    await Promise.race([ended, sleep(5000)]);
    return false;
  }
  const send = (signal) => {
    try {
      process.kill(-child.pid, signal);
      return true;
    } catch (err) {
      return err.code === 'EPERM'; // Some of it is there, but not ours
    }
  };
  const isGone = async (ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (!send(0)) return true;
    return false;
  };
  send('SIGINT');
  if (await isGone(grace[0])) return true;
  send('SIGTERM');
  if (await isGone(grace[1])) return false;
  send('SIGKILL');
  await isGone(1000);
  return false;
}

/**
 * { code, out, said }: never throws because Git refused. At `until`, all is stopped: TOO_SLOW, or FORCED when files may be left as a check had them.
 * `signal`: stopped the same way when the user asks (STOPPED). `mayStop`: asked at `until`. When it says no, Git goes on, and
 * STILL_WORKING is thrown with `ended`, a promise of its end.
 */
export function userGit(args, { cwd, input = '', until = Date.now() + LIMIT, grace = GRACE, env, signal, mayStop }) {
  const git = findGit();
  if (!git) return Promise.reject(problem('NO_GIT', 'Git is not installed'));
  if (signal?.aborted) return Promise.reject(problem('STOPPED', 'Stopped'));
  return new Promise((resolve, reject) => {
    // Its own group: stopped whole, and no terminal to ask in
    const child = spawn(git, args, { cwd, env: { ...userEnvironment(), ...env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, detached: !WINDOWS });
    const out = [];
    const said = [];
    let size = 0;
    const keep = (list) => (chunk) => {
      size += chunk.length;
      if (size < 20_000_000) list.push(chunk);
    };
    child.stdout.on('data', keep(out));
    child.stderr.on('data', keep(said));
    child.stdin.on('error', () => {}); // It stopped before reading everything: its exit says why
    let late = false;
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', asked);
    };
    const stop = (code) => {
      if (late) return;
      late = true;
      done();
      void stopAll(child, grace).then((clean) => reject(problem(clean ? code : 'FORCED', code === 'STOPPED' ? 'Stopped' : 'Git took too long')));
    };
    const asked = () => stop('STOPPED');
    signal?.addEventListener('abort', asked);
    const ended = new Promise((over) => child.once('close', over).once('error', over));
    const timer = setTimeout(async () => {
      if (!mayStop || await mayStop()) return stop('TOO_SLOW');
      if (late) return;
      late = true;
      done();
      reject(problem('STILL_WORKING', 'Git is still working', { ended }));
    }, Math.max(0, until - Date.now()));
    child.on('error', (err) => {
      done();
      reject(problem('GIT_FAILED', err.message));
    });
    const end = (code) => {
      if (late) return;
      done();
      resolve({ code, out: Buffer.concat(out).toString('utf8'), said: Buffer.concat([...said, ...out]).toString('utf8') });
    };
    child.on('close', end);
    // A check can leave a program behind that holds the output open
    child.on('exit', (code) => setTimeout(end, 1000, code).unref());
    child.stdin.end(input);
  });
}

// ---- What the settings say ----

/** The settings as Git reads them for this user, those in included files too. Reading them runs nothing. `options`: those of Git, before its command. */
export async function readSettings(cwd, options = []) {
  const { code, out, said } = await userGit([...options, 'config', '--list', '-z', '--show-scope'], { cwd });
  if (code !== 0) throw problem('GIT_FAILED', maskText(said).slice(0, 400));
  const parts = out.split('\0');
  const all = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const line = parts[i + 1].indexOf('\n');
    all.push({ scope: parts[i], ofRepository: ['local', 'worktree'].includes(parts[i]), name: line < 0 ? parts[i + 1] : parts[i + 1].slice(0, line), value: line < 0 ? 'true' : parts[i + 1].slice(line + 1) });
  }
  return all;
}
export const last = (settings, name) => settings.findLast((s) => s.name === name)?.value;

function hasIdentity(settings) {
  const { env } = process;
  return ['author', 'committer'].every((who) => {
    const given = (what) => env[`GIT_${who.toUpperCase()}_${what.toUpperCase()}`] || last(settings, `${who}.${what}`) || last(settings, `user.${what}`);
    return given('name')?.trim() && (given('email') || env.EMAIL)?.trim();
  });
}

/** An address of the settings: Git itself follows its "~" */
export async function settingPath(settings, name, cwd, options = []) {
  if (!last(settings, name)) return null;
  const { code, out } = await userGit([...options, 'config', '-z', '--type=path', '--get', name], { cwd });
  return code === 0 ? out.replace(/\0$/, '') : last(settings, name);
}

// ---- What the repository would run ----

// Git 2.54 also reads checks in the settings (hook.<name>.command)
export const RUNS = /^(core\.(hookspath|fsmonitor)|gpg\.(.+\.)?program|gpg\.ssh\.defaultkeycommand|filter\..+\.(clean|process)|hook\..+\.command|gc\.recentobjectshook)$/;
const NOT_A_PROGRAM = /^(|true|yes|on|1|false|no|off|0)$/i;
// Known, and never at a commit. An unknown one is told.
const OTHER_MOMENTS = new Set(['applypatch-msg', 'pre-applypatch', 'post-applypatch', 'pre-merge-commit', 'pre-rebase', 'post-checkout', 'post-merge', 'pre-push',
  'pre-receive', 'update', 'proc-receive', 'post-receive', 'post-update', 'push-to-checkout', 'post-rewrite', 'sendemail-validate', 'fsmonitor-watchman',
  'p4-changelist', 'p4-prepare-changelist', 'p4-post-changelist', 'p4-pre-submit']);

// Where Git LFS takes the files from, sends them to, and through what
export const LFS = 'lfs\\.(url|pushurl)|remote\\..+\\.(lfsurl|lfspushurl)|remote\\.(lfsdefault|lfspushdefault)|lfs\\.(.+\\.)?standalonetransferagent|lfs\\.customtransfer\\..+\\.(path|args)|lfs\\.extension\\..+\\.(clean|smudge)';

// What sending and receiving can run besides. A setting that changes an address decides where the commits go
// or what they bring along, and so do a proxy, a server that is not checked, and those of Git LFS
const SHARE_RUNS = new RegExp(`${RUNS.source}|^(core\\.(sshcommand|gitproxy|askpass|alternaterefscommand)|credential\\.(.+\\.)?helper|filter\\..+\\.smudge|merge\\..+\\.driver|remote\\..+\\.(uploadpack|receivepack|vcs|proxy)|url\\..+\\.(insteadof|pushinsteadof)|push\\.pushoption|http\\.(.+\\.)?(proxy|sslverify|sslcainfo|sslcapath|cookiefile|savecookies|curloptresolve|followredirects)|${LFS})$`, 's');
const MOMENTS = {
  commit: { runs: RUNS, others: OTHER_MOMENTS, key: (root) => root },
  share: {
    runs: SHARE_RUNS, key: (root) => `share:${root}`,
    others: new Set([...OTHER_MOMENTS, 'pre-commit', 'prepare-commit-msg', 'commit-msg', 'post-commit', 'pre-auto-gc'].filter((name) => !['pre-push', 'post-merge'].includes(name))),
  },
};

export function isActive(file) {
  if (WINDOWS) return true;
  try {
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Follows the way to `file` as the disk does, one folder and one link at a time. `through`: it goes through one of `folders`,
 * told by their place on the disk, not their spelling.
 */
function follow(file, folders) {
  const idOf = (at) => {
    const found = statSync(at, { throwIfNoEntry: false, bigint: true });
    return found && `${found.dev}-${found.ino}`;
  };
  const ids = new Set(folders.map(idOf));
  const { root } = path.parse(file);
  const left = file.slice(root.length).split(path.sep).filter(Boolean);
  let at = root;
  let through = false;
  for (let steps = 0; left.length; steps++) {
    if (steps > 1000) return { at, through: true };
    const next = path.join(at, left.shift());
    const link = lstatSync(next, { throwIfNoEntry: false })?.isSymbolicLink() ? readlinkSync(next) : null;
    if (link === null) at = next;
    else {
      const start = path.parse(link).root;
      if (start) at = start;
      left.unshift(...link.slice(start.length).split(/[\\/]/).filter(Boolean));
    }
    if (ids.has(idOf(at))) through = true;
  }
  return { at, through };
}

export const contentOf = (file) => {
  try {
    return hashOf(readFileSync(file).toString('latin1'));
  } catch {
    return '';
  }
};

/**
 * { programs, mark }: their names, and a mark that changes when one of their files does. What these call in turn cannot all be followed.
 * `moment`: 'commit', or 'share' to receive and send. `more`: others found elsewhere, { name, value }.
 */
export async function repositoryPrograms(root, settings, cwd, moment = 'commit', more = []) {
  const { runs, others } = MOMENTS[moment];
  // An empty helper only takes away those before it
  const isOff = ({ name, value }) => (name === 'core.fsmonitor' && NOT_A_PROGRAM.test(value)) || (moment === 'share' && (
    (/^(credential\..*helper|http\..*(proxy|cookiefile))$/s.test(name) && !value)
    || (/^http\..*sslverify$/s.test(name) && /^(true|yes|on|[1-9]\d*)$/i.test(value))
    || (/^http\..*(savecookies|followredirects)$/s.test(name) && /^(|false|no|off|0|initial)$/i.test(value))));
  const own = [...settings.filter((s) => s.ofRepository && runs.test(s.name.toLowerCase()) && !isOff(s)), ...more];
  const common = path.resolve(cwd, (await readGit(path.join(cwd, 'x'))('rev-parse', '--git-common-dir')).replace(/\n$/, ''));
  const named = await settingPath(settings, 'core.hookspath', cwd);
  const { at: folder, through } = follow(named === null ? path.join(common, 'hooks') : path.isAbsolute(named) ? named : `${root}${path.sep}${named}`, [root, common]);
  // The checks of the user are theirs only when their own settings name the folder, and nothing on the way to it is of the repository
  const theirs = named !== null && ['global', 'system'].includes(settings.findLast((s) => s.name === 'core.hookspath').scope) && !through;
  const filesIn = (dir) => {
    try {
      return readdirSync(dir).filter((name) => !name.endsWith('.sample') && !others.has(name.replace(/\.exe$/i, '')) && statSync(path.join(dir, name), { throwIfNoEntry: false })?.isFile()).sort().map((name) => path.join(dir, name));
    } catch (err) {
      if (['ENOENT', 'ENOTDIR'].includes(err.code)) return [];
      throw err;
    }
  };
  const files = theirs ? [] : filesIn(folder);
  const hooks = files.filter(isActive).map((file) => path.basename(file));
  // Husky: .husky/_/pre-commit calls .husky/pre-commit
  if (hooks.length && path.basename(folder) === '_') files.push(...filesIn(path.dirname(folder)));
  return {
    programs: [...new Set([...hooks, ...own.map((s) => s.name)])],
    mark: hashOf(JSON.stringify([
      folder, hooks, files.map((file) => [file, contentOf(file)]),
      // A setting names a program: when it is a file of the repository, its content counts
      own.map((s) => [s.name, s.value, (moment === 'share' ? s.value.replace(/^!/, '') : s.value).split(/["'\s]+/).filter(Boolean).map((word) => contentOf(path.resolve(root, word)))]),
    ])),
  };
}

function readTrusted() {
  try {
    const all = JSON.parse(readFileSync(TRUSTED, 'utf8'));
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

const asked = new Map(); // moment and root -> the mark the user was asked about

/** A yes is for one moment: one for commits says nothing about sending and receiving */
export function checkPrograms(root, { programs, mark }, allowed, moment = 'commit') {
  if (!programs.length) return;
  const key = MOMENTS[moment].key(root);
  const trusted = readTrusted();
  if (Object.hasOwn(trusted, key) && trusted[key] === mark) return;
  // They can change between the question and its answer
  if (allowed !== true || (asked.has(key) && asked.get(key) !== mark)) {
    asked.set(key, mark);
    throw problem('ASK_PROGRAMS', moment === 'commit' ? 'This repository runs programs at a commit' : 'This repository runs programs to send or receive', { programs });
  }
  asked.delete(key);
  writePrivate(TRUSTED, `${JSON.stringify({ ...trusted, [key]: mark }, null, 2)}\n`);
}

// ---- The state ----

const UNDER_WAY = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply'];

/** A list of the user, that the isolated reading does not know: named by a setting, or at its usual place */
export const ownList = async (settings, setting, usual, cwd) =>
  await settingPath(settings, setting, cwd) ?? path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'git', usual);

/** Those of these names, given from the folder of `git`, that a rule tells Git to leave out */
export async function ignoredAmong(names, settings, git, cwd) {
  if (!names.length) return [];
  const list = await ownList(settings, 'core.excludesfile', 'ignore', cwd);
  // This command refuses literal names: "./" keeps a name that starts with ":" a name
  const out = await git.feed(names.map((name) => `./${name.normalize('NFC')}\0`).join(''), '--no-literal-pathspecs', '-c', `core.excludesFile=${list}`, 'check-ignore', '-z', '--stdin').catch((err) => {
    if (/: exit 1$/.test(err.message)) return ''; // No rule names one of them
    throw err;
  });
  const found = new Set(out.toString('utf8').split('\0').map((name) => name.slice(2)));
  return names.filter((name) => found.has(name.normalize('NFC')));
}

/** Those of these names, given from the folder of `git`, that Git stores with another content than the one of the disk: Map of name -> 'lfs' when it is by Git LFS only, or 'other'. Only the rules are read: the filter does not run. */
export async function filteredAmong(names, settings, git, cwd) {
  const list = names.length ? await ownList(settings, 'core.attributesfile', 'attributes', cwd) : '';
  const isSet = (value) => !['unspecified', 'unset', undefined].includes(value);
  const found = new Map();
  // A command line has a limit
  for (let from = 0, to; from < names.length; from = to) {
    to = from + 100;
    const some = names.slice(from, to);
    const parts = (await git('-c', `core.attributesFile=${list}`, 'check-attr', '-z', 'filter', 'ident', 'working-tree-encoding', '--', ...some.map((name) => `./${name}`))).split('\0');
    some.forEach((name, i) => {
      const [filter, ident, encoding] = [2, 5, 8].map((at) => parts[i * 9 + at]);
      if (isSet(ident) || isSet(encoding)) found.set(name, 'other');
      else if (last(settings, `filter.${filter}.clean`) || last(settings, `filter.${filter}.process`)) found.set(name, filter === 'lfs' ? 'lfs' : 'other');
    });
  }
  return found;
}

/** Git knows this very file with other capital letters: a disk that ignores them has one file, and Git would keep two */
async function isCaseRenamed(file, root, known, git) {
  const mine = statSync(file, { bigint: true });
  const isThis = (other) => {
    const found = statSync(other, { throwIfNoEntry: false, bigint: true });
    return found?.ino === mine.ino && found.dev === mine.dev;
  };
  if (!known) {
    const way = path.relative(root, file).split(path.sep).join('/');
    const others = (await git('--no-literal-pathspecs', 'ls-files', '--cached', '--full-name', '-z', '--', `:(top,icase,literal)${way}`)).split('\0').filter(Boolean);
    if (others.some((other) => other !== way && isThis(path.join(root, other)))) return true;
  }
  // Renamed for Git, but not in a commit yet
  const name = path.basename(file);
  const names = (await git('ls-tree', '-z', '--name-only', 'HEAD').catch(() => '')).split('\0');
  return names.some((other) => other !== name && other.toLowerCase() === name.toLowerCase() && isThis(path.join(path.dirname(file), other)));
}

/** The text in the last commit, or null */
async function lastText(name, git) {
  const blob = await blobOf(git, name);
  if (!blob || Number(await git('cat-file', '-s', blob)) > MAX_BYTES) return null;
  return git('cat-file', 'blob', blob);
}

function hasGitAbove(folder) {
  for (let dir = folder; ; dir = path.dirname(dir)) {
    if (exists(path.join(dir, '.git'))) return true;
    if (path.dirname(dir) === dir) return false;
  }
}

/** The home folder and a whole disk hold much more than reports */
async function isGoodFolder(folder) {
  if (folder === await realPath(os.homedir()) || folder === path.dirname(folder)) return false;
  try {
    if (!WINDOWS && statSync(folder).dev !== statSync(path.dirname(folder)).dev) return false;
    accessSync(folder, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** What counts for every file of the repository around this folder. `repositoryBlocked`: why no commit is possible, as a code. */
async function lookAround(folder, git, branch) {
  const root = await realPath((await git('rev-parse', '--show-toplevel')).replace(/\n$/, ''));
  const settings = await readSettings(folder);
  const marks = (await git('rev-parse', ...UNDER_WAY.flatMap((mark) => ['--git-path', mark]))).split('\n').filter(Boolean);
  const repositoryBlocked = marks.some((mark) => exists(path.resolve(folder, mark))) ? 'MERGING' : !branch ? 'NO_BRANCH' : !hasIdentity(settings) ? 'NO_IDENTITY' : null;
  return { root, settings, repositoryBlocked, ...(await repositoryPrograms(root, settings, folder)) };
}

/** The same, for the repository of this report, also when the report itself is gone */
export async function repositoryOf(report) {
  if (!findGit()) throw problem('NO_GIT', 'Git is not installed');
  const file = await realPath(report);
  const git = readGit(file);
  if ((await git('rev-parse', '--is-inside-work-tree').catch(() => '')).trim() !== 'true') throw problem('NO_REPOSITORY', 'This report is not in a Git repository');
  const branch = (await git('symbolic-ref', '--short', '-q', 'HEAD').catch(() => '')).trim();
  return { file, ...(await lookAround(path.dirname(file), git, branch)) };
}

const isFolderInGit = async (name, git) => (await git('ls-files', '--cached', '-z', '--', name)) !== '' || /^\d+ tree/.test(await git('ls-tree', '-z', 'HEAD', '--', name).catch(() => ''));

/** Compared as it is on the disk, with a filter a difference says nothing. But Git LFS stores the SHA-256 and the size of the file. `isStored`: in the place of the report */
async function stateBehindFilter(file, name, lastOne, settings, git) {
  const filter = (await filteredAmong([name], settings, git, path.dirname(file))).get(name);
  const note = filter === 'lfs' && lastOne !== null ? pointerIn(lastOne) : null;
  if (!note) return { state: filter || (lastOne !== null && !isReport(lastOne)) ? 'unknown' : 'changed' };
  return { state: statSync(file).size === note.size && (await contentOnDisk(file))?.mark === note.oid ? 'same' : 'changed', isStored: true };
}

async function look(report) {
  if (!findGit()) throw problem('NO_GIT', 'Git is not installed');
  const file = await realPath(report);
  const folder = path.dirname(file);
  const name = path.basename(file);
  const git = readGit(file);
  const found = await userRepository(file);
  if (!found) return { file, folder, found };
  const around = await lookAround(folder, git, found.branch);
  const { root, settings, repositoryBlocked } = around;
  // Its name for Git, whose accents can be in another form
  const stored = await nameInGit(git, name, 'index');
  const known = stored !== null;
  const lastOne = await lastText(name, git);
  const { state, isStored } = found.state === 'changed' ? await stateBehindFilter(file, name, lastOne, settings, git) : found;
  const blocked = repositoryBlocked && repositoryBlocked !== 'NO_IDENTITY' ? repositoryBlocked
    // The commit would take away all that Git has in the folder of this name
    : state === 'new' && !known && await isFolderInGit(name, git) ? 'IS_FOLDER'
    : state === 'new' && await isCaseRenamed(file, root, known, git) ? 'CASE_RENAMED'
    : !known && (await ignoredAmong([name], settings, git, folder)).length ? 'IGNORED'
    : state === 'same' ? 'UNCHANGED'
    : repositoryBlocked;
  return { ...around, file, folder, name, git, found, state, last: isStored ? null : lastOne, known, stored, blocked };
}

/**
 * { repository: null, folder, canStart }, or { repository: { root, branch }, state, blocked, programs, last }.
 * `repositoryBlocked`: the part of `blocked` that also stops a commit of other files.
 * `state`: 'same', 'changed', 'new', or 'unknown' behind a filter such as Git LFS.
 * `programs`: what this repository, not the user's own settings, would run at a commit. `last`: the text in the last commit, null when Git LFS has it.
 */
export async function gitState(report) {
  const { folder, found, state, root, blocked, repositoryBlocked, programs, last: lastOne } = await look(report);
  if (!found) return { repository: null, folder, canStart: !hasGitAbove(folder) && await isGoodFolder(folder) };
  return { repository: { root, branch: found.branch }, state, blocked, repositoryBlocked, programs, last: lastOne };
}

// ---- Writing ----

const lines = new Map(); // folder -> the end of its last work: the commits of a repository wait for each other
export function oneAtATime(key, work) {
  const mine = (lines.get(key) ?? Promise.resolve()).then(work);
  const end = mine.catch(() => {});
  lines.set(key, end);
  void end.then(() => lines.get(key) === end && lines.delete(key));
  return mine;
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** The ways a check can print a value of the XML: as written, as read, and without the coding of BIRT, which protects nothing */
function printed(value) {
  const plain = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (whole, text, hex, number, name) => {
    if (text !== undefined) return text;
    if (name) return NAMED[name.toLowerCase()];
    const code = hex ? parseInt(hex, 16) : Number(number);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
  const coded = /^[A-Za-z0-9+/\s]+={0,2}$/.test(plain) ? [Buffer.from(plain, 'base64').toString('utf8'), Buffer.from(plain, 'base64').toString('latin1')] : [];
  return [value, plain, ...coded].map((one) => one.trim());
}

/** What Git or a check said, without the passwords: the usual ways to write them, those of these files, and `known` ones */
export function heard(said, texts = [], known = []) {
  const values = new Set([...known].flatMap(printed));
  for (const { path: name, text: content } of texts) secretsIn(content, name, (value) => printed(value).forEach((one) => values.add(one)));
  let text = said.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
  for (const value of [...values].filter((v) => v.length > 3).sort((a, b) => b.length - a.length)) text = text.replaceAll(value, '***');
  text = maskText(text).trim();
  return text.length > MAX_SAID ? `... ${text.slice(-MAX_SAID)}` : text;
}

const messageOf = (message) => {
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text) throw problem('EMPTY_MESSAGE', 'The message is empty');
  return text;
};

/**
 * One commit of these files as they are on the disk, and nothing else: { path, known, mark }. `path`: from the root, as Git
 * names it. `known`: in the index. `mark`: the hash that was checked, null for a file that is gone. Undefined: any content.
 */
async function commitNow(root, files, message, { limit = LIMIT, grace = GRACE } = {}) {
  const git = readGit(path.join(root, 'x'));
  const until = Date.now() + limit;
  const run = (args, input) => userGit(args, { cwd: root, input, until, grace });
  const literal = (name) => `:(literal)${name}`; // As names, never as patterns. Not by a variable: the checks of the team would inherit it
  // On a Mac, Git can store a new name with its accents in the usual form (NFC), whatever the disk has
  const names = files.map((f) => f.path);
  const formsOf = (name) => [...new Set([name, name.normalize('NFC')])];
  const all = files.flatMap((f) => formsOf(f.path));
  const added = files.filter((f) => !f.known && f.mark !== null).map((f) => f.path);
  const headNow = () => git('rev-parse', '-q', '--verify', 'HEAD').then((id) => id.trim(), () => '');
  const blobsNow = () => git(...EXACT, 'ls-tree', '-z', 'HEAD', '--', ...all).catch(() => '');
  const inIndex = async () => new Set((await git(...EXACT, 'ls-files', '-z', '--cached', '--', ...added.flatMap(formsOf))).split('\0'));
  const [head, blobs] = [await headNow(), await blobsNow()];
  const stored = new Set(blobs.split('\0').map((line) => line.slice(line.indexOf('\t') + 1)));
  const isNew = files.some((f) => !stored.has(f.path));
  // A check can also print the text of the last commit, in a comparison
  const refused = async ({ said }) => {
    const now = files.filter((f) => f.mark !== null).map(({ path: name }) => textsOf(root, [{ path: name, mark: true }]));
    const before = blobs.split('\0').filter(Boolean).map(async (line) => {
      const [, blob, name] = /^\d+ blob ([0-9a-f]+)\t([\s\S]*)$/.exec(line);
      return Number(await git('cat-file', '-s', blob)) > MAX_BYTES ? [] : [{ path: name, text: await git('cat-file', 'blob', blob) }];
    });
    const texts = (await Promise.allSettled([...now, ...before])).flatMap((r) => r.value ?? []);
    return problem('REFUSED', 'Git refused', { said: heard(said, texts) });
  };
  let before = null; // The names in the index before ours
  let list = null;
  try {
    // A filter can make the files as they were: Git would refuse, and look into the other files to say so
    if (!isNew && !added.length && (await run([...EXACT, '--no-optional-locks', 'diff', '--quiet', '--no-ext-diff', '--no-textconv', '--ignore-submodules=all', 'HEAD', '--', ...files.map((f) => literal(f.path))])).code === 0) {
      throw problem('UNCHANGED', 'Nothing has changed');
    }
    if (added.length) {
      before = await inIndex();
      const add = await run(['add', '--intent-to-add', '--', ...added.map(literal)]);
      if (add.code !== 0) throw await refused(add);
      const now = await inIndex();
      for (const name of added) names[names.indexOf(name)] = formsOf(name).find((one) => now.has(one) && !before.has(one)) ?? name;
    }
    // As late as possible: the wait, the checks and the filters before can take long
    const other = [];
    for (const { path: name, mark } of files) {
      const now = mark === undefined ? null : await contentOnDisk(path.join(root, name), 'sha1', { fresh: true });
      // Undefined: a folder is there now
      if (mark !== undefined && (now === undefined || (now?.mark ?? null) !== mark)) other.push(name);
    }
    if (other.length) throw problem('FILE_CHANGED', 'A file is not the one that was checked', { paths: other });
    let which = ['--', ...names.map(literal)];
    // On a Mac, Git rewrites the accents of a name on its command line, and then does not find the one it has. In a file it does not
    if (names.some((name) => name !== name.normalize('NFC'))) {
      list = mkdtempSync(path.join(os.tmpdir(), 'birt-git-'));
      const file = path.join(list, 'names');
      writeFileSync(file, names.map(literal).join('\0'), { mode: 0o600 });
      which = [`--pathspec-from-file=${file}`, '--pathspec-file-nul'];
    }
    const made = await run(['commit', '--quiet', '--only', '-F', '-', ...which], message);
    if (made.code !== 0) throw await refused(made);
  } catch (err) {
    // The last checks run when the commit is already made
    const isMade = await headNow() !== head && await blobsNow() !== blobs;
    if (!isMade) {
      const ours = before ? [...await inIndex().catch(() => [])].filter((name) => name && !before.has(name)) : [];
      if (ours.length) await git(...EXACT, 'update-index', '--force-remove', '--', ...ours).catch(() => {});
      throw err;
    }
  } finally {
    if (list) rmSync(list, { recursive: true, force: true });
  }
  const [id, subject] = (await git('log', '-1', '--no-show-signature', '--no-patch', '--format=%H%x00%s', 'HEAD')).replace(/\n$/, '').split('\0');
  return { id, subject };
}

/**
 * Commits this report as it is on the disk, and nothing else. `content`: the hash of the bytes that were checked, for
 * passwords for example. Others are refused. `limit` and `grace`: for the tests.
 */
export async function commitReport(report, { message, allowPrograms, content, ...times } = {}) {
  const text = messageOf(message);
  const first = await look(report);
  if (!first.found) throw problem('NO_REPOSITORY', 'This report is not in a Git repository');
  return oneAtATime(first.root, async () => {
    // Again: another commit may just have ended
    const now = await look(report);
    if (!now.found) throw problem('NO_REPOSITORY', 'This report is not in a Git repository');
    if (now.blocked) throw problem(now.blocked, `Not possible now: ${now.blocked}`);
    checkPrograms(now.root, now, allowPrograms);
    return commitNow(now.root, [{ path: now.stored ?? path.relative(now.root, now.file).split(path.sep).join('/'), known: now.known, mark: content }], text, times);
  });
}

/**
 * Commits these files of the list, together: { path, mark, from? } as `listChanges` gives them. All of them or none. `xml`: the
 * open report in the editor, when it is not saved: the list was read with it.
 */
export async function commitFiles(report, { files, message, allowPrograms, xml, ...times } = {}) {
  const text = messageOf(message);
  const { root } = await repositoryOf(report);
  return oneAtATime(root, async () => {
    const now = await repositoryOf(report);
    if (now.repositoryBlocked) throw problem(now.repositoryBlocked, `Not possible now: ${now.repositoryBlocked}`);
    const { chosen } = await chosenFiles(report, files, { xml });
    checkPrograms(root, now, allowPrograms);
    return commitNow(root, chosen, text, times);
  });
}

/** An empty history in the folder of the report. Commits nothing. */
export async function startRepository(report) {
  if (!findGit()) throw problem('NO_GIT', 'Git is not installed');
  const folder = path.dirname(await realPath(report));
  return oneAtATime(folder, async () => {
    if (hasGitAbove(folder) || await userRepository(report)) throw problem('ALREADY_GIT', 'This folder is already in a Git repository');
    if (!existsSync(folder) || !(await isGoodFolder(folder))) throw problem('BAD_FOLDER', 'Not in this folder');
    const made = await userGit(['init', '--quiet'], { cwd: folder });
    if (made.code !== 0) throw problem('REFUSED', 'Git refused', { said: heard(made.said) });
    return { root: folder };
  });
}
