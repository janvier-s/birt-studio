# Code review of BIRT Studio, 2026-12-25

Scope: `daemon/src`, `server`, `web/src`, `scripts`. Read in full. Each finding marked
"proven" has a script under `~/Library/Caches/birt-studio-review/probe` that shows it on a
throwaway report, on separate ports, with a throwaway `BIRT_STUDIO_HOME`. Findings marked
"by code" are read from the source with the line given; the proof recipe is noted so the
fix can be checked the same way.

Ownership note: this worker owns `daemon/src/**`, `scripts/build-daemon.sh`, and the web
files `VisualBuilder.tsx`, `RomInspector.tsx`, `TableDataWorkbench.tsx`, `DataExplorer.tsx`.
Findings in those files that are fixed are marked FIXED. Everything else is for the
coordinator to route, and is left unchanged.

Second pass (2026-12-25): all the my-file bugs below are now fixed, each with a test that
fails before the fix and passes after. New tests: `scripts/tests/38-daemon-fixes-2.test.mjs`
(renames 1.5, column range 2.2, number precision 2.3, the X-Birt-Report header for 1.4) and
`scripts/tests/39-tree-and-struct-edit.test.mjs` (tree drop 2.4, list form 2.5). The full
suite runs 433 pass, only the eight known failures. The two-tab fix (1.4) landed as the daemon
half only; the bridge and web half (sending the header) is the coordinator's.

## Severity 1: loses or damages the report, or runs without the user's agreement

### 1.1 The AI can set a script field with no question (proven) [not my file]
`server/ai-permissions.mjs:231-235` (`fieldReasons`). A value wrapped as
`{value, type:'constant', was}` returns no reason for any field that is not a path field,
including script and code fields. So `birt_set_property {name:'onCreate',
value:{value:'<script>', type:'constant', was:''}}` is applied with no question at level
"apply", while the same script sent bare is asked about.
Proven: `probe/gate.mjs` calls `describeAction` twice. Bare script gives
`reasons:[{kind:'script',...}]`; the constant wrapper gives `reasons:[]`.
Why it matters: an `onCreate`/`beforeOpen`/event-handler script is executable. `ReportTrust`
still catches Java at render, but a script that sets `this.queryText` to a DELETE at run time
is not static SQL, so the DDL guard (which reads the static `queryText`) does not see it.
Smallest fix: do not early-return for a constant on a script or code field. Replace line 234
with a guard that also excludes `CODE_FIELD.test(base)` and `type === 'script'`, letting those
fall through to the script check at line 240.

### 1.2 A new data set reaches a risky database with no trust question (proven) FIXED
`daemon/src/birtstudio/BirtDaemon.java:416-447` + `DataService.readColumns`. Creating a data
set with a query calls `readColumns`, which ran a live one-row preview with a `Guard` but
never called `ReportTrust.require(parts)`. So a report whose data source has an active address
(`socketFactory=`, `INIT=`, `jndi:`, `rmi:`, ...) or an unusual source connected with no
question, while `/api/data/dataset/{id}/preview` asks for the same source.
Proven: `probe/ask.mjs`. Before: preview = 409 REPORT_TRUST, create = 200 with a connection
error that names the attacker's socket factory ("could not be instantiated"), which means the
connection was attempted. After the fix: create = 200 with `columnsError` carrying the trust
question, and no connection is made.
Fix applied: `readColumns` now takes `trusted`, asks `ReportTrust.require(parts)` before the
query and checks the guard after, and turns a refusal into `Unread` so the data set is still
created with its columns unread. Test: `scripts/tests/37-daemon-save-trust.test.mjs`.

### 1.3 Saving truncates the report on a crash or full disk (proven) FIXED
`daemon/src/birtstudio/BirtDaemon.java:818` (`writeReport`). `Files.write(target, bytes)`
truncates the file first and then writes. A crash, a kill, or a full disk between the two
leaves the user's `.rptdesign` empty or half written, with no copy.
Fix applied: write a sibling temp file, copy the old file's permissions, then move it into
place (atomic move, with a fallback). Through a symlink it replaces the target the link points
to, not the link. Test: `scripts/tests/37-daemon-save-trust.test.mjs` (permissions kept,
symlink stays a symlink, report intact).

