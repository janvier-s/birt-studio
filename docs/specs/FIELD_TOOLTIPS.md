# Spec: Field tooltips

Status: **draft, waiting for approval**. These are copy examples for a `/workflow` implementation.

## What is already here

Uncommitted in the working tree:

- `web/src/lib/rom-help.ts`: about 500 English and French help texts for BIRT ROM properties and structure members, plus advice by field type.
- `web/src/components/rom/PropertyHelp.tsx`, used in `RomInspector.tsx` and `StructureListEditor.tsx`: shows the help on hover and Tab focus, with a subtle `name · type` footer.
- Coverage in `scripts/tests-e2e/smoke.test.mjs` (flow 116) and `scripts/tests/123-rom-help.test.mjs`.

Two things to fix in that draft:

- It is verbose and repetitive. "Choose from the list; the default entry inherits" recurs across hundreds of fields.
- It states the obvious and hides the useful part. `fontFamily` says "Type a font name" but never mentions `serif`, `sans-serif`, `monospace`, or comma-separated fallbacks, which is exactly the kind of hidden ability a tooltip should reveal.

Outside the Properties inspector, most inputs have either a persistent `hint` under the field (`web/src/components/ui/field.tsx`) or no hover help at all.

## Voice

- Two short sentences, roughly 20 to 30 words. First sentence: what the field does. Second: how to edit it, with one non-obvious ability (you can type a value, click `fx`, use a comma, pick a swatch).
- Say "Type ..." only when typing is accepted. Say "Choose from the list" only when it is not. Never phrase a typed field as a closed list.
- At most one concrete example. No em dashes, no "Default entry inherits" boilerplate. Mention inheritance in a short clause only when leaving the field empty has a real effect.
- English and French in pairs, with the same tips and about the same length. In the French interface with Eclipse BIRT terms, labels stay English but help stays French.

## Formatting

Same chrome as `web/src/components/ui/tooltip.tsx` with `wide` (`bg-foreground text-background`, `rounded-control`, `max-w-80`), about 10 to 12px padding. No heading, no icon, no bullet list, no more than three or four lines at 320px width.

- **Code chips** for literal values the user can type or click: `serif`, `12pt`, `#1F2937`, `fx`, `?`, `row["TOTAL"] == 0`. Slightly lighter background, mono font, 4px radius, subtle hairline border. Chips make the editable part of a field visible at a glance, instead of burying it in prose.
- **Bold** on the action or condition worth noticing: **type any installed font name**, **when it is true**, **Click Add**, **Keep the element and its space**. At most one bold span per tooltip, so the emphasis stays meaningful.
- **Quiet mono footer** below a thin divider: `technicalName · type`, about 70% opacity. Show it only where a real BIRT ROM property or structure member is behind the field; skip it for dialog and settings inputs. It is kept deliberately, for the reasons below.

Why the footer earns its space: the inspector label is a friendly word ("Font", "Police"), while code, undo history, styles, scripts and AI chat all use `fontFamily`. The footer connects the two and names the type (`dimension`, `expression`, `struct`), which explains how the field behaves. It stays subtle because most users only need it occasionally.

Example, as rendered in the preview:

> Pick a generic family such as `serif`, `sans-serif` or `monospace`, or **type any installed font name**. Separate names with commas for fallbacks; leave empty to inherit.
> `fontFamily · string`

## Drafts

The French texts below are a first pass for a French speaker to polish during implementation.

### `fontFamily` (text with suggestions)

> **EN:** Pick a generic family such as `serif`, `sans-serif` or `monospace`, or type any installed font name. Separate names with commas for fallbacks; leave empty to inherit.
>
> **FR:** Choisissez une famille générale comme `serif`, `sans-serif` ou `monospace`, ou tapez le nom d’une police installée. Séparez les noms par des virgules pour indiquer des polices de secours ; laissez vide pour hériter.

Reveals both the generics in the arrow and the fact that the box is editable. The comma fallback is real: `web/src/lib/font-names.ts` picks the first name the PDF can print.

### `fontSize` (text with suggestions)

