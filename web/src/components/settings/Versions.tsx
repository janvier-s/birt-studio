import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api, type ApiError } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { fill } from '../../lib/data-text';
import { problemText, sizeText, type VersionSettings } from '../../lib/versions';
import { Button } from '../ui/button';
import { LoadingState } from '../ui/empty';
import { IconButton } from '../ui/icon-button';
import { InlineAlert } from '../ui/inline-alert';
import { SegmentedControl } from '../ui/segmented-control';
import { CopyPath, SettingGroup, SettingRow, Switch } from './SettingRow';

const DAYS = [7, 30, 90, 365, 0];

export function Versions({ lang, t }: { lang: Lang; t: Messages }) {
  const own = t.versions.page;
  const [kept, setKept] = useState<VersionSettings | null>(null);
  const [failed, setFailed] = useState('');
  const [asked, setAsked] = useState(''); // The BIRT whose versions are about to go, or "all"
  const [busy, setBusy] = useState(false);

  async function show(request: Promise<VersionSettings>) {
    setBusy(true);
    try {
      setKept(await request);
      setFailed('');
    } catch (e) {
      setFailed(problemText(t, (e as ApiError).code));
    } finally {
      setBusy(false);
      setAsked('');
    }
  }
  useEffect(() => void show(api.versionSettings()), []);

  if (!kept) return failed ? <InlineAlert title={failed} /> : <LoadingState label={t.versions.loading} />;
  const total = kept.reports.reduce((sum, r) => sum + r.bytes, 0);
  /** The first click asks, the second deletes */
  const removeButton = (id: string, label: string, store?: string) => (asked === id
    ? <Button variant="destructive" size="sm" disabled={busy} onBlur={() => setAsked('')} onClick={() => void show(api.deleteVersions(store))}>{own.confirm}</Button>
    : store
      ? <IconButton label={label} disabled={busy} onClick={() => setAsked(id)}><Trash2 aria-hidden /></IconButton>
      : <Button variant="outline" size="sm" disabled={busy || !kept.reports.length} onClick={() => setAsked(id)}><Trash2 aria-hidden />{label}</Button>);

  return (
    <>
      {!kept.git && <InlineAlert tone="warning" title={t.versions.noGit} actions={<Button variant="outline" size="sm" onClick={() => void show(api.versionSettings())}>{t.versions.retry}</Button>}>{t.versions.noGitHint}</InlineAlert>}
      {failed && <InlineAlert title={failed} />}
      <SettingGroup title={t.settings.parts.keeping}>
        <SettingRow title={own.auto} hint={own.autoHint} control={<Switch label={own.auto} checked={kept.auto} disabled={busy} onChange={(auto) => void show(api.saveVersionSettings({ auto }))} />} />
        <SettingRow title={own.days} hint={own.daysHint}>
          <SegmentedControl className="w-fit" label={own.days} value={String(kept.days)} onValueChange={(days) => void show(api.saveVersionSettings({ days: Number(days) }))} options={DAYS.map((d) => ({ value: String(d), label: own.dayNames[d] }))} />
        </SettingRow>
        <SettingRow title={own.content} hint={own.contentHint}>
          <CopyPath label={own.folder} path={kept.folder} t={t} />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t.settings.parts.space}>
        <SettingRow title={own.space} hint={own.spaceHint} control={<span className="text-dense tabular-nums text-muted-foreground">{sizeText(total, lang)}</span>}>
          {kept.reports.length === 0 ? <p className="text-dense text-muted-foreground">{own.none}</p> : (
            <ul className="max-h-60 divide-y divide-border overflow-y-auto">
              {kept.reports.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-1.5 text-dense">
                  <span className="min-w-0 flex-1" title={r.path}>
                    <span className="block truncate">{r.name}</span>
                    <span className="block truncate text-detail text-muted-foreground">
                      {[!r.exists && own.gone, kept.git && t.versions.lostLine(r.count), r.named > 0 && own.named(r.named), sizeText(r.bytes, lang)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {removeButton(r.id, fill(own.removeOne, { name: r.name }), r.id)}
                </li>
              ))}
            </ul>
          )}
        </SettingRow>
        <SettingRow title={own.all} hint={own.allHint} control={removeButton('all', own.allButton)} />
      </SettingGroup>
    </>
  );
}
