// The update of the pinned versions, on copies of the real files and with invented releases
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { updatePins } from '../update-pins.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const hex = (algorithm, data) => createHash(algorithm).update(data).digest('hex');

function copy() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'pins-'));
  for (const name of ['scripts/package-runtime.mjs', '.github/workflows/windows.yml', 'server/voice.mjs']) cpSync(path.join(ROOT, name), path.join(root, name), { recursive: true });
  mkdirSync(path.join(root, 'drivers'));
  writeFileSync(path.join(root, 'drivers/postgresql-42.0.0.jar'), 'old');
  return root;
}

/** Each source offers a higher release on the same major, and a higher major that must be left alone */
function releases({ macJava = 'jdk-25.9.0+1', sha1 = hex('sha1', 'jar'), ahead = 0, whisper, nano, birt = '4.26.0' } = {}) {
  const pinned = readFileSync(path.join(ROOT, 'server/voice.mjs'), 'utf8').match(/ggml-[\w.-]+\.bin', size: \d+, sha256: '([0-9a-f]{64})'/)[1];
  const java = (system, architecture, release, name) =>
    ({ release_name: release, binary: { os: system, architecture, package: { name, checksum: hex('sha256', name) } } });
  return async (url) => {
    let body;
    if (url.includes('/tinyasr/compare/')) body = { ahead_by: ahead };
    else if (url.includes('/cohere-transcribe-2.0-nano-gguf/')) body = [{
      path: 'cohere-transcribe-2.0-nano-Q4_K_M.gguf', lfs: { oid: nano ?? '96685bb54510d43e6cd7c729d02931a232466721cc4de3cec5d5d4f3438bcf81' },
    }];
    else if (url.includes('huggingface')) body = [{ path: 'ggml-large-v3-turbo-q5_0.bin', lfs: { oid: whisper ?? pinned } }];
    else if (url.endsWith('index.json')) body = [{ version: 'v27.0.0' }, { version: 'v26.99.0' }];
    else if (url.endsWith('SHASUMS256.txt')) body = ['win-x64.zip', 'darwin-arm64.tar.gz'].map((a) => `${hex('sha256', a)}  node-v26.99.0-${a}`).join('\n');
    else if (url.includes('available_releases')) body = { most_recent_lts: 25 };
    else if (url.includes('eclipse-birt')) body = { tag_name: birt };
    else if (url.includes('adoptium')) body = [
      java('windows', 'x64', 'jdk-25.9.0+1', 'OpenJDK25U-jre_x64_windows_hotspot_25.9.0_1.zip'),
      java('mac', 'aarch64', macJava, 'OpenJDK25U-jre_aarch64_mac_hotspot_25.9.0_1.tar.gz'),
    ];
    else if (url.endsWith('/pnpm')) body = { versions: { '12.99.0': {}, '12.100.0-rc.1': {}, '13.0.0': {} } };
    else if (url.endsWith('maven-metadata.xml')) body = url.includes('postgresql')
      ? '<version>42.99.0</version><version>43.0.0</version>' : '<version>3.99.0</version>';
    else if (url.endsWith('.sha1')) body = sha1;
    else body = 'jar';
    return { ok: true, status: 200, text: async () => body, json: async () => body, arrayBuffer: async () => Buffer.from(body) };
  };
}

const read = (root, name) => readFileSync(path.join(root, name), 'utf8');

test('versions and checksums move together, on the same major', async () => {
  const root = copy();
  try {
    assert.equal((await updatePins(root, releases())).filter((c) => !c.startsWith('By hand:')).length, 5);
    const runtime = read(root, 'scripts/package-runtime.mjs');
    assert.match(runtime, /const NODE = 'v26\.99\.0'/);
    assert.match(runtime, /releases\/download\/jdk-25\.9\.0%2B1'/);
    assert.ok(runtime.includes(`win-x64.zip\`, '${hex('sha256', 'win-x64.zip')}'`));
    assert.ok(runtime.includes(`darwin-arm64.tar.gz\`, '${hex('sha256', 'darwin-arm64.tar.gz')}'`));
    for (const name of ['OpenJDK25U-jre_x64_windows_hotspot_25.9.0_1.zip', 'OpenJDK25U-jre_aarch64_mac_hotspot_25.9.0_1.tar.gz'])
      assert.ok(runtime.includes(`${name}\`, '${hex('sha256', name)}'`), name);
    assert.ok(runtime.includes(`ecj/3.99.0/ecj-3.99.0.jar', '${hex('sha256', 'jar')}'`));
    assert.match(read(root, '.github/workflows/windows.yml'), /pnpm@12\.99\.0\n/);
    assert.deepEqual(readdirSync(path.join(root, 'drivers')), ['postgresql-42.99.0.jar']);
    // A second run has nothing left to do
    assert.ok((await updatePins(root, releases())).every((c) => c.startsWith('By hand:')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('new voice and BIRT versions are reported, not applied', async () => {
  const root = copy();
  try {
    const before = read(root, 'server/voice.mjs');
    const changes = await updatePins(root, releases({ ahead: 2, nano: '0'.repeat(64), whisper: '0'.repeat(64), birt: '4.99.0' }));
    assert.equal(changes.filter((c) => /TinyASR|Whisper|Cohere Nano|BIRT/.test(c)).length, 4);
    assert.equal(read(root, 'server/voice.mjs'), before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Java waits until both systems have the release', async () => {
  const root = copy();
  try {
    const changes = await updatePins(root, releases({ macJava: 'jdk-25.0.1+1' }));
    assert.ok(!changes.some((c) => c.startsWith('Java')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a wrong jar leaves every file as it was', async () => {
  const root = copy();
  try {
    const before = read(root, 'scripts/package-runtime.mjs');
    await assert.rejects(updatePins(root, releases({ sha1: '0'.repeat(40) })), /not the expected file/);
    assert.equal(read(root, 'scripts/package-runtime.mjs'), before);
    assert.deepEqual(readdirSync(path.join(root, 'drivers')), ['postgresql-42.0.0.jar']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
