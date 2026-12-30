// The BIRT files of the user's folders: the "Files" list of the side bar, and the search in all of them.
// Nothing here leaves the folders the user works in, and nothing is ever deleted: a file goes to the trash.
import { execFile } from 'node:child_process';
import { constants, realpathSync, statSync } from 'node:fs';
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { wholePath } from './folders.mjs';

export const REPORT_EXTENSIONS = ['.rptdesign', '.rpttemplate', '.rptlibrary'];
export const SEARCH_KINDS = ['all', 'sql', 'scripts', 'labels', 'fields', 'xml'];
const MAX_FILE = 20 * 1024 * 1024;
const MAX_DEPTH = 6;
const MAX_FILES = 5000;
const SKIPPED = new Set(['node_modules', 'target', 'dist']);
const run = promisify(execFile);

export class FilesRefusal extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const extOf = (name) => path.extname(name).toLowerCase();
const isReport = (name) => REPORT_EXTENSIONS.includes(extOf(name));
const byName = (a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' });
const hidden = (name) => /^[.$]/.test(name);

// ---- The allowed folders

/** The real place of a folder that exists, or null */
function realFolder(typed) {
  const whole = String(typed ?? '').trim() && wholePath(typed);
  if (!whole) return null;
  try {
    const real = realpathSync.native(whole);
    return statSync(real).isDirectory() ? real : null;
  } catch {
    return null;
  }
}

export function isInside(root, file) {
  const rel = path.relative(root, file);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/** A whole disk is not a folder of reports: it would allow everything */
export function allowedRoots(folders) {
  const real = folders.map(realFolder).filter((dir) => dir && path.dirname(dir) !== dir);
  return [...new Set(real)];
}

const outside = () => new FilesRefusal(403, 'OUTSIDE', 'This path is outside the report folders');

/**
 * The path with its folder resolved, so that ".." and links lead nowhere else. The last name is kept: a link is moved or
 * renamed itself, but only when what it points to is allowed too.
 */
async function resolveInside(typed, roots) {
  if (typeof typed !== 'string' || !typed.trim() || typed.includes('\0') || !path.isAbsolute(typed)) {
    throw new FilesRefusal(400, 'PATH', 'A whole path is needed');
  }
  const whole = path.resolve(typed);
  const parent = await realpath(path.dirname(whole)).catch(() => null);
  const file = parent ? path.join(parent, path.basename(whole)) : whole;
  const real = await realpath(whole).catch(() => null);
  const allowed = (p) => roots.some((root) => isInside(root, p));
  // The folder itself may be the root: its parent is then outside, and rightly so
  if (real ? !allowed(real) || (!allowed(file) && !roots.includes(real)) : !allowed(file)) throw outside();
  if (!real) throw new FilesRefusal(404, 'NOT_FOUND', 'This file or folder does not exist');
  return { file, real };
}

async function resolveReport(typed, roots) {
  const { file, real } = await resolveInside(typed, roots);
  if (!isReport(file) || !isReport(real)) throw new FilesRefusal(400, 'KIND', 'Only BIRT files (.rptdesign, .rpttemplate, .rptlibrary) can be used here');
  if (!(await stat(real)).isFile()) throw new FilesRefusal(400, 'KIND', 'This is not a file');
  return file;
}

async function resolveFolder(typed, roots) {
  const { real } = await resolveInside(typed, roots);
  if (!(await stat(real)).isDirectory()) throw new FilesRefusal(400, 'KIND', 'This is not a folder');
  return real;
}

// ---- The list

const countReports = (dir) => readdir(dir, { withFileTypes: true }).then((all) => all.filter((e) => e.isFile() && !hidden(e.name) && isReport(e.name)).length, () => 0);

export async function listFiles(typed, roots, openFile = null) {
  const dir = await resolveFolder(typed, roots);
  const entries = await Promise.all((await readdir(dir, { withFileTypes: true })).map(async (e) => {
    if (hidden(e.name) || e.name === 'node_modules') return null;
    const whole = path.join(dir, e.name);
    let info;
    try {
      // A link is followed only when it stays in the allowed folders
      if (e.isSymbolicLink() && !roots.some((root) => isInside(root, realpathSync.native(whole)))) return null;
      info = await stat(whole);
    } catch {
      return null;
    }
    if (info.isDirectory()) return { name: e.name, path: whole, kind: 'dir', reportCount: await countReports(whole) };
    if (!info.isFile() || !isReport(e.name)) return null;
    return { name: e.name, path: whole, kind: 'file', ext: extOf(e.name), size: info.size, mtimeMs: info.mtimeMs, ...(whole === openFile && { open: true }) };
  }));
  const kept = entries.filter(Boolean);
  const up = path.dirname(dir);
  return {
    dir,
    parentDir: up !== dir && roots.some((root) => isInside(root, up)) ? up : null,
    entries: [...kept.filter((e) => e.kind === 'dir').sort(byName), ...kept.filter((e) => e.kind === 'file').sort(byName)],
  };
}

// ---- Copy, rename, trash, show

/** The name typed for a file, checked. Without an extension it gets the one the file has */
export function checkedName(typed, ext) {
  const refuse = (message) => { throw new FilesRefusal(400, 'NAME', message); };
  let name = typeof typed === 'string' ? typed.trim() : '';
  if (!name) refuse('A name is needed');
  if (!path.extname(name)) name += ext;
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(name)) refuse('A name cannot contain / \\ : * ? " < > |');
  if (hidden(name) || !path.basename(name, path.extname(name)).trim()) refuse('A name cannot start with a dot');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) refuse('Windows keeps this name for itself');
  if (extOf(name) !== ext) refuse(`The file must keep its extension (${ext})`);
  if (Buffer.byteLength(name) > 255) refuse('This name is too long');
  return name;
}

