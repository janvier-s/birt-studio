# BIRT Studio : Full Roadmap & Phase Plan

BIRT Studio is a local-first, AI-native IDE for Eclipse BIRT (`.rptdesign`, `.rpttemplate`, `.rptlibrary`) backed by the real BIRT 4.26 `IDesignEngine` and `IReportEngine`, without needing the Eclipse desktop IDE.

> **Continuous Documentation Rule:** Update [docs/USER_GUIDE.md](USER_GUIDE.md) (in French, tailored for Eclipse BIRT users, no em dashes) at the end of every phase so the guide evolves continuously alongside the app, culminating in a dedicated high-quality interactive web documentation site in Phase 4.

---

## Phase 0 : Core Foundation & Working 4-Panel IDE *(Complete)*

**Goal:** Prove the full architecture end-to-end: real BIRT `IDesignEngine` edits, full `rom.def` metadata coverage, sub-second warm rendering, live MCP/CLI AI integration, and a clean modern UI.

- **Java BIRT 4.26 Daemon** (`daemon/src/birtstudio/BirtDaemon.java`)
  - Wraps `IDesignEngine` + `CommandStack` (true undo/redo) + warm `IReportEngine` (~336 ms PDF, ~136 ms HTML).
  - Full `rom.def` introspection: every property, display name, group, enum choices, allowed units, inherited/local state, scripts, and structure lists (`visibility`, `highlightRules`, `mapRules`, `boundDataColumns`, `filter`, `sort`, `paramBindings`).
  - Universal element renaming (ROM `name` when supported, `groupName`/`bookmarkDisplayName`/`config-vars` fallback for `Row`, `Cell`, `Column`, `Group`) + atomic single-undo batch rename (`POST /api/elements/rename-batch`).
  - Dirty state tracking (`needsSave`), `Save` / `Save As`, smart slot-aware element insertion, configurable `BIRT_WORKSPACE_DIR`.
- **Node Bridge & MCP Server** (`server/index.mjs`, `server/mcp-stdio.mjs`)
  - Live stdio MCP server (`birt_get_state`, `birt_get_element`, `birt_rename_element`, `birt_batch_rename`, `birt_set_property`, `birt_mutate_structure`, `birt_add_element`, `birt_delete_element`, `birt_render_preview`, `birt_undo`, `birt_save`).
  - Supports 8 local subscription CLIs (`claude`, `codex`, `antigravity/agy`, `mistral/vibe`, `copilot`, `opencode`, `kilocode`, `freebuff`) with SSE live sync back to the UI.
- **4-Panel React + TypeScript + Tailwind UI** (`web/`)
  - **Code** + **Visual + ROM** open by default; **Preview** and **AI Chat** toggled on demand; resizable drag handles between all panels with persisted layout.
  - Offline bundled Monaco editor (XML synced to selected `id="..."`, JS event scripts, Dataset SQL) with auto-flush on `Cmd+S`.
  - Prominent searchable, renameable **Body Outline** (`F2` / double-click) + collapsible **Report Resources** drawer.
  - Full `rom.def` Property Inspector with in-place structure rule editing (`add` / `update` / `remove`).
  - Live PDF/HTML Preview with parameter overrides, render timing, auto-render pause toggle, and one-click download.
  - AI Chat with per-provider **Model** and **Effort** selectors (including custom model override and live Antigravity model discovery), always-accessible **Auto-rename body** button, streaming stop/cancel, and clear chat.
  - FR / EN i18n, Light / Dark mode, recent files, Save As modal, and unsaved-changes guard.

---

## Phase 1 : Rich Visual Editing & Direct Canvas Manipulation *(Complete)*

**Goal:** Make everyday layout editing fast and visual, eliminating the need to drop into XML for structural changes.

- **Direct Canvas Editing**
  - Double-click inline editing for `Label` and `Text` directly on the visual canvas.
  - Drag-and-drop element reordering and reparenting across cells, body, and master page slots (via `IDesignEngine` `SlotHandle.shift` / `SlotHandle.move`, fully undoable).
  - Column width & row height visual resize handles on Grids and Tables (`<colgroup>` synced to `ColumnHandle.width`).
- **Table & Grid Structure Tools**
  - Insert/delete columns and rows targeting specific Table slots (`header`, `detail`, `footer`) and Grids (`POST /api/table/{id}/op`).
  - Merge (`right` / `down`) and split cells (`colSpan` / `rowSpan`) from the contextual toolbar or right-click menu in atomic `CommandStack` transactions.
  - Duplicate (`Cmd+D`), Copy / Paste (`Cmd+C` / `Cmd+V`), and Delete (`Backspace` / `Delete`) shortcuts across cells and containers.
