// Files of BIRT Studio on this computer: the AI permissions, and the keys the programs use to recognise each other.
// Everything is readable by the user only.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

function writePrivate(file, text) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const next = `${file}.${process.pid}.tmp`;
  writeFileSync(next, text, { mode: 0o600 });
  chmodSync(next, 0o600);
  renameSync(next, file);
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

/** Browsers that were signed in. Only hashes are kept, so that a restart does not sign them out. */
export function pageSessions(port) {
  const file = path.join(RUN, `pages-${port}.json`);
  let hashes = [];
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (Array.isArray(saved)) hashes = saved.filter((h) => typeof h === 'string');
  } catch {
    // First start
  }
  return {
    add() {
      const cookie = newSecret();
      hashes = [...hashes, hashOf(cookie)].slice(-20);
      writePrivate(file, JSON.stringify(hashes));
      return cookie;
    },
    has: (cookie) => Boolean(cookie) && hashes.includes(hashOf(cookie)),
  };
}
