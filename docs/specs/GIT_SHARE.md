# Spec: Git, step 3: receive and send (pull and push)

Status: **approved and built on 2026-12-27**, to be tested by the user, above all with a real server (SSH or HTTPS). Plan: [GIT_SHARE_PLAN.md](GIT_SHARE_PLAN.md). Follows [GIT_COMMIT.md](GIT_COMMIT.md) and [GIT_COMMIT_FILES.md](GIT_COMMIT_FILES.md), whose rules all stay, except "no push, no pull, no network".

## Why

Steps 1 and 2 make commits, but they stay on the computer. To share them, or to get the work of a colleague, the user must still know the commands. The hard moment is when two people have changed the same report: Git then writes its marks in the XML, and the report no longer opens.

## What the user gets

In the **Git** tab, one line under the branch:

```
 main   ● 2 changes in "invoices"
 With the team (origin)   3 to receive · 2 to send   checked at 14:02
                                     [Check] [Receive] [Send]
```

1. **Check**: asks the server what is new. Nothing changes in the reports.
2. **Receive** (pull): shows the commits that arrive and the reports they change, then brings them in.
3. **Send** (push): shows the commits that leave and the address they go to, then sends them. If the team has sent something in between, the app says to receive first.
4. **The same report changed on both sides**: the app asks, for each one:

```
 Invoice.rptdesign was changed by you and by Marie.
 ( ) Keep mine   ( ) Take Marie's   [Compare]
```

   Nothing is chosen in advance. The side not kept stays in the Git history, where **Restore** finds it.
5. **First time**: a branch that the server does not know yet can be sent, after a question that shows the address. Without any server, one sentence says how to add one, with **Run in terminal**.

In French: **Vérifier**, **Recevoir**, **Envoyer**, with "pull" and "push" in the tooltips.

## Rules

- **Only a click uses the network.** No check in the background, none when the tab opens: "checked at" says how old the numbers are.
- **The sign-in already on the computer**: SSH keys, the keychain, Git's credential manager. BIRT Studio asks for no password, keeps none, and has no GitHub or GitLab account. If the sign-in fails, or the server is not known yet, the app says so, with the command and **Run in terminal**.
- **Never force.** Only the current branch is sent, to the branch of the same line. No tags, no other branch, nothing deleted on the server.
- **Receive happens entirely or not at all.** A merge is prepared apart, without touching a file, and put in place in one step. No half-finished merge, and no Git marks in a report.
- **Two versions of a report are never mixed**, even where Git could do it: two changes can each be right and give a broken report together. The user chooses one. Files that are not reports are merged by Git; if it cannot, the app changes nothing and sends the user to the terminal.
- **Work that is not committed is safe.** If a file that arrives also has changes not committed here, nothing is received and the files are named: "Commit these first". The same goes for unsaved changes in the open report. Other changed or staged files stay as they are.
- **The open report** is kept as a version of BIRT Studio before it is replaced, then the page shows the new one.
- **Passwords**: the files in the commits to send are searched, because some commits may come from the terminal. One question names the files, never a value, and says that everyone with access to the server will be able to read them. **Cancel** comes first.
- **Programs of the repository**: the question of step 1, now also for what runs when sending or receiving, and for a sign-in program or a connection command set by the repository itself.
- **Slow or offline**: a **Stop** button, and a limit of 2 minutes, because a sign-in window may be open. After a stopped **Send**, the app checks what the server has before saying anything.
- The address is shown without any password it holds, and so are the messages of the server.

After the first review (2026-12-28):

- **Only what the server says now counts.** Check and Send ask for its branches. The local copies of branches that it deleted hide nothing, neither from the list nor from the search for passwords. If more would go than what was shown, nothing is sent.
- **After a stopped Send**, the app says that the commits are not there yet and may still arrive, unless nothing was sent.
- **Receive that stops in the middle** (closed folder, full disk): what Git had written is put back, and only that. What cannot be put back is remembered, and the next Receive finishes. Closed folders and missing space are looked for before.
- **The address to send to** can be another one when the settings of the user (global or system) say so: it is the one that is shown and asked. When the repository says so, only Send is off.
- **What is really sent is searched**: `git replace`, grafts and the commit-graph are ignored.
- **More settings are asked about**: proxies, servers that are not checked, cookies, redirects, push options, and those of Git LFS, also in `.lfsconfig`.
- **A history with several common points**: a report changed here since one of them and by the team since another is a question too.
- The AI can do none of this: no tool and no route.

## Approaches for two sides that both moved

| Approach | Trade-off | Verdict |
|---|---|---|
| The user chooses, report by report | Safe, and clear without knowing Git. The other change must be made again by hand | **Recommended** |
| Let Git merge the XML when it can | Less to choose, but it can give a broken report without a word | No |
| Receive only when nothing was committed here, else the terminal | Least work, but in a team both sides move all the time: the feature would often stop at the terminal | No |
| Merge two reports element by element | Best for the user, but a big project of its own | Perhaps later |

## Technical outline

- `server/git-share.mjs` (new): `shareState`, `check`, `receive`, `send`. It uses the user's setup through `userGit`, one action at a time for a repository.
- **Check**: `git fetch` of the one server and branch, without tags or submodules.
- **Receive**: if nothing was committed here, `git merge --ff-only`. Else the merge is computed with `git merge-tree --write-tree`, the chosen reports are put in it through a temporary index, `git commit-tree` makes the commit, and `git merge --ff-only` moves to it.
- **Checked by hand on Git 2.54**: a staged file and an unrelated change stay; an overlap makes Git refuse and nothing moves; a normal `git merge` refuses as soon as something is staged, this way does not.
- **Which reports changed on both sides**: names compared between the common ancestor and each side, without reading the files of the disk.
- **Send**: `git push` with the full name of the branch, never `--force`. The commit that was shown is the one sent.
- `merge-tree` needs Git 2.38 (2022). With an older one, or with a history that is not complete (shallow), only the simple case works and the app says why.
- `versions-routes.mjs`: `GET git/share`, `POST git/check`, `POST git/receive`, `POST git/send`, with the checks of their neighbours.
- `GitTab.tsx`: the line and its questions go in a new `GitShare.tsx`.
- French and English, the two guides, and one more step in the Git tutorial.

**Known cost of this way**: a check of the team that only runs on a merge (`pre-merge-commit`, `commit-msg`) does not run on **Receive**. Those that run when sending do. If the user signs their commits, the merge is signed too.

## Done when

- [ ] Receive and send work with a second copy of the repository, over a local server and over SSH or HTTPS with a sign-in (tests, and one real try). Done: a local folder and HTTP on this computer, with a sign-in refused and accepted. Left for the user: a real server.
- [x] The same report changed on both sides: each choice gives exactly the chosen file, and the other stays in the history (test).
- [x] Stopped, refused or offline at any moment: files, staged work and branch are as before (tests).
- [x] Changes not committed or not saved that would be replaced: nothing is received, and they are named (tests).
- [x] The team sends between the check and the click: nothing is forced, and the app says to receive first (test).
- [x] A password in a commit made from the terminal asks first, and no value or address password is ever shown (tests).
- [x] Nothing of the repository runs before its question, and opening the tab uses no network (tests).
- [x] The open report shows the received content, and its old content is in the versions (real browser, French and English).

## Not included

- Creating, changing or merging branches; pull requests.
- GitHub and GitLab accounts, and creating a repository on a server.
- Getting a repository for the first time (clone): in the terminal.
- Checking in the background.
