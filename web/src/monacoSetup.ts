import { getSetting, subscribeSettings } from './lib/settings';
import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import scriptWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import { codeColors, THEMES, type Mode } from './lib/themes';
import { colorsIn } from './lib/code-hints';
import { reportXml } from './lib/xml-language';

// Bundle Monaco locally so XML/JS/SQL loads 100% offline with zero CDN dependency
(self as unknown as { MonacoEnvironment?: { getWorker: (id: string, label: string) => Worker } }).MonacoEnvironment = {
  getWorker(_id, label) {
    // JavaScript autocomplete runs in its own worker
    return label === 'javascript' || label === 'typescript' ? new scriptWorker() : new editorWorker();
  },
};

monaco.languages.setMonarchTokensProvider('xml', reportXml);

// A sample before each colour code; a click on it opens the colour picker of the editor
monaco.languages.registerColorProvider(['xml', 'javascript'], {
  provideDocumentColors: (model) =>
    colorsIn(model.getValue()).map(({ start, end, rgb: [red, green, blue] }) => ({
      range: monaco.Range.fromPositions(model.getPositionAt(start), model.getPositionAt(end)),
      color: { red: red / 255, green: green / 255, blue: blue / 255, alpha: 1 },
    })),
  // BIRT has no transparency in its colours
  provideColorPresentations: (_, { color }) => [
    { label: `#${[color.red, color.green, color.blue].map((n) => Math.round(n * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}` },
  ],
});

// Monaco opens the picker on the press, then its hover closes it in the same event: nothing opens, and the cancelled
// search throws "reject is not a function". Its own click is off (see EDITOR_OPTIONS): the picker opens after the press.
interface HoverController extends monaco.editor.IEditorContribution {
  isColorPickerVisible: boolean;
  showContentHover: (range: monaco.Range, mode: 0 | 1, source: 0 | 1, focus: boolean, byColorClick: boolean) => void;
}
monaco.editor.onDidCreateEditor((editor) => {
  editor.onMouseDown(({ target }) => {
    if (!target.range || !target.element?.classList.contains('colorpicker-color-decoration')) return;
    const { startLineNumber, startColumn, endLineNumber, endColumn } = target.range;
    setTimeout(() => {
      const hover = editor.getModel() && editor.getContribution<HoverController>('editor.contrib.contentHover');
      if (!hover || hover.isColorPickerVisible) return;
      // The sample sits before the code: one column further is in it. 1: at once, 0: asked with the mouse
      hover.showContentHover(new monaco.Range(startLineNumber, startColumn + 1, endLineNumber, endColumn + 1), 1, 0, false, true);
    });
  });
});

const { typescript } = monaco.languages;
// Reports run in BIRT, not in a browser: do not offer window or document
typescript.javascriptDefaults.setCompilerOptions({
  ...typescript.javascriptDefaults.getCompilerOptions(),
  target: typescript.ScriptTarget.ES2015,
  lib: ['es2015'],
});
// Only real syntax errors. BIRT wraps each script in a function, so a top-level return is valid.
typescript.javascriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, diagnosticCodesToIgnore: [1108] });

// The two looks of the editor: the colours of the app, and syntax colours taken from the mockups
/** Rainbow indentation lines: the colours of the extension Indent Rainbow Plus (MIT), by the same author */
const RAINBOW = {
  light: ['#a87800b3', '#148244b3', '#962db4b3', '#007894b3'],
  dark: ['#ffff4099', '#7fff7f99', '#ff7fff99', '#4fecec99'],
};
const guideColors = (mode: 'light' | 'dark', on: boolean) =>
  // Monaco counts six levels: the four colours start again
  Object.fromEntries(on ? Array.from({ length: 6 }, (_, i) => [`editorIndentGuide.background${i + 1}`, RAINBOW[mode][i % 4]]).concat(
    Array.from({ length: 6 }, (_, i) => [`editorIndentGuide.activeBackground${i + 1}`, RAINBOW[mode][i % 4].slice(0, 7)]),
  ) : []);

function defineTheme(name: string, base: 'vs' | 'vs-dark', c: Record<'bg' | 'text' | 'muted' | 'fill' | 'border' | 'tag' | 'attr' | 'str' | 'com' | 'key', string> & { selection?: string }) {
  const rule = (token: string, color: string, fontStyle?: string) => ({ token, foreground: color.slice(1), fontStyle });
  monaco.editor.defineTheme(name, {
    base,
    inherit: true,
    rules: [
      rule('tag', c.tag),
      rule('metatag', c.muted),
      rule('attribute.name', c.attr),
      rule('attribute.value', c.str),
      // The light base of Monaco has its own colour for XML
      rule('attribute.value.xml', c.str),
      rule('string', c.str),
      rule('string.sql', c.str),
      rule('keyword', c.key),
      rule('comment', c.com, 'italic'),
      rule('delimiter.xml', c.muted),
      rule('delimiter.cdata', c.muted),
    ],
    colors: {
      'editor.background': c.bg,
      'editor.foreground': c.text,
      'editorLineNumber.foreground': c.muted,
      'editorLineNumber.activeForeground': c.text,
      'editor.lineHighlightBackground': `${c.fill}80`,
      'editor.lineHighlightBorder': '#00000000',
      'editorWidget.background': c.bg,
      'editorWidget.border': c.border,
      ...guideColors(base === 'vs' ? 'light' : 'dark', getSetting('codeGuides') === 'rainbow'),
      ...(c.selection && { 'editor.selectionBackground': c.selection, 'editorCursor.foreground': c.text }),
      ...(getSetting('codeCursorColor') && { 'editorCursor.foreground': getSetting('codeCursorColor') }),
    },
  });
}

