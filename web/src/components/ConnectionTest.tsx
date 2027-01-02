import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Plug } from 'lucide-react';
import { api } from '../api';
import type { Messages } from '../i18n';
import { fill } from '../lib/data-text';
import { currentReportIdentity } from '../lib/page-key';
import { askTrust } from '../lib/trust';
import type { ConnectionAnswer, ConnectionLogin } from '../types';
import { Button } from './ui/button';
import { InlineAlert } from './ui/inline-alert';

/** Tries a database: one of the BIRT (its id) or one being typed. `watch` changes with what was typed. */
export function ConnectionTest({ source, watch = '', t }: { source: { id: number } | ConnectionLogin; watch?: string; t: Messages }) {
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<ConnectionAnswer | null>(null);
  const run = useRef(0);
  // An answer is about what was tried, not about what is typed since
  useEffect(() => {
    run.current++;
    setBusy(false);
    setAnswer(null);
  }, [watch]);

  async function test() {
    const mine = ++run.current;
    const trustOrigin = currentReportIdentity();
    setBusy(true);
    setAnswer(null);
    try {
      const got = await api.testConnection(source);
      if (mine === run.current) setAnswer(got);
    } catch (e) {
      if (mine !== run.current) return;
      askTrust(e, () => void test(), trustOrigin);
      if ((e as { code?: string }).code !== 'REPORT_TRUST') setAnswer({ connected: false, code: 'FAILED', detail: e instanceof Error ? e.message : String(e) });
    } finally {
      if (mine === run.current) setBusy(false);
    }
  }

  const text = t.data.connection;
  return (
    <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
      <Button variant="outline" size="sm" tooltip={text.testHint} disabled={busy} onClick={() => void test()}>
        <Plug aria-hidden />
        {busy ? text.testing : text.test}
      </Button>
      <div role="status" className="w-full empty:hidden">
        {answer?.connected && (
          <p className="flex items-center gap-1.5 text-dense text-success">
            <CircleCheck aria-hidden className="size-4 shrink-0" />
            {fill(text.works, { database: answer.database })}
          </p>
        )}
        {answer && !answer.connected && (
          <InlineAlert title={text.problems[answer.code]}>
            {['LOGIN', 'NO_DATABASE', 'UNREACHABLE', 'FAILED'].includes(answer.code) && answer.detail && (
              <span className="break-words font-mono text-detail">{answer.detail}</span>
            )}
          </InlineAlert>
        )}
      </div>
    </div>
  );
}
