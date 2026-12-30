// Brings the versions Dependabot cannot see to their newest release, with their checksums. It stays on the same major
// version (Node, Java, PostgreSQL driver, pnpm). Changes files only; prints one line for each change.
// Lines that start with "By hand:" are only reported (new major versions, BIRT, voice): they must be tried first.
//   node scripts/update-pins.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RUNTIME = 'scripts/package-runtime.mjs';
const WORKFLOW = '.github/workflows/windows.yml';
const MAVEN = 'https://repo1.maven.org/maven2';
const VOICE = 'server/voice.mjs';

const numbers = (version) => version.match(/\d+/g).map(Number);
function compare(a, b) {
  const [x, y] = [numbers(a), numbers(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}
/** The highest release of the list; previews ("-rc.1") are left out */
const newest = (versions, major) =>
  versions.filter((v) => /^v?[\d.]+$/.test(v) && (major === undefined || numbers(v)[0] === major)).sort(compare).at(-1);

/** A pattern that finds nothing means the file was rewritten: better to stop than to skip in silence */
function found(text, pattern) {
  const match = text.match(pattern);
  if (!match) throw new Error(`Not found: ${pattern}`);
  return match;
}

export async function updatePins(root, get = fetch) {
  const changes = [];
  const file = (name) => path.join(root, name);
  const read = (name) => readFileSync(file(name), 'utf8');

  async function answer(url) {
    const res = await get(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return res;
  }
  const text = async (url) => (await answer(url)).text();
  const json = async (url) => (await answer(url)).json();

  /** The jar of the newest version, checked against the checksum Maven publishes next to it */
  async function mavenJar(group, name, current, major) {
    const base = `${MAVEN}/${group}/${name}`;
    const listed = [...(await text(`${base}/maven-metadata.xml`)).matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1]);
    const version = newest(listed, major);
    if (!version || compare(version, current) <= 0) return;
    const url = `${base}/${version}/${name}-${version}.jar`;
    const bytes = Buffer.from(await (await answer(url)).arrayBuffer());
    const sha1 = createHash('sha1').update(bytes).digest('hex');
    if (sha1 !== (await text(`${url}.sha1`)).trim().slice(0, 40)) throw new Error(`${url} is not the expected file`);
    return { version, bytes };
  }

  let runtime = read(RUNTIME);
  /** The checksum on the line after the file name of a download */
  const setChecksum = (before, sha256) => {
    const pattern = new RegExp(`(${before}[^\\n]*?, ')[0-9a-f]{64}'`);
    found(runtime, pattern);
    runtime = runtime.replace(pattern, `$1${sha256}'`);
  };

  // Node
  const node = found(runtime, /const NODE = 'v([\d.]+)'/)[1];
  const released = (await json('https://nodejs.org/dist/index.json')).map((r) => r.version);
  const nextNode = newest(released, numbers(node)[0])?.slice(1);
  if (nextNode && compare(nextNode, node) > 0) {
    const sums = await text(`https://nodejs.org/dist/v${nextNode}/SHASUMS256.txt`);
    for (const archive of ['win-x64.zip', 'darwin-arm64.tar.gz']) {
      const sha256 = found(sums, new RegExp(`^([0-9a-f]{64})\\s+node-v${nextNode}-${archive}$`, 'm'))[1];
      setChecksum(`node-\\$\\{NODE\\}-${archive}`, sha256);
    }
    runtime = runtime.replace(`const NODE = 'v${node}'`, `const NODE = 'v${nextNode}'`);
    changes.push(`Node ${node} -> ${nextNode}`);
  }

  // Java (Temurin)
  const [, base, major] = found(runtime, /const TEMURIN = '(https:\/\/github\.com\/adoptium\/temurin(\d+)-binaries\/releases\/download\/[^']+)'/);
  const java = decodeURIComponent(base.split('/jdk-')[1]);
  const assets = await json(`https://api.adoptium.net/v3/assets/latest/${major}/hotspot?image_type=jre&vendor=eclipse`);
  const jre = (os, architecture) => {
    const asset = assets.find((a) => a.binary.os === os && a.binary.architecture === architecture);
    if (!asset) throw new Error(`No Java for ${os} ${architecture}`);
    return { release: asset.release_name, ...asset.binary.package };
  };
  const builds = [['windows_', jre('windows', 'x64')], ['mac_', jre('mac', 'aarch64')]];
  const release = builds[0][1].release;
  // A release reaches one system before the other: wait until both have it
  if (builds[1][1].release === release && compare(release.replace('jdk-', ''), java) > 0) {
    for (const [system, build] of builds) {
      const kind = system === 'windows_' ? 'x64_windows' : 'aarch64_mac';
      const old = found(runtime, new RegExp(`OpenJDK${major}U-jre_${kind}_hotspot_[\\d._]+\\.(?:zip|tar\\.gz)`))[0];
      runtime = runtime.replace(old, build.name);
      setChecksum(build.name.replaceAll('.', '\\.'), build.checksum);
    }
    runtime = runtime.replace(base, `${base.split('/jdk-')[0]}/${encodeURIComponent(release)}`);
    changes.push(`Java ${java} -> ${release.replace('jdk-', '')}`);
  }

  // Java compiler (ECJ)
  const ecj = found(runtime, /ecj\/([\d.]+)\/ecj-/)[1];
  const compiler = await mavenJar('org/eclipse/jdt', 'ecj', ecj);
  if (compiler) {
    setChecksum(`ecj-${ecj.replaceAll('.', '\\.')}\\.jar`, createHash('sha256').update(compiler.bytes).digest('hex'));
    runtime = runtime.replaceAll(`ecj/${ecj}/ecj-${ecj}.jar`, `ecj/${compiler.version}/ecj-${compiler.version}.jar`);
    changes.push(`ECJ ${ecj} -> ${compiler.version}`);
  }

  // pnpm
  let workflow = read(WORKFLOW);
  const pnpm = found(workflow, /pnpm@([\d.]+)/)[1];
  const published = Object.keys((await json('https://registry.npmjs.org/pnpm')).versions);
  const nextPnpm = newest(published, numbers(pnpm)[0]);
  if (nextPnpm && compare(nextPnpm, pnpm) > 0) {
    workflow = workflow.replace(`pnpm@${pnpm}`, `pnpm@${nextPnpm}`);
    changes.push(`pnpm ${pnpm} -> ${nextPnpm}`);
  }

  // PostgreSQL driver: the jar itself is in the repository
  const jar = readdirSync(file('drivers')).find((name) => /^postgresql-[\d.]+\.jar$/.test(name));
  if (!jar) throw new Error('No PostgreSQL driver in drivers/');
  const driver = jar.slice('postgresql-'.length, -'.jar'.length);
  const nextDriver = await mavenJar('org/postgresql', 'postgresql', driver, numbers(driver)[0]);
  if (nextDriver) changes.push(`PostgreSQL driver ${driver} -> ${nextDriver.version}`);

  // Voice: TinyASR (engine and models, one repository)
  const voice = read(VOICE);
  const tiny = found(voice, /dkaraush\/tinyasr\/([0-9a-f]{40})/)[1];
  const { ahead_by: ahead } = await json(`https://api.github.com/repos/dkaraush/tinyasr/compare/${tiny}...HEAD`);
  if (ahead > 0) changes.push(`By hand: TinyASR has ${ahead} new commit(s), not applied: https://github.com/dkaraush/tinyasr/compare/${tiny}...main`);

  // Voice: report changes to the exact model files we tested.
  async function checkModel(name, repo, model, sha256) {
    const listed = await json(`https://huggingface.co/api/models/${repo}/tree/main`);
    const latest = listed.find((f) => f.path === model)?.lfs?.oid;
    if (latest !== sha256) changes.push(`By hand: the ${name} model ${model} ${latest ? 'changed' : 'is gone'}, not applied: https://huggingface.co/${repo}`);
  }
  const [, model, sha256] = found(voice, /file: '(ggml-[\w.-]+\.bin)', size: \d+, sha256: '([0-9a-f]{64})'/);
  await checkModel('Whisper', 'ggerganov/whisper.cpp', model, sha256);

  // Dependabot tracks transcribe-cpp in server/package.json.
  const [, nano, digest] = found(voice, /file: '(cohere-[\w.-]+\.gguf)', size: \d+, sha256: '([0-9a-f]{64})'/);
  await checkModel('Cohere Nano', 'handy-computer/cohere-transcribe-2.0-nano-gguf', nano, digest);

  // New major versions, and BIRT itself
  const major1 = (name, current, latest) => {
    if (latest && numbers(latest)[0] > numbers(current)[0]) changes.push(`By hand: ${name} ${latest} is out (here: ${current})`);
  };
  major1('Node', node, newest(released)?.slice(1));
  major1('Java (LTS)', major, String((await json('https://api.adoptium.net/v3/info/available_releases')).most_recent_lts));
  major1('pnpm', pnpm, newest(published));
  major1('PostgreSQL driver', driver, (await mavenJar('org/postgresql', 'postgresql', driver))?.version);
  const birt = found(workflow, /birt-engine-([\d.]+)\.tar/)[1];
  const latestBirt = (await json('https://api.github.com/repos/eclipse-birt/birt/releases/latest')).tag_name.replace(/^v/, '');
  if (compare(latestBirt, birt) > 0) changes.push(`By hand: BIRT ${latestBirt} is out (here: ${birt})`);

  // Written at the end: a source that fails leaves the files as they were
  writeFileSync(file(RUNTIME), runtime);
  writeFileSync(file(WORKFLOW), workflow);
  if (nextDriver) {
    writeFileSync(file(`drivers/postgresql-${nextDriver.version}.jar`), nextDriver.bytes);
    rmSync(file(`drivers/${jar}`));
  }
  return changes;
}

// The real path: through a shortcut folder the two would differ, and nothing would run
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const changes = await updatePins(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  for (const change of changes) console.log(`- ${change}`);
}
