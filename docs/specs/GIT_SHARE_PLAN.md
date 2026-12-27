# Git, step 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Receive the commits of the team and send one's own from the Git tab.

**Architecture:** A new `server/git-share.mjs` holds check, receive and send, on top of `userGit` and `oneAtATime` of `user-git.mjs`. A merge is built apart with plumbing commands, then `git merge --ff-only` moves to it. The page gets `GitShare.tsx`.

**Tech Stack:** Node server, the installed Git, React 19, TypeScript, `node --test`. No new package.

**Spec:** [GIT_SHARE.md](GIT_SHARE.md), on top of [GIT_COMMIT.md](GIT_COMMIT.md) and [GIT_COMMIT_FILES.md](GIT_COMMIT_FILES.md)

## Global Constraints

- All the rules of steps 1 and 2 stay, except "no push, no pull, no network". Their tests (103 to 107) stay and pass.
- Network only after a click. Never `--force`, `--force-with-lease`, `+` in a refspec that is sent, `--no-verify`, `--tags`, or a deletion on the server.
- No file of the user changes before the last command of Receive, and that command changes all or nothing.
- Nothing set by the repository runs before its question. The AI has no tool and no route.
- A password value, also one in an address, is never in an answer, a log or a message.
- Texts in French and English, for someone who does not know Git. No em dash (U+2014).
- Tests use throwaway repositories with their own `HOME`, and servers on this computer only. Builds go to a private folder. Never `pnpm build`, `web/dist`, `daemon/build`, or ports 4170 and 4171.
- Branch `janvier-s/git-share`. No push of the project, no merge.

## Review Focus

1. An ignored or new local file has the name of a file that arrives: `git merge` replaces an ignored one without a word, so `--no-overwrite-ignore` is needed (Task 3).
2. One side renamed or deleted a report that the other changed: Git would mix them under the new name. The user must be asked (Task 3).
3. The team sends, or the user commits in a terminal, between what is shown and the click: only what was shown is received or sent, or nothing (Tasks 3 and 4).
4. Stop, or the time limit, while files are being put in place: that part is never interrupted (Task 3).
5. The repository itself sets a program for the connection or the sign-in (`core.sshCommand`, `credential.helper`, an `ext::` address): asked before the first use of the network (Task 1).

---

### Task 1: The state, and Check

**Files:**
- Create: `server/git-share.mjs`
- Modify: `server/user-git.mjs` (export what is shared; programs by moment)
- Test: `scripts/tests/108-git-share.test.mjs`

**Interfaces:**
- `shareState(report): Promise<Share>`, without network
- `Share = { server: null | { name, address }, branch, isPublished, checkedAt: number|null, head, theirs, receive: Commit[], send: Commit[], moreReceive, moreSend, blocked }`. `Commit = { id, subject, author, at, reports: string[] }`, 50 of each at most. `head` and `theirs` are commit ids.
- `check(report, { allowPrograms, limit }): Promise<Share>`
- `stopNetwork(report): Promise<void>`
- `checkPrograms(root, around, allowed, moment)`, with `moment` = `'commit'` (default) or `'share'`

Decisions:
- **Server and branch:** the upstream of the current branch. Without one, the only remote, or `origin` if there are several, and `isPublished: false`. `blocked` codes: those of `repositoryBlocked`, and `NO_SERVER`, `NO_COMMIT`, `MANY_SERVERS` (several, no `origin`, no upstream), `OTHER_ADDRESS` (`pushurl`, `pushRemote` or `remote.pushDefault` sends elsewhere: terminal), `UPSTREAM_GONE`.
- **Address:** `git remote get-url`, without user and password. Never the raw one.
- **Fetch:** `fetch --no-tags --no-prune --no-recurse-submodules --no-auto-maintenance --no-write-fetch-head <remote> +refs/heads/<x>:<tracking ref>`. The `+` is only for the local copy of what the server has.
- **`checkedAt`** is kept in memory, by root and branch. After a restart: "not checked yet".
- **Programs of the moment `share`:** those of `RUNS`, and set by the repository: `core.sshcommand`, `core.gitproxy`, `core.askpass`, `credential.*helper`, `filter.*.smudge`, `merge.*.driver`, `remote.*.(uploadpack|receivepack|vcs|proxy)`, `url.*.insteadof` and an address of the form `<word>::`; the hooks `pre-push`, `post-merge`, `reference-transaction`, `post-index-change`. Trust is kept apart, under its own key in `trusted-repositories.json`: a yes for commits is not a yes for the network, and the marks given before stay good.
- **Limits:** 2 minutes. `stopNetwork` uses `stopAll`. Codes: `STOPPED`, `TOO_SLOW`, `SIGN_IN`, `UNKNOWN_HOST`, `OFFLINE`, `NOT_FOUND`, else `REFUSED` with `said`. Git speaks the language of the user: run these with `LC_ALL=C` to tell the cases apart.
- `GIT_TERMINAL_PROMPT=0` stays. No setting of SSH is replaced.

