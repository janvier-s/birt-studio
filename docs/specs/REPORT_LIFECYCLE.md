# Spec: Opening, saving, closing and switching reports

Status: **designed on 2026-12-28, built the same day (steps 1 to 7)**. The choice was approved in advance. Two review rounds looked for a way to lose edits; the answers to the second one are in the model and its test, but were not reviewed again. It follows the audit in [2026-12-28-state-machines.md](../reviews/2026-12-28-state-machines.md).

## Why

The hook `useStudio.tsx` keeps the open report in about 20 separate values, and protects it with 14 guards added one bug at a time. A guard protects one path; the next path needs its own. The tests written for this spec found **twelve bugs that are still there**, all from the same five causes:

1. A switch resets the values one by one, and some are forgotten.
2. An answer is applied without checking which report it is about.
3. Text typed in the code editor is known to this window only. It is checked at the click, not when the answer comes.
4. An event of the server changes the report on screen by itself.
5. "Opening", "closing" and "saving" are separate flags, so they can contradict each other.

## What it is now

| State | Where it is kept | Leaves it |
|---|---|---|
| Starting, engine down, no report | `start`, while `report` is null | `connect`, `openPath` |
| Open | `report` and about 20 values | `openPath`, `clearReport`, `refreshFromDaemon` |
| Opening, closing, saving | `opening`, `closing`, `saveInFlight`, `saving` | The `finally` of each function |
| A question before leaving | `pendingOpen` | Cancel, discard, save |
| A question during a save | `overwrite`, `versionAsk`, each with its `next` | Cancel, or a new save |
| Another tab opened another report | `takenOver` | "Back to mine", "Show the other" |
| Closed by another tab, with typed text | Nowhere: only an error message | **Nothing (flow 53)** |

### The guards, and the bug each one prevents

| Guard | Prevents | Since |
|---|---|---|
| `opened` | Cmd+Z brings back the XML of the report before | e98aea5, c3693b9 |
| `pathRef`, `selectedRef` | An answer shown under another element or report | c3693b9 |
| `draftsRef` | A save that uses the drafts of when it started | e4a79f1 |
| `takenOver`, `opening`, `X-Birt-Report` | An edit of one tab written in the report of another | 578ccde |
| `closing`, `localDraft` | Our own close taken for a close elsewhere; typed text cleared by it | e658481 |
| `refreshSeq`, `connectSeq`, `checkSeq`, `inspectorSeq`, `scanSeq` | An old answer over a newer one | 2fcf86b |
| `saveInFlight`, `next` in the questions | Two saves for one choice; a destination lost or kept by mistake | a1695bd |
| `expectedPath`, `discardXml`, `diskRevision` (server) | A switch or an overwrite that the user did not agree to | a1695bd |

### What the tests showed

The numbers are the flows of `scripts/tests-e2e/smoke.test.mjs`. These failed at the start. All are fixed since.

| Flow | What happens today | Cause |
|---|---|---|
| 50, 51 | XML typed while a report closes or opens is lost, without a word | 3 |
| 52 | "Back to mine" loses the XML typed in mine | 1, 3 |
| 53 | A report closed by another tab, with typed text here: no other report can be opened until the page is reloaded | 5 |
| 54 | An edit of the AI in the other report replaces mine, and its typed XML, while the question is on screen | 4 |
| 55 | A late answer about A shows A again, while B is open | 2 |
| 57 | "Save and open" loses the typed XML that an edit elsewhere had set aside | 3 |
| 58 | Two quick clicks on two files ask about unsaved changes that do not exist | 5 |
| 59, 66 | "Delete anyway" or "Rename", asked about A, **changes the same number in B** | 1 |
| 63 | Two windows that start together: the second asks about unsaved changes instead of showing the report | 5 |
| 65 | An edit that arrives after the switch is refused, and its text is lost | 2 |
| 67 | XML set aside twice: the first text is lost | 3 |

59 and 66 need no luck: a question is on screen, another tab opens a report, Escape, then the button. `pasteMissing` survives the same way, but it only tells something. 55, 58 and 65 need a slow answer, and the tests delay it. 50 and 51 need typing in the short time of a close or an open.

## The choice

| Approach | Trade-off | Verdict |
|---|---|---|
| Fix the twelve bugs with more guards | Smallest today, and the next value added has the same problem | No |
| One component per report, thrown away by React with `key` | Resets everything for free, but the hook of 1300 lines must be cut in two first. It does not solve 50, 51, 53 or 54 | Later, if the hook is split |
| A full state machine, or a library such as XState | Dialogs, panels and tours would come with it | Too much |
| **One object per report, one task, one question, one pure function** | Touches every function that opens or saves | **Chosen** |

