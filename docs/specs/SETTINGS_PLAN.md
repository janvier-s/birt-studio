# Plan: all the settings

Status: **first part built on 2026-12-25**: search, reset of one setting and of one page, the tab Éditeur de code (without colours one by one, closing tags and Vim), accent, app font, radius, contrast, animations, background behind the page, preview, panels, and the toolbar entries of the code, visual, preview, layout menu and sidebar. Then: themes of the app and of the code (`web/src/lib/themes.ts`), and the quota of the subscriptions (`server/ai-quota.mjs`). The rest is a proposal. It replaces the decisions of [SETTINGS.md](SETTINGS.md), section "Every Oleafly setting, one by one". The new test is: can it work in BIRT Studio, with a real and visible effect?

Sources: the code of Oleafly at commit `a02c591` (list of sections, texts, defaults), and the code of BIRT Studio on 2026-12-25, with changes not committed yet. Another session was editing `web/src`: line numbers can have moved.

## 1. Summary

| Oleafly settings | Number | Where in this file |
|---|---|---|
| **Adopt** | **56** | Part 3 |
| **Already there** | **19** | Part 3, most of them marked "Done" |
| **Needs a feature first** | **77** | Part 5 |
| **Impossible or pointless** | **187** | Part 6 |
| **Found** | **339** | |

- **How they are counted:** one line of the Oleafly window is one setting, also when it holds two choices (light and dark). Lists such as the API keys count once. Choices kept outside the window (fast mode, float the chat...) are not counted. Another way of counting gives another total.
- "Adopt" sometimes means the same idea adapted: "Auto-close environments" becomes closing XML tags, "Background pattern" goes behind the page.
- Part 3 has 97 rows: 15 done and 82 to build, of which 24 are not in Oleafly. Part 4 adds 33 for BIRT and Axelor, of which 8 need the daemon. One row can hold several Oleafly settings.

**Four problems found in what exists today**, to fix in the first batch:

1. **Code text size has two rules for one key.** `lib/settings.ts:57` accepts 10 to 20 with 12 as default, `lib/code-font.ts:1` accepts 10 to 24 with 13. A size of 22 set in the code panel is "damaged" for the settings.
2. **Agent order and model order do nothing.** Their keys and functions exist, no component calls them.
3. **"Aperçu des données" has no effect for a real database.** The dialog always starts on Simulé there (`DataPreviewModal.tsx:58`). That is safe, but the setting does not say it.
4. **The expression dialog asks for another code theme** (`vs`, `vs-dark`), and Monaco has one theme for the whole page. The code panel may change colours while the dialog is open. Seen in the code, not tried.

## 2. Proposed window

As in Oleafly: pages on the left with a search field above them, tabs on top, groups with a small heading, one card per setting. Wider than today, 1080 x 760 instead of 860 x 640 (`SettingsDialog.tsx:32`), to leave room for a live preview on the right of the Apparence tabs. Under 830px of content, the preview goes above the settings.

| Page | Tabs | Groups | Live preview |
|---|---|---|---|
| **Général** | | Langue et démarrage, Prévenir, Réglages | |
| **Apparence** | Application | Thème, Texte, Formes | Small window with a bar, a button and a tree |
| | Éditeur de code | Texte, Couleurs, Affichage, Curseur, Saisie | Real Monaco editor with 12 lines of XML and a script |
| | Visuel | Page, Repères | Small page with a table |
| | Aperçu | Pages PDF, Page web | Small dark page |
| | Panneaux | Disposition | |
| **Rapports** | Rendu | Aperçu, Langue du rendu, Fichiers du moteur | |
| | Données | Aperçu des données | |
| | Édition | Nouveaux éléments, Enregistrement | |
| | Axelor | | |
| **IA** | Assistant, Agents, Outils, Utilisation | as today | |
| **Raccourcis** | Application, Éditeur | one group per panel | |
| **Journal** | | | |
| **À propos** | | | |

A page or tab appears when it has its first working setting. Later: **Extraits**, **Versions**, and the tab **Terminal** in Apparence.

## 3. Settings to build now

"Key" is the name in `localStorage`, without its prefix `birt-studio-`. On and off are stored as `on` and `off`, as today. Paths are in `web/src/` or `web/src/components/` unless they start with `server/`. BIRT files are in `daemon/src/birtstudio/`. Effort: S up to about 50 lines, M a few hundred, L more. Option names of Monaco were checked in the type file of 0.52.2, the version installed.

**To do first, once (M):**

- `lib/settings.ts`: add numbers with a range, colours and on/off next to `choice()` and `list()`. Give each setting its page, for the search and the reset.
- Move the remembered buttons (format, automatic render, dark pages, small pages, line wrap, code size, automatic apply) from `useState` to `useSetting`, with **the same keys**. Without this, the window and the bar show different values until a reload.
- One function that turns the settings into Monaco options, used at the 5 places that set them: `CodePanel.tsx:681`, `:713`, `CodeDiff.tsx:19`, `ExpressionDialog.tsx:411`, `monacoSetup.ts:68`.
- Apply theme, accent, radius and fonts in `main.tsx` before the first image, or the page flashes.
- Controls to add: slider, colour field, list with a search. `SegmentedControl`, `Switch` and `Select` exist.

### Every page

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Window | **Rechercher un réglage** | Trouve un réglage par son nom ou son aide. | Search field above the pages | Empty | none | Index of the labels and helps of `i18n.ts`, without accents. A result opens its page and tab, then scrolls to the row. New list of rows with their page in `SettingsDialog.tsx:17` | M | Search in settings |
|  | **Rétablir ce réglage** | Remet la valeur de départ. | Small arrow in the row, only when the value differs |  | none | `SettingRow.tsx:6` gets the setting name; new `resetSetting(name)` next to `lib/settings.ts:135` | S | Reset button on one setting |
|  | **Rétablir cette page** | Remet les valeurs de départ de cette page. | Button at the bottom of each page, with a dot when something differs |  | none | `resetSettings()` (`lib/settings.ts:135`) with a list of names. The one for all pages stays in Général | S | Reset one page to defaults (with a dot when changed) |