- [ ] **Step 1: Write the failing tests** with a bare repository as the server and a second copy as the colleague: numbers and commits on each side; opening runs no `fetch` (an address that leaves a trace); each `blocked` code; address with `user:pass@`; the programs of the list above ask first, each leaving a trace if it ran; a yes for a commit does not count here; stop and time limit with a server that never answers; sign-in refused and accepted, over HTTP on this computer with `git http-backend` and a credential helper of the test `HOME`; tags and other branches do not arrive.
- [ ] **Step 2: Run** `./scripts/test.sh scripts/tests/108-git-share.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** files 108, 103 and 106. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): what there is to receive and to send`

### Task 2: Two sides that both moved

**Files:**
- Modify: `server/git-share.mjs`
- Test: `scripts/tests/108-git-share.test.mjs`

**Interfaces:**
- `incoming(repository, { head, theirs }): Promise<{ paths: string[], both: { path, mine: 'changed'|'deleted', theirs: 'changed'|'deleted', authors: string[] }[] }>`
- `buildMerge(repository, { head, theirs, choices: Record<string, 'mine'|'theirs'> }): Promise<string>`: the id of the commit to move to. Changes no file, no branch, no index.

Decisions:
- **Changed on both sides:** `diff-tree -r -z --no-renames` from the common ancestor to each side, paths that are in both, with different results. For reports, templates and libraries (`REPORT_EXTENSIONS`), always a question. The same result on both sides is no question.
- **Merge:** `merge-tree --write-tree -z` with `merge.renames=false` (checked on Git 2.54: without it, a report renamed here and changed there is mixed). Then `read-tree` in a temporary index (`GIT_INDEX_FILE`), each chosen report put in or taken out, `write-tree`, `commit-tree` with both parents, and `-S` when `commit.gpgSign` is on.
- What is left in conflict and is not a report: `OTHER_CONFLICTS` with `paths`, terminal. A path that is a file on one side and a folder on the other: the same.
- `OLD_GIT` before 2.38, `NOT_COMPLETE` for a shallow history or no common ancestor. Only when both sides moved.
- Message: "Merge the work of the team (origin/main)", in the language of the page, sent by it as `lang`.

- [ ] **Step 1: Write the failing tests:** both choices, byte by byte; two changes that Git could mix; renamed here and changed there; deleted here and changed there, each choice; the same change on both sides; a text file that Git merges and one that it cannot; signed when asked (a false `gpg` of the test `HOME`); shallow; the index, the branch and the files are identical after each.
- [ ] **Step 2: Run.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** file 108. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): choose between two versions of a report`

### Task 3: Receive

**Files:**
- Modify: `server/git-share.mjs`, `server/versions-routes.mjs`, `web/src/api.ts`, `web/src/lib/versions.ts`
- Test: `scripts/tests/108-git-share.test.mjs`, `scripts/tests/109-git-share-routes.test.mjs`

**Interfaces:**
- `receive(report, { head, theirs, choices, lang, allowPrograms }): Promise<{ id, paths: string[], isOpenChanged: boolean }>`
- `GET git/share?report=` -> `Share`; `GET git/share/compare?report=&path=` -> `{ mine, theirs, summary }`, passwords hidden as in step 2; `POST git/check`, `POST git/receive`, `POST git/stop`
- Codes: `MOVED`, `ASK_SIDES` with `both`, `WOULD_REPLACE` with `paths`, `UNSAVED`, `OPEN_DELETED`

Decisions:
- **No network:** it receives what the last Check showed. `head` and `theirs` are those that the page showed; if either is another now: `MOVED`, and the state is read again.
- **Before moving:** the paths that change between `head` and the target are compared with the disk: changed, staged, new or ignored here, or a name that differs only by case: `WOULD_REPLACE` with all of them. Reading runs nothing, as in step 2.
- **The open report:** `UNSAVED` only if it is one of the paths. Its state is first saved as a version of BIRT Studio (kind `restore`); if that fails, nothing is received. If it would be deleted: `OPEN_DELETED`, "open another report first".
- **Moving:** `merge --ff-only --no-overwrite-ignore --no-autostash --no-verify-signatures <id>` with `core.hooksPath` as the user has it. No Stop here, and a limit of 10 minutes, because Git LFS can download at this moment. If Git refuses, the branch and the files are checked to be as before and `said` is shown.
- A merge commit that was built and not used stays as an object that nothing names: Git cleans it by itself.
- After it: `changed(report)`, and the page loads the open report again with the existing way for a file changed by another program.

- [ ] **Step 1: Write the failing tests:** simple case; both sides; Review Focus 1, with a new and an ignored file; staged and unstaged work elsewhere is identical (`status`, `diff`, `diff --cached`); the overlap is named and nothing moves; `MOVED` on each side; open report unsaved and concerned, unsaved and not concerned, deleted; its version exists after; a `post-merge` hook asks first; the AI's key, another origin and another report refused on each `POST`.
- [ ] **Step 2: Run** files 108 and 109. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** files 108, 109, 104, 53 and 33. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): receive the work of the team`

### Task 4: Send

