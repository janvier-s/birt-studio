# Look and feel: measured on Oleafly

Reference for the visual update of BIRT Studio. Measured on the installed Oleafly app (0.5.0), light and dark, on 2026-12-24, and checked against its published design notes.

**Licence:** Oleafly is AGPL-3.0, and so is BIRT Studio since 2026-12-24, so its interface code can be adapted with credit (rules in [DESIGN_FORK.md](../specs/DESIGN_FORK.md)). Never copy its name, logo, mascot or drawings. The mockups contain none of its code. Geist (SIL OFL) and Lucide (ISC) are free to use.

## Colours

| Role | Light | Dark |
|---|---|---|
| Background of bars and panels | `#ffffff` | `#0d0d0d` |
| Fill (tabs, segmented controls) | `#ececec` | `#222222` |
| Selected row | `#e8e8e8` | `#222222` |
| Borders | `#d9d9d9` | `#252525` |
| Accent (one only) | `#195be3` | `#195be3` |
| AI message box | `#ffffff` | `#121212` |

Greys are neutral, not bluish. Colour is kept for the accent, states, and small file or element icons.

## Sizes

- Top bar 48px. Panel bars and section titles 36px. Breadcrumb 28px. Status bar 26px. Sidebar about 270px.
- Text 14px, dense lists 13px, details 11 to 12px. Geist for text, Geist Mono for code and numbers.
- Section titles: 11.5px capitals, semi-bold, slightly spaced.
- Icon buttons 28px with a 16px icon, no border, grey until hovered.
- Corners: 7px controls, 10px cards, 16px dialogs and the AI message box, full round for segmented controls.

## Patterns

- Panels are switched on and off in the centre of the top bar. An open panel has a 3px accent line under its button.
- One filled accent button per area. Everything else is an icon or a plain button.
- Choices between 2 to 6 options: a rounded segmented control with the chosen one filled in the accent colour.
- Sidebar: icon tabs, then sections that fold, with a count in a small pill.
- Zoom sits in a floating frosted pill. Dialogs blur what is behind them.
- AI panel: conversation tabs on top, a large rounded message box at the bottom with agent, effort and mode inside, and the current context just under it.

## Mockups

Open `mockups/1-visuel.html`, `2-code-ia.html` and `3-expression.html`. The moon button switches between light and dark.
