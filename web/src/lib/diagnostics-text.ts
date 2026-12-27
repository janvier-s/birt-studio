// The words of the check before delivery, and what its findings become on the page and for the AI.
import type { Lang } from '../i18n';
import type { DiagnosticFinding, Severity } from '../types';
import type { ChatRef } from './chat-refs';

const fr = {
  check: 'Vérifier',
  title: 'Vérification avant livraison',
  again: 'Re-vérifier',
  checking: 'Vérification en cours…',
  filter: 'Filtrer les résultats',
  all: 'Tous',
  severities: { error: 'Erreurs', warning: 'Avertissements', info: 'Infos' } satisfies Record<Severity, string>,
  severity: { error: 'Erreur', warning: 'Avertissement', info: 'Info' } satisfies Record<Severity, string>,
  categories: { engine: 'Moteur', binding: 'Liaison', image: 'Image', font: 'Police', width: 'Largeur', dataset: 'Données', axelor: 'Axelor' } as Record<string, string>,
  show: 'Afficher {name}',
  fix: 'Corriger avec l’IA',
  fixAll: 'Tout corriger avec l’IA',
  fixAllPrompt: 'Corrige ces problèmes trouvés par la vérification, puis vérifie à nouveau le BIRT. Demande-moi avant tout choix qui n’est pas évident.',
  none: 'Aucun problème détecté',
  noneHint: 'Ce contrôle ne remplace pas un aperçu avec de vraies données.',
  noneHere: 'Rien dans cette catégorie',
  failed: 'La vérification n’a pas abouti',
  tooWide: 'Plus large que la page',
  summary: '{check} : {errors} erreur(s), {warnings} avertissement(s)',
};
const en: typeof fr = {
  check: 'Check',
  title: 'Pre-delivery check',
  again: 'Check again',
  checking: 'Checking…',
  filter: 'Filter the results',
  all: 'All',
  severities: { error: 'Errors', warning: 'Warnings', info: 'Infos' },
  severity: { error: 'Error', warning: 'Warning', info: 'Info' },
  categories: { engine: 'Engine', binding: 'Binding', image: 'Image', font: 'Font', width: 'Width', dataset: 'Data', axelor: 'Axelor' },
  show: 'Show {name}',
  fix: 'Fix with AI',
  fixAll: 'Fix all with AI',
  fixAllPrompt: 'Fix these problems found by the check, then check the report again. Ask me before any choice that is not obvious.',
  none: 'No problem found',
  noneHint: 'This check does not replace a preview with real data.',
  noneHere: 'Nothing in this category',
  failed: 'The check did not finish',
  tooWide: 'Wider than the page',
  summary: '{check}: {errors} error(s), {warnings} warning(s)',
};
export const DIAGNOSTICS_TEXTS = { fr, en };
export const diagnosticsText = (lang: Lang) => DIAGNOSTICS_TEXTS[lang];

export const messageOf = (finding: DiagnosticFinding, lang: Lang) => (lang === 'fr' ? finding.messageFr : finding.messageEn);
export const fixPromptOf = (finding: DiagnosticFinding, lang: Lang) => (lang === 'fr' ? finding.fixPromptFr : finding.fixPromptEn);

/** The tables and grids to mark on the canvas */
export const overflowIds = (findings: readonly DiagnosticFinding[] = []): ReadonlySet<number> =>
  new Set(findings.flatMap((f) => (f.category === 'width' && f.elementId !== undefined ? [f.elementId] : [])));

/** A finding as the agent needs it: what is wrong, and where it is */
export function findingRef(finding: DiagnosticFinding, lang: Lang, reference: string | null): ChatRef {
  const message = messageOf(finding, lang);
  return {
    kind: 'text',
    label: message.length > 48 ? `${message.slice(0, 48)}...` : message,
    text: [`[Found by the check of the report: ${finding.severity}, ${finding.category}]`, finding.messageEn, reference].filter(Boolean).join('\n'),
  };
}
