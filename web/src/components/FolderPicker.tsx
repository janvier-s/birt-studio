import { useEffect, useState } from 'react';
import { CornerLeftUp, Folder, HardDrive } from 'lucide-react';
import { api, type FolderList } from '../api';
import { cn, FOCUS_RING } from '../lib/cn';

const TEXT = {
  fr: { browse: 'Parcourir', list: 'Dossiers', up: 'Dossier parent', empty: 'Aucun dossier ici', failed: 'Ce dossier ne peut pas être lu.' },
  en: { browse: 'Browse', list: 'Folders', up: 'Parent folder', empty: 'No folder here', failed: 'This folder cannot be read.' },
};
export const folderText = (lang: string) => TEXT[lang === 'en' ? 'en' : 'fr'];

/** The folders inside `dir`. A click enters one and gives its path: the field above always says where the file goes. */
export function FolderPicker({ dir, onPick, lang }: { dir: string; onPick: (dir: string) => void; lang: string }) {
  const text = folderText(lang);
  const [list, setList] = useState<FolderList | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    // Typing in the field moves the list too: wait for a pause
    const wait = setTimeout(() => {
      api.folders(dir).then(
        (next) => { if (current) { setList(next); setFailed(false); } },
        () => { if (current) setFailed(true); },
      );
    }, 120);
    return () => { current = false; clearTimeout(wait); };
  }, [dir]);

  const row = (key: string, icon: React.ReactNode, label: string, path: string) => (
    <button
      key={key}
      type="button"
      title={path}
      onClick={() => onPick(path)}
      className={cn('flex h-7 w-full shrink-0 cursor-pointer items-center gap-2 rounded-control px-2 text-left text-dense text-foreground hover:bg-fill [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground', FOCUS_RING)}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );

  return (
    <div role="group" aria-label={text.list} className="flex h-52 flex-col overflow-y-auto rounded-card border border-border p-1">
      {list?.parent && row('..', <CornerLeftUp aria-hidden />, text.up, list.parent)}
      {failed && <p role="alert" className="px-2 py-1 text-detail text-destructive">{text.failed}</p>}
      {!failed && list?.drives.map((d) => row(d, <HardDrive aria-hidden />, d, d))}
      {!failed && list?.folders.map((f) => row(f.path, <Folder aria-hidden />, f.name, f.path))}
      {!failed && list?.folders.length === 0 && <p className="px-2 py-1 text-detail text-muted-foreground">{text.empty}</p>}
    </div>
  );
}
