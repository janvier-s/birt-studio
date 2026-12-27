// The files of a message, in the message box and in the conversation.
// Adapted from Oleafly (src/components/ai/AttachmentChips.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FileText, ImageIcon, Info, Paperclip, X } from 'lucide-react';
import { api } from '../api';
import type { Lang, Messages } from '../i18n';
import { fill } from '../lib/data-text';
import { FILE_LIMITS, fileNotices, fileSize, FileError, readFile, type ChatFile, type FileProblem, type ReadyFile } from '../lib/chat-files';
import { cn, FOCUS_RING } from '../lib/cn';
import { Dialog } from './ui/dialog';
import { IconButton } from './ui/icon-button';
import { Spinner } from './ui/spinner';

type Shown = ReadyFile | ChatFile;
const isSent = (file: Shown): file is ChatFile => 'id' in file;

export function fileProblem(t: Messages, lang: Lang, name: string, e: unknown): string {
  const code: FileProblem = e instanceof FileError ? e.code : 'failed';
  const limit = e instanceof FileError ? (code === 'size' ? fileSize(e.limit, lang) : String(e.limit)) : '';
  return fill(t.files.problems[code] ?? t.files.problems.failed, { name, limit, reason: (e as Error)?.message ?? '' });
}

/** The files waiting in one message box */
export function useMessageFiles(t: Messages, lang: Lang) {
  const [files, setFiles] = useState<ReadyFile[]>([]);
  const [reading, setReading] = useState<string[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  // Counted at once: several can be read at the same time
  const taken = useRef(0);
  const count = (change: number) => { taken.current = Math.max(0, taken.current + change); };

  async function add(list: File[]) {
    setProblems([]);
    await Promise.all(list.map(async (file) => {
      const name = file.name || 'image.png';
      const fail = (e: unknown) => setProblems((old) => [...old, fileProblem(t, lang, name, e)]);
      if (taken.current >= FILE_LIMITS.files) return fail(new FileError('many', FILE_LIMITS.files));
      count(1);
      setReading((old) => [...old, name]);
      try {
        const ready = await readFile(file);
        setFiles((old) => [...old, ready]);
      } catch (e) {
        count(-1);
        fail(e);
      } finally {
        setReading((old) => old.filter((_, i) => i !== old.indexOf(name)));
      }
    }));
  }

  return {
    files, reading, problems, add, setProblems,
    remove(file: ReadyFile) {
      setFiles((old) => old.filter((f) => f !== file));
      setProblems([]);
      count(-1);
    },
    /** From a message that comes back to the box */
    restore(list: readonly ReadyFile[]) {
      setFiles((old) => [...old, ...list]);
      count(list.length);
    },
    /** Those that were sent: one added meanwhile stays */
    clear(sent: readonly ReadyFile[]) {
      setFiles((old) => old.filter((f) => !sent.includes(f)));
      count(-sent.length);
    },
  };
}

/** The address of a picture of a file: at hand before sending, asked to the server after. null: gone. */
function usePicture(file: Shown, part: number): string | null | undefined {
  const [url, setUrl] = useState<string | null>();
  const sent = isSent(file);
  const id = sent ? file.id : file.key;
  const chat = sent ? file.chat : undefined;
  useEffect(() => {
    if (!sent) return;
    setUrl(undefined);
    let made: string | undefined;
    let left = false;
    api.chatFilePart(file.chat, file.id, part).then((blob) => {
      if (!left) setUrl((made = URL.createObjectURL(blob)));
    }, () => !left && setUrl(null));
    return () => {
      left = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [sent, chat, id, part]);
  return sent ? url : file.pictures[part];
}

function Thumbnail({ file }: { file: Shown }) {
  const url = usePicture(file, 0);
  return url ? <img src={url} alt="" className="size-full object-cover object-top" /> : <ImageIcon aria-hidden className="size-3.5 text-muted-foreground" />;
}

export function FileChips({ files, reading = [], onRemove, lang, t }: { files: readonly Shown[]; reading?: readonly string[]; onRemove?: (file: ReadyFile) => void; lang: Lang; t: Messages }) {
  const s = t.files;
  const [open, setOpen] = useState<Shown | null>(null);
  if (!files.length && !reading.length) return null;
  return (
    <>
      <ul aria-label={s.list} className="flex flex-wrap gap-1.5">
        {files.map((file) => {
          const pictures = isSent(file) ? file.pictures : file.pictures.length;
          return (
            <li key={isSent(file) ? file.id : file.key} className={cn('flex h-9 min-w-0 max-w-full items-center rounded-card bg-fill text-dense text-foreground', onRemove && 'pr-1')}>
              <button type="button" aria-label={fill(s.open, { name: file.name })} title={file.name} onClick={() => setOpen(file)} className={cn('flex h-full min-w-0 cursor-pointer items-center gap-2 rounded-card pl-1 pr-2 text-left', FOCUS_RING)}>
                <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-control border border-border bg-background">
                  {pictures > 0 ? <Thumbnail file={file} /> : <FileText aria-hidden className="size-3.5 text-link" />}
                </span>
                <span className="min-w-0 max-w-44 truncate">{file.name}</span>
                <span className="shrink-0 text-detail text-muted-foreground">
                  {fileSize(file.size, lang)}
                  {!!file.pages && <span className="@max-[22rem]:hidden">{` · ${s.pages(file.pages)}`}</span>}
                </span>
              </button>
              {onRemove && !isSent(file) && (
                <IconButton label={fill(s.remove, { name: file.name })} className="size-6 shrink-0" onClick={() => onRemove(file)}>
                  <X aria-hidden />
                </IconButton>
              )}
            </li>
          );
        })}
        {reading.map((name, i) => (
          <li key={`${name}${i}`} role="status" className="flex h-9 min-w-0 items-center gap-2 rounded-card bg-fill px-2.5 text-dense text-muted-foreground">
            <Spinner /><span className="max-w-44 truncate">{fill(s.reading, { name })}</span>
          </li>
        ))}
      </ul>
      {open && <FilePreview file={open} onClose={() => setOpen(null)} t={t} />}
    </>
  );
}

function Page({ file, part }: { file: Shown; part: number }) {
  const url = usePicture(file, part);
  if (url === null) return null;
  return url ? <img src={url} alt={`${file.name} (${part + 1})`} className="mx-auto max-w-full rounded-control border border-border bg-white" /> : <Spinner />;
}

/** What the AI gets of a file: its pictures, then its text */
function FilePreview({ file, onClose, t }: { file: Shown; onClose: () => void; t: Messages }) {
  const s = t.files;
  const sent = isSent(file);
  const [text, setText] = useState<string | null>(sent ? null : file.text);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!sent) return;
    let live = true;
    setGone(false);
    setText(null);
    api.chatFilePart(file.chat, file.id, 'text').then((blob) => blob.text()).then(
      (value) => { if (live) setText(value); },
      () => { if (live) setGone(true); },
    );
    return () => { live = false; };
  }, [file, sent]);
  const pictures = sent ? file.pictures : file.pictures.length;
  const cut = text !== null && text.length > FILE_LIMITS.text;
  return (
    <Dialog title={file.name} closeLabel={s.close} onClose={onClose} closeOnBackdrop className="max-w-3xl">
      {gone ? <p role="alert">{s.gone}</p> : (
        <div className="flex flex-col gap-3">
          <p className="text-detail text-muted-foreground">{s.preview}.{pictures > 0 && ` ${s.unmasked}`}{file.kind !== 'image' && ` ${s.secrets}`}</p>
          {Array.from({ length: pictures }, (_, i) => <Page key={i} file={file} part={i} />)}
          {file.kind === 'pdf' && text === '' && <p className="text-muted-foreground">{s.noText}</p>}
          {text && <pre tabIndex={0} aria-label={s.textOf} className="select-text whitespace-pre-wrap rounded-card border border-border bg-background p-3 font-mono text-detail [overflow-wrap:anywhere]">{text.slice(0, FILE_LIMITS.text)}{cut && '\n[...]'}</pre>}
        </div>
      )}
    </Dialog>
  );
}

