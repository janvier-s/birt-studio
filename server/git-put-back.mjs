// Receiving can stop in the middle: a closed folder, a full disk. This looks before, puts back what Git had changed, and knows
// at the next Receive what could not be put back. A file is touched only when it holds exactly what Git was putting there, or the
// beginning of it (what a full disk leaves), or when it is missing because Git was replacing it: all of it is still in Git.
import { accessSync, closeSync, constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readlinkSync, readSync, renameSync, rmdirSync, rmSync, statfsSync, symlinkSync, unlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contentOnDisk } from './git-changes.mjs';
import { HOME, writePrivate } from './studio-home.mjs';
import { EXACT } from './versions.mjs';

export const NO_FILE = '000000';
const UNFINISHED = path.join(HOME, 'unfinished-receives.json');

const infoOf = (file) => {
  try {
    return lstatSync(file, { bigint: true, throwIfNoEntry: false }) ?? null;
  } catch {
    return null; // Under a file: nothing is there
  }
};
const stateOf = (info) => (info ? [info.dev, info.ino, info.mode, info.size, info.mtimeNs, info.ctimeNs].join(' ') : null);

/** All the folders above these names, the deepest first, from the root of the repository */
const foldersOf = (names) => {
  const found = new Set();
  for (const name of names) for (let dir = path.posix.dirname(name); dir !== '.'; dir = path.posix.dirname(dir)) found.add(dir);
  return [...found].sort((a, b) => b.length - a.length);
};

/** The folders and the files that cannot be written, from the root, for these names. '.' is the root. */
export function closedAmong(root, names) {
  const closed = new Set();
  const looked = new Set();
  for (const name of names) {
    let dir = path.posix.dirname(name);
    while (dir !== '.' && !infoOf(path.join(root, dir))?.isDirectory()) dir = path.posix.dirname(dir);
    if (!looked.has(dir)) {
      looked.add(dir);
      try {
        accessSync(path.join(root, dir), constants.W_OK | constants.X_OK);
      } catch {
        closed.add(dir);
      }
    }
    try {
      accessSync(path.join(root, name), constants.W_OK);
    } catch (err) {
      // Locked. One that is only for reading (EACCES) can be replaced: its folder decides
      if (err.code === 'EPERM') closed.add(name);
    }
  }
  return [...closed].sort();
}

/** Whether this many more bytes fit on the disk */
export function hasRoom(root, bytes) {
  try {
    const { bavail, bsize } = statfsSync(root);
    return bytes <= bavail * bsize;
  } catch {
    return true;
  }
}

/** Just before Git moves: what is at each name, and which folders are not there */
export const lookBefore = (root, names) => ({
  states: new Map(names.map((name) => [name, stateOf(infoOf(path.join(root, name)))])),
  absent: foldersOf(names).filter((dir) => !infoOf(path.join(root, dir))?.isDirectory()),
});

/**
 * Writes these files of a commit in `folder`, as Git would in the repository, filters too. `run`: Git with the setup of the user.
 * Gives the answer of the first command that failed, or null.
 */
export async function writeApart({ gitDir, commit, names, folder, run }) {
  const files = path.join(folder, 'files');
  mkdirSync(files, { recursive: true });
  const env = { GIT_INDEX_FILE: path.join(folder, 'index') };
  const apart = [`--git-dir=${gitDir}`, `--work-tree=${files}`, ...EXACT, ...[`core.hooksPath=${os.devNull}`, 'core.fsmonitor=false', 'core.splitIndex=false', 'core.sparseCheckout=false', 'index.sparse=false'].flatMap((one) => ['-c', one])];
  for (const [args, input] of [[['read-tree', commit]], [['checkout-index', '--force', '-z', '--stdin'], names.map((name) => `${name}\0`).join('')]]) {
    const done = await run([...apart, ...args], { env, input });
    if (done.code !== 0) return done;
  }
  return null;
}

const isRunnable = (info) => Boolean(info?.isFile() && info.mode & 0o100n);
/** The very same file: content, kind, and whether it can be run */
async function isSame(file, model) {
  const [here, there] = await Promise.all([file, model].map((one) => contentOnDisk(one, 'sha1', { fresh: true }).catch(() => undefined)));
  return Boolean(here && there) && here.mark === there.mark && here.link === there.link && isRunnable(infoOf(file)) === isRunnable(infoOf(model));
}

