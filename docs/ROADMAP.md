# BIRT Studio : Full Roadmap & Phase Plan

BIRT Studio is a local-first, AI-native IDE for Eclipse BIRT (`.rptdesign`, `.rpttemplate`, `.rptlibrary`) backed by the real BIRT 4.26 `IDesignEngine` and `IReportEngine`, without needing the Eclipse desktop IDE.

> **Continuous Documentation Rule:** Update [docs/USER_GUIDE.md](USER_GUIDE.md) and [docs/TEST_GUIDE.md](TEST_GUIDE.md) (in French, tailored for Eclipse BIRT users, no em dashes) at the end of every phase so user guidance and QA walkthroughs evolve continuously alongside the app, culminating in a dedicated high-quality interactive web documentation site in Phase 4. See also [EXECUTIVE_OVERVIEW.md](EXECUTIVE_OVERVIEW.md), [OLEAFLY_AXELOR_SPEC.md](OLEAFLY_AXELOR_SPEC.md), and [ON_SITE_HANDOFF.md](ON_SITE_HANDOFF.md).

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

## Phase 2 : Data Explorer, Expression Builder, Styling & Axelor Core

**Goal:** Cover the data, logic, styling, and Axelor compatibility workflows that make complex business reports (invoices, financial statements, dashboards) work end-to-end.

### Milestone 2A : Data Explorer, Live/Mock Data Preview, DDL Guard, Drag-to-Bind & Table Data Workbench *(Complete)*

- **Data Sources & Data Sets Workbench (`Outline | Data` sidebar)**
  - Create JDBC, Flat File, XML, and Scripted Data Sources & Data Sets (`POST /api/data/source`, `POST /api/data/dataset`) with full `CommandStack` undo support.
  - Enriched `ReportSnapshot` exposing DataSource `extensionId`, typed DataSet columns, `hasBeforeOpenScript`, and `hasDdlStatements` safety badges.
- **Data Preview with Offline Mock Mode & DDL Safety Guard**
  - Preview rows directly inside Studio (`POST /api/data/dataset/{id}/preview`) in `live`, offline `mock` (type-accurate synthetic rows without a DB), or `auto` (live with mock fallback) mode.
  - Built-in **DDL Safety Guard** blocking `DROP`/`CREATE`/`UPDATE`/`DELETE` in live mode unless explicitly opted in (`allowDdl: true`).
- **Drag-to-Bind Columns & Table Data Workbench**
  - Drag dataset columns onto Table cells (`POST /api/table/{id}/bind-column`) to auto-create the `ComputedColumn`, bound `Data` item, and matching header `Label` in a single `Cmd+Z` undo transaction.
  - Unified Table **Bindings & Aggregations** (`SUM`, `COUNT`, `AVG`, `MIN`, `MAX`, `RUNNINGSUM`), **Groups** (`POST /api/table/{id}/group`: add/update/remove with key expression, sort direction, header/footer rows, page breaks), **Sorting**, and **Filtering**.
- **MCP Parity & Automated TDD Suite**
  - 5 new MCP tools in `server/mcp-stdio.mjs`: `birt_create_data_source`, `birt_create_data_set`, `birt_preview_data`, `birt_bind_column`, and `birt_manage_table_group`.
  - Automated end-to-end test suite (`./scripts/test.sh`) validating API contracts, undo atomicity, DDL guard, and warm PDF rendering.

### Milestone 2A.1 : Canvas Readability, Open Dialog & AI v2 *(Complete)*
- **Canvas:** real column widths, true page size and margins, zoom, group rows in print order, short labels for expressions and translation keys, visibility markers.
- **Open dialog:** two numbered steps, name filter, report count, one input for folders and files.
- **AI:** model list taken only from the CLI, three OpenCode sources (Go, free, API), answers labelled with the model that wrote them, agents hidden until proven to stay away from files and the terminal, a question before each change (docs/specs/PERMISSIONS.md), **Test** button, Help mode grounded in the guides with a read-only MCP server, Developer change card with rollback to the exact pre-turn state.

