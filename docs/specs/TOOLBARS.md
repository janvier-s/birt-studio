# Spec: Toolbars

Status: **waiting for approval**. Nothing here is built yet. This is step 3 of [DESIGN_FORK.md](DESIGN_FORK.md). It starts when the look (steps 1 and 2) is done, and comes before [SETTINGS.md](SETTINGS.md).

Source studied: Oleafly at commit `a02c591` (2026-12-23), and the installed app 0.5.0.

## Why

Counted in the 87 Axelor reports: 3,160 bottom borders and 3,154 top borders, 3,101 text alignments, 2,810 font sizes, 2,000 font weights, 974 fonts, 815 text colours, 729 background colours. These are the most common edits, and today none has a button.

Worse, the properties panel shows every property that has named choices as a **closed list** (`RomInspector.tsx`, line 299). So a size such as `18pt`, a font such as `DejaVu Sans` or a colour such as `#0F766E` cannot be typed there, although BIRT accepts all three (checked). This spec fixes that too.

## Rules

- One line per bar, 36px high (top bar 48px). Icon buttons with a tooltip that gives the French name and the shortcut.
- What does not fit goes into a **"..." menu** at the right end, with icon and name. Nothing is ever cut off or reachable only by scrolling sideways.
- Groups marked "folds into" first shrink into one menu button. Only then do buttons move to "...".
- One filled accent button per bar at most. A button that is on has the accent line under it.
- A button that cannot act now is greyed out. A group that makes no sense for the selected element is hidden.
- One click is one undo step. No button writes to the file: only **Enregistrer** does.
- What a button switches on or off is remembered by the browser (keys at the end).
- Right-click menus stay as they are. The bars repeat their main actions, they do not replace them.

**Column "State":** `exists` (with its place in `web/src/`), `new` (simple, interface only), `new, medium` (interface only, more work), `new + daemon`.

## 1. Top bar (`App.tsx`)

| Icon | Label | What it does | Shortcut | State |
|---|---|---|---|---|
| report name | Nom du rapport | Opens the open dialog. A dot means unsaved changes | | exists |
| `PanelLeft` | Structure | First icon of the panel pill. Shows or hides the outline and data sidebar (the only such button). Does not count as a panel | | exists |
| `Code2` `LayoutPanelLeft` `Eye` `Sparkles` | Code, Visuel, Aperçu, IA | In the pill, icons only, label as tooltip. An open panel is underlined. The last open one cannot be closed | | exists (`togglePanel`) |
| `LayoutGrid` | Disposition des panneaux | Last in the pill, after a thin separator. Menu of panel combinations | | exists |
| `Undo2` | Annuler | Undoes the last change to the report, whoever made it. The tooltip names it | `Cmd+Z` | exists |
| `Redo2` | Rétablir | Redoes it | `Cmd+Shift+Z` | exists |
| `RefreshCw` | **Rendre** (filled) | Renders the preview, and opens the Preview panel if it is closed | `Cmd+Enter` | exists in Preview, moves here |
| `ChevronDown` | Options de rendu | Menu: PDF, HTML, **Rendu automatique** | | exists in Preview, moves here |
| `FolderOpen` | Ouvrir un rapport | Same as the report name | | exists |
| `Save` | Enregistrer | Applies pending code, then saves | `Cmd+S` | exists |
| `Sun` / `Moon` | Mode clair / Mode sombre | Switches the theme | | exists |
| `Ellipsis` | Plus | **Enregistrer sous...** (`FilePlus2`), **Langue : FR / EN** (`Languages`) | | exists |

- `Cmd+Enter` with the cursor in the code editor means **Appliquer** (section 4). In a dialog it keeps its present meaning.
- Messages such as "Lien copié" or "Enregistré" show in the status bar, at every width. Today they are hidden under 1536px.
- **Narrow window:** the panel pill never changes (icons only). First the "BIRT Studio" text, then into "...": theme, Ouvrir. At 800px everything else is still visible.
- **Under 1100px, two panels at most.** Opening a third replaces the one opened first, and the status bar says so. The choice is kept: the others come back when the window is wide again. Layouts of three or four panels are left out of the menu meanwhile (`lib/panels.ts`).
- **Ouvrir:** recent reports with their folder and date, one folder field with **Parcourir**, then the reports of that folder. A file that cannot be opened says why on its own line, and the dialog stays.
- **Rendre** shows a spinner in its icon while it works.

