# Backlog

A ticked box is built in the app (checked against the code on 2026-12-30; most still await the user's own test). An open box is not built, or only in part.
Bugs and work already under way are not listed.
Size: S = small, M = medium, L = large. IDs: plain = walkthrough, E = Eclipse comparison, O = Oleafly comparison, AX = Axelor comparison.

## Asked on 2026-12-25, in the proposed order

1. ~~**Terminal**~~ built, see `specs/TERMINAL.md`.
2. ~~**Shortcuts page**~~ built, Settings > Shortcuts with search and key editing (`web/src/components/settings/Pages.tsx`, `web/src/lib/shortcuts.ts`).
3. **Agents**: installed version, and a sign when an update exists.
4. ~~**Fonts and report templates**~~ built, Settings > Fonts and Settings > Templates with licences (`FontsPage.tsx`, `Templates.tsx`, `server/font-library.mjs`, `server/templates.mjs`).
5. ~~**Logs**~~ built, Settings > Journal with search, level filter and copy/save (`Journal` in `settings/Pages.tsx`, `web/src/lib/log.ts`).
6. **Git**: ~~step 1, commit this report, go back to a commit, start a repository~~ built, see `specs/GIT_COMMIT.md`. ~~Step 2, several reports and the files they use in one commit~~ built, see `specs/GIT_COMMIT_FILES.md`. ~~Step 3, receive and send (pull and push)~~ built, see `specs/GIT_SHARE.md`. No automatic push.
7. ~~**Notes in the sidebar**~~ built on PDF, HTML, Visual and Code (`ReportNotes.tsx`, `PdfNotes.tsx`, `CanvasNotes.tsx`).
8. **Integrations**, proposed: ~~web search for the chat (off by default, asks first)~~ (`WebSearch.tsx`), ~~database structure (read only)~~ (`DbSchemaBrowser.tsx`); still open: BIRT and Axelor documentation, a running Axelor (read only), GitHub or GitLab.
9. **Later: AI providers with API keys**, kept in the macOS keychain, never in the browser.

## Security, to decide

- Done 2026-12-25: a report that uses Java outside of what a report needs asks for trust first (`ReportTrust.java`, `34-report-trust.test.mjs`).
- **Developer mode**: run Claude Code in a system sandbox. Today it has the rights of the user. Changes in `web/dist` are not in its list of changes.

## Suggested next batch (open items), in order
(The original 10-item first batch is built except for data-bound images.)
1. Images (image from data)
2. Values inside text
3. Page setup form
4. Preview with sample data
5. Real values in filters
6. Data list shortcuts
7. CSV options
8. Command search

## Open questions for you
1. Which Axelor and BIRT versions run at work?
2. Are reports delivered there by upload, inside a module, or both?
3. Do you mostly customise standard Axelor reports or write your own? Priorities here were weighed on standard ones.
4. Can one or two real work reports be tested on site?
5. May the local demo database be started, to compare the two PDFs side by side?

## Now (recommended)
- [x] **New report** - Start from a blank page or a ready-made layout, including an Axelor starter. (M) [N1, O4, AX17]
- [x] **Create parameters** - Add the questions a report asks, such as a customer or a period. (M) [N2]
- [x] **Query parameters** - Feed report values, or the current row's values, into a query. (M) [E2, E3]
- [x] **Pick from lists** - Choose columns, data sets and styles instead of typing their names. (M) [T1]
- [x] **Clear errors** - Each failure says why, jumps to the faulty item and can be sent to the AI. (M) [O1, E13]
- [x] **Preview language and time zone** - See dates, numbers and translations as a given reader will. (S) [E8, AX4]
- [x] **Connection profiles** - Keep database settings outside the report and reuse them, test or live. (M) [AX3, E7]
- [x] **Test connection** - Find a wrong address or password before the first preview. (S) [D4]
- [ ] **Images** - Choose, paste or drop a logo, or take an image from the data. File picker (`ImagePicker.tsx`), paste and drop (`picture-place.ts`) are built; data-bound images remain. (M) [T4, O8]
- [x] **Excel and Word export** - Deliver these formats and be told what may be lost. (M) [O5, AX10]
- [x] **Undo one AI request** - See everything one request changed and take it all back. (M) [O2]
- [x] **More items to insert** - Add total pages and the date from the Insert menu. (S) [T9]
- [ ] **Values inside text** - Insert a column or parameter into a sentence and choose its format. (S) [E5, E4]
- [x] **Page variables** - Create values such as "carried forward" without editing code. (M) [E6]
- [x] **Computed column** - Define a calculation once in the data set and reuse it. (S) [E11]
- [ ] **More totals** - Count distinct, rank, running count, percent of total and others. (S) [E10]
- [ ] **Real values in filters** - Pick an existing value when filtering or colouring. (S) [E9]
- [x] **Several page layouts** - Mix, for example, portrait pages and a landscape annex. (S) [E12]
- [ ] **Test value sets** - Save named groups of parameter values and replay them in one click. (S) [O6]
- [ ] **Preview with sample data** - Work on a layout with no database. (M) [AX7]
- [x] **Axelor helpers** - Preview reports that use Axelor's translation and image functions. (M) [AX5]
- [x] **Match Axelor's PDF** - Use the same fonts and word breaking so pages break alike. (S) [AX6]
- [x] **Font warnings and packs** - Know which font or character is missing and add it. (M) [O7]
- [x] **Pre-delivery check** - One button lists broken columns, missing images, overflow and Axelor rules. (L) [O3, AX12]
- [x] **Where used and rename** - See where a column or style is used and rename it everywhere. (M) [O9]
- [x] **Search all reports** - Find which reports use a table, field or word. (M) [O10]
- [x] **Stop a preview** - Cancel a slow one and set a time limit. (M) [O11]
- [x] **Readable AI answers** - Formatted text, copyable code and the steps the AI took. (M) [O12]
- [ ] **AI can create more** - Let it make new reports, parameters and styles. (M) [A3]
- [x] **AI sees the pages** - It can check its own result in the PDF, such as cut-off text or a table that is too wide. Asks first, because the page pictures go to the AI provider (`PdfReview.tsx`, `server/pdf-review.mjs`). (M) [O17]
- [x] **AI report rules** - Write preferences once and have them always applied (Settings > AI instructions). (S) [O18]
- [x] **Attach files to chat** - Show the AI a scan, picture or data file. (M) [O14]
- [x] **Changed elsewhere warning** - Know at once when another program saves the open report. (S) [O13]
- [x] **Folder window** - Browse to open or save instead of typing a path. (M) [S3]
- [ ] **Page setup form** - Paper size, direction, margins, font and language in one place. (M) [O15]
- [x] **Shortcut list** - One window showing every keyboard shortcut. (S) [O16]
- [x] **Named styles** - Create a style and apply it to many items. (M) [P5]
- [ ] **Data list shortcuts** - Right-click and double-click to open or edit data items. (S) [D10, X5]
- [ ] **CSV options** - Choose the separator and character set of a data file. (M) [D9]
- [x] **Cut and right-click paste** - Cut, paste and insert from the keyboard or the menu. (S) [T17]

## Later
- [ ] **Charts, lists and dynamic text** - Create them without another tool. (L) [T9]
- [ ] **Cross tables** - Build the summary data and lay out a new cross table. (L) [T9, E18]
- [ ] **Drag column to empty page** - Creates the linked item or table where you drop it. (M) [T6]
- [x] **Edit linked columns** - Rename them or change their type. (M) [T13]
- [x] **Select several items** - Change colour, alignment or look in one go. (L) [T16, E21]
- [ ] **Header and footer switches** - Show or hide table and group rows with a tick box. (S) [E14]
- [x] **Smart parameter lists** - Choices from the database, several at once, or country then city. (M) [E15, E16, E17]
- [ ] **Record picker** - Choose an invoice by its number, not an internal id. (M) [AX9]
- [x] **Browse the database** - Click tables and columns into a query. (M) [E22]
- [ ] **More kinds of data** - Joined queries, stored procedures, Excel and web services. (M) [E19, E20, E29]
- [ ] **Sample database** - Ready-made data for learning and trials. (S) [D6]
- [ ] **Show final SQL** - See the query after scripts have changed it. (M) [AX16]
- [ ] **Code help** - Suggestions and explanations while typing SQL, script or XML. (L) [X6, O19]
- [x] **Errors underlined in code** - Jump from one mistake to the next (`CodeHints.tsx`). (S) [O20]
- [ ] **Script messages** - Follow what a script does and what values it sees. (L) [E31]
- [ ] **Libraries** - Share headers, logos and styles between reports. (M) [E27]
- [x] **Import style sheet** - Turn a CSS file into report styles. (M) [E24]
- [ ] **Saved snippets** - Reuse an address block, a VAT table or a page footer. (M) [O39]
- [ ] **Translation helper** - Translated labels, missing keys and a chosen language on the page. (L) [E23, AX11]
- [ ] **Links inside and between reports** - Jump to a section or open a detail report. (M) [E25, E26]
- [ ] **Import Axelor parameters** - Compare a template's parameters with the report's. (M) [AX8]
- [ ] **Company print presets** - Preview header heights, address side and colours per company. (S) [AX13]
- [ ] **Prepare for Axelor** - Check the report and hand over the file with its parameter list. (S) [AX14]
- [ ] **Compare with standard report** - Spot your changes when Axelor is upgraded. (L) [AX15]
- [ ] **Try a newer BIRT** - Compare pages and errors before an upgrade. (L) [O30]
- [ ] **Command line checks** - Check every report before a delivery. (M) [O31]
- [x] **Before and after PDF** - See what changed on the page (`PdfDiffSlider.tsx`). (L) [O21]
- [x] **AI on the selection** - Ask for a change right where you are. (M) [O22]
- [ ] **Mention names to AI** - Point to an exact data set, parameter or file. (M) [O23]
- [ ] **Faster chat** - Queue requests, resend an edited one and save favourite prompts. (M) [O24, O25, O26]
- [x] **Read-only for outside AI** - Let other AI tools read without changing anything. (S) [O32]
- [ ] **Command search** - One box to find a report, run any action or change its shortcut, with favourites and recent actions first. (M) [O27]
- [ ] **Report library** - Previews, tags, bookmarks and a recycle bin. (M) [O28]
- [ ] **Several reports open** - Copy between reports side by side. (L) [O29]
- [ ] **Better PDF viewing** - Contents panel, own window, two pages and copy as image. (M) [O33, O34, O36]
- [ ] **Automatic PDF copy** - A switch that keeps an up-to-date PDF next to the report after each preview. (S) [O35]
- [ ] **More room to work** - Focus mode and your own panel layouts. (S) [O37]
- [ ] **Report overview** - Unused data sets, sizes and the slowest query. (M) [O38]
- [x] **Spelling check** - Catch mistakes in labels and titles. (M) [O40]
- [ ] **Start from a file** - Build a table from CSV or Excel, or a layout from a scan. (L) [O41, O42]
- [ ] **Small learning aids** - Rulers, "why is this locked" hints and a first-run tour. (M) [E30, O43, O45]
- [x] **Report files in the sidebar** - The reports of the folder, one click to open; right-click to copy, rename, show in Finder or move to the Trash; a button for a new report. (M)
- [x] **Version history with Git** - View changes and save them for the team. (L) [O44]

## Added on 2026-12-29, from Oleafly's release notes (0.1.0 to 0.6.0)
Proposed order: Command search, AI sees the pages, Automatic PDF copy, Saved snippets (all listed above), with these new ones:
- [ ] **Panels in their own windows** - Move the AI chat, the code, the page or the terminal to another window or screen, as the preview already can. Same report in every window. In the browser and in the desktop app. (L) [O46]
- [ ] **Replace in all reports** - See every match before anything changes, and undo it all at once. (M) [O47]
- [ ] **PDF of an older version** - Save it without restoring that version. (S) [O48]
- [ ] **Window size and place** - The desktop app reopens where it was, on the same screen. (S) [O49]
- [ ] **What's new** - The changes of each version, inside the app. (S) [O51]
- [ ] **First page on hover** - See a report's first page by pointing at it in the list. (S) [O52]
- [ ] **Quit from the Dock, log off, shut down** - Ask about unsaved changes there too. Closing the window and Cmd+Q ask since 2026-12-29; on the Mac, Tauri has no hook for the Dock, and on Windows a shutdown does not wait. (M)
- [ ] **Unsent chat text** - Keep it when the desktop app closes. (S)

Focus mode is "More room to work" [O37]. Several reports at once is "Several reports open" [O29], a separate and larger job: the engine holds one open report today.

## Added on 2026-12-31, from a Nimbra discussion about Ask and Edit modes
Source: https://github.com/nimbra-mail/desktop/discussions/1663#discussioncomment-20938817. Corentin Clichy's worry with a mode switch: forgetting which mode you are in.
- [ ] **Clearer chat mode** - Show the current mode where you type, not only in the switch at the top of the chat and in the grey prompt text, which goes away once you type. Idea to try: the mode's colour and name beside the send button. (S)
- [ ] **One read-only choice, to decide** - "Understand" and "Act" with the "Read only" permission both promise that nothing changes. Check what really differs, then decide whether to keep the modes, or have one chat where the permission does the work. (M)

## Left from the audit of 2026-12-29

Small gaps found while fixing undo, renames and AI permissions.

- [x] **Refused data set rename** - Refused rename dialog now uses its own "Not renamed" / "Pas renommé" title and names the blocking element(s). (S) [A1]
- [ ] **Rename a computed column** - Ask first with the number of places, as for data sets and table columns. (S) [A2]
- [x] **Refused name in the outline** - Keep the typed name for correction (`VisualBuilder.tsx`). (S) [A3]
- [ ] **AI previews hold edits** - A preview started by the AI makes the user's edits wait until it ends (`server/ai-gate.mjs`). (M) [A4]
- [x] **Parameters of a joined data set** - `Q::param` in the parameter bindings of a table may keep the old name when the data set is renamed. Proven and fixed in `Renames.java` (`116-rename-rom-invariants.test.mjs`). (S) [A5]
- [ ] **Row formulas in a variable** - `row[x]` put in a variable before `getExpressionValue` is not followed by a rename. From reading only. (S) [A6]
- [x] **Stray report** - `copie œuvre.rptdesign` was output of `13-report-safety.test.mjs`. `save` now puts a bare name next to the open report, and a full run no longer writes it. (S) [A7]

## Remove
- [ ] **Fixed folder buttons** - Drop the two personal folder shortcuts once a folder window exists. (S) [S8]
- [ ] **Doubled file names** - Show each file once in the Open list. (S) [S9]
- [ ] **"Insert:" prefixes** - Drop the repeated word in the Insert menu. (S) [T20]
- [ ] **Duplicate sort and filter** - Keep them in the data window only and link to it. (M) [T21]
- [ ] **Open PDF in new tab** - Print and search already have buttons. (S) [X11]
- [ ] **Double preview controls** - Keep one download button and one auto-preview switch. (S) [X12]
- [ ] **Data in Resources panel** - It already appears in the Data panel. (S) [W7]
- [ ] **Extra magnifier icon** - The search box is already visible. (S) [W8]
