# Feature audit: Oleafly against BIRT Studio

> **Historical snapshot of 2026-12-24, not the current state.** Many features listed here as missing have been built since, chat history and attachments among them. Do not plan work from this page: read [ROADMAP.md](../ROADMAP.md) and the [tech debt report of 2026-12-27](../reviews/2026-12-27-tech-debt.md) for the current state.

Date: 2026-12-24. Sources: the 151 English pages under https://oleafly.com/docs/ and the Oleafly source at commit `a02c591`. BIRT Studio was checked in the working tree of branch `feat/data-workbench-ai-v2`, including uncommitted files, by reading and searching the code. Nothing was run.

## Summary

BIRT Studio already has the core loop: edit (canvas, properties, code), render with the real engine, ask an AI that edits the report through MCP, undo. The biggest gaps are formatting buttons, safety around AI and render errors, checking a report before delivery, and chat comfort.

### Top 10 picks

| # | Feature | Why for report design | State | Effort |
|---|---|---|---|---|
| 1 | Formatting toolbar (font, size, bold, colour, borders) and free values in the properties | The most frequent edits in real reports have no button, and some values cannot be typed | Planned, [TOOLBARS.md](TOOLBARS.md) | M |
| 2 | Keep the last good PDF on a render error, with "Ask the AI to fix" | Today a failed render empties the preview | Planned, DESIGN_FORK extra 2 | S |
| 3 | Review and undo one whole AI turn: changed elements, PDF before and after | An AI turn can make many changes, and undo takes them one at a time | Partly | M |
| 4 | Preflight checks: engine validation, broken bindings, page overflow, missing fonts, Axelor rules | Catches faults before the report reaches production | Planned, roadmap Phase 3 and Axelor spec 11 | M |
| 5 | Checkpoints after each successful render, with restore | Safety net that survives closing the app | Planned, Axelor spec 10 | M |
| 6 | Annotations on canvas, PDF and code, sent to the AI | Faster than describing the element in words | Planned, [ANNOTATIONS.md](ANNOTATIONS.md) | L |
| 7 | Readable chat: formatted replies, visible agent steps, kept and multiple conversations | Replies are plain text and are lost when the tab closes | Missing | M |
| 8 | PDF search and page navigation, remembered zoom | Needed to check long invoices and statements | Planned, [TOOLBARS.md](TOOLBARS.md) | M |
| 9 | Attach an image or PDF to a chat message | "Make it look like this client mock-up" | Missing | M |
| 10 | Project instructions for the AI (house style, Axelor rules, data privacy) | Stops repeating the same rules in every request | Planned, Axelor spec 9 | S |

## How to read the tables

- State: **has**, **partly**, **planned** (with the place), **missing**.
- Use for report design: **high**, **medium**, **low**, **none** (not relevant).
- Effort: **S** (about a day or less), **M** (a few days), **L** (a week or more). Rough, not measured.
- Source: a page under `https://oleafly.com/docs/`, or `src:` for a path in the Oleafly source.
- "Axelor 7" means item 7 of [OLEAFLY_AXELOR_SPEC.md](../OLEAFLY_AXELOR_SPEC.md).

## AI

