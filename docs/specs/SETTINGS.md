# Spec: Settings

Status: **waiting for approval**. Nothing here is built yet. This is step 4 of [DESIGN_FORK.md](DESIGN_FORK.md). It comes after [TOOLBARS.md](TOOLBARS.md).

Source studied: Oleafly at commit `a02c591`, and the settings window of the installed app 0.5.0.

## Why

- Oleafly has 15 sections. BIRT Studio needs 5, and only for things that do something real.
- The start folder, the Axelor folder button and the first report opened are **fixed paths of one computer**, written in `App.tsx` (lines 39 to 43). Nobody else can use the app without editing the code.
- The AI model list is long, with no way to keep favourites or hide agents.
- The AGPL asks for a visible licence and a link to the source code.

## Rules

- **If a bar has a button for it, it is not a setting.** Zoom, dark pages, line wrapping, automatic rendering, PDF or HTML are simply remembered. This keeps the window short. Only the theme is in both places, because "Système" needs a third choice.
- A change applies at once. No "Save" button. The report is never touched, so nothing here goes into undo.
- **No secret** (password, API key, token) is ever written by the settings to browser storage, to the report or to a log. AI sign-in stays inside each CLI.
- A stored value that is damaged or unknown is ignored, and the default is used.

## The window

- Opened by a **Réglages** button (`Settings`) in the top bar, just before "...". The language moves from "..." to here.
- Same look as Oleafly: a centred dialog with a blurred background, sections on the left with the chosen one filled in the accent colour, and on the right one card per setting: name, one line of help, control on the right.
- Size: 860 x 640px at most, left column 190px. Under 700px wide, the sections become a menu at the top.
- `Esc` closes it. It opens again on the last section used, until the page is reloaded.
- At the bottom of **Général**: **Rétablir les réglages par défaut**, with a confirmation. It keeps recent files, panel sizes and chosen models.
- No search field: with 5 sections it is not needed.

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

## Later

| Label | Why later | Needs |
|---|---|---|
| Couleur d'accent | Nice to have. Each colour must be checked for contrast, light and dark | Interface only |
| Langue et fuseau du rendu | **Useful for Axelor** (dates, `1 234,56`), but it must match what Axelor does | Daemon, Milestone 2C |
| Connexions aux bases | Named connections without fixed passwords, as planned for Axelor | Server and daemon, Milestone 2C |
| Pilotes JDBC | List of drivers found, folder for others. Today a PostgreSQL driver is in `drivers/` but the daemon does not load it | Daemon and start script, Milestone 2C |
| Dossier de polices | Same reason: `fonts/` is not used yet | Daemon, Milestone 2C |
| État de connexion automatique | `claude auth status` and `codex login status` exist. The other six are not checked, and some commands print secrets (`opencode auth export`) | Server, one command per CLI |
| Emplacement d'un CLI | Only if a CLI is not found by itself | Server |
| Masquer « Éditer l'app » | Before giving the app to colleagues: this mode lets an AI change the app's own code | Interface **and** server, which must refuse the mode |
| Raccourcis modifiables | Heavy for little use | Interface only |

**Rule for the future connections:** address, user and driver in `~/.birt-studio/connections.json`, readable by the user only. The password is asked once per session and kept in the server's memory. Never in the browser, never in the `.rptdesign`.

## Where settings are stored, and why

In the **browser** (`localStorage`), one key per setting, as today.

- **Why:** every setting of the first version only changes the interface. No route, no file, nothing to migrate, and the theme is known before the first image is drawn.
- **The price:** another browser starts from the defaults, and so does the development address (port 4172), which does not share its storage with the normal one (4171). Acceptable for one person on one computer.
- A file on the computer comes with the first setting the daemon must read, which means the connections.

**Today's keys: all are kept, with the same names and values.** Nothing is lost by updating or by going back.

| Key (`birt-studio-...`) | Becomes |
|---|---|
| `lang`, `theme` | Shown in the settings. `theme` also accepts `system`. A saved `light` or `dark` stays |
| `recent` | Unchanged. Its first entry is "Dernier rapport" |
| `panels-v1`, `panel-weights`, `canvas-zoom` | Unchanged, no setting |
| `ai-provider`, `ai-source`, `ai-mode`, `ai-model:*`, `ai-effort:*` | Unchanged, chosen in the chat |
| `ai-messages` (`sessionStorage`) | Unchanged, erased with the tab |
| Keys added by the toolbars | Unchanged, no setting |

`BIRT_*` environment variables (ports, folders, CLI paths) keep working and are not shown.

## Technical outline

No new route. Nothing changes in the daemon.

| File | Content |
|---|---|
| `web/src/lib/settings.ts` | The list of settings: key, default, check of the stored value. `useSetting(name)` reads, writes and tells every component. `resetSettings()` removes only the keys of this list |
| `web/src/components/settings/SettingsDialog.tsx` | Window and sections, on the existing `Modal` |
| `web/src/components/settings/` | `GeneralSection`, `AppearanceSection`, `AiSection`, `ShortcutsSection`, `AboutSection`, `SettingRow` |
| `web/src/lib/ai-models.ts` | Pure helpers: agent order and hidden agents, favourites first, sort by name |
| `web/src/lib/about.ts` | Version, commit, source address (one constant), text of `LICENSE` and `NOTICE` included at build time |

- **`App.tsx`:** remove `DEFAULT_DIR`, `AXELOR_REPORTS_DIR` and `DEFAULT_REPORT`. `lang` and `theme` go through `useSetting`. With "Système", follow `prefers-color-scheme` while the app is open, and do not store the colour found.
- **`AiChatPanel.tsx`:** the menu uses the order, the hidden agents and the favourites. **Tester** and **Se connecter** move to a small shared hook, so that the chat and the settings use the same code (`/api/chat/test`, `/api/chat/open-terminal`).
- **Code size:** `CodePanel` (two editors), `CodeDiff`, `ExpressionDialog`.
- **Commit:** read with `git rev-parse` in `vite.config.ts`, with "modifié" added when files have changed, and "inconnu" when there is no Git.
- Adapted from Oleafly, with credit: the dialog layout and `SettingsRow`. Not its settings store, search or illustrations.
- All texts in `web/src/i18n.ts`, French and English.

## Done when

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

Oleafly's themes and theme editor, editor fonts and colours, Vim and Emacs keys, spelling and grammar, snippets, engines, downloads, integrations, collaboration, logs, updates, API keys, personas, export and import of settings, the command menu.

## Decided by the user (2026-12-24)

1. The repository is public: link to it.
2. Settings are stored in the browser for this version, without any password.
3. "Nouvelle source de données" writes the typed password into the report. Now: a clear warning next to the field, in its own small commit before the new look. The real fix comes with the database connections.