### Général

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Langue et démarrage | **Langue** | Langue de l’interface. Le rapport ne change pas. | Français, English | Browser language | `lang` | Exists: `SettingsDialog.tsx:64` | Done | Interface language |
|  | **Au démarrage** | Ce qui s’ouvre quand aucun rapport n’est déjà ouvert. | Dernier rapport, Fenêtre d’ouverture | Dernier rapport | `startup` | Exists: `SettingsDialog.tsx:65` | Done | Custom |
|  | **Dossiers de rapports** | Proposés dans la fenêtre d’ouverture, le premier d’abord. | List of paths | Folder of the daemon | `folders` | Exists: `SettingsDialog.tsx:93` | Done | Projects folder |
|  | **Rapports récents** | Nombre de rapports gardés dans la liste. | 5, 8, 15, 30 | 8 | `recent-max` | `slice(0, 8)` at `App.tsx:245` | S | Custom |
|  | **Vérifier l’orthographe** | Souligne les fautes dans les textes du rapport et dans le chat, avec les langues du navigateur. | Switch | On | `spellcheck` | `spellCheck` attribute on the two text fields of the canvas (`VisualBuilder.tsx:2712`, `:2755`) and on the chat field (`AiChatPanel.tsx:836`). Not on SQL, scripts or names | S | Spellcheck |
| Prévenir | **Me prévenir à la fin** | Notification quand un rendu long ou une réponse de l’IA se termine et que la fenêtre est cachée. | Jamais, IA, IA et rendus de plus de 10 s | Jamais | `notify` | Browser `Notification`, allowed on 127.0.0.1. Permission asked when switched on. End of render at `PreviewPanel.tsx:403` (`onState`), end of answer in `AiChatPanel.tsx`. Never shows data of the report | M | Notify me |
| Réglages | **Fichier de réglages** | Exporter, importer ou voir vos réglages. Sans mot de passe ni droits de l’IA. | Buttons Exporter, Importer, Voir |  | none | JSON of the keys of `SETTINGS` (`lib/settings.ts:67`), each checked by its `parse`. The AI permissions of `~/.birt-studio/settings.json` are left out: an imported file must not give an agent more rights. Report folders left out unless ticked, they are private paths | M | Settings file (export, import, view) |
|  | **Espace utilisé** | Place prise dans le navigateur : conversations, valeurs des paramètres, réglages. | Read-only list, with a button to clear each kind |  | none | Sum of the `birt-studio-*` keys. Conversations: `chat-history.ts:15`. Parameter values: `lib/preview.ts:7` | S | Storage usage |
|  | **Tout rétablir** | Garde les rapports récents, les tailles des panneaux et les modèles choisis. | Button with confirmation |  | none | Exists: `SettingsDialog.tsx:72` | Done | Custom |

### Apparence, onglet Application

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Thème | **Mode** | « Système » suit le réglage de l’ordinateur. | Système, Clair, Sombre | Système | `theme` | Exists: `SettingsDialog.tsx:146` | Done | Appearance (system, light, dark) |
|  | **Thème clair, thème sombre** | Un thème pour chaque mode. | Two rows of cards with a small picture | BIRT Studio | `theme-light`, `theme-dark` | Inline variables on `<html>`, next to `App.tsx:263`. All colours are variables (`index.css:19` to `:74`). Copy the palettes of Oleafly (`src/lib/theme-presets.ts`: 7 light, 11 dark) and map their names to ours. Success, warning and error colours need a contrast check in each | M | Theme (one for light, one for dark) |
|  | **Couleur d’accent** | Boutons, sélection et liens. | 6 swatches of Oleafly (bleu, vert, violet, rose, orange, sarcelle) and a free colour | Bleu `#195be3` | `accent` | Sets `--primary`, `--primary-foreground`, `--ring` and `--link` (`index.css:32` to `:35`, `:62`, `:63`). The canvas has its own copy: change `PAPER_THEME` too (`lib/canvas.ts:238`), or its selection stays blue. Text on the accent is black or white by contrast | M | Accent color |
|  | **Couleurs du thème** | Changer chaque couleur, pour le clair et le sombre. | Folded list of colours, with reset | Theme colours | `theme-colors` | Same variables as above. Warn when text and background are too close | M | Theme colors |
|  | **Exporter, importer un thème** | Partager un thème dans un fichier. | Two buttons |  | none | JSON with the colours, the radius and the fonts. Accept only colour values, as `theme-customization.ts` of Oleafly does | S | Theme export and import |
|  | **Contraste renforcé** | Bordures et textes secondaires plus marqués. | Système, Oui | Système | `contrast` | The rules exist for the system choice (`index.css:77`): repeat them under a class on `<html>` | S | Custom |
|  | **Style personnalisé** | Quelques règles CSS, pour l’application seulement. | Text field, with a mistake shown in place | Empty | `custom-css` | A `<style>` added to the page. Allow declarations only: no `url()`, `@import` or selector, like Oleafly. Last batch | M | Scoped CSS |
| Texte | **Police de l’application** | Menus, panneaux et fenêtres. | List with a search: Geist, police du système, polices de l’ordinateur | Geist | `app-font` | `--font-sans` (`index.css:119`), read by the whole page (`:139`). The installed fonts are already known: `lib/fonts.ts:8` | S | App font |
|  | **Taille du texte** | Agrandit les textes des menus, panneaux et boutons. | Slider 90 to 130 %, step 5 | 100 % | `app-font-size` | Multiplies `--text-ui`, `--text-dense`, `--text-detail` (`index.css:121` to `:123`), used about 200 times. About 13 sizes are written by hand (`text-[12px]`...): move them to the variables first. Heights are fixed at 28px, so 130 % is the limit | M | App font size |
| Formes | **Arrondi des angles** | Boutons, cartes et fenêtres. | Slider 0 to 16px | 7px | `radius` | `--radius-control`, `--radius-card`, `--radius-dialog` (`index.css:124` to `:126`), used 85 times. 17 plain `rounded` are fixed at 4px: replace them to follow | S | Corner radius |
|  | **Densité** | Espace entre les lignes et autour des boutons. | Compacte, Normale, Aérée | Normale | `density` | `--spacing` of Tailwind (0.25rem): every height and gap is computed from it (checked in the built CSS). Widths too, so test the dialogs. The folding of the bars counts 28px buttons (`ui/toolbar.tsx:14`): make it follow | M | Custom |
|  | **Fond derrière la page** | Autour de la page, dans le visuel et l’aperçu. | Uni, Points, Quadrillage | Uni | `desk-pattern` | `bg-desk` at `VisualBuilder.tsx:1389` and `PreviewPanel.tsx:679`: a CSS background picture on a new `desk` class | S | Background pattern |
|  | **Animations** | Couper les effets de mouvement. | Système, Réduites | Système | `motion` | Class on `<html>` that sets transitions and animations to 0 in `index.css`. Keep the spinner | S | Custom |

