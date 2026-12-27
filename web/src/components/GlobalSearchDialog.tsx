import { useEffect, useRef, useState } from 'react';
import { CaseSensitive, FileText, Search, SearchX } from 'lucide-react';
import { api, type WorkspaceMatch, type WorkspaceSearch, type WorkspaceSearchFile, type WorkspaceSearchKind } from '../api';
import { Badge } from './ui/badge';
import { Dialog } from './ui/dialog';
import { EmptyState } from './ui/empty';
import { Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { SegmentedControl } from './ui/segmented-control';
import { Spinner } from './ui/spinner';
import { cn, FOCUS_RING } from '../lib/cn';
import { counted, filesProblem, workspaceFilesText } from '../lib/workspace-files-text';

interface Props {
  /** The report folders of the settings */
  folders: readonly string[];
  /** The folder shown in the side bar, or the one of the open report */
  dir?: string;
  onClose: () => void;
  onPick: (file: WorkspaceSearchFile, match: WorkspaceMatch, query: string) => void;
}

const KINDS: WorkspaceSearchKind[] = ['all', 'sql', 'scripts', 'labels', 'fields', 'xml'];
const TYPING_PAUSE = 300;
const MIN_LENGTH = 2;

/** What was asked last: the window opens on it again after a look at a result */
let last: { query: string; kind: WorkspaceSearchKind; caseSensitive: boolean; everywhere: boolean } = { query: '', kind: 'all', caseSensitive: false, everywhere: true };

/** Finds a text in the BIRT files of the report folders */
export function GlobalSearchDialog({ folders, dir, onClose, onPick }: Props) {
  const text = workspaceFilesText();
  const t = text.search;
  const [query, setQuery] = useState(last.query);
  const [kind, setKind] = useState(last.kind);
  const [caseSensitive, setCaseSensitive] = useState(last.caseSensitive);
  const [everywhere, setEverywhere] = useState(last.everywhere || !dir);
  const [result, setResult] = useState<WorkspaceSearch | null>(null);
  const [searching, setSearching] = useState(false);
  const [problem, setProblem] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);

  async function run() {
    running.current?.abort();
    if (!query.trim()) return;
    const own = new AbortController();
    running.current = own;
    setSearching(true);
    try {
      const found = await api.searchWorkspace({ query, kind, caseSensitive, folders, dirs: everywhere || !dir ? [] : [dir] }, own.signal);
      if (own.signal.aborted) return;
      setResult(found);
      setProblem('');
    } catch (err) {
      if (own.signal.aborted) return;
      setResult(null);
      setProblem(filesProblem(err));
    }
    setSearching(false);
  }

  useEffect(() => {
    last = { query, kind, caseSensitive, everywhere };
    running.current?.abort();
    setSearching(false);
    if (query.trim().length < MIN_LENGTH) {
      setResult(null);
      setProblem('');
      return;
    }
    const wait = setTimeout(() => void run(), TYPING_PAUSE);
    return () => clearTimeout(wait);
  }, [query, kind, caseSensitive, everywhere, dir, folders]);
  useEffect(() => {
    field.current?.select();
    return () => running.current?.abort();
  }, []);

  return (
    <Dialog title={t.title} closeLabel={text.close} onClose={onClose} className="h-[80%] max-w-3xl">
      <div className="flex h-full min-h-0 flex-col gap-3">
        <div className="flex items-center gap-1">
          <span className="relative min-w-0 flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={field}
              autoFocus
              value={query}
              maxLength={500}
              spellCheck={false}
              aria-label={t.field}
              placeholder={t.placeholder}
              className="h-8 pl-8"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                void run();
              }}
            />
          </span>
          <IconButton label={t.matchCase} pressed={caseSensitive} onClick={() => setCaseSensitive(!caseSensitive)}>
            <CaseSensitive aria-hidden />
          </IconButton>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl label={t.kind} value={kind} onValueChange={setKind} options={KINDS.map((value) => ({ value, label: t.kinds[value] }))} />
          {dir && (
            <SegmentedControl
              label={t.scope}
              className="ml-auto"
              value={everywhere ? 'all' : 'here'}
              onValueChange={(value) => setEverywhere(value === 'all')}
              options={[{ value: 'here', label: t.here, tooltip: dir }, { value: 'all', label: t.everywhere, tooltip: folders.join('\n') || undefined }]}
            />
          )}
        </div>

        <p role="status" className="flex h-5 shrink-0 items-center gap-2 text-detail text-muted-foreground">
          {searching ? <><Spinner className="size-3.5" />{t.searching}</> : result && result.totalMatches > 0 && (
            t.summary
              .replace('{results}', counted(t.found, result.totalMatches))
              .replace('{files}', counted(t.files, result.files.length))
              .replace('{scanned}', String(result.scannedFiles))
          )}
        </p>
        {problem && <InlineAlert title={problem} />}
        {result?.truncated && <InlineAlert tone="warning" title={t.truncated} />}

        <div className={cn('min-h-0 flex-1 overflow-y-auto', searching && 'opacity-60')}>
          {!result && !problem && !searching && <EmptyState compact icon={<Search />} title={t.hint} />}
          {result && !result.files.length && <EmptyState compact icon={<SearchX />} title={t.none} description={t.noneHint.replace('{scanned}', String(result.scannedFiles))} />}
          {result?.files.map((file) => (
            <section key={file.path} aria-label={file.name} className="mb-3">
              <h3 title={file.path} className="sticky top-0 z-10 flex items-center gap-2 bg-raised py-1 text-dense font-semibold">
                <FileText aria-hidden className="size-4 shrink-0 text-link" />
                <span className="shrink-0">{file.name}</span>
                {file.open && <Badge tone="accent">{t.openNow}</Badge>}
                <span className="min-w-0 flex-1 truncate text-detail font-normal text-muted-foreground">{file.dir}</span>
                <Badge>{counted(t.found, file.matches.length)}</Badge>
              </h3>
              <ul>
                {file.matches.map((match) => (
                  <li key={`${match.line}:${match.column}`}>
                    <button
                      type="button"
                      onClick={() => onPick(file, match, result.query)}
                      className={cn('flex w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1 text-left hover:bg-fill', FOCUS_RING)}
                    >
                      <span className="w-16 shrink-0 text-detail text-muted-foreground">{t.line.replace('{n}', String(match.line))}</span>
                      <code className="min-w-0 flex-1 truncate font-mono text-detail">
                        {match.snippet.slice(0, match.start)}
                        <mark className="rounded-sm bg-primary/20 text-foreground">{match.snippet.slice(match.start, match.start + match.length)}</mark>
                        {match.snippet.slice(match.start + match.length)}
                      </code>
                      <Badge>{t.kinds[match.kind]}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
