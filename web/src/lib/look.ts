// Applies the look of the app to the page: before the first image, then at each change of a setting.
import { accentVariables } from './color';
import { getSetting, resolveTheme, subscribeSettings } from './settings';

const ACCENT = ['--primary', '--primary-foreground', '--ring', '--link'];

function applyLook(prefersDark: boolean) {
  const root = document.documentElement;
  const put = (name: string, value: string | undefined) => (value ? root.style.setProperty(name, value) : root.style.removeProperty(name));
  const dark = resolveTheme(getSetting('theme'), prefersDark) === 'dark';
  root.classList.toggle('dark', dark);
  root.classList.toggle('more-contrast', getSetting('contrast') === 'more');
  root.classList.toggle('less-motion', getSetting('motion') === 'reduced');
  root.dataset.desk = getSetting('deskPattern');
  const accent = accentVariables(getSetting('accent'), dark);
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
  const apply = () => applyLook(query.matches);
  apply();
  subscribeSettings(apply);
  query.addEventListener('change', apply);
}
