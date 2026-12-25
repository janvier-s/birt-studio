// Before/after snapshots of a git working tree for the Developer mode.
// Uses a throwaway git index and object store, so the user's index, stash and
// history are never touched. Rollback targets the state right before the AI turn
// (uncommitted and untracked work included), not HEAD.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';

const RUN_IGNORED = 'server/node_modules';
const run = promisify(execFile);

async function git(root, args, env = {}) {
  const { stdout } = await run('git', args, {
    cwd: root,
    env: { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
  });
  return stdout;
}

export async function takeSnapshot(root) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'birt-studio-snap-'));
  try {
    const objects = path.resolve(root, (await git(root, ['rev-parse', '--git-path', 'objects'])).trim());
    const env = {
      GIT_INDEX_FILE: path.join(dir, 'index'),
      GIT_OBJECT_DIRECTORY: dir,
      GIT_ALTERNATE_OBJECT_DIRECTORIES: objects,
    };
    await git(root, ['add', '-A', '.'], env);
    // Git ignores it, but the server runs it: a change there must show too
    if (existsSync(path.join(root, RUN_IGNORED))) await git(root, ['add', '-A', '-f', RUN_IGNORED], env);
    const tree = (await git(root, ['write-tree'], env)).trim();
    return { root, dir, tree, objects };
  } catch (err) {
    await rm(dir, { recursive: true, force: true });
    throw err;
  }
}

export async function disposeSnapshot(snap) {
  if (snap) await rm(snap.dir, { recursive: true, force: true });
}

// Environment able to read objects from both snapshots
function readEnv(a, b) {
  return {
    GIT_OBJECT_DIRECTORY: a.dir,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: [b.dir, a.objects].join(path.delimiter),
  };
}

export async function diffSnapshots(a, b) {
  const env = readEnv(a, b);
  const base = ['diff-tree', '-r', '-z', '--no-renames'];
  const names = (await git(a.root, [...base, '--name-status', a.tree, b.tree], env)).split('\0').filter(Boolean);
  const stats = new Map();
  for (const line of (await git(a.root, [...base, '--numstat', a.tree, b.tree], env)).split('\0').filter(Boolean)) {
    const [additions, deletions, file] = line.split('\t');
    stats.set(file, { additions: Number(additions) || 0, deletions: Number(deletions) || 0 });
  }
  const files = [];
  for (let i = 0; i < names.length; i += 2) {
    files.push({ status: names[i], path: names[i + 1], ...stats.get(names[i + 1]) });
  }
  return files;
}

// Restores files changed between `before` and `after`. A file modified again since
// `after` is left alone and returned in `conflicts`.
export async function rollbackSnapshot(before, after, only = null) {
  const now = await takeSnapshot(before.root);
  const index = path.join(before.dir, 'rollback-index');
  try {
    const editedSince = new Set((await diffSnapshots(after, now)).map((f) => f.path));
    const wanted = only ? new Set(only) : null;
    const changed = (await diffSnapshots(before, after)).filter((f) => !wanted || wanted.has(f.path));
    const conflicts = changed.filter((f) => editedSince.has(f.path)).map((f) => f.path);
    const todo = changed.filter((f) => !editedSince.has(f.path));

    const checkout = todo.filter((f) => f.status !== 'A').map((f) => f.path);
    if (checkout.length > 0) {
      const env = { ...readEnv(before, after), GIT_INDEX_FILE: index };
      await git(before.root, ['read-tree', before.tree], env);
      await git(before.root, ['checkout-index', '-f', '--', ...checkout], env);
    }
    for (const f of todo.filter((x) => x.status === 'A')) {
      await rm(path.join(before.root, f.path), { force: true });
    }
    return { restored: todo.map((f) => f.path), conflicts };
  } finally {
    await rm(index, { force: true });
    await disposeSnapshot(now);
  }
}