const exists = (file) => lstat(file).then(() => true, (err) => {
  if (err.code === 'ENOENT') return false;
  throw err;
});
const taken = (name) => new FilesRefusal(409, 'EXISTS', `${name} already exists in this folder`);

export async function copyReport(typed, newName, roots, word = 'copie') {
  const file = await resolveReport(typed, roots);
  const dir = path.dirname(file);
  const ext = path.extname(file);
  // COPYFILE_EXCL: a file that appears meanwhile is not replaced either
  const copyTo = async (name) => {
    try {
      await copyFile(file, path.join(dir, name), constants.COPYFILE_EXCL);
      return path.join(dir, name);
    } catch (err) {
      if (err.code === 'EEXIST') return null;
      throw err;
    }
  };
  if (newName !== undefined) {
    const name = checkedName(newName, extOf(file));
    const made = await copyTo(name);
    if (!made) throw taken(name);
    return made;
  }
  // A copy of "Invoice (copie)" is "Invoice (copie 2)"
  const stem = path.basename(file, ext).replace(new RegExp(` \\(${word}(?: \\d+)?\\)$`), '');
  for (let n = 1; n < 1000; n++) {
    const made = await copyTo(`${stem} (${word}${n > 1 ? ` ${n}` : ''})${ext}`);
    if (made) return made;
  }
  throw taken(path.basename(file));
}

export async function renameReport(typed, newName, roots) {
  const file = await resolveReport(typed, roots);
  const name = checkedName(newName, extOf(file));
  const next = path.join(path.dirname(file), name);
  if (next === file) return file;
  if (await exists(next)) {
    // "invoice" to "Invoice": the same file on a Mac or on Windows
    const [a, b] = await Promise.all([lstat(file), lstat(next)]);
    if (a.ino !== b.ino || a.dev !== b.dev || file.toLowerCase() !== next.toLowerCase()) throw taken(name);
  }
  await rename(file, next);
  return next;
}

/** A name nobody has in the trash. A Mac may refuse to say what is in it: the time then makes the name unique */
async function freeInTrash(dir, name) {
  const ext = path.extname(name);
  const stem = path.basename(name, ext);
  for (let n = 1; n < 1000; n++) {
    const candidate = n > 1 ? `${stem} ${n}${ext}` : name;
    try {
      if (!(await exists(path.join(dir, candidate)))) return candidate;
    } catch {
      break;
    }
  }
  return `${stem} ${Date.now()}-${process.pid}${ext}`;
}

