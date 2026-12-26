// The settings of the code editor, as options of Monaco.
import { useMemo, useSyncExternalStore } from 'react';
import type { editor } from 'monaco-editor';
import { codeLineHeight } from './code-font';
import { getSetting, subscribeSettings, type SettingName } from './settings';
import { SETTING_ROWS } from './settings-rows';

const NAMES: SettingName[] = SETTING_ROWS.filter((row) => row.tab === 'code').map((row) => row.name);
const on = (name: SettingName) => getSetting(name) === 'on';

export function codeOptions() {
  const fontSize = getSetting('codeFontSize');
  const width = getSetting('codeCursorWidth');
  const brackets = on('codeAutoBrackets') ? ('languageDefined' as const) : ('never' as const);
  return {
    fontSize,
    lineHeight: codeLineHeight(fontSize, getSetting('codeLineHeight')),
    fontFamily: `'${getSetting('codeFont')}', ui-monospace, Menlo, monospace`,
    fontWeight: getSetting('codeFontWeight'),
    fontLigatures: on('codeLigatures'),
    letterSpacing: getSetting('codeLetterSpacing'),
    wordWrap: getSetting('codeWrap'),
    renderLineHighlight: getSetting('codeLineHighlight'),
    lineNumbers: getSetting('codeLineNumbers'),
    // By the tags, as the folding
    stickyScroll: { enabled: on('codeStickyScroll'), defaultModel: 'foldingProviderModel' as const },
    minimap: { enabled: on('codeMinimap') },
    colorDecorators: on('codeColors'),
    guides: { indentation: getSetting('codeGuides') !== 'off' },
    renderWhitespace: getSetting('codeWhitespace'),
    showFoldingControls: getSetting('codeFoldingArrows'),
    cursorStyle: getSetting('codeCursorStyle'),
    cursorWidth: width,
    cursorBlinking: getSetting('codeCursorBlink'),
    bracketPairColorization: { enabled: on('codeBracketColors') },
    tabSize: getSetting('codeTabSize'),
    // Else Monaco takes the size it guesses from the file
    detectIndentation: false,
    quickSuggestions: on('codeAutocomplete'),
    suggestOnTriggerCharacters: on('codeAutocomplete'),
    suggest: { preview: on('codeSuggestPreview') },
    autoClosingBrackets: brackets,
    autoClosingQuotes: brackets,
  } satisfies editor.IStandaloneEditorConstructionOptions;
}

const snapshot = () => JSON.stringify(NAMES.map((name) => getSetting(name)));

export function useCodeOptions() {
  const values = useSyncExternalStore(subscribeSettings, snapshot, snapshot);
  return useMemo(codeOptions, [values]);
}
