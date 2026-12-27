# Spec: Settings

Status: **window built on 2026-12-25**, redesigned on 2026-12-27 (see [The window](#the-window)), from the approved AI panel mockup: Général, Apparence, IA (Assistant, Agents, Outils, Utilisation), À propos. Not built: agent order, model order, code text size (it stays a button in the code panel), the shortcuts page, other MCP servers for the chat, and the number of tokens. This is step 4 of [DESIGN_FORK.md](DESIGN_FORK.md). It comes after [TOOLBARS.md](TOOLBARS.md).

Source studied: Oleafly at commit `a02c591`, the settings window of the installed app 0.5.0, and the Oleafly documentation. Revised on 2026-12-24 after a full audit of Oleafly's settings: nothing is dropped without a reason, see [Every Oleafly setting](#every-oleafly-setting-one-by-one).

## Why

- Oleafly has 15 sections. BIRT Studio starts with 5 and grows to 8, one feature at a time.
- The start folder, the Axelor folder button and the first report opened are **fixed paths of one computer**, written in `App.tsx`. Nobody else can use the app without editing the code.
- The AI model list is long, with no way to keep favourites or hide agents.
- The AGPL asks for a visible licence and a link to the source code.

## Rules

- **If a bar has a button for it, it is not a setting.** Zoom, dark pages, line wrapping, automatic rendering, PDF or HTML are simply remembered. This keeps the window short. Only the theme is in both places, because "Système" needs a third choice.
- **A setting appears with its feature, never before.** No greyed-out page, no "coming soon".
- A change applies at once. No "Save" button. The report is never touched, so nothing here goes into undo.
- **No secret** (password, API key, token) is ever written by the settings to browser storage, to the report or to a log. AI sign-in stays inside each CLI.
- A stored value that is damaged or unknown is ignored, and the default is used.

## The window

- Opened by a **Réglages** button (`Settings`) in the top bar, just before "...". The language moves from "..." to here.
- A centred dialog with a blurred background. Left: the search and the sections, in small groups, the chosen one in neutral grey, so that the accent colour is left to the page. Right: the title of the page and one line that says what it is for, always visible, then the page.
- Settings that belong together share **one card** with thin lines between them (`SettingGroup` and `SettingRow`, in `SettingRow.tsx`): name, one line of help, control on the right. Never a box for each setting.
- **What is browsed is shown, not listed**: themes, templates, tours and fonts are pictures or samples.
- **Tutos interactifs**: a large card for the tour to take now (the one left in the middle, or the next one) with Birtie, its steps, the only filled button of the page and the overall progress. Then the topics of [TOURS.md](TOURS.md), each tour as a tile with a small drawing (`TourPicture.tsx`). The whole tile starts the tour. A finished tour is dimmed, with a tick and **Revoir**.
- **Polices**: the advice about the server in one line, its details and the folder to copy on demand. Then two tabs: the free fonts, each with its name drawn in its own letters, a filter by kind, one action or state, and **Détails** (author, licence, size, link); and the fonts of the computer, with a search. The names are drawn in advance by `scripts/draw-font-titles.py`: nothing is loaded from the network to show them.
- **Stockage**: the total, then what takes the most room first.
- The search and the links from other places find a setting by `data-setting`, also when its page is still loading.
- Size: 1060 x 820px at most, left column 212px. Under about 700px wide, the sections go on top.
- `Esc` closes it. It opens again on the last section used, until the page is reloaded.
- At the bottom of **Général**: **Rétablir les réglages par défaut**, with a confirmation. It keeps recent files, panel sizes and chosen models.
- A **Réglages** button in the chat bar opens the **IA** section directly (to be added to TOOLBARS.md).

## The sections, now and later

| # | Section | First version | Added later, with its feature |
|---|---|---|---|
| 1 | **Général** | Language, startup, report folders, data preview | Export and import of the settings |
| 2 | **Apparence** | Theme, code text size | Accent colour |
| 3 | **IA** | Tab **Agents**: agents, models, favourites, order | Tabs **Instructions**, **Permissions**, **Outils (MCP)**, **Conversations**, **Voix** |
| 4 | **Terminal** | | The whole section, with the terminal |
| 5 | **Données et rendu** | | Database connections, JDBC drivers, language and time zone, fonts |
| 6 | **Versions** | | The whole section, with versioning |
| 7 | **Raccourcis** | Read-only list | Changing a shortcut |
| 8 | **À propos** | Version, licence, source, credits | Journal, updates |

With one tab only, **IA** shows no tab bar.

## First version

"Key" is the name in the browser storage (`localStorage`), always starting with `birt-studio-`.

### Général (`Settings`)

| Label | Help text | Control | Default | Key | Today |
|---|---|---|---|---|---|
| Langue | Langue de l'interface. Le rapport ne change pas. | Segmented: Français, English | Browser language | `lang` | exists (top bar) |
| Au démarrage | Ce qui s'ouvre quand aucun rapport n'est déjà ouvert. | Segmented: Dernier rapport, Fenêtre d'ouverture | Dernier rapport | `startup` | new, replaces a fixed sample report |
| Dossiers de rapports | Proposés dans la fenêtre d'ouverture. Le premier est affiché d'abord. | List of paths: add, remove, move up | The daemon's folder (`defaultDir` from `/api/health`) | `folders` | new, replaces two fixed folders |
| Aperçu des données | Mode choisi à l'ouverture de l'aperçu. « Simulé » n'interroge jamais la base. | Segmented: Auto, Direct, Simulé | Auto | `data-preview-mode` | the choice exists in the dialog, always starts on Auto |

- If the last report is gone, or there is none, the open dialog shows instead of an error.
- A folder is checked when it is added, with the existing `GET /api/files`. A wrong path is refused with a message.
- The Axelor folder button disappears with the fixed paths: the user adds that folder once.

### Apparence (`Palette`)

| Label | Help text | Control | Default | Key | Today |
|---|---|---|---|---|---|
| Thème | « Système » suit le réglage de l'ordinateur. | Segmented: Système, Clair, Sombre | Système | `theme` | exists without "Système" |
| Taille du texte du code | Pour le XML, les scripts, le SQL et l'éditeur d'expression. | Number with - and +, 10 to 20px | 12 | `code-font-size` | new (12 and 13 are fixed) |

### IA (`Sparkles`)

One card per agent, the installed ones first:

| Part | What it shows or does | Key | Today |
|---|---|---|---|
| Name and place | Claude Code, `/opt/homebrew/bin/claude` | | known by the server, not shown |
| State | **Introuvable**, **Installé**, **Terminal seulement** (Freebuff), or **Connecté** after a successful test | not stored | partly |
| **Tester** | Sends one short message, as today. The help text says that it uses the subscription | | exists (chat) |
| **Se connecter** | Opens the CLI's own sign-in in a terminal | | exists (chat) |
| **Afficher dans le chat** | Switch, on by default. The agent in use cannot be hidden | `ai-hidden-agents` | new |
| Arrows | Order in the chat menu | `ai-agent-order` | new |
| **Modèles** (folds open) | Search field and a star per model. Starred models come first in the chat menu, under **Favoris** | `ai-favorites` | new |

Then one setting for all agents:

| Label | Help text | Control | Default | Key | Today |
|---|---|---|---|---|---|
| Ordre des modèles | « Recommandé » met les mieux classés en premier (OpenCode). | Segmented: Recommandé, Par nom | Recommandé | `ai-model-sort` | new |

- **"Connecté" is never guessed.** Finding a CLI does not prove that it is signed in. Without a test in this session, the state is only "Installé".
- A favourite that a CLI no longer offers is hidden, not deleted. The "never let OpenCode choose by itself" rule stays.
- Agent, model, effort and mode are still chosen in the chat, and still remembered there.

### Raccourcis (`Keyboard`)

A read-only list in four groups (application, visual, code, preview), from `lib/shortcuts.ts`, the same list as the tooltips. `Cmd` or `Ctrl` according to the computer.

### À propos (`Info`)

- BIRT Studio with its version and commit, and the BIRT version (from `/api/health`). **Copier les informations** copies these three lines, with no path or report name.
- Licence: **AGPL-3.0-or-later**, with a button that shows the text.
- **Code source**: link to the repository, at the commit shown.
- **Crédits**: the content of `NOTICE`, Oleafly included.
- **Guide d'utilisation**: link to the user guide in the repository.

## Later: the pages you asked for

These are the settings only. Each feature needs its own spec and approval first (the terminal has one: [TERMINAL.md](TERMINAL.md)). Defaults are proposals.

### IA, tab Agents (agent setup)

Added to each agent card of the first version:

| Label | What it does | Default |
|---|---|---|
| Version | Shown, with a notice when a newer one exists and the command to copy | |
| Emplacement | Only if a CLI is not found by itself: choose the program, test it, go back to automatic | Automatic |
| État de connexion | `claude auth status` and `codex login status` exist. The other six are not checked, and some commands print secrets (`opencode auth export`) | |
| Installer | For a missing agent: link to its official page and the command to copy | |
| Arrêter un agent silencieux après | Stops an agent that sends nothing any more | To be measured |

### IA, tab Instructions (assistant settings)

| Label | What it does | Default |
|---|---|---|
| Mes instructions | Free text added to every request: house style, Axelor rules, what must stay private | Empty |
| Pour ce rapport | The same, for the reports of one folder only | Empty |

### IA, tab Permissions

| Label | Choices | Default |
|---|---|---|
| Changements du rapport par l'IA | **Lecture seule**, **Demander avant chaque changement**, **Appliquer directement** | Question 2 |
| Enregistrer le fichier | Demander, Autoriser, Refuser | Demander |
| Règles gardées | Answers given with "Toujours", with a button to remove each | Empty |
| Agents externes | The same three choices for agents used outside BIRT Studio. Today they can change the report | Question 2 |
| Laisser l'IA voir les pages | The rendered pages can show client data. Today the agent receives the place of the PDF and may open it | Question 2 |
| Mode Développeur | This mode lets an AI change the app's own code. Exists in the "..." menu of the chat | Off |

- **The server must refuse**, not only hide a button. The natural place is BIRT Studio's MCP program, which every agent uses to change the report. It already has a read-only mode (used by **Aide**).
- **Solved (2026-12-25):** every agent is started with BIRT Studio's tools alone, or stays hidden. See PERMISSIONS.md.

### IA, tab Outils (MCP settings)

| Label | What it does | Default |
|---|---|---|
| Connecter un agent externe | The command to copy for each known app | |
| Autres outils pour le chat | List of MCP servers: add, test, switch on or off, remove | None |
| Importer | Takes the servers already set up in Claude Code, after a choice one by one | |

A server that needs a password or key: the value is never shown again, and never kept in the browser.

### IA, tab Conversations (history and usage)

| Label | What it does | Default |
|---|---|---|
| Garder les conversations | Jusqu'à la fermeture de l'onglet, 30 jours, Toujours | Question 3 |
| Tout effacer | With a confirmation. Shows the space used | |
| Alerte d'utilisation | Warns above an amount per month | Off |

- **History, usage report and the floating assistant open from the chat bar**, not from the settings (rule above). The floating chat has no setting: its place and size are remembered.
- The usage report needs numbers that the agents do not give today: they are started with plain text answers. What each CLI can report must be checked. A missing number is shown as "inconnu", never as zero.

### IA, tab Voix (optional, last)

Model, language, microphone, what `Enter` does, hold to record: the five Oleafly settings. Speech is turned into text on the computer, not sent away.

### Terminal

| Label | What it does | Default |
|---|---|---|
| Activer le terminal | One sentence says what it allows. Off: the server refuses every terminal request | **Off** (TERMINAL.md) |
| Taille du texte | 10 to 20px | 12 |
| Ouvrir les connexions des agents dans | Terminal de BIRT Studio, Terminal du Mac | Terminal du Mac |
| Demander avant de fermer un terminal occupé | | On |

Only if missed: another shell, lines kept, copy on select, Option key, `Shift+Enter`.

### Versions (versioning)

| Label | What it does | Default |
|---|---|---|
| Garder une version après chaque rendu réussi | Copy of the report, outside its folder | On |
| Versions gardées par rapport | 20, 50, 100, Toutes | 50 |
| Espace utilisé | Shown, with **Garder seulement la dernière** and **Tout effacer**, each confirmed | |

A version that cannot be saved is always announced.

### Other settings for later

| Label | Why later | Needs |
|---|---|---|
| Couleur d'accent | Nice to have. Each colour must be checked for contrast, light and dark | Interface only |
| Langue et fuseau du rendu | **Useful for Axelor** (dates, `1 234,56`), but it must match what Axelor does | Daemon, Milestone 2C |
| Connexions aux bases | Named connections without fixed passwords, as planned for Axelor | Server and daemon, Milestone 2C |
| Pilotes JDBC | List of drivers found, folder for others. Today a PostgreSQL driver is in `drivers/` but the daemon does not load it | Daemon and start script, Milestone 2C |
| Dossier de polices | Same reason: `fonts/` is not used yet | Daemon, Milestone 2C |
| Raccourcis modifiables | Heavy for little use | Interface only |
| Exporter, importer les réglages | Useful once settings are in a file | The settings file |
| Journal | Errors of the app, to send when asking for help. Paths, SQL and data are removed from the export | Server |
| Extraits de code | Insert ready-made scripts while typing | Snippets (Axelor spec 13) |
| Mises à jour, ouvrir les `.rptdesign` avec BIRT Studio | Only makes sense for an installed app | Phase 4 |

**Rule for the future connections:** address, user and driver in `~/.birt-studio/connections.json`, readable by the user only. The password is asked once per session and kept in the server's memory. Never in the browser, never in the `.rptdesign`.

## Every Oleafly setting, one by one

Oleafly shows 15 sections (**Research** only when research tasks are on). A 16th, **Developer**, exists only in Oleafly's own development version. Sources: the code at `a02c591` (section list, texts, settings file) and the English documentation.

- **Keep**: in the first version. "As a button" means that it already is, or will be, in a bar, so it is remembered without being a setting.
- **Later**: wanted, but the feature it controls does not exist yet. The feature is named. A setting never appears before its feature.
- **Leave out**: not planned. The reason is given, so that you can object.

Settings with the same answer for the same reason share a row.

### 1. General

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Interface language, System default | **Keep** | French and English. The browser's language is used until one is chosen |
| Reset to defaults (one per section, with a dot when something changed) | **Keep**, one for all | One button is enough for 5 sections. One per section: later, with the full window |
| Settings file: export, import, view | **Later**: settings file on the computer | Useful to move to another computer. Never contains a secret |
| Spellcheck, Spelling dictionary | **Leave out** | Made for long texts. It could still help with the labels of client reports: see question 5 |
| Grammar and style, English dialect, Regionalism, Word choice | **Leave out** | English grammar only |
| Preflight hints in the editor | **Later**: checks before delivery (preflight, Phase 3) | Same idea: show the problems found directly in the code |
| Offline mode | **Leave out** | BIRT Studio downloads no packages. Working without the database is **Aperçu des données: Simulé** |
| Enable tour guides, one switch per tour, Dismiss all tours | **Leave out** | There is no tour. The guides are documents |
| System tab: Finder Quick Actions, File Explorer menu, Dolphin, Nemo, Files, Open With | **Later**: installed app (Phase 4) | A web page cannot add itself to the Finder |
| Default app for `.tex`, `.typ`, `.md`, Quarto files | **Later**: installed app (Phase 4) | For `.rptdesign` files instead |
| Terminal command (install `oleafly`) | **Later**: `birt-studio` command (Axelor spec 17) | The command does not exist yet |

### 2. Appearance, App tab

**Changed on 2026-12-26, asked by the user:** the themes, the theme customisation (colours of each mode), the app font, the text size and the zoom are built, with GitHub and the system font as defaults. So are the editor cursor colour, and the terminal theme, font weights, copy on select and Option as Meta. The rows below keep the first decision. Still left out: scoped CSS, export and import of a theme.

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Appearance: System, Light, Dark | **Keep** | **Thème** |
| Accent color | **Later**: accent colour (DESIGN_FORK extra 8) | Each colour must be checked for contrast |
| Theme (18 choices), Theme customization: colours, Corner radius, Scoped CSS, export and import a theme | **Leave out** | A lot of work to keep readable, no gain for reports |
| Dock placement, Background pattern | **Leave out** | There is no project shelf |
| Comment highlight color | **Later**: annotations | Only if one fixed colour is not enough |
| App font, App font size, Zoom | **Leave out** | The browser's own zoom (`Cmd` and `+`) does this |
| App icon | **Leave out** | There is no installed app |

### 3. Appearance, Editor tab

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Editor font size | **Keep** | **Taille du texte du code** |
| Wrap long lines | **Keep, as a button** | In [TOOLBARS.md](TOOLBARS.md), remembered |
| Editor font, CJK font, Use the app font | **Leave out** | One good code font is enough |
| Editor theme (light and dark), Editor colors | **Leave out** | The editor follows the light or dark theme |
| Keybindings (Default, Vim, Emacs) | **Leave out** | Few BIRT users need them |
| Tab size, Line height, Letter spacing, Highlight current line | **Leave out** | The editor's defaults are fine. BIRT re-indents the XML by itself |
| Cursor width, height, color, blinking | **Leave out** | Same reason |
| Auto-complete, Inline suggestion, Auto-close brackets, Sticky scroll | **Leave out** | They stay on their default. Nobody asked to turn them off |
| Auto-close math, Auto-close environments, Brace subscripts and superscripts, Keep operators in subscripts and superscripts, Math preview | **Leave out** | LaTeX and Typst only |
| Collaborator names | **Leave out** | No editing by several people |
| Code and Visual switch (labels or icons), Stay in Visual mode | **Leave out** | Code and visual are two panels that can both stay open |
| When a file moves: Ask, Always update, Never update | **Leave out** | The app does not move files |
| Typst: Format on save, Formatter line width, Formatter indent, Parameter name hints, Typst lint checks | **Leave out** | Typst only |

### 4. Appearance, other tabs

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Visual mode: Typeface, font, Text size, Line height, Paragraph spacing, Paragraph indent, Text alignment, Heading typeface, Heading font, Heading size, Heading color, Text width, Use for Markdown too | **Leave out** | The canvas must show the real fonts and sizes of the report, not a reading style |
| Terminal font size | **Later**: terminal | Its own size, separate from the code |
| Terminal: Shell, Shell path | **Later**: terminal | The user's own shell is used first. A choice only if that is not enough |
| Terminal: Scrollback, Copy on select, Use Option as Meta, Shift+Enter, Ask before closing a busy terminal | **Later**: terminal | Good defaults first (see "Terminal" below) |
| Terminal: Open folders in (built-in, Terminal, iTerm) | **Later**: terminal | Decides where **Se connecter** opens an agent's sign-in |
| Terminal: Terminal font, Regular and Bold font weight, Cursor style, Blink cursor, Color theme, Background, Foreground and Cursor color | **Leave out** | The terminal follows the look of the app |
| Terminal: Start shell with project | **Leave out** | The shell starts when the drawer is opened. Safer |
| PDF dark mode (Off, On, Match app theme) | **Keep, as a button** | In TOOLBARS, remembered. "Match app theme" only if missed |
| Dark page colors (page, text) | **Leave out** | One good pair is enough |
| Preview PDF on hover, Default home view | **Later**: report shelf (Axelor spec 14) | There is no shelf of reports yet |
| PDF review | **Later**: annotations | A button in the preview bar rather than a setting |
| Web page dark mode | **Leave out** | The HTML preview must show the real colours |
| Open projects in (layout) | **Later**: saved layouts (DESIGN_FORK extra 7) | Today the panels are remembered as they were left |
| Show file tree on open, Show files as, Hide files from file tree | **Leave out** | There is no file tree |
| Zen mode: Go full screen, Show the PDF when you compile | **Later**: focus mode (DESIGN_FORK extra 7) | Buttons rather than settings |
| Notes tab: Typeface, Note font, Note text size, Note line height, Paragraph spacing, Heading typeface, Heading font, Heading size, Title size, Note width, Note info, Task checkboxes, Show word count, Check spelling in notes, Replace as you type, Keep undo after closing, Load X posts automatically, TikZ preamble, Code font, Code block colors, Note accent color, Callout style, Date and field chips, Images from the web, Daily, Weekly and Monthly notes, Week starts on | **Leave out** | BIRT Studio has no notes |

### 5. Dictionary and Snippets

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Dictionary: Global words, Project words, Grammar rules turned off, Dismissed findings, Rules the academic profile keeps off | **Leave out** | Goes with spelling and grammar |
| Snippets: library, New snippet, Add packs or import, Restore | **Later**: snippets (Axelor spec 13) | A fixed set is planned first. Your own snippets only after that |
| Snippets: In the completion list, Tab expands a trigger, Expand as you type, Show a hint while typing | **Later**: snippets | One switch (on or off) instead of four |

### 6. Data Storage

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Projects folder (shown) | **Keep**, different | **Dossiers de rapports**: several folders, chosen by the user |
| Save a checkpoint after each successful compile | **Later**: versioning | After each good render |
| Show a notice when a checkpoint cannot be saved | **Later**: versioning | Always shown, no switch: a safety net that fails must say so |
| Storage usage, Refresh | **Later**: versioning and chat history | Only the space used by BIRT Studio's own files |
| Recycle Bin: Restore, Delete, Empty Trash. Delete all projects | **Leave out** | BIRT Studio never deletes a report |
| Cloud sync: provider (Dropbox, Google Drive, S3), Sync on this computer, Sync automatically, Computer name, Projects, Disconnect | **Leave out** | Reports may hold client data. Git and the company's folders already do this |
| Cloud backups: Back up automatically, How often, Keep, Include projects | **Leave out** | Same reason. How many versions to keep: see "Versions" below |

### 7. AI Assistant

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| **CLI agents:** agent list, detected place, state, Sign in, Test | **Keep** | One card per agent |
| In the model picker: show, reorder | **Keep** | **Afficher dans le chat** and the arrows |
| Favorites, Filter models, Show in model pickers | **Keep** | Stars and search. Hiding models one by one is not needed when favourites come first |
| Version of the agent | **Later**: agent setup | Asks each CLI for its version |
| Program: Choose, Test, Use automatic detection | **Later**: agent setup | When a CLI is not found. Today only possible with a `BIRT_CLI_...` variable |
| Check for agent updates automatically, Check now, Update | **Later**: agent setup | Show that an update exists and copy the command. BIRT Studio does not install it |
| Installing an agent from the app | **Later**: agent setup | A link to the official page and the command to copy. Nothing downloaded by BIRT Studio |
| Remembered choices (effort, mode), Forget | **Keep, in the chat** | Already remembered for each agent |
| Stop a silent agent after | **Later**: agent setup | Useful when an agent hangs. **Arrêter** exists |
| Context window (200k, 1M), Auto-compact | **Leave out** | Each message is a separate run, so there is no long session to compact |
| Load my Claude Code MCP servers | **Later**: MCP settings | Today Claude only receives the BIRT Studio tools |
| Keep Oleafly responsive (CPU priority) | **Leave out** | No slowness reported |
| ACP bridge (install, source), Find more agents, Register a custom agent, Use ACP v2, Use my Oleafly API key, Hermes profile and Tool Gateway | **Leave out** | BIRT Studio starts 8 known CLIs directly and does not use this protocol |
| **Providers and keys:** API key per provider, model list (enable, add, restore, refresh), Add custom provider, Base URL, Send reasoning effort, Ollama host | **Leave out** | Decided rule: sign-in stays inside each CLI, and BIRT Studio stores no key. OpenCode covers other providers and local models |
| Default chat model, reasoning effort | **Keep, in the chat** | The last choice is remembered for each agent |
| Approval mode (under the message box): Ask for approval, Approve for me, Full access, Custom | **Later**: AI permissions | Three choices instead of four (see "Permissions" below) |
| Tool approvals: Always allowed, Always denied, Remove a rule | **Later**: AI permissions | Rules saved from a question, listed here so they can be removed |
| Approval rules file (text editor) | **Leave out** | Too technical. The list above replaces it |
| AI budget | **Later**: usage report | Counts what was used first. A limit in dollars has little meaning with subscriptions |
| Turn limits: Steps, Output tokens, Tokens per turn | **Later**: AI permissions | One simple limit, if the CLIs accept one. Not checked |
| **Instructions:** Custom instructions, Save | **Later**: assistant instructions | High value: house style, Axelor rules, data privacy |
| Saved instructions | **Later**: inline AI edits (Axelor spec 8) | They belong to that feature |
| AI completion model, AI completions switch | **Leave out** | No text suggested by AI while typing |
| Allow PDF page capture for AI | **Later**: AI permissions | Pages can show client data. Today the render tool gives the agent a PDF file, not pictures |
| Show reasoning summaries | **Later**: readable chat (agent steps shown) | Nothing to show today |
| **Personas:** create, edit, delete, colour, Suggested personas | **Leave out** | The modes (Rapport, Aide) and the instructions cover this. See question 5 |
| **Skills:** switch per skill, All projects or This project, Create, Add folder, Domain shelf | **Leave out** | Skills are managed in each agent. [SLASH_COMMANDS.md](SLASH_COMMANDS.md) will list and run them |
| Share skills with other agents on this computer | **Leave out** | Would change the folders of other programs |
| **MCP:** servers (add, edit, validate, enable, remove, tools list), Import from other tools, Browse registry | **Later**: MCP settings | Extra tools for the chat, for example a database tool. The public registry stays out: installing unknown programs is a risk |
| **Tools:** Assistant tools (switch per tool and group) | **Later**: AI permissions | By group (read, change, save), not one by one |
| Model for Tools, Mathpix App ID and App key | **Leave out** | Equations and scanned papers |
| **Computer Use:** Install, macOS permissions, GNOME helper, Cua Spaces (Connect, Allow changes, Share my agent sign-ins), Let agents use desktop apps, Allowed apps, Allowed websites, Use my signed-in browser, Scripted control, Ask before each action | **Leave out** | Controls other programs. A large risk with no use for reports |
| **Dictation:** Dictation model, Language, Microphone, Enter while dictating, Hold to record | **Later**: voice (optional) | The five settings are kept for that day |

### 8. Research, Engines, Downloads

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Research: Keep the computer awake, Notify me, Allow network, Default time budget, MCP servers tasks can use, Background tasks, Start the helper when you sign in, Compute targets (SSH, Slurm, Cua), Sandbox | **Leave out** | No tasks run in the background |
| Default compile engine, TeX distributions, TeX folder, TinyTeX, Packages, Tagged export, Typst versions, Try a newer version, Markdown compiler, Quarto, Calepin, Languages | **Leave out** | There is one engine, BIRT. Its version is shown in **À propos**. The equivalents for BIRT are **Pilotes JDBC** and **Langue et fuseau du rendu** (Milestone 2C) |
| Downloads: Fonts (packs, add to project) | **Later**: fonts (Milestone 2C) | **Dossier de polices**: a folder, not a shop |
| Downloads: Templates (packs, custom templates, import, delete) | **Later**: report templates (Phase 3) | In the new report window rather than in the settings |
| Downloads: Dictionaries | **Leave out** | Goes with spelling |
| Downloads: Where downloads come from, Mirror address, TeX package repository | **Leave out** | BIRT Studio downloads nothing |

### 9. Integrations and Collaboration

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Oleafly MCP: Enable, Read-only, Approval policy | **Later**: AI permissions | For agents used outside BIRT Studio. They follow the same permission as the chat |
| Oleafly MCP: connection help for each app | **Keep, as a button**, then **Later**: MCP settings | **Copier la commande MCP** is in TOOLBARS. The settings page adds the other apps |
| Oleafly MCP: Port, Restart, Bearer token | **Leave out** | An outside agent starts BIRT Studio's MCP program itself. There is no separate server to restart |
| Git: accounts (GitHub, GitLab, other server), access token, certificate, Initialise Git for every project | **Leave out** | "Versioning" here means versions kept by BIRT Studio, not Git. The terminal gives Git to those who want it |
| Overleaf (sign-ins, cookies, Git token, When you delete a file), alphaXiv, Zotero (local, account, libraries), OpenAlex, Semantic Scholar and Serper keys | **Leave out** | Research papers only |
| Web search provider and keys | **Leave out** | Each agent has its own web search, and BIRT Studio stores no key |
| Collaboration: servers, sign in, devices, Email me (project shared, mention), Connection test, server management | **Leave out** | One person, one computer |

### 10. Shortcuts, Experimentation, Logs, Developer, Help

| Oleafly setting | Decision | Reason or feature it waits for |
|---|---|---|
| Shortcut list, search | **Keep**, without search | Short read-only list |
| Record a replacement, reset | **Later**: editable shortcuts | Heavy for little use |
| Quick capture from anywhere, Keep quick capture ready | **Leave out** | Notes only |
| Experimentation: LaTeX tools, PhiTeX engine, Notes, Live editing with Overleaf, Research tasks | **Leave out** | None exists here. No "experimental" section: an unfinished feature is not shown |
| Logs: search, level, export, open folder, clear | **Later**: journal | Helps when something fails at a colleague's. Paths, SQL and data must be removed from the export |
| Developer: seed, reset, replay first run | **Leave out** | For Oleafly's own developers |
| Version, Copy Info, License, View source | **Keep** | **À propos** |
| Documentation | **Keep** | A link to the user guide in the repository |
| Check for updates, What's new, Report a crash | **Later**: installed app (Phase 4) | Today the app is updated with Git |
| Discord, X, star on GitHub, Learn, Start tour, Cite Oleafly | **Leave out** | Oleafly's own community. Oleafly is credited in **Crédits** |

### 11. Choices Oleafly keeps outside its settings window

| Oleafly choice | Decision | Reason or feature it waits for |
|---|---|---|
| Auto compile | **Keep, as a button** | Automatic rendering, in the preview bar |
| Compile target, Fast mode, Check syntax first, Stop on first error, engine and fonts of the project | **Leave out** | LaTeX and Typst only |
| Float the assistant | **Later**: floating assistant | A button in the chat bar. Its place and size are remembered. No setting |
| Usage report, context ring | **Later**: usage report | A button in the chat bar. No setting except the budget |
| Chat history, new chat, goal, plan mode | **Later**: chat history, readable chat | Buttons in the chat bar. Only how long chats are kept is a setting |
| Versioning window: Keep latest, Reset, export history | **Later**: versioning | See "Versions" below |
| Sync PDF on compiles, Keep the PDF window in front | **Leave out** | The PDF is saved with a button. There is no second window |
| Document settings (page, margins, fonts, language) | **Leave out** of the settings | They belong to the report. The properties panel has them |
| Linked folders | **Leave out** | The chat works on the open report |

## Where settings are stored, and why

In the **browser** (`localStorage`), one key per setting, as today.

- **Why:** every setting of the first version only changes the interface. No route, no file, nothing to migrate, and the theme is known before the first image is drawn.
- **The price:** another browser starts from the defaults, and so does the development address (port 4172), which does not share its storage with the normal one (4171). Acceptable for one person on one computer.
- **What changes later:** some settings must be obeyed by the server, not only by the page: the terminal switch, the AI permissions, the place of a CLI, then the connections. A page can be bypassed, so these go in a file on the computer, `~/.birt-studio/settings.json`, readable by the user only and without any secret. It arrives with the first of them. The settings of the first version stay in the browser.

**Today's keys: all are kept, with the same names and values.** Nothing is lost by updating or by going back.

| Key (`birt-studio-...`) | Becomes |
|---|---|
| `lang`, `theme` | Shown in the settings. `theme` also accepts `system`. A saved `light` or `dark` stays |
| `recent` | Unchanged. Its first entry is "Dernier rapport" |
| `panels-v1`, `panel-weights`, `canvas-zoom` | Unchanged, no setting |
| `ai-provider`, `ai-source`, `ai-mode`, `ai-model:*`, `ai-effort:*` | Unchanged, chosen in the chat |
| `ai-messages` (`sessionStorage`) | Unchanged, erased with the tab |
| `auto-apply` | Unchanged, no setting: the switch is in the code panel |
| `ai-input` (`sessionStorage`) | Unchanged, the message being typed |
| Keys added by the toolbars | Unchanged, no setting |

`BIRT_*` environment variables (ports, folders, CLI paths) keep working and are not shown.

## Technical outline

**First version:** no new route. Nothing changes in the daemon, and nothing must change in `lib/settings.ts`: its keys, defaults and reset are those of this spec.

**With the settings file:** `lib/settings.ts` reads the browser at once, so it cannot hold these settings. They get their own small module and a server route, with the same protection as the other routes. **Rétablir** must then reset both places. It puts the terminal back to off, and never erases instructions, conversations or versions.

| File | Content |
|---|---|
| `web/src/lib/settings.ts` *(built)* | The list of settings: key, default, check of the stored value. `useSetting(name)` reads, writes and tells every component. `resetSettings()` removes only the keys of this list |
| `web/src/components/settings/SettingsDialog.tsx` | Window and sections, on the existing `Modal` |
| `web/src/components/settings/` | `GeneralSection`, `AppearanceSection`, `AiSection`, `ShortcutsSection`, `AboutSection`, `SettingRow` |
| `web/src/lib/ai-models.ts` *(built)* | Pure helpers: agent order and hidden agents, favourites first, sort by name |
| `web/src/lib/about.ts` *(built)* | Version, commit, source address (one constant), text of `LICENSE` and `NOTICE` included at build time |

- **`App.tsx`:** remove `DEFAULT_DIR`, `AXELOR_REPORTS_DIR` and `DEFAULT_REPORT`. `lang` and `theme` go through `useSetting`. With "Système", follow `prefers-color-scheme` while the app is open, and do not store the colour found.
- **`AiChatPanel.tsx`:** the menu uses the order, the hidden agents and the favourites. **Tester** and **Se connecter** move to a small shared hook, so that the chat and the settings use the same code (`/api/chat/test`, `/api/chat/open-terminal`).
- **Code size:** `CodePanel` (two editors), `CodeDiff`, `ExpressionDialog`.
- **Commit:** read with `git rev-parse` in `vite.config.ts`, with "modifié" added when files have changed, and "inconnu" when there is no Git.
- Adapted from Oleafly, with credit: the dialog layout and `SettingsRow`. Not its settings store, search or illustrations.
- All texts in `web/src/i18n.ts`, French and English.

## Build order

Each step is approved and tested by the user before the next. From step 2 on, each needs its own spec, unless one is named.

| Step | What | Needs |
|---|---|---|
| 1 | **The window**, with the 5 sections of the first version | The toolbars. The logic is ready |
| 2 | **Settings file**, then **Terminal** | Approval of TERMINAL.md, and all server routes closed to other websites (being worked on, not committed on 2026-12-24) |
| 3 | **Permissions**, and read-only for outside agents | The settings file. A check of what each of the 8 agents can really restrict |
| 4 | **Instructions**, then **agent setup** and **MCP settings** | Step 3, because more tools need permissions first |
| 5 | **Chat history**, then the **usage report**. The **floating assistant** can come at any time | A place for conversations on the computer. The numbers of each CLI |
| 6 | **Versions** | Versioning (roadmap Phase 3). Can move earlier: it depends on no other step |
| 7 | **Données et rendu** | Milestone 2C |
| 8 | **Voice**, editable shortcuts, journal, export of the settings | If still wanted |

## Done when

For the first version (step 1):

- [ ] Each setting has a visible effect at once, and keeps it after a reload.
- [ ] With an empty browser storage, the app starts without any path from another computer: open dialog, daemon's folder.
- [ ] With the storage of the previous version, language, theme, panels, recent files and AI choices are unchanged.
- [ ] "Système" follows a change of the computer's theme without a reload.
- [ ] A deleted last report leads to the open dialog. A wrong folder is refused.
- [ ] "Simulé" as default: opening a data preview sends no `live` or `auto` request.
- [ ] A hidden agent is gone from the chat, the order is respected, and a starred model is under "Favoris".
- [ ] No agent shows "Connecté" before a successful test.
- [ ] Reset brings back the defaults and keeps recent files, panel sizes and models.
- [ ] A damaged value in each key does not stop the app from starting.
- [ ] A search of `localStorage` after using every setting shows no password, key or token.
- [ ] Licence, credits and source link are readable without internet (the link itself needs it).
- [ ] Usable by keyboard only, light and dark, at 1280 and 600px. The French guides are updated and all tests are green.

## Not included

Everything marked **Leave out** in the audit, with its reason.

## Decided by the user (2026-12-24)

1. The repository is public: link to it.
2. Settings are stored in the browser for this version, without any password.
3. "Nouvelle source de données" writes the typed password into the report. Now: a clear warning next to the field, in its own small commit before the new look. The real fix comes with the database connections.

## Questions for the user

1. **A settings file.** Decision 2 keeps the first version in the browser. For the terminal and the permissions, is a file `~/.birt-studio/settings.json`, without any password, accepted? *Proposed: yes. Without it, "off" cannot be guaranteed.*
2. **What may the AI do by default?** Today it changes the report directly, and undo takes it back. *Proposed: stay on **Appliquer directement**, and offer the two safer choices. For agents used outside BIRT Studio: **Lecture seule**. For the pages: allowed, as today.*
3. **How long are conversations kept?** They can contain client data. *Proposed: 30 days, on this computer only.*
4. **Order.** Terminal before AI permissions, as above, or the reverse?
5. **Left out, but close to useful:** spelling of the report's labels, and personas. Does one of them come back?

Later the same day, asked by the user: the names of the BIRT Studio and Charcoal themes are swapped, and the one now named BIRT Studio is the default.
