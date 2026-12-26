import { flushSync } from 'react-dom';
import { getSetting } from './settings';

/** Changes light and dark with the new colours spreading from the click. At once when motion is not wanted. */
export function changeWithRipple(event: { clientX: number; clientY: number; currentTarget: Element }, change: () => void) {
  const still = getSetting('motion') === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !document.startViewTransition) return change();
  const box = event.currentTarget.getBoundingClientRect();
  // From the keyboard there is no point of click: the middle of the button. In %, which no zoom of the app changes.
  const x = event.clientX || box.x + box.width / 2;
  const y = event.clientY || box.y + box.height / 2;
  const root = document.documentElement;
  root.style.setProperty('--ripple-x', `${(x / window.innerWidth) * 100}%`);
  root.style.setProperty('--ripple-y', `${(y / window.innerHeight) * 100}%`);
  root.classList.add('theme-ripple');
  void document.startViewTransition(() => flushSync(change)).finished.finally(() => root.classList.remove('theme-ripple'));
}