**Files:**
- Modify: `server/git-share.mjs`, `server/versions-routes.mjs`
- Test: `scripts/tests/108-git-share.test.mjs`, `scripts/tests/109-git-share-routes.test.mjs`

**Interfaces:**
- `send(report, { head, allowPrograms, publish }): Promise<Share>`
- `POST git/send`. Codes: `MOVED`, `RECEIVE_FIRST`, `ASK_PUBLISH` with `address` and `branch`, `ASK_SECRETS` with `secrets: { path, names }[]`, `NOTHING_TO_SEND`, `SEND_UNKNOWN`

Decisions:
- `push --no-follow-tags --recurse-submodules=no --porcelain <remote> <head>:refs/heads/<x>`. The id, not the name of the branch: a commit made after the click does not go.
- If the last Check already shows something to receive: `RECEIVE_FIRST`, without network. Refused by the server because it moved: a Check, then `RECEIVE_FIRST`. Refused by a rule of the server (protected branch): `REFUSED` with `said`.
- **First time:** `ASK_PUBLISH`, then after the push `branch --set-upstream-to`. This is the only setting that the app writes, and the question says that the branch will follow the server.
- **Passwords:** each version of each text file in the commits to send, also one that a later commit took away, since it goes too. Known: what the server has already (`theirs`, or nothing). `rev-list <head> --not --remotes=<remote>`. Each blob is read once; over `MAX_BYTES`, it is named as "could not be searched" in the same question. The search has no effect on the memory beyond one blob at a time.
- **After a stop or a cut line:** ask the server with a Check. If it has `head`: done. If not: say that nothing was sent. If it cannot be asked: `SEND_UNKNOWN`, "check again later".

- [ ] **Step 1: Write the failing tests:** the commits arrive, and nothing else (tags, other branches, a commit made after); Review Focus 3; a server that moved is never overwritten; protected branch by a `pre-receive` hook, its words shown and masked; first time, no and yes; a password added then taken away in two commits asks; one that the server already has does not; no value in any answer; `pre-push` asks first, and can refuse; stopped before and after the server has taken it; address with a password in the words of Git.
- [ ] **Step 2: Run.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** files 108, 109, 103 and 104. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): send commits to the team`

### Task 5: The line in the Git tab

**Files:**
- Create: `web/src/components/GitShare.tsx`, `web/src/lib/git-share.ts`
- Modify: `web/src/components/GitTab.tsx`, `web/src/lib/versions-text.ts`
- Test: `scripts/tests/110-git-share-page.test.mjs`

**Interfaces (pure, in `git-share.ts`):**
- `shareLine(share, now, lang)`: the words of the line
- `type ShareOrder = { action: 'check'|'receive'|'send', head, theirs, choices, allowed }`: as in step 2, a question keeps its order and its yes sends exactly that
- `isAnswered(both, choices): boolean`

Decisions:
- Without a server: one sentence and the command `git remote add origin <address>` in the terminal, typed and not run, for the user to complete.
- One action at a time, with Commit. While the network works: a spinner, what is happening, and **Stop**. Then **Stop** goes away while the files are put in place.
- **Receive** first lists the commits and the reports, and which one is open. The two sides are radio buttons with names, none chosen, and Receive stays off until each is answered.
- Focus goes to a question when it appears, and back to its button after. Numbers and results are read by a screen reader (`role="status"`).
- Each code has its sentence in both languages. `SIGN_IN` and `UNKNOWN_HOST` offer `git fetch` with **Run in terminal**.
- An answer for another report is dropped.

- [ ] **Step 1: Write the failing tests** for the pure functions, for the sentence of each code in both languages, and for a yes that sends its own order after the state has changed.
- [ ] **Step 2: Run** file 110. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** files 110, 105 and 107 and the type check. Expected: PASS.
- [ ] **Step 5: Commit** `feat(git): check, receive and send in the Git tab`

### Task 6: Real browser, tutorial and guides

**Files:**
- Modify: `web/src/lib/tour-text.ts` and the tour `git`, `docs/USER_GUIDE.md`, `docs/TEST_GUIDE.md`, `docs/BACKLOG.md`, the status of the three specs, and "no push, no pull" in the guide and in step 1

- [ ] **Step 1: Check in a real browser**, French and English, on a private stack with its own `HOME`, a server on this computer and a second copy as the colleague: nothing to do; receive with the open report changed, and its old content in the versions; both sides, with Compare and each choice; `WOULD_REPLACE`; unsaved; the team sends just before Send; first time; password; sign-in refused; Stop; no server. All of it once with the keyboard alone, and at 900 px wide. Look at the screenshots. Fix what is wrong, with a test where one can be written.
- [ ] **Step 2: Update** the tutorial (one step, under 190 characters), the guides (one row for each "Done when"), the specs and the backlog.
- [ ] **Step 3: Run the whole suite**, `BIRT_TEST_CONCURRENCY=4 ./scripts/test.sh`, in the background. Expected: no failure.
- [ ] **Step 4: Commit** `docs(git): receive and send`
