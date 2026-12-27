// Notes on every surface, several elements selected, and where something is used
import type { Surface } from './annotations';
import type { UsageKind, UsageReason } from './where-used';

const en = {
  notes: {
    annotate: 'Annotate',
    annotateOne: 'Annotate...',
    canvasHint: 'Click an element to annotate it. Esc to stop.',
    htmlHint: 'Click an element of the preview to annotate it. Esc to stop.',
    property: 'Annotate this property',
    selection: 'Annotate the selection',
    save: 'Save',
    editing: (n: number) => `Annotation ${n}`,
    empty: 'Turn on Annotate, then click an element of the canvas or of the preview. A property and a line of code can be annotated too.',
    show: 'Show the target',
    missingHint: 'The target of this note is no longer in the BIRT.',
    list: (n: number) => `Annotations (${n})`,
    surfaces: { pdf: 'PDF', html: 'HTML', canvas: 'Canvas', property: 'Property', code: 'Code' } as Record<Surface, string>,
    line: (from: number, to: number) => (from === to ? `line ${from}` : `lines ${from} to ${to}`),
  },
  select: {
    count: (n: number) => `${n} elements selected`,
    remove: 'Delete',
    collapse: 'Keep only the first one selected (Esc)',
    nothingFits: 'None of the selected elements has this property.',
  },
  used: {
    find: 'Where is this used?',
    count: (n: number) => (n === 0 ? 'Not used' : n === 1 ? 'Used in 1 place' : `Used in ${n} places`),
    position: (at: number, n: number) => `${at} of ${n}`,
    previous: 'Previous use',
    next: 'Next use',
    variables: 'Variables',
    kinds: { style: 'Style', dataSet: 'Data set', column: 'Column', parameter: 'Parameter', variable: 'Variable' } as Record<UsageKind, string>,
    reasons: {
      style: 'as its style',
      highlight: 'in a highlight rule',
      data: 'as its data',
      formula: 'in a formula',
      script: 'in a script',
      queryValue: 'as a value of the query',
      text: 'in its text',
    } as Record<UsageReason, string>,
  },
};

const fr: typeof en = {
  notes: {
    annotate: 'Annoter',
    annotateOne: 'Annoter...',
    canvasHint: 'Cliquez sur un élément pour l’annoter. Échap pour arrêter.',
    htmlHint: 'Cliquez sur un élément de l’aperçu pour l’annoter. Échap pour arrêter.',
    property: 'Annoter cette propriété',
    selection: 'Annoter la sélection',
    save: 'Enregistrer',
    editing: (n) => `Annotation ${n}`,
    empty: 'Activez Annoter, puis cliquez sur un élément du canevas ou de l’aperçu. Une propriété et une ligne de code s’annotent aussi.',
    show: 'Montrer la cible',
    missingHint: 'La cible de cette note n’est plus dans le BIRT.',
    list: (n) => `Annotations (${n})`,
    surfaces: { pdf: 'PDF', html: 'HTML', canvas: 'Canevas', property: 'Propriété', code: 'Code' },
    line: (from, to) => (from === to ? `ligne ${from}` : `lignes ${from} à ${to}`),
  },
  select: {
    count: (n) => `${n} éléments sélectionnés`,
    remove: 'Supprimer',
    collapse: 'Garder seulement le premier sélectionné (Échap)',
    nothingFits: 'Aucun des éléments sélectionnés n’a cette propriété.',
  },
  used: {
    find: 'Où est-ce utilisé ?',
    count: (n) => (n === 0 ? 'Utilisé nulle part' : n === 1 ? 'Utilisé à 1 endroit' : `Utilisé à ${n} endroits`),
    position: (at, n) => `${at} sur ${n}`,
    previous: 'Utilisation précédente',
    next: 'Utilisation suivante',
    variables: 'Variables',
    kinds: { style: 'Style', dataSet: 'Jeu de données', column: 'Colonne', parameter: 'Paramètre', variable: 'Variable' },
    reasons: {
      style: 'comme style',
      highlight: 'dans une mise en évidence',
      data: 'comme données',
      formula: 'dans une formule',
      script: 'dans un script',
      queryValue: 'comme valeur de la requête',
      text: 'dans son texte',
    },
  },
};

export const MULTI_ANNOT_TEXT = { en, fr };
export const multiText = () => MULTI_ANNOT_TEXT[document.documentElement.lang === 'fr' ? 'fr' : 'en'];
