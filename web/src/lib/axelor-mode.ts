// What is only for Axelor: when to show it, and its words.
import type { Lang } from '../i18n';
import { getSetting, KEY_PREFIX, useSetting, type SettingValue } from './settings.ts';

export type AxelorMode = SettingValue<'axelorMode'>;

/** `forCurrentReport`: about the open report. `forWorkspaceUi`: about the app, such as the guided tours. */
export function resolveAxelorVisibility({ mode, reportIsAxelor, hasSeenAxelor }: { mode: AxelorMode; reportIsAxelor?: boolean; hasSeenAxelor?: boolean }) {
  const auto = mode === 'auto';
  return {
    forCurrentReport: mode === 'on' || (auto && Boolean(reportIsAxelor)),
    forWorkspaceUi: mode === 'on' || (auto && (Boolean(reportIsAxelor) || Boolean(hasSeenAxelor))),
  };
}

const SEEN_KEY = `${KEY_PREFIX}axelor-seen`;

export function axelorSeen(): boolean {
  try {
    return globalThis.localStorage?.getItem(SEEN_KEY) === 'on';
  } catch {
    return false;
  }
}

/** To call when a report is opened. Only the automatic mode learns from it: the other two were chosen. */
export function noteAxelorReport(reportIsAxelor: boolean | undefined): void {
  if (!reportIsAxelor || getSetting('axelorMode') !== 'auto') return;
  try {
    globalThis.localStorage.setItem(SEEN_KEY, 'on');
  } catch {
    // Blocked storage: the next Axelor report says it again
  }
}

export function useAxelorVisibility(reportIsAxelor: boolean | undefined) {
  const [mode] = useSetting('axelorMode');
  return { mode, ...resolveAxelorVisibility({ mode, reportIsAxelor, hasSeenAxelor: axelorSeen() }) };
}

const fr = {
  title: 'Outils pour Axelor',
  hint: 'Contrôles, commande /axelor et visite guidée pour les BIRT d’Axelor. Auto : seulement quand un BIRT d’Axelor est ouvert.',
  options: { auto: 'Auto', on: 'Oui', off: 'Non' } satisfies Record<AxelorMode, string>,
  ask: 'Vous utilisez Axelor ?',
  optionalTour: 'Facultatif : pour Axelor',
  audit: {
    title: 'Auditer avant livraison',
    chip: 'Audit avant livraison',
    hint: 'Vérifier liaisons, mise en page, images, polices et scripts',
    request: 'Vérifie ce BIRT avant sa livraison : commence par `birt_check_report`, puis regarde les liaisons, la mise en page, les images, les polices et les scripts. Liste les problèmes par importance avec l’identifiant des éléments, et comment les corriger. Ne modifie rien.',
  },
};
const en: typeof fr = {
  title: 'Tools for Axelor',
  hint: 'Checks, the /axelor command and the guided tour for Axelor reports. Auto: only when an Axelor report is open.',
  options: { auto: 'Auto', on: 'Yes', off: 'No' },
  ask: 'Do you use Axelor?',
  optionalTour: 'Optional: for Axelor',
  audit: {
    title: 'Pre-delivery audit',
    chip: 'Pre-delivery audit',
    hint: 'Check bindings, layout, images, fonts and scripts',
    request: 'Check this report before it is delivered: start with `birt_check_report`, then look at the bindings, the layout, the images, the fonts and the scripts. List the problems by importance with the element IDs, and how to correct them. Change nothing.',
  },
};
export const AXELOR_TEXTS = { fr, en };
export const axelorText = (lang: Lang) => AXELOR_TEXTS[lang];
