// Files of BIRT Studio on this computer: the AI permissions, and the keys the programs use to recognise each other.
// Everything is readable by the user only.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { wholePath } from './folders.mjs';

export const HOME = process.env.BIRT_STUDIO_HOME || path.join(os.homedir(), '.birt-studio');
const RUN = path.join(HOME, 'run');
export const SETTINGS_FILE = path.join(HOME, 'settings.json');

export const LEVELS = ['read', 'ask', 'apply'];
const DEFAULTS = { reportLevel: 'ask', externalLevel: 'read', appMode: false };
// A file we cannot understand must never give more rights than the user chose
const LOCKED = { reportLevel: 'read', externalLevel: 'read', appMode: false };

export const newSecret = () => randomBytes(32).toString('hex');
export const hashOf = (text) => createHash('sha256').update(String(text)).digest('hex');

export function sameSecret(a, b) {
  const [x, y] = [Buffer.from(hashOf(a)), Buffer.from(hashOf(b))];
  return Boolean(a) && Boolean(b) && timingSafeEqual(x, y);
}

// A private store may be absent, but never follow a link planted under the configured home.
export function checkStore(dir) {
  if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Linked storage folder refused');
  return dir;
}

export function writePrivate(file, text) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const next = `${file}.${randomBytes(12).toString('hex')}.tmp`;
  try {
    writeFileSync(next, text, { flag: 'wx', mode: 0o600 });
    renameSync(next, file);
  } catch (err) {
    if (err.code !== 'EEXIST') rmSync(next, { force: true });
    throw err;
  }
}

/** { reportLevel, externalLevel, appMode, problem }: `problem` is set when the file is damaged. */
export function readAiSettings(file = SETTINGS_FILE) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    return err.code === 'ENOENT' ? { ...DEFAULTS } : { ...LOCKED, problem: true };
  }
  try {
    const { version, ai } = JSON.parse(text);
    if (version !== 1 || !isValid({ ...DEFAULTS, ...ai })) return { ...LOCKED, problem: true };
    return { reportLevel: ai.reportLevel ?? 'ask', externalLevel: ai.externalLevel ?? 'read', appMode: ai.appMode ?? false };
  } catch {
    return { ...LOCKED, problem: true };
  }
}

function isValid(ai) {
  return (
    Object.keys(ai).every((k) => k in DEFAULTS) &&
    LEVELS.includes(ai.reportLevel) && LEVELS.includes(ai.externalLevel) && typeof ai.appMode === 'boolean'
  );
}

/** Keeps the other settings of the file. */
export function saveAiSettings(change, file = SETTINGS_FILE) {
  const { problem, ...current } = readAiSettings(file);
  const ai = { ...current, ...change };
  if (!isValid(ai)) throw new Error('Unknown permission');
  let rest = {};
  if (!problem) {
    try {
      rest = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      // No file yet
    }
  }
  writePrivate(file, `${JSON.stringify({ ...rest, version: 1, ai }, null, 2)}\n`);
  return ai;
}

/** Off unless the file says exactly `true` */
export function readTerminalOn(file = SETTINGS_FILE) {
  try {
    return JSON.parse(readFileSync(file, 'utf8')).terminal === true;
  } catch {
    return false;
  }
}

export function saveTerminalOn(on, file = SETTINGS_FILE) {
  const { problem, ...ai } = readAiSettings(file);
  let rest = {};
  if (!problem) {
    try {
      rest = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      // No file yet
    }
  }
  writePrivate(file, `${JSON.stringify({ ...rest, version: 1, ai, terminal: on === true }, null, 2)}\n`);
}

const MAX_FOLDERS = 50;

/** The folder as it is kept, or null: a whole path, and never a whole disk, which would allow everything */
function reportFolder(typed) {
  if (typeof typed !== 'string' || !typed.trim() || typed.length > 4096 || typed.includes('\0')) return null;
  const dir = wholePath(typed);
  if (!dir || path.dirname(dir) === dir) return null;
  return dir.replace(/[\\/]+$/, '');
}

/** The folders the user works in. `saved`: false until the user, or the first page, gave a list. */
export function readReportFolders(file = SETTINGS_FILE) {
  try {
    const { folders } = JSON.parse(readFileSync(file, 'utf8'));
    if (Array.isArray(folders)) return { saved: true, folders: [...new Set(folders.map(reportFolder).filter(Boolean))].slice(0, MAX_FOLDERS) };
  } catch {
    // No file yet, or a damaged one: no folder is allowed because of it
  }
  return { saved: false, folders: [] };
}

/**
 * `first`: the list a browser kept before the server did. It is taken once, when there is none yet and the file is sound:
 * later, only the user changes the list.
 */
