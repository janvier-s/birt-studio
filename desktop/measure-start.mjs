// On a test machine only: where the start time goes, the first time after the installation and the next ones.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
const results = path.resolve(process.argv[2]);
const folder = path.join(process.env.LOCALAPPDATA, 'BIRT Studio');
const app = path.join(folder, 'app');
execFileSync(path.join(results, readdirSync(results).find((f) => f.endsWith('-setup.exe'))), ['/S']);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const time = async (what, work) => { const t = Date.now(); await work(); console.log(`ok  ${what}: ${((Date.now() - t) / 1000).toFixed(1)} s`); };
const answers = async (port) => { while (!(await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.ok, () => false))) await wait(30); };
async function open(what) {
  const t = Date.now();
  spawn(path.join(folder, 'birt-studio.exe'), [], { detached: true, stdio: 'ignore' }).unref();
  while (!(await fetch('http://127.0.0.1:41713/').then(() => true, () => false))) await wait(30);
  const page = Date.now() - t;
  await answers(41713);
  console.log(`ok  ${what}: page after ${(page / 1000).toFixed(1)} s, BIRT after ${((Date.now() - t) / 1000).toFixed(1)} s`);
  await wait(500);
  const logs = path.join(process.env.LOCALAPPDATA, 'io.github.janvier-s.birt-studio', 'logs', 'birt-studio.log');
  console.log(`ok    of which, after our server started: ${readFileSync(logs, 'utf8').split(/\r?\n/).filter((l) => /after \d+ ms/.test(l)).join(' | ').slice(0, 400)}`);
  spawnSync('powershell', ['-NoProfile', '-Command', 'Get-Process birt-studio | % { $_.CloseMainWindow() }']);
  await wait(6000);
}
await open('window, first start');
await open('window, second start');
await open('window, third start');
const node = path.join(app, 'runtime', 'node.exe');
for (const n of [1, 2]) await time(`node alone ${n}`, () => spawnSync(node, ['-e', '0']));
for (const n of [1, 2]) await time(`java alone ${n}`, () => spawnSync(path.join(app, 'runtime', 'java', 'bin', 'java.exe'), ['-version']));
await time('looking for 10 programs with "which"', () => { for (let i = 0; i < 10; i++) spawnSync('which', ['nothing']); });
const t = Date.now();
const server = spawn(node, [path.join(app, 'server', 'index.mjs')], { env: { ...process.env, BIRT_BRIDGE_PORT: '4392' } });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes('Listening') && r()));
console.log(`ok  our server alone: ${((Date.now() - t) / 1000).toFixed(1)} s`); server.kill();
process.exit(0);
