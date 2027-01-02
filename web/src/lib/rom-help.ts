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
      `Line style of the ${en} border: solid, dashed, dotted or double. Leave empty to inherit.`,
      `Style de la bordure ${fr} : continu, tirets, pointillés ou double. Laissez vide pour hériter.`,
    ];
    out[`border${cap}Width`] = [
      `Thickness of the ${en} border. Pick a preset or type a length with its unit, such as \`1pt\`.`,
      `Épaisseur de la bordure ${fr}. Choisissez un préréglage ou tapez une longueur avec son unité, comme \`1pt\`.`,
    ];
    out[`border${cap}Color`] = [
      `Colour of the ${en} border. Pick a swatch, choose a named colour, or type hex such as \`#1F2937\`.`,
      `Couleur de la bordure ${fr}. Utilisez le nuancier, un nom de couleur ou un code hexadécimal comme \`#1F2937\`.`,
    ];
    out[`margin${cap}`] = [
      `Outer space past the ${en} border. Type a length with its unit, such as \`5mm\`.`,
      `Espace à l’extérieur de la bordure ${fr}. Tapez une longueur avec son unité, comme \`5mm\`.`,
    ];
    out[`padding${cap}`] = [
      `Inner space between the content and the ${en} border. Type a length with its unit, such as \`5mm\`.`,
      `Espace entre le contenu et la bordure ${fr}. Tapez une longueur avec son unité, comme \`5mm\`.`,
    ];
  }
  for (const [prefix, en, fr] of DIAGONALS) {
    out[`${prefix}Number`] = [
      `Number of ${en} lines drawn across the crosstab cell. Set to \`0\` for none.`,
      `Nombre de lignes ${fr} tracées dans la cellule du tableau croisé. Mettez \`0\` pour n’en tracer aucune.`,
    ];
    out[`${prefix}Thickness`] = [
      `Thickness of the ${en} line. Type a length with its unit, such as \`1pt\` or \`2px\`.`,
      `Épaisseur de la ligne ${fr}. Tapez une longueur avec son unité, comme \`1pt\` ou \`2px\`.`,
    ];
    out[`${prefix}Style`] = [
      `Line style of the ${en} line: solid, dashed, dotted or double.`,
      `Style de la ligne ${fr} : continu, tirets, pointillés ou double.`,
    ];
    out[`${prefix}Color`] = [
      `Colour of the ${en} line. Use the swatch or type a hex code such as \`#1F2937\`.`,
      `Couleur de la ligne ${fr}. Utilisez le nuancier ou tapez un code hexadécimal comme \`#1F2937\`.`,
    ];
  }
  return out;
}

