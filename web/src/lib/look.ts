// Applies the look of the app to the page: before the first image, then at each change of a setting.
import { useSyncExternalStore } from 'react';
import { lookVariables } from './app-colors';
import { paintBirtie } from './birtie-colors';
import { applyZoom, OWN_WINDOW, zoomKeys } from './app-zoom';
import { APP_FONT_SIZE, getSetting, resolveTheme, subscribeSettings } from './settings';
import { THEMES } from './themes';

/** The sizes of index.css, at the normal size of the text */
const TEXT_SIZES = { '--text-ui': 14, '--text-dense': 13, '--text-detail': 11.5, '--text-chat': 13.5, '--text-lg': 18, '--text-2xl': 24 };
/** What the last look has set: a theme may leave some to index.css */
let set: string[] = [];

function applyLook(prefersDark: boolean, prefersContrast: boolean) {
  const root = document.documentElement;
  const put = (name: string, value: string | undefined) => (value ? root.style.setProperty(name, value) : root.style.removeProperty(name));
  const dark = resolveTheme(getSetting('theme'), prefersDark) === 'dark';
  root.classList.toggle('dark', dark);
  root.classList.toggle('more-contrast', getSetting('contrast') === 'more');
  root.classList.toggle('less-motion', getSetting('motion') === 'reduced');
  root.dataset.desk = getSetting('deskPattern');
  const mode = dark ? 'dark' : 'light';
  const id = getSetting(dark ? 'themeDark' : 'themeLight');
  const more = prefersContrast || getSetting('contrast') === 'more';
  const vars = { ...lookVariables(id, mode, getSetting('accent'), getSetting(dark ? 'colorsDark' : 'colorsLight'), more), ...paintBirtie(getSetting('birtieColors')) };
  for (const name of set) if (!(name in vars)) put(name, undefined);
  for (const [name, value] of Object.entries(vars)) put(name, value);
  set = Object.keys(vars);
  put('--own-accent', THEMES[mode][id]?.accent);
  const size = getSetting('appFontSize') / APP_FONT_SIZE.normal;
  for (const [name, px] of Object.entries(TEXT_SIZES)) put(name, size === 1 ? undefined : `${Number((px * size).toFixed(2))}px`);
  // The three sizes keep the proportions of index.css
  const radius = getSetting('radius');
  put('--radius-control', `${radius}px`);
  put('--radius-card', `${Math.round((radius * 10) / 7)}px`);
  put('--radius-dialog', `${Math.round((radius * 16) / 7)}px`);
  const font = getSetting('appFont');
  put('--font-sans', font === 'Geist' ? undefined : font === 'system' ? 'system-ui, sans-serif' : `"${font}", system-ui, sans-serif`);
  put('--font-mono', `"${getSetting('codeFont')}", ui-monospace, Menlo, monospace`);
  applyZoom();
  try {
    localStorage.setItem(`birt-studio-first-look-${mode}`, root.style.cssText);
  } catch {
    // No storage: the next visit starts with the usual colours
  }
}

export function startLook() {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const contrast = window.matchMedia('(prefers-contrast: more)');
  const apply = () => applyLook(query.matches, contrast.matches);
  // What start-look.js has put, from the last visit
  document.documentElement.style.cssText = '';
  apply();
  if (OWN_WINDOW) window.addEventListener('keydown', zoomKeys, true);
  subscribeSettings(apply);
  query.addEventListener('change', apply);
  contrast.addEventListener('change', apply);
}

/** The name of the Monaco theme to use now: see monacoSetup. */
export function codeTheme(dark: boolean): string {
  const chosen = getSetting(dark ? 'codeThemeDark' : 'codeThemeLight');
  return `${chosen === 'app' ? getSetting(dark ? 'themeDark' : 'themeLight') : chosen}-${dark ? 'dark' : 'light'}`;
}

const darkQuery = globalThis.window?.matchMedia?.('(prefers-color-scheme: dark)');
export function watchLook(changed: () => void) {
  const stop = subscribeSettings(changed);
  darkQuery?.addEventListener('change', changed);
  return () => {
    stop();
    darkQuery?.removeEventListener('change', changed);
  };
}
export const isDark = () => resolveTheme(getSetting('theme'), Boolean(darkQuery?.matches)) === 'dark';
export const useCodeTheme = () => useSyncExternalStore(watchLook, () => codeTheme(isDark()));