## 2. Sidebar (`VisualBuilder.tsx`, `DataExplorer.tsx`)

| Icon | Label | What it does | State |
|---|---|---|---|
| `Layers` | Structure | Outline of the body | exists |
| `Database` | Données | Sources, data sets, parameters. Count in a pill | exists |
| `FolderClosed` | Ressources | Styles, master pages, sources, data sets, parameters | exists (fold at the bottom), becomes a tab |

In the title line of each section:

| Section | Icon | Label | State |
|---|---|---|---|
| Structure | `ChevronsUpDown`, `ChevronsDownUp` | Tout déplier, Tout replier | exists |
| Structure, Données | `Search` | Filter field, always visible under the title | exists |
| Données | `Plus` | Nouvelle source de données, Nouveau jeu de données (one on each title) | exists |
| Données, on a data set | `Eye` | Aperçu des données | exists |

- **Several sections can be open together.** Each has its title line, a click folds it, and a divider between two open sections moves their border.
- Kinds have their French or English name and a colour each. Rows and cells show their first content in grey, and the columns of a table are one folded group at its end.
- A filter that finds nothing says so, with **Effacer le filtre**.

The sidebar is 190 to 460px wide, so nothing folds. The "Rechercher" icon of the mockup is dropped: each section already has its filter field.

## 3. Visual (`VisualBuilder.tsx`)

| Group | Icon | Label | What it does | Shortcut | State |
|---|---|---|---|---|---|
| Insert, folds into **Insérer** (`Plus`) | `Type` `FileText` `Database` `Grid2x2` `Table2` `Image` `Hash` | Label, Texte, Donnée, Grille, Tableau, Image, N° de page | Adds the element at the selected place | | exists |
| Format, folds into **Format** (`Baseline`) | combo | Police | Fonts used in this report first, then BIRT's five generic ones. Any other name can be typed | | new |
| | combo | Taille | 7 to 36pt, or any size with its unit | | new |
| | `Bold` `Italic` `Underline` | Gras, Italique, Souligné | On or off | `Cmd+B` `Cmd+I` `Cmd+U` | new |
| | `AlignLeft` | Alignement | Menu: gauche, centre, droite, justifié. For a cell or row, also haut, milieu, bas | | new |
| | `Palette` | Couleur du texte | Picker, hex field, colours already used in the report, "Hériter" | | new |
| | `PaintBucket` | Couleur de fond | Same | | new |
| | `Grid2x2Plus` | Bordures | Sides (toutes, haut, bas, gauche, droite, aucune), then line style, width, colour | | **new + daemon** |
| Table, folds into **Tableau** (`Table2`) | `FolderTree` | Données & Groupes | Opens the workbench of the enclosing table | | exists |
| | `Rows3` | Lignes | Menu: insérer au-dessus, en dessous, supprimer. On a table: + ligne en-tête, détail, pied. **Hauteur** field | | exists, field is new |
| | `Columns3` | Colonnes | Menu: insérer à gauche, à droite, supprimer. **Largeur** field (`30%`, `2.5cm`) | | exists, field is new |
| | `Merge` | Cellules | Menu: fusionner à droite, vers le bas, scinder | | exists |
| Right side | `Copy` | Dupliquer | Copies the element next to itself | `Cmd+D` | exists |
| | `Trash2` | Supprimer | Deletes it | `Delete` | exists |
| | `Ellipsis` | Plus | See below | | |

**Always in "...":**
- Renommer (`F2`), Copier (`Cmd+C`), Coller (`Cmd+V`), Monter, Descendre, Copier le lien pour l'IA: exist in the right-click menu.
- **Copier la mise en forme** and **Coller la mise en forme**: copies the font, size, colours, alignment, borders and padding set on one element to another. New + daemon.
- **Effacer la mise en forme**: removes the same settings, so the element goes back to inherited values. New + daemon.

**Under the bar, the path (28px):** `Grille #10 > Ligne #13 > Cellule #16 > Label #19`. A click selects that parent, which is hard to hit on the canvas. New. When too long, the middle becomes "...".

