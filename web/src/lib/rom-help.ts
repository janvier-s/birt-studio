// Help texts of the Properties inspector: what each BIRT setting does and how to edit it.
// The French interface keeps its help in French even when the Eclipse BIRT labels stay in English.

export type HelpLang = 'en' | 'fr';
type Bi = readonly [en: string, fr: string];

const SIDES = [
  ['Top', 'top', 'en haut'],
  ['Bottom', 'bottom', 'en bas'],
  ['Left', 'left', 'à gauche'],
  ['Right', 'right', 'à droite'],
] as const;

const DIAGONALS = [
  ['diagonal', 'diagonal', 'de la diagonale'],
  ['antidiagonal', 'antidiagonal', 'de l’antidiagonale'],
] as const;

function familyHelp(): Record<string, Bi> {
  const out: Record<string, Bi> = {};
  for (const [cap, en, fr] of SIDES) {
    out[`border${cap}Style`] = [
      `Style of the ${en} border. Choose a solid, dashed or dotted line.`,
      `Style de la bordure ${fr}. Choisissez un trait continu, des tirets ou des pointillés.`,
    ];
    out[`border${cap}Width`] = [
      `Thickness of the ${en} border. Pick a width or enter your own, such as 1pt.`,
      `Épaisseur de la bordure ${fr}. Choisissez une épaisseur ou saisissez une valeur comme 1pt.`,
    ];
    out[`border${cap}Color`] = [
      `Colour of the ${en} border. Use the swatch or enter a name or hex code like #1F2937.`,
      `Couleur de la bordure ${fr}. Utilisez le nuancier ou saisissez un nom ou un code hexadécimal comme #1F2937.`,
    ];
    out[`margin${cap}`] = [
      `Space outside the ${en} border. Include the unit, as in 5mm.`,
      `Espace à l’extérieur de la bordure, ${fr}. Précisez l’unité, par exemple 5mm.`,
    ];
    out[`padding${cap}`] = [
      `Space between the content and the ${en} border. Include the unit, as in 5mm.`,
      `Espace entre le contenu et la bordure, ${fr}. Précisez l’unité, par exemple 5mm.`,
    ];
  }
  for (const [prefix, en, fr] of DIAGONALS) {
    out[`${prefix}Number`] = [
      `Number of ${en} lines in the crosstab. Type a whole number.`,
      `Nombre de lignes ${fr} dans le tableau croisé. Saisissez un nombre entier.`,
    ];
    out[`${prefix}Thickness`] = [
      `Thickness of the ${en} line. Type a length with its unit, for example 1pt or 2px.`,
      `Épaisseur de la ligne ${fr}. Saisissez une longueur avec son unité, par exemple 1pt ou 2px.`,
    ];
    out[`${prefix}Style`] = [
      `Style of the ${en} line: solid, dashed, dotted and so on.`,
      `Style de la ligne ${fr} : continu, tirets, pointillés et ainsi de suite.`,
    ];
    out[`${prefix}Color`] = [
      `Colour of the ${en} line. Type a hex value such as #1F2937 or pick one with the swatch.`,
      `Couleur de la ligne ${fr}. Saisissez une valeur hexadécimale comme #1F2937 ou choisissez-la avec le nuancier.`,
    ];
  }
  return out;
}