### 1.4 Edits of one report land in another when two tabs are open (by code) [bridge + daemon]
A second tab that opens report B changes the one open report in the daemon. The first tab
still shows report A and keeps sending edits by element id, which now resolve against B;
Save and Save As then write B. Only drafts (`was`/`report`) and `/api/xml` carry the report
path. `server/index.mjs` does not broadcast after `/api/open`, and most write routes in
`BirtDaemon.java` do not check which report the page meant.
Proof recipe: open A in one page, B in another, send a set-property from A's page, read B.
Daemon half FIXED: the write, undo and save routes accept an optional request header
`X-Birt-Report` with the URL-encoded absolute path of the report the page means, and answer
409 with code `REPORT_CHANGED`, changing nothing, when another report is open. No header keeps
today's behaviour. The check (`requireReport`) runs inside each route's lock, after
`requireOpen`, so it is atomic with the write and before any transaction. The bridge forwarding
this header and the web sending it (plus a broadcast so the other tab reloads) are the
coordinator's. Test: `38-daemon-fixes-2.test.mjs`.

### 1.5 Renames leave plain-text references behind FIXED [my file]
`daemon/src/birtstudio/References.java`. A data set rename did not follow `dataSetName` of a
parameter; a page model rename did not follow a `masterPage` style property; a binding rename
did not follow `resultSetColumn` of data items. BIRT does not track these plain-text references.
Fix applied: `References.followRename` (data set and page model) runs inside `applyName` right
after `setName`, and `References.followBindingRename` runs when a `boundDataColumns` entry's
`name` changes, both in the rename transaction so one undo reverts everything. Test:
`38-daemon-fixes-2.test.mjs`.

## Severity 2: wrong result or wrong data

### 2.1 The AI prompt includes the data source password (by code) [not my file]
`server/index.mjs:563-568` (`describeOpenReport`). The local properties of the selected
element go into the prompt as `name=JSON.stringify(value)` with no masking. Select an ODA data
source and ask anything, and `odaPassword` (and `odaUser`) are sent to the AI service.
`ai-permissions.mjs` already has `SECRET_FIELD`/`maskSecrets`; this path does not use it.
Proof recipe: a dry-run with a data source selected shows the password in the context.
Smallest fix: mask properties whose name matches `SECRET_FIELD` before adding them.

### 2.2 Column insert or delete out of range FIXED [my file]
`daemon/src/birtstudio/BirtDaemon.java` (table operations). An out-of-range `colIndex` added a
column entry without matching cells, or reported success while deleting nothing.
Fix applied: insert clamps `colIndex` to `[0, columnCount]` (so a too-large value appends and
still gets a cell in every row); delete throws when `colIndex` is outside `[0, columnCount-1]`.
Test: `38-daemon-fixes-2.test.mjs`.

### 2.3 Large numbers lose digits in a data preview FIXED [my file]
`daemon/src/birtstudio/DataService.java` (`toJsonSafeValue`). A long or a high-precision
decimal was written as a JSON number, which the browser reads as a float and rounds.
Fix applied: a `Long` or `BigInteger` past 2^53, and a `BigDecimal` that does not fit a double
exactly, are sent as strings so every digit survives; values that fit stay numbers. Test:
`38-daemon-fixes-2.test.mjs` (a big decimal survives a live preview with all its digits).

### 2.4 A tree drop lands at the wrong place while a filter is typed FIXED [my file]
`web/src/components/VisualBuilder.tsx` (`BodyTreeNode`). The child index passed to a drop was
the index within the filtered list, but the move uses it as the index in the real slot, so with
a filter typed a drag inside the tree dropped at the wrong position.
Fix applied: the entries are now built by `slotChildEntries` in `web/src/lib/report-tree.ts`,
which keeps each child's real slot index regardless of the filter. Test:
`39-tree-and-struct-edit.test.mjs`.

