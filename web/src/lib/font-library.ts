export type FontKind = 'sans' | 'serif' | 'mono' | 'script' | 'barcode';

/** A font of the short list that BIRT Studio can download */
export interface LibraryFont {
  id: string;
  family: string;
  designer: string;
  kind: FontKind;
  license: string;
  page: string;
  bytes: number;
  installed: boolean;
  files: { name: string; weight: number; style: string }[];
}

export interface FontLibrary {
  folder: string;
  fonts: LibraryFont[];
}

const STYLE_ID = 'birt-studio-downloaded-fonts';
let rules = '';

/** The browser only loads the file of a font when a text uses it. */
export const fontRules = (fonts: readonly LibraryFont[]) =>
  fonts
    .filter((font) => font.installed)
    .flatMap((font) => font.files.map((file) => `@font-face{font-family:"${font.family}";font-weight:${file.weight};font-style:${file.style};font-display:swap;src:url("/api/fonts/file/${font.id}/${file.name}") format("truetype")}`))
    .join('\n');

/** Lets a document use the downloaded fonts: they are not installed on the computer, so the browser does not know them. */
export function addDownloadedFonts(doc: Document) {
  let style = doc.getElementById(STYLE_ID);
  if (!style) {
    if (!rules) return;
    style = doc.createElement('style');
    style.id = STYLE_ID;
    doc.head.append(style);
  }
  if (style.textContent !== rules) style.textContent = rules;
}

/** For the page and for the HTML preview already on screen */
export function showDownloadedFonts(fonts: readonly LibraryFont[]) {
  rules = fontRules(fonts);
  addDownloadedFonts(document);
  for (const frame of document.querySelectorAll<HTMLIFrameElement>('iframe[srcdoc]')) if (frame.contentDocument?.head) addDownloadedFonts(frame.contentDocument);
}