function defineThemes() {
  defineTheme('birt-light', 'vs', {
    bg: '#ffffff', text: '#0a0a0a', muted: '#646464', fill: '#ececec', border: '#d9d9d9',
    tag: '#116329', attr: '#953800', str: '#0a3069', com: '#6a737d', key: '#cf222e',
  });
  defineTheme('birt-dark', 'vs-dark', {
    bg: '#0d0d0d', text: '#fafafa', muted: '#9b9b9b', fill: '#222222', border: '#252525',
    tag: '#7ee787', attr: '#ffa657', str: '#a5d6ff', com: '#8b949e', key: '#ff7b72',
  });
  for (const mode of ['light', 'dark'] as Mode[]) {
    for (const [id, theme] of Object.entries(THEMES[mode])) defineTheme(`${id}-${mode}`, mode === 'dark' ? 'vs-dark' : 'vs', codeColors(theme, mode));
  }
}
defineThemes();
// Defined again, a theme changes at once in the open editors
const drawn = () => `${getSetting('codeGuides')} ${getSetting('codeCursorColor')}`;
let last = drawn();
subscribeSettings(() => {
  if (last === drawn()) return;
  last = drawn();
  defineThemes();
});

/** Shared by the editors and the comparison */
export const EDITOR_OPTIONS = {
  // A wrapped line keeps the indent of its line, so that it does not cross the indentation lines
  wrappingIndent: 'same' as const,
  // The click on a colour is handled above
  colorDecoratorsActivatedOn: 'hover' as const,
  minimap: { enabled: false },
  fontFamily: "'Geist Mono', ui-monospace, Menlo, monospace",
  fontSize: 13,
  lineHeight: 21,
  padding: { top: 6 },
  scrollBeyondLastLine: false,
  automaticLayout: true,
  stickyScroll: { enabled: false },
  guides: { indentation: false },
  overviewRulerLanes: 0,
  lineNumbersMinChars: 4,
  // Menus and suggestions are not clipped by the panel
  fixedOverflowWidgets: true,
  // Its menu is in English only: see CodeMenu
  contextmenu: false,
} satisfies monaco.editor.IStandaloneEditorConstructionOptions;

// Monaco measures characters once: again when the code font has arrived
void document.fonts.load("13px 'Geist Mono'").then(() => monaco.editor.remeasureFonts());

// XML folds by its tags. By indentation, the SQL at the left margin would break the blocks around it
monaco.languages.registerFoldingRangeProvider('xml', {
  provideFoldingRanges(model) {
    const ranges: monaco.languages.FoldingRange[] = [];
    const open: number[] = [];
    // Comments, CDATA and declarations are matched first so that a "<" inside them is not a tag
    const tags = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[?!][^>]*>|<(\/?)[^\s/>]+(?:"[^"]*"|'[^']*'|[^"'>])*?(\/?)>/g;
    for (const match of model.getValue().matchAll(tags)) {
      const [, closing, selfClosing] = match;
      if (closing === undefined || selfClosing) continue;
      const line = model.getPositionAt(match.index).lineNumber;
      if (!closing) open.push(line);
      else {
        const start = open.pop();
        if (start !== undefined && line - 1 > start) ranges.push({ start, end: line - 1 });
      }
    }
    return ranges;
  },
});

// The tags of a BIRT report. The words of the text itself are not proposed: most come from embedded pictures.
const BIRT_TAGS = (
  'action auto-text base body cell cascading-parameter-group column columns data data-sets data-sources detail encrypted-property ex-property expression extended-item footer free-form grid group header hyperlink ' +
  'html-text image label list list-property master-page method oda-data-set oda-data-source page-footer page-header page-setup parameter-group parameters property report row scalar-parameter script-data-set ' +
  'script-data-source simple-master-page simple-property-list structure style styles table text text-data text-property value value-of xml-property'
).split(' ');
monaco.languages.registerCompletionItemProvider('xml', {
  triggerCharacters: ['<', '/'],
  provideCompletionItems(model, position) {
    const before = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
    const typed = before.match(/<\/?([\w-]*)$/);
    if (!typed) return { suggestions: [] };
    const range = new monaco.Range(position.lineNumber, position.column - typed[1].length, position.lineNumber, position.column);
    return { suggestions: BIRT_TAGS.map((tag) => ({ label: tag, kind: monaco.languages.CompletionItemKind.Property, insertText: tag, range })) };
  },
});
loader.config({ monaco });
