import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import scriptWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import { codeColors, THEMES, type Mode } from './lib/themes';
import { reportXml } from './lib/xml-language';

// Bundle Monaco locally so XML/JS/SQL loads 100% offline with zero CDN dependency
(self as unknown as { MonacoEnvironment?: { getWorker: (id: string, label: string) => Worker } }).MonacoEnvironment = {
  getWorker(_id, label) {
    // JavaScript autocomplete runs in its own worker
    return label === 'javascript' || label === 'typescript' ? new scriptWorker() : new editorWorker();
  },
};

monaco.languages.setMonarchTokensProvider('xml', reportXml);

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
      ...(c.selection && { 'editor.selectionBackground': c.selection, 'editorCursor.foreground': c.text }),
    },
  });
}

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

/** Shared by the editors and the comparison */
export const EDITOR_OPTIONS = {
  // A wrapped line starts at the left: deep XML stays readable in a narrow panel. CodePanel keeps the indent of a wide one.
  wrappingIndent: 'none' as const,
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
