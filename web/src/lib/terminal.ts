// The link with one shell of the server: one long answer for what it prints, small requests for what is typed.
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

export type Shell = Awaited<ReturnType<typeof openShell>>;

/** Starts the shell with this id, or comes back to it */
export async function openShell(id: string, size: { cols: number; rows: number }, onMessage: (message: ShellMessage) => void) {
  const { key } = (await (await post('open', { id, ...size })).json()) as { key: string };
  const stop = new AbortController();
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
  void (async () => {
    const res = await post('stream', { key }, stop.signal);
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      const lines = (rest + value).split('\n');
      rest = lines.pop()!;
      for (const line of lines) onMessage(JSON.parse(line));
    }
  })().catch(() => {
    if (!stop.signal.aborted) onMessage({ exit: null });
  });
  return {
    write(data: string) {
      waiting += data;
      void flush();
    },
    resize: (cols: number, rows: number) => void post('resize', { key, cols, rows }).catch(() => {}),
    /** Leaves the shell running */
    leave: () => stop.abort(),
    close: () => void post('close', { key }).catch(() => {}),
  };
}
