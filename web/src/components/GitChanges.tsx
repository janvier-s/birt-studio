import { useEffect, useId, useState } from 'react';
import { GitCompare } from 'lucide-react';
import { api } from '../api';
import type { Lang, Messages } from '../i18n';
import { fill } from '../lib/data-text';
import { chosen, toggle, type Choice } from '../lib/git-choice';
import { problemText, summaryLines, type GitChange, type GitChanges as Changes, type VersionSummary } from '../lib/versions';
import { Badge } from './ui/badge';
import { Button } from './ui/button';

const TONES = { changed: 'accent', new: 'success', deleted: 'warning', renamed: 'accent', unknown: 'neutral' } as const;
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const isReport = (path: string) => /\.rpt(design|template|library)$/i.test(path);

interface Props {
  /** The open report */
  report: string;
  changes: Changes;
  choice: Choice;
  lang: Lang;
  t: Messages;
  disabled: boolean;
  onChoice: (choice: Choice) => void;
  onCompare: (change: GitChange) => void;
}

/** What can go in the commit, each with a checkbox. The files used by a report are under it. */
export function GitChanges({ report, changes, choice, lang, t, disabled, onChoice, onCompare }: Props) {
  const own = t.versions;
  const id = useId();
  const { files, folder, open } = changes;
  const ticked = new Set(chosen(choice, changes).map((f) => f.path));
  const summaries = useSummaries(report, files);
  const shortPath = (path: string) => (folder && path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : path);
  const depths = new Map<string, number>();
  for (const { path, kind, state, usedBy } of files) {
    // The first report that uses it is always before it
    // Those nobody can tell are last, away from their report
    const by = kind === 'used' && state !== 'unknown' ? usedBy.find((one) => depths.has(one)) : undefined;
    depths.set(path, by === undefined ? 0 : depths.get(by)! + 1);
  }
  return (
    <ul aria-label={own.changesList} className="-mx-1 max-h-80 overflow-y-auto">
      {files.map((f, i) => {
        const { path, state, from = '', usedBy, blocked } = f;
        const [name, short] = [fileName(path), shortPath(path)];
        const summary = f.summary ?? summaries.get(`${path} ${f.mark}`);
        const words = [
          state === 'changed' && summary && summaryLines(summary, lang, t).map((line) => line.filter(Boolean).join(lang === 'fr' ? ' : ' : ': ')).join(lang === 'fr' ? ' ; ' : '; '),
          usedBy.length > 0 && fill(own.usedBy, { names: usedBy.map(fileName).join(', ') }),
          blocked && problemText(t, blocked),
        ].filter(Boolean);
        return (
          <li key={path} data-change={path} style={{ paddingLeft: `${depths.get(path)! * 1.5 + 0.25}rem` }} className="flex items-start gap-2 rounded-control py-1 pr-1 hover:bg-fill">
            <input
              id={`${id} ${i}`} type="checkbox" checked={ticked.has(path)} disabled={disabled || !!blocked} aria-describedby={`${id} ${i} about`}
              onChange={() => onChoice(toggle(choice, path, changes))} className="mt-1 size-4 shrink-0 accent-primary"
            />
            <div className="min-w-0 flex-1">
              <label htmlFor={`${id} ${i}`} title={path} className="break-words">
                {short !== name && <span className="text-muted-foreground">{short.slice(0, -name.length)}</span>}<span className="font-medium">{name}</span>
              </label>
              <span id={`${id} ${i} about`}>
                {path === open && <span className="text-muted-foreground"> ({own.openFile})</span>}
                {' '}<Badge tone={TONES[state]} className="max-w-full whitespace-normal">{fill(own.fileStates[state], { from: shortPath(from) })}</Badge>
                {words.length > 0 && <span className="block break-words text-detail text-muted-foreground">{words.join(' · ')}</span>}
              </span>
            </div>
            {state === 'changed' && f.mark && isReport(path) && (
              <Button variant="outline" size="sm" aria-label={fill(own.compareChange, { name: short })} disabled={disabled} onClick={() => onCompare(f)}><GitCompare aria-hidden /><span className="max-[30rem]:hidden">{own.compare}</span></Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The words of the reports that came without: the first ones have theirs, the others are asked for one after the other */
function useSummaries(report: string, files: GitChange[]) {
  const [found, setFound] = useState<ReadonlyMap<string, VersionSummary | null>>(new Map());
  const missing = files.filter((f) => f.state === 'changed' && !f.summary && f.mark && isReport(f.path) && !found.has(`${f.path} ${f.mark}`));
  const next = missing.at(0);
  const key = next ? `${next.path} ${next.mark}` : '';
  useEffect(() => {
    if (!next) return;
    let active = true;
    void api.compareChange(report, next.path).then(({ summary }) => summary, () => null).then((summary) => {
      if (active) setFound((now) => new Map(now).set(key, summary));
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, key]);
  return found;
}
