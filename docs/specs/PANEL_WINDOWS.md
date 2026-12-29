# Spec: Panels in their own windows

Status: **approved on 2026-12-29**, with the six suggested answers. The Mac half of step 0 is done: the design holds (section 11). The Windows half is not done. No panel window is built. Backlog: "Panels in their own windows" [O46]. Read from the code at commit `59e6a37`; no build or test was run for it.

## Summary

**What you get.** A button on the AI chat, the terminal, the code and the page moves that panel to its own window, for example on a second screen. All the windows show the same open report: click an element in one and the others follow, change something in one and the others show it. Closing the window brings the panel back. It works in the browser and in the desktop app. The properties stay below the page and move with it.

**Recommendation.** Each window is a real BIRT Studio page that shows one panel. The report stays in the engine, as today, and the windows talk to each other for the rest (selection, "apply what you typed", "show this"). A panel is in **one place at a time**: it moves, it is not copied. BIRT Studio already copes with several browser tabs on one report, so this builds on what exists.

**Order.** 1) a short trial on Windows and Mac, 2) groundwork, 3) terminal, 4) AI chat, 5) page with its properties, 6) code, 7) windows that come back where they were. The terminal goes before the chat because the server can already pass a running terminal from one window to another. The code goes last because it holds the only text that can be lost.

**Decisions for you**

| # | Question | Suggested answer |
|---|---|---|
| 1 | Terminal first, then chat, page, code? | **Yes** |
| 2 | Is a panel moved, or shown twice? | **Moved.** Only the preview stays a copy, as today |
| 3 | You close the main window while others are open. What happens? | **Browser:** the others stay and say so. **Desktop app:** everything closes, after a question if something is not saved |
| 4 | May the chat move while the AI is answering? | **Not in the first version.** The button waits for the end of the answer |
| 5 | The page moves. Where do the outline and the data list go? | **They stay in the main window.** The page window can show its own |
| 6 | Should the windows open again at the next start? | **Desktop app: yes,** with a setting to turn it off. **Browser: one button,** because browsers block windows that open by themselves |

**What to expect.** In a browser you may have to allow pop-up windows once, and the exact screen is not always remembered. The desktop app can do better on both.

---

## 1. Where things live today

| What | Where | Seen by another window? |
|---|---|---|
| Open report, undo and redo | Java engine. One report (`openPath`). The page only gets `canUndo` and `canRedo` with each answer | Yes, when it asks |
| "The report changed" | `/api/events`, `broadcast()` in `server/index.mjs` | **Only partly.** Opening, closing and changes by the AI are announced. **An ordinary change made in a page is not** (`server/routes-proxy.mjs`) |
| Selection | `doc.selectedId` in each window (`useStudio.tsx`), and one number on the server (`/api/selection`) for the AI | No. The last window that clicks decides what the AI sees |
| Typed XML, scripts and SQL not applied | `doc` in `report-session.ts` (`xmlTyped`, `drafts`, `aside`). The XML itself is in the editor | No |
| Text typed in a property field, a dialog | That field | No |
| Chat tabs, messages, draft, references, queue | `sessionStorage` of the window (`chat-tabs.ts`, `chat-queue.ts`) | No |
| Saved conversations | `localStorage` (`chat-history.ts`) | Yes |
| An answer being written | One long request of the window that asked. **If that window goes away, the server stops the agent** (`routes-chat.mjs`), except in Développeur (Developer) mode | No |
| Approval request of the chat | Sent on that same request, and waiting in `ai-gate.mjs` | No |
| Approval request of an agent outside BIRT Studio | `/api/events` | Yes, every window shows the card |
| Terminals | Server (`terminal.mjs`): the shells and their last 200,000 characters. One window at a time: the last that asks gets it, the other is told `moved` | Yes, by design |
| Arrangement of the terminals | `localStorage` | Yes |
| Settings, theme, language, shortcuts | `localStorage`, with an event for the other windows (`settings.ts`) | Yes, at once |
| Copied element | A copy in the engine, its number (`copyId`) in the window | No |
| Permission to use the app | Cookie, plus a key in `localStorage` (`page-key.ts`) | Yes, same browser |