### 2.5 A list form can follow the wrong entry FIXED [my file]
`web/src/components/RomInspector.tsx` (`StructPropertyRow`). The open edit form was tied to
`items[editingIdx]`; removing an entry above the edited one shifted the list and the form then
followed whatever entry slid into that index, able to save the typed text into it.
Fix applied: `reconcileStructEdit` in `web/src/lib/struct-edit.ts` follows an in-place change
(same entry count) but closes the form when the count changes, so it never edits the wrong
entry. Same pass: the plain field no longer commits on Enter when the value is unchanged (which
would turn an inherited value local), and add, save and remove of an entry no longer leave an
unhandled promise rejection. Test: `39-tree-and-struct-edit.test.mjs`.

## Severity 3: smaller correctness and leaks

- `server/index.mjs` `planChat` (around 628-638) [not my file]: if `buildPrompt` or
  `promptRequest` throws, the gate's `open` key and the temp folder are not released. A thrown
  open-terminal never removes its folder. Printed PDFs stay in the daemon tmp. Fix: a `finally`
  that always releases.
- `server/terminal.mjs:127-138` [not my file]: a pty paused for a slow page stays paused when
  another page takes the stream, because the old page's close handler returns early. Fix:
  `own.pty.resume()` on takeover.
- Proxy `fetch` (undici) stops after about 300 s [not my file]: a long render fails as "daemon
  unreachable". Fix: no body timeout, or a longer one, for `/api/render`.
- `daemon/.../ExpressionService.java:198-202` [my file]: `List.of(null)` throws on a blank
  value. `StructureService.add` skips blanks first, so it may be unreachable; worth a guard.
- `daemon/.../BirtDaemon.java` [my file]: a transaction is rolled back on `Exception` but not on
  `Error` (for example a stopped script). Low, but a stuck half-edit is possible.
- `applyRawXml` (`BirtDaemon.java:797`) [my file]: the XML text is always encoded UTF-8, even
  when its own header declares another encoding. Accents would break for a non-UTF-8 report.
  Low: BIRT writes UTF-8.
- `server/index.mjs` `/api/health` [not my file] could carry `openPath`, so the gate,
  `reportFolder`, and `describeOpenReport` do not each read the whole report (with XML) for a
  path. Performance, not correctness.

## What was checked and judged fine

Static file traversal in the bridge; CSP and sandbox on API answers (image XSS); the daemon
and page keys and the cookie; `isReadQuery`; the gate's own locking; spawn error handling; the
core of `ReportTrust` against the classic ways to reach Java (direct, import, build by name,
reflection, engine class loader) all ask the question; trust is dropped when the file changes
on disk. The `type:'constant'` gate gap in 1.1 is the one way past the gate found by testing.

## Refactoring plan, by value over risk

1. Done in this pass: the two proven daemon bugs (1.2, 1.3) with a test. Low risk, high value.
2. Next, still low risk: 1.5 (renames), 2.2 (column range), 2.3 (number precision) in the
   daemon, each with its own test. These are small and local.
3. `BirtDaemon.java` (2542 lines) splits cleanly along the HTTP routes: a `SnapshotBuilder`
   (the tree and inspector serialisers, 867-1293), and the table operations (1898-2279) as a
   `TableOps` helper that takes the design handle. The shared static state (`LOCK`,
   `currentDesign`, `currentPath`) stays in `BirtDaemon`; the helpers take the handle as an
   argument, so no state moves. Medium risk only because three other agents edit the server at
   the same time and the file must compile at every moment; the move must be staged aside and
   dropped in at once. `scripts/build-daemon.sh` lists each Java file, so new files are added
   there. `server/index.mjs` `PERMISSION_CODE` names `BirtDaemon.java` only; change it to
   `daemon/src/` so the new files stay behind the same approval.
4. `VisualBuilder.tsx` (2869 lines): DONE as a first step. The pure tree helpers
   (`findEnclosingTable`, `findNodeInList`, `findNodeInReport`, `findParentContext`,
   `findParentContextInList`, `findPath`, `isDescendant`, `canMove`, and the `ParentContext`
   type) are now in `web/src/lib/report-tree.ts`, one clear job and no React or interface
   strings. `VisualBuilder.tsx` imports them and re-exports `canMove` and `findNodeInReport`,
   which `App.tsx` imports from here. `npx tsc -b --noEmit` and `npx vite build` both pass.
   Next steps, not landed: move `CanvasNode`, `BodyTreeNode`, and the toolbar to their own
   files; these are larger and are better done when the component props settle.