**Zoom, floating pill at the bottom right:** `Minus`, percentage, `Plus`. The percentage opens a menu: Ajuster à la largeur, 50, 75, 100, 125, 150, 200 %. Exists with four values, extended.

**Menus** (right-click and "..."): every action has an icon, and its shortcut on the right. The insert menu has short names (Label, Texte, Donnée); the tooltips of the icons say "Insérer : Label". Scrolling closes the right-click menu.

**Bordures:** icons for the sides, samples for the lines, swatches for the colours.

**Buttons drawn on the page** (Données & Groupes, + Label) keep the same size at every zoom.

**Folding order:** Insérer, then Tableau, then Format. Approximate widths needed: all open 860px, Insérer folded 700px, Tableau folded too 590px. **At 350px:** `Insérer v` `Format v` `Tableau v` on the left, `Dupliquer` `Supprimer` `...` on the right.

**How formatting behaves**
- The group shows for any element that has a `fontFamily` property. Format a row or a table to format all its cells: BIRT passes text settings down to them.
- Controls show the value in force, even when inherited (the daemon already returns it). An inherited value is grey.
- **Gras** is on for `bold`, `bolder` and 600 or more. Switching it off writes `normal`, since clearing it could bring back an inherited bold.
- A font name with spaces comes back from BIRT between quotes: show it without them.
- A colour picked by dragging is one change, as in the properties panel today (350 ms delay).

## 4. Code (`CodePanel.tsx`)

| Icon | Label | What it does | Shortcut | State |
|---|---|---|---|---|
| segmented | XML, Scripts (1/9), SQL | Chooses the text. Scripts and SQL only show when the element has them. A star marks text not applied | | exists |
| menu | Script name, for example `onCreate` | Chooses the script. A dot marks those that have code, a star those not applied | | exists as a second row of buttons |
| `Search` | Rechercher et remplacer | The find bar of the PDF search, with case, whole word, regular expression and replace | `Cmd+F`, replace `Cmd+Alt+F` | exists |
| `LocateFixed` | Sélectionner l'élément sous le curseur | XML only: selects the innermost element around the cursor everywhere | | new |
| `WrapText` | Retour à la ligne | Wraps long lines, on or off | | new |
| `RotateCcw` | Abandonner le texte non appliqué | Goes back to the text of the report | | exists for scripts and SQL, new for XML |
| `Check` | **Appliquer** (filled when there is something to apply) | Applies the text to the report | `Cmd+Enter` | exists, one label instead of three |

- **Application automatique** is an icon that stays pressed (`Zap`), not a checkbox.
- **Keyboard:** `Tab` writes in the editor. After `Escape`, `Tab` leaves it, and the status line says so.
- Suggestions in the XML are BIRT's tags only, not words taken from the text.
- The bar that offers a choice when the report changed meanwhile (Garder mon texte, Prendre le rapport) stays.
- **Folding order into "...":** Retour à la ligne, Sélectionner l'élément, Rechercher. **At 350px:** the text choice, the script menu, `Appliquer` as an icon, `...`.

## 5. Preview (`PreviewPanel.tsx`, `PdfViewer.tsx`)

| Icon | Label | What it does | Shortcut | State |
|---|---|---|---|---|
| segmented | PDF, HTML | Chooses the format | | exists |
| pill | 0,3 s | Time of the last render. Green, or amber when BIRT reported errors | | exists, amber is new |
| `ChevronUp` field `ChevronDown` | Page 2 / 52 | Previous, go to a page, next | | count exists, moving is new |
| `Search` | Rechercher dans le PDF | Find bar with count, previous, next. Ignores case and accents, and treats all kinds of spaces alike (`1 234,56`) | `Cmd+F` when the preview has the focus | **new, medium** |
| `Contrast` | Pages sombres | Dark pages on screen only. The file never changes | | new |
| `SlidersHorizontal` | Paramètres (3) | Opens the parameter fields, with **Appliquer & Rendre** | | exists |
| `ExternalLink` | Ouvrir dans un onglet | For printing | | exists (in the zoom pill) |
| `Download` | Télécharger | Saves the PDF or HTML shown | | exists |