### The first guess, corrected

- **Terminal: easiest. Right.** Moving it is already possible on the server.
- **Chat: not that easy.** The agent runs on the server, but the conversation, the draft and the answer being written belong to the window. Closing the window kills the answer.
- **Code: hard. Right,** because of the text not applied.
- **Page: easier than thought.** Undo is in the engine, not in the window. Apart from a field being edited, nothing typed can be lost. It needs a shared selection.

### Four things found that must be fixed first

1. **Windows do not hear each other's changes** (second row of the table). Two tabs already have this today.
2. **Six connections at most.** Without HTTP/2, a browser allows six open connections to one address, for all its windows together ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/EventSource)). Each window holds one for `/api/events`, the terminals one, each answer being written one. Five windows and one answer would freeze everything, as happened with the fifth terminal ([TERMINAL_CHAT.md](TERMINAL_CHAT.md)).
3. **A new window starts with a copy of the chat.** A window opened by another gets a copy of its `sessionStorage` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage)). Two windows would then hold the same conversation and queue. The "terminal open" flag is copied too.
4. **A lost connection is not caught up.** The browser connects to `/api/events` again by itself, but the page does not look at the report again, so what happened meanwhile stays unseen until the next event.

## 2. Who owns what: three approaches

| | A. One brain, several screens | B. Real windows that talk | C. The server owns everything |
|---|---|---|---|
| How | The main window draws its own panel inside another window (React portal) | Each window is a page with one panel. The engine keeps the report; messages carry the rest | Selection, typed text and chats move to the server; windows only show them |
| Good | Nothing to hand over. The chat could move during an answer | Uses what exists for several tabs. A window survives a reload of the main one. Loads only what it needs | Cleanest. A crash loses nothing |
| Bad | Reloading or closing the main window kills them all. Menus, shortcuts, focus and dragging use the page's own `window` and `document`: a quick search finds 119 such places in 39 files. A minimised main window is slowed down by the browser ([Chrome](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)), and the others with it | Typed text and chats must be handed over with care | Rewrites the chat, the drafts and the rules of [REPORT_LIFECYCLE.md](REPORT_LIFECYCLE.md) |
| Verdict | No | **Recommended** | Later, piece by piece, if needed |

**Why B.** The separate preview already works like this (its own page, messages between windows). REPORT_LIFECYCLE.md already says what a window does when the report changes elsewhere, and its tests cover two windows. C stays possible: B's rule "the engine is the truth, messages are hints" is the same.

### Rules of B

1. **The engine is the truth.** A message says "look again". It never carries a report that a window shows without asking the engine.
2. **One panel, one owner.** Its unsaved state goes with it.
3. **Every message names its group and its report.** A window ignores what is about another one.
4. **Nothing is dropped before the other side says "received".**
5. **Actions go to the window that has the panel.** One function decides, instead of today's "open the panel here".

### Who owns it when a panel is moved

| State | Owner |
|---|---|
| Report, undo, redo | Engine |
| Selection | Shared by the group: the last click wins, and also goes to the server |
| Typed code | Code window. The main window keeps a safety copy |
| Chats, drafts, queue, answers, their approvals | Chat window. The main window keeps a safety copy of the text |
| Terminals | Server |
| Questions about opening or closing a report, tutorials, approvals of outside agents | Main window |
| Save, and its questions | The window where it was asked |
| Settings, theme, language | Shared, as today |

## 3. What the user sees

### Moving a panel out

- A button **Fenêtre séparée** (Separate window), icon `AppWindow`, at the right end of the bar of each panel. The preview has this name and icon already. In a narrow panel it is in the "..." menu, as [TOOLBARS.md](TOOLBARS.md) asks. In the page panel it is on the bar of the page, not of the properties.
- Also in the right-click menu of the panel's icon in the top bar.
- Dragging a panel out of the window is not included.

### In the main window

The panel leaves its place and the others get the room. No empty frame is kept: the reason to move a panel is to win space.