### Chat and messages

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Streaming reply and Stop | Text appears as written and can be stopped | has | high | | ai-chat |
| Formatted replies | Markdown, code blocks, maths in answers | missing (plain text) | high | S | ai-chat |
| Step timeline, "Worked for" | Lists each tool call and the time taken | missing | high | M | ai-chat |
| Run a shell reply in the terminal | Button on a command in an answer | missing | low | M | ai-chat |
| @ mentions | Point at a file or folder in the message | planned, Axelor 4 (data sets, scripts, parameters, styles) | medium | M | ai-chat |
| Selection chip | The selection travels as context, removable | partly (selection is sent and named, not removable); Axelor 4 | medium | S | ai-chat |
| Attachments | Paperclip, drag or paste images, PDF, text, data, with preview | missing | high | M | ai-chat, src: src/components/ai |
| Image capability warning | Says when the model cannot read images | missing | medium | S | src: src/components/ai |
| Ask AI from the context menu | Sends the selection to the chat | partly ("Copy link for AI"); DESIGN_FORK extra 4 | medium | S | editor |
| Queue and Send now | Write follow-ups while the agent works, or steer it | missing | medium | M | ai-chat |
| Edit and resend a message | Restart from an earlier message | missing | medium | M | src: ai.json messageActions |
| Regenerate and Retry | Ask again for the last answer | missing | medium | S | src: ai.json messageActions |
| Auto retry and limit notices | Retries dropped connections, says when a turn limit is hit | partly (errors and advice are shown) | low | S | src: ai.json |
| Unsent draft warning | Warns before losing a typed message | partly (draft kept for the tab) | low | S | src: src/components/ai |
| Resizable composer, scroll to bottom | Comfort in long chats | partly (auto scroll) | low | S | src: src/components/ai |
| Dictation | Local speech to text | missing | low | M | ai-chat |
| Questions from the agent | The agent shows a form with choices and waits | missing | medium | M | src: ElicitationCard |
| Picture card for tool output | Enlarge or save an image made by a tool | missing | low | S | src: src/components/ai |
| AI home with suggestions and presets | Starting screen with ready requests and recent chats | partly (quick actions); roadmap Phase 3 recipes | medium | S | src: ai home page |

### Conversations

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Chat history and search | Keeps and finds past conversations | missing (one chat, kept for the browser tab; later per TOOLBARS decision 3) | high | M | ai-chat |
| Several chat tabs, split, floating | More than one conversation at once | missing (later, TOOLBARS decision 3) | medium | M | ai-chat |
| Rename, export, delete, fork | Manage a conversation | partly (clear only) | low | S | ai-chat, cli-agents |
| Conversation minimap | Jump between turns | missing | low | S | src: ai minimap |
| Automatic summary of long chats | Compacts old turns when the context fills | partly (only the last 6 messages are sent) | medium | M | src: crates/oleafly-agent/src/session |
| Import outside agent sessions | Bring in chats started in the CLI | missing | low | M | cli-agents, src: AgentImportPanel |
| Persistent Goal | A goal the agent keeps across turns | missing | low | M | ai-chat |
| Older version badge | Marks chats from an older app version | missing | none | | src: ai home page |

### Control and safety

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Plan mode | The agent proposes a plan to approve or revise, then counts tasks | missing | medium | M | ai-chat |
| Approval modes and rules | Ask, approve for me, full access, custom file, allow once or always, deny | missing (agents run with tools pre-allowed); Axelor 9 | medium | L | ai-chat |
| Turn and step limits | Stops a runaway agent | missing; Axelor 9 | low | S | ai-chat |
| Changed files card | Per file revert, reapply, revert all, open diff | partly (Developer mode only, revert all) | high | M | ai-chat |
| Review AI changes on the PDF | Shows what a turn changed on the page | planned, DESIGN_FORK extra 3 (before and after slider) | high | M | pdf-preview |
| Restore code to before a reply | Rewind the project from the chat | partly (Cmd+Z step by step); Axelor 4 | high | M | ai-chat |
| Chat works in its own copy | Apply or discard the agent's work at the end | missing | medium | L | ai-chat |
| Read-only help mode | Questions without write access | has (Aide mode) | medium | | ai-chat |

### Commands, skills and instructions

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Slash commands | `/archive`, `/fork-chat`, `/goal`, `/mcp`, `/model`, `/plan-mode`, `/record-skill`, and `/<skill-id>` | planned, [SLASH_COMMANDS.md](SLASH_COMMANDS.md) | medium | | src: composer-command-registry.ts |
| $ skills | Call a skill from the message box | planned, SLASH_COMMANDS | medium | | ai-chat, skills |
| Bundled skill pack | Ready made skills, switched on per project | missing (report skills would be new content) | medium | M | skills |
| Create, import, share skills | SKILL.md management | missing | low | M | skills |
| Record a skill from a chat | Turns a conversation into a reusable recipe | missing | low | M | ai-chat, skills |
| Prompt menu: writing | Improve, grammar, paraphrase, shorten, expand, abstract, title, keywords, continue | partly (4 quick actions per mode). Only grammar and translation matter here | low | S | src: prompt-shortcuts.ts |
| Prompt menu: citations and review | Citation search, literature review, friendly or harsh review | missing. A layout review prompt would help | low | S | src: prompt-shortcuts.ts |
| Prompt menu: figures and tables | Poster, presentation, generate table, TikZ | planned, roadmap Phase 3 ("Generate table from SQL") | medium | S | src: prompt-shortcuts.ts |
| Custom and saved instructions | Standing rules for the assistant, per project | planned, Axelor 9 | high | S | ai-instructions |
| AGENTS.md project rules | Rules file read by agents | partly (each CLI may read its own) | medium | S | src: project rules |
| Personas | Named tones for the assistant | missing (excluded in SETTINGS) | low | S | ai-instructions |

