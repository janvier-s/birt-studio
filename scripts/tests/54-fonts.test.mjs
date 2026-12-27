import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { FONT_CATALOG, FONT_SOURCE } from '../../server/font-catalog.mjs';
import { createFontLibrary } from '../../server/font-library.mjs';
import { FONT_SAMPLES } from '../../web/src/lib/font-samples.ts';
import { ENGLISH_SAMPLES, FONT_TITLES } from '../../web/src/lib/font-titles.ts';

const BARCODE = 'librebarcode39text';
const FIXTURES = path.join(ROOT_DIR, 'scripts/tests/fixtures');

const report = (font) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
    <property name="units">in</property>
    <page-setup><simple-master-page name="Page" id="2"/></page-setup>
    <body><label id="7"><property name="fontFamily">"${font}"</property><text-property name="text">*ABC*</text-property></label></body>
</report>`;

/** The names of the fonts whose file is in the PDF */
function embeddedFonts(pdf) {
  let text = pdf.toString('latin1');
  for (const m of text.matchAll(/stream\r?\n/g)) {
    try {
      text += inflateSync(pdf.subarray(m.index + m[0].length)).toString('latin1');
    } catch {
      // Not a compressed part
    }
  }
  return text.includes('/FontFile2') ? [...text.matchAll(/\/FontName\s*\/([\w+-]+)/g)].map((m) => m[1]) : [];
}

test('the list: pinned files from one place, free licences, a sample of each', () => {
  assert.match(FONT_SOURCE, /^https:\/\/raw\.githubusercontent\.com\/google\/fonts\/[0-9a-f]{40}\/ofl\/$/);
  for (const font of FONT_CATALOG) {
    assert.ok(['OFL-1.1', 'Apache-2.0'].includes(font.license), font.id);
    assert.ok(FONT_SAMPLES[font.id], `sample of ${font.id}`);
    // After a new font in the catalogue: uv run scripts/draw-font-titles.py
    assert.ok((FONT_TITLES[font.id] && ENGLISH_SAMPLES[font.id]) || font.kind === 'barcode', `name and English sample of ${font.id}`);
    for (const [name, , , size, sha] of font.files) assert.ok(/^[\w-]+\.ttf$/.test(name) && size > 0 && /^[0-9a-f]{64}$/.test(sha), name);
  }
});

describe('A download', () => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'birt-fonts-'));
  after(() => rmSync(home, { recursive: true, force: true }));
  const library = (get) => createFontLibrary({ home, get, refresh: async () => true, source: 'https://test/' });
  const nothingKept = (lib) => {
    assert.equal(lib.list().fonts.some((f) => f.installed), false);
    assert.deepEqual(readdirSync(home).filter((name) => name.startsWith('font-')), []);
  };

  test('refuses a file that is not the expected one, and keeps nothing', async () => {
    const good = readFileSync(path.join(FIXTURES, BARCODE, 'LibreBarcode39Text-Regular.ttf'));
    const changed = Buffer.from(good);
    changed[100] ^= 1;
    for (const body of [changed, Buffer.concat([good, good]), good.subarray(0, 50)]) {
      const lib = library(async () => new Response(body));
      await assert.rejects(lib.install(BARCODE), { code: 'FONT_CHANGED' });
      nothingKept(lib);
    }
  });
  test('says when the network is missing, and knows only its own list', async () => {
    const lib = library(async () => { throw new TypeError('fetch failed'); });
    await assert.rejects(lib.install(BARCODE), { code: 'FONT_OFFLINE' });
    for (const id of ['../../etc', 'arial', undefined]) await assert.rejects(lib.install(id), { code: 'FONT_UNKNOWN' });
    await assert.rejects(lib.remove('..'), { code: 'FONT_UNKNOWN' });
    assert.equal(lib.fileOf(BARCODE, '../../settings.json'), null);
    nothingKept(lib);
  });
});

describe('In the app', () => {
  let stack;
  let site;
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-fonts-'));
  before(async () => {
    site = http.createServer((req, res) => {
      const file = path.join(FIXTURES, req.url);
      res.writeHead(existsSync(file) ? 200 : 404);
      res.end(existsSync(file) ? readFileSync(file) : '');
    });
    await new Promise((done) => site.listen(4352, '127.0.0.1', done));
    stack = await startTestStack({ daemonPort: 4350, bridgePort: 4351, bridgeEnv: { BIRT_FONT_SOURCE: 'http://127.0.0.1:4352/' } });
    writeFileSync(path.join(dir, 'a.rptdesign'), report('Libre Barcode 39 Text'));
    await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: path.join(dir, 'a.rptdesign') } });
  });
  after(async () => {
    await stack?.stop();
    site?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const change = async (action, id = BARCODE) => {
    const res = await stack.bridgeFetch('/api/fonts/library', { method: 'POST', json: { action, id } });
    return { status: res.status, ...(await res.json()) };
  };
  const inMenus = async () => (await (await stack.bridgeFetch('/api/fonts')).json()).families.includes('Libre Barcode 39 Text');
  const fontsOfPdf = async () => {
    const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'PDF' } });
    assert.equal(res.status, 200);
    return embeddedFonts(Buffer.from(await res.arrayBuffer()));
  };
  const file = `/api/fonts/file/${BARCODE}/LibreBarcode39Text-Regular.ttf`;

  test('a font is added, printed and removed without a new start of the daemon', async () => {
    // First without it: BIRT remembers the fonts it did not find
    assert.equal(await inMenus(), false);
    assert.equal((await fontsOfPdf()).some((name) => name.includes('LibreBarcode')), false);
    assert.equal((await stack.bridgeFetch(file)).status, 404);

    const added = await change('install');
    assert.equal(added.ready, true);
    assert.equal(added.fonts.find((f) => f.id === BARCODE).installed, true);
    assert.equal(await inMenus(), true);
    assert.ok((await fontsOfPdf()).some((name) => /^[A-Z]{6}\+LibreBarcode39Text/.test(name)), 'embedded in the PDF');
    assert.ok(existsSync(path.join(added.folder, BARCODE, 'OFL.txt')), 'its licence is kept with it');
    const served = await stack.bridgeFetch(file);
    assert.equal(served.headers.get('content-type'), 'font/ttf');
    assert.equal((await served.arrayBuffer()).byteLength, readFileSync(path.join(FIXTURES, BARCODE, 'LibreBarcode39Text-Regular.ttf')).length);

    assert.equal((await change('remove')).ready, true);
    assert.equal(await inMenus(), false);
    assert.equal((await fontsOfPdf()).some((name) => name.includes('LibreBarcode')), false);
    assert.equal((await stack.bridgeFetch(file)).status, 404);
  });
  test('a font that cannot be downloaded says why', async () => {
    const answer = await change('install', 'lato');
    assert.deepEqual([answer.status, answer.code], [400, 'FONT_OFFLINE']);
  });
});
