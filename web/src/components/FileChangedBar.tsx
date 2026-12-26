import { useEffect, useState } from 'react';
import { FileWarning } from 'lucide-react';
import { extraText } from '../lib/extra-text';
import { fill } from '../lib/data-text';
import { Button } from './ui/button';

export const FILE_CHANGED = 'birt-file-changed';
export interface FileState {
  path: string | null;
  changed: boolean;
  /** Another one for each new version of the file */
  mark?: string;
}

/** Another program wrote the open report: said at once, not only when saving */
export function FileChangedBar({ path, name, dirty, onReload }: { path: string; name: string; dirty: boolean; onReload: () => void }) {
  const [state, setState] = useState<FileState | null>(null);
  const [kept, setKept] = useState('');
  useEffect(() => {
    const told = (e: Event) => setState((e as CustomEvent<FileState>).detail);
    addEventListener(FILE_CHANGED, told);
    return () => removeEventListener(FILE_CHANGED, told);
  }, []);
  if (!state?.changed || state.path !== path || kept === `${path} ${state.mark}`) return null;
  const text = extraText().file;
  return (
    <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-warning/10 px-3 py-1.5 text-dense">
      <FileWarning aria-hidden className="size-4 shrink-0 text-warning" />
      <span className="min-w-0 flex-1">
        <strong className="font-medium">{fill(text.changed, { name })}</strong> {dirty ? text.dirty : text.clean}
      </span>
      <Button variant="ghost" size="sm" onClick={() => setKept(`${path} ${state.mark}`)}>{text.keep}</Button>
      <Button variant="outline" size="sm" className={dirty ? 'text-destructive' : undefined} onClick={() => { setState(null); onReload(); }}>{text.reload}</Button>
    </div>
  );
}