### Milestone 2B : BIRT Expression Builder & Styles/Inheritance Inspector *(Next)*

- **BIRT Expression Builder** *(built and reviewed, awaiting the user's test)* (spec: [EXPRESSION_BUILDER.md](specs/EXPRESSION_BUILDER.md))
  - `fx` button next to every expression field, opening a modal editor (powered by Monaco) with autocomplete for `row["..."]`, `params["..."]`, `vars["..."]`, `reportContext`, `BirtMath`, `BirtDateTime`, and `BirtStr`.
  - Later, in the script editor: help for `reportContext.openDataSet()` (BIRT 4.25+), which reads a data set from a script.
  - Syntax check by BIRT's own parser, insertable columns, parameters, variables and functions, and the value on the first row on demand.
  - Known gap: about 8 sort and filter expressions on crosstab levels have no `fx` button (BIRT gives these elements no ID).
  - 2 new MCP tools: `birt_get_expression_context` and `birt_check_expression`.
  - Script and SQL text typed but not applied is kept when another script or element is selected.
- **Visibility Rules** *(built, awaiting the user's test: guide step 4.68)*
  - A simple "hide this element when..." form using the same editor (932 uses in the Axelor reports).
- **Lists & Dynamic Text** *(built, awaiting the user's test: guide part 3.8)*
  - Insert, fill, group and total a list; dynamic text with the `fx` editor.
- **Styles & Inheritance Inspector** *(built, awaiting the user's test: guide part 3.8)*
  - Copy styles from a CSS file. Known gap: no button to link a CSS file; the styles of files already linked can be applied.
  - 3 new MCP tools: `birt_rename_binding`, `birt_save_style` and `birt_import_css`.
  - Rename a style, data set or column binding everywhere it is used, with the number of changes shown first *(Oleafly, F2)*.
  - Known gap: background images are not drawn on the canvas (unused in the Axelor reports).
  - Create, edit, and apply named Report Styles visually (typography, borders, alternating row shading).
  - Show exact inheritance chain in the ROM Inspector (e.g., *inherited from style `table-header` → overridden locally*).

### Milestone 2C : Axelor Compatibility Core & Oleafly Wave A UX *(Planned)*

Full technical specification in [OLEAFLY_AXELOR_SPEC.md](OLEAFLY_AXELOR_SPEC.md) (with on-site deployment guidance in [ON_SITE_HANDOFF.md](ON_SITE_HANDOFF.md) and executive value tracking in [EXECUTIVE_OVERVIEW.md](EXECUTIVE_OVERVIEW.md)):

- **Axelor Compatibility Core**
  - Preserve original `<report version="...">` schema version on Save (never silently upgrading Axelor `3.2.27` / `3.2.23` reports to `3.2.28`).
  - PostgreSQL JDBC driver + `PASS_IN_CONNECTION` read-only Axelor Connection Profiles, `ImageTool` / `I18n` shims, `PDF_WORDBREAK` + Locale/Timezone parity, DejaVu font pack, and Axelor CI credential hygiene (`CheckCredentialsInRptdesign`).
- **Oleafly Wave A UX Polish**
  - Resilient Preview (`Logs | Preview` tabs, keep Last Good PDF on render error with stale banner, one-click *Ask AI to fix*).
  - Settings panel: AI model order (by ranking, the current default, or by name) and favourite models. Scores live in `server/model-ranking.mjs`.
  - Layout Presets, draggable panes, `⌘K` Command Palette, `⌘/` shortcut sheet, single-row overflow toolbars, quick Report Settings popover, and AI context chips with pre-turn undo.

### Milestone 2B.1 : Oleafly Look *(Next, once the expression builder is tested)*

Spec: [DESIGN_FORK.md](specs/DESIGN_FORK.md). Oleafly's interface parts adapted to BIRT (BIRT Studio is now AGPL-3.0-or-later), then its toolbars, then a settings window, then extras such as hover to locate and a before / after slider. The `Cmd+K` menu is very low priority.

### Annotations : Point at Anything and Tell the AI *(Built, awaiting the user's test: guide steps 4.131 to 4.136)*

Requested on 2026-12-24. Spec: [ANNOTATIONS.md](specs/ANNOTATIONS.md). Built for the PDF and HTML previews, the canvas, the outline, the ROM properties and the code editors. References: Orca browser Design Mode and ChatGPT annotations.

- **Goal:** click any element, write a note on it, and send one or several notes to the AI with the exact context attached.
- **Surfaces wanted:**
  - **Code:** a line or selection in the XML, script and SQL editors.
  - **Visual + ROM:** an element on the canvas or in the outline, or a single ROM property.
  - **Preview:** an element or area of the rendered PDF / HTML.
  - **BIRT Studio's own UI (maybe):** any button or panel, in **Developer** mode only.
- **Already there:** "Copy link for AI" on any element (canvas, outline, inspector, preview), and a click in the PDF or HTML preview finds its report element.
- **To settle in the spec:**
  - One note format for all surfaces (target, text, screenshot, status).
  - How to trace a UI element back to its React source file.
  - Where notes are stored, and what happens when their target is moved or deleted.
  - Which AI agents can receive a screenshot, and what to send to the others.

### Slash Commands in the AI Chat *(Requested on 2026-12-24)*

Spec: [SLASH_COMMANDS.md](specs/SLASH_COMMANDS.md), waiting for approval.

### Code Editing Comfort *(Requested on 2026-12-24, to be planned)*

- **Code to view:** clicking or selecting in the XML shows the element on the canvas and in the preview.
- **Live XML editing:** valid XML applies by itself after a short pause, without "Appliquer XML".

### Also Requested *(2026-12-24, to be planned)*

Gap list: [FEATURE_AUDIT.md](specs/FEATURE_AUDIT.md).

- **Terminal:** a shell inside the app. Spec: [TERMINAL.md](specs/TERMINAL.md), waiting for approval.
- **AI permissions:** choose what the agent may do (read only, confirm changes) and answer its questions in the panel.
- **Versioning:** checkpoints after each good render, with restore *(built, awaiting the user's test)*.
- **Chat history:** find and reopen past conversations.
- **Floating assistant:** the chat in a window that floats over the panels.
- **Usage report:** tokens and cost per conversation and report.
- **Settings:** pages for the assistant, MCP and agents.
- **Voice**: dictation on the computer itself *(built, awaiting the user's test)*.
- **Parameter lists**: fixed choices, choices read by a query, several answers at once, and linked lists such as country then city *(built, awaiting the user's test)*.

### Milestone 2D : Medium Features *(Complete, awaiting the user's test: guide steps 4.106 to 4.149)*

- [x] **Pre-delivery check:** a Diagnostics drawer, a mark on tables wider than the page, *Fix with AI*, and the MCP tool `birt_check_report`.
- [x] **Axelor mode:** `Auto`, `Oui` or `Non`, so that the Axelor tools only show when they are useful.
- [x] **Report files in the sidebar** (open, duplicate, rename, reveal, trash) and a **search in all the reports** (`Cmd+Shift+F`).
- [x] **Data comfort:** database schema browser, computed columns and filters of a data set, page and report variables, and the MCP tools `birt_manage_dataset_rule` and `birt_manage_page_variable`.
- [x] **Annotations on every surface**, multi-select with one undo, hover-to-locate, and *Where is this used?*
- [x] **PDF comfort:** outline, before and after comparison, and a separate preview window that stays up to date.
- [x] **Exports:** PowerPoint and accessible PDF (PDF/UA).
- [x] **AI message queue** while an answer is coming.

### Deferred for Now

These large features of Phases 3 and 4 are set aside. Nothing is planned for them until the user asks:

- Charts
- Crosstabs
- Libraries (`.rptlibrary`)
- Multi-tab workspace
- Semantic Git diff for `.rptdesign`
- Stored procedures and CSV data sources

**Still planned:** the standalone French documentation website, and stages 3 to 5 of the desktop app (see Phase 4).

---

## Phase 3 : Libraries, Multi-Format Output & Agentic Workflows

**Goal:** Turn BIRT Studio into a power tool for multi-report projects, automated QA, and AI-assisted report engineering.

- **Libraries & Templates (`.rptlibrary` / `.rpttemplate`)** *(libraries deferred)*
  - Browse linked `.rptlibrary` assets, drop library components into a report (`extends`), and clearly highlight local overrides vs library defaults.
  - Create new reports from `.rpttemplate` starters (invoices, letters, tabular reports), plus the BIRT examples: product catalog, top N customers, top selling products.
- [x] **Report Diagnostics & Validation**
  - Surface `DesignEngine` validation (`checkReport()`) in a Diagnostics drawer: broken column bindings, missing fonts/images, invalid expressions, and layout overflows, clickable straight to the element.
- **Multi-Format Export & Visual Regression Diff** *(built, except PostScript)*
  - Add XLSX, DOCX, PPTX, and PostScript export options via the warm `IReportEngine`.
  - Accessible PDF export (PDF/UA, tagged), available since BIRT 4.25, with PDF title, author and language.
  - **Visual PDF Diff**: snapshot before/after renders side-by-side (or pixel overlay) so you can verify AI or manual layout edits at a glance.
- **Structured AI Recipes & Verification Loops**
  - One-click workflows in the AI panel: *Auto-rename body*, *Audit bindings & layout*, *Fix render errors* (edit → render PDF → verify zero errors), *Generate table from SQL query*, and *Translate labels (FR ↔ EN)*.
  - Expose new MCP tools for Phase 1–2 capabilities (data preview, expressions, styles, table columns/groups, diagnostics).

---

## Phase 4 : Standalone Packaging, Multi-Report Workspace & Docs Web Site

**Goal:** Zero-friction installation, team-ready ergonomics, and a polished user-facing documentation site.

- **Zero-Eclipse Packaging**
  - Bundle the BIRT 4.26 runtime + minimal JRE (`jlink`) into a self-contained desktop app, with no Eclipse IDE installation needed. Decided on 2026-12-26: BIRT Studio becomes a real app, the browser version is the prototype.
  - Shape: a Tauri (Rust) window around the same page, with the Node server and the Java service started by the app. **Windows first**, then Mac.
  - [x] Stage 1: one folder with Java, Node, BIRT and the app, for Windows and Mac (`scripts/package-runtime.mjs`, started by `server/launch.mjs`, checked by `scripts/check-app.mjs`). Checked on a Mac without Eclipse, and on Windows.
  - [x] Stage 2: the Tauri window (`desktop/`), opened by double-click. The Windows installer needs no administrator rights: tried by an ordinary user on a test machine.
  - [ ] Stage 3: clean start and stop, on free ports, on a real Windows.
  - [ ] Stage 4: display, terminal and AI agents on Windows (WebView2), then in the Safari engine.
  - [ ] Stage 5: full tests, then the user tries it.
  - [ ] After: installer and winget for Windows; Apple signing, then Homebrew for Mac; updates.
- **Multi-Tab Workspace** *(deferred)*
  - Open multiple `.rptdesign` and `.rptlibrary` files in tabs simultaneously with cross-file jump-to-definition.
- **Semantic Git Diff for `.rptdesign`** *(deferred)*
  - Compare two versions of a report by element/property changes rather than noisy raw XML diffs, making code review for BIRT reports readable.
- [ ] **Dedicated High-Quality Documentation Web Page**
  - Evolve [docs/USER_GUIDE.md](USER_GUIDE.md) into a polished, standalone French web documentation page (searchable, with annotated screenshots, interactive Eclipse-to-Studio comparisons, and a direct Help link from the BIRT Studio header).