/** Whether this file is the beginning of the model, and no more: Git was stopped while it wrote it */
function isBeginning(file, model) {
  const [here, there] = [file, model].map(infoOf);
  if (!here?.isFile() || !there?.isFile() || here.size >= there.size) return false;
  const pieces = [Buffer.alloc(256 * 1024), Buffer.alloc(256 * 1024)];
  const open = [];
  try {
    for (const one of [file, model]) open.push(openSync(one, 'r'));
    for (;;) {
      const length = readSync(open[0], pieces[0], 0, pieces[0].length, null);
      if (!length) return true;
      for (let read = 0, more; read < length; read += more) if (!(more = readSync(open[1], pieces[1], read, length - read, null))) return false;
      if (pieces[0].compare(pieces[1], 0, length, 0, length)) return false;
    }
  } catch {
    return false;
  } finally {
    open.forEach((one) => closeSync(one));
  }
}

/** In one step: a file is never half there */
function putThere(model, file) {
  const next = path.join(path.dirname(file), `.birt-${process.pid}-${Math.random().toString(36).slice(2)}`);
  try {
    if (infoOf(model).isSymbolicLink()) symlinkSync(readlinkSync(model), next);
    else copyFileSync(model, next, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
    renameSync(next, file);
  } finally {
    rmSync(next, { force: true });
  }
}

/**
 * Puts these files back as in `head`, after Git stopped on its way to `target`. `files`: Map of name -> { oldMode, mode }.
 * `before`: from `lookBefore`, or null when it is not known any more. Gives { left, others }: those of Git that could not be put
 * back, and those that hold something else, that nothing here touches.
 */
export async function putBack({ root, gitDir, head, target, files, before, run }) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'birt-git-'));
  const [left, others] = [new Set(), new Set()];
  try {
    const isIn = (side) => (name) => files.get(name)[side] !== NO_FILE;
    const place = (name) => path.join(root, name);
    // What nobody touched since is as before
    const touched = [...files.keys()].filter((name) => !before || stateOf(infoOf(place(name))) !== before.states.get(name));
    const write = async (commit, side) => {
      const at = path.join(folder, side);
      const names = touched.filter(isIn(side));
      const all = (some, to) => writeApart({ gitDir, commit, names: some, folder: to, run }).catch(() => null);
      if (names.length) await all(names, at);
      // One that fails takes the others with it
      const missing = names.filter((name) => !infoOf(path.join(at, 'files', name)));
      for (const name of missing.length > 1 ? missing.slice(0, 200) : []) await all([name], at);
      return (name) => path.join(at, 'files', name);
    };
    const [arriving, old] = [await write(target, 'mode'), await write(head, 'oldMode')];
    const isOfGit = async (name) => isIn('mode')(name) && (await isSame(place(name), arriving(name)) || isBeginning(place(name), arriving(name)));

    for (const name of touched.filter((one) => !isIn('oldMode')(one))) {
      if (!infoOf(place(name))) continue;
      if (!(await isOfGit(name))) {
        // Still the folder that this file would have replaced
        if (!infoOf(place(name)).isDirectory()) others.add(name);
        continue;
      }
      try {
        unlinkSync(place(name));
      } catch {
        left.add(name);
      }
    }
    for (const dir of before?.absent ?? foldersOf(touched.filter((one) => !isIn('oldMode')(one)))) {
      try {
        rmdirSync(place(dir)); // Only an empty one goes
      } catch { /* Something is in it */ }
    }
    const missing = [];
    for (const name of touched.filter(isIn('oldMode'))) {
      if (await isSame(place(name), old(name))) continue;
      if (infoOf(place(name))) {
        if (!(await isOfGit(name))) {
          others.add(name);
          continue;
        }
        // All of Git goes first: on a full disk, this is the room for what was there. Not without the old content at hand
        try {
          if (infoOf(old(name))) unlinkSync(place(name));
        } catch { /* Said below */ }
      }
      missing.push(name);
    }
    for (const name of missing) {
      try {
        mkdirSync(path.dirname(place(name)), { recursive: true });
        putThere(old(name), place(name));
      } catch {
        left.add(name);
      }
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  return { left: [...left].sort(), others: [...others].sort() };
}

// ---- What could not be put back ----

const readAll = () => {
  try {
    const all = JSON.parse(readFileSync(UNFINISHED, 'utf8'));
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
};

/** { head, target, names } of the last Receive that left files of Git in this repository, or null */
export const unfinishedIn = (root) => {
  const all = readAll();
  return Object.hasOwn(all, root) ? all[root] : null;
};

/** `one`: null when nothing is left */
export function keepUnfinished(root, one) {
  const { [root]: old, ...all } = readAll();
  if (one || old) writePrivate(UNFINISHED, `${JSON.stringify(one ? { ...all, [root]: one } : all, null, 2)}\n`);
}
