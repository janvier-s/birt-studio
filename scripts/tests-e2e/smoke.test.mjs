// Flows of the interface, in a real Chromium, against a private daemon and server. Run by scripts/test-e2e.sh.
// One app and one browser for all of them. Each flow has its own copy of the sample report and its own browser profile,
// so none depends on the one before. Any uncaught error of the page, any 5xx answer, or anything the policy of the page
// refuses to load, fails the flow.
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import axe from 'axe-core';

const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-e2e-')));
const workspace = path.join(dir, 'reports');
mkdirSync(workspace);
// Before the harness reads them. Nothing of the user is read: settings, keys, reports, agents
process.env.BIRT_STUDIO_HOME = path.join(dir, 'home');
process.env.BIRT_WORKSPACE_DIR = workspace;
const { ROOT_DIR, CLASSIC_MODELS_REPORT, startTestStack } = await import('../tests/_harness.mjs');
const { createLink } = await import('../../server/studio-home.mjs');

const HINT = 'cd scripts/tests-e2e && npm ci && npx playwright-core install chromium-headless-shell';
const playwright = await import('playwright-core').catch((err) => {
  if (err.code !== 'ERR_MODULE_NOT_FOUND') throw err;
});
const browser = await playwright?.chromium.launch().catch((err) => {
  if (!err.message.includes("Executable doesn't exist")) throw err;
});
const skip = browser ? false : `Playwright or its Chromium is not installed. ${HINT}`;
if (skip) console.error(`[e2e] SKIPPED: ${skip}`);

const TITLE = 29; // The label "Best Selling Product"
const PRODUCT = 49; // The label "Product", first column of the table
const REVENUE = 51; // The label "Revenue", second column
const RENDER_MS = 45_000; // Two seconds on a computer at rest, far more on a busy one
const CLIS = ['CODEX', 'ANTIGRAVITY', 'MISTRAL', 'COPILOT', 'OPENCODE', 'KILOCODE', 'FREEBUFF'];

let stack;
before(async () => {
  if (skip) return;
  const claude = path.join(dir, 'claude');
  writeFileSync(claude, `#!/bin/sh\nexec '${process.execPath}' '${path.join(ROOT_DIR, 'scripts/tests-e2e/_fake-chat-claude.mjs')}' "$@"\n`, { mode: 0o755 });
  stack = await startTestStack({
    daemonPort: 4611,
    bridgePort: 4610,
    bridgeEnv: { PATH: '/usr/bin:/bin', BIRT_AGENT_FOLDERS: '', BIRT_CLI_CLAUDE: claude, ...Object.fromEntries(CLIS.map((name) => [`BIRT_CLI_${name}`, '/usr/bin/false'])) },
  });
});
after(async () => {
  await browser?.close();
  await stack?.stop();
  rmSync(dir, { recursive: true, force: true });
});

function newReport(name) {
  const file = path.join(workspace, `${name}.rptdesign`);
  copyFileSync(CLASSIC_MODELS_REPORT, file);
  return file;
}

/** What each flow needs from the screen. The words are those of the French interface */
function screen(page) {
  const bar = page.getByRole('banner').first();
  const panel = (key) => page.locator(`[data-panel="${key}"]`);
  const app = {
    page,
    bar,
    panel,
    dialog: (name) => page.getByRole('dialog', { name }),
    button: (name) => bar.getByRole('button', { name }),
    save: bar.getByRole('button', { name: /^Enregistrer \(/ }),
    outline: (id) => page.locator(`[role="treeitem"][data-element-id="${id}"]`),
    element: (id) => panel('visual').locator(`[data-element-id="${id}"]:not([role="treeitem"])`),
    togglePanel: (name) => page.getByRole('navigation', { name: 'Panneaux' }).getByRole('button', { name, exact: true }).click(),
    async edit(id, text) {
      await app.element(id).dblclick();
      await app.element(id).locator('input').fill(text);
      await page.keyboard.press('Enter');
      await see(app.element(id), text);
    },
    async saved() {
      await page.keyboard.press('ControlOrMeta+s');
      await unsaved(app, false);
    },
    async render(format) {
      await bar.getByRole('button', { name: 'Options de l’aperçu' }).click();
      const choice = page.getByRole('menuitemcheckbox', { name: format, exact: true });
      if ((await choice.getAttribute('aria-checked')) === 'true') await page.keyboard.press('Escape');
      else await choice.click();
      await bar.getByRole('button', { name: /^Générer/ }).click();
    },
  };
  return app;
}

async function until(what, check, ms = 15_000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await check();
    if (last) return last;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Not in time: ${what}`);
}

/** The element is on screen with this text, and only this one */
async function see(locator, text) {
  let now;
  await until(`"${text}"`, async () => {
    now = await locator.innerText({ timeout: 1000 }).catch(() => null);
    return now?.trim() === text;
  }).catch((err) => { throw new Error(`${err.message}, the screen says "${now}"`); });
}
/** The orange dot, and the words that go with it for a screen reader */
async function unsaved(app, expected) {
  await until(expected ? 'the mark of unsaved changes' : 'no mark of unsaved changes', async () => {
    const said = (await app.save.getAttribute('aria-label')).includes('Modifications non enregistrées');
    return said === expected && (await app.save.locator('span.bg-orange-500').count()) === Number(expected);
  });
}

/** One flow: `open: false` starts with no report. `change`: gives another XML to the sample. `panels`: those on screen. `todo`: a known bug, which this flow shows. `restarts`: the engine is away for a moment. `refuses`: the policy of the page has something to refuse */
function flow(name, { open = true, legacy = false, change, panels = ['visual'], settings = {}, todo, restarts = false, refuses = false }, run) {
  test(name, { skip, todo, timeout: 120_000 }, async () => {
    const problems = [];
    const stored = { lang: 'fr', tours: '{"offered":true,"done":[]}', 'panels-v1': JSON.stringify(Object.fromEntries(panels.map((key) => [key, true]))), 'code-wrap': 'off', ...settings };
    const context = await browser.newContext({
      locale: 'fr-FR',
      viewport: { width: 1600, height: 1000 },
      reducedMotion: 'reduce',
      storageState: { cookies: [], origins: [{ origin: stack.bridgeUrl, localStorage: Object.entries(stored).map(([key, value]) => ({ name: `birt-studio-${key}`, value })) }] },
    });
    context.setDefaultTimeout(15_000);
    context.on('page', (page) => {
      // The code editor says so when it is closed while it still works
      page.on('pageerror', (err) => err.name !== 'Canceled' && problems.push(`Page error: ${err.stack ?? err.message}`));
      page.on('console', (said) => !refuses && /Content Security Policy/i.test(said.text()) && problems.push(`Refused: ${said.text()}`));
      page.on('response', (res) => res.status() >= 500 && !restarts && problems.push(`${res.status()} ${res.request().method()} ${res.url()}`));
    });
    const newPage = async () => {
      const page = await context.newPage();
      await page.goto(createLink(Number(new URL(stack.bridgeUrl).port)));
      return screen(page);
    };
    const report = newReport(name.replace(/\W+/g, '-'));
    let app;
    try {
      if (legacy) writeFileSync(report, readFileSync(report, 'utf8').replace('version="3.2.28"', 'version="3.2.15"'));
      if (change) writeFileSync(report, change(readFileSync(report, 'utf8')));
      if (open) {
        const res = await stack.daemonFetch('/api/open', { method: 'POST', json: { path: report } });
        assert.equal(res.status, 200, await res.text());
      }
      app = await newPage();
      if (open) await see(app.element(TITLE), 'Best Selling Product');
      await run({ app, report, newPage });
      assert.deepEqual(problems, []);
    } catch (err) {
      const picture = path.join(os.tmpdir(), `birt-e2e-failed-${name.split('.')[0]}.png`);
      const taken = await app?.page.screenshot({ path: picture }).then(() => true, () => false);
      if (taken) console.error(`[e2e] The screen when "${name}" failed: ${picture}`);
      for (const problem of problems) console.error(`[e2e] ${problem}`);
      throw err;
    } finally {
      await context.close();
    }
  });
}

flow('1. Open and inspect', { open: false }, async ({ app, report }) => {
  await app.page.getByRole('main').getByRole('button', { name: 'Ouvrir un BIRT' }).click();
  await app.dialog(/^Ouvrir un BIRT/).getByRole('button', { name: path.basename(report) }).click();
  await see(app.element(TITLE), 'Best Selling Product');
  await see(app.element(REVENUE), 'Revenue');
  assert.ok(await app.outline(23).isVisible(), 'the grid is in the Outline');

  await app.element(TITLE).click();
  await app.outline(TITLE).waitFor();
  await until('the label selected in the Outline', async () => (await app.outline(TITLE).getAttribute('aria-selected')) === 'true');
  // Properties, about this label
  await app.page.getByRole('textbox', { name: 'Bookmark', exact: true }).waitFor();
});

flow('2. Edit, undo, redo', {}, async ({ app }) => {
  await unsaved(app, false);
  await app.edit(TITLE, 'Edited title');
  await unsaved(app, true);
  await app.page.keyboard.press('ControlOrMeta+z');
  await see(app.element(TITLE), 'Best Selling Product');
  await unsaved(app, false);
  await app.page.keyboard.press('ControlOrMeta+Shift+z');
  await see(app.element(TITLE), 'Edited title');
  await unsaved(app, true);
});

flow('3. Save, then reload the page', {}, async ({ app, report }) => {
  await app.edit(TITLE, 'Saved title');
  await unsaved(app, true);
  assert.doesNotMatch(readFileSync(report, 'utf8'), /Saved title/);
  await app.saved();
  assert.match(readFileSync(report, 'utf8'), /Saved title/);
  await app.page.reload();
  await see(app.element(TITLE), 'Saved title');
  await unsaved(app, false);
});

flow('4. PDF and HTML preview', { panels: ['visual', 'preview'] }, async ({ app }) => {
  const preview = app.panel('preview');
  await app.render('PDF');
  await preview.locator('canvas').first().waitFor({ timeout: RENDER_MS });
  await until('a PDF page with something drawn on it', () => preview.locator('canvas').first().evaluate((canvas) => {
    if (!canvas.width || !canvas.height) return false;
    const pixels = new Uint32Array(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.buffer);
    return new Set(pixels).size > 20;
  }));
  await preview.getByText('Harbour Sailboat').first().waitFor({ state: 'attached' });

  await app.render('HTML');
  const html = preview.frameLocator('iframe');
  await html.getByText('Harbour Sailboat').waitFor({ timeout: RENDER_MS });
  await html.getByText('Revenue', { exact: true }).click();
  await until('the clicked label selected in the Outline', async () => (await app.outline(REVENUE).getAttribute('aria-selected', { timeout: 1000 }).catch(() => null)) === 'true');
});

flow('4b. The HTML preview of a hostile report loads nothing from elsewhere', { panels: ['visual', 'preview'], refuses: true }, async ({ app }) => {
  const asked = [];
  const elsewhere = http.createServer((req, res) => { asked.push(req.url); res.end(); });
  await new Promise((done) => elsewhere.listen(0, '127.0.0.1', done));
  try {
    const evil = `http://127.0.0.1:${elsewhere.address().port}`;
    const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const html = `<!DOCTYPE html><html><head><!-- <head> --><base href="${evil}/base/"><meta http-equiv="refresh" content="0;url=${evil}/refresh">
<link rel="stylesheet" href="${evil}/link.css"><style>@import url(${evil}/import.css); @font-face{font-family:F;src:url(${evil}/font.ttf)} .mine{color:rgb(1, 2, 3)}</style></head>
<body style="font-family:F"><p class="mine">Hostile</p><img id="far" src="${evil}/img.png"><img id="near" src="${pixel}"><div style="background:url(${evil}/background.png)">x</div>
<iframe src="${evil}/frame"></iframe><a id="relative" href="page.html">relative</a> <a id="whole" href="https://example.invalid/whole">whole</a></body></html>`;
    await app.page.route('**/api/render', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', headers: { 'X-Render-Ms': '1' }, body: html }));
    await app.render('HTML');
    const frame = app.panel('preview').frameLocator('iframe');
    await frame.getByText('Hostile').waitFor({ timeout: RENDER_MS });
    assert.equal(await frame.locator('.mine').evaluate((el) => getComputedStyle(el).color), 'rgb(1, 2, 3)', 'the styles of BIRT work');
    await until('the picture that is in the page', () => frame.locator('#near').evaluate((img) => img.naturalWidth === 1));

    // A downloaded font comes from the app, by a rule that the app adds
    const font = readFileSync(path.join(ROOT_DIR, 'web/node_modules/monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon.ttf'));
    await app.page.route('**/api/fonts/file/**', (route) => route.fulfill({ contentType: 'font/ttf', body: font }));
    assert.equal(await frame.locator('body').evaluate(async (body) => {
      const style = body.ownerDocument.createElement('style');
      style.textContent = '@font-face{font-family:Own;src:url("/api/fonts/file/own/own.ttf") format("truetype")}';
      body.ownerDocument.head.append(style);
      return (await body.ownerDocument.fonts.load('12px Own')).map((face) => face.status).join();
    }), 'loaded');

    await app.page.evaluate(() => { window.opened = []; window.open = (url) => { window.opened.push(String(url)); return null; }; });
    await frame.locator('#relative').click();
    await frame.locator('#whole').click();
    await until('the link that is a whole address', () => app.page.evaluate(() => window.opened.length > 0));
    assert.deepEqual(await app.page.evaluate(() => window.opened), ['https://example.invalid/whole']);
    await frame.getByText('Hostile').waitFor();
    assert.deepEqual(asked, []);
  } finally {
    elsewhere.closeAllConnections();
    elsewhere.close();
  }
});

flow('4c. The policy of the page leaves the PDF and its print frame', {}, async ({ app }) => {
  const refused = await app.page.evaluate(async () => {
    const all = [];
    document.addEventListener('securitypolicyviolation', (e) => all.push(`${e.effectiveDirective} ${e.blockedURI}`));
    const url = URL.createObjectURL(new Blob(['<p>x</p>'], { type: 'text/html' }));
    await (await fetch(url)).blob();
    const frame = document.createElement('iframe');
    await new Promise((resolve) => { frame.onload = resolve; frame.src = url; document.body.append(frame); });
    frame.remove();
    return all;
  });
  assert.deepEqual(refused, []);
});

flow('4d. The report folders of a browser are given to the server once', { settings: { folders: JSON.stringify([dir]) } }, async ({ app }) => {
  const ask = (init) => stack.bridgeFetch('/api/settings/folders', init).then((res) => res.json());
  const own = () => app.page.evaluate(() => localStorage.getItem('birt-studio-folders'));
  await until('the folders on the server', async () => (await ask()).saved);
  assert.deepEqual((await ask()).folders, [dir]);
  // Later the list of the server is the right one, whatever a browser has
  await app.page.evaluate(() => localStorage.setItem('birt-studio-folders', '["/Users"]'));
  await app.page.reload();
  await until('the list of the server', async () => (await own()) === JSON.stringify([dir]));
  assert.deepEqual((await ask()).folders, [dir]);
  await ask({ method: 'POST', headers: { Origin: stack.bridgeUrl }, json: { folders: [] } });
});

flow('4e. Trusted HTML preview prompts before loading remote images', { panels: ['visual', 'preview'], refuses: true }, async ({ app }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const asked = [];
  const srv = http.createServer((req, res) => {
    asked.push(req.url);
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(png);
  });
  await new Promise((done) => srv.listen(0, '127.0.0.1', done));
  try {
    const host = `127.0.0.1:${srv.address().port}`;
    const html = `<!DOCTYPE html><html><body><p>Trusted</p><img id="logo" src="http://${host}/logo.png"></body></html>`;
    await app.page.route('**/api/render', (route) => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      headers: { 'X-Render-Ms': '1', 'X-Render-Trusted': '1' },
      body: html,
    }));
    await app.render('HTML');
    const preview = app.panel('preview');
    const frame = preview.frameLocator('iframe');
    await frame.getByText('Trusted').waitFor({ timeout: RENDER_MS });
    // Blocked by default even when trusted
    assert.deepEqual(asked, []);
    await preview.getByText(`Les images distantes de cet aperçu HTML sont bloquées (${host}).`).waitFor();
    assert.equal(await frame.locator('#logo').evaluate((img) => img.naturalWidth), 0);
    // User explicitly chooses to show remote images
    await preview.getByRole('button', { name: 'Afficher les images' }).click();
    await until('remote image loaded after user consent', () => frame.locator('#logo').evaluate((img) => img.naturalWidth === 1));
    assert.deepEqual(asked, ['/logo.png']);
  } finally {
    srv.closeAllConnections();
    srv.close();
  }
});

