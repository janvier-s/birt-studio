// Files joined to a message: read here, in the page, and turned into text and pictures that every agent can take. The
// server checks everything again (server/attachments.mjs) and keeps them until their conversation is removed.

/** The same limits as the server */
export const FILE_LIMITS = { files: 8, size: 20_000_000, textSize: 2_000_000, picture: 3_500_000, side: 2000, pages: 5, textPages: 50, pictures: 10, text: 40_000 };

export type FileProblem = 'kind' | 'office' | 'size' | 'empty' | 'picture' | 'pdf' | 'locked' | 'many' | 'chatFull' | 'gone' | 'chat' | 'failed';
export type FileKind = 'image' | 'text' | 'pdf';

/** A file of a message already sent. Its content stays on the server. */
export interface ChatFile {
  id: string;
  /** The conversation whose folder holds it */
  chat: string;
  name: string;
  kind: FileKind;
  size: number;
  pages?: number;
  pictures: number;
  chars: number;
  cut?: boolean;
  /** A password was replaced in it */
  hidden?: boolean;
}

/** A file in the message box, not sent yet: it is only in this page */
export interface ReadyFile {
  key: string;
  name: string;
  kind: FileKind;
  size: number;
  pages?: number;
  text: string;
  /** Data addresses */
  pictures: string[];
}

export class FileError extends Error {
  readonly code: FileProblem;
  readonly limit: number;
  constructor(code: FileProblem, limit = 0) {
    super(code);
    this.code = code;
    this.limit = limit;
  }
}

const OFFICE = /\.(docx?|xls[xmb]?|pptx?|od[tsp]|pages|numbers|key|rtf)$/i;
const PICTURE = /\.(png|jpe?g|gif|webp|bmp|avif|heic|heif|tiff?|ico)$/i;

export function kindOf(name: string, type: string, start: Uint8Array): FileKind | 'office' {
  if (OFFICE.test(name)) return 'office';
  if (new TextDecoder('latin1').decode(start.subarray(0, 5)) === '%PDF-') return 'pdf';
  if (/\.pdf$/i.test(name)) return 'pdf';
  // A drawing in SVG is text: the AI reads its code
  if ((type.startsWith('image/') && type !== 'image/svg+xml') || PICTURE.test(name)) return 'image';
  return 'text';
}

/** The text of a file, whatever program wrote it: UTF-8, UTF-16 with its mark, or the old Windows letters of Excel. null when it is not text. */
export function decodeText(bytes: Uint8Array): string | null {
  const mark = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null;
  let text: string;
  if (mark) text = new TextDecoder(mark).decode(bytes);
  else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder('windows-1252').decode(bytes);
    }
  }
  const strange = text.match(/[\0-\x08\x0e-\x1a\x1c-\x1f]/g)?.length ?? 0;
  return text.includes('\0') || strange > text.length / 100 ? null : text.replace(/\r\n?/g, '\n');
}

const dataAddress = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Drawn again: it takes any kind the browser knows, makes it small enough, and leaves out what a photo says of its place. */
async function readImage(file: File): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) throw new FileError('picture');
  try {
    for (const side of [FILE_LIMITS.side, 1400, 900]) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const pen = canvas.getContext('2d')!;
      if (file.type !== 'image/jpeg') {
        pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
        const exact = await toBlob(canvas, 'image/png');
        if (exact && exact.size <= FILE_LIMITS.picture) return await dataAddress(exact);
      }
      // JPEG has no transparency: white under the picture
      pen.globalCompositeOperation = 'destination-over';
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.globalCompositeOperation = 'source-over';
      if (file.type === 'image/jpeg') pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const small = await toBlob(canvas, 'image/jpeg', 0.88);
      if (small && small.size <= FILE_LIMITS.picture) return await dataAddress(small);
    }
  } finally {
    picture.close();
  }
  throw new FileError('picture');
}

export async function readFile(file: File): Promise<ReadyFile> {
  if (!file.size) throw new FileError('empty');
  if (file.size > FILE_LIMITS.size) throw new FileError('size', FILE_LIMITS.size);
  const kind = kindOf(file.name, file.type, new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (kind === 'office') throw new FileError('office');
  const base = { key: crypto.randomUUID(), name: file.name || 'image.png', kind, size: file.size };
  if (kind === 'image') return { ...base, text: '', pictures: [await readImage(file)] };
  if (kind === 'pdf') {
    // The reader of PDF is large: only when one is added
    const { readPdf } = await import('./pdf-file');
    return { ...base, ...(await readPdf(new Uint8Array(await file.arrayBuffer()))) };
  }
  if (file.size > FILE_LIMITS.textSize) throw new FileError('size', FILE_LIMITS.textSize);
  const text = decodeText(new Uint8Array(await file.arrayBuffer()));
  if (text === null) throw new FileError('kind');
  if (!text.trim()) throw new FileError('empty');
  return { ...base, text, pictures: [] };
}

/** Files in what was pasted. A table copied from Excel or Word also comes as a picture: then the text is what is meant. */
export function pastedFiles(data: Pick<DataTransfer, 'files' | 'types'>): File[] {
  return data.types.includes('text/plain') ? [] : [...data.files];
}

export type FileNotice = { id: 'web' | 'app' | 'unmasked' | 'long' | 'firstPages' | 'tooManyPictures' } | { id: 'noPictures' | 'noPdfPages'; names: string[] };

/** What to say under the files before sending. `seesPictures`: the agent and its model read them. */
export function fileNotices(files: readonly Pick<ReadyFile, 'name' | 'kind' | 'text' | 'pictures' | 'pages'>[], { seesPictures, web, app }: { seesPictures: boolean; web: boolean; app: boolean }): FileNotice[] {
  if (!files.length) return [];
  if (app) return [{ id: 'app' }];
  if (web) return [{ id: 'web' }];
  const names = (kind: FileKind) => files.filter((f) => f.kind === kind).map((f) => f.name);
  const pictures = files.reduce((sum, f) => sum + f.pictures.length, 0);
  const notices: FileNotice[] = [];
  if (pictures && !seesPictures) {
    if (names('image').length) notices.push({ id: 'noPictures', names: names('image') });
    if (names('pdf').length) notices.push({ id: 'noPdfPages', names: names('pdf') });
  } else if (pictures) {
    notices.push({ id: 'unmasked' });
    if (files.some((f) => (f.pages ?? 0) > FILE_LIMITS.pages)) notices.push({ id: 'firstPages' });
    if (pictures > FILE_LIMITS.pictures) notices.push({ id: 'tooManyPictures' });
  }
  if (files.reduce((sum, f) => sum + f.text.length, 0) > FILE_LIMITS.text) notices.push({ id: 'long' });
  return notices;
}

export function fileSize(bytes: number, lang: string): string {
  const [value, unit] = bytes < 1000 ? [bytes, 'byte'] : bytes < 1e6 ? [bytes / 1e3, 'kilobyte'] : [bytes / 1e6, 'megabyte'];
  return new Intl.NumberFormat(lang, { style: 'unit', unit, maximumFractionDigits: value < 10 && unit === 'megabyte' ? 1 : 0 }).format(value);
}

/** This browser, for the server to know whose conversations are gone. It says nothing about the user. */
export function browserId(): string {
  const KEY = 'birt-studio-browser-id';
  let id = localStorage.getItem(KEY);
  if (!id) localStorage.setItem(KEY, (id = crypto.randomUUID()));
  return id;
}