```
 Top bar:   [Structure] | [Code] [Visuel] [Aperçu] [IA ↗] | [Terminal ↗] | [Disposition]
                                                      ^ in its own window
```

- The icon stays, with a small arrow, and its tooltip says **IA : dans sa fenêtre** (AI: in its window). It has no underline, which means "open here".
- **Click:** brings that window to the front.
- **Right-click:** **Afficher la fenêtre** (Show the window), **Ramener ici** (Bring back here).
- The **Disposition** (Layout) menu gets **Tout ramener** (Bring all back).
- If the AI waits for an answer in the chat window, the icon gets an amber dot and the status bar says **L'IA attend votre réponse** (The AI is waiting for your answer).
- If every panel is out, the main window shows the usual empty screen, with one button per window and **Tout ramener**.
- A panel in its own window does not count in "two panels at most" under 1100 px. Choosing a layout does not bring it back.

### In the panel window

- A 36 px header like the one of the separate preview: name of the report, the unsaved dot, **Enregistrer** (Save), and **Ramener dans BIRT Studio** (Bring back into BIRT Studio). Then the usual bar of the panel. Same theme, parts and font as [DESIGN_FORK.md](DESIGN_FORK.md).
- Title of the window: `Code · Invoice · BIRT Studio`, to find it in the taskbar.
- **Page window:** insert and format bar, path, page, zoom, and the **properties below the page**. The outline and data list stay in the main window. A button shows them in the page window too, closed at first.
- **Terminal window:** the drawer fills the window. Tabs and splits stay.
- **Chat window:** all its tabs move together.
- The preview keeps its present behaviour: its window is a copy that only shows.

Closing the window, by its cross or its shortcut, is the same as **Ramener**: the panel comes back open.

## 4. What happens when...

| Case | What happens |
|---|---|
| **The code window is closed with typed text** | With **Ramener**, the text goes to the main window, which confirms, and the window closes. With the cross, the browser asks "Leave this page?". If the user leaves, the main window takes its safety copy (at most half a second old) and shows it in the code panel as not applied |
| **The same, and there is no main window** | The browser asks. If the user leaves, the text is lost. The banner said so before |
| **The chat window is closed** | The tabs, messages and drafts come back. An answer being written stops, as when a tab is closed today, and what it said is kept. The browser asks first |
| **The terminal window is closed** | The shells go on. The drawer opens in the main window with their last output |
| **The main window is reloaded** | The others stay. The main window asks who is there before it shows its panels, so no panel appears twice |
| **The main window is closed, browser** | The others stay and work, also to save. A banner says **La fenêtre principale est fermée** (The main window is closed), with **Rouvrir** (Open again) |
| **The main window is closed, desktop app** | Everything closes. If something is not saved or not applied in any window, one question first |
| **The report is changed** | Each window looks at the engine again. Typed XML is set aside and offered back, as today |
| **Save, from any window** | It asks the code window to apply its text, waits, then saves. If the text cannot be applied, or no answer comes in 5 seconds, **nothing is saved** and a message says where to look |
| **Another report is opened from the main window** | It first asks the code window whether text is typed. If so, the usual question appears, with **Enregistrer** (Save), **Ne pas enregistrer** (Discard changes) and **Annuler** (Cancel). Then all the windows of the group follow, without the "another tab opened a report" question |
| **Another report is opened by another tab** | As today. The main window asks its question. Its panel windows show **En attente de votre choix** (Waiting for your choice), and typed text stays |
| **An approval is waiting** | The card is in the chat window only. The main window shows the amber dot. Time limit and "no answer means refused" do not change. The chat cannot be moved until it is answered |
| **Two windows edit at the same moment** | The engine takes them one after the other, and each is one undo step. On the same property, the last one stays. Typed XML over a change it has not seen: set aside, as today. The few milliseconds named in REPORT_LIFECYCLE.md remain |
| **Two windows save at the same moment** | One at a time. The second then finds nothing left to save |
| **The browser blocks the window** | The panel does not move. The message the preview already has, with **Réessayer** (Try again) |
| **The window opens but does not start** | No "ready" after 10 seconds: the panel stays in the main window, and a message says so |
| **The connection drops** | The panel stays usable for reading. After 5 seconds, **Connexion perdue, nouvelle tentative...** (Connection lost, trying again...). On return, each window looks at the engine once. Typed text is not touched |
| **The same panel is asked for twice** | The window that exists comes to the front. It is never loaded again, because that would lose what is typed in it |
| **BIRT Studio is open in several tabs** | Each main window has its own group. "Code" in tab A and in tab B are two windows. They share the one open report, with today's questions. The terminals are shared by all tabs: the last window that asks gets them |