> **EN:** Type a size with a unit, such as `12pt` or `0.5cm`, or pick a usual size from the arrow. Leave empty to inherit.
>
> **FR:** Tapez une taille avec son unité, par exemple `12pt` ou `0,5cm`, ou choisissez une taille courante avec la flèche. Laissez vide pour hériter.

### `color` (text, swatch and suggestions)

> **EN:** Type a hex value such as `#1F2937`, pick one with the swatch, or choose a BIRT colour name from the arrow.
>
> **FR:** Tapez une valeur hexadécimale comme `#1F2937`, choisissez-la avec le nuancier, ou prenez un nom de couleur BIRT avec la flèche.

### `height` / `width` (dimension)

> **EN:** Type a length with a unit, such as `3cm` or `1in`. Leave empty to size the element from its content or inherit.
>
> **FR:** Tapez une longueur avec son unité, par exemple `3cm` ou `1in`. Laissez vide pour laisser le contenu fixer la taille ou hériter.

One text serves both fields, generated from the label instead of repeated twice.

### `style` (choice with edit and create buttons)

> **EN:** Apply a shared style to this element. The pencil edits it, the plus creates one; choose no style to inherit only from the parent.
>
> **FR:** Appliquez un style partagé à cet élément. Le crayon le modifie, le plus en crée un ; choisissez aucun style pour n’hériter que du parent.

Names the two small buttons that are easy to miss.

### `visibility` (structure list)

> **EN:** Rules that hide this element in chosen outputs. Click Add, pick an output and a condition; the pencil edits, the trash removes.
>
> **FR:** Règles qui masquent cet élément dans certains formats. Cliquez sur Ajouter, choisissez un format et une condition ; le crayon modifie, la corbeille supprime.

Explains the list and its controls in one place instead of repeating "Click Add, the pencil, the trash" on every list.

### `HideRule.valueExpr` (formula in a structure)

> **EN:** Formula that hides the element when it is true, such as `row["TOTAL"] == 0`. Click `fx` to build it from columns.
>
> **FR:** Formule qui masque l’élément quand elle est vraie, par exemple `row["TOTAL"] == 0`. Cliquez sur `fx` pour la construire à partir des colonnes.

Structures need their own help because `valueExpr` alone does not say that true means hidden.

### `queryText` (SQL)

> **EN:** SQL query run by this data set. Write `?` where a parameter goes, then bind it in Parameter bindings.
>
> **FR:** Requête SQL exécutée par ce jeu de données. Écrivez `?` à la place d’un paramètre, puis liez-le dans Valeurs des paramètres.

### `text` (text with `fx`)

> **EN:** Text printed by the element. Click `fx` to mix fixed words with a column value or a formula.
>
> **FR:** Texte imprimé par l’élément. Cliquez sur `fx` pour mêler du texte fixe à une valeur de colonne ou une formule.

### `showIfBlank` (checkbox)

> **EN:** Keep the element and its space when its value is empty. Unchecked, empty values disappear from the output.
>
> **FR:** Garde l’élément et sa place quand sa valeur est vide. Décoché, les valeurs vides disparaissent du résultat.

## Scope for the workflow

1. Tighten `web/src/lib/rom-help.ts` to the voice above, starting with `fontFamily` and the ten archetypes, then sweeping the rest for repeated boilerplate and overlong entries.
2. Add an optional hover tooltip to `Field` in `web/src/components/ui/field.tsx` and cover the main non-Properties inputs: `ExpressionField`, `DataExplorer`, `Parameters`, `StyleDialog`, `FormatTools`. Keep the persistent `hint` for warnings and validation messages, not for general how-to text.
3. Behaviour: hover and Tab focus, 400 ms delay, wide `max-w-80` popup, never intercepts typing or the dropdown arrow, closes on Escape and scroll.
4. Tests: extend `scripts/tests/123-rom-help.test.mjs` for length and EN/FR parity, and update flow 116 in `scripts/tests-e2e/smoke.test.mjs` (it asserts the old `fontFamily` wording) to check generics, typed names and one non-Properties field.