const PROP_HELP: Record<string, Bi> = {
  // Font and text
  fontFamily: [
    'Pick `serif`, `sans-serif` or `monospace`, or type any installed font. **Separate names with commas** so the PDF uses the first available font.',
    'Choisissez `serif`, `sans-serif` ou `monospace`, ou tapez une police installée. **Séparez-les par des virgules** : le PDF prend la première police disponible.',
  ],
  fontSize: [
    'Type a size with its unit, such as `12pt`, or pick a preset from the arrow. Clear the field to inherit.',
    'Tapez une taille avec son unité, comme `12pt`, ou choisissez un préréglage. Effacez le champ pour hériter.',
  ],
  fontStyle: [
    'Slant of the letters: normal, italic or oblique. Leave empty to inherit.',
    'Inclinaison des lettres : normal, italique ou oblique. Laissez vide pour hériter.',
  ],
  fontWeight: [
    'Stroke thickness from `100` to `900`, or a keyword like `bold`. Higher values look heavier.',
    'Épaisseur du trait de `100` à `900`, ou un mot-clé comme `bold`. Plus le nombre est grand, plus le texte est gras.',
  ],
  fontVariant: [
    'Choose `small-caps` to render lowercase letters as smaller capitals. Leave empty to inherit.',
    'Choisissez `small-caps` pour afficher les minuscules en petites capitales. Laissez vide pour hériter.',
  ],
  color: [
    'Pick a text colour with the swatch, choose a BIRT name from the arrow, or **type hex** like `#1F2937`.',
    'Choisissez la couleur du texte avec le nuancier, un nom BIRT dans la liste, ou **tapez un code hexadécimal** comme `#1F2937`.',
  ],
  textUnderline: [
    'Underline the text, or pick `none` to remove an underline inherited from the style.',
    'Souligne le texte. Choisissez `none` pour retirer un soulignement hérité du style.',
  ],
  textOverline: [
    'Draw a line above the text, or pick `none` to remove one inherited from the style.',
    'Trace un trait au-dessus du texte. Choisissez `none` pour retirer celui hérité du style.',
  ],
  textLineThrough: [
    'Strike through the text, or pick `none` to remove a strikethrough inherited from the style.',
    'Barre le texte. Choisissez `none` pour retirer une barre héritée du style.',
  ],
  textDecoration: [
    'Line decoration added to the text. Leave empty to inherit from the style.',
    'Décoration ajoutée au texte. Laissez vide pour hériter du style.',
  ],
  textAlign: [
    'Choose an alignment from the list. `justify` stretches word spacing so both edges line up.',
    'Choisissez un alignement dans la liste. `justify` écarte les mots pour aligner les deux bords.',
  ],
  textIndent: [
    'Indent of the first line of each paragraph, such as `12pt`. Negative values create a hanging indent.',
    'Retrait de la première ligne de chaque paragraphe, comme `12pt`. Une valeur négative crée un retrait négatif.',
  ],
  textTransform: [
    'Changes letter case: uppercase, lowercase, capitalize or normal.',
    'Modifie la casse du texte : majuscules, minuscules, initiales en majuscules ou normale.',
  ],
  letterSpacing: [
    'Extra space added between letters, such as `1px`. Negative values tighten them.',
    'Espace ajouté entre les lettres, comme `1px`. Une valeur négative les rapproche.',
  ],
  wordSpacing: [
    'Extra space added between words, such as `2px`. Leave empty for normal spacing.',
    'Espace ajouté entre les mots, comme `2px`. Laissez vide pour l’espacement normal.',
  ],
  lineHeight: [
    'Space between lines. Type a multiplier like `1.5`, a length like `16pt`, or `normal`.',
    'Hauteur d’interligne. Tapez un multiple comme `1.5`, une longueur comme `16pt`, ou `normal`.',
  ],
  whiteSpace: [
    'How spaces and line breaks behave: `normal`, `nowrap` (one line) or `pre` (keeps spaces).',
    'Gestion des espaces et retours à la ligne : `normal`, `nowrap` (une ligne) ou `pre` (garde les espaces).',
  ],
  bidiTextDirection: [
    'Reading direction of the text: left to right (`ltr`) or right to left (`rtl`).',
    'Sens de lecture du texte : gauche à droite (`ltr`) ou droite à gauche (`rtl`).',
  ],
  verticalAlign: [
    'Vertical position of the content inside its box: top, middle or bottom.',
    'Position verticale du contenu dans son cadre : haut, milieu ou bas.',
  ],
  text: [
    'Static text displayed by this element. For a dynamic value or formula, use a Data element or a Text element.',
    'Texte fixe affiché par cet élément. Pour afficher une colonne ou une formule, utilisez un élément Data ou Text.',
  ],
  textID: [
    'Resource key used to translate the text. Leave empty to display the text as written.',
    'Clé de ressource utilisée pour traduire le texte. Laissez vide pour afficher le texte tel quel.',
  ],
  content: [
    'Plain text or HTML body. Wrap a formula in `<VALUE-OF>...</VALUE-OF>` to show a live value and unlock `fx` below.',
    'Texte brut ou HTML affiché. Entourez une formule de `<VALUE-OF>...</VALUE-OF>` pour afficher une valeur et activer `fx`.',
  ],
  contentID: [
    'Resource key used to translate the content. Leave empty to use the content as written.',
    'Clé de ressource utilisée pour traduire le contenu. Laissez vide pour le garder tel quel.',
  ],
  contentType: [
    'Format of this Text element: HTML, plain text or an expression.',
    'Format de cet élément Text : HTML, texte brut ou expression.',
  ],

  // Background
  backgroundAttachment: [
    'Whether the background image scrolls with the page or stays fixed in place.',
    'Définit si l’image de fond défile avec la page ou reste fixe.',
  ],
  backgroundColor: [
    'Pick a fill colour with the swatch, choose a BIRT name, or **type hex** like `#1F2937`.',
    'Choisissez la couleur de fond avec le nuancier, un nom BIRT, ou **tapez un code hexadécimal** comme `#1F2937`.',
  ],
  backgroundImage: [
    'URL, file path or embedded image name for the background. Clear the field to remove it.',
    'URL, chemin de fichier ou nom d’image intégrée pour le fond. Effacez le champ pour la retirer.',
  ],
  backgroundImageType: [
    'Where the background image comes from: URL, file or embedded report image.',
    'Origine de l’image de fond : URL, fichier ou image intégrée au rapport.',
  ],
  backgroundPositionX: [
    'Horizontal offset of the background image. Type a length or `left`, `center` or `right`.',
    'Position horizontale de l’image de fond. Tapez une longueur ou `left`, `center`, `right`.',
  ],
  backgroundPositionY: [
    'Vertical offset of the background image. Type a length or `top`, `center` or `bottom`.',
    'Position verticale de l’image de fond. Tapez une longueur ou `top`, `center`, `bottom`.',
  ],
  backgroundRepeat: [
    'How the background image tiles: none, both ways, across (`repeat-x`) or down (`repeat-y`).',
    'Répétition de l’image de fond : aucune, partout, en largeur (`repeat-x`) ou en hauteur (`repeat-y`).',
  ],
  backgroundSizeWidth: [
    'Width of the background image with its unit. Leave empty to keep its natural width.',
    'Largeur de l’image de fond avec son unité. Laissez vide pour garder sa largeur d’origine.',
  ],
  backgroundSizeHeight: [
    'Height of the background image with its unit. Leave empty to keep its natural height.',
    'Hauteur de l’image de fond avec son unité. Laissez vide pour garder sa hauteur d’origine.',
  ],

  // Page margins
  topMargin: [
    'Top margin of the page. Type a length with its unit, such as `1cm`.',
    'Marge haute de la page. Tapez une longueur avec son unité, comme `1cm`.',
  ],
  bottomMargin: [
    'Bottom margin of the page. Type a length with its unit, such as `1cm`.',
    'Marge basse de la page. Tapez une longueur avec son unité, comme `1cm`.',
  ],
  leftMargin: [
    'Left margin of the page. Type a length with its unit, such as `1cm`.',
    'Marge gauche de la page. Tapez une longueur avec son unité, comme `1cm`.',
  ],
  rightMargin: [
    'Right margin of the page. Type a length with its unit, such as `1cm`.',
    'Marge droite de la page. Tapez une longueur avec son unité, comme `1cm`.',
  ],

  // Parameters
  defaultValue: [
    'Value used when the parameter is blank. Wrap text in quotes, or click `fx` for a formula.',
    'Valeur utilisée si le paramètre reste vide. Mettez le texte entre guillemets ou cliquez sur `fx` pour une formule.',
  ],
  promptText: [
    'Question or label shown to the user before the report runs. Leave empty to show the parameter name.',
    'Libellé affiché à l’utilisateur avant l’exécution du rapport. Laissez vide pour afficher le nom technique.',
  ],
  dataType: [
    'Type of value accepted: text, integer, decimal, date or boolean.',
    'Type de valeur accepté : texte, entier, décimal, date ou booléen.',
  ],
  isRequired: [
    'Require a value before the report can run. When unchecked, the user may leave it blank.',
    'Rend ce paramètre obligatoire avant d’afficher le rapport. Sinon, l’utilisateur peut le laisser vide.',
  ],
  hidden: [
    'Hide this parameter from the prompt dialog. Its default or script value is still used.',
    'Masque ce paramètre dans la boîte de saisie. Sa valeur par défaut ou calculée reste utilisée.',
  ],
  controlType: [
    'Input widget shown for this parameter: text box, list, radio buttons or check box.',
    'Type de champ affiché : zone de texte, liste, boutons radio ou case à cocher.',
  ],
  valueType: [
    'Choose whether the selection list submits the stored value or the displayed label.',
    'Indique si la liste transmet la valeur interne ou le libellé affiché.',
  ],

  // Size, position, identity
  height: [
    'Type a height **with its unit**, such as `3cm`. Leave empty to size from content or inherit.',
    'Tapez une hauteur **avec son unité**, comme `3cm`. Laissez vide pour laisser le contenu fixer la taille ou hériter.',
  ],
  width: [
    'Type a width **with its unit**, such as `3cm`. Leave empty to size from content or inherit.',
    'Tapez une largeur **avec son unité**, comme `3cm`. Laissez vide pour laisser le contenu fixer la taille ou hériter.',
  ],
  x: [
    'Horizontal position inside the container. Type a length with its unit, such as `1in` or `2cm`.',
    'Position horizontale dans le conteneur. Tapez une longueur avec son unité, comme `1in` ou `2cm`.',
  ],
  y: [
    'Vertical position inside the container. Type a length with its unit, such as `1cm`.',
    'Position verticale dans le conteneur. Tapez une longueur avec son unité, comme `1cm`.',
  ],
  zIndex: [
    'Stacking order when elements overlap. **Higher numbers appear in front**; use whole numbers.',
    'Ordre d’empilement si des éléments se chevauchent. **Le numéro le plus élevé passe devant**.',
  ],
  name: [
    'Unique identifier used by scripts and styles. Avoid spaces and special characters.',
    'Identifiant unique utilisé par les scripts et les styles. Évitez les espaces et caractères spéciaux.',
  ],
  displayName: [
    'Friendly label shown in the designer and tools. Does not change the element identifier.',
    'Nom lisible affiché dans l’éditeur et les outils, sans changer l’identifiant technique.',
  ],
  displayNameID: [
    'Resource key used to translate the display name. Leave empty to use it as written.',
    'Clé de ressource utilisée pour traduire le nom affiché. Laissez vide pour le garder tel quel.',
  ],
  comments: [
    'Internal note for report authors. Never appears in the generated PDF or HTML.',
    'Note interne pour les auteurs du rapport. N’apparaît jamais dans le PDF ni le HTML.',
  ],
  style: [
    'Apply a shared style. The pencil **edits it for every element using it**; `+` creates a new one.',
    'Applique un style partagé. Le crayon **le modifie partout où il est utilisé** ; `+` en crée un nouveau.',
  ],
  extends: [
    'Qualified name of a library element this one inherits from. Leave empty for a standalone element.',
    'Nom qualifié d’un élément de bibliothèque dont celui-ci hérite. Laissez vide pour un élément autonome.',
  ],
  bookmark: [
    'Link target inside the PDF or HTML output. Type a unique name or build one with `fx`.',
    'Cible de lien interne dans le PDF ou le HTML. Tapez un nom unique ou une formule avec `fx`.',
  ],
  bookmarkDisplayName: [
    'Text shown in the table of contents or PDF outline. Leave empty to reuse the bookmark name.',
    'Texte affiché dans la table des matières ou le plan PDF. Laissez vide pour reprendre le nom du signet.',
  ],
  'toc.expressionValue': [
    'Expression giving this element’s title in the table of contents. Click `fx` to pick a column.',
    'Formule qui donne le titre dans la table des matières. Cliquez sur `fx` pour choisir une colonne.',
  ],

  // Formats
  dateTimeFormat: [
    'Display format for dates and times. Pick a preset, or choose Custom to type a pattern like `dd/MM/yyyy HH:mm`.',
    'Format des dates et heures. Choisissez un préréglage, ou Personnalisé pour taper un modèle comme `dd/MM/yyyy HH:mm`.',
  ],
  dateFormat: [
    'Display format for dates. Pick a preset, or choose Custom to type a pattern like `dd/MM/yyyy`.',
    'Format des dates. Choisissez un préréglage, ou Personnalisé pour taper un modèle comme `dd/MM/yyyy`.',
  ],
  timeFormat: [
    'Display format for times. Pick a preset, or choose Custom to type a pattern like `HH:mm:ss`.',
    'Format des heures. Choisissez un préréglage, ou Personnalisé pour taper un modèle comme `HH:mm:ss`.',
  ],
  numberFormat: [
    'Display format for numbers. Pick a preset, or choose Custom to type a pattern like `#,##0.00`.',
    'Format des nombres. Choisissez un préréglage, ou Personnalisé pour taper un modèle comme `#,##0.00`.',
  ],
  numberAlign: [
    'Horizontal alignment applied specifically to formatted numbers inside this element.',
    'Alignement horizontal appliqué aux nombres formatés dans cet élément.',
  ],
  stringFormat: [
    'Text format mask, such as uppercase (`>`), lowercase (`<`) or a custom pattern.',
    'Masque de format pour le texte : majuscules (`>`), minuscules (`<`) ou modèle personnalisé.',
  ],

  // Visibility and page flow
  visibility: [
    'Hide this element in chosen outputs. **Click Add**, pick an output format and set a condition.',
    'Masque cet élément dans certains formats. **Cliquez sur Ajouter**, choisissez le format et la condition.',
  ],
  display: [
    'Block, inline, or `none`. Choosing `none` removes **both the element and its space**.',
    'Bloc, en ligne ou `none`. Choisir `none` supprime **l’élément et la place qu’il occupe**.',
  ],
  showIfBlank: [
    'Keep **the element and its space** when the value is empty. Unchecked, it disappears from the output.',
    'Garde **l’élément et sa place** quand sa valeur est vide. Sinon, il disparaît du résultat.',
  ],
  suppressDuplicates: [
    'Print a value only once across consecutive identical rows. Unchecked, every row prints.',
    'N’imprime la valeur qu’une fois si plusieurs lignes se suivent avec la même valeur. Sinon, chaque ligne s’imprime.',
  ],
  isVisible: [
    'Show the element in the generated report. Unchecked hides it without deleting it.',
    'Affiche l’élément dans le rapport généré. Sinon, il reste masqué sans être supprimé.',
  ],
  masterPage: [
    'Master page providing the page header, footer and margins around this element.',
    'Page maître qui fournit l’en-tête, le pied de page et les marges autour de cet élément.',
  ],
  pageBreakBefore: [
    'Page break before this element: `auto`, `always` to start a new page, or `avoid`.',
    'Saut de page avant cet élément : `auto`, `always` (nouvelle page) ou `avoid` (éviter).',
  ],
  pageBreakAfter: [
    'Page break after this element: `auto`, `always` to start a new page, or `avoid`.',
    'Saut de page après cet élément : `auto`, `always` (nouvelle page) ou `avoid` (éviter).',
  ],
  pageBreakInside: [
    'Whether this element may split across pages. Choose `avoid` to keep it together.',
    'Autorise ou non la coupure entre deux pages. Choisissez `avoid` pour garder l’élément entier.',
  ],
  pageBreakInterval: [
    'Rows or groups printed before an automatic page break. Leave empty for no limit.',
    'Nombre de lignes ou groupes avant un saut de page automatique. Laissez vide pour aucune limite.',
  ],
  repeatHeader: [
    'Repeat this table or group header at the top of every new page it spans.',
    'Répète cet en-tête de tableau ou de groupe en haut de chaque nouvelle page.',
  ],
  widows: [
    'Minimum lines of a paragraph kept together at the top of a new page.',
    'Nombre minimal de lignes d’un paragraphe gardées ensemble en haut d’une page.',
  ],
  orphans: [
    'Minimum lines of a paragraph kept together at the bottom of a page.',
    'Nombre minimal de lignes d’un paragraphe gardées ensemble en bas d’une page.',
  ],

  // Rules
  mapRules: [
    'Replace stored values with readable labels, such as “Paid” for `1`. Click **Add** to create a rule.',
    'Remplace une valeur par un libellé lisible, par exemple « Payé » pour `1`. Cliquez sur **Ajouter**.',
  ],
  highlightRules: [
    'Change style when a condition holds, such as red negative amounts. Click **Add** to start.',
    'Change la mise en forme sous condition, par exemple des montants négatifs en rouge. Cliquez sur **Ajouter**.',
  ],

  // Data and binding
  dataSet: [
    'Data set feeding rows to this element. Change it to rebind columns to another query.',
    'Jeu de données qui alimente cet élément. Changez-le pour lier une autre requête.',
  ],
  dataSource: [
    'Database, file or scripted source this data set reads from.',
    'Base de données, fichier ou source scriptée que lit ce jeu de données.',
  ],
  boundDataColumns: [
    'Columns exposed to formulas inside this element. Click **Add** to bind a column or total.',
    'Colonnes accessibles aux formules de cet élément. Cliquez sur **Ajouter** pour lier une colonne ou un total.',
  ],
  paramBindings: [
    'Values passed to data set parameters or a drill-through report. Click **Add** to map each `?`.',
    'Valeurs transmises aux paramètres d’une requête ou d’un rapport cible. Cliquez sur **Ajouter** pour relier chaque `?`.',
  ],
  propertyBindings: [
    'Override any property dynamically at run time using a formula. Click **Add** to bind one.',
    'Calcule dynamiquement une propriété à l’exécution grâce à une formule. Cliquez sur **Ajouter**.',
  ],
  resultSetColumn: [
    'Bound column displayed by this element. Pick a column from the list.',
    'Colonne liée affichée par cet élément. Choisissez-la dans la liste.',
  ],
  sort: [
    'Sort rules applied to the rows of this element. Click **Add** to sort by a column or formula.',
    'Règles de tri appliquées aux lignes. Cliquez sur **Ajouter** pour trier par colonne ou formule.',
  ],
  filter: [
    'Conditions that keep only matching rows. Click **Add** to add a filter rule.',
    'Conditions qui ne gardent que les lignes correspondantes. Cliquez sur **Ajouter** pour filtrer.',
  ],
  queryText: [
    'SQL query run by this data set. Write `?` for **each parameter**, then bind them in query order.',
    'Requête SQL de ce jeu de données. Écrivez `?` pour **chaque paramètre**, puis liez-les dans l’ordre.',
  ],
  colSpan: [
    'Number of columns this cell stretches across. Use `1` for a normal cell.',
    'Nombre de colonnes couvertes par cette cellule. Laissez `1` pour une cellule simple.',
  ],
  rowSpan: [
    'Number of rows this cell stretches down. Use `1` for a normal cell.',
    'Nombre de lignes couvertes par cette cellule. Laissez `1` pour une cellule simple.',
  ],
  type: [
    'Kind of element or value, such as the chart or auto-text type.',
    'Type de l’élément ou de la valeur (par exemple le type de graphique ou de texte automatique).',
  ],
  orientation: [
    'Page layout orientation: `portrait` (tall) or `landscape` (wide).',
    'Orientation de la page : `portrait` ou `landscape` (paysage).',
  ],
  valueExpr: [
    'Formula that computes this element’s value. Click `fx` to pick columns, parameters or functions.',
    'Formule qui calcule la valeur affichée. Cliquez sur `fx` pour insérer colonnes, paramètres ou fonctions.',
  ],
  typeExpr: [
    'Formula returning the value type at run time. Click `fx` to build it.',
    'Formule qui détermine le type de la valeur à l’exécution. Cliquez sur `fx` pour la construire.',
  ],
  uri: [
    'Image or link target: a URL, a relative path, or a formula built with `fx`.',
    'Cible de l’image ou du lien : URL, chemin relatif ou formule construite avec `fx`.',
  ],
  imageName: [
    'Name of an image embedded inside this report. Pick one from the list.',
    'Nom d’une image intégrée au rapport. Choisissez-la dans la liste.',
  ],
  source: [
    'Where the image loads from: embedded in the report, local file, URL or expression.',
    'Origine de l’image : intégrée au rapport, fichier, URL ou formule.',
  ],
  altText: [
    'Short description read by screen readers or shown if the image fails to load.',
    'Courte description lue par les lecteurs d’écran ou affichée si l’image ne s’affiche pas.',
  ],
  altTextID: [
    'Resource key used to translate the alternative text.',
    'Clé de ressource utilisée pour traduire le texte de remplacement.',
  ],
  helpText: [
    'Tooltip or guidance shown to report users on this element or parameter.',
    'Aide ou infobulle affichée aux lecteurs pour cet élément ou paramètre.',
  ],
  helpTextID: [
    'Resource key used to translate the help text.',
    'Clé de ressource utilisée pour traduire le texte d’aide.',
  ],
  action: [
    'Turn this element into a link to a URL, bookmark or another report. Click **Add** to configure it.',
    'Transforme cet élément en lien vers une URL, un signet ou un autre rapport. Cliquez sur **Ajouter**.',
  ],
  size: [
    'Size option for this element, such as `size-to-image` or `scale-to-item`.',
    'Mode de dimensionnement de l’élément, par exemple `size-to-image` ou `scale-to-item`.',
  ],
  scale: [
    'Scaling factor applied to the element, such as `100%` or `0.5`.',
    'Facteur d’échelle appliqué à l’élément, comme `100%` ou `0.5`.',
  ],
  fitToContainer: [
    'Stretch the element to fill its container width and height.',
    'Étire l’élément pour remplir la largeur et la hauteur de son conteneur.',
  ],
  proportionalScale: [
    'Preserve the width-to-height ratio when the image or element is scaled.',
    'Conserve les proportions quand l’image ou l’élément est redimensionné.',
  ],
  caption: [
    'Title shown alongside a table, chart or media element.',
    'Titre affiché avec un tableau, un graphique ou un élément média.',
  ],
  captionID: [
    'Resource key used to translate the caption.',
    'Clé de ressource utilisée pour traduire le titre.',
  ],
  summary: [
    'Short summary stored in the PDF and read by assistive tools.',
    'Court résumé enregistré dans le PDF et lu par les outils d’accessibilité.',
  ],
  tagType: [
    'PDF accessibility tag for this element, such as `Paragraph`, `Heading` or `Artifact`.',
    'Balise d’accessibilité PDF de cet élément, comme `Paragraph`, `Heading` ou `Artifact`.',
  ],
  canShrink: [
    'Let the element shrink vertically when its content takes less space than its set height.',
    'Laisse l’élément rétrécir en hauteur quand son contenu prend moins de place que prévu.',
  ],
  overflow: [
    'What happens when content overflows its box: `clip` cuts it, `auto` expands or scrolls.',
    'Comportement en cas de débordement : `clip` coupe le contenu, `auto` s’adapte.',
  ],
  repeatable: [
    'Allow this element to repeat across multiple rows or pages.',
    'Autorise cet élément à se répéter sur plusieurs lignes ou pages.',
  ],
  repeat: [
    'Number of times to repeat this element. Use a whole number.',
    'Nombre de répétitions de cet élément (nombre entier).',
  ],
  column: [
    'Column index where this cell starts, counting from `1`.',
    'Numéro de colonne où commence cette cellule, à partir de `1`.',
  ],
  headers: [
    'Space-separated IDs of header cells describing this cell, used for PDF accessibility.',
    'Identifiants (séparés par des espaces) des cellules d’en-tête liées, pour l’accessibilité PDF.',
  ],
  scope: [
    'Cells described by this table header: `row`, `col`, `rowgroup` or `colgroup`.',
    'Cellules décrites par cet en-tête : `row`, `col`, `rowgroup` ou `colgroup`.',
  ],
  drop: [
    'Extend a group header cell down alongside detail rows (`detail`) or the whole group (`all`).',
    'Prolonge une cellule d’en-tête de groupe sur les lignes de détail (`detail`) ou tout le groupe (`all`).',
  ],
  language: [
    'Language code of the text or report, such as `en` or `fr`.',
    'Code de langue du texte ou du rapport, comme `fr` ou `en`.',
  ],
  locale: [
    'Regional format for dates and numbers, such as `en_US` or `fr_FR`.',
    'Format régional des dates et des nombres, comme `fr_FR` ou `en_US`.',
  ],
  order: [
    'Display or evaluation order of this item. Lower numbers run first.',
    'Ordre d’affichage ou de tri de cet élément. Les plus petits passent en premier.',
  ],
  userProperties: [
    'Custom key-value pairs saved inside the report for scripts or external tools.',
    'Couples clé-valeur personnalisés stockés dans le rapport pour les scripts ou outils externes.',
  ],
  eventHandlerClass: [
    'Full Java class name that handles lifecycle events for this element.',
    'Nom complet de la classe Java qui gère les événements de cet élément.',
  ],
  allowExport: [
    'Include this element when exporting the report to other formats like Excel or CSV.',
    'Inclut cet élément lors de l’export du rapport vers d’autres formats (Excel, CSV, etc.).',
  ],

  // Report metadata and resources
  author: [
    'Author name stored in the report and PDF metadata.',
    'Nom de l’auteur enregistré dans les métadonnées du rapport et du PDF.',
  ],
  title: [
    'Document title shown in the viewer title bar and PDF properties.',
    'Titre affiché dans la barre de la visionneuse et les propriétés du PDF.',
  ],
  titleID: [
    'Resource key used to translate the title.',
    'Clé de ressource utilisée pour traduire le titre.',
  ],
  description: [
    'Short note describing the report’s purpose in file metadata and catalogues.',
    'Courte description du rôle du rapport dans les métadonnées et catalogues.',
  ],
  descriptionID: [
    'Resource key used to translate the description.',
    'Clé de ressource utilisée pour traduire la description.',
  ],
  subject: [
    'Subject line stored in the generated PDF document properties.',
    'Sujet enregistré dans les propriétés du fichier PDF généré.',
  ],
  units: [
    'Default measurement unit for lengths without a unit, such as `cm`, `mm`, `in` or `pt`.',
    'Unité par défaut des dimensions sans unité précisée, comme `cm`, `mm`, `in` ou `pt`.',
  ],
  createdBy: [
    'Application identifier recorded when the report file was created.',
    'Nom de l’outil enregistré lors de la création du fichier de rapport.',
  ],
  libraries: [
    'External `.rptlibrary` files shared with this report. Click **Add** to link one.',
    'Fichiers `.rptlibrary` partagés avec ce rapport. Cliquez sur **Ajouter** pour en lier un.',
  ],
  includeResource: [
    'Path (relative to the report) of `.properties` translation files used by text keys.',
    'Chemin relatif au rapport des fichiers `.properties` de traduction utilisés par les clés de texte.',
  ],
  includeScripts: [
    'External JavaScript files loaded before report scripts run, relative to the report.',
    'Fichiers JavaScript externes chargés avant les scripts du rapport, relatifs au rapport.',
  ],
  cssStyleSheets: [
    'External CSS files supplying styles to this report. Click **Add** to attach one.',
    'Feuilles CSS externes qui fournissent des styles au rapport. Cliquez sur **Ajouter**.',
  ],
  theme: [
    'Report theme providing shared base styles for all elements.',
    'Thème qui fournit les styles de base partagés par tout le rapport.',
  ],
  images: [
    'Images embedded right inside the `.rptdesign` file. Use the image button to add one.',
    'Images intégrées directement dans le fichier `.rptdesign`. Utilisez le bouton image pour en ajouter.',
  ],
  colorPalette: [
    'Named custom colours reusable across this report. Click **Add** to define one.',
    'Couleurs nommées réutilisables partout dans ce rapport. Cliquez sur **Ajouter** pour en créer.',
  ],
  imageDPI: [
    'Dots per inch used when sizing raster images in PDF, such as `96` or `300`.',
    'Résolution en points par pouce utilisée pour dimensionner les images dans le PDF (`96`, `300`, etc.).',
  ],
  pdfVersion: [
    'Target PDF specification version produced by the emitter, such as `1.7`.',
    'Version du format PDF produite à l’export, par exemple `1.7`.',
  ],
  pdfConformance: [
    'PDF standard to target during export, such as `PDF/A` or `PDF/UA`.',
    'Norme PDF visée à l’export, comme `PDF/A` ou `PDF/UA`.',
  ],
  columns: [
    'Number of side-by-side columns on the page or inside this element.',
    'Nombre de colonnes côte à côte sur la page ou dans cet élément.',
  ],
  columnSpacing: [
    'Gap between columns with its unit, such as `0.2in` or `5mm`.',
    'Espace entre les colonnes avec son unité, comme `0.2in` ou `5mm`.',
  ],
  headerHeight: [
    'Height reserved for the page header. Type a length with its unit, such as `1cm`.',
    'Hauteur réservée à l’en-tête de page. Tapez une longueur avec son unité, comme `1cm`.',
  ],
  footerHeight: [
    'Height reserved for the page footer. Type a length with its unit, such as `1cm`.',
    'Hauteur réservée au pied de page. Tapez une longueur avec son unité, comme `1cm`.',
  ],
  showHeaderOnFirst: [
    'Print the master page header on page 1. Uncheck for cover pages.',
    'Affiche l’en-tête de page sur la page 1. Décochez pour une page de garde.',
  ],
  showFooterOnLast: [
    'Print the master page footer on the final page of the report.',
    'Affiche le pied de page sur la dernière page du rapport.',
  ],
  floatingFooter: [
    'Place the footer right under the content instead of pinning it to the bottom edge.',
    'Place le pied juste après le contenu au lieu de le fixer en bas de page.',
  ],
  newHandlerOnEachEvent: [
    'Instantiate a fresh event handler object for each event instead of reusing one.',
    'Crée une nouvelle instance du gestionnaire à chaque événement au lieu d’en réutiliser une.',
  ],
  viewAction: [
    'Default action performed when a viewer opens this element.',
    'Action exécutée par défaut quand une visionneuse ouvre cet élément.',
  ],
  customXml: [
    'Raw XML saved untouched alongside this element for extensions or external tools.',
    'XML brut enregistré tel quel avec cet élément pour des extensions ou outils externes.',
  ],
  propertyMasks: [
    'Properties locked or hidden from editing in the BIRT designer.',
    'Propriétés masquées ou verrouillées dans l’éditeur BIRT.',
  ],
  hasExpression: [
    'Marks that this element carries dynamic expressions in its properties.',
    'Indique que cet élément contient des formules dynamiques dans ses propriétés.',
  ],
  jTidy: [
    'Clean up HTML markup with JTidy before rendering. Uncheck to keep HTML untouched.',
    'Nettoie le code HTML avec JTidy avant le rendu. Décochez pour le garder tel quel.',
  ],
  cube: [
    'OLAP data cube supplying dimensions and measures to this crosstab.',
    'Cube de données qui fournit dimensions et mesures à ce tableau croisé.',
  ],
  refTemplateParameter: [
    'Template parameter definition that this parameter inherits from.',
    'Définition de paramètre de modèle reprise par ce paramètre.',
  ],
  dataBindingRef: [
    'Reuse all data bindings from another element instead of duplicating them.',
    'Réutilise les liaisons de données d’un autre élément au lieu de les dupliquer.',
  ],
  cascadeACL: [
    'Pass this element’s access control rules down to all elements inside it.',
    'Transmet les droits d’accès de cet élément à tout ce qu’il contient.',
  ],
  ACLExpression: [
    'Expression deciding which users may view this element. Click `fx` to build it.',
    'Formule qui décide quels utilisateurs peuvent voir cet élément. Cliquez sur `fx`.',
  ],
  pushDown: [
    'Ask the data source to run this filter or computation instead of doing it in BIRT.',
    'Délègue ce filtre ou ce calcul à la base de données plutôt qu’à BIRT.',
  ],
  xmlRepresentation: [
    'Raw XML definition of this chart or extended element. Edit with care.',
    'Définition XML brute de ce graphique ou élément étendu. Modifiez avec précaution.',
  ],
  outputFormat: [
    'Image format emitted for the chart, such as `SVG` or `PNG`.',
    'Format d’image produit pour le graphique, comme `SVG` ou `PNG`.',
  ],
  hostChart: [
    'Parent chart element that contains this chart.',
    'Graphique principal qui contient cet élément.',
  ],
  chartType: [
    'Chart style, such as bar, pie, line or area.',
    'Type de graphique : barres, camembert, courbes ou aires.',
  ],
  inheritColumns: [
    'Automatically reuse the columns defined on the parent element.',
    'Reprend automatiquement les colonnes définies sur l’élément parent.',
  ],
  url: [
    'Web address or relative path of the resource or element.',
    'Adresse web ou chemin relatif de la ressource ou de l’élément.',
  ],
  extensionName: [
    'Name of the BIRT plugin providing this extended element or data source.',
    'Nom de l’extension BIRT qui fournit cet élément ou cette source de données.',
  ],
  extensionVersion: [
    'Version identifier of the BIRT extension.',
    'Version de l’extension BIRT.',
  ],
  isSummaryTable: [
    'Mark this table as a summary table showing only grouped totals.',
    'Marque ce tableau comme récapitulatif affichant surtout des totaux groupés.',
  ],
  sortByGroups: [
    'Sort outer groups first before sorting rows inside each group.',
    'Trie d’abord les groupes avant de trier les lignes à l’intérieur.',
  ],

  // Data source and data set
  odaDriverClass: [
    'Full Java class of the JDBC driver, such as `org.postgresql.Driver`.',
    'Classe Java complète du pilote JDBC, comme `org.postgresql.Driver`.',
  ],
  odaURL: [
    'JDBC connection URL for the database, such as `jdbc:postgresql://host/db`.',
    'URL JDBC de connexion à la base, comme `jdbc:postgresql://host/db`.',
  ],
  odaUser: [
    'Database login user name sent with the connection.',
    'Identifiant de connexion utilisé pour accéder à la base de données.',
  ],
  odaPassword: [
    'Database password. It is **saved in the report file**, only base64-encoded.',
    'Mot de passe de la base. Il est **enregistré dans le rapport**, simplement encodé en base64.',
  ],
  OdaConnProfileName: [
    'Name of a preconfigured connection profile on the BIRT server.',
    'Nom d’un profil de connexion enregistré sur le serveur BIRT.',
  ],
  OdaConnProfileStorePath: [
    'Path to the connection profiles file. Leave empty to use the server default.',
    'Chemin du fichier des profils de connexion. Laissez vide pour celui du serveur.',
  ],
  extensionID: [
    'Technical ID of the BIRT extension, such as `org.eclipse.birt.report.data.oda.jdbc`.',
    'Identifiant technique de l’extension BIRT, comme `org.eclipse.birt.report.data.oda.jdbc`.',
  ],
  privateDriverProperties: [
    'Extra driver-specific key-value settings passed directly to the database driver.',
    'Réglages propres au pilote transmis directement à la base de données.',
  ],
  designerState: [
    'Internal state stored by the BIRT designer. Edit only if you know the format.',
    'État interne enregistré par Eclipse BIRT. Ne modifiez que si vous connaissez le format.',
  ],
  externalConnectionName: [
    'Name of a shared connection defined outside this report on the BIRT server.',
    'Nom d’une connexion partagée définie hors du rapport sur le serveur BIRT.',
  ],
  queryTimeOut: [
    'Maximum seconds a query may run before cancelling. Use `0` for no limit.',
    'Durée maximale d’une requête en secondes. Mettez `0` pour ne poser aucune limite.',
  ],
  rowFetchSize: [
    'Number of rows transferred per round-trip from the database driver.',
    'Nombre de lignes rapatriées à chaque échange avec la base de données.',
  ],
  resultSet: [
    'Columns returned by the query. Click **Add** to define each name and data type.',
    'Colonnes renvoyées par la requête. Cliquez sur **Ajouter** pour préciser nom et type.',
  ],
  resultSetName: [
    'Name identifying the result set returned by this data set.',
    'Nom qui identifie le jeu de résultats renvoyé par cette requête.',
  ],
  resultSetNumber: [
    'Index of the result set when a procedure returns more than one.',
    'Numéro du jeu de résultats quand une procédure en renvoie plusieurs.',
  ],
  designerValues: [
    'Internal query values saved by the BIRT designer. Edit only if you know the format.',
    'Valeurs internes de la requête enregistrées par BIRT. Ne modifiez que si vous connaissez le format.',
  ],
  dataSetRowLimit: [
    'Maximum total rows returned by this data set. Use `0` for no limit.',
    'Nombre maximal de lignes renvoyées au total. Mettez `0` pour aucune limite.',
  ],
  computedColumns: [
    'Extra columns calculated by formula on each row of this data set. Click **Add**.',
    'Colonnes supplémentaires calculées par formule sur chaque ligne. Cliquez sur **Ajouter**.',
  ],
  resultSetHints: [
    'Metadata hints describing the columns returned by the query.',
    'Indications décrivant les colonnes renvoyées par la requête.',
  ],
  columnHints: [
    'Display names, aliases and default formats attached to result columns.',
    'Libellés, alias et formats par défaut associés aux colonnes du résultat.',
  ],
  cachedMetaData: [
    'Columns and parameters remembered from the last query run. Edit only if needed.',
    'Colonnes et paramètres mémorisés lors de la dernière exécution. Modifiez avec précaution.',
  ],
  rowFetchLimit: [
    'Cap on how many rows the engine reads from the source. Use `0` for all rows.',
    'Plafond de lignes lues depuis la source par le moteur. Mettez `0` pour tout lire.',
  ],
  needsCache: [
    'Keep fetched rows in memory so multiple elements reuse them without requerying.',
    'Garde les lignes en mémoire pour les réutiliser entre éléments sans relancer la requête.',
  ],
  parameters: [
    'Input and output parameters matched by `?` placeholders in the query. Click **Add**.',
    'Paramètres d’entrée et de sortie liés aux `?` de la requête. Cliquez sur **Ajouter**.',
  ],
  sortHints: [
    'Tell BIRT how the database already sorts rows, avoiding redundant sorting.',
    'Indique à BIRT le tri déjà fait par la base, pour éviter un tri inutile.',
  ],
  rowACLExpression: [
    'Formula deciding which rows each user may see. Click `fx` to build it.',
    'Formule qui filtre les lignes visibles par chaque utilisateur. Cliquez sur `fx`.',
  ],
  nullsOrdering: [
    'Where empty (`null`) values sort: first, last or excluded.',
    'Place des valeurs vides (`null`) dans le tri : en premier, en dernier ou exclues.',
  ],
  odaAutoCommit: [
    'Commit every SQL statement automatically. Uncheck to manage transactions in scripts.',
    'Valide chaque instruction SQL automatiquement. Décochez pour gérer les transactions en script.',
  ],
  odaIsolationMode: [
    'Database transaction isolation level used by this connection.',
    'Niveau d’isolation des transactions utilisé par cette connexion.',
  ],
  odaJndiName: [
    'JNDI lookup name for a managed data source on the application server.',
    'Nom JNDI d’une source de données gérée par le serveur d’applications.',
  ],
  paramType: [
    'Direction of this data set parameter: input, output or both.',
    'Sens du paramètre du jeu de données : entrée, sortie ou les deux.',
  ],
  concealValue: [
    'Mask typed characters in the prompt dialog, like a password field.',
    'Masque les caractères saisis dans la boîte de dialogue, comme un mot de passe.',
  ],
  format: [
    'Format mask or output target. Type a value or pick one from the arrow.',
    'Modèle de format ou cible de sortie. Tapez une valeur ou choisissez dans la liste.',
  ],
  alignment: [
    'Text alignment inside the parameter input widget: left, center or right.',
    'Alignement du texte dans le champ du paramètre : gauche, centré ou droite.',
  ],
  mustMatch: [
    'Reject typed values that are not in the selection list.',
    'Refuse toute valeur qui ne figure pas dans la liste de choix.',
  ],
  fixedOrder: [
    'Keep selection choices in their defined order instead of sorting them.',
    'Conserve l’ordre défini pour les choix au lieu de les trier automatiquement.',
  ],
  autoSuggestThreshold: [
    'Characters the user must type before auto-suggest options appear.',
    'Nombre de caractères à taper avant d’afficher les suggestions automatiques.',
  ],
  dataSetName: [
    'Data set whose rows populate this dynamic selection list.',
    'Jeu de données qui remplit cette liste de choix dynamique.',
  ],
  labelExpr: [
    'Formula giving the readable text for each list choice. Click `fx` to build it.',
    'Formule qui donne le libellé affiché pour chaque choix. Cliquez sur `fx`.',
  ],
  listLimit: [
    'Maximum number of items displayed in the parameter dropdown list.',
    'Nombre maximal d’éléments affichés dans la liste déroulante du paramètre.',
  ],
  sortDirection: [
    'Sort order: ascending (`asc`) or descending (`desc`).',
    'Sens du tri : croissant (`asc`) ou décroissant (`desc`).',
  ],
  sortBy: [
    'Sort the selection list either by stored value or by displayed label.',
    'Trie la liste de choix selon la valeur interne ou selon le texte affiché.',
  ],
  sortByColumn: [
    'Column or formula used to sort a dynamic selection list.',
    'Colonne ou formule utilisée pour trier une liste de choix dynamique.',
  ],
  selectionList: [
    'Static choices offered to the user. Click **Add** to enter a value and label.',
    'Choix fixes proposés à l’utilisateur. Cliquez sur **Ajouter** pour saisir valeur et libellé.',
  ],
  distinct: [
    'Remove duplicate rows from the result before display.',
    'Supprime les lignes en double du résultat avant l’affichage.',
  ],
  promptTextID: [
    'Resource key used to translate the parameter prompt text.',
    'Clé de ressource utilisée pour traduire le libellé du paramètre.',
  ],
  pageVariable: [
    'Name the variable once. Each page can hold a different value under this name.',
    'Nommez la variable une fois. Chaque page peut stocker sa propre valeur sous ce nom.',
  ],
  keyExpr: [
    'Formula whose value groups matching rows together. Click `fx` to pick a column.',
    'Formule qui regroupe les lignes ayant la même valeur. Cliquez sur `fx` pour choisir une colonne.',
  ],
  hideDetail: [
    'Hide individual detail rows and keep only the group header and footer.',
    'Masque les lignes de détail et ne garde que l’en-tête et le pied du groupe.',
  ],
  groupName: [
    'Name identifying this group in the Outline and formulas.',
    'Nom qui identifie ce groupe dans la structure et les formules.',
  ],
  intervalBase: [
    'Starting point for a date or number group interval. Leave empty for automatic.',
    'Point de départ d’un intervalle de date ou de nombre. Laissez vide pour automatique.',
  ],
  interval: [
    'How values are bucketed into groups: none, year, month, day or numeric range.',
    'Découpage des valeurs en groupes : aucun, année, mois, jour ou tranche numérique.',
  ],
  intervalRange: [
    'Size of each group bucket, such as `2` for two months or ten-unit bands.',
    'Taille de chaque tranche de groupe, par exemple `2` pour deux mois.',
  ],
  sortType: [
    'How groups are ordered: none, by group key or with a custom sort expression.',
    'Ordre des groupes : aucun, par clé de groupe ou via un tri avancé.',
  ],
  showDetailFilter: [
    'Formula choosing which detail rows stay visible. Click `fx` to build it.',
    'Formule qui filtre les lignes de détail affichées. Cliquez sur `fx`.',
  ],
  measureDirection: [
    'Arrange crosstab measures side by side (`horizontal`) or stacked (`vertical`).',
    'Dispose les mesures côte à côte (`horizontal`) ou empilées (`vertical`).',
  ],
  repeatColumnHeader: [
    'Repeat crosstab column headers across every printed page.',
    'Répète les en-têtes de colonnes sur chaque page du tableau croisé.',
  ],
  repeatRowHeader: [
    'Repeat crosstab row headers across every printed page.',
    'Répète les en-têtes de lignes sur chaque page du tableau croisé.',
  ],
  pageLayout: [
    'Order in which wide crosstab pages paginate: down then over, or over then down.',
    'Ordre des pages d’un grand tableau croisé : vers le bas puis à droite, ou l’inverse.',
  ],
  emptyCellValue: [
    'Fallback text displayed in crosstab cells that have no value.',
    'Texte de remplacement affiché dans les cellules vides du tableau croisé.',
  ],
  hideMeasureHeader: [
    'Hide the header row or column naming each measure in the crosstab.',
    'Masque la ligne ou colonne d’en-tête qui nomme les mesures du tableau croisé.',
  ],
  rowPageBreakInterval: [
    'Crosstab rows printed before starting a new page. Leave empty for automatic.',
    'Nombre de lignes du tableau croisé avant un saut de page. Laissez vide pour automatique.',
  ],
  columnPageBreakInterval: [
    'Crosstab columns printed before starting a new page. Leave empty for automatic.',
    'Nombre de colonnes du tableau croisé avant un saut de page. Laissez vide pour automatique.',
  ],
  dimensionConditions: [
    'Filter conditions applied to crosstab dimensions or levels. Click **Add**.',
    'Filtres appliqués aux dimensions ou niveaux du tableau croisé. Cliquez sur **Ajouter**.',
  ],
  autoKey: [
    'Derive the group key automatically from its grouping expression.',
    'Construit automatiquement la clé du groupe à partir de son expression.',
  ],
  refreshRate: [
    'Seconds between automatic refreshes of a dynamic element. Use `0` to disable.',
    'Secondes entre deux actualisations d’un élément dynamique. Mettez `0` pour désactiver.',
  ],
  layoutPreference: [
    'Use `fixed layout` for exact widths in PDF, or `auto layout` to fit content.',
    'Choisissez `fixed layout` pour des largeurs précises en PDF, ou `auto layout` selon le contenu.',
  ],
  bidiLayoutOrientation: [
    'Reading direction of the whole report layout: left to right or right to left.',
    'Sens général de la mise en page du rapport : gauche à droite ou droite à gauche.',
  ],

  // Common names inside a structure list
  nativeName: [
    'Column or object name exactly as reported by the database driver.',
    'Nom exact de la colonne ou de l’objet tel que le renvoie le pilote de la base.',
  ],
  nativeDataType: [
    'Raw data type name or code reported by the database driver.',
    'Type de données brut renvoyé par le pilote de la base.',
  ],
  position: [
    'Position of this entry in the list, starting at `1`.',
    'Position de cette entrée dans la liste, à partir de `1`.',
  ],
  aggregateFunction: [
    'Summary function applied to the expression, such as `SUM` or `COUNT`.',
    'Fonction d’agrégation appliquée à la formule, comme `SUM` ou `COUNT`.',
  ],
  arguments: [
    'Extra formulas passed as inputs to the aggregation function.',
    'Formules supplémentaires transmises à la fonction d’agrégation.',
  ],
  testExpr: [
    'Formula evaluated for each row. Click `fx` to pick columns or functions.',
    'Formule évaluée pour chaque ligne. Cliquez sur `fx` pour choisir colonnes ou fonctions.',
  ],
  value1: [
    'First value or formula compared against the expression.',
    'Première valeur ou formule comparée à l’expression.',
  ],
  value2: [
    'Upper bound used only by `between` and `not-between` operators.',
    'Borne supérieure utilisée uniquement par les opérateurs `between` et `not-between`.',
  ],
  operator: [
    'Comparison operator used to test the condition (`=`, contains, between, etc.).',
    'Opérateur de comparaison qui teste la condition (`=`, contient, entre, etc.).',
  ],
  expr: [
    'Expression tested by the condition. Click `fx` to build it.',
    'Expression testée par la condition. Cliquez sur `fx` pour la construire.',
  ],
  key: [
    'Column or formula whose values determine sort order. Click `fx` to build it.',
    'Colonne ou formule qui détermine l’ordre de tri. Cliquez sur `fx`.',
  ],
  direction: [
    'Sort order: ascending (`asc`) or descending (`desc`).',
    'Sens du tri : croissant (`asc`) ou décroissant (`desc`).',
  ],
  paramName: [
    'Exact name of the target parameter receiving this value.',
    'Nom exact du paramètre cible qui reçoit cette valeur.',
  ],
  expression: [
    'Formula evaluated by BIRT. Click `fx` to insert columns, parameters or functions.',
    'Formule évaluée par BIRT. Cliquez sur `fx` pour insérer colonnes, paramètres ou fonctions.',
  ],
  value: [
    'Value for this entry. Click `fx` when the field expects a formula.',
    'Valeur de cette entrée. Cliquez sur `fx` si le champ attend une formule.',
  ],
  fileName: [
    'File path, usually relative to the report folder so it stays portable.',
    'Chemin du fichier, idéalement relatif au dossier du rapport pour rester portable.',
  ],
  namespace: [
    'Short prefix used to reference elements imported from this library.',
    'Court préfixe qui identifie les éléments importés de cette bibliothèque.',
  ],
  pattern: [
    'Format mask such as `#,##0.00` or `dd/MM/yyyy`.',
    'Modèle de format comme `#,##0.00` ou `dd/MM/yyyy`.',
  ],
  label: [
    'Readable text shown to users for this choice or entry.',
    'Texte lisible affiché aux utilisateurs pour ce choix ou cette entrée.',
  ],
  labelID: [
    'Resource key used to translate the displayed label.',
    'Clé de ressource utilisée pour traduire le libellé affiché.',
  ],
  displayID: [
    'Resource key used to translate the displayed text.',
    'Clé de ressource utilisée pour traduire le texte affiché.',
  ],

  // Help for fields of a known structure, where the plain name would be ambiguous
  'Action.linkType': [
    'Kind of link: web hyperlink, internal bookmark or drill-through report.',
    'Type de lien : adresse web, signet interne ou renvoi vers un autre rapport.',
  ],
  'Action.uri': [
    'Target opened by the link: URL, `mailto:` address, or formula with `fx`.',
    'Cible ouverte par le lien : URL, adresse `mailto:`, ou formule avec `fx`.',
  ],
  'Action.targetWindow': [
    'Where the link opens, such as `_blank` (new tab) or `_self`. Pick or type a name.',
    'Où ouvrir le lien : `_blank` (nouvel onglet), `_self`, ou un nom de cadre.',
  ],
  'Action.targetBookmark': [
    'Bookmark or table-of-contents name to jump to. Supports `fx`.',
    'Nom du signet ou de l’entrée de table des matières visée. Compatible avec `fx`.',
  ],
  'Action.toolTip': [
    'Short hint shown when a reader hovers over the link.',
    'Courte bulle affichée quand le lecteur survole le lien.',
  ],
  'HideRule.format': [
    'Choose where to hide the element. For example, hide it in `pdf` while keeping it on screen.',
    'Choisissez où masquer l’élément, par exemple dans `pdf` tout en le gardant à l’écran.',
  ],
  'HideRule.valueExpr': [
    'Formula that hides the element **when it is true**, like `row["TOTAL"] == 0`. Click `fx` to build it.',
    'Formule qui masque l’élément **quand elle est vraie**, comme `row["TOTAL"] == 0`. Cliquez sur `fx`.',
  ],
  'ComputedColumn.name': [
    'Unique column name used in formulas, without spaces.',
    'Nom unique utilisé dans les formules, sans espaces.',
  ],
  'ComputedColumn.expression': [
    'Formula evaluated **for each row**. Click `fx` to insert columns or functions.',
    'Formule évaluée **pour chaque ligne**. Cliquez sur `fx` pour insérer colonnes ou fonctions.',
  ],
  'ComputedColumn.dataType': [
    'Type of value returned by the formula: text, integer, decimal or date.',
    'Type de valeur renvoyé par la formule : texte, entier, décimal ou date.',
  ],
  'FilterCondition.expr': [
    'Column or formula tested by this filter rule. Click `fx` to pick one.',
    'Colonne ou formule testée par ce filtre. Cliquez sur `fx` pour en choisir une.',
  ],
  'FilterCondition.operator': [
    'Comparison operator: equals, contains, between, is null and more.',
    'Opérateur de comparaison : égal, contient, entre, est nul (`null`), etc.',
  ],
  'FilterCondition.value1': [
    'Value or formula the expression is compared with. Leave empty for operators like `is-null`.',
    'Valeur ou formule à comparer à l’expression. Laissez vide pour des opérateurs comme `is-null`.',
  ],
  'FilterCondition.value2': [
    'Upper bound used by `between` and `not-between` conditions.',
    'Borne haute utilisée par les conditions `between` et `not-between`.',
  ],
  'HighlightRule.testExpr': [
    'Formula that activates this style when it evaluates to `true`. Click `fx` to build it.',
    'Formule qui active ce style quand elle vaut `true`. Cliquez sur `fx` pour la construire.',
  ],
  'HighlightRule.style': [
    'Shared style applied to the element whenever the condition matches.',
    'Style partagé appliqué à l’élément quand la condition est vraie.',
  ],
  'MapRule.testExpr': [
    'Value or formula replaced by the display text when it matches.',
    'Valeur ou formule remplacée par le texte affiché quand elle correspond.',
  ],
  'MapRule.display': [
    'Label shown instead of the raw value when the rule matches.',
    'Libellé affiché à la place de la valeur brute quand la règle correspond.',
  ],
  'SortKey.key': [
    'Column or formula whose values sort the rows. Click `fx` to pick one.',
    'Colonne ou formule qui trie les lignes. Cliquez sur `fx` pour en choisir une.',
  ],
  'SortKey.direction': [
    'Sort order: ascending (`asc`) or descending (`desc`).',
    'Sens du tri : croissant (`asc`) ou décroissant (`desc`).',
  ],
  'SelectionChoice.label': [
    'Text users see in the list. Leave empty to display the value itself.',
    'Libellé vu par l’utilisateur. Laissez vide pour afficher la valeur elle-même.',
  ],
  'SelectionChoice.value': [
    'Value passed to the report when picked. Must match the parameter’s data type.',
    'Valeur transmise au rapport une fois choisie, au format du paramètre.',
  ],
  'ParamBinding.paramName': [
    'Name of the data set or target report parameter receiving the value.',
    'Nom du paramètre du jeu de données ou du rapport cible.',
  ],
  'ParamBinding.expression': [
    'Formula supplying the value for the parameter. Click `fx` to build it.',
    'Formule qui fournit la valeur du paramètre. Cliquez sur `fx`.',
  ],
  'PropertyBinding.name': [
    'Technical property name to override dynamically, such as `queryText`.',
    'Nom technique de la propriété à remplacer à l’exécution, comme `queryText`.',
  ],
  'PropertyBinding.value': [
    'Formula supplying the property’s value at run time. Click `fx`.',
    'Formule qui calcule la valeur de la propriété à l’exécution. Cliquez sur `fx`.',
  ],
  'EmbeddedImage.name': [
    'Unique image name referenced by Image elements, without spaces.',
    'Nom unique utilisé par les éléments Image, sans espaces.',
  ],
  'EmbeddedImage.type': [
    'Image file format, such as `PNG`, `JPEG`, `GIF` or `SVG`.',
    'Format de l’image : `PNG`, `JPEG`, `GIF` ou `SVG`.',
  ],
  'EmbeddedImage.data': [
    'Image bytes stored inside the report. Use the file button to pick a picture.',
    'Données de l’image enregistrées dans le rapport. Utilisez le bouton pour choisir un fichier.',
  ],
  'IncludedLibrary.fileName': [
    'Path of the `.rptlibrary` file, relative to this report.',
    'Chemin du fichier `.rptlibrary`, relatif à ce rapport.',
  ],
  'IncludedLibrary.namespace': [
    'Short prefix used when referencing elements from this library.',
    'Court préfixe pour référencer les éléments de cette bibliothèque.',
  ],
  'IncludedCssStyleSheet.fileName': [
    'Path of the CSS style sheet, relative to this report.',
    'Chemin de la feuille CSS, relatif à ce rapport.',
  ],
  'ColumnHint.columnName': [
    'Exact name of the result column this hint describes.',
    'Nom exact de la colonne du résultat décrite par cette indication.',
  ],
  'ColumnHint.displayName': [
    'Friendly label shown for this column in pickers and tools.',
    'Nom lisible affiché pour cette colonne dans les listes et outils.',
  ],
  'ColumnHint.alias': [
    'Alternative column name usable inside this report.',
    'Autre nom utilisable pour cette colonne dans le rapport.',
  ],
  'ResultSetColumn.name': [
    'Column name referenced by expressions and table bindings.',
    'Nom de la colonne utilisé dans les formules et liaisons du tableau.',
  ],
  'OdaResultSetColumn.name': [
    'Column name referenced by expressions and table bindings.',
    'Nom de la colonne utilisé dans les formules et liaisons du tableau.',
  ],
  'DataSetParam.name': [
    'Name of the data set parameter corresponding to a `?` placeholder.',
    'Nom du paramètre correspondant à un `?` dans la requête.',
  ],
  'OdaDataSetParam.name': [
    'Name of the data set parameter corresponding to a `?` placeholder.',
    'Nom du paramètre correspondant à un `?` dans la requête.',
  ],
  'AggregationArgument.value': [
    'Formula passed as this aggregation argument. Click `fx` to build it.',
    'Formule transmise comme argument d’agrégation. Cliquez sur `fx`.',
  ],
  'SearchKey.expression': [
    'Value or formula searched in the target drill-through report.',
    'Valeur ou formule recherchée dans le rapport cible.',
  ],
  'UserProperty.name': [
    'Unique custom property name, without spaces.',
    'Nom unique de la propriété personnalisée, sans espaces.',
  ],
  'CustomColor.name': [
    'Unique name identifying this colour in the report palette.',
    'Nom unique qui identifie cette couleur dans la palette du rapport.',
  ],
  'CustomColor.color': [
    'Colour for this palette entry. Use the swatch or type hex such as `#1F2937`.',
    'Couleur de cette entrée. Utilisez le nuancier ou tapez un code hexadécimal comme `#1F2937`.',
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
    dimension: 'Type a length with its unit, such as `12pt` or `50%`. Leave empty to inherit.',
    color: 'Pick a swatch or type a hex code such as `#1F2937`.',
    boolean: 'Check to turn this option on. Leave unchecked to turn it off.',
    choice: 'Pick a value from the list. Leave empty to inherit from the style or parent.',
    expression: 'Type a formula or click `fx` to insert a column, parameter or function.',
    struct: 'Click **Add** to create an entry; use the pencil to edit or the trash to remove.',
    number: 'Type a number. Leave empty to inherit.',
    script: 'Type JavaScript code, or leave empty for no script.',
    string: 'Type a value, or leave empty to inherit from the element or style.',
  },
  fr: {
    dimension: 'Tapez une longueur avec son unité, comme `12pt` ou `50%`. Laissez vide pour hériter.',
    color: 'Utilisez le nuancier ou tapez un code hexadécimal comme `#1F2937`.',
    boolean: 'Cochez pour activer cette option. Sinon, elle reste désactivée.',
    choice: 'Choisissez une valeur dans la liste. Laissez vide pour hériter du style ou du parent.',
    expression: 'Tapez une formule ou cliquez sur `fx` pour insérer colonne, paramètre ou fonction.',
    struct: 'Cliquez sur **Ajouter** pour créer une entrée ; le crayon modifie, la corbeille supprime.',
    number: 'Tapez un nombre. Laissez vide pour hériter.',
    script: 'Tapez du code JavaScript, ou laissez vide pour aucun script.',
    string: 'Tapez une valeur, ou laissez vide pour hériter de l’élément ou du style.',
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