### Models, agents and usage

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Model picker | Choose a model, with filter and custom name | has | high | | ai-chat |
| Favourite and legacy models | Stars first, old ones hidden | planned, SETTINGS "IA" | medium | S | ai-chat |
| Reasoning effort | Level per model, with a shortcut | has (no shortcut) | medium | | ai-chat |
| CLI agents: test and sign in | Check an agent and open its sign in | has | high | | cli-agents |
| CLI agents: detect, update, path, order, show in chat | Cards per agent | planned, SETTINGS "IA" and Axelor 4 (update not planned) | medium | M | cli-agents |
| Custom ACP agents | Add any compatible agent | missing | low | M | cli-agents |
| CLI permission prompts in the app | Answer the agent's questions in the panel | missing | low | L | cli-agents |
| Context window and auto compact settings | Per agent limits | missing | low | S | cli-agents |
| API providers and custom endpoints | Use a key or an OpenAI compatible server | missing (excluded in SETTINGS; OpenCode covers most) | low | L | ai-setup |
| Local models (Ollama) | Private models on the machine | partly (only through OpenCode configuration) | medium | M | ollama |
| Capability badges | Verified, untested or blocked models | partly (ranking and Test button) | low | S | ai-setup |
| Context ring | How full the model memory is | missing | low | M | ai-usage |
| Usage report, CSV, budget | Tokens and cost per chat and project | missing | low | M | ai-usage |

### Inline AI, figures, background work, MCP

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Inline edit (Cmd+L) | Ask for a change on a selection, word diff, accept, reject, retry, versions | planned, Axelor 8 | medium | L | ai-inline-edit |
| Ghost completions | AI suggests the next text while typing | missing | low | L | autocomplete |
| AI figure drawing | Draws a figure, previews, inserts | missing (a chart or barcode helper would be the equivalent) | low | L | ai-figures |
| Sub agents | The agent starts helpers, with transcripts and Stop all | missing (the CLI handles its own) | low | L | src: subagent panel |
| Research tasks | Background jobs on a copy, then apply chosen files | missing | low | L | research-tasks |
| Research workspace | Sources, notes and runs for a paper | missing | none | | research-workspace |
| App as MCP server | External agents edit the open report | has (21 tools), no token or activity tab | high | | mcp |
| MCP read-only switch and confirm rules | Limit what outside agents may do | planned, Axelor 17 (read-only) | medium | S | mcp |
| MCP activity log | Shows outside calls | missing | low | S | mcp |
| Copy or write MCP config | Sets up an outside client | partly (command shown); Axelor 17 | medium | S | mcp |
| External MCP servers for the chat | Add other tools, registry browse, import | missing (chat forces BIRT tools only for Claude) | low | M | mcp |
| Agent tools: files and search | Read, write, replace, create, rename, delete, list, search | partly (report tools instead of file tools) | medium | | src: packages/ai-tools |
| Agent tools: compile, log, verify pages | Render and check the result | has (`birt_render_preview`); page text check missing | high | M | src: packages/ai-tools |
| Agent tools: show location | The agent opens the exact place for the user | missing | medium | S | src: packages/ai-tools |
| Agent tools: project map | Outline of the whole project in one call | has (`birt_get_state`) | high | | code-intelligence |
| Agent tools: to do list and memory notes | Agent keeps a plan and remembers facts | missing | low | M | src: packages/ai-tools |
| Agent tools: desktop apps (Computer Use) | Drive other applications | missing | none | | ai-chat |
| Agent tools: web search toggle | Search the web with a chosen provider | missing (CLI setting) | low | M | ai-chat |

## Editor

