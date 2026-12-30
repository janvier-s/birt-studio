// What a request brings, with a limit on its size.
import { FileRefusal } from './attachments.mjs';

/** A number of bytes from the environment. Anything else than a positive whole number leaves the usual limit in place */
export function byteLimit(name, usual, env = process.env) {
  const text = String(env[name] ?? '').trim();
  return /^[1-9]\d{0,9}$/.test(text) ? Number(text) : usual;
}

/** For a request that has no smaller limit of its own. The daemon has the same (Limits.java) */
export const MAX_BODY_BYTES = byteLimit('BIRT_MAX_BODY_BYTES', 50 * 1024 * 1024);
/** The largest file the daemon makes from a report: such a PDF can come back to be opened */
export const MAX_RENDER_BYTES = byteLimit('BIRT_MAX_RENDER_BYTES', 100 * 1024 * 1024);

export async function readBody(req, max = MAX_BODY_BYTES) {
  let chunks = [];
  let size = 0;
  let tooLarge = Number(req.headers['content-length']) > max;
  // Read to its end but not kept, so that the caller gets the answer. Node stops a request that lasts too long
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) tooLarge = true;
    if (tooLarge) chunks = [];
    else chunks.push(chunk);
  }
  if (tooLarge) throw new FileRefusal('size', 413);
  return Buffer.concat(chunks);
}