/** Another disk cannot be reached by a rename: the copy is whole before the file goes */
async function move(from, to) {
  try {
    await rename(from, to);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    await copyFile(from, to, constants.COPYFILE_EXCL);
    await unlink(from);
  }
}

// The path comes by the environment: it is never read as a command
const RECYCLE = `$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:BIRT_TRASH_FILE, 'OnlyErrorDialogs', 'SendToRecycleBin')`;

/** Moves the file to the trash of the computer. The answer is its new path, when it is known */
export async function trashReport(typed, roots, { platform = process.platform, env = process.env, home = os.homedir(), exec = run } = {}) {
  const file = await resolveReport(typed, roots);
  const name = path.basename(file);
  const into = async (dir) => {
    await mkdir(dir, { recursive: true });
    const to = path.join(dir, await freeInTrash(dir, name));
    await move(file, to);
    return to;
  };
  try {
    // For the tests
    if (env.BIRT_TRASH_DIR) return await into(env.BIRT_TRASH_DIR);
    if (platform === 'darwin') return await into(path.join(home, '.Trash'));
    if (platform === 'win32') {
      await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', RECYCLE], { env: { ...env, BIRT_TRASH_FILE: file }, windowsHide: true, timeout: 30000 });
      if (await exists(file)) throw new Error('The recycle bin did not take the file');
      return null;
    }
    const trash = path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'Trash');
    await mkdir(path.join(trash, 'files'), { recursive: true, mode: 0o700 });
    await mkdir(path.join(trash, 'info'), { recursive: true, mode: 0o700 });
    const kept = await freeInTrash(path.join(trash, 'files'), name);
    const info = path.join(trash, 'info', `${kept}.trashinfo`);
    // Written first, as the standard asks: it says where the file comes from
    const day = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19);
    await writeFile(info, `[Trash Info]\nPath=${file.split('/').map(encodeURIComponent).join('/')}\nDeletionDate=${day}\n`, { flag: 'wx', mode: 0o600 });
    try {
      await move(file, path.join(trash, 'files', kept));
    } catch (err) {
      await unlink(info).catch(() => {});
      throw err;
    }
    return path.join(trash, 'files', kept);
  } catch (err) {
    throw new FilesRefusal(500, 'TRASH', `The file was not moved to the trash: ${err.message}`);
  }
}

/** Starts a program and does not wait for its end: the file manager of Windows even ends with an error when all is well */
const launch = (bin, args, options) => new Promise((resolve, reject) => {
  execFile(bin, args, options, () => {}).once('spawn', resolve).once('error', reject);
});

export async function revealReport(typed, roots, { platform = process.platform, start = launch } = {}) {
  const file = await resolveReport(typed, roots);
  if (platform === 'darwin') await start('open', ['-R', file], {});
  // Its own rule for quotes. A path of Windows never has one inside
  else if (platform === 'win32') await start('explorer.exe', [`/select,"${file}"`], { windowsVerbatimArguments: true });
  else await start('xdg-open', [path.dirname(file)], {});
}

// ---- The search

const ENTITIES = { '&': ['&amp;', '&'], '<': ['&lt;', '<'], '>': ['&gt;', '>'], '"': ['&quot;', '&#34;', '"'], "'": ['&apos;', '&#39;', "'"] };

