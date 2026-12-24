# BIRT Studio: Oleafly UX & Axelor Compatibility Specification

> **Scope:** Technical specification for extending `51.05-birt-studio` with:
> 1. **Axelor Open Suite (AOS) BIRT compatibility** (audited across all **87 demo `.rptdesign` files** and Axelor’s Java report engine), supporting **both live Axelor PostgreSQL rendering and offline mock-data fallback**.
> 2. **Oleafly-inspired IDE UX, preview, AI, versioning, and CLI/MCP features** adapted from [oleafly.com/docs](https://oleafly.com/docs/).
>
> **Important:** The audit below is based on a **localhost AOS demo environment**. Production/on-site Axelor deployments will have different AOS/BIRT versions, schemas, custom Java helpers, fonts, and significantly more complex reports; see [ON_SITE_HANDOFF.md](ON_SITE_HANDOFF.md) before deploying or continuing development on site.

---

## Part 1: Axelor BIRT Requirements (Full 87-Report Audit)

Audited across `81.03-axelor-open-suite` (87 `.rptdesign` files, `ReportSettings.java`, `EmbeddedReportSettings.java`, `BirtTemplateReportSettingsBuilder.java`, `base_birtTemplate.csv`).

### 1.1 Core Runtime & Compatibility Requirements

| # | Requirement Discovered | Evidence Across 87 AOS Demo Reports | BIRT Studio Implementation Requirement |
|---|---|---|---|
| **A1** | **BIRT Schema Version Pinning** | 65 reports use `version="3.2.27"` (BIRT 4.25), 22 use `3.2.23`. BIRT Studio runs BIRT 4.26 (`3.2.28`). Real on-site Axelor servers may run older BIRT runtimes (`4.8`–`4.25`). | **Axelor Compatibility Mode:** preserve the file’s original `<report version="...">` on Save (never silently upgrade to `3.2.28`), validate against target schema compatibility, and warn if a newer-version-only property is introduced. |
| **A2** | **Dynamic JDBC via Parameters + `propertyBindings`** | 85/87 reports bind `odaURL`, `odaUser`, `odaPassword`, `odaDriverClass` to `params["DBName"]`, `UserName`, `Password`, `DefaultDriver` (`org.postgresql.Driver`). 76/87 use `AttachmentPath`; `EmbeddedReportSettings` injects `__locale`. | 1) Load **PostgreSQL JDBC driver** (plus optional MySQL/custom driver folder) on `BirtDaemon`’s ODA classpath.<br>2) **Axelor Connection Profiles** (stored outside `.rptdesign`, per environment: *Localhost Demo*, *On-Site Staging*, *Offline Mock*) auto-inject `DBName`, `UserName`, `Password`, `DefaultDriver`, `AttachmentPath`, `__locale`.<br>3) Never overwrite `propertyBindings` with hardcoded credentials. |
| **A3** | **Axelor Java Classpath Shims** | **104×** `com.axelor.report.tool.ImageTool.getImageBytes(...)` in `<image>` `onCreate`; **8×** `com.axelor.i18n.I18n.get(...)`; plus **3×** module Java services (`TimesheetReportService`, `ABCAnalysisService*`, `MpsCharge`) inside Scripted Data Sets. | Ship a pluggable **Axelor Runtime Shim** in `daemon/src/com/axelor/...`:<br>• `ImageTool.getImageBytes(fileId, ...)` resolves `meta_file` in the connected DB + `AttachmentPath` (or renders a clean labeled placeholder PNG offline).<br>• `I18n.get(key)` queries `meta_translation` for `__locale` (or returns `key`).<br>• Support loading **custom site JARs** from a configured `BIRT_EXTRA_CLASSPATH` directory on site. |
| **A4** | **Dual Render Mode: Live DB + Offline Mock-Data Fallback** | JDBC reports fail without a reachable DB; Scripted Data Sets calling Axelor Guice/Hibernate services (`EmployeeTimesheet`, `MpsCharge`) cannot run outside Tomcat even when Postgres is reachable. | Provide a **Preview Data Mode** switch:<br>• **Live DB (Read-Only preferred):** runs real queries against the selected Axelor Connection Profile + Record Picker.<br>• **Offline Mock Mode:** clones the in-memory design and replaces ODA / failing Scripted Data Sets with synthetic rows generated from each dataset’s `columnHints` / `resultSet` metadata (or user-editable JSON fixture files), enabling instant layout iteration with zero DB dependency. |
| **A5** | **Heavy HTML `<text>` + `<VALUE-OF>` Elements** | `Invoice.rptdesign` has **166 `<text>`** elements (mostly `contentType="html"` with `<VALUE-OF>`, `row["translation"]`, `row._outer[...]`) vs only **3 `<label>`** elements. | Visual Builder canvas must parse/render HTML `<text>` cleanly with readable expression chips (`{{row["invoice_id"]}}`) and provide a dedicated **HTML + `<VALUE-OF>` inline/modal editor**. |
| **A6** | **Dynamic Layout & Printing Parameters (`beforeFactory`)** | `beforeFactory` appears **34×** across AOS (e.g., `findMasterPage("Simple MasterPage")` to apply `HeaderHeight`, `FooterHeight`, `Watermark`; `MAX_PAGE_BREAK_INTERVAL`). Layout toggles use `AddressPositionSelect`, `ReportType`, `ExportTypeSelect` (26 reports). | • **Axelor Preview Bar** with quick presets: Locale (`fr`/`en`/etc.), `AddressPositionSelect`, `ReportType`, `ExportTypeSelect` (PDF vs XLS), `HeaderHeight`/`FooterHeight`, `Watermark`.<br>• **Live Record Picker** (e.g., pick a real `Invoice` or `SaleOrder` from a dropdown rather than typing raw IDs).<br>• Guard against renaming `"Simple MasterPage"` when `beforeFactory` references it by literal string. |
| **A7** | **Scale, Stored Procedures & `beforeOpen` SQL Rewriting** | Top demo reports reach **1.02 MB / 14.6k lines / 15 datasets / 12 tables** (real production reports are often larger). `Invoice.rptdesign` embeds `DROP/CREATE OR REPLACE FUNCTION` datasets; **12 reports** rewrite `this.queryText` in `beforeOpen` (`21×`). | • Benchmark & virtualize Body Outline, Monaco sync, and `BirtDaemon` JSON payloads for **1–5 MB `.rptdesign`** files.<br>• **DDL Safety Guard:** detect `DROP`/`CREATE`/`UPDATE`/`DELETE` in dataset SQL and require explicit opt-in (or block on production profiles).<br>• Flag datasets that have a `beforeOpen` script in the SQL editor so devs know runtime SQL differs from static `queryText`. |
| **A8** | **Complex BIRT Elements: Visibility, Crosstabs, Charts, Barcodes, Multi-MasterPage** | Across 87 demo reports: **79/87** use `visibility` rules, **59/87** use `aggregates`, **39/87** use `tableGroups`, **15/87** use `computedColumns`, **10 Crosstabs** (123 cells), **6 Charts**, **8 Barcode/QR** reports, **48 Landscape vs 41 Portrait** + **2 Custom sizes**, **2 Multi-MasterPage** designs. | • Respect **Landscape / Portrait / Custom** page dimensions and **multiple MasterPages** on the visual canvas.<br>• Add a **Visibility badge (eye icon)** on canvas & outline elements that carry conditional visibility expressions (with a quick peek/toggle).<br>• Render clean, non-destructive visual cards for **Charts**, **Crosstabs**, and **Barcodes** (`ExtendedItem`) with full ROM inspection and live Preview rendering. |
| **A9** | **Script-Driven Formatting (`onRender` / `onFetch`) & Fonts** | `onRender` appears **442×** (dynamic `numberFormat` based on `ExportTypeSelect` + `vars["numberOfDecimals"]` from `onFetch` **35×**). Reports reference server fonts (`"aakar"`, `"Cantarell"`, corporate TTFs). | • Surface all scripts (`initialize`, `beforeFactory`, `beforeOpen`, `onFetch`, `onCreate`, `onRender`) in a searchable **Scripts overview**.<br>• Support a configurable **`BIRT_FONTS_DIR`** mirroring production server fonts, and warn in Preflight when a `.rptdesign` references a font missing from the local JVM. |
| **A10** | **`BirtTemplate` Multi-Format Parity (`PDF`, `XLS`/`XLSX`, `DOC`/`DOCX`)** | `base_birtTemplate.csv` registers single designs (like `Invoice.rptdesign`) for `pdf`, `xls`, and `doc`; `BirtTemplateParameter` maps typed parameters (`decimal`, `integer`, `string`, `date`, `boolean`). | Support one-click **PDF / HTML / XLSX / DOCX** export & preview, plus a **BirtTemplate Parameter Manifest** showing exact parameter names & BIRT types required when uploading a custom template into Axelor. |
| **A11** | **Axelor `BaseReportGenerator` Render Parity (`PASS_IN_CONNECTION`, `PDF_WORDBREAK`, `Timezone`)** | `BaseReportGenerator.java` sets `IPDFRenderOption.PDF_WORDBREAK = true`, `task.setLocale(locale)`, `task.setTimeZone(TimeZone)` (from `Timezone` param / Company timezone), and passes a live JDBC `Connection` via `IConnectionFactory.PASS_IN_CONNECTION` (`CLOSE_PASS_IN_CONNECTION = false`). | Mirror all four in `BirtDaemon`:<br>1) Set `IPDFRenderOption.PDF_WORDBREAK = true` so word wrapping matches Axelor PDFs.<br>2) Expose **Locale + Timezone** controls in Preview.<br>3) Pass a `conn.setReadOnly(true)` PostgreSQL connection via `IConnectionFactory.PASS_IN_CONNECTION` (enforces DB-level read-only safety and avoids ever touching ODA credentials in the XML).<br>4) Run Axelor’s required-parameter pre-check (`IParameterDefn::isRequired`) before rendering. |
| **A12** | **Axelor CI Credential Gate (`CheckCredentialsInRptdesign`)** | `buildSrc/.../CheckCredentialsInRptdesign.java` fails CI if a `.rptdesign` has:<br>• `DBName` default ≠ `"jdbc:postgresql://localhost:5432/"`<br>• any `UserName` or `Password` default<br>• `odaURL` ≠ `"jdbc:postgresql://localhost:5432/"`<br>• any `odaUser` or `<encrypted-property name="odaPassword">`. | Implement all **6 exact CI rules** in **Axelor Preflight Checks** + offer a one-click **Sanitize Axelor Credentials** fix (and optional auto-sanitize on Save) so no report saved by BIRT Studio ever fails Axelor’s `checkBirtCredentials` Gradle task. |