### Apparence, onglet Éditeur de code

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Texte | **Taille du texte** | XML, scripts, SQL et expressions. | Slider 10 to 24px | 13px | `code-font-size` | Exists as two buttons (`CodePanel.tsx:211`). **Two rules for one key today**: `lib/settings.ts:57` says 10 to 20 and 12, `lib/code-font.ts:1` says 10 to 24 and 13. Keep the second. Also `ExpressionDialog.tsx:413`, fixed at 13 | S | Editor font size |
|  | **Police du code** | Une police à largeur fixe est plus lisible. | List with a search: Geist Mono, Menlo, SF Mono, JetBrains Mono..., and the installed ones | Geist Mono | `code-font` | `fontFamily` (`monacoSetup.ts:72`), then `monaco.editor.remeasureFonts()` (`:89`). `ExpressionDialog.tsx:415` reads `--font-mono`: set the variable too | S | Editor font |
|  | **Utiliser la police de l’application** | Le code suit la police et la taille de l’application. | Switch | Off | `code-uses-app-font` | Same options, values taken from the Application tab. Disables the two rows above | S | Use the app font |
|  | **Graisse du code** | Traits plus ou moins épais. | Normal, Moyen, Demi-gras | Normal | `code-font-weight` | `fontWeight` | S | Custom |
|  | **Ligatures** | Dessine `!=` ou `=>` en un seul signe, si la police le permet. | Switch | Off | `code-ligatures` | `fontLigatures` | S | Custom |
|  | **Hauteur de ligne** | Espace entre les lignes. | Serrée 1,4 ; Normale 1,6 ; Large 2 ; or a number 1 to 3 | Normale | `code-line-height` | `lineHeight`: a pixel value today, computed at `lib/code-font.ts:10`. Replace the 21/13 ratio there | S | Line height |
|  | **Espacement des lettres** | Ajoute de l’espace entre les caractères. | Slider 0 to 4px, step 0.1 | 0 | `code-letter-spacing` | `letterSpacing` | S | Letter spacing |
| Couleurs | **Thème du code** | Un thème pour le mode clair, un pour le sombre. | Two lists: Comme l’application, GitHub, One Light, Dracula, Nord, Tokyo Night, Rosé Pine, Catppuccin, One Dark... | Comme l’application | `code-theme-light`, `code-theme-dark` | `defineTheme()` exists (`monacoSetup.ts:28`) with 10 colours per theme: export it and add palettes. Chosen at `CodePanel.tsx:134`. Monaco has one theme for all its editors: the expression dialog must use the same one (it asks for `vs`, `ExpressionDialog.tsx:398`) | M | Editor theme (one for light, one for dark) |
|  | **Couleurs du code** | Balises, attributs, textes, mots-clés, commentaires, fond. | Folded list of 10 colours per mode, with reset | Theme colours | `code-colors` | The 10 colours of `monacoSetup.ts:58` to `:65`, given again to `defineTheme()` | M | Editor colors |
|  | **Couleur du curseur** | Une couleur par mode. | Colour, or Celle du thème | Theme | `code-cursor-color` | Theme colour `editorCursor.foreground`, not set today (`monacoSetup.ts:45`) | S | Cursor color |
|  | **Paires de parenthèses en couleur** | Chaque niveau a sa couleur. | Switch | On | `code-bracket-colors` | `bracketPairColorization.enabled`. Scripts and SQL; little effect in the XML | S | Custom |
| Affichage | **Retour à la ligne** | Coupe les longues lignes au lieu de défiler. | Switch | On | `code-wrap` | Exists as a button (`CodePanel.tsx:209`): same key, read with `useSetting` | S | Wrap long lines |
|  | **Surligner la ligne active** | Teinte la ligne du curseur. | Non, Numéro, Ligne, Les deux | Ligne | `code-line-highlight` | `renderLineHighlight`. Not set today, so Monaco uses `line` | S | Highlight current line |
|  | **Numéros de ligne** | Dans la marge de gauche. | Oui, Relatifs, Non | Oui | `code-line-numbers` | `lineNumbers` (`CodePanel.tsx:681`) | S | Custom |
|  | **Balises ouvertes en haut** | Garde en haut les blocs qui contiennent la première ligne visible. | Switch | Off | `code-sticky-scroll` | `stickyScroll` (`monacoSetup.ts:78`), with `defaultModel: 'foldingProviderModel'` so that it follows the tags (the XML folding is at `:92`). The way it looks with BIRT XML was not tried | S | Sticky scroll |
|  | **Vue réduite** | Le fichier en petit, à droite. | Switch | Off | `code-minimap` | `minimap.enabled` (`monacoSetup.ts:71`) | S | Custom |
|  | **Guides d’indentation** | Lignes verticales sous chaque balise. | Switch | Off | `code-guides` | `guides.indentation` (`monacoSetup.ts:79`) | S | Custom |
|  | **Espaces visibles** | Montre les espaces et les tabulations. | Jamais, Sélection, Toujours | Sélection | `code-whitespace` | `renderWhitespace`: none, selection, all | S | Custom |
|  | **Flèches de repli** | Pour replier un bloc dans la marge. | Au survol, Toujours | Au survol | `code-folding-arrows` | `showFoldingControls`: mouseover, always | S | Custom |
| Curseur | **Forme du curseur** |  | Barre, Bloc, Souligné | Barre | `code-cursor-style` | `cursorStyle`: line, block, underline | S | Custom |
|  | **Épaisseur du curseur** | Pour la forme Barre. | 1, 2, 3px | 2px | `code-cursor-width` | `cursorWidth` | S | Cursor width |
|  | **Clignotement** |  | Normal, Doux, Fixe | Normal | `code-cursor-blink` | `cursorBlinking`: blink, smooth, solid | S | Cursor blinking |
| Saisie | **Taille de tabulation** | Espaces ajoutés par la touche Tab. | Slider 1 to 8 | 4 | `code-tab-size` | `tabSize`, only set for the XML (`CodePanel.tsx:681`). Add `detectIndentation: false`, or Monaco guesses from the file and the setting looks broken. BIRT keeps its own indentation when the XML is applied | S | Tab size |
|  | **Suggestions pendant la saisie** | Ctrl+Espace les ouvre toujours. | Switch | On | `code-autocomplete` | `quickSuggestions` and `suggestOnTriggerCharacters`. The tags come from `monacoSetup.ts:118` | S | Auto-complete |
|  | **Aperçu de la suggestion** | Montre en gris la suite choisie dans la liste. | Switch | Off | `code-suggest-preview` | `suggest.preview`. Different from Oleafly, which shows it without a list | S | Inline suggestion |
|  | **Fermer les parenthèses et guillemets** | Ajoute le signe fermant. | Switch | On | `code-auto-brackets` | `autoClosingBrackets` and `autoClosingQuotes`: languageDefined, never | S | Auto-close brackets |
|  | **Fermer les balises XML** | Ajoute `</label>` après `<label>`. | Switch | On | `code-auto-tags` | Monaco has nothing for XML: on `>` typed, insert the closing tag (`onDidType`, in `onMount`, `CodePanel.tsx:235`). Not inside CDATA or a comment | M | Auto-close environments |
|  | **Clavier** | Vim : commandes de l’éditeur Vim. | Standard, Vim | Standard | `code-keymap` | `monaco-vim` 0.4.4: MIT, 2.6 MB unpacked, accepts any Monaco. Loaded only when chosen. Conflicts to solve: `Escape` and `Tab` (`CodePanel.tsx:239` to `:254`) and `Cmd+F`. **No Emacs**: `monaco-emacs` has not changed since 2022 | M | Keybindings |
|  | **Appliquer le XML tout seul** | Après une pause, si le XML est correct. | Switch | On | `auto-apply` | Exists as a button (`CodePanel.tsx:150`) | S | Custom |
|  | **Pause avant d’appliquer** |  | 0,5 s, 1 s, 2 s, 5 s | 1 s | `auto-apply-delay` | `AUTO_APPLY_DELAY` (`lib/auto-apply.ts:2`), used at `CodePanel.tsx:193` | S | Custom |

### Apparence, onglet Panneaux

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Disposition | **Panneaux à l’ouverture** | Ceux qui s’affichent au démarrage. | Comme la dernière fois, or one of the 5 layouts | Comme la dernière fois | `start-layout` | Read before `readPanels` (`App.tsx:205`), with the `PRESETS` of `App.tsx:84` | S | Open projects in (layout) |
|  | **Barre latérale à l’ouverture** | Structure, données et ressources. | Ouverte, Fermée, Comme la dernière fois | Ouverte | `start-sidebar` | `useState(true)` at `App.tsx:193`: today it is never remembered | S | Show file tree on open |
|  | **Sections de la barre latérale** | Celles qui sont ouvertes. | Checkboxes: Structure, Données, Ressources | Structure | `sidebar-sections` | Exists, remembered (`VisualBuilder.tsx:189`) | S | Custom |
|  | **Propriétés à l’ouverture** | Le panneau du bas. | Ouvertes, Fermées, Comme la dernière fois | Comme la dernière fois | `start-properties` | `VisualBuilder.tsx:436` | S | Custom |
|  | **Rétablir les tailles** | Largeurs et hauteurs des panneaux. | Button |  | none | Removes `panel-weights` (`App.tsx:97`), `sidebar-width`, `properties-height` (`VisualBuilder.tsx:114`) and `sidebar-shares`, and resets the states | S | Custom |