/** "a < b" is written "a &lt; b" in the XML, and as it is in a CDATA block: both are found */
function patternOf(query, caseSensitive) {
  const source = [...query].map((c) => (ENTITIES[c] ? `(?:${ENTITIES[c].join('|')})` : c.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'))).join('');
  return new RegExp(source, caseSensitive ? 'gu' : 'giu');
}

const CONTENT = {
  sql: [/<(xml-property|property)\s[^<>]*?name="queryText"[^<>]*>([\s\S]*?)<\/\1>/g],
  scripts: [/<(method)\s[^<>]*?name="[^"]*"[^<>]*>([\s\S]*?)<\/\1>/g],
  labels: [/<(text-property)\s[^<>]*?name="(?:text|content)"[^<>]*>([\s\S]*?)<\/\1>/g],
  fields: [
    /<(property|expression)\s[^<>]*?name="resultSetColumn"[^<>]*>([\s\S]*?)<\/\1>/g,
    /<(list-property)\s[^<>]*?name="boundDataColumns"[^<>]*>([\s\S]*?)<\/\1>/g,
  ],
  // The bytes of a picture: letters without a meaning
  bytes: [/<(property)\s[^<>]*?name="(?:data|thumbnail)"[^<>]*>([\s\S]*?)<\/\1>/g],
};
const FIELD_USE = /\b(?:row|dataSetRow|params)\s*\[[^\]\n]*\]/g;

/** The tags with their attributes, and the comments. A "<" in a query or a script (CDATA) opens nothing. */
const markupOf = (xml) => [...xml.matchAll(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<(?:"[^"]*"|'[^']*'|[^'">])*>/g)]
  .filter((m) => !m[0].startsWith('<![CDATA['))
  .map((m) => [m.index, m.index + m[0].length]);

/** Where each kind of content is: [start, end] pairs, in order */
function regionsOf(xml) {
  const regions = {};
  for (const [kind, patterns] of Object.entries(CONTENT)) {
    const found = patterns.flatMap((pattern) => [...xml.matchAll(pattern)].map((m) => {
      const end = m.index + m[0].length - m[1].length - 3; // "</" and ">"
      return [end - m[2].length, end];
    }));
    regions[kind] = found;
  }
  for (const m of xml.matchAll(FIELD_USE)) regions.fields.push([m.index, m.index + m[0].length]);
  // Overlaps become one, so that a place is in at most one pair
  for (const kind of Object.keys(regions)) {
    const merged = [];
    for (const [start, end] of regions[kind].sort((a, b) => a[0] - b[0])) {
      const last = merged.at(-1);
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else merged.push([start, end]);
    }
    regions[kind] = merged;
  }
  return regions;
}