This is a small state machine: four fields, not one state for every combination.

```ts
interface Session {
  doc: Doc | null;        // everything that belongs to the open report
  task: Task | null;      // start, leave (open or close), save, show: one at a time, with a number
  ask: Ask | null;        // leave, overwrite, version or other, with all that the next try needs
  stale: boolean;         // the server said something: look again when no task runs
  follow: boolean;        // and it was an edit of the AI: another report may be shown at once
  rev: number;            // changes with the task, the snapshot and the owner
  engine: 'starting' | 'down' | 'up';
}
interface Doc {
  visit: number;          // a new number for each report shown; replaces `opened`
  snapshot: ReportSnapshot;
  owner: 'here' | { other: string | null; why: 'elsewhere' | 'typed' | 'engine' }; // is it still the report of the engine?
  drafts: CodeDrafts;
  xmlTyped: boolean;
  aside: SetAside[];      // { base, text }: XML set aside by a change made elsewhere: `replaced` of the code editor, as a list
  typedSeq: number;       // changes with each typed text
  // and all that goes away with the report: selection, inspector, rename, delete and paste questions, new page
}
```

The model is [`report-session.ts`](../../web/src/lib/report-session.ts). The app uses it since step 4.

### The rules

1. **A switch replaces `doc` whole.** Nothing is reset by hand.
2. **Every answer says what it is about.** An edit carries its `visit`, a task its number, a look at the engine its `rev`. When it no longer matches, it is dropped, and the engine is asked again if needed.
3. **Typed text goes only when the user agreed to lose that very text.** A task keeps the `typedSeq` of the moment of the choice. When the answer comes and more was typed, `doc` stays, with `owner` set to the other report, and the window asks. This is `discardXml`, for the text the server does not know.
4. **Events are only hints.** `report-opened`, `report-closed`, `report-updated` and `409 REPORT_CHANGED` set `stale`. The window then reads the engine once, when no task runs, and `seen` decides.
5. **One task at a time.** The state is kept in a ref and read at once, so a second Enter finds the task of the first.
6. **A question holds all that the next try needs**: destination, file name, disk revision, version. Cancelling drops them together. Agreeing to one question never forgets the other.
7. **No answer is not "nothing open".** A read that fails changes nothing. It is made again at the next event, or after 5 seconds.
8. **An engine that starts again takes nothing from the screen.** "Nothing is open" has two meanings, and `/api/health` tells them apart (`explicitlyClosed`): a user closed the report, or the engine started again. After a close, a window with no typed text becomes empty. After a new start, the report stays, a bar says so, and unsaved edits can be copied. They leave only when the user opens something.

Two answers can cross. `rev` covers a read against an edit. For two edits, the page counts the answers: when a later request was answered first, the engine is asked again. For a save or a whole XML replacement, the daemon also supplies a fingerprint of the report XML (`revision`).

- The editor sends the revision it started from. Under the same lock as the replacement, the daemon refuses stale XML with `409 XML_CHANGED`. The window sets the typed text aside. "Take my text back" merges both versions and asks which one stays where both changed the same lines (flows 92, 93 and 99).
- A save acknowledges the revision it wrote, before any changes to library paths in Save As. A later edit on screen stays unsaved and can still be copied after an engine restart (flow 100).

### Transitions

| Event | When | Next |
|---|---|---|
| `leave` (open or close) | A task runs, or the "another report is open" question is on screen | Ignored |
| | Unsaved or typed | `ask: leave` |
| | Clean, or `agreed` | `task: leave`, sent once the edits on their way have answered |
| `discard` | `ask: leave` | `task: leave`, with the exact XML and `typedSeq` agreed to |
| `opened`, `closed` | Nothing more typed | New `doc`, or none |
| | More typed | Same `doc`, owner `typed` |
| `refused` | No report here | Show the one of the engine. Ask for the destination only when it is another one with unsaved changes |
| | Same report, changed since | Show it and ask |
| | Another report | Owner `elsewhere`. When it is the one asked for, show it |
| | Nothing to ask | The same request once more, never twice |
| `failed` | | `task: null`, the report stays, the reason is shown, the engine is asked |
| `save` | Owner `here`, no task | `task: save`, with all that the question it answers held |
| `conflict` | The disk changed, a file exists, or a version must be chosen | `ask: overwrite` or `version` |
| `saved` | | New path if any, also for the drafts. Leaves only when the saved revision matches and no typed text remains |
| `edited` | Same `visit` | New snapshot |
| | Another `visit` | Dropped, and the engine is asked |
| `seen` | Something moved since the read | Dropped, asked again |
| | Same report | New snapshot, owner `here`: the word about another report goes away |
| | Another, `follow`, nothing typed | Shown at once, as today after an edit of the AI |
| | Another | Owner `elsewhere`, and the questions go away |
| | Closed by a user | No report. With typed text: it stays, owner `elsewhere` |
| | The engine started again | It stays, owner `engine`. With unsaved edits, whatever is opened there later |
| `show` | Another report | New `doc` |
| `back` | Any other owner | Opens mine again, with the same `visit`: the editor and its text stay |
| | The other report has unsaved changes | Nothing typed here: it is shown, with the question. Else `ask: other`: save them, drop them, or cancel |

