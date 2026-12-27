// Commits one report in the repository of the user, with their own setup: name, signature, filters and the checks of the
// team (hooks), as in a terminal. This is the only place that does: every other reading or writing of Git is isolated
// (versions.mjs). Here too, reading runs nothing of the repository, and nothing of it runs before the user's yes.
import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { stopTree, usualFolders } from './programs.mjs';
import { maskText } from './redact.mjs';
import { hashOf, HOME, writePrivate } from './studio-home.mjs';
import { withoutSecrets } from './template-secrets.mjs';
import { findGit, MAX_BYTES, readGit, realPath, userRepository } from './versions.mjs';

const WINDOWS = process.platform === 'win32';
const LIMIT = 60_000;
const MAX_SAID = 8000;
const TRUSTED = path.join(HOME, 'trusted-repositories.json');

const problem = (code, message, more) => Object.assign(new Error(message), { code, ...more });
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

/** Everything the command started, also a program that ignores the polite signal. Git removes its locks on that one. */
function stopAll(child) {
  if (!child.pid) return;
  if (WINDOWS) return stopTree(child.pid);
  const send = (signal) => {
    try {
      process.kill(-child.pid, signal);
    } catch {
      // Already gone
    }
  };
  send('SIGTERM');
  setTimeout(send, 1000, 'SIGKILL');
}

/** { code, out, said }: never throws because Git refused. TOO_SLOW at `until`. */
function userGit(args, { cwd, input = '', until = Date.now() + LIMIT }) {
  const git = findGit();
  if (!git) return Promise.reject(problem('NO_GIT', 'Git is not installed'));
  return new Promise((resolve, reject) => {
    // Its own group: stopped whole, and no terminal to ask in
    const child = spawn(git, args, { cwd, env: userEnvironment(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, detached: !WINDOWS });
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
    const timer = setTimeout(() => {
      late = true;
      stopAll(child);
      // Git first removes its locks
      setTimeout(() => reject(problem('TOO_SLOW', 'Git took too long')), 1200);
    }, Math.max(0, until - Date.now()));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(problem('GIT_FAILED', err.message));
    });
    const end = (code) => {
      if (late) return;
      clearTimeout(timer);
      resolve({ code, out: Buffer.concat(out).toString('utf8'), said: Buffer.concat([...said, ...out]).toString('utf8') });
    };
    child.on('close', end);
    // A check can leave a program behind that holds the output open
    child.on('exit', (code) => setTimeout(end, 1000, code).unref());
    child.stdin.end(input);
  });
}

// ---- What the settings say ----

/** The settings as Git reads them for this user, those in included files too. Reading them runs nothing. */
async function readSettings(cwd) {
  const { code, out, said } = await userGit(['config', '--list', '-z', '--show-scope'], { cwd });
  if (code !== 0) throw problem('GIT_FAILED', maskText(said).slice(0, 400));
  const parts = out.split('\0');
  const all = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const line = parts[i + 1].indexOf('\n');
    all.push({ ofRepository: ['local', 'worktree'].includes(parts[i]), name: line < 0 ? parts[i + 1] : parts[i + 1].slice(0, line), value: line < 0 ? 'true' : parts[i + 1].slice(line + 1) });
  }
  return all;
}
const last = (settings, name) => settings.findLast((s) => s.name === name)?.value;

function hasIdentity(settings) {
  const { env } = process;
  return ['author', 'committer'].every((who) => {
    const given = (what) => env[`GIT_${who.toUpperCase()}_${what.toUpperCase()}`] || last(settings, `${who}.${what}`) || last(settings, `user.${what}`);
    return given('name')?.trim() && (given('email') || env.EMAIL)?.trim();
  });
}

/** An address of the settings: Git itself follows its "~" */
async function settingPath(settings, name, cwd) {
  if (!last(settings, name)) return null;
  const { code, out } = await userGit(['config', '-z', '--type=path', '--get', name], { cwd });
  return code === 0 ? out.replace(/\0$/, '') : last(settings, name);
}

// ---- What the repository would run ----

// Git 2.54 also reads checks in the settings (hook.<name>.command)
const RUNS = /^(core\.(hookspath|fsmonitor)|gpg\.(.+\.)?program|gpg\.ssh\.defaultkeycommand|filter\..+\.(clean|process)|hook\..+\.command|gc\.recentobjectshook)$/;
const NOT_A_PROGRAM = /^(|true|yes|on|1|false|no|off|0)$/i;
// Known, and never at a commit. An unknown one is told.
const OTHER_MOMENTS = new Set(['applypatch-msg', 'pre-applypatch', 'post-applypatch', 'pre-merge-commit', 'pre-rebase', 'post-checkout', 'post-merge', 'pre-push',
  'pre-receive', 'update', 'proc-receive', 'post-receive', 'post-update', 'push-to-checkout', 'post-rewrite', 'sendemail-validate', 'fsmonitor-watchman',
  'p4-changelist', 'p4-prepare-changelist', 'p4-post-changelist', 'p4-pre-submit']);

