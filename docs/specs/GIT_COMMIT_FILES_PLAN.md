# Git, step 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Commit several changed reports, and the files they use, together from the Git tab.

**Architecture:** A new `server/git-changes.mjs` lists what changed, with isolated reading only. `commitReport` of `user-git.mjs` becomes `commitFiles`, for one file or many, with all the protections of step 1. The page gets a list in its own component, `GitChanges.tsx`.

**Tech Stack:** Node server, the installed Git, React 19, TypeScript, `node --test`. No new package.

**Spec:** [GIT_COMMIT_FILES.md](GIT_COMMIT_FILES.md), on top of [GIT_COMMIT.md](GIT_COMMIT.md)

## Global Constraints

- All the rules of GIT_COMMIT.md stay, except "this report only". Its tests (103, 104, 105) stay and pass; one is changed only where the interface below changes, never made weaker.
- Reading runs nothing of the repository: no `git status`, no `git diff` on working files, no filter, hook or fsmonitor.
- Only names that the server would list itself are committed. Never push, pull, amend, force or `--no-verify`.
- The AI has no tool and no route for this.
- A password value is never in an answer, a log or a message.
- Texts in French and English, for someone who does not know Git. No em dash (U+2014). "BIRT" is the word of the French interface for a report.
- Tests use throwaway repositories with their own `HOME`. Builds go to a private folder. Never `pnpm build`, `web/dist`, `daemon/build`, or ports 4170 and 4171.
- Branch `janvier-s/git-files`. No push, no merge.

## Review Focus

1. The open report is unsaved and not ticked: the others are committed, it is neither saved nor committed (Task 3).
2. A folder renamed with its reports, or a name that changes only by case: said plainly, never a failed commit with a message of Git (Task 1).
3. A ticked file is deleted, or a deleted one comes back, between the list and the click: `FILE_CHANGED`, it is named (Task 2).
4. A used file named `../../secret.png`, or a link that leads out of the repository: never listed as something to commit (Task 1).
5. Two reports use the same new image, and one of them is unticked: the image stays ticked for the other (Task 3).

---

### Task 1: The list

**Files:**
- Create: `server/git-changes.mjs`
- Modify: `server/user-git.mjs` (export what is shared), `server/template-secrets.mjs` (`filesBeside`)
- Test: `scripts/tests/106-git-changes.test.mjs`

**Interfaces:**
- `listChanges(report, { whole = false }): Promise<Changes>`
- `Changes = { root, branch, folder, files: Change[], more: number, others: number, outside: { path, usedBy }[] }`
- `Change = { path, from?, state: 'changed'|'new'|'deleted'|'renamed'|'unknown', kind: 'report'|'used', usedBy: string[], mark: string|null, blocked: null|'CASE_RENAMED', summary: VersionSummary|null }`. Paths are relative to the root, with `/`. `mark` is the SHA-256 of the bytes on the disk, null for a deleted file. `from` is the old path of a renamed one.