## 5. Shortcuts, focus, copy and drag

**Shortcuts.** The same in every window, `Cmd` on a Mac and `Ctrl` elsewhere (`keys.ts`), with the user's own changes, which are already shared.

| Keys | In a panel window |
|---|---|
| Save | Saves the report, from any window |
| Undo, redo | In a text field or editor: the typing. Elsewhere: the last change to the report, whichever window made it. The typing history of the code editor does not move with the panel |
| Render | The main window renders. In the code editor it still means **Appliquer** (Apply), in the chat it sends |
| Search in all reports | The main window opens the search |
| Copy, cut, paste, delete an element | Page window and main window only. Never in the chat, terminal or code window, where a stray `Delete` would remove the selected element |

**Focus.** A selection never takes the focus: clicking in the page must not move the keyboard to another screen. A direct request does ("Ajouter au chat", "Ouvrir le script", "Lancer dans le terminal": Add to chat, Open the script, Run in terminal). The system may refuse to bring a window forward ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/focus)). The icon in the main window then blinks once.

**Copy and paste.** Text uses the system clipboard and works. For an element, the engine has the copy already: the window sends its `copyId` to its group.

**Drag.** Dragging a column from the data list to the page in another window should work, because the data travels with the drag. *To test on both systems.* Today a dragged element carries only its number, so a drop could move the wrong element when the windows show different reports. The path of the report must be added, and checked at the drop. If dragging fails somewhere, "copy, then paste" and the insert menu remain.

## 6. Sign-in

**No change to the rule: only a browser opened by the launch link gets in.** A new window of the same browser has the same cookie and the same key in `localStorage`, so it is already allowed.

- The address of a panel window holds the panel and the group, never a key: `/?panel=code&group=...`.
- That address pasted in a browser that is not linked gets the "not connected" page, as any address does. In a linked browser it gives nothing that the user does not have.
- No new route without the usual checks (own origin, cookie, key).
- Messages between windows reach the same origin only. They never carry the page key, the key of a shell or a password.
- Messages are checked like any input: known type, own group, own report, size.
- **No message can press Enter in the terminal.** "Run in terminal" sends the text and the user presses Enter, as in TERMINAL_CHAT.md. For an agent's sign-in, the message says which agent, and the terminal window asks the server for the command itself.
- Links to the app inside a report or an answer stay refused (`isOwnAddress`).

## 7. Browser and desktop app

| | Browser | Desktop app |
|---|---|---|
| Opening | Pop-up windows must be allowed. One click opens one window ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/open)) | The app decides. WebView2 has no pop-up blocker ([Microsoft](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2newwindowrequestedeventargs)) |
| Size | Remembered | Remembered |
| Place | Asked for, but the browser corrects it so that the window is visible. Choosing a screen reliably needs a permission, and not all browsers have it ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/getScreenDetails)). Not used | Remembered, with the screen |
| Screen no longer there | The browser places the window | The window opens on a screen that exists |
| At the next start | A button **Rouvrir les fenêtres (2)** (Reopen the windows), then one click for each | By themselves, unless turned off |
| Main window closed | The others stay | Everything closes |

### What the desktop app does today

Read in `desktop/src-tauri/src/main.rs` and in the source of the versions it uses (tauri 2.13.1, wry 0.58.2):

