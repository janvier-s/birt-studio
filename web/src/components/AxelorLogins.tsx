import { useState } from 'react';
import type { Messages } from '../i18n';
import type { ReportSnapshot } from '../types';
import { renderText } from '../lib/render-text';
import { Button } from './ui/button';
import { InlineAlert } from './ui/inline-alert';

/** Axelor refuses a report that contains the login of a database: says so, and takes it out in one click */
export function AxelorLogins({ report, onClean, t }: { report: ReportSnapshot; onClean: () => Promise<void>; t: Messages }) {
  const words = renderText();
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const places = [...new Set((report.axelorLogins ?? []).map((x) => x.place))].join(', ');
  if (!places || closed) return null;
  async function clean() {
    setBusy(true);
    await onClean().finally(() => setBusy(false));
  }
  return (
    <InlineAlert
      tone="warning"
      className="m-2 shrink-0"
      title={words.loginsTitle.replace('{places}', places)}
      actions={
        <>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void clean()}>{words.loginsClean}</Button>
          <Button variant="ghost" size="sm" onClick={() => setClosed(true)}>{t.closeDialog}</Button>
        </>
      }
    >
      {words.loginsHint}
    </InlineAlert>
  );
}
