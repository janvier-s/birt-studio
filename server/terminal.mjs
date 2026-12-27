// The terminals of the user: real shells, off until they are turned on in the settings.
// The page gives each shell a name (`id`), so that it finds its own after a reload.
// A shell can do anything the user can, so besides the checks of every route (own page, own cookie), each request needs
// a declared origin and the key of this shell, new each time. The AI has no route and no tool that leads here.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { stopTree } from './programs.mjs';

const KEPT = 200_000;
const MAX_SHELLS = 8;
const MAX_INPUT = 1024 * 1024;

export class TerminalError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Loaded at the first use only: the rest of the app works without this package. */
export function loadPty() {
  const require = createRequire(import.meta.url);
  let pty;
  try {
    pty = require('node-pty');
  } catch {
    return null;
  }
  // The package loses this permission when it is installed without its scripts
  const helper = path.join(path.dirname(require.resolve('node-pty/package.json')), 'prebuilds', `${process.platform}-${process.arch}`, 'spawn-helper');
  if (existsSync(helper)) chmodSync(helper, 0o755);
  return pty;
}

const size = (n, fallback, max) => (Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback);

/** What the shell inherits: everything of the user, nothing of BIRT Studio */
export function shellEnvironment(env) {
  return { ...Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith('BIRT_'))), TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'BIRT-Studio' };
}

const WINDOWS = process.platform === 'win32';
/** The one of the user. On Windows, PowerShell: it is always there */
export function shellOf(env, windows = WINDOWS) {
  if (!windows) return [env.SHELL || '/bin/zsh', ['-l']];
  return [path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoLogo']];
}

/** These turn on "bracketed paste" when they wait for a command. The others do not all do it. */
export const saysWhenReady = (program) => ['zsh', 'fish'].includes(path.basename(program));

export function createTerminal({ isOn, folder, load = loadPty, env = process.env }) {
  const shells = new Map(); // id -> shell
  const pages = new Map(); // page name -> its one long answer, shared by its shells: a browser only allows six connections
  const starting = new Map(); // id -> promise: two requests at once must not start two shells

  /** A shell can ignore the polite signal. `now`: the server leaves and cannot come back to it */
  function stopOne(own, now = false) {
    shells.delete(own.id);
    own.end({ exit: null });
    own.pty.kill();
    const force = () => {
      if (own.ended) return;
      if (WINDOWS) return stopTree(own.pty.pid);
      try {
        // The whole group of the shell
        process.kill(-own.pty.pid, 'SIGKILL');
      } catch {
        // Already gone
      }
      own.pty.destroy();
    };
    if (now) force();
    else setTimeout(force, 1500);
  }
  const stop = (now) => {
    [...shells.values()].forEach((own) => stopOne(own, now));
    for (const page of pages.values()) page.end();
    pages.clear();
  };

  async function start(id, { cols, rows }) {
    const lib = load();
    if (!lib) throw new TerminalError(501, 'node-pty is not installed');
    const cwd = await folder();
    // It can be turned off while the folder is looked for
    if (!isOn()) throw new TerminalError(404, 'Not found');
    const [program, args] = shellOf(env);
    const pty = lib.spawn(program, args, { name: 'xterm-256color', cols: size(cols, 80, 500), rows: size(rows, 24, 300), cwd: cwd && existsSync(cwd) ? cwd : os.homedir(), env: shellEnvironment(env) });
    const own = { id, pty, signals: saysWhenReady(program), key: randomBytes(32).toString('hex'), kept: '', ended: false, page: null, send: null, end: null, leave: null };
    let paused = null;
    own.send = (message) => {
      const { page } = own;
      if (!page || page.write(`${JSON.stringify({ id, ...message })}\n`) || paused === page) return;
      // The page reads slowly: the program waits, instead of filling the memory
      paused = page;
      pty.pause();
      page.once('drain', () => {
        if (paused !== page) return;
        paused = null;
        pty.resume();
      });
    };
    /** Its last message to this page: the other shells of the page go on */
    own.end = (message) => {
      own.page?.write(`${JSON.stringify({ id, ...message })}\n`);
      own.leave();
    };
    own.leave = () => {
      own.page = null;
      // The page may have read too slowly: its pause goes with it
      paused = null;
      if (!own.ended) pty.resume();
    };
    pty.onData((data) => {
      own.kept = (own.kept + data).slice(-KEPT);
      own.send({ data });
    });
    pty.onExit(({ exitCode }) => {
      own.ended = true;
      own.end({ exit: exitCode });
      if (shells.get(id) === own) shells.delete(id);
    });
    shells.set(id, own);
    return own;
  }

  async function open(id, body) {
    if (typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id)) throw new TerminalError(400, 'Bad id');
    if (shells.has(id)) return { key: shells.get(id).key, signals: shells.get(id).signals, isNew: false };
    if (!starting.has(id)) {
      if (shells.size + starting.size >= MAX_SHELLS) throw new TerminalError(409, 'Too many terminals');
      starting.set(id, start(id, body).finally(() => starting.delete(id)));
    }
    const { key, signals } = await starting.get(id);
    return { key, signals, isNew: true };
  }

  /** The shell of this key, or an error */
  function owned(key) {
    const given = Buffer.from(String(key ?? ''));
    for (const own of shells.values()) {
      const right = Buffer.from(own.key);
      if (given.length === right.length && timingSafeEqual(given, right)) return own;
    }
    throw new TerminalError(403, 'Unknown terminal');
  }

  async function handle(action, { origin, body, res }) {
    if (!isOn()) throw new TerminalError(404, 'Not found');
    if (!origin) throw new TerminalError(403, 'Origin not allowed');
    if (action === 'list') return { ids: [...shells.keys()] };
    if (action === 'open') return open(body.id, body);
    if (action === 'stream') {
      // Shows nothing by itself: each shell is attached with its own key
      const name = randomBytes(16).toString('hex');
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
      pages.set(name, res);
      res.on('close', () => {
        pages.delete(name);
        for (const own of shells.values()) if (own.page === res) own.leave();
      });
      res.write(`${JSON.stringify({ page: name })}\n`);
      return undefined;
    }
    const own = owned(body.key);
    if (action === 'attach' || action === 'detach') {
      const page = pages.get(body.page);
      if (!page) throw new TerminalError(403, 'Unknown page');
      if (action === 'detach') {
        if (own.page === page) own.leave();
        return {};
      }
      // One page at a time: the last one that asks
      if (own.page !== page) own.end({ moved: true });
      own.page = page;
      own.send({ data: own.kept });
      return {};
    }
    if (action === 'input') {
      if (typeof body.data !== 'string' || body.data.length > MAX_INPUT) throw new TerminalError(400, 'Bad input');
      own.pty.write(body.data);
      return {};
    }
    if (action === 'resize') {
      own.pty.resize(size(body.cols, 80, 500), size(body.rows, 24, 300));
      return {};
    }
    if (action === 'close') {
      stopOne(own);
      return {};
    }
    throw new TerminalError(404, 'Not found');
  }

  return { handle, stop };
}