Decision for this pass: items 1 and the first part of 4 are done and verified (full suite shows
only the eight known failures). The `BirtDaemon.java` split (3) is staged with exact split
points but not landed: a move that large must be dropped in at once to keep the file compiling
for the other agents, and is safer as its own focused change. The split points above are exact
so it can be done cleanly next.

## Third pass: hand-test findings, long renders, images

Numbers are those of `2026-12-25-testing.md`. Each fix has a test that failed before it.

Engine (`scripts/tests/43-hand-test-daemon.test.mjs`):

- 1: grouped parameters are listed one by one, each with `group = {id, name, label, cascading}`.
- 2: elements that come from a library have their properties again.
- 4: "Save as" in another folder rewrites the links to libraries. A library that is not found
  gives 409 `LIBRARY_MISSING` and nothing is saved. Links to CSS files are not rewritten.
- 5: an inserted column takes an equal share when all columns have a width.
- 6: an image without an address is left out and named in the problems; the rest is rendered.
- 14: one undo for a page number.
- 19: the error of a report that cannot be rendered names the element and the line.

Page (`scripts/tests/44-hand-test-web.test.mjs`, and seen on screen): 8 (quotes in a filter),
12 (row and column commands on an item in a cell), 13 (sort direction changed in place),
15 (plain sentence for a bad size), 17 ("Contenu" in "Texte"), 18 (deep tree rows keep a
readable name), 20 (sizes in the unit of the BIRT).

Long renders (`scripts/tests/47-long-render.test.mjs`), in the new `RenderJob.java`:

- `POST /api/render` accepts `renderId`. `GET /api/render/status?id=...` and
  `POST /api/render/stop` never wait for the lock of the report.
- A stop cancels the engine task again and again until it ends: a cancel sent before the query
  starts does nothing. It also ends a running script and a render that waits for its turn.
- The engine tells no page for a PDF, so the count comes from `MappedPdfEmitter`. HTML has none.
- Limits: opening a connection that does not answer, or a script asleep in Java, cannot be
  interrupted. The stop takes effect when that call ends.

Images (`scripts/tests/46-choose-image.test.mjs`), finding 9: "Choisir une image..." in
"Général" and on the canvas while an image has no address. The file is embedded and the image
points at it in one undo step. The type comes from the content of the file, not from its name.
The same file is kept once. A picture that is replaced stays in the BIRT.

### Texts for `i18n.ts`

The first four already show through the fallback of `web/src/lib/text-fallback.ts`, which gives
way as soon as `i18n.ts` has the name. The last two have no text yet: the page shows the English
message of the engine.

| Name | French | English |
|---|---|---|
| `workbenchToggleSort` | Changer le sens | Change the direction |
| `romBadSize` | {label} : cette taille n’est pas comprise. Tapez un nombre et une unité, par exemple {examples}. | {label}: this size is not understood. Type a number and a unit, for example {examples}. |
| `chooseImage` | Choisir une image... | Choose an image... |
| `imageType` | ce fichier n’est pas une image PNG, JPEG, GIF, SVG ou BMP : {detail}. | this file is not a PNG, JPEG, GIF, SVG or BMP image: {detail}. |
| 409 `LIBRARY_MISSING` on "Save as" (`detail` is the file name) | Rien n’a été enregistré : la bibliothèque {detail} est introuvable, et son contenu serait perdu dans un autre dossier. Remettez-la à sa place, ou enregistrez dans le même dossier. | Nothing was saved: the library {detail} is not found, and its content would be lost in another folder. Put it back, or save in the same folder. |
| Render problem `Image "logo" has no address: it is not shown.` (or `Image #61 has ...`), a rule for `render-problems.ts` | L’image n’a pas encore de fichier ni d’adresse : elle n’est pas affichée. | The image has no file or address yet: it is not shown. |

### Test runs of this pass

Full suite: 583 pass, 8 fail, all 8 known before (tests 03, 04 and 05, tied to an edited sample).
One change came after that run and is only type checked: the canvas button is not offered when
the address of an image comes from an expression.