- `NewWindowResponse::Allow` does open the app's own addresses. On Windows, WebView2 makes its own pop-up. On the Mac, wry makes a bare window.
- **Such a window is outside the app's control.** The rules of the main window (outside links go to the user's browser, name of downloads, minimum size, sharp icons) are not attached to it, and Tauri does not count it: when the main window closes, the app ends. This already concerns the separate preview.
- So the panel windows, and the preview, should use `NewWindowResponse::Create`: a real window of the app, with the same rules ([Tauri](https://docs.rs/tauri/2.13.1/tauri/webview/enum.NewWindowResponse.html)). It must use the features given with the request, so that it shares the profile of the main one. Other addresses of the app, such as a PDF in a tab, keep `Allow`.
- Tauri then counts these windows, and the app would stay alive without its main window. "Close everything" must be written.
- The official [window-state plugin](https://v2.tauri.app/plugin/window-state/) saves size and place. Its source restores the place only if the window touches a connected screen, and otherwise lets the system choose. This also covers the backlog entry "Window size and place" [O49].

## 8. Memory and speed

Sizes of the files in the present build, before compression:

| Part | Size | Loaded by |
|---|---|---|
| The app itself | 1.1 MB | Every panel window, unless split |
| Monaco (code editor) | 3.4 MB, plus 6.0 MB for the script checker when used | Code window, and any window that opens an expression |
| Terminal | 0.35 MB | Terminal window |
| PDF worker | 1.3 MB | Main window and preview window |

Memory measured in step 0, on the Mac, with a small test app: main window 15 MB, an empty second window 2 MB more, Monaco with 5,000 lines of XML about 130 MB more, a PDF with 10 pages drawn about 125 MB more. Not measured: real reports, Windows.

- **Moving is cheaper than copying.** The panel is removed from the main window, so there is no second Monaco and no second page to draw. The outline stays there, without the page.
- The chat, terminal and page windows load Monaco only when needed.
- **Each change makes each window read the report again.** Fine for two or three windows, to be measured on the largest Axelor report. Several changes in a row are read once, as today.
- The PDF stays in one place, and in the preview window if it is open.
- **On the Mac, a window opened by the page shares its process** (measured). Good: messages reach a minimised window in 0 to 1 ms, against up to 6 s for a window with its own process on a busy Mac. Bad: a page that is blocked blocks the others, and a crash reloads them all. So the safety copy of typed code must not only be in the memory of the main window: `localStorage` too.
- A minimised or covered window has slow timers (about one per second), and with every window hidden, events came up to 2 s late. The time limits for "ready" and for a save must allow for it. `background_throttling(Disabled)` did not help.
- Proposed limits, to confirm after step 0: a change shows in the other windows in under 300 ms on an ordinary report, and a selection in under 100 ms.

## 9. Technical outline

**Page.** `main.tsx` already chooses between the app and the separate preview. It gets a third case, `?panel=ai|terminal|visual|code`: the same `useStudio`, with a `role` of `main` or a panel. A panel window never opens the last report by itself, shows no tutorial or start window, does not write the layout of the main window, and does not show approvals of outside agents.

**New files (proposal)**

| File | Content |
|---|---|
| `web/src/lib/window-link.ts` | Group, messages and their checks. Built like `preview-channel.ts` |
| `web/src/lib/panel-owner.ts` | Who has which panel. A pure function, like `report-session.ts`, so it can be tested without a browser |
| `web/src/lib/events-link.ts` | One `/api/events` for all the windows |
| `web/src/components/PanelWindow.tsx` | Header and one panel |

**Who has a panel: a lock of the browser.** The window that has a panel holds a Web Lock named after the group and the panel. The browser releases it when the window closes or crashes, so no panel stays "out" for ever. The main window waits for that lock. When it gets it, it waits 2 seconds for a window that is only reloading, then takes the panel back. Web Locks and `BroadcastChannel` exist in Chrome, Firefox and Safari since 15.4 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API), [WebKit](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/)). Without them, the button is not shown.

**Group.** Made by the main window and kept for its reload. A duplicated tab copies it, so a main window that finds the group's lock taken makes a new one.

**Messages** (`BroadcastChannel`)

| Message | Use |
|---|---|
| `ready`, `bye` | A window has started, or leaves |
| `handover`, `received` | The state of a panel, one way or the other |
| `copy` | Safety copy of typed code or chat, at most every 500 ms |
| `select` | Selected elements. Applied without being sent again |
| `ask-typed`, `apply` | Before leaving a report, before saving. Always answered |
| `do` | An action for the owner of a panel: add to chat, open a script, type a command, show an element, render |
| `follow` | The main window has changed report |
| `waiting` | The chat waits for an answer of the user |

**Handing over.** The window opens, says `ready`, receives `handover`, shows it and says `received`. Only then does the main window let go. If anything fails, the panel stays where it was. For the code: the typed XML with its base, `drafts`, `aside`, the open tab and the cursor. For the chat: the copied `sessionStorage` is cleared **before** the panel is drawn, then filled from `handover`. This order matters: at its start, the chat removes the attached files of conversations it does not know (`sweepChatFiles`). That list must come from the whole group.

**Server.** Two small changes, and no new right:
- An ordinary change that succeeds is announced on `/api/events`, with the number of the window that made it, so that this one does not read again.
- One `/api/events` for all the windows of a browser: one window holds it, by a lock, and passes the events on. If it closes, the next one takes over and every window looks at the engine once.

**Existing code to adapt**
- `askAi`, `askFix`, `openScript`, `typeCommand`, `askRender`, `showNote` and `showMatch` open a panel here. They go through `do`.
- The warning on closing (`beforeunload`) looks at the whole report. In a panel window, only at what is typed there, unless there is no main window.
- `useGlobalShortcuts` gets the table of section 5.

**Coming to the front.** In a browser, the panel window is told by message and asks for the focus itself. **In the desktop app that does nothing** (measured on the Mac, `window.focus()` and `opener.focus()`): Rust must do it. The page asks with `window.open('/?focus=<panel>')`; the new-window handler brings that window forward and answers `Deny`, so the page needs no command. A minimised window is first restored, and focused a moment later. `window.open` with the same name and address must not be used for this: it loads the page again.

**Several reports later ([O29]).** This helps a little and blocks nothing: every message already names its report, and a group could later mean "one report and its windows". The large part remains, in the engine and in the server's single `/api/selection`.

## 10. Build order

Each step is tested and can be used alone. "By hand" is what the user checks. Tests between windows go in `scripts/tests-e2e/smoke.test.mjs`, the logic in `scripts/tests`.

### Step 0. Trial (small, thrown away)

Test page and desktop build, never the user's running app. Answers the list of section 11 and measures memory. **If B fails on one system, come back to the user before going on.**

### Step 1. Groundwork (medium)

Announce changes, one events connection, catch up after a lost connection, group, locks and messages. In the desktop app, the preview window becomes a real window of the app.

*Useful alone:* two tabs stay in step, and the preview window of the desktop app handles links and downloads properly.

- **Tests:** a change in one tab shows in the other. Seven windows open and the app still answers. Cut the connection, change the report, connect again: it shows. Close the window that holds the events: another takes over. Random play of `panel-owner.ts`: never two owners, never none.
- **By hand:** two tabs side by side, change a label. In the desktop app, open the separate preview and click a link of the report.

### Step 2. Terminal (small)

- **Tests:** a running command goes on through move, close and bring back. A command from the chat is typed in the terminal window and not run. A pop-up that is blocked leaves the drawer. No terminal route answers when the setting is off.
- **By hand:** start a long command, move the terminal to the second screen, close its window. "Ajouter au chat" from there.

### Step 3. AI chat (medium)

- **Tests**, with the false agent only: tabs, draft, references, queue and attached files move and come back. No message is sent twice. Close the window during an answer: it stops and its text is kept. Approval in the window: dot in the main one, and refused if the window closes. Reload both windows.
- **By hand:** write half a message, move the chat, finish it. Ask for a change and accept it from the second screen. Send an element from the page.

*Later, if wanted:* the server keeps an answer going for a few seconds without a window, so that the chat can move during it. This changes a rule of [PERMISSIONS.md](PERMISSIONS.md) ("a closed tab means refused"), so it needs its own decision.

### Step 4. Page and properties (large)

- **Tests:** selection both ways, without an endless loop. Undo in one window of a change made in the other. Copy and paste of an element. `Delete` in the chat window deletes nothing. A drop from another report is refused. Open another report: the page follows.
- **By hand:** page on one screen, outline and preview on the other. Drag a column. Change a property and undo it from the main window.

### Step 5. Code (large)

- **Tests:** typed XML, scripts and SQL through move, bring back, cross and reload. Save from the main window with typed text. The same with XML that is wrong: nothing is saved. Open another report with typed text: question, and each answer. A change in the page while XML is typed: set aside and offered back. The model of test 111 gets a second window.
- **By hand:** type XML in the window, save from the main one. Type wrong XML and save. Close the window with the cross.

### Step 6. Windows that come back (small)

Size, place, reopening, and the setting. Includes [O49]. The main page reopens the windows with `window.open`, which the Mac allows without a click (measured). Rust must not make them: they would have their own process and an empty `sessionStorage`.

- **Tests:** saved place outside every screen. A setting that is damaged. The button in the browser.
- **By hand:** close and start the desktop app. Unplug the second screen and start again.

Steps 2 to 6 also update the user guide, the test guide and the texts in French and English.

## 11. Not verified: to test in step 0

**Mac, tried on 2026-12-29** (macOS 27.2.1, small test app, mostly one run per case):

| Point | Result |
|---|---|
| 1 | Shared, all four. `sessionStorage` starts as a copy, and is empty with `noopener` |
| 2 | With `Allow`, Tauri does not know the window and none of the rules apply: an outside link opens inside it. With `Create`, all of them apply **if they are attached to each window**, and the app stays alive without its main window |
| 3 | A real bug, in the app of today: closing lost unsaved work without a question. Fixed apart (`desktop/src-tauri/src/closing.rs`), except for Quit from the Dock |
| 4 | Rust can ask any window with `eval_with_callback`, also a minimised one. The page needs no command |
| 5 | Only from Rust, see section 9 |
| 6 | **Open**: needs a real mouse |
| 7 | Allowed |
| 8 | Yes, see section 8 |
| 9 | Shared process, see section 8 |

**Still open:** dragging, windows hidden for many minutes, and every point on Windows.

1. `BroadcastChannel`, Web Locks, `localStorage` and the cookie are shared between windows made with `Create`, in WebView2 and in WKWebView.
2. The windows that `Allow` opens today really behave as read in the source. Nobody has reported trying the separate preview in the desktop app.
3. The question on closing (`beforeunload`) when a desktop window is closed. No handling of it was found in wry or Tauri. If there is none, closing the app with unsaved work may ask nothing **today**. That would be a separate bug, to fix first.
4. How the page tells the desktop app "you may close now". The page has no access to Tauri's commands today (`capabilities` is empty), and it should stay that way if possible.
5. `window.focus()` between windows on Windows and Mac.
6. Dragging between two windows, on both systems.
7. The Mac app lets windows open without a click, for step 6.
8. Whether the window that holds the events is slowed down when it is minimised.
9. Whether windows share a process, and the memory of each kind of window.

## 12. Risks

| Risk | Answer |
|---|---|
| Typed text lost while a panel moves or closes | Nothing is dropped before `received`, plus the safety copy. Code is the last step |
| Desktop windows behave differently | Step 0 first, on both systems |
| A panel in two windows, or in none | The browser's lock, and random tests of the owner model |
| Step 1 touches how every tab hears of changes | Its own step, with all the two-tab tests |
| Too many open connections | One for events, and a test with seven windows. Each running answer still takes one |

## Not included

Several reports at once ([O29]), dragging a panel out of the window, the same panel in two windows, two panels in one separate window, windows on another computer, moving the chat during an answer.
