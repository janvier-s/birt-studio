// Finds, starts and stops the programs of the user (the AI agents), on Mac, Linux and Windows.
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WINDOWS = process.platform === 'win32';
const isFile = (file) => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

/** Where installers put these programs. An app opened with a double-click is not told about them */
export function usualFolders(env = process.env, { home = os.homedir(), windows = WINDOWS } = {}) {
  const { join, delimiter } = windows ? path.win32 : path.posix;
  // For the tests: a computer without any agent
  if (env.BIRT_AGENT_FOLDERS !== undefined) return env.BIRT_AGENT_FOLDERS.split(delimiter).filter(Boolean);
  const own = [join(home, '.local', 'bin'), join(home, '.bun', 'bin'), join(home, '.opencode', 'bin')];
  if (!windows) return [own[0], '/opt/homebrew/bin', '/usr/local/bin', ...own.slice(1), join(home, '.npm-global', 'bin')];
  const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local');
  return [
    ...own,
    join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'npm'),
    join(local, 'pnpm'),
    join(local, 'Microsoft', 'WinGet', 'Links'),
    join(home, 'scoop', 'shims'),
    ...(env.ProgramFiles ? [join(env.ProgramFiles, 'nodejs')] : []),
  ];
}

/** The first of these programs that is there, or null */
export function findProgram(names, env = process.env, options = {}) {
  const { windows = WINDOWS } = options;
  const { join, delimiter } = windows ? path.win32 : path.posix;
  const inPath = (env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean);
  const folders = [...usualFolders(env, options), ...inPath];
  for (const name of names) {
    for (const folder of folders) {
      if (!windows && isFile(join(folder, name))) return join(folder, name);
      if (windows && isFile(join(folder, `${name}.exe`))) return join(folder, `${name}.exe`);
      const script = join(folder, `${name}.cmd`);
      if (windows && isFile(script) && behindScript(script)) return script;
    }
  }
  return null;
}

/**
 * npm installs a program on Windows as a small .cmd script. It would run in the command interpreter, where a sentence
 * of the user could become a command: what it starts is read in it and started without it. Null: another kind of script.
 */
export function behindScript(script, text = readFileSync(script, 'utf8')) {
  const { join, dirname } = path.win32;
  const line = text.split(/\r?\n/).findLast((l) => l.includes('%*'));
  const found = line && /"%(?:~dp0|dp0%)\\([^"%]+)"\s+%\*/.exec(line);
  if (!found) return null;
  const target = join(dirname(script), found[1]);
  if (/\.exe$/i.test(target)) return [target];
  if (!/\.[cm]?js$/i.test(target) && !/"%_prog%"|node/i.test(line)) return null;
  const own = join(dirname(script), 'node.exe');
  const flags = [...line.slice(0, found.index).matchAll(/\s(--[\w=-]+)/g)].map((m) => m[1]);
  return [existsSync(own) ? own : process.execPath, ...flags, target];
}

/** The program and the arguments to start really */
export function commandOf(bin, args = []) {
  if (!/\.cmd$/i.test(bin)) return [bin, args];
  const behind = behindScript(bin);
  if (!behind) throw new Error(`Unknown kind of script: ${bin}`);
  return [behind[0], [...behind.slice(1), ...args]];
}

export function startProgram(bin, args, options = {}) {
  return spawn(...commandOf(bin, args), { windowsHide: true, ...options });
}

/** As execFile */
export function runProgram(bin, args, options, done) {
  let command;
  try {
    command = commandOf(bin, args);
  } catch (err) {
    done(err, '', '');
    return null;
  }
  return execFile(...command, { windowsHide: true, ...options }, done);
}

/** Windows has no polite signal, and stops one program only: what it started must stop too */
export function stopTree(pid) {
  const taskkill = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
  execFile(taskkill, ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {});
}
export function stopProgram(child, signal = 'SIGTERM') {
  if (WINDOWS && child.pid && child.exitCode === null && child.signalCode === null) stopTree(child.pid);
  else child.kill(signal);
}

/** Opens a file with the program that Windows, the Mac or Linux has for it */
export function openFile(file, own = process.env.BIRT_OPEN_COMMAND) {
  const [bin, args] = own ? [own, [file]]
    : WINDOWS ? [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), ['url.dll,FileProtocolHandler', file]]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [file]];
  return new Promise((resolve) => execFile(bin, args, { timeout: 10000 }, (err) => resolve(!err)));
}
