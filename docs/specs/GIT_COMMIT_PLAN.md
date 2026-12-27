# Git, step 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From the Git tab: commit the open report, restore it from a commit, and create a repository, with the user's own Git setup.

**Architecture:** A new `server/user-git.mjs` is the only place that runs Git with the user's setup, and only for a commit or a new repository. Every reading stays isolated, through the runner of `versions.mjs`. The Git tab moves out of `VersionsDialog.tsx` into its own file.

**Tech Stack:** Node server, the installed Git, React 19, TypeScript, `node --test`. No new package.

**Spec:** [GIT_COMMIT.md](GIT_COMMIT.md)

## Global Constraints

- Only `commitReport` and `startRepository` run with the user's setup, after a click. Reading runs nothing of the repository: no hook, filter or fsmonitor.
- Never: push, pull, fetch, amend, force, `--no-verify`, a change to the user's Git settings, another file than the open report.
- The AI has no tool and no route for this: the new routes refuse its key, like the terminal.
- A password is never in an answer, a log or a message: only the names that hold it. The text of Git goes through `maskText`.
- Texts in French and English. No em dash (U+2014) anywhere. "BIRT" is the word of the French interface for a report.
- Tests use throwaway repositories in the temporary folder, with their own `HOME`. Never the repository or the Git settings of the user.
- Builds go to a private folder (`BIRT_DAEMON_BUILD`, `BIRT_WEB_DIST`, absolute paths). Never `pnpm build`: it overwrites `web/dist`, which the running app serves. Never touch ports 4170 and 4171.
- Branch `janvier-s/git-commit`. No push, no merge.

## Review Focus

1. Another program changed the file since it was opened: nothing is committed, and the app says so (Task 2).
2. A name with spaces, accents, a leading `-` or `*`, in a subfolder of the repository: only that file is committed (Task 1).
3. The first commit of a repository with no commit yet, also when it fails (Task 1).
4. Double click, or two tabs, on **Commit**: one commit; the other gets "nothing has changed" (Task 1).
5. A check that never ends: stopped after 60 seconds with its child processes, the message kept, no `index.lock` left by us (Task 1).

---

### Task 1: `server/user-git.mjs`

**Files:**
- Create: `server/user-git.mjs`
- Modify: `server/versions.mjs` (export the isolated reader `readGit` and `realPath`)
- Test: `scripts/tests/103-user-git.test.mjs`

**Interfaces (all take the absolute path of the report):**
- `gitState(report): Promise<GitState>`, isolated:
  `{ repository: null, folder, canStart }` or `{ repository: { root, branch }, state: 'same'|'changed'|'new', blocked: null|'MERGING'|'NO_BRANCH'|'IGNORED'|'UNCHANGED'|'NO_IDENTITY', programs: string[], last: string|null }`.
  `last` is the text of the report in the last commit.
- `commitReport(report, { message, allowPrograms }): Promise<{ id, subject }>`
- `startRepository(report): Promise<{ root }>`
- Errors carry `code`: the `blocked` values, `NO_GIT`, `EMPTY_MESSAGE`, `ASK_PROGRAMS` (with `programs`), `REFUSED` (with `said`), `TOO_SLOW`, `ALREADY_GIT`, `BAD_FOLDER`.

