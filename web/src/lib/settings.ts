// The settings of the app: one `localStorage` key each. No secret is ever stored here.
import { useCallback, useSyncExternalStore } from 'react';

export const KEY_PREFIX = 'birt-studio-';
export const FONT_SIZE_MIN = 10;
export const FONT_SIZE_MAX = 20;
export const FONT_SIZE_DEFAULT = 12;

export type LangSetting = 'fr' | 'en';
export type ThemeSetting = 'system' | 'light' | 'dark';
export type StartupSetting = 'last' | 'dialog';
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

function browserLang(): LangSetting {
  return globalThis.navigator?.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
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
  startup: choice<StartupSetting>('startup', ['last', 'dialog'], () => 'last'),
  /** Empty means: only the daemon's folder (see `reportFolders`). */
  folders: list('folders'),
  dataPreviewMode: choice<PreviewModeSetting>('data-preview-mode', ['auto', 'live', 'mock'], () => 'auto'),
  theme: choice<ThemeSetting>('theme', ['system', 'light', 'dark'], () => 'system'),
  codeFontSize,
  aiHiddenAgents: list('ai-hidden-agents'),
  aiAgentOrder: list('ai-agent-order'),
  /** Entries made by `favoriteKey` */
  aiFavorites: list('ai-favorites'),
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

/** Removes the keys of `SETTINGS` only: recent files, panel sizes and chosen models stay. */
export function resetSettings(): void {
  for (const { key } of Object.values(SETTINGS)) {
    unsaved.delete(key);
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // blocked storage: nothing was stored
    }
  }
  emit();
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
