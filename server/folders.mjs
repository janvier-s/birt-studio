// The folders of this computer, for "Parcourir" in the save as window. Names only: never the files, never their content.
import { readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

/** What the user typed, as a whole path: "~" is their own folder. A relative path has no meaning here. */
export function wholePath(typed, home = homedir()) {
  const dir = String(typed ?? '').trim();
  if (!dir || dir === '~') return home;
  if (/^~[\\/]/.test(dir)) return path.join(home, dir.slice(2));
  return path.isAbsolute(dir) ? path.normalize(dir) : null;
}

const isFolder = (file) => stat(file).then((s) => s.isDirectory(), () => false);

/** The drives of Windows, shown above C:\ */
async function drives() {
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((l) => `${l}:\\`);
  const there = await Promise.all(letters.map(isFolder));
  return letters.filter((_, i) => there[i]);
}

/** { dir, parent, folders }. A folder that does not exist gives the closest one above it that does. */
export async function listFolders(typed, home = homedir()) {
  let dir = wholePath(typed, home) ?? home;
  while (!(await isFolder(dir)) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  const entries = await readdir(dir, { withFileTypes: true });
  const kept = await Promise.all(
    entries
      .filter((e) => !/^[.$]/.test(e.name))
      .map(async (e) => (e.isDirectory() || (e.isSymbolicLink() && (await isFolder(path.join(dir, e.name)))) ? e.name : null)),
  );
  const up = path.dirname(dir);
  return {
    dir,
    parent: up === dir ? null : up,
    folders: kept.filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })).map((name) => ({ name, path: path.join(dir, name) })),
    drives: up === dir && process.platform === 'win32' ? await drives() : [],
  };
}

/** Answers GET /api/folders?dir=. False for any other address. */
export function folderRoutes({ sendJson }) {
  return async function handle(req, res, url) {
    if (url.pathname !== '/api/folders') return false;
    if (req.method !== 'GET') sendJson(res, 405, { ok: false, error: 'GET only' });
    else {
      try {
        sendJson(res, 200, { ok: true, ...(await listFolders(url.searchParams.get('dir'))) });
      } catch (err) {
        sendJson(res, 400, { ok: false, code: err.code, error: err.message });
      }
    }
    return true;
  };
}