### Apparence, onglet Aperçu

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Pages PDF | **Pages sombres** | « Comme l’application » : sombres quand l’application est sombre. | Non, Oui, Comme l’application | Non | `pdf-dark` | Exists as on or off (`PreviewPanel.tsx:133`). Add the value `follow`, keep `on` and `off`. The button in the bar then sets `on` or `off`. Small pages too (`PdfThumbnails.tsx:111`) | S | PDF dark mode, Match app theme |
|  | **Couleurs des pages sombres** | Le fichier PDF ne change pas. | Two colours: page, texte ; button Inverser | Inverser (as today) | `pdf-dark-page`, `pdf-dark-text` | `pageColors: { background, foreground }` of `page.render()` (`PdfViewer.tsx:339`, `PdfThumbnails.tsx:86`), present in pdf.js 6.5.438, instead of the CSS filter (`PdfViewer.tsx:413`). It probably recolours pictures and coloured cells too: try it on a real invoice first | M | Dark page colors |
|  | **Zoom à l’ouverture** |  | Dernier utilisé, Largeur, Page entière, 100 % | Dernier utilisé | `pdf-start-zoom` | `savedZoom()` (`PdfViewer.tsx:24`) | S | Custom |
|  | **Miniatures** | Les petites pages à gauche. | Switch | Off | `pdf-thumbs` | Exists as a button (`PreviewPanel.tsx:409`) | S | Custom |
| Page web | **Page web sombre** | Assombrit l’aperçu HTML. Le fichier ne change pas. | Non, Oui, Comme l’application | Non | `html-dark` | Same CSS filter on the frame (`PreviewPanel.tsx:714`), pictures turned back inside it | S | Web page dark mode |

### Raccourcis

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Application, Visuel, Code, Aperçu | **Liste des raccourcis** | Tous les raccourcis du clavier, par panneau. | Read-only list |  | none | There is no single list: keys are in `App.tsx:453`, `VisualBuilder.tsx:1063`, `CodeMenu.tsx:58` and `PreviewPanel.tsx:479`. New `lib/shortcuts.ts` read by all four, so that the page never lies | M | Shortcut list |
|  | **Rechercher** | Par action ou par touche. | Search field | Empty | none | Same search as the window | S | Search in shortcuts |
|  | **Changer un raccourci** | Cliquer, puis taper les touches. | Record button on each row | Default keys | `shortcuts` | Needs the list above. Refuse the keys of the browser (`Cmd+W`, `Cmd+T`, `Cmd+N`) and warn about a key already used | L | Change an application shortcut |
|  | **Changer une touche de l’éditeur** | Dupliquer une ligne, commenter, ajouter un curseur... | Record button on each row | Default keys | `code-shortcuts` | `monaco.editor.addKeybindingRules()` exists in 0.52.2 | M | Change an editor key |
|  | **Rétablir un raccourci** |  | Arrow on each changed row |  | none | Same button as the other settings | S | Reset a shortcut |

### Journal

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
|  | **Journal** | Erreurs et rendus depuis l’ouverture de la page. | List, newest first, details on click |  | none | New `lib/log.ts` that keeps the last 300 events in memory: failed calls (`api.ts`), renders (`PreviewPanel.tsx`), messages of `setErrorMsg` (`App.tsx`). The logs of the server and of the daemon would need a route | M | Custom |
|  | **Rechercher dans le journal** |  | Search field | Empty | none | Filter of the list | S | Search in the logs |
|  | **Niveau** |  | Tout, Avertissements, Erreurs | Tout | `log-level` | Filter of the list | S | Level |
|  | **Exporter le journal** | Sans chemin, SQL, adresse ni valeur. | Button, with the text shown before saving |  | none | Mask first: the server already has `maskSecrets` (`server/ai-permissions.mjs`), to be copied for the browser | M | Export the logs |
|  | **Vider** |  | Button |  | none | Clears the list | S | Clear the logs |

### À propos

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
|  | **Version** | Version, commit et version de BIRT. | Button Copier les informations |  | none | Exists: `SettingsDialog.tsx:166` | Done | Version and Copy Info |
|  | **Code source, licence et crédits** |  | Link and folded texts |  | none | Exists: `SettingsDialog.tsx:175` | Done | License, View source |
|  | **Guide d’utilisation** |  | Link |  | none | `sourceUrl()` (`lib/about.ts:22`) and `docs/USER_GUIDE.md`. Planned before, missing in the window built today | S | Documentation |
|  | **Nouveautés** | Les derniers changements. | Link |  | none | Link to the commits of the repository. No change log exists yet | S | What's new |
|  | **Signaler un problème** | Ouvre une demande GitHub avec les versions remplies. | Link |  | none | Address of a new issue with the three lines of `aboutText()`. Public: nothing about the report is added | S | Report a crash |

### IA, onglet Assistant

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
|  | **Instructions** | Ajoutées à chaque demande. Sans mot de passe. | Text, 4000 characters | Empty | server file | Exists: `AiSection.tsx:69` | Done | Custom instructions |
|  | **Droits de l’IA** | Lecture seule, demander, ou appliquer. | Three choices | Demander | `settings.json`, `reportLevel` | Exists: `AiSection.tsx:83` | Done | Approval mode |
|  | **Joindre la sélection** | L’élément choisi part avec chaque message. | Switch | Off | `ai-join-selection` | Exists: `AiSection.tsx:84` | Done | Custom |
|  | **Garder les conversations** |  | Switch | On | `ai-keep-history` | Exists: `AiSection.tsx:85` | Done | Custom |
|  | **Durée de conservation** | Les conversations épinglées restent. | 7 jours, 30 jours, 90 jours, Toujours | Toujours | `ai-history-days` | `prune()` (`chat-history.ts:24`) keeps 60 conversations and 2 MB, by number only: add the date | S | Custom |
|  | **Envoyer avec** | L’autre touche va à la ligne. | Entrée, Cmd+Entrée | Entrée | `ai-send-key` | `AiChatPanel.tsx:864` | S | Custom |
|  | **Mode développeur** | L’IA peut changer le code de BIRT Studio. | Switch | Off | `settings.json`, `appMode` | Exists: `AiSection.tsx:104` | Done | Custom |

