// What changed since the last commit: the reports, and the files they use. Reading only, and nothing of the repository
// runs: no `git status`, which can run its filters. Git gives the names, and the content is compared here.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readdir, readFile, readlink, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPORT_EXTENSIONS } from './report-files.mjs';
import { filesUsed, withoutSecrets } from './template-secrets.mjs';
import { filteredAmong, ownList, readSettings } from './user-git.mjs';
import { blobId, findGit, isReport, MAX_BYTES, readGit, realPath } from './versions.mjs';
import { summarize } from './version-summary.mjs';

const SHOWN = 200;
const SUMMARISED = 30;
const AT_ONCE = 8;
// Git can keep names in one form of Unicode and the disk in another
const same = (name) => name.normalize('NFC');
const lower = (name) => same(name).toLowerCase();
const isReportName = (name) => REPORT_EXTENSIONS.includes(path.posix.extname(name).toLowerCase());
const problem = (code, message, more) => Object.assign(new Error(message), { code, ...more });
const isMissing = (err) => ['ENOENT', 'ENOTDIR'].includes(err.code);
const isInside = (root, file) => file === root || file.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
const byPath = (a, b) => a.path.localeCompare(b.path, 'fr', { numeric: true, sensitivity: 'base' }) || (a.path < b.path ? -1 : 1);

async function inTurn(items, work) {
  const left = [...items].entries();
  const done = [];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (const [i, item] of left) done[i] = await work(item);
  }));
  return done;
}

function once(work) {
  const known = new Map();
  return (key) => {
    if (!known.has(key)) known.set(key, work(key));
    return known.get(key);
  };
}

// ---- A file on the disk ----

const read = new Map(); // file -> { seen, content }: read again only when its size or a date is not the same

/**
 * { mark, ids, link, large }: the SHA-256 of what Git would take, and the names Git can give to it. Null when no file is
 * there, undefined for what is neither a file nor a link.
 */
