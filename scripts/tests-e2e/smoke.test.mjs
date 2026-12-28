// Flows of the interface, in a real Chromium, against a private daemon and server. Run by scripts/test-e2e.sh.
// One app and one browser for all of them. Each flow has its own copy of the sample report and its own browser profile,
// so none depends on the one before. Any uncaught error of the page, or any 5xx answer, fails the flow.
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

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

/** One flow: `open: false` starts with no report. `change`: gives another XML to the sample. `panels`: those on screen */
function flow(name, { open = true, legacy = false, change, panels = ['visual'], settings = {} }, run) {
  test(name, { skip, timeout: 120_000 }, async () => {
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
      page.on('pageerror', (err) => problems.push(`Page error: ${err.stack ?? err.message}`));
      page.on('response', (res) => res.status() >= 500 && problems.push(`${res.status()} ${res.request().method()} ${res.url()}`));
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
      await question.getByRole('button', { name: 'Renommer' }).waitFor({ state: 'hidden' });
      await question.getByText('Fermer', { exact: true }).click();
      await question.waitFor({ state: 'hidden' });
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
  const before = await inEngine();
  const fill = async (n) => {
    await entry(n).click();
    await field('name').fill('Renamed');
    await field('displayName').fill('Typed title');
    await save.click();
    await question.waitFor();
  };
  const kept = async () => {
    await question.waitFor({ state: 'hidden' });
    assert.equal(await field('name').inputValue({ timeout: 1000 }), 'Renamed');
    assert.equal(await field('displayName').inputValue({ timeout: 1000 }), 'Typed title');
    assert.equal(await inEngine(), before);
    assert.equal(await properties.getByRole('alert').count(), 0);
  };
  // A chart reads this one: there is only a button to close
  await fill(1);
  assert.equal(await question.getByRole('button', { name: 'Renommer' }).count(), 0);
  await question.getByText('Fermer', { exact: true }).click();
  await kept();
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