function isActive(file) {
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return false;
  if (WINDOWS) return true;
  try {
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

const isIn = (parent, file) => {
  const way = path.relative(parent, file);
  return way !== '..' && !way.startsWith(`..${path.sep}`) && !path.isAbsolute(way);
};

const contentOf = (file) => {
  try {
    return hashOf(readFileSync(file).toString('latin1'));
  } catch {
    return '';
  }
};

/** { programs, mark }: their names, and a mark that changes when one of them does */
async function repositoryPrograms(root, settings, cwd) {
  const own = settings.filter((s) => s.ofRepository && RUNS.test(s.name.toLowerCase()) && !(s.name === 'core.fsmonitor' && NOT_A_PROGRAM.test(s.value)));
  const common = path.resolve(cwd, (await readGit(path.join(cwd, 'x'))('rev-parse', '--git-common-dir')).replace(/\n$/, ''));
  const named = await settingPath(settings, 'core.hooksPath'.toLowerCase(), cwd);
  const folder = await realPath(named === null ? path.join(common, 'hooks') : path.resolve(root, named));
  // The folder of checks of the user is theirs, unless it is in the repository
  const theirs = !own.some((s) => s.name === 'core.hookspath') && !isIn(root, folder) && !isIn(await realPath(common), folder);
  let hooks = [];
  try {
    if (!theirs) hooks = readdirSync(folder).filter((name) => !name.endsWith('.sample') && !OTHER_MOMENTS.has(name.replace(/\.exe$/i, '')) && isActive(path.join(folder, name))).sort();
  } catch (err) {
    if (!['ENOENT', 'ENOTDIR'].includes(err.code)) throw err;
  }
  return {
    programs: [...new Set([...hooks, ...own.map((s) => s.name)])],
    mark: hashOf(JSON.stringify([
      folder, hooks.map((name) => [name, contentOf(path.join(folder, name))]),
      // A setting names a program: when it is a file of the repository, its content counts
      own.map((s) => [s.name, s.value, s.value.split(/["'\s]+/).filter(Boolean).map((word) => contentOf(path.resolve(root, word)))]),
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

const asked = new Map(); // root -> the mark the user was asked about

function checkPrograms(root, { programs, mark }, allowed) {
  if (!programs.length) return;
  const trusted = readTrusted();
  if (Object.hasOwn(trusted, root) && trusted[root] === mark) return;
  // They can change between the question and its answer
  if (allowed !== true || (asked.has(root) && asked.get(root) !== mark)) {
    asked.set(root, mark);
    throw problem('ASK_PROGRAMS', 'This repository runs programs at a commit', { programs });
  }
  asked.delete(root);
  writePrivate(TRUSTED, `${JSON.stringify({ ...trusted, [root]: mark }, null, 2)}\n`);
}

// ---- The state ----

const UNDER_WAY = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply'];

async function isIgnored(file, settings, git) {
  const list = await settingPath(settings, 'core.excludesfile', path.dirname(file)) ?? path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'git', 'ignore');
  // This command refuses literal names: "./" keeps a name that starts with ":" a name
  return git('--no-literal-pathspecs', '-c', `core.excludesFile=${list}`, 'check-ignore', '--', `./${path.basename(file)}`).then(() => true, (err) => {
    if (/: exit 1$/.test(err.message)) return false; // No rule names the file
    throw err;
  });
}

/** The text in the last commit, or null */
async function lastText(name, git) {
  const blob = /^100[0-7]{3} blob ([0-9a-f]+)\t/.exec(await git('ls-tree', '-z', 'HEAD', '--', name).catch(() => ''))?.[1];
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

async function look(report) {
  if (!findGit()) throw problem('NO_GIT', 'Git is not installed');
  const file = await realPath(report);
  const folder = path.dirname(file);
  const name = path.basename(file);
  const git = readGit(file);
  const found = await userRepository(file);
  if (!found) return { file, folder, found };
  const root = await realPath((await git('rev-parse', '--show-toplevel')).replace(/\n$/, ''));
  const settings = await readSettings(folder);
  const marks = (await git('rev-parse', ...UNDER_WAY.flatMap((mark) => ['--git-path', mark]))).split('\n').filter(Boolean);
  const known = (await git('ls-files', '--cached', '-z', '--', name)) !== '';
  const blocked = marks.some((mark) => exists(path.resolve(folder, mark))) ? 'MERGING'
    : !found.branch ? 'NO_BRANCH'
    : !known && await isIgnored(file, settings, git) ? 'IGNORED'
    : found.state === 'same' ? 'UNCHANGED'
    : !hasIdentity(settings) ? 'NO_IDENTITY'
    : null;
  return { file, folder, name, git, found, root, known, blocked, ...(await repositoryPrograms(root, settings, folder)) };
}

/**
 * { repository: null, folder, canStart }, or { repository: { root, branch }, state, blocked, programs, last }.
 * `programs`: what this repository, not the user's own settings, would run at a commit. `last`: the text in the last commit.
 */
export async function gitState(report) {
  const { folder, found, root, name, git, blocked, programs } = await look(report);
  if (!found) return { repository: null, folder, canStart: !hasGitAbove(folder) && await isGoodFolder(folder) };
  return { repository: { root, branch: found.branch }, state: found.state, blocked, programs, last: await lastText(name, git) };
}

// ---- Writing ----

const lines = new Map(); // folder -> the end of its last work: the commits of a repository wait for each other
function oneAtATime(key, work) {
  const mine = (lines.get(key) ?? Promise.resolve()).then(work);
  const end = mine.catch(() => {});
  lines.set(key, end);
  void end.then(() => lines.get(key) === end && lines.delete(key));
  return mine;
}

/** What Git or a check said, without the passwords: the usual ways to write them, and those of this report */
function heard(said, xml = '') {
  const values = new Set();
  withoutSecrets(xml, (value) => values.add(value.trim()));
  let text = said.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
  for (const value of [...values].filter((v) => v.length > 3).sort((a, b) => b.length - a.length)) text = text.replaceAll(value, '***');
  text = maskText(text).trim();
  return text.length > MAX_SAID ? `... ${text.slice(-MAX_SAID)}` : text;
}

/** Commits this report as it is on the disk, and nothing else. `limit`: for the tests. */
export async function commitReport(report, { message, allowPrograms, limit = LIMIT } = {}) {
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text) throw problem('EMPTY_MESSAGE', 'The message is empty');
  const first = await look(report);
  if (!first.found) throw problem('NO_REPOSITORY', 'This report is not in a Git repository');
  return oneAtATime(first.root, async () => {
    // Again: another commit may just have ended
    const now = await look(report);
    if (!now.found) throw problem('NO_REPOSITORY', 'This report is not in a Git repository');
    const { folder, name, root, git, known, blocked } = now;
    if (blocked) throw problem(blocked, `Not possible now: ${blocked}`);
    checkPrograms(root, now, allowPrograms);

    const run = (args, input) => userGit(args, { cwd: folder, input, until });
    const until = Date.now() + limit;
    // As a name, never as a pattern. Not by a variable: the checks of the team would inherit it
    const only = `:(literal)${name}`;
    const headNow = () => git('rev-parse', '-q', '--verify', 'HEAD').then((id) => id.trim(), () => '');
    const blobNow = () => git('ls-tree', '-z', 'HEAD', '--', name).catch(() => '');
    const [head, blob] = [await headNow(), await blobNow()];
    let added = false;
    const refused = async ({ said }) => problem('REFUSED', 'Git refused', { said: heard(said, await readFile(now.file, 'utf8').catch(() => '')) });
    try {
      // A filter can make the file as it was: Git would refuse, and look into the other files to say so
      if (blob && known && (await run(['--no-optional-locks', 'diff', '--quiet', '--no-ext-diff', '--no-textconv', '--ignore-submodules=all', 'HEAD', '--', only])).code === 0) {
        throw problem('UNCHANGED', 'Nothing has changed');
      }
      if (!known) {
        added = true;
        const add = await run(['add', '--intent-to-add', '--', only]);
        if (add.code !== 0) throw await refused(add);
      }
      const made = await run(['commit', '--quiet', '--only', '-F', '-', '--', only], text);
      if (made.code !== 0) throw await refused(made);
    } catch (err) {
      // The last checks run when the commit is already made
      const isMade = await headNow() !== head && await blobNow() !== blob;
      if (!isMade) {
        if (added) await git('update-index', '--force-remove', '--', name).catch(() => {});
        throw err;
      }
    }
    const [id, subject] = (await git('log', '-1', '--no-show-signature', '--no-patch', '--format=%H%x00%s', 'HEAD')).replace(/\n$/, '').split('\0');
    return { id, subject };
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