export async function contentOnDisk(file, algorithm = 'sha1', { fresh = false } = {}) {
  let info;
  try {
    info = await lstat(file, { bigint: true });
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
  if (info.isDirectory()) return null;
  if (!info.isFile() && !info.isSymbolicLink()) return undefined;
  const seen = [algorithm, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(' ');
  if (!fresh && read.get(file)?.seen === seen) return read.get(file).content;
  let content;
  if (info.isSymbolicLink()) content = named(await readlink(file, { encoding: 'buffer' }), algorithm, true);
  else if (info.size > MAX_BYTES) {
    const hash = createHash('sha256');
    for await (const part of createReadStream(file)) hash.update(part);
    content = { mark: hash.digest('hex'), ids: [], link: false, large: true };
  } else content = named(await readFile(file), algorithm, false);
  // Written just now: it can change again with the same date
  if (Date.now() - Number(info.ctimeMs) > 2000) {
    if (read.size > 100_000) read.clear();
    read.set(file, { seen, content });
  }
  return content;
}

function named(data, algorithm, link) {
  const ids = [blobId(data, algorithm)];
  // Git may keep the lines without the carriage returns of Windows
  if (!link && data.includes('\r\n')) ids.push(blobId(Buffer.from(data.toString('latin1').replace(/\r\n/g, '\n'), 'latin1'), algorithm));
  return { mark: createHash('sha256').update(data).digest('hex'), ids, link, large: false };
}

// ---- The repository ----

/** Around this folder. { root, git, head, branch, settings, tree, index }. The names are those of Git, from the root, with "/". */
async function openRepository(folder) {
  if (!findGit()) throw problem('NO_GIT', 'Git is not installed');
  const here = readGit(path.join(folder, 'x'));
  if ((await here('rev-parse', '--is-inside-work-tree').catch(() => '')).trim() !== 'true') throw problem('NO_REPOSITORY', 'This folder is not in a Git repository');
  const root = await realPath((await here('rev-parse', '--show-toplevel')).replace(/\n$/, ''));
  const git = readGit(path.join(root, 'x'));
  const [head, branch, settings, index] = await Promise.all([
    git('rev-parse', '-q', '--verify', 'HEAD').then((id) => id.trim(), () => ''),
    git('symbolic-ref', '--short', '-q', 'HEAD').then((name) => name.trim(), () => ''),
    readSettings(root),
    git('ls-files', '-z', '-t', '--cached'),
  ]);
  const tree = new Map();
  for (const line of head ? (await git('ls-tree', '-r', '-z', '--full-tree', head)).split('\0') : []) {
    const [, mode, blob, name] = /^(\d+) blob ([0-9a-f]+)\t([\s\S]*)$/.exec(line) ?? [];
    // A name that is not text cannot be found on the disk: it would look deleted
    if (name && !name.includes('\ufffd')) tree.set(same(name), { name, blob, link: mode === '120000' });
  }
  const known = new Map();
  for (const line of index.split('\0')) if (line && !line.includes('\ufffd')) known.set(same(line.slice(2)), { name: line.slice(2), skipped: line[0] === 'S' });
  return { root, git, head, branch, settings, tree, index: known, algorithm: head.length === 64 ? 'sha256' : 'sha1' };
}

/** What Git does not know yet and does not ignore, among these names or everywhere. Never what is in another repository. */
async function strangers({ git, settings, root }, names) {
  const list = await ownList(settings, 'core.excludesfile', 'ignore', root);
  const found = [];
  for (let from = 0; from < (names?.length ?? 1); from += 100) {
    const out = await git('-c', `core.excludesFile=${list}`, 'ls-files', '-z', '--others', '--exclude-standard', '--', ...(names?.slice(from, from + 100) ?? []));
    found.push(...out.split('\0').filter((name) => name && !name.endsWith('/') && !name.includes('\ufffd')));
  }
  return found;
}

/** Looks at the files of the repository on the disk */
function openDisk({ root, tree, index, algorithm }) {
  /** Its real names. `gone`: no such folder, or a link that leads elsewhere, where Git does not look either */
  const folderOf = once(async (dir) => {
    try {
      const real = await realpath(path.join(root, dir));
      const place = path.relative(root, real).split(path.sep).join('/');
      if (lower(place) !== lower(dir)) return { gone: true };
      const all = await readdir(real);
      return { place, isCase: same(place) !== same(dir), names: new Map(all.map((name) => [same(name), name])), lowers: new Map(all.map((name) => [lower(name), name])) };
    } catch (err) {
      // Closed to us: nothing can be said of what is in it
      return isMissing(err) ? { gone: true } : { closed: true };
    }
  });

  /** { path, name, from, state, mark, blob, blocked } of one name, or null when there is nothing to say. `state` can be 'same'. */
  const statusOf = once(async (key) => {
    const entry = tree.get(key);
    const name = entry?.name ?? index.get(key)?.name ?? key;
    const known = index.has(key);
    const about = { path: name, key, known, blob: entry?.blob ?? null, blocked: null, mark: null, ids: [] };
    const gone = entry && !index.get(key)?.skipped ? { ...about, state: 'deleted' } : null;
    const dir = path.posix.dirname(key);
    const folder = await folderOf(dir === '.' ? '' : dir);
    if (folder.closed) return null;
    if (folder.gone) return gone;
    const base = path.posix.basename(key);
    let actual = folder.names.get(base);
    let isCase = folder.isCase;
    if (!actual) {
      const other = folder.lowers.get(lower(base));
      // The same file under other capital letters, on a disk that ignores them
      if (!other || !(await lstat(path.join(root, name)).catch(() => null))) return gone;
      actual = other;
      isCase = true;
    }
    const place = [folder.place, actual].filter(Boolean).join('/');
    const file = path.join(root, place);
    try {
      const content = await contentOnDisk(file, algorithm);
      if (content === null) return gone;
      if (!content) return null;
      if (content.link && !isInside(root, await realpath(file))) return null;
      const { mark, ids, large } = content;
      if (isCase) return tree.has(same(place)) ? null : { ...about, path: place, key: same(place), from: name, state: 'renamed', blocked: 'CASE_RENAMED', mark, ids };
      if (large) return { ...about, mark, state: 'unknown' };
      if (!entry) return { ...about, mark, ids, state: 'new' };
      return { ...about, mark, ids, state: content.link === entry.link && ids.includes(entry.blob) ? 'same' : 'changed' };
    } catch {
      return null; // A link that leads nowhere, or a file closed to us
    }
  });
  return { statusOf };
}

// ---- What a report uses ----

const usedNames = new Map(); // mark -> the names in this report
async function namesIn(file, mark) {
  if (!usedNames.has(mark)) {
    if (usedNames.size > 5000) usedNames.clear();
    usedNames.set(mark, filesUsed(await readFile(file, 'utf8')));
  }
  return usedNames.get(mark);
}

/** The places in the repository that this name can mean, or null when it is outside */
async function placesOf(name, folder, root) {
  let file;
  try {
    file = /^file:/i.test(name) ? fileURLToPath(name) : path.resolve(folder, name.replaceAll('\\', '/'));
  } catch {
    return null;
  }
  const real = await realPath(file);
  if (!isInside(root, real)) return null;
  // A link inside: Git keeps the link and what it leads to
  const link = path.join(await realPath(path.dirname(file)), path.basename(file));
  const isLink = (await lstat(link).catch(() => null))?.isSymbolicLink() && isInside(root, link);
  const found = [...new Set(isLink ? [link, real] : [real])];
  // The translations of the messages: messages.properties, messages_fr.properties
  if (/\.properties$/i.test(real)) {
    const stem = path.basename(real).replace(/\.properties$/i, '');
    const isTranslation = (other) => other.startsWith(`${stem}_`) && /^(_[A-Za-z0-9]{2,8}){1,3}\.properties$/.test(other.slice(stem.length));
    found.push(...(await readdir(path.dirname(real)).catch(() => [])).filter(isTranslation).map((other) => path.join(path.dirname(real), other)));
  }
  return found.map((at) => same(path.relative(root, at).split(path.sep).join('/')));
}

// ---- The list ----

/**
 * All that changed, by name, and { used, open }. `xml`: the open report as it is in the editor, for the files it uses.
 * `others`: also count what is neither a report nor used by one.
 */
export async function readChanges(report, { whole = false, xml, others = false } = {}) {
  const file = await realPath(report);
  const repository = await openRepository(path.dirname(file));
  const { root, tree, index, settings, git } = repository;
  const { statusOf } = openDisk(repository);
  const open = same(path.relative(root, file).split(path.sep).join('/'));
  const folder = open.includes('/') ? path.posix.dirname(open) : '';
  const isHere = (key) => whole || !folder || key.startsWith(`${folder}/`);

  const fresh = await strangers(repository, whole || !folder ? undefined : [folder]);
  const names = new Map([...tree.values(), ...index.values()].map(({ name }) => [same(name), name]));
  for (const name of fresh) names.set(same(name), name);
  const here = [...names.keys()].filter(isHere);
  const all = new Map(); // key -> what changed
  const keep = (change, kind) => {
    if (!change || change.state === 'same') return false;
    if (!all.has(change.key)) all.set(change.key, { ...change, kind, usedBy: [] });
    return true;
  };
  for (const change of await inTurn(here.filter(isReportName), statusOf)) keep(change, 'report');

  // A new report with the content of one that is gone, one to one. That one can come from another folder
  const byBlob = Map.groupBy([...tree].filter(([key]) => isReportName(key)), ([, { blob }]) => blob);
  const news = [...all.values()].filter((c) => c.state === 'new');
  const twins = Map.groupBy(news.flatMap((c) => c.ids), (id) => id);
  for (const change of news) {
    if (change.ids.some((id) => twins.get(id).length > 1)) continue;
    const gone = (await inTurn(change.ids.flatMap((id) => byBlob.get(id) ?? []).slice(0, 1000), ([key]) => statusOf(key))).filter((c) => c?.state === 'deleted');
    if (gone.length === 1) all.set(change.key, { ...change, state: 'renamed', from: gone[0].path, old: gone[0] });
  }
  for (const { old } of [...all.values()]) if (old) all.delete(old.key);

  // The files used: by the open report, by those of the list, and by the libraries found on the way
  const used = new Set();
  const outside = [];
  const seen = new Set();
  const opened = await statusOf(open);
  let next = [...all.values()].filter((c) => c.mark && isReportName(c.key)).sort(byPath);
  if (!all.has(open) && (opened?.mark || xml !== undefined)) next.unshift({ path: open, key: open, mark: opened?.mark });
  while (next.length) {
    const wanted = []; // { by, place }
    for (const by of next) {
      if (seen.has(by.key)) continue;
      seen.add(by.key);
      const at = path.join(root, by.path);
      const list = by.key === open && xml !== undefined ? filesUsed(xml) : await namesIn(at, by.mark).catch(() => []);
      for (const name of list) {
        const places = await placesOf(name, path.dirname(at), root);
        if (!places) outside.push({ path: name, usedBy: by.path });
        for (const place of places ?? []) if (place !== by.key) wanted.push({ by, place });
      }
    }
    const unknown = [...new Set(wanted.map((w) => w.place))].filter((place) => place && !names.has(place) && !place.startsWith('.git/'));
    for (const name of unknown.length ? await strangers(repository, unknown) : []) names.set(same(name), name);
    const found = [];
    for (const { by, place } of wanted) {
      used.add(place);
      if (!names.has(place)) continue;
      const change = await statusOf(place);
      if (!keep(change, 'used')) continue;
      const mine = all.get(change.key);
      mine.kind = 'used';
      if (!mine.usedBy.includes(by.path)) mine.usedBy.push(by.path);
      if (mine.mark && isReportName(mine.key)) found.push(mine);
    }
    next = found;
  }

  // With a filter, a difference says nothing
  const unsure = async (changes) => {
    const about = changes.filter((c) => c.state === 'changed');
    const filtered = await filteredAmong(about.map((c) => c.path), settings, git, root);
    return about.filter((c) => filtered.has(c.path));
  };
  for (const change of await unsure([...all.values()])) change.state = 'unknown';

  let rest = 0;
  if (others) {
    const changes = (await inTurn(here.filter((key) => !isReportName(key) && !all.has(key)), statusOf)).filter((c) => c && c.state !== 'same');
    rest = changes.length - (await unsure(changes)).length;
  }
  return { repository, folder, open, outside, all, used, others: rest };
}

/** The open report, then by path. A used file comes after its first report. */
function inOrder(all, open) {
  const list = [...all.values()].sort((a, b) => (b.key === open) - (a.key === open) || byPath(a, b));
  const usedBy = Map.groupBy(list.flatMap((change) => change.usedBy.map((by) => ({ by, change }))), ({ by }) => by);
  const out = new Set();
  const add = (change) => {
    if (out.has(change)) return;
    out.add(change);
    addUsed(change.path);
  };
  const addUsed = (by) => usedBy.get(by)?.forEach(({ change }) => add(change));
  // The open report may be as in the last commit, and only a file it uses changed
  if (!all.has(open)) addUsed(open);
  list.filter((c) => c.kind === 'report').forEach(add);
  // Libraries that only use each other
  list.forEach(add);
  return [...out];
}

/** The text in the last commit */
async function lastText({ git }, blob) {
  if (Number(await git('cat-file', '-s', blob)) > MAX_BYTES) throw problem('TOO_LARGE', 'This BIRT is too large');
  return git('cat-file', 'blob', blob);
}

/**
 * { root, branch, folder, open, files, more, others, outside }: what the user can commit, in the folder of this report or in
 * the whole repository. `open`: this report. `xml`: its text in the editor, when it is not saved.
 */
export async function listChanges(report, { whole = false, xml } = {}) {
  const { repository, folder, open, outside, all, others } = await readChanges(report, { whole, xml, others: true });
  const list = inOrder(all, open);
  const shown = list.slice(0, SHOWN);
  const summaries = new Map();
  await inTurn(shown.filter((c) => c.state === 'changed' && isReportName(c.key)).slice(0, SUMMARISED), async (change) => {
    try {
      const before = await lastText(repository, change.blob);
      // A note about the report, as Git LFS keeps it where its filter is not installed
      if (!isReport(before)) change.state = 'unknown';
      else summaries.set(change, summarize(before, await readFile(path.join(repository.root, change.path), 'utf8')));
    } catch {
      // The line stays, without words
    }
  });
  return {
    root: repository.root, branch: repository.branch, folder, open: all.get(open)?.path ?? open,
    files: shown.map((c) => ({ path: c.path, ...(c.from && { from: c.from }), state: c.state, kind: c.kind, usedBy: c.usedBy, mark: c.mark, blocked: c.blocked, summary: summaries.get(c) ?? null })),
    more: list.length - shown.length, others, outside,
  };
}

/**
 * A changed report of the list, from the last commit to the disk: { xml, current, summary, hidden }. Without its passwords:
 * `hidden` says that one of them changed.
 */
export async function compareChange(report, name, { xml } = {}) {
  const { repository, all } = await readChanges(report, { whole: true, xml });
  const change = typeof name === 'string' ? all.get(same(name)) : null;
  if (!change || !isReportName(change.key) || !['changed', 'renamed', 'unknown'].includes(change.state) || change.blocked) throw problem('NOT_IN_LIST', 'This file is not in the list', { paths: [String(name)] });
  const before = await lastText(repository, (change.old ?? change).blob);
  if (!isReport(before)) throw problem('NOT_A_REPORT', 'Git does not store the report itself');
  const now = await readFile(path.join(repository.root, change.path), 'utf8');
  const [old, current] = [before, now].map((text) => {
    const values = [];
    return { xml: withoutSecrets(text, (value) => values.push(value)).xml, values: JSON.stringify(values) };
  });
  return { xml: old.xml, current: current.xml, summary: summarize(before, now), hidden: old.values !== current.values };
}

const TOO_LONG = 8000;
/** The text of a file, or null when it holds none: a picture, or a link */
async function textOf(file, name) {
  const info = await lstat(file);
  if (!info.isFile()) return null;
  const start = [];
  for await (const part of createReadStream(file, { end: TOO_LONG - 1 })) start.push(part);
  const first = Buffer.concat(start);
  const wide = first[0] === 0xff && first[1] === 0xfe ? 'utf-16le' : first[0] === 0xfe && first[1] === 0xff ? 'utf-16be' : null;
  if (!wide && first.includes(0) && !isReportName(name)) return null;
  if (info.size > MAX_BYTES) throw problem('TOO_LARGE', 'This file is too large', { paths: [name] });
  const data = await readFile(file);
  return wide ? new TextDecoder(wide).decode(data) : data.toString('utf8');
}

/** The texts of these files, to look for passwords: { path, text }. Without pictures, links and files that are gone. */
export const textsOf = async (root, files) => (await inTurn(files.filter((f) => f.mark), async ({ path: name }) => ({ path: name, text: await textOf(path.join(root, name), name) }))).filter((f) => f.text !== null);

const isPlainName = (name) => typeof name === 'string' && name !== '' && name !== '.' && !path.isAbsolute(name) && path.posix.normalize(name) === name && !/^\.\.(\/|$)|(^|\/)\.git(\/|$)/i.test(name);

/**
 * The files that the page chose, { path, mark, from? }, once the list is read again: { repository, open, chosen }. Refused when
 * one is not in the list (NOT_IN_LIST), or not as it was seen (FILE_CHANGED). A renamed file gives its old name too.
 */
export async function chosenFiles(report, files, { xml } = {}) {
  if (!Array.isArray(files) || !files.length) throw problem('NOTHING_CHOSEN', 'No file is chosen');
  const { repository, open, all, used } = await readChanges(report, { whole: true, xml });
  const { root, tree, index } = repository;
  const olds = new Map([...all.values()].filter((c) => c.old).map((c) => [c.old.key, c.old]));
  const [absent, other, blocked] = [[], [], []];
  const chosen = new Map();
  for (const file of files) {
    const name = file?.path;
    const key = isPlainName(name) ? same(name) : null;
    const change = key && (all.get(key) ?? olds.get(key));
    if (!change) {
      // One that the list had, and that is now as in the last commit, or gone
      const wasThere = key && (isReportName(key) || used.has(key)) && (tree.has(key) || index.has(key) || !(await lstat(path.join(root, name)).catch(() => null)));
      (wasThere ? other : absent).push(String(name));
      continue;
    }
    if (change.blocked) blocked.push(name);
    if ((file.mark ?? null) !== change.mark) other.push(name);
    chosen.set(change.key, change);
    // The page can see the folder only: there, another file may have been its old name
    const old = file.from === undefined || file.from === change.old?.path ? change.old : all.get(same(String(file.from))) ?? olds.get(same(String(file.from)));
    if (file.from !== undefined && !change.blocked && !(old?.state === 'deleted' && change.ids.includes(old.blob))) other.push(name);
    else if (old) {
      chosen.set(change.key, { ...change, old });
      chosen.set(old.key, old);
    }
  }
  if (absent.length) throw problem('NOT_IN_LIST', 'A file is not in the list', { paths: absent });
  if (blocked.length) throw problem('CASE_RENAMED', 'Not possible now: CASE_RENAMED', { paths: blocked });
  if (other.length) throw problem('FILE_CHANGED', 'A file is not as it was in the list', { paths: [...new Set(other)] });
  return { repository, open, chosen: [...chosen.values()] };
}

/** The text of this chosen file in the last commit, or null */
export async function lastOf(repository, change) {
  const blob = change.blob ?? change.old?.blob;
  return blob ? lastText(repository, blob) : null;
}

/** The reports of this folder that are not as in the last commit: { [absolute path]: 'changed' or 'new' }. Empty without Git. */
export async function folderMarks(folder) {
  const real = await realPath(folder);
  let repository;
  try {
    repository = await openRepository(real);
  } catch (err) {
    if (['NO_GIT', 'NO_REPOSITORY'].includes(err.code)) return {};
    throw err;
  }
  const { root, tree, index, settings, git } = repository;
  const { statusOf } = openDisk(repository);
  const place = same(path.relative(root, real).split(path.sep).join('/'));
  const inFolder = (await readdir(real)).filter(isReportName);
  const keys = new Map(inFolder.map((name) => [same([place, name].filter(Boolean).join('/')), name]));
  const isKnown = (key) => tree.has(key) || index.has(key);
  const names = [...keys.keys()];
  const fresh = names.filter((key) => !isKnown(key));
  const listed = new Set([...names.filter(isKnown), ...(fresh.length ? await strangers(repository, fresh) : []).map(same)]);
  const changes = (await inTurn(names.filter((key) => listed.has(key)), statusOf)).filter((c) => ['changed', 'new'].includes(c?.state));
  const filtered = await filteredAmong(changes.filter((c) => c.state === 'changed').map((c) => c.path), settings, git, root);
  return Object.fromEntries(changes.filter((c) => !filtered.has(c.path)).map((c) => [path.join(real, keys.get(c.key)), c.state]));
}
