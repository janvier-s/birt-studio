import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { LOCKS } from '../../server/ai-locks.mjs';
import { VERSION, createSetup } from '../../server/ai-setup.mjs';

describe('The free AI, installed by BIRT Studio', () => {
  let dir, zip, server, source;
  let answer = (res) => res.end(zip);
  const windows = process.platform === 'win32';
  const name = windows ? 'opencode.exe' : 'opencode';
  const setup = (folder, change = {}, ready) => {
    const sha = createHash('sha256').update(zip).digest('hex');
    return createSetup({ folder: path.join(dir, folder), source, system: windows ? 'win32-x64' : 'darwin-arm64', files: { 'win32-x64': ['a.zip', zip.length, sha], 'darwin-arm64': ['a.zip', zip.length, sha], ...change }, ready });
  };
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'setup é '));
    writeFileSync(path.join(dir, name), '#!/bin/sh\necho hello\n');
    const tar = windows ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : '/usr/bin/tar';
    execFileSync(tar, ['-cf', 'a.zip', '--format', 'zip', name], { cwd: dir });
    zip = readFileSync(path.join(dir, 'a.zip'));
    server = createServer((req, res) => answer(res, req));
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    source = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  test('its version is the one whose lock was tested', () => assert.equal(VERSION, LOCKS.opencode.tested));

  test('downloaded, unpacked, then the models are asked; nothing else is left', async () => {
    let asked = 0;
    const own = setup('good', {}, async () => { asked += 1; });
    assert.equal(own.program(), null);
    assert.equal(own.state().possible, true);
    const first = own.install();
    assert.equal(own.state().step, 'download');
    assert.equal(own.install(), first, 'a second click starts nothing');
    await first;
    assert.deepEqual([own.state().installed, own.state().step, own.state().problem, asked], [true, undefined, undefined, 1]);
    assert.match(readFileSync(own.program(), 'utf8'), /hello/);
    assert.deepEqual(readdirSync(path.join(dir, 'good')), [`opencode-${VERSION}`]);
    if (!windows) assert.equal(execFileSync(own.program(), { encoding: 'utf8' }), 'hello\n');
  });

  test('another file is refused and erased', async () => {
    const own = setup('other');
    const right = zip;
    zip = Buffer.from(right);
    zip[40] ^= 1;
    await own.install();
    zip = right;
    assert.equal(own.state().problem, 'checksum');
    assert.equal(own.program(), null);
    assert.deepEqual(readdirSync(path.join(dir, 'other')), []);
    await own.install();
    assert.deepEqual([own.state().installed, own.state().problem], [true, undefined], 'a second try works');
  });

  test('no connection, and a stop', async () => {
    answer = (res) => res.writeHead(500).end();
    const own = setup('down');
    await own.install();
    assert.equal(own.state().problem, 'network');
    answer = (res) => { res.write(zip.subarray(0, 20)); };
    const end = own.install();
    while (!own.state().done) await new Promise((r) => setTimeout(r, 10));
    own.stop();
    await end;
    answer = (res) => res.end(zip);
    assert.deepEqual([own.state().installed, own.state().step, own.state().problem], [false, undefined, undefined]);
  });

  test('a computer without a known file', async () => {
    const own = createSetup({ folder: path.join(dir, 'none'), system: 'linux-riscv' });
    assert.equal(own.state().possible, false);
    await own.install();
    assert.equal(existsSync(path.join(dir, 'none')), false);
  });
});