- **WYSIWYG Fidelity**
  - Master Page visual header/footer editing on the paper canvas with automatic 1×2 Grid wrapping for BIRT's single-slot cardinality + `+AutoText` (`page-number`).
  - Real `Image` rendering on canvas via `GET /api/image/{id}` (embedded Base64 + workspace-scoped local files + `http(s)` URIs).
  - Right-click context menus in both Body Outline and Visual Canvas.
- **Undoable XML Sync & MCP Parity**
  - Unified `CommandStack` + XML snapshot undo/redo ring buffer (`Cmd+Z` / `Cmd+Shift+Z` works seamlessly across raw XML Apply).
  - MCP tools (`birt_move_element`, `birt_duplicate_element`, `birt_table_op`) + deduplicated Agent / Model / Effort selector with live `agy`, `opencode`, and `kilocode` model discovery.

---

## Phase 2 : Data Explorer, Expression Builder & Styling System

**Goal:** Cover the data, logic, and styling workflows that make complex business reports (invoices, financial statements, dashboards) work end-to-end.

- **Data Sources & Data Sets Workbench**
  - Create/edit JDBC, Flat File, XML, and Scripted Data Sources & Data Sets.
  - Test connection, inspect schema/columns, and run a **Live Data Preview** (first N rows) right inside Studio.
- **Bindings, Grouping & Aggregations**
  - Drag dataset columns onto Tables/Cells to auto-create bound `Data` elements + header labels.
  - Visual builders for **Table Groups**, **Sorting**, **Filtering**, **Aggregations** (`SUM`, `COUNT`, `AVG`, `RUNNINGSUM`), and **Computed Columns**.
- **BIRT Expression Builder**
  - Modal editor (powered by Monaco) with autocomplete for `row["..."]`, `params["..."]`, `vars["..."]`, `reportContext`, `BirtMath`, `BirtDateTime`, and `BirtStr`.
  - Inline syntax check and quick-insert snippets for common formatting/conditional expressions.
- **Styles & Inheritance Inspector**
  - Create, edit, and apply named Report Styles visually (typography, borders, alternating row shading).
  - Show exact inheritance chain in the ROM Inspector (e.g., *inherited from style `table-header` → overridden locally*).

---

## Phase 3 : Libraries, Multi-Format Output & Agentic Workflows

**Goal:** Turn BIRT Studio into a power tool for multi-report projects, automated QA, and AI-assisted report engineering.

- **Libraries & Templates (`.rptlibrary` / `.rpttemplate`)**
  - Browse linked `.rptlibrary` assets, drop library components into a report (`extends`), and clearly highlight local overrides vs library defaults.
  - Create new reports from `.rpttemplate` starters (invoices, letters, tabular reports).
- **Report Diagnostics & Validation**
  - Surface `DesignEngine` validation (`checkReport()`) in a Diagnostics drawer: broken column bindings, missing fonts/images, invalid expressions, and layout overflows, clickable straight to the element.
- **Multi-Format Export & Visual Regression Diff**
  - Add XLSX, DOCX, PPTX, and PostScript export options via the warm `IReportEngine`.
  - **Visual PDF Diff**: snapshot before/after renders side-by-side (or pixel overlay) so you can verify AI or manual layout edits at a glance.
- **Structured AI Recipes & Verification Loops**
  - One-click workflows in the AI panel: *Auto-rename body*, *Audit bindings & layout*, *Fix render errors* (edit → render PDF → verify zero errors), *Generate table from SQL query*, and *Translate labels (FR ↔ EN)*.
  - Expose new MCP tools for Phase 1–2 capabilities (data preview, expressions, styles, table columns/groups, diagnostics).

---

## Phase 4 : Standalone Packaging, Multi-Report Workspace & Docs Web Site

**Goal:** Zero-friction installation, team-ready ergonomics, and a polished user-facing documentation site.

- **Zero-Eclipse Packaging**
  - Bundle the BIRT 4.26 runtime + minimal JRE (`jlink`) into a self-contained desktop app (Tauri/Electron) or single-command installer, with no Eclipse IDE installation needed.
- **Multi-Tab Workspace**
  - Open multiple `.rptdesign` and `.rptlibrary` files in tabs simultaneously with cross-file jump-to-definition.
- **Semantic Git Diff for `.rptdesign`**
  - Compare two versions of a report by element/property changes rather than noisy raw XML diffs, making code review for BIRT reports readable.
- **Dedicated High-Quality Documentation Web Page**
  - Evolve [docs/USER_GUIDE.md](USER_GUIDE.md) into a polished, standalone French web documentation page (searchable, with annotated screenshots, interactive Eclipse-to-Studio comparisons, and a direct Help link from the BIRT Studio header).
