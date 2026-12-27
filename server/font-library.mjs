// Downloads the fonts of `font-catalog.mjs` into the folder of BIRT Studio, where the daemon looks for them. Nothing else can be
// asked for, and a file that is not exactly the one expected is never kept.
import { checkStore } from './studio-home.mjs';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, renameSync, rmSync, lstatSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FONT_CATALOG, FONT_SOURCE } from './font-catalog.mjs';

const TIME_FOR_ONE_FILE = 90_000;

const problem = (code, message) => Object.assign(new Error(message), { code });

async function download(url, size, sha256, get) {
  let body;
  try {
    const res = await get(url, { redirect: 'error', signal: AbortSignal.timeout(TIME_FOR_ONE_FILE) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parts = [];
    let read = 0;
    for await (const part of res.body) {
      read += part.length;
      if (read > size) break;
      parts.push(part);
    }
    body = read === size ? Buffer.concat(parts) : null;
  } catch (err) {
    throw problem('FONT_OFFLINE', `Font not downloaded: ${err.message}`);
  }
  if (!body || createHash('sha256').update(body).digest('hex') !== sha256) throw problem('FONT_CHANGED', `Not the expected file: ${path.basename(url)}`);
  return body;
}

/** `refresh` tells the daemon that the folder changed. It answers false when the daemon cannot read it before its next start. */
export function createFontLibrary({ home, refresh, get = fetch, source = process.env.BIRT_FONT_SOURCE || FONT_SOURCE }) {
  const folder = path.join(home, 'fonts');
  const fontOf = (id) => {
    const font = FONT_CATALOG.find((f) => f.id === id);
    if (!font) throw problem('FONT_UNKNOWN', 'Unknown font');
    return font;
  };
  const allFiles = (font) => [...font.files.map(([name, , , size, sha]) => [name, size, sha]), font.licenseFile];
  const isInstalled = (font) => {
    const dir = path.join(checkStore(folder), font.id);
    return lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() === true && allFiles(font).every(([name, size]) => {
      const file = lstatSync(path.join(dir, name), { throwIfNoEntry: false });
      return file?.isFile() && file.size === size;
    });
  };

  // One at a time: two clicks must not write the same folder
  let last = Promise.resolve();
  const inTurn = (work) => {
    const mine = last.then(work);
    last = mine.catch(() => {});
    return mine;
  };

  return {
    list: () => ({
      folder,
      fonts: FONT_CATALOG.map((font) => ({
        id: font.id, family: font.family, designer: font.designer, kind: font.kind, license: font.license,
        page: `https://fonts.google.com/specimen/${font.family.replaceAll(' ', '+')}`,
        bytes: allFiles(font).reduce((sum, [, size]) => sum + size, 0),
        installed: isInstalled(font),
        files: font.files.map(([name, weight, style]) => ({ name, weight, style })),
      })),
    }),
    install: (id) => inTurn(async () => {
      const font = fontOf(id);
      if (!isInstalled(font)) {
        const files = [];
        for (const [name, size, sha] of allFiles(font)) files.push([name, await download(`${source}${font.id}/${name}`, size, sha, get)]);
        mkdirSync(checkStore(folder), { recursive: true, mode: 0o700 });
        // Beside the folder the daemon reads: it never sees half a font
        const next = mkdtempSync(path.join(home, 'font-'));
        try {
          for (const [name, body] of files) writeFileSync(path.join(next, name), body, { mode: 0o600 });
          rmSync(path.join(folder, font.id), { recursive: true, force: true });
          renameSync(next, path.join(folder, font.id));
        } finally {
          rmSync(next, { recursive: true, force: true });
        }
      }
      return { ready: await refresh() };
    }),
    remove: (id) => inTurn(async () => {
      rmSync(path.join(checkStore(folder), fontOf(id).id), { recursive: true, force: true });
      return { ready: await refresh() };
    }),
    /** The place of one file for the browser, or null */
    fileOf(id, name) {
      const font = FONT_CATALOG.find((f) => f.id === id);
      return font && font.files.some(([file]) => file === name) && isInstalled(font) ? path.join(folder, font.id, name) : null;
    },
  };
}