/** Before sending: what will not be sent, and what cannot be masked */
export function FileNotes({ files, problems, agent, seesPictures, web, app, lang, t }: { files: readonly ReadyFile[]; problems: readonly string[]; agent: string; seesPictures: boolean; web: boolean; app: boolean; lang: Lang; t: Messages }) {
  const s = t.files;
  const number = (n: number) => n.toLocaleString(lang);
  const limits = { long: FILE_LIMITS.text, firstPages: FILE_LIMITS.pages, tooManyPictures: FILE_LIMITS.pictures } as Record<string, number>;
  const notices = fileNotices(files, { seesPictures, web, app });
  const line = (key: string, text: ReactNode, strong: boolean) => (
    <p key={key} className={cn('flex items-start gap-1.5 text-detail leading-snug', strong ? 'text-warning' : 'text-muted-foreground')}>
      <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" /><span className="min-w-0 break-words">{text}</span>
    </p>
  );
  if (!notices.length && !problems.length) return null;
  return (
    <div role="status" className="flex flex-col gap-1 px-1.5 pb-1 pt-0.5">
      {problems.map((text, i) => line(`problem${i}`, text, true))}
      {notices.map((notice) => line(notice.id, fill(s[notice.id], { agent, n: number(limits[notice.id] ?? 0), names: 'names' in notice ? notice.names.join(', ') : '' }), notice.id !== 'unmasked' && notice.id !== 'firstPages'))}
    </div>
  );
}

export function AttachButton({ onFiles, t }: { onFiles: (files: File[]) => void; t: Messages }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <IconButton label={`${t.files.add}. ${t.files.addHint}`} className="size-8 shrink-0" onClick={() => input.current?.click()}>
        <Paperclip aria-hidden />
      </IconButton>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        data-testid="chat-files"
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          // The same file can be chosen again after it was removed
          e.target.value = '';
        }}
      />
    </>
  );
}

/** Takes the files dropped anywhere in the conversation. Other things that are dragged pass through. */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  const handlers = {
    onDragEnter(e: React.DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current += 1;
      setOver(true);
    },
    onDragOver(e: React.DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave(e: React.DragEvent) {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setOver(false);
    },
    onDrop(e: React.DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      onFiles([...e.dataTransfer.files]);
    },
  };
  return { over, handlers };
}

export function DropHere({ t }: { t: Messages }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-2 z-30 grid place-items-center rounded-dialog border-2 border-dashed border-ring bg-raised/90">
      <div className="text-center">
        <Paperclip className="mx-auto mb-2 size-5 text-link" />
        <p className="text-ui font-medium text-foreground">{t.files.drop}</p>
        <p className="text-dense text-muted-foreground">{t.files.dropHint}</p>
      </div>
    </div>
  );
}