### IA, onglets Agents, Outils et Utilisation

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Agents | **Agents** | État, tester, se connecter, afficher, modèles favoris. | One card per agent |  | `ai-hidden-agents`, `ai-favorites` | Exists: `AiSection.tsx:121` | Done | Agent list, place and state, Sign in, Test, Show in the model picker, Favorite models, Filter models, Default chat model and effort |
|  | **Ordre des agents** | L’ordre du menu du chat. | Arrows on each card | Default order | `ai-agent-order` | The key and `orderAgents()` exist (`settings.ts:76`, `ai-models.ts:59`) but **nothing uses them**: call it at `AgentPicker.tsx:146` | S | Order of the agents |
|  | **Ordre des modèles** |  | Recommandé, Par nom | Recommandé | `ai-model-sort` | Same case: `sortModels()` (`ai-models.ts:99`) is not used. Call it at `AgentPicker.tsx:80` | S | Custom |
|  | **Oublier les choix** | Modèle, effort et mode gardés pour cet agent. | Button on each card |  | none | Removes `ai-model:*` and `ai-effort:*` (`AiChatPanel.tsx:394`) | S | Remembered choices (forget) |
|  | **Version** |  | Text on each card |  | none | Server: `--version` of each CLI, with the 8 s limit of `server/index.mjs:208`, added to the answer at `:1041` | S | Version of the agent |
|  | **Emplacement du programme** | Seulement si l’agent n’est pas trouvé. | Path, buttons Vérifier and Automatique | Automatique | `settings.json`, new part | Server: today only a `BIRT_CLI_...` variable (`server/index.mjs:81`). A program that will be run: only in the server file, set by the signed-in page, never by an import | M | Program (choose, test, automatic) |
|  | **Arrêter un agent silencieux** | S’il n’envoie plus rien. | Jamais, 5, 10, 20 min | Jamais | `settings.json`, new part | Server: a timer around `spawn` (`server/index.mjs:611`), stopped while a question waits for the user | M | Stop a silent agent after |
| Outils | **Accès des agents externes** | Agents lancés hors de BIRT Studio. | **Aucun**, Lecture seule, Demander, Appliquer | Lecture seule | `settings.json`, `externalLevel` | Exists with three levels (`AiSection.tsx:230`). Add `none` to `LEVELS` for this one only (`server/studio-home.mjs:12`), refused by the server | S | MCP read-only and approval policy, Enable MCP server |
|  | **Commande de connexion** | À coller dans l’autre application. | Button Copier |  | none | Exists: `AiSection.tsx:221` | Done | MCP connection help |
| Utilisation | **Utilisation** | Messages et changements par agent. | Table |  | none | Exists: `AiSection.tsx:235` | Done | Custom |

## 4. Custom settings for BIRT and Axelor

None of them is in Oleafly. **Daemon** in the column "How" means Java work and a restart of the engine. Settings obeyed by the server go in `~/.birt-studio/settings.json`, **outside its `ai` part**: that part refuses unknown names and falls back to read-only (`server/studio-home.mjs:59`).

### Rapports, onglet Rendu

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Aperçu | **Format de l’aperçu** | Format au démarrage. | PDF, HTML, Dernier utilisé | Dernier utilisé | `preview-format-start` | `App.tsx:178`. The last one is already kept in `preview-format` | S | Custom |
|  | **Rendu automatique** | Après chaque changement du rapport. | Switch | On | `auto-render` | Exists as a button (`App.tsx:179`) | S | Custom |
|  | **Pause avant le rendu** | Plus long : moins de rendus pour un gros rapport. | 0,2 s, 1 s, 3 s | 0,2 s | `render-delay` | The 200 ms of `PreviewPanel.tsx:270` | S | Custom |
|  | **Se souvenir de l’accord pour la base** | Ne redemande pas pour un rapport déjà accepté, avec la même base. | Switch | Off | `db-agreed` | `agreed` (`lib/database.ts:28`) is lost at each reload. Keep a hash of each entry, not the address. Queries that change the database still ask every time | S | Custom |
|  | **Nom du fichier téléchargé** |  | Nom du rapport, Nom et date | Nom du rapport | `download-name` | `PreviewPanel.tsx:385` and `:392` | S | Custom |
| Langue du rendu (moteur) | **Langue du rapport** | Dates, nombres et traductions, comme pour un lecteur. | Celle du moteur, Français, English, Deutsch... | Celle du moteur | `render-locale` | **Daemon**: `task.setLocale()` before the render (`BirtDaemon.java:2390`). The method is in the BIRT 4.26 engine. Sent by `api.ts:295`. The list exists: `lib/value-format.ts:39` | S | Custom |
|  | **Fuseau horaire** |  | Celui de l’ordinateur, Europe/Paris, UTC... | Celui de l’ordinateur | `render-timezone` | **Daemon**: `task.setTimeZone()`, same place | S | Custom |
|  | **Coupure des mots comme Axelor** | Pour des pages qui se coupent au même endroit. | Switch | Off | `pdf-wordbreak` | **Daemon**: `PDFRenderOption` with `PDF_WORDBREAK` (`BirtDaemon.java:2417`), set to true by Axelor (spec A11) | S | Custom |
|  | **Nombre de pages de l’aperçu** | Plus rapide pour un long rapport. Le téléchargement a toutes les pages. | Toutes, 5, 20, 50 | Toutes | `render-page-limit` | **Daemon**: `PDF_PAGE_LIMIT` exists in the engine. Its real effect was not tried. The download must render again without the limit | M | Custom |
|  | **Arrêter un script après** |  | 10, 60, 300 s | 60 s | server file | **Daemon**: `BIRT_SCRIPT_SECONDS`, read once at start (`ScriptLimit.java:18`): send it with each render instead | S | Custom |
| Fichiers du moteur | **Dossier de polices** | Polices ajoutées pour le PDF, par exemple celles d’Axelor. | Path, list of the fonts found | None | server file | **Daemon**: `FontService.java:27` has a fixed list of system folders. `fonts/axelor-dejavu` is in the project but not in that list | M | Custom |
|  | **Pilotes de base de données** | Ceux que le moteur a trouvés. | Read-only list and the folder |  | none | `/api/data/drivers` already answers both (`DataService.java:552`). Another folder needs a change of `start-daemon.sh:30` | S | Custom |

### Rapports, onglet Données

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Aperçu des données | **Aperçu sans base de données** | Fichiers, scripts et base d’exemple. | Auto, Direct, Simulé | Auto | `data-preview-mode` | Exists: `SettingsDialog.tsx:67`. Its label must change: **it has no effect for a real database**, see the next row | S | Custom |
|  | **Aperçu avec une base de données** | « Direct » lit la base dès l’ouverture. | Simulé, Direct | Simulé | `data-preview-database` | `DataPreviewModal.tsx:58` always starts on `mock` when there is a database | S | Custom |
|  | **Lignes affichées** |  | 10, 25, 50, 100, 250, 500 | 25 | `data-preview-rows` | `DataPreviewModal.tsx:59` and the list at `:175`. The daemon accepts 500 at most (`DataService.java:572`) | S | Custom |
|  | **Valeurs vides** |  | null, tiret, rien | null | `data-null` | `DataPreviewModal.tsx:340` | S | Custom |
|  | **Lignes simulées** |  | 5, 15, 50 | 15 | `data-mock-rows` | **Daemon**: 15 at most (`DataService.java:837`) | S | Custom |