- **When a render fails**, the last good PDF stays, faded, with its time. Above it, one sentence says what went wrong, with **Réessayer** and **Voir le détail** (the words of BIRT).
- **Parameters:** those to fill in come first, the others are folded. A password is hidden, with a button to show it.
- The HTML lies on the same grey desk as the PDF.
- **Zoom pill:** as in Visual, plus **Page entière**. The zoom is remembered, which it is not today.
- **Dark pages** use a simple colour inversion that keeps hues. Logos and photos look a little different: the tooltip says so.
- In HTML, the page field, search and dark pages are hidden (the browser's own search works there).
- **Rendre** and automatic rendering are in the top bar, so they work with the panel closed.
- **Folding order into "...":** Ouvrir dans un onglet, Pages sombres, Télécharger, Paramètres, then the total of pages. **At 350px:** `PDF | HTML`, time, page field, `Rechercher`, `...`. When a parameter is missing, its fields open by themselves, as today.

## 6. AI chat (`AiChatPanel.tsx`)

| Where | Icon | Label | What it does | State |
|---|---|---|---|---|
| Bar | `Sparkles` | Chat IA | Title, with the amber badge in "Développeur" mode | exists |
| Bar | `Wand2` | Actions rapides | Menu with the four ready-made requests of the current mode, among them **Renommer le corps** | exists, but three disappear once a chat has begun |
| Bar | `Trash2` | Effacer la conversation | Clears the messages | exists |
| Bar | `Ellipsis` | Plus | Tester la connexion (`Wifi`), Se connecter (`Terminal`), Actualiser les modèles (`RefreshCw`), Copier la commande MCP (`Cpu`) | exists, copying is new |
| Message box | menu | Agent et modèle | One menu: agent, OpenCode source, model filter, models, custom model | exists as four fields |
| Message box | menu | Effort | Levels accepted by the model | exists |
| Message box | menu | Mode | Modifier, Aide, Développeur | exists as a separate row |
| Message box | `ArrowUp` / `Square` | Envoyer / Arrêter (filled) | `Enter` sends, `Shift+Enter` adds a line | exists |
| Under the box | text | Sélection : Label #19 | What the AI receives as context | exists |

- This turns the four rows above the messages into one bar. Connection messages, the sign-in button and the "Développeur" warning still show above the messages when needed.
- **At 350px** the bar fits as it is. In the message box the agent and model name is shortened, never the send button.

## 7. Properties (`RomInspector.tsx`), below the canvas

| Icon | Label | What it does | State |
|---|---|---|---|
| `ChevronDown` | Propriétés | Folds the panel down to its title, to give the canvas more height | new |
| pill | Label #19 | Selected element | exists |
| `Link2` | Copier le lien pour l'IA | Copies a link to the element | exists |
| tabs | Tout, Général, Police & Texte, Bordures, ... | Groups of properties, with counts | exists |
| `ListFilter` | Modifiés uniquement | Only what is set on this element | exists (icon that stays pressed) |
| `Search` | Filtrer les champs | Searches all groups | exists |

- **Fix, same commit:** a property that has choices *and* accepts free values (`fontFamily`, all sizes and widths, all colours) becomes a field with suggestions. Colours get their picker back. Only properties of type `choice` keep a closed list.
- **Narrow:** the tabs that do not fit go into "...", in their usual order, and the open tab always stays visible. The search field becomes an icon under 560px.
- Long sizes are rounded on screen (`27,68 cm`); the full value shows while editing. The technical name of a property is in its tooltip.

## Oleafly buttons left out

| Button | Why |
|---|---|
| Terminal, Versioning, Fork, Share | No terminal, history or cloud here. Checkpoints are a separate plan (Phase 3) |
| Layout menu, fullscreen preview | Four panel buttons already do it. Layouts are extra 7 of the design plan |
| Headings, lists, links, citations, footnotes, symbols, packages | For articles, not reports |
| Strikethrough | On demand in the properties |
| Annotate | Has its own plan ("Annotations" in the roadmap). It will go next to the PDF search |
| Rotate, two pages, reader view, present, own window | Little use to check a report. "Ouvrir dans un onglet" covers most of it |
| Conversation tabs, history, attachments | The app keeps one conversation and sends text only. This is a feature, not a button |
| Command menu `Cmd+K` | Very low priority |

**Format XML** is also left out: BIRT indents the XML again at each **Appliquer** (checked), so a button would do nothing more.

## Technical outline

**Shared:** the toolbar with overflow, the page field, the zoom pill and the menus come from step 1. If the overflow part cannot shrink a group into a menu yet, add it there (see `collapsed` and `foldOrder` in Oleafly's `src/components/ui/toolbar-overflow.tsx`). Keep the credit line at the top of adapted files.

**Daemon, one new route:** `POST /api/element/{id}/properties`
- Body: `{ "changes": [{ "name": "borderTopStyle", "value": "solid" }, { "name": "color", "clear": true }] }`
- Same answer as `/property`. All changes in one BIRT transaction, using `setSmartProperty`: one undo step, or no change at all if one is refused.
- Used by borders, paste formatting and clear formatting. Everything else uses the existing `/property`.

**Web**

| File | Content |
|---|---|
| `components/FormatTools.tsx` | The Format group and its folded form |
| `components/ElementPath.tsx` | The path above the canvas |
| `components/PdfSearch.tsx`, `lib/pdf-search.ts` | Find bar. Text comes from `page.getTextContent()` on every page, because only nearby pages are drawn |
| `lib/format.ts` | List of formatting properties, bold rule, fonts and colours used in the report (read from its XML), quotes around font names |
| `lib/canvas.ts` | `columnOfCell(table, cellId)`, which counts merged cells, for the width field |
| `lib/code-drafts.ts` | `elementAt(xml, offset)`, the innermost element with an `id` around the cursor |
| `lib/shortcuts.ts` | One list of shortcuts, read by the tooltips and later by the settings |

- The format, automatic rendering and a "render now" counter move from `PreviewPanel` to `App`. Closing and opening the panel must not render again when automatic rendering is off.
- `Cmd+B`, `Cmd+I`, `Cmd+U` do nothing while typing in a field or an editor.
- New browser keys: `birt-studio-sidebar`, `birt-studio-properties-open`, `birt-studio-preview-format`, `birt-studio-auto-render`, `birt-studio-pdf-zoom`, `birt-studio-pdf-dark`, `birt-studio-code-wrap`. Existing keys do not change.
- All texts in `web/src/i18n.ts`, French and English.

**Order of work, one commit each:** 1) properties fix, 2) bars with existing actions, 3) format group and daemon route, 4) table sizes and path, 5) code and preview additions, PDF search last.

