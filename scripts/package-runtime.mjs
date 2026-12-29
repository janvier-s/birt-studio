// Puts everything BIRT Studio needs in one folder: Java, Node, BIRT and the app. Nothing of Eclipse or of this computer
// is needed to run it. It can be made for another system than this one: only files are copied.
//   node scripts/package-runtime.mjs --target win-x64|mac-arm64 --web <built page> [--out <folder>]
// BIRT itself comes from BIRT_ENGINE, the "ReportEngine" folder of birt-runtime-4.26.0.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMURIN = 'https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2';
const NODE = 'v26.15.1';
/** Fixed versions, checked after the download */
const TARGETS = {
  'win-x64': {
    java: [`${TEMURIN}/OpenJDK25U-jre_x64_windows_hotspot_25.0.5.1_2.zip`, '3260a1b9899f30ac80d737daafc053042c525249f52d066101fbf81d78d73f25'],
    node: [`https://nodejs.org/dist/${NODE}/node-${NODE}-win-x64.zip`, 'd2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e'],
    javaHome: '.', nodeBin: 'node.exe', terminal: 'win32-x64',
  },
  'mac-arm64': {
    java: [`${TEMURIN}/OpenJDK25U-jre_aarch64_mac_hotspot_25.0.5.1_2.tar.gz`, '70adbb3ce5cf924c8b60dd84272fdd5fba6d021014aa0c1f5cf66a198bd270c5'],
    node: [`https://nodejs.org/dist/${NODE}/node-${NODE}-darwin-arm64.tar.gz`, '61736b6519adcc3142aba5a7cffe0763cd750f96b58a27ea4c95f109d9fe6515'],
    javaHome: 'Contents/Home', nodeBin: 'bin/node', terminal: 'darwin-arm64',
  },
};
const COMPILER = ['https://repo1.maven.org/maven2/org/eclipse/jdt/ecj/3.47.0/ecj-3.47.0.jar', '3f3b20eb897228435ed74d7f15de7a2ca637af3156a46e1000a61230bde70562'];

const { values: args } = parseArgs({ options: { target: { type: 'string' }, web: { type: 'string' }, out: { type: 'string' } } });
const target = TARGETS[args.target];
const host = TARGETS[process.platform === 'win32' ? 'win-x64' : 'mac-arm64'];
const engine = process.env.BIRT_ENGINE;
if (!target || !args.web || !engine) throw new Error('Needed: --target win-x64|mac-arm64, --web <folder>, and BIRT_ENGINE');
const cache = path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Caches' : '.cache', 'birt-studio-app');
const out = path.resolve(args.out ?? path.join(cache, args.target));
if (!existsSync(path.join(args.web, 'index.html'))) throw new Error(`No page in ${args.web}`);
if (existsSync(out) && !existsSync(path.join(out, '.birt-studio-app')) && readdirSync(out).length) throw new Error(`${out} holds something else`);