### Rapports, onglet Édition

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Nouveaux éléments | **Tableau inséré** | Colonnes d’un nouveau tableau. | Slider 1 to 12 | 3 | `new-table-cols` | The route accepts `cols` (`BirtDaemon.java:1647`, `api.ts:123`). Pass it in `handleAddElement` (`App.tsx:583`) | S | Custom |
|  | **Grille insérée** | Colonnes et lignes d’une nouvelle grille. | Two sliders 1 to 12 | 2 x 2 | `new-grid` | Same, `cols` and `rows` (`BirtDaemon.java:1641`) | S | Custom |
|  | **Unité des largeurs** | Pour une colonne sans largeur que l’on redimensionne. | px, mm, cm, in, pt | px | `size-unit` | `lib/canvas.ts:118` and `:341` write pixels. The factors are at `:74`. A width already set keeps its unit | S | Custom |
|  | **Langue des formats** | Dates et nombres choisis dans les listes de formats. | Celle de l’interface, Français, English... | Celle de l’interface | `format-locale` | `ValueFormatField.tsx:54` uses `formatLocale` (`lib/data-text.ts:27`, `:57`) | S | Custom |
|  | **Police et taille des nouveaux textes** |  | Celles du rapport, or a font and a size | Celles du rapport | `new-text-style` | **Daemon**: must be set in the same command as the insertion, or undo takes two steps | M | Custom |
| Enregistrement | **Version du fichier** | Un BIRT plus ancien refuse un fichier trop récent. | Demander, Garder si possible | Demander | `save-version` | When `need.keepable` is true, save again with `keep` instead of asking (`App.tsx:850`). When it is not, the question stays. Useful for Axelor servers that run an older BIRT | S | Custom |

### Rapports, onglet Axelor

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
|  | **Se comporter comme Axelor** | Règle d’un coup la langue, le fuseau, la coupure des mots et la version du fichier. | Button, showing what will change |  | none | Sets the rows above. After the daemon batch | S | Custom |
|  | **Règles Axelor pour l’IA** | Ajoute aux demandes ce qu’Axelor attend : paramètres de connexion, traductions, images, polices. | Switch | Off | `settings.json`, new part | Server: a fixed text next to the instructions (`server/index.mjs:988`). The words of the `/axelor` command exist (`i18n.ts:1046`) | S | Custom |
|  | **Fonctions d’Axelor** | Dans la liste des expressions. | Afficher, Masquer | Afficher | `axelor-functions` | `axelorOnly` is already marked (`ExpressionDialog.tsx:273`) | S | Custom |

### Apparence, onglet Visuel

| Group | French label | Help text | Control | Default | Key | How | Effort | Oleafly setting |
|---|---|---|---|---|---|---|---|---|
| Page | **Zoom à l’ouverture** |  | Dernier utilisé, Largeur, 75 %, 100 % | Dernier utilisé | `canvas-start-zoom` | `getInitialZoom()` (`VisualBuilder.tsx:201`) | S | Custom |
|  | **Agrandir au-delà de 100 %** | En mode Largeur, remplit un grand écran. | Switch | Off | `canvas-fit-larger` | The `Math.min(1, ...)` of `VisualBuilder.tsx:904` | S | Custom |
|  | **Marges réelles** | Sinon, au moins 16 px pour cliquer. | Switch | Off | `canvas-real-margins` | `pageMargin` (`VisualBuilder.tsx:907`) | S | Custom |
| Repères | **Contours des cellules** | Pointillés des tableaux et des grilles. | Toujours, Au survol, Jamais | Toujours | `canvas-outlines` | `VisualBuilder.tsx:2531` and `:2635`. The borders of the report stay. Keep empty cells visible, or nothing can be dropped there | S | Custom |
|  | **Noms des blocs** | Le nom posé sur le bord des tableaux et des grilles. | Toujours, Au survol | Toujours | `canvas-block-names` | `VisualBuilder.tsx:2641`. The button **Données et groupes** sits there: it must stay reachable | S | Custom |
|  | **Éléments masqués** | Ceux que le rapport n’imprime pas. | Estompés, Cachés, Normaux | Estompés | `canvas-hidden` | `opacity-40` at `VisualBuilder.tsx:2289`, `:2462`, `:2565`. Still in the structure | S | Custom |
|  | **Numéros des éléments** | Le `#12` dans la structure et le visuel. | Switch | On | `show-ids` | `VisualBuilder.tsx:1989`, `:1398`, `:2647`. An element without a name keeps it (`lib/element-name.ts:25`) | S | Custom |

### Useful for Axelor, but a small feature is missing

| French label | What it does | Control | What is missing | Effort |
|---|---|---|---|---|
| **Contrôles Axelor** | Avertit : mot de passe ou utilisateur rempli par défaut, adresse de base différente de celle attendue par Axelor, police absente, version trop récente | Switch per rule | A list of checks. `CheckCredentialsInRptdesign` of Axelor gives the first ones (spec A12) | M |
| **Règle de nom** | Avertit quand un nom ne suit pas la règle, par exemple `lbl_...` | Pattern per kind of element | A check at insertion and rename, and the rule used at the client | M |
| **Connexions aux bases** | Noms, adresses et pilotes. Mot de passe demandé à chaque session, jamais gardé | List | **Daemon**: connection profiles (Milestone 2C) | L |
| **Images et traductions d’Axelor** | Remplace les images et les traductions pendant l’aperçu | Switch | **Daemon**: replacements for `ImageTool` and `I18n` (spec A3) | L |
| **Format des nouveaux rapports** | A4, orientation, marges, unité, police, langue | Form | New report (backlog) | M |
| **Jeux de valeurs** | Le jeu de paramètres utilisé à l’ouverture | List | Test value sets (backlog) | S |
| **Enregistrement automatique** | Enregistre après une pause | Off, 1, 5 min | A decision: the rule in [TOOLBARS.md](TOOLBARS.md) says that only **Enregistrer** writes the file. Versions first | M |

**Never a setting:** the question before SQL that changes the database, and the question before a file is replaced. No password or key is kept in the browser.

## 5. Needs a feature first