/** The last item of a sorted list whose key is not after `at`, or -1 */
function lastBefore(list, at, key) {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (key(list[mid]) <= at) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

function within(regions, start, end) {
  const i = lastBefore(regions, start, (r) => r[0]);
  return i >= 0 && end <= regions[i][1];
}

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(\/?)[\w:.-]+((?:"[^"]*"|'[^']*'|[^<>"'])*)>/g;

/** From which place on, which element with an id is the closest one around: [place, id] pairs, in order */
function idSteps(xml) {
  const steps = [[0, undefined]];
  const open = [undefined];
  for (const m of xml.matchAll(TOKEN)) {
    if (m[1] === undefined) continue; // A comment or a CDATA block
    if (m[1]) {
      if (open.length > 1) open.pop();
      steps.push([m.index + m[0].length, open.at(-1)]);
      continue;
    }
    const id = /\sid="(\d+)"/.exec(m[2]);
    const own = id ? Number(id[1]) : open.at(-1);
    steps.push([m.index, own]);
    if (m[2].endsWith('/')) steps.push([m.index + m[0].length, open.at(-1)]);
    else open.push(own);
  }
  return steps;
}

const decode = (text) => text.replace(/&(lt|gt|quot|apos|amp|#34|#39);/g, (_, name) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&', '#34': '"', '#39': "'" })[name]);
const BEFORE = 50;
const AFTER = 110;

/** The words around a match, on its line, as the user reads them, and where the match is in them */
function snippetOf(xml, start, end, lineStart, lineEnd) {
  let from = lineStart + /^\s*/.exec(xml.slice(lineStart, start))[0].length;
  const cutLeft = start - from > BEFORE;
  if (cutLeft) from = start - BEFORE;
  const to = Math.min(lineEnd, end + AFTER);
  const before = (cutLeft ? '…' : '') + decode(xml.slice(from, start));
  const found = decode(xml.slice(start, end));
  return { snippet: before + found + decode(xml.slice(end, to)).trimEnd() + (to < lineEnd ? '…' : ''), start: before.length, length: found.length };
}

/** The matches of one file, at most `limit`. `more`: there were others */
export function searchXml(xml, { query, kind = 'all', caseSensitive = false, limit = 300 }) {
  const pattern = patternOf(query, caseSensitive);
  const matches = [];
  if (!pattern.test(xml)) return { matches, more: false };
  pattern.lastIndex = 0;
  const regions = regionsOf(xml);
  const markup = kind === 'xml' ? markupOf(xml) : [];
  let steps = null;
  const lines = [0];
  for (let i = xml.indexOf('\n'); i >= 0; i = xml.indexOf('\n', i + 1)) lines.push(i + 1);

  for (const m of xml.matchAll(pattern)) {
    const start = m.index;
    const end = start + m[0].length;
    if (within(regions.bytes, start, end)) continue;
    const content = ['sql', 'scripts', 'labels', 'fields'].find((k) => within(regions[k], start, end)) ?? 'other';
    // "XML": the tags and their attributes, and the settings no other choice shows
    const found = kind === 'all' ? content
      : kind === 'xml' ? (content === 'other' || within(markup, start, end) ? 'other' : null)
      : within(regions[kind], start, end) ? kind : null;
    if (!found) continue;
    if (matches.length >= limit) return { matches, more: true };
    steps ??= idSteps(xml);
    const line = lastBefore(lines, start, (at) => at);
    const lineEnd = line + 1 < lines.length ? lines[line + 1] - 1 : xml.length;
    const elementId = steps[lastBefore(steps, start, (s) => s[0])][1];
    matches.push({
      line: line + 1,
      column: start - lines[line] + 1,
      ...snippetOf(xml, start, end, lines[line], Math.max(lineEnd, end)),
      kind: found,
      ...(elementId !== undefined && { elementId }),
    });
  }
  return { matches, more: false };
}

/** The BIRT files under a folder. Links are not followed: they could lead out, or in circles */
async function* reportsUnder(dir, depth = 0) {
  const entries = (await readdir(dir, { withFileTypes: true }).catch(() => [])).sort(byName);
  for (const e of entries) if (e.isFile() && !hidden(e.name) && isReport(e.name)) yield path.join(dir, e.name);
  if (depth >= MAX_DEPTH) return;
  for (const e of entries) if (e.isDirectory() && !hidden(e.name) && !SKIPPED.has(e.name)) yield* reportsUnder(path.join(dir, e.name), depth + 1);
}

export async function searchReports({ query, dirs, kind = 'all', caseSensitive = false, maxMatches = 300 }, roots, { scope = roots, openFile = null, stopped = () => false } = {}) {
  if (typeof query !== 'string' || !query.trim() || query.length > 500) throw new FilesRefusal(400, 'QUERY', 'A text of 1 to 500 characters is needed');
  if (!SEARCH_KINDS.includes(kind)) throw new FilesRefusal(400, 'QUERY', `The kind is one of: ${SEARCH_KINDS.join(', ')}`);
  if (dirs !== undefined && !Array.isArray(dirs)) throw new FilesRefusal(400, 'QUERY', 'dirs is a list of folders');
  const max = Math.min(1000, Math.max(1, Math.trunc(Number(maxMatches)) || 300));
  const from = [];
  for (const dir of dirs?.length ? dirs : scope) {
    try {
      from.push(await resolveFolder(dir, roots));
    } catch (err) {
      // A folder of the settings may be on a disk that is not there today
      if (err.code !== 'NOT_FOUND') throw err;
    }
  }

  const seen = new Set();
  const files = [];
  let scannedFiles = 0;
  let totalMatches = 0;
  let truncated = false;
  search: for (const dir of from) {
    for await (const file of reportsUnder(dir)) {
      if (stopped()) break search;
      if (seen.has(file)) continue;
      seen.add(file);
      if (scannedFiles >= MAX_FILES) {
        truncated = true;
        break search;
      }
      let xml;
      try {
        if ((await stat(file)).size > MAX_FILE) continue;
        xml = await readFile(file, 'utf8');
      } catch {
        continue; // Gone or locked meanwhile
      }
      scannedFiles++;
      const { matches, more } = searchXml(xml, { query, kind, caseSensitive, limit: max - totalMatches });
      if (matches.length) files.push({ path: file, name: path.basename(file), dir: path.dirname(file), ...(file === openFile && { open: true }), matches });
      totalMatches += matches.length;
      if (more) {
        truncated = true;
        break search;
      }
    }
  }
  return { query, scannedFiles, totalMatches, truncated, files };
}

// ---- The routes

/**
 * { roots, scope, openFile }. `saved` gives the folders of the settings, kept by the server. `asked` are those of a request:
 * they can only choose among the allowed ones. One that is outside is refused; one that is not there today is left out.
 */
async function allowedFor(asked, state, saved = () => []) {
  const { openPath, defaultDir = process.env.BIRT_WORKSPACE_DIR } = (await Promise.resolve().then(state).catch(() => null)) ?? {};
  const openFile = openPath ? await realpath(openPath).catch(() => null) : null;
  const openDir = openFile && path.dirname(openFile);
  const own = await saved();
  const roots = allowedRoots([...own, defaultDir, openDir]);
  if (asked.map(realFolder).some((dir) => dir && !roots.some((root) => isInside(root, dir)))) throw outside();
  // The folders of the settings take the place of the usual one, as in the window that opens a report
  const chosen = asked.length ? asked : own.length ? own : [defaultDir];
  return { openFile, roots, scope: allowedRoots([...chosen, openDir]) };
}

/** The real place of a folder that the "Files" list may show. Any other is refused. */
export const folderToShow = async (dir, asked, state, saved) => resolveFolder(dir, (await allowedFor(asked, state, saved)).roots);

/**
 * Answers /api/workspace/*. The allowed folders: the one of the open report, the usual one (BIRT_WORKSPACE_DIR, which the
 * daemon knows: `state` gives { openPath, defaultDir }), and those of the settings, which `saved` gives. A request can name
 * some of them as `folders` (repeated `folder=` in a GET) to look in these only: it never adds one.
 */
export function workspaceFileRoutes({ sendJson, readJson, state, saved, tools = {} }) {
  const ROUTES = {
    'GET files': ({ query, roots, scope, openFile }) => {
      const dir = query.get('dir') || (openFile && path.dirname(openFile)) || scope[0];
      if (!dir) throw new FilesRefusal(404, 'NOT_FOUND', 'No report folder is known');
      return listFiles(dir, roots, openFile);
    },
    'POST files/copy': async ({ body, roots }) => ({ path: await copyReport(body.path, body.newName, roots, body.lang === 'en' ? 'copy' : 'copie') }),
    'POST files/rename': async ({ body, roots }) => ({ path: await renameReport(body.path, body.newName, roots) }),
    'POST files/trash': async ({ body, roots }) => ({ trashed: await trashReport(body.path, roots, tools) }),
    'POST files/reveal': async ({ body, roots }) => { await revealReport(body.path, roots, tools); },
    'POST search': ({ body, roots, scope, openFile, res }) => searchReports(body, roots, { scope, openFile, stopped: () => res.destroyed }),
  };
  return async function handle(req, res, url) {
    const name = url.pathname.slice('/api/workspace/'.length);
    const route = ROUTES[`${req.method} ${name}`];
    if (!route) {
      const known = Object.keys(ROUTES).some((key) => key.endsWith(` ${name}`));
      return sendJson(res, known ? 405 : 404, { ok: false, error: known ? 'Method not allowed' : 'Unknown address' });
    }
    try {
      let body = {};
      if (req.method === 'POST') {
        body = await readJson(req).catch((err) => {
          if (err.status === 413) throw new FilesRefusal(413, 'size', err.message);
        });
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new FilesRefusal(400, 'QUERY', 'A JSON object is needed');
      }
      const asked = req.method === 'GET' ? url.searchParams.getAll('folder') : Array.isArray(body.folders) ? body.folders : [];
      const { openFile, roots, scope } = await allowedFor(asked, state, saved);
      const answer = await route({ query: url.searchParams, body, roots, scope, openFile, res });
      if (!res.destroyed) sendJson(res, 200, { ok: true, ...answer, ...(name === 'files' && { roots: scope }) });
    } catch (err) {
      const known = err instanceof FilesRefusal;
      sendJson(res, known ? err.status : 500, { ok: false, code: known ? err.code : 'FAILED', error: err.message });
    }
  };
}