### Code editor

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Undo and redo across views | One history for code and visual edits | has | high | | editor |
| Find and replace | Regex, preserve case | has (Monaco) | medium | | editor |
| Folding, comment toggle, multi cursor, auto close | Standard editing | has (Monaco defaults) | medium | | editor |
| Sticky scroll, breadcrumbs, go to line | Know where you are in a long file | partly (Monaco defaults; no breadcrumbs) | low | S | editor |
| Format document and on save | Tidy the text | missing (BIRT re-indents on Apply) | none | | editor |
| Word wrap toggle | Wrap long lines | planned, TOOLBARS | low | S | editor |
| Status line | Position, problems, encoding, engine | partly (status bar, no position) | low | S | editor |
| Errors marked in the code, F8 | Jump between problems | missing | high | M | editor |
| Linter | Warns while typing | partly (expression syntax check) | medium | M | editor |
| Split editor groups | Two files side by side | missing | low | M | editor |
| Zen mode | Editor alone | planned, DESIGN_FORK extra 7 | low | S | editor |
| On disk change banner | Compare, keep mine or reload when another tool saves | missing (only for changes made inside the app) | high | M | editor |
| Vim and Emacs keys | Alternative key sets | missing (excluded in SETTINGS) | none | | editor |
| Right to left text | Editing direction | missing | low | S | editor |
| Repeated words check, paste HTML | Small text helpers | missing | low | S | src: packages/editor |

### Completion, intelligence, snippets, spelling

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Completion of names and paths | Suggests references while typing | partly (in the expression editor only) | high | M | autocomplete |
| Slash insert menu in the editor | `/section`, `/table`, `/figure` and so on (LaTeX, Markdown, Typst) | partly (insert buttons on the canvas) | low | M | autocomplete |
| Go to definition and references | F12 and Shift+F12 | planned, Axelor 13 and DESIGN_FORK extra 6 | high | M | code-intelligence |
| Rename everywhere with a count | F2 on a style, data set, column | planned, roadmap 2B | high | M | code-intelligence |
| Hover cards and signature help | Details on hover | planned, Axelor 13 | medium | M | code-intelligence |
| Outline with hover card | Structure of the document | has (outline, no hover card) | high | | code-intelligence |
| Snippets with tab stops, packs, import, save selection | Reusable text blocks | planned, Axelor 13 (fixed set only) | low | M | snippets |
| Spelling and grammar | Offline checks and a project dictionary | missing (excluded in SETTINGS). Labels in client reports could use it | low | M | spellcheck-grammar |

