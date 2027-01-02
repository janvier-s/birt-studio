// The settings of the app: one `localStorage` key each. No secret is ever stored here.
import { useCallback, useSyncExternalStore } from 'react';
import { COLOR_NAMES, parseColors } from './app-colors.ts';
import { BIRTIE_NAMES } from './birtie-colors.ts';
import { DARK_THEMES, LIGHT_THEMES, TERMINAL_THEMES } from './themes.ts';
import type { StatusBarSetting } from './status-bar.ts';

export const KEY_PREFIX = 'birt-studio-';
export const FONT_SIZE_MIN = 10;
export const FONT_SIZE_MAX = 24;
export const FONT_SIZE_DEFAULT = 13;

export const APP_FONT_SIZE = { min: 12, max: 18, step: 0.5, normal: 14 } as const;
/** In percent. The steps of Oleafly. */
export const APP_ZOOMS = ['80', '90', '100', '110', '125', '150', '175', '200'] as const;

export const RENDER_LOCALES = ['auto', 'fr_FR', 'en_GB', 'en_US', 'de_DE', 'es_ES', 'it_IT', 'nl_NL'] as const;
export const RENDER_ZONES = ['auto', 'Europe/Paris', 'Europe/London', 'UTC', 'America/New_York', 'America/Montreal', 'Indian/Reunion', 'Africa/Dakar', 'Africa/Casablanca', 'Africa/Kinshasa'] as const;

export type LangSetting = 'fr' | 'en';
export type ThemeSetting = 'system' | 'light' | 'dark';
export type StartupSetting = 'last' | 'dialog' | 'empty';
/** « Simulé » is `mock`, as in the preview request. */
export type PreviewModeSetting = 'auto' | 'live' | 'mock';
export type ModelSort = 'recommended' | 'name';

interface Def<T> {
  key: string;
  fallback: () => T;
  /** Stored text to value; `undefined` when the text is damaged or unknown. */
  parse: (raw: string) => T | undefined;
  format: (value: T) => string;
}

function choice<T extends string>(name: string, values: readonly T[], fallback: () => T): Def<T> {
  return {
    key: KEY_PREFIX + name,
    fallback,
    parse: (raw) => values.find((v) => v === raw),
    format: String,
  };
}

function number(name: string, min: number, max: number, fallback: number): Def<number> {
  return {
    key: KEY_PREFIX + name,
    fallback: () => fallback,
    parse: (raw) => {
      const n = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN;
      return n >= min && n <= max ? n : undefined;
    },
    format: String,
  };
}