Points for the hook, not for the function:

- "Back to mine" with nothing typed, when the other report has unsaved changes: the other is shown and the question is about it, as today (flow 61). `ask: other` is only for a window with typed text, which cannot show the other. Its "Save" (`saveOther`) is part of the `back` task and sends `X-Birt-Report` for the other report. If that save needs a choice (changed file, version), it fails with the reason and the question comes back: it must be saved in its own window, or dropped.
- `agreed` is for buttons that already say what is lost: "Reload from disk", the bar about a changed file, and the trash. It carries the `visit` the button was about, and does nothing on another report. If more changed since, `refused` asks. The trash agrees to that too, as today: the hook answers for it, on the same `visit` (flow 56).
- When the engine has no report, the question before leaving has no "Save": there is nothing to save to. The bar has "Open it again".
- "Show the other" with typed text here: the window says what is lost and offers a copy. Escape and the cross do nothing (decision of the user, flow 83). Without typed text they show the other report, as before.
- The user went on typing while this window opened another report: the window says so in its own words, not "another tab" (decision of the user, flow 84).
- `leave` waits for the edits on their way, 5 seconds at most. Then it goes on: the engine refuses to leave edits it has and that nobody agreed to lose, and the question is asked.
- An open, a close, a start, a `show` or a read without an answer for 30 seconds fails the same way. The engine may still do it later: rule 3 keeps the text. A save has no limit, because nobody can say whether the file was written. The window then says that it still waits, and typing goes on.
- `renameAsk.dropped` (branch `elegant/smallbugs`) must be called when `doc` goes away. The question is in `doc`, so its effect sees it leave and calls it. This has its own check in step 2.

## How each bug becomes impossible

| Bug | Why it cannot happen |
|---|---|
| Edits lost in a switch, obsolete discard (a1695bd) | The server checks stay. The window has one way out, `leave`, and it uses them |
| Double save, competing choices (a1695bd) | One `task`. A second event returns the same state |
| Destination lost between two questions (a1695bd) | It is a field of the question, copied from the task |
| Later disk edit overwritten (a1695bd) | The revision is in the question; the server compares it |
| Old answer over a newer state (2fcf86b) | Rule 2 replaces `refreshSeq`, `connectSeq` and `checkSeq` |
| XML of the report before in the editor (c3693b9) | The editor has `key={doc.visit}` |
| Write from one tab in the report of another (578ccde) | `X-Birt-Report` stays, and `owner` holds the answer |
| 50, 51, 52, 54, 57 | Rule 3 |
| 53 | "The engine has nothing" is a state, with ways out |
| 55, 65 | Rule 2, and `leave` waits for the edits on their way |
| 58, 63 | Rule 5, and a refusal reads the engine before it asks |
| 59, 66 | The question is in `doc`, and goes with it |
| 67 | `aside` is a list. "Take back" puts what is typed at that moment in the list, and moving text there does not change `typedSeq` |

## What goes away

`opening`, `closing`, `saveInFlight`, `saving`, `pathRef`, `selectedRef`, `draftsRef`, `localDraft`, `refreshSeq`, `connectSeq`, `checkSeq`, `opened`, `pendingOpen`, `versionAsk`, `overwrite`, `takenOver`, `start`, `setReport`, `clearReport`, `refreshFromDaemon`, `checkOpen` and `afterSave`. `inspectorSeq` stays: two answers about the same element can cross. `scanSeq` stays with the list of files.

`App.tsx` keeps its dialogs. It reads `ask` and `doc` in place of seven values.

## Steps

Each step is one commit that can be tested and undone alone. After each: `./scripts/test-e2e.sh`, the unit test 111, and the flows it fixes lose their `todo`.

