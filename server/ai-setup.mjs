// The AI for someone who has nothing installed: BIRT Studio puts OpenCode in its own folder, without administrator
// rights. Without an account, OpenCode runs its free models only.
import { execFile } from 'node:child_process';
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { LOCKS } from './ai-locks.mjs';
import { downloadFile } from './download.mjs';

/** The version whose lock was tested (see ai-locks.mjs): both change together, with the numbers given by GitHub */
export const VERSION = '2.6.6';
const FILES = {
  // "baseline" also runs on older processors
  'win32-x64': ['opencode-windows-x64-baseline.zip', 131844369, '54bb4740b05b2be103e7dfaea15add8069a36eeffd4c3fbb940a69c2f1a0fa15'],
  'win32-arm64': ['opencode-windows-arm64.zip', 124509692, 'e8bab42cbbb97230f08eb6cb62929037c15d41286f12b82a0b2efae314f61bbf'],
  'darwin-arm64': ['opencode-darwin-arm64.zip', 114364389, 'bb743972e90a818371c432e7076646b7fb2872b94c8b3ebd31717de4c636253d'],
  'darwin-x64': ['opencode-darwin-x64-baseline.zip', 114622696, '49824b8285542ca3fa1650b0292ac67cc907b7b8371fa81c910281db9573043f'],
};
const SOURCE = `https://github.com/anomalyco/opencode/releases/download/v${VERSION}`;

/** Free models whose provider keeps nothing and trains on nothing, by the page of OpenCode read on 2026-12-26 */
export const PRIVATE_FREE = ['opencode/deepseek-v4.1-flash-free', 'opencode/hy4-flash-free'];

export function createSetup({ folder, source = SOURCE, files = FILES, system = `${process.platform}-${process.arch}`, ready = async () => {} }) {
  const [file, size, sha256] = files[system] ?? [];
  const windows = system.startsWith('win32');
  const home = path.join(folder, `opencode-${VERSION}`);
  const program = path.join(home, windows ? 'opencode.exe' : 'opencode');
  const isThere = () => Boolean(lstatSync(home, { throwIfNoEntry: false })?.isDirectory() &&
    lstatSync(program, { throwIfNoEntry: false })?.isFile());
  let job = null;
  let failed = null;

  const state = () => ({ possible: Boolean(file) && LOCKS.opencode.tested === VERSION, size, installed: isThere(), ...(job && { done: job.done, step: job.step }), ...(failed && { problem: failed }) });

  function unpack(archive, into) {
    const tar = windows ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar';
    return new Promise((resolve, reject) => {
      execFile(tar, ['-xf', archive, '-C', into], { windowsHide: true, timeout: 120_000 }, (err) => (err ? reject(Object.assign(err, { code: 'disk' })) : resolve()));
    });
  }

  /** Answers at once: the page follows it with `state`. The promise is for the tests. */
  function install() {
    if (job) return job.end;
    if (!state().possible) return Promise.resolve();
    const abort = new AbortController();
    failed = null;
    const own = { done: 0, step: 'download', stop: () => abort.abort(Object.assign(new Error('stopped'), { code: 'stopped' })) };
    job = own;
    let staging;
    own.end = (async () => {
      if (!isThere()) {
        mkdirSync(folder, { recursive: true, mode: 0o700 });
        staging = mkdtempSync(path.join(folder, 'install-'));
        const archive = path.join(staging, file);
        const next = path.join(staging, 'unpacked');
        await downloadFile({ url: `${source}/${file}`, to: archive, size, sha256, abort, onBytes: (n) => { own.done += n; } });
        own.step = 'unpack';
        mkdirSync(next, { recursive: true, mode: 0o700 });
        await unpack(archive, next);
        abort.signal.throwIfAborted();
        if (!windows) chmodSync(path.join(next, 'opencode'), 0o755);
        rmSync(home, { recursive: true, force: true });
        renameSync(next, home);
      }
      own.step = 'models';
      await ready();
    })()
      .catch((err) => {
        const code = abort.signal.reason?.code ?? err.code;
        if (code !== 'stopped') failed = ['checksum', 'disk', 'stalled'].includes(code) ? code : 'network';
      })
      .finally(() => {
        if (staging) rmSync(staging, { recursive: true, force: true, maxRetries: 5 });
        job = null;
      });
    return own.end;
  }

  return { state, install, stop: () => job?.stop(), program: () => (isThere() ? program : null) };
}
