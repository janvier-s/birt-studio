// On a test machine only: installs BIRT Studio for this user, opens it, looks at its page, closes and uninstalls it.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const results = path.resolve(process.argv[2]);
mkdirSync(results, { recursive: true });
const setup = path.join(results, readdirSync(results).find((f) => f.endsWith('-setup.exe')));
const folder = path.join(process.env.LOCALAPPDATA, 'BIRT Studio');
const ps = (script) => execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim();
const ours = () => ps(`Get-Process | ? { $_.Path -like '${folder}*' } | % { $_.ProcessName }`).split(/\s+/).filter(Boolean);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, test, ms = 60000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(400)) {
    const got = await Promise.resolve().then(test).catch(() => null);
    if (got) return got;
  }
  throw new Error(`Never: ${what}`);
}
const done = (what) => console.log(`ok  ${what}`);
const screen = (name) => ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $i.Save('${path.join(results, name)}')`);

let browser;
try {
  execFileSync(setup, ['/S'], { timeout: 240000 });
  const exe = path.join(folder, 'birt-studio.exe');
  assert.ok(existsSync(exe), `installed: ${readdirSync(folder)}`);
  done('installed');

  // Lets this test look inside the window: a setting of Windows for tests, the app has none
  for (const root of ['HKCU', 'HKLM']) execFileSync('reg', ['add', `${root}\\Software\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments`, '/v', 'birt-studio.exe', '/t', 'REG_SZ', '/d', '--remote-debugging-port=9333', '/f'], { stdio: 'ignore' });
  const began = Date.now();
  spawn(exe, [], { detached: true, stdio: 'ignore' }).unref();
  browser = await until('the window', () => chromium.connectOverCDP('http://127.0.0.1:9333'));
  const page = await until('the page', () => browser.contexts()[0].pages().find((p) => p.url().startsWith('http://127.0.0.1:')));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.locator('header').first().waitFor({ timeout: 30000 });
  done(`the page is shown after ${((Date.now() - began) / 1000).toFixed(1)} s, at ${new URL(page.url()).origin}`);
  assert.equal(new URL(page.url()).port, '41713');
  assert.ok(!ours().includes('cmd') && !ours().includes('conhost'), 'no black window');
  await wait(2500);
  await page.screenshot({ path: path.join(results, 'page.png') });
  screen('screen.png');

  // A second start shows the same window
  const before = ours().filter((n) => n === 'java').length;
  spawn(exe, [], { detached: true, stdio: 'ignore' }).unref();
  await wait(3000);
  assert.equal(ours().filter((n) => n === 'java').length, before);
  done('a second start opens nothing new');

  // The page says that something would be lost: the window must wait for its answer (src-tauri/src/closing.rs)
  await page.evaluate(() => {
    const own = globalThis.birtMayClose;
    globalThis.held = { own, asked: 0, answer: 'wait' };
    globalThis.birtMayClose = (first) => { if (first) held.asked++; return held.answer; };
  });
  ps(`Get-Process birt-studio | % { $_.CloseMainWindow() }`);
  await until('the question', () => page.evaluate(() => held.asked === 1), 5000);
  await wait(7000);
  assert.ok(ours().includes('birt-studio'), 'the window waits for the answer');
  await page.evaluate(() => { held.answer = 'stay'; });
  await wait(1500);
  assert.ok(ours().includes('birt-studio'), 'the window stays');
  await page.evaluate(() => { globalThis.birtMayClose = held.own; });
  done('closing asks the page first, and waits');

  await browser.close().catch(() => {});
  ps(`Get-Process birt-studio | % { $_.CloseMainWindow() }`);
  await until('everything ends', () => ours().length === 0, 12000);
  done('closing the window ends everything');
  assert.deepEqual(errors, []);

  execFileSync(path.join(folder, 'uninstall.exe'), ['/S'], { timeout: 120000 });
  await until('uninstalled', () => !existsSync(exe) && !existsSync(path.join(folder, 'app', 'runtime')), 60000);
  done('uninstalled');
} catch (err) {
  console.log(`FAILED  ${err.message}`, ours());
  try { screen('failed.png'); } catch {}
  const log = path.join(process.env.LOCALAPPDATA, 'io.github.janvier-s.birt-studio', 'logs', 'birt-studio.log');
  if (existsSync(log)) writeFileSync(path.join(results, 'birt-studio.log'), readFileSync(log));
  process.exitCode = 1;
} finally {
  process.exit(process.exitCode ?? 0);
}
