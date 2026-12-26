import type { ColorName } from './app-colors';
import type { BirtieName, BirtiePreset } from './birtie-colors';
import { APP_ZOOMS } from './settings.ts';
import { themeNames } from './themes.ts';

interface RowText { title: string; hint: string; options?: string[] }
type Rows = Record<'appFontSize' | 'zoom' | 'codeCursorColor' | 'terminalTheme' | 'terminalFontWeight' | 'terminalBoldWeight' | 'terminalCopy' | 'terminalMeta', RowText>;
interface Look {
  title: string; hint: string; otherMode: Record<'light' | 'dark', string>; reset: Record<'light' | 'dark', string>;
  resetOne: (name: string) => string;
  names: Record<ColorName, string>;
  birtie: { title: string; hint: string; reset: string; resetOne: (name: string) => string; names: Record<BirtieName, string>; advanced: string; presets: Record<BirtiePreset, string> };
}

/** The names of TERMINAL_THEMES */
const terminalThemes = (same: string, dark: string, light: string) => [same, ...themeNames('dark').map((name) => `${name} (${dark})`), ...themeNames('light').map((name) => `${name} (${light})`)];

/** Texts of the size, the zoom and the colours of the app, in the settings */
export const LOOK_TEXT: Record<'en' | 'fr', { rows: Rows; colors: Look }> = {
  en: {
    rows: {
      appFontSize: { title: 'App text size', hint: 'Text of the menus, panels and buttons. The report and the code do not change.' },
      zoom: { title: 'Zoom', hint: 'Everything bigger or smaller, the code and the PDF included.', options: APP_ZOOMS.map((z) => `${z}%`) },
      codeCursorColor: { title: 'Cursor colour', hint: '' },
      terminalTheme: { title: 'Colours of the terminal', hint: '', options: terminalThemes('Same as the code', 'dark', 'light') },
      terminalFontWeight: { title: 'Font weight', hint: '', options: ['Normal', 'Medium', 'Semi-bold'] },
      terminalBoldWeight: { title: 'Weight of bold text', hint: '', options: ['Semi-bold', 'Bold', 'Black'] },
      terminalCopy: { title: 'Copy what is selected', hint: 'As soon as you select it.' },
      terminalMeta: { title: 'Option key as Meta', hint: 'For the shortcuts of the shell. Option then no longer types special characters.' },
    },
    colors: {
      title: 'Theme customisation', hint: 'Replaces colours of the theme, for each mode. Saved on this computer, and seen straight away.',
      otherMode: { light: 'You will see these colours when the app is light.', dark: 'You will see these colours when the app is dark.' },
      reset: { light: 'Reset the light colours', dark: 'Reset the dark colours' },
      resetOne: (name) => `Back to the theme: ${name}`,
      names: {
        background: 'Background', desk: 'Behind the page', raised: 'Windows and menus', fill: 'Buttons and tabs', selected: 'Selected row', border: 'Borders', foreground: 'Text', 'muted-foreground': 'Secondary text',
        primary: 'Main button', link: 'Links', success: 'Success', warning: 'Warning', destructive: 'Error',
        'kind-layout': 'Layout elements', 'kind-text': 'Text elements', 'kind-data': 'Data elements', 'kind-media': 'Images and charts',
      },
      birtie: {
        title: 'Birtie’s colours', hint: 'The frog of the chat, the guided tours and the start. The icon of the app does not change.', reset: 'Reset Birtie', resetOne: (name) => `Usual colour: ${name}`,
        names: { skin: 'Skin', eyes: 'White of the eyes', ink: 'Pupils and mouth', tongue: 'Tongue' },
        advanced: 'Choose each colour', presets: { blue: 'Blue', green: 'Green', purple: 'Purple', pink: 'Pink', orange: 'Orange', red: 'Red', grey: 'Grey' },
      },
    },
  },
  fr: {
    rows: {
      appFontSize: { title: 'Taille du texte de l’application', hint: 'Texte des menus, des panneaux et des boutons. Le rapport et le code ne changent pas.' },
      zoom: { title: 'Zoom', hint: 'Tout en plus grand ou en plus petit, y compris le code et le PDF.', options: APP_ZOOMS.map((z) => `${z}\u00a0%`) },
      codeCursorColor: { title: 'Couleur du curseur', hint: '' },
      terminalTheme: { title: 'Couleurs du terminal', hint: '', options: terminalThemes('Comme le code', 'sombre', 'clair') },
      terminalFontWeight: { title: 'Épaisseur', hint: '', options: ['Normale', 'Moyenne', 'Demi-grasse'] },
      terminalBoldWeight: { title: 'Épaisseur du texte gras', hint: '', options: ['Demi-gras', 'Gras', 'Très gras'] },
      terminalCopy: { title: 'Copier la sélection', hint: 'Dès que vous sélectionnez du texte.' },
      terminalMeta: { title: 'Touche Option comme Meta', hint: 'Pour les raccourcis du shell. Option ne tape alors plus de caractères spéciaux.' },
    },
    colors: {
      title: 'Personnaliser le thème', hint: 'Remplace des couleurs du thème, pour chaque mode. Enregistré sur cet ordinateur, et visible tout de suite.',
      otherMode: { light: 'Vous verrez ces couleurs quand l’application est claire.', dark: 'Vous verrez ces couleurs quand l’application est sombre.' },
      reset: { light: 'Rétablir les couleurs claires', dark: 'Rétablir les couleurs sombres' },
      resetOne: (name) => `Revenir au thème : ${name}`,
      names: {
        background: 'Fond', desk: 'Derrière la page', raised: 'Fenêtres et menus', fill: 'Boutons et onglets', selected: 'Ligne sélectionnée', border: 'Bordures', foreground: 'Texte', 'muted-foreground': 'Texte secondaire',
        primary: 'Bouton principal', link: 'Liens', success: 'Réussite', warning: 'Avertissement', destructive: 'Erreur',
        'kind-layout': 'Éléments de mise en page', 'kind-text': 'Éléments de texte', 'kind-data': 'Éléments de données', 'kind-media': 'Images et graphiques',
      },
      birtie: {
        title: 'Couleurs de Birtie', hint: 'La grenouille du chat, des visites guidées et du démarrage. L’icône de l’application ne change pas.', reset: 'Rétablir Birtie', resetOne: (name) => `Couleur habituelle : ${name}`,
        names: { skin: 'Peau', eyes: 'Blanc des yeux', ink: 'Pupilles et bouche', tongue: 'Langue' },
        advanced: 'Choisir chaque couleur', presets: { blue: 'Bleue', green: 'Verte', purple: 'Violette', pink: 'Rose', orange: 'Orange', red: 'Rouge', grey: 'Grise' },
      },
    },
  },
};