Decisions:
- **Environment of a commit:** that of the server, without `BIRT_*`, `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` and other `GIT_*` that move the repository. Plus `GIT_TERMINAL_PROMPT=0`, `GIT_EDITOR=true`, `GIT_LITERAL_PATHSPECS=1`. Standard input only holds the message.
- **Commit:** `git commit --only -F - -- <name>`, from the folder of the report. For a file that Git does not know, `git add --intent-to-add -- <name>` first, and `git update-index --force-remove -- <name>` if the commit fails.
- **MERGING:** one of `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `rebase-merge`, `rebase-apply`, found with `git rev-parse --git-path`.
- **IGNORED:** only for a file Git does not know. It takes the user's own ignore file into account.
- **NO_IDENTITY:** no `user.name` or `user.email` in the settings or the environment. Reading settings runs nothing.
- **`programs`:** what this repository (not the user's global settings) would run at a commit: active hooks (executable, not `.sample`) in its hooks folder, and its own settings `core.hooksPath`, `core.fsmonitor`, `gpg.program`, `gpg.*.program`, `filter.*.clean`, `filter.*.process`, includes too. Names only, such as `pre-commit`.
- **ASK_PROGRAMS:** thrown when `programs` is not empty and this repository was not accepted. `allowPrograms: true` accepts it and remembers it in `trusted-repositories.json` of BIRT Studio's folder (owner only, written like its neighbours): the root, and a hash of its settings and hooks. If they change, it asks again.
- **One at a time:** commits of the same repository wait for each other in the server. The state is read again just before.
- **After 60 seconds:** `stopTree` of `programs.mjs`, then `TOO_SLOW`. The limit can be given to the function, for the test.
- **`startRepository`:** `git init` in the folder of the report. `ALREADY_GIT` if any parent has a repository. `BAD_FOLDER` for the home folder, the root of a disk, or a folder that cannot be written.

- [ ] **Step 1: Write the failing tests**, in throwaway repositories with their own `HOME` and `.gitconfig` (name "Marie", email "marie@example.test"):

| Test | Asserts |
|---|---|
| a commit holds this report only, with the name of the user | author `Marie <marie@example.test>`; files of the commit are the report alone; another staged file is still staged, a changed one still changed |
| odd names stay one file | `-a.rptdesign`, `*.rptdesign`, `été 1.rptdesign` in `sub/`, each beside `b.rptdesign`: only it is committed |
| the first commit of a new repository | after `startRepository`: no commit, state `new`; then one commit |
| a check that refuses | hook `commit-msg` writes `no ticket number`, exits 1: `REFUSED`, `said` holds it, `HEAD` the same, no staged change |
| a new file whose commit fails is not left half added | `git status --porcelain` says `?? name`, also with no commit yet |
| a check that never ends | hook `sleep 30`, limit 1 s: `TOO_SLOW` in under 5 s, `sleep` is gone, no `index.lock` |
| nothing runs before the question | hook that creates a file: `gitState` and a first `commitReport` leave no file, `ASK_PROGRAMS` with `['pre-commit']`; with `allowPrograms` it runs; the next commit does not ask; a changed hook asks again |
| reading runs nothing | `core.fsmonitor` and `filter.x.clean` set to a script that creates a file: `gitState` leaves no file |
| what blocks a commit | each `blocked` value, and `commitReport` refuses with the same code |
| two commits at once | one succeeds, the other is `UNCHANGED` |
| no repository inside another, nor in the home folder | `ALREADY_GIT`, `BAD_FOLDER` |

- [ ] **Step 2: Run** `./scripts/test.sh scripts/tests/103-user-git.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the module.
- [ ] **Step 4: Run** files 103 and 52. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): commit one report with the user's own setup`

### Task 2: Routes

**Files:**
- Modify: `server/versions-routes.mjs`, `web/src/api.ts`, `web/src/lib/versions.ts` (types)
- Test: `scripts/tests/104-git-routes.test.mjs`

**Interfaces (under `/api/versions/`, errors as today: status 409 and `code`):**
- `GET git/state?report=` -> `GitState` without `last`, plus `summary` (from the last commit to now, null for a new file) and `secrets: string[]` (from `withoutSecrets(...).found`, empty if the last commit already holds the same names)
- `POST git/commit` `{ message, allowSecrets?, allowPrograms? }` -> `{ id, subject }`. Codes added: `ASK_SECRETS` (with `secrets`), `FILE_CHANGED`, `UNSAVED`
- `POST git/start` -> `{ root }`
- `POST git/<commit>/restore` -> `{ xml }`, like `/<version>/restore`: read the commit first, then save the state of now with `kind: 'restore'`
- `api.gitState`, `api.gitCommit`, `api.gitStart`, `api.restoreCommit`; `ApiError` carries `said`, `programs` and `secrets`.

Decisions: a commit takes the file on the disk. `FILE_CHANGED` when `/api/file-state` of the daemon says that another program changed it. `UNSAVED` when the open report has changes that are not saved. Order of refusals: `REPORT_CHANGED`, `FILE_CHANGED`, `UNSAVED`, blocked, `ASK_SECRETS`, `ASK_PROGRAMS`. After a commit or a start, the other tabs are told as for a saved version.

