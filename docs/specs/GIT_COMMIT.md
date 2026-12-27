# Spec: Git, step 1: commit this report

Status: **approved and built on 2026-12-27**, to be tested by the user. Plan: [GIT_COMMIT_PLAN.md](GIT_COMMIT_PLAN.md).

## Why

BIRT Studio keeps its own versions, and shows the Git history of the user's repository, but only to read. To commit, the user must leave the app or know the commands. The user wants the app to "really lean into Git usage".

Who it is for: a report author who shares reports with a team through Git, with or without knowing its commands.

## What the user gets

In **Versions et Git**, tab **Git**:

```
 main   ● Changed since the last commit
 [ Total added to "Sales", label "Title" changed          ] [Commit]

 Today
  o Fix the VAT total     a1b2c3d4 · Marie · 14:02   [Compare] [Restore]
```

1. **Commit**: this report only. The message is suggested from what changed since the last commit, and can be edited. The report is saved first if needed, and the button then says **Save and commit**.
2. **Restore** a commit: the current state is first kept as a version of BIRT Studio, then the report takes the old content, not saved. **Undo** works, as for the versions of today.
3. **Start using Git**, when the folder has no repository: it shows the folder, creates the repository, and commits nothing. The user then makes the first commit.

## Rules

**The user's own Git setup** (chosen by the user, 2026-12-27): their name, signature, filters and the checks of the team (hooks) apply, as in a terminal.

- Only a click on **Commit** or **Start using Git** uses that setup. The status and the history keep the isolated reading of today, which runs nothing from the repository.
- A check can run a program of the repository. If this repository would run some, the user is asked first, once for each repository, with their names. If one of these programs, or a script of Husky (`.husky/*`), is changed, it asks again. What they call in turn (another script, a package, a settings file) cannot all be followed, and the question says so. (Changed while planning: the existing trust question is about the Java code of a report, and would not show for a harmless report in a harmful repository.)
- No push, no pull, no network at a commit (step 3 adds them as separate buttons, see [GIT_SHARE.md](GIT_SHARE.md)). No amend, no forced action, no change to the settings of Git.
- Other files are never committed, and what the user has already prepared (staged) stays as it is.
- The AI cannot commit: no tool and no route for it.

**Passwords.** Before a commit, the report is searched with the existing `withoutSecrets`. If it holds a password, the user is told where (names of the connections, never the value) and that Git keeps it for ever. Choices: **Cancel** (first) or **Commit anyway**. A password already in the last commit does not ask again.

**When Commit is not possible**, the button is off and one sentence says why: a merge or a rebase is not finished, the file is ignored by Git, or nothing has changed. Outside any branch (detached), it is off too: the commit would be easy to lose.

**When Git refuses**, the message stays in its box and the app shows what Git or the check of the team said (passwords masked), for example "no ticket number". Two cases get their own help:

- No name or email in Git: the two commands to set them, with **Run in terminal**.
- A signature or a check that waits for an answer: stopped after 60 seconds, with the advice to commit from the terminal. It is interrupted first, as with Ctrl+C, and has 10 seconds to put back the files it had set aside, then 5 seconds after a second signal. If the interrupt was not enough, the user is told that other files may have been left changed.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| The user's own Git setup | Right name, signature and team checks. A check can refuse, so its answer must be shown | **Chosen by the user** |
| In isolation, like the private versions | Predictable, but skips the checks of the team | No |
| Type the command in the terminal | Least work, but beginners must understand the answers of Git | No, stays possible |

## Technical outline

- `server/user-git.mjs` (new): `commitReport`, `startRepository`, `commitState`. It runs Git with the user's environment, without the variables of BIRT Studio, and without a terminal prompt. `versions.mjs` keeps its isolated `runGit`.
- Commit: `git commit --only -F - -- <file>`. A new file first gets `git add --intent-to-add`, undone if the commit fails. Checked by hand on Git 2.54: the other staged files stay staged.
- Before the commit, the server checks that the file on disk is the one the page showed, and again, by its hash, when its turn comes. Else it refuses and the page reloads the state.
- `versions-routes.mjs`: `POST git/commit`, `POST git/start`, `POST git/<commit>/restore`, with the checks of its neighbours and `X-Birt-Report`.
- Suggested message: `summarize` between the last commit and now, then `summaryLines`, in the language of the app, 72 characters at most. New file: "Add <name>".
- `VersionsDialog.tsx` is already long: the Git tab moves to `GitTab.tsx`.
- French and English, the two guides, and a short "Git" tutorial.

Changed while building:

- Git 2.54 also runs checks written in the settings (`hook.<name>.command`): they are asked about too, as are `gpg.ssh.defaultKeyCommand` and `gc.recentObjectsHook`. Hooks that never run at a commit, such as `pre-push`, are not.
- A password asks again when its value is not in the last commit, also under the same name.
- A name is given to Git as `:(literal)<name>`, not through `GIT_LITERAL_PATHSPECS`: the checks of the team would inherit that variable.
- Hooks are the user's own only when their global or system `core.hooksPath` names the folder and the way to it, links included, never goes through the repository.
- The bytes checked for passwords are the ones committed: if the file changes while a commit waits its turn, it is refused.
- A file renamed only by its capital letters, on a disk that ignores them, is refused with its own sentence.
- Behind a filter, the state is "unknown", never "changed" (except with Git LFS since step 2, see GIT_COMMIT_FILES.md), and a commit that does not hold a report is neither compared nor restored. The filter itself never runs to know.
- "Not saved" includes what is typed and not applied yet. The message is kept for each report until its commit, while the app is open.
- Windows has no interrupt to send to another program: a slow check is stopped by force there, always with the warning.
- A check of the repository, once accepted, can itself add other files to the commit, as in a terminal.

## Done when

- [x] A commit holds this report only, with the user's name; other staged files stay staged (test).
- [x] A check that refuses: its text is shown, nothing is committed, the message is kept (test).
- [x] A new file whose commit fails is not left half added (test).
- [x] A password asks first, and its value is never shown (test).
- [x] Nothing of the repository runs before the question (test).
- [x] No name in Git, ignored file, merge under way, no branch: each has its sentence (tests).
- [x] **Restore** keeps a version of now, and **Undo** goes back (test).
- [x] **Start using Git** creates a repository and no commit; never inside another repository (test).
- [x] Checked in a real browser, in French and English.

## Not included

- The other files of the folder: step 2, built, see [GIT_COMMIT_FILES.md](GIT_COMMIT_FILES.md).
- Push and pull: step 3, built, see [GIT_SHARE.md](GIT_SHARE.md).
- Branches, merges and conflicts: in the terminal. Merging the XML of a report can break it.
- GitHub and GitLab accounts ([SETTINGS.md](SETTINGS.md) leaves them out).