| Settings | Number | Missing feature | Size of the feature |
|---|---|---|---|
| *General*: Preflight hints in the editor | 1 | Pre-delivery check (backlog). See also the Axelor checks in part 4 | L |
| *General*: Enable tour guides, One switch per tour, Dismiss all tours. *Help*: Start tour | 4 | A guided tour of the app (backlog, small learning aids) | M |
| *General, System*: Finder Quick Actions, File Explorer menu, Dolphin menu, Nemo menu, GNOME Files menu, Open With for folders, Default app for .tex, Default app for .typ, Default app for .md, Default app for Quarto files. *Appearance, App*: App icon. *Help*: Check for updates | 12 | An installed app (roadmap Phase 4). The file choice would be for `.rptdesign` only | L |
| *General, System*: Terminal command | 1 | A `birt-studio` command (backlog, command line checks) | M |
| *Appearance, App*: Comment highlight color. *Appearance, PDF Preview*: PDF review | 2 | Annotations ([ANNOTATIONS.md](ANNOTATIONS.md)) | L |
| *Appearance, Editor*: When a file moves. *Appearance, Project*: Show files as, Hide files from file tree | 3 | Report files in the sidebar, with rename and move (backlog) | M |
| *Appearance, Terminal*: Terminal font size, Terminal font, Regular font weight, Bold font weight, Cursor style, Blink cursor, Start shell with project, Shell, Shell path, Scrollback, Copy on select, Use Option as Meta, Shift+Enter, Ask before closing a busy terminal, Open folders in, Color theme, Terminal colors | 17 | The terminal drawer ([TERMINAL.md](TERMINAL.md)). Its tab **Terminal** then goes in Apparence | M |
| *Appearance, PDF Preview*: Preview PDF on hover. *Appearance, Project*: Default home view | 2 | A report library with pictures (backlog, report library) | L |
| *Appearance, Project*: Zen mode, Go full screen, Zen mode, Show the PDF when you compile | 2 | Focus mode (backlog, more room to work) | S |
| *Snippets*: Snippet library, In the completion list, Tab expands a trigger, Expand as you type, Show a hint while typing | 5 | Snippets in the code editors (Axelor spec 13). Monaco can already insert them; the library and its editor are missing | M |
| *Data Storage*: Save a checkpoint after each successful compile, Show a notice when a checkpoint cannot be saved | 2 | Versions kept after each good render (roadmap Phase 3) | L |
| *AI, CLI agents*: Check for agent updates automatically, Update an agent, Install an agent | 3 | Agent setup: newest version of each CLI, and its official install command to copy | M |
| *AI, CLI agents*: Load my Claude Code MCP servers. *AI, MCP*: Assistant MCP servers, Import MCP servers | 3 | Other tools for the chat. Today each agent gets only the tools of BIRT Studio, on purpose ([PERMISSIONS.md](PERMISSIONS.md)): needs a safety decision | L |
| *AI, Providers and keys*: Saved tool approvals. *AI, Instructions*: Allow PDF page capture for AI. *AI, Tools*: Assistant tools (switch per tool) | 3 | Finer AI permissions: saved answers, tools by group, and pages the AI may see | M |
| *AI, Providers and keys*: AI budget | 1 | Real cost or tokens per answer. The Utilisation tab only counts messages and changes | M |
| *AI, Instructions*: Saved instructions. *AI, Personas*: Personas, Suggested personas | 3 | Saved requests, or named sets of instructions chosen in the chat | M |
| *AI, Instructions*: Show reasoning summaries | 1 | Steps and reasoning of the agent shown in the chat (backlog, readable AI answers) | M |
| *AI, Instructions*: Steps per turn, Output tokens per reply, Tokens per turn | 3 | A limit that each CLI accepts. Not checked for the 8 agents | M |
| *AI, Dictation*: Dictation model, Language, Microphone, Enter while dictating, Hold to record | 5 | Voice input in the chat | L |
| *Downloads*: Fonts | 1 | A fonts folder read by the daemon, see part 4 | M |
| *Downloads*: Templates | 1 | New report from a layout (backlog, new report) | M |
| *Experimentation*: AI completions. *AI, Instructions*: AI completion model | 2 | Text suggested by AI while typing. Not planned | L |
| **Total** | **77** | | |

## 6. Not possible or pointless here

| Settings | Number | Reason |
|---|---|---|
| *General*: Spelling dictionary, Grammar and style, English dialect, Regionalism, Word choice. *Dictionary*: Global words, Project words, Grammar rules turned off, Dismissed findings, Rules the academic profile keeps off | 10 | Oleafly ships its own dictionaries and an English grammar checker. The browser spell checker, adopted above, uses its own languages and words |
| *General*: Offline mode | 1 | BIRT Studio downloads no packages |
| *Appearance, App*: Dock placement | 1 | There is no home screen dock |
| *Appearance, App*: Zoom of the whole app | 1 | The zoom of the browser (`Cmd` and `+`) does it, and remembers it. Doing it again in CSS would disturb the clicks computed in the canvas and the PDF |
| *Appearance, Editor*: CJK font | 1 | The browser already picks another font for missing characters |
| *Appearance, Editor*: Cursor height | 1 | Monaco 0.52.2 has no such option (checked in its type file) |
| *Appearance, Editor*: Auto-close math, Brace subscripts and superscripts, Keep operators in scripts, Math preview | 4 | Equations only |
| *Appearance, Editor*: Collaborator names. *Collaboration*: Servers, Sign in, Devices, Email me, project shared, Email me, mention, Connection test, Server management | 8 | One person, one computer |
| *Appearance, Editor*: Code and Visual switch, Stay in Visual mode | 2 | Code and visual are two panels that can both stay open |
| *Appearance, Editor*: Typst format on save, Typst formatter line width, Typst formatter indent, Typst parameter name hints, Typst lint checks | 5 | Typst only. BIRT writes the XML again with its own indentation at each apply |
| *Appearance, Visual mode*: Typeface, Visual mode font, Text size, Line height, Paragraph spacing, Paragraph indent, Text alignment, Heading typeface, Heading font, Heading size, Heading color, Text width, Use for Markdown too | 13 | The canvas must show the real fonts, sizes and colours of the report. The Visuel tab has its own settings instead (part 4) |
| *Appearance, Notes*: Typeface, Note font, Note text size, Note line height, Paragraph spacing, Heading typeface, Heading font, Heading size, Title size, Note width, Note info, Task checkboxes, Show word count, Check spelling in notes, Replace as you type, Keep undo after closing, Load X posts automatically, TikZ preamble, Code font, Code block colors, Note accent color, Callout style, Date and field chips, Images from the web, Daily notes, Weekly notes, Monthly notes, Week starts on | 28 | BIRT Studio has no notes |
| *Data Storage*: Recycle Bin, Delete all projects | 2 | BIRT Studio never deletes a report |
| *Data Storage*: Cloud provider, Sync on this computer, Sync automatically, Computer name, Projects in cloud sync, Disconnect, Back up automatically, How often, Backups to keep, Include projects | 10 | Reports can hold client data: no copy on an outside service |
| *AI, CLI agents*: Context window, Auto-compact | 2 | Each message starts a new run of the agent, so there is no long session to shorten |
| *AI, CLI agents*: Keep Oleafly responsive | 1 | Possible, but nobody could see the effect |
| *AI, CLI agents*: ACP bridge, Find more agents, Register a custom agent, Use ACP v2, Use my Oleafly API key, Hermes profile, Tool Gateway | 7 | BIRT Studio starts 8 known CLIs directly and does not use this protocol |
| *AI, Providers and keys*: API key of each provider, Model list of each provider, Add custom provider, Base URL, Send reasoning effort, Ollama host. *Integrations*: Web search provider, Web search keys | 8 | Sign-in stays inside each CLI, and BIRT Studio keeps no key (project rule) |
| *AI, Providers and keys*: Approval rules file | 1 | A text file of rules is replaced by the three permission levels |
| *AI, Skills*: Switch per skill, All projects or this project, Create a skill, Add a skill folder, Domain shelf, Share skills with other agents | 6 | Skills are managed in each agent. Sharing them would change the folders of other programs |
| *AI, MCP*: Official MCP registry | 1 | Installing unknown programs is a risk |
| *AI, Tools*: Model for Tools, Mathpix App ID, Mathpix App key | 3 | Equations and scanned papers |
| *AI, Computer Use*: Install Cua Driver, macOS permissions, GNOME helper, Connect Cua Spaces, Allow changes, Share my agent sign-ins, Let agents use desktop apps, Allowed apps, Allowed websites, Use my signed-in browser, Scripted control, Ask before each action | 12 | Lets an AI control other programs: a large risk with no use for reports |
| *Research*: Keep the computer awake, Allow network, Default time budget, MCP servers tasks can use, Background tasks, Start the helper when you sign in, Compute targets, Sandbox | 8 | No task runs in the background |
| *Engines*: Default compile engine, TeX distributions, TeX folder, TinyTeX, Packages, Tagged export, Typst versions, Try a newer version, Markdown compiler, Quarto, Calepin, Languages | 12 | One engine, BIRT, with its version in **À propos**. Accessible PDF is a property of the report, not of the app |
| *Downloads*: Spelling dictionaries, Where downloads come from, Mirror address, TeX package repository | 4 | BIRT Studio downloads nothing |
| *Integrations*: MCP port and restart, MCP bearer token | 2 | An outside agent starts the MCP program itself. The key is made new at each start and never shown |
| *Integrations*: Git accounts, Git access token, Git certificate, Initialise Git for every project | 4 | BIRT Studio does not use Git accounts |
| *Integrations*: Overleaf sign-ins, Overleaf cookies, Overleaf Git token, Overleaf, when you delete a file, alphaXiv key, Zotero on this computer, Zotero account, Zotero libraries, OpenAlex key and email, Semantic Scholar key, Serper key | 11 | Research papers only |
| *Shortcuts*: Quick capture from anywhere, Keep quick capture ready | 2 | Notes only |
| *Experimentation*: LaTeX tools, PhiTeX engine, Notes, Live editing with Overleaf, Research tasks | 5 | None of these exists here |
| *Logs*: Open the logs folder | 1 | A web page cannot open a folder, and the journal proposed is kept in memory |
| *Developer*: Clear projects, Replay first run, Reset and seed, Reset UI state, Seed research corpus | 5 | For the developers of Oleafly |
| *Help*: Discord, X account, Star on GitHub, Learn, Cite Oleafly | 5 | Community of Oleafly. Oleafly is credited in **Crédits** |
| **Total** | **187** | |

