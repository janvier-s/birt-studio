// What the Apparence page shows, in order. The texts are in i18n (`settingRows`), `options` in the order of `values`.
import { IS_MAC } from './keys.ts';
import { APP_FONT_SIZE, APP_ZOOMS, RENDER_LOCALES, RENDER_ZONES, type SettingName } from './settings.ts';
import { DARK_THEMES, LIGHT_THEMES, TERMINAL_THEMES } from './themes.ts';

export type LookTab = 'app' | 'code' | 'visual' | 'preview' | 'panels' | 'terminal';
export const LOOK_TABS: LookTab[] = ['app', 'code', 'visual', 'preview', 'panels', 'terminal'];

export type SettingControl =
  | { type: 'switch' }
  | { type: 'choice'; values: readonly string[] }
  | { type: 'range'; min: number; max: number; step: number; unit: string }
  /** `own`: what stands for the empty choice */
  | { type: 'color'; own: string }
  /** `own`: the font that comes with the app */
  | { type: 'font'; own: string };

export interface SettingRowSpec {
  name: SettingName;
  tab: LookTab;
  group: 'theme' | 'text' | 'shape' | 'display' | 'cursor' | 'typing' | 'page' | 'render' | 'pdf' | 'start';
  control: SettingControl;
}

export const SETTING_ROWS = [
  { name: 'accent', tab: 'app', group: 'theme', control: { type: 'color', own: 'var(--own-accent, #195be3)' } },
  { name: 'contrast', tab: 'app', group: 'theme', control: { type: 'choice', values: ['system', 'more'] } },
  { name: 'appFont', tab: 'app', group: 'text', control: { type: 'font', own: 'Geist' } },
  { name: 'appFontSize', tab: 'app', group: 'text', control: { type: 'range', min: APP_FONT_SIZE.min, max: APP_FONT_SIZE.max, step: APP_FONT_SIZE.step, unit: 'px' } },
  { name: 'zoom', tab: 'app', group: 'display', control: { type: 'choice', values: APP_ZOOMS } },
  { name: 'statusBar', tab: 'app', group: 'display', control: { type: 'choice', values: ['shown', 'auto', 'hidden'] } },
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
  { name: 'codeCursorColor', tab: 'code', group: 'cursor', control: { type: 'color', own: 'var(--foreground)' } },
  { name: 'codeCursorBlink', tab: 'code', group: 'cursor', control: { type: 'choice', values: ['blink', 'smooth', 'solid'] } },
  { name: 'codeTabSize', tab: 'code', group: 'typing', control: { type: 'range', min: 1, max: 8, step: 1, unit: '' } },
  { name: 'codeAutocomplete', tab: 'code', group: 'typing', control: { type: 'switch' } },
  { name: 'codeSuggestPreview', tab: 'code', group: 'typing', control: { type: 'switch' } },
  { name: 'codeAutoBrackets', tab: 'code', group: 'typing', control: { type: 'switch' } },
  { name: 'codeSpelling', tab: 'code', group: 'typing', control: { type: 'choice', values: ['fr', 'en', 'both', 'off'] } },
  { name: 'autoApply', tab: 'code', group: 'typing', control: { type: 'switch' } },
  { name: 'autoApplyDelay', tab: 'code', group: 'typing', control: { type: 'choice', values: ['500', '1000', '2000', '5000'] } },
  { name: 'deskPattern', tab: 'visual', group: 'page', control: { type: 'choice', values: ['plain', 'dots', 'grid'] } },
  { name: 'visualDark', tab: 'visual', group: 'page', control: { type: 'choice', values: ['off', 'on', 'follow'] } },
  { name: 'visualSpelling', tab: 'visual', group: 'page', control: { type: 'switch' } },
  { name: 'startProperties', tab: 'visual', group: 'page', control: { type: 'choice', values: ['last', 'open', 'closed'] } },
  { name: 'previewFormat', tab: 'preview', group: 'render', control: { type: 'choice', values: ['PDF', 'HTML'] } },
  { name: 'autoRender', tab: 'preview', group: 'render', control: { type: 'switch' } },
  { name: 'autoRenderDelay', tab: 'preview', group: 'render', control: { type: 'choice', values: ['200', '1000', '2000', '5000'] } },
  { name: 'excelSheets', tab: 'preview', group: 'render', control: { type: 'choice', values: ['pages', 'one'] } },
  { name: 'renderLocale', tab: 'preview', group: 'render', control: { type: 'choice', values: RENDER_LOCALES } },
  { name: 'renderTimeZone', tab: 'preview', group: 'render', control: { type: 'choice', values: RENDER_ZONES } },
  { name: 'pdfDark', tab: 'preview', group: 'pdf', control: { type: 'choice', values: ['off', 'on', 'follow'] } },
  { name: 'pdfStartZoom', tab: 'preview', group: 'pdf', control: { type: 'choice', values: ['last', 'fit', 'page', '100'] } },
  { name: 'pdfAccessible', tab: 'preview', group: 'pdf', control: { type: 'switch' } },
  { name: 'pdfThumbs', tab: 'preview', group: 'pdf', control: { type: 'switch' } },
  { name: 'paneLabels', tab: 'panels', group: 'display', control: { type: 'switch' } },
  { name: 'toolbarLabels', tab: 'panels', group: 'display', control: { type: 'switch' } },
  { name: 'startLayout', tab: 'panels', group: 'start', control: { type: 'choice', values: ['last', 'code+visual', 'visual+preview', 'code+preview', 'code+preview+ai', 'code+visual+preview+ai'] } },
  { name: 'startSidebar', tab: 'panels', group: 'start', control: { type: 'choice', values: ['open', 'closed', 'last'] } },
  { name: 'terminalTheme', tab: 'terminal', group: 'theme', control: { type: 'choice', values: TERMINAL_THEMES } },
  { name: 'terminalFontSize', tab: 'terminal', group: 'text', control: { type: 'range', min: 10, max: 24, step: 1, unit: 'px' } },
  { name: 'terminalFont', tab: 'terminal', group: 'text', control: { type: 'font', own: 'Geist Mono' } },
  { name: 'terminalFontWeight', tab: 'terminal', group: 'text', control: { type: 'choice', values: ['normal', '500', '600'] } },
  { name: 'terminalBoldWeight', tab: 'terminal', group: 'text', control: { type: 'choice', values: ['600', 'bold', '900'] } },
  { name: 'terminalLines', tab: 'terminal', group: 'text', control: { type: 'choice', values: ['1000', '5000', '20000'] } },
  { name: 'terminalCursor', tab: 'terminal', group: 'cursor', control: { type: 'choice', values: ['block', 'bar', 'underline'] } },
  { name: 'terminalBlink', tab: 'terminal', group: 'cursor', control: { type: 'switch' } },
  { name: 'terminalCopy', tab: 'terminal', group: 'typing', control: { type: 'switch' } },
  { name: 'terminalMeta', tab: 'terminal', group: 'typing', control: { type: 'switch' } },
] as const satisfies readonly SettingRowSpec[];

export type RowName = (typeof SETTING_ROWS)[number]['name'];

/** The Option key only needs a choice on a Mac */
export const SHOWN_ROWS = SETTING_ROWS.filter((row) => row.name !== 'terminalMeta' || IS_MAC);