---

## Part 2: Oleafly-Inspired Features Adapted for BIRT Studio

Organized into implementation waves mapped onto [ROADMAP.md](ROADMAP.md).

### Wave A: High-Impact UX Polish (Immediate Post-Phase 1)

1. **Resilient Preview: “Last Good PDF” + Stale Guard + `Logs | Preview` Tab** *(Oleafly `/docs/pdf-preview/`)*
   - Split preview header into `Logs | Preview` with a color-coded **render timing pill** (`336 ms` green, amber on warnings, red `Failed`).
   - On render error, keep the **previous valid PDF** visible with an amber stale banner and rename Download to *Download stale PDF*.
   - Place a one-click **Ask AI to fix** button directly in the `Logs` toolbar sending the first actionable BIRT/SQL/Rhino error + element ID to AI Chat.

2. **Layout Presets, Draggable Panes, `⌘K` Palette, `⌘/` Shortcuts & Single-Row Overflow Toolbars** *(Oleafly `/docs/project-toolbar/`, `/docs/keyboard-shortcuts/`)*
   - One-click **Layout Preset menu** (*Code + Visual*, *Visual + Preview*, *Code + Preview*, *Visual + AI*, *Preview Only*, *Zen Mode*); never close the last open pane.
   - **Drag-to-reorder panes** (top-bar buttons follow pane order).
   - **`⌘K` Command Palette** + context-aware **`⌘/` searchable shortcut sheet**.
   - Single-row pane toolbars with automatic `…` overflow so narrow panes never wrap.

