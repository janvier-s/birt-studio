// The link with the shells of the server: one long answer for what they all print, small requests for what is typed.
// One for all: a browser allows six connections to an address, and the rest of the app needs some.
import { apiFetch } from './page-key.ts';

async function post(action: string, body: object, signal?: AbortSignal): Promise<Response> {
  const res = await apiFetch(`/api/terminal/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  if (!res.ok) {
    const error = new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }
  return res;
}

export type ShellMessage = { data: string } | { exit: number | null } | { moved: true };

/** The terminals that run on the server */
export const runningShells = async () => ((await (await post('list', {})).json()) as { ids: string[] }).ids;

type Listener = (message: ShellMessage) => void;
interface Page {
  name: string;
  listeners: Map<string, Listener>;
  stop: () => void;
}
let current: Promise<Page> | null = null;
/** Shells between their request and their place in `listeners` */
let opening = 0;

/** `gone`: the next shell needs a new page */
async function openPage(gone: () => void): Promise<Page> {
  const abort = new AbortController();
  const res = await post('stream', {}, abort.signal);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  const listeners = new Map<string, Listener>();
  const page = { name: '', listeners, stop: () => { gone(); abort.abort(); } };
  let rest = '';
  /** The next whole lines, or null at the end */
  async function lines(): Promise<string[] | null> {
    const { done, value } = await reader.read();
    if (done) return null;
    const all = (rest + value).split('\n');
    rest = all.pop()!;
    return all;
  }
  while (!page.name) {
    const [first] = (await lines()) ?? ['{}'];
    if (first) page.name = JSON.parse(first).page ?? '';
    if (first === '{}') throw new Error('The terminal does not answer');
  }
  async function follow() {
    for (let all = await lines(); all; all = await lines()) {
      for (const line of all) {
        const { id, ...message } = JSON.parse(line) as ShellMessage & { id: string };
        const listener = listeners.get(id);
        if (!('data' in message)) forget(page, id);
        listener?.(message);
      }
    }
  }
  // The server has stopped, or the terminal was turned off
  void follow().catch(() => {}).then(() => {
    gone();
    const left = [...listeners.values()];
    listeners.clear();
    for (const listener of left) listener({ exit: null });
  });
  return page;
}

function sharedPage(): Promise<Page> {
  if (current) return current;
  const gone = () => {
    if (current === mine) current = null;
  };
  const mine = openPage(gone);
  mine.catch(gone);
  current = mine;
  return mine;
}

/** Without shells, the connection is given back. Not at once: another view may be about to come */
function forget(page: Page, id: string) {
  page.listeners.delete(id);
  setTimeout(() => {
    if (!opening && !page.listeners.size) page.stop();
  }, 1000);
}

export type Shell = Awaited<ReturnType<typeof openShell>>;

/** Starts the shell with this id, or comes back to it */
export async function openShell(id: string, size: { cols: number; rows: number }, onMessage: (message: ShellMessage) => void) {
  opening++;
  let key: string;
  let signals: boolean;
  let here: Page;
  try {
    ({ key, signals } = (await (await post('open', { id, ...size })).json()) as { key: string; signals: boolean });
    here = await sharedPage();
    here.listeners.set(id, onMessage);
  } finally {
    opening--;
  }
  // One request at a time, so that letters arrive in order
  let waiting = '';
  let sending = false;
  async function flush() {
    if (sending) return;
    sending = true;
    while (waiting) {
      const data = waiting;
      waiting = '';
      await post('input', { key, data }).catch(() => {});
    }
    sending = false;
  }
  await post('attach', { key, page: here.name }).catch((e) => {
    forget(here, id);
    throw e;
  });
  return {
    /** This shell says when it waits for a command: see `atPrompt` */
    signals,
    write(data: string) {
      waiting += data;
      void flush();
    },
    resize: (cols: number, rows: number) => void post('resize', { key, cols, rows }).catch(() => {}),
    /** Leaves the shell running */
    leave: () => {
      // Another view may already have taken its place
      if (here.listeners.get(id) !== onMessage) return;
      forget(here, id);
      void post('detach', { key, page: here.name }).catch(() => {});
    },
    close: () => void post('close', { key }).catch(() => {}),
  };
}
