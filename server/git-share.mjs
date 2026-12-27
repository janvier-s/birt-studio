// Receives the commits of the team and sends those of the user: the only place that uses the network with Git, and only after
// a click. With their own setup, as in user-git.mjs. Nothing set by the repository runs before their yes, and no file of theirs
// changes before the last command of `receive`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { atRisk, inTurn, isReportName, readBlobs, same, textIn, textOf } from './git-changes.mjs';
import { closedAmong, hasRoom, keepUnfinished, lookBefore, NO_FILE, putBack, unfinishedIn, writeApart } from './git-put-back.mjs';
import { maskText } from './redact.mjs';
import { hashOf } from './studio-home.mjs';
import { checkPrograms, contentOf, heard, isActive, last, LFS, oneAtATime, problem, readSettings, repositoryOf, repositoryPrograms, RUNS, settingPath, userGit } from './user-git.mjs';
import { secretsIn, withoutSecrets } from './template-secrets.mjs';
import { EXACT, isReport, MAX_BYTES, pointerIn, readGit } from './versions.mjs';
import { summarize } from './version-summary.mjs';

const LIMIT = 120_000; // A window to sign in may be open
const PLACING = 600_000; // Git LFS can download while the files are put in place
const SHOWN = 50;
// Never a download from another address, nor work left behind
const QUIET = ['fetch.bundleURI=', 'transfer.bundleURI=false', 'core.commitGraph=false', 'gc.auto=0', 'maintenance.auto=false', 'submodule.recurse=false'].flatMap((setting) => ['-c', setting]);

