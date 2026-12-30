// Words of the render errors, the missing fonts and the logins left in an Axelor report.
const fr = {
  showScript: 'Ouvrir le script {name}, ligne {line}',
  maybe: 'Peut-être ici :',
  askAi: 'Corriger avec l’IA',
  askAll: 'Tout corriger avec l’IA',
  request: 'Corrige cette erreur de l’aperçu, puis génère l’aperçu pour vérifier.',
  requestAll: 'Corrige ces erreurs de l’aperçu, puis génère l’aperçu pour vérifier.',
  errorTag: 'Erreur : {text}',
  missingFont: 'La police « {names} » n’est pas sur cet ordinateur : le PDF en utilise une autre.',
  missingFonts: 'Ces polices ne sont pas sur cet ordinateur : {names}. Le PDF en utilise d’autres.',
  fonts: 'Polices',
  hide: 'Masquer',
  notDeclared: 'Lu par un script, sans être un paramètre du BIRT. Axelor le donne lui-même.',
  loginsTitle: 'Ce BIRT contient les accès à une base de données ({places}). Axelor les refuse.',
  loginsHint: 'Les retirer ne change pas vos connexions enregistrées.',
  loginsClean: 'Retirer du BIRT',
  remoteImagesTitle: 'Les images distantes de cet aperçu HTML sont bloquées ({hosts}).',
  remoteImagesShow: 'Afficher les images',
  remoteImagesKeepBlocked: 'Laisser bloquées',
  remoteImagesMenu: 'Images distantes (HTML)',
};
const en: typeof fr = {
  showScript: 'Open the script {name}, line {line}',
  maybe: 'Maybe here:',
  askAi: 'Fix with the AI',
  askAll: 'Fix all with the AI',
  request: 'Fix this error of the preview, then render the preview to check.',
  requestAll: 'Fix these errors of the preview, then render the preview to check.',
  errorTag: 'Error: {text}',
  missingFont: 'The font "{names}" is not on this computer: the PDF uses another one.',
  missingFonts: 'These fonts are not on this computer: {names}. The PDF uses others.',
  fonts: 'Fonts',
  hide: 'Hide',
  notDeclared: 'Read by a script, but not a parameter of the BIRT. Axelor gives it.',
  loginsTitle: 'This BIRT contains the login of a database ({places}). Axelor refuses it.',
  loginsHint: 'Taking it out does not change your saved connections.',
  loginsClean: 'Take out of the BIRT',
  remoteImagesTitle: 'Remote images in this HTML preview are blocked ({hosts}).',
  remoteImagesShow: 'Show images',
  remoteImagesKeepBlocked: 'Keep blocked',
  remoteImagesMenu: 'Remote images (HTML)',
};

export type RenderText = typeof fr;
export const RENDER_TEXTS = { fr, en };
export const renderText = () => (document.documentElement.lang === 'en' ? en : fr);