export function saveReportFolders(typed, { first = false, file = SETTINGS_FILE } = {}) {
  if (!Array.isArray(typed) || typed.length > MAX_FOLDERS) throw new Error(`Report folders: a list of ${MAX_FOLDERS} at most`);
  if (first && (readReportFolders(file).saved || readAiSettings(file).problem)) return readReportFolders(file);
  const known = typed.map(reportFolder);
  if (!first && known.includes(null)) throw new Error('Report folders: whole paths only, and not a whole disk');
  // Rewrites a damaged file with the levels in force: read only
  saveAiSettings({}, file);
  writePrivate(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), folders: [...new Set(known.filter(Boolean))] }, null, 2)}\n`);
  return readReportFolders(file);
}

/** Written by the daemon at each start. Read again when it refuses: it may have restarted. */
export function readDaemonKey(port) {
  try {
    return readFileSync(path.join(RUN, `daemon-${port}.key`), 'utf8').trim();
  } catch {
    return '';
  }
}

const externalKeyFile = (port) => path.join(RUN, `external-${port}.key`);

/** For agents started outside BIRT Studio: new at each start of the bridge. */
export function writeExternalKey(port, key) {
  writePrivate(externalKeyFile(port), key);
}

export function readExternalKey(port) {
  try {
    return readFileSync(externalKeyFile(port), 'utf8').trim();
  } catch {
    return '';
  }
}

const LINK_LIFE_MS = 5 * 60 * 1000;
const linkFile = (port, token) => path.join(RUN, `link-${port}-${hashOf(token)}`);

/** Address that signs one browser in, once. */
export function createLink(port, origin = `http://127.0.0.1:${port}`) {
  const token = newSecret();
  writePrivate(linkFile(port, token), '');
  return `${origin}/api/session?k=${token}`;
}

export function useLink(port, token) {
  if (!/^[0-9a-f]{64}$/.test(token || '')) return false;
  const file = linkFile(port, token);
  try {
    const age = Date.now() - statSync(file).mtimeMs;
    rmSync(file); // Throws when another request took it first
    return age < LINK_LIFE_MS;
  } catch {
    return false;
  }
}

export function removeOldLinks(port) {
  try {
    for (const name of readdirSync(RUN)) {
      const file = path.join(RUN, name);
      if (name.startsWith(`link-${port}-`) && Date.now() - statSync(file).mtimeMs > LINK_LIFE_MS) rmSync(file, { force: true });
    }
  } catch {
    // No folder yet
  }
}

/**
 * Browsers that were signed in: each has a cookie and a key. The cookie alone is not enough, since the browser sends it
 * to every port of 127.0.0.1. Only hashes are kept, so that a restart does not sign them out.
 */
export function pageSessions(port) {
  const file = path.join(RUN, `pages-${port}.json`);
  let hashes = [];
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (Array.isArray(saved)) hashes = saved.filter((h) => typeof h === 'string' && h.includes(':'));
  } catch {
    // First start
  }
  return {
    add() {
      const [cookie, key] = [newSecret(), newSecret()];
      hashes = [...hashes, `${hashOf(cookie)}:${hashOf(key)}`].slice(-20);
      writePrivate(file, JSON.stringify(hashes));
      return { cookie, key };
    },
    has: (cookie) => Boolean(cookie) && hashes.some((pair) => pair.split(':')[0] === hashOf(cookie)),
    /** Both, and of the same browser */
    owns: (cookie, key) => Boolean(cookie && key) && hashes.includes(`${hashOf(cookie)}:${hashOf(key)}`),
  };
}

const MAX_INSTRUCTIONS = 4000;

/** What the user wants added to every request. Empty when the file is damaged. */
export function readInstructions(file = SETTINGS_FILE) {
  try {
    const { instructions } = JSON.parse(readFileSync(file, 'utf8'));
    return typeof instructions === 'string' ? instructions.slice(0, MAX_INSTRUCTIONS) : '';
  } catch {
    return '';
  }
}

export function saveInstructions(text, file = SETTINGS_FILE) {
  if (typeof text !== 'string' || text.length > MAX_INSTRUCTIONS) throw new Error('Instructions: 4000 characters at most');
  // Rewrites a damaged file with the levels in force: read only
  saveAiSettings({}, file);
  writePrivate(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), instructions: text.trim() }, null, 2)}\n`);
}

export const USAGE_FILE = path.join(HOME, 'usage.json');
export const USAGE_DAYS_KEPT = 90;
export const dayOf = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
export const daysAgo = (now, n) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));

export function readUsageStore(file = USAGE_FILE) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

export function pruneByDay(map, oldest) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
  return Object.fromEntries(Object.entries(map).filter(([day, v]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day > oldest && v && typeof v === 'object' && !Array.isArray(v)));
}

function readUsageDays(file) {
  const { days } = readUsageStore(file);
  return days && typeof days === 'object' && !Array.isArray(days) ? days : {};
}

/** Counts one message and the changes it made. No text is kept. */
export function recordUsage(agent, changes, file = USAGE_FILE, now = new Date()) {
  const oldest = daysAgo(now, USAGE_DAYS_KEPT);
  const store = readUsageStore(file);
  const days = pruneByDay(store.days, oldest);
  const today = (days[dayOf(now)] ??= {});
  const before = today[agent] ?? { messages: 0, changes: 0 };
  today[agent] = { messages: before.messages + 1, changes: before.changes + changes };
  const next = { version: 1, days };
  for (const key of ['features', 'timings', 'errors']) {
    const kept = pruneByDay(store[key], oldest);
    if (Object.keys(kept).length) next[key] = kept;
  }
  writePrivate(file, `${JSON.stringify(next)}\n`);
}

/** { agent: { messages, changes } } over the last days, today included. */
export function readUsage(count = 7, file = USAGE_FILE, now = new Date()) {
  const oldest = daysAgo(now, count);
  const total = {};
  for (const [day, agents] of Object.entries(readUsageDays(file))) {
    if (day <= oldest) continue;
    for (const [agent, entry] of Object.entries(agents)) {
      if (!entry || typeof entry !== 'object') continue;
      const sum = (total[agent] ??= { messages: 0, changes: 0 });
      sum.messages += Number(entry.messages) || 0;
      sum.changes += Number(entry.changes) || 0;
    }
  }
  return total;
}