const PROP_HELP: Record<string, Bi> = {
  // Font and text
  fontFamily: [
    'Type a font name or choose `serif`, `sans-serif` or `monospace`. **Separate names with commas** so the PDF uses the first available font.',
    'Saisissez un nom de police ou choisissez `serif`, `sans-serif` ou `monospace`. **Séparez les noms par des virgules**. Le PDF utilise la première police disponible.',
  ],
  fontSize: [
    'Choose a preset or **type a size with its unit**, such as `12pt`. Clear the field to use the inherited size.',
    'Choisissez une taille ou **saisissez-la avec son unité**, par exemple `12pt`. Effacez la valeur pour retrouver la taille héritée.',
  ],
  fontStyle: [
    'Slant of the letters: normal, italic or oblique.',
    'Inclinaison des lettres : normal, italique ou oblique.',
  ],
  fontWeight: [
    'Choose a weight from `100` to `900`. Higher values make the letters thicker.',
    'Choisissez une graisse de `100` à `900`. Plus la valeur est élevée, plus les traits sont épais.',
  ],
  fontVariant: [
    'Small caps display lowercase letters as smaller capitals.',
    'Les petites capitales donnent aux minuscules la forme de majuscules de taille réduite.',
  ],
  color: [
    'Pick a text colour from the swatch or list. You can also **type a hex code** like `#1F2937`.',
    'Choisissez la couleur du texte dans le nuancier ou la liste. Vous pouvez aussi **saisir une valeur hexadécimale** comme `#1F2937`.',
  ],
  textUnderline: [
    'Underline the text or choose none to remove an inherited underline.',
    'Soulignez le texte ou choisissez de supprimer le soulignement hérité du style.',
  ],
  textOverline: [
    'Draw a line above the text or remove an inherited line.',
    'Ajoutez un trait au-dessus du texte ou retirez celui du style.',
  ],
  textLineThrough: [
    'Strike through the text or remove a strikethrough inherited from the style.',
    'Barrez le texte ou retirez la barre héritée du style.',
  ],
  textDecoration: [
    'Decoration added to the text. Choose from the list, or leave it empty to inherit.',
    'Décoration ajoutée au texte. Choisissez dans la liste, ou laissez le champ vide pour conserver la valeur héritée.',
  ],
  textAlign: [
    'Choose an alignment from the list. Justify spreads words across the line to align both edges.',
    'Choisissez un alignement. La justification ajuste l’espace entre les mots pour aligner le texte sur les deux marges.',
  ],
  textIndent: [
    'Indent the first line of each paragraph by a length such as `12pt`.',
    'Indiquez le retrait de la première ligne de chaque paragraphe, par exemple `12pt`.',
  ],
  textTransform: [
    'Changes the case of the text: capitalize, uppercase, lowercase or none.',
    'Change la casse du texte : initiales en majuscules, majuscules, minuscules ou aucun.',
  ],
  letterSpacing: [
    'Enter the extra space between letters, for example `1px`.',
    'Indiquez l’espace à ajouter entre les lettres, par exemple `1px`.',
  ],
  wordSpacing: [
    'Enter the extra space between words, for example `1px`.',
    'Indiquez l’espace à ajouter entre les mots, par exemple `1px`.',
  ],
  lineHeight: [
    'Set the distance between lines. Enter a multiplier, a length or `normal`.',
    'Réglez l’interligne avec un coefficient, une longueur ou la valeur `normal`.',
  ],
  whiteSpace: [
    'How spaces and line breaks are handled: normal, nowrap or pre.',
    'Traitement des espaces et des retours à la ligne : normal, sans retour à la ligne ou espaces gardés.',
  ],
  bidiTextDirection: [
    'Direction of the text: left to right or right to left.',
    'Sens du texte : de gauche à droite ou de droite à gauche.',
  ],
  verticalAlign: [
    'Vertical position of the content inside its box: top, middle or bottom.',
    'Placement vertical du contenu dans son cadre : haut, milieu ou bas.',
  ],
  text: [
    'Enter the text to display. Use `fx` to combine it with a column value or a formula.',
    'Saisissez le texte à afficher. Avec `fx`, vous pouvez y insérer la valeur d’une colonne ou le résultat d’une formule.',
  ],
  textID: [
    'Translation key for the text. Type the key of a text from the report resources, or leave it empty to use the text as written.',
    'Clé de traduction du texte. Saisissez la clé d’un texte des ressources du rapport, ou laissez vide pour utiliser le texte tel quel.',
  ],
  content: [
    'Enter plain text or HTML. Use `fx` below to insert a calculated value.',
    'Saisissez du texte brut ou du HTML. Utilisez `fx` ci-dessous pour insérer une valeur calculée.',
  ],
  contentID: [
    'Translation key for the content. Type the resource key, or leave it empty to use the content as written.',
    'Clé de traduction du contenu. Saisissez la clé de ressource, ou laissez vide pour utiliser le contenu tel quel.',
  ],
  contentType: [
    'Kind of content in the Text element: HTML, plain text or an expression.',
    'Sorte de contenu de l’élément Text : HTML, texte brut ou formule.',
  ],

  // Background
  backgroundAttachment: [
    'Whether the background image scrolls with the page or stays fixed.',
    'Indique si l’image de fond défile avec la page ou reste fixe.',
  ],
  backgroundColor: [
    'Pick a background colour from the swatch or list. You can also **type a hex code** like `#1F2937`.',
    'Choisissez la couleur de fond dans le nuancier ou la liste. Vous pouvez aussi **saisir une valeur hexadécimale** comme `#1F2937`.',
  ],
  backgroundImage: [
    'Enter the URL or file path of the background image. Clear the field to remove it.',
    'Indiquez l’adresse ou le chemin de l’image de fond. Effacez la valeur pour retirer l’image.',
  ],
  backgroundImageType: [
    'Where the background image comes from: URL, file or embedded image.',
    'Origine de l’image de fond : adresse web, fichier ou image du rapport.',
  ],
  backgroundPositionX: [
    'Set the horizontal position of the background image. Enter a distance or use `left`, `center` or `right`.',
    'Position horizontale de l’image de fond. Indiquez une distance ou saisissez `left`, `center` ou `right`.',
  ],
  backgroundPositionY: [
    'Set the vertical position of the background image. Enter a distance or use `top`, `center` or `bottom`.',
    'Position verticale de l’image de fond. Indiquez une distance ou saisissez `top`, `center` ou `bottom`.',
  ],
  backgroundRepeat: [
    'How the background image repeats: no repeat, repeat, repeat-x or repeat-y.',
    'Répétition de l’image de fond : non répété, répété, en largeur ou en hauteur.',
  ],
  backgroundSizeWidth: [
    'Width of the background image. Type a length with its unit, or leave it empty to use the image size.',
    'Largeur de l’image de fond. Saisissez une longueur avec son unité, ou laissez vide pour garder la taille de l’image.',
  ],
  backgroundSizeHeight: [
    'Height of the background image. Type a length with its unit, or leave it empty to use the image size.',
    'Hauteur de l’image de fond. Saisissez une longueur avec son unité, ou laissez vide pour garder la taille de l’image.',
  ],

  // Page margins
  topMargin: [
    'Top margin of the page. Include the unit, as in 1cm.',
    'Marge haute de la page. Précisez l’unité, par exemple 1cm.',
  ],
  bottomMargin: [
    'Bottom margin of the page. Include the unit, as in 1cm.',
    'Marge basse de la page. Précisez l’unité, par exemple 1cm.',
  ],
  leftMargin: [
    'Left margin of the page. Include the unit, as in 1cm.',
    'Marge gauche de la page. Précisez l’unité, par exemple 1cm.',
  ],
  rightMargin: [
    'Right margin of the page. Include the unit, as in 1cm.',
    'Marge droite de la page. Précisez l’unité, par exemple 1cm.',
  ],

  // Parameters
  defaultValue: [
    'If the parameter is blank, the report uses this value. Put text in quotes or use `fx` to calculate a value.',
    'Si le paramètre est vide, le rapport utilise cette valeur. Mettez le texte entre guillemets ou utilisez `fx` pour calculer la valeur.',
  ],
  promptText: [
    'Label shown to the user when the report asks for this parameter. Type plain text.',
    'Texte affiché à l’utilisateur quand le rapport demande ce paramètre. Saisissez un texte simple.',
  ],
  dataType: [
    'Kind of value accepted: string, number, date, boolean and so on.',
    'Sorte de valeur acceptée : texte, nombre, date, oui ou non et ainsi de suite.',
  ],
  isRequired: [
    'Check to refuse an empty value. Unchecked lets the user skip the parameter.',
    'Cochez pour refuser une valeur vide. Décoché laisse l’utilisateur ignorer le paramètre.',
  ],
  hidden: [
    'Check to hide this setting from the dialog. The value stays in the report.',
    'Cochez pour masquer ce réglage dans la boîte de dialogue. La valeur reste dans le rapport.',
  ],
  controlType: [
    'Kind of input shown for the parameter: text box, list, radio buttons and so on.',
    'Sorte de champ affiché pour le paramètre : champ de texte, liste, boutons radio et ainsi de suite.',
  ],
  valueType: [
    'Whether the list shows the value or the label of each choice.',
    'Indique si la liste affiche la valeur ou le texte de chaque choix.',
  ],

  // Size, position, identity
  height: [
    'Enter the height **with a unit**, such as `3cm`. Leave blank to let the style or content determine the height.',
    'Indiquez la hauteur **avec son unité**, par exemple `3cm`. Si le champ est vide, la hauteur dépend du style ou du contenu.',
  ],
  width: [
    'Enter the width **with a unit**, such as `3cm`. Leave blank to let the style or content determine the width.',
    'Indiquez la largeur **avec son unité**, par exemple `3cm`. Si le champ est vide, la largeur dépend du style ou du contenu.',
  ],
  x: [
    'Horizontal position of the element in its container. Type a length with its unit, for example 1in or 2cm.',
    'Position horizontale de l’élément dans son conteneur. Saisissez une longueur avec son unité, par exemple 1in ou 2cm.',
  ],
  y: [
    'Vertical position of the element in its container. Include the unit, as in 1cm.',
    'Position verticale de l’élément dans son conteneur. Précisez l’unité, par exemple 1cm.',
  ],
  zIndex: [
    'When elements overlap, **the higher number appears in front**. Use whole numbers.',
    'Si deux éléments se chevauchent, **celui dont le numéro est le plus élevé passe devant**. Utilisez des nombres entiers.',
  ],
  name: [
    'Scripts and styles refer to this element by name. Enter a unique name without spaces.',
    'Les scripts et les styles utilisent ce nom pour désigner l’élément. Choisissez un nom unique, sans espaces.',
  ],
  displayName: [
    'Readable name shown for the element in the report. Type the text to show.',
    'Nom lisible affiché pour l’élément dans le rapport. Saisissez le texte à afficher.',
  ],
  displayNameID: [
    'Translation key for the display name. Type the resource key, or leave it empty to use the text as written.',
    'Clé de traduction du nom affiché. Saisissez la clé de ressource, ou laissez vide pour utiliser le texte tel quel.',
  ],
  comments: [
    'Leave a note for other report authors. It won’t appear in the printed report.',
    'Laissez une note aux autres auteurs du rapport. Elle ne figurera pas dans la version imprimée.',
  ],
  style: [
    'Choose a shared style. Use the pencil to **edit it for every element that uses it**, or `+` to create a style.',
    'Choisissez un style partagé. Le crayon le modifie **pour tous les éléments qui l’utilisent**. Le bouton `+` crée un style.',
  ],
  extends: [
    'Library element this element extends. Type or choose the qualified name of the parent element, or leave it empty.',
    'Élément de bibliothèque dont celui-ci hérite. Saisissez ou choisissez le nom qualifié de l’élément parent, ou laissez vide.',
  ],
  bookmark: [
    'Name used as a link target inside the PDF or HTML output. Type a unique name, or a formula with `fx`.',
    'Nom utilisé comme cible de lien dans le PDF ou le HTML. Saisissez un nom unique, ou une formule avec `fx`.',
  ],
  bookmarkDisplayName: [
    'This label appears in the table of contents or PDF outline. Leave it blank to use the bookmark name.',
    'Ce libellé apparaît dans la table des matières ou le plan du PDF. Par défaut, il reprend le nom du signet.',
  ],
  'toc.expressionValue': [
    'Formula that gives the text of this element in the table of contents. Type a formula, or click `fx` to build it.',
    'Formule qui donne le texte de cet élément dans la table des matières. Saisissez une formule, ou cliquez sur `fx` pour la construire.',
  ],

  // Formats
  dateTimeFormat: [
    'Format used to show dates and times. Choose a ready-made format from the list, or Custom to type a pattern such as dd/MM/yyyy HH:mm.',
    'Format d’affichage des dates et heures. Choisissez un format prêt dans la liste, ou Personnalisé pour taper un modèle comme dd/MM/yyyy HH:mm.',
  ],
  dateFormat: [
    'Format used to show dates. Choose a ready-made format from the list, or Custom to type a pattern such as dd/MM/yyyy.',
    'Format d’affichage des dates. Choisissez un format prêt dans la liste, ou Personnalisé pour taper un modèle comme dd/MM/yyyy.',
  ],
  timeFormat: [
    'Format used to show times. Choose a ready-made format from the list, or Custom to type a pattern such as HH:mm:ss.',
    'Format d’affichage des heures. Choisissez un format prêt dans la liste, ou Personnalisé pour taper un modèle comme HH:mm:ss.',
  ],
  numberFormat: [
    'Format used to show numbers. Choose a ready-made format from the list, or Custom to type a pattern such as #,##0.00.',
    'Format d’affichage des nombres. Choisissez un format prêt dans la liste, ou Personnalisé pour taper un modèle comme #,##0.00.',
  ],
  numberAlign: [
    'How formatted numbers line up in their box: left, center, right or justify.',
    'Alignement des nombres affichés dans leur cadre : gauche, centré, droite ou justifié.',
  ],
  stringFormat: [
    'Format used to show text, for example uppercase or lowercase.',
    'Format d’affichage du texte, par exemple majuscules ou minuscules.',
  ],

  // Visibility and page flow
  visibility: [
    'To hide this element in a specific output, **click Add**, then choose the output format and enter a condition.',
    'Pour masquer cet élément dans un format précis, **cliquez sur Ajouter**, puis choisissez le format et indiquez la condition.',
  ],
  display: [
    'Place the element on its own line or within the text. Choose `none` to remove **both the element and its space**.',
    'Placez l’élément sur une ligne à part ou dans le texte. La valeur `none` supprime **l’élément et la place qu’il occupe**.',
  ],
  showIfBlank: [
    'Check to **reserve space** even when the value is blank. Uncheck to hide the empty element.',
    'Cochez cette case pour **réserver la place** de l’élément même si sa valeur est vide. Sinon, l’élément vide disparaît.',
  ],
  suppressDuplicates: [
    'Check to print the value only once when consecutive rows have the same value. Unchecked prints every row.',
    'Cochez pour n’imprimer la valeur qu’une fois quand des lignes successives ont la même valeur. Décoché imprime chaque ligne.',
  ],
  isVisible: [
    'Check to show the element in the output. Unchecked hides it.',
    'Cochez pour afficher l’élément dans le résultat. Décoché le masque.',
  ],
  masterPage: [
    'Master page used for the page header and footer around this element. Choose a page from the list.',
    'Page maître utilisée pour l’en-tête et le pied autour de cet élément. Choisissez une page dans la liste.',
  ],
  pageBreakBefore: [
    'Where to start a new page before this element: auto, always, avoid and other choices from the list.',
    'Moment d’un saut de page avant cet élément : automatique, toujours, éviter et autres choix de la liste.',
  ],
  pageBreakAfter: [
    'Where to start a new page after this element: auto, always, avoid and other choices from the list.',
    'Moment d’un saut de page après cet élément : automatique, toujours, éviter et autres choix de la liste.',
  ],
  pageBreakInside: [
    'Whether the element may be split across pages: auto, avoid or another choice from the list.',
    'Indique si l’élément peut être coupé entre deux pages : automatique, éviter ou autre choix de la liste.',
  ],
  pageBreakInterval: [
    'Number of rows or groups printed before a page break. Type a whole number, or leave it empty for no automatic break.',
    'Nombre de lignes ou de groupes imprimés avant un saut de page. Saisissez un nombre entier, ou laissez vide pour aucun saut automatique.',
  ],
  repeatHeader: [
    'Check to repeat this group or table header at the top of each new page.',
    'Cochez pour répéter cet en-tête de groupe ou de tableau en haut de chaque nouvelle page.',
  ],
  widows: [
    'Minimum number of lines kept together at the top of a page. Type a whole number.',
    'Nombre minimum de lignes gardées ensemble en haut d’une page. Saisissez un nombre entier.',
  ],
  orphans: [
    'Minimum number of lines kept together at the bottom of a page. Type a whole number.',
    'Nombre minimum de lignes gardées ensemble en bas d’une page. Saisissez un nombre entier.',
  ],

  // Rules
  mapRules: [
    'Click **Add** to display a label instead of a stored value, for example “Paid” for `1`.',
    'Cliquez sur **Ajouter** pour afficher un libellé à la place d’une valeur, par exemple « Payé » pour `1`.',
  ],
  highlightRules: [
    'Click **Add** to change the formatting when a condition is true, for example to show negative amounts in red.',
    'Cliquez sur **Ajouter** pour appliquer une mise en forme sous condition, par exemple pour afficher les montants négatifs en rouge.',
  ],

  // Data and binding
  dataSet: [
    'Data set that supplies the rows for this element.',
    'Jeu de données qui fournit les lignes de cet élément.',
  ],
  dataSource: [
    'Data source this data set reads from.',
    'Source de données lue par ce jeu de données.',
  ],
  boundDataColumns: [
    'Click **Add** to make a column available to this element. Give it a name to use in formulas.',
    'Cliquez sur **Ajouter** pour associer une colonne à cet élément. Donnez-lui un nom pour l’utiliser dans les formules.',
  ],
  paramBindings: [
    'List of values passed to data set parameters or to a target report.',
    'Liste de valeurs transmises aux paramètres d’un jeu de données ou à un rapport cible.',
  ],
  propertyBindings: [
    'List of settings calculated at run time from expressions.',
    'Liste de réglages calculés à l’exécution par des formules.',
  ],
  resultSetColumn: [
    'Column of the data set shown by this element. Choose a column from the list.',
    'Colonne du jeu de données affichée par cet élément. Choisissez une colonne dans la liste.',
  ],
  sort: [
    'List of sort keys for the rows of this element.',
    'Liste de clés de tri des lignes de cet élément.',
  ],
  filter: [
    'List of conditions that keep only matching rows.',
    'Liste de conditions qui ne gardent que les lignes correspondantes.',
  ],
  queryText: [
    'Enter the SQL query for this data set. Use `?` for **each parameter**, then bind the values in query order.',
    'Saisissez la requête SQL du jeu de données. Remplacez **chaque paramètre** par `?`, puis associez les valeurs dans l’ordre de la requête.',
  ],
  colSpan: [
    'Number of table columns this cell spans. Type a whole number, 1 for a single column.',
    'Nombre de colonnes du tableau couvertes par cette cellule. Saisissez un nombre entier, 1 pour une seule colonne.',
  ],
  rowSpan: [
    'Number of table rows this cell spans. Type a whole number, 1 for a single row.',
    'Nombre de lignes du tableau couvertes par cette cellule. Saisissez un nombre entier, 1 pour une seule ligne.',
  ],
  type: [
    'Kind of this element or value. Choose from the list, for example the chart type or auto text type.',
    'Sorte de cet élément ou de cette valeur. Choisissez dans la liste, par exemple le type de graphique ou de texte automatique.',
  ],
  orientation: [
    'Page orientation: portrait or landscape.',
    'Orientation de la page : portrait ou paysage.',
  ],
  valueExpr: [
    'Enter a formula to calculate the value. Use `fx` to insert columns, parameters or functions.',
    'Saisissez la formule qui calcule la valeur. Utilisez `fx` pour insérer des colonnes, des paramètres ou des fonctions.',
  ],
  typeExpr: [
    'Formula that gives the value type at run time. Type a formula, or click `fx` to build it.',
    'Formule qui donne le type de la valeur à l’exécution. Saisissez une formule, ou cliquez sur `fx` pour la construire.',
  ],
  uri: [
    'Address of the image or link. Type a URL, a relative path or a formula with `fx`.',
    'Adresse de l’image ou du lien. Saisissez une URL, un chemin relatif ou une formule avec `fx`.',
  ],
  imageName: [
    'Name of the image stored in the report. Choose an embedded image from the list.',
    'Nom de l’image stockée dans le rapport. Choisissez une image du rapport dans la liste.',
  ],
  source: [
    'Where the image comes from: embedded image, file or URL.',
    'Origine de l’image : image du rapport, fichier ou adresse web.',
  ],
  altText: [
    'Text read by screen readers and shown when the image cannot load. Type a short description.',
    'Texte lu par les lecteurs d’écran et affiché si l’image ne charge pas. Saisissez une courte description.',
  ],
  altTextID: [
    'Translation key for the alternative text.',
    'Clé de traduction du texte de remplacement.',
  ],
  helpText: [
    'Help shown to the user about this element or parameter.',
    'Aide affichée à l’utilisateur sur cet élément ou ce paramètre.',
  ],
  helpTextID: [
    'Translation key for the help text.',
    'Clé de traduction du texte d’aide.',
  ],
  action: [
    'Click **Add** to link this element to a web page, a bookmark or another report.',
    'Cliquez sur **Ajouter** pour créer un lien vers une page web, un signet ou un autre rapport.',
  ],
  size: [
    'Size of the element, for example the chart or PDF tag. Type the value or choose from the list.',
    'Dimensions de l’élément, par exemple le graphique ou la balise PDF. Saisissez la valeur ou choisissez dans la liste.',
  ],
  scale: [
    'Scale factor applied to the element, for example 100%. Type a percentage or a number.',
    'Facteur d’échelle appliqué à l’élément, par exemple 100%. Saisissez un pourcentage ou un nombre.',
  ],
  fitToContainer: [
    'Check to stretch the element to fill its container.',
    'Cochez pour étirer l’élément afin de remplir son conteneur.',
  ],
  proportionalScale: [
    'Check to keep the width and height ratio when the element is scaled.',
    'Cochez pour garder le rapport entre largeur et hauteur quand l’élément est mis à l’échelle.',
  ],
  caption: [
    'Caption shown with the element, for example the table or chart title.',
    'Titre affiché avec l’élément, par exemple le titre du tableau ou du graphique.',
  ],
  captionID: [
    'Translation key for the caption.',
    'Clé de traduction du titre.',
  ],
  summary: [
    'Short description of the element or chart for accessibility and the PDF.',
    'Courte description de l’élément ou du graphique pour l’accessibilité et le PDF.',
  ],
  tagType: [
    'PDF accessibility tag for this element, such as Paragraph, Heading or Artifact.',
    'Balise d’accessibilité PDF de cet élément, par exemple Paragraphe, Titre ou Artefact.',
  ],
  canShrink: [
    'Check to let the element take less height when its content is smaller.',
    'Cochez pour laisser l’élément prendre moins de hauteur quand son contenu est plus petit.',
  ],
  overflow: [
    'What happens when content is too large: clip, auto or another choice from the list.',
    'Ce qui arrive quand le contenu est trop grand : coupé, automatique ou autre choix de la liste.',
  ],
  repeatable: [
    'Check to allow the element to repeat on several rows or pages.',
    'Cochez pour permettre à l’élément de se répéter sur plusieurs lignes ou pages.',
  ],
  repeat: [
    'Number of times the element is repeated. Type a whole number.',
    'Nombre de fois où l’élément est répété. Saisissez un nombre entier.',
  ],
  column: [
    'Column in which this cell or element is placed. Type a whole number starting at 1.',
    'Colonne dans laquelle cette cellule ou cet élément est placé. Saisissez un nombre entier à partir de 1.',
  ],
  headers: [
    'IDs of header cells that describe this cell, separated by spaces, for accessibility.',
    'Identifiants des cellules d’en-tête qui décrivent cette cellule, séparés par des espaces, pour l’accessibilité.',
  ],
  scope: [
    'Which cells a table header applies to: row, column, row group or column group.',
    'Cellules auxquelles s’applique un en-tête de tableau : ligne, colonne, groupe de lignes ou groupe de colonnes.',
  ],
  drop: [
    'Check to let a cell extend over the row below when its content needs more height.',
    'Cochez pour laisser une cellule s’étendre sur la ligne du dessous quand son contenu a besoin de plus de hauteur.',
  ],
  language: [
    'Language of the text or report, for example en or fr. Type the code.',
    'Langue du texte ou du rapport, par exemple fr ou en. Saisissez le code.',
  ],
  locale: [
    'Regional format used for numbers and dates, for example fr_FR or en_US. Type or choose a locale.',
    'Format régional utilisé pour les nombres et les dates, par exemple fr_FR ou en_US. Saisissez ou choisissez un paramètre régional.',
  ],
  order: [
    'Order in which items are shown or sorted. Type a whole number.',
    'Ordre dans lequel les éléments sont affichés ou triés. Saisissez un nombre entier.',
  ],
  userProperties: [
    'List of custom name and value pairs stored with the report.',
    'Liste de couples nom et valeur personnalisés stockés avec le rapport.',
  ],
  eventHandlerClass: [
    'Java class that handles events for this element. Type the full class name.',
    'Classe Java qui gère les événements de cet élément. Saisissez le nom complet de la classe.',
  ],
  allowExport: [
    'Check to allow this element or report to be exported to other formats.',
    'Cochez pour autoriser l’export de cet élément ou de ce rapport vers d’autres formats.',
  ],

  // Report metadata and resources
  author: [
    'Author of the report shown in its properties.',
    'Auteur du rapport affiché dans ses propriétés.',
  ],
  title: [
    'Title of the report or element. Type the text shown in viewers and exports.',
    'Titre du rapport ou de l’élément. Saisissez le texte affiché dans les visionneuses et les exports.',
  ],
  titleID: [
    'Translation key for the title.',
    'Clé de traduction du titre.',
  ],
  description: [
    'Description of the report shown in its properties. Type a short text.',
    'Description du rapport affichée dans ses propriétés. Saisissez un court texte.',
  ],
  descriptionID: [
    'Translation key for the description.',
    'Clé de traduction de la description.',
  ],
  subject: [
    'Subject of the report shown in PDF properties.',
    'Sujet du rapport affiché dans les propriétés du PDF.',
  ],
  units: [
    'Unit used by sizes in the report, for example in, cm, mm or pt.',
    'Unité utilisée pour les tailles du rapport, par exemple in, cm, mm ou pt.',
  ],
  createdBy: [
    'Tool that created the report, such as BIRT Studio.',
    'Outil qui a créé le rapport, par exemple BIRT Studio.',
  ],
  libraries: [
    'Libraries included by this report. Click Add to include a library.',
    'Bibliothèques incluses par ce rapport. Cliquez sur Ajouter pour en inclure une.',
  ],
  includeResource: [
    'File with translated texts included by this report. Type its path, relative to the report.',
    'Fichier de textes traduits inclus par ce rapport. Saisissez son chemin, relatif au rapport.',
  ],
  includeScripts: [
    'JavaScript files included by this report. Type one file per entry, relative to the report.',
    'Fichiers JavaScript inclus par ce rapport. Saisissez un fichier par entrée, relatif au rapport.',
  ],
  cssStyleSheets: [
    'CSS style sheets linked to the report. Click Add to add a sheet.',
    'Feuilles de style CSS liées au rapport. Cliquez sur Ajouter pour en ajouter une.',
  ],
  theme: [
    'Theme applied to the report, for example the BIRT default theme.',
    'Thème appliqué au rapport, par exemple le thème par défaut de BIRT.',
  ],
  images: [
    'Images stored inside the report. Use the picture button to add one.',
    'Images stockées dans le rapport. Utilisez le bouton d’image pour en ajouter une, le crayon pour la modifier et la corbeille pour la supprimer.',
  ],
  colorPalette: [
    'Named colours defined for this report. Click Add to create a colour.',
    'Couleurs nommées définies pour ce rapport. Cliquez sur Ajouter pour créer une couleur.',
  ],
  imageDPI: [
    'Resolution used to size images in the PDF, in dots per inch. Type a whole number such as 96 or 300.',
    'Résolution utilisée pour dimensionner les images dans le PDF, en points par pouce. Saisissez un nombre entier comme 96 ou 300.',
  ],
  pdfVersion: [
    'PDF version produced by the emitter, for example 1.7.',
    'Version PDF produite par l’export, par exemple 1.7.',
  ],
  pdfConformance: [
    'PDF standard to follow, such as PDF/A or PDF/UA.',
    'Norme PDF à respecter, par exemple PDF/A ou PDF/UA.',
  ],
  columns: [
    'Number of columns on the page or in the element. Type a whole number.',
    'Nombre de colonnes sur la page ou dans l’élément. Saisissez un nombre entier.',
  ],
  columnSpacing: [
    'Space between columns. Type a length with its unit, for example 0.2in or 5mm.',
    'Espace entre les colonnes. Saisissez une longueur avec son unité, par exemple 0,2in ou 5mm.',
  ],
  headerHeight: [
    'Height of the page header. Include the unit, as in 1cm.',
    'Hauteur de l’en-tête de page. Précisez l’unité, par exemple 1cm.',
  ],
  footerHeight: [
    'Height of the page footer. Include the unit, as in 1cm.',
    'Hauteur du pied de page. Précisez l’unité, par exemple 1cm.',
  ],
  showHeaderOnFirst: [
    'Check to print the page header on the first page.',
    'Cochez pour imprimer l’en-tête de page sur la première page.',
  ],
  showFooterOnLast: [
    'Check to print the page footer on the last page.',
    'Cochez pour imprimer le pied de page sur la dernière page.',
  ],
  floatingFooter: [
    'Check to place the footer right after the content instead of at the bottom of the page.',
    'Cochez pour placer le pied juste après le contenu au lieu du bas de la page.',
  ],
  newHandlerOnEachEvent: [
    'Check to create a new event handler for each event instead of reusing one.',
    'Cochez pour créer un nouveau gestionnaire à chaque événement au lieu d’en réutiliser un.',
  ],
  viewAction: [
    'Action run when the element is viewed. Type the action or choose from the list.',
    'Action exécutée à l’affichage de l’élément. Saisissez l’action ou choisissez dans la liste.',
  ],
  customXml: [
    'BIRT stores the XML you enter here with this element, exactly as written.',
    'BIRT enregistre ce code XML tel quel avec l’élément.',
  ],
  propertyMasks: [
    'List of properties hidden from this element in the designer.',
    'Liste de propriétés masquées pour cet élément dans l’éditeur.',
  ],
  hasExpression: [
    'Check to mark that this element contains expressions in its properties.',
    'Cochez pour indiquer que cet élément contient des formules dans ses propriétés.',
  ],
  jTidy: [
    'Check to clean the HTML with JTidy before rendering it.',
    'Cochez pour nettoyer le HTML avec JTidy avant de l’afficher.',
  ],
  cube: [
    'Data cube used by this element.',
    'Cube de données utilisé par cet élément.',
  ],
  refTemplateParameter: [
    'Template parameter definition this parameter reuses.',
    'Définition de paramètre de modèle reprise par ce paramètre.',
  ],
  dataBindingRef: [
    'Element whose columns this element reuses. Choose an element from the list.',
    'Élément dont cet élément reprend les colonnes. Choisissez un élément dans la liste.',
  ],
  cascadeACL: [
    'Check to pass the access rules down to the elements inside this one.',
    'Cochez pour transmettre les droits d’accès aux éléments contenus dans celui-ci.',
  ],
  ACLExpression: [
    'Formula that decides who may see this element. Type a formula with `fx`, for example a test on the user name.',
    'Formule qui décide qui peut voir cet élément. Saisissez une formule avec `fx`, par exemple un test sur le nom de l’utilisateur.',
  ],
  pushDown: [
    'Check to send this filter or computation to the data source.',
    'Cochez pour transmettre ce filtre ou ce calcul à la source de données.',
  ],
  xmlRepresentation: [
    'XML model of this chart or extended element. Type or edit the XML.',
    'Modèle XML de ce graphique ou de cet élément étendu. Saisissez ou modifiez le XML.',
  ],
  outputFormat: [
    'Output format of the chart, for example SVG or PNG.',
    'Format de sortie du graphique, par exemple SVG ou PNG.',
  ],
  hostChart: [
    'Chart element that hosts this chart.',
    'Élément graphique qui contient ce graphique.',
  ],
  chartType: [
    'Kind of chart, for example bar, pie or line.',
    'Sorte de graphique, par exemple barres, camembert ou courbes.',
  ],
  inheritColumns: [
    'Check to reuse the columns of the parent element.',
    'Cochez pour reprendre les colonnes de l’élément parent.',
  ],
  url: [
    'Address of the element or resource. Type a URL or a relative path.',
    'Adresse de l’élément ou de la ressource. Saisissez une URL ou un chemin relatif.',
  ],
  extensionName: [
    'Name of the BIRT extension that provides this element or data source. Type the extension name.',
    'Nom de l’extension BIRT qui fournit cet élément ou cette source de données. Saisissez le nom de l’extension.',
  ],
  extensionVersion: [
    'Version of the BIRT extension. Type the version text.',
    'Version de l’extension BIRT. Saisissez le texte de la version.',
  ],
  isSummaryTable: [
    'Check to mark this element as a summary table.',
    'Cochez pour marquer cet élément comme tableau récapitulatif.',
  ],
  sortByGroups: [
    'Check to sort the groups before sorting the rows inside them.',
    'Cochez pour trier les groupes avant de trier les lignes qu’ils contiennent.',
  ],

  // Data source and data set
  odaDriverClass: [
    'Java class of the JDBC driver, for example org.postgresql.Driver. Type the full class name.',
    'Classe Java du pilote JDBC, par exemple org.postgresql.Driver. Saisissez le nom complet de la classe.',
  ],
  odaURL: [
    'Connection address of the database, for example jdbc:postgresql://host/db. Type the JDBC URL.',
    'Adresse de connexion de la base, par exemple jdbc:postgresql://host/db. Saisissez l’URL JDBC.',
  ],
  odaUser: [
    'User name for the database connection. Type the login.',
    'Nom d’utilisateur de la connexion à la base. Saisissez l’identifiant.',
  ],
  odaPassword: [
    'Enter the database password. It is **saved in the report file**.',
    'Saisissez le mot de passe de la base de données. Il est **enregistré dans le fichier du rapport**.',
  ],
  OdaConnProfileName: [
    'Name of the saved connection profile. Type the profile name used by the BIRT server.',
    'Nom du profil de connexion enregistré. Saisissez le nom du profil utilisé par le serveur BIRT.',
  ],
  OdaConnProfileStorePath: [
    'Enter the path to the connection profiles file. Leave blank to use the server default.',
    'Indiquez le chemin du fichier des profils de connexion. Par défaut, le rapport utilise celui du serveur.',
  ],
  extensionID: [
    'Identifier of the BIRT extension, for example org.eclipse.birt.report.data.oda.jdbc. Type the ID.',
    'Identifiant de l’extension BIRT, par exemple org.eclipse.birt.report.data.oda.jdbc. Saisissez l’identifiant.',
  ],
  privateDriverProperties: [
    'Driver-specific properties passed to the database driver.',
    'Propriétés propres au pilote transmises au pilote de la base.',
  ],
  designerState: [
    'State saved by the BIRT designer for this element. Edit only if you know the format.',
    'État enregistré par l’éditeur BIRT pour cet élément. Modifiez-le seulement si vous connaissez le format.',
  ],
  externalConnectionName: [
    'Name of the connection defined outside the report, in the BIRT server. Type its name.',
    'Nom de la connexion définie hors du rapport, dans le serveur BIRT. Saisissez son nom.',
  ],
  queryTimeOut: [
    'Maximum time a query may run, in seconds. Type a whole number, or 0 for no limit.',
    'Durée maximale d’une requête, en secondes. Saisissez un nombre entier, ou 0 sans limite.',
  ],
  rowFetchSize: [
    'Number of rows fetched from the database at once. Type a whole number.',
    'Nombre de lignes lues dans la base à la fois. Saisissez un nombre entier.',
  ],
  resultSet: [
    'Define the columns returned by the query. Add a name and a data type for each column.',
    'Décrivez les colonnes renvoyées par la requête. Pour chacune, indiquez son nom et son type de données.',
  ],
  resultSetName: [
    'Name of the result set produced by this data set.',
    'Nom du résultat produit par ce jeu de données.',
  ],
  resultSetNumber: [
    'Number of the result set in this data set. Type a whole number.',
    'Numéro du résultat dans ce jeu de données. Saisissez un nombre entier.',
  ],
  designerValues: [
    'Values saved by the BIRT designer for this query. Edit only if you know the format.',
    'Valeurs enregistrées par l’éditeur BIRT pour cette requête. Modifiez-les seulement si vous connaissez le format.',
  ],
  dataSetRowLimit: [
    'Maximum number of rows returned by this data set. Type a whole number, or 0 for no limit.',
    'Nombre maximal de lignes renvoyées par ce jeu de données. Saisissez un nombre entier, ou 0 sans limite.',
  ],
  computedColumns: [
    'List of columns calculated by formula on the data set rows.',
    'Liste de colonnes calculées par formule sur les lignes du jeu de données.',
  ],
  resultSetHints: [
    'Hints about the columns of the result set.',
    'Indications sur les colonnes du résultat.',
  ],
  columnHints: [
    'Hints about the columns, such as display names and formats.',
    'Indications sur les colonnes, comme les noms affichés et les formats.',
  ],
  cachedMetaData: [
    'Columns and parameters remembered from the last run of the data set. Edit only if you know the format.',
    'Colonnes et paramètres retenus du dernier passage du jeu de données. Modifiez-les seulement si vous connaissez le format.',
  ],
  rowFetchLimit: [
    'Maximum number of rows read from the database at once. Type a whole number.',
    'Nombre maximal de lignes lues dans la base à la fois. Saisissez un nombre entier.',
  ],
  needsCache: [
    'Check to keep the rows of this data set in memory for reuse.',
    'Cochez pour garder les lignes de ce jeu de données en mémoire pour les réutiliser.',
  ],
  parameters: [
    'List of input and output parameters of this data set.',
    'Liste des paramètres d’entrée et de sortie de ce jeu de données.',
  ],
  sortHints: [
    'Hints that tell the database how to sort the rows.',
    'Indications qui disent à la base comment trier les lignes.',
  ],
  rowACLExpression: [
    'Formula that decides which rows each user may see. Type the formula or click `fx`.',
    'Formule qui décide quelles lignes chaque utilisateur peut voir. Saisissez la formule ou cliquez sur `fx`.',
  ],
  nullsOrdering: [
    'Where empty values sort: first, last or excluded.',
    'Place des valeurs vides dans le tri : en premier, en dernier ou exclues.',
  ],
  odaAutoCommit: [
    'Check to commit each SQL statement automatically. Clear to manage the transaction in your scripts.',
    'Cochez cette case pour valider chaque instruction SQL automatiquement. Décochez-la pour gérer la transaction dans vos scripts.',
  ],
  odaIsolationMode: [
    'Transaction isolation level of the connection.',
    'Niveau d’isolation des transactions de la connexion.',
  ],
  odaJndiName: [
    'JNDI name of the data source on the BIRT server. Type the JNDI name.',
    'Nom JNDI de la source de données sur le serveur BIRT. Saisissez le nom JNDI.',
  ],
  paramType: [
    'Direction of the data set parameter: input, output or both.',
    'Sens du paramètre du jeu de données : entrée, sortie ou les deux.',
  ],
  concealValue: [
    'Check to hide what the user types for this parameter, like a password.',
    'Cochez pour masquer ce que l’utilisateur tape pour ce paramètre, comme un mot de passe.',
  ],
  format: [
    'Format of the value or rule. Type the value or choose from the list.',
    'Format de la valeur ou de la règle. Saisissez la valeur ou choisissez dans la liste.',
  ],
  alignment: [
    'Alignment of the parameter control: left, center or right.',
    'Alignement du champ du paramètre : gauche, centré ou droite.',
  ],
  mustMatch: [
    'Check to require a value present in the selection list.',
    'Cochez pour exiger une valeur présente dans la liste de choix.',
  ],
  fixedOrder: [
    'Check to keep the choices in the order given instead of sorting them.',
    'Cochez pour garder les choix dans l’ordre donné au lieu de les trier.',
  ],
  autoSuggestThreshold: [
    'Number of letters typed before suggestions appear. Type a whole number.',
    'Nombre de lettres tapées avant que les suggestions apparaissent. Saisissez un nombre entier.',
  ],
  dataSetName: [
    'Data set whose rows fill the selection list.',
    'Jeu de données dont les lignes remplissent la liste de choix.',
  ],
  labelExpr: [
    'Formula that gives the label shown for each choice in the list. Type the formula or click `fx`.',
    'Formule qui donne le texte affiché pour chaque choix de la liste. Saisissez la formule ou cliquez sur `fx`.',
  ],
  listLimit: [
    'Maximum number of choices shown in the list. Type a whole number.',
    'Nombre maximal de choix affichés dans la liste. Saisissez un nombre entier.',
  ],
  sortDirection: [
    'Sort direction of values or groups: ascending or descending.',
    'Sens du tri des valeurs ou des groupes : croissant ou décroissant.',
  ],
  sortBy: [
    'Value used to sort the selection list: label or value.',
    'Valeur utilisée pour trier la liste de choix : texte affiché ou valeur.',
  ],
  sortByColumn: [
    'Column used to sort a dynamic selection list. Type the column name or a formula.',
    'Colonne utilisée pour trier une liste de choix dynamique. Saisissez le nom de la colonne ou une formule.',
  ],
  selectionList: [
    'Click **Add** to enter a value and the label users see in the list.',
    'Cliquez sur **Ajouter** pour saisir une valeur et le libellé à afficher dans la liste.',
  ],
  distinct: [
    'Check to remove duplicate rows from the result.',
    'Cochez pour retirer les lignes en double du résultat.',
  ],
  promptTextID: [
    'Translation key for the prompt text.',
    'Clé de traduction du texte affiché.',
  ],
  pageVariable: [
    'Name the variable once. Each page can store a different value under this name.',
    'Nommez la variable. Sa valeur peut changer d’une page à l’autre.',
  ],
  keyExpr: [
    'Formula that groups rows by its value. Type a formula, or click `fx` to pick a column.',
    'Formule qui regroupe les lignes selon sa valeur. Saisissez une formule, ou cliquez sur `fx` pour choisir une colonne.',
  ],
  hideDetail: [
    'Check to hide the detail rows of the group and keep its header and footer.',
    'Cochez pour masquer les lignes de détail du groupe et garder son en-tête et son pied.',
  ],
  groupName: [
    'Name of this group shown in the report structure. Type a clear name.',
    'Nom de ce groupe affiché dans la structure du rapport. Saisissez un nom clair.',
  ],
  intervalBase: [
    'Starting value of a date or number group interval. Type the value, or leave it empty.',
    'Valeur de départ d’un intervalle de groupe de dates ou de nombres. Saisissez la valeur, ou laissez vide.',
  ],
  interval: [
    'Interval used for grouping, for example none, year, month, day or number.',
    'Intervalle utilisé pour regrouper, par exemple aucun, année, mois, jour ou nombre.',
  ],
  intervalRange: [
    'Number of intervals in each group. Type a whole number, for example 2 for two days or two months.',
    'Nombre d’intervalles dans chaque groupe. Saisissez un nombre entier, par exemple 2 pour deux jours ou deux mois.',
  ],
  sortType: [
    'How groups are sorted: none, by group key or with a custom sort.',
    'Tri des groupes : aucun, sur la clé du groupe ou tri avancé.',
  ],
  showDetailFilter: [
    'Formula that chooses which detail rows are shown. Type the formula or click `fx`.',
    'Formule qui choisit quelles lignes de détail sont affichées. Saisissez la formule ou cliquez sur `fx`.',
  ],
  measureDirection: [
    'Direction in which measures are laid out in a crosstab: horizontal or vertical.',
    'Sens de disposition des mesures dans un tableau croisé : horizontal ou vertical.',
  ],
  repeatColumnHeader: [
    'Check to repeat column headers on each page of the crosstab.',
    'Cochez pour répéter l’en-tête des colonnes sur chaque page du tableau croisé.',
  ],
  repeatRowHeader: [
    'Check to repeat row headers on each page of the crosstab.',
    'Cochez pour répéter l’en-tête des lignes sur chaque page du tableau croisé.',
  ],
  pageLayout: [
    'Order in which crosstab pages are laid out, for example down then over.',
    'Ordre de disposition des pages du tableau croisé, par exemple vers le bas puis à droite.',
  ],
  emptyCellValue: [
    'Text shown in crosstab cells that have no value.',
    'Texte affiché dans les cellules du tableau croisé sans valeur.',
  ],
  hideMeasureHeader: [
    'Check to hide the header row of measures in the crosstab.',
    'Cochez pour masquer la ligne d’en-tête des mesures dans le tableau croisé.',
  ],
  rowPageBreakInterval: [
    'Number of crosstab rows printed before a page break. Type a whole number.',
    'Nombre de lignes du tableau croisé imprimées avant un saut de page. Saisissez un nombre entier.',
  ],
  columnPageBreakInterval: [
    'Number of crosstab columns printed before a page break. Type a whole number.',
    'Nombre de colonnes du tableau croisé imprimées avant un saut de page. Saisissez un nombre entier.',
  ],
  dimensionConditions: [
    'List of conditions that filter dimensions or levels.',
    'Liste de conditions qui filtrent des dimensions ou des niveaux.',
  ],
  autoKey: [
    'Check to build the group key automatically from the grouping expression.',
    'Cochez pour construire la clé du groupe automatiquement à partir de la formule de regroupement.',
  ],
  refreshRate: [
    'How often a dynamic element refreshes, in seconds. Type a whole number.',
    'Fréquence d’actualisation d’un élément dynamique, en secondes. Saisissez un nombre entier.',
  ],
  layoutPreference: [
    'How elements are positioned: fixed layout or auto layout.',
    'Mode de positionnement des éléments : largeurs fixes ou largeurs automatiques.',
  ],
  bidiLayoutOrientation: [
    'Direction of the whole report layout: left to right or right to left.',
    'Sens de toute la mise en page du rapport : de gauche à droite ou de droite à gauche.',
  ],

  // Common names inside a structure list
  nativeName: [
    'Name of the column or object as the database driver calls it. Type the native name.',
    'Nom de la colonne ou de l’objet tel que le pilote de la base l’appelle. Saisissez le nom d’origine.',
  ],
  nativeDataType: [
    'Data type name used by the database driver. Type the native type name.',
    'Nom du type de données utilisé par le pilote de la base. Saisissez le nom du type d’origine.',
  ],
  position: [
    'Position of this entry in the list, starting at 1. Type a whole number.',
    'Position de cette entrée dans la liste, à partir de 1. Saisissez un nombre entier.',
  ],
  aggregateFunction: [
    'Aggregation applied to the expression, such as SUM or COUNT. Choose from the list or leave it empty.',
    'Agrégation appliquée à la formule, par exemple SUM ou COUNT. Choisissez dans la liste ou laissez vide.',
  ],
  arguments: [
    'Arguments passed to the aggregation, each with its own formula.',
    'Arguments transmis à l’agrégation, chacun avec sa propre formule.',
  ],
  testExpr: [
    'Formula tested for each row. Type the formula, or click `fx` to build it.',
    'Formule testée pour chaque ligne. Saisissez la formule, ou cliquez sur `fx` pour la construire.',
  ],
  value1: [
    'First value compared with the expression. Type the value or a formula.',
    'Première valeur comparée à l’expression. Saisissez la valeur ou une formule.',
  ],
  value2: [
    'Second value, used by between and not between conditions. Type the value or a formula.',
    'Deuxième valeur, utilisée par les conditions entre et pas entre. Saisissez la valeur ou une formule.',
  ],
  operator: [
    'Comparison operator of the condition.',
    'Opérateur de comparaison de la condition.',
  ],
  expr: [
    'Expression compared or tested by the condition. Type the formula, or click `fx` to build it.',
    'Expression comparée ou testée par la condition. Saisissez la formule, ou cliquez sur `fx` pour la construire.',
  ],
  key: [
    'Expression whose values sort the rows. Type a column or a formula, or click `fx`.',
    'Expression dont les valeurs trient les lignes. Saisissez une colonne ou une formule, ou cliquez sur `fx`.',
  ],
  direction: [
    'Sort direction: ascending or descending.',
    'Sens du tri : croissant ou décroissant.',
  ],
  paramName: [
    'Name of the parameter that receives the value. Type the parameter name.',
    'Nom du paramètre qui reçoit la valeur. Saisissez le nom du paramètre.',
  ],
  expression: [
    'Enter a formula or use `fx` to insert a column, parameter or function.',
    'Saisissez une formule ou utilisez `fx` pour insérer une colonne, un paramètre ou une fonction.',
  ],
  value: [
    'Value of this entry. Type the value, or click `fx` when it is a formula.',
    'Valeur de cette entrée. Saisissez la valeur, ou cliquez sur `fx` quand c’est une formule.',
  ],
  fileName: [
    'Path of the file, relative to the report or absolute. Type the path.',
    'Chemin du fichier, relatif au rapport ou absolu. Saisissez le chemin.',
  ],
  namespace: [
    'Short prefix used to reference the library elements in the report. Type the prefix.',
    'Court préfixe utilisé pour référencer les éléments de la bibliothèque dans le rapport. Saisissez le préfixe.',
  ],
  pattern: [
    'Format pattern written as text. Type the pattern.',
    'Modèle de format écrit en texte. Saisissez le modèle.',
  ],
  label: [
    'Text shown for this choice or entry.',
    'Texte affiché pour ce choix ou cette entrée.',
  ],
  labelID: [
    'Translation key for the label.',
    'Clé de traduction du texte affiché.',
  ],
  displayID: [
    'Translation key for the display text.',
    'Clé de traduction du texte affiché.',
  ],

  // Help for fields of a known structure, where the plain name would be ambiguous
  'Action.linkType': [
    'Kind of link: hyperlink, bookmark link or drill-through.',
    'Type de lien : adresse web, signet ou renvoi vers un autre rapport.',
  ],
  'Action.uri': [
    'Address opened by the link: a URL, mailto: address or relative path. Type the address or a formula with `fx`.',
    'Adresse ouverte par le lien : URL, adresse mailto: ou chemin relatif. Saisissez l’adresse ou une formule avec `fx`.',
  ],
  'Action.targetWindow': [
    'Browser window or frame opened by the link, for example _blank or _self. Type the target or choose from the list.',
    'Fenêtre ou cadre du navigateur ouvert par le lien, par exemple _blank ou _self. Saisissez la cible ou choisissez dans la liste.',
  ],
  'Action.targetBookmark': [
    'Bookmark or table of contents entry to jump to. Type its name or a formula.',
    'Signet ou entrée de la table des matières vers laquelle aller. Saisissez son nom ou une formule.',
  ],
  'Action.toolTip': [
    'Text shown when the pointer rests on the link. Type a short help.',
    'Texte affiché quand le pointeur s’arrête sur le lien. Saisissez une courte aide.',
  ],
  'HideRule.format': [
    'Choose where to hide the element. For example, hide it in the PDF but keep it in the viewer.',
    'Choisissez où masquer l’élément. Vous pouvez par exemple le masquer dans le PDF et le garder à l’écran.',
  ],
  'HideRule.valueExpr': [
    'The element is **hidden when the condition is true**. Use `fx` to build a condition like `row["TOTAL"] == 0`.',
    'L’élément est **masqué si la condition est vraie**. Utilisez `fx` pour écrire une condition comme `row["TOTAL"] == 0`.',
  ],
  'ComputedColumn.name': [
    'Name of this computed column as formulas use it. Type a unique name without spaces.',
    'Nom de cette colonne calculée tel que les formules l’utilisent. Saisissez un nom unique sans espaces.',
  ],
  'ComputedColumn.expression': [
    'This formula runs **for each row**. Use `fx` to insert a column or a function.',
    'Cette formule est évaluée **pour chaque ligne**. Utilisez `fx` pour insérer une colonne ou une fonction.',
  ],
  'ComputedColumn.dataType': [
    'Kind of value the computed column holds, for example string, integer, decimal or date.',
    'Sorte de valeur contenue par la colonne calculée, par exemple texte, entier, décimal ou date.',
  ],
  'FilterCondition.expr': [
    'Column or expression compared by the condition. Type a formula, or click `fx` to pick one.',
    'Colonne ou expression comparée par la condition. Saisissez une formule, ou cliquez sur `fx` pour en choisir une.',
  ],
  'FilterCondition.operator': [
    'Comparison operator: equals, is null, contains, between and others.',
    'Opérateur de comparaison : égal, est vide, contient, entre et autres.',
  ],
  'FilterCondition.value1': [
    'Enter the value or formula the expression is compared with. Some operators need no value.',
    'Indiquez à quoi comparer l’expression. Selon l’opérateur, vous pouvez saisir une valeur, une formule ou laisser le champ vide.',
  ],
  'FilterCondition.value2': [
    'Upper value of a between or not between condition. Type the value or a formula.',
    'Valeur haute d’une condition entre ou pas entre. Saisissez la valeur ou une formule.',
  ],
  'HighlightRule.testExpr': [
    'Formula that triggers the format when it gives true for a row. Type the formula, or click `fx`.',
    'Formule qui déclenche le format quand elle donne true pour une ligne. Saisissez la formule, ou cliquez sur `fx`.',
  ],
  'HighlightRule.style': [
    'Named style applied when the rule matches.',
    'Style nommé appliqué quand la règle correspond.',
  ],
  'MapRule.testExpr': [
    'Formula whose value is replaced by the display text. Type a formula, or click `fx`.',
    'Formule dont la valeur est remplacée par le texte affiché. Saisissez une formule, ou cliquez sur `fx`.',
  ],
  'MapRule.display': [
    'Text shown in the output when the rule matches.',
    'Texte affiché dans le résultat quand la règle correspond.',
  ],
  'SortKey.key': [
    'Expression whose values sort the rows. Type a column or formula, or click `fx`.',
    'Expression dont les valeurs trient les lignes. Saisissez une colonne ou une formule, ou cliquez sur `fx`.',
  ],
  'SortKey.direction': [
    'Sort order: ascending or descending.',
    'Sens du tri : croissant ou décroissant.',
  ],
  'SelectionChoice.label': [
    'Enter a label for this choice. Leave it blank to show the value itself in the list.',
    'Donnez un libellé à ce choix. Si vous laissez le champ vide, la liste affiche la valeur elle-même.',
  ],
  'SelectionChoice.value': [
    'Value passed to the report when this choice is selected. Type the value, matching the parameter type.',
    'Valeur transmise au rapport quand ce choix est sélectionné. Saisissez la valeur, du type du paramètre.',
  ],
  'ParamBinding.paramName': [
    'Name of the data set or report parameter that receives the value. Type the parameter name.',
    'Nom du paramètre du jeu de données ou du rapport qui reçoit la valeur. Saisissez le nom du paramètre.',
  ],
  'ParamBinding.expression': [
    'Expression that gives the value passed to the parameter. Type the formula, or click `fx`.',
    'Formule qui donne la valeur transmise au paramètre. Saisissez la formule, ou cliquez sur `fx`.',
  ],
  'PropertyBinding.name': [
    'Name of the setting bound to an expression. Type the property name, for example queryText.',
    'Nom du réglage lié à une formule. Saisissez le nom de la propriété, par exemple queryText.',
  ],
  'PropertyBinding.value': [
    'Expression that gives the setting value at run time. Type the formula or click `fx`.',
    'Formule qui donne la valeur du réglage à l’exécution. Saisissez la formule ou cliquez sur `fx`.',
  ],
  'EmbeddedImage.name': [
    'Name of the embedded image, unique in the report. Type a name without spaces.',
    'Nom de l’image intégrée, unique dans le rapport. Saisissez un nom sans espaces.',
  ],
  'EmbeddedImage.type': [
    'Image format, such as PNG, JPEG, GIF or SVG.',
    'Format de l’image, par exemple PNG, JPEG, GIF ou SVG.',
  ],
  'EmbeddedImage.data': [
    'Image bytes stored in the report. Use the file button to choose a picture.',
    'Octets de l’image stockés dans le rapport. Utilisez le bouton de fichier pour choisir une image.',
  ],
  'IncludedLibrary.fileName': [
    'Path of the library file, relative to the report. Type the path.',
    'Chemin du fichier de bibliothèque, relatif au rapport. Saisissez le chemin.',
  ],
  'IncludedLibrary.namespace': [
    'Prefix used to reference the elements of the library. Type a short name.',
    'Préfixe utilisé pour référencer les éléments de la bibliothèque. Saisissez un nom court.',
  ],
  'IncludedCssStyleSheet.fileName': [
    'Path of the CSS style sheet, relative to the report. Type the path.',
    'Chemin de la feuille de style CSS, relatif au rapport. Saisissez le chemin.',
  ],
  'ColumnHint.columnName': [
    'Name of the result set column this hint describes. Type the column name.',
    'Nom de la colonne du résultat décrite par cette indication. Saisissez le nom de la colonne.',
  ],
  'ColumnHint.displayName': [
    'Readable name shown for the column in tools and lists.',
    'Nom lisible affiché pour la colonne dans les outils et les listes.',
  ],
  'ColumnHint.alias': [
    'Alternative name for the column inside the report. Type the alias.',
    'Autre nom de la colonne dans le rapport. Saisissez l’alias.',
  ],
  'ResultSetColumn.name': [
    'Name of the column used by formulas.',
    'Nom de la colonne utilisé par les formules.',
  ],
  'OdaResultSetColumn.name': [
    'Name of the column used by formulas.',
    'Nom de la colonne utilisé par les formules.',
  ],
  'DataSetParam.name': [
    'Name of the data set parameter used in the query.',
    'Nom du paramètre du jeu de données utilisé dans la requête.',
  ],
  'OdaDataSetParam.name': [
    'Name of the data set parameter used in the query.',
    'Nom du paramètre du jeu de données utilisé dans la requête.',
  ],
  'AggregationArgument.value': [
    'Formula that gives the value of this argument. Type a formula, or click `fx`.',
    'Formule qui donne la valeur de cet argument. Saisissez une formule, ou cliquez sur `fx`.',
  ],
  'SearchKey.expression': [
    'Value to search for in the target report. Type a value or a formula.',
    'Valeur à rechercher dans le rapport cible. Saisissez une valeur ou une formule.',
  ],
  'UserProperty.name': [
    'Name of the custom property. Type a name without spaces.',
    'Nom de la propriété personnalisée. Saisissez un nom sans espaces.',
  ],
  'CustomColor.name': [
    'Name of the custom colour, used in the palette. Type a name without spaces.',
    'Nom de la couleur personnalisée, utilisé dans la palette. Saisissez un nom sans espaces.',
  ],
  'CustomColor.color': [
    'Colour value of this palette entry. Type a hex value such as #1F2937 or pick one with the swatch.',
    'Valeur de cette entrée de la palette. Saisissez une valeur hexadécimale comme #1F2937 ou choisissez-la avec le nuancier.',
  ],
};