flow('5. Word and Excel files', { panels: ['visual', 'preview'] }, async ({ app }) => {
  for (const [name, extension, part] of [[/Word/, '.docx', 'word/document.xml'], [/Excel/, '.xlsx', 'xl/workbook.xml']]) {
    await app.button('Télécharger').click();
    const [download] = await Promise.all([app.page.waitForEvent('download', { timeout: RENDER_MS }), app.page.getByRole('menuitem', { name }).click()]);
    assert.equal(path.extname(download.suggestedFilename()), extension);
    const file = readFileSync(await download.path());
    assert.equal(file.subarray(0, 4).toString('latin1'), 'PK\x03\x04');
    assert.ok(file.includes('PK\x05\x06'), 'the ZIP is whole: it has its list of files');
    assert.ok(file.includes(part), part);
  }
});

flow('6. Edit the XML, apply, undo', { panels: ['code', 'visual'], settings: { 'auto-apply': 'off' } }, async ({ app }) => {
  const { keyboard } = app.page;
  await app.element(PRODUCT).click();
  const line = app.panel('code').locator('.view-line', { hasText: /Product<\/text/ });
  await line.click();
  // Between the tags, whatever the width of the letters
  await keyboard.press('End');
  for (let i = 0; i < '</text-property>'.length; i++) await keyboard.press('ArrowLeft');
  for (let i = 0; i < 'Product'.length; i++) await keyboard.press('Shift+ArrowLeft');
  await keyboard.type('Article');
  await app.panel('code').getByRole('button', { name: /^Appliquer \(/ }).click();
  await see(app.element(PRODUCT), 'Article');
  await unsaved(app, true);

  await app.button(/^Annuler/).click();
  await see(app.element(PRODUCT), 'Product');
  await app.panel('code').locator('.view-line', { hasText: /Product<\/text/ }).waitFor();
});

flow('7. Check the report, tools for Axelor off', { panels: ['visual', 'ai'] }, async ({ app }) => {
  await app.button(/^Vérifier/).click();
  const drawer = app.page.getByRole('region', { name: 'Vérification avant livraison' });
  // The sample has one data set that nothing uses: an information, not a problem
  await drawer.getByRole('button', { name: 'Erreurs 0' }).waitFor();
  await drawer.getByRole('button', { name: 'Avertissements 0' }).waitFor();
  await drawer.getByRole('button', { name: 'Fermer' }).click();

  const ai = app.panel('ai');
  const setAxelor = async (choice) => {
    await app.button('Réglages').click();
    const settings = app.dialog('Réglages');
    await settings.getByRole('radiogroup', { name: 'Outils pour Axelor' }).getByRole('radio', { name: choice }).click();
    await settings.getByRole('button', { name: 'Fermer' }).first().click();
    await settings.waitFor({ state: 'detached' });
  };
  await ai.getByRole('radio', { name: 'Comprendre' }).click();
  await setAxelor('Oui');
  await ai.getByRole('button', { name: /^Auditer avant Axelor/ }).waitFor();
  await setAxelor('Non');
  await ai.getByRole('button', { name: /^Auditer avant livraison/ }).waitFor();
  assert.equal(await ai.getByText(/Axelor/).count(), 0);
});

flow('8. Another tab opens another report', {}, async ({ app, report, newPage }) => {
  // A long name: the buttons that carry it must stay inside the window
  const other = newReport('8-other-with-a-very-long-name-that-cannot-fit-on-one-line-of-the-window');
  const second = await newPage();
  await see(second.element(TITLE), 'Best Selling Product');
  await second.button(/^Ouvrir un BIRT \(/).click();
  await second.dialog(/^Ouvrir un BIRT/).getByRole('button', { name: path.basename(other) }).click();
  await second.dialog(/^Ouvrir un BIRT/).waitFor({ state: 'detached' });

  await app.page.bringToFront();
  const banner = app.dialog('Un autre BIRT est ouvert');
  await banner.waitFor();
  assert.match(await banner.innerText(), /8-other-with-.*\.rptdesign/);
  const window_ = await banner.locator(':scope > div').boundingBox();
  for (const button of await banner.getByRole('button').all()) {
    const { x, width } = await button.boundingBox();
    assert.ok(x >= window_.x && x + width <= window_.x + window_.width, `outside the window: ${await button.innerText()}`);
  }
  // The label is under the window: a double-click there edits nothing, and neither does a shortcut
  const box = await app.element(TITLE).boundingBox();
  await app.page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  assert.equal(await app.element(TITLE).locator('input').count(), 0);
  await app.page.keyboard.press('ControlOrMeta+s');
  for (const file of [report, other]) assert.deepEqual(readFileSync(file), readFileSync(CLASSIC_MODELS_REPORT), path.basename(file));

  await banner.getByRole('button', { name: /^Revenir à / }).click();
  await banner.waitFor({ state: 'detached' });
  await app.edit(TITLE, 'Mine again');
});

flow('9. Chat: an answer as it is written, then the message that waited', { panels: ['visual', 'ai'] }, async ({ app }) => {
  const ai = app.panel('ai');
  await ai.getByRole('radio', { name: 'Comprendre' }).click();
  const box = ai.locator('textarea').last();
  await box.fill('Bonjour SMOKE-un');
  // Ready once the app knows which agents are installed: the click waits for it
  await ai.getByRole('button', { name: 'Envoyer' }).click();
  await ai.getByText(/begin SMOKE-un/).waitFor();
  assert.equal(await ai.getByText(/end SMOKE-un/).count(), 0, 'shown before its end');

  await box.fill('Encore SMOKE-deux');
  await box.press('Enter');
  await ai.getByRole('region', { name: 'En attente (1)' }).getByText('Encore SMOKE-deux').waitFor();
  await ai.getByText(/begin SMOKE-un .*piece5 end SMOKE-un/).waitFor();
  await ai.getByText(/begin SMOKE-deux .*piece5 end SMOKE-deux/).waitFor();
  assert.equal(await ai.getByRole('region', { name: /^En attente/ }).count(), 0);
  assert.equal(await ai.getByRole('alert').count(), 0);
});

flow('10. Restore an earlier version', {}, async ({ app }) => {
  await app.edit(TITLE, 'First version');
  await app.saved();
  await app.edit(TITLE, 'Second version');
  await app.saved();

  await app.button('Versions et Git').click();
  const versions = app.dialog('Versions et Git');
  await versions.getByText('« First version » → « Second version »').waitFor();
  await versions.getByRole('button', { name: /^Restaurer : / }).first().click();
  await versions.getByRole('button', { name: 'Revenir à cette version' }).click();
  await versions.waitFor({ state: 'detached' });
  await see(app.element(TITLE), 'First version');
  await unsaved(app, true);
});

async function pickAnother(app, file) {
  await app.button(/^Ouvrir un BIRT/).click();
  await app.dialog(/^Ouvrir un BIRT/).getByRole('button', { name: path.basename(file) }).click();
}

flow('11. Switch preserves an edit made after the last read', {}, async ({ app, report, newPage }) => {
  const other = await newPage();
  await see(other.element(TITLE), 'Best Selling Product');
  const target = newReport('race-target');
  await app.page.route('**/api/open', async (route) => {
    await other.edit(TITLE, 'Later edit');
    await route.continue();
  });
  const reply = app.page.waitForResponse('**/api/open');
  await pickAnother(app, target);
  assert.equal((await reply).status(), 409);
  const current = await (await stack.daemonFetch('/api/report')).json();
  assert.equal(current.path, report);
  assert.match(current.xml, /Later edit/);
  await app.dialog('Modifications non enregistrées').waitFor();
  await see(app.element(TITLE), 'Later edit');
});

flow('12. Save and close excludes competing choices while writing', {}, async ({ app }) => {
  await app.edit(TITLE, 'Saving');
  await app.button('Fermer le BIRT').click();
  const dialog = app.dialog('Modifications non enregistrées');
  const hold = Promise.withResolvers();
  await app.page.route('**/api/save', async (route) => {
    await hold.promise;
    await route.continue();
  });
  const writing = app.page.waitForRequest('**/api/save');
  try {
    await dialog.getByText('Enregistrer et fermer').click();
    await writing;
    assert.ok(await dialog.getByText('Annuler').isDisabled());
    assert.ok(await dialog.getByText('Ne pas enregistrer').isDisabled());
    await app.page.keyboard.press('Escape');
    assert.ok(await dialog.isVisible());
  } finally {
    hold.resolve();
  }
  await app.button('Fermer le BIRT').waitFor({ state: 'hidden' });
});

for (const close of [true, false]) {
  flow(`${close ? 13 : 14}. Save and ${close ? 'close' : 'open'} survives both prompts`, { legacy: true }, async ({ app, report }) => {
    const target = close ? null : newReport('retry-target');
    await app.edit(TITLE, 'Saved after both choices');
    writeFileSync(report, readFileSync(report, 'utf8') + '\n');
    if (close) await app.button('Fermer le BIRT').click();
    else await pickAnother(app, target);
    await app.dialog('Modifications non enregistrées').getByText(close ? 'Enregistrer et fermer' : 'Enregistrer et ouvrir').click();
    await app.page.getByRole('button', { name: 'Écraser', exact: true }).click();
    await app.page.getByRole('button', { name: /^Passer à 3/ }).click();
    await until('destination after save', async () => (await (await stack.daemonFetch('/api/health')).json()).openPath === target, 5000);
    assert.match(readFileSync(report, 'utf8'), /Saved after both choices/);
  });
}

flow('15. An overwrite decision only covers the disk revision that raised it', { legacy: true }, async ({ app, report }) => {
  await app.edit(TITLE, 'My edit');
  const original = readFileSync(report, 'utf8');
  writeFileSync(report, original.replace('Best Selling Product', 'First external edit'));
  await app.button('Fermer le BIRT').click();
  await app.dialog('Modifications non enregistrées').getByText('Enregistrer et fermer').click();
  const overwrite = app.page.getByRole('button', { name: 'Écraser', exact: true });
  await overwrite.click();
  const raise = app.page.getByRole('button', { name: /^Passer à 3/ });
  await raise.waitFor();
  const later = original.replace('Best Selling Product', 'Other external edit');
  writeFileSync(report, later);
  const retry = app.page.waitForResponse('**/api/save');
  await raise.click();
  assert.equal((await retry).status(), 409);
  assert.equal(readFileSync(report, 'utf8'), later);
  await overwrite.click();
  await app.button('Fermer le BIRT').waitFor({ state: 'hidden' });
  assert.match(readFileSync(report, 'utf8'), /My edit/);
});

flow('16. Repeated Enter during Save As sends one write', {}, async ({ app }) => {
  await app.button('Enregistrer sous...').click();
  const dialog = app.dialog('Enregistrer le BIRT sous');
  const name = dialog.getByLabel('Nom du fichier');
  await name.fill('single-write.rptdesign');
  const hold = Promise.withResolvers();
  await app.page.evaluate(() => {
    const send = window.fetch;
    window.writes = 0;
    window.fetch = (...args) => {
      if (args[0] === '/api/save') window.writes++;
      return send(...args);
    };
  });
  await app.page.route('**/api/save', async (route) => {
    await hold.promise;
    await route.continue();
  });
  const writing = app.page.waitForRequest('**/api/save');
  try {
    await name.press('Enter');
    await writing;
    await app.page.keyboard.press('Enter');
    assert.equal(await app.page.evaluate(() => window.writes), 1);
    await app.page.keyboard.press('Escape');
    assert.ok(await dialog.isVisible());
  } finally {
    hold.resolve();
  }
  await dialog.waitFor({ state: 'hidden' });
  await app.button('single-write').waitFor();
  assert.equal(await app.page.evaluate(() => window.writes), 1);
});

flow('17. Duplicate, delete, undo: what is selected, and a new preview after each', { panels: ['visual', 'preview'], settings: { 'auto-render': 'on' } }, async ({ app }) => {
  const { page } = app;
  const isSelected = (id) => until(`${id} selected in the Outline`, async () => (await app.outline(id).getAttribute('aria-selected', { timeout: 1000 }).catch(() => null)) === 'true');
  // The answer of an edit, once the preview has asked for the report again
  const edit = async (key, method, url) => {
    const drawn = page.waitForRequest('**/api/render', { timeout: RENDER_MS });
    const [answer] = await Promise.all([page.waitForResponse((res) => res.request().method() === method && url.test(res.url())), page.keyboard.press(key)]);
    await drawn;
    return answer.json();
  };
  await app.render('HTML');
  await app.panel('preview').frameLocator('iframe').getByText('Harbour Sailboat').waitFor({ timeout: RENDER_MS });
  await app.element(TITLE).click();
  await isSelected(TITLE);

  // A refusal is shown, and the next edit that works takes it away
  await page.route('**/duplicate', (route) => route.fulfill({ status: 400, json: { error: 'Refused for the test' } }), { times: 1 });
  await page.keyboard.press('ControlOrMeta+d');
  const refusal = page.getByRole('alert').filter({ hasText: 'BIRT n’a pas pu le faire' });
  await refusal.waitFor();
  await isSelected(TITLE);
  const { newId: twin } = await edit('ControlOrMeta+d', 'POST', /\/duplicate$/);
  await isSelected(twin);
  await refusal.waitFor({ state: 'hidden' });

  const { report } = await edit('Delete', 'DELETE', /\/api\/element\//);
  await app.element(twin).waitFor({ state: 'detached' });
  // Nothing is left to show about it: the report itself is selected
  await page.getByText(`Report #${report.id}`, { exact: true }).waitFor();
  await edit('ControlOrMeta+z', 'POST', /\/undo$/);
  await app.element(twin).waitFor();
});

/** The next call to `url` is refused, and `act` makes it. Gives the message on screen */
async function refused({ page }, url, act) {
  await page.route(url, (route) => route.fulfill({ status: 400, json: { error: 'Refused for the test' } }), { times: 1 });
  await act();
  const message = page.getByRole('alert').filter({ hasText: 'BIRT n’a pas pu le faire' });
  await message.waitFor();
  return message;
}

flow('18. An element added, deleted or cut takes the earlier error away', {}, async ({ app }) => {
  const { page } = app;
  const refuseTwin = () => refused(app, '**/duplicate', () => page.keyboard.press('ControlOrMeta+d'));
  const insert = () => app.panel('visual').getByRole('button', { name: 'Insérer : Label', exact: true }).click();
  for (const act of [insert, () => page.keyboard.press('Delete'), () => page.keyboard.press('ControlOrMeta+x')]) {
    await app.element(TITLE).click();
    // Delete and cut wait for its properties
    await page.locator('[data-tour="properties"]').getByText(/ #29$/).waitFor();
    const refusal = await refuseTwin();
    await act();
    await unsaved(app, true);
    await refusal.waitFor({ state: 'hidden' });
    await page.keyboard.press('ControlOrMeta+z');
    await unsaved(app, false);
  }
});

flow('19. An undo or a redo that is refused says so, and the next one that works takes the error away', {}, async ({ app }) => {
  const { keyboard } = app.page;
  await app.edit(TITLE, 'Edited title');
  const undone = await refused(app, '**/api/undo', () => keyboard.press('ControlOrMeta+z'));
  await see(app.element(TITLE), 'Edited title');
  await app.button(/^Annuler/).click();
  await see(app.element(TITLE), 'Best Selling Product');
  await undone.waitFor({ state: 'hidden' });

  const redone = await refused(app, '**/api/redo', () => app.button(/^Rétablir/).click());
  await see(app.element(TITLE), 'Best Selling Product');
  await keyboard.press('ControlOrMeta+Shift+z');
  await see(app.element(TITLE), 'Edited title');
  await redone.waitFor({ state: 'hidden' });
});

/** What the engine has now, not the screen */
const inEngine = async () => (await (await stack.daemonFetch('/api/report')).json()).xml;
const parameter = (id, name) => `<scalar-parameter name="${name}" id="${id}"><property name="dataType">string</property></scalar-parameter>`;
/** A chart in the table: a rename cannot change what it reads */
const withChart = (xml, reads) => xml.replace(/<data id="56">[\s\S]*?<\/data>/, (data) => `${data}<extended-item extensionName="Chart" id="902"><xml-property name="xmlRepresentation"><![CDATA[<model:ChartWithoutAxes xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:model="http://www.birt.eclipse.org/ChartModel" xmlns:layout="http://www.birt.eclipse.org/ChartModelLayout" xmlns:type="http://www.birt.eclipse.org/ChartModelType"><Version>2.6.1</Version><Type>Pie Chart</Type><Block><Children xsi:type="layout:TitleBlock"><Label><Caption><Value>Title</Value><Font/></Caption></Label></Children><Children xsi:type="layout:Plot"/><Children xsi:type="layout:Legend"/></Block><SeriesDefinitions><Series xsi:type="type:PieSeries"><DataDefinition><Definition>${reads}</Definition></DataDefinition></Series></SeriesDefinitions></model:ChartWithoutAxes>]]></xml-property></extended-item>`);
const withParameters = (xml) => withChart(xml, 'params["Month"]')
  .replace('<data-sources>', () => `<parameters>${parameter(900, 'Year')}${parameter(901, 'Month')}</parameters><data-sources>`);

flow('20. The question about a rename in Properties puts back the name, and nothing else', { change: withParameters, settings: { 'sidebar-sections': '["structure","data"]' } }, async ({ app }) => {
  const { page } = app;
  const properties = page.locator('[data-tour="properties"]');
  const name = properties.locator('[data-property="name"] input');
  const search = properties.getByRole('searchbox');
  const cases = [
    { item: /^Year/, old: 'Year', list: 'selectionList', title: 'Renommer ce paramètre ?', key: 'Enter' },
    { item: /^Total Sales By Product(?! Line)/, old: 'Total Sales By Product', list: 'filter', title: 'Renommer partout ?', key: 'Tab' },
    { item: /^Month/, old: 'Month', list: 'selectionList', title: 'Renommer ce paramètre ?', key: 'Enter', left: true },
  ];
  for (const { item, old, list, title, key, left } of cases) {
    await page.getByRole('treeitem', { name: item }).last().click();
    await until(`${old} in Properties`, async () => (await properties.innerText()).includes(old));
    await properties.getByRole('radio', { name: 'All' }).click();
    await search.fill('e');
    const form = properties.locator(`[data-property="${list}"]`);
    await form.getByRole('button', { name: 'Ajouter' }).click();
    const typed = form.locator('input[type="text"], textarea').first();
    await typed.fill('Typed before');
    const shows = async (expected) => {
      await until(`the name ${expected}`, async () => (await name.inputValue()) === expected);
      assert.equal(await search.inputValue(), 'e');
      assert.equal(await typed.inputValue({ timeout: 1000 }), 'Typed before');
    };
    const question = app.dialog(title);
    const ask = async () => {
      await name.fill('Renamed');
      await name.press(key);
      await question.waitFor();
      await shows(old);
    };
    const before = await inEngine();
    await ask();
    await question.getByRole('button', { name: 'Annuler' }).click();
    await question.waitFor({ state: 'hidden' });
    await shows(old);
    assert.equal(await inEngine(), before);

    await ask();
    await question.getByRole('button', { name: 'Renommer' }).click();
    if (left) {
      const refused = app.dialog('Pas renommé');
      await refused.waitFor();
      assert.equal(await refused.getByRole('button', { name: 'Renommer' }).count(), 0);
      await refused.getByText('Fermer', { exact: true }).click();
      await refused.waitFor({ state: 'hidden' });
      await shows(old);
      assert.equal(await inEngine(), before);
      assert.equal(await page.getByRole('alert').filter({ hasText: 'n’a pas pu' }).count(), 0);
    } else {
      await shows('Renamed');
      await page.keyboard.press('ControlOrMeta+z');
      await until('the first name again', async () => (await inEngine()) === before);
    }
  }
});

flow('21. The form of a table column in Properties waits for the answer about its new name', { change: (xml) => withChart(xml, 'row["TOTALREVENUE"]') }, async ({ app }) => {
  const { page } = app;
  await app.outline(46).click();
  const properties = page.locator('[data-tour="properties"]');
  await properties.getByText(/ #46$/).waitFor();
  await properties.getByRole('radio', { name: 'All' }).click();
  const list = properties.locator('[data-property="boundDataColumns"]');
  const entry = (n) => list.getByRole('button', { name: 'Modifier l’entrée' }).nth(n);
  const field = (n) => list.locator(`input[placeholder="${n}"]`);
  const save = list.getByRole('button', { name: 'Enregistrer' });
  const question = app.dialog('Renommer partout ?');
  const refused = app.dialog('Pas renommé');
  const before = await inEngine();
  const fill = async (n, dialog = question) => {
    await entry(n).click();
    await field('name').fill('Renamed');
    await field('displayName').fill('Typed title');
    await save.click();
    await dialog.waitFor();
  };
  const kept = async (dialog = question) => {
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await field('name').inputValue({ timeout: 1000 }), 'Renamed');
    assert.equal(await field('displayName').inputValue({ timeout: 1000 }), 'Typed title');
    assert.equal(await inEngine(), before);
    assert.equal(await properties.getByRole('alert').count(), 0);
  };
  // A chart reads this one: there is only a button to close, with a refusal title
  await fill(1, refused);
  assert.equal(await refused.getByRole('button', { name: 'Renommer' }).count(), 0);
  await refused.getByText('Fermer', { exact: true }).click();
  await kept(refused);
  await entry(1).click();

  await fill(0);
  await page.keyboard.press('Escape');
  await kept();
  await save.click();
  await question.getByRole('button', { name: 'Renommer' }).click();
  await save.waitFor({ state: 'hidden' });
  const now = await inEngine();
  assert.match(now, /<property name="name">Renamed<\/property>\s*<text-property name="displayName">Typed title</);
  assert.match(now, /<property name="resultSetColumn">Renamed</);
});

/** The table does not have this column of its data set yet */
const withoutRevenue = (xml) => xml.replace(/<structure>\s*<property name="name">TOTALREVENUE<\/property>\s*<expression name="expression">dataSetRow[\s\S]*?<\/structure>/, '');

flow('22. The window of the columns keeps its form until the new name is agreed and applied', { change: withoutRevenue }, async ({ app }) => {
  const { page } = app;
  await page.getByRole('button', { name: 'Colonnes, totaux et groupes' }).first().click();
  const work = app.dialog('Colonnes, totaux et groupes');
  await work.getByRole('button', { name: 'Modifier PRODUCTNAME' }).click();
  const name = work.getByLabel('Nom interne');
  await name.fill('Renamed');
  await work.getByText('Options avancées').click();
  const formula = work.locator('form textarea, form input[placeholder^="dataSetRow"]').first();
  await formula.fill('row["TOTALREVENUE"]');
  const before = await inEngine();
  const question = app.dialog('Renommer partout ?');
  const save = work.getByRole('button', { name: 'Enregistrer' });
  const kept = async () => {
    await question.waitFor({ state: 'hidden' });
    assert.equal(await name.inputValue({ timeout: 1000 }), 'Renamed');
    assert.equal(await formula.inputValue({ timeout: 1000 }), 'row["TOTALREVENUE"]');
    await until('a form ready to save', () => save.isEnabled());
    assert.equal(await inEngine(), before);
  };
  await save.click();
  await question.getByRole('button', { name: 'Annuler' }).click();
  await kept();
  assert.equal(await work.getByRole('alert').count(), 0);

  // The engine can still refuse once the user agreed
  await save.click();
  await question.waitFor();
  await page.route('**/structure', (route) => route.fulfill({ status: 400, json: { error: 'Refused for the test' } }), { times: 1 });
  await question.getByRole('button', { name: 'Renommer' }).click();
  await work.getByRole('alert').waitFor();
  await kept();

  await save.click();
  await question.getByRole('button', { name: 'Renommer' }).click();
  await name.waitFor({ state: 'hidden' });
  await work.getByRole('button', { name: 'Modifier TOTALREVENUE' }).waitFor();
  assert.match(await inEngine(), /<property name="name">Renamed<\/property>[\s\S]*?row\["TOTALREVENUE"\]/);
});

const REFUSED = { mark: 'mark', queries: [{ name: 'Orders', text: 'DELETE FROM orders', source: null }] };
const refusal = (error, code, detail) => ({ status: 409, json: { error, code, detail } });

/** Answers the first renders of the page in place of the engine, `null` for never. Gives the formats asked so far. */
async function answerRenders({ page }, answers) {
  const asked = [];
  await page.route('**/api/render', async (route) => {
    asked.push(route.request().postDataJSON().format);
    if (asked.length > answers.length) return route.continue();
    const answer = answers[asked.length - 1];
    if (answer) await route.fulfill(answer);
  });
  return asked;
}
async function askWord(app) {
  await app.button('Télécharger').click();
  await app.page.getByRole('menuitem', { name: /Word/ }).click();
}

for (const [n, end, answer] of [
  [23, 'fails', refusal('Word said no', 'RENDER_FAILED')],
  [24, 'is stopped', refusal('Stopped', 'RENDER_STOPPED')],
  [25, 'is refused', refusal('Writes', 'DDL_BLOCKED', REFUSED)],
]) {
  flow(`${n}. The preview starts again after a Word file that ${end}`, { panels: ['visual', 'preview'], settings: { 'auto-render': 'off' } }, async ({ app }) => {
    const asked = await answerRenders(app, [null, answer]);
    await app.render('PDF');
    await until('the preview asked', () => asked.length === 1);
    await askWord(app);
    if (n === 25) await app.page.getByRole('button', { name: 'Ne pas exécuter' }).click();
    await app.panel('preview').locator('canvas').first().waitFor({ timeout: RENDER_MS });
    assert.deepEqual(asked, ['PDF', 'DOCX', 'PDF']);
    // The pages do not hide why there is no file
    if (n === 23) assert.ok(await app.panel('preview').getByText('Word said no').first().isVisible());
  });
}

flow('26. The preview about to start waits for a Word file', { panels: ['visual', 'preview'], settings: { 'auto-render-delay': '5000' } }, async ({ app }) => {
  const no = refusal('Word said no', 'RENDER_FAILED');
  const asked = await answerRenders(app, [no, no]);
  // The first file is also the agreement to read the database: the edit then schedules a preview
  await askWord(app);
  await app.panel('preview').getByText('Word said no').first().waitFor();
  await app.edit(TITLE, 'Edited title');
  await askWord(app);
  await until('the preview asked after it', () => asked.length === 3);
  assert.deepEqual(asked, ['DOCX', 'DOCX', 'PDF']);
});

flow('27. Nothing said of a report stays under the next one', { panels: ['visual', 'preview'], settings: { 'auto-render': 'off' } }, async ({ app }) => {
  const other = newReport('27-other');
  const preview = app.panel('preview');
  await answerRenders(app, [{
    contentType: 'text/html',
    headers: { 'x-render-missing-fonts': encodeURIComponent('["Ghost Sans"]'), 'x-render-errors': 'Oops' },
    body: '<p>First report</p>',
  }]);
  await app.render('HTML');
  await preview.getByText(/Ghost Sans/).waitFor();
  await pickAnother(app, other);
  await app.button(/27-other/).waitFor();
  await until('no word on the fonts of the first report', async () => (await preview.getByText(/Ghost Sans/).count()) === 0, 3000);
  assert.equal(await preview.getByRole('alert').count(), 0);
  assert.equal(await preview.getByText(/n’est plus à jour/).count(), 0);
});

// ---- Opening, saving, closing and switching: docs/specs/REPORT_LIFECYCLE.md ----

const FILES = { 'sidebar-sections': '["files","structure","data"]' };
const CODE = { panels: ['code', 'visual'], settings: { 'auto-apply': 'off', ...FILES } };
const PRODUCT_LINE = /(Product|Typed)<\/text/;
const UNSAVED = 'Modifications non enregistrées';
const openInEngine = async () => (await (await stack.daemonFetch('/api/health')).json()).openPath;

/** Types in the XML, over the text of the label "Product", without applying it */
async function typeXml(app, text = 'Typed') {
  const { keyboard } = app.page;
  await app.panel('code').locator('.view-line', { hasText: /Product<\/text/ }).click();
  await keyboard.press('End');
  for (let i = 0; i < '</text-property>'.length; i++) await keyboard.press('ArrowLeft');
  for (let i = 0; i < 'Product'.length; i++) await keyboard.press('Shift+ArrowLeft');
  await keyboard.type(text);
  await typedXml(app, text).waitFor();
}
const typedXml = (app, text = 'Typed') => app.panel('code').locator('.view-line', { hasText: `${text}</text` });

/** Holds the next requests to an address until `release` */
async function hold(app, url) {
  const gate = Promise.withResolvers();
  const asked = app.page.waitForRequest(url);
  await app.page.route(url, async (route) => {
    await gate.promise;
    await route.continue().catch(() => {});
  });
  return { asked, release: () => gate.resolve() };
}

/** Holds the answers from an address: the engine has done the work already */
async function holdAnswer(app, url) {
  const gate = Promise.withResolvers();
  const done = Promise.withResolvers();
  await app.page.route(url, async (route) => {
    const response = await route.fetch();
    done.resolve();
    await gate.promise;
    await route.fulfill({ response }).catch(() => {});
  });
  return { done: done.promise, release: () => gate.resolve() };
}

/** The row of a new report in the Files of the side bar, which leaves the rest of the window free. The list is read again */
async function fileRow(app, file) {
  await app.page.reload();
  await app.element(TITLE).waitFor();
  return app.page.locator(`[role="treeitem"][title^="${file}"]`);
}

/** What the server says after an edit of the AI. From the page: the server forgets the session of the test after 20 others */
const tellEdited = (app) => app.page.evaluate(() => fetch('/api/notify', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json', 'X-Birt-Page': localStorage.getItem('birt-studio-page-key') } }));

/** Another tab opens a report. The first tab then says so */
async function takeOver(app, newPage, file) {
  const other = await newPage();
  await other.element(TITLE).waitFor();
  await pickAnother(other, file);
  await other.dialog(/^Ouvrir un BIRT/).waitFor({ state: 'detached' });
  await app.page.bringToFront();
  const banner = app.dialog('Un autre BIRT est ouvert');
  await banner.waitFor();
  return { other, banner };
}

flow('40. Leaving with changes: cancel keeps them, discard drops them', CODE, async ({ app, report }) => {
  const target = newReport('discard-target');
  await app.edit(TITLE, 'Mine');
  await pickAnother(app, target);
  const ask = app.dialog(UNSAVED);
  await ask.getByText('Annuler').click();
  await ask.waitFor({ state: 'detached' });
  assert.equal(await openInEngine(), report);
  await app.page.keyboard.press('Escape');
  await see(app.element(TITLE), 'Mine');
  await unsaved(app, true);

  await pickAnother(app, target);
  await ask.getByText('Ne pas enregistrer').click();
  await see(app.element(TITLE), 'Best Selling Product');
  await unsaved(app, false);
  assert.equal(await openInEngine(), target);
  assert.doesNotMatch(readFileSync(report, 'utf8'), /Mine/);
});

flow('96. Closing the desktop window: nothing is lost without a question', CODE, async ({ app, report }) => {
  // What closing.rs does with the page
  const says = (first) => app.page.evaluate((first) => globalThis.birtMayClose(first), first);
  const closing = async (wanted) => until(`the answer ${wanted}`, async () => (await says(false)) === wanted);
  const ask = app.dialog(UNSAVED);
  await says(true);
  await closing('close');
  assert.equal(await ask.count(), 0);

  // Typed in the code, and not in the engine yet
  await typeXml(app);
  await says(true);
  await ask.getByText('Enregistrer et fermer').click();
  await closing('close');
  assert.match(readFileSync(report, 'utf8'), /Typed<\/text/);

  await app.edit(TITLE, 'Mine');
  assert.equal(await says(true), 'wait');
  await ask.getByText('Annuler').click();
  await closing('stay');
  await unsaved(app, true);

  await says(true);
  await ask.getByText('Ne pas enregistrer').click();
  await closing('close');
  assert.doesNotMatch(readFileSync(report, 'utf8'), /Mine/);
});

flow('97. Closing the desktop window: text still in a field, a formula, a save that hangs', CODE, async ({ app, report }) => {
  const { page } = app;
  const says = (first) => page.evaluate((first) => globalThis.birtMayClose(first), first);
  const closing = async (wanted) => until(`the answer ${wanted}`, async () => (await says(false)) === wanted);
  const ask = app.dialog(UNSAVED);

  // Not applied yet: its field has not been left
  await app.element(TITLE).dblclick();
  await app.element(TITLE).locator('input').fill('In a field');
  await says(true);
  await ask.getByText('Annuler').waitFor();
  await see(app.element(TITLE), 'In a field');

  // Cancel works while a save hangs, and its late answer closes nothing
  let release;
  await page.route('**/api/save', async (route) => {
    await new Promise((resolve) => (release = resolve));
    await route.continue();
  });
  await ask.getByText('Enregistrer et fermer').click();
  await until('the save', () => !!release);
  await ask.getByText('Annuler').click();
  await closing('stay');
  release();
  await unsaved(app, false);
  assert.equal(await says(false), 'stay');
  assert.match(readFileSync(report, 'utf8'), /In a field/);
  await page.unroute('**/api/save');

  // The report is saved, the formula is not: the question is above its window, and offers no save that would lose it
  await app.element(54).click();
  await page.getByRole('button', { name: /^Éditeur de formule/ }).first().click();
  const builder = app.dialog(/^Éditeur de formule/);
  await builder.locator('.view-lines').click();
  await page.keyboard.type('1 + ');
  await says(true);
  await ask.getByText('Une formule est en cours de saisie').waitFor();
  assert.equal(await ask.getByText('Enregistrer et fermer').count(), 0);
  await ask.getByText('Annuler').click();
  await closing('stay');
  assert.match(await builder.locator('.view-lines').innerText(), /1.\+/);
});

flow('41. Typed XML: asked before leaving, and saved with the rest', CODE, async ({ app, report }) => {
  const target = newReport('typed-target');
  await typeXml(app);
  await pickAnother(app, target);
  await app.dialog(UNSAVED).getByText('Enregistrer et ouvrir').click();
  await until('the other report', async () => (await openInEngine()) === target);
  assert.match(readFileSync(report, 'utf8'), /Typed<\/text/);
  // The editor is a new one: the typed text of the first report cannot come back in it
  await app.panel('code').locator('.view-line', { hasText: /Product<\/text/ }).click();
  await app.page.keyboard.press('ControlOrMeta+z');
  assert.equal(await typedXml(app).count(), 0);
  await unsaved(app, false);
});

flow('42. XML that cannot be applied stops the save, and the switch', CODE, async ({ app, report }) => {
  const original = readFileSync(report, 'utf8');
  const target = newReport('invalid-target');
  await typeXml(app, 'A<B');
  await pickAnother(app, target);
  await app.dialog(UNSAVED).getByText('Enregistrer et ouvrir').click();
  await app.dialog(UNSAVED).waitFor({ state: 'detached' });
  await typedXml(app, 'A<B').waitFor();
  assert.equal(await openInEngine(), report);
  assert.equal(readFileSync(report, 'utf8'), original);
  await unsaved(app, true);
  // The mistake is told in the Code panel: that nothing was saved has to be told too
  const told = app.page.getByText(/^Rien n’a été enregistré/);
  await told.waitFor();
  await app.page.keyboard.press('Escape'); // The window that opens another report
  await told.locator('xpath=ancestor::*[.//button][1]').getByRole('button').last().click();
  await told.waitFor({ state: 'detached' });
  await app.page.keyboard.press('ControlOrMeta+s');
  await told.waitFor();
  assert.equal(readFileSync(report, 'utf8'), original);
});

flow('43. A report that cannot be opened leaves the first one, and its edits', CODE, async ({ app, report }) => {
  const target = newReport('broken-target');
  await app.edit(TITLE, 'Mine');
  await pickAnother(app, target);
  writeFileSync(target, 'not a report');
  await app.dialog(UNSAVED).getByText('Ne pas enregistrer').click();
  await app.page.getByText('Ce fichier n’est pas un BIRT lisible : son XML est invalide.').waitFor();
  assert.equal(await openInEngine(), report);
  await see(app.element(TITLE), 'Mine');
  await unsaved(app, true);
});

flow('44. Refusing to overwrite keeps the report, its edits and the file', {}, async ({ app, report }) => {
  const target = newReport('cancel-target');
  await app.edit(TITLE, 'Mine');
  const outside = readFileSync(report, 'utf8') + '\n';
  writeFileSync(report, outside);
  await pickAnother(app, target);
  await app.dialog(UNSAVED).getByText('Enregistrer et ouvrir').click();
  await app.page.getByRole('button', { name: 'Écraser', exact: true }).waitFor();
  await app.page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
  assert.equal(await openInEngine(), report);
  assert.equal(readFileSync(report, 'utf8'), outside);
  await see(app.element(TITLE), 'Mine');
  // The destination went with the question: a save now only saves
  await app.page.keyboard.press('Escape');
  await app.page.keyboard.press('ControlOrMeta+s');
  await app.page.getByRole('button', { name: 'Écraser', exact: true }).click();
  await unsaved(app, false);
  assert.equal(await openInEngine(), report);
});

flow('45. Another tab closes the report: an empty window, or the typed text', CODE, async ({ app, newPage }) => {
  const other = await newPage();
  await see(other.element(TITLE), 'Best Selling Product');
  const third = await newPage();
  await see(third.element(TITLE), 'Best Selling Product');
  await app.page.bringToFront();
  await typeXml(app);
  await other.button('Fermer le BIRT').click();
  await third.page.getByText('Aucun BIRT ouvert').waitFor();
  await app.page.getByText(/Une autre fenêtre a fermé ce BIRT/).waitFor();
  await typedXml(app).waitFor();
});

flow('46. Save As: the typed XML goes with it, and the next save too', CODE, async ({ app, report }) => {
  const original = readFileSync(report, 'utf8');
  await typeXml(app);
  await app.button('Enregistrer sous...').click();
  const dialog = app.dialog('Enregistrer le BIRT sous');
  await dialog.getByLabel('Nom du fichier').fill('typed-copy.rptdesign');
  await app.page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'detached' });
  const copy = path.join(workspace, 'typed-copy.rptdesign');
  assert.match(readFileSync(copy, 'utf8'), /Typed<\/text/);
  await app.edit(TITLE, 'Later');
  await app.saved();
  assert.match(readFileSync(copy, 'utf8'), /Later/);
  assert.equal(readFileSync(report, 'utf8'), original);
});

flow('47. No engine, then an engine', {}, async ({ app }) => {
  await app.page.route('**/api/health', (route) => route.abort());
  await app.page.reload();
  await app.page.getByText('Le moteur BIRT ne répond pas').waitFor();
  await app.page.unroute('**/api/health');
  await app.page.getByRole('button', { name: 'Réessayer' }).click();
  await see(app.element(TITLE), 'Best Selling Product');
});

flow('48. A closed report stays closed after a reload', { settings: { startup: 'last' } }, async ({ app }) => {
  await app.button('Fermer le BIRT').click();
  await app.page.getByText('Aucun BIRT ouvert').waitFor();
  await app.page.reload();
  await app.page.getByText('Aucun BIRT ouvert').waitFor();
  assert.equal(await openInEngine(), null);
});

flow('49. An edit of the AI shows, and typed XML is offered back', CODE, async ({ app }) => {
  await app.element(PRODUCT).click();
  await typeXml(app);
  const edit = await stack.daemonFetch(`/api/element/${TITLE}/property`, { method: 'POST', json: { name: 'text', value: 'From the AI' } });
  assert.equal(edit.status, 200);
  await tellEdited(app);
  await see(app.element(TITLE), 'From the AI');
  await unsaved(app, true);
  await app.panel('code').getByRole('button', { name: /Reprendre|Remettre/ }).first().click();
  await typedXml(app).waitFor();
});

flow('50. Text typed while the report closes is not lost', CODE, async ({ app, report }) => {
  const closing = await holdAnswer(app, '**/api/close');
  await app.button('Fermer le BIRT').click();
  try {
    await closing.done;
    await typeXml(app).catch(() => {});
  } finally {
    closing.release();
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
  const typed = await typedXml(app).count();
  assert.ok(typed, `typed text gone, open: ${await openInEngine()}`);
});

flow('51. Text typed while another report opens is not lost', CODE, async ({ app }) => {
  const target = newReport('slow-target');
  const row = await fileRow(app, target);
  const opening = await hold(app, '**/api/open');
  await row.click();
  try {
    await opening.asked;
    await typeXml(app);
  } finally {
    opening.release();
  }
  await until('the other report', async () => (await openInEngine()) === target);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.ok(await typedXml(app).count(), 'typed text gone');
});

flow('52. Back to mine keeps the typed XML', CODE, async ({ app, newPage }) => {
  await typeXml(app);
  const { banner } = await takeOver(app, newPage, newReport('taken-target'));
  await banner.getByRole('button', { name: /^Revenir à / }).click();
  await banner.waitFor({ state: 'detached' });
  await typedXml(app).waitFor({ timeout: 3000 });
});

flow('53. A report closed elsewhere does not block the window', CODE, async ({ app, newPage }) => {
  const other = await newPage();
  await see(other.element(TITLE), 'Best Selling Product');
  await app.page.bringToFront();
  await typeXml(app);
  await other.button('Fermer le BIRT').click();
  await app.page.getByText(/Une autre fenêtre a fermé ce BIRT/).waitFor();
  const target = newReport('after-close-target');
  await pickAnother(app, target);
  await app.dialog(UNSAVED).getByText('Ne pas enregistrer').click();
  await until('the other report', async () => (await openInEngine()) === target, 3000);
});

flow('54. An edit of the AI in the other report waits for the choice', CODE, async ({ app, newPage }) => {
  await typeXml(app);
  const { banner } = await takeOver(app, newPage, newReport('ai-target'));
  const read = app.page.waitForResponse('**/api/report');
  await tellEdited(app);
  await read;
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.ok(await typedXml(app).count(), 'typed text gone');
  assert.match(await banner.innerText(), /Revenir à 54/);
});

flow('55. A late answer does not bring the first report back', { settings: FILES }, async ({ app }) => {
  const target = newReport('late-target');
  writeFileSync(target, readFileSync(target, 'utf8').replace('Best Selling Product', 'Second report'));
  const row = await fileRow(app, target);
  const late = await holdAnswer(app, `**/api/element/${TITLE}/property`);
  await app.element(TITLE).dblclick();
  await app.element(TITLE).locator('input').fill('Mine');
  await app.page.keyboard.press('Enter');
  await late.done;
  await row.click();
  // No answer yet: after 5 seconds the page says so and stays on this report
  await app.page.getByText('Une modification est encore en cours d’application').waitFor();
  await see(app.element(TITLE), 'Mine');
  late.release();
  await row.click();
  await app.dialog(UNSAVED).getByText('Ne pas enregistrer').click();
  await see(app.element(TITLE), 'Second report');
  await new Promise((resolve) => setTimeout(resolve, 500));
  await see(app.element(TITLE), 'Second report');
});

flow('56. The trash closes only the report it took', { settings: FILES }, async ({ app, report, newPage }) => {
  const target = newReport('trash-other');
  await app.page.route('**/api/workspace/files/trash', (route) => route.fulfill({ json: { ok: true } }));
  const other = await newPage();
  await see(other.element(TITLE), 'Best Selling Product');
  await app.page.bringToFront();
  const asked = await hold(app, '**/api/report');
  await app.page.locator(`[role="treeitem"][title^="${report}"]`).click({ button: 'right' });
  await app.page.getByRole('menuitem', { name: /corbeille/ }).click();
  await app.dialog('Mettre à la corbeille ?').getByRole('button', { name: 'Mettre à la corbeille' }).click();
  await asked.asked;
  await pickAnother(other, target);
  await other.edit(TITLE, 'Not trashed');
  asked.release();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.equal(await openInEngine(), target);
  assert.match((await (await stack.daemonFetch('/api/report')).json()).xml, /Not trashed/);
});

flow('57. Save and open keeps the XML that was set aside', CODE, async ({ app, report }) => {
  const target = newReport('aside-target');
  await typeXml(app);
  await app.edit(TITLE, 'Mine');
  await pickAnother(app, target);
  await app.dialog(UNSAVED).getByText('Enregistrer et ouvrir').click();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.equal(await openInEngine(), report);
});

flow('58. Two clicks open one of the reports, without a false question', { settings: FILES }, async ({ app }) => {
  const [one, two] = [newReport('click-one'), newReport('click-two')];
  const [first, second] = [await fileRow(app, one), await fileRow(app, two)];
  const opening = await holdAnswer(app, '**/api/open');
  await first.click();
  await opening.done;
  await second.click();
  await new Promise((resolve) => setTimeout(resolve, 500));
  opening.release();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.equal(await app.dialog(UNSAVED).count(), 0);
  assert.equal(await app.dialog('Un autre BIRT est ouvert').count(), 0);
});

for (const rename of [false, true]) {
  flow(`${rename ? 66 : 59}. A question about the first report goes away with it: ${rename ? 'rename' : 'delete'}`, { settings: FILES }, async ({ app, newPage }) => {
    await app.page.getByText('Total Sales By Product', { exact: true }).last().click();
    await app.page.getByText('Data Set #7', { exact: true }).waitFor();
    if (rename) {
      const name = app.page.getByRole('textbox', { name: 'Name', exact: true });
      await name.fill('Renamed');
      await name.press('Enter');
    } else await app.page.keyboard.press('Delete');
    const ask = app.page.getByRole('button', { name: rename ? 'Renommer' : 'Supprimer quand même', exact: true });
    await ask.waitFor();
    const target = newReport(`question-${rename ? 'rename' : 'delete'}`);
    const { banner } = await takeOver(app, newPage, target);
    // The question is in front, but the keyboard belongs to the last window: Escape shows the other report
    await app.page.keyboard.press('Escape');
    await banner.waitFor({ state: 'detached' });
    // Gone, or on its way out
    await ask.click({ timeout: 1000 }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 500));
    const { path: open, xml } = await (await stack.daemonFetch('/api/report')).json();
    assert.equal(open, target);
    assert.match(xml, /name="Total Sales By Product" id="7"/, 'changed in the other report');
  });
}

flow('60. Text typed during a save stays, and is not saved yet', CODE, async ({ app, report }) => {
  await app.edit(TITLE, 'Saved');
  const saving = await holdAnswer(app, '**/api/save');
  await app.page.keyboard.press('ControlOrMeta+s');
  await saving.done;
  // Its line comes into view
  await app.element(PRODUCT).click();
  await typeXml(app);
  const read = app.page.waitForResponse('**/api/report');
  saving.release();
  await read;
  await app.page.getByText(/^Enregistré/).first().waitFor();
  await typedXml(app).waitFor();
  await unsaved(app, true);
  assert.match(readFileSync(report, 'utf8'), /Saved/);
  assert.doesNotMatch(readFileSync(report, 'utf8'), /Typed/);
});

flow('61. Another tab has edits in its report: shown, then back to mine asks about them', {}, async ({ app, report, newPage }) => {
  const target = newReport('other-edits');
  const { other, banner } = await takeOver(app, newPage, target);
  await other.edit(TITLE, 'Theirs');
  await app.page.bringToFront();
  await banner.getByRole('button', { name: /^Revenir à / }).click();
  const ask = app.dialog(UNSAVED);
  await ask.waitFor();
  assert.match(await ask.innerText(), /other-edits/);
  await see(app.element(TITLE), 'Theirs');
  await ask.getByText('Enregistrer et ouvrir').click();
  await until('mine', async () => (await openInEngine()) === report);
  assert.match(readFileSync(target, 'utf8'), /Theirs/);
  await see(app.element(TITLE), 'Best Selling Product');
});

flow('62. Showing the report of the other tab', CODE, async ({ app, newPage }) => {
  const { other, banner } = await takeOver(app, newPage, newReport('shown-target'));
  await other.edit(TITLE, 'Theirs');
  await app.page.bringToFront();
  await banner.getByRole('button', { name: /^Afficher / }).click();
  await see(app.element(TITLE), 'Theirs');
  await app.edit(TITLE, 'Both');
  assert.match((await (await stack.daemonFetch('/api/report')).json()).xml, /Both/);
});

flow('63. Two windows start at once: the second shows the report, without a question', {}, async ({ app, report }) => {
  await app.edit(TITLE, 'Mine');
  // The first answer is older than the report the other window opened
  await app.page.route('**/api/health', async (route) => {
    const json = await (await route.fetch()).json();
    await route.fulfill({ json: { ...json, openPath: null, explicitlyClosed: false } });
  }, { times: 1 });
  const answer = app.page.waitForResponse('**/api/open');
  await app.page.reload();
  assert.equal((await answer).status(), 409);
  await see(app.element(TITLE), 'Mine');
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(await openInEngine(), report);
  assert.equal(await app.dialog(UNSAVED).count(), 0);
});

for (const overtaken of [false, true]) {
  flow(`${overtaken ? 65 : 64}. A property typed just before a click on another report${overtaken ? ', overtaken by it,' : ''} is not lost`, { settings: FILES }, async ({ app, report }) => {
    const row = await fileRow(app, newReport('blur-target'));
    await app.element(TITLE).click();
    const edit = overtaken && (await hold(app, `**/api/element/${TITLE}/property`));
    const opened = app.page.waitForResponse('**/api/open', { timeout: 3000 }).catch(() => {});
    // The click leaves the field, which sends its text
    await app.page.getByRole('textbox', { name: 'Bookmark', exact: true }).fill('"typed"');
    await row.click();
    await opened;
    if (edit) edit.release();
    await app.dialog(UNSAVED).waitFor({ timeout: 5000 });
    const now = await (await stack.daemonFetch('/api/report')).json();
    assert.equal(now.path, report);
    assert.match(now.xml, /typed/);
  });
}

flow('67. Two typed texts set aside: the first is still offered after the second', CODE, async ({ app }) => {
  const aside = app.panel('code').getByRole('button', { name: /Reprendre|Remettre/ });
  await typeXml(app, 'First');
  await app.edit(TITLE, 'Mine');
  await aside.waitFor();
  await app.element(PRODUCT).click();
  await typeXml(app, 'Second');
  await app.edit(TITLE, 'Mine again');
  await aside.first().click();
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(await aside.count(), 1, 'the first text is gone');
});

flow('68. The form of a column, and the question about its name, go away with their report', { change: withoutRevenue }, async ({ app, newPage }) => {
  const target = newReport('column-target');
  await app.page.getByRole('button', { name: 'Colonnes, totaux et groupes' }).first().click();
  const work = app.dialog('Colonnes, totaux et groupes');
  const question = app.dialog('Renommer partout ?');
  await work.getByRole('button', { name: 'Modifier PRODUCTNAME' }).click();
  await work.getByLabel('Nom interne').fill('Renamed');
  await work.getByRole('button', { name: 'Enregistrer' }).click();
  await question.waitFor();
  // Another window opens a report, and the AI changes it: this one shows it
  const { other } = await takeOver(app, newPage, target);
  await other.edit(PRODUCT, 'Theirs');
  await app.page.bringToFront();
  await tellEdited(app);
  await see(app.element(PRODUCT), 'Theirs');
  // On its way out, it can still be clicked
  await question.getByRole('button', { name: 'Renommer' }).click({ timeout: 1000 }).catch(() => {});
  await question.waitFor({ state: 'detached' });
  await work.waitFor({ state: 'detached' });
  const { path: open, xml } = await (await stack.daemonFetch('/api/report')).json();
  assert.equal(open, target);
  assert.doesNotMatch(xml, /Renamed/, 'changed in the other report');
});

flow('69. Taking back a text keeps what is typed at that moment', CODE, async ({ app }) => {
  const code = app.panel('code');
  const aside = code.getByRole('button', { name: 'Reprendre mon texte' });
  await app.element(PRODUCT).click();
  await typeXml(app, 'First');
  await app.edit(TITLE, 'Mine');
  await aside.waitFor();
  await app.element(PRODUCT).click();
  await typeXml(app, 'Second');
  // The line of the element comes into view
  const showsText = async (text) => {
    await app.element(TITLE).click();
    await app.element(PRODUCT).click();
    await typedXml(app, text).waitFor();
  };
  await aside.click();
  await showsText('First');
  await aside.click();
  await showsText('Second');
  await code.getByRole('button', { name: 'L’oublier' }).click();
  await aside.waitFor({ state: 'detached' });
  await showsText('Second');
});

flow('70. A window of the data goes away with its report', { settings: FILES }, async ({ app, newPage }) => {
  await app.page.getByText('Total Sales By Product', { exact: true }).last().click({ button: 'right' });
  await app.page.getByRole('menuitem', { name: 'Colonnes calculées et filtres' }).click();
  const rules = app.dialog(/^Colonnes calculées et filtres/);
  await rules.waitFor();
  const { other } = await takeOver(app, newPage, newReport('data-target'));
  await other.edit(PRODUCT, 'Theirs');
  await app.page.bringToFront();
  await tellEdited(app);
  await see(app.element(PRODUCT), 'Theirs');
  await rules.waitFor({ state: 'detached' });
});

flow('71. An apply that ends after its report was closed does not block the next one', CODE, async ({ app }) => {
  await app.element(PRODUCT).click();
  await typeXml(app, 'First');
  const late = await holdAnswer(app, `**/api/element/${PRODUCT}`);
  await app.panel('code').getByRole('button', { name: /^Appliquer/ }).first().click();
  await late.done;
  await app.panel('code').locator('.view-line', { hasText: 'First</text' }).click();
  await app.page.keyboard.type('x');
  await app.button('Fermer le BIRT').click();
  await app.dialog(UNSAVED).getByText('Ne pas enregistrer').click();
  await app.element(TITLE).waitFor({ state: 'detached' });
  late.release();
  await new Promise((resolve) => setTimeout(resolve, 500));
  const target = newReport('next-target');
  await app.button(/^Ouvrir un BIRT/).first().click();
  await app.dialog(/^Ouvrir un BIRT/).getByRole('button', { name: path.basename(target) }).click();
  await see(app.element(TITLE), 'Best Selling Product');
});

const engineXml = async () => (await (await stack.daemonFetch('/api/report')).json()).xml;

/** Another window gives up the unsaved edits of this report, and opens another one */
async function leaveElsewhere(app, newPage, file) {
  const other = await newPage();
  await other.element(TITLE).waitFor();
  await pickAnother(other, file);
  await other.dialog(UNSAVED).getByText('Ne pas enregistrer').click();
  await until('the other report', async () => (await openInEngine()) === file);
  await app.page.bringToFront();
  return other;
}

/** Types in the code editor on screen, over all it holds */
async function typeCode(app, text) {
  await app.panel('code').locator('.view-lines').click();
  await app.page.keyboard.press('ControlOrMeta+a');
  await app.page.keyboard.type(text);
  await app.panel('code').locator('.view-line', { hasText: text }).waitFor();
}

for (const kept of [false, true]) {
  flow(`${kept ? 73 : 72}. A script and a query typed before another report opens: ${kept ? 'saved' : 'dropped'} with the choice`, CODE, async ({ app, report }) => {
    const target = newReport(`drafts-${kept ? 'saved' : 'dropped'}`);
    await app.element(TITLE).click();
    await app.panel('code').getByText(/^Scripts/).first().click();
    await typeCode(app, 'mine = 1');
    await app.page.getByRole('tree', { name: 'Data Sets', exact: true }).getByText('Total Sales By Product', { exact: true }).click();
    await app.panel('code').getByText('SQL', { exact: true }).click();
    await typeCode(app, 'SELECT 42');
    await unsaved(app, true);
    await pickAnother(app, target);
    await app.dialog(UNSAVED).getByText(kept ? 'Enregistrer et ouvrir' : 'Ne pas enregistrer').click();
    await until('the other report', async () => (await openInEngine()) === target);
    await app.bar.getByText(/^drafts-/).waitFor();
    await unsaved(app, false);
    const [mine, theirs] = [readFileSync(report, 'utf8'), readFileSync(target, 'utf8')];
    assert.deepEqual([/mine = 1/.test(mine), /SELECT 42/.test(mine)], [kept, kept]);
    assert.doesNotMatch(theirs + (await engineXml()), /mine = 1|SELECT 42/);
    await app.page.getByRole('tree', { name: 'Data Sets', exact: true }).getByText('Total Sales By Product', { exact: true }).click();
    await app.panel('code').getByText('SQL', { exact: true }).click();
    await app.panel('code').locator('.view-line', { hasText: 'SELECT PRODUCTNAME' }).waitFor();
  });
}

for (const bar of [false, true]) {
  flow(`${bar ? 75 : 74}. Reload from disk, from ${bar ? 'the bar' : 'the question of a save'}: the file is on screen, and what was typed is gone`, CODE, async ({ app, report }) => {
    await app.edit(TITLE, 'Mine');
    await app.element(PRODUCT).click();
    await typeXml(app);
    writeFileSync(report, readFileSync(report, 'utf8').replace('Best Selling Product', 'From the disk'));
    if (bar) await app.page.getByRole('button', { name: 'Recharger', exact: true }).click();
    else {
      await app.page.keyboard.press('ControlOrMeta+s');
      await app.page.getByRole('button', { name: 'Recharger depuis le disque' }).click();
    }
    await see(app.element(TITLE), 'From the disk');
    await see(app.element(PRODUCT), 'Product');
    await unsaved(app, false);
    assert.equal(await typedXml(app).count(), 0);
    assert.equal(await app.page.getByRole('dialog').count(), 0);
    await app.edit(TITLE, 'Mine again');
    await app.saved();
    assert.match(readFileSync(report, 'utf8'), /Mine again/);
  });
}

flow('76. The engine starts again with nothing open: the report and its unsaved edits stay on screen', { ...CODE, restarts: true }, async ({ app }) => {
  const target = newReport('restart-target');
  await app.edit(TITLE, 'Mine');
  await stack.restartDaemon();
  // Each of these makes the window look at the engine
  await app.element(PRODUCT).dblclick();
  await app.element(PRODUCT).locator('input').fill('After');
  await app.page.keyboard.press('Enter');
  await tellEdited(app);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await see(app.element(TITLE), 'Mine');
  await unsaved(app, true);
  assert.equal(await openInEngine(), null);
  // They leave only when the user says so
  await pickAnother(app, target);
  await app.dialog(UNSAVED).getByText('Annuler').click();
  await app.page.keyboard.press('Escape');
  await see(app.element(TITLE), 'Mine');
});

flow('77. A cut whose report is gone deletes nothing in the next one', { settings: FILES }, async ({ app }) => {
  const target = newReport('cut-target');
  const row = await fileRow(app, target);
  await app.element(TITLE).click();
  await app.page.locator('[data-tour="properties"]').getByText(/ #29$/).waitFor();
  const copy = await holdAnswer(app, '**/copy');
  const deleted = [];
  app.page.on('request', (req) => req.url().endsWith('/delete') && deleted.push(req.url()));
  await app.page.keyboard.press('ControlOrMeta+x');
  await copy.done;
  await row.click();
  await until('the other report', async () => (await openInEngine()) === target);
  await app.bar.getByText(/^cut-target/).waitFor();
  await see(app.element(TITLE), 'Best Selling Product');
  copy.release();
  await new Promise((resolve) => setTimeout(resolve, 700));
  assert.deepEqual(deleted, []);
  await see(app.element(TITLE), 'Best Selling Product');
  assert.match(await engineXml(), /Best Selling Product/);
});

flow('78. A restore whose report is gone says nothing of the next one', {}, async ({ app, newPage }) => {
  const target = newReport('restore-target');
  await app.edit(TITLE, 'First version');
  await app.saved();
  await app.edit(TITLE, 'Second version');
  await app.saved();
  await app.button('Versions et Git').click();
  const versions = app.dialog('Versions et Git');
  await versions.getByRole('button', { name: /^Restaurer : / }).first().click();
  const told = [];
  app.page.on('request', (req) => req.postData()?.includes('"version"') && told.push(req.url()));
  const read = await holdAnswer(app, `**/api/element/${TITLE}`);
  await versions.getByRole('button', { name: 'Revenir à cette version' }).click();
  await read.done;
  await leaveElsewhere(app, newPage, target);
  await tellEdited(app);
  await see(app.element(TITLE), 'Best Selling Product');
  assert.deepEqual(told, []);
  read.release();
  await new Promise((resolve) => setTimeout(resolve, 700));
  assert.deepEqual(told, []);
  await see(app.element(TITLE), 'Best Selling Product');
  assert.doesNotMatch(await engineXml(), /(First|Second) version/);
});

flow('79. An answer of the AI whose report is gone takes nothing back in the next one', { panels: ['code', 'visual', 'ai'], settings: { 'auto-apply': 'off' } }, async ({ app, report, newPage }) => {
  const target = newReport('revert-target');
  const text = await engineXml();
  const blob = createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0${text}`).digest('hex');
  const changes = { turnId: 'turn', path: report, before: '0', after: blob, mixed: false, items: [], more: 0 };
  await app.page.route('**/api/chat', (route) => route.fulfill({ contentType: 'text/event-stream', body: `event: report-changes\ndata: ${JSON.stringify(changes)}\n\nevent: done\ndata: {"ms":1}\n\n` }));
  await app.element(TITLE).click();
  await app.panel('code').getByText(/^Scripts/).first().click();
  await typeCode(app, 'mine = 1');
  const ai = app.panel('ai');
  await ai.locator('textarea').last().fill('Bonjour');
  await ai.getByRole('button', { name: 'Envoyer' }).click();
  const sent = [];
  app.page.on('request', (req) => req.url().endsWith('/report-changes') && sent.push(req.url()));
  const applied = await holdAnswer(app, '**/property');
  await ai.getByRole('button', { name: 'Annuler', exact: true }).click();
  await applied.done;
  await leaveElsewhere(app, newPage, target);
  await app.dialog('Un autre BIRT est ouvert').getByRole('button', { name: /^Afficher / }).click();
  await app.bar.getByText(/^revert-target/).waitFor();
  applied.release();
  await new Promise((resolve) => setTimeout(resolve, 700));
  assert.deepEqual(sent, []);
  assert.doesNotMatch(await engineXml(), /mine = 1/);
  await unsaved(app, false);
});

flow('80. Save As overtaken by a word of the server, then another report opens without a question', { settings: FILES }, async ({ app, report }) => {
  const target = newReport('after-copy-target');
  const original = readFileSync(report, 'utf8');
  const row = await fileRow(app, target);
  await app.edit(TITLE, 'Mine');
  await app.button('Enregistrer sous...').click();
  const dialog = app.dialog('Enregistrer le BIRT sous');
  await dialog.getByLabel('Nom du fichier').fill('overtaken-copy.rptdesign');
  const saving = await holdAnswer(app, '**/api/save');
  await app.page.keyboard.press('Enter');
  await saving.done;
  await tellEdited(app);
  await new Promise((resolve) => setTimeout(resolve, 500));
  saving.release();
  await dialog.waitFor({ state: 'detached' });
  await app.bar.getByText(/^overtaken-copy/).waitFor();
  await unsaved(app, false);
  await row.click();
  await until('the other report', async () => (await openInEngine()) === target);
  assert.equal(await app.dialog(UNSAVED).count(), 0);
  assert.match(readFileSync(path.join(workspace, 'overtaken-copy.rptdesign'), 'utf8'), /Mine/);
  assert.equal(readFileSync(report, 'utf8'), original);
});

for (const version of [false, true]) {
  flow(`${version ? 82 : 81}. A question about the save of the first report goes away with it: ${version ? 'version' : 'overwrite'}`, { legacy: version }, async ({ app, report, newPage }) => {
    const target = newReport(`save-question-${version ? 'version' : 'overwrite'}`);
    const before = readFileSync(target, 'utf8');
    await app.edit(TITLE, 'Mine');
    if (!version) writeFileSync(report, readFileSync(report, 'utf8') + '\n');
    await app.page.keyboard.press('ControlOrMeta+s');
    const yes = app.page.getByRole('button', { name: version ? /^Passer à 3/ : 'Écraser', exact: !version });
    await yes.waitFor();
    const other = await leaveElsewhere(app, newPage, target);
    await other.edit(PRODUCT, 'Theirs');
    await app.page.bringToFront();
    await tellEdited(app);
    await see(app.element(PRODUCT), 'Theirs');
    await yes.click({ timeout: 1000 }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 700));
    assert.equal(await yes.count(), 0, 'the question is still there');
    assert.equal(readFileSync(target, 'utf8'), before, 'the other report was saved');
  });
}

flow('83. Showing the other report warns about the typed text, offers a copy, and no key loses it', CODE, async ({ app, newPage }) => {
  await app.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await typeXml(app);
  const { banner } = await takeOver(app, newPage, newReport('warned-target'));
  await banner.getByText(/Afficher warned-target.rptdesign le perd/).waitFor();
  await app.page.keyboard.press('Escape');
  assert.equal(await banner.getByRole('button', { name: 'Fermer', exact: true }).isDisabled(), true);
  await banner.getByRole('button', { name: 'Copier le texte' }).click();
  assert.match(await until('a copy', () => app.page.evaluate(() => navigator.clipboard.readText())), /Typed<\/text/);
  await banner.waitFor();
  await typedXml(app).waitFor();
  await banner.getByRole('button', { name: /^Afficher / }).click();
  await banner.waitFor({ state: 'detached' });
  await app.bar.getByText(/^warned-target/).waitFor();
  assert.equal(await typedXml(app).count(), 0);
  await unsaved(app, false);
});

flow('84. Typing on while my own window opens another report: said in its own words', CODE, async ({ app }) => {
  const row = await fileRow(app, newReport('typed-on-target'));
  const opening = await holdAnswer(app, '**/api/open');
  await row.click();
  await opening.done;
  await typeXml(app);
  opening.release();
  const banner = app.dialog('Un autre BIRT est ouvert');
  await banner.getByText('typed-on-target.rptdesign est ouvert. Vous avez continué à taper dans 84-Typing-on-while-my-own-window-opens-another-report-said-in-its-own-words.rptdesign.').waitFor();
  await banner.getByRole('button', { name: /^Revenir à / }).click();
  await banner.waitFor({ state: 'detached' });
  await typedXml(app).waitFor();
  await app.saved();
});

flow('85. The word about another report goes away when mine is open again', CODE, async ({ app, report, newPage }) => {
  await typeXml(app);
  const { other, banner } = await takeOver(app, newPage, newReport('passing-target'));
  await other.page.bringToFront();
  await other.button(/^Ouvrir un BIRT/).click();
  await other.dialog(/^Ouvrir un BIRT/).getByRole('button', { name: path.basename(report) }).first().click();
  await until('mine', async () => (await openInEngine()) === report);
  await app.page.bringToFront();
  await banner.waitFor({ state: 'detached' });
  await typedXml(app).waitFor();
  await app.saved();
  assert.match(readFileSync(report, 'utf8'), /Typed<\/text/);
});

flow('86. After the engine started again: what is unsaved can be copied, and the file opened again', { ...CODE, restarts: true }, async ({ app, report }) => {
  await app.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await app.edit(TITLE, 'Mine');
  await stack.restartDaemon();
  await tellEdited(app);
  await app.page.getByText(/Le moteur BIRT a redémarré. Les modifications non enregistrées/).waitFor();
  await app.page.getByRole('button', { name: 'Copier le texte' }).click();
  assert.match(await until('a copy', () => app.page.evaluate(() => navigator.clipboard.readText())), />Mine</);
  await see(app.element(TITLE), 'Mine');
  await app.page.getByRole('button', { name: 'Rouvrir le fichier, sans elles' }).click();
  await see(app.element(TITLE), 'Best Selling Product');
  await unsaved(app, false);
  assert.equal(await openInEngine(), report);
  await app.edit(TITLE, 'Again');
  await app.saved();
});

flow('87. XML typed here does not erase what another tab changed in the same report', CODE, async ({ app, newPage }) => {
  const other = await newPage();
  await other.edit(TITLE, 'Theirs');
  await app.page.bringToFront();
  await app.element(PRODUCT).click();
  await typeXml(app);
  await app.page.keyboard.press('ControlOrMeta+s');
  const back = app.panel('code').getByRole('button', { name: 'Reprendre mon texte' });
  await back.waitFor();
  await see(app.element(TITLE), 'Theirs');
  assert.match(await engineXml(), />Theirs</);
  await back.click();
  await typedXml(app).waitFor();
});

flow('88. Discard and open, after an engine that started again: the other report opens', { ...CODE, restarts: true }, async ({ app }) => {
  const target = newReport('restarted-target');
  await app.edit(TITLE, 'Mine');
  await stack.restartDaemon();
  await pickAnother(app, target);
  await app.dialog(UNSAVED).getByText('Ne pas enregistrer').click();
  await until('the other report', async () => (await openInEngine()) === target);
  await app.bar.getByText(/^restarted-target/).waitFor();
});

flow('89. A slow start does not take away the report opened meanwhile', { ...CODE, restarts: true }, async ({ app }) => {
  const target = newReport('meanwhile-target');
  await stack.restartDaemon();
  const health = await holdAnswer(app, '**/api/health');
  await app.page.reload();
  await health.done;
  // Nothing is open yet: the button is there twice
  await app.button(/^Ouvrir un BIRT/).first().click();
  const address = app.dialog(/^Ouvrir un BIRT/).getByPlaceholder(/^Collez le chemin/);
  await address.fill(target);
  await address.press('Enter');
  await app.bar.getByText(/^meanwhile-target/).waitFor();
  await app.edit(TITLE, 'Mine');
  health.release();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.equal(await app.dialog(UNSAVED).count(), 0, 'a question nobody asked for');
  assert.equal(await openInEngine(), target);
  await app.bar.getByText(/^meanwhile-target/).waitFor();
});

flow('90. The "save as" window goes away with its report', {}, async ({ app, newPage }) => {
  await app.edit(TITLE, 'Mine');
  await app.button('Enregistrer sous').click();
  const form = app.dialog('Enregistrer le BIRT sous');
  await form.getByLabel('Nom du fichier').fill('mine-again.rptdesign');
  const other = await leaveElsewhere(app, newPage, newReport('save-as-target'));
  await other.edit(PRODUCT, 'Theirs');
  await app.page.bringToFront();
  await tellEdited(app);
  await see(app.element(PRODUCT), 'Theirs');
  await form.waitFor({ state: 'detached' });
});

flow('91. Save, clicked while typed XML is being applied, keeps what another tab changed', { panels: ['code', 'visual'], settings: { 'auto-apply': 'on', 'auto-apply-delay': '5000', ...FILES } }, async ({ app, report, newPage }) => {
  const original = readFileSync(report, 'utf8');
  const other = await newPage();
  await other.edit(TITLE, 'Theirs');
  await app.page.bringToFront();
  await app.element(PRODUCT).click();
  await typeXml(app);
  await app.button(/^Enregistrer \(/).click();
  const back = app.panel('code').getByRole('button', { name: 'Reprendre mon texte' });
  await back.waitFor();
  await new Promise((resolve) => setTimeout(resolve, 6000));
  assert.match(await engineXml(), />Theirs</);
  assert.equal(readFileSync(report, 'utf8'), original);
  await back.click();
  await typedXml(app).waitFor();
});

/** The text of a label typed in the XML, and set aside because another tab changed that label or another one */
async function typedOverTheirs(app, newPage, label) {
  const other = await newPage();
  await other.edit(label, 'Theirs');
  await app.page.bringToFront();
  // Its line comes into view
  await app.element(PRODUCT).click();
  await typeXml(app);
  await app.button(/^Enregistrer \(/).click();
  await app.panel('code').getByRole('button', { name: 'Reprendre mon texte' }).click();
}

flow('92. Taking back typed XML keeps what another tab changed', CODE, async ({ app, report, newPage }) => {
  await typedOverTheirs(app, newPage, TITLE);
  await typedXml(app).waitFor();
  await app.button(/^Enregistrer \(/).click();
  await until('both saved', () => />Typed</.test(readFileSync(report, 'utf8')));
  assert.match(readFileSync(report, 'utf8'), />Theirs</, 'the change of the other tab is gone');
});

flow('93. Typed XML and another tab changed the same line: the user chooses', CODE, async ({ app, report, newPage }) => {
  await typedOverTheirs(app, newPage, PRODUCT);
  const code = app.panel('code');
  const mine = code.getByRole('button', { name: 'Garder mon texte' });
  await mine.waitFor();
  assert.match(await code.getByRole('alert').innerText(), /Typed[^]*Theirs/);
  assert.match(await engineXml(), />Theirs</);
  await mine.click();
  await typedXml(app).waitFor();
  await app.button(/^Enregistrer \(/).click();
  await until('mine saved', () => />Typed</.test(readFileSync(report, 'utf8')));
  assert.doesNotMatch(readFileSync(report, 'utf8'), />Theirs</);
});

// The code editor (Monaco) is updated every month: what it could lose without any error is tried here
const SCRIPT = '<method name="onPrepare"><![CDATA[var total = 1;\n]]></method>';
const withScript = (xml) => xml.replace('<label id="29">', `<label id="29">${SCRIPT}`);
const suggestions = (page) => page.locator('.suggest-widget.visible .monaco-list-row');
/** The names proposed for what is typed */
async function proposed(page, typed) {
  await page.keyboard.type(typed);
  await page.keyboard.press('Control+Space');
  await suggestions(page).first().waitFor();
  return (await suggestions(page).allInnerTexts()).join('\n');
}

flow('94. XML editor: tags proposed, a block folded, a colour picked', { panels: ['code'], settings: { 'auto-apply': 'off' } }, async ({ app }) => {
  const { page } = app;
  const code = app.panel('code');
  // The editor opens at the body: back to the top
  const top = async () => {
    // In the middle: the first line can be half hidden
    await code.locator('.monaco-editor').first().click();
    // Monaco reads the keys of the system it runs on
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowUp' : 'Control+Home');
  };
  await top();
  await code.locator('.view-line', { hasText: '<report' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.match(await proposed(page, '<data-so'), /data-sources/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');

  // The first block that can be folded after the report itself
  const lines = () => code.locator('.view-line').allInnerTexts().then((all) => all.join('\n'));
  const before = await lines();
  const folded = async () => (await code.locator('.codicon-folding-collapsed').count()) === 1 && (await lines()) !== before;
  // Just after an edit, the editor looks for the blocks again and can miss a click
  await until('a folded block', async () => {
    if (await folded()) return true;
    await code.locator('.codicon-folding-expanded').nth(1).click();
    await new Promise((resolve) => setTimeout(resolve, 500));
    return folded();
  });
  await code.locator('.codicon-folding-collapsed').click();

  await top();
  await page.keyboard.press('ControlOrMeta+f');
  await page.keyboard.type('#4B6987');
  await page.keyboard.press('Escape');
  await code.locator('.colorpicker-color-decoration').first().click();
  await page.locator('.colorpicker-widget').waitFor();
});

flow('95. Script and formula editors: JavaScript proposed, without the browser', { panels: ['code', 'visual'], change: withScript }, async ({ app }) => {
  const { page } = app;
  const code = app.panel('code');
  await app.element(TITLE).click();
  await code.getByRole('radio', { name: /^Scripts/ }).or(code.getByRole('tab', { name: /^Scripts/ })).or(code.getByRole('button', { name: /^Scripts/ })).first().click();
  await code.locator('.view-line', { hasText: 'var total' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.match(await proposed(page, 'Mat'), /Math/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await page.keyboard.type('windo');
  await page.keyboard.press('Control+Space');
  await page.locator('.suggest-widget.visible').waitFor();
  assert.doesNotMatch((await suggestions(page).allInnerTexts()).join('\n'), /^window\b/m);
  await page.keyboard.press('Escape');

  // The formula editor, on a data item: it proposes what BIRT offers at this place
  await app.togglePanel('Code');
  await app.element(54).click();
  await page.getByRole('button', { name: /^Éditeur de formule/ }).first().click();
  const builder = app.dialog(/^Éditeur de formule/);
  await builder.locator('.view-lines').click();
  // A list asked for while the editor still loads only has the words of the text
  await until('the columns proposed', async () => {
    await page.keyboard.press('ControlOrMeta+a');
    await proposed(page, 'row.');
    await new Promise((resolve) => setTimeout(resolve, 700));
    return /PRODUCTNAME/.test((await suggestions(page).allInnerTexts()).join('\n'));
  });
});

const NET = '<list-property name="computedColumns"><structure><property name="name">Net</property><expression name="expression" type="javascript">1</expression><property name="dataType">decimal</property></structure></list-property>';
const withNetInChart = (xml) => withChart(xml, 'dataSetRow["Net"]').replace(/<oda-data-set [^>]*name="Total Sales By Product"[^>]*>/, (tag) => `${tag}${NET}`);

flow('98. A name that is refused says why in the language of the page', { change: withNetInChart, settings: FILES }, async ({ app }) => {
  const { page } = app;
  await page.getByText('Total Sales By Product', { exact: true }).last().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Colonnes calculées et filtres' }).click();
  const rules = app.dialog(/^Colonnes calculées et filtres/);
  await rules.getByRole('button', { name: /^Modifier/ }).first().click();
  await rules.getByRole('textbox').first().fill('Other');
  await rules.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await rules.getByText('Pas renommé : l’élément #902 lit « Net » d’une façon qui ne peut pas être changée ici.').waitFor();
  await page.keyboard.press('Escape');

  await stack.daemonFetch(`/api/element/${TITLE}/rename`, { method: 'POST', json: { name: 'Taken' } });
  await tellEdited(app);
  const before = await inEngine();
  const name = page.locator('[data-tour="properties"] [data-property="name"] input');
  for (const [typed, said] of [['Taken', 'Ce nom existe déjà.'], ['a.b', /BIRT refuse ce nom/]]) {
    await app.element(PRODUCT).click();
    await page.locator('[data-tour="properties"]').getByRole('radio', { name: 'All' }).click();
    await name.fill(typed);
    await name.press('Enter');
    await page.getByText(said).first().waitFor();
  }
  assert.equal(await inEngine(), before);
});

flow('99. Another tab edits the report while the XML request is on its way', CODE, async ({ app, report, newPage }) => {
  const original = readFileSync(report, 'utf8');
  const other = await newPage();
  await app.page.bringToFront();
  await app.element(PRODUCT).click();
  await typeXml(app);
  const request = await hold(app, '**/api/xml');
  const answer = app.page.waitForResponse('**/api/xml');
  try {
    await app.page.keyboard.press('ControlOrMeta+s');
    await request.asked;
    await other.edit(TITLE, 'Theirs');
  } finally {
    request.release();
  }
  assert.equal((await answer).status(), 409);
  await app.panel('code').getByRole('button', { name: 'Reprendre mon texte' }).click();
  await typedXml(app).waitFor();
  assert.match(await engineXml(), />Theirs</);
  assert.equal(readFileSync(report, 'utf8'), original);
});

flow('100. A late save reply keeps the next edit recoverable after an engine restart', { ...CODE, restarts: true }, async ({ app, report }) => {
  await app.edit(TITLE, 'Earlier');
  const reply = await holdAnswer(app, '**/api/save');
  const answer = app.page.waitForResponse('**/api/save');
  try {
    await app.page.keyboard.press('ControlOrMeta+s');
    await reply.done;
    await app.edit(TITLE, 'Later');
    await stack.restartDaemon();
  } finally {
    reply.release();
  }
  await answer;
  await tellEdited(app);
  assert.match(readFileSync(report, 'utf8'), />Earlier</);
  await app.page.getByText(/Le moteur BIRT a redémarré. Les modifications non enregistrées/).waitFor();
  await see(app.element(TITLE), 'Later');
});

flow('101. The welcome tour identifies the Help button that opens it again', { settings: { tours: '{"offered":false,"done":[]}' } }, async ({ app }) => {
  const hint = app.page.getByText(/Vous pourrez relancer ce tuto/);
  const icon = hint.getByRole('img', { name: 'Aide' });
  await icon.waitFor();
  assert.doesNotMatch(await hint.innerText(), /\{icon\}/);
  const drawing = (locator) => locator.evaluate((svg) => svg.innerHTML);
  assert.equal(await drawing(icon), await drawing(app.button('Aide').locator('svg')));
});

flow('102. Clicking XML selects the named label in the path and the outline', {
  ...CODE, change: (xml) => xml.replace('<label id="51">', '<label name="NetSales" id="51">'),
}, async ({ app }) => {
  await app.element(PRODUCT).click();
  await app.panel('code').locator('.view-line', { hasText: /Revenue<\/text/ }).click();
  await see(app.page.getByRole('navigation', { name: 'Chemin de la sélection' }).locator('[aria-current]'), 'NetSales');
  await app.panel('code').getByRole('navigation').getByRole('button', { name: 'NetSales' }).waitFor();
  const row = app.outline(REVENUE);
  assert.equal(await row.getAttribute('aria-selected'), 'true');
  const number = row.getByText('#51', { exact: true });
  await number.waitFor();
  const color = (locator) => locator.evaluate((el) => getComputedStyle(el).color);
  assert.equal(await color(number), await color(row));
});

flow('103. Only movable borders have handles, and they move during the drag', {
  change: (xml) => xml.replace('</body>', `<grid id="810">
    <column id="811"/><column id="812"/><column id="813"/>
    <row id="814"><cell id="815"><property name="colSpan">2</property><property name="rowSpan">2</property></cell><cell id="816"/></row>
    <row id="817"><cell id="818"/></row>
  </grid></body>`),
}, async ({ app }) => {
  const first = app.element(48);
  const column = '[title^="Changer la largeur de la colonne"]';
  const row = '[title^="Changer la hauteur de la ligne"]';
  await app.element(50).waitFor();
  assert.equal(await app.element(50).locator(column).count(), 0);
  const merged = app.element(815);
  await merged.waitFor();
  assert.equal(await merged.locator(`${column}, ${row}`).count(), 0);
  for (const [handle, side] of [[column, 'width'], [row, 'height']]) {
    const before = await first.boundingBox();
    const box = await first.locator(handle).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const { mouse } = app.page;
    await mouse.move(x, y);
    await mouse.down();
    try {
      await mouse.move(x + 25, y + 25, { steps: 5 });
      assert.ok((await first.boundingBox())[side] > before[side] + 5, side);
      await mouse.move(x, y);
    } finally {
      await mouse.up();
    }
    await unsaved(app, false);
  }
});

flow('104. File actions precede the layout menu, and the AI picker names the agent and model', { panels: ['visual', 'ai'] }, async ({ app }) => {
  const layout = app.button('Disposition des panneaux');
  const picker = app.panel('ai').getByTitle(/Agent.*Claude Code.*Modèle/);
  await picker.click();
  await app.page.getByRole('radiogroup', { name: 'Agent' }).getByRole('radio', { name: 'Claude Code' }).waitFor();
  await app.page.getByRole('radiogroup', { name: 'Modèle' }).waitFor();
  await app.page.keyboard.press('Escape');
  assert.ok((await app.save.boundingBox()).x < (await layout.boundingBox()).x);
  await layout.click();
  await app.page.getByRole('menuitemcheckbox', { name: 'Code + Visuel', exact: true }).click();
  await app.panel('code').waitFor();
  await app.panel('ai').waitFor({ state: 'hidden' });
  await app.button('Switch to English').click();
  await app.button('Panel layout').waitFor();
});

flow('105. A JDBC password field explains who can read the stored password', { settings: { 'sidebar-sections': '["structure","data"]' } }, async ({ app }) => {
  await app.page.getByRole('button', { name: 'Nouvelle source de données' }).click();
  const form = app.dialog('Nouvelle source de données');
  const password = form.locator('input[type="password"]');
  await password.waitFor();
  const hint = await password.getAttribute('aria-describedby');
  assert.ok(hint);
  const warning = form.locator(`[id="${hint}"]`);
  await warning.waitFor();
  assert.match(await warning.innerText(), /toute personne qui a le fichier peut le lire/);
});

flow('106. Properties accept a custom size, font and colour together', {}, async ({ app }) => {
  await app.element(TITLE).click();
  const properties = app.page.locator('[data-tour="properties"]');
  await properties.getByRole('radio', { name: 'All' }).click();
  const values = { fontSize: '17.5pt', fontFamily: 'Example Sans', color: '#547ABC' };
  const titleXml = async () => (await engineXml()).match(/<label id="29">[\s\S]*?<\/label>/)?.[0] ?? '';
  for (const [name, value] of Object.entries(values)) {
    const field = properties.locator(`[data-property="${name}"] input:not([type="color"])`);
    await field.fill(value);
    await field.press('Enter');
    await until(name, async () => (await titleXml()).includes(value));
  }
  const xml = await titleXml();
  // BIRT quotes a family name with spaces.
  for (const [name, value] of Object.entries(values)) {
    const written = name === 'fontFamily' ? `"${value}"` : value;
    assert.ok(xml.includes(`name="${name}">${written}</property>`), xml);
  }
});

flow('107. Git keeps the draft message and saves typed XML before a slow commit', CODE, async ({ app, report }) => {
  const { page } = app;
  // Simulate only Git. The XML editor, apply and save use the real engine and file.
  await page.route('**/api/versions/git/state?*', (route) => route.fulfill({ json: { state: 'new', repository: { branch: 'main' } } }));
  await page.route('**/api/versions/git/changes?*', (route) => route.fulfill({ status: 400, json: { error: 'List unavailable' } }));
  const versions = app.dialog('Versions et Git');
  const message = versions.getByRole('textbox', { name: 'Message du commit' });
  const openGit = async () => {
    await app.button('Versions et Git').click();
    await versions.getByRole('radio', { name: 'Git', exact: true }).click();
  };
  await app.element(PRODUCT).click();
  await typeXml(app);
  await openGit();
  await message.fill('Change the heading');
  await page.keyboard.press('Escape');
  await versions.waitFor({ state: 'hidden' });
  await openGit();
  assert.equal(await message.inputValue(), 'Change the heading');
  const gate = Promise.withResolvers();
  await page.route('**/api/versions/git/commit', async (route) => {
    await gate.promise;
    await route.fulfill({ json: { id: '12345678' } });
  });
  try {
    const [request] = await Promise.all([
      page.waitForRequest('**/api/versions/git/commit'),
      versions.getByRole('button', { name: 'Enregistrer et commit' }).click(),
    ]);
    assert.equal(request.postDataJSON().message, 'Change the heading');
    assert.match(readFileSync(report, 'utf8'), />Typed</);
    await versions.getByText(/Git attend une signature ou un contrôle/).waitFor();
  } finally {
    gate.resolve();
  }
  await versions.getByText(/12345678/).waitFor();
});

flow('108. XML folds a whole tag even when its contents have no indentation', CODE, async ({ app }) => {
  const { keyboard } = app.page;
  const code = app.panel('code');
  await code.locator('.monaco-editor').first().click();
  await keyboard.press('ControlOrMeta+a');
  await keyboard.insertText('<report>\n<body>\n<label>\n<![CDATA[a < b]]>\n</label>\n</body>\n</report>');
  const lines = code.locator('.view-line');
  await code.locator('.view-line', { hasText: 'CDATA' }).waitFor();
  await code.locator('.codicon-folding-expanded').nth(1).click();
  await code.locator('.codicon-folding-collapsed').waitFor();
  const shown = (await lines.allInnerTexts()).join('\n');
  assert.match(shown, /<body>/);
  assert.match(shown, /<\/body>/);
  assert.doesNotMatch(shown, /label|CDATA/);
});

flow('109. Cmd+S commits a focused inspector field before saving to disk', {}, async ({ app, report }) => {
  await app.element(TITLE).click();
  const properties = app.page.locator('[data-tour="properties"]');
  await properties.getByRole('radio', { name: 'All', exact: true }).click();
  const field = properties.locator('[data-property="text"] textarea');
  await field.waitFor();
  await field.click();
  await field.fill('Saved From Focused Field');
  await app.page.keyboard.press('ControlOrMeta+s');
  await until('saved text on disk', () => readFileSync(report, 'utf8').includes('Saved From Focused Field'));
  await unsaved(app, false);
});

flow('110. Selecting another element clears stale inspector so Bold never modifies the previous selection', {}, async ({ app }) => {
  await app.element(TITLE).click();
  const bold = app.panel('visual').getByRole('button', { name: /^Gras/ });
  await bold.waitFor();
  const gate = await hold(app, `**/api/element/${PRODUCT}`);
  try {
    await app.element(PRODUCT).click();
    await gate.asked;
    // Format controls must not stay enabled with the previous element's inspector
    assert.equal(await bold.count(), 0);
  } finally {
    gate.release();
  }
  await bold.waitFor();
  await bold.click();
  // PRODUCT inherits bold from the table header row, so toggling Bold writes fontWeight=normal on #49
  await until('PRODUCT fontWeight toggled', async () => {
    const xml = await engineXml();
    const productXml = xml.match(/<label id="49">[\s\S]*?<\/label>/)?.[0] ?? '';
    return productXml.includes('name="fontWeight">normal</property>');
  });
  const titleXml = (await engineXml()).match(/<label id="29">[\s\S]*?<\/label>/)?.[0] ?? '';
  assert.ok(!titleXml.includes('name="fontWeight"'), 'previous selection TITLE must stay untouched');
});

flow('111. Trust dialog dismisses automatically when another report replaces the active one', {
  panels: ['visual', 'preview'],
  settings: { 'auto-render': 'off' },
  change: (xml) => xml.replace('<page-setup>', '<property name="eventHandlerClass">evil.SmokeHandler</property><page-setup>'),
}, async ({ app }) => {
  await app.button(/^Générer/).click();
  const trust = app.dialog(/Faites-vous confiance/);
  await trust.waitFor();
  const other = newReport('trust-replaced-target');
  const opened = await stack.daemonFetch('/api/open', { method: 'POST', json: { path: other } });
  assert.equal(opened.status, 200);
  await tellEdited(app);
  await trust.waitFor({ state: 'detached' });
  await app.bar.getByText(/^trust-replaced-target/).waitFor();
});

flow('112. Refused outline rename keeps the typed name in the input for correction', {}, async ({ app }) => {
  await stack.daemonFetch(`/api/element/${TITLE}/rename`, { method: 'POST', json: { name: 'TakenName' } });
  await tellEdited(app);
  await app.outline(PRODUCT).click();
  await app.page.keyboard.press('F2');
  const box = app.outline(PRODUCT).locator('input');
  await box.waitFor();
  await box.fill('TakenName');
  await box.press('Enter');
  await app.page.getByRole('alert').waitFor();
  // The box must stay open with the refused draft so the user can fix it
  assert.equal(await box.inputValue(), 'TakenName');
  await box.fill('TakenName2');
  await box.press('Enter');
  await box.waitFor({ state: 'detached' });
  await until('renamed element saved in engine', async () => (await engineXml()).includes('name="TakenName2"'));
});

const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4YGCAFTEMLQkARmxIAeJ265UAAAAASUVORK5CYII=';
/** Files as the computer gives them: `type` is a drag event or "paste", at the middle of an element, or a little above its bottom */
const giveFiles = (locator, type, files, low = false) =>
  locator.evaluate((el, { type, files, low }) => {
    const data = new DataTransfer();
    for (const { name, mime, base64 } of files) data.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name, { type: mime }));
    const box = el.getBoundingClientRect();
    const shared = { bubbles: true, cancelable: true };
    const event = type === 'paste'
      ? new ClipboardEvent('paste', { ...shared, clipboardData: data })
      : new DragEvent(type, { ...shared, dataTransfer: data, clientX: box.left + box.width / 2, clientY: low ? box.bottom - 1 : box.top + 1 });
    return !el.dispatchEvent(event);
  }, { type, files, low });
const png = (name) => ({ name, mime: 'image/png', base64: DOT });
/** Those shown by the images of the report, without the one of the sample */
const picturesIn = (xml) => [...xml.matchAll(/<property name="imageName">([^<]*)</g)].map((m) => m[1]).filter((name) => name !== 'sample-bars.png');

flow('113. A picture pasted from the clipboard goes in at the selection, and the latest copy wins', { panels: ['visual', 'code', 'ai'] }, async ({ app }) => {
  const { page } = app;
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const copyPicture = () => page.evaluate(async (base64) => {
    const blob = new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/png' });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }, DOT);
  const before = await engineXml();
  await copyPicture();
  await app.element(PRODUCT).click();
  await page.keyboard.press('ControlOrMeta+v');
  const xml = await until('the pasted picture', async () => ((now) => picturesIn(now).length === 1 && now)(await engineXml()));
  // After the selected label, in its cell
  assert.match(xml, /<label id="49">(?:(?!<\/cell>)[\s\S])*<image id="\d+">/);
  await app.element(48).locator('img[src^="/api/image/"]').waitFor();
  // The new image stays selected. Another paste changes it in place.
  await giveFiles(page.locator('body'), 'paste', [png('replacement.png')]);
  await until('only the replacement is shown', async () => picturesIn(await engineXml()).join() === 'replacement.png');
  await page.keyboard.press('ControlOrMeta+z');
  await until('undo restores the first picture', async () => (await engineXml()) === xml);
  await page.keyboard.press('ControlOrMeta+z');
  await until('one undo takes it all back', async () => (await engineXml()) === before);

  // An element copied after the picture is the one that is pasted, once
  await app.element(TITLE).click();
  const kept = page.waitForResponse(`**/api/element/${TITLE}/copy`);
  await page.keyboard.press('ControlOrMeta+c');
  await (await kept).finished();
  await until('the copy in the clipboard', () => page.evaluate(async () => (await navigator.clipboard.readText()).includes('#29')));
  await page.keyboard.press('ControlOrMeta+v');
  const titles = async () => (await engineXml()).split('>Best Selling Product<').length - 1;
  await until('the pasted label', async () => (await titles()) === 2);
  // And a picture copied after the element
  await copyPicture();
  await app.element(PRODUCT).click();
  await page.keyboard.press('ControlOrMeta+v');
  await until('the picture', async () => picturesIn(await engineXml()).length === 1);
  await page.waitForTimeout(400);
  assert.equal(await titles(), 2, 'the element is not pasted too');

  // The fields keep their own paste: the chat takes the picture, the report does not
  const after = await engineXml();
  // With a copied element still available, pasting in a dialog must not paste it behind the dialog.
  await app.button('Réglages').click();
  const close = app.dialog('Réglages').getByRole('button', { name: 'Fermer' }).first();
  await close.focus();
  await page.keyboard.press('ControlOrMeta+v');
  await page.waitForTimeout(400);
  assert.equal(await engineXml(), after, 'paste in a dialog leaves the report alone');
  await close.click();
  await app.panel('ai').locator('textarea').click();
  await page.keyboard.press('ControlOrMeta+v');
  await app.panel('ai').getByText('image.png').first().waitFor();
  await app.element(TITLE).dblclick();
  assert.equal(await giveFiles(app.element(TITLE).locator('input'), 'paste', [png('field.png')]), false);
  await page.keyboard.press('Escape');
  await app.panel('code').locator('.view-line').first().click();
  await page.keyboard.press('ControlOrMeta+v');
  // Copying there takes the text, not the element that is selected on the page
  await page.keyboard.press('ControlOrMeta+c');
  await until('the line of the code in the clipboard', async () => /</.test(await page.evaluate(() => navigator.clipboard.readText())));
  await page.waitForTimeout(400);
  assert.equal(await engineXml(), after);
});

flow('114. Picture files dropped on the page go where the mark is, and into the image under the pointer', { panels: ['visual', 'ai'] }, async ({ app }) => {
  const { page } = app;
  const title = app.element(TITLE);
  const before = await engineXml();
  await title.dblclick();
  const field = title.locator('input');
  assert.equal(await giveFiles(field, 'dragover', [png('field.png')]), false);
  assert.equal(await giveFiles(field, 'drop', [png('field.png')]), false);
  await page.keyboard.press('Escape');
  assert.ok(await giveFiles(title, 'dragover', [png('logo.png')], true), 'the page takes the file');
  await until('the mark under the title', async () => /border-b-primary/.test(await title.getAttribute('class')));
  await giveFiles(title, 'drop', [png('logo.png'), png('second.png')], true);
  const both = await until('both pictures, in order', async () => ((xml) => picturesIn(xml).length === 2 && xml)(await engineXml()));
  assert.deepEqual(picturesIn(both), ['logo.png', 'second.png']);
  assert.match(both, /<label id="29">(?:(?!<\/cell>)[\s\S])*logo\.png/);
  assert.doesNotMatch(await title.getAttribute('class'), /border-b-primary/);

  // Another picture on the first one: the same image shows it
  const id = Number(both.match(/<image id="(\d+)">(?:(?!<\/image>)[\s\S])*logo\.png/)[1]);
  const image = app.element(id);
  await giveFiles(image, 'dragover', [png('new.svg')]);
  await image.getByText('Remplacer', { exact: true }).waitFor();
  const svg = { name: 'new.svg', mime: 'image/svg+xml', base64: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>').toString('base64') };
  await giveFiles(image, 'drop', [svg]);
  await until('the new picture', async () => new RegExp(`<image id="${id}">(?:(?!</image>)[\\s\\S])*new\\.svg`).test(await engineXml()));
  assert.equal(picturesIn(await engineXml()).length, 2);

  // The header of the page
  await giveFiles(page.locator('[data-tour="master-header"]'), 'drop', [png('header.png')]);
  await until('the picture in the header', async () => /<page-setup>[\s\S]*header\.png[\s\S]*<\/page-setup>/.test(await engineXml()));

  // Not a picture: said, and nothing changes
  const now = await engineXml();
  await giveFiles(title, 'drop', [{ name: 'notes.txt', mime: 'text/plain', base64: 'bm90ZXM=' }, { name: 'fake.png', mime: 'image/png', base64: 'bm90ZXM=' }]);
  await page.getByText('Non ajouté : notes.txt, fake.png.', { exact: false }).waitFor();
  // The chat keeps its own drop
  await giveFiles(app.panel('ai').locator('textarea'), 'drop', [png('chat.png')]);
  await app.panel('ai').getByText('chat.png').first().waitFor();
  assert.equal(await engineXml(), now);

  // The elements still move, by hand
  await app.element(PRODUCT).dragTo(app.element(REVENUE));
  await until('the label in the other cell', async () => /<label id="49">[\s\S]*?<label id="51">|<label id="51">[\s\S]*?<label id="49">/.test((await engineXml()).match(/<cell id="50">[\s\S]*?<\/cell>/)?.[0] ?? ''));
  assert.notEqual(before, now);
});

/** WCAG 2.2 A and AA, by axe-core: run inside the page, since the policy of the page forbids inline scripts */
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function axeViolations(page) {
  await page.evaluate(axe.source);
  return page.evaluate(async (tags) => {
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: tags } });
    return result.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.map((n) => `${n.target.join(' ')}: ${(n.failureSummary ?? '').replace(/\s+/g, ' ')}`),
    }));
  }, AXE_TAGS);
}
async function accessible(page, view) {
  assert.deepEqual(await axeViolations(page), [], `WCAG 2.2 AA, ${view}`);
}

flow('115. Accessibility: the screens meet WCAG 2.2 AA (axe-core)', {}, async ({ app }) => {
  const { page } = app;
  const reload = async (stored) => {
    for (const [key, value] of Object.entries(stored)) await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`birt-studio-${key}`, value]);
    await page.reload();
    await see(app.element(TITLE), 'Best Selling Product');
  };

  await accessible(page, 'visual');

  await reload({ 'panels-v1': JSON.stringify({ code: true, visual: true }) });
  await app.panel('code').locator('.view-line').first().waitFor();
  await accessible(page, 'code + visual');

  await reload({ 'panels-v1': JSON.stringify({ visual: true, ai: true }) });
  await app.panel('ai').locator('textarea').waitFor();
  await accessible(page, 'visual + AI');

  await reload({ 'panels-v1': JSON.stringify({ visual: true, preview: true }) });
  await app.panel('preview').waitFor();
  await accessible(page, 'visual + preview');

  await app.bar.getByRole('button', { name: 'Réglages', exact: true }).click();
  await app.dialog('Réglages').waitFor();
  await accessible(page, 'settings');
  await page.keyboard.press('Escape');
  await app.dialog('Réglages').waitFor({ state: 'detached' });

  await reload({ 'sidebar-sections': '["structure","data"]' });
  await page.getByRole('button', { name: 'Nouvelle source de données' }).click();
  await app.dialog('Nouvelle source de données').waitFor();
  await accessible(page, 'new data source');
  await page.keyboard.press('Escape');
  await app.dialog('Nouvelle source de données').waitFor({ state: 'detached' });

  // Dark and high contrast too: the canvas keeps its white paper and must stay readable
  await reload({ theme: 'dark', contrast: 'more', 'sidebar-sections': '["structure"]', 'panels-v1': JSON.stringify({ visual: true, ai: true, code: true, preview: true }) });
  await app.panel('ai').locator('textarea').waitFor();
  await app.panel('code').locator('.view-line').first().waitFor();
  await accessible(page, 'dark + high contrast, all panels');
});

flow('116. Properties fields explain themselves in a tooltip on hover and on Tab focus, in both languages', {}, async ({ app }) => {
  const { page } = app;
  await app.element(TITLE).click();
  const properties = page.locator('[data-tour="properties"]');
  await properties.getByRole('radio', { name: 'All' }).click();

  // French interface with the default Eclipse BIRT terms: labels stay English, help is French
  const font = properties.locator('[data-property="fontFamily"]');
  const fontInput = font.locator('input:not([type="color"])').first();
  await fontInput.hover();
  const fontTip = page.getByRole('tooltip').filter({ hasText: 'fontFamily ·' });
  await fontTip.waitFor();
  const frenchHelp = await fontTip.innerText();
  assert.match(frenchHelp, /première police disponible/);
  assert.match(frenchHelp, /tapez une police installée/);
  assert.match(await fontTip.locator('strong').innerText(), /virgules/);
  assert.deepEqual(await fontTip.locator('code').allTextContents(), ['serif', 'sans-serif', 'monospace']);
  assert.match(frenchHelp, /fontFamily · \w+/);
  assert.match(await font.innerText(), /Font/);

  // Hovering does not stop typing in the field
  const before = await engineXml();
  await fontInput.click();
  await fontInput.fill('DejaVu Sans');
  await fontInput.press('Enter');
  await until('the chosen font', async () => (await engineXml()).includes('<property name="fontFamily">"DejaVu Sans"</property>'));
  await page.keyboard.press('ControlOrMeta+z');
  await until('the first font again', async () => (await engineXml()) === before);

  // Keyboard focus, after a Tab, shows the same help
  await page.mouse.move(1590, 990);
  await fontTip.waitFor({ state: 'hidden' });
  await page.keyboard.press('Tab');
  await fontInput.focus();
  await fontTip.waitFor();
  assert.match(await fontTip.innerText(), /première police disponible/);

  // A structure list has its own help on its Add button and its member fields too
  const visibility = properties.locator('[data-property="visibility"]');
  const listTip = page.getByRole('tooltip').filter({ hasText: 'visibility · struct' });
  await visibility.getByRole('button', { name: 'Ajouter' }).hover();
  await listTip.waitFor();
  assert.match(await listTip.innerText(), /Masque cet élément/);
  assert.match(await listTip.innerText(), /Ajouter/);
  await visibility.getByRole('button', { name: 'Ajouter' }).click();
  await visibility.getByRole('button', { name: 'Annuler' }).hover();
  const cancelTip = page.getByRole('tooltip').filter({ hasText: 'Fermer le formulaire sans enregistrer' });
  await cancelTip.waitFor();
  await visibility.getByText('Format', { exact: true }).first().hover();
  const memberTip = page.getByRole('tooltip').filter({ hasText: 'visibility.format ·' });
  await memberTip.waitFor();
  assert.match(await memberTip.innerText(), /où masquer l’élément/);
  await visibility.getByRole('button', { name: 'Annuler' }).click();
  await visibility.getByText('Visibility', { exact: true }).first().hover();
  await listTip.waitFor();
  assert.match(await listTip.innerText(), /Masque cet élément/);

  // English interface: the same field explains itself in English
  await app.button('Switch to English').click();
  await app.button('Passer en français').waitFor();
  await fontInput.hover();
  await fontTip.waitFor();
  const englishHelp = await fontTip.innerText();
  assert.match(englishHelp, /type any installed font/);
  assert.match(englishHelp, /commas/);
  assert.match(englishHelp, /fontFamily · \w+/);
  await page.keyboard.press('Escape');
  await fontTip.waitFor({ state: 'hidden' });
  await page.getByRole('textbox', { name: 'Font', exact: true }).first().hover();
  const toolbarTip = page.getByRole('tooltip').filter({ hasText: 'first available font' });
  await toolbarTip.waitFor();
  assert.doesNotMatch(await toolbarTip.innerText(), /fontFamily ·/);

  // Real dark mode (default charcoal theme): the tooltip stays dark and stands out from the dark background
  await page.evaluate(() => localStorage.setItem('birt-studio-theme', 'dark'));
  await page.reload();
  await see(app.element(TITLE), 'Best Selling Product');
  await app.element(TITLE).click();
  await properties.getByRole('radio', { name: 'All' }).click();
  await fontInput.hover();
  await fontTip.waitFor();
  const darkLook = await fontTip.evaluate((el) => {
    const box = el.closest('[data-side]') ?? el;
    const tip = getComputedStyle(box);
    const panel = getComputedStyle(document.body);
    const ctx = document.createElement('canvas').getContext('2d');
    const toRgb = (css) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    return {
      rawBg: tip.backgroundColor,
      bg: toRgb(tip.backgroundColor),
      fg: toRgb(tip.color),
      bodyBg: toRgb(panel.backgroundColor),
    };
  });
  const lum = ([r, g, b]) => {
    const [lr, lg, lb] = [r, g, b].map((v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  };
  assert.ok(lum(darkLook.bg) < 0.15, `dark tooltip background should stay dark, got ${JSON.stringify(darkLook)}`);
  assert.ok(lum(darkLook.fg) > 0.6, `dark tooltip text should stay light, got ${JSON.stringify(darkLook)}`);
  assert.notDeepEqual(darkLook.bg, darkLook.bodyBg, `dark tooltip should not blend with background: ${JSON.stringify(darkLook)}`);
});

flow('117. Properties keep their group, colour pickers speak hex, and selecting text in a dialog keeps it open', { settings: { 'sidebar-sections': '["structure","data"]' } }, async ({ app }) => {
  const { page } = app;
  await app.element(TITLE).click();
  const properties = page.locator('[data-tour="properties"]');
  await properties.getByRole('radio', { name: 'Font & Text' }).click();
  assert.equal(await properties.getByRole('radio', { name: 'Font & Text' }).getAttribute('aria-checked'), 'true');

  await page.reload();
  await see(app.element(TITLE), 'Best Selling Product');
  await app.element(TITLE).click();
  await properties.getByRole('radio', { name: 'Font & Text' }).waitFor();
  assert.equal(await properties.getByRole('radio', { name: 'Font & Text' }).getAttribute('aria-checked'), 'true', 'the chosen group stays after a reload');

  const titleXml = async () => (await engineXml()).match(/<label id="29">[\s\S]*?<\/label>/)?.[0] ?? '';
  const color = properties.locator('[data-property="color"]');
  const colorInput = color.locator('input').first();
  assert.match(await colorInput.inputValue(), /^#[0-9a-f]{6}$/i);
  await color.getByText('Font color', { exact: true }).first().hover();
  const fieldTip = page.getByRole('tooltip').filter({ hasText: 'color · color' });
  await fieldTip.waitFor();
  await color.getByRole('button', { name: 'Choisir une couleur' }).click();
  await fieldTip.waitFor({ state: 'hidden' });
  const picker = page.getByRole('dialog', { name: 'Choisir une couleur' });
  await picker.waitFor();
  const panel = await picker.boundingBox();
  assert.ok(panel && panel.x >= 0 && panel.y >= 0 && panel.x + panel.width <= 1600 && panel.y + panel.height <= 1000, `picker inside the window: ${JSON.stringify(panel)}`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no horizontal scrollbar');
  assert.equal(await picker.locator('input[type="color"]').count(), 0, 'no native RGB picker');
  const hex = picker.getByRole('textbox');
  await hex.waitFor();
  assert.match(await hex.inputValue(), /^#[0-9a-f]{6}$/i);
  await picker.getByRole('slider', { name: 'Teinte' }).waitFor();
  const area = picker.locator('[data-color-area]');
  await area.waitFor();
  const areaBox = await area.boundingBox();
  await page.mouse.click(areaBox.x + areaBox.width - 1, areaBox.y + areaBox.height / 2);
  await until('the picked colour', async () => {
    const found = (await titleXml()).match(/<property name="color">(#[0-9a-f]{6})<\/property>/i);
    return found && found[1].toLowerCase() !== '#000000';
  });
  await picker.getByRole('button', { name: '#ff0000', exact: true }).click();
  await until('the red colour', async () => /<property name="color">#ff0000<\/property>/i.test(await titleXml()));

  // A tooltip still waiting on its hover delay when the picker opens must not appear over it
  await page.mouse.move(1200, 200);
  await color.getByText('Font color', { exact: true }).first().hover();
  await color.getByRole('button', { name: 'Choisir une couleur' }).click();
  await picker.waitFor();
  await page.waitForTimeout(600);
  assert.equal(await page.getByRole('tooltip').filter({ hasText: 'color · color' }).count(), 0);
  await page.keyboard.press('Escape');
  await picker.waitFor({ state: 'detached' });

  await page.getByRole('button', { name: 'Nouvelle source de données' }).click();
  const form = app.dialog('Nouvelle source de données');
  await form.waitFor();
  await form.getByText('Type de base', { exact: true }).waitFor();
  const address = form.getByLabel('Adresse de la base');
  await address.waitFor();
  const mysql = form.getByRole('button', { name: 'MySQL' });
  await mysql.click();
  assert.equal(await mysql.getAttribute('aria-pressed'), 'true');
  assert.equal(await form.getByRole('button', { name: 'PostgreSQL' }).getAttribute('aria-pressed'), 'false');
  const box = await address.boundingBox();
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(4, 4, { steps: 6 });
  await page.mouse.up();
  await form.waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await form.waitFor({ state: 'detached' });
});

flow('118. A dark page keeps chosen colours and picks readable text for the background behind it', { settings: { 'sidebar-sections': '["structure"]', 'visual-dark': 'on' } }, async ({ app }) => {
  const { page } = app;
  const face = app.element(TITLE);
  await face.click();
  const properties = page.locator('[data-tour="properties"]');
  await properties.getByRole('radio', { name: 'All' }).click();
  const color = properties.locator('[data-property="color"] input').first();
  await color.fill('#FFD700');
  await color.press('Enter');
  await until('the gold colour in the XML', async () => /<label id="29">[\s\S]*?<property name="color">#ffd700<\/property>/i.test(await engineXml()));
  // The daemon has the new colour before the browser receives and renders it
  const readStyle = () =>
    page.evaluate(() => {
      const pageEl = document.querySelector('[data-canvas-page]');
      const title = document.querySelector('[data-panel="visual"] [data-element-id="29"]:not([role="treeitem"])');
      const product = document.querySelector('[data-panel="visual"] [data-element-id="49"]:not([role="treeitem"])');
      const of = (el) => {
        const css = getComputedStyle(el);
        return { color: css.color, filter: css.filter };
      };
      return { page: { ...of(pageEl), background: getComputedStyle(pageEl).backgroundColor }, title: of(title), product: of(product) };
    });
  let style;
  await until('the chosen gold stays exact', async () => {
    style = await readStyle();
    return style.title.color === 'rgb(255, 215, 0)';
  });
  assert.equal(style.page.filter, 'none', 'no colour filter on the page');
  assert.notEqual(style.page.background, 'rgb(255, 255, 255)');
  assert.equal(style.title.color, 'rgb(255, 215, 0)', 'the chosen gold stays exact');
  assert.equal(style.product.color, 'rgb(10, 10, 10)', 'dark text stays dark on the light header behind it');
});
