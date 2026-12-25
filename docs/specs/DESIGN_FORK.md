# Spec: Oleafly look for BIRT Studio

**Decided on 2026-12-24:** BIRT Studio becomes AGPL-3.0-or-later and brings in Oleafly's own interface parts, adapted to BIRT. The goal is the same look and feel, not the same buttons.

Measurements: [OLEAFLY_STYLE.md](../design/OLEAFLY_STYLE.md). Layout: the three mockups in `docs/design/mockups/`, with the user's comments.

## Rules

- **Source:** https://github.com/Oleafly/Oleafly at commit `a02c591`. Same base as ours: React 19, Tailwind 4, Lucide.
- **Taken:** the theme, the parts in `src/components/ui` that we need, and layout pieces (top bar, sidebar sections, message box). Only what a screen uses, never the whole folder.
- **Not taken:** the name, logo, feather, mascot, drawings with the brand, and anything tied to LaTeX, Typst, Tauri or its stores.
- **Credits:** in the same commit as the first copied file, add Oleafly's copyright and licence to `NOTICE`, and one line at the top of each adapted file saying where it comes from and that it was changed. Also keep the credits Oleafly itself carries for the parts we take (its `THIRD_PARTY_LICENSES.md`).
- **Offline:** fonts and icons are bundled.
- **Source link:** the app shows its version, its licence and a link to its source code, as the AGPL asks for network use.
- Text stays in `web/src/i18n.ts`, in French and English. No second translation system.

## Layout decisions

- Four panels, switched in the centre of the top bar. The properties stay **below the canvas**, as in Eclipse: four panels leave no room for another column.
- Under 1100 px, two panels at most: see [TOOLBARS.md](TOOLBARS.md).
- Toolbars stay on one line. What does not fit goes into a "..." menu.
- Oleafly's empty state, inline alert, spinner, key caps, find bar and movable sections are in `components/ui`. A new screen uses them before inventing its own.
- When the system asks for more contrast, borders and grey text get stronger, as in Oleafly.
- Insert buttons are icons with a tooltip, and fold into an "Insérer" menu with names when the panel is narrow.

## Steps

1. **Base:** licence credits, theme (light and dark), fonts, and the shared parts: button, icon button with tooltip, segmented control, tabs, field, select, menu, badge, dialog, tree row, section title, toolbar with overflow. Then the **Preview** panel. *The user approves the result before step 2.*
2. **Other panels:** top bar, outline and data, canvas and properties, code, AI chat, then the dialogs (open, workbench, expression builder). One agent per panel, on separate files. The shared parts are frozen, and changes to them go through the coordinator.
3. **Toolbars:** the Oleafly-style toolbars of each panel, with the actions BIRT needs. Spec: [TOOLBARS.md](TOOLBARS.md).
4. **Settings:** a settings window adapted to BIRT Studio. Spec: [SETTINGS.md](SETTINGS.md).
5. **Whole-app review** by an agent that does not edit code.

Steps 1 and 2 change the look only. Steps 3 and 4 add features, each in its own commit. Every existing test must stay green, and every action must stay reachable.

**Done when**
- [ ] No colour is written directly in a component: everything comes from the theme.
- [ ] Each screen was compared with its mockup, light and dark, at 1700, 1280 and 800 px wide.
- [ ] Text contrast is at least 4.5:1, focus is visible, and everything works from the keyboard.
- [ ] Nothing is loaded from the internet, and the app does not start noticeably slower.
- [ ] Every row of `TEST_GUIDE.md` still works.

## Extra features, after the toolbars and settings

Each one is a separate piece of work, in order of priority.

| # | Feature | What it brings | Origin |
|---|---|---|---|
| 1 | **Hover to locate** | Hovering an element in the outline lightly outlines it on the canvas and in the PDF, and the reverse | BIRT Studio |
| 2 | **Render steps and last good PDF** | Shows what is happening (data, layout, PDF). On error, the last good PDF stays (done), with **Ask the AI to fix it** (not done) | Oleafly |
| 3 | **Before / after slider** | Drag across the PDF to compare the previous render with the new one, handy after an AI change | BIRT Studio |
| 4 | **"Ask the AI" pill** | Appears next to the selected element and puts it in the message box | Oleafly |
| 5 | **Page width guard** | The canvas marks in red what is wider than the page, before it is cut in the PDF | BIRT Studio |
| 6 | **Where is this used?** | Click a column or parameter to light up every element that uses it | BIRT Studio |
| 7 | **Layouts and focus mode** | Move panels by dragging, save a layout, hide everything but one panel | Oleafly |
| 8 | **Dark pages, accent colour** | Read the PDF on dark pages and choose the accent colour | Oleafly |
| 9 | **Command menu `Cmd+K`** | Type a few letters to run an action or jump to any element, column, parameter or script, by name or `#ID`. *Very low priority: heavy for little use* | Oleafly |

Those from Oleafly are already described in [OLEAFLY_AXELOR_SPEC.md](../OLEAFLY_AXELOR_SPEC.md).

## How it is built

Steps 1, 3 and 4: evaluator-optimizer (one builder, one reviewer, two rounds at most), one after the other because they share files. Step 2: orchestrator-workers. Each agent starts fresh from these specs. Pattern reference: https://agentpatterns.org/

**Starts when** the expression builder is tested and committed, because both touch the same files.