/** `#rrggbb`, or empty for the colour of the app */
function color(name: string): Def<string> {
  return { key: KEY_PREFIX + name, fallback: () => '', parse: (raw) => (/^(#[0-9a-f]{6})?$/i.test(raw) ? raw : undefined), format: String };
}

/** The name goes into CSS: letters, digits, spaces, dots and dashes only */
function font(name: string, fallback: string): Def<string> {
  return { key: KEY_PREFIX + name, fallback: () => fallback, parse: (raw) => (/^\p{L}[\p{L}\p{N} ._-]{0,80}$/u.test(raw) ? raw : undefined), format: String };
}

/** Colours by name, stored as JSON */
function colors<N extends string>(name: string, names: readonly N[]): Def<Readonly<Partial<Record<N, string>>>> {
  const none = Object.freeze({});
  return { key: KEY_PREFIX + name, fallback: () => none, parse: (raw) => parseColors(raw, names), format: (value) => JSON.stringify(value) };
}

/** A list of distinct, non-empty texts, stored as JSON. */
function list(name: string): Def<readonly string[]> {
  const empty: readonly string[] = Object.freeze([]);
  return {
    key: KEY_PREFIX + name,
    fallback: () => empty,
    parse: (raw) => {
      try {
        const value: unknown = JSON.parse(raw);
        if (!Array.isArray(value)) return undefined;
        const texts = value.filter((x): x is string => typeof x === 'string' && x.trim() !== '');
        return Object.freeze([...new Set(texts)]);
      } catch {
        return undefined;
      }
    },
    format: (value) => JSON.stringify(value),
  };
}

/** Texts by name, stored as JSON */
function texts(name: string): Def<Readonly<Record<string, string>>> {
  const none = Object.freeze({});
  return {
    key: KEY_PREFIX + name,
    fallback: () => none,
    parse: (raw) => {
      try {
        const value: unknown = JSON.parse(raw);
        if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
        return Object.freeze(Object.fromEntries(Object.entries(value).filter((x): x is [string, string] => typeof x[1] === 'string')));
      } catch {
        return undefined;
      }
    },
    format: (value) => JSON.stringify(value),
  };
}

function browserLang(): LangSetting {
  return globalThis.navigator?.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

/** The language saved for the interface, or the one of the browser */
function interfaceLang(): LangSetting {
  try {
    const saved = globalThis.localStorage?.getItem(`${KEY_PREFIX}lang`);
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {
    // Storage blocked: use the browser language
  }
  return browserLang();
}

const codeFontSize: Def<number> = {
  key: `${KEY_PREFIX}code-font-size`,
  fallback: () => FONT_SIZE_DEFAULT,
  parse: (raw) => {
    const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
    return n >= FONT_SIZE_MIN && n <= FONT_SIZE_MAX ? n : undefined;
  },
  format: String,
};

export const SETTINGS = {
  lang: choice<LangSetting>('lang', ['fr', 'en'], browserLang),
  eclipseTerms: choice('eclipse-terms', ['on', 'off'] as const, () => 'on'),
  startup: choice<StartupSetting>('startup', ['last', 'dialog', 'empty'], () => 'last'),
  /** What is only for Axelor: shown for its reports, always, or never. See `axelor-mode.ts` */
  axelorMode: choice('axelor-mode', ['auto', 'on', 'off'] as const, () => 'auto'),
  /** Empty means: only the daemon's folder (see `reportFolders`). */
  folders: list('folders'),
  dataPreviewMode: choice<PreviewModeSetting>('data-preview-mode', ['auto', 'live', 'mock'], () => 'auto'),
  theme: choice<ThemeSetting>('theme', ['system', 'light', 'dark'], () => 'system'),
  /** Two themes: the app changes between them with the light and dark modes */
  themeLight: choice('theme-light', LIGHT_THEMES, () => 'charcoal'),
  themeDark: choice('theme-dark', DARK_THEMES, () => 'charcoal'),
  /** Colours that replace those of the theme, for each mode */
  colorsLight: colors('colors-light', COLOR_NAMES),
  colorsDark: colors('colors-dark', COLOR_NAMES),
  birtieColors: colors('birtie-colors', BIRTIE_NAMES),
  codeThemeLight: choice('code-theme-light', ['app', ...LIGHT_THEMES], () => 'app'),
  codeThemeDark: choice('code-theme-dark', ['app', ...DARK_THEMES], () => 'app'),
  codeFontSize,
  accent: color('accent'),
  contrast: choice('contrast', ['system', 'more'] as const, () => 'system'),
  /** `system`: the font of the computer */
  appFont: font('app-font', 'system'),
  appFontSize: number('app-font-size', APP_FONT_SIZE.min, APP_FONT_SIZE.max, APP_FONT_SIZE.normal),
  zoom: choice('zoom', APP_ZOOMS, () => '100'),
  /** `auto`: only while it has a message or a render to show */
  statusBar: choice<StatusBarSetting>('status-bar', ['shown', 'auto', 'hidden'], () => 'shown'),
  radius: number('radius', 0, 16, 7),
  motion: choice('motion', ['system', 'reduced'] as const, () => 'system'),
  codeFont: font('code-font', 'Geist Mono'),
  codeFontWeight: choice('code-font-weight', ['normal', '500', '600'] as const, () => 'normal'),
  codeLineHeight: number('code-line-height', 1.2, 2.4, 1.6),
  codeLetterSpacing: number('code-letter-spacing', 0, 4, 0),
  codeLigatures: choice('code-ligatures', ['on', 'off'] as const, () => 'off'),
  codeWrap: choice('code-wrap', ['on', 'off'] as const, () => 'on'),
  codeStickyScroll: choice('code-sticky-scroll', ['on', 'off'] as const, () => 'off'),
  codeMinimap: choice('code-minimap', ['on', 'off'] as const, () => 'off'),
  codeLineHighlight: choice('code-line-highlight', ['none', 'gutter', 'line', 'all'] as const, () => 'line'),
  codeLineNumbers: choice('code-line-numbers', ['on', 'relative', 'off'] as const, () => 'on'),
  codeGuides: choice('code-guides', ['on', 'rainbow', 'off'] as const, () => 'off'),
  codeErrorLens: choice('code-error-lens', ['on', 'off'] as const, () => 'on'),
  codeColors: choice('code-colors', ['on', 'off'] as const, () => 'on'),
  codeEndLabels: choice('code-end-labels', ['on', 'off'] as const, () => 'on'),
  /** Until it is chosen, the spelling follows the language of the interface */
  codeSpelling: choice('code-spelling', ['fr', 'en', 'both', 'off'] as const, interfaceLang),
  codeWhitespace: choice('code-whitespace', ['none', 'selection', 'all'] as const, () => 'selection'),
  codeFoldingArrows: choice('code-folding-arrows', ['mouseover', 'always'] as const, () => 'mouseover'),
  codeBracketColors: choice('code-bracket-colors', ['on', 'off'] as const, () => 'on'),
  codeCursorStyle: choice('code-cursor-style', ['line', 'block', 'underline'] as const, () => 'line'),
  codeCursorWidth: number('code-cursor-width', 1, 3, 2),
  codeCursorColor: color('code-cursor-color'),
  codeCursorBlink: choice('code-cursor-blink', ['blink', 'smooth', 'solid'] as const, () => 'blink'),
  codeTabSize: number('code-tab-size', 1, 8, 4),
  codeAutocomplete: choice('code-autocomplete', ['on', 'off'] as const, () => 'on'),
  codeSuggestPreview: choice('code-suggest-preview', ['on', 'off'] as const, () => 'off'),
  codeAutoBrackets: choice('code-auto-brackets', ['on', 'off'] as const, () => 'on'),
  autoApply: choice('auto-apply', ['on', 'off'] as const, () => 'on'),
  autoApplyDelay: choice('auto-apply-delay', ['500', '1000', '2000', '5000'] as const, () => '1000'),
  deskPattern: choice('desk-pattern', ['plain', 'dots', 'grid'] as const, () => 'plain'),
  visualSpelling: choice('visual-spelling', ['on', 'off'] as const, () => 'on'),
  visualDark: choice('visual-dark', ['off', 'on', 'follow'] as const, () => 'off'),
  startProperties: choice('start-properties', ['last', 'open', 'closed'] as const, () => 'last'),
  previewFormat: choice('preview-format', ['PDF', 'HTML'] as const, () => 'PDF'),
  autoRender: choice('auto-render', ['on', 'off'] as const, () => 'on'),
  /** The preview waits this long after the last change */
  autoRenderDelay: choice('auto-render-delay', ['200', '1000', '2000', '5000'] as const, () => '200'),
  /** `pages`: a sheet at each page break, as on a server */
  excelSheets: choice('excel-sheets', ['pages', 'one'] as const, () => 'pages'),
  /** The last choice in the data preview */
  dataPreviewRows: choice('data-preview-rows', ['10', '25', '50', '100'] as const, () => '25'),
  notifyDone: choice('notify-done', ['on', 'off'] as const, () => 'off'),
  /** Of the preview. `auto`: the computer, or the parameters of an Axelor report */
  renderLocale: choice('render-locale', RENDER_LOCALES, () => 'auto'),
  renderTimeZone: choice('render-time-zone', RENDER_ZONES, () => 'auto'),
  pdfDark: choice('pdf-dark', ['off', 'on', 'follow'] as const, () => 'off'),
  pdfStartZoom: choice('pdf-start-zoom', ['last', 'fit', 'page', '100'] as const, () => 'last'),
  pdfAccessible: choice('pdf-accessible', ['off', 'on'] as const, () => 'off'),
  pdfThumbs: choice('pdf-thumbs', ['on', 'off'] as const, () => 'off'),
  startLayout: choice('start-layout', ['last', 'code+visual', 'visual+preview', 'code+preview', 'code+preview+ai', 'code+visual+preview+ai'] as const, () => 'last'),
  startSidebar: choice('start-sidebar', ['open', 'closed', 'last'] as const, () => 'open'),
  paneLabels: choice('pane-labels', ['on', 'off'] as const, () => 'off'),
  /** Names under the icons of the Visual and Code toolbars */
  toolbarLabels: choice('toolbar-labels', ['on', 'off'] as const, () => 'off'),
  terminalFont: font('terminal-font', 'Geist Mono'),
  terminalFontSize: number('terminal-font-size', 10, 24, FONT_SIZE_DEFAULT),
  /** `app`: the theme of the code */
  terminalTheme: choice('terminal-theme', TERMINAL_THEMES, () => 'app'),
  terminalFontWeight: choice('terminal-font-weight', ['normal', '500', '600'] as const, () => 'normal'),
  terminalBoldWeight: choice('terminal-bold-weight', ['600', 'bold', '900'] as const, () => 'bold'),
  terminalCopy: choice('terminal-copy', ['on', 'off'] as const, () => 'off'),
  terminalMeta: choice('terminal-meta', ['on', 'off'] as const, () => 'off'),
  terminalCursor: choice('terminal-cursor', ['block', 'bar', 'underline'] as const, () => 'block'),
  terminalBlink: choice('terminal-blink', ['on', 'off'] as const, () => 'on'),
  terminalLines: choice('terminal-lines', ['1000', '5000', '20000'] as const, () => '5000'),
  aiHiddenAgents: list('ai-hidden-agents'),
  aiAgentOrder: list('ai-agent-order'),
  /** Entries made by `favoriteKey` */
  aiFavorites: list('ai-favorites'),
  aiKeepHistory: choice<'on' | 'off'>('ai-keep-history', ['on', 'off'], () => 'on'),
  /** The selected element goes with every message */
  aiJoinSelection: choice<'on' | 'off'>('ai-join-selection', ['on', 'off'], () => 'off'),
  /** Each open chat sees the latest messages of the others */
  aiShareChats: choice<'on' | 'off'>('ai-share-chats', ['on', 'off'], () => 'on'),
  /** An answer can end with one or two buttons for what to ask next */
  aiNextSteps: choice<'on' | 'off'>('ai-next-steps', ['on', 'off'], () => 'on'),
  /** The keys the user changed, by action: see `shortcuts.ts`. Empty: no key. */
  shortcuts: texts('shortcuts'),
  /** Dictation. `app`: the language of the app */
  voiceModel: choice('voice-model', ['nano', 'tiny', 'turbo'] as const, () => 'nano'),
  voiceLanguage: choice('voice-language', ['app', 'fr', 'en', 'auto'] as const, () => 'app'),
  aiModelSort: choice<ModelSort>('ai-model-sort', ['recommended', 'name'], () => 'recommended'),
};

export type SettingName = keyof typeof SETTINGS;
export type SettingValue<N extends SettingName> = (typeof SETTINGS)[N] extends Def<infer T> ? T : never;

const def = <N extends SettingName>(name: N) => SETTINGS[name] as unknown as Def<SettingValue<N>>;

const listeners = new Set<() => void>();
/** Values the browser refused to store (full or blocked storage): kept until the reload. */
const unsaved = new Map<string, string>();
/** Same stored text, same object: React compares snapshots by identity. */
const cache = new Map<string, { raw: string; value: unknown }>();

function readRaw(key: string): string | null {
  const kept = unsaved.get(key);
  if (kept !== undefined) return kept;
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function getSetting<N extends SettingName>(name: N): SettingValue<N> {
  const d = def(name);
  const raw = readRaw(d.key);
  if (raw === null) return d.fallback();
  const hit = cache.get(d.key);
  if (hit && hit.raw === raw) return hit.value as SettingValue<N>;
  const parsed = d.parse(raw);
  if (parsed === undefined) return d.fallback();
  cache.set(d.key, { raw, value: parsed });
  return parsed;
}

const emit = () => listeners.forEach((listener) => listener());

/** Stores a value and tells every component. An invalid value is ignored. */
export function setSetting<N extends SettingName>(name: N, value: SettingValue<N>): void {
  const d = def(name);
  const raw = d.format(value);
  if (d.parse(raw) === undefined) return;
  try {
    globalThis.localStorage.setItem(d.key, raw);
    unsaved.delete(d.key);
  } catch {
    unsaved.set(d.key, raw);
  }
  emit();
}

export function isDefault(name: SettingName): boolean {
  const d = def(name);
  return d.format(getSetting(name) as never) === d.format(d.fallback() as never);
}

/** Back to the default, for these settings only. */
export function resetSome(names: readonly SettingName[]): void {
  for (const name of names) {
    unsaved.delete(SETTINGS[name].key);
    try {
      globalThis.localStorage?.removeItem(SETTINGS[name].key);
    } catch {
      // blocked storage: nothing was stored
    }
  }
  emit();
}

/** Removes the keys of `SETTINGS` only: recent files, panel sizes and chosen models stay. */
export function resetSettings(): void {
  resetSome(Object.keys(SETTINGS) as SettingName[]);
}

/** Called after every change, including one made in another tab. */
export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  globalThis.window?.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    globalThis.window?.removeEventListener('storage', listener);
  };
}

export function useSetting<N extends SettingName>(name: N) {
  const read = () => getSetting(name);
  const value = useSyncExternalStore(subscribeSettings, read, read);
  const set = useCallback((next: SettingValue<N>) => setSetting(name, next), [name]);
  return [value, set] as const;
}

/** The colour to show. Never store the result: « Système » must stay `system`. */
export function resolveTheme(theme: ThemeSetting, prefersDark: boolean): 'light' | 'dark' {
  if (theme !== 'system') return theme;
  return prefersDark ? 'dark' : 'light';
}

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return FONT_SIZE_DEFAULT;
  return Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Math.round(size)));
}

/** Folders proposed by the open dialog, the first one shown first. */
export function reportFolders(folders: readonly string[], defaultDir?: string): string[] {
  if (folders.length) return [...folders];
  return defaultDir ? [defaultDir] : [];
}

const trimFolder = (path: string) => path.trim().replace(/(?<=.)[\\/]+$/, '');

/** Adds at the end. Check the folder with `api.listFiles` before storing it. */
export function addFolder(folders: readonly string[], path: string): string[] {
  const clean = trimFolder(path);
  return !clean || folders.includes(clean) ? [...folders] : [...folders, clean];
}

export function removeFolder(folders: readonly string[], path: string): string[] {
  return folders.filter((f) => f !== path);
}

/** Moves one entry up (-1) or down (+1); unchanged at either end. */
export function moveEntry(entries: readonly string[], entry: string, delta: -1 | 1): string[] {
  const next = [...entries];
  const from = next.indexOf(entry);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
