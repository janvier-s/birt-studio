import type { RefusalKind } from './rich-text';

export interface RichTextLabels {
  /** Name of the whole editor and of its text area */
  editor: string;
  /** The two views */
  view: string;
  simple: string;
  html: string;
  htmlField: string;
  bold: string;
  italic: string;
  underline: string;
  bulletList: string;
  numberedList: string;
  save: string;
  cancel: string;
  /** Why only the HTML is shown */
  htmlOnly: string;
  refusal: Record<RefusalKind, string>;
  /** Question before typed text is lost */
  loseChanges: string;
  discard: string;
  keepEditing: string;
}

/** Words of the editor of Text blocks */
export const RICH_TEXT: Record<'en' | 'fr', RichTextLabels> = {
  en: {
    editor: 'Text',
    view: 'View',
    simple: 'Text',
    html: 'HTML',
    htmlField: 'HTML of the text',
    bold: 'Bold',
    italic: 'Italic',
    underline: 'Underline',
    bulletList: 'Bulleted list',
    numberedList: 'Numbered list',
    save: 'Save',
    cancel: 'Cancel',
    htmlOnly: 'This text is edited as HTML, so that nothing is lost.',
    loseChanges: 'Discard your changes?',
    discard: 'Discard',
    keepEditing: 'Keep editing',
    refusal: {
      birt: 'It holds something this editor leaves to BIRT:',
      script: 'It holds a script or active content:',
      style: 'It holds formatting this editor does not show:',
      table: 'It holds a table:',
      image: 'It holds an image:',
      link: 'It holds a link:',
      attribute: 'A tag has a setting this editor does not show:',
      tag: 'It holds a tag this editor does not show:',
      comment: 'It holds a hidden comment:',
      character: 'It holds a character or a code this editor does not show:',
      structure: 'Its tags are not arranged as this editor expects:',
    },
  },
  fr: {
    editor: 'Texte',
    view: 'Vue',
    simple: 'Texte',
    html: 'HTML',
    htmlField: 'HTML du texte',
    bold: 'Gras',
    italic: 'Italique',
    underline: 'Souligné',
    bulletList: 'Liste à puces',
    numberedList: 'Liste numérotée',
    save: 'Enregistrer',
    cancel: 'Annuler',
    htmlOnly: 'Ce texte se modifie en HTML, pour ne rien en perdre.',
    loseChanges: 'Abandonner vos changements ?',
    discard: 'Abandonner',
    keepEditing: 'Continuer',
    refusal: {
      birt: 'Il contient un élément que cet éditeur laisse à BIRT :',
      script: 'Il contient un script ou un contenu actif :',
      style: 'Il contient une mise en forme que cet éditeur ne montre pas :',
      table: 'Il contient un tableau :',
      image: 'Il contient une image :',
      link: 'Il contient un lien :',
      attribute: 'Une balise porte un réglage que cet éditeur ne montre pas :',
      tag: 'Il contient une balise que cet éditeur ne montre pas :',
      comment: 'Il contient un commentaire caché :',
      character: 'Il contient un caractère ou un code que cet éditeur ne montre pas :',
      structure: 'Ses balises ne sont pas rangées comme cet éditeur les attend :',
    },
  },
};