const FULL_HELP: Record<string, Bi> = { ...familyHelp(), ...PROP_HELP };

const HELP: Record<HelpLang, Record<string, string>> = {
  en: Object.fromEntries(Object.entries(FULL_HELP).map(([key, [text]]) => [key, text])),
  fr: Object.fromEntries(Object.entries(FULL_HELP).map(([key, [, text]]) => [key, text])),
};

/** Explicit help texts, without the fallback. Exported for tests and tools. */
export const ROM_HELP = HELP;

const FALLBACK: Record<HelpLang, Record<string, string>> = {
  en: {
    dimension: 'Enter a length with its unit, such as `12pt`.',
    color: 'Choose a colour from the swatch or enter a hex code like `#1F2937`.',
    boolean: 'Check the box to turn this option on, or uncheck it to turn it off and use the default.',
    choice: 'Choose a value from the list. The default uses the style or parent setting.',
    expression: 'Enter a formula or use `fx` to insert a column, parameter or function.',
    struct: 'Click Add to create an entry.',
    number: 'Type a number, or leave it empty to inherit.',
    script: 'Type the script, or leave it empty for no script.',
    string: 'Type the value, or leave it empty to inherit the default from the element or its style.',
  },
  fr: {
    dimension: 'Saisissez une longueur avec son unité, par exemple 2in, 5cm, 12pt ou 50%, ou laissez le champ vide pour conserver la valeur héritée.',
    color: 'Choisissez une couleur dans le nuancier ou saisissez sa valeur hexadécimale, par exemple `#1F2937`.',
    boolean: 'Cochez la case pour activer cette option, ou décochez-la pour la désactiver et garder la valeur par défaut.',
    choice: 'Choisissez une valeur dans la liste. La valeur par défaut vient du style ou de l’élément parent.',
    expression: 'Saisissez une formule ou utilisez `fx` pour insérer une colonne, un paramètre ou une fonction.',
    struct: 'Cliquez sur Ajouter pour créer une entrée.',
    number: 'Saisissez un nombre, ou laissez le champ vide pour conserver la valeur héritée.',
    script: 'Saisissez le script, ou laissez vide pour aucun script.',
    string: 'Saisissez la valeur, ou laissez vide pour hériter de la valeur par défaut de l’élément ou de son style.',
  },
};