## Done when

- [ ] Every row marked "exists" still works, with every right-click entry. Every row of `TEST_GUIDE.md` passes.
- [ ] At 1700, 1280 and 800px, with one to four panels open, no bar wraps, scrolls or cuts a button. At 350px each panel looks as described.
- [ ] Every action in a "..." menu works from there and from the keyboard.
- [ ] In a copy of `Invoice.rptdesign`: font `DejaVu Sans`, size `11.5pt` and colour `#0F766E` can be set from the bar **and** from the properties, and show in the PDF.
- [ ] A bottom border on a cell is one click after opening the menu and one `Cmd+Z` to remove. A refused value changes nothing.
- [ ] Copy then paste formatting between two cells gives the same look and one undo step. The text and the bindings do not change.
- [ ] The width field changes the right column when cells before it are merged.
- [ ] Searching `1 234,56` in a PDF of several pages finds it on a page not yet shown.
- [ ] Dark pages do not change the downloaded file.
- [ ] Tests cover the new route, the bold rule, `columnOfCell`, `elementAt`, the text search and the folding order. All older tests stay green. The French guides are updated.

## Not included

Selecting several elements at once (formatting a row covers most cases, and it touches the whole app), equal column widths, a list of the fonts BIRT can really use, number formats, named styles, visibility rules, Excel and Word export, annotations, hover to locate.

## Decided by the user (2026-12-24)

1. Undo and redo move to the top bar.
2. Insert buttons are icons with a tooltip, and fold into one "Insérer" menu that shows the names.
3. Conversation tabs and history come later, as a feature of their own.
4. The free values fix (sizes, fonts, colours in the properties panel) is done first, in its own commit, before the new look.
