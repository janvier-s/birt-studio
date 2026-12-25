// Applies the look of the app to the page: before the first image, then at each change of a setting.
import { useSyncExternalStore } from 'react';
import { accentVariables } from './color';
import { getSetting, resolveTheme, subscribeSettings } from './settings';
import { THEMES, THEME_VARIABLES, themeVariables } from './themes';

const ACCENT = ['--primary', '--primary-foreground', '--ring', '--link'];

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
  const theme = themeVariables(id, mode, prefersContrast || getSetting('contrast') === 'more');
  for (const name of THEME_VARIABLES) put(name, theme[name]);
  put('--own-accent', THEMES[mode][id]?.accent);
  // The colour of the user wins over the one of the theme
  const accent = accentVariables(getSetting('accent') || (THEMES[mode][id]?.accent ?? ''), dark, theme['--fill']);
  for (const name of ACCENT) put(name, accent[name]);
  // The three sizes keep the proportions of index.css
  const radius = getSetting('radius');
  put('--radius-control', `${radius}px`);
  put('--radius-card', `${Math.round((radius * 10) / 7)}px`);
  put('--radius-dialog', `${Math.round((radius * 16) / 7)}px`);
  const font = getSetting('appFont');
  put('--font-sans', font === 'Geist' ? undefined : font === 'system' ? 'system-ui, sans-serif' : `"${font}", system-ui, sans-serif`);
  put('--font-mono', `"${getSetting('codeFont')}", ui-monospace, Menlo, monospace`);
}

export function startLook() {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const contrast = window.matchMedia('(prefers-contrast: more)');
  const apply = () => applyLook(query.matches, contrast.matches);
  apply();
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
function watch(changed: () => void) {
  const stop = subscribeSettings(changed);
  darkQuery?.addEventListener('change', changed);
  return () => {
    stop();
    darkQuery?.removeEventListener('change', changed);
  };
}
export const useCodeTheme = () => useSyncExternalStore(watch, () => codeTheme(resolveTheme(getSetting('theme'), Boolean(darkQuery?.matches)) === 'dark'));