## 7. Settings shortcuts in the pane toolbars

In Oleafly, a gear in the bar of each pane opens the settings on the page of that pane. BIRT Studio has one such entry, in the chat. The code needs one function, `openSettings(page, tab, setting?)`, next to `App.tsx:150`: today `setSettingsPage` knows the page but not the tab, and `AiSection` keeps its tab to itself (`AiSection.tsx:23`).

| BIRT Studio pane | Entry to add | Opens | In Oleafly |
|---|---|---|---|
| Top bar | Gear, exists (`App.tsx:1080`) | Last page used | Gear in the window controls and in the home dock: last page used |
| Top bar, menu of **Rendre** (`App.tsx:1054`) | **Réglages du rendu** | Rapports, Rendu | None for the build menu. The setup offers after a failed build open Engines |
| Top bar, menu of the layouts (`App.tsx:915`) | **Réglages des panneaux** | Apparence, Panneaux | None |
| Structure (`VisualBuilder.tsx:1151`) | **Réglages de la barre latérale** | Apparence, Panneaux | None found in the file tree |
| Données (`VisualBuilder.tsx:1214`) | **Réglages des données** | Rapports, Données | None |
| Code (`CodePanel.tsx:490`) | **Réglages de l’éditeur**, always in the "..." menu. It is empty in a wide panel today | Apparence, Éditeur de code | Gear of the editor: Appearance, Editor |
| Visuel (`VisualBuilder.tsx:1279`) | **Réglages du visuel**, in the "..." menu | Apparence, Visuel | The same gear opens Appearance, Visual mode when that mode is on |
| Propriétés (`RomInspector.tsx:211`) | **Réglages d’édition** | Rapports, Édition | No such pane |
| Aperçu (`PreviewPanel.tsx:408`) | **Réglages de l’aperçu**, last in the "..." menu | Apparence, Aperçu | Gear of the PDF, also in its own window: Appearance, PDF Preview |
| Chat IA (`AiChatPanel.tsx:591`) | Exists | IA, Assistant | Assistant menu: AI |
| Chat IA, menu of the agents (`AgentPicker.tsx`) | **Gérer les agents** | IA, Agents | Model menu: AI. Agent card: AI, CLI agents, on that agent |
| Chat IA, level of rights | **Droits de l’IA** | IA, Assistant, on that row | Approvals: AI, on Tool approvals |

**All the entries found in Oleafly**, grouped:

- **Appearance:** editor gear (Editor or Visual mode), PDF gear in the preview, in a PDF file and in the separate window (PDF Preview), terminal menu (Terminal), notes (Notes), command for the look of Visual mode (Visual mode), quick commands (Appearance).
- **General:** spelling in the status line, one quick command.
- **AI:** assistant menu, approvals (Tool approvals), MCP (MCP), skills (Skills), tools (Tools), agent menu and card (CLI agents), dictation button (Dictation), saved instructions in the inline edit (Instructions), notes and template chats, tools bar, desktop apps in a research task (Computer Use).
- **Integrations:** Git menu, repository import (Git hosting), MCP activity (Oleafly MCP), Zotero banner and completion (Zotero), Overleaf button and banners (Overleaf), literature search (Citations), web search of the chat (Web search).
- **Engines:** offer after a failed build, Typst and Quarto helpers. **Downloads:** templates in the new project window. **Research:** task composer. **Collaboration:** share pane and links. **Snippets:** snippet menu. **Shortcuts:** command palette. **Help:** citation dialog.
- **Any page:** the command palette lists every page.

## 8. Build order

Each batch can be tried alone in the app. The effort is the size of the whole batch.

| Batch | Content | What to try | Effort |
|---|---|---|---|
| **1. Code editor** | The work of "to do first" and the fixes of part 1. Tab Éditeur de code: text, display, cursor and typing, without themes, closing tags or Vim. Live preview. Arrow on each row. Entries of the toolbars | Change the font, the line height and the tags kept on top while looking at a real report | M |
| **2. Look of the app** | Accent, themes, radius, font, text size, density, background, contrast, animations. Code themes | Pick a dark theme and a green accent. Check the canvas, a dialog and the chat in both modes | L |
| **3. Visual, preview, panels** | Tabs Visuel, Aperçu, Panneaux | Hide the outlines, dark pages as the app, start with Visuel and Aperçu | M |
| **4. Reports, without the daemon** | Tabs Rendu, Données and Édition, except the daemon rows. Drivers list | Insert a table of 5 columns, preview 100 rows, save an older report without a question | M |
| **5. Search, reset, file** | Search in the window, reset by page, export and import, storage usage. Recent reports, spelling | Type "police", export, reset all, import | M |
| **6. Rendering like Axelor** | Daemon: language, time zone, word break, then page limit, time limit, fonts folder. Then the tab Axelor | Render one invoice in French and in English. Compare with the PDF of Axelor | M |
| **7. AI** | Agent and model order, version, place of the program, silent agent, no access for outside agents, conversations kept, sending key | Reorder two agents. Block outside agents, then try from another program | M |
| **8. Shortcuts and journal** | One list of shortcuts, the page, then the journal | Search a key. Make a render fail and read the journal | M |
| **9. Finer choices** | Colours one by one, theme file, dark page colours, closing tags, notifications, changing shortcuts, Vim, custom style | One at a time | L |

## 9. Not checked

- Nothing was run: no build, no test, no change tried in the app. "Checked" means read in the code or in the type files.
- The look of tags kept on top with real BIRT XML, the density with every dialog, and the dark page colours on pictures.
- `monaco-vim` with Monaco 0.52.2: its package accepts any version, that is all that is known.
- The effect of the BIRT options for the page limit and the word break. Their names were found in the engine, version 4.26.
- Contrast of each Oleafly theme with the success, warning and error colours of BIRT Studio.
- The licence of each colour theme: see `NOTICE` and `THIRD_PARTY_LICENSES.md` of Oleafly before copying.
- The documentation site and the installed app of Oleafly were not opened: the code answered the questions. Settings that only appear on Windows or Linux were counted from their texts.