3. **Quick “Report Settings” Popover** *(Oleafly `/docs/document-settings/`)*
   - Single popover editing MasterPage size (`A4`/`US Letter`/Custom), orientation, margins, header/footer height, default font/size, units, Axelor target schema version, and default Locale in one `Cmd+Z` undo step.

4. **AI Chat Context Chips, Pre-Turn Undo & CLI Setup Cards** *(Oleafly `/docs/ai-chat/`, `/docs/cli-agents/`)*
   - Auto-attach selected element as a removable chip (`#5601 Table · InvoiceLineTable1`) + `@` mentions for datasets, scripts, parameters, and styles.
   - Automatic **pre-turn snapshot** so **Undo AI turn** reverts multi-call MCP edits in one click.
   - Settings cards for the 8 local CLIs: detected path, custom path override, **Test** button, and sign-in status/command.

---

### Wave B: Visual Review, Bidirectional Sync & Inline AI (Phase 2)

5. **Bidirectional Preview ↔ Source/Visual Sync** *(Oleafly `/docs/synctex/`)*: **done** for PDF and HTML, except the `⌘⇧J` shortcut and selecting an element from a click in the XML.
   - **Element → Preview (`⌘⇧J`)**: scroll & flash-highlight the selected element in HTML preview (via BIRT element ID/bookmark hooks) or PDF text layer.
   - **Preview → Element**: click any rendered block in HTML preview (or text in PDF) to select it in Visual Builder, ROM Inspector, and Monaco XML; dragging selects text without jumping.

