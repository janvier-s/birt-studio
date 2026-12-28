# Spec: Git, step 2: several reports in one commit

Status: **approved and built on 2026-12-27**, to be tested by the user. Plan: [GIT_COMMIT_FILES_PLAN.md](GIT_COMMIT_FILES_PLAN.md). Follows [GIT_COMMIT.md](GIT_COMMIT.md), whose rules all stay, except "this report only".

## Why

Step 1 commits the open report alone. A change often touches several reports, and a report can use an image, a library or a style sheet beside it: committed without them, it is broken for the team. The user wants to commit the changed reports of a folder together.

## What the user gets

In the **Git** tab, a list above the message:

```
 main   ● 4 changes in "invoices"            [This folder | Whole repository]
 [x] Invoice.rptdesign        Total added          (open)
     [x] logo.png             new, used by Invoice
 [ ] Order.rptdesign          2 labels changed     [Compare]
 [ ] Old quote.rptdesign      deleted
 2 other changed files are not reports: left alone
 [ Total added to "Sales"                    ] [Commit 2 files]
```

1. **The list**: changed, new, deleted and renamed reports, templates and libraries, with a few words on what changed.
2. **Ticked at first**: the open report and the changed files it uses, nothing else. If only the open report has changed, the tab looks and works as in step 1.
3. **Files used by a report** (images, libraries, style sheets, scripts) are shown under it, and follow its tick. Each can be unticked. One used by two reports is shown once and names both.
4. **Compare** works on each changed report of the list, without opening it.
5. **Marks in the Files list** of the side bar: a dot and a word for a screen reader, "changed" or "new".
6. **Where**: the folder of the open report and its subfolders. A switch shows the whole repository. The choice is kept.

## Rules

- **Only what is ticked is committed.** The server gets the names, checks each one again, and refuses any that is not in the list it would show itself. What the user had already prepared (staged) stays.
- **What was seen is what goes in.** The page sends the mark (hash) of each ticked file. If one has changed since, nothing is committed, the list is read again and the file is named.
- **All or nothing**: one commit with everything ticked, or none. New files are not left half added if it fails.
- **Passwords**: every ticked text file is searched. One question names the files and where in each, never a value. **Cancel** comes first.
- **Checks of the team**: one commit, so they run once, with the question of step 1.
- **Unsaved work** only exists for the open report: it is saved first if it is ticked, and left alone if not.
- **Reading runs nothing of the repository.** `git status` can run its filters, so it is not used: the app compares the content itself, as in step 1. A file behind a filter is shown as "cannot tell", unticked and last. With Git LFS the app can tell, see below.
- **Not in the list**: files that Git ignores, links that lead out of the repository, other repositories inside this one, and files used by a report but kept outside the repository. For the last ones, a line says that the team will not get them.
- The AI cannot commit, as in step 1.

**Suggested message**: one report, as today. Several: "Update Invoice, Order and 3 more". It follows the ticks until the user types.

**Large folders**: at most 200 lines are shown, and a line says how many more there are. Only what is shown can be ticked.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| A list in the Git tab | One place for Git, and as simple as today with one report | **Chosen by the user, 2026-12-27** |
| A Git panel in the side bar | Always in sight, but a bigger job, and Git in two places | No |
| One button "Commit all reports" | Simplest, but easy to commit unfinished work | No |

## Technical outline

- `server/git-changes.mjs` (new): `listChanges(report, { whole })`. `ls-tree` for the last commit and `ls-files` for new files, both isolated; then the content is hashed by the app. Hashes are kept in memory by path, size and date, so that a second reading is quick. A deleted and a new file with the same content are one renamed line.
- `user-git.mjs`: `commitReport` becomes `commitFiles(root, files, ...)`, where a file is `{ path, mark }` and a deleted one has no mark. `git commit --only` with all the names. Checked by hand on Git 2.54 with changed, new, deleted and renamed files and another staged file.
- `template-secrets.mjs`: `filesBeside` also finds the message files (`.properties`) of a report.
- `versions-routes.mjs`: `GET git/changes`, `POST git/commit` with `files`, and the comparison of a report that is not open.
- `GitTab.tsx`: the list goes in a new `GitChanges.tsx`.
- `ReportFilesSidebar.tsx`: the marks, asked for after the list is shown, so that it is never slower to open.
- French and English, the two guides, and the "Git" tutorial (the `commit` step).

Changed while building:

- With only the open report changed, the switch of the folder is also shown when the report is in a subfolder: else the changes of the other folders could not be reached.
- **Commit** waits for the list, so that nothing goes in before it is seen. If no list could ever be read, the open report can still be committed alone. If it could be read before, that list stays with a warning: the marks protect the commit.
- A question (passwords, programs) keeps the exact list of files it is about, with their marks. Its yes sends that list and nothing else, and saves nothing.
- The open report that was unticked keeps its checkbox, also when it is the only change left.
- `Changes` also has `open`, the path of the open report. The page sends `from` for a renamed file: the folder and the whole repository can see its old name differently. Without `from`, or with one that is no longer true, the commit is refused: a file is never deleted without having been shown.
- The files used by the open report are those of the editor, also when it is not saved. If saving brings other files, the list is shown again first.
- The comparison of a report of the list never holds its passwords. It only says that one has changed.
- The translations of a message file (`messages_fr.properties`) come with it, and in such a file a line like `db.password=...` counts as a password, in every form that Java reads. Only the text of a label ("Password", "Mot de passe :"), `${...}` and true or false do not count.
- A name that changed only by its capital letters has its line, which cannot be ticked, with the sentence of step 1.
- Behind a filter, a file that differs is "cannot tell": telling would mean running the filter. Git LFS is the exception: its note in Git holds the SHA-256 and the size of the file, which the app compares itself. Only for a strict note without extensions, and only when the attributes say `filter=lfs` alone.
- A used file that Git ignores, or that is in another repository inside this one, is told with its reason, as one outside.
- A folder in the place of a file that Git knows, or a file in the place of a folder, is blocked: committing the second would delete files that are not in the list.
- Names stored with their accents in another form (NFD) are found, and given to Git in a private temporary file: on a Mac, Git rewrites the accents of its command line.
- The changed files that are neither reports nor used are compared too, to count them. Their size often settles it, and others are read by pieces of 256 KB. Two requests at the same time share one reading. In a very large repository, the first reading of the whole can be long.

## Done when

- [x] Changed, new, deleted and renamed reports go in one commit; what is not ticked and what was staged stay as they were (test).
- [x] A name that is not in the list, or outside the repository, is refused (test).
- [x] A file changed after the list was read: nothing is committed, and it is named (test).
- [x] A commit that fails leaves no new file half added, for several files (test).
- [x] A new image of a ticked report is ticked with it; one outside the repository is told (test).
- [x] Passwords in two files: one question with both names, no value (test).
- [x] Reading the list runs no filter, hook or fsmonitor of the repository (test).
- [x] With only the open report changed, the tab is as in step 1.
- [x] 2,000 reports: the list appears in under 2 seconds the first time, and the page never freezes (measured).
- [x] Checked in a real browser, in French and English, also with the keyboard alone.

## Not included

- Files that are neither reports nor used by one, such as Java code: in the terminal.
- A part of a file, and preparing (staging) from the app.
- Undoing the changes of a report from the list: **Restore** does it for the open one.
- Push and pull: step 3, built, see [GIT_SHARE.md](GIT_SHARE.md).
