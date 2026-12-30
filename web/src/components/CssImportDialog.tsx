import { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import type { ReportSnapshot } from '../types';
import type { Messages } from '../i18n';
import { api } from '../api';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { CONTROL_CLASS } from './ui/field';
import { InlineAlert } from './ui/inline-alert';
import { cn } from '../lib/cn';

type Found = Awaited<ReturnType<typeof api.cssStyles>>;

/** Copies the classes of a CSS file into the report, as named styles. Nothing changes before "Import". */
export function CssImportDialog({ t, reportPath, onImported, onClose }: { t: Messages; reportPath?: string; onImported: (report: ReportSnapshot) => void; onClose: () => void }) {
  const s = t.styling;
  const file = useRef<HTMLInputElement>(null);
  const [css, setCss] = useState('');
  const [fileName, setFileName] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [left, setLeft] = useState<string[]>([]);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const look = (text: string) =>
    run(async () => {
      setFound(null);
      setFound(await api.cssStyles(text, reportPath));
      setLeft([]);
    });

  const possible = found?.styles.filter((x) => replace || !x.exists) ?? [];
  const chosen = possible.filter((x) => !left.includes(x.name)).map((x) => x.name);

  return (
    <Dialog
      title={s.importCss}
      closeLabel={t.closeDialog}
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          {found ? (
            <Button variant="primary" size="sm" disabled={busy || !chosen.length} onClick={() => void run(async () => {
              const res = await api.importCss(css, chosen, replace, reportPath);
              onImported(res.report);
              onClose();
            })}>
              {s.importN(chosen.length)}
            </Button>
          ) : (
            <Button variant="primary" size="sm" disabled={busy || !css.trim()} onClick={() => void look(css)}>{s.look}</Button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        {error && <InlineAlert title={error} />}
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" autoFocus onClick={() => file.current?.click()}><FileUp aria-hidden />{s.chooseFile}</Button>
          <span className="min-w-0 truncate text-muted-foreground">{fileName}</span>
          <input
            ref={file}
            type="file"
            accept=".css,text/css"
            hidden
            aria-label={s.chooseFile}
            onChange={async (e) => {
              const picked = e.target.files?.[0];
              e.target.value = '';
              if (!picked) return;
              const text = await picked.text();
              setFileName(picked.name);
              setCss(text);
              await look(text);
            }}
          />
        </div>
        <textarea
          aria-label={s.orPaste}
          placeholder={`${s.orPaste}\n.titre { font-size: 14pt; color: #1F2937 }`}
          rows={found ? 3 : 7}
          value={css}
          onChange={(e) => { setCss(e.target.value); setFileName(''); setFound(null); }}
          className={cn(CONTROL_CLASS, 'h-auto py-1 font-mono')}
        />
        {found && (
          <fieldset className="space-y-2">
            <legend className="mb-1 font-semibold">{s.found}</legend>
            {found.styles.map((x) => {
              const open = replace || !x.exists;
              return (
                <label key={x.name} className={cn('flex items-start gap-1.5', open ? 'cursor-pointer' : 'text-muted-foreground')}>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    disabled={!open}
                    checked={open && !left.includes(x.name)}
                    onChange={(e) => setLeft(e.target.checked ? left.filter((n) => n !== x.name) : [...left, x.name])}
                  />
                  <span className="min-w-0">
                    {x.name}{x.exists && <span className="text-muted-foreground"> · {s.exists}</span>}
                    {!!x.ignored?.length && <span className="block break-words text-detail text-warning">{s.ignored.replace('{list}', () => x.ignored!.join(', '))}</span>}
                  </span>
                </label>
              );
            })}
            {found.unsupported.length > 0 && <p className="break-words text-detail text-warning">{s.skipped.replace('{list}', () => found.unsupported.join(', '))}</p>}
            {found.styles.some((x) => x.exists) && (
              <label className="flex cursor-pointer items-center gap-1.5 border-t border-border pt-2">
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                {s.replace}
              </label>
            )}
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
