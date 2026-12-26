// What the Apparence page shows, in order. The texts are in i18n (`settingRows`), `options` in the order of `values`.
import type { SettingName } from './settings';
import { DARK_THEMES, LIGHT_THEMES } from './themes.ts';

export type LookTab = 'app' | 'code' | 'visual' | 'preview' | 'panels' | 'terminal';
export const LOOK_TABS: LookTab[] = ['app', 'code', 'visual', 'preview', 'panels', 'terminal'];

export type SettingControl =
  | { type: 'switch' }
  | { type: 'choice'; values: readonly string[] }
  | { type: 'range'; min: number; max: number; step: number; unit: string }
  | { type: 'color' }
  /** `own`: the font that comes with the app */
  | { type: 'font'; own: string };

export interface SettingRowSpec {
  name: SettingName;
  tab: LookTab;
  group: 'theme' | 'text' | 'shape' | 'display' | 'cursor' | 'typing' | 'page' | 'render' | 'pdf' | 'start';
  control: SettingControl;
}

export const SETTING_ROWS = [
  { name: 'accent', tab: 'app', group: 'theme', control: { type: 'color' } },
  { name: 'contrast', tab: 'app', group: 'theme', control: { type: 'choice', values: ['system', 'more'] } },
  { name: 'appFont', tab: 'app', group: 'text', control: { type: 'font', own: 'Geist' } },
  { name: 'radius', tab: 'app', group: 'shape', control: { type: 'range', min: 0, max: 16, step: 1, unit: 'px' } },
  { name: 'motion', tab: 'app', group: 'shape', control: { type: 'choice', values: ['system', 'reduced'] } },
  { name: 'codeThemeLight', tab: 'code', group: 'theme', control: { type: 'choice', values: ['app', ...LIGHT_THEMES] } },
  { name: 'codeThemeDark', tab: 'code', group: 'theme', control: { type: 'choice', values: ['app', ...DARK_THEMES] } },
  { name: 'codeFontSize', tab: 'code', group: 'text', control: { type: 'range', min: 10, max: 24, step: 1, unit: 'px' } },
  { name: 'codeFont', tab: 'code', group: 'text', control: { type: 'font', own: 'Geist Mono' } },
  { name: 'codeFontWeight', tab: 'code', group: 'text', control: { type: 'choice', values: ['normal', '500', '600'] } },
  { name: 'codeLineHeight', tab: 'code', group: 'text', control: { type: 'range', min: 1.2, max: 2.4, step: 0.1, unit: '' } },
  { name: 'codeLetterSpacing', tab: 'code', group: 'text', control: { type: 'range', min: 0, max: 4, step: 0.1, unit: 'px' } },
  { name: 'codeLigatures', tab: 'code', group: 'text', control: { type: 'switch' } },
  { name: 'codeWrap', tab: 'code', group: 'display', control: { type: 'switch' } },
  { name: 'codeStickyScroll', tab: 'code', group: 'display', control: { type: 'switch' } },
  { name: 'codeMinimap', tab: 'code', group: 'display', control: { type: 'switch' } },
  { name: 'codeLineHighlight', tab: 'code', group: 'display', control: { type: 'choice', values: ['none', 'gutter', 'line', 'all'] } },
  { name: 'codeLineNumbers', tab: 'code', group: 'display', control: { type: 'choice', values: ['on', 'relative', 'off'] } },
  { name: 'codeGuides', tab: 'code', group: 'display', control: { type: 'choice', values: ['off', 'on', 'rainbow'] } },
  { name: 'codeErrorLens', tab: 'code', group: 'display', control: { type: 'switch' } },
  { name: 'codeColors', tab: 'code', group: 'display', control: { type: 'switch' } },
  { name: 'codeEndLabels', tab: 'code', group: 'display', control: { type: 'switch' } },
  { name: 'codeWhitespace', tab: 'code', group: 'display', control: { type: 'choice', values: ['none', 'selection', 'all'] } },
  { name: 'codeFoldingArrows', tab: 'code', group: 'display', control: { type: 'choice', values: ['mouseover', 'always'] } },
  { name: 'codeBracketColors', tab: 'code', group: 'display', control: { type: 'switch' } },
  { name: 'codeCursorStyle', tab: 'code', group: 'cursor', control: { type: 'choice', values: ['line', 'block', 'underline'] } },
  { name: 'codeCursorWidth', tab: 'code', group: 'cursor', control: { type: 'range', min: 1, max: 3, step: 1, unit: 'px' } },
  { name: 'codeCursorBlink', tab: 'code', group: 'cursor', control: { type: 'choice', values: ['blink', 'smooth', 'solid'] } },
  { name: 'codeTabSize', tab: 'code', group: 'typing', control: { type: 'range', min: 1, max: 8, step: 1, unit: '' } },
  { name: 'codeAutocomplete', tab: 'code', group: 'typing', control: { type: 'switch' } },
  { name: 'codeSuggestPreview', tab: 'code', group: 'typing', control: { type: 'switch' } },
  { name: 'codeAutoBrackets', tab: 'code', group: 'typing', control: { type: 'switch' } },
  { name: 'codeSpelling', tab: 'code', group: 'typing', control: { type: 'choice', values: ['fr', 'en', 'both', 'off'] } },
  { name: 'autoApply', tab: 'code', group: 'typing', control: { type: 'switch' } },
  { name: 'autoApplyDelay', tab: 'code', group: 'typing', control: { type: 'choice', values: ['500', '1000', '2000', '5000'] } },
  { name: 'deskPattern', tab: 'visual', group: 'page', control: { type: 'choice', values: ['plain', 'dots', 'grid'] } },
  { name: 'startProperties', tab: 'visual', group: 'page', control: { type: 'choice', values: ['last', 'open', 'closed'] } },
  { name: 'previewFormat', tab: 'preview', group: 'render', control: { type: 'choice', values: ['PDF', 'HTML'] } },
  { name: 'autoRender', tab: 'preview', group: 'render', control: { type: 'switch' } },
  { name: 'pdfDark', tab: 'preview', group: 'pdf', control: { type: 'choice', values: ['off', 'on', 'follow'] } },
  { name: 'pdfStartZoom', tab: 'preview', group: 'pdf', control: { type: 'choice', values: ['last', 'fit', 'page', '100'] } },
  { name: 'pdfThumbs', tab: 'preview', group: 'pdf', control: { type: 'switch' } },
  { name: 'paneLabels', tab: 'panels', group: 'display', control: { type: 'switch' } },
  { name: 'startLayout', tab: 'panels', group: 'start', control: { type: 'choice', values: ['last', 'code+visual', 'visual+preview', 'code+preview', 'code+preview+ai', 'code+visual+preview+ai'] } },
  { name: 'startSidebar', tab: 'panels', group: 'start', control: { type: 'choice', values: ['open', 'closed', 'last'] } },
  { name: 'terminalFontSize', tab: 'terminal', group: 'text', control: { type: 'range', min: 10, max: 24, step: 1, unit: 'px' } },
  { name: 'terminalFont', tab: 'terminal', group: 'text', control: { type: 'font', own: 'Geist Mono' } },
  { name: 'terminalLines', tab: 'terminal', group: 'text', control: { type: 'choice', values: ['1000', '5000', '20000'] } },
  { name: 'terminalCursor', tab: 'terminal', group: 'cursor', control: { type: 'choice', values: ['block', 'bar', 'underline'] } },
  { name: 'terminalBlink', tab: 'terminal', group: 'cursor', control: { type: 'switch' } },
] as const satisfies readonly SettingRowSpec[];

export type RowName = (typeof SETTING_ROWS)[number]['name'];