6. **Preview Annotations → Direct Edit or AI Batch** *(Oleafly `/docs/pdf-preview/`)*
   - Select text or **draw a box around any region** (totals block, header, address table) on the rendered preview and add *Comment*, *Replace*, or *Hide/Fix* notes stored locally (never embedded in exported PDFs).
   - Send all open annotations to AI in one structured batch.

7. **Pop-Out Preview Window & Smart Viewer Controls** *(Oleafly `/docs/pdf-preview/`)*
   - Detach Preview into a second browser/OS window synced over SSE, with *Dock it back*.
   - Auto-hiding zoom bar (`25%–400%`, Fit Width/Height), **Two-Page Spread**, **Export page as PNG**, **Copy output path**, and **Smart Dark Mode** (inverts paper/text while preserving embedded logos/images).

8. **Inline AI Edit (`⌘L`) with Diff & Version History** *(Oleafly `/docs/ai-inline-edit/`)*
   - Press `⌘L` in Monaco (XML / JS / SQL) or on a canvas element for quick BIRT/Axelor actions (*Fix expression*, *Format currency*, *Add visibility rule*, *Translate via `TranslateDS`*, *Optimize SQL*).
   - Red/green inline diff (or side-by-side for multi-line edits) with **Accept (`Enter`)**, **Reject (`Esc`)**, **Retry**, and **Version 1 of N** history.

9. **Workspace AI Instructions & Approval Policies** *(Oleafly `/docs/ai-instructions/`)*
   - Reusable project instructions (e.g., Axelor rules + company style guide + PII/redaction policy) plus configurable tool approvals and max-turn limits.

---

### Wave C: Checkpoints, Preflight, Insights & Code Intelligence (Phase 3)

10. **Automatic Checkpoints on Successful Render** *(Oleafly `/docs/checkpoints/`)*
    - Separate from Git: every successful render after changes saves a deduplicated local snapshot (stored outside the Axelor repo).
    - Timeline with custom labels (*“Before VAT refactor”*), diff vs current, one-click **Restore**, and **Save PDF from checkpoint** without rolling back current files.

