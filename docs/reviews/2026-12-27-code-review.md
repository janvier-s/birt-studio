# Full Code Review, Security Audit & Refactoring Sweep, 2026-12-27

Conducted across the entire codebase (`daemon/src`, `server`, `web/src`) after completing Workstreams 1-5 and the 2026-12-27 human-style browser QA fixes, ahead of Phase 4 desktop packaging (Stages 3-5).

## 1. Structural Decomposition Summary

| File | Before | After | Extracted Modules |
|---|---:|---:|---|
| `web/src/App.tsx` | 2,536 | 806 | `TopBar.tsx`, `OpenReportDialog.tsx`, `SaveAsDialog.tsx`, `hooks/useStudio.tsx`, `hooks/usePanelLayout.ts`, `hooks/useGlobalShortcuts.ts` |
| `web/src/components/VisualBuilder.tsx` | 3,040* | 1,757 | `visual/CanvasNode.tsx`, `visual/OutlineTree.tsx`, `visual/SidebarShell.tsx`, `visual/TableToolbar.tsx` |
| `daemon/src/birtstudio/DataService.java` | 1,633 | 681 | `DataBindings.java`, `DataPreviewService.java`, `DataMockGenerator.java`, `DataSqlGuard.java` |
| `server/index.mjs` | 1,596* | 440 | `cli-models.mjs`, `routes-chat.mjs`, `routes-settings.mjs`, `routes-proxy.mjs` |
| `server/mcp-stdio.mjs` | 1,195 | 578 | `mcp-tools.mjs` (33 tool schemas byte-identical in JSON) |
| `web/src/components/RomInspector.tsx` | 1,092 | 683 | `rom/StructureListEditor.tsx`, `rom/SuggestField.tsx` |
| `web/src/components/PreviewPanel.tsx` | 1,225 | 996 | `preview/ParameterBar.tsx`, `preview/PageNavigation.tsx`, `preview/useHtmlPreview.ts` |
| `web/src/components/AiChatPanel.tsx` | 1,778 | 1,533 | `chat/ChatWelcome.tsx`, `chat/MoreBelow.tsx`, `chat/PickMenu.tsx`, `chat/RefTags.tsx` |

*(\* Includes the earlier seam-prep split `2fc5925`.)*

## 2. Java Daemon Audit (`53e806f`)
- **Report trust integrity:** Bound trust to exact opened/saved bytes (`OpenReport.java`, `ReportFiles.java`, `ReportRoutes.java`, `ReportTrust.java`), rejected stale report headers, and cleaned up failed opens and temporary trust files so a disk replacement cannot inherit trust.
- **Image path/symlink safety:** Guarded short quotes and resolved symlinks against canonical roots before reading images (`ElementImage.java`).
- **Concurrency & permit safety:** Rejected late writes targeting a newly opened report and ensured permits always release even when opening/closing a copy fails (`DataRoutes.java`). Verified all 38 `CommandStack` transactions have both `commit()` and `rollback()` paths.
- **SQL/DDL guard & read-only enforcement:** Expanded `DataSqlGuard.java` to catch write commands after comments and separators; prevented write overrides on read-only saved connections (`DataPreviewService.java`).
- **Credential redaction:** Masked passwords in JDBC errors and URLs across `DataService.java`, `ReportSnapshot.java`, `ReportTrust.java`, `DataPreviewService.java`, `ParameterList.java`, `ReportRender.java`, and `RenderProblems.java` (preserving editable source XML).
- **XXE & resource cleanup:** Disabled external entities and guaranteed XML reader closure (`RenderProblems.java`, `ReportVersion.java`), protected task cleanup during image handling (`ReportRender.java`), and closed HTTP request streams (`Http.java`).

## 3. Node Bridge & MCP Server Audit (`c6ba4ea`)
- **Auth, origin & static confinement:** Enforced browser origin validation, refused AI agent headers on session/health endpoints, rejected NUL bytes in report paths, and confined resolved static files strictly to the distribution directory (`server/index.mjs`).
- **Symlink & temp-file isolation:** Prevented symlink/temp-file write redirection across `studio-home.mjs`, `versions.mjs`, `annotations.mjs`, `ai-web.mjs`, `templates.mjs`, `attachments.mjs`, `font-library.mjs`, `report-files.mjs`, `download.mjs`, `ai-setup.mjs`, `routes-chat.mjs`, and `mcp-stdio.mjs`. Attachments now resolve strictly by validated ID rather than metadata ID.
- **Secret redaction:** Added shared `server/redact.mjs` and wired it across `ai-permissions.mjs`, `ai-plan.mjs`, `ai-quota.mjs`, `launch.mjs`, `index.mjs`, `routes-proxy.mjs`, `routes-chat.mjs`, and `mcp-stdio.mjs`.
- **Process, SSE & protocol hardening:** Stopped polling and removed closed SSE streams; cleaned up workspaces, closed stdin, stopped child processes, prevented duplicate turn IDs hiding running turns, and cancelled live checks on disconnect (`routes-chat.mjs`); bounded quota child shutdown (`ai-quota.mjs`); rejected malformed MCP envelopes without crashing (`mcp-stdio.mjs`); handled bodyless HTTP responses safely (`patient-fetch.mjs`).

## 4. React Frontend Audit (`2fcf86b`)
- **Stale async race fixes:** Guarded stale responses across terminal, inspector, folder, report, startup, and takeover reads (`hooks/useStudio.tsx`), debounced diagnostics (`use-diagnostics.ts`), global search (`GlobalSearchDialog.tsx`), schema retries (`DbSchemaBrowser.tsx`), provider/change loads (`AiChatPanel.tsx`), attachments (`ChatFiles.tsx`), settings agents (`AiSection.tsx`), and color commits (`rom/SuggestField.tsx`).
- **Memory & listener cleanup:** Fixed late PDF object URL revocation and blocked spinner/trust retries (`api.ts`, `PreviewPanel.tsx`), iframe references/listeners/timers (`preview/useHtmlPreview.ts`), mouseup listeners (`PdfViewer.tsx`, `TerminalPanel.tsx`), clipboard copy timers (`ChatText.tsx`), and status polling (`hooks/usePolledStatus.ts`, `AiSetup.tsx`, `VoiceTab.tsx`).
- **Dead code & strict TypeScript:** Removed unused props, imports, and bindings across `CodePanel.tsx`, `DataExplorer.tsx`, `TableDataWorkbench.tsx`, `AiSection.tsx`, and `lib/expression.ts`. Passes strict `tsc -b --noEmit` and Vite build with zero errors.