| Step | What | Fixes |
|---|---|---|
| 0 | Start from `elegant/smallbugs` (0849d92). Run every test again | |
| 1 | Move the model to `web/src/lib/report-session.ts`, typed, and point test 111 to it. The app does not use it yet | |
| 2 | One `doc` for the snapshot, the selection and the questions about elements. **Typed text stays where it is**: without `owner`, a `doc` replaced by an event would drop it. `showReport` takes the `visit` it was made for, and the setters keep their names. Two-step handlers (cut, revert, restore, save) check the `visit` between their requests. Until step 4, [`open-report.ts`](../../web/src/lib/open-report.ts) holds this `doc`. The windows of the canvas and of the data that are about an element close with their report | 55, 59, 66, 68, 70 |
| 3 | The code editor tells each typed change at once, not after it is drawn, and gives its `replaced` text to a list. The bar offers the last text; taking it back puts what is typed at the other end | 67, 69, 71 |
| 4 | Events become hints, `owner` replaces `takenOver`, typed text moves into `doc`. An open and a close already run as tasks: without one, the read that follows an event takes this window's own open for one made elsewhere | 50 to 54, 57, 58, 83 to 86 |
| 5 | Start, open, close, "back" and "show" become tasks | 50, 51, 52, 58, 63, 65 |
| 6 | Save and its questions become a task | 57 |
| 7 | Remove what is left, correct the tables of the audit | |

**The riskiest is step 5.** It is where a report leaves the screen, and `typedSeq` is only as good as what the editor reports: step 3 must be right first. Flows 11, 40 to 43, 50 to 52 and test 111 cover it.

## The behaviours that must stay

| Behaviour | Test |
|---|---|
| Open from the list, start again, stay closed | 1, 3, 47, 48 |
| Ask before leaving: cancel, discard, save | 12, 40, 41 |
| Edits of another tab are never dropped by a switch | 11, `71`, `40` |
| Edits still on their way when leaving | 64 |
| XML that cannot be applied stops the save and the switch | 42 |
| A report that cannot be opened leaves mine | 43 |
| Overwrite and version questions keep, or drop, the destination | 13, 14, 15, 44, `15`, `37` |
| One write for one choice | 12, 16 |
| Save As takes the typed text, and the next saves | 46, `15` |
| Text typed during a save stays | 60 |
| Another tab opens a report: back, show, its unsaved changes | 8, 61, 62 |
| Another tab closes the report | 45 |
| An edit of the AI shows, and typed XML is offered back | 49 |
| The trash closes only its report | 56 |

Numbers between code marks are files of `scripts/tests`, the others are browser flows. 40 to 49, 56, 60 to 62 and 64 are new. 72 to 82 were added before step 4: drafts of scripts and SQL, "Reload from disk", an engine that restarts, and the late checks of cut, restore, revert and Save As. Not covered: rename of the open file, the demo of a tutorial. 87 to 90 came with the review after step 5 and with step 7: XML typed in one tab over an edit of another, "Discard" after a restart, a slow start, and the "save as" window. 91 came with the last review: "Save" clicked while typed XML is being applied.

Test 111 also plays the model at random: a user, other windows, and a network that delays every request and answer. It also plays reads that fail and an engine that restarts. It checks that typed text and unsaved edits never disappear without a choice, that no task stays, that the window shows the report of the engine at rest, that mine can be taken back with its text, and that another report can always be opened. It does not check the content of the snapshot, the text of the code editor itself, or anything that React draws.

## What stays outside

- **Recovery after the engine starts again** (left out by the user on 2026-12-28): unsaved edits are not offered back as text. They stay on screen and can be copied. When another window opens the same file before this one looks, the file replaces them on screen. When another window opens another report before this one looks, this one says so without a word about the lost edits, and an edit of the AI there shows that report at once. A cure needs a number from the daemon that says when it started.
- Whether the versions window is open, the preview and the number of XML comments are not in `doc`. They name their report, or are replaced with it.
- Panels, tutorials, settings, terminal, the list of files, and what the preview does inside.
- Text in a window that is not applied yet: a property field, the expression builder, a rich text. It is lost when the report changes, as today.
- An engine that stops takes its unsaved edits with it. The window can only offer back the last XML it saw, not an edit whose answer never came.
- An edit sent while a Save As runs can still be refused, with a message, as today.
- The daemon checks the file again after writing the temporary copy (test `37`). An external program can still write between that last check and the rename. Java cannot make those two operations atomic together.

## Decided by the user on 2026-12-28

1. "Show the other", its cross and Escape drop the text typed in mine, and the window does not say so. Yes: when there is typed text, say it, offer "Copy", and let Escape and the cross do nothing.
2. In flows 50 and 51 the same window appears, but it says "Another tab opened...". It has its own sentence: "{other} is open. You kept typing in {mine}."
3. Recovery after a restart of the engine is left out: see "What stays outside".