11. **BIRT + Axelor Preflight Checks Panel** *(Oleafly `/docs/preflight/`)*
    - Independently runnable checkable passes:
      1. *Engine & Schema*: `checkReport()`, unique IDs, target Axelor schema version (`3.2.27` / `3.2.23`).
      2. *Axelor Contract*: `propertyBindings` intact (`DBName`/`UserName`/`Password`/`DefaultDriver`), `Simple MasterPage` preserved if referenced in `beforeFactory`, `ImageTool`/`I18n` calls verified.
      3. *Data & SQL*: broken `row["..."]` bindings, unused datasets, undeclared parameters, DDL/write-query warnings, `beforeOpen` flags.
      4. *Layout & Overflow*: table widths vs usable MasterPage width, mixed units (`cm` + `in`), clipped fixed-height cells, hidden-row audit.
      5. *Assets, Fonts & i18n*: missing local/server fonts, broken image paths, missing `meta_translation` / `.properties` keys.
      6. *Multi-Format Smoke Test*: zero-error PDF + XLSX render check.

12. **Report Insights Panel** *(Oleafly `/docs/document-insights/`)*
    - Collapsible count-badged inventory of **Datasets**, **Tables/Grids**, **Crosstabs/Charts**, **Parameters**, **Named Styles**, **Scripts (`initialize`/`beforeFactory`/`beforeOpen`/`onFetch`/`onRender`)**, **Visibility Rules**, **Images**, **Broken Bindings**, and **`TODO`/`FIXME`** markers (click any row to jump).

13. **Code Intelligence & Tab-Stop Snippets** *(Oleafly `/docs/code-intelligence/`, `/docs/snippets/`)*
    - **Hover cards** in Monaco: `row["col"]` → SQL column type; `style` → resolved properties & usage count; image URI → thumbnail; unresolved reference → red badge.
    - **`F12` Go-to-Definition / `⇧F12` Find References** across `row[...]`, `params[...]`, styles, and library components.
    - **`F2` Rename everywhere** (style, data set, column binding, parameter), with the number of changes shown before applying.
    - **Axelor/BIRT Snippets**: `ax-img`, `ax-vis-html`, `ax-val`, `birt-cur`, `birt-agg`.

---

### Wave D: Library Shelf, Templates, PDF Import & CLI/MCP (Phase 3–4)

14. **Visual Report Library + Axelor Template Gallery + AI Template Wizard** *(Oleafly `/docs/library/`, `/docs/templates/`)*
    - Home shelf with cached page-1 thumbnails, *Design / Template / Library* badges, and “open folder in place” (zero files added to Axelor Git repos).
    - Axelor-ready starter templates pre-wired with `propertyBindings`, `AttachmentPath`, `Simple MasterPage`, and `TranslateDS`.

15. **PDF / Mockup → `.rptdesign` Importer** *(Oleafly `/docs/tools/pdf-to-latex/`)*
    - Drop a client invoice PDF/image to scaffold an Axelor-compliant `.rptdesign` and review it side-by-side against the reference PDF.

16. **Form Mode for Parameterized Reports** *(Oleafly `/docs/typst-forms/`)*
    - Non-technical form UI to fill report parameters + Axelor print options and export PDF/XLSX/DOCX without seeing XML or ROM properties.

17. **First-Class `birt-studio` CLI + Auto MCP Config** *(Oleafly `/docs/cli/`, `/docs/mcp/`)*
    - `birt-studio --json <cmd>` (`render`, `validate`, `preflight`, `context`, `export`, `checkpoint list/diff`, `doctor`) with structured `error.code` + `error.hint` and semantic exit codes (`4` missing JRE/JDBC, `5` render error, `9` preflight failed).
    - `birt-studio mcp config --client claude-code|codex|cursor|gemini --write` + a **Read-only MCP** switch in Settings.
