import type { AgentQuota, QuotaWindow } from '../types';
import type { Lang, Messages } from '../i18n';

/** The limits that count for a model: a limit shared by some models only is kept when it names this one. */
export function windowsFor(windows: readonly QuotaWindow[], model: string): QuotaWindow[] {
  const id = model.trim().toLowerCase();
  if (!id) return [...windows];
  const listed = windows.filter((w) => !w.scope || w.scope.toLowerCase().split(/[^a-z0-9]+/).some((word) => word.length > 2 && word !== 'and' && word !== 'models' && id.includes(word)));
  // A model the scopes do not name still has the agent's limits: better the tightest of all than no ring
  return listed.length > 0 ? listed : [...windows];
}

/** The one that will stop the user first */
export const tightest = (windows: readonly QuotaWindow[]) => windows.reduce<QuotaWindow | undefined>((most, w) => (!most || w.used > most.used ? w : most), undefined);

/** From green (nothing used) through yellow to red (all used) */
export const quotaColor = (used: number) => `hsl(${Math.round(140 * (1 - used / 100))} 72% 42%)`;

export function windowName(w: QuotaWindow, t: Messages): string {
  const s = t.settings;
  const name = w.minutes === null ? s.quotaMonth : w.minutes >= 1440 * 7 ? s.quotaWeek : s.quotaHours.replace('{n}', String(Math.round(w.minutes / 60)));
  // « Claude and GPT models » is Claude + GPT
  return w.scope ? `${w.scope.replace(/ models$/i, '').replace(' and ', ' + ')} · ${name}` : name;
}

export function resetText(resets: number | null, lang: Lang, t: Messages, now = Date.now()): string {
  if (!resets || resets <= now) return '';
  const minutes = Math.ceil((resets - now) / 60_000);
  const s = t.settings;
  if (minutes < 60) return s.quotaResetIn.replace('{when}', `${minutes} min`);
  if (minutes < 1440) return s.quotaResetIn.replace('{when}', `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`);
  return s.quotaResetOn.replace('{when}', new Date(resets).toLocaleString(lang, minutes < 1440 * 7 ? { weekday: 'long', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'long' }));
}

export const quotaSummary = (quota: AgentQuota, windows: readonly QuotaWindow[], t: Messages) =>
  `${quota.label} : ${windows.map((w) => `${windowName(w, t)} ${w.used} %`).join(', ')}`;