// What is sent is the real content of a commit and its real parents, never what `git replace` or a graft shows in their place.
// A list of commits kept apart (commit-graph) could be wrong too. A path under a file: no graft, and Git says nothing about it
const REAL = { GIT_NO_REPLACE_OBJECTS: '1', GIT_GRAFT_FILE: path.join(os.devNull, 'none') };
const gitIn = (root, env) => readGit(path.join(root, 'x'), { ...REAL, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.commitGraph', GIT_CONFIG_VALUE_0: 'false', ...env });

let speech = null;
/** Git answers in English, to be understood, and its checks can still read accents */
function spoken() {
  if (speech) return speech;
  let all = '';
  try {
    if (process.platform !== 'win32') all = execFileSync('locale', ['-a'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
  } catch { /* Not known here */ }
  const plain = all.split('\n').find((name) => /^C\.utf-?8$/i.test(name));
  const { LC_ALL, LC_CTYPE, LANG } = process.env;
  const letters = LC_ALL || LC_CTYPE || LANG || (process.platform === 'darwin' ? 'UTF-8' : undefined);
  speech = plain ? { LC_ALL: plain, LANGUAGE: 'C' } : { LC_ALL: undefined, LC_CTYPE: letters, LC_MESSAGES: 'C', LANGUAGE: 'C' };
  return speech;
}

const trimmed = (text) => text.replace(/\n$/, '');
const isYes = (value) => /^(true|yes|on|[1-9]\d*)$/i.test(value ?? '');

// ---- The server ----

const ADDRESS = /^((?:[\w-]+::)*[a-z][\w+.-]*:\/\/)([^/?#]*)([\s\S]*)$/i;

/** { shown, secrets }: an address without the name and the password in it, and these. The name alone can be a key */
export function plainAddress(address) {
  const [, start, place, rest] = ADDRESS.exec(address) ?? [];
  if (!start) return { shown: maskText(address), secrets: [] };
  const all = place + rest;
  // A password with a "/" that is not coded goes on after the name of the server
  const isCut = !place.includes('@') && rest.includes('@') && /:(?!\d*$)/.test(place);
  const end = isCut ? all.lastIndexOf('@') : place.lastIndexOf('@');
  const own = end < 0 ? '' : all.slice(0, end);
  const colon = own.indexOf(':');
  const secrets = colon < 0 ? [own] : [own.slice(colon + 1), own];
  const read = secrets.map((one) => {
    try {
      return decodeURIComponent(one);
    } catch {
      return one;
    }
  });
  return { shown: maskText(start + all.slice(end + 1)), secrets: [...new Set([...secrets, ...read])].filter(Boolean) };
}

/** The local name of what the server has in `to`, as the settings of this server say */
function trackingOf(settings, name, to) {
  const full = `refs/heads/${to}`;
  for (const { value } of settings.filter((s) => s.name === `remote.${name}.fetch`)) {
    const [from, into] = value.replace(/^\+/, '').split(':');
    // Anywhere else, it could be a branch of the user
    if (!into?.startsWith('refs/remotes/')) continue;
    if (from === full) return into;
    const [start, end] = from.split('*');
    if (end !== undefined && full.length >= start.length + end.length && full.startsWith(start) && full.endsWith(end)) return into.replace('*', () => full.slice(start.length, full.length - end.length));
  }
  return `refs/remotes/${name}/${to}`;
}

/**
 * { name, to, isPublished, raw, sendRaw, blocked, sendBlocked }: where this branch is received from, and where it is sent. `sendRaw`:
 * the address to send to, the same one most of the time. Another one is followed only when the settings of the user say so.
 */
async function serverOf(settings, branch, cwd) {
  const names = [...new Set(settings.map((s) => /^remote\.([\s\S]+)\.url$/.exec(s.name)?.[1]).filter(Boolean))];
  const follows = last(settings, `branch.${branch}.remote`);
  const merges = settings.filter((s) => s.name === `branch.${branch}.merge`).map((s) => s.value);
  const isPublished = Boolean(follows && merges.length);
  const name = follows ?? (names.length > 1 ? names.find((one) => one === 'origin') : names[0]);
  if (name === undefined) return { blocked: names.length ? 'MANY_SERVERS' : 'NO_SERVER' };
  const to = isPublished ? merges[0].replace(/^refs\/heads\//, '') : branch;
  const server = { name, to, isPublished, blocked: null };
  // A folder of this repository, an address without a name, several branches at once
  if (!names.includes(name) || name.startsWith('-') || merges.length > 1 || (isPublished && !merges[0].startsWith('refs/heads/'))) return { ...server, blocked: 'OTHER_ADDRESS' };
  const [from, sent] = await Promise.all([[], ['--push']].map(async (which) => {
    const { code, out, said } = await userGit(['remote', 'get-url', ...which, '--all', '--', name], { cwd });
    if (code !== 0) throw problem('GIT_FAILED', heard(said).slice(0, 400));
    return trimmed(out);
  }));
  const raw = from.split('\n')[0];
  const pushes = last(settings, `branch.${branch}.pushremote`) ?? last(settings, 'remote.pushdefault') ?? name;
  const isElsewhere = sent !== raw;
  const isSetHere = settings.some((s) => s.ofRepository && (s.name === `remote.${name}.pushurl` || /^url\.[\s\S]+\.(push)?insteadof$/.test(s.name)));
  // Given as an address, Git could change it once more
  const isExact = async () => trimmed((await userGit(['ls-remote', '--get-url', '--', sent], { cwd })).out) === sent;
  const isLost = sent.includes('\n') || pushes !== name || isYes(last(settings, `remote.${name}.mirror`)) || (isElsewhere && (isSetHere || !(await isExact())));
  return { ...server, raw, sendRaw: isLost ? raw : sent, sendBlocked: isLost ? 'OTHER_ADDRESS' : null };
}

const isFolder = (at) => statSync(at, { throwIfNoEntry: false })?.isDirectory() ?? false;
const isFile = (at) => statSync(at, { throwIfNoEntry: false })?.isFile() ?? false;

/** The path in an address of this computer, or null for one of another computer. As Git reads it: the name of a computer in "file://" is left out */
function localPath(raw, root) {
  if (/^file:\/\//i.test(raw)) {
    const [, drive, rest] = /^file:\/\/(?:\/?([a-z]:.*)|[^/]*(\/.*)?)$/is.exec(raw) ?? [];
    return decodeURIComponent(drive ?? rest ?? '');
  }
  if (/^([a-z][\w+.-]*:\/\/|[\w-]+::)/i.test(raw)) return null;
  // "computer:path", but not "C:/path" on Windows, nor a colon after a "/"
  if (/^[^/]*:/.test(raw) && !(process.platform === 'win32' && /^[a-z]:/i.test(raw))) return null;
  if (/^~(\/|$)/.test(raw)) return path.join(os.homedir(), raw.slice(1));
  return path.resolve(root, raw);
}

/** The folder where Git keeps what is at this path, tried under the same names and in the same order as Git does. Null when there is none. */
function gitFolderAt(place) {
  const isRepository = (dir) => isFile(path.join(dir, 'HEAD')) && (isFolder(path.join(dir, 'objects')) || isFile(path.join(dir, 'commondir')));
  for (const end of ['/.git', '', '.git/.git', '.git']) {
    const at = `${place}${end}`;
    if (isFolder(at) && isRepository(at)) return at;
    if (!isFile(at)) continue;
    const named = /^gitdir: ([\s\S]+?)[\r\n]*$/.exec(readFileSync(at, 'latin1').slice(0, 5000));
    const to = named && path.resolve(path.dirname(at), Buffer.from(named[1], 'latin1').toString('utf8'));
    return to && isRepository(to) ? to : null;
  }
  return null;
}

/**
 * A server that is a folder of this computer runs its own checks here, when it takes the commits. When this folder is not
 * found, nothing can be said of them: the address itself is asked about.
 */
async function folderPrograms(raw, root, name) {
  const unknown = [{ name: `remote.${name}.url`, value: raw }];
  let at;
  try {
    const place = localPath(raw, root);
    if (place === null) return [];
    at = gitFolderAt(place);
  } catch {
    return unknown;
  }
  if (!at) return unknown;
  try {
    const common = isFile(path.join(at, 'commondir')) ? path.resolve(at, readFileSync(path.join(at, 'commondir'), 'utf8').trim()) : at;
    const options = [`--git-dir=${at}`];
    const settings = await readSettings(root, options);
    const named = await settingPath(settings, 'core.hookspath', root, options);
    const hooks = named === null ? path.join(common, 'hooks') : path.resolve(at, named);
    // Those of the user themselves, in a folder of their own, are not a surprise
    const isTheirs = named !== null && path.isAbsolute(named) && !settings.findLast((s) => s.name === 'core.hookspath').ofRepository && !hooks.startsWith(path.dirname(common) + path.sep);
    const names = !isTheirs && isFolder(hooks) ? readdirSync(hooks).filter((one) => !one.endsWith('.sample') && isFile(path.join(hooks, one)) && isActive(path.join(hooks, one))).sort() : [];
    const own = settings.filter((s) => s.ofRepository && (RUNS.test(s.name.toLowerCase()) || /^(core\.alternaterefscommand|filter\..+\.smudge)$/s.test(s.name)) && !(s.name === 'core.fsmonitor' && !/\D{6}/.test(s.value)));
    const folder = path.basename(at) === '.git' ? path.dirname(at) : at;
    return [
      ...names.map((one) => ({ name: `${one} (${folder})`, value: contentOf(path.join(hooks, one)) })),
      // A program of this folder that a setting names: its content counts
      ...own.map((s) => ({ name: `${s.name} (${folder})`, value: JSON.stringify([s.value, ...s.value.split(/["'\s]+/).filter(Boolean).map((word) => contentOf(path.resolve(at, word)))]) })),
    ];
  } catch {
    return unknown;
  }
}

/** Git LFS also follows a file of the repository: the one of here, and those of the commits that are here or arriving */
async function lfsPrograms({ theirs, own: { root, git, settings } }) {
  if (!settings.some((s) => s.name.startsWith('filter.lfs.'))) return [];
  const here = isFile(path.join(root, '.lfsconfig')) ? readFileSync(path.join(root, '.lfsconfig'), 'utf8') : '';
  const texts = [here, ...await Promise.all(['HEAD', theirs].filter(Boolean).map((id) => git('cat-file', 'blob', `${id}:.lfsconfig`).catch(() => '')))];
  const found = [];
  for (const input of new Set(texts.filter(Boolean))) {
    const { out } = await userGit(['config', '--file', '-', '-z', '--list'], { cwd: root, input });
    for (const line of out.split('\0')) {
      const [name, ...value] = line.split('\n');
      if (new RegExp(`^(${LFS})$`, 's').test(name)) found.push({ name: `${name} (.lfsconfig)`, value: value.join('\n') });
    }
  }
  return found;
}

// ---- The state ----

// key -> { at, isGone, heads, sendHeads }: what the server said, since BIRT Studio started. `heads`: Map of its branches -> their
// commits. `sendHeads`: those of the address to send to, when it is another one and was asked
const checked = new Map();

/** One line for each commit of `range`, the newest first: { commits, more } */
async function commitsOf(git, range) {
  const [list, count] = await Promise.all([
    git('log', `-${SHOWN}`, '--no-patch', '--no-show-signature', '--no-notes', '--no-decorate', '--no-color', '--format=%H%x00%ct%x00%an%x00%s', ...range, '--'),
    git('rev-list', '--count', ...range, '--'),
  ]);
  const commits = new Map(list.split('\n').filter(Boolean).map((line) => {
    const [id, date, author, subject] = line.split('\0');
    return [id, { id, subject: maskText(subject), author, at: Number(date) * 1000, reports: [], others: 0 }];
  }));
  if (commits.size) {
    const names = await git.feed(`${[...commits.keys()].join('\n')}\n`, 'diff-tree', '--stdin', '-r', '-z', '--root', '--no-renames', '--name-only');
    let current;
    for (const part of names.toString('utf8').split('\0')) {
      if (commits.has(part)) current = commits.get(part);
      else if (part && isReportName(part)) current.reports.push(part);
      else if (part) current.others++;
    }
  }
  return { commits: [...commits.values()], more: Number(count) - commits.size };
}

/** Those of these commits that are on this computer */
async function onlyHere(git, ids) {
  if (!ids.length) return [];
  const lines = (await git.feed(`${ids.join('\n')}\n`, 'cat-file', '--batch-check=%(objectname) %(objecttype)')).toString('latin1').split('\n');
  return [...new Set(lines.filter((line) => line.endsWith(' commit')).map((line) => line.split(' ')[0]))].sort();
}

/**
 * The commits that need not be sent: those of this branch on the server, or of all its branches when it does not have this one.
 * Only what the server said counts: a local copy (refs/remotes) stays when the server deletes a branch.
 */
const baseOf = (git, heads, to) => onlyHere(git, heads?.has(to) ? [heads.get(to)] : [...heads?.values() ?? []]);

/** All that is known without the network. What only this file needs is in `own`. */
async function readShare(report) {
  const around = await repositoryOf(report);
  const { root, settings, repositoryBlocked } = around;
  const git = gitIn(root);
  const branch = trimmed(await git('symbolic-ref', '-q', 'HEAD').catch(() => '')).replace(/^refs\/heads\//, '');
  const nothing = { server: null, branch, to: branch, place: '', isPublished: false, checkedAt: null, head: null, theirs: null, receive: [], send: [], moreReceive: 0, moreSend: 0, both: [], open: '', blocked: null, sendBlocked: null };
  if (!branch) return { ...nothing, blocked: repositoryBlocked ?? 'NO_BRANCH', own: { root, git, settings, programs: { programs: [] } } };
  const { name, to, isPublished, raw, sendRaw, sendBlocked = null, blocked: noServer } = await serverOf(settings, branch, root);
  const id = async (ref) => trimmed(await git('rev-parse', '-q', '--verify', `${ref}^{commit}`).catch(() => '')) || null;
  const head = await id('HEAD');
  const [{ shown, secrets: some }, { shown: sendAddress, secrets: more }] = [raw, sendRaw].map((one) => plainAddress(one ?? ''));
  const secrets = [...new Set([...some, ...more])];
  const isElsewhere = sendRaw !== raw;
  const own = { root, git, settings, secrets, raw, sendRaw, isElsewhere };
  if (!name) return { ...nothing, head, blocked: repositoryBlocked && repositoryBlocked !== 'NO_IDENTITY' ? repositoryBlocked : noServer, own };
  const key = `${root}\0${JSON.stringify([name, shown, sendAddress, branch, to])}`;
  const { at: checkedAt = null, isGone = false, heads, sendHeads } = checked.get(key) ?? {};
  const tracking = trackingOf(settings, name, to);
  const theirs = isGone ? null : await id(tracking);
  const base = isElsewhere && sendHeads ? await baseOf(git, sendHeads, to) : theirs ? [theirs] : await baseOf(git, heads, to);
  // The same commits can go to another place, or more of them: a yes is also about this one, and about what is not sent
  const place = hashOf(JSON.stringify([name, shown, sendAddress, branch, to, base]));
  const [receive, send] = !head ? [] : await Promise.all([
    theirs ? commitsOf(git, [theirs, `^${head}`]) : null,
    commitsOf(git, [head, ...base.map((one) => `^${one}`)]),
  ]);
  // Only when both moved. A history that cannot tell says why when receiving
  const both = receive?.commits.length && send?.commits.length ? (await incoming(root, { head, theirs }).catch(() => ({ both: [] }))).both : [];
  const blocked = repositoryBlocked && repositoryBlocked !== 'NO_IDENTITY' ? repositoryBlocked
    : noServer ?? (!head ? 'NO_COMMIT' : isGone && isPublished ? 'UPSTREAM_GONE' : repositoryBlocked);
  const open = same(path.relative(root, around.file).split(path.sep).join('/'));
  return {
    server: { name, address: shown, ...(isElsewhere && { sendAddress }) }, branch, to, place, isPublished, checkedAt, head, theirs, open, blocked, sendBlocked, both,
    receive: receive?.commits ?? [], send: send?.commits ?? [], moreReceive: receive?.more ?? 0, moreSend: send?.more ?? 0,
    own: { ...own, name, tracking, key, base },
  };
}

const shown = ({ own, ...share }) => share;

/**
 * Where the current branch stands with the server, without the network. { server: null or { name, address }, branch, to, place,
 * isPublished, checkedAt, head, theirs, receive, send, moreReceive, moreSend, both, open, blocked, sendBlocked }. `server` also has
 * `sendAddress` when it is another one. `to`: the branch of the server. `place`: a mark of the server, the two branches and what
 * is already there. `both`: as in `incoming`. `blocked`: why nothing is possible, as a code. `sendBlocked`: why only sending is not.
 */
export const shareState = async (report) => shown(await readShare(report));

/** Asks before what the repository would run to receive and send */
async function askPrograms(share, allowed) {
  const { root, settings, name, raw, sendRaw } = share.own;
  const more = await lfsPrograms(share);
  for (const address of new Set([raw, sendRaw])) more.push(...(/^[\w-]+::/.test(address) ? [{ name: `remote.${name}.url`, value: address }] : await folderPrograms(address, root, name)));
  const found = await repositoryPrograms(root, settings, root, 'share', more);
  // A setting can have an address in its name
  const programs = found.programs.map((one) => maskText(one.replace(/(\/\/)[^/]*@/g, '$1')));
  checkPrograms(root, { ...found, programs }, allowed, 'share');
}

// ---- The network ----

const placing = new Set(); // Where the files are still being put in place, long after the user was told
const working = new Map(); // root -> what can be stopped: { control, ended }

/**
 * One action at a time for a repository, that `stopNetwork` can stop. `work(task)`: `task.run` runs Git until `limit`, `task.again()`
 * gives a new time after a stop, and `task.keep()` says that from here nothing may stop it.
 */
async function stoppable(root, { limit = LIMIT, grace }, work) {
  if (placing.has(root)) throw problem('STILL_WORKING', 'Git is still working');
  const task = { control: new AbortController(), until: 0 };
  const all = working.get(root) ?? new Set();
  working.set(root, all.add(task));
  task.again = (ms = limit) => Object.assign(task, { control: new AbortController(), until: Date.now() + ms });
  task.keep = () => all.delete(task);
  task.check = () => {
    if (task.control.signal.aborted) throw problem('STOPPED', 'Stopped');
  };
  task.run = async (args, options) => {
    const { signal } = task.control;
    try {
      return await userGit([...QUIET, ...args], { cwd: root, until: task.until, signal, ...(grace && { grace }), ...options, env: { ...spoken(), ...REAL, ...options?.env } });
    } catch (err) {
      // By force or not: nothing here holds a file of the user
      if (err.code === 'FORCED') throw problem(signal.aborted ? 'STOPPED' : 'TOO_SLOW', err.message);
      throw err;
    }
  };
  task.ended = oneAtATime(root, async () => {
    task.check();
    task.until = Date.now() + limit;
    return work(task);
  }).finally(() => {
    all.delete(task);
    if (!all.size && working.get(root) === all) working.delete(root);
  });
  return task.ended;
}

/** Stops what uses the network for this repository, and waits for its end. Files that are being put in place are not stopped. */
export async function stopNetwork(report) {
  const { root } = await repositoryOf(report);
  const tasks = [...(working.get(root) ?? [])];
  for (const { control } of tasks) control.abort();
  await Promise.allSettled(tasks.map(({ ended }) => ended));
}

const REASONS = [
  ['OLD_GIT', /unknown option|usage: git (fetch|push|merge|ls-remote)/],
  ['UNKNOWN_HOST', /Host key verification failed|REMOTE HOST IDENTIFICATION HAS CHANGED/],
  ['SIGN_IN', /could not read (Username|Password)|terminal prompts disabled|Authentication failed|Permission denied \(|Permission denied, please|returned error: 40[13]\b|HTTP 40[13]\b/],
  ['OFFLINE', /Could not resolve|Network is (unreachable|down)|Connection (refused|timed out|reset)|Failed to connect|Couldn't connect|Operation timed out|No route to host|Temporary failure in name resolution|nodename nor servname|unable to look up/i],
  ['NOT_FOUND', /Repository not found|does not appear to be a git repository|repository '[^\n]*' (not found|does not exist)|returned error: 404\b|not a git repository/i],
];
/** Git never spoke to the server: nothing can have arrived there */
const NEVER_REACHED = /Could not resolve|Failed to connect|Couldn't connect|connect to host [^\n]* port|No route to host|Network is (unreachable|down)/i;
/** The line was cut: the server may have the commits, and still be at work on them */
const CUT = /^fatal:|RPC failed|hung up|disconnect|early EOF|Broken pipe|timed out/im;
/** Why the server gave nothing, as a code. The words of the server itself ("remote:") are not those of Git */
const reasonOf = (said) => REASONS.find(([, words]) => words.test(said.replace(/^remote:.*$/gm, '')))?.[0] ?? 'REFUSED';

const refusal = (said, { own: { secrets } }, code = reasonOf(said), known = []) => problem(code, 'Git refused', { said: heard(said, [], [...secrets, ...known]) });

const remember = ({ own: { key } }, news) => checked.set(key, { isGone: false, ...checked.get(key), at: Date.now(), ...news });

/** The branches of the server now, at the address where the commits come from or at the one where they go: Map of name -> commit */
async function askHeads(share, task, address = share.own.name) {
  const { code, out, said } = await task.run(['ls-remote', '--heads', '--', address]);
  if (code !== 0) throw refusal(said, share);
  return new Map(out.split('\n').map((line) => /^([0-9a-f]{40,64})\trefs\/heads\/(.+)$/.exec(line)).filter(Boolean).map(([, id, name]) => [name, id]));
}
const askWhereSent = (share, task) => askHeads(share, task, share.own.isElsewhere ? share.own.sendRaw : share.own.name);

/** Asks the server for this one branch, and nothing else. `heads`: its branches, when they were asked just before */
async function fetchNow(share, task, heads) {
  const { to, own: { name, tracking } } = share;
  // The "+" is for the local copy of what the server has. An empty "--refmap": no other name is written
  const { code, said } = await task.run(['fetch', '--no-tags', '--no-prune', '--no-recurse-submodules', '--no-auto-maintenance', '--no-write-fetch-head', '--refmap=', '--', name, `+refs/heads/${to}:${tracking}`]);
  const isGone = code !== 0 && /couldn't find remote ref refs\/heads\//i.test(said);
  if (code !== 0 && !isGone) throw refusal(said, share);
  remember(share, { isGone, ...(heads && { heads }) });
}

/** What the user saw is still so. If not, their yes was for something else */
function checkSeen(share, seen, names) {
  if (names.some((name) => share[name] !== (seen[name] ?? null))) throw problem('MOVED', 'This is not what was shown any more');
}

const blocks = (code) => problem(code, `Not possible now: ${code}`);

/** Asks the server what is new. No file and no branch of the user changes. `limit` and `grace`: for the tests. */
export async function check(report, { allowPrograms, ...times } = {}) {
  const { root } = await repositoryOf(report);
  return stoppable(root, times, async (task) => {
    const share = await readShare(report);
    // The branch may be back
    if (share.blocked && share.blocked !== 'UPSTREAM_GONE') throw blocks(share.blocked);
    await askPrograms(share, allowPrograms);
    // The address to send to is not asked here: receiving never waits for it. Send asks it
    await fetchNow(share, task, await askHeads(share, task));
    return shareState(report);
  });
}

// ---- Two sides that both moved ----

/** Map of path -> { mode, id } from one commit to another, for each file that differs. A mode of zeros: not there any more */
async function changesBetween(git, from, to) {
  const parts = (await git('diff-tree', '-r', '-z', '--raw', '--no-abbrev', '--no-renames', from, to)).split('\0');
  const found = new Map();
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [oldMode, mode, old, id] = parts[i].slice(1).split(' ');
    found.set(parts[i + 1], { oldMode, old, mode, id });
  }
  return found;
}

const isAncestor = (git, old, id) => git('merge-base', '--is-ancestor', old, id).then(() => true, () => false);

/**
 * What the server has and this branch has not: { paths, both }. `both`: the reports that are not the same on the two sides and
 * that each side changed, { path, mine, theirs, authors }, with 'changed' or 'deleted' for a side. `root`: the folder of the repository.
 */
export async function incoming(root, { head, theirs }) {
  const git = gitIn(root);
  const bases = (await git('merge-base', '--all', head, theirs).catch(() => '')).split('\n').filter(Boolean);
  if (!bases.length) throw problem('NOT_COMPLETE', 'The history has no common point');
  const between = await changesBetween(git, head, theirs);
  // All that a side changed since one of the common points. With several of them, Git first mixes these, so a report changed here
  // since one and there since another is a question too. Else one side is as in all of them, and Git takes the other
  const [mine, other] = await Promise.all([head, theirs].map(async (side) => new Map((await inTurn(bases, async (base) => [...await changesBetween(git, base, side)])).flat())));
  const paths = new Set([...other.keys()].filter((name) => between.has(name))); // Else the same result on both sides
  const how = (mode) => (mode === NO_FILE ? 'deleted' : 'changed');
  const both = new Map([...paths].filter((name) => mine.has(name) && isReportName(name)).map((name) => [name, { path: name, mine: how(mine.get(name).mode), theirs: how(other.get(name).mode) }]));
  const named = await inTurn([...both.values()], async (one) => {
    const authors = await git(...EXACT, 'log', '--no-show-signature', '--format=%an', theirs, `^${head}`, '--', one.path);
    return { ...one, authors: [...new Set(authors.split('\n').filter(Boolean))] };
  });
  const byName = (a, b) => (a < b ? -1 : 1);
  return { paths: [...paths].sort(byName), both: named.sort((a, b) => byName(a.path, b.path)) };
}

const MERGED = { en: 'Merge the work of the team', fr: 'Fusion du travail de l’équipe' };

/**
 * The commit to move to: that of the team when nothing was committed here, else a new one with both. `choices`: 'mine' or
 * 'theirs' for each report of `both`, never mixed, also where Git could. Changes no file, no branch and nothing that is staged.
 * `from`: the name of the server and its branch. `run`: Git with the setup of the user, for their name, signature and merge programs.
 */
export async function buildMerge(root, { head, theirs, choices = {}, lang = 'en', from = '', run = (args, options) => userGit(args, { cwd: root, ...options, env: { ...REAL, ...options?.env } }), secrets = [] }) {
  const git = gitIn(root);
  if (await isAncestor(git, head, theirs)) return theirs;
  const [major, minor] = (/(\d+)\.(\d+)/.exec(await git('version')) ?? [0, 0, 0]).slice(1).map(Number);
  if (major < 2 || (major === 2 && minor < 38)) throw problem('OLD_GIT', 'This Git is too old to merge');
  if (trimmed(await git('rev-parse', '--is-shallow-repository')) === 'true') throw problem('NOT_COMPLETE', 'The history is not complete');
  const { both } = await incoming(root, { head, theirs });
  const chosen = new Map(both.map((one) => [one.path, Object.hasOwn(choices, one.path) ? choices[one.path] : null]));
  if (![...chosen.values()].every((side) => ['mine', 'theirs'].includes(side))) throw problem('ASK_SIDES', 'A report was changed on both sides', { both });

  const share = { own: { secrets } };
  // Without renames: Git would put a change made there into the report renamed here
  const merged = await run(['-c', 'merge.renames=false', '-c', 'merge.directoryRenames=false', 'merge-tree', '--write-tree', '-z', '--name-only', '--no-messages', head, theirs]);
  const [mixed, ...conflicts] = merged.out.split('\0').filter(Boolean);
  if (merged.code > 1 || !/^[0-9a-f]{40,64}$/.test(mixed ?? '')) throw refusal(merged.said, share, 'REFUSED');
  const left = [...new Set(conflicts)].filter((name) => !chosen.has(name));
  if (left.length) throw problem('OTHER_CONFLICTS', 'Git cannot merge these files', { paths: left });

  // Each chosen report as it is on its side, in an index apart
  const folder = mkdtempSync(path.join(os.tmpdir(), 'birt-git-'));
  let tree;
  try {
    const apart = gitIn(root, { GIT_INDEX_FILE: path.join(folder, 'index') });
    const plain = [...EXACT, '-c', 'core.splitIndex=false', '-c', 'core.sparseCheckout=false', '-c', 'index.sparse=false'];
    await apart(...plain, 'read-tree', mixed);
    const sides = { mine: await changesBetween(git, theirs, head), theirs: await changesBetween(git, head, theirs) };
    const lines = [...chosen].map(([name, side]) => {
      const { mode, id } = sides[side].get(name);
      return `${mode === NO_FILE ? '0' : mode} ${id}\t${name}\0`;
    });
    if (lines.length) await apart.feed(lines.join(''), ...plain, 'update-index', '-z', '--index-info');
    tree = trimmed(await apart(...plain, 'write-tree'));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  // Whatever Git did: a report is the one of a side, to the byte
  const others = await changesBetween(git, theirs, tree);
  const wrong = [...(await changesBetween(git, head, tree)).keys()].filter((name) => isReportName(name) && others.has(name));
  if (wrong.length) throw problem('OTHER_CONFLICTS', 'Git mixed these reports', { paths: wrong });

  const settings = await readSettings(root);
  const message = `${MERGED[lang === 'fr' ? 'fr' : 'en']}${from && ` (${from})`}\n`;
  const made = await run(['commit-tree', ...(isYes(last(settings, 'commit.gpgsign')) ? ['-S'] : []), '-p', head, '-p', theirs, '-F', '-', tree], { input: message });
  if (made.code !== 0) throw refusal(made.said, share, 'REFUSED');
  return trimmed(made.out);
}

// ---- What the files hold ----

const PIECE = 8_000_000;
/**
 * Gives the text of each of these files of Git, { path, id }, to `each(name, text)`. Never more in memory than one group of small
 * files, or one large file. Returns the names of those that could not be read, too large or not on this computer. Pictures have no text.
 */
async function eachText(git, files, each, between = () => {}) {
  const names = Map.groupBy(files, ({ id }) => id);
  if (!names.size) return [];
  const sizes = (await git.feed(`${[...names.keys()].join('\n')}\n`, 'cat-file', '--batch-check=%(objectname) %(objectsize)')).toString('latin1').split('\n').filter(Boolean).map((line) => line.split(' '));
  const unread = [];
  let [group, bytes] = [[], 0];
  const readGroup = async () => {
    between();
    for (const [id, data] of await readBlobs(git, group)) {
      for (const { path: name } of names.get(id)) {
        const text = textIn(data, name);
        if (text !== null) await each(name, text);
      }
    }
    [group, bytes] = [[], 0];
  };
  for (const [id, size] of sizes) {
    if (!(Number(size) <= MAX_BYTES)) {
      unread.push(...names.get(id).map((f) => f.path));
      continue;
    }
    if (group.length && bytes + Number(size) > PIECE) await readGroup();
    group.push(id);
    bytes += Number(size);
  }
  if (group.length) await readGroup();
  return unread;
}

/** The passwords in these files, to hide them in what a program says */
async function valuesIn(git, files) {
  const values = new Set();
  await eachText(git, files, (name, text) => secretsIn(text, name, (value) => values.add(value))).catch(() => {});
  return values;
}

// ---- Receive ----

const LINK_TO_REPOSITORY = '160000';
const headOf = async (git) => trimmed(await git('rev-parse', '-q', '--verify', 'HEAD').catch(() => ''));

const gitDirOf = async (git) => trimmed(await git('rev-parse', '--absolute-git-dir'));

/** Those that this computer does not have: without them Git would stop in the middle */
async function areAllHere(git, ids) {
  if (!ids.length) return true;
  return !/ missing$/m.test((await git.feed(`${ids.join('\n')}\n`, 'cat-file', '--batch-check')).toString('latin1'));
}

/**
 * With a filter such as Git LFS, writing a file can fail, and Git then leaves half of them in place. So all of them are first
 * written in a folder apart: what must be downloaded is, and a failure changes nothing.
 */
async function rehearse({ own: { root, git, settings, secrets } }, target, names, task) {
  if (!names.length || !settings.some((s) => /^filter\..+\.(smudge|process)$/s.test(s.name) && s.value)) return;
  const folder = mkdtempSync(path.join(os.tmpdir(), 'birt-git-'));
  try {
    const failed = await writeApart({ gitDir: await gitDirOf(git), commit: target, names, folder, run: task.run });
    if (failed) throw refusal(failed.said, { own: { secrets } }, 'REFUSED');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const sizesOf = async (git, ids) => (ids.length ? (await git.feed(`${ids.join('\n')}\n`, 'cat-file', '--batch-check=%(objectsize)')).toString('latin1').split('\n').reduce((all, size) => all + (Number(size) || 0), 0) : 0);

/** What would stop Git in the middle, and can be seen before */
async function checkRoom({ own: { root, git } }, files) {
  const closed = closedAmong(root, files.map(([name]) => name));
  if (closed.length) throw problem('CANNOT_WRITE', 'These places cannot be written', { paths: closed.map((name) => (name === '.' ? path.basename(root) : name)) });
  const [old, fresh] = await Promise.all([['oldMode', 'old'], ['mode', 'id']].map(([mode, id]) => sizesOf(git, files.filter(([, c]) => c[mode] !== NO_FILE).map(([, c]) => c[id]))));
  if (!hasRoom(root, fresh - old)) throw problem('DISK_FULL', 'No space left');
}

/** Git, without a stop: what puts files back is short, and must reach its end */
const calmly = (root) => (args, options) => userGit([...QUIET, ...args], { cwd: root, until: Date.now() + PLACING, ...options, env: { ...spoken(), ...REAL, ...options?.env } });

/** Those that a Receive left here and that are still as it left them go back to the last commit first. Those of the user are not touched. */
async function finishLast({ own: { root, git } }, head) {
  const last = unfinishedIn(root);
  if (!last) return;
  if (last.head !== head || !(await onlyHere(git, [last.target])).length) return keepUnfinished(root, null);
  const changes = await changesBetween(git, head, last.target);
  const staged = new Set((await git('diff-index', '--cached', '-r', '-z', '--name-only', '--no-renames', head, '--')).split('\0'));
  const files = new Map(last.names.filter((name) => changes.has(name) && !staged.has(name)).map((name) => [name, changes.get(name)]));
  const { left } = await putBack({ root, gitDir: await gitDirOf(git), head, target: last.target, files, before: null, run: calmly(root) });
  if (left.length) throw problem('LEFT_CHANGED', 'Files of the last Receive cannot be put back', { paths: left });
  return keepUnfinished(root, null);
}

/**
 * The last command of `receive`, and the only one that changes the files. Nothing stops it before its end. When Git cannot reach
 * it, what it had changed is put back.
 */
async function putInPlace({ branch, own: { root, git, secrets } }, { head, target, files, names, removed }, { limit, grace, onLate }) {
  const isThere = async () => (await headOf(git)) === target;
  // A name with "=" cannot be given with -c
  const noOptions = branch.includes('=') ? [`--config-env=branch.${branch}.mergeOptions=NO_OPTIONS`] : ['-c', `branch.${branch}.mergeOptions=`];
  const before = lookBefore(root, names);
  let [said, code] = ['', null];
  try {
    ({ said, code } = await userGit([...QUIET, ...noOptions, '-c', 'pull.twohead=recursive', 'merge', '--ff-only', '--no-squash', '--no-overwrite-ignore', '--no-autostash', '--no-verify-signatures', '--no-stat', target], {
      // Once the branch has moved, only the programs that run after it are left: these can be stopped
      cwd: root, env: { ...spoken(), ...REAL, NO_OPTIONS: '' }, until: Date.now() + limit, mayStop: () => isThere().catch(() => false), ...(grace && { grace }),
    }));
  } catch (err) {
    if (err.code === 'STILL_WORKING') {
      onLate(err);
      await err.ended;
    } else if (!['TOO_SLOW', 'FORCED'].includes(err.code)) throw err;
  }
  const now = await headOf(git);
  // A program that runs after the merge can make a commit
  if (now === target || (now !== head && await isAncestor(git, target, now))) return;
  if (now !== head) throw problem(code === 0 ? 'NOT_AS_MEANT' : 'MOVED', 'The branch is not where it was meant to be');
  // Git looked first, and touched nothing
  if (/would be (overwritten|removed)/.test(said)) {
    const taken = await atRisk(root, names, removed);
    if (taken.length) throw problem('WOULD_REPLACE', 'Files of here would be replaced', { paths: taken });
  }
  const { left, others } = await putBack({ root, gitDir: await gitDirOf(git), head, target, files: new Map(files), before, run: calmly(root) });
  if (left.length) keepUnfinished(root, { head, target, names: left });
  const all = [...new Set([...left, ...others])].sort();
  if (all.length) throw problem('LEFT_CHANGED', 'Files are not as in the last commit', { paths: all, said: heard(said, [], secrets) });
  throw refusal(said, { own: { secrets } }, 'REFUSED');
}

/**
 * Brings in what the last Check showed, all of it or nothing, without asking the server: { id, paths, isOpenChanged }. `head`,
 * `theirs` and `place`: as the user saw them. `choices`: 'mine' or 'theirs' for each report changed on both sides.
 * `beforeMove({ isOpenChanged })`: just before the files change; if it throws, nothing does. `whenOver`: the end of a work so
 * long that the user was told STILL_WORKING before it. `placing`, `limit` and `grace`: for the tests.
 */
export async function receive(report, { head, theirs, place, choices, lang, allowPrograms, beforeMove = async () => {}, whenOver = () => {}, placing: longest = PLACING, ...times } = {}) {
  const { root } = await repositoryOf(report);
  let tellLate;
  const late = new Promise((_, reject) => { tellLate = reject; });
  const work = stoppable(root, times, async (task) => {
    const share = await readShare(report);
    const { branch, to, open, own: { git, name, secrets } } = share;
    if (share.blocked) throw blocks(share.blocked);
    checkSeen(share, { head, theirs, place }, ['head', 'theirs', 'place']);
    if (!share.receive.length) throw problem('NOTHING_TO_RECEIVE', 'Nothing to receive');
    await askPrograms(share, allowPrograms);
    try {
      const target = await buildMerge(root, { head, theirs, choices: choices && typeof choices === 'object' ? choices : {}, lang, from: `${name}/${to}`, run: task.run, secrets });
      const changes = await changesBetween(git, head, target);
      // Another repository inside this one: only its number changes, never its files
      const files = [...changes].filter(([, c]) => ![c.mode, c.oldMode].includes(LINK_TO_REPOSITORY));
      const names = files.map(([one]) => one);
      const arriving = files.filter(([, c]) => c.mode !== NO_FILE);
      const removed = new Set(files.filter(([, c]) => c.mode === NO_FILE).map(([one]) => one));
      if (!(await areAllHere(git, arriving.map(([, c]) => c.id)))) throw problem('NOT_COMPLETE', 'Some contents are not on this computer');
      await finishLast(share, head);
      const taken = await atRisk(root, names, removed);
      if (taken.length) throw problem('WOULD_REPLACE', 'Files of here would be replaced', { paths: taken });
      const openName = names.find((one) => same(one) === open);
      if (removed.has(openName)) throw problem('OPEN_DELETED', 'The open report would go away', { paths: [openName] });
      await checkRoom(share, files);
      await rehearse(share, target, arriving.map(([one]) => one), task);
      task.check();
      const isOpenChanged = openName !== undefined;
      await beforeMove({ isOpenChanged });
      const now = trimmed(await git('symbolic-ref', '-q', 'HEAD').catch(() => ''));
      if (now !== `refs/heads/${branch}` || (await headOf(git)) !== head) throw problem('MOVED', 'A commit was made in the meantime');
      task.check();
      task.keep();
      const onLate = (err) => {
        placing.add(root);
        tellLate(err);
      };
      await putInPlace(share, { head, target, files, names, removed }, { limit: longest, grace: times.grace, onLate });
      return { id: target, paths: [...changes.keys()], isOpenChanged };
    } catch (err) {
      // A program can print the files it was given
      if (err.said) err.said = heard(err.said, [], await valuesIn(git, [...(await changesBetween(git, head, theirs))].flatMap(([one, c]) => [c.old, c.id].filter((id) => /[^0]/.test(id)).map((id) => ({ path: one, id })))));
      throw err;
    } finally {
      if (placing.delete(root)) whenOver();
    }
  });
  return Promise.race([work, late]);
}

/** A report changed on both sides, as it is on each, without its passwords: { mine, theirs, summary, hidden }. '' where it was deleted. */
export async function compareSides(report, name) {
  const { head, theirs, both, own: { git } } = await readShare(report);
  if (!both.some((one) => one.path === name)) throw problem('NOT_IN_LIST', 'This report was not changed on both sides', { paths: [String(name)] });
  const { old, oldMode, id, mode } = (await changesBetween(git, head, theirs)).get(name);
  const texts = await inTurn([[old, oldMode], [id, mode]], async ([blob, how]) => {
    if (how === NO_FILE) return '';
    let text = null;
    const unread = await eachText(git, [{ path: name, id: blob }], (_, one) => { text = one; });
    if (unread.length) throw problem('TOO_LARGE', 'This BIRT is too large');
    if (!isReport(text ?? '')) throw problem('NOT_A_REPORT', 'Git does not store the report itself');
    return text;
  });
  const [mine, other] = texts.map((text) => {
    const values = [];
    return { xml: withoutSecrets(text, (value) => values.push(value)).xml, values: JSON.stringify(values) };
  });
  const isWhole = texts.every(Boolean);
  return { mine: mine.xml, theirs: other.xml, summary: isWhole ? summarize(...texts) : null, hidden: isWhole && mine.values !== other.values };
}

// ---- Send ----

/** Each file that these commits brought, { path, id }, also one that a later commit changed or took away. In a merge, only what is of none of its sides. */
async function filesOf(git, commits) {
  const out = await git.feed(`${commits.join('\n')}\n`, 'diff-tree', '--stdin', '-r', '-c', '--root', '-z', '--no-renames', '--raw', '--no-abbrev');
  const parts = out.toString('utf8').split('\0');
  const [files, touched] = [new Map(), new Set()];
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i].startsWith(':')) continue; // The name of a commit
    // One ":" for each parent, then the modes and the contents: those of the parents, and the new one
    const parents = /^:+/.exec(parts[i])[0].length;
    const fields = parts[i].slice(parents).split(' ');
    const [mode, id, name] = [fields[parents], fields[2 * parents + 1], parts[++i]];
    touched.add(name);
    if (![NO_FILE, LINK_TO_REPOSITORY].includes(mode)) files.set(`${id} ${name}`, { path: name, id });
  }
  return { files: [...files.values()], touched };
}

/**
 * The passwords that would leave: { secrets, values }. `secrets`: { path, names, unread } for each file with one that the
 * server does not have in the same files (`heads`: its branches now, `to`: the one that is sent), or that could not be searched. Names only. `values`: all of them, only to hide them.
 */
async function secretsToSend({ head, own: { root, git } }, heads, to, task) {
  const known = await onlyHere(git, [...heads.values()]);
  const theirs = heads.get(to);
  const commits = await commitsAfter(git, head, known);
  if (!commits.length) return { secrets: [], values: new Set() };
  const { files, touched } = await filesOf(git, commits);
  const there = (theirs ? await git('ls-tree', '-r', '-z', '--full-tree', theirs) : '').split('\0').flatMap((line) => {
    const [, id, at] = /^\d+ blob ([0-9a-f]+)\t([\s\S]*)$/.exec(line) ?? [];
    return touched.has(at) ? [{ path: at, id }] : [];
  });
  const has = await valuesIn(git, there);
  const isKnown = new Set([...has].map((value) => value.trim()));
  const values = new Set(has);
  const found = new Map();
  const about = (at) => {
    if (!found.has(at)) found.set(at, { path: at, names: new Set() });
    return found.get(at);
  };
  const search = (at, text) => secretsIn(text, at, (value, owner) => {
    values.add(value);
    if (!isKnown.has(value.trim())) about(at).names.add(owner);
  });
  const store = path.resolve(root, trimmed(await git('rev-parse', '--git-common-dir')), 'lfs', 'objects');
  const unread = await eachText(git, files, async (at, text) => {
    const note = pointerIn(text);
    if (!note) return search(at, text);
    // Git LFS sends the file itself, from its own folder
    try {
      return search(at, (await textOf(path.join(store, note.oid.slice(0, 2), note.oid.slice(2, 4), note.oid), at)) ?? '');
    } catch {
      return Object.assign(about(at), { unread: true });
    }
  }, task.check);
  for (const at of unread) Object.assign(about(at), { unread: true });
  const secrets = [...found.values()].filter((f) => f.names.size || f.unread).map((f) => ({ ...f, names: [...f.names] }));
  return { secrets: secrets.sort((a, b) => (a.path < b.path ? -1 : 1)), values };
}

/** The commits of `head` that are not in the known ones */
const commitsAfter = async (git, head, known) => (await git.feed(`${[head, ...known.map((id) => `^${id}`)].join('\n')}\n`, 'rev-list', '--stdin')).toString('latin1').split('\n').filter(Boolean);

/** After an end that says nothing sure, only the server knows: true when it has this commit. Throws when it cannot be asked. */
async function hasArrived(share, head, task) {
  const { to, own: { git, isElsewhere, sendRaw } } = share;
  const there = (await askWhereSent(share, task)).get(to);
  if (!there) return false;
  if (!isElsewhere) await fetchNow(share, task);
  // The team may have gone on from it
  else if (there !== head) await task.run(['fetch', '--no-tags', '--no-recurse-submodules', '--no-auto-maintenance', '--no-write-fetch-head', '--refmap=', '--', sendRaw, `refs/heads/${to}`]);
  return isAncestor(git, head, there);
}

/**
 * What the server has just now, as `askHeads` says it, when what would go is no more than what the user saw. Else nothing is sent:
 * the state then shows the new list.
 */
async function checkServer(share, head, report, task) {
  const { to, isPublished, own: { git, base, isElsewhere } } = share;
  const heads = await askWhereSent(share, task);
  const there = heads.get(to);
  const isGone = isPublished && !there && !isElsewhere;
  const isBehind = !there || await isAncestor(git, there, head);
  if (isBehind && !isGone) {
    const [now, shown] = await Promise.all([await baseOf(git, heads, to), base].map((known) => commitsAfter(git, head, known)));
    const wasShown = new Set(shown);
    if (now.every((id) => wasShown.has(id))) return heads;
  }
  // The next state is made of this
  if (isElsewhere) remember(share, { sendHeads: heads });
  else if (there) await fetchNow(share, task, heads);
  else remember(share, { isGone: true, heads });
  if (isBehind) throw problem('MOVED', 'More would be sent than what was shown');
  if (isElsewhere) await fetchNow(share, task);
  if ((await shareState(report)).receive.length) throw problem('RECEIVE_FIRST', 'The team has sent something');
  throw blocks(isElsewhere ? 'OTHER_ADDRESS' : 'MOVED');
}

/**
 * Sends the commits that the user saw, up to `head` and no further, to the one branch of the server. Never forced. Gives the new
 * state. `publish`: their yes for a branch that the server does not have. `allowSecrets`: their yes for the passwords.
 */
export async function send(report, { head, theirs, place, publish, allowSecrets, allowPrograms, ...times } = {}) {
  const { root } = await repositoryOf(report);
  return stoppable(root, times, async (task) => {
    const share = await readShare(report);
    if (share.blocked ?? share.sendBlocked) throw blocks(share.blocked ?? share.sendBlocked);
    checkSeen(share, { head, theirs, place }, ['head', 'theirs', 'place']);
    const { server, branch, to, isPublished, own: { git, name, tracking, isElsewhere } } = share;
    if (share.receive.length) throw problem('RECEIVE_FIRST', 'The team has sent something');
    if (isPublished && share.own.base.length && !share.send.length) throw problem('NOTHING_TO_SEND', 'Nothing to send');
    const askPublish = () => {
      if (publish !== true) throw problem('ASK_PUBLISH', 'The server does not have this branch', { address: server.sendAddress ?? server.address, branch: to });
    };
    if (!isPublished) askPublish();
    await askPrograms(share, allowPrograms);
    const heads = await checkServer(share, head, report, task);
    if (!heads.has(to)) askPublish();
    const { secrets, values } = await secretsToSend(share, heads, to, task);
    if (secrets.length && allowSecrets !== true) throw problem('ASK_SECRETS', 'A file holds a password', { secrets });
    // The search can be long: the place is looked at again
    checkSeen(await readShare(report), { place }, ['place']);

    task.until = Date.now() + (times.limit ?? LIMIT);
    let failed = null;
    let said = '';
    try {
      const pushed = await task.run(['push', '--no-follow-tags', '--recurse-submodules=no', '--porcelain', '--', name, `${head}:refs/heads/${to}`]);
      ({ said } = pushed);
      if (pushed.code !== 0) failed = refusal(said, share, undefined, values);
    } catch (err) {
      if (!['STOPPED', 'TOO_SLOW'].includes(err.code)) throw err;
      failed = err;
    }
    if (failed) {
      const [line, bySelf, why] = /^!\t.*\t\[(remote )?rejected\] ?(.*)$/m.exec(said) ?? [];
      const hasMoved = line && (!bySelf || /cannot lock ref|incorrect old value|failed to update ref/i.test(why));
      if (hasMoved) {
        // The next Receive needs it. When nothing is new there, the server refused for another reason
        const isNew = await fetchNow(share, task).then(() => shareState(report)).then(({ receive: arriving }) => arriving.length > 0, () => !bySelf);
        if (isNew) throw problem('RECEIVE_FIRST', 'The team has sent something');
      }
      if (line) throw refusal(said, share, 'REFUSED', values);
      if (['SIGN_IN', 'UNKNOWN_HOST', 'NOT_FOUND', 'OLD_GIT'].includes(failed.code) || NEVER_REACHED.test(said)) throw failed;
      task.again();
      const isThere = await hasArrived(share, head, task).catch(() => {
        throw problem('SEND_UNKNOWN', 'The server cannot be asked', { said: failed.said });
      });
      // A server that has the commits can still be at work on them after the line is closed
      if (!isThere) throw failed.code === 'REFUSED' && !CUT.test(said) ? failed : problem('MAY_ARRIVE', 'Not there yet', { said: failed.said });
    }
    remember(share, { isGone: false, [isElsewhere ? 'sendHeads' : 'heads']: new Map(heads).set(to, head) });
    // Not followed by the settings of this server: read from it
    const known = trimmed(await git('rev-parse', '-q', '--verify', tracking).catch(() => ''));
    if (!known || !(await isAncestor(git, head, known))) await fetchNow(share, task).catch(() => {});
    // The one setting that is written, after the yes that said so
    if (!isPublished && (await userGit(['branch', `--set-upstream-to=${tracking}`, '--', branch], { cwd: root })).code !== 0) {
      // A copy of one branch only: Git does not see the others as branches of the server
      for (const [setting, value] of [['remote', name], ['merge', `refs/heads/${to}`]]) {
        const { code, said: why } = await userGit(['config', '--replace-all', `branch.${branch}.${setting}`, value], { cwd: root });
        if (code !== 0) throw problem('NOT_FOLLOWED', 'Sent, but not followed', { said: heard(why) });
      }
    }
    return shareState(report);
  });
}
