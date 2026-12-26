// The approved frog must stay the same everywhere: icons, page and chat
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (file) => readFileSync(path.join(root, file));
const text = (file) => read(file).toString('utf8');

test('the page and the start window use the approved drawings', () => {
  assert.equal(text('web/public/favicon.svg'), text('docs/design/icon/final/birt-studio-small.svg'));
  assert.equal(text('desktop/start/icon.svg'), text('docs/design/icon/final/birt-studio.svg'));
});

test('the page and the start window show the same splash', () => {
  const part = (file, start, end) => text(file).split(start)[1].split(end)[0];
  for (const [start, end] of [['<svg class="splash-frog"', '</svg>'], ['/* Birtie watches', '@media (prefers-reduced-motion']]) {
    assert.equal(part('web/index.html', start, end), part('desktop/start/index.html', start, end));
  }
  // The server only allows the page to run its own files
  assert.doesNotMatch(text('web/index.html'), /<script(?![^>]* src=)/);
});

test('the Windows icon has every size, and the installer uses it', () => {
  const ico = read('desktop/src-tauri/icons/icon.ico');
  const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + 16 * i] || 256);
  assert.deepEqual(sizes.sort((a, b) => a - b), [16, 24, 32, 48, 64, 256]);
  const { nsis } = JSON.parse(text('desktop/src-tauri/tauri.conf.json')).bundle.windows;
  assert.equal(nsis.installerIcon, 'icons/icon.ico');
  assert.equal(nsis.uninstallerIcon, 'icons/icon.ico');
});

test('the Mac icon is whole', () => {
  const icns = read('desktop/src-tauri/icons/icon.icns');
  assert.equal(icns.toString('latin1', 0, 4), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length);
});

test('the frog of the chat has the shapes of the approved drawing', () => {
  const drawn = text('docs/design/icon/peek/chat-frog.svg');
  const frog = text('web/src/lib/mascot-draw.ts');
  const paths = [...drawn.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(paths.length, 2);
  for (const d of paths) assert.ok(frog.includes(d), d);
  for (const [, cx, cy, r] of drawn.matchAll(/<circle cx="(\d+)" cy="(\d+)" r="(\d+)"/g)) {
    assert.ok(frog.includes(`x: ${cx}, y: ${cy}, r: ${r}`) || frog.includes(`cx="${cx}" cy="${cy}" r="${r}"`), `${cx} ${cy} ${r}`);
  }
});