async function download([url, sha256]) {
  const file = path.join(cache, 'downloads', decodeURIComponent(url.split('/').pop()));
  const right = () => createHash('sha256').update(readFileSync(file)).digest('hex') === sha256;
  if (existsSync(file) && right()) return file;
  mkdirSync(path.dirname(file), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  if (right()) return file;
  rmSync(file);
  throw new Error(`${url} is not the expected file`);
}

/** The one folder inside an archive. `tar` of Mac and Windows also reads zip files. */
async function unpack(what, into) {
  const file = await download(what);
  mkdirSync(into, { recursive: true });
  execFileSync(process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : '/usr/bin/tar', ['-xf', file, '-C', into]);
  return path.join(into, readdirSync(into).find((name) => !name.startsWith('.')));
}

const work = mkdtempSync(path.join(os.tmpdir(), 'birt-studio-package-'));
try {
  const [java, node, hostJava, compiler] = await Promise.all([
    unpack(target.java, path.join(work, 'java')),
    unpack(target.node, path.join(work, 'node')),
    unpack(host.java, path.join(work, 'host')),
    download(COMPILER),
  ]);
  rmSync(out, { recursive: true, force: true });
  const runtime = path.join(out, 'runtime');
  mkdirSync(runtime, { recursive: true });
  writeFileSync(path.join(out, '.birt-studio-app'), `${args.target}\n`);

  // Copied, not moved: the temporary folder may be on another disk
  cpSync(path.join(java, target.javaHome), path.join(runtime, 'java'), { recursive: true, verbatimSymlinks: true });
  cpSync(path.join(node, target.nodeBin), path.join(runtime, path.basename(target.nodeBin)));
  cpSync(path.join(node, 'LICENSE'), path.join(runtime, 'NODE-LICENSE.txt'));
  cpSync(path.join(engine, 'lib'), path.join(runtime, 'birt', 'lib'), { recursive: true });
  for (const name of ['about.html', 'about_files', 'epl-2.0.html', 'notice.html']) cpSync(path.join(engine, '..', name), path.join(runtime, 'birt', name), { recursive: true });

  const sources = path.join(ROOT, 'daemon', 'src');
  const lib = path.join(engine, 'lib');
  execFileSync(path.join(hostJava, host.javaHome, 'bin', 'java'), [
    '-jar', compiler, '-21', '-nowarn', '-encoding', 'UTF-8',
    '-cp', readdirSync(lib).filter((f) => f.endsWith('.jar')).map((f) => path.join(lib, f)).join(path.delimiter),
    '-d', path.join(runtime, 'daemon'),
    ...readdirSync(sources, { recursive: true }).filter((f) => f.endsWith('.java')).map((f) => path.join(sources, f)),
  ], { stdio: 'inherit' });
  cpSync(path.join(ROOT, 'daemon', 'resources'), path.join(runtime, 'daemon'), { recursive: true });

  for (const name of ['LICENSE', 'NOTICE', 'drivers', 'fonts']) cpSync(path.join(ROOT, name), path.join(out, name), { recursive: true });
  cpSync(path.join(ROOT, 'server'), path.join(out, 'server'), { recursive: true, filter: (from) => !path.relative(ROOT, from).split(path.sep).includes('node_modules') });
  cpSync(args.web, path.join(out, 'web', 'dist'), { recursive: true });
  // The terminal: what it runs with, for this system only
  const pty = path.join(ROOT, 'server', 'node_modules', 'node-pty');
  const ptyOut = path.join(out, 'server', 'node_modules', 'node-pty');
  for (const name of ['package.json', 'LICENSE', 'lib', path.join('prebuilds', target.terminal)]) cpSync(path.join(pty, name), path.join(ptyOut, name), { recursive: true, dereference: true, filter: (from) => !from.endsWith('.pdb') });
  // Nano needs native libraries for the target, including when building Windows on a Mac.
  let modules = path.join(ROOT, 'server', 'node_modules');
  if (target.terminal !== `${process.platform}-${process.arch}`) {
    const [os, cpu] = target.terminal.split('-');
    for (const name of ['package.json', 'package-lock.json']) cpSync(path.join(ROOT, 'server', name), path.join(work, name));
    execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', `--os=${os}`, `--cpu=${cpu}`], { cwd: work });
    modules = path.join(work, 'node_modules');
  }
  const backend = args.target === 'mac-arm64' ? 'metal' : 'cpu-vulkan';
  for (const name of ['transcribe-cpp', 'koffi', `@koromix/koffi-${target.terminal}`, `@transcribe-cpp/${target.terminal}-${backend}`]) {
    cpSync(path.join(modules, name), path.join(out, 'server', 'node_modules', name), { recursive: true, dereference: true });
  }
  // Some files of Java are read-only: a new build, an update or an uninstall could not replace them
  if (process.platform !== 'win32') execFileSync('/bin/chmod', ['-R', 'u+w', out]);
  console.log(out);
} finally {
  rmSync(work, { recursive: true, force: true });
}
