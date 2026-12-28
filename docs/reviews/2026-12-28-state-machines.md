# BIRT Studio state machines

Reviewed 2026-12-28 against `a5a33be` and the working tree. Startup, ownership, leaving and saving were rebuilt the same day as one model: [REPORT_LIFECYCLE.md](../specs/REPORT_LIFECYCLE.md). The tables cover 62 workflows, 18 explicit and 44 implicit, across the desktop shell, browser, bridge and Java daemon. It groups repeated controls, editor forms and practice exercises. It excludes dependencies, build scripts and independent display preferences.

**E** means code names lifecycle states or has a transition function. **I** means the state follows from several values, callbacks or timers. An explicit phase can coexist with implicit rules. Each table row describes one machine. Read arrows as successive transitions triggered by the named action or result. The invariant is the rule to preserve. Only selected interleavings were tested. The issue tables give finer detail where tests exposed failures.

## Confirmed issues, highest impact first

### 1. High | Unsaved report replaced during a switch

Two Chromium tabs opened A. Tab one chose B. The test held its open request while tab two edited A. The old daemon returned 200 and replaced A. A separate API test also got 200 when it submitted an obsolete discard after another edit. Both should leave the latest A intact. The browser's old preflight read and the actual replacement were separate operations.

[Editor](../../web/src/hooks/useStudio.tsx#L351) now sends the expected path, including null for an empty session. [Open and close](../../daemon/src/birtstudio/ReportRoutes.java#L41) share a discard check. The lock covers the check and the switch. [API regression](../../scripts/tests/71-close-report.test.mjs) and [browser flow 11](../../scripts/tests-e2e/smoke.test.mjs) exercise those races.

| From | Event and guard | Next | Effect |
|---|---|---|---|
| Editing | Choose another report with local changes | Await choice | Keep current report |
| Empty or editing | Open with different expected path | Conflict | Return REPORT_CHANGED and check the current owner |
| Editing | Dirty XML differs from discard consent, including absent consent | Conflict | Return UNSAVED, refresh and ask again |
| Editing | Clean or exact dirty XML confirmed, matching path | Opening | Read target under the same lock |
| Opening | Target cannot be read | Open failed | Preserve prior design and show error |
| Opening | Valid replacement | Editing new file | Reset history, selection and preview |

### 2. High | Concurrent note updates erased a note

Two clients read the empty list. A saved note A, then B saved note B from the old list. The stored list contained only B. The promise queue only serializes writes inside one page. Expected behavior is to reject the stale list and retain A. [The bridge](../../server/index.mjs#L389) now compares the revision and writes synchronously. [The client](../../web/src/lib/notes-store.ts#L10) passes the revision from its read. [The regression](../../scripts/tests/36-annotations.test.mjs#L122) checks the stored content before and after retry.

| From | Event and guard | Next | Effect |
|---|---|---|---|
| Queued | Earlier local write settles | Read | Fetch notes and revision |
| Read | Apply local change | Writing | Submit updated list with original revision |
| Writing | Revision stale | Conflict | Reject with 409 NOTES_CHANGED and preserve prior list |
| Conflict | User retries | Read | Reapply change to a fresh list |
| Writing | Revision matches | Saved | Write and notify local listeners |

### 3. High | An overwrite retry erased a later disk edit

[Browser flow 15](../../scripts/tests-e2e/smoke.test.mjs#L397) opened an old report, edited it and changed its file externally. After the user approved overwrite, a second external change arrived during the version prompt. Choosing a version returned 200 and overwrote the second edit. Only the first replacement was approved. [The disk check](../../daemon/src/birtstudio/ReportFiles.java#L64) now returns a content revision. Both prompts retain the other choice. The test expects 409, reads the protected file, then confirms again and verifies the intended save and close. [Save As](../../scripts/tests/15-save-groups-limits.test.mjs) also covers a different target with two equal-length revisions.

| From | Event and guard | Next | Effect |
|---|---|---|---|
| Saving | Changed file or occupied target | Await overwrite | Return revision of observed bytes |
| Await overwrite | Confirm revision A | Saving | Pass A with the request |
| Await version | Choose format, file now at B | Await overwrite | Preserve B, carry version and destination, ask about B |
| Await overwrite | Confirm B, bytes still match | Saving | Write with prior version choice and resume destination on success |

### 4. Medium | Duplicate saves, competing choices and lost destinations

[Browser flows 12 to 14](../../scripts/tests-e2e/smoke.test.mjs#L359) delay a save and exercise both destinations. On the old build Cancel remained available while saving. Its handler cleared the dialog without changing the destination captured by the pending handler. The test directly checked the enabled control. The later navigation after a click follows from the callback. Separately, saving a modified 3.2.15 report after an external disk change, confirming overwrite and choosing a higher version wrote the file but left it open in both cases. The forced retry dropped the destination before the version prompt.

[Browser flow 16](../../scripts/tests-e2e/smoke.test.mjs#L418) held a Save As request and pressed Enter a second time. Chromium issued two writes for one choice. The primary button was disabled, but the input handler still called save. [The shared save handler](../../web/src/hooks/useStudio.tsx#L1137) now refuses a second write until the first settles. [Save As](../../web/src/components/SaveAsDialog.tsx) also disables editing and dismissal during the write.

[The leave dialog](../../web/src/App.tsx) now disables dismissal and discard while writing. [Overwrite](../../web/src/App.tsx) passes the destination into the next attempt.

| From | Event and guard | Next | Effect |
|---|---|---|---|
| Await choice | Cancel or dismiss before save | Editing | Clear destination |
| Await choice | Save and open or close | Saving | Capture destination, flush editor and drafts |
| Saving | Enter, shortcut or another save action | Saving | Suppress duplicate request |
| Saving | Cancel, Escape, close button or discard in leave dialog | Saving | Ignore competing choice |
| Saving | Disk changed or target exists | Await overwrite | Retain path and destination |
| Await overwrite | Confirm | Saving | Retry with disk revision and destination |
| Saving | Version decision needed | Await version | Retain path, disk revision and destination |
| Await version | Choose supported version | Saving | Retry with choice and retained context |
| Either prompt | Cancel | Editing | Do not navigate |
| Saving | Error or remaining drafts | Editing | Do not resume destination |
| Saving | Success and no remaining drafts | Open or close requested | Recheck report before leaving |

## Report and workspace

| Workflow | States or stored values | Events, transitions and effects | Invariant | Source |
|---|---|---|---|---|
| I · Desktop service | Child handle and window URL | Launch child → read address → navigate or show failure → stop child on exit | Only navigate after reading a valid service address. Stop the owned child on exit. | [main.rs](../../desktop/src-tauri/src/main.rs) [launch.mjs](../../server/launch.mjs) |
| I · Java engine | Process, readiness promise and ending flag | Start → race health against process exit → ready or down → retry after exit → shutdown | Retry must never revive Java during shutdown. | [launch.mjs](../../server/launch.mjs) [daemon-ready.mjs](../../server/daemon-ready.mjs) |
| E · Startup | loading, down, none plus optional report | Connect → attach to open report, reopen recent, show picker or stay empty. Explicit close suppresses reopen | Ignore stale connection replies. An explicit close wins over the recent-file preference. | [useStudio.tsx](../../web/src/hooks/useStudio.tsx) [OpenReport.java](../../daemon/src/birtstudio/OpenReport.java) |
| I · Folder navigation | Requested directory, scan number and shown list | Enter path → classify file or folder → scan → results or error. Newer scan supersedes old one | Results must belong to the latest scan. | [useStudio.tsx](../../web/src/hooks/useStudio.tsx) [FolderPicker.tsx](../../web/src/components/FolderPicker.tsx) |
| I · Search and jump | Query, search result and queued match | Search → results → select match → possibly switch reports → reveal target | Require two characters. Jump only after the destination is open. | [GlobalSearchDialog.tsx](../../web/src/components/GlobalSearchDialog.tsx) [useStudio.tsx](../../web/src/hooks/useStudio.tsx) |
| E · Report ownership | `owner`: here, or what the engine has instead and why | Event of the server → read the engine → same report, another one, or none → ask, show or keep. An edit of the AI may show its report at once when nothing is typed | A write for A must never mutate B. Nothing typed leaves the screen without a choice. | [report-session.ts](../../web/src/lib/report-session.ts) [useStudio.tsx](../../web/src/hooks/useStudio.tsx) [routes-proxy.mjs](../../server/routes-proxy.mjs) |
| E · Leave report | `ask: leave` or `other`, then `task: leave` with what the user agreed to lose | Open or close requested → check for edits → cancel, discard or save → wait for edits on their way → engine accepts, or refuses and is read again | Under the report lock, check the expected path and require exact consent for dirty XML. Text typed since the click is kept. | [report-session.ts](../../web/src/lib/report-session.ts) [App.tsx](../../web/src/App.tsx) [useStudio.tsx](../../web/src/hooks/useStudio.tsx) |
| E · Save | `task: save`, then `ask: overwrite` or `version` with target, disk revision, version and destination | Flush editor → apply stored drafts → write → continue only if no drafts remain. Each question keeps what the one before was answered | Failure or leftover drafts block navigation. A question goes away with its report, and only its own button answers it. | [report-session.ts](../../web/src/lib/report-session.ts) [useStudio.tsx](../../web/src/hooks/useStudio.tsx) [ReportRoutes.java](../../daemon/src/birtstudio/ReportRoutes.java#L131) |
| I · Save As | Target path, previous name and library links | Choose folder and name → check target → relink libraries → write and adopt new path or roll back links and name | Publish the new path only after writing. Restore links on failure. | [SaveAsDialog.tsx](../../web/src/components/SaveAsDialog.tsx) [ReportRoutes.java](../../daemon/src/birtstudio/ReportRoutes.java#L149) |
| I · Disk changes | Baseline bytes, observed mark and kept mark | Baseline → poll → changed mark → reload or keep. A new mark can warn again | Acknowledging one disk change must not hide a different mark. | [FileWatch.java](../../daemon/src/birtstudio/FileWatch.java) [file-watch.mjs](../../server/file-watch.mjs) [FileChangedBar.tsx](../../web/src/components/FileChangedBar.tsx) |
| I · Workspace files | Selected entry, rename or trash request, busy flag | Select → copy, rename or confirm trash → refresh directory → reopen renamed report or close trashed one | Block renaming an open dirty file. A failed operation must not close it. | [ReportFilesSidebar.tsx](../../web/src/components/ReportFilesSidebar.tsx#L98) [report-files.mjs](../../server/report-files.mjs) |
| I · Templates | Chosen template, form and confirmation | Pick or create → enter details → check sensitive content or target → save, open or correct error | A failed creation must not switch the open report. | [Templates.tsx](../../web/src/components/Templates.tsx) [templates.mjs](../../server/templates.mjs) |
| I · Report trust | File identity, trust bit and deferred callback | Check file and uses → block operation → ask → accept and retry or dismiss | Retry a blocked action only after trust succeeds. | [ReportTrust.java](../../daemon/src/birtstudio/ReportTrust.java) [TrustDialog.tsx](../../web/src/components/TrustDialog.tsx) [trust.ts](../../web/src/lib/trust.ts) |

## Editing

| Workflow | States or stored values | Events, transitions and effects | Invariant | Source |
|---|---|---|---|---|
| I · Selection | Primary ID, set of IDs and inspector sequence | Single or multiple → fetch inspector for primary → accept latest answer → reselect after replacement | A late response for a prior selection must not replace the current inspector. | [useStudio.tsx](../../web/src/hooks/useStudio.tsx) [multi-select.ts](../../web/src/lib/multi-select.ts) |
| I · Visual editing | Editing ID and draft text | Select → edit inline, rename or open text editor → commit or abandon | Cancel must leave the underlying element unchanged. | [VisualBuilder.tsx](../../web/src/components/VisualBuilder.tsx) [TextBlockDialog.tsx](../../web/src/components/TextBlockDialog.tsx) |
| I · Drag and drop | Drag source, candidate slot and drop indicator | Start → track valid slot or column → drop and move or cancel → clear indicator | An invalid target must not move the source. | [VisualBuilder.tsx](../../web/src/components/VisualBuilder.tsx) [CanvasNode.tsx](../../web/src/components/visual/CanvasNode.tsx) |
| I · Inspector and styles | Property baseline, local draft and pending write | Read value → edit local copy → validate → apply or retain error. Shared styles also track uses | Edit the displayed target only. Failed writes must remain visible. | [RomInspector.tsx](../../web/src/components/RomInspector.tsx) [StructureListEditor.tsx](../../web/src/components/rom/StructureListEditor.tsx) [StyleDialog.tsx](../../web/src/components/StyleDialog.tsx) |
| I · Reference checks | Uses, affected IDs and confirmation | Rename or delete → detect uses → ask → retry with agreement or cancel | A refused destructive action must not run its confirmed retry. | [useStudio.tsx](../../web/src/hooks/useStudio.tsx) [useStudio.tsx](../../web/src/hooks/useStudio.tsx) |
| I · Clipboard | Copy ID, source path and target slot | Copy or cut → retain source and copy ID → choose target → paste or report missing dependencies | Use the captured copy even across report switches. Reject incompatible targets. | [useStudio.tsx](../../web/src/hooks/useStudio.tsx#L768) [Clipboard.java](../../daemon/src/birtstudio/Clipboard.java) |
| I · XML auto-apply | Dirty, valid, applying and last refused text | Clean → typed → wait for well-formed idle text → applying → accepted or refused. Identical failed text suppresses automatic retry | Only retry a refused automatic edit after text changes. Serialize XML replacement. | [CodePanel.tsx](../../web/src/components/CodePanel.tsx) [auto-apply.ts](../../web/src/lib/auto-apply.ts) |
| I · Stored drafts | Pending text keyed by report and element | Leave editor → keep per report and element → apply, resolve conflict or retain missing target → migrate on Save As | Never silently apply orphaned text to a different element. | [code-drafts.ts](../../web/src/lib/code-drafts.ts) [useStudio.tsx](../../web/src/hooks/useStudio.tsx#L942) |
| I · Undo and redo | Native command stack and two XML stacks | Edit → undo native command or XML replacement → redo if eligible. Opening resets both XML stacks | Native edits take precedence. Cap XML undo at 20 entries. | [OpenReport.java](../../daemon/src/birtstudio/OpenReport.java#L100) [ReportRoutes.java](../../daemon/src/birtstudio/ReportRoutes.java) |
| I · Expression editing | Draft, check, evaluation and leave prompt | Enter text → check against context → optionally compute → apply or confirm leaving | Evaluation and applying an edit are separate actions. | [ExpressionDialog.tsx](../../web/src/components/ExpressionDialog.tsx) [ExpressionService.java](../../daemon/src/birtstudio/ExpressionService.java) |
| I · Rich text and CSS | Mode, parsed draft and refusal | Parse source → visual or source edits → accept or refuse conversion. CSS import also resolves replacements | Parsing a draft must not itself change the report. | [RichTextEditor.tsx](../../web/src/components/RichTextEditor.tsx) [CssImportDialog.tsx](../../web/src/components/CssImportDialog.tsx) |
| I · Diagnostics and spelling | Requested text, timer and result | Content changes → schedule analysis → receive results → show, navigate or invalidate | Results must describe the active document. | [use-diagnostics.ts](../../web/src/lib/use-diagnostics.ts) [CanvasSpelling.tsx](../../web/src/components/CanvasSpelling.tsx) [spell.worker.ts](../../web/src/spell.worker.ts) |
| E · Notes | open, sent, done plus pending write | Draft → read list → submit with revision → saved or conflict. Retry rereads. Rewrite reopens a note, finish marks done. | Only an open note can advance to sent. Reject stale list revisions before writing. | [notes-store.ts](../../web/src/lib/notes-store.ts) [ReportNotes.tsx](../../web/src/components/ReportNotes.tsx) [PdfNotes.tsx](../../web/src/components/PdfNotes.tsx) |

## Data and preview

| Workflow | States or stored values | Events, transitions and effects | Invariant | Source |
|---|---|---|---|---|
| I · Connections | Connection draft, test result and selected login | Draft → test → success or failure → save, select or remove | Testing must not implicitly save credentials. | [Connections.tsx](../../web/src/components/Connections.tsx) [ConnectionTest.tsx](../../web/src/components/ConnectionTest.tsx) [connections.mjs](../../server/connections.mjs) |
| I · Dataset setup | Source ID, query, columns and bindings | Choose source → query and columns → create or revise → inspect schema and bindings | A failed schema lookup must not silently create bindings. | [DataExplorer.tsx](../../web/src/components/DataExplorer.tsx) [DbSchemaBrowser.tsx](../../web/src/components/DbSchemaBrowser.tsx) [TableDataWorkbench.tsx](../../web/src/components/TableDataWorkbench.tsx) |
| I · Data preview | Mode, query refusal and result | Choose mode → check query → refuse or fetch → display results or error | Refused SQL must not execute. Failure must release the busy state. | [DataPreviewModal.tsx](../../web/src/components/DataPreviewModal.tsx) [DataPreviewService.java](../../daemon/src/birtstudio/DataPreviewService.java) |
| I · Parameters | Draft values, lists and missing inputs | Edit values → refresh choices → wait for required inputs → render | Choices must belong to the active report and inputs. | [Parameters.tsx](../../web/src/components/Parameters.tsx) [PreviewPanel.tsx](../../web/src/components/PreviewPanel.tsx#L330) |
| E · Automatic preview | Scheduled, running or paused for stop, off, database, writes or trust | Invalidate → delay or pause for settings, database, writes, trust or stop → start latest request | A replacement run must cancel the pending timer. | [PreviewPanel.tsx](../../web/src/components/PreviewPanel.tsx) [PreviewPanel.tsx](../../web/src/components/PreviewPanel.tsx) |
| E · Render job | waiting, opening, run, data, layout, output and closed | Register ID → wait → open → run → data and layout can alternate → output → remove. Stop retries cancellation until completion | One live job per supplied ID. Once done, stop must fail. Always unregister on close. | [RenderJob.java](../../daemon/src/birtstudio/RenderJob.java) [RenderProgress.tsx](../../web/src/components/RenderProgress.tsx) |
| I · Output | Sequence, previous output, active request and end reason | Request → keep prior output while busy → publish PDF or HTML, download export, stop or fail. Sequence guards reject stale completions | A superseded completion must not clear the new run's loading flag. | [PreviewPanel.tsx](../../web/src/components/PreviewPanel.tsx) |
| I · PDF viewer | Document, loaded pages, current page and comparison | Load document → render visible pages → search, navigate or compare with previous PDF → replace document | Navigation and search must refer to the displayed document. | [PdfViewer.tsx](../../web/src/components/PdfViewer.tsx) [PdfSearch.tsx](../../web/src/components/PdfSearch.tsx) [PdfDiffSlider.tsx](../../web/src/components/PdfDiffSlider.tsx) |
| E · Detached preview | idle, rendering, failed plus publisher and timestamp | Open or blocked → request snapshot → receive status and newer content → detect missing publisher | A status message alone is not a new preview. | [DetachedPreview.tsx](../../web/src/components/DetachedPreview.tsx) [preview-channel.ts](../../web/src/lib/preview-channel.ts) |
| E · PDF review | Idle, running, done or failed plus abort handle | Select pages and agent → read and review → keep findings or fail. Report change aborts review | Ignore an obsolete review after report change. | [PdfReview.tsx](../../web/src/components/PdfReview.tsx) [routes-chat.mjs](../../server/routes-chat.mjs) |

## AI, history and background work

| Workflow | States or stored values | Events, transitions and effects | Invariant | Source |
|---|---|---|---|---|
| E · Agent setup | choose, free or paid plus download, unpack and models | Discover → choose provider and model → configure or install → verify or retry | Only one installer may own the staging directory at a time. | [AiSetup.tsx](../../web/src/components/AiSetup.tsx) [ai-setup.mjs](../../server/ai-setup.mjs) [cli-models.mjs](../../server/cli-models.mjs) |
| I · Chat session | Chat ID, input, messages and history | Create or restore tab → compose → stream → persist history or save on departure | Keep each tab's draft and history separate. | [AiChatPanel.tsx](../../web/src/components/AiChatPanel.tsx#L499) [chat-history.ts](../../web/src/lib/chat-history.ts) [chat-tabs.ts](../../web/src/lib/chat-tabs.ts) |
| I · Attachments | Reading, ready, rejected and uploading | Pick → read → ready or rejected → store before sending → clear sent files | Send only ready files. Clear only the batch that was sent. | [ChatFiles.tsx](../../web/src/components/ChatFiles.tsx) [AiChatPanel.tsx](../../web/src/components/AiChatPanel.tsx#L818) [attachments.mjs](../../server/attachments.mjs) |
| I · Message queue | Ordered items, paused and leaving | Enqueue → edit, reorder, pause or resume → reserve head → start or put back | Paused queues cannot dequeue. Failure before handoff must preserve the message. | [chat-queue.ts](../../web/src/lib/chat-queue.ts) [AiChatPanel.tsx](../../web/src/components/AiChatPanel.tsx#L959) |
| I · Web access | Rule, pending question and proposed repeat | Request → consult saved rule → ask if unknown → send, repeat or cancel | An unanswered request must not silently authorize web use. | [AiChatPanel.tsx](../../web/src/components/AiChatPanel.tsx#L701) [WebSearch.tsx](../../web/src/components/WebSearch.tsx) |
| I · Agent turn | Turn ID, child, stopped and finished | Register → prepare → spawn → stream → finish once and collect changes. Stop can arrive before spawn | Stop applies during preparation too. Finalize a turn only once. | [routes-chat.mjs](../../server/routes-chat.mjs#L299) [AiChatPanel.tsx](../../web/src/components/AiChatPanel.tsx#L870) |
| E · Tool approvals | Pending, allowed, refused, ended or timeout | Check permission → wait for answer → allow, deny, expire or end with turn. External approvals also use the event stream | Settle each ID once. Mandatory questions reject allow-all. | [ai-gate.mjs](../../server/ai-gate.mjs) [useStudio.tsx](../../web/src/hooks/useStudio.tsx) |
| I · Agent changes | Before, after and current snapshot | Capture before and after → inspect diff → request revert → apply or refuse if state changed | Reverting must not replace unrelated later edits. | [turn-changes.mjs](../../server/turn-changes.mjs) [app-changes.mjs](../../server/app-changes.mjs) [TurnChangesCard.tsx](../../web/src/components/TurnChangesCard.tsx) |
| I · Terminal | Starting map, live shells and page stream | Deduplicate starts → attach shell to page → stream, pause or resume → exit or force stop | Overlapping starts for one ID must share the same shell. | [terminal.mjs](../../server/terminal.mjs) [TerminalPanel.tsx](../../web/src/components/TerminalPanel.tsx) |
| E · Voice model | absent, loading or ready plus failure code | Missing → download in progress → available, stopped or failed | Partial downloads must not be offered as ready models. | [voice.mjs](../../server/voice.mjs) [VoiceTab.tsx](../../web/src/components/settings/VoiceTab.tsx) |
| E · Dictation | idle, asking, listening, writing | Idle → request microphone → listen → transcribe → return to idle on result, error or cancellation | Cancel releases the microphone. Ignore responses for an earlier turn. | [Voice.tsx](../../web/src/components/Voice.tsx#L19) [voice.mjs](../../server/voice.mjs) |
| I · Version capture | Source key, queued snapshot and store | Save or PDF completes → find matching source → queue snapshot if enabled → notify success or failure independently | An automatic snapshot must match the saved or rendered source. | [versions-routes.mjs](../../server/versions-routes.mjs#L20) [versions.mjs](../../server/versions.mjs) |
| I · Version recovery | Selected version, comparison and restore request | Browse → compare → confirm restore → replace XML and reselect | Comparing versions is read-only. Restore is an undoable edit. | [VersionsDialog.tsx](../../web/src/components/VersionsDialog.tsx) [useStudio.tsx](../../web/src/hooks/useStudio.tsx#L1013) |
| E · Git commit | No repository or same, changed, new, unknown plus blockers | Inspect changes → select files → resolve program prompts → serialize work per repository → refresh | Respect repository blockers and verify selected file marks before commit. | [GitTab.tsx](../../web/src/components/GitTab.tsx) [user-git.mjs](../../server/user-git.mjs) |
| E · Git sharing | Check, receive or send with long, stopping or placing phases | Check remote → compare → send or receive → stop network work or enter file placement → refresh | Never offer a network stop as rollback of files already being placed. | [GitShare.tsx](../../web/src/components/GitShare.tsx) [git-share.mjs](../../server/git-share.mjs#L300) |
| I · Fonts | Library, selected font, pending action and refresh | Browse → install or remove → refresh library and engine → update warnings | A failed installation must not appear as a successful refresh. | [FontsPage.tsx](../../web/src/components/settings/FontsPage.tsx) [font-library.mjs](../../server/font-library.mjs) [FontService.java](../../daemon/src/birtstudio/FontService.java) |
| I · Tours | Requested step, displayed target, waiting, paused and reward | Choose → optionally open demo → wait for target or PDF → practice, pause, skip or complete → record reward | Wait for required UI or skip an absent target. Record completion only at the end. | [TourGuide.tsx](../../web/src/components/TourGuide.tsx) [useStudio.tsx](../../web/src/hooks/useStudio.tsx) [practice.ts](../../web/src/lib/practice.ts) |
| I · Mascot | Deadlines for gaze, drowsiness, sleep and waking | Follow pointer → idle → drowsy → asleep → wake on activity | Activity interrupts idle behavior. Waking precedes normal tracking. | [mascot-life.ts](../../web/src/lib/mascot-life.ts#L40) |

## Shared and nested workflows

| Workflow | States or stored values | Events, transitions and effects | Invariant | Source |
|---|---|---|---|---|
| I · Browser sign-in | Pending link, used or expired, paired session, evicted | Launch creates link → first valid use consumes it → issue cookie and key → persist newest 20 sessions | A second use cannot sign in. The pair belongs to one browser. | [studio-home.mjs](../../server/studio-home.mjs#L133) |
| I · Modal focus | Stack, active dialog and opener | Mount → push and focus → trap keys → close → restore focus | Only the top dialog handles Escape. A disabled close must leave the dialog active. | [Modal](../../web/src/components/Modal.tsx) [Dialog](../../web/src/components/ui/dialog.tsx) |
| E · Panel layout | Open panels, set aside panels, narrow mode | Shrink → set older panels aside → toggle or expand → restore layout | Narrow mode shows at most two panels. Toggling the only visible panel cannot hide it. | [panels](../../web/src/lib/panels.ts) [layout hook](../../web/src/hooks/usePanelLayout.ts) |
| I · Shortcut capture | Idle, recording ID, conflicting assignment | Record → press keys → assign or ask → take, keep or cancel | A conflicting key cannot be reassigned without a decision. | [Settings pages](../../web/src/components/settings/Pages.tsx) |
| I · Polling | Issued and settled sequence, last result, error | Poll or command → settle newer reply → show value or error → retry | Replies at or below the settled sequence must not replace it. Unmount invalidates pending reads. | [usePolledStatus](../../web/src/hooks/usePolledStatus.ts) |
| I · Preview capacity | Waiting, holding permit, timed out or released | Request → try for a permit → start, stop or time out after 20 seconds → release on completion | At most four concurrent holders. A data preview has no render stop handle. | [SlowWork](../../daemon/src/birtstudio/SlowWork.java) |
| E · Render progress display | queued, running, done, failed, stopped, skipped | Engine phase → open, pages or file stage → mark earlier stages done and later stages queued or skipped | Data and layout share the pages stage. Failure must not mark later stages complete. | [render-stages](../../web/src/lib/render-stages.ts) |
| E · Practice drills | Step index, done flag, hint or nudge, task-specific results | Attempt → hint or solved → Next. Show solves the step. Skip advances without success. | The shared reducer blocks Next until solved and never advances beyond the last step. | [practice](../../web/src/lib/practice.ts) [AI exercises](../../web/src/lib/ai-pro-practice.ts) |

## Additional transition checks

| Machine and prior state | Trigger or guard | Result and effect |
|---|---|---|
| XML, dirty | Invalid, already applying or identical to refused text | Suppress automatic retry |
| XML, valid and idle | One second passes with automatic apply enabled | Submit once and remember refusal or update snapshot |
| Undo, native history available | Undo | Use native command before XML fallback |
| XML redo, newer native commands | Redo requested | Block XML redo while either native direction is available |
| Render, registered | Stop before engine attaches | Mark stopped and check again as work starts |
| Render, active | Stop during engine work | Retry engine cancellation until over |
| Render, over | Late stop | Return false |
| Queue, active | Dequeue final message | Remove empty queue and its pause flag |
| Queue, reserved | Preparation fails before handoff | Put item back first and pause |
| Approval, pending | Timeout, abort or reply wins | Delete ID, cancel timer and settle once |
| Approval, settled | Late click | Return false without rerunning tool |
| Dictation, asking | Cancel before browser grants permission | Invalidate turn and release a late recording |
| PDF review, running | Switch reports | Abort and drop stale results |
| Git, receiving | Start placing files | Finish placement outside the cancellable network phase |

## Remaining risks and scope

- The editor sends the open guard, overwrite revision and note revision. Legacy calls that omit those fields retain their original semantics. The note check covers a single bridge process. It catches changes between read and write. Two people may still edit the same note before that read.
- The revision check catches disk edits made before the retry. An external program could still write between the final check and the filesystem move. The daemon lock only coordinates its own clients.
- A stopped query or script can keep a preview permit until it exits. The wait limit protects later callers but cannot prove eventual engine termination.
- The map describes the reviewed source. Native desktop startup, real microphones, remote Git services and external AI providers were not exercised manually. Timing tests cover specific schedules.
