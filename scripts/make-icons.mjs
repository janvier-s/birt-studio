// Makes every icon of the app from the approved drawings in docs/design/icon/final:
//   node scripts/make-icons.mjs
// 16, 24 and 32 pixels use the small drawing, which stays readable; the rest uses the large one.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const drawings = path.join(root, 'docs/design/icon/final');
const icons = path.join(root, 'desktop/src-tauri/icons');
const LARGE = path.join(drawings, 'birt-studio.svg');
const SMALL = path.join(drawings, 'birt-studio-small.svg');
const work = mkdtempSync(path.join(tmpdir(), 'birt-icons-'));

function tauriIcon(svg, name) {
  const out = path.join(work, name);
  const done = spawnSync('npx', ['tauri', 'icon', svg, '-o', out], { cwd: path.join(root, 'desktop'), encoding: 'utf8' });
  if (done.status !== 0) throw new Error(done.stderr || done.stdout);
  return (file) => readFileSync(path.join(out, file));
}

/** The pictures of a Windows .ico, by size */
function readIco(file) {
  return new Map(Array.from({ length: file.readUInt16LE(4) }, (_, i) => {
    const entry = file.subarray(6 + 16 * i, 22 + 16 * i);
    const start = entry.readUInt32LE(12);
    return [entry[0] || 256, { entry, data: file.subarray(start, start + entry.readUInt32LE(8)) }];
  }));
}

function writeIco(pictures) {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let start = 6 + 16 * pictures.length;
  const entries = pictures.map(({ entry, data }) => {
    const copy = Buffer.from(entry);
    copy.writeUInt32LE(start, 12);
    start += data.length;
    return copy;
  });
  return Buffer.concat([head, ...entries, ...pictures.map((p) => p.data)]);
}

/** The pictures of a Mac .icns, by kind */
function readIcns(file) {
  const parts = new Map();
  for (let at = 8; at < file.length; at += file.readUInt32BE(at + 4)) {
    parts.set(file.toString('latin1', at, at + 4), file.subarray(at, at + file.readUInt32BE(at + 4)));
  }
  return parts;
}

function writeIcns(parts) {
  const body = Buffer.concat(parts);
  const head = Buffer.from('icns\0\0\0\0', 'latin1');
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

try {
  const large = tauriIcon(LARGE, 'large');
  const small = tauriIcon(SMALL, 'small');

  const ico = { large: readIco(large('icon.ico')), small: readIco(small('icon.ico')) };
  // Tauri gives the first picture to the window: Windows makes the taskbar icon from it
  writeFileSync(path.join(icons, 'icon.ico'), writeIco([32, 16, 24, 48, 64, 256].map((size) => ico[size <= 32 ? 'small' : 'large'].get(size))));

  // 16 pixels, 16 on a sharp screen, and 32
  const SMALL_KINDS = new Set(['is32', 's8mk', 'ic11', 'il32', 'l8mk']);
  const icns = { large: readIcns(large('icon.icns')), small: readIcns(small('icon.icns')) };
  writeFileSync(path.join(icons, 'icon.icns'), writeIcns([...icns.large.keys()].map((kind) => icns[SMALL_KINDS.has(kind) ? 'small' : 'large'].get(kind))));

  writeFileSync(path.join(icons, '32x32.png'), small('32x32.png'));
  for (const file of ['64x64.png', '128x128.png', '128x128@2x.png', 'icon.png']) writeFileSync(path.join(icons, file), large(file));

  copyFileSync(SMALL, path.join(root, 'web/public/favicon.svg'));
  copyFileSync(LARGE, path.join(root, 'desktop/start/icon.svg'));
  console.log('Icons made.');
} finally {
  rmSync(work, { recursive: true, force: true });
}
