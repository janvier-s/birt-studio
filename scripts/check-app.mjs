// Checks a folder made by package-runtime.mjs, on the system it is for: node scripts/check-app.mjs <folder> [--keep <folder for the PDF files>]
// It starts it as the window will, makes PDF files, saves, uses the terminal, then checks that nothing is left running.
// BIRT_CHECK_UNDER: a command to put before, such as "sandbox-exec -f <rules>". BIRT_CHECK_REPORTS: a folder of more reports.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

const [folder, , keep] = process.argv.slice(2);
const app = path.resolve(folder);
const WINDOWS = process.platform === 'win32';
// Spaces and accents: the folders of real people have some
const work = mkdtempSync(path.join(os.tmpdir(), 'BIRT é vérif '));
const home = path.join(work, 'réglages');
const under = (process.env.BIRT_CHECK_UNDER ?? '').split(' ').filter(Boolean);
const nodeBin = path.join(app, 'runtime', WINDOWS ? 'node.exe' : 'node');
// Nothing of this computer: no PATH to a Java or a Node
const env = { BIRT_STUDIO_HOME: home, BIRT_WORKSPACE_DIR: work, ...(process.env.BIRT_RUNTIME && { BIRT_RUNTIME: process.env.BIRT_RUNTIME }) };
for (const name of WINDOWS ? ['SystemRoot', 'SystemDrive', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'ComSpec', 'PATHEXT', 'NUMBER_OF_PROCESSORS'] : ['HOME', 'TMPDIR', 'USER', 'LANG']) if (process.env[name]) env[name] = process.env[name];
env.PATH = WINDOWS ? `${process.env.SystemRoot}\\System32;${process.env.SystemRoot}` : '/usr/bin:/bin';

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const until = async (test, ms) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await test()) return true; return false; };
function childrenOf(pid) {
  const out = WINDOWS
    ? execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | % { "$($_.ProcessId) $($_.Name)" }`], { encoding: 'utf8' })
    : execFileSync('/bin/ps', ['-Ao', 'pid=,ppid=,comm='], { encoding: 'utf8' }).split('\n').map((l) => l.trim().split(/\s+/)).filter((l) => l[1] === String(pid)).map((l) => `${l[0]} ${l.slice(2).join(' ')}`).join('\n');
  return out.split(/\r?\n/).filter(Boolean).map((l) => ({ pid: Number(l.split(' ')[0]), name: l }));
}

let log = '';
async function start() {
  const [bin, ...args] = [...under, nodeBin, path.join(app, 'server', 'launch.mjs')];
  const began = Date.now();
  const child = spawn(bin, args, { env, cwd: work, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stderr.setEncoding('utf8').on('data', (text) => { log += text; });
  const line = await new Promise((resolve, reject) => {
    createInterface({ input: child.stdout }).once('line', resolve);
    child.once('exit', (code) => reject(new Error(`ended at once (${code})`)));
    child.once('error', reject);
  });
  const { url, error } = JSON.parse(line);
  assert.ok(url, error);
  const java = childrenOf(child.pid).find((c) => /java/i.test(c.name));
  assert.ok(java, 'Java runs under it');
  return { child, java: java.pid, url, seconds: (Date.now() - began) / 1000 };
}
const done = (what) => console.log(`ok  ${what}`);

const running = [];
try {
  const one = await start();
  running.push(one.child.pid, one.java);
  done(`started in ${one.seconds.toFixed(1)} s`);

  const signIn = await fetch(one.url, { redirect: 'manual' });
  const origin = new URL(one.url).origin;
  const headers = { Cookie: signIn.headers.get('set-cookie').split(';')[0], 'X-Birt-Page': /#key=([\w-]+)/.exec(await signIn.text())[1], Origin: origin, 'Content-Type': 'application/json' };
  const ask = async (at, body) => {
    const res = await fetch(origin + at, { headers, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
    if (!res.ok) throw new Error(`${at}: ${res.status} ${(await res.text()).slice(0, 300)}`);
    return res;
  };
  assert.match(await (await ask('/')).text(), /<div id="root">/);
  done('the page is there');

  const reports = [path.join(app, 'server', 'templates'), ...(process.env.BIRT_CHECK_REPORTS ? [process.env.BIRT_CHECK_REPORTS] : [])]
    .flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith('.rptdesign')).map((f) => path.join(dir, f)));
  for (const from of reports) {
    const name = path.basename(from);
    const file = path.join(work, `Été ${name}`);
    cpSync(from, file);
    await ask('/api/open', { path: file });
    let pdf;
    try {
      pdf = Buffer.from(await (await ask('/api/render', { format: 'PDF', params: {} })).arrayBuffer());
    } catch (err) {
      // One of the user may need a database or a parameter
      if (from.startsWith(app)) throw err;
      if (keep) writeFileSync(path.join(keep, name.replace('.rptdesign', '.txt')), err.message);
      console.log(`--  no PDF of ${name}`);
      continue;
    }
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-', name);
    if (keep) { mkdirSync(keep, { recursive: true }); writeFileSync(path.join(keep, name.replace('.rptdesign', '.pdf')), pdf); }
    done(`PDF of ${name}: ${Math.round(pdf.length / 1024)} KB`);
  }
  const { file, xml } = await (async () => { const at = path.join(work, 'Été lettre.rptdesign'); await ask('/api/open', { path: at }); return { file: at, xml: readFileSync(at, 'utf8') }; })();
  await ask('/api/save', {});
  assert.ok(readFileSync(file, 'utf8').length > xml.length / 2);
  assert.deepEqual(readdirSync(work).filter((f) => f.endsWith('.tmp')), []);
  done('saved');

  process.kill(one.java, 'SIGKILL');
  assert.ok(await until(() => !alive(one.java), 8000));
  assert.equal((await fetch(`${origin}/api/report`, { headers })).status, 502);
  await ask('/api/health');
  one.java = childrenOf(one.child.pid).find((c) => /java/i.test(c.name)).pid;
  running.push(one.java);
  await ask('/api/open', { path: file });
  done('Java stopped: the page is still there and starts it again');

  one.child.stdin.end();
  assert.ok(await until(() => !alive(one.child.pid) && !alive(one.java), 8000), 'still running after the window closed');
  done('closing the window ends everything');

  const two = await start();
  running.push(two.child.pid, two.java);
  process.kill(two.child.pid, 'SIGKILL');
  assert.ok(await until(() => !alive(two.java), 8000), 'Java outlived a crash');
  done('a crash ends Java too');
  assert.ok(!existsSync(path.join(work, 'derby.log')));
} catch (err) {
  console.log(`FAILED  ${err.message}\n--- last messages\n${log.slice(-3000)}`);
  process.exitCode = 1;
} finally {
  for (const pid of running) if (alive(pid)) process.kill(pid, 'SIGKILL');
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}
