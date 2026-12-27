// The words of the app for who does not work with Axelor: the same texts, without its name.
import type { Lang, Messages } from '../i18n';
import { axelorText } from './axelor-mode.ts';

const fr = {
  checks: 'je peux vous expliquer le BIRT, chercher ses erreurs et le vérifier avant sa livraison.',
  tour: {
    about: 'Corriger une erreur d’aperçu, déléguer un chantier complet, travailler en plusieurs onglets et vérifier avant la livraison.',
    step: ['Auditer avant livraison', 'Dans un onglet `Comprendre`, choisissez `Auditer avant livraison` pour vérifier liaisons, mise en page, images, polices et scripts sans toucher au BIRT.'],
    tip: 'Utilisez `/corriger` pour réparer une erreur d’aperçu, et `Auditer avant livraison` pour vérifier le BIRT à la fin.',
  },
  practice: {
    axelorHeading: 'Avant la livraison du BIRT',
    auditBadge1: 'Image',
    auditItem1: 'Le logo pointe vers un fichier de votre ordinateur',
    auditBadge2: 'Page',
    auditItem2: 'Le tableau est plus large que la page',
    axelor: 'Avant de livrer le BIRT, lancez `Auditer avant livraison` pour vérifier liaisons, mise en page, images, polices et scripts.',
    axelorDone: 'L’audit vérifie tout sans rien modifier, pour corriger les oublis avant la livraison.',
  },
};
const en: typeof fr = {
  checks: 'I can explain the report, look for its errors, and check it before it is delivered.',
  tour: {
    about: 'Auto-fix render errors, delegate multi-step work, use parallel tabs, and check before delivery.',
    step: ['Audit before delivery', 'In an `Understand` tab, choose `Pre-delivery audit` to check bindings, layout, images, fonts, and scripts without touching the report.'],
    tip: 'Use `/fix` to diagnose and repair a render error, and `Pre-delivery audit` to check the finished report.',
  },
  practice: {
    axelorHeading: 'Before delivering the report',
    auditBadge1: 'Image',
    auditItem1: 'The logo points to a file on your computer',
    auditBadge2: 'Page',
    auditItem2: 'The table is wider than the page',
    axelor: 'Before you deliver the report, run `Pre-delivery audit` to check bindings, layout, images, fonts, and scripts.',
    axelorDone: 'The audit checks everything without modifying the file, so you fix issues before delivery.',
  },
};
const TEXTS = { fr, en };

// One result for each set of messages: the components compare them
const made = new WeakMap<Messages, Messages>();

/** The tour about Axelor itself keeps its words: it stays offered, as an optional one. */
export function withoutAxelor(t: Messages, lang: Lang): Messages {
  const known = made.get(t);
  if (known) return known;
  const own = TEXTS[lang];
  const { aiPro } = t.tour.list;
  const { report } = t.aiAbilities;
  const result = {
    ...t,
    aiAbilities: {
      ...t.aiAbilities,
      // The line about checks is the only one that names Axelor
      report: { ...report, text: report.text.replace(/^(- \*\*[^*]+\*\*\s?:\s).*Axelor.*$/m, (_, start: string) => start + own.checks) },
    },
    tour: {
      ...t.tour,
      tips: { ...t.tour.tips, aiPro: own.tour.tip },
      list: { ...t.tour.list, aiPro: { ...aiPro, about: own.tour.about, steps: { ...aiPro.steps, axelor: [own.tour.step[0], own.tour.step[1]] } } },
      aiProPractice: { ...t.tour.aiProPractice, ...own.practice, auditCmd: axelorText(lang).audit.title },
    },
  } as Messages;
  made.set(t, result);
  return result;
}
