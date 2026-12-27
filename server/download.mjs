// Downloads one file whose size and content are known in advance. Another file is refused and erased.
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, openSync, renameSync, rmSync, writeSync } from 'node:fs';
import path from 'node:path';

const STALLED_MS = 60_000;
const problem = (code, message = code) => Object.assign(new Error(message), { code });

/** The code of the error: stalled, network, checksum or disk. `abort` stops it with a reason of its own */
export async function downloadFile({ url, to, size, sha256, abort, onBytes = () => {} }) {
  let got = 0;
  const part = `${to}.${randomBytes(12).toString('hex')}.part`;
  let created = false;
  let out;
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => abort.abort(problem('stalled')), STALLED_MS);
  };
  const disk = (work) => {
    try {
      return work();
    } catch (err) {
      throw problem('disk', err.message);
    }
  };
  try {
    alive();
    // Nothing about the user or the app goes with this request
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok || !res.body) throw problem('network');
    const hash = createHash('sha256');
    disk(() => mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 }));
    out = disk(() => openSync(part, 'wx', 0o600));
    created = true;
    for await (const chunk of res.body) {
      alive();
      got += chunk.length;
      onBytes(chunk.length);
      if (got > size) throw problem('checksum');
      hash.update(chunk);
      disk(() => { for (let at = 0; at < chunk.length;) at += writeSync(out, chunk, at); });
    }
    if (got !== size || hash.digest('hex') !== sha256) throw problem('checksum');
    abort.signal.throwIfAborted();
    closeSync(out);
    out = undefined;
    disk(() => renameSync(part, to));
  } finally {
    clearTimeout(timer);
    if (out !== undefined) closeSync(out);
    if (created) rmSync(part, { force: true });
  }
}
