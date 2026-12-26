import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { LONG_PROMPT, agentEnvironment, buildCommand } from '../../server/ai-plan.mjs';
import { behindScript, commandOf, findProgram, usualFolders } from '../../server/programs.mjs';
import { shellOf } from '../../server/terminal.mjs';

const NPM = (line) => `@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n${line}\r\n`;

describe('Programs of the user, on every system', () => {
  let dir;
  before(() => { dir = mkdtempSync(path.join(os.tmpdir(), 'programs-')); });
  after(() => rmSync(dir, { recursive: true, force: true }));

  test('what an npm script starts is read, with its flags', () => {
    const js = NPM('endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%" --no-warnings=X "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*');
    assert.deepEqual(behindScript('C:\\npm\\codex.cmd', js), [process.execPath, '--no-warnings=X', 'C:\\npm\\node_modules\\@openai\\codex\\bin\\codex.js']);
    assert.deepEqual(behindScript('C:\\npm\\opencode.cmd', NPM('"%dp0%\\node_modules\\opencode-ai\\bin\\opencode.exe"   %*')), ['C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe']);
    assert.deepEqual(behindScript('C:\\p\\a.cmd', '@node  "%~dp0\\..\\a\\cli.js" %*'), [process.execPath, 'C:\\a\\cli.js']);
  });

  test('another kind of script is refused, never given to the command interpreter', () => {
    assert.equal(behindScript('C:\\x\\a.cmd', '@echo off\r\npython "%~dp0\\a.py" %*'), null);
    assert.equal(behindScript('C:\\x\\a.cmd', '@echo hello'), null);
    const script = path.join(dir, 'odd.cmd');
    writeFileSync(script, '@echo hello');
    assert.throws(() => commandOf(script, ['x']), /Unknown kind/);
    assert.deepEqual(commandOf('/bin/claude', ['a b']), ['/bin/claude', ['a b']]);
  });

  test('found in the usual folders, then in the PATH; a folder of that name does not count', () => {
    const home = path.join(dir, 'home');
    const bin = path.join(dir, 'bin');
    mkdirSync(path.join(home, '.local', 'bin', 'zz-one'), { recursive: true });
    mkdirSync(bin);
    writeFileSync(path.join(bin, 'zz-one'), '');
    writeFileSync(path.join(bin, 'zz-two'), '');
    const options = { home, windows: false };
    assert.equal(findProgram(['zz-one'], { PATH: bin }, options), path.join(bin, 'zz-one'));
    assert.equal(findProgram(['zz-none', 'zz-two'], { PATH: `:${bin}` }, options), path.join(bin, 'zz-two'));
    assert.equal(findProgram(['zz-none'], { PATH: bin }, options), null);
    assert.equal(findProgram(['zz-none'], {}, options), null);
  });

  test('Windows: the folders of npm and winget', () => {
    const folders = usualFolders({ APPDATA: 'C:\\U\\Roaming', LOCALAPPDATA: 'C:\\U\\Local' }, { home: 'C:\\U', windows: true });
    assert.ok(folders.includes('C:\\U\\Roaming\\npm') && folders.includes('C:\\U\\Local\\Microsoft\\WinGet\\Links') && folders.includes('C:\\U\\.local\\bin'));
  });

  test('Windows: an agent gets what it needs to start, not the settings of BIRT Studio', () => {
    const env = agentEnvironment('claude', { Path: 'C:\\x', SystemRoot: 'C:\\Windows', APPDATA: 'a', LOCALAPPDATA: 'b', USERPROFILE: 'c', 'ProgramFiles(x86)': 'd', BIRT_X: '1', SECRET: '2' });
    assert.deepEqual(Object.keys(env).sort(), ['APPDATA', 'LOCALAPPDATA', 'NO_COLOR', 'Path', 'ProgramFiles(x86)', 'SystemRoot', 'USERPROFILE']);
  });

  test('the terminal: the shell of the user, or PowerShell', () => {
    assert.deepEqual(shellOf({ SHELL: '/bin/fish' }, false), ['/bin/fish', ['-l']]);
    assert.deepEqual(shellOf({ SystemRoot: 'D:\\Win' }, true), ['D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', ['-NoLogo']]);
  });

  test('a long question goes by the standard input: a command has a maximum length', () => {
    for (const id of ['claude', 'codex', 'opencode', 'copilot']) {
      const build = (prompt) => buildCommand({ prov: { id, label: id, models: [], defaultModel: 'm' }, mode: 'report', prompt, cwd: '/', mcpJsonPath: '/m', mcpEntry: { command: 'node', args: [] } });
      assert.equal(build('PROMPT').args.includes('PROMPT'), true, id);
      const long = build('x'.repeat(LONG_PROMPT + 1));
      assert.ok(long.args.join(' ').length < 12000 && long.stdin.includes('x'.repeat(LONG_PROMPT)), id);
    }
  });
});