### Writing tools

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Visual mode | Edit without seeing the markup | has (canvas) | high | | editor, writing/latex |
| Visual table editing | Add, remove, merge rows and columns | has | high | | writing/tables-equations |
| Import a CSV or XLSX table | Table from a file | partly (Flat File data source) | medium | M | writing/tables-equations |
| Highlight best values | Bold the best cell | partly (highlight rules in properties) | low | | writing/tables-equations |
| Linked data table | Table that follows a data file | has (data sets) | high | | writing/tables-equations |
| Equations, math preview, notation table | Maths writing | missing | none | | writing/tables-equations, editor |
| Diagram composer and Excalidraw board | Draw diagrams | missing | none | | figures-diagrams |
| Figure dialog, paste or drop an image | Insert an image with preview and grid | partly (insert Image, no drop or picker) | medium | M | figures-diagrams |
| LaTeX, Typst, Markdown writing | Language support | missing | none | | writing/*, typst |

## Preview

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Automatic render and manual render | Render after changes, or on demand | has | high | | compiling |
| Stop render, latest only queue | Cancel a slow render | partly (late answers ignored, no stop) | medium | M | compiling |
| Recompile from scratch, fast mode, draft | Compile options | missing | none | | compiling |
| Time limit | Gives up on a hanging render | partly (expression value only) | medium | S | compiling |
| Offline mode | Works without network | partly (mock data) | medium | | compiling |
| Missing package fix offers | Installs what is missing | missing. Equivalent: missing JDBC driver or font hint | low | M | compiling |
| Logs tab with parsed errors and Open | Errors listed, click to jump | partly (error text above the preview); Axelor 1 | high | M | pdf-preview, compiling |
| Ask AI on errors | Sends the error to the chat | planned, DESIGN_FORK extra 2 | high | S | compiling |
| Keep last good PDF, stale mark | Errors do not empty the preview | planned, DESIGN_FORK extra 2 | high | S | pdf-preview |
| Render time badge | How long the render took | has | low | | pdf-preview |
| Warnings count | Amber when the engine reports problems | planned, TOOLBARS | medium | S | pdf-preview |
| PDF text search | Find in the rendered report | planned, TOOLBARS | high | M | pdf-preview |
| Page navigation | Previous, next, go to page | partly (page count); TOOLBARS | high | S | pdf-preview |
| Zoom, fit width, fit height, percent, pinch | Zoom control | partly (zoom bar, fit width); TOOLBARS adds whole page | medium | S | pdf-preview |
| PDF outline (bookmarks) | Jump by table of contents | missing | medium | S | pdf-preview |
| Two page view | Spread | planned, Axelor 7 (left out of TOOLBARS) | low | S | pdf-preview |
| Dark and inverted pages | Easier on the eyes | planned, TOOLBARS and DESIGN_FORK extra 8 | low | S | pdf-preview |
| Reader view, rotate | Reflowed or turned pages | missing (left out of TOOLBARS) | low | M | pdf-preview |
| Fullscreen and present | Show the preview alone | missing | low | S | pdf-preview, present-slides |
| Presenter mode with notes | Slide presentation | missing | none | | present-slides |
| Open in browser, download | Get the file | has | medium | | pdf-preview |
| Save PDF into the project, copy output path | Keep a copy beside the report | planned, Axelor 7 (copy path) | low | S | pdf-preview |
| Detach preview to a window | Second screen | planned, Axelor 7 | medium | M | pdf-preview |
| Select and copy PDF text | Copy from the page | has | medium | | pdf-preview |
| Screen reader layer | Accessible PDF view | partly (text layer) | low | M | src: packages/preview |
| Click in PDF to source | Select the element | has (PDF and HTML, element level) | high | | synctex |
| Source to PDF (Cmd+Shift+J) | Scroll and flash the element | partly (selected element is framed, no shortcut or scroll); Axelor 5 | medium | S | synctex |
| Annotations on the PDF | Comment, delete, replace, insert, region, pins, list | planned, ANNOTATIONS | high | L | pdf-preview |
| Send, apply, revise, revert, resolve notes | AI works through the notes | planned, ANNOTATIONS | high | | pdf-preview |
| Review with AI | The AI writes notes on the PDF | missing | medium | M | pdf-preview |
| Export PDF with annotations | Share marked up file | missing | low | M | pdf-preview |

## Project and files

### Files and reports

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| File explorer: new, rename, copy, delete, drag | Manage files in the app | partly (open dialog and Save As only) | medium | M | files |
| Copy path, show in Finder | Reach the file outside | missing | low | S | files |
| Update references on move | Paths follow a renamed file | missing (matters for libraries and images) | low | M | files |
| Search across the project | Find in all reports | missing | high | M | files, keyboard-shortcuts |
| Git status letters | Shows changed files | missing | low | S | files |
| Tabs, several documents, main document | Several reports open | planned, roadmap Phase 4 | medium | L | files |
| Autosave | Saves while working | missing (by design, explicit Save) | low | S | files |
| Unsaved changes mark and warning | Avoid losing work | has | high | | files |
| Import files | Copy images or data into the project | missing | medium | S | files |
| Recent projects | Reopen quickly | has (recent files) | medium | | library |
| Home shelf with page previews, bookmarks, search | Visual list of projects | planned, Axelor 14 | medium | M | library |
| Open a folder in place with trust | Work on files where they are | has (no trust step) | medium | | library |
| Fork a project, recycle bin | Copy or recover | partly (Save As) | low | S | library, project-toolbar |
| Multiple windows | Two projects side by side | missing (one daemon holds one report) | low | L | library |
| Read only linked folders | Reference material for the agent | missing | low | M | linked-folders |

### New, templates, import

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| New report | Create from nothing | missing; roadmap Phase 3 starters | high | S | new-project |
| Template gallery with previews, packs | Start from a model | planned, roadmap Phase 3 and Axelor 14 | high | M | templates |
| AI template generator | Describe a report and get a starter | planned, Axelor 14 | medium | M | templates/ai-templates |
| Save as template | Reuse the current layout | missing (`.rpttemplate`) | medium | S | templates |
| Import zip, Word, HTML, Markdown, Git, arXiv, online editors | Bring in outside documents | missing | none | | import-project |
| PDF or mock-up to report | Rebuild a layout from a PDF | planned, Axelor 15 | high | L | import-project, tools/pdf-to-latex |
| Add part of another project | Reuse content | partly (copy inside one report); libraries in Phase 3 | medium | M | import-project |
| First Git commit, LaTeX to Typst conversion | Setup helpers | missing | none | | new-project, import-project |
| Research project starters | Paper skeletons | missing | none | | new-project |

### History, versions, sharing, export

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Automatic checkpoints, labels, restore | Snapshots after each good render | planned, Axelor 10 | high | M | checkpoints |
| Save the PDF of an old version | Without restoring | planned, Axelor 10 | low | S | checkpoints |
| Encrypted export and storage cleanup | Manage snapshot space | missing | low | M | checkpoints |
| Source control panel | Diff, stage, commit, branches, stash, conflicts, restore | missing; semantic report diff in roadmap Phase 4 | medium | L | git-history |
| GitHub publish and sync | Push from the app | missing | low | L | github-sync |
| Cloud sync (Dropbox, Drive, S3) | Sync projects | missing | none | | cloud-sync |
| Project toolbar: rename project | Rename in place | missing | low | S | project-toolbar |
| Export PDF and HTML | Get the output | has | high | | export |
| Export Word, XLSX, PPTX, PostScript | Office formats | planned, roadmap Phase 3 and Axelor A10 | high | S | export |
| Export PDF/A or accessible PDF | Archive and accessibility | planned, roadmap Phase 3 (PDF/UA) | medium | S | export |
| Export page images | PNG of a page | planned, Axelor 7 | low | S | export |
| Export source zip | Report with its assets | missing | low | S | export |
| Export warnings | Says what was lost | missing (useful for XLSX and DOCX) | low | S | export |
| Markdown, LaTeX, EPUB, text, Typst SVG exports | Document formats | missing | none | | export |

### Checking and information

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Preflight: render and layout | Errors and overflow | planned, Axelor 11; DESIGN_FORK extra 5 (width guard) | high | M | preflight |
| Preflight: submission and privacy | Delivery and data checks | planned, Axelor 11 (credentials, DDL) | medium | M | preflight |
| Preflight: references and assets | Broken names, missing fonts or images | planned, Axelor 11 and roadmap diagnostics | high | M | preflight |
| Preflight: accessibility | PDF/UA checks | missing | medium | M | preflight |
| Preflight: writing style with fixes, ATS | Prose and CV checks | missing | none | | preflight |
| Ignore a finding, certainty levels, review profiles | Manage the list | missing | low | S | preflight |
| Insights panel | Counted lists of data sets, tables, scripts, TODO | planned, Axelor 12 | medium | M | document-insights |
| Submission metadata copy | Title and abstract for a portal | missing | none | | document-insights |
| Document settings form | Page size, margins, font, language, numbering | planned, Axelor 3; properties of the master page work today | high | M | document-settings |
| Form for parameters | Fill values without code | partly (parameter fields in preview); Axelor 16 | medium | M | typst-forms |
| Package search | Find and add packages | missing | none | | packages |
| Citations, library, literature search, research sources | Bibliography | missing | none | | citations, literature-search, integrations/research-sources |
| Lab and deadline search | Research listings | missing | none | | research/labs-deadlines |

## Settings and application

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Settings window | One place for all choices | planned, SETTINGS (`web/src/lib/settings.ts` exists, no window yet) | high | M | settings |
| Search settings, reset a section | Find and restore | partly (reset planned) | low | S | settings |
| Language | Interface language | has (FR, EN; Oleafly has 22) | high | | localization |
| Startup choice, report folders, data preview mode | General preferences | planned, SETTINGS | medium | S | settings/general |
| Light, dark, system theme | Colours | has (system used at first; explicit System choice planned) | medium | S | settings/appearance |
| Accent colour | Interface colour | planned, DESIGN_FORK extra 8 | low | S | settings/appearance |
| Code font size | Editor text | planned, SETTINGS | medium | S | settings/appearance |
| Zoom, app font, icon, editor themes, theme editor | Deep appearance choices | missing (excluded in SETTINGS) | low | M | settings/appearance |
| Editor options: tab size, line height, cursor, completion | Editor preferences | missing | low | S | settings/appearance |
| Export and import settings | Move preferences | missing (excluded) | low | S | settings/general |
| Command line tool and system integration | Install `oleafly` command | planned, Axelor 17 | medium | M | settings/general, cli |
| CLI commands: render, check, lint, context, export, doctor, checkpoint, agent | Scripted use with JSON and exit codes | planned, Axelor 17 (MCP and REST exist) | medium | M | cli |
| Downloads: font, template, dictionary packs | Fetch extras | partly (fonts folder planned later in SETTINGS; Axelor A9) | medium | M | settings/downloads |
| Engine choice and versions | Pick a TeX or Typst engine | missing. Equivalent: target BIRT version (Axelor A1) | medium | M | engines, latex-engines, typst |
| Data storage, usage, location of data | See and clean what is stored | missing | low | S | settings/storage, where-your-data-lives |
| Logs tab with redacted export | Support and debugging | missing (excluded in SETTINGS) | medium | S | settings |
| About: version, copy info, licence, credits | Identify the build | planned, SETTINGS (`web/src/lib/about.ts` exists) | medium | S | settings/help |
| What's new, tour, crash report, community | Onboarding and support | missing | low | M | settings/help |
| Updates | Self update | missing (excluded) | low | M | updates |
| Experimental flags | Switch unfinished features | missing | low | S | settings |
| Install package and first run | Desktop install | planned, roadmap Phase 4 | high | L | install, getting-started |
| Terminals, splits, Add to chat | Shell inside the app | missing | low | L | terminal |

## Other: interface and collaboration

| Feature | What it does | In BIRT Studio | Use | Effort | Source |
|---|---|---|---|---|---|
| Resizable panels, show and hide | Arrange the workspace | has | high | | project-toolbar |
| Layout presets, save layouts, move panes | Named arrangements | planned, DESIGN_FORK extra 7 and Axelor 2 | low | M | project-toolbar |
| Toolbars with overflow menus | Nothing gets cut | planned, TOOLBARS | high | M | project-toolbar |
| Command palette, favourites, recents | Run anything by name | planned, very low priority (DESIGN_FORK extra 9) | low | M | keyboard-shortcuts |
| Shortcut sheet and rebinding | List and change keys | planned (read only list in SETTINGS, rebind later) | medium | S | keyboard-shortcuts |
| Live co-editing, roles, server, browser access | Several people on one project | missing | none | | collaboration and sub pages |
| Comments and suggestion mode | Review between people | missing (annotations cover notes to the AI) | low | L | collaboration/comments, collaboration/suggesting |
| Shared history and team chat | Collaboration records | missing | none | | collaboration/history, collaboration/working-together |
| Notes app, tasks, graph, quick capture, note assistant | Separate Markdown notes | missing | none | | notes and sub pages |
| Online converters and generators | LaTeX, Typst, Word, BibTeX converters and writing generators | missing | none | | tools and tools/* |
| Statistics calculators and symbol reference | Research helpers | missing | none | | tools/statistics-calculators, tools/symbol-reference |
| Guided workflows | Written recipes for thesis, paper, CV | partly (user and test guides) | low | S | workflows/* |

## Pages with no feature of their own

`index`, `why-oleafly`, `philosophy`, `faq`, `changelog`, `engineering/*`: product information and contributor notes.

## What could not be checked

- All 151 pages downloaded. Read only by heading and opening lines: the `tools/` converter pages, the five `engineering/` pages, the collaboration server, access, files, offline, troubleshooting, outside edits and online editor pages, `writing/latex`, `writing/typst`, `writing/markdown`, `typst`, `engines`, `latex-engines`. A small feature could be missed there. Docs in other languages were not read.
- The Oleafly source was searched for features the docs leave out, not read file by file. Oleafly was not run, so no behaviour was observed.
- BIRT Studio was not run or tested. "has" means the code or the user guide shows it, not that it was tried. Monaco features marked "has" rest on its defaults.
- The working tree was changing while this work was done (uncommitted interface work), so some "planned" or "missing" rows may be out of date.
- Effort and usefulness are judgements, not measurements.