- [ ] **Step 1: Write the failing tests**, with a private stack on ports 4804 and 4805: a commit through the route; `X-Birt-Report` of another report refused; the key of the AI refused (401 or 403, as `scripts/tests/31-terminal.test.mjs` checks) on the three `POST`; the file changed on the disk gives `FILE_CHANGED` and no commit; a report with `odaPassword` gives `ASK_SECRETS` with the name of its connection and no trace of the value in the answer, then commits with `allowSecrets`, then does not ask again; restore gives the old text and adds one version of kind `restore`.
- [ ] **Step 2: Run** the file. Expected: FAIL, 404.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** files 104, 53, 09 and 33. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): routes to commit, start and restore`

### Task 3: The Git tab

**Files:**
- Create: `web/src/components/GitTab.tsx`, `web/src/lib/commit-message.ts`
- Modify: `web/src/components/VersionsDialog.tsx`, `web/src/App.tsx`, `web/src/i18n.ts` (`versions`)
- Test: `scripts/tests/105-git-tab.test.mjs`

**Interfaces:**
- `suggestMessage(summary: VersionSummary | null, fileName: string, lang: Lang, t: Messages): string`: one line, 72 characters at most, cut at a word with `...`; from the first lines of `summaryLines`; `Add <name>` / `Ajout de <name>` for a new file.

- [ ] **Step 1: Write the failing tests:** `suggestMessage` for a changed label, a new file, a very long list and a code-only change, in both languages; each error code of tasks 1 and 2 has its text in both languages.
- [ ] **Step 2: Run** file 105. Expected: FAIL.
- [ ] **Step 3: Move** the Git tab to `GitTab.tsx` with no change of behaviour. Type check.
- [ ] **Step 4: Build the commit box** as drawn in the spec: message (the suggestion can be edited, and is not replaced once the user has typed), **Commit** or **Save and commit**, the reason when it is off. Remove the "read only" badge. `ASK_SECRETS` and `ASK_PROGRAMS` become questions in the tab, **Cancel** first. `REFUSED` shows `said` in a box that scrolls and keeps the message. `NO_IDENTITY` shows the two commands with **Run in terminal** (`typeCommand` of `useStudio`): `git config --global user.name "Your name"` and `git config --global user.email "you@example.com"`.
- [ ] **Step 5: Add Restore** to each commit, with the same question and flow as a version, and **Start using Git** (it names the folder) in the empty state.
- [ ] **Step 6: Run** file 105 and `web/node_modules/.bin/tsc -b` in `web`. Expected: PASS.
- [ ] **Step 7: Check in a real browser** with a scratch script (`playwright-core` of `scripts/tests-e2e`), on a private stack with its own `HOME`, in both languages: start, first commit, change, **Save and commit**, a check that refuses, the two questions, restore then **Undo**. Look at the screenshots.
- [ ] **Step 8: Commit** `feat(git): commit, restore and start from the Git tab`

### Task 4: Tutorial and guides

**Files:**
- Modify: `web/src/lib/tours.ts`, `web/src/lib/tour-text.ts`, `web/src/components/TourGuide.tsx`, `web/src/components/TourPicture.tsx`, `server/ai-plan.mjs` (`UI_TAGS`), `docs/USER_GUIDE.md`, `docs/TEST_GUIDE.md`, `docs/specs/GIT_COMMIT.md`, `docs/BACKLOG.md`
- Test: `scripts/tests/56-tours.test.mjs`, `scripts/tests/95-diagnostics-axelor.test.mjs`

**Interfaces:** tour id `git`, last in `TOUR_IDS` and in the `expert` topic, `needsReport: true`, no exercise. Titles: "Git" and "Tuto Git".

- [ ] **Step 1: Add the id**, run file 56. Expected: FAIL.
- [ ] **Step 2: Add the steps**, each text under 190 characters, in both languages. All target the **Versions et Git** button, as the `versions` tour does.

| Step | Says |
|---|---|
| `why` | Versions are for you, on this computer. Git keeps the history of a folder and can be shared with a team |
| `start` | Tab Git, Start using Git. It creates the history of the folder and sends nothing |
| `commit` | Read the suggested message, change it if needed, Commit. Only this report is in it |
| `restore` | Compare, then Restore. The state of now is kept first, and Undo works |

- [ ] **Step 3: Add** its tip (a password in a report stays in Git for ever), icon (`GitBranch`), drawing and `[[tour:git]]`. Test 95: the Expert topic is now completed by `git`.
- [ ] **Step 4: Update the guides**: the user guide section "Versions d'un BIRT" no longer says that the Git tab is read only; test guide rows for each "Done when" of the spec; status of the spec; backlog.
- [ ] **Step 5: Run the whole suite**, `BIRT_TEST_CONCURRENCY=4 ./scripts/test.sh`. Expected: no failure.
- [ ] **Step 6: Commit** `feat(tours): Git, with its guides`