const CONTEXT_ALIASES: Record<string, string> = {
  ComputedColumn: 'boundDataColumns',
  HideRule: 'visibility',
  HighlightRule: 'highlightRules',
  MapRule: 'mapRules',
  FilterCondition: 'filter',
  SortKey: 'sort',
  SelectionChoice: 'selectionList',
  ParamBinding: 'paramBindings',
  PropertyBinding: 'propertyBindings',
  EmbeddedImage: 'images',
  IncludedLibrary: 'libraries',
  IncludedCssStyleSheet: 'cssStyleSheets',
  ColumnHint: 'columnHints',
  ResultSetColumn: 'resultSet',
  OdaResultSetColumn: 'resultSet',
  DataSetParam: 'parameters',
  OdaDataSetParam: 'parameters',
  AggregationArgument: 'arguments',
  SearchKey: 'search',
  UserProperty: 'userProperties',
  CustomColor: 'colorPalette',
};

function candidates(name: string, context?: string): string[] {
  const out: string[] = [];
  const base = name.replace(/\.\d+$/, '');
  const add = (key: string) => {
    if (key && !out.includes(key)) out.push(key);
  };
  if (context) {
    add(`${context}.${name}`);
    add(`${context}.${base}`);
    const alias = CONTEXT_ALIASES[context];
    if (alias) {
      add(`${alias}.${name}`);
      add(`${alias}.${base}`);
    }
  }
  add(name);
  add(base);
  if (name.startsWith('pageVariables.')) add('pageVariable');
  if (name.startsWith('arguments.') || name.startsWith('search.')) add('AggregationArgument.value');
  return out;
}

/** Help text for a property or one of its structure fields. Falls back to advice for its type. */
export function romHelpFor(lang: HelpLang, name: string, type: string, context?: string): string {
  const map = HELP[lang];
  for (const key of candidates(name, context)) {
    const found = map[key];
    if (found) return found;
  }
  const fallback = FALLBACK[lang];
  return fallback[type] ?? fallback.string;
}