Decisions:
- **Reports:** `REPORT_EXTENSIONS` of `report-files.mjs`. Used files: `filesBeside`, now also the message files (`.properties`) that a report names; only of the reports in the list and of the open one, and only if they changed.
- **How:** `ls-tree -r -z HEAD` and `ls-files -z --others --exclude-standard` (with the user's own ignore file, as `isIgnored` does), both limited to the folder unless `whole`; then hash on the disk as Git does, with and without the carriage returns, as `userRepository`. A file behind a filter that differs is `unknown`.
- **Speed:** blob and SHA-256 are kept in memory by path, size, `mtime` and `ctime`. At most 8 files are read at once. Files over `MAX_BYTES` are `unknown`.
- **renamed:** one deleted and one new report with the same content, one to one. Else two lines.
- **Left out:** ignored files, other repositories inside this one, symbolic links that lead out of the root, and anything outside the root. A used file outside the root is in `outside`.
- **Order:** the open report, then by path; a used file after its first report. `files` holds 200 at most, `more` counts the rest. `others` counts the changed files that are neither.
- **`summary`:** for changed reports shown, `summarize`, computed for the 30 first; null for the others, asked for one by one by the page.
- A `known` file of the index that is not in `HEAD` counts as new.

- [ ] **Step 1: Write the failing tests** with real Git:

| Test | Asserts |
|---|---|
| each kind of change has its line | changed, new, deleted, renamed, in a subfolder and beside; ignored file absent; `x.java` changed counts in `others` |
| the folder, then the whole repository | a report of a sibling folder only with `whole` |
| the files that a report uses | new image, library, style sheet and `.properties` with `usedBy`; an unchanged one absent; one used by two reports once, with both |
| nothing leaves the repository | `../../secret.png` in `outside`; a link to the outside and a nested repository absent |
| reading runs nothing | `filter.x.clean`, `core.fsmonitor` and hooks that create a file: no file; the filtered report is `unknown` |
| odd names | spaces, accents, leading `-`, `*`, a line break in the name |
| before the first commit | every report is `new` |
| 205 changed reports | 200 and `more: 5` |
| 2,000 reports, 10 changed | under 2 s the first time, under 0.5 s the second |

- [ ] **Step 2: Run** `./scripts/test.sh scripts/tests/106-git-changes.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** files 106, 103 and 55. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): list the changed reports and the files they use`

### Task 2: Commit several files, and the routes

**Files:**
- Modify: `server/user-git.mjs`, `server/versions-routes.mjs`, `web/src/api.ts`, `web/src/lib/versions.ts`
- Test: `scripts/tests/103-user-git.test.mjs`, `scripts/tests/104-git-routes.test.mjs`

**Interfaces:**
- `commitFiles(report, { files: { path, mark }[], message, allowPrograms, limit, grace }): Promise<{ id, subject }>`. `commitReport` stays as the call for one file.
- `GET git/changes?report=&whole=1` -> `Changes`
- `GET git/changes/compare?report=&path=` -> `{ xml, current, summary }`: from the last commit to the disk, for a changed or renamed report of the list
- `POST git/commit` also takes `files: { path, mark }[]`. Without it: the open report, as in step 1. Codes added: `NOT_IN_LIST` and `FILE_CHANGED`, both with `paths`; `NOTHING_CHOSEN`. `ASK_SECRETS` gives `secrets: { path, names }[]`.
- `GET git/marks?report=&dir=` -> `{ marks: Record<string, 'changed'|'new'> }`, by absolute path, for the Files list. Only the folders that the Files list may show.

Decisions:
- `commitFiles` lists again (`whole: true`, without the limit of 200) and refuses a name that is not there. A renamed file commits its two paths.
- New files get `add --intent-to-add` in one call; if the commit fails, only those the app added are taken back.
- The marks are compared twice: before the questions, and just before `git commit`.
- `UNSAVED` and the `FILE_CHANGED` of the daemon only concern the open report, and only if it is chosen.
- `secrets` counts what is not yet in the last commit, by file, as in step 1. `heard` masks the passwords of all the chosen files.
- After the stop of a slow check, new files are taken back too.

- [ ] **Step 1: Write the failing tests:** changed, new, deleted and renamed files in one commit with another staged file kept; three new files and a check that refuses, then a check that is stopped: none left half added, also before the first commit; `NOT_IN_LIST` for `x.java`, `../a.rptdesign`, `.git/config`, an absolute path and an ignored file; a file changed, deleted or come back: `FILE_CHANGED` with its path and no commit; passwords in two files: one question, both paths, no value; the passwords of the second file masked in a refusal; the open report unsaved and not chosen: no `UNSAVED`; the AI's key, another origin and another report refused on `POST`; compare refuses a name that is not in the list.
- [ ] **Step 2: Run** files 103 and 104. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** files 103, 104, 106, 53 and 33. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): commit several files together`

### Task 3: The list in the Git tab

**Files:**
- Create: `web/src/components/GitChanges.tsx`, `web/src/lib/git-choice.ts`
- Modify: `web/src/components/GitTab.tsx`, `web/src/components/VersionsDialog.tsx`, `web/src/lib/commit-message.ts`, `web/src/lib/versions-text.ts`
- Test: `scripts/tests/107-git-choice.test.mjs`, `scripts/tests/105-git-tab.test.mjs`

**Interfaces (pure, in `git-choice.ts`):**
- `type Choice = { reports: ReadonlySet<string>; without: ReadonlySet<string> }`: the ticked reports, and the used files that the user unticked
- `firstChoice(changes, openPath): Choice`: the open report only
- `toggle(choice, path, changes): Choice`
- `chosen(choice, changes): Change[]`: with the used files that follow
- `keepChoice(choice, before, now): Choice`: after the list is read again; what is gone is dropped, nothing new is ticked by itself except files used by a ticked report
- `suggestForMany(files: Change[], lang, t): string` in `commit-message.ts`: one report as today; several "Update Invoice, Order and 3 more" / "Mise à jour de Invoice, Order et 3 autres"; without extensions, 72 characters at most

- [ ] **Step 1: Write the failing tests** for these functions: Review Focus 5; a used file unticked stays so after a new reading; an `unknown` file starts unticked and can be ticked; a `blocked` one cannot; messages for one, two, three and nine reports in both languages.
- [ ] **Step 2: Run** files 105 and 107. Expected: FAIL.
- [ ] **Step 3: Implement** `git-choice.ts` and `suggestForMany`.
- [ ] **Step 4: Build the list** as drawn in the spec: real checkboxes with names, used files indented under their report, states in words and not by colour alone, **Compare**, the switch of the folder (kept in `localStorage`), lines for `more`, `others` and `outside`. The button says how many files. With the open report as the only change, the tab is as in step 1. A slow list shows a spinner and does not block the rest of the tab. `FILE_CHANGED` and `NOT_IN_LIST` read the list again and name the files. The question of the passwords lists each file.
- [ ] **Step 5: Unsaved work:** `onSave` is only called when the open report is ticked.
- [ ] **Step 6: Run** files 105 and 107 and the type check. Expected: PASS.
- [ ] **Step 7: Commit** `feat(git): choose the files of a commit`

### Task 4: Marks in the Files list

**Files:**
- Modify: `web/src/components/ReportFilesSidebar.tsx`, `web/src/api.ts`, `web/src/lib/workspace-files-text.ts`
- Test: `scripts/tests/96-workspace-files-search.test.mjs`

- [ ] **Step 1: Write the failing test:** the words of both marks in both languages; `git/marks` answers `{}` without Git or without a repository, and refuses a folder that the Files list may not show.
- [ ] **Step 2: Implement:** asked for once the list is shown, again after a save, a commit and a change of folder; an answer for another folder is dropped; an error shows nothing. A dot, with the word in the name read by a screen reader and in the tooltip.
- [ ] **Step 3: Run** files 96 and 104. Expected: PASS.
- [ ] **Step 4: Commit** `feat(git): marks in the Files list`

### Task 5: Real browser, tutorial and guides

**Files:**
- Modify: `web/src/lib/tour-text.ts` (tour `git`, step `commit`), `docs/USER_GUIDE.md`, `docs/TEST_GUIDE.md`, `docs/specs/GIT_COMMIT_FILES.md`, `docs/specs/GIT_COMMIT.md`, `docs/BACKLOG.md`

- [ ] **Step 1: Check in a real browser**, French and English, on a private stack with its own `HOME`: only the open report changed; four kinds of change; a used image followed, then unticked; Compare on a report that is not open; Review Focus 1; the folder switch; passwords in two files; a check that refuses with three new files; a file changed after the list was read; marks in the Files list; all of it once with the keyboard alone. Look at the screenshots, also at 900 px wide. Fix what is wrong, with a test where one can be written.
- [ ] **Step 2: Update** the tutorial step (under 190 characters), the user guide, the test guide (one row for each "Done when"), the status of the spec and the backlog.
- [ ] **Step 3: Run the whole suite**, `BIRT_TEST_CONCURRENCY=4 ./scripts/test.sh`, in the background. Expected: no failure.
- [ ] **Step 4: Commit** `docs(git): several reports in one commit`
