import { getSetting } from './settings';

/** Shorter work is over before anyone looks elsewhere */
const LONG_MS = 8000;

/** True when the browser will show the messages */
export async function mayNotify(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  return (Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission) === 'granted';
}

/** Says it only to someone who asked for it and is looking at something else */
export function tellDone(title: string, since: number, about = '') {
  if (getSetting('notifyDone') !== 'on' || Date.now() - since < LONG_MS || (document.visibilityState === 'visible' && document.hasFocus())) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const message = new Notification(title, { body: about, icon: '/favicon.svg' });
  message.onclick = () => {
    window.focus();
    message.close();
  };
}
